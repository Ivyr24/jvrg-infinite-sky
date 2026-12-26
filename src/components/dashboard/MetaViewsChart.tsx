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
  type TooltipContentProps,
} from 'recharts';
import { ArrowUpRight, Play, Plug } from 'lucide-react';
import type {
  AnalyticsSnapshot,
  DataMode,
  MetaDailyPoint,
  TimeframeKey,
} from '@/lib/types';
import { cn, formatCompact, formatNumber } from '@/lib/utils';
import {
  MinimalCard,
  MinimalRow,
  MinimalSectionGroup,
  MinimalStatStrip,
  MinimalStatusPill,
} from '@/components/ui/MinimalCard';
import { FacebookLogo, InstagramLogo } from '@/components/icons/BrandLogos';

export interface MetaViewsChartProps {
  meta: AnalyticsSnapshot['meta'];
  timeframe: TimeframeKey;
  dataMode: DataMode;
  instagramUrl?: string;
  facebookUrl?: string;
  onConnectMeta: () => void;
  className?: string;
}

type MetaChannelFilter = 'all' | 'instagram' | 'facebook';

const INSTAGRAM_COBALT = '#2052E8';
const FACEBOOK_ORANGE = '#FF8A1E';

const CHANNEL_OPTIONS: { key: MetaChannelFilter; label: string }[] = [
  { key: 'all', label: 'Todos (Meta)' },
  { key: 'instagram', label: 'Instagram' },
  { key: 'facebook', label: 'Facebook' },
];

const TIMEFRAME_LABEL: Record<TimeframeKey, string> = {
  '1d': '1D · Hoje',
  '7d': '7D · Semana',
  '30d': '30D · Mês',
  '1y': '1A · Ano',
};

function formatDeltaPct(delta: number): string {
  if (!Number.isFinite(delta) || delta === 0) return '0%';
  const rounded = Math.round(delta * 10) / 10;
  return `${rounded > 0 ? '+' : ''}${rounded}%`;
}

function formatPublishedDate(raw: string): string {
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
  }).format(parsed);
}

function MetaTooltipContent(props: TooltipContentProps) {
  const { active, payload, label } = props;
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const first = payload[0];
  const point = first?.payload as MetaDailyPoint | undefined;
  if (!point) return null;

  return (
    <div className="min-w-[196px] rounded-[14px] border border-slate-900/[0.08] bg-white/95 px-3.5 py-2.5 shadow-[0_14px_34px_rgba(14,32,96,0.14)] backdrop-blur-md">
      <div className="mb-2 flex items-center justify-between gap-3 border-b border-slate-900/[0.06] pb-1.5">
        <span className="text-[11px] font-semibold tracking-[-0.01em] text-[#141519]">
          {label ?? point.label}
        </span>
        <span className="text-[10px] font-medium uppercase tracking-[0.08em] text-slate-400">
          Meta Views
        </span>
      </div>

      <div className="space-y-1.5 text-[12px] tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-500">Total</span>
          <span className="font-semibold text-[#141519]">
            {formatNumber(point.totalViews)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: INSTAGRAM_COBALT }}
            />
            Instagram
          </span>
          <span className="font-semibold text-[#141519]">
            {formatNumber(point.instagramViews)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-1.5 text-slate-600">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: FACEBOOK_ORANGE }}
            />
            Facebook
          </span>
          <span className="font-semibold text-[#141519]">
            {formatNumber(point.facebookViews)}
          </span>
        </div>

        <div className="mt-1.5 flex items-center justify-between gap-4 border-t border-slate-900/[0.06] pt-1.5">
          <span className="text-slate-500">Cliques na Bio</span>
          <span className="font-medium text-slate-700">
            {formatNumber(point.bioClicks)}
          </span>
        </div>
      </div>
    </div>
  );
}

export function MetaViewsChart({
  meta,
  timeframe,
  dataMode,
  instagramUrl,
  facebookUrl,
  onConnectMeta,
  className,
}: MetaViewsChartProps) {
  const [channel, setChannel] = React.useState<MetaChannelFilter>('all');
  const [mounted, setMounted] = React.useState(false);
  const uid = React.useId().replace(/:/g, '');

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const isEmptyLive = dataMode === 'live' && meta.totalViews === 0;
  const igGradId = `meta-ig-fill-${uid}`;
  const fbGradId = `meta-fb-fill-${uid}`;

  const visibleVideos = React.useMemo(() => {
    const filtered =
      channel === 'all'
        ? meta.topVideos
        : meta.topVideos.filter((video) => video.platform === channel);
    return filtered.slice(0, 3);
  }, [meta.topVideos, channel]);

  const subtitleText = React.useMemo(() => {
    if (meta.status.connected && meta.status.instagramUsername) {
      const handle = meta.status.instagramUsername.startsWith('@')
        ? meta.status.instagramUsername
        : `@${meta.status.instagramUsername}`;
      return `Facebook & Instagram (${handle}) · atualização automática`;
    }
    return 'Facebook & Instagram · atualização automática';
  }, [meta.status.connected, meta.status.instagramUsername]);

  const showDelta = meta.totalViews > 0 && meta.viewsDeltaPct !== 0;

  return (
    <MinimalCard
      variant="frosted"
      className={cn('flex flex-col justify-between gap-4', className)}
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex shrink-0 items-center gap-1">
              <InstagramLogo size={16} />
              <FacebookLogo size={16} />
            </div>
            <h2 className="text-[17px] font-semibold leading-snug tracking-[-0.025em] text-[#141519]">
              Visualizações · Meta
            </h2>
            {(instagramUrl || facebookUrl) ? (
              <div className="flex items-center gap-1">
                {instagramUrl ? (
                  <a
                    href={instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Abrir perfil do Instagram"
                    className="inline-flex items-center gap-1 rounded-full border-[1.25px] border-[#1B66F0]/80 bg-[#EBF3FF] px-2 py-[3px] text-[11px] font-medium leading-none tracking-[-0.01em] text-[#1554C9] shadow-[0_1px_2px_rgba(27,102,240,0.08)] transition-colors hover:brightness-[0.97]"
                  >
                    <InstagramLogo size={14} />
                    <span>IG</span>
                    <ArrowUpRight className="h-2.5 w-2.5" />
                  </a>
                ) : null}
                {facebookUrl ? (
                  <a
                    href={facebookUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Abrir página do Facebook"
                    className="inline-flex items-center gap-1 rounded-full border-[1.25px] border-[#F57C00]/80 bg-[#FFF3E6] px-2 py-[3px] text-[11px] font-medium leading-none tracking-[-0.01em] text-[#C45A00] shadow-[0_1px_2px_rgba(245,124,0,0.08)] transition-colors hover:brightness-[0.97]"
                  >
                    <FacebookLogo size={14} />
                    <span>FB</span>
                    <ArrowUpRight className="h-2.5 w-2.5" />
                  </a>
                ) : null}
              </div>
            ) : null}
          </div>
          <p className="mt-0.5 text-[12px] text-slate-400">{subtitleText}</p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {meta.status.connected ? (
            <MinimalStatusPill tone="green" icon="check">
              Meta Live
            </MinimalStatusPill>
          ) : dataMode === 'preview' ? (
            <MinimalStatusPill tone="amber" icon="fast">
              Preview
            </MinimalStatusPill>
          ) : (
            <button
              type="button"
              onClick={onConnectMeta}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border-[1.25px] border-[#1B66F0]/80 bg-[#EBF3FF] px-3 py-1 text-[11.5px] font-medium leading-none tracking-[-0.01em] text-[#1554C9] shadow-[0_1px_2px_rgba(27,102,240,0.08)] transition-all hover:-translate-y-[0.5px] hover:brightness-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B66F0]/35"
            >
              <Plug className="h-3 w-3" />
              <span>Conectar Meta</span>
            </button>
          )}
        </div>
      </div>

      {/* Channel segmented filter + subtle legend */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Filtrar canal Meta"
          className="inline-flex items-center rounded-full border border-slate-900/[0.06] bg-slate-900/[0.04] p-0.5"
        >
          {CHANNEL_OPTIONS.map((opt) => {
            const active = channel === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setChannel(opt.key)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] tracking-[-0.01em] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2052E8]/35',
                  active
                    ? 'bg-white font-semibold text-[#141519] shadow-[0_1px_4px_rgba(14,32,96,0.10)]'
                    : 'font-medium text-slate-500 hover:text-[#141519]',
                )}
              >
                {opt.key === 'instagram' ? <InstagramLogo size={16} /> : null}
                {opt.key === 'facebook' ? <FacebookLogo size={16} /> : null}
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500">
          {channel !== 'facebook' ? (
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: INSTAGRAM_COBALT }}
              />
              <InstagramLogo size={16} />
              Instagram
            </span>
          ) : null}
          {channel !== 'instagram' ? (
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: FACEBOOK_ORANGE }}
              />
              <FacebookLogo size={16} />
              Facebook
            </span>
          ) : null}
        </div>
      </div>

      {/* Spacious Main Chart (240px) */}
      <div className="relative h-[240px] w-full min-w-0">
        {isEmptyLive ? (
          <div className="flex h-full w-full flex-col items-center justify-center rounded-[16px] border border-dashed border-slate-900/[0.10] bg-white/50 px-6 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EEF4FF] text-[#2052E8]">
              <Play className="h-4 w-4 fill-current" />
            </div>
            <p className="mt-3 text-[13.5px] font-semibold tracking-[-0.015em] text-[#141519]">
              Sem visualizações sincronizadas neste período
            </p>
            <p className="mt-1 max-w-[300px] text-[12px] leading-relaxed text-slate-500">
              Conecte a API da Meta para acompanhar Reels do Instagram e vídeos do Facebook automaticamente.
            </p>
            <button
              type="button"
              onClick={onConnectMeta}
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#141519] px-4 py-2 text-[12px] font-semibold text-white shadow-[0_8px_20px_rgba(20,21,25,0.18)] transition-colors hover:bg-[#2052E8]"
            >
              <Plug className="h-3.5 w-3.5" />
              <span>Conectar Facebook &amp; Instagram</span>
            </button>
          </div>
        ) : mounted ? (
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <AreaChart
              data={meta.series}
              margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
            >
              <defs>
                <linearGradient id={igGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={INSTAGRAM_COBALT} stopOpacity={0.22} />
                  <stop offset="85%" stopColor={INSTAGRAM_COBALT} stopOpacity={0.02} />
                  <stop offset="100%" stopColor={INSTAGRAM_COBALT} stopOpacity={0} />
                </linearGradient>
                <linearGradient id={fbGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={FACEBOOK_ORANGE} stopOpacity={0.18} />
                  <stop offset="85%" stopColor={FACEBOOK_ORANGE} stopOpacity={0.02} />
                  <stop offset="100%" stopColor={FACEBOOK_ORANGE} stopOpacity={0} />
                </linearGradient>
              </defs>

              <CartesianGrid
                vertical={false}
                stroke="rgba(15, 23, 42, 0.055)"
                strokeWidth={1}
              />

              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                dy={6}
                minTickGap={16}
                tick={{
                  fill: '#64748B',
                  fontSize: 10.5,
                  fontWeight: 500,
                }}
              />

              <YAxis
                axisLine={false}
                tickLine={false}
                width={44}
                tickFormatter={(value: number) => formatCompact(value)}
                tick={{
                  fill: '#64748B',
                  fontSize: 10.5,
                  fontWeight: 500,
                }}
              />

              <Tooltip
                cursor={{
                  stroke: 'rgba(32, 82, 232, 0.22)',
                  strokeWidth: 1,
                  strokeDasharray: '3 4',
                }}
                content={MetaTooltipContent}
              />

              {channel !== 'instagram' ? (
                <Area
                  type="monotone"
                  dataKey="facebookViews"
                  name="Facebook"
                  stroke={FACEBOOK_ORANGE}
                  strokeWidth={2}
                  fill={`url(#${fbGradId})`}
                  dot={false}
                  activeDot={{
                    r: 4,
                    fill: FACEBOOK_ORANGE,
                    stroke: '#FFFFFF',
                    strokeWidth: 2,
                  }}
                  animationDuration={500}
                />
              ) : null}

              {channel !== 'facebook' ? (
                <Area
                  type="monotone"
                  dataKey="instagramViews"
                  name="Instagram"
                  stroke={INSTAGRAM_COBALT}
                  strokeWidth={2.1}
                  fill={`url(#${igGradId})`}
                  dot={false}
                  activeDot={{
                    r: 4.2,
                    fill: INSTAGRAM_COBALT,
                    stroke: '#FFFFFF',
                    strokeWidth: 2,
                  }}
                  animationDuration={500}
                />
              ) : null}
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-full w-full rounded-[16px] bg-white/50" />
        )}
      </div>

      {/* Top Videos Section */}
      <MinimalSectionGroup
        title="TOP VÍDEOS NO PERÍODO"
        meta={TIMEFRAME_LABEL[timeframe]}
      >
        {visibleVideos.length > 0 ? (
          visibleVideos.map((video) => {
            const isInstagram = video.platform === 'instagram';
            return (
              <MinimalRow
                key={video.id}
                onClick={
                  video.permalink
                    ? () =>
                        window.open(
                          video.permalink,
                          '_blank',
                          'noopener,noreferrer',
                        )
                    : undefined
                }
                icon={
                  <Play
                    className={cn(
                      'h-3.5 w-3.5',
                      isInstagram ? 'text-[#2052E8]' : 'text-[#B4690E]',
                    )}
                  />
                }
                title={video.title}
                subtitle={`${formatCompact(video.likes)} curtidas · ${formatPublishedDate(video.publishedAt)}`}
                pill={
                  <div className="inline-flex items-center gap-1.5">
                    {isInstagram ? (
                      <InstagramLogo size={16} />
                    ) : (
                      <FacebookLogo size={16} />
                    )}
                    <MinimalStatusPill tone={isInstagram ? 'blue' : 'amber'}>
                      {isInstagram ? 'IG' : 'FB'}
                    </MinimalStatusPill>
                  </div>
                }
                meta={`${formatCompact(video.views)} views`}
              />
            );
          })
        ) : (
          <div className="px-3.5 py-4 text-center text-[12px] text-slate-400">
            {isEmptyLive
              ? 'Conecte Meta para listar seus Reels e vídeos com maior alcance.'
              : 'Nenhum vídeo registrado para este canal no período.'}
          </div>
        )}
      </MinimalSectionGroup>

      {/* Bottom Open Stat Strip (3 columns) */}
      <MinimalStatStrip
        divided
        columns={3}
        items={[
          {
            id: 'meta-total-views',
            label: 'Total Views',
            value: formatCompact(meta.totalViews),
            hint: showDelta ? formatDeltaPct(meta.viewsDeltaPct) : undefined,
            tone: showDelta
              ? meta.viewsDeltaPct >= 0
                ? 'green'
                : 'rose'
              : undefined,
          },
          {
            id: 'meta-ig-views',
            label: 'Instagram',
            value: formatCompact(meta.instagramViews),
            hint:
              meta.instagramFollowers > 0
                ? `${formatCompact(meta.instagramFollowers)} seg.`
                : undefined,
          },
          {
            id: 'meta-fb-views',
            label: 'Facebook',
            value: formatCompact(meta.facebookViews),
            hint:
              meta.facebookFollowers > 0
                ? `${formatCompact(meta.facebookFollowers)} seg.`
                : undefined,
          },
        ]}
      />
    </MinimalCard>
  );
}

export default MetaViewsChart;
