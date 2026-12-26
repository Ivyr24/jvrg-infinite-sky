import {
  deleteKvKey,
  getRuntimeEnvVar,
  readKvJson,
  writeKvJson,
} from '@/lib/kv-storage';
import {
  sha256Hex,
  signSessionToken,
  verifySessionToken,
} from '@/lib/auth-crypto';
import type { AuthSessionInfo } from '@/lib/types';

export const SESSION_COOKIE_SECURE_NAME = '__Host-jvrg_session';
export const SESSION_COOKIE_DEV_NAME = 'jvrg_session';

export const DEFAULT_SESSION_TTL_SECONDS = 12 * 60 * 60; // 12 hours
export const REMEMBER_ME_SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

const SESSION_KEY_PREFIX = 'auth:sess:';
const EPOCH_KEY = 'auth:epoch';

interface StoredSessionRecord extends AuthSessionInfo {
  ipHash: string;
  userAgent: string;
  country?: string;
}

interface StoredEpochRecord {
  epoch: number;
  updatedAt: string;
}

export function getSessionCookieName(isSecure: boolean): string {
  return isSecure ? SESSION_COOKIE_SECURE_NAME : SESSION_COOKIE_DEV_NAME;
}

export function isSecureRequest(request: Request): boolean {
  const forwardedProto = request.headers.get('x-forwarded-proto');
  if (forwardedProto) {
    const firstProto = forwardedProto.split(',')[0]?.trim().toLowerCase();
    if (firstProto === 'https') return true;
    if (firstProto === 'http') return false;
  }
  return request.url.toLowerCase().startsWith('https://');
}

function parseCookieHeader(cookieHeader: string | null): Map<string, string> {
  const result = new Map<string, string>();
  if (!cookieHeader) return result;

  const pairs = cookieHeader.split(';');
  for (const rawPair of pairs) {
    const eqIndex = rawPair.indexOf('=');
    if (eqIndex <= 0) continue;
    const name = rawPair.slice(0, eqIndex).trim();
    const rawValue = rawPair.slice(eqIndex + 1).trim();
    if (!name || !rawValue) continue;
    try {
      result.set(name, decodeURIComponent(rawValue));
    } catch {
      result.set(name, rawValue);
    }
  }
  return result;
}

export function readSessionCookieFromHeaders(headers: Headers): string | null {
  const cookies = parseCookieHeader(headers.get('cookie'));
  const secureVal = cookies.get(SESSION_COOKIE_SECURE_NAME);
  if (secureVal && secureVal.trim().length > 0) {
    return secureVal.trim();
  }
  const devVal = cookies.get(SESSION_COOKIE_DEV_NAME);
  if (devVal && devVal.trim().length > 0) {
    return devVal.trim();
  }
  return null;
}

async function getCurrentSessionEpoch(): Promise<number> {
  const stored = await readKvJson<StoredEpochRecord | number>(EPOCH_KEY);
  if (typeof stored === 'number' && Number.isInteger(stored) && stored >= 1) {
    return stored;
  }
  if (
    stored &&
    typeof stored === 'object' &&
    typeof stored.epoch === 'number' &&
    Number.isInteger(stored.epoch) &&
    stored.epoch >= 1
  ) {
    return stored.epoch;
  }
  return 1;
}

export async function createSession(params: {
  rememberMe: boolean;
  ip: string;
  userAgent: string;
  country?: string;
}): Promise<{
  token: string;
  session: AuthSessionInfo;
  maxAgeSeconds: number;
}> {
  const secret = await getRuntimeEnvVar('AUTH_SESSION_SECRET');
  if (!secret) {
    throw new Error('AUTH_SESSION_SECRET is not configured.');
  }

  const rememberMe = Boolean(params.rememberMe);
  const maxAgeSeconds = rememberMe
    ? REMEMBER_ME_SESSION_TTL_SECONDS
    : DEFAULT_SESSION_TTL_SECONDS;
  const nowMs = Date.now();
  const expMs = nowMs + maxAgeSeconds * 1000;
  const epoch = await getCurrentSessionEpoch();
  const sid = globalThis.crypto.randomUUID();

  const session: AuthSessionInfo = {
    sid,
    createdAt: new Date(nowMs).toISOString(),
    expiresAt: new Date(expMs).toISOString(),
    rememberMe,
    epoch,
  };

  const ipHash = await sha256Hex(params.ip || 'unknown');
  const record: StoredSessionRecord = {
    ...session,
    ipHash,
    userAgent: (params.userAgent || '').slice(0, 256),
    country: params.country ? params.country.slice(0, 8) : undefined,
  };

  await writeKvJson(`${SESSION_KEY_PREFIX}${sid}`, record, maxAgeSeconds);

  const token = await signSessionToken(
    {
      v: 1,
      sid,
      iat: nowMs,
      exp: expMs,
      ep: epoch,
      rm: rememberMe,
    },
    secret
  );

  return { token, session, maxAgeSeconds };
}

/**
 * Verifies a session token fail-closed:
 * 1. Fails closed immediately if `AUTH_SESSION_SECRET` is missing.
 * 2. Verifies HMAC-SHA256 signature & `exp > Date.now()` FIRST (zero KV reads for invalid tokens).
 * 3. Confirms `auth:sess:<sid>` still exists in KV and `record.epoch >= currentEpoch`.
 */
export async function verifyActiveSession(
  token: string | null
): Promise<AuthSessionInfo | null> {
  if (!token || token.trim().length === 0) {
    return null;
  }

  const secret = await getRuntimeEnvVar('AUTH_SESSION_SECRET');
  if (!secret) {
    return null;
  }

  const payload = await verifySessionToken(token.trim(), secret);
  if (!payload) {
    return null;
  }

  const [record, currentEpoch] = await Promise.all([
    readKvJson<StoredSessionRecord>(`${SESSION_KEY_PREFIX}${payload.sid}`),
    getCurrentSessionEpoch(),
  ]);

  if (!record || record.sid !== payload.sid) {
    return null;
  }

  const expiresAtMs = Date.parse(record.expiresAt);
  if (!Number.isFinite(expiresAtMs) || expiresAtMs <= Date.now()) {
    return null;
  }

  if (payload.ep < currentEpoch || record.epoch < currentEpoch) {
    return null;
  }

  return {
    sid: record.sid,
    createdAt: record.createdAt,
    expiresAt: record.expiresAt,
    rememberMe: record.rememberMe,
    epoch: record.epoch,
  };
}

export async function revokeSession(sid: string): Promise<void> {
  if (!sid || sid.trim().length === 0) return;
  await deleteKvKey(`${SESSION_KEY_PREFIX}${sid.trim()}`);
}

export async function revokeAllSessions(): Promise<number> {
  const nextEpoch = (await getCurrentSessionEpoch()) + 1;
  await writeKvJson<StoredEpochRecord>(EPOCH_KEY, {
    epoch: nextEpoch,
    updatedAt: new Date().toISOString(),
  });
  return nextEpoch;
}

export function buildSessionSetCookieHeader(
  token: string,
  maxAgeSeconds: number,
  isSecure: boolean
): string {
  const name = getSessionCookieName(isSecure);
  const clampedMaxAge = Math.max(0, Math.floor(maxAgeSeconds));
  const parts = [
    `${name}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${clampedMaxAge}`,
  ];
  if (isSecure) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function buildClearSessionCookieHeaders(isSecure: boolean): string[] {
  const headers: string[] = [
    `${SESSION_COOKIE_SECURE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Secure`,
    `${SESSION_COOKIE_DEV_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${
      isSecure ? '; Secure' : ''
    }`,
  ];
  return headers;
}

export async function isAuthConfigured(): Promise<boolean> {
  const [emailHash, passwordHash, sessionSecret] = await Promise.all([
    getRuntimeEnvVar('AUTH_OWNER_EMAIL_HASH'),
    getRuntimeEnvVar('AUTH_PASSWORD_HASH'),
    getRuntimeEnvVar('AUTH_SESSION_SECRET'),
  ]);
  return Boolean(emailHash && passwordHash && sessionSecret);
}
