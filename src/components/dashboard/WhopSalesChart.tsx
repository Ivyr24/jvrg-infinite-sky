'use client';

import * as React from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts';
import {
  ArrowUpRight,
  Plug,
  ShoppingBag,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  AnalyticsSnapshot,
  DataMode,
  TimeframeKey,
  WhopDailySalesPoint,
  WhopOrder,
} from '@/lib/types';
import {
  calcPercent,
  cn,
  formatCompact,
  formatCurrency,
  formatNumber,
  formatPercent,
} from '@/lib/utils';
import {
  MinimalCard,
  MinimalRow,
  MinimalSectionGroup,
  MinimalStatStrip,
  MinimalStatusPill,
  ObsidianPixelWave,
} from '@/components/ui/MinimalCard';
import { CountryFlag } from '@/components/ui/CountryFlag';
import { WhopLogo } from '@/components/icons/WhopLogo';

export interface WhopSalesChartProps {
  whop: AnalyticsSnapshot['whop'];
  revenueTarget: number;
  timeframe: TimeframeKey;
  dataMode: DataMode;
  whopUrl?: string;
  onConnectWhop: () => void;
  onToggleEditGoals?: () => void;
  isEditingGoals?: boolean;
  className?: string;
}

type WhopMetricMode = 'revenue' | 'orders';
type WhopCardStyle = 'frosted' | 'obsidian';

const WHOP_EMERALD_LIGHT = '#129A67';
const WHOP_COBALT_LIGHT = '#2052E8';
const WHOP_EMERALD_DARK = '#34D399';
const WHOP_COBALT_DARK = '#5B87FF';
const WHOP_BRAND_ORANGE = '#FA4616';

function formatDeltaPct(delta: number): string {
  if (!Number.isFinite(delta) || delta === 0) return '0%';
  const rounded = Math.round(delta * 10) / 10;
  return `${rounded > 0 ? '+' : ''}${rounded}%`;
}

function formatDisplayUrl(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return trimmed.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
}

function isOrderFromToday(order: WhopOrder, now: Date): boolean {
  const parsed = new Date(order.createdAt);
  if (!Number.isNaN(parsed.getTime())) {
    return (
      parsed.getFullYear() === now.getFullYear() &&
      parsed.getMonth() === now.getMonth() &&
      parsed.getDate() === now.getDate()
    );
  }
  const rel = order.relativeTime.toLowerCase();
  if (
    rel.includes('ontem') ||
    rel.includes('dia') ||
    rel.includes('sem') ||
    /\b\d+d\b/.test(rel)
  ) {
    return false;
  }
  return true;
}

function formatShortDay(date: Date): string {
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
  })
    .format(date)
    .replace('.', '');
}

function formatOrderLocation(order: WhopOrder): string {
  const parts = [order.city, order.countryName || order.countryCode].filter(
    Boolean,
  );
  if (parts.length > 0) return parts.join(', ');
  if (order.customerHint) return order.customerHint;
  return 'Checkout Whop';
}

function getOrderCurrency(currency?: string): 'USD' | 'BRL' {
  return currency?.toUpperCase() === 'BRL' ? 'BRL' : 'USD';
}

function renderWhopTooltip(props: TooltipContentProps, isDark: boolean) {
  const { active, payload, label } = props;
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const first = payload[0];
  const point = first?.payload as WhopDailySalesPoint | undefined;
  if (!point) return null;

  const emeraldColor = isDark ? WHOP_EMERALD_DARK : WHOP_EMERALD_LIGHT;
  const cobaltColor = isDark ? WHOP_COBALT_DARK : WHOP_COBALT_LIGHT;

  return (
    <div
      className={cn(
        'min-w-[198px] rounded-[14px] border px-3.5 py-2.5 backdrop-blur-md',
        isDark
          ? 'border-white/15 bg-[#1B1C23]/95 text-white shadow-[0_16px_38px_rgba(0,0,0,0.45)]'
          : 'border-slate-900/[0.08] bg-white/95 text-[#141519] shadow-[0_14px_34px_rgba(14,32,96,0.14)]',
      )}
    >
      <div
        className={cn(
          'mb-2 flex items-center justify-between gap-3 border-b pb-1.5',
          isDark ? 'border-white/10' : 'border-slate-900/[0.06]',
        )}
      >
        <span
          className={cn(
            'text-[11px] font-semibold tracking-[-0.01em]',
            isDark ? 'text-white' : 'text-[#141519]',
          )}
        >
          {label ?? point.label}
        </span>
        <span
          className={cn(
            'text-[10px] font-medium uppercase tracking-[0.08em]',
            isDark ? 'text-white/45' : 'text-slate-400',
          )}
        >
          Whop
        </span>
      </div>

      <div className="space-y-1.5 text-[12px] tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span
            className={cn(
              'inline-flex items-center gap-1.5',
              isDark ? 'text-white/70' : 'text-slate-600',
            )}
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: emeraldColor }}
            />
            Receita
          </span>
          <span
            className={cn(
              'font-semibold',
              isDark ? 'text-white' : 'text-[#141519]',
            )}
          >
            {formatCurrency(point.revenue)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <span
            className={cn(
              'inline-flex items-center gap-1.5',
              isDark ? 'text-white/70' : 'text-slate-600',
            )}
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: cobaltColor }}
            />
            Pedidos
          </span>
          <span
            className={cn(
              'font-semibold',
              isDark ? 'text-white' : 'text-[#141519]',
            )}
          >
            {formatNumber(point.orders)}
          </span>
        </div>

        <div
          className={cn(
            'mt-1.5 flex items-center justify-between gap-4 border-t pt-1.5',
            isDark ? 'border-white/10' : 'border-slate-900/[0.06]',
          )}
        >
          <span className={isDark ? 'text-white/55' : 'text-slate-500'}>
            Conversão Checkout
          </span>
          <span
            className={cn(
              'font-medium',
              isDark ? 'text-[#6EE7B7]' : 'text-[#147A4B]',
            )}
          >
            {formatPercent(point.conversionRate)}
          </span>
        </div>
      </div>
    </div>
  );
}

export function WhopSalesChart({
  whop,
  revenueTarget,
  timeframe,
  dataMode,
  whopUrl,
  onConnectWhop,
  onToggleEditGoals,
  isEditingGoals = false,
  className,
}: WhopSalesChartProps) {
  const [cardStyle, setCardStyle] = React.useState<WhopCardStyle>('frosted');
  const [metric, setMetric] = React.useState<WhopMetricMode>('revenue');
  const [mounted, setMounted] = React.useState(false);
  const uid = React.useId().replace(/:/g, '');

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const isObsidian = cardStyle === 'obsidian';
  const surfaceTone = isObsidian ? 'dark' : 'light';
  const isEmptyLive =
    dataMode === 'live' && whop.totalRevenue === 0 && whop.totalOrders === 0;
  const useBarChart = timeframe === '1d' || timeframe === '7d';

  const activeColor =
    metric === 'revenue'
      ? isObsidian
        ? WHOP_EMERALD_DARK
        : WHOP_EMERALD_LIGHT
      : isObsidian
        ? WHOP_COBALT_DARK
        : WHOP_COBALT_LIGHT;

  const areaGradId = `whop-area-fill-${metric}-${cardStyle}-${uid}`;
  const goalPct = calcPercent(whop.totalRevenue, revenueTarget);
  const displayWhopUrl = React.useMemo(
    () => formatDisplayUrl(whopUrl),
    [whopUrl],
  );

  const tooltipContent = React.useCallback(
    (props: TooltipContentProps) => renderWhopTooltip(props, isObsidian),
    [isObsidian],
  );

  const { todayOrders, earlierOrders, todayDateLabel, yesterdayDateLabel } =
    React.useMemo(() => {
      const now = new Date();
      const yesterday = new Date(now);
      yesterday.setDate(now.getDate() - 1);

      const visible = whop.recentOrders.slice(0, 4);
      const today: WhopOrder[] = [];
      const earlier: WhopOrder[] = [];

      for (const order of visible) {
        if (isOrderFromToday(order, now)) {
          today.push(order);
        } else {
          earlier.push(order);
        }
      }

      return {
        todayOrders: today,
        earlierOrders: earlier,
        todayDateLabel: formatShortDay(now),
        yesterdayDateLabel: formatShortDay(yesterday),
      };
    }, [whop.recentOrders]);

  const subtitleText = React.useMemo(() => {
    if (whop.status.connected && whop.status.companyName) {
      return `Checkout sincronizado via Whop · ${whop.status.companyName}`;
    }
    return 'Checkout do site sincronizado via Whop';
  }, [whop.status.connected, whop.status.companyName]);

  const showDelta = whop.totalRevenue > 0 && whop.revenueDeltaPct !== 0;

  const innerContent = (
    <>
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <div className="mt-0.5 shrink-0">
            <WhopLogo
              variant="badge"
              size={30}
              className={
                isObsidian
                  ? 'shadow-[0_4px_14px_rgba(250,70,22,0.32)] ring-1 ring-white/15'
                  : 'shadow-[0_4px_12px_rgba(250,70,22,0.22)]'
              }
            />
          </div>
          <div className="min-w-0">
            <h2
              className={cn(
                'text-[17px] font-semibold leading-snug tracking-[-0.025em]',
                isObsidian ? 'text-white' : 'text-[#141519]',
              )}
            >
              Vendas &amp; Checkout · Whop
            </h2>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <p
                className={cn(
                  'text-[12px]',
                  isObsidian ? 'text-white/50' : 'text-slate-400',
                )}
              >
                {subtitleText}
              </p>
              {whopUrl && displayWhopUrl ? (
                <a
                  href={whopUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(
                    'inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10.5px] font-medium transition-colors',
                    isObsidian
                      ? 'bg-white/[0.08] text-white/75 hover:bg-white/[0.14] hover:text-white'
                      : 'bg-[#FA4616]/10 text-[#C8350E] hover:bg-[#FA4616]/16',
                  )}
                >
                  <span className="max-w-[150px] truncate">{displayWhopUrl}</span>
                  <ArrowUpRight className="h-3 w-3 shrink-0" />
                </a>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          {/* A/B Card Style Toggle (Claro / Obsidian) */}
          <div
            role="group"
            aria-label="Estilo do cartão Whop"
            className={cn(
              'inline-flex items-center rounded-full border p-0.5',
              isObsidian
                ? 'border-white/12 bg-white/[0.06]'
                : 'border-slate-900/[0.07] bg-slate-900/[0.04]',
            )}
          >
            <button
              type="button"
              onClick={() => setCardStyle('frosted')}
              aria-pressed={!isObsidian}
              className={cn(
                'rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-[0.01em] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2052E8]/35',
                !isObsidian
                  ? 'bg-white text-[#141519] shadow-[0_1px_4px_rgba(14,32,96,0.12)]'
                  : 'text-white/55 hover:text-white',
              )}
            >
              Claro
            </button>
            <button
              type="button"
              onClick={() => setCardStyle('obsidian')}
              aria-pressed={isObsidian}
              className={cn(
                'rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-[0.01em] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B87FF]/45',
                isObsidian
                  ? 'bg-[#2052E8] text-white shadow-[0_2px_8px_rgba(32,82,232,0.45)]'
                  : 'text-slate-500 hover:text-[#141519]',
              )}
            >
              Obsidian
            </button>
          </div>

          {whop.webhookSynced ? (
            <MinimalStatusPill tone="green" surface={surfaceTone} icon="secure">
              Webhook Ativo
            </MinimalStatusPill>
          ) : whop.status.connected ? (
            <MinimalStatusPill tone="green" surface={surfaceTone} icon="finance">
              Whop Live
            </MinimalStatusPill>
          ) : dataMode === 'preview' ? (
            <MinimalStatusPill tone="amber" surface={surfaceTone} icon="fast">
              Preview
            </MinimalStatusPill>
          ) : (
            <button
              type="button"
              onClick={onConnectWhop}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#129A67]/35',
                isObsidian
                  ? 'bg-[#147A4B]/30 text-[#6EE7B7] hover:bg-[#147A4B]/45'
                  : 'bg-[#EAF7F0] text-[#147A4B] hover:bg-[#D8F0E3]',
              )}
            >
              <Plug className="h-3 w-3" />
              <span>Conectar Whop</span>
            </button>
          )}

          {onToggleEditGoals ? (
            <button
              type="button"
              onClick={onToggleEditGoals}
              aria-pressed={isEditingGoals}
              title="Editar metas Whop"
              className={cn(
                'inline-flex h-7 w-7 items-center justify-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2052E8]/35',
                isEditingGoals
                  ? isObsidian
                    ? 'border-white bg-white text-[#141519]'
                    : 'border-[#141519] bg-[#141519] text-white'
                  : isObsidian
                    ? 'border-white/15 bg-white/[0.06] text-white/70 hover:bg-white/[0.12] hover:text-white'
                    : 'border-slate-900/[0.08] bg-white/80 text-slate-500 hover:bg-white hover:text-[#141519]',
              )}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Metric toggle + Ultra-thin 3px Cobalt-to-Orange Revenue Goal Hairline */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="Métrica de vendas Whop"
            className={cn(
              'inline-flex items-center rounded-full border p-0.5',
              isObsidian
                ? 'border-white/10 bg-white/[0.06]'
                : 'border-slate-900/[0.06] bg-slate-900/[0.04]',
            )}
          >
            <button
              type="button"
              role="tab"
              aria-selected={metric === 'revenue'}
              onClick={() => setMetric('revenue')}
              className={cn(
                'rounded-full px-2.5 py-1 text-[11px] tracking-[-0.01em] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#129A67]/35',
                metric === 'revenue'
                  ? isObsidian
                    ? 'bg-white/15 font-semibold text-white shadow-[0_1px_4px_rgba(0,0,0,0.3)]'
                    : 'bg-white font-semibold text-[#141519] shadow-[0_1px_4px_rgba(14,32,96,0.10)]'
                  : isObsidian
                    ? 'font-medium text-white/55 hover:text-white'
                    : 'font-medium text-slate-500 hover:text-[#141519]',
              )}
            >
              Receita ($)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={metric === 'orders'}
              onClick={() => setMetric('orders')}
              className={cn(
                'rounded-full px-2.5 py-1 text-[11px] tracking-[-0.01em] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2052E8]/35',
                metric === 'orders'
                  ? isObsidian
                    ? 'bg-white/15 font-semibold text-white shadow-[0_1px_4px_rgba(0,0,0,0.3)]'
                    : 'bg-white font-semibold text-[#141519] shadow-[0_1px_4px_rgba(14,32,96,0.10)]'
                  : isObsidian
                    ? 'font-medium text-white/55 hover:text-white'
                    : 'font-medium text-slate-500 hover:text-[#141519]',
              )}
            >
              Pedidos (#)
            </button>
          </div>

          <span
            className={cn(
              'text-[11px] font-medium tabular-nums',
              isObsidian ? 'text-white/50' : 'text-slate-400',
            )}
          >
            Conv. checkout{' '}
            <strong
              className={cn(
                'font-semibold',
                isObsidian ? 'text-white' : 'text-[#141519]',
              )}
            >
              {formatPercent(whop.checkoutConversionRate)}
            </strong>
          </span>
        </div>

        {/* 3px Cobalt-to-Orange Revenue Goal Progress Hairline */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
            <span
              className={cn(
                'text-[10px] font-semibold uppercase tracking-[0.11em]',
                isObsidian ? 'text-white/45' : 'text-slate-400',
              )}
            >
              Meta Whop
            </span>
            <span
              className={cn(
                'font-medium',
                isObsidian ? 'text-white/60' : 'text-slate-500',
              )}
            >
              <strong
                className={cn(
                  'font-semibold',
                  isObsidian ? 'text-white' : 'text-[#141519]',
                )}
              >
                {formatCurrency(whop.totalRevenue)}
              </strong>{' '}
              / {formatCurrency(revenueTarget, { compact: true })} ·{' '}
              <span
                className="font-semibold"
                style={{
                  color: isObsidian ? '#FF7A52' : WHOP_BRAND_ORANGE,
                }}
              >
                {formatPercent(goalPct)}
              </span>
            </span>
          </div>
          <div
            className={cn(
              'h-[3px] w-full overflow-hidden rounded-full',
              isObsidian ? 'bg-white/10' : 'bg-slate-900/[0.07]',
            )}
          >
            <div
              className="h-full rounded-full transition-all duration-500 ease-out"
              style={{
                width: `${goalPct}%`,
                background: isObsidian
                  ? 'linear-gradient(90deg, #3B6BFF 0%, #FA4616 100%)'
                  : 'linear-gradient(90deg, #2052E8 0%, #FA4616 100%)',
              }}
            />
          </div>
        </div>
      </div>

      {/* Spacious Main Chart (230px) */}
      <div className="relative h-[230px] w-full min-w-0">
        {isEmptyLive ? (
          <div
            className={cn(
              'flex h-full w-full flex-col items-center justify-center rounded-[16px] border border-dashed px-6 text-center',
              isObsidian
                ? 'border-white/15 bg-white/[0.03]'
                : 'border-slate-900/[0.10] bg-white/50',
            )}
          >
            <div
              className={cn(
                'flex h-10 w-10 items-center justify-center rounded-full',
                isObsidian
                  ? 'bg-[#147A4B]/30 text-[#6EE7B7]'
                  : 'bg-[#EAF7F0] text-[#147A4B]',
              )}
            >
              <ShoppingBag className="h-4 w-4" />
            </div>
            <p
              className={cn(
                'mt-3 text-[13.5px] font-semibold tracking-[-0.015em]',
                isObsidian ? 'text-white' : 'text-[#141519]',
              )}
            >
              Nenhuma venda Whop registrada ainda
            </p>
            <p
              className={cn(
                'mt-1 max-w-[300px] text-[12px] leading-relaxed',
                isObsidian ? 'text-white/55' : 'text-slate-500',
              )}
            >
              Conecte sua conta Whop ou ative o webhook do checkout para acompanhar receita e pedidos em tempo real.
            </p>
            <button
              type="button"
              onClick={onConnectWhop}
              className={cn(
                'mt-4 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[12px] font-semibold transition-colors',
                isObsidian
                  ? 'bg-[#2052E8] text-white shadow-[0_8px_22px_rgba(32,82,232,0.35)] hover:bg-[#3B6BFF]'
                  : 'bg-[#141519] text-white shadow-[0_8px_20px_rgba(20,21,25,0.18)] hover:bg-[#129A67]',
              )}
            >
              <Plug className="h-3.5 w-3.5" />
              <span>Conectar Whop</span>
            </button>
          </div>
        ) : mounted ? (
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            {useBarChart ? (
              <BarChart
                data={whop.series}
                margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                barCategoryGap="26%"
              >
                <CartesianGrid
                  vertical={false}
                  stroke={
                    isObsidian
                      ? 'rgba(255, 255, 255, 0.08)'
                      : 'rgba(15, 23, 42, 0.055)'
                  }
                  strokeWidth={1}
                />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  dy={6}
                  minTickGap={14}
                  tick={{
                    fill: isObsidian ? 'rgba(255, 255, 255, 0.52)' : '#64748B',
                    fontSize: 10.5,
                    fontWeight: 500,
                  }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  width={44}
                  tickFormatter={(value: number) =>
                    metric === 'revenue'
                      ? formatCurrency(value, { compact: true })
                      : formatCompact(value)
                  }
                  tick={{
                    fill: isObsidian ? 'rgba(255, 255, 255, 0.52)' : '#64748B',
                    fontSize: 10.5,
                    fontWeight: 500,
                  }}
                />
                <Tooltip
                  cursor={{
                    fill: isObsidian
                      ? 'rgba(255, 255, 255, 0.05)'
                      : 'rgba(15, 23, 42, 0.035)',
                  }}
                  content={tooltipContent}
                />
                <Bar
                  dataKey={metric}
                  name={metric === 'revenue' ? 'Receita' : 'Pedidos'}
                  fill={activeColor}
                  fillOpacity={isObsidian ? 0.92 : 0.9}
                  radius={[6, 6, 2, 2]}
                  maxBarSize={28}
                  animationDuration={450}
                />
              </BarChart>
            ) : (
              <AreaChart
                data={whop.series}
                margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
              >
                <defs>
                  <linearGradient id={areaGradId} x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="0%"
                      stopColor={activeColor}
                      stopOpacity={isObsidian ? 0.28 : 0.2}
                    />
                    <stop
                      offset="85%"
                      stopColor={activeColor}
                      stopOpacity={0.03}
                    />
                    <stop offset="100%" stopColor={activeColor} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  vertical={false}
                  stroke={
                    isObsidian
                      ? 'rgba(255, 255, 255, 0.08)'
                      : 'rgba(15, 23, 42, 0.055)'
                  }
                  strokeWidth={1}
                />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  dy={6}
                  minTickGap={16}
                  tick={{
                    fill: isObsidian ? 'rgba(255, 255, 255, 0.52)' : '#64748B',
                    fontSize: 10.5,
                    fontWeight: 500,
                  }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  width={44}
                  tickFormatter={(value: number) =>
                    metric === 'revenue'
                      ? formatCurrency(value, { compact: true })
                      : formatCompact(value)
                  }
                  tick={{
                    fill: isObsidian ? 'rgba(255, 255, 255, 0.52)' : '#64748B',
                    fontSize: 10.5,
                    fontWeight: 500,
                  }}
                />
                <Tooltip
                  cursor={{
                    stroke: isObsidian
                      ? 'rgba(255, 255, 255, 0.28)'
                      : metric === 'revenue'
                        ? 'rgba(18, 154, 103, 0.28)'
                        : 'rgba(32, 82, 232, 0.24)',
                    strokeWidth: 1,
                    strokeDasharray: '3 4',
                  }}
                  content={tooltipContent}
                />
                <Area
                  type="monotone"
                  dataKey={metric}
                  name={metric === 'revenue' ? 'Receita' : 'Pedidos'}
                  stroke={activeColor}
                  strokeWidth={2.2}
                  fill={`url(#${areaGradId})`}
                  dot={false}
                  activeDot={{
                    r: 4.3,
                    fill: activeColor,
                    stroke: isObsidian ? '#1B1C23' : '#FFFFFF',
                    strokeWidth: 2,
                  }}
                  animationDuration={500}
                />
              </AreaChart>
            )}
          </ResponsiveContainer>
        ) : (
          <div
            className={cn(
              'h-full w-full rounded-[16px]',
              isObsidian ? 'bg-white/[0.04]' : 'bg-white/50',
            )}
          />
        )}
      </div>

      {/* Chronological Order Feed (HOJE / ONTEM · ANTERIORES) with real CountryFlags */}
      <div className="space-y-2.5">
        {todayOrders.length === 0 && earlierOrders.length === 0 ? (
          <MinimalSectionGroup
            title="HOJE"
            meta={todayDateLabel}
            tone={surfaceTone}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-4">
              <span
                className={cn(
                  'text-[12px]',
                  isObsidian ? 'text-white/50' : 'text-slate-400',
                )}
              >
                {dataMode === 'live'
                  ? 'Aguardando os primeiros pedidos do checkout Whop.'
                  : 'Nenhum pedido recente encontrado para este período.'}
              </span>
              {dataMode === 'live' ? (
                <button
                  type="button"
                  onClick={onConnectWhop}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors',
                    isObsidian
                      ? 'bg-[#147A4B]/30 text-[#6EE7B7] hover:bg-[#147A4B]/45'
                      : 'bg-[#EAF7F0] text-[#147A4B] hover:bg-[#D8F0E3]',
                  )}
                >
                  Conectar Whop
                </button>
              ) : null}
            </div>
          </MinimalSectionGroup>
        ) : (
          <>
            {todayOrders.length > 0 ? (
              <MinimalSectionGroup
                title="HOJE"
                meta={todayDateLabel}
                tone={surfaceTone}
              >
                {todayOrders.map((order) => (
                  <MinimalRow
                    key={order.id}
                    tone={surfaceTone}
                    icon={
                      <CountryFlag
                        code={order.countryCode}
                        label={order.countryName}
                        size="sm"
                        shape="rect"
                      />
                    }
                    title={order.productName}
                    subtitle={formatOrderLocation(order)}
                    rightSlot={
                      <div className="flex flex-col items-end gap-1">
                        <div className="flex items-center gap-1.5">
                          <MinimalStatusPill tone="green" surface={surfaceTone}>
                            PAGO
                          </MinimalStatusPill>
                          <span
                            className={cn(
                              'text-[12.5px] font-semibold tracking-[-0.015em] tabular-nums',
                              isObsidian ? 'text-white' : 'text-[#141519]',
                            )}
                          >
                            {formatCurrency(order.amount, {
                              currency: getOrderCurrency(order.currency),
                            })}
                          </span>
                        </div>
                        <span
                          className={cn(
                            'text-[10.5px] font-medium tabular-nums',
                            isObsidian ? 'text-white/45' : 'text-slate-400',
                          )}
                        >
                          {order.relativeTime}
                        </span>
                      </div>
                    }
                  />
                ))}
              </MinimalSectionGroup>
            ) : null}

            {earlierOrders.length > 0 ? (
              <MinimalSectionGroup
                title="ONTEM / ANTERIORES"
                meta={yesterdayDateLabel}
                tone={surfaceTone}
              >
                {earlierOrders.map((order) => (
                  <MinimalRow
                    key={order.id}
                    tone={surfaceTone}
                    icon={
                      <CountryFlag
                        code={order.countryCode}
                        label={order.countryName}
                        size="sm"
                        shape="rect"
                      />
                    }
                    title={order.productName}
                    subtitle={formatOrderLocation(order)}
                    rightSlot={
                      <div className="flex flex-col items-end gap-1">
                        <div className="flex items-center gap-1.5">
                          <MinimalStatusPill tone="green" surface={surfaceTone}>
                            PAGO
                          </MinimalStatusPill>
                          <span
                            className={cn(
                              'text-[12.5px] font-semibold tracking-[-0.015em] tabular-nums',
                              isObsidian ? 'text-white' : 'text-[#141519]',
                            )}
                          >
                            {formatCurrency(order.amount, {
                              currency: getOrderCurrency(order.currency),
                            })}
                          </span>
                        </div>
                        <span
                          className={cn(
                            'text-[10.5px] font-medium tabular-nums',
                            isObsidian ? 'text-white/45' : 'text-slate-400',
                          )}
                        >
                          {order.relativeTime}
                        </span>
                      </div>
                    }
                  />
                ))}
              </MinimalSectionGroup>
            ) : null}
          </>
        )}
      </div>

      {/* Bottom Open Stat Strip (3 columns) */}
      <MinimalStatStrip
        divided
        columns={3}
        tone={surfaceTone}
        items={[
          {
            id: 'whop-total-revenue',
            label: 'Receita Whop',
            value: formatCurrency(whop.totalRevenue, {
              compact: whop.totalRevenue >= 100_000,
            }),
            hint: showDelta ? formatDeltaPct(whop.revenueDeltaPct) : undefined,
            tone: showDelta
              ? whop.revenueDeltaPct >= 0
                ? 'green'
                : 'rose'
              : undefined,
          },
          {
            id: 'whop-total-orders',
            label: 'Vendas',
            value: formatNumber(whop.totalOrders),
            hint:
              whop.checkoutConversionRate > 0
                ? `${formatPercent(whop.checkoutConversionRate)} conv.`
                : undefined,
          },
          {
            id: 'whop-aov',
            label: 'Ticket Médio',
            value: formatCurrency(whop.aov),
            hint: 'AOV',
          },
        ]}
      />
    </>
  );

  if (isObsidian) {
    return (
      <MinimalCard
        variant="obsidian"
        padding="none"
        className={cn('flex flex-col overflow-hidden', className)}
      >
        <ObsidianPixelWave />
        <div className="flex flex-1 flex-col justify-between gap-4 px-5 pt-2 pb-5 sm:px-6 sm:pb-6">
          {innerContent}
        </div>
      </MinimalCard>
    );
  }

  return (
    <MinimalCard
      variant="frosted"
      className={cn('flex flex-col justify-between gap-4', className)}
    >
      {innerContent}
    </MinimalCard>
  );
}

export default WhopSalesChart;
