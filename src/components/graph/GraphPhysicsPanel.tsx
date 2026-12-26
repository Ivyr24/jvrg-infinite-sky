'use client';

import * as React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { RotateCcw, X } from 'lucide-react';
import type {
  DuotoneTone,
  GraphPhysicsConfig,
  ObsidianNodeGroup,
} from '@/lib/types';
import { cn } from '@/lib/utils';
import {
  DuotoneIcon,
  type DuotoneIconName,
} from '@/components/icons/DuotoneIcons';
import { DuotonePillBadge } from '@/components/icons/DuotonePillBadge';

export interface GraphPhysicsPanelProps {
  open: boolean;
  onToggleOpen: () => void;
  hideTrigger?: boolean;
  physics: GraphPhysicsConfig;
  onChangePhysics: (patch: Partial<GraphPhysicsConfig>) => void;
  onResetPhysics: () => void;
  searchQuery: string;
  onChangeSearch: (query: string) => void;
  matchCount: number;
  totalCount: number;
  visibleGroups: Record<ObsidianNodeGroup, boolean>;
  onToggleGroup: (group: ObsidianNodeGroup) => void;
  onResetGroups: () => void;
  groupCounts: Partial<Record<ObsidianNodeGroup, number>>;
  className?: string;
}

interface GroupChipMeta {
  group: ObsidianNodeGroup;
  label: string;
  icon: DuotoneIconName;
  tone: DuotoneTone;
}

const GROUP_CHIPS: GroupChipMeta[] = [
  { group: 'brand', label: 'Brand', icon: 'secure', tone: 'navy' },
  { group: 'product', label: 'Product', icon: 'boot', tone: 'orange' },
  { group: 'videos', label: 'Videos', icon: 'video', tone: 'blue' },
  { group: 'refs', label: 'Refs', icon: 'eye', tone: 'cyan' },
  { group: 'ideas', label: 'Ideas', icon: 'spark', tone: 'purple' },
  { group: 'bio', label: 'Bio', icon: 'link', tone: 'blue' },
  { group: 'whop', label: 'Whop', icon: 'finance', tone: 'green' },
  { group: 'skills', label: 'Skills', icon: 'simple', tone: 'purple' },
  { group: 'other-brand', label: 'Brands', icon: 'graph', tone: 'navy' },
];

interface SliderRowProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  displayValue: string;
  accent?: 'cobalt' | 'solar';
  onChange: (value: number) => void;
}

function SliderRow({
  id,
  label,
  value,
  min,
  max,
  step,
  displayValue,
  accent = 'cobalt',
  onChange,
}: SliderRowProps) {
  const pct = Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));
  const fillHex = accent === 'solar' ? '#FF8A1E' : '#2048FF';

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={id}
          className="text-[11.5px] font-medium text-slate-700 select-none"
        >
          {label}
        </label>
        <span className="font-mono text-[10.5px] font-medium text-slate-500 tabular-nums">
          {displayValue}
        </span>
      </div>
      <div className="relative flex items-center">
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          style={{
            background: `linear-gradient(90deg, ${fillHex} 0%, ${fillHex} ${pct}%, rgba(15,23,42,0.1) ${pct}%, rgba(15,23,42,0.1) 100%)`,
          }}
          className="h-1.5 w-full cursor-pointer appearance-none rounded-full outline-none [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-[#141519] [&::-webkit-slider-thumb]:shadow-[0_2px_6px_rgba(14,32,96,0.28)] [&::-moz-range-thumb]:h-3.5 [&::-moz-range-thumb]:w-3.5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:bg-[#141519]"
        />
      </div>
    </div>
  );
}

interface ToggleRowProps {
  id: string;
  label: string;
  checked: boolean;
  onToggle: (next: boolean) => void;
}

function ToggleRow({ id, label, checked, onToggle }: ToggleRowProps) {
  return (
    <div className="flex items-center justify-between gap-2 py-0.5">
      <label
        htmlFor={id}
        className="text-[11.5px] font-medium text-slate-700 select-none cursor-pointer"
      >
        {label}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onToggle(!checked)}
        className={cn(
          'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-150 cursor-pointer focus:outline-none',
          checked ? 'bg-[#2048FF]' : 'bg-slate-200',
        )}
      >
        <span
          className={cn(
            'inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform duration-150',
            checked ? 'translate-x-[18px]' : 'translate-x-[3px]',
          )}
        />
      </button>
    </div>
  );
}

export function GraphPhysicsPanel({
  open,
  onToggleOpen,
  hideTrigger = false,
  physics,
  onChangePhysics,
  onResetPhysics,
  searchQuery,
  onChangeSearch,
  matchCount,
  totalCount,
  visibleGroups,
  onToggleGroup,
  onResetGroups,
  groupCounts,
  className,
}: GraphPhysicsPanelProps) {
  const hiddenGroupCount = React.useMemo(
    () =>
      GROUP_CHIPS.filter(
        (c) => (groupCounts[c.group] ?? 0) > 0 && visibleGroups[c.group] === false,
      ).length,
    [groupCounts, visibleGroups],
  );

  const hasActiveFilter = searchQuery.trim().length > 0 || hiddenGroupCount > 0;

  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onToggleOpen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onToggleOpen]);

  return (
    <div className={cn('relative flex flex-col items-end', className)}>
      {/* Top-Right Floating Toggle Pill (omitted when launched from unified top-right menu) */}
      {!hideTrigger ? (
        <button
          type="button"
          onClick={onToggleOpen}
          aria-expanded={open}
          aria-controls="obsidian-graph-controls-drawer"
          className={cn(
            'inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 font-sans text-[12.5px] font-medium tracking-[-0.01em] transition-all duration-150 cursor-pointer backdrop-blur-xl',
            open
              ? 'border-[#141519] bg-[#141519] text-white shadow-[0_12px_30px_rgba(14,24,60,0.26)]'
              : 'border-white/60 bg-white/55 text-[#141519] shadow-[0_10px_28px_rgba(12,28,84,0.14),inset_0_1px_0_rgba(255,255,255,0.65)] hover:bg-white/75',
          )}
        >
          <DuotoneIcon name="sliders" tone={open ? 'purple' : 'blue'} size={15} />
          <span>Graph Controls</span>
          {hasActiveFilter && !open ? (
            <span className="flex h-2 w-2 rounded-full bg-[#9A8BF2]" />
          ) : null}
        </button>
      ) : null}

      {/* Collapsible Minimalist Obsidian Drawer */}
      <AnimatePresence>
        {open ? (
          <motion.section
            id="obsidian-graph-controls-drawer"
            aria-label="Obsidian Graph Controls"
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="mt-2 flex max-h-[calc(100dvh-10rem)] w-[316px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-slate-900/[0.09] bg-white/95 shadow-[0_24px_60px_rgba(14,32,96,0.2)] backdrop-blur-xl"
          >
            {/* Header */}
            <div className="flex shrink-0 items-center justify-between border-b border-slate-900/[0.07] px-4 py-3 [@media(max-height:780px)]:py-2.5">
              <div className="flex items-center gap-2">
                <DuotoneIcon name="graph" tone="blue" size={16} />
                <span className="font-sans text-[16px] font-semibold leading-none tracking-[-0.025em] text-[#141519]">
                  Graph View
                </span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-medium text-slate-600 tabular-nums">
                  {totalCount} nodes
                </span>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    onResetPhysics();
                    onResetGroups();
                    onChangeSearch('');
                  }}
                  title="Reset graph settings"
                  aria-label="Reset graph settings"
                  className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleOpen}
                  aria-label="Close graph controls"
                  className="flex h-6 w-6 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Scrollable Settings Body */}
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-3.5 [@media(max-height:780px)]:space-y-3 [@media(max-height:780px)]:py-2.5">
              {/* 1. Search Input */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-slate-400">
                    Search
                  </span>
                  {searchQuery.trim().length > 0 ? (
                    <span className="font-mono text-[10px] font-medium text-[#FF8A1E] tabular-nums">
                      {matchCount} {matchCount === 1 ? 'match' : 'matches'}
                    </span>
                  ) : null}
                </div>
                <div className="relative flex items-center">
                  <span className="pointer-events-none absolute left-2.5 flex items-center">
                    <DuotoneIcon name="search" tone="navy" size={14} />
                  </span>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => onChangeSearch(e.target.value)}
                    placeholder="Filter nodes, REFs, skills..."
                    className="w-full rounded-xl border border-slate-900/[0.1] bg-slate-50/75 py-2 pl-8 pr-7 text-[12px] text-[#141519] placeholder:text-slate-400 transition-colors focus:border-[#2048FF] focus:bg-white focus:outline-none"
                  />
                  {searchQuery ? (
                    <button
                      type="button"
                      onClick={() => onChangeSearch('')}
                      aria-label="Clear search"
                      className="absolute right-2 flex h-5 w-5 items-center justify-center rounded-full text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  ) : null}
                </div>
              </div>

              {/* 2. Groups (Image 8 DuotonePillBadges) */}
              <div className="space-y-2 border-t border-slate-900/[0.06] pt-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-slate-400">
                    Groups
                  </span>
                  {hiddenGroupCount > 0 ? (
                    <button
                      type="button"
                      onClick={onResetGroups}
                      className="text-[11px] font-medium text-[#2048FF] hover:underline cursor-pointer"
                    >
                      Show all
                    </button>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {GROUP_CHIPS.map((chip) => {
                    const count = groupCounts[chip.group] ?? 0;
                    if (count === 0) return null;
                    const isVisible = visibleGroups[chip.group] !== false;
                    return (
                      <DuotonePillBadge
                        key={chip.group}
                        icon={chip.icon}
                        label={`${chip.label} (${count})`}
                        tone={chip.tone}
                        size="xs"
                        active={isVisible}
                        onClick={() => onToggleGroup(chip.group)}
                        className={cn(
                          'transition-opacity duration-150',
                          !isVisible && 'opacity-40 grayscale-[35%]',
                        )}
                      />
                    );
                  })}
                </div>
              </div>

              {/* 3. Display Sliders & Toggles */}
              <div className="space-y-2.5 border-t border-slate-900/[0.06] pt-3">
                <span className="block font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-slate-400">
                  Display
                </span>

                <SliderRow
                  id="graph-text-fade"
                  label="Text fade threshold"
                  value={physics.textFadeThreshold}
                  min={0.3}
                  max={2.0}
                  step={0.02}
                  displayValue={physics.textFadeThreshold.toFixed(2)}
                  accent="cobalt"
                  onChange={(v) => onChangePhysics({ textFadeThreshold: v })}
                />

                <SliderRow
                  id="graph-node-size"
                  label="Node size"
                  value={physics.nodeSizeScale}
                  min={0.6}
                  max={1.6}
                  step={0.05}
                  displayValue={`${Math.round(physics.nodeSizeScale * 100)}%`}
                  accent="cobalt"
                  onChange={(v) => onChangePhysics({ nodeSizeScale: v })}
                />

                <SliderRow
                  id="graph-link-thickness"
                  label="Link thickness"
                  value={physics.linkThickness}
                  min={0.4}
                  max={2.8}
                  step={0.1}
                  displayValue={`${physics.linkThickness.toFixed(1)}px`}
                  accent="cobalt"
                  onChange={(v) => onChangePhysics({ linkThickness: v })}
                />

                <div className="space-y-1 pt-0.5">
                  <ToggleRow
                    id="graph-show-arrows"
                    label="Arrows"
                    checked={physics.showArrows}
                    onToggle={(checked) =>
                      onChangePhysics({ showArrows: checked })
                    }
                  />
                  <ToggleRow
                    id="graph-show-orphans"
                    label="Show orphans"
                    checked={physics.showOrphans}
                    onToggle={(checked) =>
                      onChangePhysics({ showOrphans: checked })
                    }
                  />
                </div>
              </div>

              {/* 4. Forces Sliders (Live d3-force updates) */}
              <div className="space-y-2.5 border-t border-slate-900/[0.06] pt-3">
                <span className="block font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-slate-400">
                  Forces
                </span>

                <SliderRow
                  id="graph-center-force"
                  label="Center force"
                  value={physics.centerForce}
                  min={0.02}
                  max={0.45}
                  step={0.01}
                  displayValue={physics.centerForce.toFixed(2)}
                  accent="solar"
                  onChange={(v) => onChangePhysics({ centerForce: v })}
                />

                <SliderRow
                  id="graph-repel-force"
                  label="Repel force"
                  value={physics.repelForce}
                  min={80}
                  max={700}
                  step={10}
                  displayValue={`${Math.round(physics.repelForce)}`}
                  accent="solar"
                  onChange={(v) => onChangePhysics({ repelForce: v })}
                />

                <SliderRow
                  id="graph-link-force"
                  label="Link force"
                  value={physics.linkForce}
                  min={0.1}
                  max={1.5}
                  step={0.04}
                  displayValue={physics.linkForce.toFixed(2)}
                  accent="solar"
                  onChange={(v) => onChangePhysics({ linkForce: v })}
                />

                <SliderRow
                  id="graph-link-distance"
                  label="Link distance"
                  value={physics.linkDistance}
                  min={40}
                  max={180}
                  step={4}
                  displayValue={`${Math.round(physics.linkDistance)}px`}
                  accent="solar"
                  onChange={(v) => onChangePhysics({ linkDistance: v })}
                />
              </div>
            </div>
          </motion.section>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

export default GraphPhysicsPanel;
