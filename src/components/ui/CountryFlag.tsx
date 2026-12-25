'use client';

import * as React from 'react';
import { Globe } from 'lucide-react';
import { cn } from '@/lib/utils';

export type CountryFlagSize = 'xs' | 'sm' | 'md' | 'lg';
export type CountryFlagShape = 'rect' | 'square' | 'circle' | 'rounded';

export interface CountryFlagProps {
  code?: string;
  label?: string;
  size?: CountryFlagSize;
  shape?: CountryFlagShape;
  className?: string;
}

const RECT_SIZE_CLASSES: Record<CountryFlagSize, string> = {
  xs: 'w-[18px] h-[13.5px]',
  sm: 'w-[22px] h-[16.5px]',
  md: 'w-[26px] h-[19.5px]',
  lg: 'w-[32px] h-[24px]',
};

const SQUARE_SIZE_CLASSES: Record<CountryFlagSize, string> = {
  xs: 'w-[16px] h-[16px]',
  sm: 'w-[20px] h-[20px]',
  md: 'w-[24px] h-[24px]',
  lg: 'w-[28px] h-[28px]',
};

const FALLBACK_ICON_SIZES: Record<CountryFlagSize, string> = {
  xs: 'h-2.5 w-2.5',
  sm: 'h-3 w-3',
  md: 'h-3.5 w-3.5',
  lg: 'h-4 w-4',
};

const CODE_ALIASES: Record<string, string> = {
  uk: 'gb',
  el: 'gr',
};

const INVALID_FALLBACK_CODES = new Set(['un', 'xx', 'zz']);

function normalizeCountryCode(code?: string): string | null {
  if (!code) return null;
  const trimmed = code.trim().toLowerCase();
  if (!/^[a-z]{2}$/.test(trimmed)) {
    return null;
  }
  const mapped = CODE_ALIASES[trimmed] ?? trimmed;
  if (INVALID_FALLBACK_CODES.has(mapped)) {
    return null;
  }
  return mapped;
}

/**
 * Renders full-bleed official ISO 3166-1 alpha-2 country flags using `flag-icons`
 * with zero inner white spacing or clipping artifacts.
 * - `rect` (default) / `rounded`: crisp 4:3 rectangular flag (`rounded-[4px]`)
 * - `square`: crisp 1:1 square flag (`rounded-[5px]`)
 * - `circle`: 100% edge-to-edge circular flag (`rounded-full`, `scale-[1.06]`)
 */
export function CountryFlag({
  code,
  label,
  size = 'sm',
  shape = 'rect',
  className,
}: CountryFlagProps) {
  const iso = normalizeCountryCode(code);
  const resolvedShape: 'rect' | 'square' | 'circle' =
    shape === 'rounded' ? 'rect' : shape;

  const isCircle = resolvedShape === 'circle';
  const isSquare = resolvedShape === 'square';
  const useSquareFlag = isCircle || isSquare;

  const sizeClass = useSquareFlag
    ? SQUARE_SIZE_CLASSES[size]
    : RECT_SIZE_CLASSES[size];

  const radiusClass = isCircle
    ? 'rounded-full'
    : isSquare
      ? 'rounded-[5px]'
      : 'rounded-[4px]';

  const ariaLabel = label ?? (code ? code.toUpperCase() : 'Internacional');

  if (!iso) {
    return (
      <span
        className={cn(
          'inline-flex shrink-0 items-center justify-center overflow-hidden bg-slate-100/90 text-slate-400 ring-1 ring-inset ring-black/10',
          radiusClass,
          sizeClass,
          className,
        )}
        role="img"
        aria-label={ariaLabel}
        title={ariaLabel}
      >
        <Globe className={FALLBACK_ICON_SIZES[size]} strokeWidth={2} />
      </span>
    );
  }

  return (
    <span
      className={cn(
        'relative inline-block shrink-0 overflow-hidden align-middle',
        radiusClass,
        sizeClass,
        className,
      )}
      role="img"
      aria-label={ariaLabel}
      title={ariaLabel}
    >
      <span
        aria-hidden="true"
        className={cn(
          'country-flag-fill fi',
          useSquareFlag && 'fis',
          `fi-${iso}`,
          isCircle && 'scale-[1.06]',
        )}
      />
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-0 ring-1 ring-inset ring-black/10',
          radiusClass,
        )}
      />
    </span>
  );
}
