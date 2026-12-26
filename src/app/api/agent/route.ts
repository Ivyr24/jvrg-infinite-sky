import { NextRequest, NextResponse } from 'next/server';
import { createBrandProject } from '@/data/initial-brands';
import { recordTrafficEvent } from '@/lib/analytics-store';
import { requireAuthOrAgentKey, verifySameOrigin } from '@/lib/auth-guard';
import type {
  AccentTone,
  BrandStatus,
  CreateBrandPayload,
  DataMode,
  FunnelStats,
} from '@/lib/types';
import { mutateWorkspace, readWorkspace } from '@/lib/workspace-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Agent-Key',
};

function buildResponseHeaders(
  via: 'session' | 'agent_key',
): Record<string, string> {
  if (via === 'agent_key') {
    return {
      ...CORS_HEADERS,
      'Cache-Control': 'no-store, private',
    };
  }
  return {
    'Cache-Control': 'no-store, private',
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function readOptionalString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function sanitizeOptionalUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

export async function OPTIONS(): Promise<NextResponse> {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * GET /api/agent
 * Machine-readable discovery manifest + live workspace summary so ANY external
 * AI Agent can immediately inspect brands, phases, URLs, stats, and schemas.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAuthOrAgentKey(request);
  if (!auth.ok) {
    return auth.response;
  }

  const responseHeaders = buildResponseHeaders(auth.via);
  const workspace = await readWorkspace();
  const origin = new URL(request.url).origin;

  return NextResponse.json(
    {
      name: 'JVRG Infinite Sky — AI Agent Control API',
      version: '1.0.0',
      llmsTxt: `${origin}/llms.txt`,
      authRequired: true,
      authRequiredForWrites: true,
      authHeader: 'Authorization: Bearer <AGENT_API_KEY> (or X-Agent-Key)',
      endpoints: {
        agentControl: { method: 'POST', url: `${origin}/api/agent` },
        brands: { methods: ['GET', 'POST', 'PATCH'], url: `${origin}/api/brands` },
        analytics: {
          method: 'GET',
          url: `${origin}/api/analytics?brandId={brandId}&timeframe=1d|7d|30d|1y&mode=preview|live`,
        },
        trafficTrack: { method: 'POST', url: `${origin}/api/traffic/track` },
        whopSync: { methods: ['GET', 'POST'], url: `${origin}/api/whop/sync` },
        whopWebhook: { methods: ['GET', 'POST'], url: `${origin}/api/whop/webhook` },
        metaSync: { methods: ['GET', 'POST'], url: `${origin}/api/meta/sync` },
      },
      supportedActions: [
        {
          action: 'create_brand',
          fields: {
            name: 'string (required)',
            niche: 'string (required)',
            tagline: 'string?',
            status: "'active' | 'planning' | 'paused'",
            tone: "'coral' | 'cobalt' | 'gold' | 'rose'",
            siteUrl: 'string?',
            whopProductUrl: 'string?',
            instagramUrl: 'string?',
            facebookUrl: 'string?',
            revenueTarget: 'number?',
            viewsTarget: 'number?',
          },
        },
        {
          action: 'update_brand_meta',
          fields: {
            brandId: 'string (required)',
            name: 'string?',
            niche: 'string?',
            tagline: 'string?',
            status: "'active' | 'planning' | 'paused'?",
            tone: "'coral' | 'cobalt' | 'gold' | 'rose'?",
            logoImage: 'string?',
          },
        },
        {
          action: 'delete_brand',
          fields: { brandId: 'string (required)' },
        },
        {
          action: 'select_brand',
          fields: { brandId: 'string (required)' },
        },
        {
          action: 'set_data_mode',
          fields: { dataMode: "'live' | 'preview'" },
        },
        {
          action: 'update_stats',
          fields: {
            brandId: 'string (required)',
            mode: "'live' | 'preview'?",
            stats: '{ views?, viewsTarget?, bioClicks?, whopSales?, revenue?, revenueTarget?, videosPosted?, instagramFollowers? }',
          },
        },
        {
          action: 'update_urls',
          fields: {
            brandId: 'string (required)',
            siteUrl: 'string?',
            whopProductUrl: 'string?',
            instagramUrl: 'string?',
            facebookUrl: 'string?',
          },
        },
        {
          action: 'add_branch',
          fields: {
            brandId: 'string (required)',
            phaseId: 'string (required)',
            label: 'string (required)',
            description: 'string?',
            url: 'string?',
          },
        },
        {
          action: 'toggle_checklist',
          fields: {
            brandId: 'string (required)',
            phaseId: 'string (required)',
            itemId: 'string (required)',
          },
        },
        {
          action: 'add_checklist_item',
          fields: {
            brandId: 'string (required)',
            phaseId: 'string (required)',
            label: 'string (required)',
            done: 'boolean?',
          },
        },
        {
          action: 'record_traffic',
          fields: {
            brandId: 'string (required)',
            countryCode: 'ISO-2 string e.g. BR, US, PT',
            source: "'Instagram' | 'Facebook' | 'Direto' | 'Outros'",
            event: "'pageview' | 'checkout_start' | 'checkout_complete'",
            revenue: 'number?',
          },
        },
      ],
      workspace: {
        activeBrandId: workspace.activeBrandId,
        dataMode: workspace.dataMode,
        updatedAt: workspace.updatedAt,
        brandCount: workspace.brands.length,
        brands: workspace.brands.map((b) => ({
          id: b.id,
          name: b.name,
          niche: b.niche,
          status: b.status,
          tagline: b.tagline,
          urls: {
            siteUrl: b.siteUrl,
            whopProductUrl: b.whopProductUrl,
            instagramUrl: b.instagramUrl,
            facebookUrl: b.facebookUrl,
          },
          liveStats: b.liveStats,
          previewStats: b.previewStats,
          phases: b.phases.map((p) => ({
            id: p.id,
            number: p.number,
            title: p.title,
            checklist: p.checklist,
          })),
          branchCount: b.branches.length,
        })),
      },
    },
    { status: 200, headers: responseHeaders },
  );
}

/**
 * POST /api/agent
 * Unified command endpoint allowing any AI Agent to mutate brands, metrics,
 * URLs, graph nodes, phase checklists, or traffic telemetry in one call.
 */
export async function POST(request: NextRequest): Promise<NextResponse> {
  const auth = await requireAuthOrAgentKey(request);
  if (!auth.ok) {
    return auth.response;
  }

  if (auth.via === 'session' && !verifySameOrigin(request)) {
    return NextResponse.json(
      { ok: false, error: 'Origem da requisição não autorizada.' },
      { status: 403, headers: { 'Cache-Control': 'no-store, private' } },
    );
  }

  const responseHeaders = buildResponseHeaders(auth.via);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Invalid JSON request body.' },
      { status: 400, headers: responseHeaders },
    );
  }

  if (!isRecord(body) || typeof body.action !== 'string') {
    return NextResponse.json(
      { ok: false, error: 'Missing required "action" string. Call GET /api/agent for schema.' },
      { status: 400, headers: responseHeaders },
    );
  }

  const action = body.action;

  switch (action) {
    case 'create_brand': {
      const name = readOptionalString(body.name);
      const niche = readOptionalString(body.niche);
      if (!name || !niche) {
        return NextResponse.json(
          { ok: false, error: 'create_brand requires "name" and "niche".' },
          { status: 400, headers: responseHeaders },
        );
      }

      const payload: CreateBrandPayload = {
        name,
        niche,
        tagline: readOptionalString(body.tagline),
        status: (['active', 'planning', 'paused'].includes(String(body.status))
          ? body.status
          : 'planning') as BrandStatus,
        tone: (['coral', 'cobalt', 'gold', 'rose'].includes(String(body.tone))
          ? body.tone
          : 'cobalt') as AccentTone,
        logoImage: readOptionalString(body.logoImage),
        siteUrl: sanitizeOptionalUrl(body.siteUrl),
        whopProductUrl: sanitizeOptionalUrl(body.whopProductUrl),
        instagramUrl: sanitizeOptionalUrl(body.instagramUrl),
        facebookUrl: sanitizeOptionalUrl(body.facebookUrl),
        revenueTarget:
          typeof body.revenueTarget === 'number' && body.revenueTarget > 0
            ? body.revenueTarget
            : undefined,
        viewsTarget:
          typeof body.viewsTarget === 'number' && body.viewsTarget > 0
            ? body.viewsTarget
            : undefined,
      };

      const { workspace, result: created } = await mutateWorkspace((ws) => {
        const brand = createBrandProject(payload, ws.brands.length);
        const idExists = ws.brands.some((b) => b.id === brand.id);
        const finalBrand = idExists
          ? { ...brand, id: `${brand.id}-${Date.now().toString(36)}` }
          : brand;
        return {
          workspace: {
            ...ws,
            brands: [...ws.brands, finalBrand],
            activeBrandId: finalBrand.id,
          },
          result: finalBrand,
        };
      });

      return NextResponse.json(
        { ok: true, action, brand: created, activeBrandId: workspace.activeBrandId },
        { status: 201, headers: responseHeaders },
      );
    }

    case 'update_brand_meta': {
      const brandId = readOptionalString(body.brandId);
      if (!brandId) {
        return NextResponse.json(
          { ok: false, error: 'update_brand_meta requires "brandId".' },
          { status: 400, headers: responseHeaders },
        );
      }

      const { result: updated } = await mutateWorkspace((ws) => {
        const exists = ws.brands.some((b) => b.id === brandId);
        if (!exists) return { workspace: ws, result: null, persist: false };

        let matched = null;
        const brands = ws.brands.map((b) => {
          if (b.id !== brandId) return b;
          const next = {
            ...b,
            name: readOptionalString(body.name) ?? b.name,
            niche: readOptionalString(body.niche) ?? b.niche,
            tagline: readOptionalString(body.tagline) ?? b.tagline,
            status: (['active', 'planning', 'paused'].includes(String(body.status))
              ? body.status
              : b.status) as BrandStatus,
            tone: (['coral', 'cobalt', 'gold', 'rose'].includes(String(body.tone))
              ? body.tone
              : b.tone) as AccentTone,
            logoImage:
              typeof body.logoImage === 'string'
                ? body.logoImage.trim() || undefined
                : b.logoImage,
          };
          matched = next;
          return next;
        });

        return { workspace: { ...ws, brands }, result: matched };
      });

      if (!updated) {
        return NextResponse.json(
          { ok: false, error: `Brand "${brandId}" not found.` },
          { status: 404, headers: responseHeaders },
        );
      }

      return NextResponse.json(
        { ok: true, action, brand: updated },
        { status: 200, headers: responseHeaders },
      );
    }

    case 'delete_brand': {
      const brandId = readOptionalString(body.brandId);
      if (!brandId) {
        return NextResponse.json(
          { ok: false, error: 'delete_brand requires "brandId".' },
          { status: 400, headers: responseHeaders },
        );
      }

      const { workspace, result } = await mutateWorkspace((ws) => {
        if (ws.brands.length <= 1) {
          return { workspace: ws, result: 'cannot_delete_last' as const, persist: false };
        }
        const remaining = ws.brands.filter((b) => b.id !== brandId);
        if (remaining.length === ws.brands.length) {
          return { workspace: ws, result: 'not_found' as const, persist: false };
        }
        const nextActive =
          ws.activeBrandId === brandId ? remaining[0].id : ws.activeBrandId;
        return {
          workspace: { ...ws, brands: remaining, activeBrandId: nextActive },
          result: 'deleted' as const,
        };
      });

      if (result === 'cannot_delete_last') {
        return NextResponse.json(
          { ok: false, error: 'Cannot delete the last remaining brand.' },
          { status: 400, headers: responseHeaders },
        );
      }
      if (result === 'not_found') {
        return NextResponse.json(
          { ok: false, error: `Brand "${brandId}" not found.` },
          { status: 404, headers: responseHeaders },
        );
      }

      return NextResponse.json(
        { ok: true, action, deletedBrandId: brandId, activeBrandId: workspace.activeBrandId },
        { status: 200, headers: responseHeaders },
      );
    }

    case 'select_brand': {
      const brandId = readOptionalString(body.brandId);
      if (!brandId) {
        return NextResponse.json(
          { ok: false, error: 'select_brand requires "brandId".' },
          { status: 400, headers: responseHeaders },
        );
      }

      const { result: found } = await mutateWorkspace((ws) => {
        if (!ws.brands.some((b) => b.id === brandId)) {
          return { workspace: ws, result: false, persist: false };
        }
        return { workspace: { ...ws, activeBrandId: brandId }, result: true };
      });

      if (!found) {
        return NextResponse.json(
          { ok: false, error: `Brand "${brandId}" not found.` },
          { status: 404, headers: responseHeaders },
        );
      }

      return NextResponse.json(
        { ok: true, action, activeBrandId: brandId },
        { status: 200, headers: responseHeaders },
      );
    }

    case 'set_data_mode': {
      const dataMode = body.dataMode;
      if (dataMode !== 'live' && dataMode !== 'preview') {
        return NextResponse.json(
          { ok: false, error: 'set_data_mode requires dataMode: "live" | "preview".' },
          { status: 400, headers: responseHeaders },
        );
      }

      await mutateWorkspace((ws) => ({
        workspace: {
          ...ws,
          dataMode: dataMode as DataMode,
          whopStatus: { ...ws.whopStatus, mode: dataMode as DataMode },
        },
        result: true,
      }));

      return NextResponse.json(
        { ok: true, action, dataMode },
        { status: 200, headers: responseHeaders },
      );
    }

    case 'update_stats': {
      const brandId = readOptionalString(body.brandId);
      const statsInput = isRecord(body.stats) ? body.stats : null;
      if (!brandId || !statsInput) {
        return NextResponse.json(
          { ok: false, error: 'update_stats requires "brandId" and "stats" object.' },
          { status: 400, headers: responseHeaders },
        );
      }

      const targetMode: DataMode | undefined =
        body.mode === 'live' || body.mode === 'preview' ? body.mode : undefined;

      const { result: nextStats } = await mutateWorkspace((ws) => {
        const mode = targetMode ?? ws.dataMode;
        const key = mode === 'live' ? 'liveStats' : 'previewStats';
        let updated: FunnelStats | null = null;

        const brands = ws.brands.map((b) => {
          if (b.id !== brandId) return b;
          const current = { ...b[key] };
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
          for (const k of numericKeys) {
            const val = statsInput[k];
            if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
              current[k] = k === 'revenue' || k === 'ctr' ? Math.round(val * 100) / 100 : Math.round(val);
            }
          }
          if (current.views > 0 && statsInput.ctr === undefined) {
            current.ctr = Math.min(100, Math.round((current.bioClicks / current.views) * 1000) / 10);
          }
          updated = current;
          return { ...b, [key]: current };
        });

        return { workspace: { ...ws, brands }, result: updated, persist: Boolean(updated) };
      });

      if (!nextStats) {
        return NextResponse.json(
          { ok: false, error: `Brand "${brandId}" not found.` },
          { status: 404, headers: responseHeaders },
        );
      }

      return NextResponse.json(
        { ok: true, action, brandId, stats: nextStats },
        { status: 200, headers: responseHeaders },
      );
    }

    case 'update_urls': {
      const brandId = readOptionalString(body.brandId);
      if (!brandId) {
        return NextResponse.json(
          { ok: false, error: 'update_urls requires "brandId".' },
          { status: 400, headers: responseHeaders },
        );
      }

      const { result: updatedUrls } = await mutateWorkspace((ws) => {
        let nextUrls: Record<string, string | undefined> | null = null;
        const brands = ws.brands.map((b) => {
          if (b.id !== brandId) return b;
          const siteUrl =
            body.siteUrl !== undefined ? sanitizeOptionalUrl(body.siteUrl) || undefined : b.siteUrl;
          const whopProductUrl =
            body.whopProductUrl !== undefined
              ? sanitizeOptionalUrl(body.whopProductUrl) || undefined
              : b.whopProductUrl;
          const instagramUrl =
            body.instagramUrl !== undefined
              ? sanitizeOptionalUrl(body.instagramUrl) || undefined
              : b.instagramUrl;
          const facebookUrl =
            body.facebookUrl !== undefined
              ? sanitizeOptionalUrl(body.facebookUrl) || undefined
              : b.facebookUrl;

          nextUrls = { siteUrl, whopProductUrl, instagramUrl, facebookUrl };
          return { ...b, siteUrl, whopProductUrl, instagramUrl, facebookUrl };
        });
        return { workspace: { ...ws, brands }, result: nextUrls, persist: Boolean(nextUrls) };
      });

      if (!updatedUrls) {
        return NextResponse.json(
          { ok: false, error: `Brand "${brandId}" not found.` },
          { status: 404, headers: responseHeaders },
        );
      }

      return NextResponse.json(
        { ok: true, action, brandId, urls: updatedUrls },
        { status: 200, headers: responseHeaders },
      );
    }

    case 'add_branch': {
      const brandId = readOptionalString(body.brandId);
      const phaseId = readOptionalString(body.phaseId);
      const label = readOptionalString(body.label);
      if (!brandId || !phaseId || !label) {
        return NextResponse.json(
          { ok: false, error: 'add_branch requires "brandId", "phaseId", and "label".' },
          { status: 400, headers: responseHeaders },
        );
      }

      const description = readOptionalString(body.description) ?? `Etapa adicionada via AI Agent: ${label}`;
      const url = sanitizeOptionalUrl(body.url) || undefined;

      const { result: createdBranch } = await mutateWorkspace((ws) => {
        let branchOut = null;
        const brands = ws.brands.map((b) => {
          if (b.id !== brandId) return b;
          const phase = b.phases.find((p) => p.id === phaseId);
          if (!phase) return b;

          const branchId = `${b.slug}-agent-${Date.now().toString(36)}`;
          const newBranch = {
            id: branchId,
            code: `${b.slug.slice(0, 3).toUpperCase()}-AGT`,
            label,
            category: 'ideas' as const,
            tone: phase.tone,
            description,
            phaseId: phase.id,
            url,
            position: {
              x: b.hubPosition.x + 120 + (b.branches.length % 4) * 35,
              y: b.hubPosition.y - 80 + (b.branches.length % 3) * 55,
            },
          };
          branchOut = newBranch;
          return {
            ...b,
            branches: [...b.branches, newBranch],
            phases: b.phases.map((p) =>
              p.id === phase.id ? { ...p, branchIds: [...p.branchIds, branchId] } : p,
            ),
          };
        });

        return { workspace: { ...ws, brands }, result: branchOut, persist: Boolean(branchOut) };
      });

      if (!createdBranch) {
        return NextResponse.json(
          { ok: false, error: `Brand "${brandId}" or phase "${phaseId}" not found.` },
          { status: 404, headers: responseHeaders },
        );
      }

      return NextResponse.json(
        { ok: true, action, branch: createdBranch },
        { status: 201, headers: responseHeaders },
      );
    }

    case 'toggle_checklist': {
      const brandId = readOptionalString(body.brandId);
      const phaseId = readOptionalString(body.phaseId);
      const itemId = readOptionalString(body.itemId);
      if (!brandId || !phaseId || !itemId) {
        return NextResponse.json(
          { ok: false, error: 'toggle_checklist requires "brandId", "phaseId", and "itemId".' },
          { status: 400, headers: responseHeaders },
        );
      }

      const { result: toggled } = await mutateWorkspace((ws) => {
        let didToggle = false;
        const brands = ws.brands.map((b) => {
          if (b.id !== brandId) return b;
          const phases = b.phases.map((p) => {
            if (p.id !== phaseId) return p;
            const checklist = p.checklist.map((item) => {
              if (item.id !== itemId) return item;
              didToggle = true;
              return { ...item, done: !item.done };
            });
            const doneCount = checklist.filter((i) => i.done).length;
            const progress = checklist.length > 0 ? Math.round((doneCount / checklist.length) * 100) : p.progress;
            return { ...p, checklist, progress };
          });
          return { ...b, phases };
        });
        return { workspace: { ...ws, brands }, result: didToggle, persist: didToggle };
      });

      if (!toggled) {
        return NextResponse.json(
          { ok: false, error: 'Checklist item not found.' },
          { status: 404, headers: responseHeaders },
        );
      }

      return NextResponse.json(
        { ok: true, action, brandId, phaseId, itemId },
        { status: 200, headers: responseHeaders },
      );
    }

    case 'add_checklist_item': {
      const brandId = readOptionalString(body.brandId);
      const phaseId = readOptionalString(body.phaseId);
      const label = readOptionalString(body.label);
      if (!brandId || !phaseId || !label) {
        return NextResponse.json(
          { ok: false, error: 'add_checklist_item requires "brandId", "phaseId", and "label".' },
          { status: 400, headers: responseHeaders },
        );
      }

      const done = body.done === true;
      const { result: newItem } = await mutateWorkspace((ws) => {
        let created = null;
        const brands = ws.brands.map((b) => {
          if (b.id !== brandId) return b;
          const phases = b.phases.map((p) => {
            if (p.id !== phaseId) return p;
            const item = { id: `chk-${Date.now().toString(36)}`, label, done };
            created = item;
            const checklist = [...p.checklist, item];
            const doneCount = checklist.filter((i) => i.done).length;
            const progress = Math.round((doneCount / checklist.length) * 100);
            return { ...p, checklist, progress };
          });
          return { ...b, phases };
        });
        return { workspace: { ...ws, brands }, result: created, persist: Boolean(created) };
      });

      if (!newItem) {
        return NextResponse.json(
          { ok: false, error: `Brand "${brandId}" or phase "${phaseId}" not found.` },
          { status: 404, headers: responseHeaders },
        );
      }

      return NextResponse.json(
        { ok: true, action, item: newItem },
        { status: 201, headers: responseHeaders },
      );
    }

    case 'record_traffic': {
      const brandId = readOptionalString(body.brandId) ?? 'alma-west';
      const event = await recordTrafficEvent({
        brandId,
        countryCode: readOptionalString(body.countryCode) ?? 'BR',
        source: readOptionalString(body.source) ?? 'Instagram',
        event:
          body.event === 'checkout_start' || body.event === 'checkout_complete'
            ? body.event
            : 'pageview',
        revenue: typeof body.revenue === 'number' ? body.revenue : undefined,
      });

      return NextResponse.json(
        { ok: true, action, event },
        { status: 201, headers: responseHeaders },
      );
    }

    default:
      return NextResponse.json(
        { ok: false, error: `Unsupported action "${action}". Call GET /api/agent for supported actions.` },
        { status: 400, headers: responseHeaders },
      );
  }
}
