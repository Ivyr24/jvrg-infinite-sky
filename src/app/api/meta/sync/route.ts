import { NextRequest, NextResponse } from 'next/server';
import { readAnalyticsStore, saveMetaSyncSnapshot } from '@/lib/analytics-store';
import {
  clearRuntimeMetaCredentials,
  fetchMetaSummary,
  getMetaPublicConfigStatus,
  MetaClientError,
  resolveMetaCredentials,
  setRuntimeMetaCredentials,
} from '@/lib/meta-client';
import type { MetaConfigStatus, WorkspaceData } from '@/lib/types';
import { mutateWorkspace, readWorkspace } from '@/lib/workspace-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MISSING_TOKEN_MESSAGE =
  'META_ACCESS_TOKEN não configurado. Informe o token da Meta Graph API para sincronizar visualizações reais.';

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const [workspace, analytics] = await Promise.all([readWorkspace(), readAnalyticsStore()]);
    const requestedBrandId = request.nextUrl.searchParams.get('brandId')?.trim();
    const targetBrandId =
      (requestedBrandId && workspace.brands.some((b) => b.id === requestedBrandId)
        ? requestedBrandId
        : workspace.activeBrandId) || workspace.brands[0]?.id || 'alma-west';

    const savedStatus = analytics.brands[targetBrandId]?.meta?.status;
    const publicConfig = getMetaPublicConfigStatus();

    const status: MetaConfigStatus = {
      connected: publicConfig.configured ? Boolean(savedStatus?.connected) : false,
      source: publicConfig.source,
      instagramUsername: savedStatus?.instagramUsername,
      facebookPageName: savedStatus?.facebookPageName,
      lastSyncedAt: savedStatus?.lastSyncedAt,
      error: savedStatus?.error,
    };

    return NextResponse.json({
      ...status,
      configured: publicConfig.configured,
      hasIgAccountId: publicConfig.hasIgAccountId,
      hasFbPageId: publicConfig.hasFbPageId,
    });
  } catch {
    return NextResponse.json(
      {
        connected: false,
        source: 'none',
        configured: false,
        hasIgAccountId: false,
        hasFbPageId: false,
        error: 'Não foi possível consultar o status da integração Meta.',
      },
      { status: 200 },
    );
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  let rawBody: unknown = {};
  const rawText = await request.text().catch(() => '');
  if (rawText.trim().length > 0) {
    try {
      rawBody = JSON.parse(rawText);
    } catch {
      return NextResponse.json(
        {
          synced: false,
          message: 'Corpo JSON inválido na sincronização Meta.',
        },
        { status: 400 },
      );
    }
  }

  const body = isRecord(rawBody) ? rawBody : {};
  const bodyAccessToken =
    typeof body.accessToken === 'string' && body.accessToken.trim().length > 0
      ? body.accessToken.trim()
      : undefined;
  const bodyIgAccountId =
    typeof body.igAccountId === 'string' && body.igAccountId.trim().length > 0
      ? body.igAccountId.trim()
      : undefined;
  const bodyFbPageId =
    typeof body.fbPageId === 'string' && body.fbPageId.trim().length > 0
      ? body.fbPageId.trim()
      : undefined;
  const bodyBrandId =
    typeof body.brandId === 'string' && body.brandId.trim().length > 0
      ? body.brandId.trim()
      : undefined;
  const clearKey = body.clearKey === true;

  const initialWorkspace = await readWorkspace();
  const targetBrand =
    (bodyBrandId ? initialWorkspace.brands.find((b) => b.id === bodyBrandId) : undefined) ??
    initialWorkspace.brands.find((b) => b.id === initialWorkspace.activeBrandId) ??
    initialWorkspace.brands[0];

  if (clearKey) {
    clearRuntimeMetaCredentials();
    const publicConfig = getMetaPublicConfigStatus();
    const clearedStatus: MetaConfigStatus = {
      connected: false,
      source: publicConfig.source,
      error: undefined,
    };

    await saveMetaSyncSnapshot(targetBrand.id, {
      status: clearedStatus,
      dailyPoints: [],
    });

    return NextResponse.json({
      synced: false,
      status: clearedStatus,
      configured: publicConfig.configured,
      hasIgAccountId: publicConfig.hasIgAccountId,
      hasFbPageId: publicConfig.hasFbPageId,
      message: 'Credenciais Meta em memória removidas.',
    });
  }

  const credentials = resolveMetaCredentials({
    accessToken: bodyAccessToken,
    igAccountId: bodyIgAccountId,
    fbPageId: bodyFbPageId,
  });

  if (!credentials.accessToken) {
    const missingStatus: MetaConfigStatus = {
      connected: false,
      source: 'none',
      error: undefined,
    };
    return NextResponse.json({
      synced: false,
      status: missingStatus,
      configured: false,
      hasIgAccountId: Boolean(credentials.igAccountId),
      hasFbPageId: Boolean(credentials.fbPageId),
      message: MISSING_TOKEN_MESSAGE,
    });
  }

  if (!credentials.igAccountId && !credentials.fbPageId) {
    const message =
      'Informe pelo menos o ID da conta Instagram Business ou o ID da Página do Facebook.';
    return NextResponse.json({
      synced: false,
      status: {
        connected: false,
        source: credentials.source,
        error: message,
      },
      configured: true,
      hasIgAccountId: false,
      hasFbPageId: false,
      message,
      error: message,
    });
  }

  try {
    const summary = await fetchMetaSummary({
      accessToken: credentials.accessToken,
      igAccountId: credentials.igAccountId,
      fbPageId: credentials.fbPageId,
      brandId: targetBrand.id,
    });

    // Store runtime credentials strictly in server memory (never written to disk or echoed)
    if (bodyAccessToken || bodyIgAccountId || bodyFbPageId) {
      setRuntimeMetaCredentials({
        accessToken: bodyAccessToken,
        igAccountId: bodyIgAccountId,
        fbPageId: bodyFbPageId,
      });
    }

    const metaStatus: MetaConfigStatus = {
      connected: true,
      source: credentials.source,
      instagramUsername: summary.instagramUsername,
      facebookPageName: summary.facebookPageName,
      lastSyncedAt: summary.syncedAt,
      error: undefined,
    };

    await saveMetaSyncSnapshot(targetBrand.id, {
      status: metaStatus,
      instagramFollowers: summary.instagramFollowers,
      facebookFollowers: summary.facebookFollowers,
      dailyPoints: summary.dailyPoints,
      topVideos: summary.topVideos,
    });

    const { workspace } = await mutateWorkspace((ws) => {
      const nextBrands = ws.brands.map((brand) => {
        if (brand.id !== targetBrand.id) {
          return brand;
        }
        return {
          ...brand,
          liveStats: {
            ...brand.liveStats,
            views: summary.views30d,
            instagramFollowers:
              summary.instagramFollowers > 0
                ? summary.instagramFollowers
                : brand.liveStats.instagramFollowers,
          },
        };
      });

      const nextWorkspace: WorkspaceData = {
        ...ws,
        brands: nextBrands,
      };
      return { workspace: nextWorkspace, result: true };
    });

    const publicConfig = getMetaPublicConfigStatus();

    return NextResponse.json({
      synced: true,
      workspace,
      status: metaStatus,
      configured: publicConfig.configured,
      hasIgAccountId: publicConfig.hasIgAccountId,
      hasFbPageId: publicConfig.hasFbPageId,
      summary: {
        totalViews: summary.totalViews,
        views30d: summary.views30d,
        instagramViews: summary.instagramViews,
        facebookViews: summary.facebookViews,
        instagramFollowers: summary.instagramFollowers,
        facebookFollowers: summary.facebookFollowers,
        daysSynced: summary.dailyPoints.length,
        videosSynced: summary.topVideos.length,
      },
      message: `Meta sincronizada (${summary.views30d.toLocaleString('pt-BR')} views · ${summary.instagramFollowers.toLocaleString('pt-BR')} seguidores IG).`,
    });
  } catch (error) {
    const message =
      error instanceof MetaClientError
        ? error.message
        : 'Não foi possível sincronizar com a Meta Graph API no momento.';

    const publicConfig = getMetaPublicConfigStatus();
    const failedStatus: MetaConfigStatus = {
      connected: false,
      source: publicConfig.source,
      error: message,
    };

    await saveMetaSyncSnapshot(targetBrand.id, {
      status: failedStatus,
      dailyPoints: [],
    }).catch(() => undefined);

    return NextResponse.json({
      synced: false,
      status: failedStatus,
      configured: publicConfig.configured,
      hasIgAccountId: publicConfig.hasIgAccountId,
      hasFbPageId: publicConfig.hasFbPageId,
      message,
      error: message,
    });
  }
}
