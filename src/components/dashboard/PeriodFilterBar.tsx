'use client';

import * as React from 'react';
import {
  Layers,
  Network,
  Plug,
  Plus,
  RefreshCw,
} from 'lucide-react';
import type { SkyBackdropVariant } from '@/lib/art-system';
import type { BrandProject, DataMode, TimeframeKey } from '@/lib/types';
import { ACCENT_TOKENS, cn } from '@/lib/utils';

export interface PeriodFilterBarProps {
  brands: BrandProject[];
  activeBrandId: string;
  onSelectBrand: (id: string) => void;
  timeframe: TimeframeKey;
  onTimeframeChange: (tf: TimeframeKey) => void;
  dataMode: DataMode;
  metaConnected: boolean;
  whopConnected: boolean;
  webhookSynced: boolean;
  isSyncing: boolean;
  lastUpdatedAt?: string;
  skyVariant?: SkyBackdropVariant;
  onSkyVariantChange?: (v: SkyBackdropVariant) => void;
  onSyncAll: () => void;
  onOpenIntegrations: () => void;
  onOpenCreateBrand: () => void;
  onOpenGraph: () => void;
  onOpenPhases: () => void;
  className?: string;
}

interface TimeframeOption {
  key: TimeframeKey;
  shortLabel: string;
  detailLabel: string;
  fullLabel: string;
}

const TIMEFRAME_OPTIONS: TimeframeOption[] = [
  { key: '1d', shortLabel: '1D', detailLabel: 'Hoje', fullLabel: '1D · Hoje' },
  { key: '7d', shortLabel: '7D', detailLabel: 'Semana', fullLabel: '7D · Semana' },
  { key: '30d', shortLabel: '30D', detailLabel: 'Mês', fullLabel: '30D · Mês' },
  { key: '1y', shortLabel: '1A', detailLabel: 'Ano', fullLabel: '1A · Ano' },
];

interface SkyVariantOption {
  key: SkyBackdropVariant;
  label: string;
  dotClass: string;
  title: string;
}

const SKY_VARIANT_OPTIONS: SkyVariantOption[] = [
  {
    key: 'video',
    label: 'Vídeo',
    dotClass: 'bg-[#2052E8]',
    title: 'Céu animado em vídeo',
  },
  {
    key: 'light-a',
    label: 'Claro A',
    dotClass: 'bg-[#7FB4FF]',
    title: 'Céu claro atmosférico A',
  },
  {
    key: 'light-b',
    label: 'Claro B',
    dotClass: 'bg-[#F5C57A]',
    title: 'Céu claro horizonte B',
  },
];

function getBrandInitials(name: string): string {
  return (
    name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase() || 'BR'
  );
}

function formatUpdatedClock(iso?: string): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(parsed);
}

export function PeriodFilterBar({
  brands,
  activeBrandId,
  onSelectBrand,
  timeframe,
  onTimeframeChange,
  dataMode,
  metaConnected,
  whopConnected,
  webhookSynced,
  isSyncing,
  lastUpdatedAt,
  skyVariant,
  onSkyVariantChange,
  onSyncAll,
  onOpenIntegrations,
  onOpenCreateBrand,
  onOpenGraph,
  onOpenPhases,
  className,
}: PeriodFilterBarProps) {
  const updatedClock = React.useMemo(
    () => formatUpdatedClock(lastUpdatedAt),
    [lastUpdatedAt],
  );

  const whopActive = whopConnected || webhookSynced;
  const needsConnection = dataMode === 'live' && !metaConnected && !whopActive;

  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-2.5 rounded-[20px] border border-white/75 bg-white/82 px-3 py-2.5 text-[#141519] shadow-[0_14px_40px_rgba(14,32,96,0.10)] backdrop-blur-xl sm:px-4',
        className,
      )}
    >
      {/* Left: Brand switcher pills + quick create + view jumps */}
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <div
          role="group"
          aria-label="Selecionar marca"
          className="flex max-w-full flex-wrap items-center gap-1 rounded-full border border-slate-900/[0.06] bg-slate-900/[0.035] p-1"
        >
          {brands.map((brand) => {
            const isActive = brand.id === activeBrandId;
            const accent = ACCENT_TOKENS[brand.tone];

            return (
              <button
                key={brand.id}
                type="button"
                onClick={() => onSelectBrand(brand.id)}
                aria-pressed={isActive}
                title={`${brand.name} · ${brand.niche}`}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium tracking-[-0.01em] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2052E8]/35',
                  isActive
                    ? 'bg-white font-semibold text-[#141519] shadow-[0_2px_10px_rgba(14,32,96,0.10)] ring-1 ring-slate-900/[0.06]'
                    : 'text-slate-500 hover:bg-white/70 hover:text-[#141519]',
                )}
              >
                {brand.logoImage ? (
                  <img
                    src={brand.logoImage}
                    alt={brand.name}
                    className="h-4 w-4 shrink-0 rounded-full object-cover ring-1 ring-slate-900/[0.08]"
                  />
                ) : (
                  <span
                    className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[8.5px] font-bold text-white"
                    style={{ backgroundColor: accent.hex }}
                  >
                    {getBrandInitials(brand.name)}
                  </span>
                )}
                <span className="max-w-[110px] truncate">{brand.name}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={onOpenCreateBrand}
            aria-label="Criar nova marca"
            title="Nova marca"
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-dashed border-slate-300 bg-white/80 text-slate-500 transition-colors hover:border-slate-900/30 hover:bg-white hover:text-[#141519] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2052E8]/35"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="hidden h-4 w-px bg-slate-900/[0.08] xl:block" />

        <div className="hidden items-center gap-1 xl:flex">
          <button
            type="button"
            onClick={onOpenGraph}
            title="Abrir marca no Grafo"
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11.5px] font-medium text-slate-500 transition-colors hover:bg-white/75 hover:text-[#141519] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2052E8]/35"
          >
            <Network className="h-3.5 w-3.5" />
            <span>Grafo</span>
          </button>
          <button
            type="button"
            onClick={onOpenPhases}
            title="Ver Fases da marca"
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11.5px] font-medium text-slate-500 transition-colors hover:bg-white/75 hover:text-[#141519] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2052E8]/35"
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Fases</span>
          </button>
        </div>
      </div>

      {/* Center: Segmented Timeframe Filter */}
      <div
        role="tablist"
        aria-label="Período de análise"
        className="inline-flex items-center rounded-full border border-slate-900/[0.06] bg-slate-900/[0.04] p-1"
      >
        {TIMEFRAME_OPTIONS.map((option) => {
          const isSelected = timeframe === option.key;
          return (
            <button
              key={option.key}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => onTimeframeChange(option.key)}
              className={cn(
                'inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11.5px] tracking-[-0.01em] whitespace-nowrap transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2052E8]/35',
                isSelected
                  ? 'bg-[#141519] font-semibold text-white shadow-[0_4px_12px_rgba(20,21,25,0.22)]'
                  : 'font-medium text-slate-500 hover:text-[#141519]',
              )}
            >
              <span>{option.shortLabel}</span>
              <span
                className={cn(
                  'hidden sm:inline',
                  isSelected ? 'text-white/75' : 'text-slate-400',
                )}
              >
                · {option.detailLabel}
              </span>
            </button>
          );
        })}
      </div>

      {/* Right: Sky Switcher + Connection indicators + Sync + Integrations */}
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
        {skyVariant && onSkyVariantChange ? (
          <div
            role="group"
            aria-label="Estilo do céu de fundo"
            className="inline-flex items-center gap-0.5 rounded-full border border-slate-900/[0.06] bg-slate-900/[0.04] p-0.5"
          >
            {SKY_VARIANT_OPTIONS.map((opt) => {
              const active = skyVariant === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => onSkyVariantChange(opt.key)}
                  aria-pressed={active}
                  title={opt.title}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10.5px] tracking-[-0.01em] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2052E8]/35',
                    active
                      ? 'bg-white font-semibold text-[#141519] shadow-[0_1px_5px_rgba(14,32,96,0.12)]'
                      : 'font-medium text-slate-500 hover:text-[#141519]',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'h-2 w-2 rounded-full ring-1 ring-slate-900/10',
                      opt.dotClass,
                    )}
                  />
                  <span className="hidden md:inline">{opt.label}</span>
                </button>
              );
            })}
          </div>
        ) : null}

        <div className="flex items-center gap-1.5 rounded-full border border-slate-900/[0.06] bg-white/60 px-2.5 py-1.5">
          <button
            type="button"
            onClick={onOpenIntegrations}
            title={
              metaConnected
                ? 'Meta conectado (Instagram & Facebook)'
                : dataMode === 'preview'
                  ? 'Meta em modo Preview · clique para conectar'
                  : 'Meta desconectado · clique para conectar'
            }
            className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 transition-colors hover:text-[#141519]"
          >
            <span
              className={cn(
                'h-2 w-2 rounded-full',
                metaConnected
                  ? 'bg-[#147A4B]'
                  : dataMode === 'preview'
                    ? 'bg-[#D98218]'
                    : 'bg-slate-300',
              )}
            />
            <span>Meta</span>
          </button>

          <span className="h-3 w-px bg-slate-900/[0.08]" />

          <button
            type="button"
            onClick={onOpenIntegrations}
            title={
              webhookSynced
                ? 'Whop Webhook ativo em tempo real'
                : whopConnected
                  ? 'Whop API conectada'
                  : dataMode === 'preview'
                    ? 'Whop em modo Preview · clique para conectar'
                    : 'Whop desconectado · clique para conectar'
            }
            className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 transition-colors hover:text-[#141519]"
          >
            <span
              className={cn(
                'h-2 w-2 rounded-full',
                whopActive
                  ? 'bg-[#147A4B]'
                  : dataMode === 'preview'
                    ? 'bg-[#D98218]'
                    : 'bg-slate-300',
              )}
            />
            <span>Whop</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onSyncAll}
          disabled={isSyncing}
          title={
            updatedClock
              ? `Atualizado às ${updatedClock} · clique para sincronizar`
              : 'Sincronizar Meta, Whop e tráfego'
          }
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border border-slate-900/[0.08] bg-white/80 px-3 py-1.5 text-[11.5px] font-medium text-[#141519] transition-all hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2052E8]/35 disabled:cursor-not-allowed disabled:opacity-65',
          )}
        >
          <RefreshCw
            className={cn(
              'h-3.5 w-3.5 text-slate-500',
              isSyncing && 'animate-spin text-[#2052E8]',
            )}
          />
          <span>{isSyncing ? 'Sincronizando' : 'Sincronizar'}</span>
          {updatedClock && !isSyncing ? (
            <span className="hidden text-[10.5px] font-normal text-slate-400 tabular-nums 2xl:inline">
              {updatedClock}
            </span>
          ) : null}
        </button>

        <button
          type="button"
          onClick={onOpenIntegrations}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11.5px] font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2052E8]/35',
            needsConnection
              ? 'bg-[#2052E8] text-white shadow-[0_6px_16px_rgba(32,82,232,0.26)] hover:bg-[#1943C4]'
              : 'border border-slate-900/[0.08] bg-slate-900/[0.04] text-[#141519] hover:bg-slate-900/[0.08]',
          )}
        >
          <Plug className="h-3.5 w-3.5" />
          <span>Integrações</span>
        </button>
      </div>
    </div>
  );
}

export default PeriodFilterBar;
