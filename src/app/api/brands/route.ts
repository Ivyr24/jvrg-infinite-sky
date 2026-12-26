import { NextRequest, NextResponse } from 'next/server';
import { createBrandProject } from '@/data/initial-brands';
import { requireAuthSession, verifySameOrigin } from '@/lib/auth-guard';
import type {
  AccentTone,
  BrandProject,
  BrandStatus,
  BranchCategory,
  BranchNodeData,
  CreateBrandPayload,
  DataMode,
  FunnelStats,
  NodePosition,
  PhaseLayer,
  WorkspaceData,
} from '@/lib/types';
import { slugify } from '@/lib/utils';
import {
  cloneInitialWorkspace,
  mutateWorkspace,
  readWorkspace,
} from '@/lib/workspace-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VALID_TONES = new Set<AccentTone>(['coral', 'cobalt', 'gold', 'rose']);
const VALID_STATUSES = new Set<BrandStatus>(['active', 'planning', 'paused']);
const VALID_DATA_MODES = new Set<DataMode>(['live', 'preview']);
const VALID_CATEGORIES = new Set<BranchCategory>([
  'brand',
  'product',
  'videos',
  'bio',
  'whop',
  'refs',
  'ideas',
  'skills',
]);

class ApiValidationError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = 'ApiValidationError';
    this.status = status;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isValidTone(value: unknown): value is AccentTone {
  return typeof value === 'string' && VALID_TONES.has(value as AccentTone);
}

function isValidStatus(value: unknown): value is BrandStatus {
  return typeof value === 'string' && VALID_STATUSES.has(value as BrandStatus);
}

function isValidDataMode(value: unknown): value is DataMode {
  return typeof value === 'string' && VALID_DATA_MODES.has(value as DataMode);
}

function isValidCategory(value: unknown): value is BranchCategory {
  return typeof value === 'string' && VALID_CATEGORIES.has(value as BranchCategory);
}

function parsePosition(value: unknown): NodePosition | null {
  if (!isRecord(value)) {
    return null;
  }
  const x = typeof value.x === 'number' ? value.x : Number(value.x);
  const y = typeof value.y === 'number' ? value.y : Number(value.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }
  return {
    x: Math.round(x * 10) / 10,
    y: Math.round(y * 10) / 10,
  };
}

function parseOptionalNonNegativeNumber(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num < 0) {
    return undefined;
  }
  return num;
}

function sanitizeOptionalUrl(value: unknown, fieldName: string): string | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new ApiValidationError(`URL inválida em ${fieldName}.`, 400);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new ApiValidationError(`Formato de URL inválido em ${fieldName}.`, 400);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new ApiValidationError(`Apenas links http:// ou https:// são permitidos em ${fieldName}.`, 400);
  }

  return parsed.toString().replace(/\/$/, '');
}

function ensureUniqueBrandIdentity(
  created: BrandProject,
  existingBrands: BrandProject[],
): BrandProject {
  const existingIds = new Set(existingBrands.map((b) => b.id));
  if (!existingIds.has(created.id)) {
    return created;
  }

  const baseSlug = created.slug;
  let suffix = 2;
  let uniqueSlug = `${baseSlug}-${suffix}`;
  while (existingIds.has(uniqueSlug)) {
    suffix += 1;
    uniqueSlug = `${baseSlug}-${suffix}`;
  }

  const replacePrefix = (id: string): string =>
    id.startsWith(`${baseSlug}-`) ? `${uniqueSlug}-${id.slice(baseSlug.length + 1)}` : `${uniqueSlug}-${id}`;

  return {
    ...created,
    id: uniqueSlug,
    slug: uniqueSlug,
    branches: created.branches.map((branch) => ({
      ...branch,
      id: replacePrefix(branch.id),
      phaseId: replacePrefix(branch.phaseId),
    })),
    phases: created.phases.map((phase) => ({
      ...phase,
      id: replacePrefix(phase.id),
      branchIds: phase.branchIds.map(replacePrefix),
      checklist: phase.checklist.map((item) => ({
        ...item,
        id: replacePrefix(item.id),
      })),
    })),
  };
}

const NEW_BRAND_ORBIT_ANGLES = [
  -0.42,
  0.52,
  1.48,
  -1.52,
  2.15,
  -2.15,
  0.05,
  1.0,
  -0.95,
  2.75,
  -2.75,
  Math.PI,
];
const MIN_HUB_CLEARANCE_PX = 420;
const MIN_BRANCH_CLEARANCE_PX = 250;

function hasHubCollision(
  candidate: NodePosition,
  existingBrands: BrandProject[],
): boolean {
  for (const brand of existingBrands) {
    const hubDist = Math.hypot(
      candidate.x - brand.hubPosition.x,
      candidate.y - brand.hubPosition.y,
    );
    if (hubDist < MIN_HUB_CLEARANCE_PX) {
      return true;
    }

    for (const branch of brand.branches) {
      const branchDist = Math.hypot(
        candidate.x - branch.position.x,
        candidate.y - branch.position.y,
      );
      if (branchDist < MIN_BRANCH_CLEARANCE_PX) {
        return true;
      }
    }
  }
  return false;
}

function findNonCollidingHubPosition(
  existingBrands: BrandProject[],
  fallbackPosition: NodePosition,
): NodePosition {
  const anchor = existingBrands[0]?.hubPosition ?? { x: 460, y: 340 };

  for (let ring = 0; ring < 8; ring += 1) {
    const radius = 640 + ring * 260;
    for (const angle of NEW_BRAND_ORBIT_ANGLES) {
      const candidate: NodePosition = {
        x: Math.round(anchor.x + Math.cos(angle) * radius),
        y: Math.round(anchor.y + Math.sin(angle) * radius),
      };
      if (!hasHubCollision(candidate, existingBrands)) {
        return candidate;
      }
    }
  }

  return fallbackPosition;
}

function ensureNonCollidingBrandPlacement(
  created: BrandProject,
  existingBrands: BrandProject[],
): BrandProject {
  const targetHub = findNonCollidingHubPosition(existingBrands, created.hubPosition);
  const dx = targetHub.x - created.hubPosition.x;
  const dy = targetHub.y - created.hubPosition.y;

  if (dx === 0 && dy === 0) {
    return created;
  }

  return {
    ...created,
    hubPosition: targetHub,
    branches: created.branches.map((branch) => ({
      ...branch,
      position: {
        x: Math.round(branch.position.x + dx),
        y: Math.round(branch.position.y + dy),
      },
    })),
  };
}

function computeRadialBranchPosition(brand: BrandProject): NodePosition {
  const hub = brand.hubPosition;

  if (brand.branches.length === 0) {
    const angle = -Math.PI / 4;
    return {
      x: Math.round(hub.x + Math.cos(angle) * 230),
      y: Math.round(hub.y + Math.sin(angle) * 230),
    };
  }

  const angles = brand.branches
    .map((branch) => Math.atan2(branch.position.y - hub.y, branch.position.x - hub.x))
    .sort((a, b) => a - b);

  let bestGap = -1;
  let bestMidAngle = 0;

  for (let i = 0; i < angles.length; i += 1) {
    const current = angles[i];
    const next = i + 1 < angles.length ? angles[i + 1] : angles[0] + Math.PI * 2;
    const gap = next - current;
    if (gap > bestGap) {
      bestGap = gap;
      bestMidAngle = current + gap / 2;
    }
  }

  const avgRadius =
    brand.branches.reduce((acc, branch) => {
      const dx = branch.position.x - hub.x;
      const dy = branch.position.y - hub.y;
      return acc + Math.hypot(dx, dy);
    }, 0) / brand.branches.length;

  const radius = Math.round(Math.min(275, Math.max(185, avgRadius || 235)));

  return {
    x: Math.round(hub.x + Math.cos(bestMidAngle) * radius),
    y: Math.round(hub.y + Math.sin(bestMidAngle) * radius),
  };
}

function inferCategoryForPhase(phase: PhaseLayer): BranchCategory {
  switch (phase.number) {
    case '01':
      return 'brand';
    case '02':
      return 'videos';
    case '03':
      return 'bio';
    case '04':
      return 'whop';
    default:
      return 'ideas';
  }
}

function applyStatsPatch(
  current: FunnelStats,
  rawPatch: Record<string, unknown>,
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
    if (rawPatch[key] !== undefined) {
      const parsed = parseOptionalNonNegativeNumber(rawPatch[key]);
      if (parsed === undefined) {
        throw new ApiValidationError(`Campo numérico inválido em updateStats: ${key}`, 400);
      }
      next[key] = key === 'revenue' || key === 'ctr' ? Math.round(parsed * 100) / 100 : Math.round(parsed);
    }
  }

  const viewsChanged = next.views !== current.views;
  const bioClicksChanged = next.bioClicks !== current.bioClicks;
  const ctrExplicitlyChanged = rawPatch.ctr !== undefined && next.ctr !== current.ctr;

  if ((viewsChanged || bioClicksChanged) && !ctrExplicitlyChanged) {
    next.ctr =
      next.views > 0
        ? Math.min(100, Math.round((next.bioClicks / next.views) * 1000) / 10)
        : 0;
  }

  return next;
}

function findBrandOrThrow(workspace: WorkspaceData, brandId: unknown): BrandProject {
  if (typeof brandId !== 'string' || brandId.trim().length === 0) {
    throw new ApiValidationError('brandId é obrigatório.', 400);
  }
  const brand = workspace.brands.find((item) => item.id === brandId);
  if (!brand) {
    throw new ApiValidationError(`Marca não encontrada: ${brandId}`, 404);
  }
  return brand;
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAuthSession(request);
  if (!auth.ok) {
    return auth.response;
  }

  try {
    const workspace = await readWorkspace();
    return NextResponse.json(workspace, {
      headers: { 'Cache-Control': 'no-store, private' },
    });
  } catch {
    return NextResponse.json(
      { error: 'Não foi possível carregar o workspace.' },
      { status: 500, headers: { 'Cache-Control': 'no-store, private' } },
    );
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAuthSession(request);
  if (!auth.ok) {
    return auth.response;
  }
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: 'Origem da requisição não autorizada.' },
      { status: 403, headers: { 'Cache-Control': 'no-store, private' } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido na requisição.' }, { status: 400 });
  }

  if (!isRecord(body)) {
    return NextResponse.json({ error: 'Corpo da requisição deve ser um objeto.' }, { status: 400 });
  }

  const rawName = typeof body.name === 'string' ? body.name.trim() : '';
  if (!rawName) {
    return NextResponse.json(
      { error: 'O nome da marca é obrigatório.' },
      { status: 400 },
    );
  }

  const revenueTarget = parseOptionalNonNegativeNumber(body.revenueTarget);
  const viewsTarget = parseOptionalNonNegativeNumber(body.viewsTarget);

  const payload: CreateBrandPayload = {
    name: rawName,
    niche: typeof body.niche === 'string' && body.niche.trim() ? body.niche.trim() : 'Nova Vertical',
    tagline: typeof body.tagline === 'string' && body.tagline.trim() ? body.tagline.trim() : undefined,
    status: isValidStatus(body.status) ? body.status : undefined,
    tone: isValidTone(body.tone) ? body.tone : undefined,
    heroImage: typeof body.heroImage === 'string' && body.heroImage.trim() ? body.heroImage.trim() : undefined,
    revenueTarget: revenueTarget && revenueTarget > 0 ? Math.round(revenueTarget) : undefined,
    viewsTarget: viewsTarget && viewsTarget > 0 ? Math.round(viewsTarget) : undefined,
    whopCompanyId:
      typeof body.whopCompanyId === 'string' && body.whopCompanyId.trim()
        ? body.whopCompanyId.trim()
        : undefined,
    whopProductUrl:
      typeof body.whopProductUrl === 'string' && body.whopProductUrl.trim()
        ? sanitizeOptionalUrl(body.whopProductUrl, 'whopProductUrl')
        : undefined,
    siteUrl:
      typeof body.siteUrl === 'string' && body.siteUrl.trim()
        ? sanitizeOptionalUrl(body.siteUrl, 'siteUrl')
        : undefined,
    instagramUrl:
      typeof body.instagramUrl === 'string' && body.instagramUrl.trim()
        ? sanitizeOptionalUrl(body.instagramUrl, 'instagramUrl')
        : undefined,
    facebookUrl:
      typeof body.facebookUrl === 'string' && body.facebookUrl.trim()
        ? sanitizeOptionalUrl(body.facebookUrl, 'facebookUrl')
        : undefined,
  };

  try {
    const { workspace, result: createdBrand } = await mutateWorkspace((ws) => {
      const candidate = createBrandProject(payload, ws.brands.length);
      const uniqueBrand = ensureUniqueBrandIdentity(candidate, ws.brands);
      const placedBrand = ensureNonCollidingBrandPlacement(uniqueBrand, ws.brands);
      const nextWorkspace: WorkspaceData = {
        ...ws,
        brands: [...ws.brands, placedBrand],
      };
      return { workspace: nextWorkspace, result: placedBrand };
    });

    return NextResponse.json({ workspace, createdBrand }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: 'Não foi possível criar a marca.' },
      { status: 500 },
    );
  }
}

export async function PATCH(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAuthSession(request);
  if (!auth.ok) {
    return auth.response;
  }
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: 'Origem da requisição não autorizada.' },
      { status: 403, headers: { 'Cache-Control': 'no-store, private' } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido na requisição.' }, { status: 400 });
  }

  if (!isRecord(body)) {
    return NextResponse.json({ error: 'Corpo da requisição deve ser um objeto.' }, { status: 400 });
  }

  try {
    const { workspace } = await mutateWorkspace((ws) => {
      const action = typeof body.action === 'string' ? body.action : undefined;

      if (action === 'resetWorkspace') {
        return { workspace: cloneInitialWorkspace(), result: true };
      }

      if (action === 'setActiveBrand') {
        const brand = findBrandOrThrow(ws, body.brandId);
        return {
          workspace: { ...ws, activeBrandId: brand.id },
          result: true,
        };
      }

      if (action === 'setDataMode') {
        if (!isValidDataMode(body.dataMode)) {
          throw new ApiValidationError("dataMode deve ser 'live' ou 'preview'.", 400);
        }
        return {
          workspace: {
            ...ws,
            dataMode: body.dataMode,
            whopStatus: {
              ...ws.whopStatus,
              mode: body.dataMode,
            },
          },
          result: true,
        };
      }

      if (action === 'moveBrandHub') {
        const brand = findBrandOrThrow(ws, body.brandId);
        const position = parsePosition(body.position);
        if (!position) {
          throw new ApiValidationError('position inválida ({ x, y } numérico obrigatório).', 400);
        }
        return {
          workspace: {
            ...ws,
            brands: ws.brands.map((item) =>
              item.id === brand.id ? { ...item, hubPosition: position } : item,
            ),
          },
          result: true,
        };
      }

      if (action === 'moveBranch') {
        const brand = findBrandOrThrow(ws, body.brandId);
        const branchId = typeof body.branchId === 'string' ? body.branchId : '';
        if (!branchId) {
          throw new ApiValidationError('branchId é obrigatório.', 400);
        }
        const position = parsePosition(body.position);
        if (!position) {
          throw new ApiValidationError('position inválida ({ x, y } numérico obrigatório).', 400);
        }
        const branchExists = brand.branches.some((b) => b.id === branchId);
        if (!branchExists) {
          throw new ApiValidationError(`Ramificação não encontrada: ${branchId}`, 404);
        }

        return {
          workspace: {
            ...ws,
            brands: ws.brands.map((item) =>
              item.id === brand.id
                ? {
                    ...item,
                    branches: item.branches.map((branch) =>
                      branch.id === branchId ? { ...branch, position } : branch,
                    ),
                  }
                : item,
            ),
          },
          result: true,
        };
      }

      if (action === 'updateStats') {
        const brand = findBrandOrThrow(ws, body.brandId);
        if (!isRecord(body.patch)) {
          throw new ApiValidationError('patch deve ser um objeto com métricas.', 400);
        }

        const targetMode: DataMode =
          body.mode === undefined
            ? ws.dataMode
            : isValidDataMode(body.mode)
              ? body.mode
              : (() => {
                  throw new ApiValidationError("mode deve ser 'live' ou 'preview'.", 400);
                })();

        const updatedBrand: BrandProject =
          targetMode === 'live'
            ? { ...brand, liveStats: applyStatsPatch(brand.liveStats, body.patch) }
            : { ...brand, previewStats: applyStatsPatch(brand.previewStats, body.patch) };

        return {
          workspace: {
            ...ws,
            brands: ws.brands.map((item) => (item.id === brand.id ? updatedBrand : item)),
          },
          result: true,
        };
      }

      if (action === 'addBranch') {
        const brand = findBrandOrThrow(ws, body.brandId);
        const phaseId = typeof body.phaseId === 'string' ? body.phaseId : '';
        const phase = brand.phases.find((p) => p.id === phaseId);
        if (!phase) {
          throw new ApiValidationError(`Fase não encontrada: ${phaseId}`, 404);
        }

        const label = typeof body.label === 'string' ? body.label.trim() : '';
        if (!label) {
          throw new ApiValidationError('label da ramificação é obrigatório.', 400);
        }
        const description =
          typeof body.description === 'string' ? body.description.trim() : '';

        const category: BranchCategory = isValidCategory(body.category)
          ? body.category
          : inferCategoryForPhase(phase);
        const tone: AccentTone = isValidTone(body.tone) ? body.tone : phase.tone;

        const existingBranchIds = new Set(brand.branches.map((b) => b.id));
        const baseId = `${brand.slug}-${slugify(label)}`;
        let branchId = baseId;
        let counter = 2;
        while (existingBranchIds.has(branchId)) {
          branchId = `${baseId}-${counter}`;
          counter += 1;
        }

        const prefix = brand.slug.slice(0, 2).toUpperCase();
        const codeLetter = String.fromCharCode(65 + (phase.branchIds.length % 26));
        const newBranch: BranchNodeData = {
          id: branchId,
          code: `${prefix}-${phase.number}${codeLetter}`,
          label,
          category,
          tone,
          metricHint: 'Nova etapa',
          description: description || 'Nova ramificação adicionada ao fluxo da marca.',
          phaseId: phase.id,
          position: computeRadialBranchPosition(brand),
          items: [],
        };

        return {
          workspace: {
            ...ws,
            brands: ws.brands.map((item) =>
              item.id === brand.id
                ? {
                    ...item,
                    branches: [...item.branches, newBranch],
                    phases: item.phases.map((p) =>
                      p.id === phase.id
                        ? {
                            ...p,
                            branchIds: p.branchIds.includes(newBranch.id)
                              ? p.branchIds
                              : [...p.branchIds, newBranch.id],
                          }
                        : p,
                    ),
                  }
                : item,
            ),
          },
          result: true,
        };
      }

      if (action === 'update-brand-urls' || action === 'updateBrandUrls') {
        const brand = findBrandOrThrow(ws, body.brandId);
        const rawUrls = isRecord(body.urls) ? body.urls : body;

        const nextBrand: BrandProject = { ...brand };
        if ('siteUrl' in rawUrls) {
          nextBrand.siteUrl = sanitizeOptionalUrl(rawUrls.siteUrl, 'siteUrl');
        }
        if ('whopProductUrl' in rawUrls) {
          nextBrand.whopProductUrl = sanitizeOptionalUrl(rawUrls.whopProductUrl, 'whopProductUrl');
        }
        if ('instagramUrl' in rawUrls) {
          nextBrand.instagramUrl = sanitizeOptionalUrl(rawUrls.instagramUrl, 'instagramUrl');
        }
        if ('facebookUrl' in rawUrls) {
          nextBrand.facebookUrl = sanitizeOptionalUrl(rawUrls.facebookUrl, 'facebookUrl');
        }

        // Sync branch-level URLs so node cards and graph links reflect the updated brand URLs
        nextBrand.branches = nextBrand.branches.map((branch) => {
          if (branch.category === 'bio' && 'siteUrl' in rawUrls) {
            return { ...branch, url: nextBrand.siteUrl };
          }
          if (branch.category === 'whop' && 'whopProductUrl' in rawUrls) {
            return { ...branch, url: nextBrand.whopProductUrl };
          }
          if (branch.category === 'videos' && 'instagramUrl' in rawUrls) {
            return { ...branch, url: nextBrand.instagramUrl };
          }
          return branch;
        });

        return {
          workspace: {
            ...ws,
            brands: ws.brands.map((item) => (item.id === brand.id ? nextBrand : item)),
          },
          result: true,
        };
      }

      if (action === 'toggleChecklist') {
        const brand = findBrandOrThrow(ws, body.brandId);
        const phaseId = typeof body.phaseId === 'string' ? body.phaseId : '';
        const itemId = typeof body.itemId === 'string' ? body.itemId : '';

        const phase = brand.phases.find((p) => p.id === phaseId);
        if (!phase) {
          throw new ApiValidationError(`Fase não encontrada: ${phaseId}`, 404);
        }

        const checklistItem = phase.checklist.find((item) => item.id === itemId);
        if (!checklistItem) {
          throw new ApiValidationError(`Item de checklist não encontrado: ${itemId}`, 404);
        }

        const updatedChecklist = phase.checklist.map((item) =>
          item.id === itemId ? { ...item, done: !item.done } : item,
        );
        const doneCount = updatedChecklist.filter((item) => item.done).length;
        const progress =
          updatedChecklist.length > 0
            ? Math.round((doneCount / updatedChecklist.length) * 100)
            : 0;

        return {
          workspace: {
            ...ws,
            brands: ws.brands.map((b) =>
              b.id === brand.id
                ? {
                    ...b,
                    phases: b.phases.map((p) =>
                      p.id === phase.id
                        ? { ...p, checklist: updatedChecklist, progress }
                        : p,
                    ),
                  }
                : b,
            ),
          },
          result: true,
        };
      }

      // Direct partial patch fields fallback (when no discriminated `action` is sent)
      if (!action) {
        let nextWorkspace: WorkspaceData = { ...ws };
        let mutated = false;

        if (body.activeBrandId !== undefined) {
          const brand = findBrandOrThrow(nextWorkspace, body.activeBrandId);
          nextWorkspace = { ...nextWorkspace, activeBrandId: brand.id };
          mutated = true;
        }

        if (body.dataMode !== undefined) {
          if (!isValidDataMode(body.dataMode)) {
            throw new ApiValidationError("dataMode deve ser 'live' ou 'preview'.", 400);
          }
          nextWorkspace = {
            ...nextWorkspace,
            dataMode: body.dataMode,
            whopStatus: {
              ...nextWorkspace.whopStatus,
              mode: body.dataMode,
            },
          };
          mutated = true;
        }

        if (mutated) {
          return { workspace: nextWorkspace, result: true };
        }
      }

      throw new ApiValidationError(
        action ? `Ação desconhecida: ${action}` : 'Informe uma ação ou campo de atualização válido.',
        400,
      );
    });

    return NextResponse.json(workspace);
  } catch (error) {
    if (error instanceof ApiValidationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json(
      { error: 'Não foi possível atualizar o workspace.' },
      { status: 500 },
    );
  }
}
