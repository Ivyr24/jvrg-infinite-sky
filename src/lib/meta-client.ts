import {
  deletePersistedSecret,
  getRuntimeEnvVar,
  readPersistedSecret,
  writePersistedSecret,
} from '@/lib/kv-storage';
import type { MetaConfigSource, MetaDailyPoint, MetaVideoItem } from '@/lib/types';

const META_GRAPH_BASE_URL = 'https://graph.facebook.com/v21.0';
const IG_GRAPH_BASE_URL = 'https://graph.instagram.com/v21.0';
const IG_REFRESH_TOKEN_URL = 'https://graph.instagram.com/refresh_access_token';
const IG_TOKEN_REFRESH_INTERVAL_MS = 24 * 60 * 60 * 1000; // Refresh long-lived IG tokens after 24h
const META_KV_SECRET_KEY = 'secrets:meta';
const META_KV_DIAGNOSTICS_PREFIX = 'meta:diagnostics:';
const META_TIMEOUT_MS = 8_000;
const META_INSIGHT_WINDOW_DAYS = 30;
const META_DEFAULT_LOOKBACK_DAYS = 90;
const META_MAX_LOOKBACK_DAYS = 365;
const META_MAX_VIDEO_INSIGHTS = 10;

const REQUIRED_META_PERMISSIONS = [
  'pages_read_engagement',
  'read_insights',
  'instagram_basic',
  'instagram_manage_insights',
] as const;

const MODERN_FB_INSIGHT_METRICS = [
  'page_media_view',
  'page_views_total',
  'page_video_views',
  'page_post_engagements',
  'page_impressions_unique',
] as const;

export interface MetaDiagnostics {
  missingPermissions: string[];
  warning?: string;
  igLinked: boolean;
  discoveredIgAccountId?: string;
  discoveredIgUsername?: string;
  updatedAt?: string;
}

interface RuntimeMetaStore {
  accessToken?: string;
  igDirectToken?: string;
  igAccountId?: string;
  fbPageId?: string;
  tokenUpdatedAt?: string;
  igTokenUpdatedAt?: string;
}

/**
 * Detects direct Instagram API with Instagram Login tokens (e.g. `IGAA...`, `IGQ...`, `IG...`),
 * which authenticate against `graph.instagram.com` without needing a Facebook Page.
 */
export function isDirectInstagramToken(token?: string): boolean {
  if (!token) return false;
  return token.trim().startsWith('IG');
}

declare global {
  var __jvrgMetaRuntimeStore: RuntimeMetaStore | undefined;
  var __jvrgMetaDiagnosticsStore: Record<string, MetaDiagnostics> | undefined;
}

function getRuntimeDiagnosticsStore(): Record<string, MetaDiagnostics> {
  if (!globalThis.__jvrgMetaDiagnosticsStore) {
    globalThis.__jvrgMetaDiagnosticsStore = {};
  }
  return globalThis.__jvrgMetaDiagnosticsStore;
}

export async function savePersistedMetaDiagnostics(
  brandId: string,
  diagnostics: MetaDiagnostics,
): Promise<void> {
  const stamped: MetaDiagnostics = {
    missingPermissions: Array.isArray(diagnostics.missingPermissions)
      ? diagnostics.missingPermissions
      : [],
    warning: diagnostics.warning,
    igLinked: Boolean(diagnostics.igLinked),
    discoveredIgAccountId: diagnostics.discoveredIgAccountId,
    discoveredIgUsername: diagnostics.discoveredIgUsername,
    updatedAt: new Date().toISOString(),
  };
  getRuntimeDiagnosticsStore()[brandId] = stamped;
  await writePersistedSecret(`${META_KV_DIAGNOSTICS_PREFIX}${brandId}`, stamped).catch(
    () => undefined,
  );
}

export async function readPersistedMetaDiagnostics(
  brandId: string,
): Promise<MetaDiagnostics | null> {
  const persisted = await readPersistedSecret<MetaDiagnostics>(
    `${META_KV_DIAGNOSTICS_PREFIX}${brandId}`,
  ).catch(() => null);
  if (persisted && typeof persisted.igLinked === 'boolean') {
    getRuntimeDiagnosticsStore()[brandId] = persisted;
    return persisted;
  }
  return getRuntimeDiagnosticsStore()[brandId] ?? null;
}

export async function clearPersistedMetaDiagnostics(brandId: string): Promise<void> {
  delete getRuntimeDiagnosticsStore()[brandId];
  await deletePersistedSecret(`${META_KV_DIAGNOSTICS_PREFIX}${brandId}`).catch(() => undefined);
}

function getRuntimeMetaStore(): RuntimeMetaStore {
  if (!globalThis.__jvrgMetaRuntimeStore) {
    globalThis.__jvrgMetaRuntimeStore = {};
  }
  return globalThis.__jvrgMetaRuntimeStore;
}

/**
 * Stores Meta Graph API credentials strictly in server memory (never written to disk or echoed).
 */
export function setRuntimeMetaCredentials(input: {
  accessToken?: string;
  igDirectToken?: string;
  igAccountId?: string;
  fbPageId?: string;
}): void {
  const store = getRuntimeMetaStore();
  if (typeof input.accessToken === 'string') {
    const trimmed = input.accessToken.trim();
    store.accessToken = trimmed.length > 0 ? trimmed : undefined;
  }
  if (typeof input.igDirectToken === 'string') {
    const trimmed = input.igDirectToken.trim();
    store.igDirectToken = trimmed.length > 0 ? trimmed : undefined;
  }
  if (typeof input.igAccountId === 'string') {
    const trimmed = input.igAccountId.trim();
    store.igAccountId = trimmed.length > 0 ? trimmed : undefined;
  }
  if (typeof input.fbPageId === 'string') {
    const trimmed = input.fbPageId.trim();
    store.fbPageId = trimmed.length > 0 ? trimmed : undefined;
  }
}

export function clearRuntimeMetaCredentials(): void {
  const store = getRuntimeMetaStore();
  store.accessToken = undefined;
  store.igDirectToken = undefined;
  store.igAccountId = undefined;
  store.fbPageId = undefined;
}

export interface EffectiveMetaCredentials {
  accessToken?: string;
  igDirectToken?: string;
  igAccountId?: string;
  fbPageId?: string;
  tokenUpdatedAt?: string;
  igTokenUpdatedAt?: string;
  source: MetaConfigSource;
  configured: boolean;
}

/**
 * Resolves active Meta Graph API credentials without ever exposing secrets to clients.
 * Precedence: explicit request override -> runtime memory -> environment variable.
 */
export function resolveMetaCredentials(override?: {
  accessToken?: string;
  igAccountId?: string;
  fbPageId?: string;
}): EffectiveMetaCredentials {
  const store = getRuntimeMetaStore();
  const envToken = process.env.META_ACCESS_TOKEN?.trim() || undefined;
  const envIgId = process.env.META_IG_ACCOUNT_ID?.trim() || undefined;
  const envFbId = process.env.META_FB_PAGE_ID?.trim() || undefined;

  const overrideToken = override?.accessToken?.trim() || undefined;
  const overrideIgId = override?.igAccountId?.trim() || undefined;
  const overrideFbId = override?.fbPageId?.trim() || undefined;

  const igAccountId = overrideIgId ?? store.igAccountId ?? envIgId;
  const fbPageId = overrideFbId ?? store.fbPageId ?? envFbId;

  if (overrideToken) {
    return {
      accessToken: overrideToken,
      igAccountId,
      fbPageId,
      source: 'runtime',
      configured: true,
    };
  }

  if (store.accessToken) {
    return {
      accessToken: store.accessToken,
      igAccountId,
      fbPageId,
      source: 'runtime',
      configured: true,
    };
  }

  if (envToken) {
    return {
      accessToken: envToken,
      igAccountId,
      fbPageId,
      source: 'env',
      configured: true,
    };
  }

  return {
    accessToken: undefined,
    igAccountId,
    fbPageId,
    source: 'none',
    configured: false,
  };
}

export function getMetaPublicConfigStatus(): {
  configured: boolean;
  source: MetaConfigSource;
  hasIgAccountId: boolean;
  hasFbPageId: boolean;
} {
  const resolved = resolveMetaCredentials();
  return {
    configured: resolved.configured,
    source: resolved.source,
    hasIgAccountId: Boolean(resolved.igAccountId),
    hasFbPageId: Boolean(resolved.fbPageId),
  };
}

/**
 * Persists Meta Graph API credentials server-side in Cloudflare Workers KV
 * (`JVRG_KV`) or git-ignored local `data/.secrets.json` so auth survives page
 * refreshes and Worker restarts until explicitly cleared by the user.
 */
export async function savePersistedMetaCredentials(input: {
  accessToken?: string;
  igDirectToken?: string;
  igAccountId?: string;
  fbPageId?: string;
  clearFbPageId?: boolean;
  clearIgAccountId?: boolean;
}): Promise<void> {
  const existing = (await readPersistedSecret<RuntimeMetaStore>(META_KV_SECRET_KEY)) ?? {};
  const next: RuntimeMetaStore = { ...existing };

  if (typeof input.accessToken === 'string' && input.accessToken.trim().length > 0) {
    next.accessToken = input.accessToken.trim();
    next.tokenUpdatedAt = new Date().toISOString();
  }
  if (typeof input.igDirectToken === 'string' && input.igDirectToken.trim().length > 0) {
    next.igDirectToken = input.igDirectToken.trim();
    next.igTokenUpdatedAt = new Date().toISOString();
  }
  if (input.clearIgAccountId) {
    next.igAccountId = undefined;
  } else if (typeof input.igAccountId === 'string') {
    const trimmed = input.igAccountId.trim();
    next.igAccountId = trimmed.length > 0 ? trimmed : undefined;
  }
  if (input.clearFbPageId) {
    next.fbPageId = undefined;
  } else if (typeof input.fbPageId === 'string') {
    const trimmed = input.fbPageId.trim();
    next.fbPageId = trimmed.length > 0 ? trimmed : undefined;
  }

  setRuntimeMetaCredentials(next);
  await writePersistedSecret(META_KV_SECRET_KEY, next);
}

/**
 * Automatically refreshes a long-lived Instagram Login User Access Token (60-day TTL)
 * so the connection stays alive indefinitely in Cloudflare KV once connected.
 */
export async function maybeRefreshInstagramToken(
  igDirectToken: string,
  igTokenUpdatedAt?: string,
): Promise<string> {
  if (!isDirectInstagramToken(igDirectToken)) return igDirectToken;
  const lastMs = igTokenUpdatedAt ? new Date(igTokenUpdatedAt).getTime() : 0;
  if (lastMs > 0 && Date.now() - lastMs < IG_TOKEN_REFRESH_INTERVAL_MS) {
    return igDirectToken;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), META_TIMEOUT_MS);
  try {
    const url = `${IG_REFRESH_TOKEN_URL}?grant_type=ig_refresh_token&access_token=${encodeURIComponent(igDirectToken)}`;
    const response = await fetch(url, { method: 'GET', cache: 'no-store', signal: controller.signal });
    if (!response.ok) return igDirectToken;
    const body = (await response.json().catch(() => null)) as RawRecord | null;
    const refreshed = readString(body?.access_token);
    if (refreshed) {
      await savePersistedMetaCredentials({ igDirectToken: refreshed }).catch(() => undefined);
      return refreshed;
    }
    return igDirectToken;
  } catch {
    return igDirectToken;
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function clearPersistedMetaCredentials(): Promise<void> {
  clearRuntimeMetaCredentials();
  await deletePersistedSecret(META_KV_SECRET_KEY);
}

export async function resolveMetaCredentialsAsync(override?: {
  accessToken?: string;
  igDirectToken?: string;
  igAccountId?: string;
  fbPageId?: string;
}): Promise<EffectiveMetaCredentials> {
  const store = getRuntimeMetaStore();
  const persisted = (await readPersistedSecret<RuntimeMetaStore>(META_KV_SECRET_KEY)) ?? {};
  const [envToken, envIgDirectToken, envIgId, envFbId] = await Promise.all([
    getRuntimeEnvVar('META_ACCESS_TOKEN'),
    getRuntimeEnvVar('META_IG_DIRECT_TOKEN'),
    getRuntimeEnvVar('META_IG_ACCOUNT_ID'),
    getRuntimeEnvVar('META_FB_PAGE_ID'),
  ]);

  const overrideToken = override?.accessToken?.trim() || undefined;
  const overrideIgDirectToken = override?.igDirectToken?.trim() || undefined;
  const overrideIgId = override?.igAccountId?.trim() || undefined;
  const overrideFbId = override?.fbPageId?.trim() || undefined;

  const igAccountId = overrideIgId ?? persisted.igAccountId ?? store.igAccountId ?? envIgId;
  const fbPageId = overrideFbId ?? persisted.fbPageId ?? store.fbPageId ?? envFbId;

  const accessToken = overrideToken ?? persisted.accessToken ?? store.accessToken ?? envToken;
  const igDirectToken =
    overrideIgDirectToken ?? persisted.igDirectToken ?? store.igDirectToken ?? envIgDirectToken;

  const hasRuntime = Boolean(
    overrideToken || overrideIgDirectToken || persisted.accessToken || persisted.igDirectToken || store.accessToken || store.igDirectToken,
  );
  const hasEnv = Boolean(envToken || envIgDirectToken);

  if (persisted.accessToken || persisted.igDirectToken) {
    setRuntimeMetaCredentials({
      accessToken: persisted.accessToken,
      igDirectToken: persisted.igDirectToken,
      igAccountId,
      fbPageId,
    });
  }

  return {
    accessToken,
    igDirectToken,
    igAccountId,
    fbPageId,
    tokenUpdatedAt: persisted.tokenUpdatedAt,
    igTokenUpdatedAt: persisted.igTokenUpdatedAt,
    source: hasRuntime ? 'runtime' : hasEnv ? 'env' : 'none',
    configured: Boolean(accessToken || igDirectToken),
  };
}

export async function getMetaPublicConfigStatusAsync(): Promise<{
  configured: boolean;
  source: MetaConfigSource;
  hasIgAccountId: boolean;
  hasFbPageId: boolean;
}> {
  const resolved = await resolveMetaCredentialsAsync();
  return {
    configured: resolved.configured,
    source: resolved.source,
    hasIgAccountId: Boolean(resolved.igAccountId),
    hasFbPageId: Boolean(resolved.fbPageId),
  };
}

export type MetaClientErrorCode =
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'TIMEOUT'
  | 'NETWORK'
  | 'API_ERROR'
  | 'INVALID_CONFIG';

export class MetaClientError extends Error {
  readonly code: MetaClientErrorCode;
  readonly status?: number;

  constructor(message: string, code: MetaClientErrorCode, status?: number) {
    super(message);
    this.name = 'MetaClientError';
    this.code = code;
    this.status = status;
  }
}

export interface FetchMetaSummaryParams {
  accessToken?: string;
  igDirectToken?: string;
  igAccountId?: string;
  fbPageId?: string;
  brandId?: string;
  lookbackDays?: number;
}

export interface MetaSummaryResult {
  instagramUsername?: string;
  facebookPageName?: string;
  instagramFollowers: number;
  facebookFollowers: number;
  totalViews: number;
  views30d: number;
  instagramViews: number;
  facebookViews: number;
  dailyPoints: MetaDailyPoint[];
  topVideos: MetaVideoItem[];
  syncedAt: string;
  missingPermissions: string[];
  warning?: string;
  igLinked: boolean;
  discoveredIgAccountId?: string;
}

type RawRecord = Record<string, unknown>;

function isRecord(value: unknown): value is RawRecord {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function readString(value: unknown): string | undefined {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  return undefined;
}

function readNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return undefined;
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatShortDayMonth(dateKey: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateKey);
  if (!match) {
    return dateKey;
  }
  return `${match[3]}/${match[2]}`;
}

function normalizeGraphDateKey(endTime: unknown): string | null {
  const str = readString(endTime);
  if (!str) {
    return null;
  }
  const isoPrefix = /^(\d{4}-\d{2}-\d{2})/.exec(str);
  if (isoPrefix) {
    return isoPrefix[1];
  }
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return toLocalDateKey(parsed);
}

function extractInsightNumericValue(raw: unknown): number {
  const direct = readNumber(raw);
  if (direct !== undefined) {
    return Math.max(0, Math.round(direct));
  }
  if (isRecord(raw)) {
    // Some Meta metrics return breakdown objects like { value: { ... } }
    let sum = 0;
    for (const v of Object.values(raw)) {
      const n = readNumber(v);
      if (n !== undefined) {
        sum += n;
      }
    }
    return Math.max(0, Math.round(sum));
  }
  return 0;
}

function buildDateWindows(totalDays: number): Array<{ since: number; until: number }> {
  const clampedDays = Math.min(META_MAX_LOOKBACK_DAYS, Math.max(7, Math.round(totalDays)));
  const nowSec = Math.floor(Date.now() / 1000);
  const windows: Array<{ since: number; until: number }> = [];

  let cursorUntil = nowSec;
  let remaining = clampedDays;
  while (remaining > 0) {
    const spanDays = Math.min(META_INSIGHT_WINDOW_DAYS, remaining);
    const since = cursorUntil - spanDays * 86_400;
    windows.push({ since, until: cursorUntil });
    cursorUntil = since;
    remaining -= spanDays;
  }

  return windows;
}

interface GraphFetchResult {
  ok: boolean;
  status: number;
  body: unknown;
  graphErrorCode?: number;
  graphErrorMessage?: string;
}

async function fetchMetaGraph(
  pathAndQuery: string,
  accessToken: string,
  baseUrl: string = META_GRAPH_BASE_URL,
): Promise<GraphFetchResult> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), META_TIMEOUT_MS);

  const normalizedPath = pathAndQuery.startsWith('/') ? pathAndQuery : `/${pathAndQuery}`;
  const url = `${baseUrl}${normalizedPath}`;

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
      cache: 'no-store',
      signal: controller.signal,
    });

    const text = await response.text();
    let body: unknown = null;
    if (text.length > 0) {
      try {
        body = JSON.parse(text);
      } catch {
        body = null;
      }
    }

    let graphErrorCode: number | undefined;
    let graphErrorMessage: string | undefined;
    if (isRecord(body) && isRecord(body.error)) {
      graphErrorCode = readNumber(body.error.code);
      graphErrorMessage = readString(body.error.message);
    }

    return {
      ok: response.ok,
      status: response.status,
      body,
      graphErrorCode,
      graphErrorMessage,
    };
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new MetaClientError(
        'Tempo limite (8s) excedido ao conectar na Meta Graph API.',
        'TIMEOUT',
      );
    }
    throw new MetaClientError(
      'Não foi possível conectar à Meta Graph API. Verifique sua conexão e tente novamente.',
      'NETWORK',
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

function classifyMetaError(res: GraphFetchResult, contextLabel: string): MetaClientError {
  if (res.status === 401 || res.graphErrorCode === 190) {
    return new MetaClientError(
      'Token META_ACCESS_TOKEN inválido ou expirado. Gere um novo token de longa duração na Meta.',
      'UNAUTHORIZED',
      401,
    );
  }
  if (
    res.status === 403 ||
    res.graphErrorCode === 10 ||
    res.graphErrorCode === 200 ||
    res.graphErrorCode === 294
  ) {
    return new MetaClientError(
      `Permissão insuficiente na Meta Graph API para ${contextLabel}. Verifique os escopos instagram_manage_insights e pages_read_engagement.`,
      'FORBIDDEN',
      403,
    );
  }
  if (res.graphErrorCode === 803 || res.graphErrorCode === 100) {
    return new MetaClientError(
      `ID inválido ou indisponível na Meta Graph API ao consultar ${contextLabel}. Confira o IG Account ID / FB Page ID.`,
      'API_ERROR',
      res.status,
    );
  }
  return new MetaClientError(
    `Meta Graph API retornou erro ${res.status} ao consultar ${contextLabel}.`,
    'API_ERROR',
    res.status,
  );
}

interface DailyAccumulator {
  instagramViews: number;
  facebookViews: number;
  instagramReach: number;
  facebookReach: number;
  facebookEngagements: number;
  bioClicks: number;
  hasExplicitIgViews: boolean;
  hasExplicitFbViews: boolean;
}

function getOrCreateDaily(
  map: Map<string, DailyAccumulator>,
  dateKey: string,
): DailyAccumulator {
  let acc = map.get(dateKey);
  if (!acc) {
    acc = {
      instagramViews: 0,
      facebookViews: 0,
      instagramReach: 0,
      facebookReach: 0,
      facebookEngagements: 0,
      bioClicks: 0,
      hasExplicitIgViews: false,
      hasExplicitFbViews: false,
    };
    map.set(dateKey, acc);
  }
  return acc;
}

function applyIgInsightData(
  body: unknown,
  dailyMap: Map<string, DailyAccumulator>,
): void {
  if (!isRecord(body) || !Array.isArray(body.data)) {
    return;
  }

  for (const rawMetric of body.data) {
    if (!isRecord(rawMetric)) {
      continue;
    }
    const metricName = readString(rawMetric.name)?.toLowerCase();
    if (!metricName) {
      continue;
    }

    const values = Array.isArray(rawMetric.values) ? rawMetric.values : [];
    for (const rawEntry of values) {
      if (!isRecord(rawEntry)) {
        continue;
      }
      const dateKey = normalizeGraphDateKey(rawEntry.end_time);
      if (!dateKey) {
        continue;
      }
      const val = extractInsightNumericValue(rawEntry.value);
      const acc = getOrCreateDaily(dailyMap, dateKey);

      if (metricName === 'views' || metricName === 'plays') {
        acc.instagramViews = Math.max(acc.instagramViews, val);
        acc.hasExplicitIgViews = true;
      } else if (metricName === 'impressions') {
        if (!acc.hasExplicitIgViews) {
          acc.instagramViews = Math.max(acc.instagramViews, val);
        }
      } else if (metricName === 'reach') {
        acc.instagramReach = Math.max(acc.instagramReach, val);
      } else if (metricName === 'website_clicks' || metricName === 'profile_views') {
        acc.bioClicks = Math.max(acc.bioClicks, val);
      }
    }
  }
}

function applyFbInsightData(
  body: unknown,
  dailyMap: Map<string, DailyAccumulator>,
): void {
  if (!isRecord(body) || !Array.isArray(body.data)) {
    return;
  }

  for (const rawMetric of body.data) {
    if (!isRecord(rawMetric)) {
      continue;
    }
    const metricName = readString(rawMetric.name)?.toLowerCase();
    if (!metricName) {
      continue;
    }

    const values = Array.isArray(rawMetric.values) ? rawMetric.values : [];
    for (const rawEntry of values) {
      if (!isRecord(rawEntry)) {
        continue;
      }
      const dateKey = normalizeGraphDateKey(rawEntry.end_time);
      if (!dateKey) {
        continue;
      }
      const val = extractInsightNumericValue(rawEntry.value);
      const acc = getOrCreateDaily(dailyMap, dateKey);

      if (
        metricName === 'page_media_view' ||
        metricName === 'page_views_total' ||
        metricName === 'page_video_views'
      ) {
        acc.facebookViews = Math.max(acc.facebookViews, val);
        if (val > 0) {
          acc.hasExplicitFbViews = true;
        }
      } else if (
        metricName === 'page_impressions_unique' ||
        metricName === 'page_impressions'
      ) {
        acc.facebookReach = Math.max(acc.facebookReach, val);
      } else if (metricName === 'page_post_engagements') {
        acc.facebookEngagements = Math.max(acc.facebookEngagements, val);
      }
    }
  }
}

async function fetchIgInsightsForWindow(
  igAccountId: string,
  accessToken: string,
  window: { since: number; until: number },
  dailyMap: Map<string, DailyAccumulator>,
  baseUrl: string = META_GRAPH_BASE_URL,
): Promise<void> {
  const encodedId = encodeURIComponent(igAccountId);
  const baseQuery = `period=day&since=${window.since}&until=${window.until}`;

  // Try modern v21.0+ metrics first; if rejected due to metric deprecation/availability, probe individually
  const combinedRes = await fetchMetaGraph(
    `/${encodedId}/insights?metric=views,reach,profile_views&metric_type=time_series&${baseQuery}`,
    accessToken,
    baseUrl,
  );
  if (combinedRes.ok) {
    applyIgInsightData(combinedRes.body, dailyMap);
    return;
  }
  if (combinedRes.status === 401 || combinedRes.graphErrorCode === 190) {
    throw classifyMetaError(combinedRes, 'Instagram Insights');
  }

  const individualMetrics = [
    'reach&metric_type=time_series',
    'views&metric_type=time_series',
    'profile_views&metric_type=time_series',
    'impressions',
  ];

  const results = await Promise.allSettled(
    individualMetrics.map((metricParam) =>
      fetchMetaGraph(`/${encodedId}/insights?metric=${metricParam}&${baseQuery}`, accessToken, baseUrl),
    ),
  );

  for (const res of results) {
    if (res.status === 'fulfilled' && res.value.ok) {
      applyIgInsightData(res.value.body, dailyMap);
    }
  }
}

async function fetchFbInsightsForWindow(
  fbPageId: string,
  accessToken: string,
  window: { since: number; until: number },
  dailyMap: Map<string, DailyAccumulator>,
): Promise<void> {
  const encodedId = encodeURIComponent(fbPageId);
  const baseQuery = `period=day&since=${window.since}&until=${window.until}`;

  // Try modern v21+ metrics together first for minimal latency; fall back individually
  // so a single deprecated or unavailable metric NEVER zeroes out the remaining metrics.
  const combinedRes = await fetchMetaGraph(
    `/${encodedId}/insights?metric=${MODERN_FB_INSIGHT_METRICS.join(',')}&${baseQuery}`,
    accessToken,
  );
  if (combinedRes.ok) {
    applyFbInsightData(combinedRes.body, dailyMap);
    return;
  }
  if (combinedRes.status === 401 || combinedRes.graphErrorCode === 190) {
    throw classifyMetaError(combinedRes, 'Facebook Page Insights');
  }

  const results = await Promise.allSettled(
    MODERN_FB_INSIGHT_METRICS.map((metric) =>
      fetchMetaGraph(`/${encodedId}/insights?metric=${metric}&${baseQuery}`, accessToken),
    ),
  );

  for (const res of results) {
    if (res.status === 'fulfilled' && res.value.ok) {
      applyFbInsightData(res.value.body, dailyMap);
    }
  }
}

async function fetchIgMediaVideoViews(
  mediaId: string,
  accessToken: string,
  baseUrl: string = META_GRAPH_BASE_URL,
): Promise<number> {
  const encodedId = encodeURIComponent(mediaId);
  const candidates = ['views', 'plays', 'impressions,reach'];

  for (const metric of candidates) {
    try {
      const res = await fetchMetaGraph(
        `/${encodedId}/insights?metric=${metric}`,
        accessToken,
        baseUrl,
      );
      if (!res.ok || !isRecord(res.body) || !Array.isArray(res.body.data)) {
        continue;
      }
      for (const item of res.body.data) {
        if (!isRecord(item) || !Array.isArray(item.values) || item.values.length === 0) {
          continue;
        }
        const firstVal = item.values[0];
        if (isRecord(firstVal)) {
          const count = extractInsightNumericValue(firstVal.value);
          if (count > 0) {
            return count;
          }
        }
      }
    } catch {
      // Individual media insight failure must not break overall sync
    }
  }

  return 0;
}

function buildTitleFromCaption(caption: string | undefined, fallback: string): string {
  if (!caption) {
    return fallback;
  }
  const firstLine = caption
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0);
  if (!firstLine) {
    return fallback;
  }
  return firstLine.length > 68 ? `${firstLine.slice(0, 65)}...` : firstLine;
}

async function syncDirectInstagramLogin(
  accessToken: string,
  windows: Array<{ since: number; until: number }>,
  dailyMap: Map<string, DailyAccumulator>,
): Promise<{
  igUserId: string;
  username?: string;
  followers: number;
  videos: MetaVideoItem[];
  totalAccountViews: number;
}> {
  const profileRes = await fetchMetaGraph(
    '/me?fields=user_id,id,username,followers_count,media_count',
    accessToken,
    IG_GRAPH_BASE_URL,
  );
  if (!profileRes.ok) {
    throw classifyMetaError(profileRes, 'conta Instagram (Login Direto)');
  }

  const rawProfile = isRecord(profileRes.body)
    ? Array.isArray(profileRes.body.data) && isRecord(profileRes.body.data[0])
      ? profileRes.body.data[0]
      : profileRes.body
    : {};

  const igUserId = readString(rawProfile.user_id) ?? readString(rawProfile.id) ?? 'me';
  const rawUsername = readString(rawProfile.username);
  const username = rawUsername
    ? rawUsername.startsWith('@')
      ? rawUsername
      : `@${rawUsername}`
    : undefined;
  const followers = Math.max(0, Math.round(readNumber(rawProfile.followers_count) ?? 0));

  const encodedId = encodeURIComponent(igUserId);
  const last30Since = Math.floor(Date.now() / 1000) - 30 * 86_400;
  const nowSec = Math.floor(Date.now() / 1000);

  const [mediaRes, totalViewsRes] = await Promise.all([
    fetchMetaGraph(
      `/${encodedId}/media?fields=id,caption,timestamp,like_count,permalink,media_type,media_product_type&limit=25`,
      accessToken,
      IG_GRAPH_BASE_URL,
    ).catch(() => null),
    fetchMetaGraph(
      `/${encodedId}/insights?metric=views&metric_type=total_value&period=day&since=${last30Since}&until=${nowSec}`,
      accessToken,
      IG_GRAPH_BASE_URL,
    ).catch(() => null),
    ...windows.map((window) =>
      fetchIgInsightsForWindow(igUserId, accessToken, window, dailyMap, IG_GRAPH_BASE_URL).catch(
        (err) => {
          if (err instanceof MetaClientError && err.code === 'UNAUTHORIZED') {
            throw err;
          }
          return undefined;
        },
      ),
    ),
  ]);

  let totalAccountViews = 0;
  if (totalViewsRes && totalViewsRes.ok && isRecord(totalViewsRes.body) && Array.isArray(totalViewsRes.body.data)) {
    for (const metric of totalViewsRes.body.data) {
      if (isRecord(metric) && readString(metric.name) === 'views' && isRecord(metric.total_value)) {
        totalAccountViews = Math.max(totalAccountViews, extractInsightNumericValue(metric.total_value.value));
      }
    }
  }

  const videos: MetaVideoItem[] = [];
  if (mediaRes && mediaRes.ok && isRecord(mediaRes.body) && Array.isArray(mediaRes.body.data)) {
    const rawMedia = mediaRes.body.data.filter(isRecord);
    const videoItems = rawMedia
      .filter((item) => {
        const mediaType = readString(item.media_type)?.toUpperCase();
        const productType = readString(item.media_product_type)?.toUpperCase();
        return mediaType === 'VIDEO' || productType === 'REELS';
      })
      .slice(0, META_MAX_VIDEO_INSIGHTS);

    const viewCounts = await Promise.all(
      videoItems.map((item) => {
        const id = readString(item.id);
        return id ? fetchIgMediaVideoViews(id, accessToken, IG_GRAPH_BASE_URL) : Promise.resolve(0);
      }),
    );

    for (let i = 0; i < videoItems.length; i++) {
      const item = videoItems[i];
      const id = readString(item.id) ?? `ig-vid-${i + 1}`;
      const caption = readString(item.caption);
      const publishedAt = readString(item.timestamp) ?? new Date().toISOString();
      const likes = Math.max(0, Math.round(readNumber(item.like_count) ?? 0));
      const permalink = readString(item.permalink);
      const views = viewCounts[i] ?? 0;

      // Aggregate per-video views into the daily series if account time_series views weren't available
      if (views > 0) {
        const dateKey = normalizeGraphDateKey(publishedAt);
        if (dateKey) {
          const acc = getOrCreateDaily(dailyMap, dateKey);
          if (!acc.hasExplicitIgViews) {
            acc.instagramViews += views;
          }
        }
      }

      videos.push({
        id,
        platform: 'instagram',
        title: buildTitleFromCaption(caption, 'Instagram Reel'),
        publishedAt,
        views,
        likes,
        permalink,
      });
    }
  }

  return { igUserId, username, followers, videos, totalAccountViews };
}

async function syncInstagramAccount(
  igAccountId: string,
  accessToken: string,
  windows: Array<{ since: number; until: number }>,
  dailyMap: Map<string, DailyAccumulator>,
): Promise<{
  username?: string;
  followers: number;
  videos: MetaVideoItem[];
  totalAccountViews: number;
}> {
  const encodedId = encodeURIComponent(igAccountId);
  const profileRes = await fetchMetaGraph(
    `/${encodedId}?fields=username,followers_count`,
    accessToken,
  );
  if (!profileRes.ok) {
    throw classifyMetaError(profileRes, 'conta Instagram Business');
  }

  const profileBody = isRecord(profileRes.body) ? profileRes.body : {};
  const rawUsername = readString(profileBody.username);
  const username = rawUsername
    ? rawUsername.startsWith('@')
      ? rawUsername
      : `@${rawUsername}`
    : undefined;
  const followers = Math.max(0, Math.round(readNumber(profileBody.followers_count) ?? 0));

  const [mediaRes, totalViewsRes, ...insightResults] = await Promise.all([
    fetchMetaGraph(
      `/${encodedId}/media?fields=id,caption,timestamp,like_count,permalink,media_type,media_product_type&limit=25`,
      accessToken,
    ).catch(() => null),
    fetchMetaGraph(
      `/${encodedId}/insights?metric=views&metric_type=total_value&period=day&since=${Math.floor(Date.now() / 1000) - 30 * 86_400}&until=${Math.floor(Date.now() / 1000)}`,
      accessToken,
    ).catch(() => null),
    ...windows.map((window) =>
      fetchIgInsightsForWindow(igAccountId, accessToken, window, dailyMap).catch((err) => {
        if (err instanceof MetaClientError && err.code === 'UNAUTHORIZED') {
          throw err;
        }
        return undefined;
      }),
    ),
  ]);
  void insightResults;

  let totalAccountViews = 0;
  if (totalViewsRes && totalViewsRes.ok && isRecord(totalViewsRes.body) && Array.isArray(totalViewsRes.body.data)) {
    for (const metric of totalViewsRes.body.data) {
      if (isRecord(metric) && readString(metric.name) === 'views' && isRecord(metric.total_value)) {
        totalAccountViews = Math.max(totalAccountViews, extractInsightNumericValue(metric.total_value.value));
      }
    }
  }

  const videos: MetaVideoItem[] = [];
  if (mediaRes && mediaRes.ok && isRecord(mediaRes.body) && Array.isArray(mediaRes.body.data)) {
    const rawMedia = mediaRes.body.data.filter(isRecord);
    const videoItems = rawMedia
      .filter((item) => {
        const mediaType = readString(item.media_type)?.toUpperCase();
        const productType = readString(item.media_product_type)?.toUpperCase();
        return mediaType === 'VIDEO' || productType === 'REELS';
      })
      .slice(0, META_MAX_VIDEO_INSIGHTS);

    const viewCounts = await Promise.all(
      videoItems.map((item) => {
        const id = readString(item.id);
        return id ? fetchIgMediaVideoViews(id, accessToken) : Promise.resolve(0);
      }),
    );

    for (let i = 0; i < videoItems.length; i++) {
      const item = videoItems[i];
      const id = readString(item.id) ?? `ig-vid-${i + 1}`;
      const caption = readString(item.caption);
      const publishedAt = readString(item.timestamp) ?? new Date().toISOString();
      const likes = Math.max(0, Math.round(readNumber(item.like_count) ?? 0));
      const permalink = readString(item.permalink);
      const views = viewCounts[i] ?? 0;

      if (views > 0) {
        const dateKey = normalizeGraphDateKey(publishedAt);
        if (dateKey) {
          const acc = getOrCreateDaily(dailyMap, dateKey);
          if (!acc.hasExplicitIgViews) {
            acc.instagramViews += views;
          }
        }
      }

      videos.push({
        id,
        platform: 'instagram',
        title: buildTitleFromCaption(caption, 'Instagram Reel'),
        publishedAt,
        views,
        likes,
        permalink,
      });
    }
  }

  return { username, followers, videos, totalAccountViews };
}

interface DiscoveredIgAccount {
  id: string;
  username?: string;
  followers: number;
  pageId?: string;
  pageName?: string;
}

function parseLinkedIgAccount(
  container: RawRecord,
  pageId?: string,
  pageName?: string,
): DiscoveredIgAccount | undefined {
  const igObj = isRecord(container.instagram_business_account)
    ? container.instagram_business_account
    : undefined;
  const igId = readString(igObj?.id);
  if (!igId) {
    return undefined;
  }
  const rawUser = readString(igObj?.username);
  return {
    id: igId,
    username: rawUser ? (rawUser.startsWith('@') ? rawUser : `@${rawUser}`) : undefined,
    followers: Math.max(0, Math.round(readNumber(igObj?.followers_count) ?? 0)),
    pageId,
    pageName,
  };
}

function extractPostInsightViews(post: RawRecord): number {
  const insightsObj = isRecord(post.insights) ? post.insights : undefined;
  const data = insightsObj && Array.isArray(insightsObj.data) ? insightsObj.data : [];
  let best = 0;

  for (const rawMetric of data) {
    if (!isRecord(rawMetric)) continue;
    const name = readString(rawMetric.name)?.toLowerCase();
    if (
      name !== 'post_media_view' &&
      name !== 'post_video_views' &&
      name !== 'post_impressions'
    ) {
      continue;
    }
    const values = Array.isArray(rawMetric.values) ? rawMetric.values : [];
    for (const entry of values) {
      if (!isRecord(entry)) continue;
      const val = extractInsightNumericValue(entry.value);
      if (val > best) {
        best = val;
      }
    }
  }

  return best;
}

async function inspectTokenPermissions(accessToken: string): Promise<{
  checked: boolean;
  granted: Set<string>;
  missing: string[];
}> {
  const res = await fetchMetaGraph('/me/permissions', accessToken).catch(() => null);
  if (!res || !res.ok || !isRecord(res.body) || !Array.isArray(res.body.data)) {
    return { checked: false, granted: new Set(), missing: [] };
  }

  const granted = new Set<string>();
  for (const entry of res.body.data) {
    if (!isRecord(entry)) continue;
    const perm = readString(entry.permission)?.toLowerCase();
    const status = readString(entry.status)?.toLowerCase();
    if (perm && status === 'granted') {
      granted.add(perm);
    }
  }

  const missing = REQUIRED_META_PERMISSIONS.filter((perm) => !granted.has(perm));
  return { checked: true, granted, missing };
}

async function discoverLinkedIgForPage(
  fbPageId: string,
  token: string,
  pageName?: string,
): Promise<DiscoveredIgAccount | undefined> {
  const encodedId = encodeURIComponent(fbPageId);
  const fullRes = await fetchMetaGraph(
    `/${encodedId}?fields=instagram_business_account{id,username,followers_count,media_count}`,
    token,
  ).catch(() => null);

  if (fullRes && fullRes.ok && isRecord(fullRes.body)) {
    const parsed = parseLinkedIgAccount(fullRes.body, fbPageId, pageName);
    if (parsed) {
      return parsed;
    }
  }

  // Fallback to minimal {id} query in case username/followers fields are restricted
  const minRes = await fetchMetaGraph(
    `/${encodedId}?fields=instagram_business_account{id}`,
    token,
  ).catch(() => null);

  if (minRes && minRes.ok && isRecord(minRes.body)) {
    return parseLinkedIgAccount(minRes.body, fbPageId, pageName);
  }

  return undefined;
}

async function discoverOtherLinkedIgAccounts(
  accessToken: string,
  excludePageId?: string,
): Promise<DiscoveredIgAccount[]> {
  const res = await fetchMetaGraph(
    '/me/accounts?fields=id,name,instagram_business_account{id,username}&limit=50',
    accessToken,
  ).catch(() => null);

  if (!res || !res.ok || !isRecord(res.body) || !Array.isArray(res.body.data)) {
    return [];
  }

  const discovered: DiscoveredIgAccount[] = [];
  for (const entry of res.body.data) {
    if (!isRecord(entry)) continue;
    const pageId = readString(entry.id);
    if (excludePageId && pageId === excludePageId) continue;
    const ig = parseLinkedIgAccount(entry, pageId, readString(entry.name));
    if (ig) {
      discovered.push(ig);
    }
  }
  return discovered;
}

async function syncFacebookPage(
  fbPageId: string,
  accessToken: string,
  windows: Array<{ since: number; until: number }>,
  dailyMap: Map<string, DailyAccumulator>,
): Promise<{
  pageName?: string;
  followers: number;
  videos: MetaVideoItem[];
  linkedIgAccount?: DiscoveredIgAccount;
  otherLinkedIgAccounts: DiscoveredIgAccount[];
  contentViewsByDate: Map<string, number>;
}> {
  const encodedId = encodeURIComponent(fbPageId);
  let pageName: string | undefined;
  let followers = 0;
  let effectiveToken = accessToken;
  let resolvedFromAccounts = false;

  // Step 1: Exchange User Access Token for Page Access Token via safe base /me/accounts fields
  // (never include instagram_business_account here so missing IG scopes cannot break Page sync).
  const accountsRes = await fetchMetaGraph(
    '/me/accounts?fields=id,name,access_token,followers_count,fan_count&limit=100',
    accessToken,
  ).catch(() => null);

  if (
    accountsRes &&
    accountsRes.ok &&
    isRecord(accountsRes.body) &&
    Array.isArray(accountsRes.body.data)
  ) {
    const matched = accountsRes.body.data
      .filter(isRecord)
      .find((entry) => readString(entry.id) === fbPageId);

    if (matched) {
      resolvedFromAccounts = true;
      pageName = readString(matched.name);
      followers = Math.max(
        0,
        Math.round(readNumber(matched.followers_count) ?? readNumber(matched.fan_count) ?? 0),
      );
      const pageToken = readString(matched.access_token);
      if (pageToken) {
        effectiveToken = pageToken;
      }
    }
  }

  // Step 2: Safe base direct Page fetch if /me/accounts didn't match (e.g., direct Page token)
  if (!resolvedFromAccounts) {
    const pageRes = await fetchMetaGraph(
      `/${encodedId}?fields=id,name,fan_count,followers_count`,
      effectiveToken,
    );
    if (!pageRes.ok) {
      throw classifyMetaError(pageRes, 'Página do Facebook');
    }

    const pageBody = isRecord(pageRes.body) ? pageRes.body : {};
    pageName = readString(pageBody.name);
    followers = Math.max(
      0,
      Math.round(readNumber(pageBody.followers_count) ?? readNumber(pageBody.fan_count) ?? 0),
    );
  }

  // Step 3: Run IG auto-discovery, videos/reels/posts fallbacks, and Page insights in parallel
  // (IG discovery is strictly non-fatal so missing instagram_basic never aborts Page sync).
  const [
    linkedIgAccount,
    videosResRaw,
    reelsRes,
    postsRes,
    ...insightResults
  ] = await Promise.all([
    discoverLinkedIgForPage(fbPageId, effectiveToken, pageName).catch(() => undefined),
    fetchMetaGraph(
      `/${encodedId}/videos?fields=id,title,description,created_time,views,length,permalink_url,likes.summary(true)&limit=50`,
      effectiveToken,
    ).catch(() => null),
    fetchMetaGraph(
      `/${encodedId}/video_reels?fields=id,description,created_time,views,permalink_url&limit=50`,
      effectiveToken,
    ).catch(() => null),
    fetchMetaGraph(
      `/${encodedId}/posts?fields=id,message,created_time,permalink_url,insights.metric(post_media_view,post_video_views,post_impressions)&limit=25`,
      effectiveToken,
    ).catch(() => null),
    ...windows.map((window) =>
      fetchFbInsightsForWindow(fbPageId, effectiveToken, window, dailyMap).catch((err) => {
        if (err instanceof MetaClientError && err.code === 'UNAUTHORIZED') {
          throw err;
        }
        return undefined;
      }),
    ),
  ]);
  void insightResults;

  // Safe fallback for /videos if likes.summary(true) or length is unsupported on this Page/token
  let videosRes = videosResRaw;
  if (!videosRes || !videosRes.ok) {
    videosRes = await fetchMetaGraph(
      `/${encodedId}/videos?fields=id,title,description,created_time,views,permalink_url&limit=50`,
      effectiveToken,
    ).catch(() => null);
  }

  const otherLinkedIgAccounts = linkedIgAccount
    ? []
    : await discoverOtherLinkedIgAccounts(accessToken, fbPageId).catch(() => []);

  const videoMap = new Map<string, MetaVideoItem>();
  const contentViewsByDate = new Map<string, number>();

  const recordContentDateViews = (createdTime: unknown, views: number) => {
    if (views <= 0) return;
    const dateKey = normalizeGraphDateKey(createdTime);
    if (!dateKey) return;
    contentViewsByDate.set(dateKey, (contentViewsByDate.get(dateKey) ?? 0) + views);
  };

  if (videosRes && videosRes.ok && isRecord(videosRes.body) && Array.isArray(videosRes.body.data)) {
    const rawVideos = videosRes.body.data.filter(isRecord);
    for (let i = 0; i < rawVideos.length; i++) {
      const item = rawVideos[i];
      const id = readString(item.id) ?? `fb-vid-${i + 1}`;
      const title = buildTitleFromCaption(
        readString(item.title) ?? readString(item.description),
        'Vídeo Facebook',
      );
      const publishedAt = readString(item.created_time) ?? new Date().toISOString();
      const views = Math.max(0, Math.round(readNumber(item.views) ?? 0));
      const likesObj = isRecord(item.likes) ? item.likes : undefined;
      const likesSummary = likesObj && isRecord(likesObj.summary) ? likesObj.summary : undefined;
      const likes = Math.max(0, Math.round(readNumber(likesSummary?.total_count) ?? 0));
      const rawPermalink = readString(item.permalink_url);
      const permalink = rawPermalink
        ? rawPermalink.startsWith('http')
          ? rawPermalink
          : `https://www.facebook.com${rawPermalink.startsWith('/') ? '' : '/'}${rawPermalink}`
        : undefined;

      recordContentDateViews(item.created_time, views);
      videoMap.set(id, {
        id,
        platform: 'facebook',
        title,
        publishedAt,
        views,
        likes,
        permalink,
      });
    }
  }

  if (reelsRes && reelsRes.ok && isRecord(reelsRes.body) && Array.isArray(reelsRes.body.data)) {
    const rawReels = reelsRes.body.data.filter(isRecord);
    for (let i = 0; i < rawReels.length; i++) {
      const item = rawReels[i];
      const id = readString(item.id) ?? `fb-reel-${i + 1}`;
      const views = Math.max(0, Math.round(readNumber(item.views) ?? 0));
      const existing = videoMap.get(id);
      if (existing) {
        if (views > existing.views) {
          recordContentDateViews(item.created_time, views - existing.views);
          existing.views = views;
        }
        continue;
      }

      const title = buildTitleFromCaption(readString(item.description), 'Reel Facebook');
      const publishedAt = readString(item.created_time) ?? new Date().toISOString();
      const rawPermalink = readString(item.permalink_url);
      const permalink = rawPermalink
        ? rawPermalink.startsWith('http')
          ? rawPermalink
          : `https://www.facebook.com${rawPermalink.startsWith('/') ? '' : '/'}${rawPermalink}`
        : undefined;

      recordContentDateViews(item.created_time, views);
      videoMap.set(id, {
        id,
        platform: 'facebook',
        title,
        publishedAt,
        views,
        likes: 0,
        permalink,
      });
    }
  }

  if (postsRes && postsRes.ok && isRecord(postsRes.body) && Array.isArray(postsRes.body.data)) {
    const rawPosts = postsRes.body.data.filter(isRecord);
    for (const post of rawPosts) {
      const postViews = extractPostInsightViews(post);
      if (postViews > 0) {
        const postId = readString(post.id);
        // Avoid double-counting a video/reel already counted above
        const alreadyInVideos =
          postId &&
          (videoMap.has(postId) ||
            (postId.includes('_') && videoMap.has(postId.split('_')[1] ?? '')));
        if (!alreadyInVideos) {
          recordContentDateViews(post.created_time, postViews);
        }
      }
    }
  }

  const videos = Array.from(videoMap.values())
    .sort((a, b) => b.views - a.views || b.likes - a.likes)
    .slice(0, META_MAX_VIDEO_INSIGHTS);

  return {
    pageName,
    followers,
    videos,
    linkedIgAccount,
    otherLinkedIgAccounts,
    contentViewsByDate,
  };
}

/**
 * Fetches Instagram Business + Facebook Page daily views, reach, follower counts,
 * permission diagnostics, auto-discovered Instagram Business accounts,
 * and recent top Reels/videos via Meta Graph API v21.0+.
 * Never logs or echoes accessToken in errors or return values.
 */
export async function fetchMetaSummary({
  accessToken,
  igDirectToken,
  igAccountId,
  fbPageId,
  lookbackDays = META_DEFAULT_LOOKBACK_DAYS,
}: FetchMetaSummaryParams): Promise<MetaSummaryResult> {
  const rawMainToken = accessToken?.trim() || '';
  const explicitIgToken = igDirectToken?.trim() || '';
  // Support callers passing an IG token inside accessToken OR in dedicated igDirectToken
  const cleanIgDirectToken = explicitIgToken || (isDirectInstagramToken(rawMainToken) ? rawMainToken : '');
  const cleanToken = isDirectInstagramToken(rawMainToken) ? '' : rawMainToken;
  const cleanIgId = igAccountId?.trim() || undefined;
  const cleanFbId = fbPageId?.trim() || undefined;

  if (!cleanToken && !cleanIgDirectToken) {
    throw new MetaClientError(
      'Token META_ACCESS_TOKEN ou Token do Instagram vazio ou inválido.',
      'UNAUTHORIZED',
      401,
    );
  }

  const windows = buildDateWindows(lookbackDays);
  const dailyMap = new Map<string, DailyAccumulator>();

  // Instagram-only mode with IG... token (no Facebook token configured at all)
  if (cleanIgDirectToken && isDirectInstagramToken(cleanIgDirectToken) && !cleanToken) {
    const directIg = await syncDirectInstagramLogin(cleanIgDirectToken, windows, dailyMap);
    const dailyPoints: MetaDailyPoint[] = Array.from(dailyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, acc]) => {
        const igViews =
          acc.instagramViews > 0
            ? acc.instagramViews
            : acc.hasExplicitIgViews
              ? 0
              : acc.instagramReach;
        return {
          date,
          label: formatShortDayMonth(date),
          instagramViews: igViews,
          facebookViews: 0,
          totalViews: igViews,
          instagramReach: acc.instagramReach,
          facebookReach: 0,
          bioClicks: acc.bioClicks,
        };
      });

    const topVideos = directIg.videos
      .sort((a, b) => b.views - a.views || b.likes - a.likes)
      .slice(0, 12);

    const seriesIgViews = dailyPoints.reduce((sum, p) => sum + p.instagramViews, 0);
    const cutoff30dKey = toLocalDateKey(new Date(Date.now() - 30 * 86_400_000));
    const series30d = dailyPoints
      .filter((p) => p.date >= cutoff30dKey)
      .reduce((sum, p) => sum + p.totalViews, 0);
    const instagramViews = Math.max(seriesIgViews, directIg.totalAccountViews);
    const views30d = Math.max(series30d, directIg.totalAccountViews);

    return {
      instagramUsername: directIg.username,
      facebookPageName: undefined,
      instagramFollowers: directIg.followers,
      facebookFollowers: 0,
      totalViews: instagramViews,
      views30d: views30d > 0 ? views30d : instagramViews,
      instagramViews,
      facebookViews: 0,
      dailyPoints,
      topVideos,
      syncedAt: new Date().toISOString(),
      missingPermissions: [],
      warning: undefined,
      igLinked: true,
      discoveredIgAccountId: directIg.igUserId,
    };
  }

  if (!cleanIgDirectToken && !cleanIgId && !cleanFbId) {
    throw new MetaClientError(
      'Informe um Token do Instagram (Login do Instagram), ou o ID da conta Instagram Business / Página do Facebook.',
      'INVALID_CONFIG',
      400,
    );
  }

  let instagramUsername: string | undefined;
  let facebookPageName: string | undefined;
  let instagramFollowers = 0;
  let facebookFollowers = 0;
  const collectedVideos: MetaVideoItem[] = [];
  let discoveredIgAccount: DiscoveredIgAccount | undefined;
  let otherLinkedIgAccounts: DiscoveredIgAccount[] = [];
  let fbContentViewsByDate = new Map<string, number>();
  let directIgTotalAccountViews = 0;
  let directIgUserId: string | undefined;

  const tasks: Array<Promise<void>> = [];
  let firstError: MetaClientError | null = null;
  let succeededSources = 0;

  // Query /me/permissions in parallel (non-fatal)
  const permissionsPromise = inspectTokenPermissions(cleanToken || cleanIgDirectToken);

  // Run independent Instagram token sync (either IG... via graph.instagram.com OR Unified Login SUAT EAA... via graph.facebook.com)
  if (cleanIgDirectToken) {
    if (isDirectInstagramToken(cleanIgDirectToken)) {
      tasks.push(
        syncDirectInstagramLogin(cleanIgDirectToken, windows, dailyMap)
          .then((ig) => {
            instagramUsername = ig.username;
            instagramFollowers = ig.followers;
            directIgUserId = ig.igUserId;
            directIgTotalAccountViews = ig.totalAccountViews;
            collectedVideos.push(...ig.videos);
            succeededSources += 1;
          })
          .catch((err) => {
            const mapped =
              err instanceof MetaClientError
                ? err
                : new MetaClientError(
                    'Falha inesperada ao sincronizar Instagram (Login Direto).',
                    'NETWORK',
                  );
            if (!firstError || mapped.code === 'UNAUTHORIZED') {
              firstError = mapped;
            }
          }),
      );
    } else if (cleanIgId) {
      tasks.push(
        syncInstagramAccount(cleanIgId, cleanIgDirectToken, windows, dailyMap)
          .then((ig) => {
            instagramUsername = ig.username;
            instagramFollowers = ig.followers;
            directIgUserId = cleanIgId;
            directIgTotalAccountViews = ig.totalAccountViews;
            collectedVideos.push(...ig.videos);
            succeededSources += 1;
          })
          .catch((err) => {
            const mapped =
              err instanceof MetaClientError
                ? err
                : new MetaClientError(
                    'Falha inesperada ao sincronizar Instagram (SUAT).',
                    'NETWORK',
                  );
            if (!firstError || mapped.code === 'UNAUTHORIZED') {
              firstError = mapped;
            }
          }),
      );
    }
  } else if (cleanIgId && cleanToken) {
    tasks.push(
      syncInstagramAccount(cleanIgId, cleanToken, windows, dailyMap)
        .then((ig) => {
          instagramUsername = ig.username;
          instagramFollowers = ig.followers;
          directIgTotalAccountViews = ig.totalAccountViews;
          collectedVideos.push(...ig.videos);
          succeededSources += 1;
        })
        .catch((err) => {
          const mapped =
            err instanceof MetaClientError
              ? err
              : new MetaClientError(
                  'Falha inesperada ao sincronizar conta Instagram Business.',
                  'NETWORK',
                );
          if (!firstError || mapped.code === 'UNAUTHORIZED') {
            firstError = mapped;
          }
        }),
    );
  }

  if (cleanFbId) {
    tasks.push(
      syncFacebookPage(cleanFbId, cleanToken, windows, dailyMap)
        .then((fb) => {
          facebookPageName = fb.pageName;
          facebookFollowers = fb.followers;
          collectedVideos.push(...fb.videos);
          discoveredIgAccount = fb.linkedIgAccount;
          otherLinkedIgAccounts = fb.otherLinkedIgAccounts;
          fbContentViewsByDate = fb.contentViewsByDate;
          succeededSources += 1;
        })
        .catch((err) => {
          const mapped =
            err instanceof MetaClientError
              ? err
              : new MetaClientError(
                  'Falha inesperada ao sincronizar Página do Facebook.',
                  'NETWORK',
                );
          if (!firstError || mapped.code === 'UNAUTHORIZED') {
            firstError = mapped;
          }
        }),
    );
  }

  const [permissionsInfo] = await Promise.all([permissionsPromise, Promise.all(tasks)]);

  if (succeededSources === 0 && firstError) {
    throw firstError;
  }

  // Only fall back to FB-linked IG discovery if no direct IG Login token was configured
  if (!cleanIgDirectToken && !cleanIgId && discoveredIgAccount) {
    try {
      const ig = await syncInstagramAccount(
        discoveredIgAccount.id,
        cleanToken,
        windows,
        dailyMap,
      );
      instagramUsername = ig.username ?? discoveredIgAccount.username;
      instagramFollowers =
        ig.followers > 0 ? ig.followers : discoveredIgAccount.followers;
      collectedVideos.push(...ig.videos);
    } catch {
      // Keep discovered IG profile metadata even if instagram_manage_insights is missing
      instagramUsername = instagramUsername ?? discoveredIgAccount.username;
      instagramFollowers =
        instagramFollowers > 0 ? instagramFollowers : discoveredIgAccount.followers;
    }
  } else if (!cleanIgDirectToken && !cleanIgId && !discoveredIgAccount && otherLinkedIgAccounts.length === 0) {
    // Check /me/accounts fallback if direct page fetch was used
    otherLinkedIgAccounts = await discoverOtherLinkedIgAccounts(cleanToken, cleanFbId);
  }

  // If Page-level Facebook insights returned 0 views (or left dates at 0), merge real
  // aggregated views from /videos, /video_reels, and /posts insights into dailyMap.
  const totalPageInsightFbViews = Array.from(dailyMap.values()).reduce(
    (sum, acc) => sum + acc.facebookViews,
    0,
  );
  if (fbContentViewsByDate.size > 0) {
    for (const [dateKey, contentViews] of fbContentViewsByDate.entries()) {
      const acc = getOrCreateDaily(dailyMap, dateKey);
      if (totalPageInsightFbViews === 0 || acc.facebookViews === 0) {
        acc.facebookViews = Math.max(acc.facebookViews, contentViews);
        if (contentViews > 0) {
          acc.hasExplicitFbViews = true;
        }
      }
    }
  }

  const dailyPoints: MetaDailyPoint[] = Array.from(dailyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, acc]) => {
      // Fallback IG views to IG reach only if neither views nor impressions were returned
      const igViews =
        acc.instagramViews > 0
          ? acc.instagramViews
          : acc.hasExplicitIgViews
            ? 0
            : acc.instagramReach;
      // Fallback FB views to unique page reach only if explicit views & video/post views are 0
      const fbViews =
        acc.facebookViews > 0
          ? acc.facebookViews
          : acc.hasExplicitFbViews
            ? 0
            : acc.facebookReach;
      return {
        date,
        label: formatShortDayMonth(date),
        instagramViews: igViews,
        facebookViews: fbViews,
        totalViews: igViews + fbViews,
        instagramReach: acc.instagramReach,
        facebookReach: acc.facebookReach,
        bioClicks: acc.bioClicks,
      };
    });

  const topVideos = collectedVideos
    .sort((a, b) => b.views - a.views || b.likes - a.likes)
    .slice(0, 12);

  const seriesIgViews = dailyPoints.reduce((sum, p) => sum + p.instagramViews, 0);
  const instagramViews = Math.max(seriesIgViews, directIgTotalAccountViews);
  const facebookViews = dailyPoints.reduce((sum, p) => sum + p.facebookViews, 0);
  const totalViews = instagramViews + facebookViews;

  const cutoff30dKey = toLocalDateKey(new Date(Date.now() - 30 * 86_400_000));
  const series30d = dailyPoints
    .filter((p) => p.date >= cutoff30dKey)
    .reduce((sum, p) => sum + p.totalViews, 0);
  const views30d = Math.max(series30d, directIgTotalAccountViews + dailyPoints.filter((p) => p.date >= cutoff30dKey).reduce((sum, p) => sum + p.facebookViews, 0));

  // Build clear, non-breaking Portuguese diagnostics for missing permissions or unlinked Instagram
  const missingPermissions = cleanIgDirectToken
    ? permissionsInfo.missing.filter((p) => p !== 'instagram_basic' && p !== 'instagram_manage_insights')
    : permissionsInfo.missing;
  const igLinked = Boolean(cleanIgDirectToken || cleanIgId || discoveredIgAccount || instagramUsername);
  const warningParts: string[] = [];

  const missingFbInsightPerms = missingPermissions.filter(
    (p) => p === 'read_insights' || p === 'pages_read_engagement',
  );
  const missingIgPerms = missingPermissions.filter(
    (p) => p === 'instagram_basic' || p === 'instagram_manage_insights',
  );

  if (cleanFbId && facebookViews === 0) {
    const pageDisplay = facebookPageName ?? `Página ${cleanFbId}`;
    const followersDisplay =
      facebookFollowers > 0
        ? ` (${facebookFollowers.toLocaleString('pt-BR')} seguidores)`
        : '';

    if (missingFbInsightPerms.length > 0) {
      warningParts.push(
        `Página ${pageDisplay} conectada${followersDisplay}, mas o token atual não tem ${missingFbInsightPerms.join(' / ')} para ler visualizações.`,
      );
    } else if (!permissionsInfo.checked) {
      warningParts.push(
        `Página ${pageDisplay} conectada${followersDisplay}, mas a Meta retornou 0 visualizações. Verifique se o token possui read_insights e pages_read_engagement.`,
      );
    }
  }

  if (cleanFbId && !igLinked) {
    if (otherLinkedIgAccounts.length > 0) {
      const sample = otherLinkedIgAccounts[0];
      const igHandle = sample.username ?? sample.id;
      const otherPage = sample.pageName ?? sample.pageId ?? 'outra Página';
      warningParts.push(
        `Instagram ainda não está vinculado à página atual (encontramos ${igHandle} vinculado a "${otherPage}").`,
      );
    } else if (missingIgPerms.length > 0) {
      warningParts.push(
        `Instagram não sincronizado: vincule sua conta Instagram Business à Página do Facebook e conceda ${missingIgPerms.join(' / ')}.`,
      );
    } else {
      warningParts.push(
        'Instagram ainda não está vinculado a esta Página do Facebook no Meta Business Suite.',
      );
    }
  } else if (igLinked && instagramViews === 0 && missingIgPerms.length > 0) {
    warningParts.push(
      `Instagram conectado, mas o token não possui ${missingIgPerms.join(' / ')} para ler visualizações de Reels.`,
    );
  }

  const warning = warningParts.length > 0 ? warningParts.join(' ') : undefined;

  return {
    instagramUsername,
    facebookPageName,
    instagramFollowers,
    facebookFollowers,
    totalViews,
    views30d: views30d > 0 ? views30d : totalViews,
    instagramViews,
    facebookViews,
    dailyPoints,
    topVideos,
    syncedAt: new Date().toISOString(),
    missingPermissions,
    warning,
    igLinked,
    discoveredIgAccountId: directIgUserId ?? discoveredIgAccount?.id,
  };
}
