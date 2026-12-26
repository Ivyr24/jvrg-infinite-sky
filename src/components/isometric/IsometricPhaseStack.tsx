'use client';

import * as React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, ChevronRight, Globe } from 'lucide-react';
import type {
  BrandProject,
  DataMode,
  DuotoneTone,
  FunnelStats,
  PhaseLayer,
  PhaseNumber,
} from '@/lib/types';
import {
  ART_TOKENS,
  isoProject,
  type IsoPoint,
} from '@/lib/art-system';
import {
  ACCENT_TOKENS,
  cn,
  formatCompact,
  formatCurrency,
  formatNumber,
  formatPercent,
  getBrandStats,
} from '@/lib/utils';
import {
  DUOTONE_PALETTE,
  DuotoneIcon,
  type DuotoneIconName,
} from '@/components/icons/DuotoneIcons';
import {
  FacebookLogo,
  InstagramLogo,
  WhopLogo,
} from '@/components/icons/BrandLogos';

export interface IsometricPhaseStackProps {
  brand: BrandProject;
  brands?: BrandProject[];
  dataMode: DataMode;
  selectedPhaseId: string;
  onSelectPhase: (phaseId: string) => void;
  onSelectBrand?: (brandId: string) => void;
  className?: string;
}

/* -------------------------------------------------------------------------- */
/* Phase Metadata & Clear Portuguese Funnel Copy                              */
/* -------------------------------------------------------------------------- */

interface PhaseVisualMeta {
  code: string;
  pillLabel: string;
  assetName: string;
  calloutTitle: string;
  objective: string;
  shortObjective: string;
  icon: DuotoneIconName;
  tone: DuotoneTone;
}

const PHASE_VISUAL_META: Record<PhaseNumber, PhaseVisualMeta> = {
  '01': {
    code: 'FASE 01',
    pillLabel: '01 Marca',
    assetName: 'Marca & Produto',
    calloutTitle: '01 · Marca & Produto',
    objective: 'Definir identidade, fotos reais e oferta',
    shortObjective: 'Identidade, fotos reais e oferta',
    icon: 'boot',
    tone: 'purple',
  },
  '02': {
    code: 'FASE 02',
    pillLabel: '02 Vídeos',
    assetName: 'Vídeos (IG & FB)',
    calloutTitle: '02 · Vídeos (IG & FB)',
    objective: 'Gerar visualizações orgânicas todos os dias',
    shortObjective: 'Views orgânicos diários',
    icon: 'video',
    tone: 'orange',
  },
  '03': {
    code: 'FASE 03',
    pillLabel: '03 Link/Site',
    assetName: 'Link na Bio & Site',
    calloutTitle: '03 · Link na Bio & Site',
    objective: 'Transformar views em visitas qualificadas no site',
    shortObjective: 'Views em cliques no site',
    icon: 'link',
    tone: 'blue',
  },
  '04': {
    code: 'FASE 04',
    pillLabel: '04 Whop',
    assetName: 'Checkout Whop',
    calloutTitle: '04 · Checkout Whop',
    objective: 'Finalizar compras com sincronização Whop',
    shortObjective: 'Vendas sincronizadas na Whop',
    icon: 'finance',
    tone: 'green',
  },
};

const CYCLE_ORDER: PhaseNumber[] = ['01', '02', '03', '04'];

function getDynamicPhaseStat(
  phaseNumber: PhaseNumber,
  brand: BrandProject,
  stats: FunnelStats,
): string {
  switch (phaseNumber) {
    case '01': {
      const photoCount = brand.productGallery.length;
      return `${photoCount} ${photoCount === 1 ? 'foto real' : 'fotos reais'} · ICP`;
    }
    case '02':
      return `${formatCompact(stats.views)} views · ${formatNumber(stats.videosPosted)} vídeos`;
    case '03':
      return `${formatNumber(stats.bioClicks)} cliques · ${formatPercent(stats.ctr)} CTR`;
    case '04':
      return `${formatCurrency(stats.revenue)} · ${formatNumber(stats.whopSales)} vendas`;
  }
}

/* -------------------------------------------------------------------------- */
/* Medusa 30° Isometric Projection Geometry (viewBox 790 × 460)               */
/* -------------------------------------------------------------------------- */

const SVG_W = 790;
const SVG_H = 460;
const ORIGIN_X = 88;
const ORIGIN_Y = 92;

const COS30 = ART_TOKENS.isoCos;
const SIN30 = ART_TOKENS.isoSin;

function p(u: number, v: number, z = 0): IsoPoint {
  return isoProject(u, v, z, ORIGIN_X, ORIGIN_Y);
}

function fmt(n: number): string {
  return Number(n.toFixed(2)).toString();
}

function ptStr(pt: IsoPoint): string {
  return `${fmt(pt.x)} ${fmt(pt.y)}`;
}

function isoTopPlaneMatrix(u: number, v: number, z: number): string {
  const anchor = p(u, v, z);
  return `matrix(${fmt(COS30)} ${fmt(SIN30)} ${fmt(-COS30)} ${fmt(SIN30)} ${fmt(anchor.x)} ${fmt(anchor.y)})`;
}

function isoRoundedRectPath(
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  z: number,
  r = 8,
): string {
  const rad = Math.min(r, (u1 - u0) * 0.45, (v1 - v0) * 0.45);
  const segs = [
    `M ${ptStr(p(u0 + rad, v0, z))}`,
    `L ${ptStr(p(u1 - rad, v0, z))}`,
    `Q ${ptStr(p(u1, v0, z))} ${ptStr(p(u1, v0 + rad, z))}`,
    `L ${ptStr(p(u1, v1 - rad, z))}`,
    `Q ${ptStr(p(u1, v1, z))} ${ptStr(p(u1 - rad, v1, z))}`,
    `L ${ptStr(p(u0 + rad, v1, z))}`,
    `Q ${ptStr(p(u0, v1, z))} ${ptStr(p(u0, v1 - rad, z))}`,
    `L ${ptStr(p(u0, v0 + rad, z))}`,
    `Q ${ptStr(p(u0, v0, z))} ${ptStr(p(u0 + rad, v0, z))}`,
    'Z',
  ];
  return segs.join(' ');
}

interface PuzzleSocketOptions {
  frontRight?: boolean;
  backLeft?: boolean;
  neckHalf?: number;
  bulbRadius?: number;
  depth?: number;
}

function isoPuzzlePlatePath(
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  z: number,
  r = 8,
  sockets: PuzzleSocketOptions = {},
): string {
  const rad = Math.min(r, (u1 - u0) * 0.4, (v1 - v0) * 0.4);
  const vMid = (v0 + v1) * 0.5;
  const nw = sockets.neckHalf ?? 6.5;
  const br = sockets.bulbRadius ?? 12.5;
  const d = sockets.depth ?? 19;

  const parts: string[] = [];

  parts.push(`M ${ptStr(p(u0 + rad, v0, z))}`);
  parts.push(`L ${ptStr(p(u1 - rad, v0, z))}`);
  parts.push(`Q ${ptStr(p(u1, v0, z))} ${ptStr(p(u1, v0 + rad, z))}`);

  if (sockets.frontRight) {
    parts.push(`L ${ptStr(p(u1, vMid - nw, z))}`);
    parts.push(
      `C ${ptStr(p(u1 - 4.5, vMid - nw, z))} ${ptStr(p(u1 - 5.5, vMid - br, z))} ${ptStr(p(u1 - d * 0.58, vMid - br, z))}`,
    );
    parts.push(
      `C ${ptStr(p(u1 - d, vMid - br, z))} ${ptStr(p(u1 - d, vMid + br, z))} ${ptStr(p(u1 - d * 0.58, vMid + br, z))}`,
    );
    parts.push(
      `C ${ptStr(p(u1 - 5.5, vMid + br, z))} ${ptStr(p(u1 - 4.5, vMid + nw, z))} ${ptStr(p(u1, vMid + nw, z))}`,
    );
  }
  parts.push(`L ${ptStr(p(u1, v1 - rad, z))}`);
  parts.push(`Q ${ptStr(p(u1, v1, z))} ${ptStr(p(u1 - rad, v1, z))}`);

  parts.push(`L ${ptStr(p(u0 + rad, v1, z))}`);
  parts.push(`Q ${ptStr(p(u0, v1, z))} ${ptStr(p(u0, v1 - rad, z))}`);

  if (sockets.backLeft) {
    parts.push(`L ${ptStr(p(u0, vMid + nw, z))}`);
    parts.push(
      `C ${ptStr(p(u0 + 4.5, vMid + nw, z))} ${ptStr(p(u0 + 5.5, vMid + br, z))} ${ptStr(p(u0 + d * 0.58, vMid + br, z))}`,
    );
    parts.push(
      `C ${ptStr(p(u0 + d, vMid + br, z))} ${ptStr(p(u0 + d, vMid - br, z))} ${ptStr(p(u0 + d * 0.58, vMid - br, z))}`,
    );
    parts.push(
      `C ${ptStr(p(u0 + 5.5, vMid - br, z))} ${ptStr(p(u0 + 4.5, vMid - nw, z))} ${ptStr(p(u0, vMid - nw, z))}`,
    );
  }
  parts.push(`L ${ptStr(p(u0, v0 + rad, z))}`);
  parts.push(`Q ${ptStr(p(u0, v0, z))} ${ptStr(p(u0 + rad, v0, z))}`);
  parts.push('Z');

  return parts.join(' ');
}

interface SlabSkirtPaths {
  frontLeftFace: string;
  frontRightFace: string;
  outerRim: string;
  frontCornerSpine: string;
}

function isoSlabSkirt(
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  zBot: number,
  zTop: number,
  r = 8,
  frontRightSocket?: { neckHalf: number },
): SlabSkirtPaths {
  const rad = Math.min(r, (u1 - u0) * 0.4, (v1 - v0) * 0.4);
  const vMid = (v0 + v1) * 0.5;

  const frontLeftFace = [
    `M ${ptStr(p(u0, v1 - rad, zTop))}`,
    `Q ${ptStr(p(u0, v1, zTop))} ${ptStr(p(u0 + rad, v1, zTop))}`,
    `L ${ptStr(p(u1 - rad, v1, zTop))}`,
    `Q ${ptStr(p(u1, v1, zTop))} ${ptStr(p(u1, v1 - rad * 0.4, zTop))}`,
    `L ${ptStr(p(u1, v1 - rad * 0.4, zBot))}`,
    `Q ${ptStr(p(u1, v1, zBot))} ${ptStr(p(u1 - rad, v1, zBot))}`,
    `L ${ptStr(p(u0 + rad, v1, zBot))}`,
    `Q ${ptStr(p(u0, v1, zBot))} ${ptStr(p(u0, v1 - rad, zBot))}`,
    'Z',
  ].join(' ');

  let frontRightFace: string;
  let outerRim: string;

  if (frontRightSocket) {
    const nw = frontRightSocket.neckHalf;
    const lowerSeg = [
      `M ${ptStr(p(u1, v1 - rad * 0.4, zTop))}`,
      `L ${ptStr(p(u1, vMid + nw, zTop))}`,
      `L ${ptStr(p(u1, vMid + nw, zBot))}`,
      `L ${ptStr(p(u1, v1 - rad * 0.4, zBot))}`,
      'Z',
    ].join(' ');
    const upperSeg = [
      `M ${ptStr(p(u1, vMid - nw, zTop))}`,
      `L ${ptStr(p(u1, v0 + rad, zTop))}`,
      `Q ${ptStr(p(u1, v0, zTop))} ${ptStr(p(u1 - rad * 0.4, v0, zTop))}`,
      `L ${ptStr(p(u1 - rad * 0.4, v0, zBot))}`,
      `Q ${ptStr(p(u1, v0, zBot))} ${ptStr(p(u1, v0 + rad, zBot))}`,
      `L ${ptStr(p(u1, vMid - nw, zBot))}`,
      'Z',
    ].join(' ');
    frontRightFace = `${lowerSeg} ${upperSeg}`;

    outerRim = [
      `M ${ptStr(p(u0, v1 - rad, zTop))}`,
      `L ${ptStr(p(u0, v1 - rad, zBot))}`,
      `Q ${ptStr(p(u0, v1, zBot))} ${ptStr(p(u0 + rad, v1, zBot))}`,
      `L ${ptStr(p(u1 - rad, v1, zBot))}`,
      `Q ${ptStr(p(u1, v1, zBot))} ${ptStr(p(u1, v1 - rad, zBot))}`,
      `L ${ptStr(p(u1, vMid + nw, zBot))}`,
      `L ${ptStr(p(u1, vMid + nw, zTop))}`,
      `M ${ptStr(p(u1, vMid - nw, zTop))}`,
      `L ${ptStr(p(u1, vMid - nw, zBot))}`,
      `L ${ptStr(p(u1, v0 + rad, zBot))}`,
      `Q ${ptStr(p(u1, v0, zBot))} ${ptStr(p(u1 - rad * 0.4, v0, zBot))}`,
      `L ${ptStr(p(u1 - rad * 0.4, v0, zTop))}`,
    ].join(' ');
  } else {
    frontRightFace = [
      `M ${ptStr(p(u1, v1 - rad * 0.4, zTop))}`,
      `L ${ptStr(p(u1, v0 + rad, zTop))}`,
      `Q ${ptStr(p(u1, v0, zTop))} ${ptStr(p(u1 - rad * 0.4, v0, zTop))}`,
      `L ${ptStr(p(u1 - rad * 0.4, v0, zBot))}`,
      `Q ${ptStr(p(u1, v0, zBot))} ${ptStr(p(u1, v0 + rad, zBot))}`,
      `L ${ptStr(p(u1, v1 - rad * 0.4, zBot))}`,
      'Z',
    ].join(' ');

    outerRim = [
      `M ${ptStr(p(u0, v1 - rad, zTop))}`,
      `L ${ptStr(p(u0, v1 - rad, zBot))}`,
      `Q ${ptStr(p(u0, v1, zBot))} ${ptStr(p(u0 + rad, v1, zBot))}`,
      `L ${ptStr(p(u1 - rad, v1, zBot))}`,
      `Q ${ptStr(p(u1, v1, zBot))} ${ptStr(p(u1, v1 - rad, zBot))}`,
      `L ${ptStr(p(u1, v0 + rad, zBot))}`,
      `Q ${ptStr(p(u1, v0, zBot))} ${ptStr(p(u1 - rad * 0.4, v0, zBot))}`,
      `L ${ptStr(p(u1 - rad * 0.4, v0, zTop))}`,
    ].join(' ');
  }

  const frontCornerSpine = `M ${ptStr(p(u1 - rad * 0.35, v1 - rad * 0.35, zTop))} L ${ptStr(p(u1 - rad * 0.35, v1 - rad * 0.35, zBot))}`;

  return { frontLeftFace, frontRightFace, outerRim, frontCornerSpine };
}

function isoPuzzleSocketInnerWall(
  uEdge: number,
  vCenter: number,
  zBot: number,
  zTop: number,
  direction: 'inward-left' | 'inward-right',
  neckHalf = 6.5,
  bulbRadius = 12.5,
  depth = 19,
): string {
  const s = direction === 'inward-left' ? -1 : 1;
  return [
    `M ${ptStr(p(uEdge + s * depth * 0.58, vCenter - bulbRadius, zTop))}`,
    `C ${ptStr(p(uEdge + s * depth, vCenter - bulbRadius, zTop))} ${ptStr(p(uEdge + s * depth, vCenter + bulbRadius, zTop))} ${ptStr(p(uEdge + s * depth * 0.58, vCenter + bulbRadius, zTop))}`,
    `C ${ptStr(p(uEdge + s * 5.5, vCenter + bulbRadius, zTop))} ${ptStr(p(uEdge + s * 4.5, vCenter + neckHalf, zTop))} ${ptStr(p(uEdge, vCenter + neckHalf, zTop))}`,
    `L ${ptStr(p(uEdge, vCenter + neckHalf, zBot))}`,
    `C ${ptStr(p(uEdge + s * 4.5, vCenter + neckHalf, zBot))} ${ptStr(p(uEdge + s * 5.5, vCenter + bulbRadius, zBot))} ${ptStr(p(uEdge + s * depth * 0.58, vCenter + bulbRadius, zBot))}`,
    `C ${ptStr(p(uEdge + s * depth, vCenter + bulbRadius, zBot))} ${ptStr(p(uEdge + s * depth, vCenter - bulbRadius, zBot))} ${ptStr(p(uEdge + s * depth * 0.58, vCenter - bulbRadius, zBot))}`,
    'Z',
  ].join(' ');
}

function isoCapsuleNode(
  uCenter: number,
  vCenter: number,
  z: number,
  uHalf = 11,
  vHalf = 4.6,
): string {
  return isoRoundedRectPath(
    uCenter - uHalf,
    uCenter + uHalf,
    vCenter - vHalf,
    vCenter + vHalf,
    z,
    3.6,
  );
}

function buildEightPointStarPath(
  outerR: number,
  midR: number,
  innerR: number,
): string {
  const pts: string[] = [];
  for (let i = 0; i < 16; i++) {
    const angle = (i * Math.PI) / 8 - Math.PI / 2;
    const radius = i % 4 === 0 ? outerR : i % 2 === 0 ? midR : innerR;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    pts.push(`${i === 0 ? 'M' : 'L'} ${fmt(x)} ${fmt(y)}`);
  }
  pts.push('Z');
  return pts.join(' ');
}

const ALMA_STAR_8_PATH = buildEightPointStarPath(18, 9.5, 4.2);
const ALMA_STAR_SPARKLE_PATH = buildEightPointStarPath(5.5, 2.8, 1.4);

const CALLOUT_HALO_STYLE: React.CSSProperties = {
  paintOrder: 'stroke',
  stroke: 'rgba(255, 255, 255, 0.9)',
  strokeWidth: 3.4,
  strokeLinejoin: 'round',
};

/* -------------------------------------------------------------------------- */
/* Component                                                                  */
/* -------------------------------------------------------------------------- */

export function IsometricPhaseStack({
  brand,
  brands = [],
  dataMode,
  selectedPhaseId,
  onSelectPhase,
  onSelectBrand,
  className,
}: IsometricPhaseStackProps) {
  const uid = React.useId().replace(/:/g, '');
  const [hoveredPhaseId, setHoveredPhaseId] = React.useState<string | null>(
    null,
  );

  const stats = React.useMemo(
    () => getBrandStats(brand, dataMode),
    [brand, dataMode],
  );

  // Strict phase order: 01 -> 02 -> 03 -> 04
  const orderedPhases = React.useMemo(() => {
    const order: Record<PhaseNumber, number> = {
      '01': 0,
      '02': 1,
      '03': 2,
      '04': 3,
    };
    return [...brand.phases].sort(
      (a, b) => (order[a.number] ?? 0) - (order[b.number] ?? 0),
    );
  }, [brand.phases]);

  const phaseByNumber = React.useMemo(() => {
    const map: Partial<Record<PhaseNumber, PhaseLayer>> = {};
    for (const ph of orderedPhases) {
      map[ph.number] = ph;
    }
    return map;
  }, [orderedPhases]);

  const selectedPhase = React.useMemo(
    () =>
      orderedPhases.find((ph) => ph.id === selectedPhaseId) ??
      orderedPhases[0] ??
      null,
    [orderedPhases, selectedPhaseId],
  );

  const handleNextPhase = React.useCallback(() => {
    if (orderedPhases.length === 0) return;
    const currentNum = selectedPhase?.number ?? '01';
    const currentIdx = CYCLE_ORDER.indexOf(currentNum);
    for (let offset = 1; offset <= CYCLE_ORDER.length; offset++) {
      const candidateNum =
        CYCLE_ORDER[(currentIdx + offset) % CYCLE_ORDER.length];
      const match = orderedPhases.find((ph) => ph.number === candidateNum);
      if (match) {
        onSelectPhase(match.id);
        return;
      }
    }
  }, [orderedPhases, selectedPhase, onSelectPhase]);

  const nextPhaseLabel = React.useMemo(() => {
    if (!selectedPhase || orderedPhases.length === 0) return 'Próxima fase';
    const currentIdx = CYCLE_ORDER.indexOf(selectedPhase.number);
    const nextNum = CYCLE_ORDER[(currentIdx + 1) % CYCLE_ORDER.length];
    const nextMeta = PHASE_VISUAL_META[nextNum];
    return `Próxima: ${nextMeta.pillLabel}`;
  }, [selectedPhase, orderedPhases.length]);

  const selectedMeta = selectedPhase
    ? PHASE_VISUAL_META[selectedPhase.number]
    : null;
  const selectedSubline = selectedPhase
    ? getDynamicPhaseStat(selectedPhase.number, brand, stats)
    : '';

  // Faint 30° architectural blueprint lines for Isometric 3D stage
  const blueprintLines = React.useMemo(() => {
    const lines: { key: string; a: IsoPoint; b: IsoPoint }[] = [];
    for (let u = -40; u <= 660; u += 70) {
      lines.push({
        key: `bu-${u}`,
        a: p(u, -170, 0),
        b: p(u, 170, 0),
      });
    }
    for (let v = -140; v <= 140; v += 56) {
      lines.push({
        key: `bv-${v}`,
        a: p(-40, v, 0),
        b: p(660, v, 0),
      });
    }
    return lines;
  }, []);

  // Precomputed 30° isometric geometry
  const geo = React.useMemo(() => {
    const m1 = {
      top: isoPuzzlePlatePath(8, 102, -46, 46, 12, 9, {
        frontRight: true,
        neckHalf: 6.5,
        bulbRadius: 12,
        depth: 18,
      }),
      shadow: isoRoundedRectPath(8, 102, -46, 46, -4, 9),
      skirt: isoSlabSkirt(8, 102, -46, 46, 0, 12, 9, { neckHalf: 6.5 }),
      socketWall: isoPuzzleSocketInnerWall(
        102,
        0,
        0,
        12,
        'inward-left',
        6.5,
        12,
        18,
      ),
      starMatrix: isoTopPlaneMatrix(53, 0, 12),
      calloutStart: p(56, -51, 12),
      calloutEnd: p(56, -96, 12),
      connectorStart: p(95, 0, 7),
      connectorEnd: p(144, 0, 7),
    };

    const m2Base = {
      outerTop: isoRoundedRectPath(144, 314, -50, 50, 15, 9),
      innerRim: isoRoundedRectPath(151, 307, -43, 43, 15, 6),
      innerWell: isoRoundedRectPath(154, 304, -40, 40, 10, 5),
      shadow: isoRoundedRectPath(144, 314, -50, 50, -4, 9),
      skirt: isoSlabSkirt(144, 314, -50, 50, 0, 15, 9),
      lowerTrackA: {
        lineStart: p(168, 14, 10),
        lineEnd: p(290, 14, 10),
        nodes: [178, 214, 250, 282].map((u) =>
          isoCapsuleNode(u, 14, 10, 10.5, 4.2),
        ),
        ports: [196, 232, 266].map((u) => p(u, 14, 10)),
      },
      lowerTrackB: {
        elbow: [
          `M ${ptStr(p(214, 14, 10))}`,
          `L ${ptStr(p(214, 30, 10))}`,
          `L ${ptStr(p(286, 30, 10))}`,
        ].join(' '),
        nodes: [232, 268].map((u) => isoCapsuleNode(u, 30, 10, 10, 4)),
        branchDot: p(214, 14, 10),
      },
    };

    const m2Upper = {
      top: isoRoundedRectPath(148, 310, -48, -2, 33, 7),
      shadowOnTray: isoRoundedRectPath(150, 308, -44, 0, 15, 6),
      skirt: isoSlabSkirt(148, 310, -48, -2, 26, 33, 7),
      lineStart: p(164, -25, 33),
      lineEnd: p(294, -25, 33),
      nodes: [178, 212, 246, 280].map((u) =>
        isoCapsuleNode(u, -25, 33, 10.5, 4.3),
      ),
      ports: [195, 229, 263].map((u) => p(u, -25, 33)),
      lipPorts: [
        { a: p(272, -2, 29.5), b: p(281, -2, 29.5) },
        { a: p(286, -2, 29.5), b: p(293, -2, 29.5) },
        { a: p(298, -2, 29.5), b: p(302, -2, 29.5) },
      ],
      calloutStart: p(232, -54, 33),
      calloutEnd: p(232, -100, 33),
    };

    const conn23 = {
      start: p(314, 0, 7),
      end: p(367, 0, 7),
    };

    const m3 = {
      top: isoPuzzlePlatePath(360, 444, -45, 45, 11, 8, {
        backLeft: true,
        frontRight: true,
        neckHalf: 6,
        bulbRadius: 11,
        depth: 17,
      }),
      shadow: isoRoundedRectPath(360, 444, -45, 45, -4, 8),
      skirt: isoSlabSkirt(360, 444, -45, 45, 0, 11, 8, { neckHalf: 6 }),
      socketFrontWall: isoPuzzleSocketInnerWall(
        444,
        0,
        0,
        11,
        'inward-left',
        6,
        11,
        17,
      ),
      bridgeLineStart: p(382, 0, 11),
      bridgeLineEnd: p(422, 0, 11),
      bridgeNode: isoCapsuleNode(402, 0, 11, 11, 5.5),
      bridgeDotL: p(382, 0, 11),
      bridgeDotR: p(422, 0, 11),
      calloutStart: p(404, -50, 11),
      calloutEnd: p(404, -94, 11),
    };

    const conn34 = {
      start: p(437, 0, 7),
      end: p(492, 0, 7),
    };

    const m4 = {
      shadow: isoRoundedRectPath(492, 594, -52, 52, -4, 9),
      baseSkirt: isoSlabSkirt(492, 594, -52, 52, 0, 6, 9),
      upperSkirt: isoSlabSkirt(492, 594, -52, 52, 6, 16, 9),
      top: isoRoundedRectPath(492, 594, -52, 52, 16, 9),
      pins: [
        p(502, -42, 16),
        p(584, -42, 16),
        p(584, 42, 16),
        p(502, 42, 16),
      ],
      cloudMatrix: isoTopPlaneMatrix(543, -8, 16),
      textMatrix: isoTopPlaneMatrix(543, 30, 16),
      calloutStart: p(540, 57, 6),
      calloutEnd: p(540, 108, 6),
    };

    return { m1, m2Base, m2Upper, conn23, m3, conn34, m4 };
  }, []);

  const whopGoalIsoText = React.useMemo(
    () => `META · ${formatCurrency(stats.revenueTarget, { compact: true })}`,
    [stats.revenueTarget],
  );

  const isPhaseActive = (num: PhaseNumber) => selectedPhase?.number === num;
  const isPhaseHovered = (num: PhaseNumber) => {
    const ph = phaseByNumber[num];
    return Boolean(ph && hoveredPhaseId === ph.id);
  };

  const selectByNumber = (num: PhaseNumber) => {
    const ph = phaseByNumber[num];
    if (ph) onSelectPhase(ph.id);
  };

  const hoverByNumber = (num: PhaseNumber, entering: boolean) => {
    const ph = phaseByNumber[num];
    if (!ph) return;
    setHoveredPhaseId((prev) => {
      if (entering) return ph.id;
      return prev === ph.id ? null : prev;
    });
  };

  const handleModuleKeyDown = (
    e: React.KeyboardEvent<SVGGElement>,
    num: PhaseNumber,
  ) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      selectByNumber(num);
    }
  };

  const strokeFor = (active: boolean, hovered: boolean) =>
    active
      ? ART_TOKENS.iso.strokeActive
      : hovered
        ? ART_TOKENS.colors.medusaBlueStroke
        : ART_TOKENS.iso.strokeInactive;

  const active1 = isPhaseActive('01');
  const hover1 = isPhaseHovered('01');
  const active2 = isPhaseActive('02');
  const hover2 = isPhaseHovered('02');
  const active3 = isPhaseActive('03');
  const hover3 = isPhaseHovered('03');
  const active4 = isPhaseActive('04');
  const hover4 = isPhaseHovered('04');

  return (
    <section
      className={cn(
        'flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden rounded-[22px] border border-white/75 bg-white/76 shadow-[0_20px_54px_rgba(14,32,96,0.10)] backdrop-blur-xl select-none',
        className,
      )}
      aria-label={`Arquitetura isométrica 3D de ${brand.name}`}
    >
      {/* Top Strip: Brand Switcher Pills */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-900/[0.06] px-4 py-2.5 [@media(max-height:780px)]:px-3.5 [@media(max-height:780px)]:py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-0.5 text-[10px] font-semibold uppercase tracking-[0.11em] text-slate-400">
            Marcas
          </span>
          {(brands.length > 0 ? brands : [brand]).map((item) => {
            const isCurrent = item.id === brand.id;
            const token = ACCENT_TOKENS[item.tone];
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectBrand?.(item.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11.5px] font-medium transition-all duration-150 cursor-pointer',
                  isCurrent
                    ? 'border-[#2052E8]/25 bg-[#EEF4FF]/90 text-[#1437A6] shadow-[0_2px_10px_rgba(32,82,232,0.12)]'
                    : 'border-slate-900/[0.07] bg-white/75 text-slate-600 hover:border-slate-900/15 hover:bg-white hover:text-slate-950',
                )}
              >
                {item.logoImage ? (
                  <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#1A1512] p-0.5">
                    <img
                      src={item.logoImage}
                      alt={item.name}
                      className="h-full w-full object-contain"
                    />
                  </span>
                ) : (
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: token.hex }}
                  />
                )}
                <span>{item.name}</span>
              </button>
            );
          })}
        </div>

        <span className="hidden text-[11px] font-medium text-slate-400 sm:inline">
          Isométrica 3D · clique em uma etapa
        </span>
      </header>

      {/* 4-Step Linear Flow Pill Bar with Real Brand Logos */}
      <nav
        aria-label="Sequência linear do funil"
        className="flex shrink-0 flex-wrap items-center justify-center gap-1.5 border-b border-slate-900/[0.05] bg-white/45 px-3.5 py-2 [@media(max-height:780px)]:py-1.5"
      >
        {CYCLE_ORDER.map((num, idx) => {
          const meta = PHASE_VISUAL_META[num];
          const phase = phaseByNumber[num];
          const active = isPhaseActive(num);

          return (
            <React.Fragment key={num}>
              <button
                type="button"
                onClick={() => selectByNumber(num)}
                onMouseEnter={() => hoverByNumber(num, true)}
                onMouseLeave={() => hoverByNumber(num, false)}
                disabled={!phase}
                aria-pressed={active}
                title={`${meta.calloutTitle} — ${meta.objective}`}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11.5px] font-semibold tracking-[-0.01em] transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2052E8]/40',
                  active
                    ? 'border-[#2052E8]/35 bg-[#EEF4FF] text-[#1437A6] shadow-[0_4px_14px_rgba(32,82,232,0.14)]'
                    : 'border-white/80 bg-white/80 text-slate-700 shadow-[0_2px_8px_rgba(14,32,96,0.05)] hover:border-[#3B6FF5]/35 hover:bg-white hover:text-slate-950',
                )}
              >
                {num === '01' && brand.logoImage ? (
                  <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#1A1512] p-[1px]">
                    <img
                      src={brand.logoImage}
                      alt=""
                      aria-hidden="true"
                      className="h-full w-full object-contain"
                    />
                  </span>
                ) : num === '02' ? (
                  <span className="inline-flex items-center gap-0.5">
                    <InstagramLogo size={13} />
                    <FacebookLogo size={13} />
                  </span>
                ) : num === '03' ? (
                  <Globe className="h-3.5 w-3.5 shrink-0 text-[#2052E8]" />
                ) : num === '04' ? (
                  <WhopLogo variant="badge" size={14} />
                ) : (
                  <DuotoneIcon name={meta.icon} tone={meta.tone} size={13} />
                )}
                <span>{meta.pillLabel}</span>
              </button>

              {idx < CYCLE_ORDER.length - 1 && (
                <ChevronRight
                  aria-hidden="true"
                  className="h-3.5 w-3.5 shrink-0 text-slate-400/80"
                />
              )}
            </React.Fragment>
          );
        })}
      </nav>

      {/* Main Stage Body: 30° Modular Isometric 3D Architecture SVG */}
      <div className="relative flex min-h-0 min-w-0 flex-1 items-center justify-center overflow-hidden px-3 py-1 [@media(max-height:780px)]:px-2 [@media(max-height:780px)]:py-0.5">
          <svg
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            preserveAspectRatio="xMidYMid meet"
            className="h-full max-h-full w-full max-w-full"
            role="img"
            aria-label={`Diagrama isométrico 3D de 4 etapas para ${brand.name}`}
          >
            <defs>
              <radialGradient
                id={`iso-grid-fade-${uid}`}
                cx="50%"
                cy="50%"
                r="49%"
              >
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
                <stop offset="68%" stopColor="#FFFFFF" stopOpacity="0.55" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </radialGradient>

              <mask id={`iso-grid-mask-${uid}`}>
                <rect
                  x="0"
                  y="0"
                  width={SVG_W}
                  height={SVG_H}
                  fill={`url(#iso-grid-fade-${uid})`}
                />
              </mask>

              <clipPath id={`whop-badge-clip-${uid}`}>
                <rect
                  x={geo.m4.calloutEnd.x - 166}
                  y={geo.m4.calloutEnd.y - 12}
                  width={18}
                  height={18}
                  rx={4.5}
                />
              </clipPath>

              <filter
                id={`medusa-shadow-${uid}`}
                x="-25%"
                y="-25%"
                width="150%"
                height="160%"
              >
                <feGaussianBlur stdDeviation="5.5" />
              </filter>

              <linearGradient
                id={`plate-white-${uid}`}
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="100%" stopColor="#F5F8FD" />
              </linearGradient>

              <linearGradient
                id={`plate-blue-${uid}`}
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop offset="0%" stopColor="#EBF3FF" />
                <stop offset="55%" stopColor="#DCEBFF" />
                <stop offset="100%" stopColor="#CBE0FF" />
              </linearGradient>

              <linearGradient
                id={`wall-idle-l-${uid}`}
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop offset="0%" stopColor="#EDF2FA" />
                <stop offset="100%" stopColor="#E1E8F4" />
              </linearGradient>

              <linearGradient
                id={`wall-idle-r-${uid}`}
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop offset="0%" stopColor="#F7F9FD" />
                <stop offset="100%" stopColor="#EBF0F8" />
              </linearGradient>

              <linearGradient
                id={`wall-blue-l-${uid}`}
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop offset="0%" stopColor="#C3DCFF" />
                <stop offset="100%" stopColor="#9DC2FF" />
              </linearGradient>

              <linearGradient
                id={`wall-blue-r-${uid}`}
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop offset="0%" stopColor="#D8E8FF" />
                <stop offset="100%" stopColor="#B8D4FF" />
              </linearGradient>
            </defs>

            {/* Subtle 30° Blueprint Background Lines */}
            <g mask={`url(#iso-grid-mask-${uid})`} aria-hidden="true">
              {blueprintLines.map((ln) => (
                <line
                  key={ln.key}
                  x1={ln.a.x}
                  y1={ln.a.y}
                  x2={ln.b.x}
                  y2={ln.b.y}
                  stroke="rgba(32, 82, 232, 0.08)"
                  strokeWidth={0.85}
                />
              ))}
            </g>

            {/* MODULE 01 — MARCA & PRODUTO */}
            <g>
              <motion.path
                d={geo.m1.shadow}
                initial={false}
                animate={{
                  opacity: active1 ? 0.22 : hover1 ? 0.16 : 0.11,
                  scale: active1 ? 1.02 : 1,
                }}
                transition={{ type: 'spring', stiffness: 300, damping: 25 }}
                fill="#1E3A8A"
                filter={`url(#medusa-shadow-${uid})`}
                pointerEvents="none"
              />

              <g
                onClick={() => selectByNumber('01')}
                onMouseEnter={() => hoverByNumber('01', true)}
                onMouseLeave={() => hoverByNumber('01', false)}
                className="cursor-pointer"
              >
                <line
                  x1={geo.m1.calloutStart.x}
                  y1={geo.m1.calloutStart.y}
                  x2={geo.m1.calloutEnd.x}
                  y2={geo.m1.calloutEnd.y}
                  stroke={active1 ? '#2052E8' : '#64748B'}
                  strokeWidth={active1 ? 1.25 : 0.95}
                />
                <circle
                  cx={geo.m1.calloutStart.x}
                  cy={geo.m1.calloutStart.y}
                  r={2.2}
                  fill={active1 ? '#2052E8' : '#64748B'}
                />
                {brand.logoImage && (
                  <g>
                    <rect
                      x={geo.m1.calloutEnd.x + 6}
                      y={geo.m1.calloutEnd.y - 11}
                      width={18}
                      height={18}
                      rx={4.5}
                      fill="#1A1512"
                    />
                    <image
                      href={brand.logoImage}
                      x={geo.m1.calloutEnd.x + 8}
                      y={geo.m1.calloutEnd.y - 9}
                      width={14}
                      height={14}
                      preserveAspectRatio="xMidYMid meet"
                    />
                  </g>
                )}
                <text
                  x={geo.m1.calloutEnd.x + (brand.logoImage ? 30 : 8)}
                  y={geo.m1.calloutEnd.y + 1}
                  fill={active1 ? '#1437A6' : '#0F172A'}
                  fontSize="11.5"
                  fontWeight={600}
                  letterSpacing="-0.01em"
                  className="font-sans"
                  style={CALLOUT_HALO_STYLE}
                >
                  {PHASE_VISUAL_META['01'].calloutTitle}
                </text>
                <text
                  x={geo.m1.calloutEnd.x + (brand.logoImage ? 30 : 8)}
                  y={geo.m1.calloutEnd.y + 15}
                  fill={active1 ? '#2052E8' : '#475569'}
                  fontSize="9.8"
                  fontWeight={500}
                  className="font-sans"
                  style={CALLOUT_HALO_STYLE}
                >
                  {PHASE_VISUAL_META['01'].shortObjective}
                </text>
              </g>

              <motion.g
                initial={false}
                animate={{ y: active1 ? -8 : hover1 ? -3 : 0 }}
                transition={{ type: 'spring', stiffness: 310, damping: 24 }}
                onClick={() => selectByNumber('01')}
                onMouseEnter={() => hoverByNumber('01', true)}
                onMouseLeave={() => hoverByNumber('01', false)}
                onKeyDown={(e) => handleModuleKeyDown(e, '01')}
                role="button"
                tabIndex={0}
                aria-label={`${PHASE_VISUAL_META['01'].calloutTitle} — ${PHASE_VISUAL_META['01'].objective}`}
                aria-pressed={active1}
                className="cursor-pointer outline-none"
              >
                <path
                  d={geo.m1.socketWall}
                  fill={
                    active1
                      ? `url(#wall-blue-l-${uid})`
                      : `url(#wall-idle-l-${uid})`
                  }
                  stroke={strokeFor(active1, hover1)}
                  strokeWidth={active1 ? 1.15 : 0.95}
                  strokeLinejoin="round"
                />
                <path
                  d={geo.m1.skirt.frontLeftFace}
                  fill={
                    active1
                      ? `url(#wall-blue-l-${uid})`
                      : `url(#wall-idle-l-${uid})`
                  }
                />
                <path
                  d={geo.m1.skirt.frontRightFace}
                  fill={
                    active1
                      ? `url(#wall-blue-r-${uid})`
                      : `url(#wall-idle-r-${uid})`
                  }
                />
                <path
                  d={geo.m1.skirt.outerRim}
                  fill="none"
                  stroke={strokeFor(active1, hover1)}
                  strokeWidth={active1 ? 1.25 : 1}
                  strokeLinejoin="round"
                />
                <path
                  d={geo.m1.top}
                  fill={
                    active1
                      ? `url(#plate-blue-${uid})`
                      : `url(#plate-white-${uid})`
                  }
                  stroke={strokeFor(active1, hover1)}
                  strokeWidth={active1 ? 1.3 : 1}
                  strokeLinejoin="round"
                />
                <g transform={geo.m1.starMatrix} pointerEvents="none">
                  <path
                    d={ALMA_STAR_8_PATH}
                    fill={
                      active1
                        ? 'rgba(32, 82, 232, 0.12)'
                        : 'rgba(59, 111, 245, 0.06)'
                    }
                    stroke={active1 ? '#2052E8' : '#64748B'}
                    strokeWidth={1.1}
                    strokeLinejoin="round"
                  />
                  <circle
                    cx={0}
                    cy={0}
                    r={2.1}
                    fill={active1 ? '#2052E8' : '#64748B'}
                  />
                  <path
                    d={ALMA_STAR_SPARKLE_PATH}
                    transform="translate(15 -14)"
                    fill="none"
                    stroke={active1 ? '#3B6FF5' : '#94A3B8'}
                    strokeWidth={0.95}
                    strokeLinejoin="round"
                  />
                </g>
              </motion.g>
            </g>

            {/* CONNECTOR 01 -> 02 */}
            <g pointerEvents="none" aria-hidden="true">
              <line
                x1={geo.m1.connectorStart.x}
                y1={geo.m1.connectorStart.y}
                x2={geo.m1.connectorEnd.x}
                y2={geo.m1.connectorEnd.y}
                stroke="#94A3B8"
                strokeWidth={1}
              />
              <motion.line
                x1={geo.m1.connectorStart.x}
                y1={geo.m1.connectorStart.y}
                x2={geo.m1.connectorEnd.x}
                y2={geo.m1.connectorEnd.y}
                stroke="#3B6FF5"
                strokeWidth={1.2}
                strokeDasharray="4 8"
                initial={{ strokeDashoffset: 24 }}
                animate={{ strokeDashoffset: 0 }}
                transition={{ duration: 2.2, repeat: Infinity, ease: 'linear' }}
                opacity={active1 || active2 ? 0.95 : 0.45}
              />
              <circle
                cx={geo.m1.connectorStart.x}
                cy={geo.m1.connectorStart.y}
                r={2.4}
                fill={active1 || active2 ? '#2052E8' : '#64748B'}
              />
            </g>

            {/* MODULE 02 — VÍDEOS (IG & FB) with Real IG + FB Logo Badges */}
            <g>
              <motion.path
                d={geo.m2Base.shadow}
                initial={false}
                animate={{
                  opacity: active2 ? 0.24 : hover2 ? 0.18 : 0.12,
                  scale: active2 ? 1.02 : 1,
                }}
                transition={{ type: 'spring', stiffness: 300, damping: 25 }}
                fill="#1E3A8A"
                filter={`url(#medusa-shadow-${uid})`}
                pointerEvents="none"
              />

              <g
                onClick={() => selectByNumber('02')}
                onMouseEnter={() => hoverByNumber('02', true)}
                onMouseLeave={() => hoverByNumber('02', false)}
                className="cursor-pointer"
              >
                <line
                  x1={geo.m2Upper.calloutStart.x}
                  y1={geo.m2Upper.calloutStart.y}
                  x2={geo.m2Upper.calloutEnd.x}
                  y2={geo.m2Upper.calloutEnd.y}
                  stroke={active2 ? '#2052E8' : '#3B6FF5'}
                  strokeWidth={active2 ? 1.25 : 0.95}
                />
                <circle
                  cx={geo.m2Upper.calloutStart.x}
                  cy={geo.m2Upper.calloutStart.y}
                  r={2.2}
                  fill={active2 ? '#2052E8' : '#3B6FF5'}
                />
                <image
                  href="/assets/logos/instagram.png"
                  x={geo.m2Upper.calloutEnd.x + 6}
                  y={geo.m2Upper.calloutEnd.y - 10}
                  width={15}
                  height={15}
                  preserveAspectRatio="xMidYMid meet"
                />
                <image
                  href="/assets/logos/facebook.png"
                  x={geo.m2Upper.calloutEnd.x + 24}
                  y={geo.m2Upper.calloutEnd.y - 10}
                  width={15}
                  height={15}
                  preserveAspectRatio="xMidYMid meet"
                />
                <text
                  x={geo.m2Upper.calloutEnd.x + 45}
                  y={geo.m2Upper.calloutEnd.y + 1.5}
                  fill={active2 ? '#1437A6' : '#0F172A'}
                  fontSize="11.5"
                  fontWeight={600}
                  letterSpacing="-0.01em"
                  className="font-sans"
                  style={CALLOUT_HALO_STYLE}
                >
                  {PHASE_VISUAL_META['02'].calloutTitle}
                </text>
                <text
                  x={geo.m2Upper.calloutEnd.x + 45}
                  y={geo.m2Upper.calloutEnd.y + 15.5}
                  fill={active2 ? '#2052E8' : '#475569'}
                  fontSize="9.8"
                  fontWeight={500}
                  className="font-sans"
                  style={CALLOUT_HALO_STYLE}
                >
                  {PHASE_VISUAL_META['02'].shortObjective}
                </text>
              </g>

              <motion.g
                initial={false}
                animate={{ y: active2 ? -8 : hover2 ? -3 : 0 }}
                transition={{ type: 'spring', stiffness: 310, damping: 24 }}
                onClick={() => selectByNumber('02')}
                onMouseEnter={() => hoverByNumber('02', true)}
                onMouseLeave={() => hoverByNumber('02', false)}
                onKeyDown={(e) => handleModuleKeyDown(e, '02')}
                role="button"
                tabIndex={0}
                aria-label={`${PHASE_VISUAL_META['02'].calloutTitle} — ${PHASE_VISUAL_META['02'].objective}`}
                aria-pressed={active2}
                className="cursor-pointer outline-none"
              >
                <path
                  d={geo.m2Base.skirt.frontLeftFace}
                  fill={
                    active2
                      ? `url(#wall-blue-l-${uid})`
                      : `url(#wall-idle-l-${uid})`
                  }
                />
                <path
                  d={geo.m2Base.skirt.frontRightFace}
                  fill={
                    active2
                      ? `url(#wall-blue-r-${uid})`
                      : `url(#wall-idle-r-${uid})`
                  }
                />
                <path
                  d={geo.m2Base.skirt.outerRim}
                  fill="none"
                  stroke={strokeFor(active2, hover2)}
                  strokeWidth={active2 ? 1.25 : 1}
                  strokeLinejoin="round"
                />
                <path
                  d={geo.m2Base.outerTop}
                  fill={active2 ? '#EFF6FF' : `url(#plate-white-${uid})`}
                  stroke={strokeFor(active2, hover2)}
                  strokeWidth={active2 ? 1.25 : 1}
                  strokeLinejoin="round"
                />
                <path
                  d={geo.m2Base.innerRim}
                  fill="#E8F0FC"
                  fillOpacity={active2 ? 0.65 : 0.45}
                  stroke={active2 ? '#3B6FF5' : '#94A3B8'}
                  strokeWidth={0.9}
                  strokeLinejoin="round"
                />
                <path
                  d={geo.m2Base.innerWell}
                  fill="#FFFFFF"
                  fillOpacity={0.92}
                  stroke={active2 ? '#3B6FF5' : '#CBD5E1'}
                  strokeWidth={0.85}
                  strokeLinejoin="round"
                />

                <g pointerEvents="none">
                  <line
                    x1={geo.m2Base.lowerTrackA.lineStart.x}
                    y1={geo.m2Base.lowerTrackA.lineStart.y}
                    x2={geo.m2Base.lowerTrackA.lineEnd.x}
                    y2={geo.m2Base.lowerTrackA.lineEnd.y}
                    stroke={active2 ? '#2052E8' : '#3B6FF5'}
                    strokeWidth={1}
                  />
                  <path
                    d={geo.m2Base.lowerTrackB.elbow}
                    fill="none"
                    stroke={active2 ? '#3B6FF5' : '#64748B'}
                    strokeWidth={0.95}
                    strokeLinejoin="round"
                  />
                  {geo.m2Base.lowerTrackA.nodes.map((nodePath, idx) => (
                    <path
                      key={`lna-${idx}`}
                      d={nodePath}
                      fill={idx === 1 || idx === 3 ? '#DCEBFF' : '#FFFFFF'}
                      stroke={active2 ? '#2052E8' : '#3B6FF5'}
                      strokeWidth={0.95}
                      strokeLinejoin="round"
                    />
                  ))}
                  {geo.m2Base.lowerTrackA.ports.map((pt, idx) => (
                    <circle
                      key={`lpa-${idx}`}
                      cx={pt.x}
                      cy={pt.y}
                      r={1.7}
                      fill={active2 ? '#2052E8' : '#3B6FF5'}
                    />
                  ))}
                  {geo.m2Base.lowerTrackB.nodes.map((nodePath, idx) => (
                    <path
                      key={`lnb-${idx}`}
                      d={nodePath}
                      fill="#FFFFFF"
                      stroke={active2 ? '#3B6FF5' : '#64748B'}
                      strokeWidth={0.9}
                      strokeLinejoin="round"
                    />
                  ))}
                  <circle
                    cx={geo.m2Base.lowerTrackB.branchDot.x}
                    cy={geo.m2Base.lowerTrackB.branchDot.y}
                    r={1.8}
                    fill="#3B6FF5"
                  />
                </g>

                <path
                  d={geo.m2Upper.shadowOnTray}
                  fill="#1E4AF0"
                  fillOpacity={active2 ? 0.12 : 0.08}
                  pointerEvents="none"
                />

                <motion.g
                  initial={false}
                  animate={{ y: active2 ? -5 : hover2 ? -2 : 0 }}
                  transition={{ type: 'spring', stiffness: 280, damping: 24 }}
                >
                  <path
                    d={geo.m2Upper.skirt.frontLeftFace}
                    fill="#B8D5FF"
                    fillOpacity={active2 ? 0.92 : 0.78}
                  />
                  <path
                    d={geo.m2Upper.skirt.frontRightFace}
                    fill="#D4E6FF"
                    fillOpacity={active2 ? 0.92 : 0.78}
                  />
                  <path
                    d={geo.m2Upper.skirt.outerRim}
                    fill="none"
                    stroke={active2 ? '#2052E8' : '#3B6FF5'}
                    strokeWidth={active2 ? 1.2 : 1}
                    strokeLinejoin="round"
                  />
                  {geo.m2Upper.lipPorts.map((lp, idx) => (
                    <line
                      key={`lip-${idx}`}
                      x1={lp.a.x}
                      y1={lp.a.y}
                      x2={lp.b.x}
                      y2={lp.b.y}
                      stroke={active2 ? '#1E4AF0' : '#3B6FF5'}
                      strokeWidth={1.6}
                      strokeLinecap="round"
                    />
                  ))}
                  <path
                    d={geo.m2Upper.top}
                    fill="#DCEBFF"
                    fillOpacity={active2 ? 0.92 : 0.8}
                    stroke={active2 ? '#2052E8' : '#3B6FF5'}
                    strokeWidth={active2 ? 1.3 : 1.05}
                    strokeLinejoin="round"
                  />
                  <g pointerEvents="none">
                    <line
                      x1={geo.m2Upper.lineStart.x}
                      y1={geo.m2Upper.lineStart.y}
                      x2={geo.m2Upper.lineEnd.x}
                      y2={geo.m2Upper.lineEnd.y}
                      stroke={active2 ? '#2052E8' : '#3B6FF5'}
                      strokeWidth={1.05}
                    />
                    {geo.m2Upper.nodes.map((nodePath, idx) => (
                      <path
                        key={`un-${idx}`}
                        d={nodePath}
                        fill="#FFFFFF"
                        fillOpacity={0.94}
                        stroke={active2 ? '#2052E8' : '#3B6FF5'}
                        strokeWidth={1}
                        strokeLinejoin="round"
                      />
                    ))}
                    {geo.m2Upper.ports.map((pt, idx) => (
                      <circle
                        key={`up-${idx}`}
                        cx={pt.x}
                        cy={pt.y}
                        r={1.8}
                        fill={active2 ? '#2052E8' : '#3B6FF5'}
                      />
                    ))}
                  </g>
                </motion.g>
              </motion.g>
            </g>

            {/* CONNECTOR 02 -> 03 */}
            <g pointerEvents="none" aria-hidden="true">
              <line
                x1={geo.conn23.start.x}
                y1={geo.conn23.start.y}
                x2={geo.conn23.end.x}
                y2={geo.conn23.end.y}
                stroke="#3B6FF5"
                strokeOpacity={0.3}
                strokeWidth={1}
              />
              <motion.line
                x1={geo.conn23.start.x}
                y1={geo.conn23.start.y}
                x2={geo.conn23.end.x}
                y2={geo.conn23.end.y}
                stroke="#3B6FF5"
                strokeWidth={1.25}
                strokeDasharray="5 9"
                strokeLinecap="round"
                initial={{ strokeDashoffset: 28 }}
                animate={{ strokeDashoffset: 0 }}
                transition={{ duration: 1.6, repeat: Infinity, ease: 'linear' }}
              />
              <circle
                cx={geo.conn23.end.x}
                cy={geo.conn23.end.y}
                r={2.4}
                fill="#3B6FF5"
              />
            </g>

            {/* MODULE 03 — LINK NA BIO & SITE */}
            <g>
              <motion.path
                d={geo.m3.shadow}
                initial={false}
                animate={{
                  opacity: active3 ? 0.22 : hover3 ? 0.16 : 0.11,
                  scale: active3 ? 1.02 : 1,
                }}
                transition={{ type: 'spring', stiffness: 300, damping: 25 }}
                fill="#1E3A8A"
                filter={`url(#medusa-shadow-${uid})`}
                pointerEvents="none"
              />

              <g
                onClick={() => selectByNumber('03')}
                onMouseEnter={() => hoverByNumber('03', true)}
                onMouseLeave={() => hoverByNumber('03', false)}
                className="cursor-pointer"
              >
                <line
                  x1={geo.m3.calloutStart.x}
                  y1={geo.m3.calloutStart.y}
                  x2={geo.m3.calloutEnd.x}
                  y2={geo.m3.calloutEnd.y}
                  stroke={active3 ? '#2052E8' : '#3B6FF5'}
                  strokeWidth={active3 ? 1.25 : 0.95}
                />
                <circle
                  cx={geo.m3.calloutStart.x}
                  cy={geo.m3.calloutStart.y}
                  r={2.2}
                  fill={active3 ? '#2052E8' : '#3B6FF5'}
                />
                <text
                  x={geo.m3.calloutEnd.x + 8}
                  y={geo.m3.calloutEnd.y + 1}
                  fill={active3 ? '#1437A6' : '#0F172A'}
                  fontSize="11.5"
                  fontWeight={600}
                  letterSpacing="-0.01em"
                  className="font-sans"
                  style={CALLOUT_HALO_STYLE}
                >
                  {PHASE_VISUAL_META['03'].calloutTitle}
                </text>
                <text
                  x={geo.m3.calloutEnd.x + 8}
                  y={geo.m3.calloutEnd.y + 15}
                  fill={active3 ? '#2052E8' : '#475569'}
                  fontSize="9.8"
                  fontWeight={500}
                  className="font-sans"
                  style={CALLOUT_HALO_STYLE}
                >
                  {PHASE_VISUAL_META['03'].shortObjective}
                </text>
                <text
                  x={geo.m3.calloutEnd.x + 8}
                  y={geo.m3.calloutEnd.y + 28}
                  fill="#2052E8"
                  fontSize="9.2"
                  fontWeight={600}
                  className="font-mono"
                  style={CALLOUT_HALO_STYLE}
                >
                  {formatNumber(stats.bioClicks)} cliques ·{' '}
                  {formatPercent(stats.ctr)} CTR
                </text>
              </g>

              <motion.g
                initial={false}
                animate={{ y: active3 ? -8 : hover3 ? -3 : 0 }}
                transition={{ type: 'spring', stiffness: 310, damping: 24 }}
                onClick={() => selectByNumber('03')}
                onMouseEnter={() => hoverByNumber('03', true)}
                onMouseLeave={() => hoverByNumber('03', false)}
                onKeyDown={(e) => handleModuleKeyDown(e, '03')}
                role="button"
                tabIndex={0}
                aria-label={`${PHASE_VISUAL_META['03'].calloutTitle} — ${PHASE_VISUAL_META['03'].objective}`}
                aria-pressed={active3}
                className="cursor-pointer outline-none"
              >
                <path
                  d={geo.m3.socketFrontWall}
                  fill={
                    active3
                      ? `url(#wall-blue-l-${uid})`
                      : `url(#wall-idle-l-${uid})`
                  }
                  stroke={strokeFor(active3, hover3)}
                  strokeWidth={active3 ? 1.15 : 0.95}
                  strokeLinejoin="round"
                />
                <path
                  d={geo.m3.skirt.frontLeftFace}
                  fill={
                    active3
                      ? `url(#wall-blue-l-${uid})`
                      : `url(#wall-idle-l-${uid})`
                  }
                />
                <path
                  d={geo.m3.skirt.frontRightFace}
                  fill={
                    active3
                      ? `url(#wall-blue-r-${uid})`
                      : `url(#wall-idle-r-${uid})`
                  }
                />
                <path
                  d={geo.m3.skirt.outerRim}
                  fill="none"
                  stroke={strokeFor(active3, hover3)}
                  strokeWidth={active3 ? 1.25 : 1}
                  strokeLinejoin="round"
                />
                <path
                  d={geo.m3.top}
                  fill={
                    active3
                      ? `url(#plate-blue-${uid})`
                      : `url(#plate-white-${uid})`
                  }
                  stroke={strokeFor(active3, hover3)}
                  strokeWidth={active3 ? 1.3 : 1}
                  strokeLinejoin="round"
                />
                <g pointerEvents="none">
                  <line
                    x1={geo.m3.bridgeLineStart.x}
                    y1={geo.m3.bridgeLineStart.y}
                    x2={geo.m3.bridgeLineEnd.x}
                    y2={geo.m3.bridgeLineEnd.y}
                    stroke={active3 ? '#2052E8' : '#3B6FF5'}
                    strokeWidth={1.05}
                  />
                  <path
                    d={geo.m3.bridgeNode}
                    fill={active3 ? '#FFFFFF' : '#EFF6FF'}
                    stroke={active3 ? '#2052E8' : '#3B6FF5'}
                    strokeWidth={1}
                    strokeLinejoin="round"
                  />
                  <circle
                    cx={geo.m3.bridgeDotL.x}
                    cy={geo.m3.bridgeDotL.y}
                    r={1.8}
                    fill={active3 ? '#2052E8' : '#3B6FF5'}
                  />
                  <circle
                    cx={geo.m3.bridgeDotR.x}
                    cy={geo.m3.bridgeDotR.y}
                    r={1.8}
                    fill={active3 ? '#2052E8' : '#3B6FF5'}
                  />
                </g>
              </motion.g>
            </g>

            {/* CONNECTOR 03 -> 04 */}
            <g pointerEvents="none" aria-hidden="true">
              <line
                x1={geo.conn34.start.x}
                y1={geo.conn34.start.y}
                x2={geo.conn34.end.x}
                y2={geo.conn34.end.y}
                stroke="#3B6FF5"
                strokeOpacity={0.3}
                strokeWidth={1}
              />
              <motion.line
                x1={geo.conn34.start.x}
                y1={geo.conn34.start.y}
                x2={geo.conn34.end.x}
                y2={geo.conn34.end.y}
                stroke="#3B6FF5"
                strokeWidth={1.25}
                strokeDasharray="5 9"
                strokeLinecap="round"
                initial={{ strokeDashoffset: 28 }}
                animate={{ strokeDashoffset: 0 }}
                transition={{ duration: 1.6, repeat: Infinity, ease: 'linear' }}
              />
              <circle
                cx={geo.conn34.start.x}
                cy={geo.conn34.start.y}
                r={2.4}
                fill="#3B6FF5"
              />
            </g>

            {/* MODULE 04 — CHECKOUT WHOP with Real Whop Badge */}
            <g>
              <motion.path
                d={geo.m4.shadow}
                initial={false}
                animate={{
                  opacity: active4 ? 0.24 : hover4 ? 0.18 : 0.12,
                  scale: active4 ? 1.02 : 1,
                }}
                transition={{ type: 'spring', stiffness: 300, damping: 25 }}
                fill="#1E3A8A"
                filter={`url(#medusa-shadow-${uid})`}
                pointerEvents="none"
              />

              <g
                onClick={() => selectByNumber('04')}
                onMouseEnter={() => hoverByNumber('04', true)}
                onMouseLeave={() => hoverByNumber('04', false)}
                className="cursor-pointer"
              >
                <line
                  x1={geo.m4.calloutStart.x}
                  y1={geo.m4.calloutStart.y}
                  x2={geo.m4.calloutEnd.x}
                  y2={geo.m4.calloutEnd.y}
                  stroke={active4 ? '#2052E8' : '#64748B'}
                  strokeWidth={active4 ? 1.25 : 0.95}
                />
                <circle
                  cx={geo.m4.calloutStart.x}
                  cy={geo.m4.calloutStart.y}
                  r={2.2}
                  fill={active4 ? '#2052E8' : '#64748B'}
                />
                <image
                  href="/assets/logos/whop.jpg"
                  x={geo.m4.calloutEnd.x - 166}
                  y={geo.m4.calloutEnd.y - 12}
                  width={18}
                  height={18}
                  clipPath={`url(#whop-badge-clip-${uid})`}
                  preserveAspectRatio="xMidYMid slice"
                />
                <text
                  x={geo.m4.calloutEnd.x - 10}
                  y={geo.m4.calloutEnd.y + 1}
                  textAnchor="end"
                  fill={active4 ? '#1437A6' : '#0F172A'}
                  fontSize="11.5"
                  fontWeight={600}
                  letterSpacing="-0.01em"
                  className="font-sans"
                  style={CALLOUT_HALO_STYLE}
                >
                  {PHASE_VISUAL_META['04'].calloutTitle}
                </text>
                <text
                  x={geo.m4.calloutEnd.x - 10}
                  y={geo.m4.calloutEnd.y + 15}
                  textAnchor="end"
                  fill={active4 ? '#2052E8' : '#475569'}
                  fontSize="9.8"
                  fontWeight={500}
                  className="font-sans"
                  style={CALLOUT_HALO_STYLE}
                >
                  {PHASE_VISUAL_META['04'].shortObjective}
                </text>
                <text
                  x={geo.m4.calloutEnd.x - 10}
                  y={geo.m4.calloutEnd.y + 28}
                  textAnchor="end"
                  fill="#FA4616"
                  fontSize="9.4"
                  fontWeight={600}
                  className="font-mono"
                  style={CALLOUT_HALO_STYLE}
                >
                  {formatCurrency(stats.revenue)} ·{' '}
                  {formatNumber(stats.whopSales)} vendas
                </text>
              </g>

              <motion.g
                initial={false}
                animate={{ y: active4 ? -8 : hover4 ? -3 : 0 }}
                transition={{ type: 'spring', stiffness: 310, damping: 24 }}
                onClick={() => selectByNumber('04')}
                onMouseEnter={() => hoverByNumber('04', true)}
                onMouseLeave={() => hoverByNumber('04', false)}
                onKeyDown={(e) => handleModuleKeyDown(e, '04')}
                role="button"
                tabIndex={0}
                aria-label={`${PHASE_VISUAL_META['04'].calloutTitle} — ${PHASE_VISUAL_META['04'].objective}`}
                aria-pressed={active4}
                className="cursor-pointer outline-none"
              >
                <path d={geo.m4.baseSkirt.frontLeftFace} fill="#E2E8F0" />
                <path d={geo.m4.baseSkirt.frontRightFace} fill="#EEF2F6" />
                <path
                  d={geo.m4.baseSkirt.outerRim}
                  fill="none"
                  stroke={active4 ? '#3B6FF5' : '#94A3B8'}
                  strokeWidth={0.95}
                  strokeLinejoin="round"
                />
                <path
                  d={geo.m4.upperSkirt.frontLeftFace}
                  fill={active4 ? '#8FB8FF' : `url(#wall-idle-l-${uid})`}
                />
                <path
                  d={geo.m4.upperSkirt.frontRightFace}
                  fill={active4 ? '#B6D3FF' : `url(#wall-idle-r-${uid})`}
                />
                <path
                  d={geo.m4.upperSkirt.outerRim}
                  fill="none"
                  stroke={strokeFor(active4, hover4)}
                  strokeWidth={active4 ? 1.25 : 1}
                  strokeLinejoin="round"
                />
                <path
                  d={geo.m4.top}
                  fill={
                    active4
                      ? `url(#plate-blue-${uid})`
                      : `url(#plate-white-${uid})`
                  }
                  stroke={strokeFor(active4, hover4)}
                  strokeWidth={active4 ? 1.3 : 1}
                  strokeLinejoin="round"
                />
                {geo.m4.pins.map((pin, idx) => (
                  <ellipse
                    key={`m4-pin-${idx}`}
                    cx={pin.x}
                    cy={pin.y}
                    rx={2.1}
                    ry={1.3}
                    fill={active4 ? '#3B6FF5' : '#94A3B8'}
                    pointerEvents="none"
                  />
                ))}
                <g transform={geo.m4.cloudMatrix} pointerEvents="none">
                  <path
                    d="M -17 11 L 15 11 C 21.5 11 25 6.8 25 1.8 C 25 -2.8 21.6 -6.4 17 -6.8 C 15.6 -14.2 9.2 -19 1.6 -19 C -5.8 -19 -11.9 -13.8 -13.4 -6.8 C -19.2 -6.2 -23.5 -1.6 -23.5 3.6 C -23.5 8.1 -20.5 11 -17 11 Z"
                    fill={
                      active4
                        ? 'rgba(32, 82, 232, 0.14)'
                        : 'rgba(59, 111, 245, 0.07)'
                    }
                    stroke={active4 ? '#2052E8' : '#64748B'}
                    strokeWidth={1.25}
                    strokeLinejoin="round"
                  />
                </g>
                <text
                  transform={geo.m4.textMatrix}
                  textAnchor="middle"
                  fill={active4 ? '#1E4AF0' : '#475569'}
                  fontSize="8.4"
                  fontWeight={600}
                  letterSpacing="0.08em"
                  className="font-mono select-none"
                  pointerEvents="none"
                >
                  {whopGoalIsoText}
                </text>
              </motion.g>
            </g>
          </svg>
      </div>

      {/* Minimal Bottom Summary Strip: Active Asset + Objective + Next Step */}
      {selectedPhase && selectedMeta && (
        <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-900/[0.06] bg-white/60 px-4 py-2.5 [@media(max-height:780px)]:px-3.5 [@media(max-height:780px)]:py-2">
          <motion.div
            key={`${brand.id}-${selectedPhase.id}-summary`}
            initial={{ opacity: 0, y: 2 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="flex min-w-0 items-center gap-2.5"
          >
            <span
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border-[1.25px] px-2.5 py-[3.5px] text-[11px] font-medium leading-none tracking-[-0.01em] whitespace-nowrap select-none"
              style={{
                borderColor: `${DUOTONE_PALETTE[selectedMeta.tone].border}CC`,
                backgroundColor: DUOTONE_PALETTE[selectedMeta.tone].bg,
                color: DUOTONE_PALETTE[selectedMeta.tone].text,
                boxShadow: `0 1px 2px ${DUOTONE_PALETTE[selectedMeta.tone].border}14`,
              }}
            >
              {selectedPhase.number === '02' ? (
                <InstagramLogo size={12} />
              ) : selectedPhase.number === '04' ? (
                <WhopLogo variant="badge" size={12} />
              ) : (
                <DuotoneIcon
                  name={selectedMeta.icon}
                  tone={selectedMeta.tone}
                  size={13}
                />
              )}
              <span>{selectedMeta.code}</span>
            </span>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="truncate text-[12.5px] font-semibold tracking-[-0.015em] text-[#141519]">
                  {selectedMeta.assetName}
                </p>
                <span className="hidden truncate font-mono text-[10.5px] tabular-nums text-slate-400 sm:inline">
                  · {selectedSubline}
                </span>
              </div>
              <p className="truncate text-[11px] text-slate-500">
                Objetivo: {selectedMeta.objective}
              </p>
            </div>
          </motion.div>

          <button
            type="button"
            onClick={handleNextPhase}
            title={nextPhaseLabel}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-900/[0.08] bg-white/90 px-3 py-1.5 text-[11.5px] font-semibold text-slate-800 shadow-[0_2px_8px_rgba(14,32,96,0.06)] transition-all hover:border-[#2052E8]/30 hover:bg-[#EEF4FF] hover:text-[#1437A6] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2052E8]/40"
          >
            <span className="hidden sm:inline">{nextPhaseLabel}</span>
            <ArrowRight className="h-3.5 w-3.5 stroke-[2.2]" />
          </button>
        </footer>
      )}
    </section>
  );
}

export default IsometricPhaseStack;
