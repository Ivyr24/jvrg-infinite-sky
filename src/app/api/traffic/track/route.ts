import { NextRequest, NextResponse } from 'next/server';
import { recordTrafficEvent, resolveCountryGeo } from '@/lib/analytics-store';
import type { TrafficEventKind } from '@/lib/types';
import { readWorkspace } from '@/lib/workspace-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function readString(value: unknown): string | undefined {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  return undefined;
}

function sanitizeBrandId(raw: string | null | undefined): string {
  const cleaned = (raw ?? '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
  return cleaned.length > 0 ? cleaned.slice(0, 64) : 'alma-west';
}

function detectHeaderCountryCode(headers: Headers): string | undefined {
  const candidates = [
    headers.get('cf-ipcountry'),
    headers.get('x-vercel-ip-country'),
    headers.get('x-country-code'),
  ];

  for (const raw of candidates) {
    const code = raw?.trim().toUpperCase();
    if (code && /^[A-Z]{2}$/.test(code) && code !== 'XX' && code !== 'T1') {
      return code;
    }
  }
  return undefined;
}

function buildTrackingScript(brandId: string, endpointUrl: string): string {
  const safeBrand = JSON.stringify(brandId);
  const safeEndpoint = JSON.stringify(endpointUrl);

  // Lightweight self-contained 1-line browser snippet: sends pageview + auto-tracks Whop checkout link clicks
  return `(function(){try{var e=${safeEndpoint},b=${safeBrand},k="jvrg_vid",v="";try{v=localStorage.getItem(k)||"";if(!v){v="v_"+Math.random().toString(36).slice(2,10)+Date.now().toString(36);localStorage.setItem(k,v);}}catch(_){}function s(ev,extra){var p=JSON.stringify({brandId:b,event:ev,path:location.pathname+location.search,referrer:document.referrer||"",visitorId:v||undefined,source:extra&&extra.source||undefined});if(navigator.sendBeacon){navigator.sendBeacon(e,new Blob([p],{type:"application/json"}));}else{fetch(e,{method:"POST",headers:{"Content-Type":"application/json"},body:p,keepalive:true,mode:"cors"}).catch(function(){});}}s("pageview");document.addEventListener("click",function(t){var a=t.target&&t.target.closest?t.target.closest("a[href]"):null;if(a&&/(^|\\.)whop\\.(com|site)(\\/|$)/i.test(a.href)){s("checkout_start");}},true);}catch(_){}})();`;
}

export async function OPTIONS(): Promise<NextResponse> {
  return new NextResponse(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const format = request.nextUrl.searchParams.get('format')?.trim().toLowerCase();

  if (format === 'script') {
    const brandId = sanitizeBrandId(request.nextUrl.searchParams.get('brandId'));
    const endpointUrl = `${request.nextUrl.origin}/api/traffic/track`;
    const script = buildTrackingScript(brandId, endpointUrl);

    return new NextResponse(script, {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        'Content-Type': 'application/javascript; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  }

  return NextResponse.json(
    {
      ok: true,
      endpoint: '/api/traffic/track',
    },
    { headers: CORS_HEADERS },
  );
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  let rawBody: unknown = {};
  const rawText = await request.text().catch(() => '');
  if (rawText.trim().length > 0) {
    try {
      rawBody = JSON.parse(rawText);
    } catch {
      return NextResponse.json(
        { ok: false, error: 'Payload JSON inválido.' },
        { status: 400, headers: CORS_HEADERS },
      );
    }
  }

  const body = isRecord(rawBody) ? rawBody : {};

  let brandId = readString(body.brandId);
  if (!brandId) {
    const workspace = await readWorkspace().catch(() => null);
    brandId = workspace?.activeBrandId || 'alma-west';
  }

  const headerCountry = detectHeaderCountryCode(request.headers);
  const bodyCountryCode = readString(body.countryCode);
  const bodyCountryName = readString(body.countryName);
  const effectiveCountryCode = headerCountry ?? bodyCountryCode ?? 'BR';
  const geo = resolveCountryGeo(effectiveCountryCode, bodyCountryName);

  const rawEvent = readString(body.event);
  const eventKind: TrafficEventKind =
    rawEvent === 'checkout_start' || rawEvent === 'checkout_complete'
      ? rawEvent
      : 'pageview';

  const revenue =
    typeof body.revenue === 'number' && Number.isFinite(body.revenue)
      ? body.revenue
      : undefined;

  const saved = await recordTrafficEvent({
    brandId,
    countryCode: geo.countryCode,
    countryName: geo.countryName,
    city: readString(body.city),
    path: readString(body.path),
    referrer: readString(body.referrer) ?? readString(request.headers.get('referer')),
    source: readString(body.source),
    visitorId: readString(body.visitorId),
    event: eventKind,
    revenue,
  });

  return NextResponse.json(
    {
      ok: true,
      event: saved,
    },
    { headers: CORS_HEADERS },
  );
}
