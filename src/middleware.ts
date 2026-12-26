import { getCloudflareContext } from '@opennextjs/cloudflare';
import { NextRequest, NextResponse } from 'next/server';
import {
  verifyConstantTimeSecret,
  verifySessionToken,
} from '@/lib/auth-crypto';

interface EdgeKvLike {
  get(key: string, type?: 'text'): Promise<string | null>;
}

interface EdgeAuthEnv {
  sessionSecret?: string;
  agentApiKey?: string;
  kv: EdgeKvLike | null;
}

interface StoredSessionStub {
  sid?: string;
  expiresAt?: string;
  epoch?: number;
}

const SESSION_COOKIE_SECURE_NAME = '__Host-jvrg_session';
const SESSION_COOKIE_DEV_NAME = 'jvrg_session';
const SESSION_KEY_PREFIX = 'auth:sess:';
const EPOCH_KEY = 'auth:epoch';

const PUBLIC_EXACT_ASSETS = new Set<string>([
  '/favicon.ico',
  '/icon.svg',
  '/assets/sky-light-a.gif',
  '/assets/sky-light-b.gif',
  '/assets/sky-hd-16x9.jpg',
  '/assets/sky-landscape-air-a.jpg',
  '/assets/sky-landscape-horizon-b.jpg',
]);

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com",
  "style-src 'self' 'unsafe-inline' https://api.fontshare.com https://cdn.fontshare.com https://fonts.googleapis.com",
  "font-src 'self' data: https://api.fontshare.com https://cdn.fontshare.com https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  "connect-src 'self' https://challenges.cloudflare.com",
  'frame-src https://challenges.cloudflare.com',
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

function applySecurityHeaders(
  response: NextResponse,
  options?: { noStore?: boolean },
): NextResponse {
  response.headers.set(
    'Strict-Transport-Security',
    'max-age=63072000; includeSubDomains; preload',
  );
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), interest-cohort=()',
  );
  response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  response.headers.set('Content-Security-Policy', CONTENT_SECURITY_POLICY);

  if (options?.noStore) {
    response.headers.set('Cache-Control', 'no-store, private');
  }

  return response;
}

function readNonEmptyString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

async function resolveEdgeAuthEnv(): Promise<EdgeAuthEnv> {
  let cfEnv: Record<string, unknown> | undefined;
  try {
    const ctx = await getCloudflareContext({ async: true });
    cfEnv = ctx?.env as unknown as Record<string, unknown> | undefined;
  } catch {
    // Local Next.js Edge dev without Cloudflare context
  }

  const sessionSecret =
    readNonEmptyString(cfEnv?.AUTH_SESSION_SECRET) ??
    readNonEmptyString(process.env.AUTH_SESSION_SECRET);

  const agentApiKey =
    readNonEmptyString(cfEnv?.AGENT_API_KEY) ??
    readNonEmptyString(process.env.AGENT_API_KEY);

  const candidateKv = cfEnv?.JVRG_KV as EdgeKvLike | undefined;
  const kv =
    candidateKv && typeof candidateKv.get === 'function' ? candidateKv : null;

  return { sessionSecret, agentApiKey, kv };
}

function readSessionTokenFromRequest(request: NextRequest): string | null {
  const secureCookie = request.cookies.get(SESSION_COOKIE_SECURE_NAME)?.value;
  if (secureCookie && secureCookie.trim().length > 0) {
    return secureCookie.trim();
  }
  const devCookie = request.cookies.get(SESSION_COOKIE_DEV_NAME)?.value;
  if (devCookie && devCookie.trim().length > 0) {
    return devCookie.trim();
  }
  return null;
}

function extractAgentKey(headers: Headers): string | null {
  const authHeader = headers.get('authorization');
  if (authHeader) {
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (match && match[1].trim().length > 0) {
      return match[1].trim();
    }
  }
  const headerKey = headers.get('x-agent-key');
  if (headerKey && headerKey.trim().length > 0) {
    return headerKey.trim();
  }
  return null;
}

function parseEpoch(raw: string | null): number {
  if (!raw) return 1;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === 'number' && Number.isInteger(parsed) && parsed >= 1) {
      return parsed;
    }
    if (
      parsed &&
      typeof parsed === 'object' &&
      !Array.isArray(parsed) &&
      typeof (parsed as { epoch?: unknown }).epoch === 'number'
    ) {
      const epoch = (parsed as { epoch: number }).epoch;
      if (Number.isInteger(epoch) && epoch >= 1) {
        return epoch;
      }
    }
  } catch {
    // Default epoch 1 on parse failure
  }
  return 1;
}

async function isValidEdgeSession(
  request: NextRequest,
  env: EdgeAuthEnv,
): Promise<boolean> {
  if (!env.sessionSecret) {
    return false;
  }

  const token = readSessionTokenFromRequest(request);
  if (!token) {
    return false;
  }

  const payload = await verifySessionToken(token, env.sessionSecret);
  if (!payload) {
    return false;
  }

  if (!env.kv) {
    // Local Next.js Edge dev fallback: HMAC + exp verified here; Node.js routes verify local KV/store revocation.
    return true;
  }

  try {
    const [rawSession, rawEpoch] = await Promise.all([
      env.kv.get(`${SESSION_KEY_PREFIX}${payload.sid}`, 'text'),
      env.kv.get(EPOCH_KEY, 'text'),
    ]);

    if (!rawSession) {
      return false;
    }

    const record = JSON.parse(rawSession) as StoredSessionStub;
    if (!record || typeof record !== 'object' || record.sid !== payload.sid) {
      return false;
    }

    if (typeof record.expiresAt === 'string') {
      const expiresAtMs = Date.parse(record.expiresAt);
      if (!Number.isFinite(expiresAtMs) || expiresAtMs <= Date.now()) {
        return false;
      }
    }

    const currentEpoch = parseEpoch(rawEpoch);
    if (payload.ep < currentEpoch) {
      return false;
    }
    if (typeof record.epoch === 'number' && record.epoch < currentEpoch) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

async function isValidEdgeAgentKey(
  request: NextRequest,
  env: EdgeAuthEnv,
): Promise<boolean> {
  if (!env.agentApiKey) {
    return false;
  }
  const provided = extractAgentKey(request.headers);
  if (!provided) {
    return false;
  }
  return verifyConstantTimeSecret(provided, env.agentApiKey);
}

function normalizePathname(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return pathname.slice(0, -1);
  }
  return pathname;
}

function isPublicStaticAsset(pathname: string): boolean {
  if (
    pathname.startsWith('/_next/static/') ||
    pathname.startsWith('/_next/image/')
  ) {
    return true;
  }
  return PUBLIC_EXACT_ASSETS.has(pathname);
}

function isPublicApiEndpoint(pathname: string, method: string): boolean {
  const normalized = normalizePathname(pathname);
  if (normalized === '/api/auth/login' || normalized === '/api/auth/logout') {
    return true;
  }
  if (normalized === '/api/traffic/track') {
    return true;
  }
  if (normalized === '/api/whop/webhook' && method.toUpperCase() === 'POST') {
    return true;
  }
  if (normalized === '/api/agent' && method.toUpperCase() === 'OPTIONS') {
    return true;
  }
  return false;
}

function shouldForceNoStore(request: NextRequest, pathname: string): boolean {
  const normalized = normalizePathname(pathname);
  if (normalized === '/login') {
    return true;
  }
  if (normalized === '/api/traffic/track') {
    const format = request.nextUrl.searchParams.get('format')?.trim().toLowerCase();
    return format !== 'script';
  }
  if (normalized.startsWith('/api/assets/')) {
    return false;
  }
  return normalized.startsWith('/api/');
}

function buildSafeNextParam(pathname: string, search: string): string | null {
  if (
    !pathname ||
    pathname === '/' ||
    !pathname.startsWith('/') ||
    pathname.startsWith('//') ||
    pathname.startsWith('/\\') ||
    pathname.includes('\\') ||
    /[\u0000-\u001f\u007f]/.test(pathname) ||
    pathname === '/login' ||
    pathname.startsWith('/login/')
  ) {
    return null;
  }
  const combined = `${pathname}${search}`;
  if (/[\u0000-\u001f\u007f]/.test(combined)) {
    return null;
  }
  return combined;
}

function unauthorizedResponse(): NextResponse {
  const response = NextResponse.json(
    { ok: false, error: 'Não autenticado.' },
    { status: 401 },
  );
  return applySecurityHeaders(response, { noStore: true });
}

export async function middleware(request: NextRequest): Promise<NextResponse> {
  const { pathname, search } = request.nextUrl;
  const normalizedPath = normalizePathname(pathname);
  const method = request.method.toUpperCase();

  // 1. Public static assets needed for /login
  if (isPublicStaticAsset(pathname)) {
    return applySecurityHeaders(NextResponse.next());
  }

  // 2. Public API endpoints (login, logout, traffic pixel, Whop POST webhook, agent OPTIONS)
  if (isPublicApiEndpoint(pathname, method)) {
    return applySecurityHeaders(NextResponse.next(), {
      noStore: shouldForceNoStore(request, pathname),
    });
  }

  const env = await resolveEdgeAuthEnv();

  // 3. Login route: redirect authenticated users directly to '/' at the Edge only
  //    when JVRG_KV is bound (so revocation/epoch is verified). Without KV (local
  //    Node dev), src/app/login/page.tsx performs the verified redirect via getServerSession().
  if (normalizedPath === '/login') {
    if (env.kv && (await isValidEdgeSession(request, env))) {
      const homeUrl = request.nextUrl.clone();
      homeUrl.pathname = '/';
      homeUrl.search = '';
      return applySecurityHeaders(NextResponse.redirect(homeUrl, 307), {
        noStore: true,
      });
    }
    return applySecurityHeaders(NextResponse.next(), { noStore: true });
  }

  // 4. Unified AI Agent API accepts either active session cookie OR valid AGENT_API_KEY
  if (normalizedPath === '/api/agent') {
    const [sessionOk, agentKeyOk] = await Promise.all([
      isValidEdgeSession(request, env),
      isValidEdgeAgentKey(request, env),
    ]);
    if (sessionOk || agentKeyOk) {
      return applySecurityHeaders(NextResponse.next(), { noStore: true });
    }
    return unauthorizedResponse();
  }

  // 5. All other routes require a verified active owner session
  const authenticated = await isValidEdgeSession(request, env);
  if (authenticated) {
    return applySecurityHeaders(NextResponse.next(), {
      noStore: shouldForceNoStore(request, pathname),
    });
  }

  // 6. Unauthenticated responses
  if (
    pathname.startsWith('/api/') ||
    pathname.startsWith('/assets/alma-west/') ||
    pathname === '/assets/alma-west' ||
    normalizedPath === '/llms.txt' ||
    pathname.startsWith('/assets/')
  ) {
    return unauthorizedResponse();
  }

  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = '/login';
  loginUrl.search = '';
  const safeNext = buildSafeNextParam(pathname, search);
  if (safeNext) {
    loginUrl.searchParams.set('next', safeNext);
  }

  return applySecurityHeaders(NextResponse.redirect(loginUrl, 307), {
    noStore: true,
  });
}

export const config = {
  matcher: ['/((?!_next/static|_next/image).*)'],
};
