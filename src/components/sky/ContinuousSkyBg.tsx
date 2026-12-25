'use client';

import * as React from 'react';
import {
  SKY_ANIM_A,
  SKY_ANIM_B,
  SKY_LANDSCAPE_A,
  SKY_LANDSCAPE_B,
  type SkyBackdropVariant,
} from '@/lib/art-system';
import { cn } from '@/lib/utils';

export interface ContinuousSkyBgProps {
  offsetX?: number;
  offsetY?: number;
  zoom?: number;
  variant?: SkyBackdropVariant;
  className?: string;
}

const SKY_PARALLAX_FACTOR = 0.14;
const MAX_SKY_SHIFT_X = 60;
const MAX_SKY_SHIFT_Y = 38;

interface SparkleStarSpec {
  id: string;
  size: number;
  className: string;
  duration: string;
  delay: string;
  opacity: number;
}

const UPPER_SKY_SPARKLES: readonly SparkleStarSpec[] = [
  {
    id: 'star-upper-right',
    size: 18,
    className: 'right-[14%] top-[10%]',
    duration: '7.8s',
    delay: '0s',
    opacity: 0.64,
  },
  {
    id: 'star-upper-left',
    size: 14,
    className: 'left-[11%] top-[16%]',
    duration: '9.4s',
    delay: '-2.8s',
    opacity: 0.55,
  },
  {
    id: 'star-upper-mid',
    size: 12,
    className: 'right-[28%] top-[21%]',
    duration: '8.6s',
    delay: '-4.6s',
    opacity: 0.52,
  },
];

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function subscribeReducedMotion(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return () => {};
  }
  const mql = window.matchMedia(REDUCED_MOTION_QUERY);
  mql.addEventListener('change', onStoreChange);
  return () => {
    mql.removeEventListener('change', onStoreChange);
  };
}

function getClientReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) {
    return false;
  }
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function getServerReducedMotion(): boolean {
  return false;
}

/**
 * Sky Stipple v12 continuous widescreen animated sky backdrop for JVRG Infinite Sky.
 * Renders two clean, zero-noise animated WebP infinite cloud loops (`'light-a'` and
 * `'light-b'`) directly inside `<img>` elements (GIF-like infinite looping with full
 * 24-bit smooth pastel gradients), bounded 0.14x tanh parallax, minimalist whiteboard
 * canvas micro-dots, and automatic `prefers-reduced-motion` static fallback.
 */
export function ContinuousSkyBg({
  offsetX = 0,
  offsetY = 0,
  zoom = 1,
  variant = 'light-a',
  className,
}: ContinuousSkyBgProps) {
  const safeVariant: SkyBackdropVariant =
    variant === 'light-b' ? 'light-b' : 'light-a';

  const prefersReducedMotion = React.useSyncExternalStore(
    subscribeReducedMotion,
    getClientReducedMotion,
    getServerReducedMotion,
  );

  const safeOffsetX = Number.isFinite(offsetX) ? offsetX : 0;
  const safeOffsetY = Number.isFinite(offsetY) ? offsetY : 0;
  const safeZoom = Number.isFinite(zoom)
    ? Math.min(2.2, Math.max(0.35, zoom))
    : 1;

  // Bounded 0.14x tanh parallax inside the -inset-[8%] bleed frame
  const skyShiftX =
    Math.round(
      Math.tanh((safeOffsetX * SKY_PARALLAX_FACTOR) / MAX_SKY_SHIFT_X) *
        MAX_SKY_SHIFT_X *
        10,
    ) / 10;
  const skyShiftY =
    Math.round(
      Math.tanh((safeOffsetY * SKY_PARALLAX_FACTOR) / MAX_SKY_SHIFT_Y) *
        MAX_SKY_SHIFT_Y *
        10,
    ) / 10;

  // Crisp minimalist whiteboard / infinite-canvas dot grid (clamped 18px..38px)
  const dotSpacing = Math.min(
    38,
    Math.max(18, Math.round(26 * (0.78 + 0.22 * safeZoom))),
  );
  const gridX = Math.round(safeOffsetX * 0.5 * 10) / 10;
  const gridY = Math.round(safeOffsetY * 0.5 * 10) / 10;

  const starShiftX =
    Math.round(Math.tanh((safeOffsetX * 0.06) / 24) * 24 * 10) / 10;
  const starShiftY =
    Math.round(Math.tanh((safeOffsetY * 0.06) / 18) * 18 * 10) / 10;

  const srcA = prefersReducedMotion ? SKY_LANDSCAPE_A : SKY_ANIM_A;
  const srcB = prefersReducedMotion ? SKY_LANDSCAPE_B : SKY_ANIM_B;

  const canvasDotPattern =
    'radial-gradient(circle 1.25px at 1.5px 1.5px, rgba(30, 64, 175, 0.24) 0%, rgba(30, 64, 175, 0.16) 65%, transparent 100%)';

  return (
    <div
      aria-hidden="true"
      data-sky-variant={safeVariant}
      className={cn(
        'fixed inset-0 z-0 pointer-events-none select-none overflow-hidden',
        className,
      )}
      style={{ backgroundColor: '#EEF5FF' }}
    >
      {/* Layer 1: Clean Animated Infinite-Loop Sky Scenes (Claro A & Claro B) */}
      <div
        className="absolute -inset-[8%] will-change-transform"
        style={{
          transform: `translate3d(${skyShiftX}px, ${skyShiftY}px, 0)`,
        }}
      >
        <img
          src={srcA}
          alt=""
          aria-hidden="true"
          draggable={false}
          decoding="async"
          fetchPriority="high"
          data-active={safeVariant === 'light-a' ? 'true' : 'false'}
          className={cn(
            'absolute inset-0 block h-full w-full object-cover object-center transition-opacity duration-500 ease-out motion-reduce:transition-none',
            safeVariant === 'light-a' ? 'opacity-100' : 'opacity-0',
          )}
        />
        <img
          src={srcB}
          alt=""
          aria-hidden="true"
          draggable={false}
          decoding="async"
          loading={safeVariant === 'light-b' ? 'eager' : 'lazy'}
          data-active={safeVariant === 'light-b' ? 'true' : 'false'}
          className={cn(
            'absolute inset-0 block h-full w-full object-cover object-center transition-opacity duration-500 ease-out motion-reduce:transition-none',
            safeVariant === 'light-b' ? 'opacity-100' : 'opacity-0',
          )}
        />
      </div>

      {/* Layer 2: Minimalist Whiteboard / Infinite-Canvas Dot Grid */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: canvasDotPattern,
          backgroundSize: `${dotSpacing}px ${dotSpacing}px`,
          backgroundPosition: `${gridX}px ${gridY}px`,
        }}
      />

      {/* Layer 3: Three Tiny Delicate 4-Point Upper-Sky Sparkle Stars (✦) */}
      <div
        className="absolute inset-0 will-change-transform"
        style={{
          transform: `translate3d(${starShiftX}px, ${starShiftY}px, 0)`,
        }}
      >
        {UPPER_SKY_SPARKLES.map((star) => (
          <svg
            key={star.id}
            width={star.size}
            height={star.size}
            viewBox="0 0 32 32"
            fill="none"
            className={cn('sky-star-drift absolute', star.className)}
            style={{
              opacity: star.opacity,
              animationDuration: star.duration,
              animationDelay: star.delay,
              filter:
                'drop-shadow(0 0 4px rgba(255, 255, 255, 0.92)) drop-shadow(0 0 9px rgba(123, 164, 255, 0.48))',
            }}
          >
            <circle cx="16" cy="16" r="4.5" fill="rgba(123, 164, 255, 0.24)" />
            <path
              d="M16 1.5C16.75 10.6 21.4 15.25 30.5 16C21.4 16.75 16.75 21.4 16 30.5C15.25 21.4 10.6 16.75 1.5 16C10.6 15.25 15.25 10.6 16 1.5Z"
              fill="#7BA4FF"
            />
            <circle cx="16" cy="16" r="2.1" fill="#FFFFFF" />
          </svg>
        ))}
      </div>
    </div>
  );
}

export default ContinuousSkyBg;
