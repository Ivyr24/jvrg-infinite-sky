import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { recordWhopWebhookOrder, resolveCountryGeo } from '@/lib/analytics-store';
import { requireAuthSession } from '@/lib/auth-guard';
import type { WhopOrder, WorkspaceData } from '@/lib/types';
import {
  normalizeWhopPaymentToOrder,
  resolveWhopWebhookSecret,
} from '@/lib/whop-client';
import { mutateWorkspace, readWorkspace } from '@/lib/workspace-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SALE_EVENT_TYPES = new Set([
  'payment.succeeded',
  'payment.paid',
  'payment_succeeded',
  'payment_paid',
  'membership.went_valid',
  'membership_went_valid',
]);

type RawRecord = Record<string, unknown>;

function isRecord(value: unknown): value is RawRecord {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function readString(value: unknown): string | undefined {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  return undefined;
}

function safeTimingEqual(a: Buffer, b: Buffer): boolean {
  if (a.length !== b.length || a.length === 0) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

function compareDigestStrings(expected: string, candidate: string): boolean {
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(candidate, 'utf8');
  return safeTimingEqual(a, b);
}

/**
 * Verifies Whop HMAC-SHA256 webhook signature using timingSafeEqual.
 * Supports:
 * - Raw hex or `sha256=<hex>` in `whop-signature` / `x-whop-signature`
 * - Timestamped `t=<ts>,v1=<hex>` signatures
 * - Base64 HMAC-SHA256 and Standard Webhooks (`webhook-id` + `webhook-timestamp` + `v1,<b64>`)
 */
function verifyWhopSignature(
  rawBody: string,
  secret: string,
  headers: Headers,
): boolean {
  const signatureHeader =
    headers.get('whop-signature') ??
    headers.get('x-whop-signature') ??
    headers.get('webhook-signature');

  if (!signatureHeader || signatureHeader.trim().length === 0) {
    return false;
  }

  const trimmedHeader = signatureHeader.trim();
  const expectedHex = crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
  const expectedB64 = crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('base64');

  // 1. Direct hex, sha256=<hex>, or base64 match
  const normalizedHexCandidate = trimmedHeader.toLowerCase().startsWith('sha256=')
    ? trimmedHeader.slice(7).trim().toLowerCase()
    : trimmedHeader.toLowerCase();

  if (compareDigestStrings(expectedHex, normalizedHexCandidate)) {
    return true;
  }
  if (compareDigestStrings(expectedB64, trimmedHeader)) {
    return true;
  }

  // 2. Comma/space-separated key=value tokens (e.g. `t=12345,v1=<hex>`)
  const kvParts = trimmedHeader.split(/[\s,]+/);
  let timestampPart: string | undefined;
  for (const part of kvParts) {
    if (part.startsWith('t=')) {
      timestampPart = part.slice(2).trim();
    }
  }

  for (const part of kvParts) {
    if (part.startsWith('v1=')) {
      const sig = part.slice(3).trim();
      if (
        compareDigestStrings(expectedHex, sig.toLowerCase()) ||
        compareDigestStrings(expectedB64, sig)
      ) {
        return true;
      }
      if (timestampPart) {
        const tsHex = crypto
          .createHmac('sha256', secret)
          .update(`${timestampPart}.${rawBody}`, 'utf8')
          .digest('hex');
        if (compareDigestStrings(tsHex, sig.toLowerCase())) {
          return true;
        }
      }
    }
  }

  // 3. Standard Webhooks format (`webhook-id` + `webhook-timestamp` + `v1,<base64>`)
  const webhookId = headers.get('webhook-id')?.trim();
  const webhookTimestamp = headers.get('webhook-timestamp')?.trim();
  if (webhookId && webhookTimestamp) {
    const signedPayload = `${webhookId}.${webhookTimestamp}.${rawBody}`;
    const secretVariants: Array<string | Buffer> = [secret];
    if (secret.startsWith('whsec_')) {
      const stripped = secret.slice(6);
      secretVariants.push(stripped, Buffer.from(stripped, 'base64'));
    }

    const spaceTokens = trimmedHeader.split(/\s+/);
    for (const token of spaceTokens) {
      const candidate = token.startsWith('v1,') ? token.slice(3).trim() : token.trim();
      if (!candidate) {
        continue;
      }
      for (const key of secretVariants) {
        const stdB64 = crypto
          .createHmac('sha256', key)
          .update(signedPayload, 'utf8')
          .digest('base64');
        const stdHex = crypto
          .createHmac('sha256', key)
          .update(signedPayload, 'utf8')
          .digest('hex');
        if (
          compareDigestStrings(stdB64, candidate) ||
          compareDigestStrings(stdHex, candidate.toLowerCase())
        ) {
          return true;
        }
      }
    }
  }

  return false;
}

function resolveTargetBrandId(
  workspace: WorkspaceData,
  body: RawRecord,
  data: RawRecord,
  queryBrandId?: string | null,
): string {
  const metadata = isRecord(data.metadata) ? data.metadata : undefined;
  const requestedBrandId =
    readString(queryBrandId) ??
    readString(body.brandId) ??
    readString(metadata?.brandId) ??
    readString(metadata?.brand_id);

  if (requestedBrandId && workspace.brands.some((b) => b.id === requestedBrandId)) {
    return requestedBrandId;
  }

  const companyObj = isRecord(data.company) ? data.company : undefined;
  const incomingCompanyId =
    readString(data.company_id) ??
    readString(companyObj?.id) ??
    readString(body.company_id);

  if (incomingCompanyId) {
    const matched = workspace.brands.find((b) => b.whopCompanyId === incomingCompanyId);
    if (matched) {
      return matched.id;
    }
  }

  return workspace.activeBrandId || workspace.brands[0]?.id || 'alma-west';
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAuthSession(request);
  if (!auth.ok) {
    return auth.response;
  }

  const secret = resolveWhopWebhookSecret();
  return NextResponse.json(
    {
      ok: true,
      webhookPath: '/api/whop/webhook',
      signatureVerificationEnabled: Boolean(secret),
    },
    { headers: { 'Cache-Control': 'no-store, private' } },
  );
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const rawBody = await request.text().catch(() => '');
  if (!rawBody.trim()) {
    return NextResponse.json(
      { ok: false, error: 'Corpo do webhook Whop vazio.' },
      { status: 400 },
    );
  }

  const secret = resolveWhopWebhookSecret();
  let verified = false;

  if (secret) {
    verified = verifyWhopSignature(rawBody, secret, request.headers);
    if (!verified) {
      return NextResponse.json(
        {
          ok: false,
          verified: false,
          error: 'Assinatura HMAC-SHA256 do webhook Whop inválida ou ausente.',
        },
        { status: 401 },
      );
    }
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return NextResponse.json(
      { ok: false, verified, error: 'Payload JSON inválido no webhook Whop.' },
      { status: 400 },
    );
  }

  if (!isRecord(parsed)) {
    return NextResponse.json(
      { ok: false, verified, error: 'Estrutura de evento Whop inválida.' },
      { status: 400 },
    );
  }

  const rawEventType =
    readString(parsed.action) ??
    readString(parsed.event) ??
    readString(parsed.type) ??
    'payment.succeeded';
  const normalizedEventType = rawEventType.toLowerCase();

  if (!SALE_EVENT_TYPES.has(normalizedEventType)) {
    return NextResponse.json({
      ok: true,
      ignored: true,
      verified,
      event: rawEventType,
    });
  }

  const paymentData: RawRecord = isRecord(parsed.data)
    ? parsed.data
    : isRecord(parsed.payment)
      ? parsed.payment
      : parsed;

  const initialWorkspace = await readWorkspace();
  const targetBrandId = resolveTargetBrandId(
    initialWorkspace,
    parsed,
    paymentData,
    request.nextUrl.searchParams.get('brandId'),
  );

  const normalizedOrder = normalizeWhopPaymentToOrder(paymentData, {
    brandId: targetBrandId,
    endpointVersion: 'v5',
    source: 'webhook',
  });

  // Ensure geo country info is populated if webhook carried top-level or header geo hints
  const fallbackCountryCode =
    normalizedOrder.countryCode ??
    readString(parsed.countryCode) ??
    readString(parsed.country_code);
  const geo = fallbackCountryCode
    ? resolveCountryGeo(fallbackCountryCode, normalizedOrder.countryName)
    : undefined;

  const finalOrder: WhopOrder = {
    ...normalizedOrder,
    brandId: targetBrandId,
    countryCode: geo?.countryCode ?? normalizedOrder.countryCode,
    countryName: geo?.countryName ?? normalizedOrder.countryName,
    source: 'webhook',
  };

  // Persist into analytics.json (marks webhookSynced = true and updates dailySales)
  await recordWhopWebhookOrder(targetBrandId, finalOrder);

  // Atomically update workspace.json: deduplicate orders by id and refresh liveStats & whopStatus
  const nowIso = new Date().toISOString();
  await mutateWorkspace((ws) => {
    const orderMap = new Map<string, WhopOrder>();
    for (const existing of ws.whopOrders) {
      orderMap.set(existing.id, existing);
    }
    orderMap.set(finalOrder.id, finalOrder);

    const dedupedOrders = Array.from(orderMap.values()).sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
    );

    const brandRealOrders = dedupedOrders.filter(
      (order) => order.brandId === targetBrandId && order.source !== 'preview',
    );
    const brandRevenue =
      Math.round(
        brandRealOrders.reduce((sum, order) => sum + (Number(order.amount) || 0), 0) * 100,
      ) / 100;
    const brandSales = brandRealOrders.length;

    const nextBrands = ws.brands.map((brand) => {
      if (brand.id !== targetBrandId) {
        return brand;
      }
      return {
        ...brand,
        liveStats: {
          ...brand.liveStats,
          revenue: brandRevenue,
          whopSales: brandSales,
        },
      };
    });

    const nextWorkspace: WorkspaceData = {
      ...ws,
      brands: nextBrands,
      whopOrders: dedupedOrders,
      whopStatus: {
        ...ws.whopStatus,
        connected: true,
        lastSyncedAt: nowIso,
        error: undefined,
      },
    };

    return { workspace: nextWorkspace, result: true };
  });

  return NextResponse.json({
    ok: true,
    verified,
    event: rawEventType,
    brandId: targetBrandId,
    order: finalOrder,
  });
}
