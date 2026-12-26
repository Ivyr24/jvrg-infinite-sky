import { NextRequest, NextResponse } from 'next/server';
import { readAnalyticsStore, saveMetaSyncSnapshot } from '@/lib/analytics-store';
import { requireAuthSession, verifySameOrigin } from '@/lib/auth-guard';
import {
  clearPersistedMetaCredentials,
  clearPersistedMetaDiagnostics,
  fetchMetaSummary,
  getMetaPublicConfigStatusAsync,
  isDirectInstagramToken,
  maybeRefreshInstagramToken,
  MetaClientError,
  readPersistedMetaDiagnostics,
  resolveMetaCredentialsAsync,
  savePersistedMetaCredentials,
  savePersistedMetaDiagnostics,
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
  const auth = await requireAuthSession(request);
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const [workspace, analytics] = await Promise.all([readWorkspace(), readAnalyticsStore()]);
    const requestedBrandId = request.nextUrl.searchParams.get('brandId')?.trim();
    const targetBrandId =
      (requestedBrandId && workspace.brands.some((b) => b.id === requestedBrandId)
        ? requestedBrandId
        : workspace.activeBrandId) || workspace.brands[0]?.id || 'alma-west';

    const savedStatus = analytics.brands[targetBrandId]?.meta?.status;
    const [publicConfig, diagnostics] = await Promise.all([
      getMetaPublicConfigStatusAsync(),
      readPersistedMetaDiagnostics(targetBrandId),
    ]);

    const status: MetaConfigStatus = {
      connected: publicConfig.configured ? (savedStatus?.connected ?? true) : false,
      source: publicConfig.source,
      instagramUsername: savedStatus?.instagramUsername,
      facebookPageName: savedStatus?.facebookPageName,
      lastSyncedAt: savedStatus?.lastSyncedAt,
      error: savedStatus?.error,
    };

    const igLinked =
      diagnostics?.igLinked ??
      Boolean(savedStatus?.instagramUsername || publicConfig.hasIgAccountId);

    return NextResponse.json(
      {
        ...status,
        configured: publicConfig.configured,
        hasIgAccountId: publicConfig.hasIgAccountId,
        hasFbPageId: publicConfig.hasFbPageId,
        missingPermissions: publicConfig.configured
          ? (diagnostics?.missingPermissions ?? [])
          : [],
        warning: publicConfig.configured ? diagnostics?.warning : undefined,
        igLinked: publicConfig.configured ? igLinked : false,
      },
      { headers: { 'Cache-Control': 'no-store, private' } },
    );
  } catch {
    return NextResponse.json(
      {
        connected: false,
        source: 'none',
        configured: false,
        hasIgAccountId: false,
        hasFbPageId: false,
        missingPermissions: [],
        warning: undefined,
        igLinked: false,
        error: 'Não foi possível consultar o status da integração Meta.',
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
    await Promise.all([
      clearPersistedMetaCredentials(),
      clearPersistedMetaDiagnostics(targetBrand.id),
    ]);
    const publicConfig = await getMetaPublicConfigStatusAsync();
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
      missingPermissions: [],
      warning: undefined,
      igLinked: false,
      message: 'Credenciais Meta removidas.',
    });
  }

  // Treat as Instagram-only update when token starts with IG... OR when user passes
  // a Unified Login SUAT EAA... token with Instagram Business ID and NO Facebook Page ID!
  const isTypedIgDirect =
    isDirectInstagramToken(bodyAccessToken) ||
    Boolean(bodyAccessToken && bodyIgAccountId && !bodyFbPageId);
  const credentials = await resolveMetaCredentialsAsync({
    accessToken: isTypedIgDirect ? undefined : bodyAccessToken,
    igDirectToken: isTypedIgDirect ? bodyAccessToken : undefined,
    igAccountId: bodyIgAccountId,
    fbPageId: bodyFbPageId,
  });

  if (!credentials.accessToken && !credentials.igDirectToken) {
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

  const hasIgDirect = Boolean(credentials.igDirectToken);
  if (!hasIgDirect && !credentials.igAccountId && !credentials.fbPageId) {
    const message =
      'Informe um Token do Instagram (Login do Instagram, começa com IG...), ou pelo menos o ID da conta Instagram Business ou da Página do Facebook.';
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
    const effectiveIgDirectToken = credentials.igDirectToken
      ? await maybeRefreshInstagramToken(credentials.igDirectToken, credentials.igTokenUpdatedAt)
      : undefined;

    const summary = await fetchMetaSummary({
      accessToken: credentials.accessToken,
      igDirectToken: effectiveIgDirectToken,
      igAccountId: credentials.igAccountId,
      fbPageId: credentials.fbPageId,
      brandId: targetBrand.id,
    });

    // Preserve previously saved Facebook data if Facebook Page sync temporarily returned 0
    // (e.g. Page momentarily disabled or expired FB token) while Instagram synced cleanly!
    const existingAnalytics = await readAnalyticsStore().catch(() => null);
    const prevMeta = existingAnalytics?.brands[targetBrand.id]?.meta;
    const fbSyncReturnedData = summary.facebookFollowers > 0 || summary.facebookViews > 0;
    const prevHadFbData = Boolean(
      prevMeta &&
        (prevMeta.facebookFollowers > 0 ||
          prevMeta.dailyPoints.some((p) => p.facebookViews > 0)),
    );

    let mergedDailyPoints = summary.dailyPoints;
    let mergedTopVideos = summary.topVideos;
    let mergedFacebookFollowers = summary.facebookFollowers;
    let mergedFacebookPageName = summary.facebookPageName;
    let mergedViews30d = summary.views30d;
    let mergedTotalViews = summary.totalViews;
    let mergedFacebookViews = summary.facebookViews;

    if (!fbSyncReturnedData && prevHadFbData && prevMeta) {
      mergedFacebookFollowers = prevMeta.facebookFollowers;
      mergedFacebookPageName = prevMeta.status?.facebookPageName ?? summary.facebookPageName;

      const byDate = new Map(summary.dailyPoints.map((p) => [p.date, { ...p }]));
      for (const prevPt of prevMeta.dailyPoints) {
        if (prevPt.facebookViews <= 0 && prevPt.facebookReach <= 0) continue;
        const curr = byDate.get(prevPt.date);
        if (curr) {
          curr.facebookViews = prevPt.facebookViews;
          curr.facebookReach = Math.max(curr.facebookReach, prevPt.facebookReach);
          curr.totalViews = curr.instagramViews + curr.facebookViews;
        } else {
          byDate.set(prevPt.date, {
            ...prevPt,
            instagramViews: 0,
            instagramReach: 0,
            totalViews: prevPt.facebookViews,
          });
        }
      }
      mergedDailyPoints = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));

      const prevFbVideos = (prevMeta.topVideos ?? []).filter((v) => v.platform === 'facebook');
      const seenIds = new Set(summary.topVideos.map((v) => v.id));
      mergedTopVideos = [
        ...summary.topVideos,
        ...prevFbVideos.filter((v) => !seenIds.has(v.id)),
      ]
        .sort((a, b) => b.views - a.views || b.likes - a.likes)
        .slice(0, 12);

      mergedFacebookViews = mergedDailyPoints.reduce((s, p) => s + p.facebookViews, 0);
      mergedTotalViews = summary.instagramViews + mergedFacebookViews;
      const nowCutoff = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
      const fb30d = mergedDailyPoints
        .filter((p) => p.date >= nowCutoff)
        .reduce((s, p) => s + p.facebookViews, 0);
      const ig30d = summary.views30d;
      mergedViews30d = ig30d + fb30d;
    }

    // Persist BOTH Facebook and Instagram Direct credentials independently in KV!
    // Never overwrite or erase the Facebook Page connection when adding an IG token.
    const effectiveIgIdToSave =
      bodyIgAccountId ??
      (hasIgDirect || !credentials.igAccountId ? summary.discoveredIgAccountId : undefined);
    if (bodyAccessToken || effectiveIgIdToSave || bodyFbPageId) {
      await savePersistedMetaCredentials({
        accessToken: isTypedIgDirect ? undefined : bodyAccessToken,
        igDirectToken: isTypedIgDirect ? bodyAccessToken : undefined,
        igAccountId: effectiveIgIdToSave,
        fbPageId: bodyFbPageId,
      });
    }

    const metaStatus: MetaConfigStatus = {
      connected: true,
      source: credentials.source,
      instagramUsername: summary.instagramUsername,
      facebookPageName: mergedFacebookPageName,
      lastSyncedAt: summary.syncedAt,
      error: undefined,
    };

    await Promise.all([
      saveMetaSyncSnapshot(targetBrand.id, {
        status: metaStatus,
        instagramFollowers: summary.instagramFollowers,
        facebookFollowers: mergedFacebookFollowers,
        dailyPoints: mergedDailyPoints,
        topVideos: mergedTopVideos,
      }),
      savePersistedMetaDiagnostics(targetBrand.id, {
        missingPermissions: summary.missingPermissions,
        warning: summary.warning,
        igLinked: summary.igLinked,
        discoveredIgAccountId: summary.discoveredIgAccountId,
        discoveredIgUsername: summary.instagramUsername,
      }),
    ]);

    const { workspace } = await mutateWorkspace((ws) => {
      const nextBrands = ws.brands.map((brand) => {
        if (brand.id !== targetBrand.id) {
          return brand;
        }
        return {
          ...brand,
          liveStats: {
            ...brand.liveStats,
            views: mergedViews30d,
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

    const publicConfig = await getMetaPublicConfigStatusAsync();

    const statParts: string[] = [
      `${mergedViews30d.toLocaleString('pt-BR')} views`,
    ];
    if (mergedFacebookFollowers > 0) {
      statParts.push(`${mergedFacebookFollowers.toLocaleString('pt-BR')} seg. FB`);
    }
    if (summary.instagramFollowers > 0) {
      statParts.push(`${summary.instagramFollowers.toLocaleString('pt-BR')} seg. IG`);
    }
    const baseMessage = `Meta sincronizada (${statParts.join(' · ')}).`;

    return NextResponse.json({
      synced: true,
      workspace,
      status: metaStatus,
      configured: publicConfig.configured,
      hasIgAccountId: publicConfig.hasIgAccountId,
      hasFbPageId: publicConfig.hasFbPageId,
      missingPermissions: summary.missingPermissions,
      warning: summary.warning,
      igLinked: summary.igLinked,
      summary: {
        totalViews: mergedTotalViews,
        views30d: mergedViews30d,
        instagramViews: summary.instagramViews,
        facebookViews: mergedFacebookViews,
        instagramFollowers: summary.instagramFollowers,
        facebookFollowers: mergedFacebookFollowers,
        daysSynced: mergedDailyPoints.length,
        videosSynced: mergedTopVideos.length,
      },
      message:
        summary.warning && summary.views30d === 0
          ? summary.warning
          : baseMessage,
    });
  } catch (error) {
    const message =
      error instanceof MetaClientError
        ? error.message
        : 'Não foi possível sincronizar com a Meta Graph API no momento.';

    const publicConfig = await getMetaPublicConfigStatusAsync();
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
      missingPermissions: [],
      warning: undefined,
      igLinked: false,
      message,
      error: message,
    });
  }
}
