'use client';

import * as React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { PanelRightOpen } from 'lucide-react';
import type {
  BrandProject,
  DataMode,
  GraphPhysicsConfig,
  NodePosition,
  ObsidianGraphNode,
  ObsidianNodeGroup,
} from '@/lib/types';
import {
  DEFAULT_GRAPH_PHYSICS,
  buildObsidianGraphData,
} from '@/data/initial-brands';
import {
  ObsidianCanvasGraph,
  type ObsidianCanvasGraphHandle,
} from './ObsidianCanvasGraph';
import { GraphPhysicsPanel } from './GraphPhysicsPanel';
import { BrandPreviewCard } from './BrandPreviewCard';

export interface SkyGraphViewProps {
  brands: BrandProject[];
  activeBrandId: string;
  dataMode: DataMode;
  controlsOpen?: boolean;
  onControlsOpenChange?: (open: boolean) => void;
  onActiveFilterChange?: (hasFilter: boolean) => void;
  onSelectBrand: (brandId: string) => void;
  onOpenBrandProject: (brandId: string, branchOrPhaseId?: string) => void;
  onOpenDashboard?: () => void;
  onMoveBrandHub?: (brandId: string, pos: NodePosition) => void;
  onMoveBranch?: (brandId: string, branchId: string, pos: NodePosition) => void;
  onOpenCreateBrand: () => void;
  onViewportChange?: (vp: { x: number; y: number; zoom: number }) => void;
}

const ALL_GROUPS_VISIBLE: Record<ObsidianNodeGroup, boolean> = {
  brand: true,
  product: true,
  videos: true,
  bio: true,
  whop: true,
  refs: true,
  ideas: true,
  skills: true,
  'other-brand': true,
};

function matchesQuery(node: ObsidianGraphNode, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return false;
  return (
    node.label.toLowerCase().includes(q) ||
    node.group.toLowerCase().includes(q) ||
    (node.metricHint?.toLowerCase().includes(q) ?? false) ||
    (node.description?.toLowerCase().includes(q) ?? false)
  );
}

export function SkyGraphView({
  brands,
  activeBrandId,
  dataMode,
  controlsOpen: controlledControlsOpen,
  onControlsOpenChange,
  onActiveFilterChange,
  onSelectBrand,
  onOpenBrandProject,
  onOpenDashboard,
  onViewportChange,
}: SkyGraphViewProps) {
  const graphRef = React.useRef<ObsidianCanvasGraphHandle | null>(null);

  const [physics, setPhysics] = React.useState<GraphPhysicsConfig>(() => ({
    ...DEFAULT_GRAPH_PHYSICS,
  }));
  const [internalControlsOpen, setInternalControlsOpen] = React.useState(false);
  const isControlsControlled = typeof controlledControlsOpen === 'boolean';
  const controlsOpen = isControlsControlled
    ? controlledControlsOpen
    : internalControlsOpen;
  const setControlsOpen = React.useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      const resolved = typeof next === 'function' ? next(controlsOpen) : next;
      if (isControlsControlled) {
        onControlsOpenChange?.(resolved);
      } else {
        setInternalControlsOpen(resolved);
      }
    },
    [controlsOpen, isControlsControlled, onControlsOpenChange],
  );
  const [cardOpen, setCardOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [visibleGroups, setVisibleGroups] =
    React.useState<Record<ObsidianNodeGroup, boolean>>(ALL_GROUPS_VISIBLE);
  const [selectedNodeId, setSelectedNodeId] = React.useState<string | null>(
    null,
  );
  const [zoomPercent, setZoomPercent] = React.useState(100);

  const graphData = React.useMemo(
    () => buildObsidianGraphData(brands, dataMode),
    [brands, dataMode],
  );

  const activeBrand = React.useMemo(
    () => brands.find((b) => b.id === activeBrandId) ?? brands[0],
    [brands, activeBrandId],
  );

  const groupCounts = React.useMemo(() => {
    const counts: Partial<Record<ObsidianNodeGroup, number>> = {};
    for (const node of graphData.nodes) {
      counts[node.group] = (counts[node.group] ?? 0) + 1;
    }
    return counts;
  }, [graphData.nodes]);

  const visibleNodeCount = React.useMemo(
    () =>
      graphData.nodes.filter((n) => visibleGroups[n.group] !== false).length,
    [graphData.nodes, visibleGroups],
  );

  const matchCount = React.useMemo(() => {
    if (!searchQuery.trim()) return 0;
    return graphData.nodes.filter(
      (n) => visibleGroups[n.group] !== false && matchesQuery(n, searchQuery),
    ).length;
  }, [graphData.nodes, searchQuery, visibleGroups]);

  const selectedNode = React.useMemo(() => {
    if (!selectedNodeId) return null;
    return graphData.nodes.find((n) => n.id === selectedNodeId) ?? null;
  }, [graphData.nodes, selectedNodeId]);

  const handleSelectNode = React.useCallback(
    (node: ObsidianGraphNode | null) => {
      if (!node) {
        setSelectedNodeId(null);
        return;
      }
      setSelectedNodeId(node.id);
      if (node.brandId !== activeBrandId) {
        onSelectBrand(node.brandId);
      }
    },
    [activeBrandId, onSelectBrand],
  );

  const handleDoubleClickNode = React.useCallback(
    (node: ObsidianGraphNode) => {
      onOpenBrandProject(node.brandId, node.phaseId ?? node.branchId);
    },
    [onOpenBrandProject],
  );

  const handleChangePhysics = React.useCallback(
    (patch: Partial<GraphPhysicsConfig>) => {
      setPhysics((prev) => ({ ...prev, ...patch }));
    },
    [],
  );

  const handleResetPhysics = React.useCallback(() => {
    setPhysics({ ...DEFAULT_GRAPH_PHYSICS });
  }, []);

  const handleToggleGroup = React.useCallback((group: ObsidianNodeGroup) => {
    setVisibleGroups((prev) => ({
      ...prev,
      [group]: prev[group] === false,
    }));
  }, []);

  const handleResetGroups = React.useCallback(() => {
    setVisibleGroups({ ...ALL_GROUPS_VISIBLE });
  }, []);

  const hasActiveFilter = React.useMemo(() => {
    if (searchQuery.trim().length > 0) return true;
    return Object.entries(groupCounts).some(
      ([group, count]) =>
        (count ?? 0) > 0 && visibleGroups[group as ObsidianNodeGroup] === false,
    );
  }, [groupCounts, searchQuery, visibleGroups]);

  React.useEffect(() => {
    onActiveFilterChange?.(hasActiveFilter);
  }, [hasActiveFilter, onActiveFilterChange]);

  const handleZoomChange = React.useCallback((zoom: number) => {
    setZoomPercent(Math.round(zoom * 100));
  }, []);

  return (
    <div className="relative h-full min-h-[560px] w-full overflow-hidden bg-transparent">
      {/* Ultra-Minimalist Obsidian Force-Directed Canvas 2D HiDPI Graph */}
      <ObsidianCanvasGraph
        ref={graphRef}
        graphData={graphData}
        activeBrandId={activeBrandId}
        selectedNodeId={selectedNodeId}
        physics={physics}
        searchQuery={searchQuery}
        visibleGroups={visibleGroups}
        onSelectNode={handleSelectNode}
        onDoubleClickNode={handleDoubleClickNode}
        onViewportChange={onViewportChange}
        onZoomChange={handleZoomChange}
        className="h-full w-full"
      />

      {/* Top-Right Collapsible Obsidian Graph Controls */}
      <div
        className={
          isControlsControlled
            ? 'pointer-events-none fixed right-5 top-[54px] z-40'
            : 'pointer-events-none fixed right-5 top-4 z-40'
        }
      >
        <div className="pointer-events-auto">
          <GraphPhysicsPanel
            open={controlsOpen}
            hideTrigger={isControlsControlled}
            onToggleOpen={() => setControlsOpen((prev) => !prev)}
            physics={physics}
            onChangePhysics={handleChangePhysics}
            onResetPhysics={handleResetPhysics}
            searchQuery={searchQuery}
            onChangeSearch={setSearchQuery}
            matchCount={matchCount}
            totalCount={visibleNodeCount}
            visibleGroups={visibleGroups}
            onToggleGroup={handleToggleGroup}
            onResetGroups={handleResetGroups}
            groupCounts={groupCounts}
          />
        </div>
      </div>

      {/* Right-Side Brand Preview Card (closable for full wide canvas view) */}
      <AnimatePresence>
        {activeBrand && !controlsOpen && cardOpen ? (
          <motion.div
            key="brand-preview-desktop"
            initial={{ opacity: 0, x: 16, scale: 0.985 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 16, scale: 0.985 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none fixed top-14 bottom-[104px] right-5 z-20 hidden lg:flex lg:items-center"
          >
            <BrandPreviewCard
              brand={activeBrand}
              dataMode={dataMode}
              selectedNode={selectedNode}
              onClearSelectedNode={() => setSelectedNodeId(null)}
              onOpenBrandProject={onOpenBrandProject}
              onOpenDashboard={onOpenDashboard}
              onClose={() => setCardOpen(false)}
              className="pointer-events-auto max-h-full"
            />
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Compact Brand Card on smaller screens */}
      <AnimatePresence>
        {activeBrand && !controlsOpen && cardOpen ? (
          <motion.div
            key="brand-preview-compact"
            initial={{ opacity: 0, x: 16, scale: 0.985 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 16, scale: 0.985 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none fixed top-14 bottom-[104px] right-4 z-20 flex items-center lg:hidden"
          >
            <BrandPreviewCard
              brand={activeBrand}
              dataMode={dataMode}
              selectedNode={selectedNode}
              onClearSelectedNode={() => setSelectedNodeId(null)}
              onOpenBrandProject={onOpenBrandProject}
              onOpenDashboard={onOpenDashboard}
              onClose={() => setCardOpen(false)}
              className="pointer-events-auto w-[clamp(320px,88vw,408px)] max-h-full"
            />
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Minimal Icon-Only Reopen Button when Brand Preview Card is collapsed */}
      <AnimatePresence>
        {activeBrand && !controlsOpen && !cardOpen ? (
          <motion.div
            key="brand-preview-reopen"
            initial={{ opacity: 0, x: 10, scale: 0.94 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 10, scale: 0.94 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="fixed right-5 top-[60px] z-30"
          >
            <button
              type="button"
              onClick={() => setCardOpen(true)}
              aria-label={`Abrir card de ${activeBrand.name}`}
              title={`Abrir ${activeBrand.name}`}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/60 bg-white/55 text-[#2052E8] shadow-[0_10px_28px_rgba(12,28,84,0.16),inset_0_1px_0_rgba(255,255,255,0.65)] backdrop-blur-xl transition-all duration-150 hover:bg-white/80 active:scale-[0.95] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2048ff]/35"
            >
              <PanelRightOpen className="h-4 w-4 text-[#2052E8]" />
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Bottom-Left Compact Frosted Glass Zoom Control ONLY (redundant + New Brand removed) */}
      <div className="fixed bottom-4 left-6 z-20 flex items-center">
        <div className="flex items-center gap-0.5 rounded-full border border-white/60 bg-white/55 px-2 py-1 shadow-[0_10px_28px_rgba(12,28,84,0.14),inset_0_1px_0_rgba(255,255,255,0.65)] backdrop-blur-xl">
          <button
            type="button"
            onClick={() => graphRef.current?.zoomOut()}
            aria-label="Zoom out"
            className="flex h-6 w-6 items-center justify-center rounded-full font-mono text-[13px] font-medium text-slate-800 transition-colors hover:bg-white/60 hover:text-[#141519] cursor-pointer"
          >
            −
          </button>

          <button
            type="button"
            onClick={() => graphRef.current?.fitToView()}
            aria-label="Fit graph to view"
            className="rounded-full px-2 py-0.5 font-mono text-[10.5px] font-medium text-slate-800 transition-colors hover:bg-white/60 hover:text-[#141519] cursor-pointer"
          >
            Fit
          </button>

          <button
            type="button"
            onClick={() => graphRef.current?.zoomIn()}
            aria-label="Zoom in"
            className="flex h-6 w-6 items-center justify-center rounded-full font-mono text-[13px] font-medium text-slate-800 transition-colors hover:bg-white/60 hover:text-[#141519] cursor-pointer"
          >
            +
          </button>

          <span
            aria-hidden="true"
            className="mx-1 h-3.5 w-px bg-slate-900/[0.14]"
          />

          <span
            aria-live="polite"
            className="min-w-[36px] pr-1 text-right font-mono text-[11px] font-medium text-slate-900 tabular-nums select-none"
          >
            {zoomPercent}%
          </span>
        </div>
      </div>
    </div>
  );
}

export default SkyGraphView;
