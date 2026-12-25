'use client';

import * as React from 'react';
import {
  ArrowUpRight,
  Code2,
  Compass,
  Crosshair,
  Globe2,
  Loader2,
  Radio,
  RotateCcw,
} from 'lucide-react';
import type {
  AnalyticsSnapshot,
  DataMode,
  RegionTrafficPoint,
  TimeframeKey,
  TrafficSourceName,
} from '@/lib/types';
import { cn, formatNumber, formatPercent } from '@/lib/utils';
import {
  MinimalCard,
  MinimalSectionGroup,
  MinimalStatStrip,
  MinimalStatusPill,
} from '@/components/ui/MinimalCard';
import { CountryFlag } from '@/components/ui/CountryFlag';
import {
  FacebookLogo,
  InstagramLogo,
  WhopLogo,
} from '@/components/icons/BrandLogos';

export interface WorldTrafficGlobeProps {
  traffic: AnalyticsSnapshot['traffic'];
  timeframe: TimeframeKey;
  dataMode: DataMode;
  siteUrl?: string;
  onOpenPixelSetup: () => void;
  onSendTestPing?: () => void;
  isSendingPing?: boolean;
  className?: string;
}

const TIMEFRAME_LABELS: Record<TimeframeKey, string> = {
  '1d': 'Últimas 24h',
  '7d': 'Últimos 7 dias',
  '30d': 'Últimos 30 dias',
  '1y': 'Último ano',
};

const SOURCE_DOT_CLASSES: Record<Exclude<TrafficSourceName, 'Instagram' | 'Facebook'>, string> = {
  Direto: 'bg-slate-500',
  Outros: 'bg-[#0EA5B7]',
};

const DEFAULT_FOCUS_COORDS: [number, number] = [-14.235, -51.925]; // Brasil
const BASE_COLOR: [number, number, number] = [0.95, 0.975, 1];
const MARKER_COLOR: [number, number, number] = [0.125, 0.32, 0.91];
const FOCUSED_MARKER_COLOR: [number, number, number] = [0.09, 0.3, 0.98];
const PULSE_START_COLOR: [number, number, number] = [0.28, 0.56, 1];
const FOCUSED_PULSE_START_COLOR: [number, number, number] = [0.16, 0.48, 1];
const PULSE_FADE_COLOR: [number, number, number] = [0.91, 0.95, 1];
const GLOW_COLOR: [number, number, number] = [0.8, 0.89, 1];
const ARC_COLOR: [number, number, number] = [0.36, 0.6, 0.98];

interface CobeMarker {
  location: [number, number];
  size: number;
  color?: [number, number, number];
}

interface CobeArc {
  from: [number, number];
  to: [number, number];
  color?: [number, number, number];
  progress?: [number, number];
}

interface CobeGlobeInstance {
  update: (state: Record<string, unknown>) => void;
  destroy: () => void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function parseTrackedSiteUrl(
  rawUrl?: string,
): { href: string; label: string } | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(
      /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`,
    );
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    const host = parsed.hostname.replace(/^www\./i, '');
    const path = parsed.pathname.replace(/\/+$/, '');
    return {
      href: parsed.toString(),
      label: `${host}${path}`,
    };
  } catch {
    return null;
  }
}

/**
 * Converts geographic (lat, lng) in degrees to exact cobe v2 spherical angles (phi, theta)
 * so the target coordinate rotates directly to face the camera at (0, 0, +1).
 */
function locationToAngles(lat: number, lng: number): [number, number] {
  const phi = Math.PI * 1.5 - (lng * Math.PI) / 180;
  const theta = clamp((lat * Math.PI) / 180, -Math.PI / 2.2, Math.PI / 2.2);
  return [phi, theta];
}

/**
 * Shortest signed angular distance between two angles in radians, in [-PI, PI].
 */
function shortestAngleDelta(from: number, to: number): number {
  const diff = to - from;
  return Math.atan2(Math.sin(diff), Math.cos(diff));
}

function computeMarkerSize(sharePct: number): number {
  return clamp(0.044 + (sharePct / 100) * 0.115, 0.042, 0.145);
}

function lerpColor(
  from: [number, number, number],
  to: [number, number, number],
  t: number,
): [number, number, number] {
  const k = clamp(t, 0, 1);
  return [
    from[0] + (to[0] - from[0]) * k,
    from[1] + (to[1] - from[1]) * k,
    from[2] + (to[2] - from[2]) * k,
  ];
}

/**
 * Builds layered 3D markers for cobe v2:
 * 1) Expanding outer radar signal halos (drawn underneath) that radiate & dissolve smoothly.
 * 2) Crisp solid core beacons (drawn on top) with staggered breathing & double-harmonic focus ping.
 * Intentionally omits `id` so cobe skips CSS anchor DOM mutations during 60fps updates.
 */
function buildAnimatedMarkers(
  regions: RegionTrafficPoint[],
  focusedCountryCode: string | null,
  elapsedSeconds: number,
): CobeMarker[] {
  if (regions.length === 0) return [];

  const activeRegions = regions.slice(0, 12);
  const pulseHalos: CobeMarker[] = [];
  const coreDots: CobeMarker[] = [];

  for (let idx = 0; idx < activeRegions.length; idx++) {
    const region = activeRegions[idx];
    const isFocused = focusedCountryCode === region.countryCode;
    const isLead = idx === 0 && !focusedCountryCode;
    const isHighlighted = isFocused || isLead;
    const baseSize = computeMarkerSize(region.sharePct);

    // Primary expanding radar signal wave
    const speed = isFocused ? 0.78 : isLead ? 0.62 : 0.48;
    const cycle1 = (elapsedSeconds * speed + idx * 0.21) % 1;
    const eased1 = 1 - Math.pow(1 - cycle1, 2.2);
    const maxRadius1 = clamp(
      baseSize * (isFocused ? 2.45 : isLead ? 2.2 : 1.95),
      0.085,
      0.21,
    );
    pulseHalos.push({
      location: [region.lat, region.lng],
      size: baseSize * 0.88 + (maxRadius1 - baseSize * 0.88) * eased1,
      color: lerpColor(
        isHighlighted ? FOCUSED_PULSE_START_COLOR : PULSE_START_COLOR,
        PULSE_FADE_COLOR,
        Math.pow(cycle1, 0.78),
      ),
    });

    // Secondary double-harmonic radar ping for focused or top lead country
    if (isHighlighted) {
      const cycle2 = (cycle1 + 0.5) % 1;
      const eased2 = 1 - Math.pow(1 - cycle2, 2.2);
      const maxRadius2 = clamp(baseSize * (isFocused ? 2.6 : 2.25), 0.1, 0.22);
      pulseHalos.push({
        location: [region.lat, region.lng],
        size: baseSize * 0.9 + (maxRadius2 - baseSize * 0.9) * eased2,
        color: lerpColor(
          FOCUSED_PULSE_START_COLOR,
          PULSE_FADE_COLOR,
          Math.pow(cycle2, 0.78),
        ),
      });
    }

    // Crisp breathing core beacon on top
    const harmonic = isFocused
      ? 1 +
        0.16 * Math.sin(elapsedSeconds * 4.2) +
        0.08 * Math.sin(elapsedSeconds * 8.4)
      : 1 + 0.13 * Math.sin(elapsedSeconds * 2.8 + idx * 1.15);

    coreDots.push({
      location: [region.lat, region.lng],
      size: clamp(
        baseSize * (isFocused ? 1.18 : 1) * harmonic,
        0.038,
        isFocused ? 0.155 : 0.145,
      ),
      color: isFocused ? FOCUSED_MARKER_COLOR : MARKER_COLOR,
    });
  }

  return [...pulseHalos, ...coreDots];
}

/**
 * Builds subtle traveling telemetry arcs between the primary hub and top active markets.
 */
function buildAnimatedArcs(
  regions: RegionTrafficPoint[],
  focusedCountryCode: string | null,
  elapsedSeconds: number,
): CobeArc[] {
  if (regions.length < 2) return [];

  const hub =
    (focusedCountryCode
      ? regions.find((r) => r.countryCode === focusedCountryCode)
      : null) ?? regions[0];
  if (!hub) return [];

  const peers = regions
    .filter((r) => r.countryCode !== hub.countryCode && r.visits > 0)
    .slice(0, 4);

  return peers.map((peer, idx) => {
    // Traveling signal pulse glides from 0 -> 1 with a short pause between sweeps
    const raw = (elapsedSeconds * 0.34 + idx * 0.27) % 1.35;
    const head = clamp(raw, 0, 1);
    const tail = clamp(raw - 0.36, 0, 1);
    return {
      from: [hub.lat, hub.lng],
      to: [peer.lat, peer.lng],
      color: ARC_COLOR,
      progress: [tail, head],
    };
  });
}

function projectToSvg(lat: number, lng: number): { x: number; y: number } {
  const latRad = (lat * Math.PI) / 180;
  const x = 160 + (lng / 180) * 124 * Math.cos(latRad);
  const y = 160 - (lat / 90) * 118;
  return { x, y };
}

function detectWebGLSupport(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const probe = document.createElement('canvas');
    const gl =
      probe.getContext('webgl2', { alpha: true }) ||
      probe.getContext('webgl', { alpha: true });
    return Boolean(gl);
  } catch {
    return false;
  }
}

interface GlobeFallbackSvgProps {
  regions: RegionTrafficPoint[];
  focusedCountryCode: string | null;
  onSelectRegion: (region: RegionTrafficPoint) => void;
}

function GlobeFallbackSvg({
  regions,
  focusedCountryCode,
  onSelectRegion,
}: GlobeFallbackSvgProps) {
  return (
    <div
      className="relative flex h-full w-full items-center justify-center rounded-full border border-slate-900/[0.06] bg-[radial-gradient(circle_at_35%_30%,#FFFFFF_0%,#F2F6FF_62%,#E5EEFF_100%)] shadow-[inset_0_2px_22px_rgba(32,82,232,0.08)]"
      role="img"
      aria-label="Mapa global de tráfego por região"
    >
      <svg
        viewBox="0 0 320 320"
        className="h-full w-full"
        aria-hidden="false"
      >
        <defs>
          <radialGradient id="jvrgGlobeFill" cx="38%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="65%" stopColor="#F3F7FF" />
            <stop offset="100%" stopColor="#E1ECFF" />
          </radialGradient>
          <clipPath id="jvrgGlobeClip">
            <circle cx="160" cy="160" r="134" />
          </clipPath>
        </defs>

        <circle
          cx="160"
          cy="160"
          r="134"
          fill="url(#jvrgGlobeFill)"
          stroke="rgba(32, 82, 232, 0.14)"
          strokeWidth="1"
        />

        <g clipPath="url(#jvrgGlobeClip)" stroke="rgba(32, 82, 232, 0.1)" fill="none">
          <ellipse cx="160" cy="160" rx="134" ry="44" />
          <ellipse cx="160" cy="160" rx="134" ry="88" />
          <ellipse cx="160" cy="160" rx="48" ry="134" />
          <ellipse cx="160" cy="160" rx="96" ry="134" />
          <line x1="26" y1="160" x2="294" y2="160" />
          <line x1="160" y1="26" x2="160" y2="294" />
        </g>

        <g clipPath="url(#jvrgGlobeClip)">
          {regions.map((region, idx) => {
            const { x, y } = projectToSvg(region.lat, region.lng);
            const isFocused = focusedCountryCode === region.countryCode;
            const isLead = idx === 0 && !focusedCountryCode;
            const radius = clamp(4 + (region.sharePct / 100) * 6, 4, 10);
            const dur = isFocused ? '1.8s' : '2.6s';
            const begin = `${(idx * 0.35).toFixed(2)}s`;
            return (
              <g
                key={region.countryCode}
                className="cursor-pointer"
                onClick={() => onSelectRegion(region)}
              >
                <circle
                  cx={x}
                  cy={y}
                  r={radius}
                  fill="none"
                  stroke="#2052E8"
                  strokeWidth="1.4"
                  opacity="0.6"
                >
                  <animate
                    attributeName="r"
                    from={String(radius)}
                    to={String(radius + (isFocused ? 18 : 13))}
                    dur={dur}
                    begin={begin}
                    repeatCount="indefinite"
                  />
                  <animate
                    attributeName="opacity"
                    from="0.65"
                    to="0"
                    dur={dur}
                    begin={begin}
                    repeatCount="indefinite"
                  />
                </circle>
                {isFocused || isLead ? (
                  <circle
                    cx={x}
                    cy={y}
                    r={radius}
                    fill="none"
                    stroke="#3B82F6"
                    strokeWidth="1.1"
                    opacity="0.5"
                  >
                    <animate
                      attributeName="r"
                      from={String(radius)}
                      to={String(radius + 20)}
                      dur={dur}
                      begin={`${(idx * 0.35 + 0.9).toFixed(2)}s`}
                      repeatCount="indefinite"
                    />
                    <animate
                      attributeName="opacity"
                      from="0.5"
                      to="0"
                      dur={dur}
                      begin={`${(idx * 0.35 + 0.9).toFixed(2)}s`}
                      repeatCount="indefinite"
                    />
                  </circle>
                ) : null}
                <circle
                  cx={x}
                  cy={y}
                  r={radius}
                  fill="#2052E8"
                  fillOpacity={isFocused ? 1 : 0.88}
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                >
                  <title>{`${region.countryName}: ${formatPercent(region.sharePct, 1)}`}</title>
                </circle>
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}

export function WorldTrafficGlobe({
  traffic,
  timeframe,
  dataMode,
  siteUrl,
  onOpenPixelSetup,
  onSendTestPing,
  isSendingPing = false,
  className,
}: WorldTrafficGlobeProps) {
  const trackedSite = React.useMemo(
    () => parseTrackedSiteUrl(siteUrl),
    [siteUrl],
  );
  const visibleRegions = React.useMemo(
    () => traffic.regions.slice(0, 7),
    [traffic.regions],
  );

  const [focusedCountryCode, setFocusedCountryCode] = React.useState<string | null>(
    null,
  );
  const [isDragging, setIsDragging] = React.useState(false);
  const [webglUnavailable, setWebglUnavailable] = React.useState(false);

  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const canvasHostRef = React.useRef<HTMLDivElement | null>(null);
  const globeRef = React.useRef<CobeGlobeInstance | null>(null);

  const initialAngles = React.useMemo(() => {
    const lead = visibleRegions[0];
    return lead
      ? locationToAngles(lead.lat, lead.lng)
      : locationToAngles(DEFAULT_FOCUS_COORDS[0], DEFAULT_FOCUS_COORDS[1]);
    // Only compute initial starting pose once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const phiRef = React.useRef<number>(initialAngles[0]);
  const thetaRef = React.useRef<number>(initialAngles[1]);
  const targetPhiRef = React.useRef<number | null>(null);
  const targetThetaRef = React.useRef<number | null>(null);
  const isPointerDownRef = React.useRef<boolean>(false);
  const lastPointerRef = React.useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const regionsRef = React.useRef<RegionTrafficPoint[]>(traffic.regions);
  const focusedCodeRef = React.useRef<string | null>(null);

  // Keep focused country valid if regions change across timeframes or modes
  const focusedRegion = React.useMemo<RegionTrafficPoint | null>(() => {
    if (visibleRegions.length === 0) return null;
    if (focusedCountryCode) {
      const match = visibleRegions.find(
        (r) => r.countryCode === focusedCountryCode,
      );
      if (match) return match;
    }
    return visibleRegions[0] ?? null;
  }, [visibleRegions, focusedCountryCode]);

  const isExplicitFocus = Boolean(
    focusedCountryCode &&
      visibleRegions.some((r) => r.countryCode === focusedCountryCode),
  );

  // Keep refs synced for the 60fps requestAnimationFrame signal loop without recreating WebGL
  React.useEffect(() => {
    regionsRef.current = traffic.regions;
    focusedCodeRef.current = isExplicitFocus ? focusedCountryCode : null;
  }, [traffic.regions, focusedCountryCode, isExplicitFocus]);

  // Mount & animate cobe v2 WebGL globe strictly on client inside useEffect
  React.useEffect(() => {
    const container = containerRef.current;
    const host = canvasHostRef.current;
    if (!container || !host) return;

    if (!detectWebGLSupport()) {
      setWebglUnavailable(true);
      return;
    }

    let disposed = false;
    let frameId = 0;
    let resizeObserver: ResizeObserver | null = null;
    let startTimestamp = 0;
    let lastTimestamp = 0;

    const getCanvasSize = () => {
      const rect = container.getBoundingClientRect();
      return Math.max(260, Math.round(rect.width || 420));
    };

    const init = async () => {
      try {
        const cobeModule = await import('cobe');
        if (disposed) return;

        const createGlobe = cobeModule.default;
        const canvas = document.createElement('canvas');
        canvas.className = 'block h-full w-full';
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        canvas.setAttribute(
          'aria-label',
          'Globo 3D interativo de tráfego global do site',
        );

        host.replaceChildren(canvas);

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        let currentSize = getCanvasSize();

        const globe = createGlobe(canvas, {
          devicePixelRatio: dpr,
          width: currentSize,
          height: currentSize,
          phi: phiRef.current,
          theta: thetaRef.current,
          dark: 0,
          diffuse: 1.4,
          mapSamples: 22000,
          mapBrightness: 7.5,
          baseColor: BASE_COLOR,
          markerColor: MARKER_COLOR,
          glowColor: GLOW_COLOR,
          arcColor: ARC_COLOR,
          arcWidth: 0.52,
          arcHeight: 0.2,
          markerElevation: 0.018,
          scale: 1.04,
          opacity: 1,
          markers: buildAnimatedMarkers(
            regionsRef.current,
            focusedCodeRef.current,
            0,
          ),
          arcs: buildAnimatedArcs(
            regionsRef.current,
            focusedCodeRef.current,
            0,
          ),
          context: {
            alpha: true,
            antialias: true,
          },
        }) as CobeGlobeInstance;

        if (disposed) {
          globe.destroy();
          host.replaceChildren();
          return;
        }

        globeRef.current = globe;
        setWebglUnavailable(false);

        if (typeof ResizeObserver !== 'undefined') {
          resizeObserver = new ResizeObserver((entries) => {
            const entry = entries[0];
            if (!entry || disposed || !globeRef.current) return;
            const nextSize = Math.max(260, Math.round(entry.contentRect.width));
            if (Math.abs(nextSize - currentSize) >= 2) {
              currentSize = nextSize;
              globeRef.current.update({
                width: currentSize,
                height: currentSize,
              });
            }
          });
          resizeObserver.observe(container);
        }

        const tick = (timestamp: number) => {
          if (disposed || !globeRef.current) return;
          if (startTimestamp === 0) {
            startTimestamp = timestamp;
          }
          const elapsedSeconds = (timestamp - startTimestamp) / 1000;
          const dt =
            lastTimestamp > 0
              ? Math.min((timestamp - lastTimestamp) / 1000, 0.05)
              : 1 / 60;
          lastTimestamp = timestamp;

          if (!isPointerDownRef.current) {
            if (
              targetPhiRef.current !== null &&
              targetThetaRef.current !== null
            ) {
              const easing = 1 - Math.exp(-dt * 6.5);
              const dPhi = shortestAngleDelta(
                phiRef.current,
                targetPhiRef.current,
              );
              const dTheta = targetThetaRef.current - thetaRef.current;

              phiRef.current += dPhi * easing;
              thetaRef.current += dTheta * easing;
            } else {
              // Gentle continuous auto-rotation when idle
              phiRef.current += dt * 0.22;
            }
          }

          globeRef.current.update({
            phi: phiRef.current,
            theta: thetaRef.current,
            markers: buildAnimatedMarkers(
              regionsRef.current,
              focusedCodeRef.current,
              elapsedSeconds,
            ),
            arcs: buildAnimatedArcs(
              regionsRef.current,
              focusedCodeRef.current,
              elapsedSeconds,
            ),
          });

          frameId = window.requestAnimationFrame(tick);
        };

        frameId = window.requestAnimationFrame(tick);
      } catch {
        if (!disposed) {
          setWebglUnavailable(true);
        }
      }
    };

    void init();

    return () => {
      disposed = true;
      if (frameId) {
        window.cancelAnimationFrame(frameId);
      }
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
      if (globeRef.current) {
        try {
          globeRef.current.destroy();
        } catch {
          // Ignore cleanup errors if WebGL context was already lost
        }
        globeRef.current = null;
      }
      host.replaceChildren();
    };
  }, []);

  const handleSelectRegion = React.useCallback((region: RegionTrafficPoint) => {
    const [nextPhi, nextTheta] = locationToAngles(region.lat, region.lng);
    targetPhiRef.current = nextPhi;
    targetThetaRef.current = nextTheta;
    setFocusedCountryCode(region.countryCode);
  }, []);

  const handleResumeAutoRotate = React.useCallback(() => {
    targetPhiRef.current = null;
    targetThetaRef.current = null;
    setFocusedCountryCode(null);
  }, []);

  const handlePointerDown = React.useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (webglUnavailable) return;
      isPointerDownRef.current = true;
      targetPhiRef.current = null;
      targetThetaRef.current = null;
      setFocusedCountryCode(null);
      setIsDragging(true);
      lastPointerRef.current = { x: event.clientX, y: event.clientY };
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Ignore if pointer capture is unsupported
      }
    },
    [webglUnavailable],
  );

  const handlePointerMove = React.useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!isPointerDownRef.current) return;
      const dx = event.clientX - lastPointerRef.current.x;
      const dy = event.clientY - lastPointerRef.current.y;
      lastPointerRef.current = { x: event.clientX, y: event.clientY };

      phiRef.current += dx * 0.0085;
      thetaRef.current = clamp(
        thetaRef.current + dy * 0.0065,
        -Math.PI / 2.2,
        Math.PI / 2.2,
      );
    },
    [],
  );

  const handlePointerUpOrCancel = React.useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!isPointerDownRef.current) return;
      isPointerDownRef.current = false;
      setIsDragging(false);
      try {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Ignore
      }
    },
    [],
  );

  const isEmptyLive = dataMode === 'live' && traffic.totalVisits === 0;
  const activeRegionsCount = React.useMemo(
    () => traffic.regions.filter((r) => r.visits > 0).length,
    [traffic.regions],
  );

  const normalizedSources = React.useMemo(() => {
    if (traffic.topSources.length > 0) {
      return traffic.topSources;
    }
    const defaults: TrafficSourceName[] = [
      'Instagram',
      'Facebook',
      'Direto',
      'Outros',
    ];
    return defaults.map((source) => ({ source, visits: 0, sharePct: 0 }));
  }, [traffic.topSources]);

  const visitsDeltaHint = React.useMemo(() => {
    if (!Number.isFinite(traffic.visitsDeltaPct) || traffic.visitsDeltaPct === 0) {
      return undefined;
    }
    const sign = traffic.visitsDeltaPct > 0 ? '+' : '';
    return `${sign}${formatPercent(traffic.visitsDeltaPct, 1)}`;
  }, [traffic.visitsDeltaPct]);

  const statItems = React.useMemo(
    () => [
      {
        id: 'total-visits',
        label: 'Visitas no Site',
        value: formatNumber(traffic.totalVisits, 'pt-BR'),
        hint: visitsDeltaHint,
        tone:
          traffic.visitsDeltaPct > 0
            ? ('green' as const)
            : traffic.visitsDeltaPct < 0
              ? ('rose' as const)
              : undefined,
      },
      {
        id: 'unique-visitors',
        label: 'Visitantes Únicos',
        value: formatNumber(traffic.uniqueVisitors, 'pt-BR'),
      },
      {
        id: 'active-regions',
        label: 'Regiões Ativas',
        value: formatNumber(activeRegionsCount, 'pt-BR'),
        hint:
          visibleRegions[0] && visibleRegions[0].visits > 0
            ? `Líder: ${visibleRegions[0].countryName}`
            : undefined,
      },
    ],
    [
      traffic.totalVisits,
      traffic.uniqueVisitors,
      traffic.visitsDeltaPct,
      visitsDeltaHint,
      activeRegionsCount,
      visibleRegions,
    ],
  );

  return (
    <MinimalCard
      padding="md"
      className={cn('flex flex-col gap-5', className)}
      aria-label="Tráfego Global do Site"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[16px] font-semibold tracking-[-0.025em] text-[#141519] sm:text-[17px]">
              Tráfego Global do Site
            </h2>
            {trackedSite ? (
              <a
                href={trackedSite.href}
                target="_blank"
                rel="noopener noreferrer"
                title={`Abrir ${trackedSite.href}`}
                className="inline-flex max-w-[220px] items-center gap-1 rounded-full border border-slate-900/[0.08] bg-white/75 px-2.5 py-0.5 text-[11px] font-medium text-[#2052E8] shadow-[0_2px_8px_rgba(14,32,96,0.04)] transition-colors hover:border-[#2052E8]/30 hover:bg-[#EEF4FF]/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2052E8]/30"
              >
                <span className="truncate">{trackedSite.label}</span>
                <ArrowUpRight className="h-3 w-3 shrink-0" aria-hidden="true" />
              </a>
            ) : null}
          </div>
          <p className="mt-0.5 text-[12.5px] leading-snug text-slate-500">
            Acessos por região &amp; finalizações sincronizadas com Whop
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <MinimalStatusPill
            tone="green"
            className="gap-1.5 px-2.5 py-1 text-[10.5px] normal-case tracking-[-0.005em]"
          >
            <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
              {traffic.liveOnlineEstimate > 0 ? (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#147A4B]/55" />
              ) : null}
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#147A4B]" />
            </span>
            <span className="tabular-nums">
              {formatNumber(traffic.liveOnlineEstimate, 'pt-BR')} online agora
            </span>
          </MinimalStatusPill>

          <button
            type="button"
            onClick={onOpenPixelSetup}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-900/[0.08] bg-white/75 px-3 py-1.5 text-[11.5px] font-medium text-slate-700 transition-colors hover:border-slate-900/[0.14] hover:bg-white hover:text-[#141519] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2052E8]/30"
          >
            <Code2 className="h-3.5 w-3.5 text-[#2052E8]" aria-hidden="true" />
            <span>Configurar Pixel</span>
          </button>
        </div>
      </div>

      {/* Main 2-column responsive layout */}
      <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-[minmax(380px,1.22fr)_minmax(0,1fr)]">
        {/* Left Column: Hero Interactive 3D WebGL World Globe */}
        <div className="flex flex-col items-center justify-center">
          <div
            ref={containerRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUpOrCancel}
            onPointerCancel={handlePointerUpOrCancel}
            className={cn(
              'relative mx-auto aspect-square w-full max-w-[460px] min-h-[340px] touch-none select-none sm:min-h-[400px]',
              !webglUnavailable &&
                (isDragging ? 'cursor-grabbing' : 'cursor-grab'),
            )}
          >
            {/* Atmospheric sky-cobalt radial halo behind the 3D sphere */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-2 rounded-full bg-[radial-gradient(circle,rgba(59,130,246,0.17)_0%,rgba(191,219,254,0.24)_45%,rgba(238,244,255,0.08)_69%,rgba(255,255,255,0)_79%)]"
            />

            {/* Delicate orbital dashed telemetry ring softly framing the globe */}
            <svg
              aria-hidden="true"
              viewBox="0 0 460 460"
              className="pointer-events-none absolute inset-0 h-full w-full"
            >
              <circle
                cx="230"
                cy="230"
                r="212"
                fill="none"
                stroke="rgba(32, 82, 232, 0.14)"
                strokeWidth="1"
                strokeDasharray="3 6"
              />
              <circle
                cx="230"
                cy="230"
                r="222"
                fill="none"
                stroke="rgba(32, 82, 232, 0.06)"
                strokeWidth="1"
              />
              {/* Subtle cardinal telemetry ticks */}
              <g stroke="rgba(32, 82, 232, 0.24)" strokeWidth="1.25" strokeLinecap="round">
                <line x1="230" y1="10" x2="230" y2="18" />
                <line x1="230" y1="442" x2="230" y2="450" />
                <line x1="10" y1="230" x2="18" y2="230" />
                <line x1="442" y1="230" x2="450" y2="230" />
              </g>
              <circle cx="380" cy="80" r="2.2" fill="#2052E8" opacity="0.35" />
              <circle cx="80" cy="380" r="1.8" fill="#147A4B" opacity="0.35" />
            </svg>

            {webglUnavailable ? (
              <div className="relative h-full w-full p-5">
                <GlobeFallbackSvg
                  regions={visibleRegions}
                  focusedCountryCode={
                    isExplicitFocus ? focusedCountryCode : null
                  }
                  onSelectRegion={handleSelectRegion}
                />
              </div>
            ) : (
              <div ref={canvasHostRef} className="relative h-full w-full" />
            )}

            {/* Top-left micro-telemetry badge */}
            <div className="pointer-events-none absolute left-1.5 top-1.5 inline-flex items-center gap-1.5 rounded-full border border-slate-900/[0.06] bg-white/82 px-2.5 py-1 text-[10px] font-semibold tracking-[0.02em] text-slate-600 shadow-[0_4px_14px_rgba(14,32,96,0.06)] backdrop-blur-sm">
              <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                {!isEmptyLive ? (
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#2052E8]/60" />
                ) : null}
                <span
                  className={cn(
                    'relative inline-flex h-2 w-2 rounded-full',
                    !isEmptyLive ? 'bg-[#2052E8]' : 'bg-slate-300',
                  )}
                />
              </span>
              <span>Sinal global ao vivo</span>
            </div>

            {/* Top-right rotation / focus-leader control */}
            {!webglUnavailable ? (
              isExplicitFocus ? (
                <button
                  type="button"
                  onClick={handleResumeAutoRotate}
                  onPointerDown={(e) => e.stopPropagation()}
                  title="Voltar à rotação contínua"
                  className="absolute right-1.5 top-1.5 inline-flex cursor-pointer items-center gap-1 rounded-full border border-slate-900/[0.08] bg-white/88 px-2.5 py-1 text-[10.5px] font-medium text-slate-600 shadow-[0_4px_14px_rgba(14,32,96,0.06)] backdrop-blur-sm transition-colors hover:border-[#2052E8]/35 hover:text-[#2052E8]"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>Girar</span>
                </button>
              ) : visibleRegions[0] && !isEmptyLive ? (
                <button
                  type="button"
                  onClick={() => handleSelectRegion(visibleRegions[0])}
                  onPointerDown={(e) => e.stopPropagation()}
                  title={`Focar em ${visibleRegions[0].countryName}`}
                  className="absolute right-1.5 top-1.5 inline-flex cursor-pointer items-center gap-1 rounded-full border border-slate-900/[0.08] bg-white/88 px-2.5 py-1 text-[10.5px] font-medium text-slate-600 shadow-[0_4px_14px_rgba(14,32,96,0.06)] backdrop-blur-sm transition-colors hover:border-[#2052E8]/35 hover:text-[#2052E8]"
                >
                  <Crosshair className="h-3 w-3 text-[#2052E8]" aria-hidden="true" />
                  <span>Focar líder</span>
                </button>
              ) : null
            ) : null}
          </div>

          {/* Floating focused-country HUD pill with synchronized live radar signal */}
          <div className="mt-2.5 flex min-h-[38px] items-center justify-center">
            {focusedRegion && !isEmptyLive ? (
              <div
                className={cn(
                  'inline-flex max-w-full flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-full border px-3.5 py-1.5 text-[11.5px] backdrop-blur-md transition-all',
                  isExplicitFocus
                    ? 'border-[#2052E8]/30 bg-[#EEF4FF]/92 text-[#141519] shadow-[0_8px_24px_rgba(32,82,232,0.14)]'
                    : 'border-slate-900/[0.08] bg-white/82 text-slate-700 shadow-[0_6px_18px_rgba(14,32,96,0.06)]',
                )}
              >
                <span className="inline-flex shrink-0 items-center gap-1.5 text-[10.5px] font-semibold text-[#2052E8]">
                  <span
                    className="relative flex h-2 w-2 shrink-0"
                    aria-hidden="true"
                  >
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#2052E8]/65" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-[#2052E8]" />
                  </span>
                  <span>Sinal ativo</span>
                </span>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <CountryFlag
                  code={focusedRegion.countryCode}
                  label={focusedRegion.countryName}
                  size="sm"
                  shape="circle"
                />
                <span className="truncate font-semibold text-[#141519]">
                  {focusedRegion.countryName}
                </span>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span className="shrink-0 tabular-nums text-slate-600">
                  {formatPercent(focusedRegion.sharePct, 1)}
                </span>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span className="inline-flex shrink-0 items-center gap-1.5 font-semibold tabular-nums text-[#147A4B]">
                  <WhopLogo variant="badge" size={14} />
                  <span>
                    {formatNumber(focusedRegion.whopCheckouts, 'pt-BR')} Whop
                  </span>
                </span>
              </div>
            ) : (
              <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-900/[0.06] bg-white/75 px-3 py-1.5 text-[11px] text-slate-500 backdrop-blur-sm">
                <Compass className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span>Arraste para explorar o globo em 3D</span>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Regional Traffic Table + Source Mix */}
        <div className="flex min-w-0 flex-col gap-3.5">
          <MinimalSectionGroup
            title="ACESSOS POR REGIÃO"
            meta={TIMEFRAME_LABELS[timeframe]}
            divided={!isEmptyLive}
          >
            {isEmptyLive || visibleRegions.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-5 py-8 text-center">
                <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full border border-[#2052E8]/15 bg-[#EEF4FF] text-[#2052E8]">
                  <Globe2 className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="text-[13.5px] font-semibold tracking-[-0.015em] text-[#141519]">
                  Nenhum acesso registrado neste período
                </p>
                <p className="mt-1 max-w-[300px] text-[12px] leading-relaxed text-slate-500">
                  Instale o pixel leve no seu site para mapear países em tempo
                  real e cruzar visitas com finalizações na Whop.
                </p>

                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={onOpenPixelSetup}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#141519] px-3.5 py-2 text-[12px] font-medium text-white transition-colors hover:bg-[#2052E8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2052E8]/40"
                  >
                    <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Instalar Pixel no Site</span>
                  </button>

                  {onSendTestPing ? (
                    <button
                      type="button"
                      onClick={onSendTestPing}
                      disabled={isSendingPing}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-900/[0.1] bg-white px-3.5 py-2 text-[12px] font-medium text-slate-700 transition-colors hover:border-[#2052E8]/35 hover:text-[#2052E8] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isSendingPing ? (
                        <Loader2
                          className="h-3.5 w-3.5 animate-spin text-[#2052E8]"
                          aria-hidden="true"
                        />
                      ) : (
                        <Radio
                          className="h-3.5 w-3.5 text-[#147A4B]"
                          aria-hidden="true"
                        />
                      )}
                      <span>
                        {isSendingPing ? 'Enviando ping...' : 'Testar Ping Agora'}
                      </span>
                    </button>
                  ) : null}
                </div>
              </div>
            ) : (
              visibleRegions.map((region, idx) => {
                const isSelected =
                  isExplicitFocus && focusedCountryCode === region.countryCode;
                const showLiveBeacon =
                  region.visits > 0 &&
                  (isSelected || (!isExplicitFocus && idx === 0));
                const barWidth = clamp(region.sharePct, 2, 100);

                return (
                  <button
                    key={region.countryCode}
                    type="button"
                    onClick={() => handleSelectRegion(region)}
                    aria-pressed={isSelected}
                    className={cn(
                      'group w-full cursor-pointer px-3.5 py-2.5 text-left transition-colors hover:bg-slate-50/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2052E8]/30',
                      isSelected && 'bg-[#EEF4FF]/60',
                    )}
                  >
                    <div className="flex items-center justify-between gap-3">
                      {/* Country flag + name + region subtitle */}
                      <div className="flex min-w-0 items-center gap-2.5">
                        <CountryFlag
                          code={region.countryCode}
                          label={region.countryName}
                          size="md"
                          shape="rect"
                          className={cn(
                            'transition-shadow',
                            isSelected && 'ring-2 ring-[#2052E8] ring-offset-1',
                          )}
                        />

                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-[13px] font-semibold leading-tight tracking-[-0.015em] text-[#141519]">
                              {region.countryName}
                            </span>
                            {showLiveBeacon ? (
                              <span
                                className="relative flex h-2 w-2 shrink-0"
                                title="Sinal ativo no globo"
                                aria-hidden="true"
                              >
                                <span
                                  className={cn(
                                    'absolute inline-flex h-full w-full animate-ping rounded-full',
                                    isSelected
                                      ? 'bg-[#2052E8]/65'
                                      : 'bg-[#147A4B]/60',
                                  )}
                                />
                                <span
                                  className={cn(
                                    'relative inline-flex h-2 w-2 rounded-full',
                                    isSelected
                                      ? 'bg-[#2052E8]'
                                      : 'bg-[#147A4B]',
                                  )}
                                />
                              </span>
                            ) : null}
                          </div>
                          <div className="mt-0.5 truncate text-[11px] leading-tight text-slate-400">
                            {region.regionLabel}
                          </div>
                        </div>
                      </div>

                      {/* Right metrics: visits, share %, Whop checkouts */}
                      <div className="flex shrink-0 items-center gap-2.5">
                        <div className="text-right tabular-nums">
                          <div className="text-[12.5px] font-semibold leading-tight text-[#141519]">
                            {formatNumber(region.visits, 'pt-BR')}
                          </div>
                          <div className="mt-0.5 text-[10.5px] font-medium leading-tight text-slate-400">
                            {formatPercent(region.sharePct, 1)}
                          </div>
                        </div>

                        <MinimalStatusPill
                          tone={region.whopCheckouts > 0 ? 'green' : 'slate'}
                          className="min-w-[82px] justify-center gap-1.5 py-1 tabular-nums normal-case tracking-normal"
                        >
                          <WhopLogo variant="badge" size={14} />
                          <span>
                            {formatNumber(region.whopCheckouts, 'pt-BR')} Whop
                          </span>
                        </MinimalStatusPill>
                      </div>
                    </div>

                    {/* Subtle 3px cobalt share bar */}
                    <div className="mt-2 h-[3px] w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all duration-300',
                          isSelected ? 'bg-[#2052E8]' : 'bg-[#2052E8]/70 group-hover:bg-[#2052E8]',
                        )}
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                  </button>
                );
              })
            )}
          </MinimalSectionGroup>

          {/* Compact Origem do Tráfego pill strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-slate-900/[0.06] bg-white/62 px-3.5 py-2.5 backdrop-blur-sm">
            <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-400">
              Origem do Tráfego
            </span>

            <div className="flex flex-wrap items-center gap-1.5">
              {normalizedSources.map((item) => (
                <span
                  key={item.source}
                  title={`${item.source}: ${formatNumber(item.visits, 'pt-BR')} visitas (${formatPercent(item.sharePct, 1)})`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-900/[0.06] bg-white/85 px-2.5 py-1 text-[11px] font-medium text-slate-700"
                >
                  {item.source === 'Instagram' ? (
                    <InstagramLogo size={14} />
                  ) : item.source === 'Facebook' ? (
                    <FacebookLogo size={14} />
                  ) : (
                    <span
                      aria-hidden="true"
                      className={cn(
                        'h-1.5 w-1.5 shrink-0 rounded-full',
                        SOURCE_DOT_CLASSES[item.source],
                      )}
                    />
                  )}
                  <span>{item.source}</span>
                  <span className="font-semibold tabular-nums text-[#141519]">
                    {formatPercent(item.sharePct, 0)}
                  </span>
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom 3-column open stat strip */}
      <MinimalStatStrip items={statItems} columns={3} divided />
    </MinimalCard>
  );
}

export default WorldTrafficGlobe;
