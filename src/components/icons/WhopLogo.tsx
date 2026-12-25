'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

export type WhopLogoVariant = 'badge' | 'mark' | 'dark';

export interface WhopLogoProps {
  variant?: WhopLogoVariant;
  size?: number;
  className?: string;
}

const WHOP_BRAND_ORANGE = '#FA4616';
const WHOP_DARK_SURFACE = '#141212';

/**
 * Official Whop brand emblem (`#FA4616`).
 * - `badge`: real official Whop logo asset (`/assets/logos/whop.jpg`) with crisp rounded corners
 * - `mark`: exact 3-lobe diagonal Whop vector mark in `#FA4616` on transparent background
 * - `dark`: rounded square in `#141212` with crisp white 3-lobe diagonal Whop vector mark
 */
export function WhopLogo({
  variant = 'badge',
  size = 24,
  className,
}: WhopLogoProps) {
  if (variant === 'badge') {
    return (
      <img
        src="/assets/logos/whop.jpg"
        alt="Whop"
        width={size}
        height={size}
        draggable={false}
        className={cn(
          'inline-block shrink-0 rounded-[22%] object-cover select-none',
          className,
        )}
        style={{ width: size, height: size }}
      />
    );
  }

  const isDark = variant === 'dark';
  const markFill = isDark ? '#FFFFFF' : WHOP_BRAND_ORANGE;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Whop"
      className={cn('inline-block shrink-0 select-none', className)}
    >
      {isDark ? (
        <rect
          x="0.5"
          y="0.5"
          width="31"
          height="31"
          rx="7.2"
          fill={WHOP_DARK_SURFACE}
        />
      ) : null}

      {/* Exact 3-lobe 45-degree diagonal Whop mark matching /assets/logos/whop.jpg */}
      <g
        fill={markFill}
        transform={
          variant === 'mark'
            ? 'translate(-3.2 -3.0) scale(1.2)'
            : 'translate(0 0.15)'
        }
      >
        {/* Left lobe */}
        <path d="M5.8 12.2 A4.1 4.1 0 0 1 11.6 12.2 L8.7 15.1 Z" />
        {/* Middle diagonal lobe */}
        <path d="M9.45 15.85 L13.1 12.2 A4.1 4.1 0 0 1 18.9 12.2 L12.35 18.75 Z" />
        {/* Right diagonal lobe with rounded V-tip */}
        <path d="M13.1 19.5 L20.4 12.2 A4.1 4.1 0 0 1 26.2 12.2 L18.9 19.5 A4.1 4.1 0 0 1 13.1 19.5 Z" />
      </g>
    </svg>
  );
}
