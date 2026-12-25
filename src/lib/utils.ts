import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { AccentTone, BrandProject, DataMode, FunnelStats } from '@/lib/types';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export interface FormatCurrencyOptions {
  currency?: 'USD' | 'BRL';
  compact?: boolean;
  maximumFractionDigits?: number;
}

/**
 * Formats USD (default, matching Whop revenue display) or BRL currency values.
 * Examples:
 * - formatCurrency(10450) -> "$10,450"
 * - formatCurrency(100000, { compact: true }) -> "$100K"
 * - formatCurrency(0) -> "$0"
 * - formatCurrency(10450, { currency: 'BRL' }) -> "R$ 10.450"
 */
export function formatCurrency(
  value: number,
  options: FormatCurrencyOptions = {},
): string {
  const { currency = 'USD', compact = false, maximumFractionDigits } = options;
  const safeValue = Number.isFinite(value) ? value : 0;

  if (compact) {
    const abs = Math.abs(safeValue);
    const sign = safeValue < 0 ? '-' : '';
    const prefix = currency === 'BRL' ? 'R$ ' : '$';
    if (abs >= 1_000_000) {
      const m = abs / 1_000_000;
      return `${sign}${prefix}${stripTrailingZero(m, 1)}M`;
    }
    if (abs >= 1_000) {
      const k = abs / 1_000;
      const decimals = abs >= 100_000 ? 0 : 1;
      return `${sign}${prefix}${stripTrailingZero(k, decimals)}K`;
    }
    return `${sign}${prefix}${Math.round(abs)}`;
  }

  const locale = currency === 'BRL' ? 'pt-BR' : 'en-US';
  const maxDigits =
    maximumFractionDigits ?? (Number.isInteger(safeValue) ? 0 : 2);

  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDigits,
  }).format(safeValue);
}

export interface FormatCompactOptions {
  decimals?: number;
}

/**
 * Formats counts compactly: 142800 -> "142.8K", 1000000 -> "1M", 4200 -> "4.2K", 0 -> "0".
 */
export function formatCompact(
  value: number,
  options: FormatCompactOptions = {},
): string {
  const { decimals = 1 } = options;
  const safeValue = Number.isFinite(value) ? value : 0;
  const abs = Math.abs(safeValue);
  const sign = safeValue < 0 ? '-' : '';

  if (abs >= 1_000_000_000) {
    return `${sign}${stripTrailingZero(abs / 1_000_000_000, decimals)}B`;
  }
  if (abs >= 1_000_000) {
    return `${sign}${stripTrailingZero(abs / 1_000_000, decimals)}M`;
  }
  if (abs >= 1_000) {
    return `${sign}${stripTrailingZero(abs / 1_000, decimals)}K`;
  }
  return `${sign}${Math.round(abs)}`;
}

/**
 * Formats full numbers with thousand separators (defaults to en-US matching editorial KPIs,
 * pass 'pt-BR' for Portuguese dot separators).
 */
export function formatNumber(value: number, locale = 'en-US'): string {
  const safeValue = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat(locale, {
    maximumFractionDigits: 0,
  }).format(safeValue);
}

export interface CalcPercentOptions {
  decimals?: number;
  clamp?: boolean;
}

/**
 * Computes percentage progress safely.
 * Returns 0 when target <= 0 or current <= 0.
 * Clamped to [0, 100] by default.
 */
export function calcPercent(
  current: number,
  target: number,
  options: CalcPercentOptions = {},
): number {
  const { decimals = 1, clamp = true } = options;
  if (!Number.isFinite(current) || !Number.isFinite(target) || target <= 0) {
    return 0;
  }
  const raw = (current / target) * 100;
  const bounded = clamp ? Math.min(100, Math.max(0, raw)) : Math.max(0, raw);
  const factor = 10 ** decimals;
  return Math.round(bounded * factor) / factor;
}

/**
 * Formats a percentage number without trailing ".0" (e.g., 0 -> "0%", 10 -> "10%", 14.3 -> "14.3%").
 */
export function formatPercent(percent: number, decimals = 1): string {
  const safe = Number.isFinite(percent) ? percent : 0;
  return `${stripTrailingZero(safe, decimals)}%`;
}

/**
 * Returns the active FunnelStats slice for a brand based on DataMode ('live' vs 'preview').
 */
export function getBrandStats(
  brand: BrandProject,
  mode: DataMode,
): FunnelStats {
  return mode === 'live' ? brand.liveStats : brand.previewStats;
}

/**
 * Converts a display string into a clean URL-safe slug.
 */
export function slugify(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'nova-marca';
}

export interface AccentToken {
  hex: string;
  softHex: string;
  glowRgba: string;
  borderRgba: string;
  badgeClass: string;
  dotClass: string;
}

/**
 * Shared Swiss Risograph v3 accent tokens across Graph, Isometric, and Dashboard views.
 */
export const ACCENT_TOKENS: Record<AccentTone, AccentToken> = {
  coral: {
    hex: '#EA5846',
    softHex: '#F9B4AA',
    glowRgba: 'rgba(234, 88, 70, 0.28)',
    borderRgba: 'rgba(234, 88, 70, 0.42)',
    badgeClass: 'bg-[#EA5846]/10 text-[#C83D2D] border-[#EA5846]/25',
    dotClass: 'bg-[#EA5846]',
  },
  cobalt: {
    hex: '#1E6CEB',
    softHex: '#A5C7FA',
    glowRgba: 'rgba(30, 108, 235, 0.26)',
    borderRgba: 'rgba(30, 108, 235, 0.38)',
    badgeClass: 'bg-[#1E6CEB]/10 text-[#1552B8] border-[#1E6CEB]/25',
    dotClass: 'bg-[#1E6CEB]',
  },
  gold: {
    hex: '#F2B538',
    softHex: '#FCE29F',
    glowRgba: 'rgba(242, 181, 56, 0.30)',
    borderRgba: 'rgba(242, 181, 56, 0.44)',
    badgeClass: 'bg-[#F2B538]/14 text-[#9C6C0C] border-[#F2B538]/35',
    dotClass: 'bg-[#F2B538]',
  },
  rose: {
    hex: '#E65A85',
    softHex: '#F9B7CA',
    glowRgba: 'rgba(230, 90, 133, 0.26)',
    borderRgba: 'rgba(230, 90, 133, 0.40)',
    badgeClass: 'bg-[#E65A85]/10 text-[#B8325D] border-[#E65A85]/25',
    dotClass: 'bg-[#E65A85]',
  },
};

function stripTrailingZero(num: number, decimals: number): string {
  return num.toFixed(decimals).replace(/\.0+$/, '').replace(/(\.\d*[1-9])0+$/, '$1');
}
