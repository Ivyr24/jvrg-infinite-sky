'use client';

import * as React from 'react';
import {
  ART_TOKENS,
  SKY_HD_ASSET,
  SKY_LANDSCAPE_A,
  SKY_LANDSCAPE_B,
  SKY_LIGHT_A_MP4,
  SKY_LIGHT_A_POSTER,
  SKY_LIGHT_A_WEBM,
  SKY_LIGHT_B_MP4,
  SKY_LIGHT_B_POSTER,
  SKY_LIGHT_B_WEBM,
  SKY_VIDEO_MP4,
  SKY_VIDEO_POSTER,
  SKY_VIDEO_WEBM,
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
    opacity: 0.82,
  },
  {
    id: 'star-upper-left',
    size: 14,
    className: 'left-[11%] top-[16%]',
    duration: '9.4s',
    delay: '-2.8s',
    opacity: 0.7,
  },
  {
    id: 'star-upper-mid',
    size: 12,
    className: 'right-[28%] top-[21%]',
    duration: '8.6s',
    delay: '-4.6s',
    opacity: 0.66,
  },
];

interface SkyVideoSources {
  webm: string;
  mp4: string;
  poster: string;
  fallback: string;
}

const SKY_VIDEO_BY_VARIANT: Record<SkyBackdropVariant, SkyVideoSources> = {
  'light-a': {
    webm: SKY_LIGHT_A_WEBM,
    mp4: SKY_LIGHT_A_MP4,
    poster: SKY_LIGHT_A_POSTER,
    fallback: SKY_LANDSCAPE_A,
  },
  'light-b': {
    webm: SKY_LIGHT_B_WEBM,
    mp4: SKY_LIGHT_B_MP4,
    poster: SKY_LIGHT_B_POSTER,
    fallback: SKY_LANDSCAPE_B,
  },
  video: {
    webm: SKY_VIDEO_WEBM,
    mp4: SKY_VIDEO_MP4,
    poster: SKY_VIDEO_POSTER,
    fallback: SKY_HD_ASSET,
  },
};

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
 * Sky Stipple v11 continuous widescreen animated sky backdrop for JVRG Infinite Sky.
 * All three curated environments (`'light-a'`, `'light-b'`, `'video'`) now play as
 * seamless infinite-looping 1080p cloud videos (WebM + MP4) with instant poster
 * paint, automatic `prefers-reduced-motion` static fallback, bounded 0.14x tanh
 * parallax, minimalist whiteboard canvas micro-dots, and 3 delicate sparkle stars.
 */
export function ContinuousSkyBg({
  offsetX = 0,
  offsetY = 0,
  zoom = 1,
  variant = 'light-a',
  className,
}: ContinuousSkyBgProps) {
  const isLightVariant = variant === 'light-a' || variant === 'light-b';
  const activeMedia = SKY_VIDEO_BY_VARIANT[variant];

  const prefersReducedMotion = React.useSyncExternalStore(
    subscribeReducedMotion,
    getClientReducedMotion,
    getServerReducedMotion,
  );

  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const [failedVariants, setFailedVariants] = React.useState<
    Partial<Record<SkyBackdropVariant, boolean>>
  >({});

  const hasVideoFailed = Boolean(failedVariants[variant]);

  React.useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (prefersReducedMotion) {
      video.pause();
      return;
    }

    if (!hasVideoFailed) {
      video.muted = true;
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Ignore autoplay promise rejections; poster remains visible.
        });
      }
    }
  }, [variant, prefersReducedMotion, hasVideoFailed]);

  const markVariantFailed = React.useCallback((target: SkyBackdropVariant) => {
    setFailedVariants((prev) =>
      prev[target] ? prev : { ...prev, [target]: true },
    );
  }, []);

  const showStaticFallback = prefersReducedMotion || hasVideoFailed;

  const safeOffsetX = Number.isFinite(offsetX) ? offsetX : 0;
  const safeOffsetY = Number.isFinite(offsetY) ? offsetY : 0;
  const safeZoom = Number.isFinite(zoom)
    ? Math.min(2.2, Math.max(0.35, zoom))
    : 1;

  // Bounded 0.14x tanh parallax inside the -inset-[8%] bleed frame (never exposes edges)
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

  // Gentle counter-depth drift for upper-sky sparkle stars
  const starShiftX =
    Math.round(Math.tanh((safeOffsetX * 0.06) / 24) * 24 * 10) / 10;
  const starShiftY =
    Math.round(Math.tanh((safeOffsetY * 0.06) / 18) * 18 * 10) / 10;

  const canvasDotPattern = isLightVariant
    ? 'radial-gradient(circle 1.25px at 1.5px 1.5px, rgba(30, 64, 175, 0.24) 0%, rgba(30, 64, 175, 0.16) 65%, transparent 100%)'
    : 'radial-gradient(circle 1.25px at 1.5px 1.5px, rgba(255, 255, 255, 0.48) 0%, rgba(255, 255, 255, 0.30) 65%, transparent 100%)';

  return (
    <div
      aria-hidden="true"
      data-sky-variant={variant}
      className={cn(
        'fixed inset-0 z-0 pointer-events-none select-none overflow-hidden transition-colors duration-500 ease-out motion-reduce:transition-none',
        className,
      )}
      style={{
        backgroundColor: isLightVariant ? '#EEF5FF' : ART_TOKENS.colors.cobalt,
      }}
    >
      {/* Layer 1: Native 16:9 Animated Infinite-Loop Sky Backdrop with -8% bleed & 0.14x tanh parallax */}
      <div
        className="absolute -inset-[8%] will-change-transform"
        style={{
          transform: `translate3d(${skyShiftX}px, ${skyShiftY}px, 0)`,
        }}
      >
        {/* Instant-paint static poster behind the looping video so switching variants never flashes */}
        <img
          src={activeMedia.fallback}
          alt=""
          aria-hidden="true"
          draggable={false}
          decoding="async"
          fetchPriority="high"
          className="absolute inset-0 block h-full w-full object-cover object-center"
        />

        {!showStaticFallback ? (
          <video
            key={variant}
            ref={videoRef}
            autoPlay
            loop
            muted
            playsInline
            preload="auto"
            poster={activeMedia.poster}
            aria-hidden="true"
            tabIndex={-1}
            disablePictureInPicture
            onError={() => markVariantFailed(variant)}
            className="relative z-10 block h-full w-full object-cover object-center"
          >
            <source src={activeMedia.webm} type="video/webm" />
            <source
              src={activeMedia.mp4}
              type="video/mp4"
              onError={() => markVariantFailed(variant)}
            />
          </video>
        ) : null}
      </div>

      {/* Layer 2: Minimalist Whiteboard / Infinite-Canvas Dot Grid */}
      <div
        className="absolute inset-0 transition-opacity duration-500 ease-out motion-reduce:transition-none"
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
              opacity: isLightVariant ? star.opacity * 0.78 : star.opacity,
              animationDuration: star.duration,
              animationDelay: star.delay,
              filter: isLightVariant
                ? 'drop-shadow(0 0 4px rgba(255, 255, 255, 0.92)) drop-shadow(0 0 9px rgba(123, 164, 255, 0.48))'
                : 'drop-shadow(0 0 5px rgba(255, 255, 255, 0.92)) drop-shadow(0 0 11px rgba(178, 206, 255, 0.65))',
            }}
          >
            <circle
              cx="16"
              cy="16"
              r="4.5"
              fill={
                isLightVariant
                  ? 'rgba(123, 164, 255, 0.24)'
                  : 'rgba(255, 255, 255, 0.24)'
              }
            />
            <path
              d="M16 1.5C16.75 10.6 21.4 15.25 30.5 16C21.4 16.75 16.75 21.4 16 30.5C15.25 21.4 10.6 16.75 1.5 16C10.6 15.25 15.25 10.6 16 1.5Z"
              fill={isLightVariant ? '#7BA4FF' : '#ffffff'}
            />
            {isLightVariant ? (
              <circle cx="16" cy="16" r="2.1" fill="#FFFFFF" />
            ) : null}
          </svg>
        ))}
      </div>
    </div>
  );
}

export default ContinuousSkyBg;
