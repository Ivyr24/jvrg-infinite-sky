'use client';

import * as React from 'react';
import type { DuotoneTone } from '@/lib/types';
import { cn } from '@/lib/utils';
import {
  DuotoneIcon,
  type DuotoneIconName,
} from '@/components/icons/DuotoneIcons';

export type MinimalPillTone =
  | 'green'
  | 'amber'
  | 'orange'
  | 'blue'
  | 'purple'
  | 'navy'
  | 'cyan'
  | 'slate'
  | 'rose';
export type MinimalCardVariant = 'frosted' | 'obsidian';
export type MinimalSurfaceTone = 'light' | 'dark';

export interface MinimalStatItem {
  id?: string;
  label: string;
  value: string | number;
  hint?: string;
  tone?: MinimalPillTone;
}

export interface MinimalCardProps extends React.HTMLAttributes<HTMLDivElement> {
  padding?: 'none' | 'sm' | 'md' | 'lg';
  variant?: MinimalCardVariant;
}

const CARD_PADDING_CLASSES: Record<NonNullable<MinimalCardProps['padding']>, string> = {
  none: 'p-0',
  sm: 'p-4',
  md: 'p-5 sm:p-6',
  lg: 'p-6 sm:p-7',
};

const CARD_VARIANT_CLASSES: Record<MinimalCardVariant, string> = {
  frosted:
    'border border-white/75 bg-white/84 text-[#141519] backdrop-blur-xl shadow-[0_20px_54px_rgba(14,32,96,0.10)]',
  obsidian:
    'border border-white/12 bg-[#1B1C23]/92 text-white backdrop-blur-xl shadow-[0_24px_60px_rgba(10,16,40,0.28)]',
};

/**
 * Pure minimalist translucent frosted glass (default) or obsidian dark card primitive:
 * lets the animated sky softly breathe behind every surface while keeping text razor-sharp.
 */
export const MinimalCard = React.forwardRef<HTMLDivElement, MinimalCardProps>(
  function MinimalCard(
    { padding = 'md', variant = 'frosted', className, children, ...props },
    ref,
  ) {
    return (
      <div
        ref={ref}
        className={cn(
          'rounded-[22px] transition-colors',
          CARD_VARIANT_CLASSES[variant],
          CARD_PADDING_CLASSES[padding],
          className,
        )}
        {...props}
      >
        {children}
      </div>
    );
  },
);

export interface ObsidianPixelWaveProps {
  height?: number;
  className?: string;
}

const PIXEL_WAVE_BLOCKS: ReadonlyArray<{
  x: number;
  y: number;
  fill: string;
  opacity: number;
}> = (() => {
  // Deterministic cobalt pixel-dither gradient inspired by Reference Image 3
  const cols = 36;
  const rows = 5;
  const palette = ['#2052E8', '#3B6BFF', '#5B87FF', '#8CB0FF', '#C4D8FF'];
  const blocks: Array<{ x: number; y: number; fill: string; opacity: number }> = [];

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      // Smooth wave ridge height across horizontal axis
      const wave =
        Math.sin((col / cols) * Math.PI * 2.2 - 0.5) * 0.5 +
        Math.cos((col / cols) * Math.PI * 4.5) * 0.28;
      const hash = ((col * 37 + row * 71 + 13) % 100) / 100;
      const densityThreshold = 0.92 - row * 0.21 + wave * 0.18;

      if (row === 0 || hash < densityThreshold) {
        const colorIdx = Math.min(
          palette.length - 1,
          Math.max(0, Math.floor((row * 0.85 + hash * 1.6) % palette.length)),
        );
        const opacity = Math.max(0.18, Math.min(0.95, 0.96 - row * 0.16 - hash * 0.12));
        blocks.push({
          x: col * 10,
          y: row * 10,
          fill: palette[colorIdx],
          opacity: Math.round(opacity * 100) / 100,
        });
      }
    }
  }
  return blocks;
})();

/**
 * Decorative cobalt pixel-dither top gradient strip for obsidian cards
 * (Reference Image 3 aesthetic: crisp stepped pixel mosaic tapering into charcoal).
 */
export function ObsidianPixelWave({
  height = 46,
  className,
}: ObsidianPixelWaveProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none relative w-full overflow-hidden select-none',
        className,
      )}
      style={{ height }}
    >
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(32,82,232,0.52) 0%, rgba(59,107,255,0.22) 55%, rgba(27,28,35,0) 100%)',
        }}
      />
      <svg
        viewBox="0 0 360 50"
        preserveAspectRatio="none"
        className="relative block h-full w-full"
      >
        {PIXEL_WAVE_BLOCKS.map((block, index) => (
          <rect
            key={index}
            x={block.x}
            y={block.y}
            width="9.4"
            height="9.4"
            rx="1"
            fill={block.fill}
            fillOpacity={block.opacity}
          />
        ))}
      </svg>
    </div>
  );
}

const PILL_TONE_CLASSES: Record<MinimalPillTone, string> = {
  green: 'border-[#129A67]/80 bg-[#E8F8F0] text-[#0E7B52] shadow-[0_1px_2px_rgba(18,154,103,0.08)]',
  amber: 'border-[#F57C00]/80 bg-[#FFF3E6] text-[#C45A00] shadow-[0_1px_2px_rgba(245,124,0,0.08)]',
  orange: 'border-[#F57C00]/80 bg-[#FFF3E6] text-[#C45A00] shadow-[0_1px_2px_rgba(245,124,0,0.08)]',
  blue: 'border-[#1B66F0]/80 bg-[#EBF3FF] text-[#1554C9] shadow-[0_1px_2px_rgba(27,102,240,0.08)]',
  purple: 'border-[#7C4DFF]/80 bg-[#F2ECFF] text-[#6638DF] shadow-[0_1px_2px_rgba(124,77,255,0.08)]',
  navy: 'border-[#213B8C]/80 bg-[#ECEFF9] text-[#1B3175] shadow-[0_1px_2px_rgba(33,59,140,0.08)]',
  cyan: 'border-[#06A5B8]/80 bg-[#E7F9FB] text-[#067B8A] shadow-[0_1px_2px_rgba(6,165,184,0.08)]',
  slate: 'border-[#4F6286]/65 bg-[#EFF3FA] text-[#354666] shadow-[0_1px_2px_rgba(33,59,140,0.06)]',
  rose: 'border-[#DF3E6B]/75 bg-[#FFF0F4] text-[#B8284F] shadow-[0_1px_2px_rgba(223,62,107,0.08)]',
};

const PILL_DARK_TONE_CLASSES: Record<MinimalPillTone, string> = {
  green: 'border-[#34D399]/65 bg-[#129A67]/20 text-[#6EE7B7]',
  amber: 'border-[#FBBF24]/65 bg-[#F57C00]/20 text-[#FCD34D]',
  orange: 'border-[#FB923C]/65 bg-[#F57C00]/20 text-[#FDBA74]',
  blue: 'border-[#60A5FA]/65 bg-[#1B66F0]/22 text-[#93C5FD]',
  purple: 'border-[#A78BFA]/65 bg-[#7C4DFF]/22 text-[#C4B5FD]',
  navy: 'border-[#818CF8]/60 bg-[#213B8C]/30 text-[#C7D2FE]',
  cyan: 'border-[#22D3EE]/65 bg-[#06A5B8]/22 text-[#67E8F9]',
  slate: 'border-white/25 bg-white/10 text-white/80',
  rose: 'border-[#FB7185]/65 bg-[#DF3E6B]/22 text-[#FDA4AF]',
};

const PILL_DOT_CLASSES: Record<MinimalPillTone, string> = {
  green: 'bg-[#129A67]',
  amber: 'bg-[#F57C00]',
  orange: 'bg-[#F57C00]',
  blue: 'bg-[#1B66F0]',
  purple: 'bg-[#7C4DFF]',
  navy: 'bg-[#213B8C]',
  cyan: 'bg-[#06A5B8]',
  slate: 'bg-[#4F6286]',
  rose: 'bg-[#DF3E6B]',
};

const PILL_DARK_DOT_CLASSES: Record<MinimalPillTone, string> = {
  green: 'bg-[#6EE7B7]',
  amber: 'bg-[#FCD34D]',
  orange: 'bg-[#FDBA74]',
  blue: 'bg-[#93C5FD]',
  purple: 'bg-[#C4B5FD]',
  navy: 'bg-[#C7D2FE]',
  cyan: 'bg-[#67E8F9]',
  slate: 'bg-white/65',
  rose: 'bg-[#FDA4AF]',
};

const PILL_TO_DUOTONE_TONE: Record<MinimalPillTone, DuotoneTone> = {
  green: 'green',
  amber: 'orange',
  orange: 'orange',
  blue: 'blue',
  purple: 'purple',
  navy: 'navy',
  cyan: 'cyan',
  slate: 'navy',
  rose: 'purple',
};

export interface MinimalStatusPillProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: MinimalPillTone;
  surface?: MinimalSurfaceTone;
  dot?: boolean;
  icon?: DuotoneIconName;
}

/**
 * Unified minimalist outlined pastel pill tag (matching the project-wide duotone pill system).
 */
export function MinimalStatusPill({
  tone = 'slate',
  surface = 'light',
  dot = false,
  icon,
  className,
  children,
  ...props
}: MinimalStatusPillProps) {
  const isDark = surface === 'dark';
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border-[1.25px] px-2.5 py-[3.5px] text-[11px] font-medium tracking-[-0.01em] leading-none whitespace-nowrap select-none',
        isDark ? PILL_DARK_TONE_CLASSES[tone] : PILL_TONE_CLASSES[tone],
        className,
      )}
      {...props}
    >
      {icon ? (
        <DuotoneIcon
          name={icon}
          tone={PILL_TO_DUOTONE_TONE[tone]}
          size={13}
          className="shrink-0"
        />
      ) : dot ? (
        <span
          aria-hidden="true"
          className={cn(
            'h-1.5 w-1.5 rounded-full shrink-0',
            isDark ? PILL_DARK_DOT_CLASSES[tone] : PILL_DOT_CLASSES[tone],
          )}
        />
      ) : null}
      {children}
    </span>
  );
}

export interface MinimalSectionGroupProps extends React.HTMLAttributes<HTMLDivElement> {
  title: string;
  meta?: React.ReactNode;
  rightSlot?: React.ReactNode;
  divided?: boolean;
  tone?: MinimalSurfaceTone;
  bodyClassName?: string;
}

/**
 * Inner hairline-bordered section group with uppercase micro-header
 * (e.g. "HOJE" / "ONTEM" / "METAS · ATUAL") and optional right-side date/meta.
 * Supports both light frosted (`bg-white/62`) and dark obsidian (`bg-white/[0.04]`) cards.
 */
export function MinimalSectionGroup({
  title,
  meta,
  rightSlot,
  divided = true,
  tone = 'light',
  className,
  bodyClassName,
  children,
  ...props
}: MinimalSectionGroupProps) {
  const isDark = tone === 'dark';

  return (
    <div
      className={cn(
        'overflow-hidden rounded-[16px] border backdrop-blur-sm',
        isDark
          ? 'border-white/[0.09] bg-white/[0.04]'
          : 'border-slate-900/[0.06] bg-white/62',
        className,
      )}
      {...props}
    >
      <div
        className={cn(
          'flex items-center justify-between gap-2 border-b px-3.5 py-2',
          isDark ? 'border-white/[0.07]' : 'border-slate-900/[0.05]',
        )}
      >
        <span
          className={cn(
            'text-[10px] font-semibold uppercase tracking-[0.12em]',
            isDark ? 'text-white/45' : 'text-slate-400',
          )}
        >
          {title}
        </span>
        {rightSlot ? (
          <div className="flex items-center gap-2">{rightSlot}</div>
        ) : meta ? (
          <span
            className={cn(
              'text-[11px] font-medium tabular-nums',
              isDark ? 'text-white/45' : 'text-slate-400',
            )}
          >
            {meta}
          </span>
        ) : null}
      </div>
      <div
        className={cn(
          divided && (isDark ? 'divide-y divide-white/[0.07]' : 'divide-y divide-slate-900/[0.05]'),
          bodyClassName,
        )}
      >
        {children}
      </div>
    </div>
  );
}

export interface MinimalRowProps {
  icon?: React.ReactNode;
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  pill?: React.ReactNode;
  meta?: React.ReactNode;
  rightSlot?: React.ReactNode;
  bottomSlot?: React.ReactNode;
  active?: boolean;
  tone?: MinimalSurfaceTone;
  onClick?: () => void;
  className?: string;
}

/**
 * Clean minimalist list row with optional compact icon/avatar, primary title +
 * muted subtitle, and right-aligned pastel pill + meta value.
 */
export function MinimalRow({
  icon,
  eyebrow,
  title,
  subtitle,
  pill,
  meta,
  rightSlot,
  bottomSlot,
  active = false,
  tone = 'light',
  onClick,
  className,
}: MinimalRowProps) {
  const interactive = typeof onClick === 'function';
  const Tag = interactive ? 'button' : 'div';
  const isDark = tone === 'dark';

  return (
    <Tag
      type={interactive ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'w-full px-3.5 py-3 text-left transition-colors',
        interactive &&
          (isDark
            ? 'cursor-pointer hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#5B87FF]/40'
            : 'cursor-pointer hover:bg-slate-50/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2052E8]/30'),
        active && (isDark ? 'bg-[#2052E8]/20' : 'bg-[#EEF4FF]/65'),
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {icon ? (
            <div
              className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-full border',
                isDark
                  ? 'border-white/10 bg-white/[0.06] text-white/80'
                  : 'border-slate-900/[0.06] bg-white/80 text-slate-600',
              )}
            >
              {icon}
            </div>
          ) : null}
          <div className="min-w-0">
            {eyebrow ? (
              <div
                className={cn(
                  'mb-0.5 truncate text-[10px] font-medium uppercase tracking-[0.06em]',
                  isDark ? 'text-white/45' : 'text-slate-400',
                )}
              >
                {eyebrow}
              </div>
            ) : null}
            <div
              className={cn(
                'truncate text-[13.5px] font-semibold tracking-[-0.015em]',
                isDark ? 'text-white' : 'text-[#141519]',
              )}
            >
              {title}
            </div>
            {subtitle ? (
              <div
                className={cn(
                  'mt-0.5 truncate text-[11.5px]',
                  isDark ? 'text-white/55' : 'text-slate-500',
                )}
              >
                {subtitle}
              </div>
            ) : null}
          </div>
        </div>

        {(rightSlot || pill || meta) ? (
          <div className="flex shrink-0 flex-col items-end gap-1">
            {rightSlot ? (
              rightSlot
            ) : (
              <>
                {pill}
                {meta ? (
                  <span
                    className={cn(
                      'text-[11.5px] font-semibold tracking-[-0.01em] tabular-nums',
                      isDark ? 'text-white/80' : 'text-slate-600',
                    )}
                  >
                    {meta}
                  </span>
                ) : null}
              </>
            )}
          </div>
        ) : null}
      </div>

      {bottomSlot ? <div className="mt-2.5">{bottomSlot}</div> : null}
    </Tag>
  );
}

export interface MinimalStatStripProps extends React.HTMLAttributes<HTMLDivElement> {
  items: MinimalStatItem[];
  columns?: 2 | 3 | 4;
  align?: 'left' | 'center';
  divided?: boolean;
  tone?: MinimalSurfaceTone;
}

const STAT_GRID_CLASSES: Record<2 | 3 | 4, string> = {
  2: 'grid-cols-2',
  3: 'grid-cols-3',
  4: 'grid-cols-2 sm:grid-cols-4',
};

/**
 * Open 3- or 4-column tabular stat strip at the bottom of a card
 * (bold tight Switzer numbers + tiny muted label below, zero heavy boxes).
 */
export function MinimalStatStrip({
  items,
  columns,
  align = 'left',
  divided = false,
  tone = 'light',
  className,
  ...props
}: MinimalStatStripProps) {
  const resolvedColumns: 2 | 3 | 4 =
    columns ?? (items.length <= 2 ? 2 : items.length === 3 ? 3 : 4);
  const isDark = tone === 'dark';

  return (
    <div
      className={cn(
        'grid gap-x-4 gap-y-3',
        STAT_GRID_CLASSES[resolvedColumns],
        divided &&
          (isDark
            ? 'border-t border-white/[0.08] pt-4'
            : 'border-t border-slate-900/[0.06] pt-4'),
        className,
      )}
      {...props}
    >
      {items.map((item, idx) => (
        <div
          key={item.id ?? `${item.label}-${idx}`}
          className={cn('min-w-0', align === 'center' && 'text-center')}
        >
          <div
            className={cn(
              'truncate text-[21px] font-semibold leading-tight tracking-[-0.035em] tabular-nums sm:text-[23px]',
              isDark ? 'text-white' : 'text-[#141519]',
            )}
          >
            {item.value}
          </div>
          <div
            className={cn(
              'mt-0.5 truncate text-[11px] font-medium',
              isDark ? 'text-white/50' : 'text-slate-400',
            )}
          >
            {item.label}
          </div>
          {item.hint ? (
            <div className="mt-1">
              {item.tone ? (
                <MinimalStatusPill tone={item.tone} surface={tone}>
                  {item.hint}
                </MinimalStatusPill>
              ) : (
                <span
                  className={cn(
                    'text-[10.5px] font-medium tabular-nums',
                    isDark ? 'text-white/60' : 'text-slate-500',
                  )}
                >
                  {item.hint}
                </span>
              )}
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}
