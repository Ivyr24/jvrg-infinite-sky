import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { verifyConstantTimeSecret } from '@/lib/auth-crypto';
import {
  SESSION_COOKIE_DEV_NAME,
  SESSION_COOKIE_SECURE_NAME,
  readSessionCookieFromHeaders,
  verifyActiveSession,
} from '@/lib/auth-session';
import { getRuntimeEnvVar } from '@/lib/kv-storage';
import type { AuthSessionInfo } from '@/lib/types';

function unauthorizedJsonResponse(error: string): NextResponse {
  return NextResponse.json(
    { ok: false, error },
    {
      status: 401,
      headers: {
        'Cache-Control': 'no-store',
      },
    }
  );
}

function matchesRequestOrigin(candidateUrlStr: string, request: Request): boolean {
  let candidateUrl: URL;
  let requestUrl: URL;
  try {
    candidateUrl = new URL(candidateUrlStr);
    requestUrl = new URL(request.url);
  } catch {
    return false;
  }

  if (candidateUrl.origin === requestUrl.origin) {
    return true;
  }

  const forwardedHost = request.headers
    .get('x-forwarded-host')
    ?.split(',')[0]
    ?.trim()
    .toLowerCase();
  const hostHeader = request.headers.get('host')?.trim().toLowerCase();
  const expectedHost = forwardedHost || hostHeader;
  if (!expectedHost) {
    return false;
  }

  if (candidateUrl.host.toLowerCase() !== expectedHost) {
    return false;
  }

  const forwardedProto = request.headers
    .get('x-forwarded-proto')
    ?.split(',')[0]
    ?.trim()
    .toLowerCase();
  if (forwardedProto === 'https' || forwardedProto === 'http') {
    return candidateUrl.protocol === `${forwardedProto}:`;
  }

  return candidateUrl.protocol === requestUrl.protocol;
}

/**
 * Verifies same-origin CSRF protection using `Origin` (or `Referer` fallback)
 * against the request URL origin or `Host` / `X-Forwarded-Host` header.
 */
export function verifySameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (origin && origin.trim().length > 0) {
    return matchesRequestOrigin(origin.trim(), request);
  }

  const referer = request.headers.get('referer');
  if (referer && referer.trim().length > 0) {
    return matchesRequestOrigin(referer.trim(), request);
  }

  return false;
}

/**
 * Requires an active verified owner session cookie on API routes.
 */
export async function requireAuthSession(
  request: Request
): Promise<
  | { ok: true; session: AuthSessionInfo }
  | { ok: false; response: NextResponse }
> {
  const token = readSessionCookieFromHeaders(request.headers);
  const session = await verifyActiveSession(token);
  if (!session) {
    return {
      ok: false,
      response: unauthorizedJsonResponse('Sessão inválida ou expirada.'),
    };
  }
  return { ok: true, session };
}

function extractAgentKeyFromHeaders(headers: Headers): string | null {
  const authHeader = headers.get('authorization');
  if (authHeader) {
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (match && match[1].trim().length > 0) {
      return match[1].trim();
    }
  }

  const agentHeader = headers.get('x-agent-key');
  if (agentHeader && agentHeader.trim().length > 0) {
    return agentHeader.trim();
  }

  return null;
}

/**
 * Requires either an active verified owner session cookie OR a constant-time
 * match against `AGENT_API_KEY` (`Authorization: Bearer` or `X-Agent-Key`).
 * Strictly fail-closed if neither is valid.
 */
export async function requireAuthOrAgentKey(
  request: Request
): Promise<
  | { ok: true; via: 'session' | 'agent_key'; session?: AuthSessionInfo }
  | { ok: false; response: NextResponse }
> {
  const token = readSessionCookieFromHeaders(request.headers);
  const session = await verifyActiveSession(token);
  if (session) {
    return { ok: true, via: 'session', session };
  }

  const [configuredKey, providedKey] = await Promise.all([
    getRuntimeEnvVar('AGENT_API_KEY'),
    Promise.resolve(extractAgentKeyFromHeaders(request.headers)),
  ]);

  if (configuredKey && providedKey) {
    const validKey = await verifyConstantTimeSecret(providedKey, configuredKey);
    if (validKey) {
      return { ok: true, via: 'agent_key' };
    }
  }

  return {
    ok: false,
    response: unauthorizedJsonResponse('Autenticação obrigatória.'),
  };
}

/**
 * Reads the active session in Next.js App Router Server Components via `cookies()`.
 */
export async function getServerSession(): Promise<AuthSessionInfo | null> {
  const cookieStore = await cookies();
  const token =
    cookieStore.get(SESSION_COOKIE_SECURE_NAME)?.value ??
    cookieStore.get(SESSION_COOKIE_DEV_NAME)?.value ??
    null;
  return verifyActiveSession(token);
}

/**
 * Prevents open redirects after login. Allows only safe relative paths
 * starting with `/` (rejecting `//`, `/\`, backslashes, control chars, and `/login`).
 */
export function sanitizeRedirectPath(nextParam: string | null | undefined): string {
  if (typeof nextParam !== 'string') {
    return '/';
  }

  const trimmed = nextParam.trim();
  if (
    trimmed.length === 0 ||
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\') ||
    trimmed.includes('\\') ||
    /[\u0000-\u001f\u007f]/.test(trimmed)
  ) {
    return '/';
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed, 'https://jvrg.internal');
  } catch {
    return '/';
  }

  if (parsed.origin !== 'https://jvrg.internal') {
    return '/';
  }

  const pathname = parsed.pathname;
  if (
    !pathname.startsWith('/') ||
    pathname.startsWith('//') ||
    pathname === '/login' ||
    pathname.startsWith('/login/')
  ) {
    return '/';
  }

  return `${pathname}${parsed.search}${parsed.hash}`;
}
