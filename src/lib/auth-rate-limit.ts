import { deleteKvKey, readKvJson, writeKvJson } from '@/lib/kv-storage';
import { sha256Hex } from '@/lib/auth-crypto';
import type { AuthAuditEntry } from '@/lib/types';

const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const IP_MAX_FAILURES = 5;
const GLOBAL_MAX_FAILURES = 20;
const GLOBAL_LOCKOUT_SECONDS = 15 * 60; // 15 minutes
const IP_PROGRESSIVE_LOCKOUT_SECONDS = [
  15 * 60, // Strike 1: 15m
  60 * 60, // Strike 2: 1h
  24 * 60 * 60, // Strike 3+: 24h
] as const;

const IP_RL_KEY_PREFIX = 'auth:rl:ip:';
const GLOBAL_RL_KEY = 'auth:rl:global';
const AUDIT_LOG_KEY = 'auth:audit:log';
const AUDIT_LOG_MAX_ENTRIES = 25;

interface IpRateLimitRecord {
  failures: number;
  windowStartedAt: number;
  lockedUntil: number;
  lockoutLevel: number;
}

interface GlobalRateLimitRecord {
  failures: number;
  windowStartedAt: number;
  lockedUntil: number;
}

export function getClientIp(headers: Headers): string {
  const cfIp = headers.get('cf-connecting-ip');
  if (cfIp && cfIp.trim().length > 0) {
    return cfIp.trim();
  }

  const forwardedFor = headers.get('x-forwarded-for');
  if (forwardedFor) {
    const first = forwardedFor.split(',')[0]?.trim();
    if (first && first.length > 0) {
      return first;
    }
  }

  return 'unknown';
}

export async function hashClientIp(ip: string): Promise<string> {
  return sha256Hex(ip && ip.trim().length > 0 ? ip.trim() : 'unknown');
}

function remainingLockoutSeconds(lockedUntil: number | undefined, now: number): number {
  if (typeof lockedUntil !== 'number' || lockedUntil <= now) {
    return 0;
  }
  return Math.max(1, Math.ceil((lockedUntil - now) / 1000));
}

export async function checkLoginRateLimit(
  ip: string
): Promise<{ allowed: boolean; retryAfterSeconds?: number }> {
  const ipHash = await hashClientIp(ip);
  const [ipRecord, globalRecord] = await Promise.all([
    readKvJson<IpRateLimitRecord>(`${IP_RL_KEY_PREFIX}${ipHash}`),
    readKvJson<GlobalRateLimitRecord>(GLOBAL_RL_KEY),
  ]);

  const now = Date.now();
  const ipRetry = remainingLockoutSeconds(ipRecord?.lockedUntil, now);
  const globalRetry = remainingLockoutSeconds(globalRecord?.lockedUntil, now);
  const retryAfterSeconds = Math.max(ipRetry, globalRetry);

  if (retryAfterSeconds > 0) {
    return { allowed: false, retryAfterSeconds };
  }

  return { allowed: true };
}

export async function recordLoginFailure(
  ip: string
): Promise<{ locked: boolean; retryAfterSeconds?: number }> {
  const ipHash = await hashClientIp(ip);
  const ipKey = `${IP_RL_KEY_PREFIX}${ipHash}`;

  const [existingIp, existingGlobal] = await Promise.all([
    readKvJson<IpRateLimitRecord>(ipKey),
    readKvJson<GlobalRateLimitRecord>(GLOBAL_RL_KEY),
  ]);

  const now = Date.now();

  // --- Per-IP progressive rate limit ---
  let nextIp: IpRateLimitRecord;
  if (existingIp && existingIp.lockedUntil > now) {
    nextIp = existingIp;
  } else if (!existingIp || now - existingIp.windowStartedAt >= RATE_LIMIT_WINDOW_MS) {
    nextIp = {
      failures: 1,
      windowStartedAt: now,
      lockedUntil: 0,
      lockoutLevel: existingIp?.lockoutLevel ?? 0,
    };
  } else {
    nextIp = {
      ...existingIp,
      failures: existingIp.failures + 1,
    };
  }

  let ipLockoutSeconds = 0;
  if (nextIp.lockedUntil <= now && nextIp.failures >= IP_MAX_FAILURES) {
    const nextLevel = Math.min(
      IP_PROGRESSIVE_LOCKOUT_SECONDS.length,
      (nextIp.lockoutLevel || 0) + 1
    );
    ipLockoutSeconds = IP_PROGRESSIVE_LOCKOUT_SECONDS[nextLevel - 1];
    nextIp = {
      failures: 0,
      windowStartedAt: now + ipLockoutSeconds * 1000,
      lockedUntil: now + ipLockoutSeconds * 1000,
      lockoutLevel: nextLevel,
    };
  }

  // --- Global rate limit ---
  let nextGlobal: GlobalRateLimitRecord;
  if (existingGlobal && existingGlobal.lockedUntil > now) {
    nextGlobal = existingGlobal;
  } else if (
    !existingGlobal ||
    now - existingGlobal.windowStartedAt >= RATE_LIMIT_WINDOW_MS
  ) {
    nextGlobal = {
      failures: 1,
      windowStartedAt: now,
      lockedUntil: 0,
    };
  } else {
    nextGlobal = {
      ...existingGlobal,
      failures: existingGlobal.failures + 1,
    };
  }

  if (nextGlobal.lockedUntil <= now && nextGlobal.failures >= GLOBAL_MAX_FAILURES) {
    nextGlobal = {
      failures: 0,
      windowStartedAt: now + GLOBAL_LOCKOUT_SECONDS * 1000,
      lockedUntil: now + GLOBAL_LOCKOUT_SECONDS * 1000,
    };
  }

  const ipRetry = remainingLockoutSeconds(nextIp.lockedUntil, now);
  const globalRetry = remainingLockoutSeconds(nextGlobal.lockedUntil, now);

  // Keep IP state for at least 24h so progressive lockout levels escalate cleanly
  const ipTtlSeconds = Math.max(24 * 60 * 60, ipLockoutSeconds + 300, ipRetry + 300);
  const globalTtlSeconds = Math.max(30 * 60, globalRetry + 300);

  await Promise.all([
    writeKvJson(ipKey, nextIp, ipTtlSeconds),
    writeKvJson(GLOBAL_RL_KEY, nextGlobal, globalTtlSeconds),
  ]);

  const retryAfterSeconds = Math.max(ipRetry, globalRetry);
  if (retryAfterSeconds > 0) {
    return { locked: true, retryAfterSeconds };
  }

  return { locked: false };
}

export async function clearLoginFailures(ip: string): Promise<void> {
  const ipHash = await hashClientIp(ip);
  await deleteKvKey(`${IP_RL_KEY_PREFIX}${ipHash}`);
}

/**
 * Emits a structured JSON auth audit log line and appends to the capped
 * 25-entry ring buffer `auth:audit:log` in KV. Never logs emails or passwords.
 */
export async function recordAuthAuditEvent(
  entry: Omit<AuthAuditEntry, 'id' | 'timestamp'>
): Promise<void> {
  const record: AuthAuditEntry = {
    id: globalThis.crypto.randomUUID(),
    kind: entry.kind,
    timestamp: new Date().toISOString(),
    ...(entry.ipHash ? { ipHash: entry.ipHash.slice(0, 64) } : {}),
    ...(entry.country ? { country: entry.country.slice(0, 8) } : {}),
    ...(entry.userAgent ? { userAgent: entry.userAgent.slice(0, 180) } : {}),
    ...(entry.sid ? { sid: entry.sid.slice(0, 64) } : {}),
    ...(entry.reason ? { reason: entry.reason.slice(0, 120) } : {}),
  };

  console.log(JSON.stringify({ scope: 'jvrg-auth', ...record }));

  try {
    const existing = await readKvJson<AuthAuditEntry[]>(AUDIT_LOG_KEY);
    const list = Array.isArray(existing) ? existing : [];
    const next = [...list, record].slice(-AUDIT_LOG_MAX_ENTRIES);
    await writeKvJson(AUDIT_LOG_KEY, next);
  } catch {
    // Audit persistence should never break authentication flows
  }
}
