'use client';

import * as React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Globe,
  ImageIcon,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import type {
  BrandProject,
  DataMode,
  DuotoneTone,
  FunnelStats,
  PhaseLayer,
  PhaseNumber,
} from '@/lib/types';
import {
  cn,
  formatCompact,
  formatCurrency,
  formatNumber,
  formatPercent,
  getBrandStats,
} from '@/lib/utils';
import {
  DuotoneIcon,
  type DuotoneIconName,
} from '@/components/icons/DuotoneIcons';
import {
  FacebookLogo,
  InstagramLogo,
  WhopLogo,
} from '@/components/icons/BrandLogos';
import {
  MinimalSectionGroup,
  MinimalStatStrip,
  MinimalStatusPill,
  type MinimalStatItem,
} from '@/components/ui/MinimalCard';
import { Button, Input, Label } from '@/components/ui/primitives';
import { RealMediaGallery } from './RealMediaGallery';

export interface NodeInspectorSheetProps {
  brand: BrandProject;
  phase: PhaseLayer;
  dataMode: DataMode;
  onUpdateStats: (brandId: string, patch: Partial<FunnelStats>) => void;
  onAddBranch: (
    brandId: string,
    phaseId: string,
    label: string,
    description: string,
  ) => void;
  onToggleChecklist: (
    brandId: string,
    phaseId: string,
    itemId: string,
  ) => void;
  onSyncWhop: () => Promise<void>;
  isSyncingWhop: boolean;
  onClose?: () => void;
  className?: string;
}

/* -------------------------------------------------------------------------- */
/* Clear Portuguese Stage Definitions (Asset Name + 1-line Objective)         */
/* -------------------------------------------------------------------------- */

interface StageClarification {
  assetName: string;
  objective: string;
  icon: DuotoneIconName;
  tone: DuotoneTone;
  hasGallery: boolean;
}

const STAGE_CLARIFICATION: Record<PhaseNumber, StageClarification> = {
  '01': {
    assetName: 'Marca & Produto',
    objective: 'Definir identidade, fotos reais e oferta',
    icon: 'boot',
    tone: 'purple',
    hasGallery: true,
  },
  '02': {
    assetName: 'Vídeos (IG & FB)',
    objective: 'Gerar visualizações orgânicas todos os dias',
    icon: 'video',
    tone: 'orange',
    hasGallery: true,
  },
  '03': {
    assetName: 'Link na Bio & Site',
    objective: 'Transformar views em visitas qualificadas no site',
    icon: 'link',
    tone: 'blue',
    hasGallery: false,
  },
  '04': {
    assetName: 'Checkout Whop',
    objective: 'Finalizar compras com sincronização Whop',
    icon: 'finance',
    tone: 'green',
    hasGallery: false,
  },
};

type UrlPillKind = 'instagram' | 'facebook' | 'site' | 'whop';

interface PhaseUrlPill {
  id: UrlPillKind;
  label: string;
  displayUrl: string;
  href: string;
}

function formatDisplayUrl(raw: string): string {
  return raw.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
}

function getPhaseUrlPills(
  brand: BrandProject,
  phaseNumber: PhaseNumber,
): PhaseUrlPill[] {
  const pills: PhaseUrlPill[] = [];

  if (phaseNumber === '02') {
    if (brand.instagramUrl) {
      pills.push({
        id: 'instagram',
        label: 'Instagram',
        displayUrl: formatDisplayUrl(brand.instagramUrl),
        href: brand.instagramUrl,
      });
    }
    if (brand.facebookUrl) {
      pills.push({
        id: 'facebook',
        label: 'Facebook',
        displayUrl: formatDisplayUrl(brand.facebookUrl),
        href: brand.facebookUrl,
      });
    }
  } else if (phaseNumber === '03') {
    if (brand.siteUrl) {
      pills.push({
        id: 'site',
        label: 'Site',
        displayUrl: formatDisplayUrl(brand.siteUrl),
        href: brand.siteUrl,
      });
    }
  } else if (phaseNumber === '04') {
    if (brand.whopProductUrl) {
      pills.push({
        id: 'whop',
        label: 'Whop',
        displayUrl: formatDisplayUrl(brand.whopProductUrl),
        href: brand.whopProductUrl,
      });
    }
  }

  return pills;
}

interface StatsDraft {
  views: string;
  viewsTarget: string;
  bioClicks: string;
  videosPosted: string;
  whopSales: string;
  revenue: string;
  revenueTarget: string;
}

function statsToDraft(stats: FunnelStats): StatsDraft {
  return {
    views: String(stats.views),
    viewsTarget: String(stats.viewsTarget),
    bioClicks: String(stats.bioClicks),
    videosPosted: String(stats.videosPosted),
    whopSales: String(stats.whopSales),
    revenue: String(stats.revenue),
    revenueTarget: String(stats.revenueTarget),
  };
}

function parseNonNegative(raw: string, fallback: number): number {
  const cleaned = raw.replace(/[^\d.]/g, '');
  if (!cleaned) return 0;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : fallback;
}

export function NodeInspectorSheet({
  brand,
  phase,
  dataMode,
  onUpdateStats,
  onAddBranch,
  onToggleChecklist,
  onSyncWhop,
  isSyncingWhop,
  onClose,
  className,
}: NodeInspectorSheetProps) {
  const stats = React.useMemo(
    () => getBrandStats(brand, dataMode),
    [brand, dataMode],
  );

  const stageMeta = STAGE_CLARIFICATION[phase.number];
  const isWhopPhase = phase.number === '04';

  const [editingMetrics, setEditingMetrics] = React.useState(false);
  const [draft, setDraft] = React.useState<StatsDraft>(() =>
    statsToDraft(stats),
  );

  const [galleryExpanded, setGalleryExpanded] = React.useState(false);
  const [addingStep, setAddingStep] = React.useState(false);
  const [stepLabel, setStepLabel] = React.useState('');
  const [stepDescription, setStepDescription] = React.useState('');

  React.useEffect(() => {
    setDraft(statsToDraft(stats));
  }, [brand.id, dataMode, stats]);

  React.useEffect(() => {
    setAddingStep(false);
    setStepLabel('');
    setStepDescription('');
    setGalleryExpanded(false);
  }, [brand.id, phase.id]);

  const urlPills = React.useMemo(
    () => getPhaseUrlPills(brand, phase.number),
    [brand, phase.number],
  );

  const phaseBranches = React.useMemo(() => {
    const seen = new Set<string>();
    return brand.branches.filter((branch) => {
      const belongs =
        branch.phaseId === phase.id || phase.branchIds.includes(branch.id);
      if (!belongs || seen.has(branch.id)) return false;
      seen.add(branch.id);
      return true;
    });
  }, [brand.branches, phase.id, phase.branchIds]);

  const checklistDoneCount = React.useMemo(
    () => phase.checklist.filter((item) => item.done).length,
    [phase.checklist],
  );

  const statItems = React.useMemo<MinimalStatItem[]>(
    () => [
      {
        id: 'views',
        label: 'Views',
        value: formatCompact(stats.views),
        hint:
          stats.videosPosted > 0
            ? `${formatNumber(stats.videosPosted)} vídeos`
            : undefined,
      },
      {
        id: 'bioClicks',
        label: 'Cliques Bio',
        value: formatNumber(stats.bioClicks),
        hint: stats.ctr > 0 ? `${formatPercent(stats.ctr)} CTR` : undefined,
      },
      {
        id: 'whopSales',
        label: 'Vendas Whop',
        value: formatNumber(stats.whopSales),
        hint: formatCurrency(stats.revenue),
        tone: stats.revenue > 0 ? 'green' : undefined,
      },
    ],
    [stats],
  );

  const totalMediaCount =
    brand.productGallery.length + brand.referenceMedia.length;
  const previewThumbnails = React.useMemo(() => {
    const preferred =
      phase.number === '02' && brand.referenceMedia.length > 0
        ? [...brand.productGallery.slice(0, 2), brand.referenceMedia[0]]
        : [...brand.productGallery, ...brand.referenceMedia].slice(0, 3);
    return preferred.slice(0, 3);
  }, [brand.productGallery, brand.referenceMedia, phase.number]);

  const showGallerySection = stageMeta.hasGallery && totalMediaCount > 0;

  const handleOpenMetricsEditor = () => {
    setDraft(statsToDraft(stats));
    setEditingMetrics((prev) => !prev);
  };

  const handleSaveMetrics = (e: React.FormEvent) => {
    e.preventDefault();
    const nextViews = parseNonNegative(draft.views, stats.views);
    const nextViewsTarget = Math.max(
      1,
      parseNonNegative(draft.viewsTarget, stats.viewsTarget),
    );
    const nextBioClicks = parseNonNegative(draft.bioClicks, stats.bioClicks);
    const nextVideosPosted = parseNonNegative(
      draft.videosPosted,
      stats.videosPosted,
    );
    const nextWhopSales = parseNonNegative(draft.whopSales, stats.whopSales);
    const nextRevenue = parseNonNegative(draft.revenue, stats.revenue);
    const nextRevenueTarget = Math.max(
      1,
      parseNonNegative(draft.revenueTarget, stats.revenueTarget),
    );

    const patch: Partial<FunnelStats> = {
      views: nextViews,
      viewsTarget: nextViewsTarget,
      bioClicks: nextBioClicks,
      videosPosted: nextVideosPosted,
      whopSales: nextWhopSales,
      revenue: nextRevenue,
      revenueTarget: nextRevenueTarget,
    };

    if (nextBioClicks === 0) {
      patch.ctr = 0;
    } else if (nextViews > 0) {
      patch.ctr = Number(
        Math.min(100, (nextBioClicks / nextViews) * 100).toFixed(1),
      );
    }

    onUpdateStats(brand.id, patch);
    setEditingMetrics(false);
  };

  const handleCreateBranch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedLabel = stepLabel.trim();
    if (!trimmedLabel) return;
    onAddBranch(brand.id, phase.id, trimmedLabel, stepDescription.trim());
    setStepLabel('');
    setStepDescription('');
    setAddingStep(false);
  };

  const renderPhaseHeaderBadge = () => {
    switch (phase.number) {
      case '01':
        return brand.logoImage ? (
          <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-900/10 bg-[#1A1512] p-1">
            <img
              src={brand.logoImage}
              alt={brand.name}
              className="h-full w-full object-contain"
            />
          </span>
        ) : (
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-900/[0.06] bg-white/80">
            <DuotoneIcon name="boot" tone="purple" size={16} />
          </span>
        );

      case '02':
        return (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-900/[0.06] bg-white/85 px-1.5 py-1 shadow-xs">
            <InstagramLogo size={18} />
            <FacebookLogo size={18} />
          </span>
        );

      case '03':
        return (
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#2052E8]/15 bg-[#EEF4FF] text-[#2052E8]">
            <Globe className="h-4 w-4" />
          </span>
        );

      case '04':
        return (
          <WhopLogo
            variant="badge"
            size={26}
            className="shadow-[0_4px_12px_rgba(250,70,22,0.2)]"
          />
        );
    }
  };

  const renderUrlIcon = (kind: UrlPillKind) => {
    switch (kind) {
      case 'instagram':
        return <InstagramLogo size={13} />;
      case 'facebook':
        return <FacebookLogo size={13} />;
      case 'whop':
        return <WhopLogo variant="badge" size={14} />;
      case 'site':
        return <Globe className="h-3 w-3 shrink-0 text-[#2052E8]" />;
    }
  };

  return (
    <aside
      className={cn(
        'flex h-full max-h-full w-full flex-col overflow-hidden rounded-[22px] border border-white/75 bg-white/85 text-[#141519] shadow-[0_20px_54px_rgba(14,32,96,0.12)] backdrop-blur-xl',
        className,
      )}
      aria-label={`Detalhes de ${stageMeta.assetName} (${brand.name})`}
    >
      {/* Compact Frosted Header: Phase Pill + Asset Name + Real Brand Logos + Objective + URLs */}
      <header className="shrink-0 border-b border-slate-900/[0.06] px-4 py-3.5 [@media(max-height:780px)]:px-3.5 [@media(max-height:780px)]:py-3">
        <div className="flex items-center justify-between gap-2">
          <MinimalStatusPill tone="blue">FASE {phase.number}</MinimalStatusPill>
          <div className="flex items-center gap-1.5">
            <MinimalStatusPill
              tone={dataMode === 'live' ? 'amber' : 'slate'}
              dot
            >
              {dataMode === 'live' ? 'Real' : 'Preview'}
            </MinimalStatusPill>
            {onClose ? (
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar painel da fase"
                title="Fechar painel para visão ampla"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-900/[0.08] bg-white/80 text-slate-500 transition-colors hover:bg-slate-900/[0.06] hover:text-[#141519] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
        </div>

        {/* Nome do Ativo */}
        <div className="mt-2 flex items-center gap-2.5">
          {renderPhaseHeaderBadge()}

          <h2 className="min-w-0 truncate font-sans text-[19px] font-semibold leading-tight tracking-[-0.03em] text-[#141519] [@media(max-height:780px)]:text-[17.5px]">
            {stageMeta.assetName}
          </h2>
        </div>

        {/* 1-Line Objective Box */}
        <div className="mt-2.5 flex items-center gap-1.5 rounded-xl border border-[#2052E8]/12 bg-[#EEF4FF]/60 px-3 py-1.5 text-[11.5px] leading-snug text-slate-700">
          <span className="shrink-0 font-semibold text-[#1437A6]">
            Objetivo:
          </span>
          <span className="truncate">{stageMeta.objective}</span>
        </div>

        {/* Clickable Asset URL Pills with Real Logos */}
        {urlPills.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {urlPills.map((link) => (
              <a
                key={link.id}
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                className="group inline-flex max-w-full items-center gap-1.5 rounded-full border border-slate-900/[0.08] bg-white/85 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition-all hover:border-[#2052E8]/35 hover:bg-white hover:text-[#1437A6]"
              >
                {renderUrlIcon(link.id)}
                <span className="shrink-0 font-semibold text-slate-900">
                  {link.label}
                </span>
                <span className="truncate text-slate-500 group-hover:text-[#2052E8]">
                  {link.displayUrl}
                </span>
                <ExternalLink className="h-3 w-3 shrink-0 text-slate-400 transition-colors group-hover:text-[#2052E8]" />
              </a>
            ))}
          </div>
        )}
      </header>

      {/* Scrollable Clean Body */}
      <div className="flex-1 min-h-0 space-y-3 overflow-y-auto px-4 py-3.5 [@media(max-height:780px)]:space-y-2.5 [@media(max-height:780px)]:px-3.5 [@media(max-height:780px)]:py-3 [scrollbar-width:thin]">
        {/* 1. Compact 3-Column Stat Strip + On-Demand Inline Editor */}
        <section className="rounded-[16px] border border-slate-900/[0.06] bg-white/62 px-3.5 py-3 backdrop-blur-sm">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
              Métricas do Funil
            </span>
            <button
              type="button"
              onClick={handleOpenMetricsEditor}
              className={cn(
                'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-medium transition-colors cursor-pointer',
                editingMetrics
                  ? 'border-slate-900/15 bg-slate-900/[0.06] text-slate-900'
                  : 'border-slate-900/[0.07] bg-white/85 text-slate-500 hover:border-slate-900/20 hover:text-slate-950',
              )}
            >
              {editingMetrics ? (
                <>
                  <X className="h-2.5 w-2.5" />
                  <span>Fechar</span>
                </>
              ) : (
                <>
                  <Pencil className="h-2.5 w-2.5" />
                  <span>Editar</span>
                </>
              )}
            </button>
          </div>

          <MinimalStatStrip items={statItems} columns={3} />

          <AnimatePresence initial={false}>
            {editingMetrics && (
              <motion.form
                key="metrics-editor"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.18 }}
                onSubmit={handleSaveMetrics}
                className="overflow-hidden"
              >
                <div className="mt-3 space-y-2.5 border-t border-slate-900/[0.06] pt-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <Label htmlFor="stat-views">Views</Label>
                      <Input
                        id="stat-views"
                        type="number"
                        min={0}
                        value={draft.views}
                        onChange={(e) =>
                          setDraft((d) => ({ ...d, views: e.target.value }))
                        }
                        className="h-8 bg-white/90 text-[12px] tabular-nums"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="stat-videos">Vídeos</Label>
                      <Input
                        id="stat-videos"
                        type="number"
                        min={0}
                        value={draft.videosPosted}
                        onChange={(e) =>
                          setDraft((d) => ({
                            ...d,
                            videosPosted: e.target.value,
                          }))
                        }
                        className="h-8 bg-white/90 text-[12px] tabular-nums"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="stat-bio-clicks">Cliques Bio</Label>
                      <Input
                        id="stat-bio-clicks"
                        type="number"
                        min={0}
                        value={draft.bioClicks}
                        onChange={(e) =>
                          setDraft((d) => ({ ...d, bioClicks: e.target.value }))
                        }
                        className="h-8 bg-white/90 text-[12px] tabular-nums"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="stat-sales">Vendas Whop</Label>
                      <Input
                        id="stat-sales"
                        type="number"
                        min={0}
                        value={draft.whopSales}
                        onChange={(e) =>
                          setDraft((d) => ({ ...d, whopSales: e.target.value }))
                        }
                        className="h-8 bg-white/90 text-[12px] tabular-nums"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="stat-revenue">Receita (USD)</Label>
                      <Input
                        id="stat-revenue"
                        type="number"
                        min={0}
                        value={draft.revenue}
                        onChange={(e) =>
                          setDraft((d) => ({ ...d, revenue: e.target.value }))
                        }
                        className="h-8 bg-white/90 text-[12px] tabular-nums"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="stat-revenue-target">Meta (USD)</Label>
                      <Input
                        id="stat-revenue-target"
                        type="number"
                        min={1}
                        value={draft.revenueTarget}
                        onChange={(e) =>
                          setDraft((d) => ({
                            ...d,
                            revenueTarget: e.target.value,
                          }))
                        }
                        className="h-8 bg-white/90 text-[12px] tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-1.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setEditingMetrics(false)}
                    >
                      Cancelar
                    </Button>
                    <Button type="submit" variant="default" size="sm">
                      Salvar
                    </Button>
                  </div>
                </div>
              </motion.form>
            )}
          </AnimatePresence>
        </section>

        {/* 2. Compact Collapsible Gallery (only on phases with real photos/refs) */}
        {showGallerySection && (
          <MinimalSectionGroup
            title="Galeria"
            divided={false}
            rightSlot={
              <button
                type="button"
                onClick={() => setGalleryExpanded((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-full border border-slate-900/[0.08] bg-white/85 px-2.5 py-0.5 text-[10.5px] font-semibold text-slate-700 transition-colors hover:border-[#2052E8]/30 hover:text-[#1437A6] cursor-pointer"
              >
                <ImageIcon className="h-3 w-3 text-slate-400" />
                <span>
                  {galleryExpanded
                    ? 'Recolher'
                    : `Ver galeria (${totalMediaCount})`}
                </span>
                {galleryExpanded ? (
                  <ChevronUp className="h-3 w-3" />
                ) : (
                  <ChevronDown className="h-3 w-3" />
                )}
              </button>
            }
            bodyClassName="p-3"
          >
            {!galleryExpanded ? (
              <div className="grid grid-cols-3 gap-2">
                {previewThumbnails.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setGalleryExpanded(true)}
                    className="group relative h-14 w-full overflow-hidden rounded-xl border border-slate-900/[0.08] bg-slate-100/80 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2052E8]/40"
                    title={item.title}
                  >
                    {item.kind === 'video' ? (
                      <>
                        <video
                          src={item.assetPath}
                          muted
                          playsInline
                          preload="metadata"
                          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                        />
                        <span className="absolute inset-0 flex items-center justify-center bg-slate-950/20 text-white">
                          <Play className="h-3.5 w-3.5 fill-current" />
                        </span>
                      </>
                    ) : (
                      <img
                        src={item.assetPath}
                        alt={item.title}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                      />
                    )}
                  </button>
                ))}
              </div>
            ) : (
              <RealMediaGallery
                productGallery={brand.productGallery}
                referenceMedia={brand.referenceMedia}
                brandName={brand.name}
                brandLogo={brand.logoImage}
              />
            )}
          </MinimalSectionGroup>
        )}

        {/* 3. Clean Checklist ("ETAPAS") + Inline "+ Nova etapa" */}
        <MinimalSectionGroup
          title="ETAPAS"
          rightSlot={
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10.5px] font-medium tabular-nums text-slate-400">
                {checklistDoneCount}/{phase.checklist.length}
              </span>
              <button
                type="button"
                onClick={() => setAddingStep((prev) => !prev)}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold transition-colors cursor-pointer',
                  addingStep
                    ? 'border-slate-900/15 bg-slate-900/[0.06] text-slate-900'
                    : 'border-slate-900/[0.08] bg-white/85 text-slate-600 hover:border-[#2052E8]/30 hover:text-[#1437A6]',
                )}
              >
                {addingStep ? (
                  <>
                    <X className="h-2.5 w-2.5" />
                    <span>Fechar</span>
                  </>
                ) : (
                  <>
                    <Plus className="h-2.5 w-2.5" />
                    <span>Nova etapa</span>
                  </>
                )}
              </button>
            </div>
          }
        >
          {phase.checklist.length > 0 ? (
            phase.checklist.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onToggleChecklist(brand.id, phase.id, item.id)}
                className="group flex w-full items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-white/80 cursor-pointer"
              >
                <span
                  className={cn(
                    'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border transition-all',
                    item.done
                      ? 'border-[#147A4B] bg-[#147A4B] text-white'
                      : 'border-slate-300 bg-white group-hover:border-[#2052E8]',
                  )}
                >
                  {item.done && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                </span>
                <span
                  className={cn(
                    'text-[12px] leading-snug transition-colors',
                    item.done
                      ? 'text-slate-400 line-through'
                      : 'text-slate-700 group-hover:text-slate-950',
                  )}
                >
                  {item.label}
                </span>
              </button>
            ))
          ) : (
            <div className="px-3.5 py-3 text-[11.5px] text-slate-400">
              Nenhuma etapa cadastrada ainda.
            </div>
          )}

          {phaseBranches.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 bg-white/35 px-3.5 py-2.5">
              {phaseBranches.map((branch) => (
                <span
                  key={branch.id}
                  title={branch.description || branch.label}
                  className="inline-flex items-center gap-1 rounded-full border border-slate-900/[0.07] bg-white/85 px-2.5 py-0.5 text-[10.5px] font-medium text-slate-600"
                >
                  <span className="max-w-[140px] truncate">{branch.label}</span>
                </span>
              ))}
            </div>
          )}

          <AnimatePresence initial={false}>
            {addingStep && (
              <motion.form
                key="add-branch-form"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.18 }}
                onSubmit={handleCreateBranch}
                className="overflow-hidden bg-white/75"
              >
                <div className="space-y-2 p-3.5">
                  <Input
                    id="new-step-label"
                    placeholder="Nome da nova etapa..."
                    value={stepLabel}
                    onChange={(e) => setStepLabel(e.target.value)}
                    autoFocus
                    className="h-8 bg-white text-[12px]"
                  />
                  <Input
                    id="new-step-desc"
                    placeholder="Nota rápida (opcional)"
                    value={stepDescription}
                    onChange={(e) => setStepDescription(e.target.value)}
                    className="h-8 bg-white text-[12px]"
                  />
                  <div className="flex items-center justify-end gap-1.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setAddingStep(false)}
                    >
                      Cancelar
                    </Button>
                    <Button
                      type="submit"
                      variant="default"
                      size="sm"
                      disabled={!stepLabel.trim()}
                    >
                      Adicionar
                    </Button>
                  </div>
                </div>
              </motion.form>
            )}
          </AnimatePresence>
        </MinimalSectionGroup>
      </div>

      {/* Minimal Frosted Footer with Real Whop Badge */}
      <footer className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-900/[0.06] bg-white/55 px-4 py-2.5 [@media(max-height:780px)]:px-3.5 [@media(max-height:780px)]:py-2">
        <button
          type="button"
          onClick={() => {
            void onSyncWhop();
          }}
          disabled={isSyncingWhop}
          className={cn(
            'inline-flex h-9 w-full items-center justify-center gap-2 rounded-full text-[12px] font-semibold transition-all cursor-pointer disabled:opacity-60 [@media(max-height:780px)]:h-8',
            isWhopPhase
              ? 'bg-[#161922] text-white shadow-[0_6px_18px_rgba(15,23,42,0.18)] hover:bg-[#232734]'
              : 'border border-slate-900/[0.09] bg-white/85 text-slate-800 hover:border-[#2052E8]/30 hover:bg-white hover:text-[#1437A6]',
          )}
        >
          {isSyncingWhop ? (
            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <WhopLogo variant="badge" size={16} />
          )}
          <span>
            {isSyncingWhop ? 'Sincronizando Whop...' : 'Sincronizar Whop'}
          </span>
        </button>
      </footer>
    </aside>
  );
}

export default NodeInspectorSheet;
