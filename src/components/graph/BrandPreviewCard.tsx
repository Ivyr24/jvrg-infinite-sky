'use client';

import * as React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  ChevronRight,
  Globe,
  Link2,
  X,
} from 'lucide-react';
import type {
  BrandProject,
  BrandStatus,
  DataMode,
  ObsidianGraphNode,
  ObsidianNodeGroup,
  PhaseLayer,
} from '@/lib/types';
import {
  calcPercent,
  cn,
  formatCompact,
  formatCurrency,
  formatNumber,
  formatPercent,
  getBrandStats,
} from '@/lib/utils';
import {
  MinimalRow,
  MinimalSectionGroup,
  MinimalStatStrip,
  MinimalStatusPill,
  type MinimalPillTone,
} from '@/components/ui/MinimalCard';
import {
  FacebookLogo,
  InstagramLogo,
  WhopLogo,
} from '@/components/icons/BrandLogos';

export interface BrandPreviewCardProps {
  brand: BrandProject;
  dataMode: DataMode;
  selectedNode?: ObsidianGraphNode | null;
  onClearSelectedNode?: () => void;
  onOpenBrandProject: (brandId: string, branchOrPhaseId?: string) => void;
  onOpenDashboard?: () => void;
  onClose?: () => void;
  className?: string;
}

interface ExternalLinkItem {
  id: 'site' | 'whop' | 'instagram' | 'facebook';
  label: string;
  href: string;
}

function getStatusPillMeta(status: BrandStatus): {
  label: string;
  tone: MinimalPillTone;
} {
  switch (status) {
    case 'active':
      return { label: 'Active', tone: 'green' };
    case 'paused':
      return { label: 'Paused', tone: 'amber' };
    default:
      return { label: 'Planning', tone: 'blue' };
  }
}

function getNodeGroupMeta(group: ObsidianNodeGroup): {
  label: string;
  tone: MinimalPillTone;
} {
  switch (group) {
    case 'brand':
      return { label: 'Brand', tone: 'slate' };
    case 'product':
      return { label: 'Product', tone: 'amber' };
    case 'videos':
      return { label: 'Videos', tone: 'blue' };
    case 'refs':
      return { label: 'Reference', tone: 'rose' };
    case 'ideas':
      return { label: 'Idea Bank', tone: 'amber' };
    case 'bio':
      return { label: 'Bio Funnel', tone: 'blue' };
    case 'whop':
      return { label: 'Whop Store', tone: 'green' };
    case 'skills':
      return { label: 'AI Skill', tone: 'slate' };
    default:
      return { label: 'Cluster', tone: 'slate' };
  }
}

function getPhaseDisplayTitle(phase: PhaseLayer): string {
  switch (phase.number) {
    case '01':
      return '01 · Marca & Produto';
    case '02':
      return '02 · Vídeos IG & FB';
    case '03':
      return '03 · Link na Bio & Site';
    case '04':
      return '04 · Checkout Whop';
    default:
      return `${phase.number} · ${phase.title}`;
  }
}

function getBrandMonogram(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'BR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

function normalizeSafeHttpUrl(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return null;
}

function formatCompactUrlLabel(rawUrl: string): string {
  const stripped = rawUrl
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/\/+$/, '');
  return stripped.length > 38 ? `${stripped.slice(0, 35)}…` : stripped;
}

export function BrandPreviewCard({
  brand,
  dataMode,
  selectedNode,
  onClearSelectedNode,
  onOpenBrandProject,
  onOpenDashboard,
  onClose,
  className,
}: BrandPreviewCardProps) {
  const [logoError, setLogoError] = React.useState(false);

  React.useEffect(() => {
    setLogoError(false);
  }, [brand.id, brand.logoImage]);

  const stats = getBrandStats(brand, dataMode);
  const revenuePct = calcPercent(stats.revenue, stats.revenueTarget, {
    decimals: 1,
  });
  const viewsPct = calcPercent(stats.views, stats.viewsTarget, {
    decimals: 1,
  });
  const checkoutConvPct = calcPercent(stats.whopSales, stats.bioClicks, {
    decimals: 1,
  });

  const hasLogo = Boolean(brand.logoImage) && !logoError;
  const statusMeta = getStatusPillMeta(brand.status);

  const showSubNodeGroup = Boolean(
    selectedNode &&
      selectedNode.brandId === brand.id &&
      selectedNode.id !== brand.id,
  );
  const subNodeGroupMeta = selectedNode
    ? getNodeGroupMeta(selectedNode.group)
    : null;
  const selectedNodeUrl = normalizeSafeHttpUrl(selectedNode?.url);

  const brandLinks = React.useMemo<ExternalLinkItem[]>(() => {
    const items: ExternalLinkItem[] = [];
    const siteHref = normalizeSafeHttpUrl(brand.siteUrl);
    const whopHref = normalizeSafeHttpUrl(brand.whopProductUrl);
    const igHref = normalizeSafeHttpUrl(brand.instagramUrl);
    const fbHref = normalizeSafeHttpUrl(brand.facebookUrl);

    if (siteHref) items.push({ id: 'site', label: 'Site', href: siteHref });
    if (whopHref) items.push({ id: 'whop', label: 'Whop', href: whopHref });
    if (igHref) items.push({ id: 'instagram', label: 'Instagram', href: igHref });
    if (fbHref) items.push({ id: 'facebook', label: 'Facebook', href: fbHref });
    return items;
  }, [brand.siteUrl, brand.whopProductUrl, brand.instagramUrl, brand.facebookUrl]);

  const checklistSummary = React.useMemo(() => {
    let done = 0;
    let total = 0;
    for (const phase of brand.phases) {
      total += phase.checklist.length;
      done += phase.checklist.filter((item) => item.done).length;
    }
    return { done, total };
  }, [brand.phases]);

  const viewsCurrentLabel = formatCompact(stats.views);
  const viewsTargetLabel = formatCompact(stats.viewsTarget, { decimals: 0 });
  const phaseCount = brand.phases.length > 0 ? brand.phases.length : 4;

  const statItems = [
    {
      id: 'sales',
      label: 'Vendas',
      value: formatNumber(stats.whopSales),
    },
    {
      id: 'videos',
      label: 'Vídeos',
      value: formatNumber(stats.videosPosted),
    },
    {
      id: 'instagram',
      label: 'Instagram',
      value: formatCompact(stats.instagramFollowers),
    },
    {
      id: 'bio-clicks',
      label: 'Bio Clicks',
      value: formatCompact(stats.bioClicks),
    },
  ];

  return (
    <aside
      aria-label={`Brand overview for ${brand.name}`}
      className={cn(
        'flex w-[clamp(356px,27.5vw,428px)] max-w-[calc(100vw-2rem)] max-h-[calc(100dvh-7.25rem)] flex-col overflow-hidden rounded-[22px] border border-white/80 bg-white/86 text-[#141519] backdrop-blur-xl shadow-[0_22px_60px_rgba(14,32,96,0.13)]',
        className,
      )}
    >
      <div className="min-h-0 flex-1 overflow-y-auto p-5 [@media(max-height:780px)]:p-4">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={brand.id}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-4 [@media(max-height:780px)]:space-y-3"
          >
            {/* Rich Brand Header: 44px Crest + Switzer Title + Niche + Tagline + Status Pills */}
            <header className="space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  {hasLogo ? (
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-[13px] border border-slate-900/[0.08] bg-[#1D1714] p-1.5 shadow-[0_6px_16px_rgba(20,21,25,0.14)]">
                      <img
                        src={brand.logoImage}
                        alt={`${brand.name} logo`}
                        onError={() => setLogoError(true)}
                        className="h-full w-full object-contain select-none"
                      />
                    </div>
                  ) : (
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[13px] border border-slate-900/[0.08] bg-slate-900/[0.05] font-sans text-[14px] font-semibold tracking-[-0.02em] text-[#141519] select-none">
                      {getBrandMonogram(brand.name)}
                    </div>
                  )}

                  <div className="min-w-0">
                    <h2 className="truncate font-sans text-[19px] font-semibold leading-tight tracking-[-0.03em] text-[#141519]">
                      {brand.name}
                    </h2>
                    <p className="mt-0.5 truncate text-[12px] font-medium text-slate-500">
                      {brand.niche}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-start gap-1.5">
                  <div className="flex flex-col items-end gap-1.5">
                    <MinimalStatusPill tone={statusMeta.tone} dot>
                      {statusMeta.label}
                    </MinimalStatusPill>
                    <span
                      aria-label={dataMode === 'live' ? 'Live data mode' : 'Preview data mode'}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-900/[0.07] bg-white/75 px-2 py-0.5 text-[10px] font-medium text-slate-500"
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          'h-1.5 w-1.5 rounded-full',
                          dataMode === 'live' ? 'bg-[#147A4B]' : 'bg-[#D97706]',
                        )}
                      />
                      {dataMode === 'live' ? 'Live' : 'Preview'}
                    </span>
                  </div>

                  {onClose ? (
                    <button
                      type="button"
                      onClick={onClose}
                      aria-label="Fechar card"
                      title="Fechar card para visão ampla"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-slate-900/[0.08] bg-white/80 text-slate-500 transition-colors hover:bg-slate-900/[0.06] hover:text-[#141519] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              </div>

              {brand.tagline ? (
                <p className="line-clamp-2 text-[12px] leading-[1.45] text-slate-500">
                  {brand.tagline}
                </p>
              ) : null}
            </header>

            {/* Quick Channels Bar with REAL Brand Logos */}
            {brandLinks.length > 0 ? (
              <nav
                aria-label={`${brand.name} external channels`}
                className="flex flex-wrap items-center gap-1.5"
              >
                {brandLinks.map((link) => (
                  <a
                    key={link.id}
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={link.href}
                    className="group inline-flex items-center gap-1.5 rounded-full border border-slate-900/[0.08] bg-white/80 px-2.5 py-1 text-[11.5px] font-medium text-slate-700 shadow-[0_1px_2px_rgba(14,32,96,0.04)] transition-colors hover:border-[#2052E8]/35 hover:bg-[#EEF4FF]/90 hover:text-[#2052E8]"
                  >
                    {link.id === 'site' ? (
                      <Globe className="h-3.5 w-3.5 text-slate-500 transition-colors group-hover:text-[#2052E8]" />
                    ) : link.id === 'whop' ? (
                      <WhopLogo variant="badge" size={14} />
                    ) : link.id === 'instagram' ? (
                      <InstagramLogo size={14} />
                    ) : (
                      <FacebookLogo size={14} />
                    )}
                    <span>{link.label}</span>
                    <ArrowUpRight className="h-3 w-3 text-slate-400 transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#2052E8]" />
                  </a>
                ))}
              </nav>
            ) : null}

            {/* Contextual Selected Node Strip (animated when an Obsidian sub-node is selected) */}
            <AnimatePresence initial={false}>
              {showSubNodeGroup && selectedNode && subNodeGroupMeta ? (
                <motion.div
                  key={selectedNode.id}
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <MinimalSectionGroup
                    title="NÓ SELECIONADO"
                    className="border-[#2052E8]/20 bg-[#EEF4FF]/45"
                    rightSlot={
                      <>
                        <MinimalStatusPill tone={subNodeGroupMeta.tone}>
                          {subNodeGroupMeta.label}
                        </MinimalStatusPill>
                        {onClearSelectedNode ? (
                          <button
                            type="button"
                            onClick={onClearSelectedNode}
                            aria-label="Clear selected node"
                            className="flex h-5 w-5 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-white/80 hover:text-slate-700 cursor-pointer"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        ) : null}
                      </>
                    }
                  >
                    <MinimalRow
                      title={selectedNode.label}
                      meta={selectedNode.metricHint}
                      bottomSlot={
                        <div className="space-y-2">
                          {selectedNode.description ? (
                            <p className="line-clamp-2 text-[11.5px] leading-[1.45] text-slate-600">
                              {selectedNode.description}
                            </p>
                          ) : null}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                            {selectedNodeUrl ? (
                              <a
                                href={selectedNodeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={selectedNodeUrl}
                                className="group inline-flex items-center gap-1 rounded-full border border-[#2052E8]/25 bg-white/90 px-2.5 py-0.5 text-[11px] font-semibold tracking-[-0.01em] text-[#2052E8] transition-colors hover:border-[#2052E8] hover:bg-[#2052E8] hover:text-white"
                              >
                                <span>Abrir URL</span>
                                <ArrowUpRight className="h-3 w-3 transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                              </a>
                            ) : (
                              <span />
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                onOpenBrandProject(
                                  selectedNode.brandId,
                                  selectedNode.phaseId ?? selectedNode.branchId,
                                )
                              }
                              className="group inline-flex items-center gap-1 text-[11.5px] font-semibold tracking-[-0.01em] text-[#2052E8] transition-colors hover:text-[#141519] cursor-pointer"
                            >
                              <span>Abrir Fase</span>
                              <ArrowRight className="h-3 w-3 transition-transform duration-150 group-hover:translate-x-0.5" />
                            </button>
                          </div>
                          {selectedNodeUrl ? (
                            <div className="truncate font-mono text-[10px] text-slate-400">
                              {formatCompactUrlLabel(selectedNodeUrl)}
                            </div>
                          ) : null}
                        </div>
                      }
                    />
                  </MinimalSectionGroup>
                </motion.div>
              ) : null}
            </AnimatePresence>

            {/* Expanded Section 1: METAS & FUNIL */}
            <MinimalSectionGroup
              title="METAS & FUNIL"
              meta={`${formatPercent(revenuePct)} da meta`}
            >
              {/* Row 1: Whop Revenue */}
              <MinimalRow
                title={
                  <span className="inline-flex items-center gap-1.5">
                    <WhopLogo variant="badge" size={18} />
                    <span className="truncate">Whop Revenue</span>
                  </span>
                }
                subtitle={
                  <span className="tabular-nums">
                    <span className="font-semibold text-slate-700">
                      {formatCurrency(stats.revenue)}
                    </span>
                    <span className="text-slate-400">
                      {' '}
                      / {formatCurrency(stats.revenueTarget)}
                    </span>
                  </span>
                }
                pill={
                  <MinimalStatusPill tone="green">
                    {formatPercent(revenuePct)}
                  </MinimalStatusPill>
                }
                bottomSlot={
                  <div
                    role="progressbar"
                    aria-valuenow={revenuePct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="Whop Revenue progress"
                    className="h-[3.5px] w-full overflow-hidden rounded-full bg-slate-900/[0.07]"
                  >
                    <div
                      className="h-full rounded-full transition-[width] duration-500 ease-out"
                      style={{
                        width: `${revenuePct}%`,
                        background:
                          'linear-gradient(90deg, #2052E8 0%, #7C5CFC 52%, #FA4616 100%)',
                      }}
                    />
                  </div>
                }
              />

              {/* Row 2: Meta Views */}
              <MinimalRow
                title={
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-flex items-center -space-x-1">
                      <InstagramLogo size={15} className="ring-1 ring-white" />
                      <FacebookLogo size={15} className="ring-1 ring-white" />
                    </span>
                    <span className="truncate">Meta Views</span>
                  </span>
                }
                subtitle={
                  <span className="tabular-nums">
                    <span className="font-semibold text-slate-700">
                      {viewsCurrentLabel}
                    </span>
                    <span className="text-slate-400">
                      {' '}
                      / {viewsTargetLabel}
                    </span>
                  </span>
                }
                pill={
                  <MinimalStatusPill tone={viewsPct > 0 ? 'blue' : 'amber'}>
                    {formatPercent(viewsPct)}
                  </MinimalStatusPill>
                }
                bottomSlot={
                  <div
                    role="progressbar"
                    aria-valuenow={viewsPct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="Meta Views progress"
                    className="h-[3.5px] w-full overflow-hidden rounded-full bg-slate-900/[0.07]"
                  >
                    <div
                      className="h-full rounded-full bg-[#2052E8] transition-[width] duration-500 ease-out"
                      style={{ width: `${viewsPct}%` }}
                    />
                  </div>
                }
              />

              {/* Row 3: Funil Bio -> Whop */}
              <MinimalRow
                title={
                  <span className="inline-flex items-center gap-1.5">
                    <Link2 className="h-3.5 w-3.5 text-[#2052E8]" />
                    <span className="truncate">Funil Bio → Whop</span>
                  </span>
                }
                subtitle={
                  <span className="tabular-nums">
                    <span className="font-medium text-slate-700">
                      {formatNumber(stats.bioClicks)} cliques
                    </span>
                    <span className="text-slate-400">
                      {' '}
                      · {formatPercent(stats.ctr)} CTR · {formatNumber(stats.whopSales)} vendas
                    </span>
                  </span>
                }
                pill={
                  <MinimalStatusPill
                    tone={stats.whopSales > 0 ? 'blue' : 'slate'}
                  >
                    {stats.bioClicks > 0
                      ? `${formatPercent(checkoutConvPct)} conv.`
                      : `${formatPercent(stats.ctr)} CTR`}
                  </MinimalStatusPill>
                }
              />
            </MinimalSectionGroup>

            {/* NEW Section 2: Interactive 4 Phases List (FASES DO FUNIL) */}
            {brand.phases.length > 0 ? (
              <MinimalSectionGroup
                title="FASES DO FUNIL"
                meta={
                  checklistSummary.total > 0
                    ? `${checklistSummary.done}/${checklistSummary.total} etapas`
                    : `${phaseCount} fases`
                }
              >
                {brand.phases.map((phase) => {
                  const doneCount = phase.checklist.filter((c) => c.done).length;
                  const totalCount = phase.checklist.length;
                  const completionText =
                    totalCount > 0
                      ? `${doneCount}/${totalCount}`
                      : `${Math.round(phase.progress)}%`;
                  const pillTone: MinimalPillTone =
                    totalCount > 0 && doneCount === totalCount
                      ? 'green'
                      : doneCount > 0 || phase.progress >= 40
                        ? 'blue'
                        : 'slate';

                  return (
                    <button
                      key={phase.id}
                      type="button"
                      onClick={() => onOpenBrandProject(brand.id, phase.id)}
                      className="group flex w-full items-center justify-between gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-[#EEF4FF]/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2052E8]/30 cursor-pointer"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-slate-900/[0.07] bg-white/90 text-[10px] font-semibold text-slate-600 tabular-nums">
                          {phase.number === '02' ? (
                            <InstagramLogo size={14} />
                          ) : phase.number === '03' ? (
                            <Globe className="h-3.5 w-3.5 text-[#2052E8]" />
                          ) : phase.number === '04' ? (
                            <WhopLogo variant="badge" size={14} />
                          ) : (
                            phase.number
                          )}
                        </span>

                        <div className="min-w-0">
                          <div className="truncate text-[12.5px] font-semibold tracking-[-0.015em] text-[#141519] transition-colors group-hover:text-[#2052E8]">
                            {getPhaseDisplayTitle(phase)}
                          </div>
                          <div className="truncate text-[11px] text-slate-400">
                            {phase.subtitle}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <MinimalStatusPill tone={pillTone} className="tabular-nums">
                          {completionText}
                        </MinimalStatusPill>
                        <ChevronRight className="h-3.5 w-3.5 text-slate-300 transition-all duration-150 group-hover:translate-x-0.5 group-hover:text-[#2052E8]" />
                      </div>
                    </button>
                  );
                })}
              </MinimalSectionGroup>
            ) : null}

            {/* Open 4-Column Bottom Stat Strip */}
            <MinimalStatStrip
              items={statItems}
              columns={4}
              align="left"
              className="gap-x-3 px-1 pt-0.5 [&>div>div:first-child]:text-[18px] sm:[&>div>div:first-child]:text-[19px]"
            />

            {/* Footer Actions: Primary Abrir Fases + Secondary Dashboard */}
            <footer className="flex items-center justify-between gap-2 border-t border-slate-900/[0.06] pt-3.5 [@media(max-height:780px)]:pt-2.5">
              <button
                type="button"
                onClick={() => onOpenBrandProject(brand.id)}
                className="group inline-flex items-center gap-1.5 rounded-full bg-[#141519] px-4 py-2 text-[12px] font-medium tracking-[-0.01em] text-white shadow-[0_6px_16px_rgba(20,21,25,0.16)] transition-colors duration-150 hover:bg-[#2052E8] cursor-pointer [@media(max-height:780px)]:py-1.5"
              >
                <span>Abrir Fases</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
              </button>

              {onOpenDashboard ? (
                <button
                  type="button"
                  onClick={onOpenDashboard}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-900/[0.1] bg-white/80 px-3.5 py-2 text-[12px] font-medium tracking-[-0.01em] text-[#141519] transition-colors duration-150 hover:border-[#2052E8]/35 hover:bg-[#EEF4FF]/90 hover:text-[#2052E8] cursor-pointer [@media(max-height:780px)]:py-1.5"
                >
                  <BarChart3 className="h-3.5 w-3.5" />
                  <span>Dashboard</span>
                </button>
              ) : (
                <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                  {phaseCount} {phaseCount === 1 ? 'Fase' : 'Fases'}
                </span>
              )}
            </footer>
          </motion.div>
        </AnimatePresence>
      </div>
    </aside>
  );
}

export default BrandPreviewCard;
