'use client';

import * as React from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type ActiveDotProps,
  type DotItemDotProps,
  type TooltipContentProps,
} from 'recharts';
import { ART_TOKENS } from '@/lib/art-system';
import type { DataMode, FunnelStats, WeeklyPoint } from '@/lib/types';
import { cn, formatNumber } from '@/lib/utils';

export interface CloudAreaChartProps {
  weeklySeries: WeeklyPoint[];
  stats: FunnelStats;
  dataMode: DataMode;
  className?: string;
}

interface CloudChartPoint extends WeeklyPoint {
  viewsNorm: number;
  salesNorm: number;
}

const COBALT_VIEWS = ART_TOKENS.colors.cobalt;
const SOLAR_SALES = ART_TOKENS.colors.solarOrange;
const LAVENDER_MIST = ART_TOKENS.colors.lavender;
const SUNLIT_MIST = ART_TOKENS.colors.sunlitGold;

const VIEWS_WEIGHTS = [0.1, 0.15, 0.22, 0.25, 0.28];
const SALES_WEIGHTS = [0.125, 0.22, 0.185, 0.22, 0.25];
const DEFAULT_WEEKS = ['W1', 'W2', 'W3', 'W4', 'W5'];

function distributeTotal(total: number, weights: number[]): number[] {
  if (total <= 0) return weights.map(() => 0);
  const raw = weights.map((w) => Math.floor(total * w));
  let remainder = Math.round(total) - raw.reduce((acc, v) => acc + v, 0);
  for (let i = raw.length - 1; i >= 0 && remainder > 0; i -= 1) {
    raw[i] += 1;
    remainder -= 1;
  }
  return raw;
}

function buildChartPoints(
  weeklySeries: WeeklyPoint[],
  stats: FunnelStats,
  dataMode: DataMode,
): { points: CloudChartPoint[]; isEmpty: boolean } {
  const basePoints: WeeklyPoint[] =
    weeklySeries.length > 0
      ? weeklySeries
      : DEFAULT_WEEKS.map((week) => ({ week, views: 0, sales: 0, bioClicks: 0 }));

  const hasActivity =
    stats.views > 0 || stats.whopSales > 0 || stats.bioClicks > 0;

  let resolved: WeeklyPoint[];

  if (dataMode === 'live') {
    if (!hasActivity) {
      resolved = basePoints.map((pt) => ({
        week: pt.week,
        views: 0,
        sales: 0,
        bioClicks: 0,
      }));
    } else {
      const viewsDist = distributeTotal(stats.views, VIEWS_WEIGHTS);
      const salesDist = distributeTotal(stats.whopSales, SALES_WEIGHTS);
      const bioDist = distributeTotal(stats.bioClicks, VIEWS_WEIGHTS);
      resolved = basePoints.map((pt, idx) => ({
        week: pt.week,
        views: viewsDist[idx] ?? 0,
        sales: salesDist[idx] ?? 0,
        bioClicks: bioDist[idx] ?? 0,
      }));
    }
  } else {
    const rawViewsSum = basePoints.reduce((acc, pt) => acc + pt.views, 0);
    const rawSalesSum = basePoints.reduce((acc, pt) => acc + pt.sales, 0);
    const rawBioSum = basePoints.reduce((acc, pt) => acc + pt.bioClicks, 0);

    const fallbackViews = distributeTotal(stats.views, VIEWS_WEIGHTS);
    const fallbackSales = distributeTotal(stats.whopSales, SALES_WEIGHTS);
    const fallbackBio = distributeTotal(stats.bioClicks, VIEWS_WEIGHTS);

    resolved = basePoints.map((pt, idx) => {
      const views =
        rawViewsSum > 0 && stats.views === rawViewsSum
          ? pt.views
          : rawViewsSum > 0
            ? Math.round((pt.views / rawViewsSum) * stats.views)
            : fallbackViews[idx] ?? 0;

      const sales =
        rawSalesSum > 0 && stats.whopSales === rawSalesSum
          ? pt.sales
          : rawSalesSum > 0
            ? Math.round((pt.sales / rawSalesSum) * stats.whopSales)
            : fallbackSales[idx] ?? 0;

      const bioClicks =
        rawBioSum > 0 && stats.bioClicks === rawBioSum
          ? pt.bioClicks
          : rawBioSum > 0
            ? Math.round((pt.bioClicks / rawBioSum) * stats.bioClicks)
            : fallbackBio[idx] ?? 0;

      return {
        week: pt.week,
        views,
        sales,
        bioClicks,
      };
    });
  }

  const maxViews = Math.max(...resolved.map((pt) => pt.views), 0);
  const maxSales = Math.max(...resolved.map((pt) => pt.sales), 0);
  const isEmpty = maxViews === 0 && maxSales === 0;

  const points: CloudChartPoint[] = resolved.map((pt) => ({
    ...pt,
    viewsNorm:
      maxViews > 0 ? Math.round((pt.views / maxViews) * 90 * 10) / 10 : 0,
    salesNorm:
      maxSales > 0 ? Math.round((pt.sales / maxSales) * 68 * 10) / 10 : 0,
  }));

  return { points, isEmpty };
}

interface CloudPuffDotConfig {
  color: string;
  haloId: string;
  isActive?: boolean;
}

function renderCloudPuffDot(
  cx: number | undefined,
  cy: number | undefined,
  key: string,
  config: CloudPuffDotConfig,
): React.ReactNode {
  if (
    typeof cx !== 'number' ||
    typeof cy !== 'number' ||
    !Number.isFinite(cx) ||
    !Number.isFinite(cy)
  ) {
    return null;
  }

  const outerRadius = config.isActive ? 20 : 14.5;
  const mistRadius = config.isActive ? 10.5 : 7.5;
  const coreRadius = config.isActive ? 4.75 : 3.6;

  return (
    <g key={key} style={{ pointerEvents: 'none' }}>
      <circle cx={cx} cy={cy} r={outerRadius} fill={`url(#${config.haloId})`} />
      <circle cx={cx} cy={cy} r={mistRadius} fill="#ffffff" fillOpacity={0.8} />
      <circle
        cx={cx}
        cy={cy}
        r={coreRadius}
        fill={config.color}
        stroke="#ffffff"
        strokeWidth={1.5}
      />
    </g>
  );
}

function CloudTooltipContent(props: TooltipContentProps) {
  const { active, payload, label } = props;
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const firstEntry = payload[0];
  const point = firstEntry?.payload as CloudChartPoint | undefined;
  if (!point) return null;

  return (
    <div className="min-w-[178px] rounded-xl border border-slate-900/[0.09] bg-white/[0.96] px-3.5 py-2.5 shadow-[0_14px_34px_rgba(14,32,96,0.16)] backdrop-blur-xl">
      <div className="mb-2 flex items-center justify-between border-b border-slate-900/[0.06] pb-1.5">
        <span className="font-mono text-[10.5px] font-medium uppercase tracking-[0.09em] text-slate-500">
          Week {label ?? point.week}
        </span>
        <span className="font-mono text-[10px] text-slate-400">
          Organic Funnel
        </span>
      </div>

      <div className="space-y-1.5 text-[12px] tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: COBALT_VIEWS }}
            />
            Views
          </span>
          <span className="font-semibold text-slate-950">
            {formatNumber(point.views)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: LAVENDER_MIST }}
            />
            Bio Clicks
          </span>
          <span className="font-medium text-slate-900">
            {formatNumber(point.bioClicks)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: SOLAR_SALES }}
            />
            Whop Sales
          </span>
          <span className="font-semibold text-slate-950">
            {formatNumber(point.sales)}
          </span>
        </div>
      </div>
    </div>
  );
}

export function CloudAreaChart({
  weeklySeries,
  stats,
  dataMode,
  className,
}: CloudAreaChartProps) {
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const { points, isEmpty } = React.useMemo(
    () => buildChartPoints(weeklySeries, stats, dataMode),
    [weeklySeries, stats, dataMode],
  );

  const renderViewsDot = React.useCallback(
    (dotProps: DotItemDotProps) => {
      if (isEmpty) return null;
      const isEdge = dotProps.index === 0 || dotProps.index === points.length - 1;
      if (isEdge) return null;
      return renderCloudPuffDot(
        dotProps.cx,
        dotProps.cy,
        `views-dot-${dotProps.index}`,
        { color: COBALT_VIEWS, haloId: 'v6-cloud-halo-cobalt' },
      );
    },
    [isEmpty, points.length],
  );

  const renderSalesDot = React.useCallback(
    (dotProps: DotItemDotProps) => {
      if (isEmpty) return null;
      const isEdge = dotProps.index === 0 || dotProps.index === points.length - 1;
      if (isEdge) return null;
      return renderCloudPuffDot(
        dotProps.cx,
        dotProps.cy,
        `sales-dot-${dotProps.index}`,
        { color: SOLAR_SALES, haloId: 'v6-cloud-halo-solar' },
      );
    },
    [isEmpty, points.length],
  );

  const renderViewsActiveDot = React.useCallback(
    (activeProps: ActiveDotProps) => {
      if (isEmpty) return null;
      return renderCloudPuffDot(
        activeProps.cx,
        activeProps.cy,
        `views-active-${activeProps.index}`,
        {
          color: COBALT_VIEWS,
          haloId: 'v6-cloud-halo-cobalt',
          isActive: true,
        },
      );
    },
    [isEmpty],
  );

  const renderSalesActiveDot = React.useCallback(
    (activeProps: ActiveDotProps) => {
      if (isEmpty) return null;
      return renderCloudPuffDot(
        activeProps.cx,
        activeProps.cy,
        `sales-active-${activeProps.index}`,
        {
          color: SOLAR_SALES,
          haloId: 'v6-cloud-halo-solar',
          isActive: true,
        },
      );
    },
    [isEmpty],
  );

  return (
    <div className={cn('relative w-full', className)}>
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-[10px] font-medium uppercase tracking-[0.09em] text-slate-400">
          WEEKLY CURVE · W1–W5
        </span>
        <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2 w-2 rounded-full shadow-[0_0_8px_rgba(32,82,232,0.5)]"
              style={{ backgroundColor: COBALT_VIEWS }}
            />
            Views
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="h-2 w-2 rounded-full shadow-[0_0_8px_rgba(255,138,30,0.5)]"
              style={{ backgroundColor: SOLAR_SALES }}
            />
            Whop Sales
          </span>
        </div>
      </div>

      <div className="relative h-[clamp(96px,15.5vh,162px)] w-full min-w-0">
        {mounted ? (
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <AreaChart
              data={points}
              margin={{ top: 12, right: 10, left: 10, bottom: 0 }}
            >
              <defs>
                {/* Sky Stipple v6 Cobalt cloud gradient */}
                <linearGradient
                  id="v6-cloud-fill-cobalt"
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop offset="0%" stopColor={COBALT_VIEWS} stopOpacity={0.24} />
                  <stop offset="44%" stopColor={LAVENDER_MIST} stopOpacity={0.18} />
                  <stop offset="80%" stopColor={ART_TOKENS.colors.medusaBlueBg} stopOpacity={0.1} />
                  <stop offset="100%" stopColor="#FFFFFF" stopOpacity={0.01} />
                </linearGradient>

                {/* Sky Stipple v6 Solar Orange cloud gradient */}
                <linearGradient
                  id="v6-cloud-fill-solar"
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop offset="0%" stopColor={SOLAR_SALES} stopOpacity={0.26} />
                  <stop offset="44%" stopColor={SUNLIT_MIST} stopOpacity={0.16} />
                  <stop offset="80%" stopColor="#FFF0DF" stopOpacity={0.1} />
                  <stop offset="100%" stopColor="#FFFFFF" stopOpacity={0.01} />
                </linearGradient>

                {/* Luminous cloud puff primitives */}
                <radialGradient
                  id="v6-cloud-puff-white"
                  cx="50%"
                  cy="45%"
                  r="50%"
                >
                  <stop offset="0%" stopColor="#FFFFFF" stopOpacity={0.94} />
                  <stop offset="52%" stopColor="#FFFFFF" stopOpacity={0.48} />
                  <stop offset="100%" stopColor="#FFFFFF" stopOpacity={0} />
                </radialGradient>

                <radialGradient
                  id="v6-cloud-puff-cobalt"
                  cx="50%"
                  cy="50%"
                  r="50%"
                >
                  <stop offset="0%" stopColor={LAVENDER_MIST} stopOpacity={0.56} />
                  <stop offset="60%" stopColor={ART_TOKENS.colors.medusaBlueBg} stopOpacity={0.26} />
                  <stop offset="100%" stopColor="#FFFFFF" stopOpacity={0} />
                </radialGradient>

                <radialGradient
                  id="v6-cloud-puff-solar"
                  cx="50%"
                  cy="50%"
                  r="50%"
                >
                  <stop offset="0%" stopColor={SUNLIT_MIST} stopOpacity={0.52} />
                  <stop offset="60%" stopColor="#FFF4E8" stopOpacity={0.24} />
                  <stop offset="100%" stopColor="#FFFFFF" stopOpacity={0} />
                </radialGradient>

                {/* Organic billowing cloud-mist pattern under Cobalt Views curve */}
                <pattern
                  id="v6-cloud-mist-cobalt"
                  width="176"
                  height="120"
                  patternUnits="userSpaceOnUse"
                >
                  <circle cx="30" cy="78" r="36" fill="url(#v6-cloud-puff-white)" />
                  <circle
                    cx="72"
                    cy="64"
                    r="44"
                    fill="url(#v6-cloud-puff-cobalt)"
                  />
                  <circle cx="114" cy="82" r="38" fill="url(#v6-cloud-puff-white)" />
                  <circle cx="152" cy="68" r="34" fill="url(#v6-cloud-puff-white)" />
                  <circle cx="90" cy="96" r="46" fill="url(#v6-cloud-puff-white)" />
                </pattern>

                {/* Organic billowing cloud-mist pattern under Solar Orange Sales curve */}
                <pattern
                  id="v6-cloud-mist-solar"
                  width="168"
                  height="120"
                  patternUnits="userSpaceOnUse"
                >
                  <circle cx="24" cy="88" r="34" fill="url(#v6-cloud-puff-white)" />
                  <circle cx="64" cy="74" r="42" fill="url(#v6-cloud-puff-solar)" />
                  <circle cx="106" cy="90" r="40" fill="url(#v6-cloud-puff-white)" />
                  <circle cx="144" cy="76" r="36" fill="url(#v6-cloud-puff-solar)" />
                  <circle cx="84" cy="102" r="44" fill="url(#v6-cloud-puff-white)" />
                </pattern>

                {/* Glowing radial cloud-puff halos for data nodes */}
                <radialGradient
                  id="v6-cloud-halo-cobalt"
                  cx="50%"
                  cy="50%"
                  r="50%"
                >
                  <stop offset="0%" stopColor={COBALT_VIEWS} stopOpacity={0.5} />
                  <stop offset="46%" stopColor={LAVENDER_MIST} stopOpacity={0.36} />
                  <stop offset="78%" stopColor={ART_TOKENS.colors.medusaBlueBg} stopOpacity={0.16} />
                  <stop offset="100%" stopColor="#FFFFFF" stopOpacity={0} />
                </radialGradient>

                <radialGradient
                  id="v6-cloud-halo-solar"
                  cx="50%"
                  cy="50%"
                  r="50%"
                >
                  <stop offset="0%" stopColor={SOLAR_SALES} stopOpacity={0.52} />
                  <stop offset="46%" stopColor={SUNLIT_MIST} stopOpacity={0.34} />
                  <stop offset="78%" stopColor="#FFE8CE" stopOpacity={0.14} />
                  <stop offset="100%" stopColor="#FFFFFF" stopOpacity={0} />
                </radialGradient>
              </defs>

              <CartesianGrid
                vertical={false}
                stroke="rgba(15, 23, 42, 0.055)"
                strokeWidth={1}
              />

              <XAxis
                dataKey="week"
                axisLine={false}
                tickLine={false}
                dy={4}
                height={20}
                tick={{
                  fill: '#64748B',
                  fontSize: 10.5,
                  fontWeight: 500,
                }}
              />

              <YAxis hide domain={[0, 102]} />

              <Tooltip
                cursor={{
                  stroke: 'rgba(32, 82, 232, 0.22)',
                  strokeWidth: 1,
                  strokeDasharray: '3 4',
                }}
                content={CloudTooltipContent}
              />

              {/* Cloud-soft fill layers */}
              <Area
                type="monotone"
                dataKey="viewsNorm"
                stroke="none"
                fill="url(#v6-cloud-fill-cobalt)"
                fillOpacity={1}
                dot={false}
                activeDot={false}
                tooltipType="none"
                animationDuration={650}
              />
              <Area
                type="monotone"
                dataKey="viewsNorm"
                stroke="none"
                fill="url(#v6-cloud-mist-cobalt)"
                fillOpacity={0.78}
                dot={false}
                activeDot={false}
                tooltipType="none"
                animationDuration={650}
              />

              <Area
                type="monotone"
                dataKey="salesNorm"
                stroke="none"
                fill="url(#v6-cloud-fill-solar)"
                fillOpacity={1}
                dot={false}
                activeDot={false}
                tooltipType="none"
                animationDuration={650}
              />
              <Area
                type="monotone"
                dataKey="salesNorm"
                stroke="none"
                fill="url(#v6-cloud-mist-solar)"
                fillOpacity={0.74}
                dot={false}
                activeDot={false}
                tooltipType="none"
                animationDuration={650}
              />

              {/* Crisp Cobalt & Solar Orange strokes with glowing cloud-puff dots */}
              <Area
                type="monotone"
                dataKey="viewsNorm"
                name="Views"
                stroke={COBALT_VIEWS}
                strokeWidth={1.65}
                fill="none"
                dot={renderViewsDot}
                activeDot={renderViewsActiveDot}
                animationDuration={650}
              />

              <Area
                type="monotone"
                dataKey="salesNorm"
                name="Whop Sales"
                stroke={SOLAR_SALES}
                strokeWidth={1.65}
                fill="none"
                dot={renderSalesDot}
                activeDot={renderSalesActiveDot}
                animationDuration={650}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-full w-full rounded-xl bg-gradient-to-t from-[#EBF2FF]/60 via-white/30 to-transparent" />
        )}

        {isEmpty ? (
          <div className="pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2 justify-center">
            <span className="rounded-full border border-slate-900/[0.08] bg-white/95 px-3.5 py-1.5 text-[11.5px] text-slate-500 shadow-[0_6px_18px_rgba(14,32,96,0.08)]">
              Sem dados semanais ainda · edite metas ou sincronize a Whop
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default CloudAreaChart;
