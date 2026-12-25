'use client';

import * as React from 'react';
import {
  forceCenter,
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type Simulation,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from 'd3-force';
import {
  ART_TOKENS,
  ORB_ASSETS,
  type OrbAssetKey,
} from '@/lib/art-system';
import type {
  GraphPhysicsConfig,
  ObsidianGraphData,
  ObsidianGraphNode,
  ObsidianLinkKind,
  ObsidianNodeGroup,
} from '@/lib/types';

export interface ObsidianCanvasGraphHandle {
  zoomIn: () => void;
  zoomOut: () => void;
  fitToView: (brandId?: string) => void;
  resetZoom: () => void;
}

export interface ObsidianCanvasGraphProps {
  graphData: ObsidianGraphData;
  activeBrandId: string;
  selectedNodeId: string | null;
  physics: GraphPhysicsConfig;
  searchQuery: string;
  visibleGroups: Record<ObsidianNodeGroup, boolean>;
  onSelectNode: (node: ObsidianGraphNode | null) => void;
  onDoubleClickNode: (node: ObsidianGraphNode) => void;
  onHoverNode?: (node: ObsidianGraphNode | null) => void;
  onViewportChange?: (vp: { x: number; y: number; zoom: number }) => void;
  onZoomChange?: (zoom: number) => void;
  className?: string;
}

interface SimNode extends SimulationNodeDatum {
  id: string;
  data: ObsidianGraphNode;
  degree: number;
}

interface SimLink extends SimulationLinkDatum<SimNode> {
  source: string | SimNode;
  target: string | SimNode;
  kind: ObsidianLinkKind;
}

interface CameraState {
  x: number; // screen offset X of world (0,0)
  y: number; // screen offset Y of world (0,0)
  zoom: number;
}

interface CameraAnimation {
  from: CameraState;
  to: CameraState;
  startTime: number;
  duration: number;
}

interface LabelBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

const MIN_ZOOM = 0.35;
const MAX_ZOOM = 2.6;

// Sky Stipple v6 Obsidian palette: real Nano Banana 3 circular stipple orbs
// with a calm minimalist lavender cluster, 4 curated milestone orb accents,
// and slate stipple orbs for secondary brand constellations.
const COBALT_ACCENT = '#2052E8';
const INK_DARK = '#141519';

function isSafeExternalUrl(url: string | undefined): url is string {
  return typeof url === 'string' && /^https?:\/\//i.test(url.trim());
}

function formatNodeUrlHint(rawUrl: string): string {
  const cleaned = rawUrl
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/\/+$/, '');
  return cleaned.length > 30 ? `${cleaned.slice(0, 27)}…` : cleaned;
}

const ORB_KEYS = Object.keys(ORB_ASSETS) as OrbAssetKey[];

const MILESTONE_ORB_KEYS: Record<string, OrbAssetKey> = {
  'aw-product': 'sunlit', // Product — Gold-Rose stipple orb (Ref 4)
  'aw-videos': 'solar', // Videos — Solar Orange stipple orb (Ref 3)
  'aw-bio': 'cobalt', // Bio Link — Cobalt stipple orb (Ref 2)
  'aw-whop': 'coral', // Whop Store — Coral Spark stipple orb
  'aw-leaf-goal-100k': 'coral', // Goal $100K — Coral Spark stipple orb
};

const ORB_FALLBACK_COLORS: Record<OrbAssetKey, string> = {
  sunlit: ART_TOKENS.colors.sunlitGold,
  solar: ART_TOKENS.colors.solarOrange,
  cobalt: ART_TOKENS.colors.cobalt,
  lavender: ART_TOKENS.colors.lavender,
  coral: ART_TOKENS.colors.coral,
  slate: ART_TOKENS.colors.slate,
};

const ORB_GLOW_RGBA: Record<OrbAssetKey, string> = {
  sunlit: 'rgba(255, 214, 92, 0.52)',
  solar: 'rgba(255, 138, 30, 0.50)',
  cobalt: 'rgba(59, 111, 245, 0.52)',
  lavender: 'rgba(220, 228, 255, 0.52)',
  coral: 'rgba(240, 82, 70, 0.50)',
  slate: 'rgba(186, 198, 224, 0.42)',
};

const GROUP_SECTOR_HINTS: Record<ObsidianNodeGroup, { x: number; y: number }> = {
  brand: { x: -115, y: -118 },
  product: { x: 64, y: -152 },
  skills: { x: -195, y: -12 },
  ideas: { x: -148, y: 138 },
  videos: { x: 162, y: -48 },
  refs: { x: 248, y: -115 },
  bio: { x: 184, y: 108 },
  whop: { x: 46, y: 188 },
  'other-brand': { x: -380, y: 0 },
};

const SECONDARY_BRAND_POCKETS: Array<{ x: number; y: number }> = [
  { x: -395, y: -185 },
  { x: -385, y: 205 },
  { x: -24, y: -355 },
  { x: -24, y: 365 },
  { x: 430, y: -230 },
  { x: 430, y: 240 },
];

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function getNodeBaseRadius(node: ObsidianGraphNode, degree: number): number {
  const safeDeg = Math.max(1, degree);
  if (node.kind === 'hub') {
    return 28;
  }
  if (node.kind === 'brand-mini') {
    return 14 + Math.min(3.5, Math.sqrt(safeDeg) * 1.15);
  }
  if (node.kind === 'branch') {
    const isMilestone = Boolean(MILESTONE_ORB_KEYS[node.id]);
    const base = isMilestone ? 8.2 : 7.4;
    return base + Math.min(5.8, Math.sqrt(safeDeg) * 1.7);
  }
  if (MILESTONE_ORB_KEYS[node.id]) {
    return 7.8 + Math.min(2.6, Math.sqrt(safeDeg) * 0.9);
  }
  return 4.8 + Math.min(3.4, Math.sqrt(safeDeg) * 1.1);
}

function getNodeOrbKey(node: ObsidianGraphNode): OrbAssetKey {
  if (node.brandId !== 'alma-west') {
    return 'slate';
  }
  return MILESTONE_ORB_KEYS[node.id] ?? 'lavender';
}

function getBrandInitials(label: string): string {
  const parts = label.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'BR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  const second = parts[1];
  if (/^\d+$/.test(second)) {
    return `${parts[0][0] ?? 'B'}${second.slice(-1)}`.toUpperCase();
  }
  return `${parts[0][0] ?? ''}${second[0] ?? ''}`.toUpperCase();
}

function matchesNodeSearch(node: ObsidianGraphNode, normalizedQuery: string): boolean {
  if (!normalizedQuery) return false;
  return (
    node.label.toLowerCase().includes(normalizedQuery) ||
    node.group.toLowerCase().includes(normalizedQuery) ||
    (node.metricHint?.toLowerCase().includes(normalizedQuery) ?? false) ||
    (node.description?.toLowerCase().includes(normalizedQuery) ?? false)
  );
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function boxesOverlap(a: LabelBox, b: LabelBox): boolean {
  const pad = 4;
  return !(
    a.x + a.w + pad < b.x ||
    b.x + b.w + pad < a.x ||
    a.y + a.h + pad < b.y ||
    b.y + b.h + pad < a.y
  );
}

export const ObsidianCanvasGraph = React.forwardRef<
  ObsidianCanvasGraphHandle,
  ObsidianCanvasGraphProps
>(function ObsidianCanvasGraph(
  {
    graphData,
    activeBrandId,
    selectedNodeId,
    physics,
    searchQuery,
    visibleGroups,
    onSelectNode,
    onDoubleClickNode,
    onHoverNode,
    onViewportChange,
    onZoomChange,
    className,
  },
  ref,
) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);

  const simulationRef = React.useRef<Simulation<SimNode, SimLink> | null>(null);
  const simNodesRef = React.useRef<SimNode[]>([]);
  const simLinksRef = React.useRef<SimLink[]>([]);
  const adjacencyRef = React.useRef<Map<string, Set<string>>>(new Map());
  const positionCacheRef = React.useRef<
    Map<string, { x: number; y: number; vx: number; vy: number }>
  >(new Map());
  const brandAnchorMapRef = React.useRef<Map<string, { x: number; y: number }>>(
    new Map(),
  );
  const topologyKeyRef = React.useRef<string>('');

  const sizeRef = React.useRef<{ width: number; height: number }>({
    width: 1200,
    height: 800,
  });
  const cameraRef = React.useRef<CameraState>({ x: 520, y: 400, zoom: 0.96 });
  const cameraAnimRef = React.useRef<CameraAnimation | null>(null);
  const hasFramedInitialRef = React.useRef<boolean>(false);
  const lastFocusedBrandRef = React.useRef<string>(activeBrandId);

  const hoveredIdRef = React.useRef<string | null>(null);
  const draggingNodeRef = React.useRef<SimNode | null>(null);
  const dragPointerIdRef = React.useRef<number | null>(null);
  const pointerDownScreenRef = React.useRef<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const dragMovedRef = React.useRef<boolean>(false);
  const isPanningRef = React.useRef<boolean>(false);
  const panStartCameraRef = React.useRef<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const lastClickRef = React.useRef<{ id: string; time: number } | null>(null);

  const imageCacheRef = React.useRef<
    Map<string, { img: HTMLImageElement; loaded: boolean }>
  >(new Map());
  const orbImagesRef = React.useRef<
    Partial<Record<OrbAssetKey, { img: HTMLImageElement; loaded: boolean }>>
  >({});

  const rafIdRef = React.useRef<number | null>(null);
  const needsDrawRef = React.useRef<boolean>(true);
  const fontFamiliesRef = React.useRef<{ sans: string; mono: string }>({
    sans: "'Switzer', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    mono: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  });
  const [cursorStyle, setCursorStyle] = React.useState<string>('grab');
  const [hoveredNodeIdState, setHoveredNodeIdState] = React.useState<
    string | null
  >(null);

  // Latest prop refs so imperative canvas loop never uses stale closures
  const physicsRef = React.useRef(physics);
  physicsRef.current = physics;

  const selectedNodeIdRef = React.useRef(selectedNodeId);
  selectedNodeIdRef.current = selectedNodeId;

  const searchQueryRef = React.useRef(searchQuery);
  searchQueryRef.current = searchQuery;

  const activeBrandIdRef = React.useRef(activeBrandId);
  activeBrandIdRef.current = activeBrandId;

  const onSelectNodeRef = React.useRef(onSelectNode);
  onSelectNodeRef.current = onSelectNode;

  const onDoubleClickNodeRef = React.useRef(onDoubleClickNode);
  onDoubleClickNodeRef.current = onDoubleClickNode;

  const onHoverNodeRef = React.useRef(onHoverNode);
  onHoverNodeRef.current = onHoverNode;

  const onViewportChangeRef = React.useRef(onViewportChange);
  onViewportChangeRef.current = onViewportChange;

  const onZoomChangeRef = React.useRef(onZoomChange);
  onZoomChangeRef.current = onZoomChange;

  const emitCameraState = React.useCallback((cam: CameraState) => {
    const { width, height } = sizeRef.current;
    onViewportChangeRef.current?.({
      x: cam.x - width / 2,
      y: cam.y - height / 2,
      zoom: cam.zoom,
    });
    onZoomChangeRef.current?.(cam.zoom);
  }, []);

  const requestDraw = React.useCallback(() => {
    needsDrawRef.current = true;
  }, []);

  // Preload all 6 Nano Banana 3 transparent circular stipple orb PNGs on mount
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    let cancelled = false;

    for (const key of ORB_KEYS) {
      if (orbImagesRef.current[key]) continue;
      const img = new Image();
      img.decoding = 'async';
      const entry = { img, loaded: false };
      orbImagesRef.current[key] = entry;

      img.onload = () => {
        if (cancelled) return;
        entry.loaded = img.naturalWidth > 0;
        requestDraw();
      };
      img.onerror = () => {
        entry.loaded = false;
      };
      img.src = ORB_ASSETS[key];

      if (img.complete && img.naturalWidth > 0) {
        entry.loaded = true;
        requestDraw();
      }
    }

    return () => {
      cancelled = true;
    };
  }, [requestDraw]);

  const getOrLoadImage = React.useCallback(
    (src: string | undefined): HTMLImageElement | null => {
      if (!src) return null;
      const existing = imageCacheRef.current.get(src);
      if (existing) {
        return existing.loaded ? existing.img : null;
      }
      if (typeof window === 'undefined') return null;
      const img = new Image();
      img.decoding = 'async';
      const entry = { img, loaded: false };
      imageCacheRef.current.set(src, entry);
      img.onload = () => {
        entry.loaded = true;
        requestDraw();
      };
      img.onerror = () => {
        entry.loaded = false;
      };
      img.src = src;
      return null;
    },
    [requestDraw],
  );

  const computeBrandFrameCamera = React.useCallback(
    (targetBrandId?: string, includeAllBrands = false): CameraState => {
      const { width, height } = sizeRef.current;
      const nodes = simNodesRef.current;
      const isDesktop = width >= 1024;
      // Dynamic right reserve adapts cleanly across 1280x720, 1366x768, and 1440x900+
      const rightReserve = isDesktop
        ? Math.min(410, Math.round(width * 0.28 + 36))
        : 24;
      const leftReserve = isDesktop ? 32 : 20;
      const topReserve = Math.min(64, Math.max(48, Math.round(height * 0.08)));
      const bottomReserve = Math.min(
        112,
        Math.max(88, Math.round(height * 0.13)),
      );

      const usableW = Math.max(300, width - leftReserve - rightReserve);
      const usableH = Math.max(260, height - topReserve - bottomReserve);
      const targetCenterX = leftReserve + usableW / 2;
      const targetCenterY = topReserve + usableH / 2;

      const focusNodes =
        includeAllBrands || !targetBrandId
          ? nodes
          : nodes.filter((n) => n.data.brandId === targetBrandId);
      const list = focusNodes.length > 0 ? focusNodes : nodes;

      if (list.length === 0) {
        return { x: targetCenterX, y: targetCenterY, zoom: 1 };
      }

      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;

      for (const n of list) {
        const nx = n.x ?? 0;
        const ny = n.y ?? 0;
        const r =
          getNodeBaseRadius(n.data, n.degree) * physicsRef.current.nodeSizeScale +
          24;
        if (nx - r < minX) minX = nx - r;
        if (nx + r > maxX) maxX = nx + r;
        if (ny - r < minY) minY = ny - r;
        if (ny + r > maxY) maxY = ny + r;
      }

      const spanW = Math.max(180, maxX - minX);
      const spanH = Math.max(180, maxY - minY);
      const fitZoom = clamp(
        Math.min(usableW / spanW, usableH / spanH) * 0.9,
        includeAllBrands ? 0.56 : 0.68,
        1.15,
      );

      const midX = (minX + maxX) / 2;
      const midY = (minY + maxY) / 2;

      return {
        x: targetCenterX - midX * fitZoom,
        y: targetCenterY - midY * fitZoom,
        zoom: fitZoom,
      };
    },
    [],
  );

  const animateCameraTo = React.useCallback(
    (target: CameraState, duration = 420) => {
      if (duration <= 0) {
        cameraAnimRef.current = null;
        cameraRef.current = target;
        emitCameraState(target);
        requestDraw();
        return;
      }
      cameraAnimRef.current = {
        from: { ...cameraRef.current },
        to: target,
        startTime: performance.now(),
        duration,
      };
      requestDraw();
    },
    [emitCameraState, requestDraw],
  );

  const zoomAtPoint = React.useCallback(
    (factor: number, screenX?: number, screenY?: number, animated = false) => {
      const { width, height } = sizeRef.current;
      const isDesktop = width >= 1024;
      const rightReserve = isDesktop
        ? Math.min(410, Math.round(width * 0.28 + 36))
        : 0;
      const pivotX = screenX ?? (isDesktop ? (width - rightReserve) / 2 : width / 2);
      const pivotY = screenY ?? (height - 76) / 2;

      const cam = cameraRef.current;
      const nextZoom = clamp(cam.zoom * factor, MIN_ZOOM, MAX_ZOOM);
      const worldX = (pivotX - cam.x) / cam.zoom;
      const worldY = (pivotY - cam.y) / cam.zoom;
      const nextCam: CameraState = {
        x: pivotX - worldX * nextZoom,
        y: pivotY - worldY * nextZoom,
        zoom: nextZoom,
      };

      if (animated) {
        animateCameraTo(nextCam, 220);
      } else {
        cameraAnimRef.current = null;
        cameraRef.current = nextCam;
        emitCameraState(nextCam);
        requestDraw();
      }
    },
    [animateCameraTo, emitCameraState, requestDraw],
  );

  React.useImperativeHandle(
    ref,
    () => ({
      zoomIn: () => zoomAtPoint(1.22, undefined, undefined, true),
      zoomOut: () => zoomAtPoint(1 / 1.22, undefined, undefined, true),
      fitToView: (brandId?: string) => {
        const target = computeBrandFrameCamera(
          brandId ?? activeBrandIdRef.current,
          !brandId,
        );
        animateCameraTo(target, 420);
      },
      resetZoom: () => {
        const target = computeBrandFrameCamera(activeBrandIdRef.current, true);
        animateCameraTo(target, 380);
      },
    }),
    [animateCameraTo, computeBrandFrameCamera, zoomAtPoint],
  );

  // Resolve Switzer & IBM Plex Mono fonts for Canvas 2D rendering
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const styles = window.getComputedStyle(document.documentElement);
    const plex = styles.getPropertyValue('--font-plex-mono').trim();
    fontFamiliesRef.current = {
      sans: "'Switzer', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
      mono: plex
        ? `${plex}, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`
        : 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    };

    if (document.fonts?.ready) {
      document.fonts.ready.then(() => {
        requestDraw();
      });
    }
    requestDraw();
  }, [requestDraw]);

  // Build / synchronize d3-force simulation whenever graphData, visibleGroups, or showOrphans changes
  React.useEffect(() => {
    const groupVisibleIds = new Set<string>();
    for (const node of graphData.nodes) {
      if (visibleGroups[node.group] !== false) {
        groupVisibleIds.add(node.id);
      }
    }

    const candidateLinks = graphData.links.filter(
      (l) => groupVisibleIds.has(l.source) && groupVisibleIds.has(l.target),
    );

    const degreeCounts = new Map<string, number>();
    for (const l of candidateLinks) {
      degreeCounts.set(l.source, (degreeCounts.get(l.source) ?? 0) + 1);
      degreeCounts.set(l.target, (degreeCounts.get(l.target) ?? 0) + 1);
    }

    const filteredNodes = graphData.nodes.filter((n) => {
      if (!groupVisibleIds.has(n.id)) return false;
      if (!physics.showOrphans) {
        const deg = degreeCounts.get(n.id) ?? 0;
        if (deg === 0 && n.kind !== 'hub') return false;
      }
      return true;
    });

    const visibleNodeIds = new Set(filteredNodes.map((n) => n.id));
    const filteredLinks = candidateLinks.filter(
      (l) => visibleNodeIds.has(l.source) && visibleNodeIds.has(l.target),
    );

    for (const n of filteredNodes) {
      if (n.logoImage) {
        getOrLoadImage(n.logoImage);
      }
    }

    const nextTopologyKey = `${filteredNodes
      .map((n) => n.id)
      .sort()
      .join(',')}|${filteredLinks
      .map((l) => `${l.source}->${l.target}:${l.kind}`)
      .sort()
      .join(',')}`;

    if (
      simulationRef.current &&
      topologyKeyRef.current === nextTopologyKey &&
      simNodesRef.current.length === filteredNodes.length
    ) {
      const nextById = new Map(filteredNodes.map((n) => [n.id, n]));
      for (const sn of simNodesRef.current) {
        const fresh = nextById.get(sn.id);
        if (fresh) {
          sn.data = fresh;
        }
      }
      requestDraw();
      return;
    }

    topologyKeyRef.current = nextTopologyKey;

    for (const sn of simNodesRef.current) {
      if (typeof sn.x === 'number' && typeof sn.y === 'number') {
        positionCacheRef.current.set(sn.id, {
          x: sn.x,
          y: sn.y,
          vx: sn.vx ?? 0,
          vy: sn.vy ?? 0,
        });
      }
    }

    const brandAnchors = new Map<string, { x: number; y: number }>();
    brandAnchors.set('alma-west', { x: 0, y: 0 });
    const secondaryBrandIds: string[] = [];
    for (const n of filteredNodes) {
      if (n.brandId !== 'alma-west' && !secondaryBrandIds.includes(n.brandId)) {
        secondaryBrandIds.push(n.brandId);
      }
    }
    secondaryBrandIds.forEach((bId, idx) => {
      if (idx < SECONDARY_BRAND_POCKETS.length) {
        brandAnchors.set(bId, SECONDARY_BRAND_POCKETS[idx]);
      } else {
        const angle = (idx / Math.max(1, secondaryBrandIds.length)) * Math.PI * 2;
        brandAnchors.set(bId, {
          x: Math.cos(angle) * 490,
          y: Math.sin(angle) * 380,
        });
      }
    });
    brandAnchorMapRef.current = brandAnchors;

    const adj = new Map<string, Set<string>>();
    for (const n of filteredNodes) {
      adj.set(n.id, new Set<string>());
    }
    for (const l of filteredLinks) {
      adj.get(l.source)?.add(l.target);
      adj.get(l.target)?.add(l.source);
    }
    adjacencyRef.current = adj;

    const simNodes: SimNode[] = filteredNodes.map((node, index) => {
      const deg = degreeCounts.get(node.id) ?? node.degree ?? 1;
      const cached = positionCacheRef.current.get(node.id);
      if (cached) {
        return {
          id: node.id,
          data: node,
          degree: deg,
          x: cached.x,
          y: cached.y,
          vx: cached.vx,
          vy: cached.vy,
        };
      }

      const brandAnchor = brandAnchors.get(node.brandId) ?? { x: 0, y: 0 };
      const goldenAngle = index * 2.399963229728653;

      let seedX = brandAnchor.x;
      let seedY = brandAnchor.y;

      if (node.kind === 'hub' || node.kind === 'brand-mini') {
        seedX = brandAnchor.x;
        seedY = brandAnchor.y;
      } else if (node.brandId === 'alma-west') {
        const sector = GROUP_SECTOR_HINTS[node.group] ?? { x: 0, y: 0 };
        const jitterR = node.kind === 'branch' ? 16 : 52 + (index % 5) * 14;
        seedX = sector.x + Math.cos(goldenAngle) * jitterR;
        seedY = sector.y + Math.sin(goldenAngle) * jitterR;
      } else {
        const subR = 64 + (index % 4) * 14;
        seedX = brandAnchor.x + Math.cos(goldenAngle) * subR;
        seedY = brandAnchor.y + Math.sin(goldenAngle) * subR;
      }

      return {
        id: node.id,
        data: node,
        degree: deg,
        x: seedX,
        y: seedY,
        vx: 0,
        vy: 0,
      };
    });

    const simLinks: SimLink[] = filteredLinks.map((l) => ({
      source: l.source,
      target: l.target,
      kind: l.kind,
    }));

    simNodesRef.current = simNodes;
    simLinksRef.current = simLinks;

    simulationRef.current?.stop();

    const cfg = physicsRef.current;
    const anchorScale = clamp(1.14 - cfg.centerForce * 1.15, 0.62, 1.18);

    const linkForce = forceLink<SimNode, SimLink>(simLinks)
      .id((d) => d.id)
      .distance((l) => {
        const base = cfg.linkDistance;
        if (l.kind === 'crosslink') return base * 1.32;
        if (l.kind === 'funnel') return base * 1.12;
        const src = typeof l.source === 'string' ? undefined : l.source;
        if (src?.data.kind === 'hub') return base * 1.24;
        if (src?.data.kind === 'brand-mini') return base * 0.78;
        return base * 0.84;
      })
      .strength((l) => {
        const base = cfg.linkForce;
        if (l.kind === 'crosslink') return base * 0.22;
        if (l.kind === 'funnel') return base * 0.36;
        return base * 0.85;
      });

    const chargeForce = forceManyBody<SimNode>()
      .strength((d) => {
        const r = cfg.repelForce;
        if (d.data.kind === 'hub') return -r * 2.15;
        if (d.data.kind === 'brand-mini') return -r * 1.45;
        if (d.data.kind === 'branch') return -r * 1.18;
        return -r * 0.72;
      })
      .distanceMax(540);

    const collideForce = forceCollide<SimNode>()
      .radius((d) => {
        const baseR = getNodeBaseRadius(d.data, d.degree) * cfg.nodeSizeScale;
        const pad =
          d.data.kind === 'hub'
            ? 26
            : d.data.kind === 'brand-mini'
              ? 18
              : d.data.kind === 'branch'
                ? 14
                : 10;
        return baseR + pad;
      })
      .iterations(2);

    const xForce = forceX<SimNode>((d) => {
      const anchor = brandAnchors.get(d.data.brandId) ?? { x: 0, y: 0 };
      return anchor.x * anchorScale;
    }).strength((d) =>
      d.data.brandId === 'alma-west'
        ? cfg.centerForce * 0.65
        : cfg.centerForce * 0.92,
    );

    const yForce = forceY<SimNode>((d) => {
      const anchor = brandAnchors.get(d.data.brandId) ?? { x: 0, y: 0 };
      return anchor.y * anchorScale;
    }).strength((d) =>
      d.data.brandId === 'alma-west'
        ? cfg.centerForce * 0.65
        : cfg.centerForce * 0.92,
    );

    const simulation = forceSimulation<SimNode>(simNodes)
      .force('link', linkForce)
      .force('charge', chargeForce)
      .force('collide', collideForce)
      .force('x', xForce)
      .force('y', yForce)
      .force('center', forceCenter<SimNode>(0, 0).strength(0.03))
      .velocityDecay(0.38)
      .alphaDecay(0.024);

    if (!hasFramedInitialRef.current) {
      simulation.tick(65);
      simulation.alpha(0.28);
    } else {
      simulation.alpha(0.32);
    }

    simulation.on('tick', () => {
      requestDraw();
    });

    simulationRef.current = simulation;

    if (!hasFramedInitialRef.current) {
      hasFramedInitialRef.current = true;
      lastFocusedBrandRef.current = activeBrandIdRef.current;
      const initialCam = computeBrandFrameCamera(activeBrandIdRef.current, true);
      animateCameraTo(initialCam, 0);
    }

    requestDraw();

    return () => {
      simulation.stop();
    };
  }, [
    graphData,
    visibleGroups,
    physics.showOrphans,
    animateCameraTo,
    computeBrandFrameCamera,
    getOrLoadImage,
    requestDraw,
  ]);

  // Live force updates when physics sliders move
  React.useEffect(() => {
    const sim = simulationRef.current;
    if (!sim) return;

    const brandAnchors = brandAnchorMapRef.current;
    const anchorScale = clamp(1.14 - physics.centerForce * 1.15, 0.62, 1.18);

    const linkForce = sim.force('link') as
      | ReturnType<typeof forceLink<SimNode, SimLink>>
      | undefined;
    if (linkForce) {
      linkForce
        .distance((l) => {
          const base = physics.linkDistance;
          if (l.kind === 'crosslink') return base * 1.32;
          if (l.kind === 'funnel') return base * 1.12;
          const src = typeof l.source === 'string' ? undefined : l.source;
          if (src?.data.kind === 'hub') return base * 1.24;
          if (src?.data.kind === 'brand-mini') return base * 0.78;
          return base * 0.84;
        })
        .strength((l) => {
          const base = physics.linkForce;
          if (l.kind === 'crosslink') return base * 0.22;
          if (l.kind === 'funnel') return base * 0.36;
          return base * 0.85;
        });
    }

    const chargeForce = sim.force('charge') as
      | ReturnType<typeof forceManyBody<SimNode>>
      | undefined;
    if (chargeForce) {
      chargeForce.strength((d) => {
        const r = physics.repelForce;
        if (d.data.kind === 'hub') return -r * 2.15;
        if (d.data.kind === 'brand-mini') return -r * 1.45;
        if (d.data.kind === 'branch') return -r * 1.18;
        return -r * 0.72;
      });
    }

    const collideForce = sim.force('collide') as
      | ReturnType<typeof forceCollide<SimNode>>
      | undefined;
    if (collideForce) {
      collideForce.radius((d) => {
        const baseR = getNodeBaseRadius(d.data, d.degree) * physics.nodeSizeScale;
        const pad =
          d.data.kind === 'hub'
            ? 26
            : d.data.kind === 'brand-mini'
              ? 18
              : d.data.kind === 'branch'
                ? 14
                : 10;
        return baseR + pad;
      });
    }

    const xForce = sim.force('x') as
      | ReturnType<typeof forceX<SimNode>>
      | undefined;
    if (xForce) {
      xForce
        .x((d) => (brandAnchors.get(d.data.brandId)?.x ?? 0) * anchorScale)
        .strength((d) =>
          d.data.brandId === 'alma-west'
            ? physics.centerForce * 0.65
            : physics.centerForce * 0.92,
        );
    }

    const yForce = sim.force('y') as
      | ReturnType<typeof forceY<SimNode>>
      | undefined;
    if (yForce) {
      yForce
        .y((d) => (brandAnchors.get(d.data.brandId)?.y ?? 0) * anchorScale)
        .strength((d) =>
          d.data.brandId === 'alma-west'
            ? physics.centerForce * 0.65
            : physics.centerForce * 0.92,
        );
    }

    sim.alpha(Math.max(sim.alpha(), 0.36)).restart();
    requestDraw();
  }, [
    physics.centerForce,
    physics.repelForce,
    physics.linkForce,
    physics.linkDistance,
    physics.nodeSizeScale,
    requestDraw,
  ]);

  // Display-only changes trigger immediate redraw
  React.useEffect(() => {
    requestDraw();
  }, [
    physics.textFadeThreshold,
    physics.linkThickness,
    physics.showArrows,
    searchQuery,
    selectedNodeId,
    requestDraw,
  ]);

  // Smooth camera flight whenever activeBrandId switches
  React.useEffect(() => {
    if (!hasFramedInitialRef.current) return;
    if (lastFocusedBrandRef.current !== activeBrandId) {
      lastFocusedBrandRef.current = activeBrandId;
      const target = computeBrandFrameCamera(
        activeBrandId,
        activeBrandId === 'alma-west',
      );
      animateCameraTo(target, 480);
    }
  }, [activeBrandId, animateCameraTo, computeBrandFrameCamera]);

  // Responsive HiDPI Canvas sizing via ResizeObserver
  React.useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(1, Math.round(rect.width));
      const height = Math.max(1, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      const prevW = sizeRef.current.width;
      const prevH = sizeRef.current.height;
      sizeRef.current = { width, height };

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      if (hasFramedInitialRef.current && prevW > 1 && prevH > 1) {
        if (Math.abs(prevW - width) > 20 || Math.abs(prevH - height) > 20) {
          const target = computeBrandFrameCamera(
            activeBrandIdRef.current,
            activeBrandIdRef.current === 'alma-west',
          );
          animateCameraTo(target, 0);
        }
      } else if (simNodesRef.current.length > 0) {
        const target = computeBrandFrameCamera(activeBrandIdRef.current, true);
        animateCameraTo(target, 0);
      }

      requestDraw();
    };

    syncSize();
    const observer = new ResizeObserver(syncSize);
    observer.observe(container);
    return () => observer.disconnect();
  }, [animateCameraTo, computeBrandFrameCamera, requestDraw]);

  // Non-passive wheel zoom listener centered on cursor
  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const sx = event.clientX - rect.left;
      const sy = event.clientY - rect.top;
      const delta = -event.deltaY;
      const factor = Math.exp(clamp(delta * 0.0014, -0.25, 0.25));
      zoomAtPoint(factor, sx, sy, false);
    };

    canvas.addEventListener('wheel', handleWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', handleWheel);
  }, [zoomAtPoint]);

  // Main 60fps Canvas 2D HiDPI Render Loop
  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const drawArrowhead = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      targetRadius: number,
      color: string,
      size: number,
    ) => {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const dist = Math.hypot(dx, dy);
      if (dist <= targetRadius + size + 2) return;
      const ux = dx / dist;
      const uy = dy / dist;
      const tipX = x2 - ux * (targetRadius + 3.5);
      const tipY = y2 - uy * (targetRadius + 3.5);
      const baseX = tipX - ux * size;
      const baseY = tipY - uy * size;
      const perpX = -uy * (size * 0.48);
      const perpY = ux * (size * 0.48);

      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(baseX + perpX, baseY + perpY);
      ctx.lineTo(baseX - perpX, baseY - perpY);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    };

    const drawFrame = (now: number) => {
      const anim = cameraAnimRef.current;
      if (anim) {
        const progress = clamp((now - anim.startTime) / anim.duration, 0, 1);
        const eased = 1 - (1 - progress) ** 3;
        const nextCam: CameraState = {
          x: anim.from.x + (anim.to.x - anim.from.x) * eased,
          y: anim.from.y + (anim.to.y - anim.from.y) * eased,
          zoom: anim.from.zoom + (anim.to.zoom - anim.from.zoom) * eased,
        };
        cameraRef.current = nextCam;
        emitCameraState(nextCam);
        needsDrawRef.current = true;
        if (progress >= 1) {
          cameraAnimRef.current = null;
        }
      }

      if (!needsDrawRef.current) {
        rafIdRef.current = window.requestAnimationFrame(drawFrame);
        return;
      }
      needsDrawRef.current = false;

      const { width, height } = sizeRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cam = cameraRef.current;
      const cfg = physicsRef.current;
      const nodes = simNodesRef.current;
      const links = simLinksRef.current;
      const adj = adjacencyRef.current;

      const hoveredId = draggingNodeRef.current?.id ?? hoveredIdRef.current;
      const selectedId = selectedNodeIdRef.current;
      const normalizedSearch = searchQueryRef.current.trim().toLowerCase();

      const hoveredNeighbors = hoveredId
        ? (adj.get(hoveredId) ?? new Set<string>())
        : null;

      const searchMatchSet =
        normalizedSearch.length > 0
          ? new Set(
              nodes
                .filter((n) => matchesNodeSearch(n.data, normalizedSearch))
                .map((n) => n.id),
            )
          : null;

      const isDimmingMode = Boolean(hoveredId) || Boolean(searchMatchSet);

      const isNodeFocused = (id: string): boolean => {
        if (hoveredId) {
          return id === hoveredId || (hoveredNeighbors?.has(id) ?? false);
        }
        if (searchMatchSet) {
          return searchMatchSet.has(id);
        }
        return true;
      };

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const toScreenX = (wx: number) => wx * cam.zoom + cam.x;
      const toScreenY = (wy: number) => wy * cam.zoom + cam.y;

      // ------------------------------------------------------------------
      // PASS 1: ULTRA-FINE CALM OBSIDIAN LINKS (0.75px–0.85px translucent hairlines)
      // ------------------------------------------------------------------
      const dimmedLinks: SimLink[] = [];
      const normalLinks: SimLink[] = [];
      const highlightedLinks: SimLink[] = [];

      for (const link of links) {
        const src = link.source;
        const tgt = link.target;
        if (typeof src === 'string' || typeof tgt === 'string') continue;

        if (hoveredId) {
          if (src.id === hoveredId || tgt.id === hoveredId) {
            highlightedLinks.push(link);
          } else {
            dimmedLinks.push(link);
          }
        } else if (searchMatchSet) {
          if (searchMatchSet.has(src.id) && searchMatchSet.has(tgt.id)) {
            highlightedLinks.push(link);
          } else if (searchMatchSet.has(src.id) || searchMatchSet.has(tgt.id)) {
            normalLinks.push(link);
          } else {
            dimmedLinks.push(link);
          }
        } else if (selectedId) {
          if (src.id === selectedId || tgt.id === selectedId) {
            highlightedLinks.push(link);
          } else {
            normalLinks.push(link);
          }
        } else {
          normalLinks.push(link);
        }
      }

      const drawLinkList = (
        list: SimLink[],
        mode: 'dimmed' | 'normal' | 'highlighted',
      ) => {
        const baseWidth = clamp(
          cfg.linkThickness * Math.sqrt(cam.zoom),
          0.6,
          2.6,
        );

        for (const link of list) {
          const src = link.source as SimNode;
          const tgt = link.target as SimNode;
          const x1 = toScreenX(src.x ?? 0);
          const y1 = toScreenY(src.y ?? 0);
          const x2 = toScreenX(tgt.x ?? 0);
          const y2 = toScreenY(tgt.y ?? 0);

          if (
            Math.max(x1, x2) < -60 ||
            Math.min(x1, x2) > width + 60 ||
            Math.max(y1, y2) < -60 ||
            Math.min(y1, y2) > height + 60
          ) {
            continue;
          }

          const isSecondaryCluster =
            src.data.brandId !== 'alma-west' && tgt.data.brandId !== 'alma-west';

          ctx.save();
          if (link.kind === 'crosslink') {
            ctx.setLineDash([3.5, 4]);
          } else {
            ctx.setLineDash([]);
          }

          if (mode === 'dimmed') {
            ctx.globalAlpha = 0.16;
            ctx.strokeStyle = 'rgba(30, 58, 138, 0.34)';
            ctx.lineWidth = Math.max(0.65, baseWidth * 0.9);
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();

            ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
            ctx.lineWidth = Math.max(0.5, baseWidth * 0.78);
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();
            ctx.restore();
            continue;
          }

          if (mode === 'normal') {
            const softSelectedDim = Boolean(selectedId) && !isDimmingMode;
            ctx.globalAlpha = softSelectedDim
              ? 0.52
              : searchMatchSet
                ? 0.36
                : 1;

            // Dual-contrast hairline: soft cobalt under-stroke stays visible on bright
            // daylight sky variants (light-a / light-b) while luminous white pops over video
            ctx.strokeStyle = isSecondaryCluster
              ? 'rgba(32, 64, 148, 0.19)'
              : link.kind === 'crosslink'
                ? 'rgba(32, 64, 148, 0.20)'
                : 'rgba(24, 52, 132, 0.24)';
            ctx.lineWidth = baseWidth + 0.5;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();

            ctx.strokeStyle = isSecondaryCluster
              ? 'rgba(236, 242, 255, 0.40)'
              : link.kind === 'crosslink'
                ? 'rgba(236, 233, 255, 0.38)'
                : 'rgba(255, 255, 255, 0.52)';
            ctx.lineWidth = baseWidth;
            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.stroke();

            if (cfg.showArrows) {
              ctx.setLineDash([]);
              const tgtR =
                getNodeBaseRadius(tgt.data, tgt.degree) *
                cfg.nodeSizeScale *
                cam.zoom;
              drawArrowhead(
                x1,
                y1,
                x2,
                y2,
                tgtR,
                'rgba(32, 82, 232, 0.65)',
                clamp(5.2 * Math.sqrt(cam.zoom), 4, 8),
              );
            }

            ctx.restore();
            continue;
          }

          // Highlighted incident edge (cobalt halo + crisp luminous core readable on light & dark skies)
          ctx.globalAlpha = 1;
          ctx.strokeStyle = 'rgba(32, 82, 232, 0.34)';
          ctx.lineWidth = Math.max(3.0, baseWidth * 3.2);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();

          ctx.strokeStyle =
            hoveredId || searchMatchSet
              ? 'rgba(255, 255, 255, 0.96)'
              : 'rgba(236, 233, 255, 0.92)';
          ctx.lineWidth = Math.max(1.3, baseWidth * 1.45);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();

          if (cfg.showArrows) {
            ctx.setLineDash([]);
            const tgtR =
              getNodeBaseRadius(tgt.data, tgt.degree) *
              cfg.nodeSizeScale *
              cam.zoom;
            drawArrowhead(
              x1,
              y1,
              x2,
              y2,
              tgtR,
              '#FFFFFF',
              clamp(6.2 * Math.sqrt(cam.zoom), 4.5, 9),
            );
          }

          ctx.restore();
        }
      };

      drawLinkList(dimmedLinks, 'dimmed');
      drawLinkList(normalLinks, 'normal');
      drawLinkList(highlightedLinks, 'highlighted');

      // ------------------------------------------------------------------
      // PASS 2: NANO BANANA 3 STIPPLE ORB NODES + CLEAN ALMA WEST HUB
      // ------------------------------------------------------------------
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      const sortedNodes = [...nodes].sort((a, b) => {
        const score = (n: SimNode) => {
          if (n.id === hoveredId) return 6;
          if (n.id === selectedId) return 5;
          if (n.data.kind === 'hub') return 4;
          if (isDimmingMode && isNodeFocused(n.id)) return 3;
          if (n.data.kind === 'brand-mini') return 2;
          if (n.data.kind === 'branch') return 1;
          return 0;
        };
        return score(a) - score(b);
      });

      const drawStippleOrb = (
        orbKey: OrbAssetKey,
        sx: number,
        sy: number,
        r: number,
      ) => {
        const entry = orbImagesRef.current[orbKey];
        if (entry?.loaded && entry.img.naturalWidth > 0) {
          ctx.drawImage(entry.img, sx - r, sy - r, r * 2, r * 2);
        } else {
          ctx.beginPath();
          ctx.arc(sx, sy, r, 0, Math.PI * 2);
          ctx.fillStyle = ORB_FALLBACK_COLORS[orbKey];
          ctx.fill();
        }
      };

      for (const node of sortedNodes) {
        const sx = toScreenX(node.x ?? 0);
        const sy = toScreenY(node.y ?? 0);
        const baseR =
          getNodeBaseRadius(node.data, node.degree) * cfg.nodeSizeScale;
        const isHovered = node.id === hoveredId;
        const isSelected = node.id === selectedId;
        const isFocused = isNodeFocused(node.id);
        const boost = isHovered ? 1.16 : isSelected ? 1.08 : 1;
        const r = Math.max(3.6, baseR * cam.zoom * boost);

        if (
          sx + r + 32 < 0 ||
          sx - r - 32 > width ||
          sy + r + 32 < 0 ||
          sy - r - 32 > height
        ) {
          continue;
        }

        const dimmed = isDimmingMode && !isFocused;
        const orbKey = getNodeOrbKey(node.data);

        ctx.save();
        ctx.globalAlpha = dimmed ? 0.14 : 1;

        if (node.data.kind === 'hub') {
          // --- CLEAN MINIMAL ALMA WEST LOGO MEDALLION (#1D1714 + luminous collar) ---
          const auraRadius = r * (isHovered ? 1.62 : 1.38);
          const aura = ctx.createRadialGradient(
            sx,
            sy,
            r * 0.82,
            sx,
            sy,
            auraRadius,
          );
          aura.addColorStop(
            0,
            isHovered
              ? 'rgba(236, 233, 255, 0.45)'
              : 'rgba(180, 167, 255, 0.24)',
          );
          aura.addColorStop(1, 'rgba(180, 167, 255, 0)');
          ctx.beginPath();
          ctx.arc(sx, sy, auraRadius, 0, Math.PI * 2);
          ctx.fillStyle = aura;
          ctx.fill();

          // Subtle soft shadow behind dark medallion (135 deg top-left solar light)
          ctx.beginPath();
          ctx.arc(sx + 1, sy + 1.5, r + 2.2, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(16, 24, 56, 0.22)';
          ctx.fill();

          // Minimal dark circular medallion (#1D1714) + Real Alma West Logo
          ctx.beginPath();
          ctx.arc(sx, sy, r, 0, Math.PI * 2);
          ctx.fillStyle = '#1D1714';
          ctx.fill();

          const logoImg = getOrLoadImage(node.data.logoImage);
          if (logoImg) {
            ctx.save();
            ctx.beginPath();
            ctx.arc(sx, sy, r - 0.6, 0, Math.PI * 2);
            ctx.clip();
            const drawSize = r * 1.96;
            ctx.drawImage(
              logoImg,
              sx - drawSize / 2,
              sy - drawSize / 2,
              drawSize,
              drawSize,
            );
            ctx.restore();
          } else {
            ctx.fillStyle = '#FAEBD5';
            ctx.font = `600 ${Math.round(r * 0.56)}px ${fontFamiliesRef.current.sans}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('AW', sx, sy + 0.5);
          }

          // Crisp thin luminous white/lavender collar ring
          ctx.beginPath();
          ctx.arc(sx, sy, r + 0.9, 0, Math.PI * 2);
          ctx.strokeStyle = isHovered || isSelected ? '#FFFFFF' : '#ECE9FF';
          ctx.lineWidth = isHovered ? 2.1 : 1.5;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(sx, sy, r + 2.8, 0, Math.PI * 2);
          ctx.strokeStyle = isHovered
            ? 'rgba(180, 167, 255, 0.85)'
            : 'rgba(180, 167, 255, 0.45)';
          ctx.lineWidth = 1;
          ctx.stroke();
        } else if (node.data.kind === 'brand-mini') {
          // --- SECONDARY BRAND CONSTELLATION HUB (Slate Stipple Orb) ---
          const isCurrentBrand = node.data.brandId === activeBrandIdRef.current;

          if (isHovered || isSelected || isCurrentBrand) {
            const glowR = r * (isHovered ? 1.65 : 1.42);
            const glow = ctx.createRadialGradient(
              sx,
              sy,
              r * 0.72,
              sx,
              sy,
              glowR,
            );
            glow.addColorStop(0, ORB_GLOW_RGBA.slate);
            glow.addColorStop(1, 'rgba(186, 198, 224, 0)');
            ctx.beginPath();
            ctx.arc(sx, sy, glowR, 0, Math.PI * 2);
            ctx.fillStyle = glow;
            ctx.fill();
          }

          // Directional subtle shadow (135 deg solar light)
          ctx.beginPath();
          ctx.arc(sx + 0.9, sy + 1.3, r + 0.8, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(14, 26, 68, 0.18)';
          ctx.fill();

          const brandLogo = getOrLoadImage(node.data.logoImage);
          if (brandLogo) {
            drawStippleOrb('slate', sx, sy, r);
            ctx.save();
            ctx.beginPath();
            ctx.arc(sx, sy, r - 0.8, 0, Math.PI * 2);
            ctx.clip();
            const ds = (r - 0.8) * 2;
            ctx.drawImage(brandLogo, sx - ds / 2, sy - ds / 2, ds, ds);
            ctx.restore();
          } else {
            drawStippleOrb('slate', sx, sy, r);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
            ctx.font = `600 ${clamp(Math.round(r * 0.62), 8.5, 13)}px ${fontFamiliesRef.current.sans}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(getBrandInitials(node.data.label), sx, sy + 0.5);
          }

          ctx.beginPath();
          ctx.arc(sx, sy, r + 0.55, 0, Math.PI * 2);
          ctx.strokeStyle =
            isHovered || isSelected
              ? '#FFFFFF'
              : 'rgba(255, 255, 255, 0.52)';
          ctx.lineWidth = isHovered ? 1.5 : 0.9;
          ctx.stroke();
        } else {
          // --- STIPPLE ORB NODE (Lavender Default / 4 Curated Milestone Orbs / Slate Secondary) ---
          const isNeighborOfHover = Boolean(
            hoveredId && hoveredNeighbors?.has(node.id),
          );
          const isSearchMatch = Boolean(searchMatchSet?.has(node.id));
          const highlightOrb =
            isHovered || isSelected || isSearchMatch || isNeighborOfHover;

          if (highlightOrb) {
            const glowScale = isHovered ? 1.85 : isSearchMatch ? 1.65 : 1.45;
            const glowR = r * glowScale;
            const glow = ctx.createRadialGradient(
              sx,
              sy,
              r * 0.65,
              sx,
              sy,
              glowR,
            );
            glow.addColorStop(
              0,
              isHovered || isSearchMatch
                ? ORB_GLOW_RGBA[orbKey]
                : 'rgba(236, 233, 255, 0.34)',
            );
            glow.addColorStop(1, 'rgba(236, 233, 255, 0)');
            ctx.beginPath();
            ctx.arc(sx, sy, glowR, 0, Math.PI * 2);
            ctx.fillStyle = glow;
            ctx.fill();
          }

          // Subtle directional shadow matching 135 deg top-left solar lighting
          ctx.beginPath();
          ctx.arc(sx + 0.7, sy + 1.1, r + 0.5, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(16, 30, 78, 0.14)';
          ctx.fill();

          // Real Nano Banana 3 transparent circular stipple orb PNG
          drawStippleOrb(orbKey, sx, sy, r);

          // Luminous ring only on active focus so resting orbs keep pure stipple silhouettes
          if (isHovered || isSelected || isSearchMatch) {
            ctx.beginPath();
            ctx.arc(sx, sy, r + 0.5, 0, Math.PI * 2);
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = isHovered ? 1.5 : 1.2;
            ctx.stroke();
          }
        }

        ctx.restore();
      }

      // ------------------------------------------------------------------
      // PASS 3: MINIMALIST SWITZER LABELS
      // Hidden by default at normal zoom (< textFadeThreshold) except active brand,
      // hovered (+ direct neighbors), selected, or searched nodes!
      // ------------------------------------------------------------------
      const placedBoxes: LabelBox[] = [];

      const labelOrder = [...nodes].sort((a, b) => {
        const prio = (n: SimNode) => {
          if (n.id === hoveredId) return 100;
          if (n.id === selectedId) return 90;
          if (n.id === activeBrandIdRef.current) return 85;
          if (searchMatchSet?.has(n.id)) return 80;
          if (hoveredId && hoveredNeighbors?.has(n.id)) return 75;
          if (n.data.kind === 'hub') return 70;
          if (n.data.kind === 'brand-mini') return 60;
          if (n.data.kind === 'branch') return 50;
          return 10 + n.degree;
        };
        return prio(b) - prio(a);
      });

      const threshold = cfg.textFadeThreshold;

      for (const node of labelOrder) {
        const isHovered = node.id === hoveredId;
        const isSelected = node.id === selectedId;
        const isActiveBrandHub = node.id === activeBrandIdRef.current;
        const isNeighborOfHovered = Boolean(
          hoveredId && hoveredNeighbors?.has(node.id),
        );
        const isSearchMatch = Boolean(searchMatchSet?.has(node.id));

        // When hovering or searching, show ONLY the focused node(s) & direct neighbors!
        if (isDimmingMode && !isNodeFocused(node.id)) {
          continue;
        }

        const isAlwaysVisible =
          isHovered ||
          isSelected ||
          isNeighborOfHovered ||
          isSearchMatch ||
          isActiveBrandHub;

        let labelAlpha = 1;
        if (!isAlwaysVisible) {
          if (cam.zoom < threshold) {
            // Strictly hidden below textFadeThreshold (default 1.38) — matches Image 2!
            labelAlpha = 0;
          } else if (
            node.data.kind === 'branch' ||
            node.data.kind === 'brand-mini' ||
            node.data.kind === 'hub'
          ) {
            labelAlpha = smoothstep(threshold, threshold + 0.28, cam.zoom);
          } else {
            labelAlpha = smoothstep(threshold + 0.05, threshold + 0.42, cam.zoom);
          }
        }

        if (labelAlpha < 0.05) continue;

        const sx = toScreenX(node.x ?? 0);
        const sy = toScreenY(node.y ?? 0);
        const baseR =
          getNodeBaseRadius(node.data, node.degree) * cfg.nodeSizeScale;
        const boost = isHovered ? 1.15 : isSelected ? 1.08 : 1;
        const r = Math.max(3.2, baseR * cam.zoom * boost);

        if (sx < -120 || sx > width + 120 || sy < -60 || sy > height + 60) {
          continue;
        }

        const isDarkPill = isHovered || isSelected;
        const hasUrl = isSafeExternalUrl(node.data.url);
        const fontSize =
          node.data.kind === 'hub'
            ? 12
            : node.data.kind === 'branch' || node.data.kind === 'brand-mini'
              ? 11
              : 10.5;
        const fontWeight =
          node.data.kind === 'hub' || isDarkPill ? '600' : '500';

        ctx.save();
        ctx.font = `${fontWeight} ${fontSize}px ${fontFamiliesRef.current.sans}`;
        const textWidth = ctx.measureText(node.data.label).width;
        const linkGlyph = '↗';
        const linkGlyphGap = 4;
        const linkGlyphWidth = hasUrl
          ? ctx.measureText(linkGlyph).width + linkGlyphGap
          : 0;
        const padX = isDarkPill ? 9.5 : 8;
        const pillH = isDarkPill ? 22 : 19.5;
        const pillW = textWidth + linkGlyphWidth + padX * 2;
        const boxW = pillW;
        const boxH = pillH;
        const gap = node.data.kind === 'hub' ? 10 : 6.5;

        const candidates: Array<{ x: number; y: number }> = [
          { x: sx - boxW / 2, y: sy + r + gap },
          { x: sx - boxW / 2, y: sy - r - gap - boxH },
          { x: sx + r + 8, y: sy - boxH / 2 },
          { x: sx - r - 8 - boxW, y: sy - boxH / 2 },
          { x: sx - boxW / 2, y: sy + r + gap + boxH + 6 },
          { x: sx - boxW / 2, y: sy - r - gap - boxH * 2 - 6 },
        ];

        const hasCollision = (candidate: LabelBox): boolean => {
          for (const existing of placedBoxes) {
            if (boxesOverlap(candidate, existing)) {
              return true;
            }
          }
          return false;
        };

        let chosenBox: LabelBox | null = null;
        if (isHovered) {
          const extraTooltipHeight =
            (node.data.metricHint ? 22 : 0) + (hasUrl ? 22 : 0);
          const preferAbove =
            sy + r + gap + boxH + extraTooltipHeight + 16 > height;
          const primary = preferAbove ? candidates[1] : candidates[0];
          const clampedX = clamp(primary.x, 10, Math.max(10, width - boxW - 10));
          chosenBox = { x: clampedX, y: primary.y, w: boxW, h: boxH };
        } else {
          for (const c of candidates) {
            const testBox: LabelBox = { x: c.x, y: c.y, w: boxW, h: boxH };
            if (!hasCollision(testBox)) {
              chosenBox = testBox;
              break;
            }
          }
        }

        if (!chosenBox) {
          if (isSelected || isActiveBrandHub) {
            chosenBox = {
              x: candidates[0].x,
              y: candidates[0].y,
              w: boxW,
              h: boxH,
            };
          } else {
            ctx.restore();
            continue;
          }
        }

        const pillX = chosenBox.x;
        const pillY = chosenBox.y;
        placedBoxes.push(chosenBox);

        ctx.globalAlpha = labelAlpha;

        // Soft frosted halo & adaptive border so labels stay razor-sharp over BOTH
        // the deep cobalt video AND bright daylight sky landscapes (light-a / light-b)
        ctx.save();
        ctx.shadowColor = isDarkPill
          ? 'rgba(14, 32, 96, 0.24)'
          : 'rgba(14, 32, 96, 0.16)';
        ctx.shadowBlur = isDarkPill ? 10 : 8;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 2;

        drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, pillH / 2);
        if (isDarkPill) {
          ctx.fillStyle = 'rgba(20, 21, 25, 0.94)';
          ctx.fill();
        } else {
          ctx.fillStyle = isActiveBrandHub
            ? 'rgba(255, 255, 255, 0.95)'
            : 'rgba(255, 255, 255, 0.91)';
          ctx.fill();
        }
        ctx.restore();

        drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, pillH / 2);
        if (isDarkPill) {
          ctx.strokeStyle = isHovered
            ? 'rgba(255, 255, 255, 0.82)'
            : 'rgba(180, 167, 255, 0.85)';
          ctx.lineWidth = 1.1;
          ctx.stroke();
        } else {
          ctx.strokeStyle = isSearchMatch
            ? COBALT_ACCENT
            : 'rgba(15, 23, 42, 0.14)';
          ctx.lineWidth = isSearchMatch ? 1.25 : 0.9;
          ctx.stroke();
        }

        ctx.fillStyle = isDarkPill ? '#FFFFFF' : INK_DARK;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          node.data.label,
          pillX + padX,
          pillY + pillH / 2 + 0.5,
        );

        if (hasUrl) {
          ctx.fillStyle = isDarkPill ? '#93C5FD' : COBALT_ACCENT;
          ctx.fillText(
            linkGlyph,
            pillX + padX + textWidth + linkGlyphGap,
            pillY + pillH / 2 + 0.5,
          );
        }

        // Stacked compact hover tooltips (metricHint + external URL hint)
        if (isHovered && (node.data.metricHint || hasUrl)) {
          const placeHintsAbove = pillY < sy;
          let nextTooltipEdgeY = placeHintsAbove ? pillY - 4 : pillY + pillH + 4;
          const anchorCenterX = pillX + pillW / 2;

          if (node.data.metricHint) {
            ctx.font = `500 10px ${fontFamiliesRef.current.mono}`;
            const hintText = node.data.metricHint;
            const hintW = ctx.measureText(hintText).width + 14;
            const hintH = 18;
            const hintX = clamp(
              anchorCenterX - hintW / 2,
              10,
              Math.max(10, width - hintW - 10),
            );
            const hintY = placeHintsAbove
              ? nextTooltipEdgeY - hintH
              : nextTooltipEdgeY;

            placedBoxes.push({ x: hintX, y: hintY, w: hintW, h: hintH });

            ctx.save();
            ctx.shadowColor = 'rgba(14, 32, 96, 0.14)';
            ctx.shadowBlur = 7;
            ctx.shadowOffsetY = 2;
            drawRoundedRectPath(ctx, hintX, hintY, hintW, hintH, hintH / 2);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
            ctx.fill();
            ctx.restore();

            drawRoundedRectPath(ctx, hintX, hintY, hintW, hintH, hintH / 2);
            ctx.strokeStyle = 'rgba(15, 23, 42, 0.13)';
            ctx.lineWidth = 0.9;
            ctx.stroke();

            ctx.fillStyle = '#334155';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(hintText, hintX + hintW / 2, hintY + hintH / 2 + 0.4);

            nextTooltipEdgeY = placeHintsAbove
              ? hintY - 4
              : hintY + hintH + 4;
          }

          if (hasUrl && node.data.url) {
            const urlPart = `↗ ${formatNodeUrlHint(node.data.url)}`;
            const actionPart = ' · Shift+Click';
            ctx.font = `500 10px ${fontFamiliesRef.current.mono}`;
            const urlPartW = ctx.measureText(urlPart).width;
            const actionPartW = ctx.measureText(actionPart).width;
            const urlPillPadX = 8;
            const urlW = urlPartW + actionPartW + urlPillPadX * 2;
            const urlH = 18.5;
            const urlX = clamp(
              anchorCenterX - urlW / 2,
              10,
              Math.max(10, width - urlW - 10),
            );
            const urlY = placeHintsAbove
              ? nextTooltipEdgeY - urlH
              : nextTooltipEdgeY;

            placedBoxes.push({ x: urlX, y: urlY, w: urlW, h: urlH });

            ctx.save();
            ctx.shadowColor = 'rgba(14, 32, 96, 0.15)';
            ctx.shadowBlur = 7;
            ctx.shadowOffsetY = 2;
            drawRoundedRectPath(ctx, urlX, urlY, urlW, urlH, urlH / 2);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
            ctx.fill();
            ctx.restore();

            drawRoundedRectPath(ctx, urlX, urlY, urlW, urlH, urlH / 2);
            ctx.strokeStyle = 'rgba(32, 82, 232, 0.28)';
            ctx.lineWidth = 0.95;
            ctx.stroke();

            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = COBALT_ACCENT;
            ctx.fillText(urlPart, urlX + urlPillPadX, urlY + urlH / 2 + 0.4);
            ctx.fillStyle = '#64748B';
            ctx.fillText(
              actionPart,
              urlX + urlPillPadX + urlPartW,
              urlY + urlH / 2 + 0.4,
            );
          }
        }

        ctx.restore();
      }

      ctx.restore();
      rafIdRef.current = window.requestAnimationFrame(drawFrame);
    };

    rafIdRef.current = window.requestAnimationFrame(drawFrame);
    return () => {
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
      }
    };
  }, [emitCameraState, getOrLoadImage]);

  // Hit-testing helper
  const hitTestNode = React.useCallback(
    (screenX: number, screenY: number): SimNode | null => {
      const cam = cameraRef.current;
      const cfg = physicsRef.current;
      const nodes = simNodesRef.current;
      let best: SimNode | null = null;
      let bestDist = Infinity;

      for (let i = nodes.length - 1; i >= 0; i--) {
        const node = nodes[i];
        const sx = (node.x ?? 0) * cam.zoom + cam.x;
        const sy = (node.y ?? 0) * cam.zoom + cam.y;
        const r =
          getNodeBaseRadius(node.data, node.degree) * cfg.nodeSizeScale * cam.zoom;
        const hitR = Math.max(r + 7, 15);
        const dist = Math.hypot(screenX - sx, screenY - sy);
        if (dist <= hitR && dist < bestDist) {
          best = node;
          bestDist = dist;
        }
      }

      return best;
    },
    [],
  );

  const handlePointerDown = React.useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>) => {
      if (event.button !== 0) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const sx = event.clientX - rect.left;
      const sy = event.clientY - rect.top;

      cameraAnimRef.current = null;
      pointerDownScreenRef.current = { x: sx, y: sy };
      dragMovedRef.current = false;
      dragPointerIdRef.current = event.pointerId;
      canvas.setPointerCapture(event.pointerId);

      const hit = hitTestNode(sx, sy);
      if (hit) {
        draggingNodeRef.current = hit;
        hit.fx = hit.x ?? 0;
        hit.fy = hit.y ?? 0;
        setCursorStyle('grabbing');
        requestDraw();
      } else {
        isPanningRef.current = true;
        panStartCameraRef.current = {
          x: cameraRef.current.x,
          y: cameraRef.current.y,
        };
        setCursorStyle('grabbing');
      }
    },
    [hitTestNode, requestDraw],
  );

  const handlePointerMove = React.useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const sx = event.clientX - rect.left;
      const sy = event.clientY - rect.top;

      const dragNode = draggingNodeRef.current;
      if (dragNode && dragPointerIdRef.current === event.pointerId) {
        const travel = Math.hypot(
          sx - pointerDownScreenRef.current.x,
          sy - pointerDownScreenRef.current.y,
        );
        if (!dragMovedRef.current && travel > 3.5) {
          dragMovedRef.current = true;
          simulationRef.current?.alphaTarget(0.3).restart();
        }
        const cam = cameraRef.current;
        dragNode.fx = (sx - cam.x) / cam.zoom;
        dragNode.fy = (sy - cam.y) / cam.zoom;
        requestDraw();
        return;
      }

      if (isPanningRef.current && dragPointerIdRef.current === event.pointerId) {
        const dx = sx - pointerDownScreenRef.current.x;
        const dy = sy - pointerDownScreenRef.current.y;
        if (!dragMovedRef.current && Math.hypot(dx, dy) > 3.5) {
          dragMovedRef.current = true;
        }
        const nextCam: CameraState = {
          x: panStartCameraRef.current.x + dx,
          y: panStartCameraRef.current.y + dy,
          zoom: cameraRef.current.zoom,
        };
        cameraRef.current = nextCam;
        emitCameraState(nextCam);
        requestDraw();
        return;
      }

      const hit = hitTestNode(sx, sy);
      const nextHoveredId = hit?.id ?? null;
      if (nextHoveredId !== hoveredIdRef.current) {
        hoveredIdRef.current = nextHoveredId;
        setHoveredNodeIdState(nextHoveredId);
        setCursorStyle(nextHoveredId ? 'pointer' : 'grab');
        onHoverNodeRef.current?.(hit?.data ?? null);
        requestDraw();
      }
    },
    [emitCameraState, hitTestNode, requestDraw],
  );

  const finishPointerInteraction = React.useCallback(
    (event: React.PointerEvent<HTMLCanvasElement>, isCancel = false) => {
      const canvas = canvasRef.current;
      if (
        canvas &&
        dragPointerIdRef.current === event.pointerId &&
        canvas.hasPointerCapture(event.pointerId)
      ) {
        canvas.releasePointerCapture(event.pointerId);
      }

      const dragNode = draggingNodeRef.current;
      if (dragNode) {
        dragNode.fx = null;
        dragNode.fy = null;
        draggingNodeRef.current = null;
        if (dragMovedRef.current) {
          simulationRef.current?.alphaTarget(0);
        } else if (!isCancel) {
          if (event.shiftKey && isSafeExternalUrl(dragNode.data.url)) {
            lastClickRef.current = null;
            onSelectNodeRef.current(dragNode.data);
            window.open(dragNode.data.url.trim(), '_blank', 'noopener,noreferrer');
          } else {
            const now = performance.now();
            const last = lastClickRef.current;
            if (last && last.id === dragNode.id && now - last.time < 340) {
              lastClickRef.current = null;
              onDoubleClickNodeRef.current(dragNode.data);
            } else {
              lastClickRef.current = { id: dragNode.id, time: now };
              onSelectNodeRef.current(dragNode.data);
            }
          }
        }
        setCursorStyle(hoveredIdRef.current ? 'pointer' : 'grab');
        requestDraw();
      } else if (isPanningRef.current) {
        isPanningRef.current = false;
        if (!dragMovedRef.current && !isCancel) {
          onSelectNodeRef.current(null);
        }
        setCursorStyle('grab');
        requestDraw();
      }

      dragPointerIdRef.current = null;
      dragMovedRef.current = false;
    },
    [requestDraw],
  );

  const handlePointerLeave = React.useCallback(() => {
    if (draggingNodeRef.current || isPanningRef.current) return;
    if (hoveredIdRef.current !== null) {
      hoveredIdRef.current = null;
      setHoveredNodeIdState(null);
      setCursorStyle('grab');
      onHoverNodeRef.current?.(null);
      requestDraw();
    }
  }, [requestDraw]);

  return (
    <div
      ref={containerRef}
      role="application"
      aria-label="Obsidian force-directed knowledge graph"
      data-active-brand={activeBrandId}
      data-node-count={graphData.nodes.length}
      data-link-count={graphData.links.length}
      data-hovered-node={hoveredNodeIdState ?? ''}
      data-selected-node={selectedNodeId ?? ''}
      className={className ?? 'relative h-full w-full overflow-hidden'}
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishPointerInteraction(e, false)}
        onPointerCancel={(e) => finishPointerInteraction(e, true)}
        onPointerLeave={handlePointerLeave}
        style={{ cursor: cursorStyle, touchAction: 'none' }}
        className="block h-full w-full select-none"
      />
    </div>
  );
});

export default ObsidianCanvasGraph;
