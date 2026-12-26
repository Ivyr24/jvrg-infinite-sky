'use client';

import * as React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Plus, X } from 'lucide-react';
import type { SkyBackdropVariant } from '@/lib/art-system';
import type {
  AnalyticsSnapshot,
  BrandProject,
  CreateBrandPayload,
  DataMode,
  FunnelStats,
  WhopConfigStatus,
  WhopOrder,
} from '@/lib/types';
import {
  cn,
  formatCompact,
  formatCurrency,
  formatNumber,
  formatPercent,
  getBrandStats,
} from '@/lib/utils';
import { useAnalytics } from '@/hooks/useAnalytics';
import { Input, Label } from '@/components/ui/primitives';
import {
  MinimalCard,
  MinimalStatusPill,
} from '@/components/ui/MinimalCard';
import {
  FacebookLogo,
  InstagramLogo,
  WhopLogo,
} from '@/components/icons/BrandLogos';
import { PeriodFilterBar } from '@/components/dashboard/PeriodFilterBar';
import { MetaViewsChart } from '@/components/dashboard/MetaViewsChart';
import { WhopSalesChart } from '@/components/dashboard/WhopSalesChart';
import { WorldTrafficGlobe } from '@/components/dashboard/WorldTrafficGlobe';
import { CreateBrandModal } from '@/components/dashboard/CreateBrandModal';
import type { IntegrationsTab } from '@/components/integrations/IntegrationsModal';

export interface DashboardViewProps {
  brands: BrandProject[];
  activeBrandId: string;
  dataMode: DataMode;
  whopOrders: WhopOrder[];
  onSelectBrand: (brandId: string) => void;
  onOpenBrandInGraph: (brandId: string) => void;
  onOpenBrandPhases: (brandId: string) => void;
  onCreateBrand: (payload: CreateBrandPayload) => Promise<void>;
  onUpdateBrandStats: (brandId: string, patch: Partial<FunnelStats>) => void;
  isCreateModalOpen: boolean;
  onCreateModalOpenChange: (open: boolean) => void;
  whopStatus?: WhopConfigStatus;
  isSyncingWhop?: boolean;
  onSyncWhop?: () => Promise<void> | void;
  onOpenIntegrations?: (tab?: IntegrationsTab) => void;
  analyticsRefreshTrigger?: number;
  skyVariant?: SkyBackdropVariant;
  onSkyVariantChange?: (variant: SkyBackdropVariant) => void;
}

interface InlineEditorDraft {
  revenue: string;
  revenueTarget: string;
  views: string;
  viewsTarget: string;
  whopSales: string;
  videosPosted: string;
  instagramFollowers: string;
  bioClicks: string;
}

function statsToDraft(stats: FunnelStats): InlineEditorDraft {
  return {
    revenue: String(stats.revenue),
    revenueTarget: String(stats.revenueTarget),
    views: String(stats.views),
    viewsTarget: String(stats.viewsTarget),
    whopSales: String(stats.whopSales),
    videosPosted: String(stats.videosPosted),
    instagramFollowers: String(stats.instagramFollowers),
    bioClicks: String(stats.bioClicks),
  };
}

function parseUserNumber(raw: string): number | null {
  const normalized = raw.replace(/[^0-9]/g, '');
  if (normalized === '') return 0;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

function formatDeltaBadge(delta: number): string | null {
  if (!Number.isFinite(delta) || delta === 0) return null;
  const rounded = Math.round(delta * 10) / 10;
  return `${rounded > 0 ? '+' : ''}${rounded}%`;
}

function createFallbackSnapshot(
  brandId: string,
  timeframe: AnalyticsSnapshot['timeframe'],
  dataMode: DataMode,
  whopStatus?: WhopConfigStatus,
  whopOrders: WhopOrder[] = [],
): AnalyticsSnapshot {
  return {
    brandId,
    timeframe,
    mode: dataMode,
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
      status: whopStatus ?? {
        connected: false,
        mode: dataMode,
        source: 'none',
      },
      webhookSynced: false,
      totalRevenue: 0,
      totalOrders: 0,
      aov: 0,
      checkoutConversionRate: 0,
      revenueDeltaPct: 0,
      series: [],
      recentOrders: whopOrders,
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

export function DashboardView({
  brands,
  activeBrandId,
  dataMode,
  whopOrders,
  onSelectBrand,
  onOpenBrandInGraph,
  onOpenBrandPhases,
  onCreateBrand,
  onUpdateBrandStats,
  isCreateModalOpen,
  onCreateModalOpenChange,
  whopStatus,
  isSyncingWhop = false,
  onSyncWhop,
  onOpenIntegrations,
  analyticsRefreshTrigger = 0,
  skyVariant,
  onSkyVariantChange,
}: DashboardViewProps) {
  const [isEditingGoals, setIsEditingGoals] = React.useState(false);

  const featuredBrand = React.useMemo(
    () => brands.find((b) => b.id === activeBrandId) ?? brands[0],
    [brands, activeBrandId],
  );

  const featuredStats = featuredBrand
    ? getBrandStats(featuredBrand, dataMode)
    : null;

  const {
    timeframe,
    setTimeframe,
    snapshot,
    isLoading,
    isSyncingMeta,
    isSendingPing,
    refreshAnalytics,
    syncMeta,
    sendTestTrafficPing,
  } = useAnalytics({
    brandId: featuredBrand?.id ?? activeBrandId,
    dataMode,
    brand: featuredBrand,
  });

  // Re-fetch analytics whenever parent signals a Whop, Meta, or Pixel mutation
  const lastRefreshTriggerRef = React.useRef(analyticsRefreshTrigger);
  React.useEffect(() => {
    if (analyticsRefreshTrigger === lastRefreshTriggerRef.current) return;
    lastRefreshTriggerRef.current = analyticsRefreshTrigger;
    void refreshAnalytics();
  }, [analyticsRefreshTrigger, refreshAnalytics]);

  const [draft, setDraft] = React.useState<InlineEditorDraft>(() =>
    featuredStats
      ? statsToDraft(featuredStats)
      : {
          revenue: '0',
          revenueTarget: '100000',
          views: '0',
          viewsTarget: '1000000',
          whopSales: '0',
          videosPosted: '0',
          instagramFollowers: '0',
          bioClicks: '0',
        },
  );

  const lastContextKeyRef = React.useRef(
    `${featuredBrand?.id ?? ''}:${dataMode}`,
  );

  React.useEffect(() => {
    if (!featuredStats) return;
    const contextKey = `${featuredBrand?.id ?? ''}:${dataMode}`;
    const contextChanged = contextKey !== lastContextKeyRef.current;
    lastContextKeyRef.current = contextKey;

    if (contextChanged) {
      setDraft(statsToDraft(featuredStats));
      return;
    }

    setDraft((prev) => {
      const next: InlineEditorDraft = { ...prev };
      let changed = false;
      const fields: (keyof InlineEditorDraft)[] = [
        'revenue',
        'revenueTarget',
        'views',
        'viewsTarget',
        'whopSales',
        'videosPosted',
        'instagramFollowers',
        'bioClicks',
      ];
      for (const field of fields) {
        if (parseUserNumber(prev[field]) !== featuredStats[field]) {
          next[field] = String(featuredStats[field]);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [featuredBrand?.id, dataMode, featuredStats]);

  const handleFieldChange = (
    field: keyof InlineEditorDraft,
    rawValue: string,
  ) => {
    setDraft((prev) => ({ ...prev, [field]: rawValue }));
    if (!featuredBrand) return;

    const numeric = parseUserNumber(rawValue);
    if (numeric === null) return;

    onUpdateBrandStats(featuredBrand.id, { [field]: numeric });
  };

  const applyQuickPreset = (patch: Partial<FunnelStats>) => {
    if (!featuredBrand) return;
    onUpdateBrandStats(featuredBrand.id, patch);
  };

  const resolvedSnapshot = React.useMemo<AnalyticsSnapshot>(() => {
    const base =
      snapshot ??
      createFallbackSnapshot(
        featuredBrand?.id ?? activeBrandId,
        timeframe,
        dataMode,
        whopStatus,
        whopOrders,
      );

    if (!whopStatus) return base;
    return {
      ...base,
      whop: {
        ...base.whop,
        status: {
          ...base.whop.status,
          connected: base.whop.status.connected || whopStatus.connected,
          companyName: base.whop.status.companyName ?? whopStatus.companyName,
          lastSyncedAt:
            base.whop.status.lastSyncedAt ?? whopStatus.lastSyncedAt,
          source:
            base.whop.status.source !== 'none'
              ? base.whop.status.source
              : whopStatus.source,
        },
      },
    };
  }, [
    snapshot,
    featuredBrand?.id,
    activeBrandId,
    timeframe,
    dataMode,
    whopStatus,
    whopOrders,
  ]);

  const metaConnected = resolvedSnapshot.meta.status.connected;
  const whopConnected = resolvedSnapshot.whop.status.connected;
  const webhookSynced = resolvedSnapshot.whop.webhookSynced;
  const isAnySyncing = isLoading || isSyncingWhop || isSyncingMeta;

  const handleSyncAll = React.useCallback(async () => {
    const tasks: Promise<unknown>[] = [];

    if (dataMode === 'live') {
      if (onSyncWhop && (whopConnected || whopStatus?.source !== 'none')) {
        tasks.push(Promise.resolve(onSyncWhop()));
      }
      if (metaConnected) {
        tasks.push(syncMeta({}));
      }
    }

    if (tasks.length > 0) {
      await Promise.allSettled(tasks);
    }

    await refreshAnalytics();
  }, [
    dataMode,
    onSyncWhop,
    whopConnected,
    whopStatus?.source,
    metaConnected,
    syncMeta,
    refreshAnalytics,
  ]);

  if (!featuredBrand || !featuredStats) {
    return (
      <div className="mx-auto flex max-w-[1380px] flex-col items-center justify-center px-6 pt-24 pb-32 text-center sm:px-8">
        <MinimalCard padding="lg" className="max-w-md">
          <p className="text-[22px] font-semibold tracking-[-0.03em] text-[#141519]">
            Nenhuma marca cadastrada ainda.
          </p>
          <p className="mt-1.5 text-[13px] leading-relaxed text-slate-500">
            Crie sua primeira marca para acompanhar visualizações Meta,
            faturamento Whop e tráfego global no globo 3D.
          </p>
          <button
            type="button"
            onClick={() => onCreateModalOpenChange(true)}
            className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#141519] px-5 py-2.5 text-[13px] font-semibold tracking-[-0.01em] text-white transition-colors hover:bg-[#2052E8]"
          >
            <Plus className="h-4 w-4" />
            Adicionar nova marca
          </button>
        </MinimalCard>

        {isCreateModalOpen ? (
          <CreateBrandModal
            open={isCreateModalOpen}
            onOpenChange={onCreateModalOpenChange}
            onCreateBrand={onCreateBrand}
          />
        ) : null}
      </div>
    );
  }

  const viewsDelta = formatDeltaBadge(resolvedSnapshot.meta.viewsDeltaPct);
  const revenueDelta = formatDeltaBadge(resolvedSnapshot.whop.revenueDeltaPct);
  const visitsDelta = formatDeltaBadge(resolvedSnapshot.traffic.visitsDeltaPct);

  return (
    <div className="mx-auto w-full max-w-[1380px] px-4 pt-14 pb-[96px] lg:px-6">
      <div className="space-y-4">
        {/* 1. Floating Period Filter & Brand Switcher Bar */}
        <PeriodFilterBar
          brands={brands}
          activeBrandId={featuredBrand.id}
          onSelectBrand={onSelectBrand}
          timeframe={timeframe}
          onTimeframeChange={setTimeframe}
          dataMode={dataMode}
          metaConnected={metaConnected}
          whopConnected={whopConnected}
          webhookSynced={webhookSynced}
          isSyncing={isAnySyncing}
          lastUpdatedAt={resolvedSnapshot.updatedAt}
          onSyncAll={() => {
            void handleSyncAll();
          }}
          onOpenIntegrations={() => onOpenIntegrations?.('whop')}
          onOpenCreateBrand={() => onCreateModalOpenChange(true)}
          onOpenGraph={() => onOpenBrandInGraph(featuredBrand.id)}
          onOpenPhases={() => onOpenBrandPhases(featuredBrand.id)}
          skyVariant={skyVariant}
          onSkyVariantChange={onSkyVariantChange}
        />

        {/* 2. 4-KPI Minimalist Strip (Crisp open columns, zero heavy boxes) */}
        <section aria-label="Resumo de métricas do período">
          <MinimalCard padding="md">
            <div className="grid grid-cols-1 gap-y-5 divide-y divide-slate-900/[0.06] sm:grid-cols-2 sm:gap-x-6 sm:divide-y-0 lg:grid-cols-4 lg:gap-x-0 lg:divide-x">
              {/* KPI 1: Visualizações Meta */}
              <div className="pt-0 lg:pr-6">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.11em] text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <InstagramLogo size={13} />
                      <FacebookLogo size={13} />
                    </span>
                    <span>Visualizações Meta</span>
                  </span>
                  {viewsDelta ? (
                    <MinimalStatusPill
                      tone={
                        resolvedSnapshot.meta.viewsDeltaPct >= 0
                          ? 'green'
                          : 'rose'
                      }
                    >
                      {viewsDelta}
                    </MinimalStatusPill>
                  ) : (
                    <MinimalStatusPill tone="blue" icon="eye">
                      IG + FB
                    </MinimalStatusPill>
                  )}
                </div>
                <div className="mt-2 text-[28px] font-semibold leading-none tracking-[-0.035em] text-[#141519] tabular-nums sm:text-[30px]">
                  {formatCompact(resolvedSnapshot.meta.totalViews)}
                </div>
                <div className="mt-1.5 flex items-center gap-2 text-[11.5px] text-slate-500 tabular-nums">
                  <span>
                    IG {formatCompact(resolvedSnapshot.meta.instagramViews)}
                  </span>
                  <span className="text-slate-300">·</span>
                  <span>
                    FB {formatCompact(resolvedSnapshot.meta.facebookViews)}
                  </span>
                </div>
              </div>

              {/* KPI 2: Faturamento Whop */}
              <div className="pt-4 sm:pt-0 lg:px-6">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.11em] text-slate-400">
                    <WhopLogo variant="badge" size={16} />
                    <span>Faturamento Whop</span>
                  </span>
                  {revenueDelta ? (
                    <MinimalStatusPill
                      tone={
                        resolvedSnapshot.whop.revenueDeltaPct >= 0
                          ? 'green'
                          : 'rose'
                      }
                    >
                      {revenueDelta}
                    </MinimalStatusPill>
                  ) : (
                    <MinimalStatusPill tone="green" icon="finance">
                      Whop
                    </MinimalStatusPill>
                  )}
                </div>
                <div className="mt-2 text-[28px] font-semibold leading-none tracking-[-0.035em] text-[#141519] tabular-nums sm:text-[30px]">
                  {formatCurrency(resolvedSnapshot.whop.totalRevenue, {
                    compact: resolvedSnapshot.whop.totalRevenue >= 1_000_000,
                  })}
                </div>
                <div className="mt-1.5 text-[11.5px] text-slate-500 tabular-nums">
                  {formatNumber(resolvedSnapshot.whop.totalOrders, 'pt-BR')}{' '}
                  {resolvedSnapshot.whop.totalOrders === 1
                    ? 'pedido finalizado'
                    : 'pedidos finalizados'}
                </div>
              </div>

              {/* KPI 3: Tráfego do Site */}
              <div className="pt-4 sm:pt-0 lg:px-6">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.11em] text-slate-400">
                    Tráfego do Site
                  </span>
                  {visitsDelta ? (
                    <MinimalStatusPill
                      tone={
                        resolvedSnapshot.traffic.visitsDeltaPct >= 0
                          ? 'green'
                          : 'rose'
                      }
                    >
                      {visitsDelta}
                    </MinimalStatusPill>
                  ) : (
                    <MinimalStatusPill tone="cyan" icon="digital">
                      Site
                    </MinimalStatusPill>
                  )}
                </div>
                <div className="mt-2 text-[28px] font-semibold leading-none tracking-[-0.035em] text-[#141519] tabular-nums sm:text-[30px]">
                  {formatNumber(resolvedSnapshot.traffic.totalVisits, 'pt-BR')}
                </div>
                <div className="mt-1.5 flex items-center gap-1.5 text-[11.5px] text-slate-500 tabular-nums">
                  <span
                    aria-hidden="true"
                    className={cn(
                      'h-1.5 w-1.5 rounded-full',
                      resolvedSnapshot.traffic.liveOnlineEstimate > 0
                        ? 'bg-[#147A4B]'
                        : 'bg-slate-300',
                    )}
                  />
                  <span>
                    {formatNumber(
                      resolvedSnapshot.traffic.liveOnlineEstimate,
                      'pt-BR',
                    )}{' '}
                    online agora
                  </span>
                </div>
              </div>

              {/* KPI 4: Conversão Checkout */}
              <div className="pt-4 sm:pt-0 lg:pl-6">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.11em] text-slate-400">
                    Conversão Checkout
                  </span>
                  <MinimalStatusPill tone="blue" icon="fluid">
                    Site → Whop
                  </MinimalStatusPill>
                </div>
                <div className="mt-2 text-[28px] font-semibold leading-none tracking-[-0.035em] text-[#141519] tabular-nums sm:text-[30px]">
                  {formatPercent(resolvedSnapshot.whop.checkoutConversionRate)}
                </div>
                <div className="mt-1.5 text-[11.5px] text-slate-500 tabular-nums">
                  Ticket médio {formatCurrency(resolvedSnapshot.whop.aov)}
                </div>
              </div>
            </div>
          </MinimalCard>
        </section>

        {/* 3. Optional Inline Goals Editor Drawer (toggled from WhopSalesChart) */}
        <AnimatePresence initial={false}>
          {isEditingGoals ? (
            <motion.section
              key="inline-goals-drawer"
              initial={{ opacity: 0, height: 0, y: -6 }}
              animate={{ opacity: 1, height: 'auto', y: 0 }}
              exit={{ opacity: 0, height: 0, y: -6 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <MinimalCard padding="md">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-900/[0.06] pb-3">
                  <div>
                    <p className="text-[10.5px] font-semibold uppercase tracking-[0.11em] text-slate-400">
                      Metas &amp; Números · {featuredBrand.name} (
                      {dataMode === 'live' ? 'Modo Real' : 'Preview'})
                    </p>
                    <p className="mt-0.5 text-[12px] text-slate-500">
                      Ajuste a meta de faturamento Whop, alcance e métricas base
                      da marca.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        applyQuickPreset({
                          revenue: 0,
                          views: 0,
                          whopSales: 0,
                          bioClicks: 0,
                        })
                      }
                      className="cursor-pointer rounded-full border border-slate-900/[0.08] bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:bg-white hover:text-[#141519] tabular-nums"
                    >
                      $0
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        applyQuickPreset({
                          revenue: 10_000,
                          views: 150_000,
                          whopSales: 53,
                          bioClicks: 1_900,
                        })
                      }
                      className="cursor-pointer rounded-full border border-slate-900/[0.08] bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-[#2052E8]/30 hover:bg-[#EEF4FF] hover:text-[#2052E8] tabular-nums"
                    >
                      $10K
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        applyQuickPreset({
                          revenue: 100_000,
                          views: 1_000_000,
                          whopSales: 529,
                          bioClicks: 18_500,
                        })
                      }
                      className="cursor-pointer rounded-full border border-slate-900/[0.08] bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-[#147A4B]/30 hover:bg-[#EAF7F0] hover:text-[#147A4B] tabular-nums"
                    >
                      $100K · 1M
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsEditingGoals(false)}
                      aria-label="Fechar editor de metas"
                      className="ml-1 inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-slate-900/[0.08] bg-white text-slate-500 transition-colors hover:bg-slate-50 hover:text-[#141519]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-3.5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="space-y-1">
                    <Label htmlFor="dash-edit-revenue">Receita ($)</Label>
                    <Input
                      id="dash-edit-revenue"
                      type="text"
                      inputMode="numeric"
                      value={draft.revenue}
                      onChange={(e) =>
                        handleFieldChange('revenue', e.target.value)
                      }
                      placeholder="0"
                      className="h-8 rounded-[10px] bg-slate-50/70 text-[12.5px] tabular-nums focus-visible:bg-white"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="dash-edit-revenue-target">
                      Meta Whop ($)
                    </Label>
                    <Input
                      id="dash-edit-revenue-target"
                      type="text"
                      inputMode="numeric"
                      value={draft.revenueTarget}
                      onChange={(e) =>
                        handleFieldChange('revenueTarget', e.target.value)
                      }
                      placeholder="100000"
                      className="h-8 rounded-[10px] bg-slate-50/70 text-[12.5px] tabular-nums focus-visible:bg-white"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="dash-edit-views">Views</Label>
                    <Input
                      id="dash-edit-views"
                      type="text"
                      inputMode="numeric"
                      value={draft.views}
                      onChange={(e) =>
                        handleFieldChange('views', e.target.value)
                      }
                      placeholder="0"
                      className="h-8 rounded-[10px] bg-slate-50/70 text-[12.5px] tabular-nums focus-visible:bg-white"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="dash-edit-views-target">Meta Views</Label>
                    <Input
                      id="dash-edit-views-target"
                      type="text"
                      inputMode="numeric"
                      value={draft.viewsTarget}
                      onChange={(e) =>
                        handleFieldChange('viewsTarget', e.target.value)
                      }
                      placeholder="1000000"
                      className="h-8 rounded-[10px] bg-slate-50/70 text-[12.5px] tabular-nums focus-visible:bg-white"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="dash-edit-sales">Vendas Whop</Label>
                    <Input
                      id="dash-edit-sales"
                      type="text"
                      inputMode="numeric"
                      value={draft.whopSales}
                      onChange={(e) =>
                        handleFieldChange('whopSales', e.target.value)
                      }
                      placeholder="0"
                      className="h-8 rounded-[10px] bg-slate-50/70 text-[12.5px] tabular-nums focus-visible:bg-white"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="dash-edit-videos">Vídeos</Label>
                    <Input
                      id="dash-edit-videos"
                      type="text"
                      inputMode="numeric"
                      value={draft.videosPosted}
                      onChange={(e) =>
                        handleFieldChange('videosPosted', e.target.value)
                      }
                      placeholder="0"
                      className="h-8 rounded-[10px] bg-slate-50/70 text-[12.5px] tabular-nums focus-visible:bg-white"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="dash-edit-instagram">Instagram</Label>
                    <Input
                      id="dash-edit-instagram"
                      type="text"
                      inputMode="numeric"
                      value={draft.instagramFollowers}
                      onChange={(e) =>
                        handleFieldChange('instagramFollowers', e.target.value)
                      }
                      placeholder="0"
                      className="h-8 rounded-[10px] bg-slate-50/70 text-[12.5px] tabular-nums focus-visible:bg-white"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="dash-edit-bio-clicks">Cliques Bio</Label>
                    <Input
                      id="dash-edit-bio-clicks"
                      type="text"
                      inputMode="numeric"
                      value={draft.bioClicks}
                      onChange={(e) =>
                        handleFieldChange('bioClicks', e.target.value)
                      }
                      placeholder="0"
                      className="h-8 rounded-[10px] bg-slate-50/70 text-[12.5px] tabular-nums focus-visible:bg-white"
                    />
                  </div>
                </div>
              </MinimalCard>
            </motion.section>
          ) : null}
        </AnimatePresence>

        {/* 4. Main 2-Column Charts Row: Meta Views (Left) + Whop Sales (Right) */}
        <section
          aria-label="Desempenho Meta e Vendas Whop"
          className="grid grid-cols-1 gap-4 lg:grid-cols-2"
        >
          <MetaViewsChart
            meta={resolvedSnapshot.meta}
            timeframe={timeframe}
            dataMode={dataMode}
            instagramUrl={featuredBrand.instagramUrl}
            facebookUrl={featuredBrand.facebookUrl}
            onConnectMeta={() => onOpenIntegrations?.('meta')}
          />

          <WhopSalesChart
            whop={resolvedSnapshot.whop}
            revenueTarget={featuredStats.revenueTarget}
            timeframe={timeframe}
            dataMode={dataMode}
            whopUrl={featuredBrand.whopProductUrl}
            onConnectWhop={() => onOpenIntegrations?.('whop')}
            onToggleEditGoals={() => setIsEditingGoals((prev) => !prev)}
            isEditingGoals={isEditingGoals}
          />
        </section>

        {/* 5. Full-Width Interactive 3D World Traffic Globe */}
        <section aria-label="Mapa mundial de tráfego do site">
          <WorldTrafficGlobe
            traffic={resolvedSnapshot.traffic}
            timeframe={timeframe}
            dataMode={dataMode}
            siteUrl={featuredBrand.siteUrl}
            onOpenPixelSetup={() => onOpenIntegrations?.('traffic')}
            onSendTestPing={() => {
              void sendTestTrafficPing('BR');
            }}
            isSendingPing={isSendingPing}
          />
        </section>
      </div>

      {isCreateModalOpen ? (
        <CreateBrandModal
          open={isCreateModalOpen}
          onOpenChange={onCreateModalOpenChange}
          onCreateBrand={onCreateBrand}
        />
      ) : null}
    </div>
  );
}

export default DashboardView;
