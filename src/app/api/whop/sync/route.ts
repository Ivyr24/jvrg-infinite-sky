import { NextRequest, NextResponse } from 'next/server';
import { saveWhopAnalyticsSnapshot } from '@/lib/analytics-store';
import { requireAuthSession, verifySameOrigin } from '@/lib/auth-guard';
import type { WhopConfigStatus, WorkspaceData } from '@/lib/types';
import {
  clearPersistedWhopCredentials,
  fetchWhopSummary,
  getWhopPublicConfigStatusAsync,
  resolveWhopCredentialsAsync,
  savePersistedWhopCredentials,
  WhopClientError,
} from '@/lib/whop-client';
import { mutateWorkspace, readWorkspace } from '@/lib/workspace-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MISSING_KEY_MESSAGE =
  'WHOP_API_KEY não configurada. Adicione sua chave para sincronizar vendas reais.';

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

async function buildEffectiveStatus(workspace: WorkspaceData): Promise<{
  whopStatus: WhopConfigStatus;
  configured: boolean;
  hasCompanyId: boolean;
}> {
  const config = await getWhopPublicConfigStatusAsync();
  const whopStatus: WhopConfigStatus = {
    ...workspace.whopStatus,
    mode: workspace.dataMode,
    source: config.source,
    connected: config.configured ? true : false,
  };

  return {
    whopStatus,
    configured: config.configured,
    hasCompanyId: config.hasCompanyId,
  };
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAuthSession(request);
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const workspace = await readWorkspace();
    const { whopStatus, configured, hasCompanyId } = await buildEffectiveStatus(workspace);

    return NextResponse.json(
      {
        ...whopStatus,
        configured,
        hasCompanyId,
      },
      { headers: { 'Cache-Control': 'no-store, private' } },
    );
  } catch {
    return NextResponse.json(
      {
        connected: false,
        mode: 'preview',
        source: 'none',
        configured: false,
        hasCompanyId: false,
        error: 'Não foi possível consultar o status da integração Whop.',
      },
      { status: 200, headers: { 'Cache-Control': 'no-store, private' } },
    );
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAuthSession(request);
  if (!auth.ok) {
    return auth.response;
  }
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      {
        synced: false,
        error: 'Origem da requisição não autorizada.',
        message: 'Origem da requisição não autorizada.',
      },
      { status: 403, headers: { 'Cache-Control': 'no-store, private' } },
    );
  }

  let rawBody: unknown = {};
  const rawText = await request.text().catch(() => '');
  if (rawText.trim().length > 0) {
    try {
      rawBody = JSON.parse(rawText);
    } catch {
      const workspace = await readWorkspace();
      return NextResponse.json(
        {
          workspace,
          synced: false,
          message: 'Corpo JSON inválido na sincronização Whop.',
        },
        { status: 400 },
      );
    }
  }

  const body = isRecord(rawBody) ? rawBody : {};
  const bodyApiKey =
    typeof body.apiKey === 'string' && body.apiKey.trim().length > 0
      ? body.apiKey.trim()
      : undefined;
  const bodyCompanyId =
    typeof body.companyId === 'string' && body.companyId.trim().length > 0
      ? body.companyId.trim()
      : undefined;
  const bodyWebhookSecret =
    typeof body.webhookSecret === 'string' && body.webhookSecret.trim().length > 0
      ? body.webhookSecret.trim()
      : undefined;
  const bodyBrandId =
    typeof body.brandId === 'string' && body.brandId.trim().length > 0
      ? body.brandId.trim()
      : undefined;
  const switchToLive = body.switchToLive === true;
  const clearKey = body.clearKey === true;

  if (clearKey) {
    await clearPersistedWhopCredentials();
    const config = await getWhopPublicConfigStatusAsync();
    const { workspace } = await mutateWorkspace((ws) => ({
      workspace: {
        ...ws,
        whopStatus: {
          ...ws.whopStatus,
          connected: false,
          mode: ws.dataMode,
          source: config.source,
          error: undefined,
        },
      },
      result: true,
    }));

    return NextResponse.json({
      workspace,
      synced: false,
      message: 'Chave Whop removida.',
    });
  }

  const initialWorkspace = await readWorkspace();
  const targetBrand =
    (bodyBrandId ? initialWorkspace.brands.find((b) => b.id === bodyBrandId) : undefined) ??
    initialWorkspace.brands.find((b) => b.id === initialWorkspace.activeBrandId) ??
    initialWorkspace.brands[0];

  const credentials = await resolveWhopCredentialsAsync({
    apiKey: bodyApiKey,
    companyId: bodyCompanyId ?? targetBrand?.whopCompanyId,
  });

  if (!credentials.apiKey) {
    const { workspace } = await mutateWorkspace((ws) => ({
      workspace: {
        ...ws,
        whopStatus: {
          ...ws.whopStatus,
          connected: false,
          mode: ws.dataMode,
          source: 'none',
          error: undefined,
        },
      },
      result: true,
    }));

    return NextResponse.json({
      workspace,
      synced: false,
      message: MISSING_KEY_MESSAGE,
    });
  }

  try {
    const summary = await fetchWhopSummary({
      apiKey: credentials.apiKey,
      companyId: credentials.companyId,
      brandId: targetBrand.id,
    });

    // Persist credentials server-side in KV (survives page refreshes & Worker restarts)
    if (bodyApiKey || bodyCompanyId || bodyWebhookSecret) {
      await savePersistedWhopCredentials({
        apiKey: bodyApiKey,
        companyId: bodyCompanyId,
        webhookSecret: bodyWebhookSecret,
      });
    }

    // Persist 365-day daily sales series & geo-enriched orders into analytics.json
    await saveWhopAnalyticsSnapshot(targetBrand.id, {
      dailySales: summary.dailySeries,
      orders: summary.orders,
    });

    const { workspace } = await mutateWorkspace((ws) => {
      const nextMode = switchToLive ? 'live' : ws.dataMode;
      const otherBrandOrders = ws.whopOrders.filter((order) => order.brandId !== targetBrand.id);

      const nextBrands = ws.brands.map((brand) => {
        if (brand.id !== targetBrand.id) {
          return brand;
        }
        return {
          ...brand,
          whopCompanyId: bodyCompanyId ?? brand.whopCompanyId,
          liveStats: {
            ...brand.liveStats,
            revenue: summary.revenue,
            whopSales: summary.whopSales,
          },
        };
      });

      const nextWorkspace: WorkspaceData = {
        ...ws,
        dataMode: nextMode,
        brands: nextBrands,
        whopOrders: [...summary.orders, ...otherBrandOrders],
        whopStatus: {
          connected: true,
          mode: nextMode,
          companyName: summary.companyName ?? targetBrand.name,
          lastSyncedAt: summary.syncedAt,
          source: credentials.source,
          error: undefined,
        },
      };

      return { workspace: nextWorkspace, result: true };
    });

    return NextResponse.json({
      workspace,
      synced: true,
      dailySeriesCount: summary.dailySeries.length,
      message: `Sincronizado com sucesso (${summary.whopSales} vendas · $${summary.revenue.toLocaleString('en-US')}).`,
    });
  } catch (error) {
    const message =
      error instanceof WhopClientError
        ? error.message
        : 'Não foi possível sincronizar com a API da Whop no momento.';

    const activeConfig = await getWhopPublicConfigStatusAsync();
    const { workspace } = await mutateWorkspace((ws) => ({
      workspace: {
        ...ws,
        whopStatus: {
          ...ws.whopStatus,
          connected: false,
          mode: ws.dataMode,
          source: activeConfig.source,
          error: message,
        },
      },
      result: true,
    }));

    return NextResponse.json({
      workspace,
      synced: false,
      message,
      error: message,
    });
  }
}
