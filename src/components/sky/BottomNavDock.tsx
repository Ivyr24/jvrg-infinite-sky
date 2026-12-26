'use client';

import * as React from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { ChevronUp } from 'lucide-react';
import type { SkyBackdropVariant } from '@/lib/art-system';
import type {
  BrandProject,
  DataMode,
  ViewMode,
  WhopConfigStatus,
} from '@/lib/types';
import {
  ACCENT_TOKENS,
  cn,
  formatCurrency,
  getBrandStats,
} from '@/lib/utils';
import { DuotoneIcon } from '@/components/icons/DuotoneIcons';
import { WhopLogo } from '@/components/icons/WhopLogo';

export interface BottomNavDockProps {
  activeView: ViewMode;
  onViewChange: (view: ViewMode) => void;
  activeBrand: BrandProject;
  dataMode: DataMode;
  whopStatus: WhopConfigStatus;
  skyVariant?: SkyBackdropVariant;
  onSkyVariantChange?: (variant: SkyBackdropVariant) => void;
  onToggleDataMode: () => void;
  onOpenIntegrations?: () => void;
  onOpenWhopModal?: () => void;
  onOpenCreateBrand: () => void;
}

interface NavTabItem {
  id: ViewMode;
  label: string;
  renderIcon: (className?: string) => React.JSX.Element;
}

/** Crisp solid geometric network/node icon for the Obsidian Graph view. */
function GraphTabIcon({ className }: { className?: string }): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn('h-[15px] w-[15px] shrink-0', className)}
    >
      <path
        d="M6.4 7.2L12 11.4M17.6 7.2L12 11.4M12 11.4V18.6"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <circle cx="12" cy="11.4" r="3.45" fill="currentColor" />
      <circle cx="5.6" cy="6.6" r="2.35" fill="currentColor" />
      <circle cx="18.4" cy="6.6" r="2.35" fill="currentColor" />
      <circle cx="12" cy="18.9" r="2.35" fill="currentColor" />
    </svg>
  );
}

/** Crisp solid isometric layered stack icon for the Phases view. */
function PhasesTabIcon({ className }: { className?: string }): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn('h-[15px] w-[15px] shrink-0', className)}
    >
      <path
        d="M11.63 3.28a.8.8 0 0 1 .74 0l8.08 4.25a.65.65 0 0 1 0 1.15l-8.08 4.25a.8.8 0 0 1-.74 0L3.55 8.68a.65.65 0 0 1 0-1.15l8.08-4.25Z"
        fill="currentColor"
      />
      <path
        d="M3.8 12.65 12 16.95l8.2-4.3"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M3.8 16.55 12 20.85l8.2-4.3"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Crisp progress/trend chart icon for the Dashboard tab. */
function DashboardTabIcon({
  className,
}: {
  className?: string;
}): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn('h-[15px] w-[15px] shrink-0', className)}
    >
      <path
        d="M4.2 5.4V17.4C4.2 18.62 5.18 19.6 6.4 19.6H19.6"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M7.8 14.9L11.25 11.2L14 13.55L18.95 8.35"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M15.4 8.15H19.15V11.9"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Bold solid geometric plus icon for the right floating circular action button. */
function PlusActionIcon({ className }: { className?: string }): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      className={cn('h-3.5 w-3.5 shrink-0', className)}
    >
      <rect x="8.85" y="3.6" width="2.3" height="12.8" rx="1.15" fill="currentColor" />
      <rect x="3.6" y="8.85" width="12.8" height="2.3" rx="1.15" fill="currentColor" />
    </svg>
  );
}

const NAV_TABS: ReadonlyArray<NavTabItem> = [
  {
    id: 'graph',
    label: 'Graph',
    renderIcon: (className) => <GraphTabIcon className={className} />,
  },
  {
    id: 'isometric',
    label: 'Phases',
    renderIcon: (className) => <PhasesTabIcon className={className} />,
  },
  {
    id: 'dashboard',
    label: 'Dashboard',
    renderIcon: (className) => <DashboardTabIcon className={className} />,
  },
];

const SKY_VARIANT_CYCLE: readonly SkyBackdropVariant[] = [
  'light-a',
  'light-b',
];

const SKY_VARIANT_META: Record<
  SkyBackdropVariant,
  { label: string; dotClass: string; nextLabel: string }
> = {
  'light-a': {
    label: 'Claro A',
    dotClass: 'bg-[#8CC0FF]',
    nextLabel: 'Claro B',
  },
  'light-b': {
    label: 'Claro B',
    dotClass: 'bg-[#F5C57A]',
    nextLabel: 'Claro A',
  },
};

function getBrandMonogram(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'JV';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

/**
 * Compact Frosted-Glass Floating Bottom Menu (`BottomNavDock`):
 * - Row 1: Slim floating mini context strip (Data Mode toggle pill | Active Brand + Goal + Whop Sync pill | + New Brand circular button)
 * - Row 2: Airy translucent glass capsule tab bar (`Graph`, `Phases`, `Dashboard`) with spring-animated solid dark active pill (`#141519`).
 */
export function BottomNavDock({
  activeView,
  onViewChange,
  activeBrand,
  dataMode,
  whopStatus,
  skyVariant,
  onSkyVariantChange,
  onToggleDataMode,
  onOpenIntegrations,
  onOpenWhopModal,
  onOpenCreateBrand,
}: BottomNavDockProps): React.JSX.Element {
  const [contextStripOpen, setContextStripOpen] = React.useState(false);

  React.useEffect(() => {
    if (!contextStripOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setContextStripOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [contextStripOpen]);

  const handleOpenIntegrations = onOpenIntegrations ?? onOpenWhopModal;
  const activeSkyVariant: SkyBackdropVariant = skyVariant ?? 'light-a';
  const skyMeta = SKY_VARIANT_META[activeSkyVariant];

  const handleCycleSky = () => {
    if (!onSkyVariantChange) return;
    const currentIndex = SKY_VARIANT_CYCLE.indexOf(activeSkyVariant);
    const nextVariant =
      SKY_VARIANT_CYCLE[(currentIndex + 1) % SKY_VARIANT_CYCLE.length];
    onSkyVariantChange(nextVariant);
  };
  const isLiveMode = dataMode === 'live';
  const isWhopConnected = whopStatus.connected;

  const stats = getBrandStats(activeBrand, dataMode);
  const currentRevenueFormatted = formatCurrency(stats.revenue);
  const targetRevenueFormatted = formatCurrency(stats.revenueTarget, {
    compact: true,
  });
  const goalReadout = `${currentRevenueFormatted} / ${targetRevenueFormatted}`;

  const dataModeLabel = isLiveMode
    ? isWhopConnected
      ? 'Real · Live'
      : 'Real · $0'
    : 'Preview';

  const dataModeTooltip = isLiveMode
    ? isWhopConnected
      ? 'Real mode active (Whop Live data). Click to switch to Preview.'
      : 'Real mode active ($0 baseline without Whop key). Click to switch to Preview.'
    : 'Preview mode active (sample showcase data). Click to switch to Real ($0).';

  const whopLabel = isWhopConnected ? 'Whop Live' : 'Integrações';
  const whopTooltip = whopStatus.error
    ? `Whop: ${whopStatus.error}`
    : isWhopConnected
      ? `Whop conectada${whopStatus.companyName ? ` (${whopStatus.companyName})` : ''} — gerenciar Whop, Meta e Pixel`
      : 'Abrir central de integrações (Whop · Meta · Pixel)';

  const accentToken = ACCENT_TOKENS[activeBrand.tone] ?? ACCENT_TOKENS.cobalt;

  const frostedGlassPillClass =
    'border border-white/60 bg-white/55 shadow-[0_10px_28px_rgba(12,28,84,0.16),inset_0_1px_0_rgba(255,255,255,0.65)] backdrop-blur-xl';

  return (
    <MotionConfig reducedMotion="user">
      <div className="pointer-events-none fixed bottom-4 left-1/2 z-50 flex max-w-[94vw] -translate-x-1/2 flex-col items-center gap-2">
        {/* Row 1 — Collapsible Floating Mini Context Strip (Hidden by Default) */}
        <AnimatePresence initial={false}>
          {contextStripOpen ? (
            <motion.div
              key="dock-context-strip"
              initial={{ opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1.5"
            >
              {/* Left Floating Pill: Preview / Real Data Mode Toggle */}
              <button
                type="button"
                onClick={onToggleDataMode}
                aria-pressed={isLiveMode}
                title={dataModeTooltip}
                className={cn(
                  frostedGlassPillClass,
                  'group inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-medium tracking-[-0.015em] text-slate-900 transition-all duration-150 hover:bg-white/75 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2048ff]/35',
                )}
              >
                <DuotoneIcon
                  name={isLiveMode ? (isWhopConnected ? 'secure' : 'fluid') : 'fast'}
                  tone={isLiveMode ? (isWhopConnected ? 'green' : 'blue') : 'orange'}
                  size={13}
                  className="shrink-0 transition-transform duration-150 group-hover:scale-105"
                />
                <span className="whitespace-nowrap tabular-nums">{dataModeLabel}</span>
              </button>

              {/* Center Floating Pill: Active Brand + Goal Readout + Integrations Status */}
              <button
                type="button"
                onClick={handleOpenIntegrations}
                title={whopTooltip}
                className={cn(
                  frostedGlassPillClass,
                  'group inline-flex h-7 min-w-0 max-w-[60vw] cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] tracking-[-0.015em] transition-all duration-150 hover:bg-white/75 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2048ff]/35 sm:max-w-none',
                )}
              >
                {/* Mini Brand Medallion */}
                <span
                  className="relative flex h-4 w-4 shrink-0 items-center justify-center overflow-hidden rounded-full ring-1 ring-black/15"
                  style={{
                    backgroundColor: activeBrand.logoImage
                      ? '#1e1915'
                      : accentToken.hex,
                  }}
                >
                  {activeBrand.logoImage ? (
                    <img
                      src={activeBrand.logoImage}
                      alt={activeBrand.name}
                      className="h-full w-full scale-[1.15] object-cover"
                    />
                  ) : (
                    <span className="text-[7.5px] font-semibold tracking-tight text-white">
                      {getBrandMonogram(activeBrand.name)}
                    </span>
                  )}
                </span>

                {/* Brand Name + Goal Readout */}
                <span className="flex min-w-0 items-baseline gap-1.5">
                  <span className="truncate font-semibold tracking-[-0.02em] text-slate-900">
                    {activeBrand.name}
                  </span>
                  <span className="hidden shrink-0 font-medium text-slate-700 tabular-nums min-[420px]:inline">
                    {goalReadout}
                  </span>
                </span>

                {/* Crisp Whop Sync Indicator */}
                <span className="hidden shrink-0 items-center gap-1.5 border-l border-slate-900/15 pl-1.5 sm:inline-flex">
                  <WhopLogo variant="badge" size={14} className="shrink-0" />
                  <span
                    className={cn(
                      'whitespace-nowrap text-[11px] font-medium',
                      isWhopConnected ? 'text-emerald-800' : 'text-slate-800',
                    )}
                  >
                    {whopLabel}
                  </span>
                </span>

                {/* Compact mobile Whop status indicator */}
                <span className="inline-flex shrink-0 items-center sm:hidden">
                  <WhopLogo variant="badge" size={14} className="shrink-0" />
                </span>
              </button>

              {/* Compact Sky Backdrop Cycle Pill (Claro A -> Claro B) */}
              {onSkyVariantChange ? (
                <button
                  type="button"
                  onClick={handleCycleSky}
                  aria-label={`Alternar fundo do céu (atual: ${skyMeta.label}, próximo: ${skyMeta.nextLabel})`}
                  title={`Céu: ${skyMeta.label} · clique para mudar para ${skyMeta.nextLabel}`}
                  className={cn(
                    frostedGlassPillClass,
                    'group inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium tracking-[-0.015em] text-slate-900 transition-all duration-150 hover:bg-white/75 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2048ff]/35',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'h-2 w-2 shrink-0 rounded-full ring-1 ring-slate-900/15 transition-transform duration-150 group-hover:scale-110',
                      skyMeta.dotClass,
                    )}
                  />
                  <span className="hidden whitespace-nowrap min-[480px]:inline">
                    {skyMeta.label}
                  </span>
                </button>
              ) : null}

              {/* Right Circular Action Button: + New Brand */}
              <button
                type="button"
                onClick={onOpenCreateBrand}
                aria-label="New Brand"
                title="New Brand"
                className={cn(
                  frostedGlassPillClass,
                  'flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-900 transition-all duration-150 hover:scale-[1.04] hover:bg-white/75 active:scale-[0.95] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2048ff]/35',
                )}
              >
                <PlusActionIcon />
              </button>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {/* Row 2 — Essential Navigation Capsule + Compact Circular Expand Arrow */}
        <div className="pointer-events-auto flex items-center gap-2">
          <nav
            aria-label="Primary navigation"
            className={cn(
              frostedGlassPillClass,
              'flex items-center gap-0.5 rounded-full p-1',
            )}
          >
            {NAV_TABS.map((tab) => {
              const isActive = activeView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onViewChange(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'relative inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium tracking-[-0.015em] transition-colors duration-150 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2048ff]/40',
                    isActive
                      ? 'text-white'
                      : 'text-slate-900 hover:bg-white/40',
                  )}
                >
                  {isActive ? (
                    <motion.span
                      layoutId="jvrg-bottom-tab-pill"
                      transition={{
                        type: 'spring',
                        stiffness: 460,
                        damping: 36,
                        mass: 0.85,
                      }}
                      className="pointer-events-none absolute inset-0 rounded-full bg-[#141519] bg-gradient-to-b from-[#26272c] via-[#141519] to-[#0f1013] shadow-[0_3px_12px_rgba(0,0,0,0.3),0_1px_2px_rgba(0,0,0,0.2),inset_0_1px_0.5px_rgba(255,255,255,0.2)]"
                    />
                  ) : null}

                  <span className="relative z-10 inline-flex items-center gap-1.5">
                    {tab.renderIcon()}
                    <span className="whitespace-nowrap">{tab.label}</span>
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Compact Circular Arrow Button to Toggle Secondary Controls Strip */}
          <button
            type="button"
            onClick={() => setContextStripOpen((prev) => !prev)}
            aria-expanded={contextStripOpen}
            aria-label={
              contextStripOpen
                ? 'Ocultar controles rápidos'
                : 'Mostrar controles rápidos (Modo, Marca, Céu, Nova Marca)'
            }
            title={
              contextStripOpen ? 'Ocultar controles' : 'Mais opções'
            }
            className={cn(
              frostedGlassPillClass,
              'flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-800 transition-all duration-150 hover:bg-white/75 hover:text-[#141519] active:scale-[0.94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2048ff]/35',
              contextStripOpen && 'bg-white/80 text-[#141519]',
            )}
          >
            <ChevronUp
              aria-hidden="true"
              className={cn(
                'h-4 w-4 transition-transform duration-200',
                contextStripOpen && 'rotate-180',
              )}
            />
          </button>
        </div>
      </div>
    </MotionConfig>
  );
}

export default BottomNavDock;
