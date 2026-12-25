import type { Edge, Node, Viewport } from '@xyflow/react';
import type {
  AccentTone,
  BrandProject,
  BrandStatus,
  BranchCategory,
  BranchNodeData,
  DataMode,
  NodePosition,
} from '@/lib/types';
import {
  formatCompact,
  formatCurrency,
  formatNumber,
  formatPercent,
  getBrandStats,
} from '@/lib/utils';

/**
 * Self-contained ultra-fine risograph grain SVG data URI.
 * Used on the active hub square, placeholder swatch, and 3px goal progress bars.
 */
export const RISO_GRAIN_SVG_URI =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23n)' opacity='0.32'/%3E%3C/svg%3E\")";

export interface CloudTonePalette {
  coreHex: string;
  squareGradient: string;
  mistRgba: string;
  outerRgba: string;
  puffBg: string;
  glowRgba: string;
  shadowRgba: string;
  placeholderGradient: string;
}

/**
 * Tactile fine-grain cloud & risograph palettes aligned with Mockup v3 Screen 1.
 */
export const CLOUD_TONE_PALETTES: Record<AccentTone, CloudTonePalette> = {
  coral: {
    coreHex: '#ea5846',
    squareGradient:
      'linear-gradient(145deg, #f36d5b 0%, #ea5846 58%, #da4634 100%)',
    mistRgba: 'rgba(234, 88, 70, 0.34)',
    outerRgba: 'rgba(234, 88, 70, 0.11)',
    puffBg:
      'radial-gradient(circle, rgba(234, 88, 70, 0.24) 0%, rgba(234, 88, 70, 0.10) 54%, rgba(255, 255, 255, 0) 76%)',
    glowRgba: 'rgba(234, 88, 70, 0.45)',
    shadowRgba: 'rgba(234, 88, 70, 0.28)',
    placeholderGradient:
      'radial-gradient(circle at 28% 30%, rgba(234, 88, 70, 0.20) 0%, rgba(201, 223, 251, 0.55) 54%, rgba(238, 245, 253, 0.96) 100%)',
  },
  cobalt: {
    coreHex: '#2563eb',
    squareGradient:
      'linear-gradient(145deg, #4b83f7 0%, #2563eb 58%, #1a4fd1 100%)',
    mistRgba: 'rgba(37, 99, 235, 0.32)',
    outerRgba: 'rgba(37, 99, 235, 0.10)',
    puffBg:
      'radial-gradient(circle, rgba(37, 99, 235, 0.24) 0%, rgba(37, 99, 235, 0.09) 54%, rgba(255, 255, 255, 0) 76%)',
    glowRgba: 'rgba(37, 99, 235, 0.42)',
    shadowRgba: 'rgba(37, 99, 235, 0.26)',
    placeholderGradient:
      'radial-gradient(circle at 28% 30%, rgba(37, 99, 235, 0.18) 0%, rgba(201, 223, 251, 0.60) 56%, rgba(238, 245, 253, 0.96) 100%)',
  },
  gold: {
    coreHex: '#facc15',
    squareGradient:
      'linear-gradient(145deg, #fde047 0%, #f5be26 58%, #e5a316 100%)',
    mistRgba: 'rgba(250, 204, 21, 0.44)',
    outerRgba: 'rgba(250, 204, 21, 0.14)',
    puffBg:
      'radial-gradient(circle, rgba(250, 204, 21, 0.34) 0%, rgba(250, 204, 21, 0.12) 56%, rgba(255, 255, 255, 0) 78%)',
    glowRgba: 'rgba(245, 190, 38, 0.50)',
    shadowRgba: 'rgba(234, 179, 8, 0.28)',
    placeholderGradient:
      'radial-gradient(circle at 28% 30%, rgba(250, 204, 21, 0.24) 0%, rgba(208, 227, 252, 0.55) 56%, rgba(238, 245, 253, 0.96) 100%)',
  },
  rose: {
    coreHex: '#ec4899',
    squareGradient:
      'linear-gradient(145deg, #f472b6 0%, #ec4899 58%, #d63384 100%)',
    mistRgba: 'rgba(236, 72, 153, 0.34)',
    outerRgba: 'rgba(236, 72, 153, 0.11)',
    puffBg:
      'radial-gradient(circle, rgba(236, 72, 153, 0.24) 0%, rgba(236, 72, 153, 0.10) 54%, rgba(255, 255, 255, 0) 76%)',
    glowRgba: 'rgba(236, 72, 153, 0.44)',
    shadowRgba: 'rgba(236, 72, 153, 0.26)',
    placeholderGradient:
      'radial-gradient(circle at 28% 30%, rgba(236, 72, 153, 0.19) 0%, rgba(201, 223, 251, 0.56) 56%, rgba(238, 245, 253, 0.96) 100%)',
  },
};

export interface BrandHubNodeData extends Record<string, unknown> {
  brandId: string;
  name: string;
  niche: string;
  status: BrandStatus;
  tone: AccentTone;
  isActive: boolean;
  branchCount: number;
}

export interface BranchCloudNodeData extends Record<string, unknown> {
  brandId: string;
  branchId: string;
  label: string;
  code: string;
  category: BranchCategory;
  tone: AccentTone;
  metricHint?: string;
  isActiveBrand: boolean;
  phaseId: string;
}

export interface AddBrandNodeData extends Record<string, unknown> {
  label: string;
  onCreate: () => void;
}

export type BrandHubFlowNode = Node<BrandHubNodeData, 'brandHub'>;
export type BranchFlowNode = Node<BranchCloudNodeData, 'branchNode'>;
export type AddBrandFlowNode = Node<AddBrandNodeData, 'addBrand'>;
export type SkyGraphNode =
  | BrandHubFlowNode
  | BranchFlowNode
  | AddBrandFlowNode;

export function getHubNodeId(brandId: string): string {
  return `hub:${brandId}`;
}

export function getBranchNodeId(brandId: string, branchId: string): string {
  return `branch:${brandId}:${branchId}`;
}

export const ADD_BRAND_NODE_ID = 'action:add-brand';

/**
 * Returns a dataMode-aware metric hint for orbital branch nodes so switching
 * between 'live' ($0 / Whop API) and 'preview' stays consistent everywhere.
 */
export function getDynamicBranchHint(
  brand: BrandProject,
  branch: BranchNodeData,
  dataMode: DataMode,
): string | undefined {
  const stats = getBrandStats(brand, dataMode);

  if (branch.category === 'videos') {
    const videosLabel = stats.videosPosted === 1 ? 'vídeo' : 'vídeos';
    return `${formatNumber(stats.videosPosted)} ${videosLabel} · ${formatCompact(stats.views)} views`;
  }

  if (branch.category === 'bio') {
    const clicksLabel = stats.bioClicks === 1 ? 'clique' : 'cliques';
    return `${formatNumber(stats.bioClicks)} ${clicksLabel} · ${formatPercent(stats.ctr)} CTR`;
  }

  if (branch.category === 'whop') {
    const salesLabel = stats.whopSales === 1 ? 'venda' : 'vendas';
    return `${formatNumber(stats.whopSales)} ${salesLabel} · ${formatCurrency(stats.revenue)}`;
  }

  return branch.metricHint;
}

/**
 * Linearly interpolates a distant sub-dot toward its brand hub so inactive
 * constellations read as compact, whisper-quiet distant star clusters.
 */
function interpolatePosition(
  from: NodePosition,
  to: NodePosition,
  factor: number,
): NodePosition {
  return {
    x: Math.round(from.x + (to.x - from.x) * factor),
    y: Math.round(from.y + (to.y - from.y) * factor),
  };
}

/**
 * Places the minimal `+ Nova marca` trigger in the open upper-right sky
 * relative to the active brand constellation, avoiding collisions with hubs.
 */
export function computeAddBrandPosition(
  brands: BrandProject[],
  activeBrand: BrandProject | undefined,
): NodePosition {
  const origin = activeBrand?.hubPosition ?? { x: 460, y: 340 };
  const candidate: NodePosition = {
    x: Math.round(origin.x + 295),
    y: Math.round(origin.y - 185),
  };

  const hasCollision = brands.some((brand) => {
    const dx = brand.hubPosition.x - candidate.x;
    const dy = brand.hubPosition.y - candidate.y;
    return Math.hypot(dx, dy) < 160;
  });

  if (!hasCollision) {
    return candidate;
  }

  return {
    x: Math.round(origin.x + 330),
    y: Math.round(origin.y - 250),
  };
}

export interface BuildConstellationParams {
  brands: BrandProject[];
  activeBrandId: string;
  dataMode: DataMode;
  onOpenCreateBrand: () => void;
}

/**
 * Transforms BrandProject[] into React Flow v13 nodes & hairline straight edges.
 */
export function buildConstellationGraph({
  brands,
  activeBrandId,
  dataMode,
  onOpenCreateBrand,
}: BuildConstellationParams): { nodes: SkyGraphNode[]; edges: Edge[] } {
  const nodes: SkyGraphNode[] = [];
  const edges: Edge[] = [];

  const activeBrand =
    brands.find((b) => b.id === activeBrandId) ?? brands[0];

  for (const brand of brands) {
    const isActive = brand.id === activeBrand?.id;
    const hubId = getHubNodeId(brand.id);

    nodes.push({
      id: hubId,
      type: 'brandHub',
      position: { x: brand.hubPosition.x, y: brand.hubPosition.y },
      draggable: true,
      selectable: true,
      zIndex: isActive ? 30 : 12,
      data: {
        brandId: brand.id,
        name: brand.name,
        niche: brand.niche,
        status: brand.status,
        tone: brand.tone,
        isActive,
        branchCount: brand.branches.length,
      },
    });

    // Active brand renders all branches at their real persisted coordinates.
    // Inactive brands render as quiet 3-ray distant constellations.
    const visibleBranches = isActive
      ? brand.branches
      : brand.branches.slice(0, 3);

    for (const branch of visibleBranches) {
      const branchNodeId = getBranchNodeId(brand.id, branch.id);
      const position = isActive
        ? { x: branch.position.x, y: branch.position.y }
        : interpolatePosition(brand.hubPosition, branch.position, 0.68);

      nodes.push({
        id: branchNodeId,
        type: 'branchNode',
        position,
        draggable: isActive,
        selectable: true,
        zIndex: isActive ? 22 : 8,
        data: {
          brandId: brand.id,
          branchId: branch.id,
          label: branch.label,
          code: branch.code,
          category: branch.category,
          tone: branch.tone,
          metricHint: isActive
            ? getDynamicBranchHint(brand, branch, dataMode)
            : undefined,
          isActiveBrand: isActive,
          phaseId: branch.phaseId,
        },
      });

      edges.push({
        id: `edge:${brand.id}:${branch.id}`,
        source: hubId,
        target: branchNodeId,
        type: 'straight',
        selectable: false,
        focusable: false,
        zIndex: isActive ? 4 : 1,
        style: {
          stroke: isActive
            ? 'rgba(15, 23, 42, 0.16)'
            : 'rgba(15, 23, 42, 0.08)',
          strokeWidth: 0.85,
        },
      });
    }
  }

  // Minimal floating `+ Nova marca` trigger node in upper-right open sky
  const addPos = computeAddBrandPosition(brands, activeBrand);
  nodes.push({
    id: ADD_BRAND_NODE_ID,
    type: 'addBrand',
    position: addPos,
    draggable: false,
    selectable: false,
    zIndex: 18,
    data: {
      label: '+ Nova marca',
      onCreate: onOpenCreateBrand,
    },
  });

  return { nodes, edges };
}

export interface ComputeFocusViewportParams {
  brands: BrandProject[];
  activeBrandId: string;
  containerWidth: number;
  containerHeight: number;
  includeNearbyConstellations?: boolean;
}

/**
 * Computes a serene, balanced React Flow viewport framing the active constellation
 * in the open sky area to the left of the floating BrandPreviewCard (316px).
 */
export function computeFocusViewport({
  brands,
  activeBrandId,
  containerWidth,
  containerHeight,
  includeNearbyConstellations = false,
}: ComputeFocusViewportParams): Viewport {
  const safeW = Math.max(containerWidth, 640);
  const safeH = Math.max(containerHeight, 480);

  // Reserve room for the floating BrandPreviewCard on desktop viewports
  const rightCardReserve = safeW >= 1024 ? 352 : 0;
  const usableW = Math.max(safeW - rightCardReserve, 380);
  const padX = safeW >= 1024 ? 76 : 44;
  const padY = 64;

  const activeBrand =
    brands.find((b) => b.id === activeBrandId) ?? brands[0];

  if (!activeBrand) {
    return { x: 0, y: 0, zoom: 1 };
  }

  const points: NodePosition[] = [
    activeBrand.hubPosition,
    ...activeBrand.branches.map((b) => b.position),
    computeAddBrandPosition(brands, activeBrand),
  ];

  // On initial load / reset, gently include close distant constellations (e.g. Brand 02 & Brand 03)
  // so the opening framing mirrors Mockup v3 Screen 1.
  if (includeNearbyConstellations) {
    for (const other of brands) {
      if (other.id === activeBrand.id) continue;
      const dist = Math.hypot(
        other.hubPosition.x - activeBrand.hubPosition.x,
        other.hubPosition.y - activeBrand.hubPosition.y,
      );
      if (dist <= 780) {
        points.push(other.hubPosition);
        for (const br of other.branches.slice(0, 3)) {
          points.push(interpolatePosition(other.hubPosition, br.position, 0.68));
        }
      }
    }
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const pt of points) {
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }

  // Account for unboxed text widths & heights hanging around nodes
  const boundsW = Math.max(maxX - minX + 150, 380);
  const boundsH = Math.max(maxY - minY + 130, 340);

  const zoomX = (usableW - padX * 2) / boundsW;
  const zoomY = (safeH - padY * 2) / boundsH;
  const rawZoom = Math.min(zoomX, zoomY);
  const zoom = Math.min(1.04, Math.max(0.55, Math.round(rawZoom * 100) / 100));

  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;

  // Place constellation center in the middle of the usable open sky canvas
  const targetScreenX = usableW / 2 + (safeW >= 1024 ? 12 : 0);
  const targetScreenY = safeH / 2;

  return {
    x: Math.round(targetScreenX - centerX * zoom),
    y: Math.round(targetScreenY - centerY * zoom),
    zoom,
  };
}
