import { NextRequest, NextResponse } from 'next/server';
import { verifySameOrigin } from '@/lib/auth-guard';
import {
  getClientIp,
  hashClientIp,
  recordAuthAuditEvent,
} from '@/lib/auth-rate-limit';
import {
  buildClearSessionCookieHeaders,
  isSecureRequest,
  readSessionCookieFromHeaders,
  revokeAllSessions,
  revokeSession,
  verifyActiveSession,
} from '@/lib/auth-session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest): Promise<NextResponse> {
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { ok: false, error: 'Origem da requisição não autorizada.' },
      {
        status: 403,
        headers: { 'Cache-Control': 'no-store, private' },
      },
    );
  }

  let allDevices = false;
  const rawText = await request.text().catch(() => '');
  if (rawText.trim().length > 0 && rawText.length <= 1024) {
    try {
      const parsed: unknown = JSON.parse(rawText);
      if (
        parsed &&
        typeof parsed === 'object' &&
        !Array.isArray(parsed) &&
        (parsed as { allDevices?: unknown }).allDevices === true
      ) {
        allDevices = true;
      }
    } catch {
      // Ignore malformed optional body and proceed with local logout
    }
  }

  const token = readSessionCookieFromHeaders(request.headers);
  const session = await verifyActiveSession(token);

  const ip = getClientIp(request.headers);
  const ipHash = await hashClientIp(ip);
  const country = request.headers.get('cf-ipcountry') ?? undefined;
  const userAgent = request.headers.get('user-agent') ?? '';

  if (allDevices && session) {
    await revokeAllSessions();
    await recordAuthAuditEvent({
      kind: 'logout_all',
      ipHash,
      country,
      userAgent,
      sid: session.sid,
    });
  } else if (session) {
    await revokeSession(session.sid);
    await recordAuthAuditEvent({
      kind: 'logout',
      ipHash,
      country,
      userAgent,
      sid: session.sid,
    });
  }

  const response = NextResponse.json(
    { ok: true },
    {
      status: 200,
      headers: { 'Cache-Control': 'no-store, private' },
    },
  );

  for (const cookieHeader of buildClearSessionCookieHeaders(
    isSecureRequest(request),
  )) {
    response.headers.append('Set-Cookie', cookieHeader);
  }

  return response;
}
