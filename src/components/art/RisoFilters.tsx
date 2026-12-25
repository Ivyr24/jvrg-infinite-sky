import * as React from 'react';
import { cn } from '@/lib/utils';

export type RisoGradientVariant =
  | 'sunlit'
  | 'coral-cobalt'
  | 'gold-rose'
  | 'solar-cobalt';

export interface RisoGradientStripProps
  extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: RisoGradientVariant;
  className?: string;
}

const RISO_GRADIENT_STYLES: Record<RisoGradientVariant, string> = {
  sunlit:
    'linear-gradient(90deg, #2048ff 0%, #6d92ff 30%, #ffb547 62%, #ff8a1e 82%, #f43f3f 100%)',
  'solar-cobalt':
    'linear-gradient(90deg, #2048ff 0%, #3b67ff 34%, #8aa9ff 58%, #ff8a1e 86%, #f43f3f 100%)',
  'coral-cobalt':
    'linear-gradient(90deg, #f43f3f 0%, #ff8a1e 36%, #5f86ff 74%, #2048ff 100%)',
  'gold-rose':
    'linear-gradient(90deg, #ffb14a 0%, #ff8a1e 42%, #f43f3f 78%, #e86a92 100%)',
};

/**
 * Global hidden SVG filter, pattern, and gradient definitions for JVRG Infinite Sky v5.
 * Provides risograph stipple grain, volumetric 3D cloud lighting filters, and
 * ultramarine + lavender + solar orange + coral chromatic gradients.
 * Uses zero-dimension fixed positioning (never `display: none`) so SVG `url(#...)`
 * references resolve reliably across Chromium, Firefox, and Safari.
 */
export function RisoFilters() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      className="pointer-events-none fixed left-0 top-0 h-0 w-0 overflow-hidden opacity-0"
      width="0"
      height="0"
    >
      <defs>
        {/* Tactile risograph stochastic stipple grain filter */}
        <filter
          id="riso-grain-filter"
          x="-20%"
          y="-20%"
          width="140%"
          height="140%"
          colorInterpolationFilters="sRGB"
        >
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.96"
            numOctaves={3}
            seed={17}
            stitchTiles="stitch"
            result="noise"
          />
          <feColorMatrix
            type="saturate"
            values="0"
            in="noise"
            result="monoNoise"
          />
          <feComponentTransfer in="monoNoise" result="crispGrain">
            <feFuncR type="linear" slope="1.5" intercept="-0.25" />
            <feFuncG type="linear" slope="1.5" intercept="-0.25" />
            <feFuncB type="linear" slope="1.5" intercept="-0.25" />
            <feFuncA type="linear" slope="0.22" intercept="0" />
          </feComponentTransfer>
          <feBlend
            mode="multiply"
            in="SourceGraphic"
            in2="crispGrain"
            result="grained"
          />
          <feComposite in="grained" in2="SourceGraphic" operator="in" />
        </filter>

        {/* Fine native-DPR micro-grain stipple filter for HD animated sky */}
        <filter
          id="sky-micro-stipple"
          x="0%"
          y="0%"
          width="100%"
          height="100%"
          colorInterpolationFilters="sRGB"
        >
          <feTurbulence
            type="fractalNoise"
            baseFrequency="1.45"
            numOctaves={2}
            seed={23}
            stitchTiles="stitch"
            result="fineNoise"
          />
          <feColorMatrix
            type="saturate"
            values="0"
            in="fineNoise"
            result="monoFine"
          />
          <feComponentTransfer in="monoFine">
            <feFuncR type="linear" slope="1.65" intercept="-0.32" />
            <feFuncG type="linear" slope="1.65" intercept="-0.32" />
            <feFuncB type="linear" slope="1.65" intercept="-0.32" />
          </feComponentTransfer>
        </filter>

        {/* Fine stochastic stipple screen pattern */}
        <pattern
          id="stipple-texture"
          width="12"
          height="12"
          patternUnits="userSpaceOnUse"
        >
          <circle cx="1.5" cy="2" r="0.65" fill="#142b8a" fillOpacity="0.18" />
          <circle cx="5.5" cy="1.2" r="0.55" fill="#ffffff" fillOpacity="0.34" />
          <circle cx="9.8" cy="3.1" r="0.7" fill="#2048ff" fillOpacity="0.16" />
          <circle cx="3.2" cy="6.2" r="0.6" fill="#ffffff" fillOpacity="0.28" />
          <circle cx="7.4" cy="5.8" r="0.65" fill="#142b8a" fillOpacity="0.15" />
          <circle cx="11.1" cy="7.6" r="0.55" fill="#ff8a1e" fillOpacity="0.18" />
          <circle cx="1.8" cy="10.4" r="0.6" fill="#2048ff" fillOpacity="0.16" />
          <circle cx="6.2" cy="9.7" r="0.7" fill="#ffffff" fillOpacity="0.32" />
          <circle cx="9.6" cy="11.1" r="0.6" fill="#142b8a" fillOpacity="0.18" />
        </pattern>

        {/* Soft misty cloud Gaussian blur */}
        <filter
          id="cloud-soft-blur"
          x="-60%"
          y="-60%"
          width="220%"
          height="220%"
          colorInterpolationFilters="sRGB"
        >
          <feGaussianBlur in="SourceGraphic" stdDeviation="4.5" />
        </filter>

        {/* Sculpted volumetric 3D cloud crest inner glow */}
        <filter
          id="volumetric-cloud-highlight"
          x="-25%"
          y="-25%"
          width="150%"
          height="150%"
          colorInterpolationFilters="sRGB"
        >
          <feGaussianBlur in="SourceGraphic" stdDeviation="6.5" />
        </filter>

        {/* Airy foreground wisp feathering */}
        <filter
          id="volumetric-cloud-wisp"
          x="-30%"
          y="-40%"
          width="160%"
          height="180%"
          colorInterpolationFilters="sRGB"
        >
          <feGaussianBlur in="SourceGraphic" stdDeviation="5.5" />
        </filter>

        {/* Luminous cloud-node ambient halo */}
        <filter
          id="cloud-node-halo"
          x="-100%"
          y="-100%"
          width="300%"
          height="300%"
          colorInterpolationFilters="sRGB"
        >
          <feGaussianBlur
            in="SourceGraphic"
            stdDeviation="7.5"
            result="wideBlur"
          />
          <feColorMatrix
            in="wideBlur"
            type="matrix"
            values="1 0 0 0 0.04
                    0 1 0 0 0.04
                    0 0 1 0 0.06
                    0 0 0 0.72 0"
            result="luminousHalo"
          />
          <feMerge>
            <feMergeNode in="luminousHalo" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>

        {/* Reusable SVG linear gradients tuned to ultramarine + solar orange + coral */}
        <linearGradient id="riso-grad-sunlit" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#2048ff" />
          <stop offset="30%" stopColor="#6d92ff" />
          <stop offset="62%" stopColor="#ffb547" />
          <stop offset="82%" stopColor="#ff8a1e" />
          <stop offset="100%" stopColor="#f43f3f" />
        </linearGradient>

        <linearGradient
          id="riso-grad-solar-cobalt"
          x1="0%"
          y1="0%"
          x2="100%"
          y2="0%"
        >
          <stop offset="0%" stopColor="#2048ff" />
          <stop offset="36%" stopColor="#3b67ff" />
          <stop offset="60%" stopColor="#8aa9ff" />
          <stop offset="84%" stopColor="#ff8a1e" />
          <stop offset="100%" stopColor="#f43f3f" />
        </linearGradient>

        <linearGradient
          id="riso-grad-coral-cobalt"
          x1="0%"
          y1="0%"
          x2="100%"
          y2="0%"
        >
          <stop offset="0%" stopColor="#f43f3f" />
          <stop offset="40%" stopColor="#ff8a1e" />
          <stop offset="76%" stopColor="#5f86ff" />
          <stop offset="100%" stopColor="#2048ff" />
        </linearGradient>

        <linearGradient
          id="riso-grad-gold-rose"
          x1="0%"
          y1="0%"
          x2="100%"
          y2="0%"
        >
          <stop offset="0%" stopColor="#ffb14a" />
          <stop offset="48%" stopColor="#ff8a1e" />
          <stop offset="80%" stopColor="#f43f3f" />
          <stop offset="100%" stopColor="#e86a92" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/**
 * Tactile stipple-grained risograph accent bar faithful to the
 * ultramarine -> lavender -> solar orange -> coral chromatic spectrum.
 */
export function RisoGradientStrip({
  variant = 'sunlit',
  className,
  style,
  ...props
}: RisoGradientStripProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'stipple-grain relative block h-1 w-full overflow-hidden rounded-full',
        className,
      )}
      style={{
        backgroundImage: RISO_GRADIENT_STYLES[variant],
        ...style,
      }}
      {...props}
    />
  );
}

export default RisoFilters;
