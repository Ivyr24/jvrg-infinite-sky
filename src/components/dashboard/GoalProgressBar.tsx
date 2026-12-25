'use client';

import * as React from 'react';
import { motion } from 'framer-motion';
import { ART_TOKENS } from '@/lib/art-system';
import type { AccentTone } from '@/lib/types';
import { cn, formatPercent } from '@/lib/utils';

export type GoalProgressTone =
  | 'ultramarine-solar'
  | 'lavender-coral'
  | 'coral-cobalt'
  | 'cobalt-sunlit'
  | 'gold-rose'
  | AccentTone;

export interface GoalProgressBarProps {
  label?: string;
  currentDisplay: string;
  targetDisplay: string;
  percent: number;
  tone?: GoalProgressTone;
  compact?: boolean;
  className?: string;
}

const {
  ultramarine,
  cobalt,
  lavender,
  sunlitGold,
  sunlitRose,
  solarOrange,
  coral,
} = ART_TOKENS.colors;

/**
 * Sky Stipple v6 gradients strictly aligned to ART_TOKENS.colors:
 * ultramarine -> sunlitGold -> solarOrange and cobalt -> lavender -> coral.
 */
const GRADIENT_BY_TONE: Record<GoalProgressTone, string> = {
  'ultramarine-solar': `linear-gradient(90deg, ${ultramarine} 0%, ${cobalt} 28%, ${sunlitGold} 68%, ${solarOrange} 100%)`,
  'lavender-coral': `linear-gradient(90deg, ${cobalt} 0%, ${lavender} 42%, ${solarOrange} 76%, ${coral} 100%)`,
  'coral-cobalt': `linear-gradient(90deg, ${ultramarine} 0%, ${sunlitGold} 64%, ${solarOrange} 100%)`,
  'cobalt-sunlit': `linear-gradient(90deg, ${cobalt} 0%, ${lavender} 46%, ${coral} 100%)`,
  'gold-rose': `linear-gradient(90deg, ${sunlitGold} 0%, ${solarOrange} 48%, ${sunlitRose} 100%)`,
  coral: `linear-gradient(90deg, ${ultramarine} 0%, ${lavender} 48%, ${solarOrange} 100%)`,
  cobalt: `linear-gradient(90deg, ${ultramarine} 0%, ${cobalt} 52%, ${lavender} 100%)`,
  gold: `linear-gradient(90deg, ${lavender} 0%, ${sunlitGold} 54%, ${solarOrange} 100%)`,
  rose: `linear-gradient(90deg, ${cobalt} 0%, ${sunlitRose} 56%, ${coral} 100%)`,
};

const STIPPLE_NOISE_SVG =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='96' height='12'%3E%3Cfilter id='s'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='1.18' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23s)' opacity='0.65'/%3E%3C/svg%3E\")";

const STIPPLE_DOT_MATRIX =
  'radial-gradient(circle, rgba(255, 255, 255, 0.42) 0.75px, transparent 0.95px)';

export function GoalProgressBar({
  label,
  currentDisplay,
  targetDisplay,
  percent,
  tone = 'ultramarine-solar',
  compact = false,
  className,
}: GoalProgressBarProps) {
  const clamped = Number.isFinite(percent)
    ? Math.min(100, Math.max(0, percent))
    : 0;
  const visualPercent = clamped > 0 ? Math.max(clamped, 2.2) : 0;

  return (
    <div className={cn('w-full space-y-1', className)}>
      <div className="flex items-baseline justify-between gap-2">
        {label ? (
          <span className="truncate text-[12.5px] font-medium leading-tight tracking-[-0.01em] text-slate-800">
            {label}
          </span>
        ) : (
          <span />
        )}

        <div className="flex shrink-0 items-baseline gap-1.5 tabular-nums">
          <span
            className={cn(
              'leading-tight text-slate-500',
              compact ? 'text-[11px]' : 'text-[12px]',
            )}
          >
            {currentDisplay}
            <span className="mx-0.5 text-slate-300">/</span>
            {targetDisplay}
          </span>
          {compact ? (
            <span className="text-[11px] leading-tight text-slate-300">·</span>
          ) : null}
          <span
            className={cn(
              'font-semibold leading-tight text-slate-950',
              compact ? 'text-[11px]' : 'min-w-[38px] text-right text-[12px]',
            )}
          >
            {formatPercent(clamped)}
          </span>
        </div>
      </div>

      <div
        role="progressbar"
        aria-label={label ?? 'Progresso da meta'}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
        className="relative h-[5px] w-full overflow-hidden rounded-full bg-slate-900/[0.08] [container-type:inline-size]"
      >
        <motion.div
          className="relative h-full overflow-hidden rounded-full"
          initial={false}
          animate={{ width: `${visualPercent}%` }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        >
          {/* Full-width gradient anchored to container so partial progress reveals exact color progression */}
          <div
            className="h-full w-[100cqi]"
            style={{ backgroundImage: GRADIENT_BY_TONE[tone] }}
          />
          {/* Fine-grain stipple noise layer */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-45 mix-blend-overlay"
            style={{ backgroundImage: STIPPLE_NOISE_SVG }}
          />
          {/* Tactile micro-dot dither texture */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-55"
            style={{
              backgroundImage: STIPPLE_DOT_MATRIX,
              backgroundSize: '4px 4px',
            }}
          />
        </motion.div>
      </div>
    </div>
  );
}

export default GoalProgressBar;
