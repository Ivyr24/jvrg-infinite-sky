'use client';

import * as React from 'react';
import { INITIAL_WORKSPACE } from '@/data/initial-brands';
import type {
  BrandProject,
  BrandUrlsPatch,
  CreateBrandPayload,
  DataMode,
  FunnelStats,
  NodePosition,
  WhopConfigStatus,
  WorkspaceData,
} from '@/lib/types';

export interface WhopSyncFeedback {
  synced: boolean;
  message: string;
  at: string;
}

export interface SyncWhopOptions {
  apiKey?: string;
  companyId?: string;
  brandId?: string;
  switchToLive?: boolean;
  clearKey?: boolean;
}

export interface SyncWhopResult {
  synced: boolean;
  message: string;
}

export interface UseWorkspaceReturn {
  workspace: WorkspaceData;
  activeBrand: BrandProject;
  isLoading: boolean;
  isSyncingWhop: boolean;
  syncFeedback: WhopSyncFeedback | null;
  error: string | null;
  clearError: () => void;
  clearSyncFeedback: () => void;
  selectBrand: (brandId: string) => Promise<void>;
  setDataMode: (mode: DataMode) => Promise<void>;
  toggleDataMode: () => Promise<void>;
  moveBrandHub: (brandId: string, position: NodePosition) => Promise<void>;
  moveBranch: (
    brandId: string,
    branchId: string,
    position: NodePosition,
  ) => Promise<void>;
  updateStats: (brandId: string, patch: Partial<FunnelStats>) => Promise<void>;
  updateBrandUrls: (brandId: string, urls: BrandUrlsPatch) => Promise<void>;
  addBranch: (
    brandId: string,
    phaseId: string,
    label: string,
    description: string,
  ) => Promise<void>;
  toggleChecklist: (
    brandId: string,
    phaseId: string,
    itemId: string,
  ) => Promise<void>;
  createBrand: (payload: CreateBrandPayload) => Promise<void>;
  syncWhop: (options?: SyncWhopOptions) => Promise<SyncWhopResult>;
}

interface PendingStatsFlush {
  brandId: string;
  mode: DataMode;
  patch: Partial<FunnelStats>;
  seq: number;
  timer: ReturnType<typeof setTimeout>;
  resolvers: Array<() => void>;
}

function roundPosition(position: NodePosition): NodePosition {
  return {
    x: Math.round(position.x * 10) / 10,
    y: Math.round(position.y * 10) / 10,
  };
}

function applyOptimisticStatsPatch(
  current: FunnelStats,
  patch: Partial<FunnelStats>,
): FunnelStats {
  const next: FunnelStats = { ...current };

  const numericKeys: Array<keyof FunnelStats> = [
    'views',
    'viewsTarget',
    'bioClicks',
    'ctr',
    'whopSales',
    'revenue',
    'revenueTarget',
    'videosPosted',
    'instagramFollowers',
  ];

  for (const key of numericKeys) {
    const value = patch[key];
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
      next[key] =
        key === 'revenue' || key === 'ctr'
          ? Math.round(value * 100) / 100
          : Math.round(value);
    }
  }

  const viewsChanged = next.views !== current.views;
  const bioClicksChanged = next.bioClicks !== current.bioClicks;
  const ctrExplicitlyChanged =
    patch.ctr !== undefined && next.ctr !== current.ctr;

  if ((viewsChanged || bioClicksChanged) && !ctrExplicitlyChanged) {
    next.ctr =
      next.views > 0
        ? Math.min(100, Math.round((next.bioClicks / next.views) * 1000) / 10)
        : 0;
  }

  return next;
}

const DEFAULT_BRAND_LOGOS = new Map<string, string>(
  INITIAL_WORKSPACE.brands
    .filter((brand): brand is BrandProject & { logoImage: string } =>
      Boolean(brand.logoImage),
    )
    .map((brand) => [brand.id, brand.logoImage]),
);

function sanitizeClientUrl(value?: string): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return undefined;
    }
    return parsed.toString().replace(/\/$/, '');
  } catch {
    return trimmed;
  }
}

function normalizeWorkspace(
  data: WorkspaceData,
  fallbackLogos?: ReadonlyMap<string, string>,
): WorkspaceData {
  let changed = false;

  const brands = data.brands.map((brand) => {
    let next = brand;

    if (!next.logoImage) {
      const inheritedLogo =
        fallbackLogos?.get(next.id) ?? DEFAULT_BRAND_LOGOS.get(next.id);
      if (inheritedLogo) {
        next = { ...next, logoImage: inheritedLogo };
        changed = true;
      }
    }

    if (next.id === 'alma-west') {
      if (!next.siteUrl) {
        next = { ...next, siteUrl: 'https://almawest.whop.site' };
        changed = true;
      }
      if (!next.whopProductUrl || next.whopProductUrl === 'https://whop.com') {
        next = { ...next, whopProductUrl: 'https://whop.com/alma-west' };
        changed = true;
      }
      if (!next.instagramUrl) {
        next = { ...next, instagramUrl: 'https://instagram.com/almawestboots' };
        changed = true;
      }
      if (!next.facebookUrl) {
        next = { ...next, facebookUrl: 'https://facebook.com/almawestboots' };
        changed = true;
      }
    }

    return next;
  });

  return changed ? { ...data, brands } : data;
}

function isWorkspacePayload(value: unknown): value is WorkspaceData {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return (
    Array.isArray(record.brands) &&
    record.brands.length > 0 &&
    typeof record.activeBrandId === 'string' &&
    (record.dataMode === 'live' || record.dataMode === 'preview')
  );
}

function isWhopStatusPayload(value: unknown): value is WhopConfigStatus {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.connected === 'boolean' &&
    (record.source === 'env' ||
      record.source === 'runtime' ||
      record.source === 'none')
  );
}

function handleUnauthorizedResponse(response: Response): boolean {
  if (response.status === 401) {
    if (typeof window !== 'undefined') {
      window.location.replace('/login');
    }
    return true;
  }
  return false;
}

async function parseErrorMessage(
  response: Response,
  fallback: string,
): Promise<string> {
  try {
    const data: unknown = await response.json();
    if (data && typeof data === 'object') {
      const record = data as Record<string, unknown>;
      if (typeof record.error === 'string' && record.error.trim()) {
        return record.error;
      }
      if (typeof record.message === 'string' && record.message.trim()) {
        return record.message;
      }
    }
  } catch {
    // Ignore JSON parse errors on error responses
  }
  return fallback;
}

export function useWorkspace(): UseWorkspaceReturn {
  const [workspace, setWorkspace] =
    React.useState<WorkspaceData>(INITIAL_WORKSPACE);
  const [isLoading, setIsLoading] = React.useState(true);
  const [isSyncingWhop, setIsSyncingWhop] = React.useState(false);
  const [syncFeedback, setSyncFeedback] =
    React.useState<WhopSyncFeedback | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const workspaceRef = React.useRef<WorkspaceData>(workspace);
  workspaceRef.current = workspace;

  const isMountedRef = React.useRef(true);
  const mutationSeqRef = React.useRef(0);
  const requestQueueRef = React.useRef<Promise<void>>(Promise.resolve());
  const pendingStatsRef = React.useRef<Map<string, PendingStatsFlush>>(
    new Map(),
  );

  React.useEffect(() => {
    isMountedRef.current = true;
    const pendingMap = pendingStatsRef.current;
    return () => {
      isMountedRef.current = false;
      for (const entry of pendingMap.values()) {
        clearTimeout(entry.timer);
      }
      pendingMap.clear();
    };
  }, []);

  const clearError = React.useCallback(() => {
    setError(null);
  }, []);

  const clearSyncFeedback = React.useCallback(() => {
    setSyncFeedback(null);
  }, []);

  // Serializes mutations in exact user order so earlier responses never race newer mutations
  const enqueueMutation = React.useCallback(
    <T,>(task: () => Promise<T>): Promise<T> => {
      const next = requestQueueRef.current.then(task, task);
      requestQueueRef.current = next.then(
        () => undefined,
        () => undefined,
      );
      return next;
    },
    [],
  );

  const patchBrandsApi = React.useCallback(
    async (
      body: Record<string, unknown>,
      seq: number,
      fallbackError: string,
    ): Promise<WorkspaceData | null> => {
      const response = await fetch('/api/brands', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (handleUnauthorizedResponse(response)) {
        return null;
      }

      if (!response.ok) {
        const message = await parseErrorMessage(response, fallbackError);
        if (isMountedRef.current) {
          setError(message);
        }
        return null;
      }

      const data: unknown = await response.json();
      if (!isWorkspacePayload(data)) {
        return null;
      }

      const normalized = normalizeWorkspace(data);
      if (isMountedRef.current && seq === mutationSeqRef.current) {
        setWorkspace(normalized);
        setError(null);
      }
      return normalized;
    },
    [],
  );

  // Flush any debounced inline stats edits before running another dependent mutation
  const flushPendingStats = React.useCallback(async (): Promise<void> => {
    const entries = Array.from(pendingStatsRef.current.values());
    if (entries.length === 0) return;
    pendingStatsRef.current.clear();

    const tasks = entries.map((entry) => {
      clearTimeout(entry.timer);
      return enqueueMutation(async () => {
        try {
          await patchBrandsApi(
            {
              action: 'updateStats',
              brandId: entry.brandId,
              mode: entry.mode,
              patch: entry.patch,
            },
            entry.seq,
            'Não foi possível salvar as métricas atualizadas.',
          );
        } finally {
          for (const resolve of entry.resolvers) {
            resolve();
          }
        }
      });
    });

    await Promise.all(tasks);
  }, [enqueueMutation, patchBrandsApi]);

  // Hydrate persisted workspace from data/workspace.json (and reconcile runtime Whop status)
  React.useEffect(() => {
    const controller = new AbortController();

    async function hydrate() {
      try {
        const [brandsRes, whopRes] = await Promise.all([
          fetch('/api/brands', {
            cache: 'no-store',
            credentials: 'same-origin',
            signal: controller.signal,
          }),
          fetch('/api/whop/sync', {
            cache: 'no-store',
            credentials: 'same-origin',
            signal: controller.signal,
          }).catch(() => null),
        ]);

        if (
          handleUnauthorizedResponse(brandsRes) ||
          (whopRes && handleUnauthorizedResponse(whopRes))
        ) {
          return;
        }

        if (!brandsRes.ok) {
          const message = await parseErrorMessage(
            brandsRes,
            'Não foi possível carregar o workspace salvo.',
          );
          if (isMountedRef.current) {
            setError(message);
          }
          return;
        }

        const rawWorkspace: unknown = await brandsRes.json();
        if (!isWorkspacePayload(rawWorkspace)) {
          return;
        }

        let hydrated: WorkspaceData = rawWorkspace;

        if (whopRes && whopRes.ok) {
          const rawWhop: unknown = await whopRes.json().catch(() => null);
          if (isWhopStatusPayload(rawWhop)) {
            hydrated = {
              ...rawWorkspace,
              whopStatus: {
                ...rawWorkspace.whopStatus,
                connected: rawWhop.connected,
                source: rawWhop.source,
                mode: rawWorkspace.dataMode,
                companyName:
                  rawWhop.companyName ?? rawWorkspace.whopStatus.companyName,
                lastSyncedAt:
                  rawWhop.lastSyncedAt ?? rawWorkspace.whopStatus.lastSyncedAt,
                error: rawWhop.error,
              },
            };
          }
        }

        // Only apply hydration if the user has not already mutated state
        if (isMountedRef.current && mutationSeqRef.current === 0) {
          setWorkspace(normalizeWorkspace(hydrated));
          setError(null);
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        const message =
          err instanceof Error
            ? err.message
            : 'Erro ao carregar dados do workspace.';
        if (isMountedRef.current) {
          setError(message);
        }
      } finally {
        if (isMountedRef.current) {
          setIsLoading(false);
        }
      }
    }

    void hydrate();

    return () => {
      controller.abort();
    };
  }, []);

  const selectBrand = React.useCallback(
    async (brandId: string): Promise<void> => {
      const exists = workspaceRef.current.brands.some((b) => b.id === brandId);
      if (!exists) return;

      const seq = ++mutationSeqRef.current;
      setWorkspace((prev) =>
        prev.activeBrandId === brandId
          ? prev
          : { ...prev, activeBrandId: brandId },
      );

      await flushPendingStats();
      await enqueueMutation(async () => {
        try {
          await patchBrandsApi(
            { action: 'setActiveBrand', brandId },
            seq,
            'Não foi possível selecionar a marca.',
          );
        } catch {
          if (isMountedRef.current) {
            setError('Erro de conexão ao selecionar a marca.');
          }
        }
      });
    },
    [enqueueMutation, flushPendingStats, patchBrandsApi],
  );

  const setDataMode = React.useCallback(
    async (mode: DataMode): Promise<void> => {
      const seq = ++mutationSeqRef.current;
      setWorkspace((prev) => ({
        ...prev,
        dataMode: mode,
        whopStatus: {
          ...prev.whopStatus,
          mode,
        },
      }));

      await flushPendingStats();
      await enqueueMutation(async () => {
        try {
          await patchBrandsApi(
            { action: 'setDataMode', dataMode: mode },
            seq,
            'Não foi possível alternar o modo de dados.',
          );
        } catch {
          if (isMountedRef.current) {
            setError('Erro de conexão ao alternar o modo de dados.');
          }
        }
      });
    },
    [enqueueMutation, flushPendingStats, patchBrandsApi],
  );

  const toggleDataMode = React.useCallback(async (): Promise<void> => {
    const nextMode: DataMode =
      workspaceRef.current.dataMode === 'live' ? 'preview' : 'live';
    await setDataMode(nextMode);
  }, [setDataMode]);

  const moveBrandHub = React.useCallback(
    async (brandId: string, position: NodePosition): Promise<void> => {
      const rounded = roundPosition(position);
      const seq = ++mutationSeqRef.current;

      setWorkspace((prev) => ({
        ...prev,
        brands: prev.brands.map((brand) =>
          brand.id === brandId ? { ...brand, hubPosition: rounded } : brand,
        ),
      }));

      await enqueueMutation(async () => {
        try {
          await patchBrandsApi(
            { action: 'moveBrandHub', brandId, position: rounded },
            seq,
            'Não foi possível salvar a posição da marca.',
          );
        } catch {
          if (isMountedRef.current) {
            setError('Erro de conexão ao mover o nó principal.');
          }
        }
      });
    },
    [enqueueMutation, patchBrandsApi],
  );

  const moveBranch = React.useCallback(
    async (
      brandId: string,
      branchId: string,
      position: NodePosition,
    ): Promise<void> => {
      const rounded = roundPosition(position);
      const seq = ++mutationSeqRef.current;

      setWorkspace((prev) => ({
        ...prev,
        brands: prev.brands.map((brand) =>
          brand.id === brandId
            ? {
                ...brand,
                branches: brand.branches.map((branch) =>
                  branch.id === branchId
                    ? { ...branch, position: rounded }
                    : branch,
                ),
              }
            : brand,
        ),
      }));

      await enqueueMutation(async () => {
        try {
          await patchBrandsApi(
            { action: 'moveBranch', brandId, branchId, position: rounded },
            seq,
            'Não foi possível salvar a posição da ramificação.',
          );
        } catch {
          if (isMountedRef.current) {
            setError('Erro de conexão ao mover a ramificação.');
          }
        }
      });
    },
    [enqueueMutation, patchBrandsApi],
  );

  const updateStats = React.useCallback(
    (brandId: string, patch: Partial<FunnelStats>): Promise<void> => {
      const targetMode = workspaceRef.current.dataMode;
      const seq = ++mutationSeqRef.current;

      setWorkspace((prev) => ({
        ...prev,
        brands: prev.brands.map((brand) => {
          if (brand.id !== brandId) return brand;
          return targetMode === 'live'
            ? {
                ...brand,
                liveStats: applyOptimisticStatsPatch(brand.liveStats, patch),
              }
            : {
                ...brand,
                previewStats: applyOptimisticStatsPatch(
                  brand.previewStats,
                  patch,
                ),
              };
        }),
      }));

      // Coalesce rapid keystroke edits per (brandId, mode) before persisting to disk
      const key = `${brandId}:${targetMode}`;
      return new Promise<void>((resolve) => {
        const existing = pendingStatsRef.current.get(key);
        if (existing) {
          clearTimeout(existing.timer);
          existing.patch = { ...existing.patch, ...patch };
          existing.seq = seq;
          existing.resolvers.push(resolve);
          existing.timer = setTimeout(() => {
            const current = pendingStatsRef.current.get(key);
            if (!current) return;
            pendingStatsRef.current.delete(key);
            void enqueueMutation(async () => {
              try {
                await patchBrandsApi(
                  {
                    action: 'updateStats',
                    brandId: current.brandId,
                    mode: current.mode,
                    patch: current.patch,
                  },
                  current.seq,
                  'Não foi possível atualizar as métricas.',
                );
              } catch {
                if (isMountedRef.current) {
                  setError('Erro de conexão ao salvar métricas.');
                }
              } finally {
                for (const done of current.resolvers) {
                  done();
                }
              }
            });
          }, 120);
          return;
        }

        const entry: PendingStatsFlush = {
          brandId,
          mode: targetMode,
          patch: { ...patch },
          seq,
          resolvers: [resolve],
          timer: setTimeout(() => {
            const current = pendingStatsRef.current.get(key);
            if (!current) return;
            pendingStatsRef.current.delete(key);
            void enqueueMutation(async () => {
              try {
                await patchBrandsApi(
                  {
                    action: 'updateStats',
                    brandId: current.brandId,
                    mode: current.mode,
                    patch: current.patch,
                  },
                  current.seq,
                  'Não foi possível atualizar as métricas.',
                );
              } catch {
                if (isMountedRef.current) {
                  setError('Erro de conexão ao salvar métricas.');
                }
              } finally {
                for (const done of current.resolvers) {
                  done();
                }
              }
            });
          }, 120),
        };

        pendingStatsRef.current.set(key, entry);
      });
    },
    [enqueueMutation, patchBrandsApi],
  );

  const updateBrandUrls = React.useCallback(
    async (brandId: string, urls: BrandUrlsPatch): Promise<void> => {
      const seq = ++mutationSeqRef.current;

      setWorkspace((prev) => ({
        ...prev,
        brands: prev.brands.map((brand) => {
          if (brand.id !== brandId) return brand;
          const nextSiteUrl =
            'siteUrl' in urls ? sanitizeClientUrl(urls.siteUrl) : brand.siteUrl;
          const nextWhopUrl =
            'whopProductUrl' in urls
              ? sanitizeClientUrl(urls.whopProductUrl)
              : brand.whopProductUrl;
          const nextInstagramUrl =
            'instagramUrl' in urls
              ? sanitizeClientUrl(urls.instagramUrl)
              : brand.instagramUrl;
          const nextFacebookUrl =
            'facebookUrl' in urls
              ? sanitizeClientUrl(urls.facebookUrl)
              : brand.facebookUrl;

          return {
            ...brand,
            siteUrl: nextSiteUrl,
            whopProductUrl: nextWhopUrl,
            instagramUrl: nextInstagramUrl,
            facebookUrl: nextFacebookUrl,
            branches: brand.branches.map((branch) => {
              if (branch.category === 'bio' && 'siteUrl' in urls) {
                return { ...branch, url: nextSiteUrl };
              }
              if (branch.category === 'whop' && 'whopProductUrl' in urls) {
                return { ...branch, url: nextWhopUrl };
              }
              if (branch.category === 'videos' && 'instagramUrl' in urls) {
                return { ...branch, url: nextInstagramUrl };
              }
              return branch;
            }),
          };
        }),
      }));

      await flushPendingStats();
      await enqueueMutation(async () => {
        try {
          await patchBrandsApi(
            {
              action: 'update-brand-urls',
              brandId,
              ...urls,
            },
            seq,
            'Não foi possível salvar os links da marca.',
          );
        } catch {
          if (isMountedRef.current) {
            setError('Erro de conexão ao salvar os links da marca.');
          }
        }
      });
    },
    [enqueueMutation, flushPendingStats, patchBrandsApi],
  );

  const addBranch = React.useCallback(
    async (
      brandId: string,
      phaseId: string,
      label: string,
      description: string,
    ): Promise<void> => {
      const trimmedLabel = label.trim();
      if (!trimmedLabel) return;

      const seq = ++mutationSeqRef.current;
      await flushPendingStats();

      await enqueueMutation(async () => {
        try {
          await patchBrandsApi(
            {
              action: 'addBranch',
              brandId,
              phaseId,
              label: trimmedLabel,
              description: description.trim(),
            },
            seq,
            'Não foi possível adicionar a nova etapa.',
          );
        } catch {
          if (isMountedRef.current) {
            setError('Erro de conexão ao adicionar nova etapa.');
          }
        }
      });
    },
    [enqueueMutation, flushPendingStats, patchBrandsApi],
  );

  const toggleChecklist = React.useCallback(
    async (
      brandId: string,
      phaseId: string,
      itemId: string,
    ): Promise<void> => {
      const seq = ++mutationSeqRef.current;

      setWorkspace((prev) => ({
        ...prev,
        brands: prev.brands.map((brand) => {
          if (brand.id !== brandId) return brand;
          return {
            ...brand,
            phases: brand.phases.map((phase) => {
              if (phase.id !== phaseId) return phase;
              const nextChecklist = phase.checklist.map((item) =>
                item.id === itemId ? { ...item, done: !item.done } : item,
              );
              const doneCount = nextChecklist.filter((i) => i.done).length;
              const progress =
                nextChecklist.length > 0
                  ? Math.round((doneCount / nextChecklist.length) * 100)
                  : 0;
              return { ...phase, checklist: nextChecklist, progress };
            }),
          };
        }),
      }));

      await enqueueMutation(async () => {
        try {
          await patchBrandsApi(
            { action: 'toggleChecklist', brandId, phaseId, itemId },
            seq,
            'Não foi possível atualizar o checklist.',
          );
        } catch {
          if (isMountedRef.current) {
            setError('Erro de conexão ao atualizar o checklist.');
          }
        }
      });
    },
    [enqueueMutation, patchBrandsApi],
  );

  const createBrand = React.useCallback(
    async (payload: CreateBrandPayload): Promise<void> => {
      await flushPendingStats();

      await enqueueMutation(async () => {
        const seq = ++mutationSeqRef.current;
        const response = await fetch('/api/brands', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (handleUnauthorizedResponse(response)) {
          return;
        }

        if (!response.ok) {
          const message = await parseErrorMessage(
            response,
            'Não foi possível criar a marca.',
          );
          if (isMountedRef.current) {
            setError(message);
          }
          throw new Error(message);
        }

        const data = (await response.json()) as {
          workspace?: WorkspaceData;
          createdBrand?: BrandProject;
        };

        if (!data.workspace || !data.createdBrand) {
          throw new Error('Resposta inválida ao criar a marca.');
        }

        const createdId = data.createdBrand.id;
        const logoOverride = payload.logoImage?.trim()
          ? new Map<string, string>([[createdId, payload.logoImage.trim()]])
          : undefined;
        const withActiveBrand: WorkspaceData = normalizeWorkspace(
          {
            ...data.workspace,
            activeBrandId: createdId,
          },
          logoOverride,
        );

        if (isMountedRef.current) {
          setWorkspace(withActiveBrand);
          setError(null);
        }

        // Persist activeBrandId selection so reload preserves focus on the new brand
        const activeSeq = ++mutationSeqRef.current;
        try {
          await patchBrandsApi(
            { action: 'setActiveBrand', brandId: createdId },
            activeSeq,
            'Marca criada, mas não foi possível fixar como ativa.',
          );
        } catch {
          // Brand already exists & is selected locally; ignore transient secondary patch failure
          void seq;
        }
      });
    },
    [enqueueMutation, flushPendingStats, patchBrandsApi],
  );

  const syncWhop = React.useCallback(
    async (options: SyncWhopOptions = {}): Promise<SyncWhopResult> => {
      await flushPendingStats();

      if (isMountedRef.current) {
        setIsSyncingWhop(true);
        setError(null);
      }

      try {
        const result = await enqueueMutation(async (): Promise<SyncWhopResult> => {
          const seq = ++mutationSeqRef.current;
          const body: Record<string, unknown> = {};

          if (options.apiKey?.trim()) {
            body.apiKey = options.apiKey.trim();
          }
          if (options.companyId?.trim()) {
            body.companyId = options.companyId.trim();
          }
          if (options.brandId?.trim()) {
            body.brandId = options.brandId.trim();
          } else {
            body.brandId = workspaceRef.current.activeBrandId;
          }
          if (options.switchToLive === true) {
            body.switchToLive = true;
          }
          if (options.clearKey === true) {
            body.clearKey = true;
          }

          const response = await fetch('/api/whop/sync', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          });

          if (handleUnauthorizedResponse(response)) {
            return { synced: false, message: 'Sessão expirada.' };
          }

          const data = (await response.json().catch(() => null)) as {
            workspace?: WorkspaceData;
            synced?: boolean;
            message?: string;
            error?: string;
          } | null;

          const synced = Boolean(data?.synced);
          const message =
            (typeof data?.message === 'string' && data.message.trim()) ||
            (typeof data?.error === 'string' && data.error.trim()) ||
            (synced
              ? 'Sincronizado com a API da Whop.'
              : 'Não foi possível sincronizar com a Whop.');

          if (
            isMountedRef.current &&
            data?.workspace &&
            isWorkspacePayload(data.workspace) &&
            seq === mutationSeqRef.current
          ) {
            setWorkspace(normalizeWorkspace(data.workspace));
          }

          if (isMountedRef.current) {
            setSyncFeedback({
              synced,
              message,
              at: new Date().toISOString(),
            });
          }

          return { synced, message };
        });

        return result;
      } catch {
        const message =
          'Erro de rede ao conectar com o endpoint /api/whop/sync.';
        if (isMountedRef.current) {
          setSyncFeedback({
            synced: false,
            message,
            at: new Date().toISOString(),
          });
          setError(message);
        }
        return { synced: false, message };
      } finally {
        if (isMountedRef.current) {
          setIsSyncingWhop(false);
        }
      }
    },
    [enqueueMutation, flushPendingStats],
  );

  const activeBrand = React.useMemo<BrandProject>(() => {
    return (
      workspace.brands.find((b) => b.id === workspace.activeBrandId) ??
      workspace.brands[0] ??
      INITIAL_WORKSPACE.brands[0]
    );
  }, [workspace.brands, workspace.activeBrandId]);

  return {
    workspace,
    activeBrand,
    isLoading,
    isSyncingWhop,
    syncFeedback,
    error,
    clearError,
    clearSyncFeedback,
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
  };
}

export default useWorkspace;
