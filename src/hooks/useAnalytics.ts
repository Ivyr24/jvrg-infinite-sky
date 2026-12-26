'use client';

import * as React from 'react';
import { buildPreviewAnalyticsSnapshot } from '@/data/preview-analytics';
import type {
  AnalyticsSnapshot,
  BrandProject,
  DataMode,
  MetaConfigStatus,
  TimeframeKey,
} from '@/lib/types';

export interface UseAnalyticsParams {
  brandId: string;
  dataMode: DataMode;
  brand?: BrandProject;
}

export interface SyncMetaOptions {
  accessToken?: string;
  igAccountId?: string;
  fbPageId?: string;
  clearKey?: boolean;
}

export interface MetaSyncFeedback {
  synced: boolean;
  message: string;
  at: string;
}

export interface SyncMetaResult {
  synced: boolean;
  message: string;
  status?: MetaConfigStatus;
}

export interface TestTrafficPingResult {
  ok: boolean;
  countryCode: string;
  message: string;
}

export interface UseAnalyticsReturn {
  timeframe: TimeframeKey;
  setTimeframe: (tf: TimeframeKey) => void;
  snapshot: AnalyticsSnapshot | null;
  isLoading: boolean;
  isSyncingMeta: boolean;
  isSendingPing: boolean;
  metaFeedback: MetaSyncFeedback | null;
  error: string | null;
  clearMetaFeedback: () => void;
  refreshAnalytics: () => Promise<void>;
  syncMeta: (options?: SyncMetaOptions) => Promise<SyncMetaResult>;
  sendTestTrafficPing: (countryCode?: string) => Promise<TestTrafficPingResult>;
}

const LIVE_AUTO_REFRESH_MS = 60_000;

function handleUnauthorizedResponse(response: Response): boolean {
  if (response.status === 401) {
    if (typeof window !== 'undefined') {
      window.location.replace('/login');
    }
    return true;
  }
  return false;
}

function isAnalyticsSnapshot(value: unknown): value is AnalyticsSnapshot {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.brandId === 'string' &&
    typeof record.timeframe === 'string' &&
    (record.mode === 'live' || record.mode === 'preview') &&
    Boolean(record.meta) &&
    Boolean(record.whop) &&
    Boolean(record.traffic)
  );
}

function buildEmptyLiveSnapshot(
  brandId: string,
  timeframe: TimeframeKey,
): AnalyticsSnapshot {
  return {
    brandId,
    timeframe,
    mode: 'live',
    meta: {
      status: {
        connected: false,
        source: 'none',
      },
      totalViews: 0,
      instagramViews: 0,
      facebookViews: 0,
      viewsDeltaPct: 0,
      instagramFollowers: 0,
      facebookFollowers: 0,
      series: [],
      topVideos: [],
    },
    whop: {
      status: {
        connected: false,
        mode: 'live',
        source: 'none',
      },
      webhookSynced: false,
      totalRevenue: 0,
      totalOrders: 0,
      aov: 0,
      checkoutConversionRate: 0,
      revenueDeltaPct: 0,
      series: [],
      recentOrders: [],
    },
    traffic: {
      totalVisits: 0,
      uniqueVisitors: 0,
      liveOnlineEstimate: 0,
      visitsDeltaPct: 0,
      topSources: [],
      regions: [],
    },
    updatedAt: new Date().toISOString(),
  };
}

export function useAnalytics({
  brandId,
  dataMode,
  brand,
}: UseAnalyticsParams): UseAnalyticsReturn {
  const [timeframe, setTimeframe] = React.useState<TimeframeKey>('30d');
  const [snapshot, setSnapshot] = React.useState<AnalyticsSnapshot | null>(
    () => {
      if (dataMode === 'preview' && brand) {
        return buildPreviewAnalyticsSnapshot(brand, '30d');
      }
      return null;
    },
  );
  const [isLoading, setIsLoading] = React.useState<boolean>(
    !(dataMode === 'preview' && brand),
  );
  const [isSyncingMeta, setIsSyncingMeta] = React.useState(false);
  const [isSendingPing, setIsSendingPing] = React.useState(false);
  const [metaFeedback, setMetaFeedback] =
    React.useState<MetaSyncFeedback | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const isMountedRef = React.useRef(true);
  const activeAbortRef = React.useRef<AbortController | null>(null);
  const fetchSeqRef = React.useRef(0);
  const brandRef = React.useRef<BrandProject | undefined>(brand);
  brandRef.current = brand;

  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      activeAbortRef.current?.abort();
    };
  }, []);

  const fetchSnapshot = React.useCallback(
    async (options?: { silent?: boolean; signal?: AbortSignal }) => {
      const silent = options?.silent ?? false;
      const seq = ++fetchSeqRef.current;

      let localController: AbortController | null = null;
      if (!options?.signal) {
        activeAbortRef.current?.abort();
        localController = new AbortController();
        activeAbortRef.current = localController;
      }
      const signal = options?.signal ?? localController?.signal;

      if (!silent && isMountedRef.current) {
        setIsLoading(true);
      }

      try {
        const params = new URLSearchParams({
          brandId,
          timeframe,
          mode: dataMode,
        });
        const response = await fetch(`/api/analytics?${params.toString()}`, {
          cache: 'no-store',
          credentials: 'same-origin',
          signal,
        });

        if (handleUnauthorizedResponse(response)) {
          return;
        }

        if (!response.ok) {
          let message = 'Não foi possível carregar os dados analíticos.';
          try {
            const payload = (await response.json()) as { error?: string };
            if (payload.error) message = payload.error;
          } catch {
            // Keep default message
          }
          if (isMountedRef.current && seq === fetchSeqRef.current) {
            setError(message);
          }
          return;
        }

        const data: unknown = await response.json();
        if (
          isMountedRef.current &&
          seq === fetchSeqRef.current &&
          isAnalyticsSnapshot(data)
        ) {
          setSnapshot(data);
          setError(null);
        }
      } catch (err) {
        if (signal?.aborted) return;
        const message =
          err instanceof Error
            ? err.message
            : 'Erro de conexão ao buscar analytics.';
        if (isMountedRef.current && seq === fetchSeqRef.current) {
          setError(message);
          setSnapshot((prev) => {
            if (prev && prev.brandId === brandId && prev.mode === dataMode) {
              return prev;
            }
            if (dataMode === 'preview' && brandRef.current) {
              return buildPreviewAnalyticsSnapshot(brandRef.current, timeframe);
            }
            return buildEmptyLiveSnapshot(brandId, timeframe);
          });
        }
      } finally {
        if (isMountedRef.current && seq === fetchSeqRef.current) {
          setIsLoading(false);
        }
      }
    },
    [brandId, dataMode, timeframe],
  );

  // Instant zero-flicker preview seed + fresh server fetch whenever brandId, timeframe, or dataMode changes
  React.useEffect(() => {
    if (dataMode === 'preview' && brandRef.current) {
      setSnapshot(buildPreviewAnalyticsSnapshot(brandRef.current, timeframe));
    }

    const controller = new AbortController();
    activeAbortRef.current?.abort();
    activeAbortRef.current = controller;

    void fetchSnapshot({
      silent: dataMode === 'preview' && Boolean(brandRef.current),
      signal: controller.signal,
    });

    return () => {
      controller.abort();
    };
  }, [brandId, dataMode, timeframe, fetchSnapshot]);

  // Auto-refresh every 60s when in Live mode and Meta or Whop is connected
  const shouldAutoRefresh =
    dataMode === 'live' &&
    Boolean(
      snapshot?.meta.status.connected ||
        snapshot?.whop.status.connected ||
        snapshot?.whop.webhookSynced,
    );

  React.useEffect(() => {
    if (!shouldAutoRefresh) return;

    const timer = window.setInterval(() => {
      void fetchSnapshot({ silent: true });
    }, LIVE_AUTO_REFRESH_MS);

    return () => {
      window.clearInterval(timer);
    };
  }, [shouldAutoRefresh, fetchSnapshot]);

  const refreshAnalytics = React.useCallback(async () => {
    await fetchSnapshot({ silent: false });
  }, [fetchSnapshot]);

  const clearMetaFeedback = React.useCallback(() => {
    setMetaFeedback(null);
  }, []);

  const syncMeta = React.useCallback(
    async (options: SyncMetaOptions = {}): Promise<SyncMetaResult> => {
      if (isMountedRef.current) {
        setIsSyncingMeta(true);
        setError(null);
      }

      try {
        const body: Record<string, unknown> = { brandId };
        if (options.clearKey) {
          body.clearKey = true;
        } else {
          if (options.accessToken?.trim()) {
            body.accessToken = options.accessToken.trim();
          }
          if (options.igAccountId?.trim()) {
            body.igAccountId = options.igAccountId.trim();
          }
          if (options.fbPageId?.trim()) {
            body.fbPageId = options.fbPageId.trim();
          }
        }

        const response = await fetch('/api/meta/sync', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });

        if (handleUnauthorizedResponse(response)) {
          return { synced: false, message: 'Sessão expirada.' };
        }

        const payload = (await response.json().catch(() => ({}))) as {
          synced?: boolean;
          message?: string;
          error?: string;
          status?: MetaConfigStatus;
        };

        const synced = Boolean(payload.synced);
        const message =
          payload.message ??
          payload.error ??
          (synced
            ? 'Meta sincronizada com sucesso.'
            : 'Não foi possível sincronizar com a Meta.');

        if (isMountedRef.current) {
          setMetaFeedback({
            synced,
            message,
            at: new Date().toISOString(),
          });
        }

        await fetchSnapshot({ silent: true });
        return { synced, message, status: payload.status };
      } catch {
        const message = 'Erro de conexão ao sincronizar a API da Meta.';
        if (isMountedRef.current) {
          setMetaFeedback({
            synced: false,
            message,
            at: new Date().toISOString(),
          });
        }
        return { synced: false, message };
      } finally {
        if (isMountedRef.current) {
          setIsSyncingMeta(false);
        }
      }
    },
    [brandId, fetchSnapshot],
  );

  const sendTestTrafficPing = React.useCallback(
    async (countryCode?: string): Promise<TestTrafficPingResult> => {
      const targetCountry = (countryCode ?? 'BR').trim().toUpperCase() || 'BR';
      if (isMountedRef.current) {
        setIsSendingPing(true);
        setError(null);
      }

      try {
        const response = await fetch('/api/traffic/track', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            brandId,
            countryCode: targetCountry,
            source: 'Instagram',
            event: 'pageview',
          }),
        });

        if (handleUnauthorizedResponse(response)) {
          return {
            ok: false,
            countryCode: targetCountry,
            message: 'Sessão expirada.',
          };
        }

        if (!response.ok) {
          const message = 'Não foi possível registrar a visita de teste.';
          if (isMountedRef.current) {
            setError(message);
          }
          return { ok: false, countryCode: targetCountry, message };
        }

        await fetchSnapshot({ silent: true });
        return {
          ok: true,
          countryCode: targetCountry,
          message: `Visita de teste registrada (${targetCountry} · Instagram).`,
        };
      } catch {
        const message = 'Erro de conexão ao enviar ping de teste.';
        if (isMountedRef.current) {
          setError(message);
        }
        return { ok: false, countryCode: targetCountry, message };
      } finally {
        if (isMountedRef.current) {
          setIsSendingPing(false);
        }
      }
    },
    [brandId, fetchSnapshot],
  );

  return {
    timeframe,
    setTimeframe,
    snapshot,
    isLoading,
    isSyncingMeta,
    isSendingPing,
    metaFeedback,
    error,
    clearMetaFeedback,
    refreshAnalytics,
    syncMeta,
    sendTestTrafficPing,
  };
}

export default useAnalytics;
