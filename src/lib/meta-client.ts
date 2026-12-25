import {
  deletePersistedSecret,
  getRuntimeEnvVar,
  readPersistedSecret,
  writePersistedSecret,
} from '@/lib/kv-storage';
import type { MetaConfigSource, MetaDailyPoint, MetaVideoItem } from '@/lib/types';

const META_GRAPH_BASE_URL = 'https://graph.facebook.com/v21.0';
const META_KV_SECRET_KEY = 'secrets:meta';
const META_TIMEOUT_MS = 8_000;
const META_INSIGHT_WINDOW_DAYS = 30;
const META_DEFAULT_LOOKBACK_DAYS = 90;
const META_MAX_LOOKBACK_DAYS = 365;
const META_MAX_VIDEO_INSIGHTS = 10;

interface RuntimeMetaStore {
  accessToken?: string;
  igAccountId?: string;
  fbPageId?: string;
}

declare global {
  var __jvrgMetaRuntimeStore: RuntimeMetaStore | undefined;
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
  igAccountId?: string;
  fbPageId?: string;
}): void {
  const store = getRuntimeMetaStore();
  if (typeof input.accessToken === 'string') {
    const trimmed = input.accessToken.trim();
    store.accessToken = trimmed.length > 0 ? trimmed : undefined;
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
  store.igAccountId = undefined;
  store.fbPageId = undefined;
}

export interface EffectiveMetaCredentials {
  accessToken?: string;
  igAccountId?: string;
  fbPageId?: string;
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
  igAccountId?: string;
  fbPageId?: string;
}): Promise<void> {
  const existing = (await readPersistedSecret<RuntimeMetaStore>(META_KV_SECRET_KEY)) ?? {};
  const next: RuntimeMetaStore = { ...existing };

  if (typeof input.accessToken === 'string' && input.accessToken.trim().length > 0) {
    next.accessToken = input.accessToken.trim();
  }
  if (typeof input.igAccountId === 'string') {
    const trimmed = input.igAccountId.trim();
    next.igAccountId = trimmed.length > 0 ? trimmed : undefined;
  }
  if (typeof input.fbPageId === 'string') {
    const trimmed = input.fbPageId.trim();
    next.fbPageId = trimmed.length > 0 ? trimmed : undefined;
  }

  setRuntimeMetaCredentials(next);
  await writePersistedSecret(META_KV_SECRET_KEY, next);
}

export async function clearPersistedMetaCredentials(): Promise<void> {
  clearRuntimeMetaCredentials();
  await deletePersistedSecret(META_KV_SECRET_KEY);
}

export async function resolveMetaCredentialsAsync(override?: {
  accessToken?: string;
  igAccountId?: string;
  fbPageId?: string;
}): Promise<EffectiveMetaCredentials> {
  const store = getRuntimeMetaStore();
  const persisted = (await readPersistedSecret<RuntimeMetaStore>(META_KV_SECRET_KEY)) ?? {};
  const [envToken, envIgId, envFbId] = await Promise.all([
    getRuntimeEnvVar('META_ACCESS_TOKEN'),
    getRuntimeEnvVar('META_IG_ACCOUNT_ID'),
    getRuntimeEnvVar('META_FB_PAGE_ID'),
  ]);

  const overrideToken = override?.accessToken?.trim() || undefined;
  const overrideIgId = override?.igAccountId?.trim() || undefined;
  const overrideFbId = override?.fbPageId?.trim() || undefined;

  const igAccountId = overrideIgId ?? persisted.igAccountId ?? store.igAccountId ?? envIgId;
  const fbPageId = overrideFbId ?? persisted.fbPageId ?? store.fbPageId ?? envFbId;

  if (overrideToken) {
    return { accessToken: overrideToken, igAccountId, fbPageId, source: 'runtime', configured: true };
  }
  if (persisted.accessToken) {
    setRuntimeMetaCredentials({ accessToken: persisted.accessToken, igAccountId, fbPageId });
    return { accessToken: persisted.accessToken, igAccountId, fbPageId, source: 'runtime', configured: true };
  }
  if (store.accessToken) {
    return { accessToken: store.accessToken, igAccountId, fbPageId, source: 'runtime', configured: true };
  }
  if (envToken) {
    return { accessToken: envToken, igAccountId, fbPageId, source: 'env', configured: true };
  }

  return { accessToken: undefined, igAccountId, fbPageId, source: 'none', configured: false };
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
  accessToken: string;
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
): Promise<GraphFetchResult> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), META_TIMEOUT_MS);

  const normalizedPath = pathAndQuery.startsWith('/') ? pathAndQuery : `/${pathAndQuery}`;
  const url = `${META_GRAPH_BASE_URL}${normalizedPath}`;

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
  bioClicks: number;
  hasExplicitIgViews: boolean;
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
      bioClicks: 0,
      hasExplicitIgViews: false,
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

      if (metricName === 'page_video_views') {
        acc.facebookViews = Math.max(acc.facebookViews, val);
      } else if (metricName === 'page_impressions' || metricName === 'page_impressions_unique') {
        acc.facebookReach = Math.max(acc.facebookReach, val);
      }
    }
  }
}

async function fetchIgInsightsForWindow(
  igAccountId: string,
  accessToken: string,
  window: { since: number; until: number },
  dailyMap: Map<string, DailyAccumulator>,
): Promise<void> {
  const encodedId = encodeURIComponent(igAccountId);
  const baseQuery = `period=day&since=${window.since}&until=${window.until}`;

  // Try modern v21.0 metrics first; if rejected due to metric deprecation/availability, probe individually
  const combinedRes = await fetchMetaGraph(
    `/${encodedId}/insights?metric=views,reach,profile_views&metric_type=time_series&${baseQuery}`,
    accessToken,
  );
  if (combinedRes.ok) {
    applyIgInsightData(combinedRes.body, dailyMap);
    return;
  }
  if (combinedRes.status === 401 || combinedRes.graphErrorCode === 190) {
    throw classifyMetaError(combinedRes, 'Instagram Insights');
  }

  const individualMetrics = [
    'views&metric_type=time_series',
    'reach&metric_type=time_series',
    'profile_views&metric_type=time_series',
    'impressions',
  ];

  const results = await Promise.allSettled(
    individualMetrics.map((metricParam) =>
      fetchMetaGraph(`/${encodedId}/insights?metric=${metricParam}&${baseQuery}`, accessToken),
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

  const combinedRes = await fetchMetaGraph(
    `/${encodedId}/insights?metric=page_video_views,page_impressions&${baseQuery}`,
    accessToken,
  );
  if (combinedRes.ok) {
    applyFbInsightData(combinedRes.body, dailyMap);
    return;
  }
  if (combinedRes.status === 401 || combinedRes.graphErrorCode === 190) {
    throw classifyMetaError(combinedRes, 'Facebook Page Insights');
  }

  const fallbackMetrics = ['page_video_views', 'page_impressions'];
  const results = await Promise.allSettled(
    fallbackMetrics.map((metric) =>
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
): Promise<number> {
  const encodedId = encodeURIComponent(mediaId);
  const candidates = ['views', 'plays', 'impressions,reach'];

  for (const metric of candidates) {
    try {
      const res = await fetchMetaGraph(
        `/${encodedId}/insights?metric=${metric}`,
        accessToken,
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

async function syncInstagramAccount(
  igAccountId: string,
  accessToken: string,
  windows: Array<{ since: number; until: number }>,
  dailyMap: Map<string, DailyAccumulator>,
): Promise<{
  username?: string;
  followers: number;
  videos: MetaVideoItem[];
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

  // Fetch daily insights windows + recent media in parallel
  const [mediaRes, ...insightResults] = await Promise.all([
    fetchMetaGraph(
      `/${encodedId}/media?fields=id,caption,timestamp,like_count,permalink,media_type,media_product_type&limit=15`,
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

      videos.push({
        id,
        platform: 'instagram',
        title: buildTitleFromCaption(caption, 'Instagram Reel'),
        publishedAt,
        views: viewCounts[i] ?? 0,
        likes,
        permalink,
      });
    }
  }

  return { username, followers, videos };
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
}> {
  const encodedId = encodeURIComponent(fbPageId);
  let pageName: string | undefined;
  let followers = 0;
  let effectiveToken = accessToken;
  let resolvedFromAccounts = false;

  // Exchange User Access Token for Page Access Token via /me/accounts when available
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

  if (!resolvedFromAccounts) {
    const pageRes = await fetchMetaGraph(
      `/${encodedId}?fields=name,followers_count,fan_count`,
      accessToken,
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

  const [videosRes, ...insightResults] = await Promise.all([
    fetchMetaGraph(
      `/${encodedId}/videos?fields=id,title,description,created_time,views,permalink_url,likes.summary(true)&limit=10`,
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

  const videos: MetaVideoItem[] = [];
  if (videosRes && videosRes.ok && isRecord(videosRes.body) && Array.isArray(videosRes.body.data)) {
    const rawVideos = videosRes.body.data.filter(isRecord).slice(0, META_MAX_VIDEO_INSIGHTS);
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

      videos.push({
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

  return { pageName, followers, videos };
}

/**
 * Fetches Instagram Business + Facebook Page daily views, reach, follower counts,
 * and recent top Reels/videos via Meta Graph API v21.0.
 * Never logs or echoes accessToken in errors or return values.
 */
export async function fetchMetaSummary({
  accessToken,
  igAccountId,
  fbPageId,
  lookbackDays = META_DEFAULT_LOOKBACK_DAYS,
}: FetchMetaSummaryParams): Promise<MetaSummaryResult> {
  const cleanToken = accessToken.trim();
  const cleanIgId = igAccountId?.trim() || undefined;
  const cleanFbId = fbPageId?.trim() || undefined;

  if (!cleanToken) {
    throw new MetaClientError(
      'Token META_ACCESS_TOKEN vazio ou inválido.',
      'UNAUTHORIZED',
      401,
    );
  }

  if (!cleanIgId && !cleanFbId) {
    throw new MetaClientError(
      'Informe pelo menos o ID da conta Instagram Business (META_IG_ACCOUNT_ID) ou da Página do Facebook (META_FB_PAGE_ID).',
      'INVALID_CONFIG',
      400,
    );
  }

  const windows = buildDateWindows(lookbackDays);
  const dailyMap = new Map<string, DailyAccumulator>();

  let instagramUsername: string | undefined;
  let facebookPageName: string | undefined;
  let instagramFollowers = 0;
  let facebookFollowers = 0;
  const collectedVideos: MetaVideoItem[] = [];

  const tasks: Array<Promise<void>> = [];
  let firstError: MetaClientError | null = null;
  let succeededSources = 0;

  if (cleanIgId) {
    tasks.push(
      syncInstagramAccount(cleanIgId, cleanToken, windows, dailyMap)
        .then((ig) => {
          instagramUsername = ig.username;
          instagramFollowers = ig.followers;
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

  await Promise.all(tasks);

  if (succeededSources === 0 && firstError) {
    throw firstError;
  }

  const dailyPoints: MetaDailyPoint[] = Array.from(dailyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, acc]) => {
      // Fallback IG views to IG reach only if neither views nor impressions were returned
      const igViews =
        acc.instagramViews > 0 ? acc.instagramViews : acc.hasExplicitIgViews ? 0 : acc.instagramReach;
      const fbViews = acc.facebookViews;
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

  const instagramViews = dailyPoints.reduce((sum, p) => sum + p.instagramViews, 0);
  const facebookViews = dailyPoints.reduce((sum, p) => sum + p.facebookViews, 0);
  const totalViews = dailyPoints.reduce((sum, p) => sum + p.totalViews, 0);

  const cutoff30dKey = toLocalDateKey(new Date(Date.now() - 30 * 86_400_000));
  const views30d = dailyPoints
    .filter((p) => p.date >= cutoff30dKey)
    .reduce((sum, p) => sum + p.totalViews, 0);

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
  };
}
