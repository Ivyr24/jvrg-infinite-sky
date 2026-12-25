'use client';

import * as React from 'react';
import {
  Handle,
  Position,
  type NodeProps,
  type NodeTypes,
} from '@xyflow/react';
import { cn } from '@/lib/utils';
import {
  CLOUD_TONE_PALETTES,
  RISO_GRAIN_SVG_URI,
  type AddBrandFlowNode,
  type BranchFlowNode,
  type BrandHubFlowNode,
} from './ConstellationUtils';

/**
 * Centered 2x2 invisible handles ensure straight hairline edges radiate
 * directly from the geometric center of every hub square and orbital dot.
 */
const CENTER_HANDLE_STYLE: React.CSSProperties = {
  top: '50%',
  left: '50%',
  right: 'auto',
  bottom: 'auto',
  transform: 'translate(-50%, -50%)',
  width: 2,
  height: 2,
  minWidth: 2,
  minHeight: 2,
  opacity: 0,
  border: 'none',
  background: 'transparent',
  pointerEvents: 'none',
};

const CLOUD_LABEL_SHADOW =
  '[text-shadow:0_1px_10px_rgba(255,255,255,0.95),0_0_4px_rgba(255,255,255,0.88)]';

/* -------------------------------------------------------------------------- */
/* 1. BrandHubNode ('brandHub')                                               */
/* -------------------------------------------------------------------------- */

function BrandHubNodeComponent({ data }: NodeProps<BrandHubFlowNode>) {
  const palette = CLOUD_TONE_PALETTES[data.tone] ?? CLOUD_TONE_PALETTES.coral;

  if (!data.isActive) {
    // Distant quiet brand constellation center (Brand 02, Brand 03, etc.)
    return (
      <div
        className="group relative flex h-5 w-5 items-center justify-center cursor-pointer opacity-60 transition-opacity duration-200 hover:opacity-100"
        title={`Focar ${data.name}`}
      >
        <Handle
          type="target"
          position={Position.Top}
          isConnectable={false}
          style={CENTER_HANDLE_STYLE}
        />
        <Handle
          type="source"
          position={Position.Bottom}
          isConnectable={false}
          style={CENTER_HANDLE_STYLE}
        />

        {/* Quiet pale mist */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-1.5 rounded-full transition-transform duration-300 group-hover:scale-125"
          style={{
            background:
              'radial-gradient(circle, rgba(148, 163, 184, 0.24) 0%, rgba(148, 163, 184, 0) 72%)',
          }}
        />

        {/* Pale slate-blue central dot */}
        <span
          className="relative z-10 h-1.5 w-1.5 rounded-full bg-[#8ba3bf] transition-all duration-200 group-hover:scale-125 group-hover:bg-slate-600"
          style={{
            boxShadow: '0 0 6px rgba(148, 163, 184, 0.35)',
          }}
        />

        {/* Unboxed distant brand label */}
        <span
          className={cn(
            'pointer-events-auto absolute top-full left-1/2 mt-2 -translate-x-1/2 whitespace-nowrap text-[11.5px] font-normal tracking-[-0.005em] text-slate-600 transition-colors duration-200 group-hover:text-slate-900',
            CLOUD_LABEL_SHADOW,
          )}
        >
          {data.name}
        </span>
      </div>
    );
  }

  // Active Brand Hub: 36px x 36px fine-grain risograph square + cloud-mist radial halo
  return (
    <div
      className="group relative flex h-9 w-9 items-center justify-center cursor-grab active:cursor-grabbing"
      title={`${data.name} · arraste para reposicionar ou dê duplo clique para abrir`}
    >
      <Handle
        type="target"
        position={Position.Top}
        isConnectable={false}
        style={CENTER_HANDLE_STYLE}
      />
      <Handle
        type="source"
        position={Position.Bottom}
        isConnectable={false}
        style={CENTER_HANDLE_STYLE}
      />

      {/* Outer luminous white cloud cushion */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -inset-7 rounded-full blur-[7px] transition-transform duration-300 ease-out group-hover:scale-110"
        style={{
          background:
            'radial-gradient(circle, rgba(255, 255, 255, 0.85) 0%, rgba(255, 255, 255, 0.32) 48%, rgba(255, 255, 255, 0) 74%)',
        }}
      />

      {/* Inner accent cloud-mist radial halo */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -inset-5 rounded-full blur-[5px] transition-all duration-300 ease-out group-hover:scale-115 group-hover:opacity-100 opacity-90"
        style={{
          background: `radial-gradient(circle, ${palette.mistRgba} 0%, ${palette.outerRgba} 52%, rgba(255, 255, 255, 0) 76%)`,
        }}
      />

      {/* Refined 36px x 36px fine-grain risograph rounded-md square */}
      <div
        className="relative z-10 h-9 w-9 overflow-hidden rounded-[7px] transition-transform duration-200 ease-out group-hover:scale-[1.06]"
        style={{
          background: palette.squareGradient,
          boxShadow: `inset 0 1px 0 rgba(255,255,255,0.34), 0 4px 16px ${palette.shadowRgba}, 0 1px 2px rgba(15,23,42,0.12)`,
        }}
      >
        {/* Subtle stochastic fine-grain risograph print texture */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-45 mix-blend-overlay"
          style={{
            backgroundImage: RISO_GRAIN_SVG_URI,
            backgroundSize: '84px 84px',
          }}
        />
        {/* Delicate upper-left light bloom */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 24% 20%, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0) 62%)',
          }}
        />
      </div>

      {/* Clean unboxed neo-grotesk label floating neatly beneath */}
      <span
        className={cn(
          'pointer-events-auto absolute top-full left-1/2 mt-2.5 -translate-x-1/2 whitespace-nowrap text-[13.5px] font-medium tracking-[-0.015em] text-slate-900',
          CLOUD_LABEL_SHADOW,
        )}
      >
        {data.name}
      </span>
    </div>
  );
}

export const BrandHubNode = React.memo(BrandHubNodeComponent);

/* -------------------------------------------------------------------------- */
/* 2. BranchCloudNode ('branchNode')                                          */
/* -------------------------------------------------------------------------- */

function BranchCloudNodeComponent({ data }: NodeProps<BranchFlowNode>) {
  const palette = CLOUD_TONE_PALETTES[data.tone] ?? CLOUD_TONE_PALETTES.cobalt;

  if (!data.isActiveBrand) {
    // Distant sub-dot for inactive brand clusters (quiet, unlabelled)
    return (
      <div className="group relative flex h-3 w-3 items-center justify-center cursor-pointer opacity-55 transition-opacity duration-200 hover:opacity-100">
        <Handle
          type="target"
          position={Position.Top}
          isConnectable={false}
          style={CENTER_HANDLE_STYLE}
        />
        <Handle
          type="source"
          position={Position.Bottom}
          isConnectable={false}
          style={CENTER_HANDLE_STYLE}
        />
        <span className="h-[5px] w-[5px] rounded-full bg-[#9ab0ca] transition-transform duration-200 group-hover:scale-125 group-hover:bg-slate-600" />
      </div>
    );
  }

  // Active orbital branch node: 10px core dot inside 28px misty cloud-puff halo
  return (
    <div
      className="group relative flex h-7 w-7 items-center justify-center cursor-pointer"
      title={
        data.metricHint ? `${data.label} — ${data.metricHint}` : data.label
      }
    >
      <Handle
        type="target"
        position={Position.Top}
        isConnectable={false}
        style={CENTER_HANDLE_STYLE}
      />
      <Handle
        type="source"
        position={Position.Bottom}
        isConnectable={false}
        style={CENTER_HANDLE_STYLE}
      />

      {/* Expanded soft cloud-mist aura (amplifies smoothly on hover) */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -inset-2 rounded-full blur-[3px] opacity-75 transition-all duration-300 ease-out group-hover:scale-[1.42] group-hover:opacity-100"
        style={{
          background: `radial-gradient(circle, ${palette.mistRgba} 0%, ${palette.outerRgba} 50%, rgba(255, 255, 255, 0) 76%)`,
        }}
      />

      {/* 28px tactile misty cloud-puff halo */}
      <span
        aria-hidden="true"
        className="pointer-events-none relative flex h-7 w-7 items-center justify-center rounded-full transition-transform duration-200 ease-out group-hover:scale-[1.16]"
        style={{
          background: palette.puffBg,
        }}
      >
        {/* Crisp 10px colored core dot */}
        <span
          className="relative z-10 h-2.5 w-2.5 rounded-full transition-transform duration-200 ease-out group-hover:scale-[1.14]"
          style={{
            backgroundColor: palette.coreHex,
            boxShadow: `inset 0 1px 1px rgba(255,255,255,0.48), 0 0 8px ${palette.glowRgba}`,
          }}
        />
      </span>

      {/* Unboxed neo-grotesk label directly beneath + hover-only metricHint */}
      <div className="pointer-events-auto absolute top-full left-1/2 mt-1.5 flex -translate-x-1/2 flex-col items-center whitespace-nowrap">
        <span
          className={cn(
            'text-[12.5px] font-normal leading-snug tracking-[-0.01em] text-slate-800 transition-colors duration-150 group-hover:text-slate-950',
            CLOUD_LABEL_SHADOW,
          )}
        >
          {data.label}
        </span>

        {data.metricHint && (
          <span
            className="pointer-events-none mt-1 translate-y-0.5 rounded-full border border-slate-900/[0.07] bg-white/82 px-2 py-0.5 font-mono text-[10px] leading-none text-slate-600 opacity-0 shadow-[0_4px_12px_rgba(15,23,42,0.05)] backdrop-blur-md transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100"
          >
            {data.metricHint}
          </span>
        )}
      </div>
    </div>
  );
}

export const BranchCloudNode = React.memo(BranchCloudNodeComponent);

/* -------------------------------------------------------------------------- */
/* 3. AddBrandCanvasNode ('addBrand')                                         */
/* -------------------------------------------------------------------------- */

function AddBrandCanvasNodeComponent({ data }: NodeProps<AddBrandFlowNode>) {
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        data.onCreate();
      }}
      className="nodrag nopan group relative flex items-start bg-transparent p-0 text-left focus:outline-none cursor-pointer"
      aria-label="Criar nova marca"
    >
      {/* Delicate hairline stem & tiny anchor dot matching Mockup v3 Screen 1 */}
      <svg
        width="30"
        height="48"
        viewBox="0 0 30 48"
        fill="none"
        aria-hidden="true"
        className="pointer-events-none -mr-1.5 mt-1 shrink-0 overflow-visible"
      >
        <line
          x1="4"
          y1="44"
          x2="25"
          y2="9"
          stroke="currentColor"
          strokeWidth="0.9"
          className="text-slate-900/[0.2] transition-colors duration-200 group-hover:text-slate-900/45"
        />
        <circle
          cx="4"
          cy="44"
          r="2.4"
          className="fill-[#9bb0c9] transition-all duration-200 group-hover:fill-[#ea5846]"
        />
      </svg>

      {/* Unboxed `+ Nova marca` trigger label */}
      <span
        className={cn(
          'whitespace-nowrap pt-0.5 text-[12.5px] font-normal tracking-[-0.01em] text-slate-600/90 transition-colors duration-200 group-hover:text-slate-950',
          CLOUD_LABEL_SHADOW,
        )}
      >
        {data.label}
      </span>
    </button>
  );
}

export const AddBrandCanvasNode = React.memo(AddBrandCanvasNodeComponent);

/**
 * Stable module-scope nodeTypes map for @xyflow/react.
 */
export const SKY_NODE_TYPES: NodeTypes = {
  brandHub: BrandHubNode,
  branchNode: BranchCloudNode,
  addBrand: AddBrandCanvasNode,
};
