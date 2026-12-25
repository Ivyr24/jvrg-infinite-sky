/**
 * Sky Stipple v6 — Formal Art Style Design System
 *
 * Shared contract for Wave 2 modules:
 * - HD 16:9 widescreen sky backdrop (Nano Banana 3)
 * - 6 circular transparent stipple orb sprites (256x256 RGBA PNG)
 * - Solar lighting vector (135 deg top-left -> bottom-right)
 * - Medusa 30-degree isometric projection matrix & helper
 */

export type SkyBackdropVariant = 'video' | 'light-a' | 'light-b';

export const SKY_HD_ASSET = '/assets/sky-hd-16x9.jpg' as const;
export const SKY_VIDEO_MP4 = '/assets/sky-clouds-loop.mp4' as const;
export const SKY_VIDEO_WEBM = '/assets/sky-clouds-loop.webm' as const;
export const SKY_VIDEO_POSTER = '/assets/sky-clouds-poster.jpg' as const;
export const SKY_LANDSCAPE_A = '/assets/sky-landscape-air-a.jpg' as const;
export const SKY_LANDSCAPE_B = '/assets/sky-landscape-horizon-b.jpg' as const;
export const SKY_LIGHT_A_MP4 = '/assets/sky-light-a-loop.mp4' as const;
export const SKY_LIGHT_A_WEBM = '/assets/sky-light-a-loop.webm' as const;
export const SKY_LIGHT_A_POSTER = '/assets/sky-light-a-poster.jpg' as const;
export const SKY_LIGHT_B_MP4 = '/assets/sky-light-b-loop.mp4' as const;
export const SKY_LIGHT_B_WEBM = '/assets/sky-light-b-loop.webm' as const;
export const SKY_LIGHT_B_POSTER = '/assets/sky-light-b-poster.jpg' as const;

export const ORB_ASSETS = {
  sunlit: '/assets/orbs/orb-sunlit.png',
  solar: '/assets/orbs/orb-solar.png',
  cobalt: '/assets/orbs/orb-cobalt.png',
  lavender: '/assets/orbs/orb-lavender.png',
  coral: '/assets/orbs/orb-coral.png',
  slate: '/assets/orbs/orb-slate.png',
} as const;

export type OrbAssetKey = keyof typeof ORB_ASSETS;

export const ART_TOKENS = {
  sunAngleDeg: 135,
  sunVector: {
    x: -0.7071068,
    y: -0.7071068,
  },
  isoAngleDeg: 30,
  isoCos: 0.8660254,
  isoSin: 0.5,
  colors: {
    ultramarine: '#1E4AF0',
    cobalt: '#2052E8',
    lavender: '#A7B8FF',
    sunlitGold: '#FFD65C',
    sunlitRose: '#E86A92',
    solarOrange: '#FF8A1E',
    coral: '#F05246',
    slate: '#56627A',
    medusaBlueBg: '#DCEBFF',
    medusaBlueStroke: '#3B6FF5',
    medusaPaper: '#FFFFFF',
  },
  iso: {
    strokeWidth: 1,
    strokeInactive: '#94A3B8',
    strokeActive: '#2052E8',
    cornerRadius: 8,
    activeLiftZ: 12,
  },
  grid: {
    minCellPx: 64,
    idealCellVw: 5.5,
    maxCellPx: 84,
    lineWhite: 'rgba(255, 255, 255, 0.34)',
    lineDepth: 'rgba(18, 45, 155, 0.12)',
  },
} as const;

export interface IsoPoint {
  x: number;
  y: number;
}

/**
 * Projects 3D isometric coordinates (u, v, z) into 2D screen/SVG coordinates
 * using the architectural 30-degree projection matrix:
 *   x = originX + (u - v) * cos(30 deg)
 *   y = originY + (u + v) * sin(30 deg) - z
 */
export function isoProject(
  u: number,
  v: number,
  z = 0,
  originX = 0,
  originY = 0
): IsoPoint {
  return {
    x: originX + (u - v) * ART_TOKENS.isoCos,
    y: originY + (u + v) * ART_TOKENS.isoSin - z,
  };
}
