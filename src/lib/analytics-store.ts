import { promises as fs } from 'fs';
import path from 'path';
import { getCloudflareKvBinding } from '@/lib/kv-storage';
import type {
  AnalyticsSnapshot,
  MetaConfigStatus,
  MetaDailyPoint,
  MetaVideoItem,
  RegionTrafficPoint,
  TimeframeKey,
  TrafficEventKind,
  TrafficEventRecord,
  TrafficSourceName,
  TrafficSourcePoint,
  WhopDailySalesPoint,
  WhopOrder,
  WorkspaceData,
} from '@/lib/types';

const DATA_DIR_NAME = 'data';
const ANALYTICS_FILE_NAME = 'analytics.json';
const KV_ANALYTICS_KEY = 'analytics:v1';
const MAX_TRAFFIC_EVENTS_PER_BRAND = 25_000;
const MAX_STORED_DAYS = 400;

let analyticsQueue: Promise<void> = Promise.resolve();

export interface CountryGeoInfo {
  countryCode: string;
  countryName: string;
  regionLabel: string;
  lat: number;
  lng: number;
}

export const COUNTRY_GEO_CATALOG: Record<string, CountryGeoInfo> = {
  BR: { countryCode: 'BR', countryName: 'Brasil', regionLabel: 'América do Sul', lat: -14.235, lng: -51.9253 },
  US: { countryCode: 'US', countryName: 'Estados Unidos', regionLabel: 'América do Norte', lat: 37.0902, lng: -95.7129 },
  PT: { countryCode: 'PT', countryName: 'Portugal', regionLabel: 'Europa', lat: 39.3999, lng: -8.2245 },
  MX: { countryCode: 'MX', countryName: 'México', regionLabel: 'América do Norte', lat: 23.6345, lng: -102.5528 },
  GB: { countryCode: 'GB', countryName: 'Reino Unido', regionLabel: 'Europa', lat: 55.3781, lng: -3.436 },
  CA: { countryCode: 'CA', countryName: 'Canadá', regionLabel: 'América do Norte', lat: 56.1304, lng: -106.3468 },
  AR: { countryCode: 'AR', countryName: 'Argentina', regionLabel: 'América do Sul', lat: -38.4161, lng: -63.6167 },
  ES: { countryCode: 'ES', countryName: 'Espanha', regionLabel: 'Europa', lat: 40.4637, lng: -3.7492 },
  AU: { countryCode: 'AU', countryName: 'Austrália', regionLabel: 'Oceania', lat: -25.2744, lng: 133.7751 },
  DE: { countryCode: 'DE', countryName: 'Alemanha', regionLabel: 'Europa', lat: 51.1657, lng: 10.4515 },
  FR: { countryCode: 'FR', countryName: 'França', regionLabel: 'Europa', lat: 46.2276, lng: 2.2137 },
  IT: { countryCode: 'IT', countryName: 'Itália', regionLabel: 'Europa', lat: 41.8719, lng: 12.5674 },
  CL: { countryCode: 'CL', countryName: 'Chile', regionLabel: 'América do Sul', lat: -35.6751, lng: -71.543 },
  CO: { countryCode: 'CO', countryName: 'Colômbia', regionLabel: 'América do Sul', lat: 4.5709, lng: -74.2973 },
  PE: { countryCode: 'PE', countryName: 'Peru', regionLabel: 'América do Sul', lat: -9.19, lng: -75.0152 },
  UY: { countryCode: 'UY', countryName: 'Uruguai', regionLabel: 'América do Sul', lat: -32.5228, lng: -55.7658 },
  JP: { countryCode: 'JP', countryName: 'Japão', regionLabel: 'Ásia', lat: 36.2048, lng: 138.2529 },
  NL: { countryCode: 'NL', countryName: 'Países Baixos', regionLabel: 'Europa', lat: 52.1326, lng: 5.2913 },
  CH: { countryCode: 'CH', countryName: 'Suíça', regionLabel: 'Europa', lat: 46.8182, lng: 8.2275 },
  IE: { countryCode: 'IE', countryName: 'Irlanda', regionLabel: 'Europa', lat: 53.1424, lng: -7.6921 },
  NZ: { countryCode: 'NZ', countryName: 'Nova Zelândia', regionLabel: 'Oceania', lat: -40.9006, lng: 174.886 },
  ZA: { countryCode: 'ZA', countryName: 'África do Sul', regionLabel: 'África', lat: -30.5595, lng: 22.9375 },
};

export function resolveCountryGeo(
  countryCode?: string,
  fallbackCountryName?: string,
): CountryGeoInfo {
  const normalized = (countryCode ?? '').trim().toUpperCase().slice(0, 2);
  if (normalized && COUNTRY_GEO_CATALOG[normalized]) {
    return COUNTRY_GEO_CATALOG[normalized];
  }
  return {
    countryCode: normalized || 'UN',
    countryName: fallbackCountryName?.trim() || (normalized ? normalized : 'Internacional'),
    regionLabel: 'Global',
    lat: 18.0,
    lng: -32.0,
  };
}

export function inferTrafficSource(
  referrer?: string,
  explicitSource?: string,
): TrafficSourceName {
  if (
    explicitSource === 'Instagram' ||
    explicitSource === 'Facebook' ||
    explicitSource === 'Direto' ||
    explicitSource === 'Outros'
  ) {
    return explicitSource;
  }

  const normalizedExplicit = (explicitSource ?? '').trim().toLowerCase();
  if (normalizedExplicit.includes('insta') || normalizedExplicit === 'ig') {
    return 'Instagram';
  }
  if (normalizedExplicit.includes('face') || normalizedExplicit === 'fb') {
    return 'Facebook';
  }
  if (normalizedExplicit === 'direct' || normalizedExplicit === 'direto') {
    return 'Direto';
  }

  const ref = (referrer ?? '').trim().toLowerCase();
  if (!ref) {
    return 'Direto';
  }
  if (ref.includes('instagram.com') || ref.includes('instagr.am') || ref.includes('ig.me')) {
    return 'Instagram';
  }
  if (ref.includes('facebook.com') || ref.includes('fb.com') || ref.includes('fb.me')) {
    return 'Facebook';
  }
  return 'Outros';
}

export interface BrandMetaAnalyticsRecord {
  status: MetaConfigStatus;
  instagramFollowers: number;
  facebookFollowers: number;
  dailyPoints: MetaDailyPoint[];
  topVideos: MetaVideoItem[];
  updatedAt?: string;
}

export interface BrandWhopAnalyticsRecord {
  webhookSynced: boolean;
  lastWebhookAt?: string;
  dailySales: WhopDailySalesPoint[];
  orders: WhopOrder[];
  updatedAt?: string;
}

export interface BrandTrafficAnalyticsRecord {
  events: TrafficEventRecord[];
}

export interface BrandAnalyticsRecord {
  meta: BrandMetaAnalyticsRecord;
  whop: BrandWhopAnalyticsRecord;
  traffic: BrandTrafficAnalyticsRecord;
}

export interface AnalyticsStoreData {
  version: 1;
  brands: Record<string, BrandAnalyticsRecord>;
  updatedAt: string;
}

export interface RecordTrafficEventInput {
  brandId: string;
  timestamp?: string;
  countryCode?: string;
  countryName?: string;
  city?: string;
  source?: TrafficSourceName | string;
  event?: TrafficEventKind;
  path?: string;
  referrer?: string;
  visitorId?: string;
  revenue?: number;
}

export interface SaveMetaSyncInput {
  status: MetaConfigStatus;
  instagramFollowers?: number;
  facebookFollowers?: number;
  dailyPoints: MetaDailyPoint[];
  topVideos?: MetaVideoItem[];
}

export interface SaveWhopAnalyticsInput {
  dailySales?: WhopDailySalesPoint[];
  orders?: WhopOrder[];
  webhookSynced?: boolean;
}

function createEmptyBrandAnalytics(): BrandAnalyticsRecord {
  return {
    meta: {
      status: { connected: false, source: 'none' },
      instagramFollowers: 0,
      facebookFollowers: 0,
      dailyPoints: [],
      topVideos: [],
    },
    whop: {
      webhookSynced: false,
      dailySales: [],
      orders: [],
    },
    traffic: {
      events: [],
    },
  };
}

function createEmptyStore(): AnalyticsStoreData {
  return {
    version: 1,
    brands: {},
    updatedAt: new Date().toISOString(),
  };
}

export function getAnalyticsDirPath(): string {
  return path.join(process.cwd(), DATA_DIR_NAME);
}

export function getAnalyticsFilePath(): string {
  return path.join(getAnalyticsDirPath(), ANALYTICS_FILE_NAME);
}

function isValidAnalyticsStore(candidate: unknown): candidate is AnalyticsStoreData {
  if (!candidate || typeof candidate !== 'object') {
    return false;
  }
  const record = candidate as Record<string, unknown>;
  if (record.version !== 1) {
    return false;
  }
  if (!record.brands || typeof record.brands !== 'object' || Array.isArray(record.brands)) {
    return false;
  }
  return true;
}

function normalizeBrandRecord(candidate?: Partial<BrandAnalyticsRecord>): BrandAnalyticsRecord {
  const empty = createEmptyBrandAnalytics();
  return {
    meta: {
      status: candidate?.meta?.status ?? empty.meta.status,
      instagramFollowers: Number.isFinite(candidate?.meta?.instagramFollowers)
        ? Number(candidate?.meta?.instagramFollowers)
        : 0,
      facebookFollowers: Number.isFinite(candidate?.meta?.facebookFollowers)
        ? Number(candidate?.meta?.facebookFollowers)
        : 0,
      dailyPoints: Array.isArray(candidate?.meta?.dailyPoints) ? candidate.meta.dailyPoints : [],
      topVideos: Array.isArray(candidate?.meta?.topVideos) ? candidate.meta.topVideos : [],
      updatedAt: candidate?.meta?.updatedAt,
    },
    whop: {
      webhookSynced: Boolean(candidate?.whop?.webhookSynced),
      lastWebhookAt: candidate?.whop?.lastWebhookAt,
      dailySales: Array.isArray(candidate?.whop?.dailySales) ? candidate.whop.dailySales : [],
      orders: Array.isArray(candidate?.whop?.orders) ? candidate.whop.orders : [],
      updatedAt: candidate?.whop?.updatedAt,
    },
    traffic: {
      events: Array.isArray(candidate?.traffic?.events) ? candidate.traffic.events : [],
    },
  };
}

async function writeAnalyticsUnsafe(data: AnalyticsStoreData): Promise<AnalyticsStoreData> {
  const stamped: AnalyticsStoreData = {
    ...data,
    version: 1,
    updatedAt: new Date().toISOString(),
  };

  const payload = JSON.stringify(stamped, null, 2);

  // When running on Cloudflare Workers, persist directly to Workers KV (`JVRG_KV`)
  const kv = await getCloudflareKvBinding();
  if (kv) {
    await kv.put(KV_ANALYTICS_KEY, payload);
    return stamped;
  }

  const dirPath = getAnalyticsDirPath();
  const filePath = getAnalyticsFilePath();

  await fs.mkdir(dirPath, { recursive: true });

  const tmpName = `${ANALYTICS_FILE_NAME}.${process.pid}.${Date.now()}.${Math.random()
    .toString(36)
    .slice(2, 8)}.tmp`;
  const tmpPath = path.join(dirPath, tmpName);

  try {
    await fs.writeFile(tmpPath, payload, 'utf8');
    try {
      await fs.rename(tmpPath, filePath);
    } catch {
      await fs.writeFile(filePath, payload, 'utf8');
      await fs.unlink(tmpPath).catch(() => undefined);
    }
  } catch (error) {
    await fs.unlink(tmpPath).catch(() => undefined);
    throw error;
  }

  return stamped;
}

async function readAnalyticsUnsafe(): Promise<AnalyticsStoreData> {
  let raw: string | null = null;

  const kv = await getCloudflareKvBinding();
  if (kv) {
    raw = await kv.get(KV_ANALYTICS_KEY, 'text').catch(() => null);
  } else {
    const filePath = getAnalyticsFilePath();
    raw = await fs.readFile(filePath, 'utf8').catch(() => null);
  }

  try {
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (isValidAnalyticsStore(parsed)) {
        const normalizedBrands: Record<string, BrandAnalyticsRecord> = {};
        for (const [key, value] of Object.entries(parsed.brands)) {
          normalizedBrands[key] = normalizeBrandRecord(value);
        }
        return {
          version: 1,
          brands: normalizedBrands,
          updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
        };
      }
    }
  } catch {
    // Missing or unreadable JSON: initialize empty store
  }

  const empty = createEmptyStore();
  return writeAnalyticsUnsafe(empty).catch(() => empty);
}

/**
 * Serializes read-modify-write operations on `data/analytics.json` in-process.
 */
export function withAnalyticsLock<T>(task: () => Promise<T>): Promise<T> {
  const previous = analyticsQueue;
  let release!: () => void;

  analyticsQueue = new Promise<void>((resolve) => {
    release = resolve;
  });

  return previous
    .catch(() => undefined)
    .then(async () => {
      try {
        return await task();
      } finally {
        release();
      }
    });
}

export async function readAnalyticsStore(): Promise<AnalyticsStoreData> {
  return withAnalyticsLock(() => readAnalyticsUnsafe());
}

export async function writeAnalyticsStore(data: AnalyticsStoreData): Promise<AnalyticsStoreData> {
  return withAnalyticsLock(() => writeAnalyticsUnsafe(data));
}

export async function recordTrafficEvent(
  input: RecordTrafficEventInput,
): Promise<TrafficEventRecord> {
  const brandId = input.brandId.trim() || 'alma-west';
  const geo = resolveCountryGeo(input.countryCode, input.countryName);
  const source = inferTrafficSource(input.referrer, input.source);
  const eventKind: TrafficEventKind =
    input.event === 'checkout_start' || input.event === 'checkout_complete'
      ? input.event
      : 'pageview';

  const timestamp =
    input.timestamp && !Number.isNaN(Date.parse(input.timestamp))
      ? new Date(input.timestamp).toISOString()
      : new Date().toISOString();

  const record: TrafficEventRecord = {
    id: `trf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    brandId,
    timestamp,
    countryCode: geo.countryCode,
    countryName: geo.countryName,
    city: input.city?.trim() || undefined,
    source,
    event: eventKind,
    path: input.path?.trim() || undefined,
    referrer: input.referrer?.trim() || undefined,
    visitorId: input.visitorId?.trim() || undefined,
    revenue:
      typeof input.revenue === 'number' && Number.isFinite(input.revenue)
        ? Math.max(0, input.revenue)
        : undefined,
  };

  await withAnalyticsLock(async () => {
    const store = await readAnalyticsUnsafe();
    const brandRecord = normalizeBrandRecord(store.brands[brandId]);
    const nextEvents = [...brandRecord.traffic.events, record];
    if (nextEvents.length > MAX_TRAFFIC_EVENTS_PER_BRAND) {
      nextEvents.splice(0, nextEvents.length - MAX_TRAFFIC_EVENTS_PER_BRAND);
    }
    brandRecord.traffic.events = nextEvents;
    store.brands[brandId] = brandRecord;
    await writeAnalyticsUnsafe(store);
  });

  return record;
}

export async function saveMetaSyncSnapshot(
  brandId: string,
  payload: SaveMetaSyncInput,
): Promise<BrandMetaAnalyticsRecord> {
  const cleanBrandId = brandId.trim() || 'alma-west';

  return withAnalyticsLock(async () => {
    const store = await readAnalyticsUnsafe();
    const brandRecord = normalizeBrandRecord(store.brands[cleanBrandId]);

    const pointMap = new Map<string, MetaDailyPoint>();
    for (const pt of brandRecord.meta.dailyPoints) {
      pointMap.set(pt.date, pt);
    }
    for (const pt of payload.dailyPoints) {
      const igViews = Math.max(0, Math.round(pt.instagramViews || 0));
      const fbViews = Math.max(0, Math.round(pt.facebookViews || 0));
      const totalViews =
        pt.totalViews && pt.totalViews > 0 ? Math.round(pt.totalViews) : igViews + fbViews;
      pointMap.set(pt.date, {
        date: pt.date,
        label: pt.label || formatShortDayMonth(pt.date),
        instagramViews: igViews,
        facebookViews: fbViews,
        totalViews,
        instagramReach: Math.max(0, Math.round(pt.instagramReach || 0)),
        facebookReach: Math.max(0, Math.round(pt.facebookReach || 0)),
        bioClicks: Math.max(0, Math.round(pt.bioClicks || 0)),
      });
    }

    const sortedPoints = Array.from(pointMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-MAX_STORED_DAYS);

    const nowIso = new Date().toISOString();
    brandRecord.meta = {
      status: {
        ...payload.status,
        lastSyncedAt: payload.status.lastSyncedAt ?? nowIso,
      },
      instagramFollowers:
        typeof payload.instagramFollowers === 'number' && Number.isFinite(payload.instagramFollowers)
          ? Math.max(0, Math.round(payload.instagramFollowers))
          : brandRecord.meta.instagramFollowers,
      facebookFollowers:
        typeof payload.facebookFollowers === 'number' && Number.isFinite(payload.facebookFollowers)
          ? Math.max(0, Math.round(payload.facebookFollowers))
          : brandRecord.meta.facebookFollowers,
      dailyPoints: sortedPoints,
      topVideos: Array.isArray(payload.topVideos) ? payload.topVideos : brandRecord.meta.topVideos,
      updatedAt: nowIso,
    };

    store.brands[cleanBrandId] = brandRecord;
    await writeAnalyticsUnsafe(store);
    return brandRecord.meta;
  });
}

export async function saveWhopAnalyticsSnapshot(
  brandId: string,
  payload: SaveWhopAnalyticsInput,
): Promise<BrandWhopAnalyticsRecord> {
  const cleanBrandId = brandId.trim() || 'alma-west';

  return withAnalyticsLock(async () => {
    const store = await readAnalyticsUnsafe();
    const brandRecord = normalizeBrandRecord(store.brands[cleanBrandId]);

    const orderMap = new Map<string, WhopOrder>();
    for (const order of brandRecord.whop.orders) {
      orderMap.set(order.id, order);
    }
    for (const order of payload.orders ?? []) {
      const geo = order.countryCode
        ? resolveCountryGeo(order.countryCode, order.countryName)
        : undefined;
      orderMap.set(order.id, {
        ...order,
        brandId: order.brandId || cleanBrandId,
        countryCode: geo?.countryCode ?? order.countryCode,
        countryName: geo?.countryName ?? order.countryName,
        source: order.source ?? 'api',
      });
    }

    const mergedOrders = Array.from(orderMap.values()).sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
    );

    const dailyMap = new Map<string, WhopDailySalesPoint>();
    for (const pt of brandRecord.whop.dailySales) {
      dailyMap.set(pt.date, pt);
    }
    if (Array.isArray(payload.dailySales)) {
      for (const pt of payload.dailySales) {
        dailyMap.set(pt.date, {
          date: pt.date,
          label: pt.label || formatShortDayMonth(pt.date),
          revenue: roundMoney(pt.revenue),
          orders: Math.max(0, Math.round(pt.orders || 0)),
          checkoutsStarted: Math.max(0, Math.round(pt.checkoutsStarted || 0)),
          conversionRate: roundOneDecimal(pt.conversionRate || 0),
        });
      }
    } else if (payload.orders && payload.orders.length > 0) {
      // Re-derive daily sales from merged orders so dailySales stays accurate
      const rebuilt = aggregateOrdersByDay(mergedOrders);
      for (const pt of rebuilt) {
        dailyMap.set(pt.date, pt);
      }
    }

    const sortedDaily = Array.from(dailyMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-MAX_STORED_DAYS);

    brandRecord.whop = {
      webhookSynced:
        typeof payload.webhookSynced === 'boolean'
          ? payload.webhookSynced
          : brandRecord.whop.webhookSynced,
      lastWebhookAt: brandRecord.whop.lastWebhookAt,
      dailySales: sortedDaily,
      orders: mergedOrders,
      updatedAt: new Date().toISOString(),
    };

    store.brands[cleanBrandId] = brandRecord;
    await writeAnalyticsUnsafe(store);
    return brandRecord.whop;
  });
}

export async function recordWhopWebhookOrder(
  brandId: string,
  order: WhopOrder,
): Promise<BrandWhopAnalyticsRecord> {
  const cleanBrandId = brandId.trim() || order.brandId || 'alma-west';

  return withAnalyticsLock(async () => {
    const store = await readAnalyticsUnsafe();
    const brandRecord = normalizeBrandRecord(store.brands[cleanBrandId]);

    const geo = order.countryCode
      ? resolveCountryGeo(order.countryCode, order.countryName)
      : undefined;

    const normalizedOrder: WhopOrder = {
      ...order,
      brandId: cleanBrandId,
      createdAt:
        order.createdAt && !Number.isNaN(Date.parse(order.createdAt))
          ? new Date(order.createdAt).toISOString()
          : new Date().toISOString(),
      countryCode: geo?.countryCode ?? order.countryCode,
      countryName: geo?.countryName ?? order.countryName,
      source: order.source ?? 'webhook',
    };

    const existingIdx = brandRecord.whop.orders.findIndex((o) => o.id === normalizedOrder.id);
    if (existingIdx >= 0) {
      brandRecord.whop.orders[existingIdx] = normalizedOrder;
    } else {
      brandRecord.whop.orders.unshift(normalizedOrder);
    }

    brandRecord.whop.orders.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    // Recompute affected day bucket accurately from orders
    const dayKey = toLocalDateKey(new Date(normalizedOrder.createdAt));
    const ordersOnDay = brandRecord.whop.orders.filter(
      (o) => toLocalDateKey(new Date(o.createdAt)) === dayKey,
    );
    const dayRevenue = roundMoney(ordersOnDay.reduce((sum, o) => sum + (Number(o.amount) || 0), 0));
    const dayOrders = ordersOnDay.length;

    const dailyMap = new Map<string, WhopDailySalesPoint>();
    for (const pt of brandRecord.whop.dailySales) {
      dailyMap.set(pt.date, pt);
    }
    const existingDay = dailyMap.get(dayKey);
    const checkoutsStarted = Math.max(existingDay?.checkoutsStarted ?? 0, dayOrders);
    dailyMap.set(dayKey, {
      date: dayKey,
      label: formatShortDayMonth(dayKey),
      revenue: dayRevenue,
      orders: dayOrders,
      checkoutsStarted,
      conversionRate: checkoutsStarted > 0 ? roundOneDecimal((dayOrders / checkoutsStarted) * 100) : 0,
    });

    const nowIso = new Date().toISOString();
    brandRecord.whop = {
      webhookSynced: true,
      lastWebhookAt: nowIso,
      dailySales: Array.from(dailyMap.values())
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(-MAX_STORED_DAYS),
      orders: brandRecord.whop.orders,
      updatedAt: nowIso,
    };

    store.brands[cleanBrandId] = brandRecord;
    await writeAnalyticsUnsafe(store);
    return brandRecord.whop;
  });
}

/* -------------------------------------------------------------------------- */
/* Live Snapshot Builder (1D / 7D / 30D / 1Y) — Zero Mock Inflation           */
/* -------------------------------------------------------------------------- */

const WEEKDAY_LABELS_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;
const MONTH_LABELS_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
] as const;

interface TimeBucketSpec {
  key: string;
  date: string;
  label: string;
  startMs: number;
  endMs: number;
}

function buildTimeBuckets(timeframe: TimeframeKey, now: Date): {
  buckets: TimeBucketSpec[];
  windowStartMs: number;
  windowEndMs: number;
  prevStartMs: number;
  prevEndMs: number;
} {
  const buckets: TimeBucketSpec[] = [];

  if (timeframe === '1d') {
    const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const dayKey = toLocalDateKey(dayStart);
    for (let h = 0; h < 24; h++) {
      const start = new Date(
        dayStart.getFullYear(),
        dayStart.getMonth(),
        dayStart.getDate(),
        h,
        0,
        0,
        0,
      );
      const end = new Date(start.getTime() + 3_600_000);
      const hh = String(h).padStart(2, '0');
      buckets.push({
        key: `${dayKey}T${hh}`,
        date: `${dayKey}T${hh}:00:00`,
        label: `${hh}h`,
        startMs: start.getTime(),
        endMs: end.getTime(),
      });
    }
    const windowStartMs = buckets[0].startMs;
    const windowEndMs = buckets[buckets.length - 1].endMs;
    return {
      buckets,
      windowStartMs,
      windowEndMs,
      prevStartMs: windowStartMs - 86_400_000,
      prevEndMs: windowStartMs,
    };
  }

  if (timeframe === '7d' || timeframe === '30d') {
    const count = timeframe === '7d' ? 7 : 30;
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    for (let i = count - 1; i >= 0; i--) {
      const start = new Date(
        todayStart.getFullYear(),
        todayStart.getMonth(),
        todayStart.getDate() - i,
        0,
        0,
        0,
        0,
      );
      const end = new Date(
        start.getFullYear(),
        start.getMonth(),
        start.getDate() + 1,
        0,
        0,
        0,
        0,
      );
      const dateKey = toLocalDateKey(start);
      const label =
        timeframe === '7d'
          ? WEEKDAY_LABELS_PT[start.getDay()]
          : formatShortDayMonth(dateKey);
      buckets.push({
        key: dateKey,
        date: dateKey,
        label,
        startMs: start.getTime(),
        endMs: end.getTime(),
      });
    }
    const windowStartMs = buckets[0].startMs;
    const windowEndMs = buckets[buckets.length - 1].endMs;
    const spanMs = windowEndMs - windowStartMs;
    return {
      buckets,
      windowStartMs,
      windowEndMs,
      prevStartMs: windowStartMs - spanMs,
      prevEndMs: windowStartMs,
    };
  }

  // '1y': 12 monthly buckets ending in the current month
  const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  for (let i = 11; i >= 0; i--) {
    const start = new Date(
      currentMonthStart.getFullYear(),
      currentMonthStart.getMonth() - i,
      1,
      0,
      0,
      0,
      0,
    );
    const end = new Date(start.getFullYear(), start.getMonth() + 1, 1, 0, 0, 0, 0);
    const monthKey = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}`;
    buckets.push({
      key: monthKey,
      date: monthKey,
      label: MONTH_LABELS_PT[start.getMonth()],
      startMs: start.getTime(),
      endMs: end.getTime(),
    });
  }
  const windowStartMs = buckets[0].startMs;
  const windowEndMs = buckets[buckets.length - 1].endMs;
  const prevYearStart = new Date(
    new Date(windowStartMs).getFullYear() - 1,
    new Date(windowStartMs).getMonth(),
    1,
    0,
    0,
    0,
    0,
  ).getTime();

  return {
    buckets,
    windowStartMs,
    windowEndMs,
    prevStartMs: prevYearStart,
    prevEndMs: windowStartMs,
  };
}

export async function buildLiveAnalyticsSnapshot(
  brandId: string,
  timeframe: TimeframeKey,
  workspace: WorkspaceData,
  preloadedStore?: AnalyticsStoreData,
): Promise<AnalyticsSnapshot> {
  const store = preloadedStore ?? (await readAnalyticsStore());
  const cleanBrandId = brandId.trim() || workspace.activeBrandId || 'alma-west';
  const brandRecord = normalizeBrandRecord(store.brands[cleanBrandId]);
  const workspaceBrand = workspace.brands.find((b) => b.id === cleanBrandId);

  const now = new Date();
  const { buckets, windowStartMs, windowEndMs, prevStartMs, prevEndMs } = buildTimeBuckets(
    timeframe,
    now,
  );

  // -------------------------------------------------------------------------
  // 1. Meta Views Time-Series & Totals (Real synced daily points only)
  // -------------------------------------------------------------------------
  const metaSeries: MetaDailyPoint[] = buckets.map((bucket) => ({
    date: bucket.date,
    label: bucket.label,
    instagramViews: 0,
    facebookViews: 0,
    totalViews: 0,
    instagramReach: 0,
    facebookReach: 0,
    bioClicks: 0,
  }));

  let prevMetaViews = 0;
  const todayKey = toLocalDateKey(now);
  const currentHourIndex = Math.min(23, Math.max(0, now.getHours()));

  for (const pt of brandRecord.meta.dailyPoints) {
    const ptDateMs = parseDateKeyToLocalMs(pt.date);
    if (ptDateMs === null) {
      continue;
    }

    if (timeframe === '1d') {
      if (pt.date === todayKey) {
        // Daily Meta Graph metrics have day-level granularity: place exact real total on current hour bucket (zero inflation)
        const target = metaSeries[currentHourIndex];
        target.instagramViews += pt.instagramViews;
        target.facebookViews += pt.facebookViews;
        target.totalViews += pt.totalViews;
        target.instagramReach += pt.instagramReach;
        target.facebookReach += pt.facebookReach;
        target.bioClicks += pt.bioClicks;
      } else if (ptDateMs >= prevStartMs && ptDateMs < prevEndMs) {
        prevMetaViews += pt.totalViews;
      }
    } else if (timeframe === '1y') {
      const monthKey = pt.date.slice(0, 7);
      const bucketIdx = buckets.findIndex((b) => b.key === monthKey);
      if (bucketIdx >= 0) {
        metaSeries[bucketIdx].instagramViews += pt.instagramViews;
        metaSeries[bucketIdx].facebookViews += pt.facebookViews;
        metaSeries[bucketIdx].totalViews += pt.totalViews;
        metaSeries[bucketIdx].instagramReach += pt.instagramReach;
        metaSeries[bucketIdx].facebookReach += pt.facebookReach;
        metaSeries[bucketIdx].bioClicks += pt.bioClicks;
      } else if (ptDateMs >= prevStartMs && ptDateMs < prevEndMs) {
        prevMetaViews += pt.totalViews;
      }
    } else {
      const bucketIdx = buckets.findIndex((b) => b.key === pt.date);
      if (bucketIdx >= 0) {
        metaSeries[bucketIdx].instagramViews += pt.instagramViews;
        metaSeries[bucketIdx].facebookViews += pt.facebookViews;
        metaSeries[bucketIdx].totalViews += pt.totalViews;
        metaSeries[bucketIdx].instagramReach += pt.instagramReach;
        metaSeries[bucketIdx].facebookReach += pt.facebookReach;
        metaSeries[bucketIdx].bioClicks += pt.bioClicks;
      } else if (ptDateMs >= prevStartMs && ptDateMs < prevEndMs) {
        prevMetaViews += pt.totalViews;
      }
    }
  }

  const instagramViews = metaSeries.reduce((sum, p) => sum + p.instagramViews, 0);
  const facebookViews = metaSeries.reduce((sum, p) => sum + p.facebookViews, 0);
  const totalViews = metaSeries.reduce((sum, p) => sum + p.totalViews, 0);
  const viewsDeltaPct = calcDeltaPct(totalViews, prevMetaViews);

  // -------------------------------------------------------------------------
  // 2. Traffic Events (Real site pixel events only)
  // -------------------------------------------------------------------------
  const brandEvents = brandRecord.traffic.events;
  const windowEvents: TrafficEventRecord[] = [];
  let prevVisits = 0;

  const fiveMinutesAgoMs = now.getTime() - 5 * 60 * 1000;
  const liveVisitorSet = new Set<string>();

  for (const ev of brandEvents) {
    const ts = Date.parse(ev.timestamp);
    if (Number.isNaN(ts)) {
      continue;
    }
    if (ts >= fiveMinutesAgoMs) {
      liveVisitorSet.add(ev.visitorId || ev.id);
    }
    if (ts >= windowStartMs && ts < windowEndMs) {
      windowEvents.push(ev);
    } else if (ts >= prevStartMs && ts < prevEndMs && ev.event === 'pageview') {
      prevVisits += 1;
    }
  }

  const pageviews = windowEvents.filter((e) => e.event === 'pageview');
  const checkoutStarts = windowEvents.filter((e) => e.event === 'checkout_start');
  const checkoutCompletes = windowEvents.filter((e) => e.event === 'checkout_complete');

  const totalVisits = pageviews.length;
  const uniqueVisitorKeys = new Set<string>();
  for (const ev of pageviews) {
    uniqueVisitorKeys.add(ev.visitorId || `${ev.countryCode}:${ev.source}:${ev.timestamp.slice(0, 13)}`);
  }
  const uniqueVisitors = totalVisits > 0 ? Math.min(totalVisits, Math.max(1, uniqueVisitorKeys.size)) : 0;
  const visitsDeltaPct = calcDeltaPct(totalVisits, prevVisits);

  const sourceCounts: Record<TrafficSourceName, number> = {
    Instagram: 0,
    Facebook: 0,
    Direto: 0,
    Outros: 0,
  };
  for (const ev of pageviews) {
    sourceCounts[ev.source] = (sourceCounts[ev.source] ?? 0) + 1;
  }

  const topSources: TrafficSourcePoint[] = (
    ['Instagram', 'Facebook', 'Direto', 'Outros'] as TrafficSourceName[]
  ).map((source) => ({
    source,
    visits: sourceCounts[source],
    sharePct: totalVisits > 0 ? roundOneDecimal((sourceCounts[source] / totalVisits) * 100) : 0,
  }));

  // -------------------------------------------------------------------------
  // 3. Whop Orders & Sales Time-Series (Real API + Webhook orders only)
  // -------------------------------------------------------------------------
  const orderMap = new Map<string, WhopOrder>();
  for (const order of workspace.whopOrders) {
    if (order.brandId === cleanBrandId && order.source !== 'preview') {
      orderMap.set(order.id, order);
    }
  }
  for (const order of brandRecord.whop.orders) {
    if (order.source !== 'preview') {
      orderMap.set(order.id, order);
    }
  }

  const allRealOrders = Array.from(orderMap.values()).sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
  );

  const whopSeries: WhopDailySalesPoint[] = buckets.map((bucket) => ({
    date: bucket.date,
    label: bucket.label,
    revenue: 0,
    orders: 0,
    checkoutsStarted: 0,
    conversionRate: 0,
  }));

  const windowOrders: WhopOrder[] = [];
  let prevRevenue = 0;
  const orderBucketCoveredDates = new Set<string>();

  for (const order of allRealOrders) {
    const ts = Date.parse(order.createdAt);
    if (Number.isNaN(ts)) {
      continue;
    }
    const amount = Number(order.amount) || 0;
    if (ts >= windowStartMs && ts < windowEndMs) {
      windowOrders.push({
        ...order,
        relativeTime: formatRelativeTimePt(ts, now.getTime()),
      });
      const bucketIdx = findBucketIndex(buckets, ts);
      if (bucketIdx >= 0) {
        whopSeries[bucketIdx].revenue = roundMoney(whopSeries[bucketIdx].revenue + amount);
        whopSeries[bucketIdx].orders += 1;
        orderBucketCoveredDates.add(toLocalDateKey(new Date(ts)));
      }
    } else if (ts >= prevStartMs && ts < prevEndMs) {
      prevRevenue += amount;
    }
  }

  // Supplement from stored dailySales only for dates not already represented by individual order records
  for (const daily of brandRecord.whop.dailySales) {
    if (orderBucketCoveredDates.has(daily.date)) {
      continue;
    }
    const dayMs = parseDateKeyToLocalMs(daily.date);
    if (dayMs === null) {
      continue;
    }
    if (timeframe === '1d') {
      if (daily.date === todayKey && daily.orders > 0) {
        const target = whopSeries[currentHourIndex];
        target.revenue = roundMoney(target.revenue + daily.revenue);
        target.orders += daily.orders;
        target.checkoutsStarted += daily.checkoutsStarted;
      } else if (dayMs >= prevStartMs && dayMs < prevEndMs) {
        prevRevenue += daily.revenue;
      }
    } else if (timeframe === '1y') {
      const monthKey = daily.date.slice(0, 7);
      const bucketIdx = buckets.findIndex((b) => b.key === monthKey);
      if (bucketIdx >= 0) {
        whopSeries[bucketIdx].revenue = roundMoney(whopSeries[bucketIdx].revenue + daily.revenue);
        whopSeries[bucketIdx].orders += daily.orders;
        whopSeries[bucketIdx].checkoutsStarted += daily.checkoutsStarted;
      } else if (dayMs >= prevStartMs && dayMs < prevEndMs) {
        prevRevenue += daily.revenue;
      }
    } else {
      const bucketIdx = buckets.findIndex((b) => b.key === daily.date);
      if (bucketIdx >= 0) {
        whopSeries[bucketIdx].revenue = roundMoney(whopSeries[bucketIdx].revenue + daily.revenue);
        whopSeries[bucketIdx].orders += daily.orders;
        whopSeries[bucketIdx].checkoutsStarted += daily.checkoutsStarted;
      } else if (dayMs >= prevStartMs && dayMs < prevEndMs) {
        prevRevenue += daily.revenue;
      }
    }
  }

  // Incorporate real checkout_start pixel events into each bucket
  for (const ev of checkoutStarts) {
    const ts = Date.parse(ev.timestamp);
    const bucketIdx = findBucketIndex(buckets, ts);
    if (bucketIdx >= 0) {
      whopSeries[bucketIdx].checkoutsStarted += 1;
    }
  }

  for (const pt of whopSeries) {
    const denom = Math.max(pt.checkoutsStarted, pt.orders);
    pt.conversionRate = denom > 0 && pt.checkoutsStarted > 0
      ? roundOneDecimal((pt.orders / denom) * 100)
      : 0;
  }

  const totalRevenue = roundMoney(whopSeries.reduce((sum, p) => sum + p.revenue, 0));
  const totalOrders = whopSeries.reduce((sum, p) => sum + p.orders, 0);
  const totalCheckoutsStarted = whopSeries.reduce((sum, p) => sum + p.checkoutsStarted, 0);
  const aov = totalOrders > 0 ? roundMoney(totalRevenue / totalOrders) : 0;
  const conversionBase = totalCheckoutsStarted > 0 ? totalCheckoutsStarted : totalVisits;
  const checkoutConversionRate =
    conversionBase > 0 && totalOrders > 0
      ? roundOneDecimal(Math.min(100, (totalOrders / conversionBase) * 100))
      : 0;
  const revenueDeltaPct = calcDeltaPct(totalRevenue, prevRevenue);

  // -------------------------------------------------------------------------
  // 4. Global Regions Aggregation (Site Pixel + Whop Billing Geo)
  // -------------------------------------------------------------------------
  interface RegionAccumulator {
    geo: CountryGeoInfo;
    visits: number;
    uniqueSet: Set<string>;
    orderCheckouts: number;
    pixelCheckouts: number;
    revenue: number;
  }

  const regionMap = new Map<string, RegionAccumulator>();
  const ensureRegion = (code?: string, name?: string): RegionAccumulator => {
    const geo = resolveCountryGeo(code, name);
    let acc = regionMap.get(geo.countryCode);
    if (!acc) {
      acc = {
        geo,
        visits: 0,
        uniqueSet: new Set<string>(),
        orderCheckouts: 0,
        pixelCheckouts: 0,
        revenue: 0,
      };
      regionMap.set(geo.countryCode, acc);
    }
    return acc;
  };

  for (const ev of pageviews) {
    const acc = ensureRegion(ev.countryCode, ev.countryName);
    acc.visits += 1;
    acc.uniqueSet.add(ev.visitorId || `${ev.source}:${ev.timestamp.slice(0, 13)}`);
  }

  for (const ev of checkoutCompletes) {
    const acc = ensureRegion(ev.countryCode, ev.countryName);
    acc.pixelCheckouts += 1;
    if (ev.revenue && ev.revenue > 0) {
      acc.revenue = roundMoney(acc.revenue + ev.revenue);
    }
  }

  for (const order of windowOrders) {
    if (!order.countryCode && !order.countryName) {
      continue;
    }
    const acc = ensureRegion(order.countryCode, order.countryName);
    acc.orderCheckouts += 1;
    acc.revenue = roundMoney(acc.revenue + (Number(order.amount) || 0));
  }

  const totalRegionWeight = Array.from(regionMap.values()).reduce(
    (sum, acc) => sum + (acc.visits > 0 ? acc.visits : Math.max(acc.orderCheckouts, acc.pixelCheckouts)),
    0,
  );

  const regions: RegionTrafficPoint[] = Array.from(regionMap.values())
    .map((acc) => {
      const checkouts = Math.max(acc.orderCheckouts, acc.pixelCheckouts);
      const weight = acc.visits > 0 ? acc.visits : checkouts;
      return {
        countryCode: acc.geo.countryCode,
        countryName: acc.geo.countryName,
        regionLabel: acc.geo.regionLabel,
        lat: acc.geo.lat,
        lng: acc.geo.lng,
        visits: acc.visits,
        uniqueVisitors: acc.visits > 0 ? Math.min(acc.visits, Math.max(1, acc.uniqueSet.size)) : 0,
        whopCheckouts: checkouts,
        revenue: roundMoney(acc.revenue),
        sharePct: totalRegionWeight > 0 ? roundOneDecimal((weight / totalRegionWeight) * 100) : 0,
      };
    })
    .sort((a, b) => b.visits - a.visits || b.whopCheckouts - a.whopCheckouts || b.revenue - a.revenue);

  return {
    brandId: cleanBrandId,
    timeframe,
    mode: 'live',
    meta: {
      status: brandRecord.meta.status,
      totalViews,
      instagramViews,
      facebookViews,
      viewsDeltaPct,
      instagramFollowers:
        brandRecord.meta.instagramFollowers || workspaceBrand?.liveStats.instagramFollowers || 0,
      facebookFollowers: brandRecord.meta.facebookFollowers,
      series: metaSeries,
      topVideos: brandRecord.meta.topVideos,
    },
    whop: {
      status: workspace.whopStatus,
      webhookSynced: brandRecord.whop.webhookSynced,
      totalRevenue,
      totalOrders,
      aov,
      checkoutConversionRate,
      revenueDeltaPct,
      series: whopSeries,
      recentOrders: windowOrders.slice(0, 20),
    },
    traffic: {
      totalVisits,
      uniqueVisitors,
      liveOnlineEstimate: liveVisitorSet.size,
      visitsDeltaPct,
      topSources,
      regions,
    },
    updatedAt: now.toISOString(),
  };
}

/* -------------------------------------------------------------------------- */
/* Internal Formatting & Aggregation Helpers                                  */
/* -------------------------------------------------------------------------- */

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseDateKeyToLocalMs(dateKey: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateKey);
  if (!match) {
    const parsed = Date.parse(dateKey);
    return Number.isNaN(parsed) ? null : parsed;
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  return new Date(year, month, day, 0, 0, 0, 0).getTime();
}

function formatShortDayMonth(dateKey: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateKey);
  if (!match) {
    return dateKey;
  }
  return `${match[3]}/${match[2]}`;
}

function findBucketIndex(buckets: TimeBucketSpec[], tsMs: number): number {
  for (let i = 0; i < buckets.length; i++) {
    if (tsMs >= buckets[i].startMs && tsMs < buckets[i].endMs) {
      return i;
    }
  }
  return -1;
}

function aggregateOrdersByDay(orders: WhopOrder[]): WhopDailySalesPoint[] {
  const map = new Map<string, { revenue: number; orders: number }>();
  for (const order of orders) {
    const ts = Date.parse(order.createdAt);
    if (Number.isNaN(ts)) {
      continue;
    }
    const dayKey = toLocalDateKey(new Date(ts));
    const current = map.get(dayKey) ?? { revenue: 0, orders: 0 };
    current.revenue = roundMoney(current.revenue + (Number(order.amount) || 0));
    current.orders += 1;
    map.set(dayKey, current);
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, stats]) => ({
      date,
      label: formatShortDayMonth(date),
      revenue: stats.revenue,
      orders: stats.orders,
      checkoutsStarted: stats.orders,
      conversionRate: 0,
    }));
}

function formatRelativeTimePt(eventMs: number, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((nowMs - eventMs) / 1000));
  if (diffSec < 60) {
    return 'agora';
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return `${diffMin}m`;
  }
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) {
    return `${diffHours}h`;
  }
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}d`;
}

function calcDeltaPct(current: number, previous: number): number {
  if (previous <= 0) {
    return 0;
  }
  return roundOneDecimal(((current - previous) / previous) * 100);
}

function roundMoney(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}

function roundOneDecimal(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 10) / 10;
}
