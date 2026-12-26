import { NextRequest, NextResponse } from 'next/server';
import {
  DUMMY_PASSWORD_HASH,
  verifyEmailHash,
  verifyPasswordHash,
} from '@/lib/auth-crypto';
import { verifySameOrigin } from '@/lib/auth-guard';
import {
  checkLoginRateLimit,
  clearLoginFailures,
  getClientIp,
  hashClientIp,
  recordAuthAuditEvent,
  recordLoginFailure,
} from '@/lib/auth-rate-limit';
import {
  buildSessionSetCookieHeader,
  createSession,
  isAuthConfigured,
  isSecureRequest,
} from '@/lib/auth-session';
import { getRuntimeEnvVar } from '@/lib/kv-storage';
import type { AuthLoginResponse } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_BODY_BYTES = 4096;
const MAX_CREDENTIAL_LENGTH = 256;
const MAX_TURNSTILE_TOKEN_LENGTH = 4096;
const TURNSTILE_VERIFY_URL =
  'https://challenges.cloudflare.com/turnstile/v0/siteverify';

function authJson(
  payload: AuthLoginResponse,
  status: number,
  extraHeaders?: Record<string, string>,
): NextResponse {
  return NextResponse.json(payload, {
    status,
    headers: {
      'Cache-Control': 'no-store, private',
      ...extraHeaders,
    },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

async function verifyTurnstileToken(params: {
  secret: string;
  token: string;
  remoteIp: string;
}): Promise<boolean> {
  try {
    const formBody = new URLSearchParams();
    formBody.set('secret', params.secret);
    formBody.set('response', params.token);
    if (params.remoteIp && params.remoteIp !== 'unknown') {
      formBody.set('remoteip', params.remoteIp);
    }

    const response = await fetch(TURNSTILE_VERIFY_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: formBody.toString(),
    });

    if (!response.ok) {
      return false;
    }

    const data: unknown = await response.json();
    if (!isRecord(data)) {
      return false;
    }

    return data.success === true;
  } catch {
    return false;
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  // 1. Same-origin CSRF guard
  if (!verifySameOrigin(request)) {
    return authJson(
      { ok: false, error: 'Origem da requisição não autorizada.' },
      403,
    );
  }

  // 2. Enforce strict body size limit (<= 4096 bytes)
  const contentLengthHeader = request.headers.get('content-length');
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
      return authJson(
        { ok: false, error: 'Corpo da requisição excede o limite permitido.' },
        413,
      );
    }
  }

  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    return authJson(
      { ok: false, error: 'Não foi possível ler os dados da requisição.' },
      400,
    );
  }

  if (new TextEncoder().encode(rawText).byteLength > MAX_BODY_BYTES) {
    return authJson(
      { ok: false, error: 'Corpo da requisição excede o limite permitido.' },
      413,
    );
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(rawText);
  } catch {
    return authJson({ ok: false, error: 'JSON inválido na requisição.' }, 400);
  }

  if (!isRecord(parsedBody)) {
    return authJson({ ok: false, error: 'Payload de login inválido.' }, 400);
  }

  const { email, password, rememberMe, turnstileToken } = parsedBody;

  if (typeof email !== 'string' || typeof password !== 'string') {
    return authJson(
      { ok: false, error: 'Informe e-mail e senha válidos.' },
      400,
    );
  }

  if (
    email.trim().length === 0 ||
    password.length === 0 ||
    email.length > MAX_CREDENTIAL_LENGTH ||
    password.length > MAX_CREDENTIAL_LENGTH
  ) {
    return authJson(
      { ok: false, error: 'Credenciais inválidas ou acima do limite permitido.' },
      400,
    );
  }

  if (rememberMe !== undefined && typeof rememberMe !== 'boolean') {
    return authJson({ ok: false, error: 'Parâmetro rememberMe inválido.' }, 400);
  }

  if (
    turnstileToken !== undefined &&
    (typeof turnstileToken !== 'string' ||
      turnstileToken.length > MAX_TURNSTILE_TOKEN_LENGTH)
  ) {
    return authJson(
      { ok: false, error: 'Token de verificação Turnstile inválido.' },
      400,
    );
  }

  const ip = getClientIp(request.headers);
  const ipHash = await hashClientIp(ip);
  const country = request.headers.get('cf-ipcountry') ?? undefined;
  const userAgent = request.headers.get('user-agent') ?? '';

  // 3. Rate limit check (per-IP progressive + global lockout)
  const rlCheck = await checkLoginRateLimit(ip);
  if (!rlCheck.allowed) {
    const retryAfter = rlCheck.retryAfterSeconds ?? 60;
    await recordAuthAuditEvent({
      kind: 'login_rate_limited',
      ipHash,
      country,
      userAgent,
      reason: 'rate_limit_active',
    });

    return authJson(
      {
        ok: false,
        error: 'Muitas tentativas. Aguarde antes de tentar novamente.',
        retryAfterSeconds: retryAfter,
      },
      429,
      { 'Retry-After': String(retryAfter) },
    );
  }

  // 4. Fail-closed if server auth secrets are not configured
  if (!(await isAuthConfigured())) {
    return authJson(
      { ok: false, error: 'Autenticação não configurada no servidor.' },
      503,
    );
  }

  // 5. Optional Cloudflare Turnstile verification
  const turnstileSecret = await getRuntimeEnvVar('TURNSTILE_SECRET_KEY');
  if (turnstileSecret) {
    const trimmedToken =
      typeof turnstileToken === 'string' ? turnstileToken.trim() : '';
    const turnstileValid =
      trimmedToken.length > 0 &&
      (await verifyTurnstileToken({
        secret: turnstileSecret,
        token: trimmedToken,
        remoteIp: ip,
      }));

    if (!turnstileValid) {
      const rl = await recordLoginFailure(ip);
      await recordAuthAuditEvent({
        kind: 'login_failed',
        ipHash,
        country,
        userAgent,
        reason: 'turnstile_failed',
      });

      if (rl.locked) {
        const retryAfter = rl.retryAfterSeconds ?? 60;
        return authJson(
          {
            ok: false,
            error: 'Muitas tentativas. Aguarde antes de tentar novamente.',
            retryAfterSeconds: retryAfter,
          },
          429,
          { 'Retry-After': String(retryAfter) },
        );
      }

      return authJson(
        {
          ok: false,
          error: 'Falha na verificação de segurança. Recarregue e tente novamente.',
        },
        403,
      );
    }
  }

  // 6. Anti-timing & anti-enumeration verification
  const [ownerEmailHash, ownerPasswordHash] = await Promise.all([
    getRuntimeEnvVar('AUTH_OWNER_EMAIL_HASH'),
    getRuntimeEnvVar('AUTH_PASSWORD_HASH'),
  ]);

  if (!ownerEmailHash || !ownerPasswordHash) {
    return authJson(
      { ok: false, error: 'Autenticação não configurada no servidor.' },
      503,
    );
  }

  const emailOk = await verifyEmailHash(email, ownerEmailHash);
  // Always execute PBKDF2-SHA256 (100,000 iterations) even when email does not match
  const passwordOk = await verifyPasswordHash(
    password,
    emailOk ? ownerPasswordHash : DUMMY_PASSWORD_HASH,
  );

  if (emailOk && passwordOk) {
    await clearLoginFailures(ip);
    const { token, session, maxAgeSeconds } = await createSession({
      rememberMe: rememberMe === true,
      ip,
      userAgent,
      country,
    });

    await recordAuthAuditEvent({
      kind: 'login_success',
      ipHash,
      country,
      userAgent,
      sid: session.sid,
    });

    const response = authJson({ ok: true, session }, 200);
    response.headers.set(
      'Set-Cookie',
      buildSessionSetCookieHeader(token, maxAgeSeconds, isSecureRequest(request)),
    );
    return response;
  }

  const rl = await recordLoginFailure(ip);
  await recordAuthAuditEvent({
    kind: 'login_failed',
    ipHash,
    country,
    userAgent,
    reason: 'invalid_credentials',
  });

  if (rl.locked) {
    const retryAfter = rl.retryAfterSeconds ?? 60;
    return authJson(
      {
        ok: false,
        error: 'Muitas tentativas. Aguarde antes de tentar novamente.',
        retryAfterSeconds: retryAfter,
      },
      429,
      { 'Retry-After': String(retryAfter) },
    );
  }

  return authJson({ ok: false, error: 'E-mail ou senha inválidos.' }, 401);
}
