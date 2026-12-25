'use client';

import * as React from 'react';
import { motion } from 'framer-motion';
import type {
  BrandProject,
  DataMode,
  FunnelStats,
  PhaseLayer,
} from '@/lib/types';
import { IsometricPhaseStack } from './IsometricPhaseStack';
import { NodeInspectorSheet } from './NodeInspectorSheet';

export interface IsometricWorkspaceViewProps {
  brand: BrandProject;
  brands: BrandProject[];
  dataMode: DataMode;
  initialPhaseId?: string;
  onSelectBrand: (brandId: string) => void;
  onUpdateStats: (brandId: string, patch: Partial<FunnelStats>) => void;
  onAddBranch: (
    brandId: string,
    phaseId: string,
    label: string,
    description: string,
  ) => void;
  onToggleChecklist: (
    brandId: string,
    phaseId: string,
    itemId: string,
  ) => void;
  onSyncWhop: () => Promise<void>;
  isSyncingWhop: boolean;
}

function resolveInitialPhaseId(
  brand: BrandProject,
  preferredPhaseOrBranchId?: string,
  preferredPhaseNumber?: PhaseLayer['number'],
): string {
  if (preferredPhaseOrBranchId) {
    const directPhase = brand.phases.find(
      (phase) => phase.id === preferredPhaseOrBranchId,
    );
    if (directPhase) return directPhase.id;

    const matchingBranch = brand.branches.find(
      (branch) => branch.id === preferredPhaseOrBranchId,
    );
    if (matchingBranch) {
      const branchPhase = brand.phases.find(
        (phase) => phase.id === matchingBranch.phaseId,
      );
      if (branchPhase) return branchPhase.id;
    }
  }

  if (preferredPhaseNumber) {
    const sameNumberPhase = brand.phases.find(
      (phase) => phase.number === preferredPhaseNumber,
    );
    if (sameNumberPhase) return sameNumberPhase.id;
  }

  // Default to Phase 02 (Vídeos IG & FB), or first available phase
  const phase02 = brand.phases.find((phase) => phase.number === '02');
  return phase02?.id ?? brand.phases[0]?.id ?? '';
}

export function IsometricWorkspaceView({
  brand,
  brands,
  dataMode,
  initialPhaseId,
  onSelectBrand,
  onUpdateStats,
  onAddBranch,
  onToggleChecklist,
  onSyncWhop,
  isSyncingWhop,
}: IsometricWorkspaceViewProps) {
  const [selectedPhaseId, setSelectedPhaseId] = React.useState<string>(() =>
    resolveInitialPhaseId(brand, initialPhaseId),
  );

  // Keep latest brand reference without resetting selection on checklist/stat mutations
  const brandRef = React.useRef<BrandProject>(brand);
  brandRef.current = brand;

  // Track current phase number so switching brands smoothly preserves module focus
  const currentPhaseNumberRef = React.useRef<PhaseLayer['number'] | undefined>(
    undefined,
  );
  const prevBrandIdRef = React.useRef<string>(brand.id);
  const prevInitialPhaseIdRef = React.useRef<string | undefined>(
    initialPhaseId,
  );

  const selectedPhase = React.useMemo(() => {
    const found =
      brand.phases.find((phase) => phase.id === selectedPhaseId) ??
      brand.phases.find((phase) => phase.number === '02') ??
      brand.phases[0];
    return found;
  }, [brand.phases, selectedPhaseId]);

  React.useEffect(() => {
    if (selectedPhase) {
      currentPhaseNumberRef.current = selectedPhase.number;
    }
  }, [selectedPhase]);

  React.useEffect(() => {
    const brandChanged = prevBrandIdRef.current !== brand.id;
    const initialPhaseChanged = prevInitialPhaseIdRef.current !== initialPhaseId;

    if (!brandChanged && !initialPhaseChanged) return;

    prevBrandIdRef.current = brand.id;
    prevInitialPhaseIdRef.current = initialPhaseId;

    setSelectedPhaseId(
      resolveInitialPhaseId(
        brandRef.current,
        initialPhaseChanged ? initialPhaseId : undefined,
        currentPhaseNumberRef.current,
      ),
    );
  }, [brand.id, initialPhaseId]);

  return (
    <div className="relative h-[100dvh] w-full overflow-hidden pt-[54px] pb-[106px] px-4 lg:px-6 max-lg:overflow-y-auto [@media(max-height:760px)]:pt-[48px] [@media(max-height:760px)]:pb-[98px]">
      <div className="mx-auto grid h-full w-full max-w-[1440px] grid-cols-1 items-stretch gap-4 lg:grid-cols-[minmax(0,1.32fr)_clamp(340px,32vw,440px)]">
        {/* Left/Center: 30° Modular Isometric Stage + Linear Flow Pill Bar */}
        <motion.div
          key={brand.id}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="h-full min-h-0 min-w-0"
        >
          <IsometricPhaseStack
            brand={brand}
            brands={brands}
            dataMode={dataMode}
            selectedPhaseId={selectedPhase?.id ?? ''}
            onSelectPhase={setSelectedPhaseId}
            onSelectBrand={onSelectBrand}
          />
        </motion.div>

        {/* Right: Light Frosted Node Inspector Sheet (zero overlap with BottomNavDock) */}
        {selectedPhase && (
          <motion.div
            key={`${brand.id}-${selectedPhase.id}`}
            initial={{ opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="h-full min-h-0 min-w-0"
          >
            <NodeInspectorSheet
              brand={brand}
              phase={selectedPhase}
              dataMode={dataMode}
              onUpdateStats={onUpdateStats}
              onAddBranch={onAddBranch}
              onToggleChecklist={onToggleChecklist}
              onSyncWhop={onSyncWhop}
              isSyncingWhop={isSyncingWhop}
            />
          </motion.div>
        )}
      </div>
    </div>
  );
}

export default IsometricWorkspaceView;
