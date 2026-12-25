'use client';

import * as React from 'react';
import type { DataMode, ViewMode, WhopConfigStatus } from '@/lib/types';
import { cn } from '@/lib/utils';

export interface TopNavProps {
  activeView: ViewMode;
  onViewChange: (v: ViewMode) => void;
  activeBrandName?: string;
  showBrandBreadcrumb?: boolean;
  whopStatus: WhopConfigStatus;
  dataMode: DataMode;
  onToggleDataMode: () => void;
  onOpenWhopModal: () => void;
}

const NAV_ITEMS: ReadonlyArray<{ id: ViewMode; label: string }> = [
  { id: 'graph', label: 'Graph' },
  { id: 'isometric', label: 'Fases Isométricas' },
  { id: 'dashboard', label: 'Dashboard' },
];

/**
 * Whisper-quiet translucent editorial navigation bar matching Mockup v3.
 * Left: JVRG wordmark + optional `// ALMA WEST` mono breadcrumb.
 * Center: `Graph / Fases Isométricas / Dashboard` with ultra-minimal bracket + hairline cue.
 * Right: `Preview / Real` micro-toggle + `Whop · Live` (or `Whop · Sync`) glowing status trigger.
 */
export function TopNav({
  activeView,
  onViewChange,
  activeBrandName,
  showBrandBreadcrumb = false,
  whopStatus,
  dataMode,
  onToggleDataMode,
  onOpenWhopModal,
}: TopNavProps) {
  const isLiveMode = dataMode === 'live';
  const isWhopConnected = whopStatus.connected;

  const whopLabel = isWhopConnected ? 'Whop · Live' : 'Whop · Sync';
  const whopDotColor = isWhopConnected ? '#1e6ceb' : '#ea5846';
  const whopDotGlow = isWhopConnected
    ? '0 0 8px rgba(30, 108, 235, 0.72), 0 0 2px rgba(30, 108, 235, 0.9)'
    : '0 0 8px rgba(234, 88, 70, 0.72), 0 0 2px rgba(234, 88, 70, 0.9)';

  const whopTooltip = whopStatus.error
    ? `Whop: ${whopStatus.error}`
    : isWhopConnected
      ? `Whop conectado${whopStatus.companyName ? ` (${whopStatus.companyName})` : ''} — clique para configurar`
      : 'Configurar ou sincronizar integração Whop';

  const modeTooltip = isLiveMode
    ? isWhopConnected
      ? 'Modo Real ativo (dados Whop Live). Clique para alternar para Preview.'
      : 'Modo Real ativo ($0 inicial sem chave Whop). Clique para alternar para Preview.'
    : 'Modo Preview ativo (dataset demonstrativo). Clique para alternar para Real ($0).';

  return (
    <header className="sticky top-0 z-40 h-14 w-full border-b border-slate-900/[0.07] bg-white/75 backdrop-blur-md">
      <div className="mx-auto grid h-full w-full grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 sm:px-7">
        {/* Left: JVRG Wordmark + Optional Brand Breadcrumb */}
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => onViewChange('graph')}
            className="shrink-0 cursor-pointer text-[15px] font-medium tracking-[-0.025em] text-[#111827] transition-opacity hover:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/15 rounded"
          >
            JVRG
          </button>

          {showBrandBreadcrumb && activeBrandName ? (
            <div className="hidden min-w-0 items-center gap-2 sm:flex">
              <span
                aria-hidden="true"
                className="font-mono text-[11px] font-normal text-slate-400/80 select-none"
              >
                {'//'}
              </span>
              <span
                className="max-w-[160px] truncate font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-slate-600 lg:max-w-[220px]"
                title={activeBrandName}
              >
                {activeBrandName}
              </span>
            </div>
          ) : null}
        </div>

        {/* Center: Ultra-Minimalist Swiss Editorial View Switcher */}
        <nav
          aria-label="Navegação principal"
          className="flex h-full items-center justify-center gap-1.5 sm:gap-3"
        >
          {NAV_ITEMS.map((item, index) => {
            const isActive = activeView === item.id;
            return (
              <React.Fragment key={item.id}>
                {index > 0 ? (
                  <span
                    aria-hidden="true"
                    className="select-none text-[12px] font-light text-slate-300"
                  >
                    /
                  </span>
                ) : null}

                <button
                  type="button"
                  onClick={() => onViewChange(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'group relative inline-flex h-full cursor-pointer items-center gap-1 px-1 text-[12.5px] tracking-[-0.01em] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-900/15 sm:text-[13px]',
                    isActive
                      ? 'font-medium text-[#111827]'
                      : 'font-normal text-[#64748b] hover:text-[#111827]',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'font-mono text-[11.5px] font-normal text-slate-400 transition-opacity duration-150 select-none',
                      isActive ? 'opacity-100' : 'opacity-0',
                    )}
                  >
                    [
                  </span>
                  <span className="whitespace-nowrap">{item.label}</span>
                  <span
                    aria-hidden="true"
                    className={cn(
                      'font-mono text-[11.5px] font-normal text-slate-400 transition-opacity duration-150 select-none',
                      isActive ? 'opacity-100' : 'opacity-0',
                    )}
                  >
                    ]
                  </span>
                  <span
                    aria-hidden="true"
                    className={cn(
                      'pointer-events-none absolute inset-x-2 bottom-0 h-[1.5px] rounded-full bg-[#111827]/75 transition-opacity duration-150',
                      isActive ? 'opacity-100' : 'opacity-0',
                    )}
                  />
                </button>
              </React.Fragment>
            );
          })}
        </nav>

        {/* Right: Preview / Real Micro-Toggle + Whop Status Button */}
        <div className="flex items-center justify-end gap-2 sm:gap-3.5">
          <button
            type="button"
            onClick={onToggleDataMode}
            aria-pressed={isLiveMode}
            title={modeTooltip}
            className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full border border-slate-900/[0.08] bg-white/60 px-2.5 font-mono text-[10.5px] tracking-[0.02em] text-slate-500 transition-all duration-150 hover:border-slate-900/[0.16] hover:bg-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/15"
          >
            <span
              className={cn(
                'items-center gap-1 transition-colors',
                !isLiveMode
                  ? 'inline-flex font-medium text-[#111827]'
                  : 'hidden sm:inline-flex text-slate-400',
              )}
            >
              {!isLiveMode ? (
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-[#ea5846]"
                />
              ) : null}
              <span>Preview</span>
            </span>

            <span
              aria-hidden="true"
              className="hidden text-slate-300 select-none sm:inline"
            >
              /
            </span>

            <span
              className={cn(
                'items-center gap-1 transition-colors',
                isLiveMode
                  ? 'inline-flex font-medium text-[#111827]'
                  : 'hidden sm:inline-flex text-slate-400',
              )}
            >
              {isLiveMode ? (
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-[#1e6ceb]"
                />
              ) : null}
              <span>
                {isLiveMode && !isWhopConnected ? 'Real · $0' : 'Real'}
              </span>
            </span>
          </button>

          <span
            aria-hidden="true"
            className="hidden h-3.5 w-px bg-slate-900/[0.09] sm:block"
          />

          <button
            type="button"
            onClick={onOpenWhopModal}
            title={whopTooltip}
            className="group inline-flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-[12.5px] font-normal tracking-[-0.01em] text-slate-600 transition-colors duration-150 hover:bg-slate-900/[0.04] hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/15"
          >
            <span className="whitespace-nowrap">{whopLabel}</span>
            <span
              aria-hidden="true"
              className="relative flex h-2 w-2 items-center justify-center"
            >
              <span
                className="h-[7px] w-[7px] rounded-full transition-transform duration-150 group-hover:scale-110"
                style={{
                  backgroundColor: whopDotColor,
                  boxShadow: whopDotGlow,
                }}
              />
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}

export default TopNav;
