import { NextRequest, NextResponse } from 'next/server';
import { requireAuthSession } from '@/lib/auth-guard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAuthSession(request);
  if (!auth.ok) {
    auth.response.headers.set('Cache-Control', 'no-store, private');
    return auth.response;
  }

  return NextResponse.json(
    {
      authenticated: true,
      session: auth.session,
    },
    {
      status: 200,
      headers: { 'Cache-Control': 'no-store, private' },
    },
  );
}
