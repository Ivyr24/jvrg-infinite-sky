'use client';

import * as React from 'react';
import type { BrandProject, ViewMode } from '@/lib/types';
import { ACCENT_TOKENS, cn } from '@/lib/utils';

export interface TopBrandMarkProps {
  activeBrand: BrandProject;
  activeView: ViewMode;
  onSelectBrandHome?: () => void;
}

const VIEW_DISPLAY_LABELS: Record<ViewMode, string> = {
  graph: 'Graph',
  isometric: 'Phases',
  dashboard: 'Dashboard',
};

function getBrandMonogram(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'JV';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

/**
 * Ultra-discreet floating top-left brand pill.
 * Keeps 100% of the top sky unobstructed (zero full-width header bar) while showing
 * `JVRG` + subtle divider + Alma West logo medallion + active brand name.
 */
export function TopBrandMark({
  activeBrand,
  activeView,
  onSelectBrandHome,
}: TopBrandMarkProps): React.JSX.Element {
  const accentToken = ACCENT_TOKENS[activeBrand.tone] ?? ACCENT_TOKENS.cobalt;
  const viewLabel = VIEW_DISPLAY_LABELS[activeView];
  const isInteractive = typeof onSelectBrandHome === 'function';

  const pillClasses = cn(
    'pointer-events-auto inline-flex items-center gap-2 rounded-full border border-white/60 bg-white/55 px-3 py-1 shadow-[0_10px_28px_rgba(12,28,84,0.16),inset_0_1px_0_rgba(255,255,255,0.65)] backdrop-blur-xl transition-all duration-150',
    isInteractive &&
      'cursor-pointer hover:bg-white/70 hover:shadow-[0_12px_30px_rgba(12,28,84,0.2),inset_0_1px_0_rgba(255,255,255,0.75)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2048ff]/35',
  );

  const innerContent = (
    <>
      <span className="shrink-0 text-[12.5px] font-semibold tracking-[-0.02em] text-slate-900">
        JVRG
      </span>

      <span
        aria-hidden="true"
        className="h-3 w-px shrink-0 bg-slate-900/15"
      />

      <span className="flex min-w-0 items-center gap-1.5">
        <span
          className="relative flex h-[18px] w-[18px] shrink-0 items-center justify-center overflow-hidden rounded-full ring-1 ring-black/15"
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
            <span className="text-[8px] font-semibold tracking-tight text-white">
              {getBrandMonogram(activeBrand.name)}
            </span>
          )}
        </span>

        <span className="max-w-[140px] truncate text-[12px] font-semibold tracking-[-0.02em] text-slate-900 sm:max-w-[180px]">
          {activeBrand.name}
        </span>
      </span>
    </>
  );

  return (
    <div
      data-active-view={activeView}
      className="pointer-events-none fixed top-4 left-5 z-30"
    >
      {isInteractive ? (
        <button
          type="button"
          onClick={onSelectBrandHome}
          aria-label={`JVRG — ${activeBrand.name} (${viewLabel})`}
          title={`JVRG · ${activeBrand.name} — ${viewLabel}`}
          className={pillClasses}
        >
          {innerContent}
        </button>
      ) : (
        <div
          aria-label={`JVRG — ${activeBrand.name} (${viewLabel})`}
          title={`JVRG · ${activeBrand.name} — ${viewLabel}`}
          className={pillClasses}
        >
          {innerContent}
        </div>
      )}
    </div>
  );
}

export default TopBrandMark;
