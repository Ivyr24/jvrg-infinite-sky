import * as React from 'react';
import { cn } from '@/lib/utils';

export interface PixelMosaicBorderProps {
  variant?: 'sky-blue' | 'cobalt-dither' | 'sunlit';
  rows?: 3 | 4;
  className?: string;
  flip?: boolean;
}

interface PixelCell {
  x: number;
  y: number;
  fill: string;
  opacity?: number;
}

interface VariantSpec {
  cellSize: number;
  cols: number;
  rowMultiplier: number;
  palette: readonly string[];
  seed: number;
}

const VARIANT_SPECS: Record<
  NonNullable<PixelMosaicBorderProps['variant']>,
  VariantSpec
> = {
  // Image 5 inspired: crisp editorial sky-blue & white pixel mosaic skirt
  'sky-blue': {
    cellSize: 10,
    cols: 32,
    rowMultiplier: 1,
    palette: ['#8eb8ff', '#adcaff', '#c6dfff', '#75a6ff'],
    seed: 41,
  },
  // Image 10 inspired: crisp high-density cobalt/ultramarine pixel dither wave
  'cobalt-dither': {
    cellSize: 5,
    cols: 48,
    rowMultiplier: 2,
    palette: ['#2048ff', '#3b67ff', '#5d84ff', '#92b0ff'],
    seed: 83,
  },
  // Image 4 inspired: ultramarine -> lavender -> vibrant solar orange & coral mosaic
  sunlit: {
    cellSize: 9,
    cols: 32,
    rowMultiplier: 1,
    palette: ['#2048ff', '#4b74ff', '#8aa9ff', '#ff8a1e', '#f43f3f'],
    seed: 127,
  },
};

// 4x4 Bayer ordered dither matrix normalized to [0, 1)
const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
] as const;

function deterministicHash(col: number, row: number, seed: number): number {
  let h =
    Math.imul(col + 17, 374761393) +
    Math.imul(row + 31, 668265263) +
    Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967295;
}

function buildMosaicCells(
  variant: NonNullable<PixelMosaicBorderProps['variant']>,
  rows: 3 | 4,
  flip: boolean,
): { cells: PixelCell[]; tileWidth: number; height: number; cellSize: number } {
  const spec = VARIANT_SPECS[variant];
  const totalRows = rows * spec.rowMultiplier;
  const { cellSize, cols, palette, seed } = spec;
  const cells: PixelCell[] = [];

  for (let r = 0; r < totalRows; r++) {
    // 0 at sparse edge (top when flip=false), 1 at dense/solid edge (bottom when flip=false)
    const logicalRow = flip ? totalRows - 1 - r : r;
    const progress = totalRows > 1 ? logicalRow / (totalRows - 1) : 1;

    for (let c = 0; c < cols; c++) {
      // Gentle periodic wave across tile so density rises/falls organically (seamless repeat at cols)
      const phase = (c / cols) * Math.PI * 2;
      const wave =
        variant === 'cobalt-dither'
          ? Math.sin(phase - 0.6) * 0.18 + Math.cos(phase * 2 + 0.4) * 0.08
          : Math.sin(phase * 2 + 0.5) * 0.14 + Math.cos(phase * 3 - 0.3) * 0.07;

      const bayer = BAYER_4X4[r & 3][c & 3] / 16;
      const jitter = deterministicHash(c, r, seed);

      // Calibrated coverage curve: sparse airy peaks -> interlocking mosaic -> crisp dense skirt
      const targetDensity =
        variant === 'cobalt-dither'
          ? 0.08 + Math.pow(progress, 1.35) * 0.86 + wave
          : 0.18 + Math.pow(progress, 1.2) * 0.72 + wave;

      const threshold = bayer * 0.58 + jitter * 0.42;

      // Ensure bottom edge keeps classic editorial checkerboard breathing notches like Image 5
      const isDenseEdge = logicalRow === totalRows - 1;
      const keepNotch =
        variant !== 'cobalt-dither' &&
        isDenseEdge &&
        ((c + r) % 7 === 0 || (c % 11 === 4 && jitter > 0.55));

      if (targetDensity > threshold && !keepNotch) {
        let fill: string;
        if (variant === 'sunlit') {
          // Sweep smoothly across ultramarine -> cobalt -> lavender -> solar orange -> coral
          const sweep = (c / cols + jitter * 0.16) % 1;
          const idx = Math.min(
            palette.length - 1,
            Math.floor(sweep * palette.length),
          );
          fill = palette[idx];
        } else if (variant === 'cobalt-dither') {
          // Deeper ultramarine near the dense edge, luminous periwinkle at floating pixels
          const toneMix = Math.max(
            0,
            Math.min(0.999, (1 - progress) * 0.62 + jitter * 0.38),
          );
          const idx = Math.floor(toneMix * palette.length);
          fill = palette[idx];
        } else {
          // Image 5: clean sky-blue tonal steps with subtle variation
          const idx = Math.floor(
            deterministicHash(c, r, seed + 19) * palette.length,
          );
          fill = palette[idx];
        }

        const opacity =
          variant === 'sky-blue'
            ? progress > 0.65
              ? 0.94
              : 0.84
            : variant === 'cobalt-dither'
              ? 0.88 + progress * 0.12
              : 0.92;

        cells.push({
          x: c * cellSize,
          y: r * cellSize,
          fill,
          opacity,
        });
      }
    }
  }

  return {
    cells,
    tileWidth: cols * cellSize,
    height: totalRows * cellSize,
    cellSize,
  };
}

/**
 * Deterministic crisp SVG pixel-mosaic / dithered square border.
 * Uses an unstretched SVG `<pattern>` so every pixel remains a razor-sharp 1:1 square
 * at any card width, inspired by Image 5 (sky-blue editorial mosaic) & Image 10 (cobalt dither).
 */
export function PixelMosaicBorder({
  variant = 'sky-blue',
  rows = 3,
  className,
  flip = false,
}: PixelMosaicBorderProps): React.JSX.Element {
  const rawId = React.useId();
  const patternId = `pixel-mosaic-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const { cells, tileWidth, height, cellSize } = React.useMemo(
    () => buildMosaicCells(variant, rows, flip),
    [variant, rows, flip],
  );

  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none w-full select-none overflow-hidden leading-none',
        className,
      )}
      style={{ height }}
    >
      <svg
        width="100%"
        height={height}
        className="block h-full w-full"
        shapeRendering="crispEdges"
      >
        <defs>
          <pattern
            id={patternId}
            width={tileWidth}
            height={height}
            patternUnits="userSpaceOnUse"
          >
            {cells.map((cell) => (
              <rect
                key={`${cell.x}-${cell.y}`}
                x={cell.x}
                y={cell.y}
                width={cellSize}
                height={cellSize}
                fill={cell.fill}
                fillOpacity={cell.opacity}
                shapeRendering="crispEdges"
              />
            ))}
          </pattern>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height={height}
          fill={`url(#${patternId})`}
        />
      </svg>
    </div>
  );
}

export default PixelMosaicBorder;
