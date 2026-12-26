import { NextRequest, NextResponse } from 'next/server';
import { buildPreviewAnalyticsSnapshot } from '@/data/preview-analytics';
import { buildLiveAnalyticsSnapshot } from '@/lib/analytics-store';
import { requireAuthSession } from '@/lib/auth-guard';
import { getMetaPublicConfigStatusAsync } from '@/lib/meta-client';
import type { AnalyticsSnapshot, DataMode, TimeframeKey } from '@/lib/types';
import { getWhopPublicConfigStatusAsync } from '@/lib/whop-client';
import { readWorkspace } from '@/lib/workspace-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VALID_TIMEFRAMES = new Set<TimeframeKey>(['1d', '7d', '30d', '1y']);

function parseTimeframe(raw: string | null): TimeframeKey {
  const normalized = (raw ?? '').trim().toLowerCase() as TimeframeKey;
  return VALID_TIMEFRAMES.has(normalized) ? normalized : '30d';
}

function parseMode(raw: string | null, fallback: DataMode): DataMode {
  const normalized = (raw ?? '').trim().toLowerCase();
  if (normalized === 'preview' || normalized === 'live') {
    return normalized;
  }
  return fallback;
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAuthSession(request);
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const workspace = await readWorkspace();
    const searchParams = request.nextUrl.searchParams;

    const requestedBrandId = searchParams.get('brandId')?.trim();
    const brand =
      (requestedBrandId
        ? workspace.brands.find((b) => b.id === requestedBrandId)
        : undefined) ??
      workspace.brands.find((b) => b.id === workspace.activeBrandId) ??
      workspace.brands[0];

    const timeframe = parseTimeframe(searchParams.get('timeframe'));
    const mode = parseMode(searchParams.get('mode'), workspace.dataMode);

    const [whopPublic, metaPublic] = await Promise.all([
      getWhopPublicConfigStatusAsync(),
      getMetaPublicConfigStatusAsync(),
    ]);

    if (mode === 'preview') {
      const preview = buildPreviewAnalyticsSnapshot(brand, timeframe);
      const snapshot: AnalyticsSnapshot = {
        ...preview,
        mode: 'preview',
        meta: {
          ...preview.meta,
          status: {
            ...preview.meta.status,
            source: metaPublic.configured ? metaPublic.source : preview.meta.status.source,
          },
        },
        whop: {
          ...preview.whop,
          status: {
            ...preview.whop.status,
            mode: 'preview',
            source: whopPublic.configured ? whopPublic.source : preview.whop.status.source,
          },
        },
      };

      return NextResponse.json(snapshot, {
        headers: { 'Cache-Control': 'no-store' },
      });
    }

    const live = await buildLiveAnalyticsSnapshot(brand.id, timeframe, workspace);
    const snapshot: AnalyticsSnapshot = {
      ...live,
      mode: 'live',
      meta: {
        ...live.meta,
        status: {
          ...live.meta.status,
          source: metaPublic.source,
          connected: metaPublic.configured ? true : false,
        },
      },
      whop: {
        ...live.whop,
        status: {
          ...live.whop.status,
          mode: 'live',
          source: whopPublic.source,
          connected: whopPublic.configured || live.whop.webhookSynced ? true : false,
        },
      },
    };

    return NextResponse.json(snapshot, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch {
    return NextResponse.json(
      { error: 'Não foi possível carregar os dados analíticos no momento.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
