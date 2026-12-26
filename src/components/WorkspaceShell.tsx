'use client';

import * as React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Info, X } from 'lucide-react';
import type { SkyBackdropVariant } from '@/lib/art-system';
import type { ViewMode } from '@/lib/types';
import { cn } from '@/lib/utils';
import { useWorkspace } from '@/hooks/useWorkspace';
import { TooltipProvider } from '@/components/ui/primitives';
import { ContinuousSkyBg } from '@/components/sky/ContinuousSkyBg';
import { TopBrandMark } from '@/components/sky/TopBrandMark';
import { BottomNavDock } from '@/components/sky/BottomNavDock';
import { SessionControls } from '@/components/auth/SessionControls';
import { SkyGraphView } from '@/components/graph/SkyGraphView';
import { IsometricWorkspaceView } from '@/components/isometric/IsometricWorkspaceView';
import { DashboardView } from '@/components/dashboard/DashboardView';
import { CreateBrandModal } from '@/components/dashboard/CreateBrandModal';
import {
  IntegrationsModal,
  type IntegrationsTab,
} from '@/components/integrations/IntegrationsModal';

interface SkyViewport {
  x: number;
  y: number;
  zoom: number;
}

const VIEW_REST_VIEWPORT: Record<Exclude<ViewMode, 'graph'>, SkyViewport> = {
  isometric: { x: -24, y: -12, zoom: 1.02 },
  dashboard: { x: 0, y: 0, zoom: 1 },
};

const SETTLE_DURATION_MS = 420;

export function WorkspaceShell() {
  const {
    workspace,
    activeBrand,
    isSyncingWhop,
    syncFeedback,
    error,
    clearError,
    selectBrand,
    setDataMode,
    toggleDataMode,
    moveBrandHub,
    moveBranch,
    updateStats,
    updateBrandUrls,
    addBranch,
    toggleChecklist,
    createBrand,
    syncWhop,
  } = useWorkspace();

  const [activeView, setActiveView] = React.useState<ViewMode>('graph');
  const [graphControlsOpen, setGraphControlsOpen] = React.useState(false);
  const [hasActiveGraphFilter, setHasActiveGraphFilter] = React.useState(false);
  const [skyOverride, setSkyOverride] =
    React.useState<SkyBackdropVariant | null>(null);
  const [focusedPhaseOrBranchId, setFocusedPhaseOrBranchId] = React.useState<
    string | undefined
  >(undefined);
  const [integrationsModalOpen, setIntegrationsModalOpen] =
    React.useState(false);
  const [integrationsTab, setIntegrationsTab] =
    React.useState<IntegrationsTab>('whop');
  const [analyticsRefreshTrigger, setAnalyticsRefreshTrigger] =
    React.useState(0);
  const [createModalOpen, setCreateModalOpen] = React.useState(false);
  const [toast, setToast] = React.useState<{
    tone: 'success' | 'info';
    message: string;
  } | null>(null);

  const [skyViewport, setSkyViewport] = React.useState<SkyViewport>({
    x: 0,
    y: 0,
    zoom: 1,
  });
  const skyViewportRef = React.useRef<SkyViewport>(skyViewport);
  skyViewportRef.current = skyViewport;

  const settleRafRef = React.useRef<number | null>(null);

  const cancelSkySettle = React.useCallback(() => {
    if (settleRafRef.current !== null) {
      window.cancelAnimationFrame(settleRafRef.current);
      settleRafRef.current = null;
    }
  }, []);

  // Gently settle the continuous sky clouds & micro-grid when entering Isometric or Dashboard
  React.useEffect(() => {
    cancelSkySettle();
    if (activeView === 'graph') return;

    const from = skyViewportRef.current;
    const target = VIEW_REST_VIEWPORT[activeView];

    if (
      Math.abs(from.x - target.x) < 0.5 &&
      Math.abs(from.y - target.y) < 0.5 &&
      Math.abs(from.zoom - target.zoom) < 0.005
    ) {
      setSkyViewport(target);
      return;
    }

    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / SETTLE_DURATION_MS);
      const eased = 1 - (1 - progress) ** 3;

      const next: SkyViewport = {
        x: from.x + (target.x - from.x) * eased,
        y: from.y + (target.y - from.y) * eased,
        zoom: from.zoom + (target.zoom - from.zoom) * eased,
      };
      setSkyViewport(next);

      if (progress < 1) {
        settleRafRef.current = window.requestAnimationFrame(step);
      } else {
        settleRafRef.current = null;
      }
    };

    settleRafRef.current = window.requestAnimationFrame(step);
    return cancelSkySettle;
  }, [activeView, cancelSkySettle]);

  // Auto-dismiss subtle inline feedback toast
  React.useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(timer);
  }, [toast]);

  const handleGraphViewportChange = React.useCallback(
    (vp: SkyViewport) => {
      cancelSkySettle();
      setSkyViewport(vp);
    },
    [cancelSkySettle],
  );

  const handleViewChange = React.useCallback((nextView: ViewMode) => {
    if (nextView === 'isometric') {
      setFocusedPhaseOrBranchId(undefined);
    }
    if (nextView !== 'graph') {
      setGraphControlsOpen(false);
    }
    setActiveView(nextView);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, []);

  const handleToggleGraphControls = React.useCallback(() => {
    if (activeView !== 'graph') {
      setActiveView('graph');
      setGraphControlsOpen(true);
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'instant' });
      }
      return;
    }
    setGraphControlsOpen((prev) => !prev);
  }, [activeView]);

  const handleOpenBrandProject = React.useCallback(
    (brandId: string, branchId?: string) => {
      if (brandId !== activeBrand.id) {
        void selectBrand(brandId);
      }
      setFocusedPhaseOrBranchId(branchId);
      setActiveView('isometric');
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'instant' });
      }
    },
    [activeBrand.id, selectBrand],
  );

  const handleOpenBrandInGraph = React.useCallback(
    (brandId: string) => {
      if (brandId !== activeBrand.id) {
        void selectBrand(brandId);
      }
      setActiveView('graph');
    },
    [activeBrand.id, selectBrand],
  );

  const handleOpenBrandPhases = React.useCallback(
    (brandId: string) => {
      if (brandId !== activeBrand.id) {
        void selectBrand(brandId);
      }
      setFocusedPhaseOrBranchId(undefined);
      setActiveView('isometric');
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'instant' });
      }
    },
    [activeBrand.id, selectBrand],
  );

  const openIntegrations = React.useCallback((tab: IntegrationsTab = 'whop') => {
    setIntegrationsTab(tab);
    setIntegrationsModalOpen(true);
  }, []);

  const bumpAnalyticsRefresh = React.useCallback(() => {
    setAnalyticsRefreshTrigger((count) => count + 1);
  }, []);

  const handleSyncWhopWithRefresh = React.useCallback(
    async (options?: Parameters<typeof syncWhop>[0]) => {
      const result = await syncWhop(options);
      bumpAnalyticsRefresh();
      return result;
    },
    [syncWhop, bumpAnalyticsRefresh],
  );

  const handleInlineWhopSync = React.useCallback(async () => {
    const result = await syncWhop({ brandId: activeBrand.id });
    bumpAnalyticsRefresh();
    if (result.synced) {
      setToast({ tone: 'success', message: result.message });
    } else {
      openIntegrations('whop');
    }
  }, [activeBrand.id, syncWhop, bumpAnalyticsRefresh, openIntegrations]);

  const effectiveSkyVariant: SkyBackdropVariant = skyOverride ?? 'light-a';

  const activeToastMessage = toast?.message ?? error;
  const activeToastTone = toast ? toast.tone : 'info';

  return (
    <TooltipProvider delayDuration={200}>
      <div className="relative min-h-screen w-full text-[#111827]">
        {/* Continuous Pastel Sky + Cumulus Clouds + 26px Square Micro-Grid */}
        <ContinuousSkyBg
          variant={effectiveSkyVariant}
          offsetX={skyViewport.x}
          offsetY={skyViewport.y}
          zoom={skyViewport.zoom}
        />

        {/* Discreet Floating Top-Left Brand Mark (Zero Top Navigation Bar) */}
        <TopBrandMark
          activeBrand={activeBrand}
          activeView={activeView}
          onSelectBrandHome={() => handleViewChange('graph')}
        />

        {/* Discreet Floating Top-Right Unified Menu & Graph Controls */}
        <SessionControls
          activeView={activeView}
          graphControlsOpen={graphControlsOpen}
          hasActiveGraphFilter={hasActiveGraphFilter}
          onToggleGraphControls={handleToggleGraphControls}
        />

        {/* Smooth 3-View Full-Viewport Stage Switcher */}
        <AnimatePresence mode="wait" initial={false}>
          {activeView === 'graph' ? (
            <motion.main
              key="view-graph"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 h-screen w-full overflow-hidden"
            >
              <SkyGraphView
                brands={workspace.brands}
                activeBrandId={activeBrand.id}
                dataMode={workspace.dataMode}
                controlsOpen={graphControlsOpen}
                onControlsOpenChange={setGraphControlsOpen}
                onActiveFilterChange={setHasActiveGraphFilter}
                onSelectBrand={(brandId) => {
                  void selectBrand(brandId);
                }}
                onOpenBrandProject={handleOpenBrandProject}
                onMoveBrandHub={(brandId, pos) => {
                  void moveBrandHub(brandId, pos);
                }}
                onMoveBranch={(brandId, branchId, pos) => {
                  void moveBranch(brandId, branchId, pos);
                }}
                onOpenCreateBrand={() => setCreateModalOpen(true)}
                onOpenDashboard={() => handleViewChange('dashboard')}
                onViewportChange={handleGraphViewportChange}
              />
            </motion.main>
          ) : activeView === 'isometric' ? (
            <motion.main
              key="view-isometric"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 min-h-screen w-full"
            >
              <IsometricWorkspaceView
                brand={activeBrand}
                brands={workspace.brands}
                dataMode={workspace.dataMode}
                initialPhaseId={focusedPhaseOrBranchId}
                onSelectBrand={(brandId) => {
                  void selectBrand(brandId);
                }}
                onUpdateStats={(brandId, patch) => {
                  void updateStats(brandId, patch);
                }}
                onAddBranch={(brandId, phaseId, label, description) => {
                  void addBranch(brandId, phaseId, label, description);
                }}
                onToggleChecklist={(brandId, phaseId, itemId) => {
                  void toggleChecklist(brandId, phaseId, itemId);
                }}
                onSyncWhop={handleInlineWhopSync}
                isSyncingWhop={isSyncingWhop}
              />
            </motion.main>
          ) : (
            <motion.main
              key="view-dashboard"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 min-h-screen w-full"
            >
              <DashboardView
                brands={workspace.brands}
                activeBrandId={activeBrand.id}
                dataMode={workspace.dataMode}
                whopOrders={
                  workspace.dataMode === 'live' &&
                  !workspace.whopStatus.connected
                    ? []
                    : workspace.whopOrders
                }
                onSelectBrand={(brandId) => {
                  void selectBrand(brandId);
                }}
                onOpenBrandInGraph={handleOpenBrandInGraph}
                onOpenBrandPhases={handleOpenBrandPhases}
                onCreateBrand={createBrand}
                onUpdateBrandStats={(brandId, patch) => {
                  void updateStats(brandId, patch);
                }}
                isCreateModalOpen={false}
                onCreateModalOpenChange={setCreateModalOpen}
                whopStatus={workspace.whopStatus}
                isSyncingWhop={isSyncingWhop}
                onSyncWhop={handleInlineWhopSync}
                onOpenIntegrations={openIntegrations}
                analyticsRefreshTrigger={analyticsRefreshTrigger}
                skyVariant={effectiveSkyVariant}
                onSkyVariantChange={(variant) => setSkyOverride(variant)}
              />
            </motion.main>
          )}
        </AnimatePresence>

        {/* Centered Floating Bottom Navigation Tab Bar (Graph · Phases · Dashboard) */}
        <BottomNavDock
          activeView={activeView}
          onViewChange={handleViewChange}
          activeBrand={activeBrand}
          dataMode={workspace.dataMode}
          whopStatus={workspace.whopStatus}
          skyVariant={effectiveSkyVariant}
          onSkyVariantChange={(variant) => setSkyOverride(variant)}
          onToggleDataMode={() => {
            void toggleDataMode();
          }}
          onOpenIntegrations={() => openIntegrations('whop')}
          onOpenCreateBrand={() => setCreateModalOpen(true)}
        />

        {/* Single Global CreateBrandModal (shared cleanly by Graph "+ New Brand", Bottom Dock "+", and Dashboard "+ Adicionar nova marca") */}
        <CreateBrandModal
          open={createModalOpen}
          onOpenChange={setCreateModalOpen}
          onCreateBrand={createBrand}
        />

        {/* Unified Integrations Modal (Whop + Meta FB/IG + Site Traffic Pixel) */}
        <IntegrationsModal
          open={integrationsModalOpen}
          onOpenChange={setIntegrationsModalOpen}
          defaultTab={integrationsTab}
          whopStatus={workspace.whopStatus}
          dataMode={workspace.dataMode}
          activeBrandId={activeBrand.id}
          activeBrandName={activeBrand.name}
          activeBrandLogoImage={activeBrand.logoImage}
          activeBrandCompanyId={activeBrand.whopCompanyId}
          activeBrandUrls={{
            siteUrl: activeBrand.siteUrl,
            whopProductUrl: activeBrand.whopProductUrl,
            instagramUrl: activeBrand.instagramUrl,
            facebookUrl: activeBrand.facebookUrl,
          }}
          isSyncingWhop={isSyncingWhop}
          whopSyncFeedback={syncFeedback}
          onChangeDataMode={(mode) => {
            void setDataMode(mode);
          }}
          onSyncWhop={handleSyncWhopWithRefresh}
          onUpdateBrandUrls={updateBrandUrls}
          onAnalyticsMutated={bumpAnalyticsRefresh}
        />

        {/* Top-Center Inline Status Toast (Zero Collision with Bottom Navigation Dock) */}
        <AnimatePresence>
          {activeToastMessage && !integrationsModalOpen ? (
            <motion.div
              key="workspace-toast"
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              role="status"
              className={cn(
                'fixed top-4 left-1/2 z-50 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2.5 rounded-full border bg-white/95 px-4 py-2 text-[12px] text-slate-800 shadow-[0_12px_32px_rgba(14,32,96,0.16)] backdrop-blur-xl',
                activeToastTone === 'success'
                  ? 'border-[#2048ff]/25'
                  : 'border-[#f43f3f]/25',
              )}
            >
              {activeToastTone === 'success' ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#2048ff]" />
              ) : (
                <Info className="h-3.5 w-3.5 shrink-0 text-[#f43f3f]" />
              )}
              <span className="truncate">{activeToastMessage}</span>
              <button
                type="button"
                aria-label="Dispensar aviso"
                onClick={() => {
                  setToast(null);
                  clearError();
                }}
                className="ml-1 rounded-full p-0.5 text-slate-400 transition-colors hover:bg-slate-900/[0.06] hover:text-slate-700 cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </TooltipProvider>
  );
}

export default WorkspaceShell;
