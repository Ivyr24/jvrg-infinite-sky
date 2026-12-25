import { resolveCountryGeo } from '@/lib/analytics-store';
import {
  deletePersistedSecret,
  getRuntimeEnvVar,
  readPersistedSecret,
  writePersistedSecret,
} from '@/lib/kv-storage';
import type { WhopConfigSource, WhopDailySalesPoint, WhopOrder } from '@/lib/types';

const WHOP_V1_PAYMENTS_BASE = 'https://api.whop.com/api/v1/payments';
const WHOP_V5_PAYMENTS_BASE = 'https://api.whop.com/api/v5/company/payments';
const WHOP_V2_PAYMENTS_BASE = 'https://api.whop.com/api/v2/payments';
const WHOP_KV_SECRET_KEY = 'secrets:whop';
const WHOP_TIMEOUT_MS = 8_000;
const WHOP_PER_PAGE = 100;
const WHOP_MAX_PAGES = 5;
const WHOP_HISTORY_WINDOW_MS = 365 * 24 * 60 * 60 * 1000;

interface RuntimeWhopStore {
  apiKey?: string;
  companyId?: string;
  webhookSecret?: string;
}

declare global {
  var __jvrgWhopRuntimeStore: RuntimeWhopStore | undefined;
}

function getRuntimeStore(): RuntimeWhopStore {
  if (!globalThis.__jvrgWhopRuntimeStore) {
    globalThis.__jvrgWhopRuntimeStore = {};
  }
  return globalThis.__jvrgWhopRuntimeStore;
}

/**
 * Stores Whop credentials in server memory only (never written to disk or echoed).
 */
export function setRuntimeWhopCredentials(input: {
  apiKey?: string;
  companyId?: string;
  webhookSecret?: string;
}): void {
  const store = getRuntimeStore();
  if (typeof input.apiKey === 'string') {
    const trimmed = input.apiKey.trim();
    store.apiKey = trimmed.length > 0 ? trimmed : undefined;
  }
  if (typeof input.companyId === 'string') {
    const trimmed = input.companyId.trim();
    store.companyId = trimmed.length > 0 ? trimmed : undefined;
  }
  if (typeof input.webhookSecret === 'string') {
    const trimmed = input.webhookSecret.trim();
    store.webhookSecret = trimmed.length > 0 ? trimmed : undefined;
  }
}

export function clearRuntimeWhopCredentials(): void {
  const store = getRuntimeStore();
  store.apiKey = undefined;
  store.companyId = undefined;
  store.webhookSecret = undefined;
}

/**
 * Resolves the Whop webhook signing secret strictly on the server (never echoed to clients).
 */
export function resolveWhopWebhookSecret(): string | undefined {
  const store = getRuntimeStore();
  return store.webhookSecret ?? (process.env.WHOP_WEBHOOK_SECRET?.trim() || undefined);
}

export interface EffectiveWhopCredentials {
  apiKey?: string;
  companyId?: string;
  source: WhopConfigSource;
  configured: boolean;
}

/**
 * Resolves the active Whop API configuration without ever exposing secrets to clients.
 * Precedence: explicit request override -> runtime memory -> environment variable.
 */
export function resolveWhopCredentials(override?: {
  apiKey?: string;
  companyId?: string;
}): EffectiveWhopCredentials {
  const store = getRuntimeStore();
  const envKey = process.env.WHOP_API_KEY?.trim() || undefined;
  const envCompanyId = process.env.WHOP_COMPANY_ID?.trim() || undefined;

  const overrideKey = override?.apiKey?.trim() || undefined;
  const overrideCompanyId = override?.companyId?.trim() || undefined;

  const companyId = overrideCompanyId ?? store.companyId ?? envCompanyId;

  if (overrideKey) {
    return {
      apiKey: overrideKey,
      companyId,
      source: 'runtime',
      configured: true,
    };
  }

  if (store.apiKey) {
    return {
      apiKey: store.apiKey,
      companyId,
      source: 'runtime',
      configured: true,
    };
  }

  if (envKey) {
    return {
      apiKey: envKey,
      companyId,
      source: 'env',
      configured: true,
    };
  }

  return {
    apiKey: undefined,
    companyId,
    source: 'none',
    configured: false,
  };
}

export function getWhopPublicConfigStatus(): {
  configured: boolean;
  source: WhopConfigSource;
  hasCompanyId: boolean;
} {
  const resolved = resolveWhopCredentials();
  return {
    configured: resolved.configured,
    source: resolved.source,
    hasCompanyId: Boolean(resolved.companyId),
  };
}

/**
 * Persists Whop credentials server-side in Cloudflare Workers KV (`JVRG_KV`)
 * or git-ignored local `data/.secrets.json` so auth survives page refreshes
 * and Worker restarts until explicitly cleared by the user.
 */
export async function savePersistedWhopCredentials(input: {
  apiKey?: string;
  companyId?: string;
  webhookSecret?: string;
}): Promise<void> {
  const existing = (await readPersistedSecret<RuntimeWhopStore>(WHOP_KV_SECRET_KEY)) ?? {};
  const next: RuntimeWhopStore = { ...existing };

  if (typeof input.apiKey === 'string' && input.apiKey.trim().length > 0) {
    next.apiKey = input.apiKey.trim();
  }
  if (typeof input.companyId === 'string') {
    const trimmed = input.companyId.trim();
    next.companyId = trimmed.length > 0 ? trimmed : undefined;
  }
  if (typeof input.webhookSecret === 'string' && input.webhookSecret.trim().length > 0) {
    next.webhookSecret = input.webhookSecret.trim();
  }

  setRuntimeWhopCredentials(next);
  await writePersistedSecret(WHOP_KV_SECRET_KEY, next);
}

export async function clearPersistedWhopCredentials(): Promise<void> {
  clearRuntimeWhopCredentials();
  await deletePersistedSecret(WHOP_KV_SECRET_KEY);
}

export async function resolveWhopCredentialsAsync(override?: {
  apiKey?: string;
  companyId?: string;
}): Promise<EffectiveWhopCredentials> {
  const store = getRuntimeStore();
  const persisted = (await readPersistedSecret<RuntimeWhopStore>(WHOP_KV_SECRET_KEY)) ?? {};
  const [envKey, envCompanyId] = await Promise.all([
    getRuntimeEnvVar('WHOP_API_KEY'),
    getRuntimeEnvVar('WHOP_COMPANY_ID'),
  ]);

  const overrideKey = override?.apiKey?.trim() || undefined;
  const overrideCompanyId = override?.companyId?.trim() || undefined;
  const companyId = overrideCompanyId ?? persisted.companyId ?? store.companyId ?? envCompanyId;

  if (overrideKey) {
    return { apiKey: overrideKey, companyId, source: 'runtime', configured: true };
  }
  if (persisted.apiKey) {
    setRuntimeWhopCredentials({ apiKey: persisted.apiKey, companyId });
    return { apiKey: persisted.apiKey, companyId, source: 'runtime', configured: true };
  }
  if (store.apiKey) {
    return { apiKey: store.apiKey, companyId, source: 'runtime', configured: true };
  }
  if (envKey) {
    return { apiKey: envKey, companyId, source: 'env', configured: true };
  }

  return { apiKey: undefined, companyId, source: 'none', configured: false };
}

export async function getWhopPublicConfigStatusAsync(): Promise<{
  configured: boolean;
  source: WhopConfigSource;
  hasCompanyId: boolean;
}> {
  const resolved = await resolveWhopCredentialsAsync();
  return {
    configured: resolved.configured,
    source: resolved.source,
    hasCompanyId: Boolean(resolved.companyId),
  };
}

export type WhopClientErrorCode = 'UNAUTHORIZED' | 'TIMEOUT' | 'NETWORK' | 'API_ERROR';

export class WhopClientError extends Error {
  readonly code: WhopClientErrorCode;
  readonly status?: number;

  constructor(message: string, code: WhopClientErrorCode, status?: number) {
    super(message);
    this.name = 'WhopClientError';
    this.code = code;
    this.status = status;
  }
}

export interface FetchWhopSummaryParams {
  apiKey: string;
  companyId?: string;
  brandId?: string;
}

export interface WhopSummaryResult {
  revenue: number;
  whopSales: number;
  orders: WhopOrder[];
  dailySeries: WhopDailySalesPoint[];
  companyName?: string;
  endpointUsed: 'v1' | 'v5' | 'v2';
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

function isPaidPayment(payment: RawRecord): boolean {
  if (payment.auto_refunded === true) {
    return false;
  }

  const status = readString(payment.status)?.toLowerCase();
  const substatus = readString(payment.substatus)?.toLowerCase();

  if (
    substatus &&
    ['refunded', 'auto_refunded', 'disputed', 'failed', 'voided'].includes(substatus)
  ) {
    return false;
  }

  if (status) {
    if (['paid', 'succeeded', 'completed'].includes(status)) {
      return true;
    }
    if (
      [
        'open',
        'draft',
        'void',
        'uncollectible',
        'refunded',
        'failed',
        'pending',
        'canceled',
        'cancelled',
      ].includes(status)
    ) {
      return false;
    }
  }

  if (substatus === 'succeeded' || substatus === 'paid') {
    return true;
  }

  return payment.paid_at !== null && payment.paid_at !== undefined && payment.paid_at !== '';
}

function parseMonetaryField(
  rawValue: unknown,
  endpointVersion: 'v5' | 'v2',
  fromCentsField: boolean,
): { amount: number; currency?: string } | null {
  // Structured Whop money object: { amount: "50.00", currency: "usd", decimals: 2 }
  if (isRecord(rawValue)) {
    const nestedAmount = readNumber(rawValue.amount);
    if (nestedAmount === undefined || !Number.isFinite(nestedAmount)) {
      return null;
    }
    const dollars = Math.max(0, Math.round(nestedAmount * 100) / 100);
    return {
      amount: dollars,
      currency: readString(rawValue.currency)?.toUpperCase(),
    };
  }

  // Decimal string (e.g. "50.00") is always in major units (dollars)
  if (typeof rawValue === 'string') {
    const parsed = readNumber(rawValue);
    if (parsed === undefined) {
      return null;
    }
    const dollars = fromCentsField ? parsed / 100 : parsed;
    return { amount: Math.max(0, Math.round(dollars * 100) / 100) };
  }

  if (typeof rawValue === 'number' && Number.isFinite(rawValue)) {
    if (rawValue <= 0) {
      return { amount: 0 };
    }
    let dollars = rawValue;
    if (fromCentsField) {
      dollars = rawValue / 100;
    } else if (endpointVersion === 'v2' && Number.isInteger(rawValue)) {
      // Whop v2 returns integer cents (e.g. 18900 -> $189.00)
      dollars = rawValue / 100;
    }
    return { amount: Math.max(0, Math.round(dollars * 100) / 100) };
  }

  return null;
}

function extractPaymentAmountAndCurrency(
  payment: RawRecord,
  endpointVersion: 'v5' | 'v2',
): { amount: number; currency: string } {
  const dollarOrVersionedFields = [
    'final_amount',
    'amount_charged',
    'subtotal',
    'total',
    'usd_total',
    'amount',
    'amount_after_fees',
  ] as const;

  let gross = 0;
  let detectedCurrency = readString(payment.currency)?.toUpperCase();
  let found = false;

  for (const field of dollarOrVersionedFields) {
    const parsed = parseMonetaryField(payment[field], endpointVersion, false);
    if (parsed !== null) {
      gross = parsed.amount;
      detectedCurrency = detectedCurrency ?? parsed.currency;
      found = true;
      break;
    }
  }

  if (!found) {
    const centsParsed =
      parseMonetaryField(payment.amount_in_cents, endpointVersion, true) ??
      parseMonetaryField(payment.final_amount_cents, endpointVersion, true);
    if (centsParsed !== null) {
      gross = centsParsed.amount;
      detectedCurrency = detectedCurrency ?? centsParsed.currency;
    }
  }

  const refundedParsed = parseMonetaryField(payment.refunded_amount, endpointVersion, false);
  const refunded = refundedParsed ? refundedParsed.amount : 0;

  return {
    amount: Math.max(0, Math.round((gross - refunded) * 100) / 100),
    currency: detectedCurrency ?? 'USD',
  };
}

function parseTimestampToIso(value: unknown, fallbackIso: string): string {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    const ms = value < 1_000_000_000_000 ? value * 1000 : value;
    const date = new Date(ms);
    if (!Number.isNaN(date.getTime())) {
      return date.toISOString();
    }
  }

  if (typeof value === 'string' && value.trim().length > 0) {
    const numeric = Number(value);
    if (Number.isFinite(numeric) && numeric > 0) {
      const ms = numeric < 1_000_000_000_000 ? numeric * 1000 : numeric;
      const date = new Date(ms);
      if (!Number.isNaN(date.getTime())) {
        return date.toISOString();
      }
    }
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }

  return fallbackIso;
}

function formatRelativeTime(isoDate: string, nowMs: number): string {
  const dateMs = new Date(isoDate).getTime();
  if (Number.isNaN(dateMs)) {
    return 'agora';
  }
  const diffSec = Math.max(0, Math.floor((nowMs - dateMs) / 1000));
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

function extractProductName(payment: RawRecord): string {
  const product = isRecord(payment.product) ? payment.product : undefined;
  const plan = isRecord(payment.plan) ? payment.plan : undefined;
  const membership = isRecord(payment.membership) ? payment.membership : undefined;
  const membershipProduct =
    membership && isRecord(membership.product) ? membership.product : undefined;
  const firstLineItem =
    Array.isArray(payment.line_items) && isRecord(payment.line_items[0])
      ? payment.line_items[0]
      : undefined;

  return (
    readString(product?.title) ??
    readString(product?.name) ??
    readString(membershipProduct?.title) ??
    readString(membershipProduct?.name) ??
    readString(firstLineItem?.product_title) ??
    readString(firstLineItem?.label) ??
    readString(plan?.title) ??
    readString(payment.product_name) ??
    'Whop Checkout'
  );
}

function extractBillingGeo(payment: RawRecord): {
  countryCode?: string;
  countryName?: string;
  city?: string;
} {
  const billing = isRecord(payment.billing_address) ? payment.billing_address : undefined;
  const shipping = isRecord(payment.shipping_address) ? payment.shipping_address : undefined;
  const user = isRecord(payment.user) ? payment.user : undefined;

  const rawCountry =
    readString(billing?.country) ??
    readString(billing?.country_code) ??
    readString(shipping?.country) ??
    readString(shipping?.country_code) ??
    readString(payment.country) ??
    readString(payment.country_code) ??
    readString(user?.country);

  const city =
    readString(billing?.city) ??
    readString(shipping?.city) ??
    readString(payment.city);

  if (!rawCountry) {
    return { city };
  }

  const geo = resolveCountryGeo(rawCountry, rawCountry);
  return {
    countryCode: geo.countryCode,
    countryName: geo.countryName,
    city,
  };
}

function extractCustomerHint(payment: RawRecord): string | undefined {
  const billing = isRecord(payment.billing_address) ? payment.billing_address : undefined;
  const city = readString(billing?.city);
  const state = readString(billing?.state) ?? readString(billing?.country);
  if (city && state) {
    return `${city}, ${state}`;
  }
  if (city) {
    return city;
  }

  const user = isRecord(payment.user) ? payment.user : undefined;
  const username = readString(user?.username) ?? readString(user?.name);
  if (username) {
    return username;
  }

  const email =
    readString(user?.email) ??
    readString(payment.customer_email) ??
    readString(payment.user_email);
  if (email && email.includes('@')) {
    const [local, domain] = email.split('@');
    const maskedLocal = local.length > 2 ? `${local.slice(0, 2)}***` : `${local[0] ?? '*'}***`;
    return `${maskedLocal}@${domain}`;
  }

  return undefined;
}

/**
 * Normalizes a raw Whop API or webhook payment/membership record into a WhopOrder
 * with billing geo (`countryCode`, `countryName`, `city`) and `source` populated.
 */
export function normalizeWhopPaymentToOrder(
  payment: RawRecord,
  options: {
    brandId: string;
    endpointVersion?: 'v5' | 'v2';
    source: 'api' | 'webhook';
    nowMs?: number;
    fallbackIndex?: number;
  },
): WhopOrder {
  const nowMs = options.nowMs ?? Date.now();
  const fallbackIso = new Date(nowMs).toISOString();
  const endpointVersion = options.endpointVersion ?? 'v5';

  const { amount, currency } = extractPaymentAmountAndCurrency(payment, endpointVersion);
  const createdAt = parseTimestampToIso(
    payment.paid_at ?? payment.created_at ?? payment.created ?? payment.updated_at,
    fallbackIso,
  );
  const id =
    readString(payment.id) ??
    `whop-${options.source}-${nowMs}-${(options.fallbackIndex ?? 0) + 1}`;
  const geo = extractBillingGeo(payment);

  return {
    id,
    productName: extractProductName(payment),
    amount,
    currency,
    createdAt,
    relativeTime: formatRelativeTime(createdAt, nowMs),
    brandId: options.brandId,
    customerHint: extractCustomerHint(payment),
    countryCode: geo.countryCode,
    countryName: geo.countryName,
    city: geo.city,
    source: options.source,
  };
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

/**
 * Aggregates normalized Whop orders into daily revenue/order points for analytics-store persistence.
 */
export function aggregateWhopDailySeries(orders: WhopOrder[]): WhopDailySalesPoint[] {
  const dailyMap = new Map<string, { revenue: number; orders: number }>();

  for (const order of orders) {
    const ts = Date.parse(order.createdAt);
    if (Number.isNaN(ts)) {
      continue;
    }
    const dayKey = toLocalDateKey(new Date(ts));
    const current = dailyMap.get(dayKey) ?? { revenue: 0, orders: 0 };
    current.revenue = Math.round((current.revenue + (Number(order.amount) || 0)) * 100) / 100;
    current.orders += 1;
    dailyMap.set(dayKey, current);
  }

  return Array.from(dailyMap.entries())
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

function extractCompanyName(payload: unknown, payments: RawRecord[]): string | undefined {
  if (isRecord(payload)) {
    const company = isRecord(payload.company) ? payload.company : undefined;
    const direct = readString(company?.title) ?? readString(company?.name);
    if (direct) {
      return direct;
    }
  }

  for (const payment of payments) {
    const company = isRecord(payment.company) ? payment.company : undefined;
    const name = readString(company?.title) ?? readString(company?.name);
    if (name) {
      return name;
    }
  }

  return undefined;
}

function extractPaymentArray(payload: unknown): RawRecord[] {
  if (Array.isArray(payload)) {
    return payload.filter(isRecord);
  }
  if (isRecord(payload)) {
    if (Array.isArray(payload.data)) {
      return payload.data.filter(isRecord);
    }
    if (Array.isArray(payload.payments)) {
      return payload.payments.filter(isRecord);
    }
  }
  return [];
}

function extractNextPageNumber(payload: unknown, currentPage: number, itemCount: number): number | null {
  if (itemCount === 0) {
    return null;
  }

  if (isRecord(payload)) {
    const pagination = isRecord(payload.pagination)
      ? payload.pagination
      : isRecord(payload.meta)
        ? payload.meta
        : undefined;

    if (pagination) {
      const nextPage = readNumber(pagination.next_page);
      if (nextPage !== undefined && nextPage > currentPage) {
        return Math.floor(nextPage);
      }
      if (pagination.next_page === null) {
        return null;
      }
      const totalPages = readNumber(pagination.total_pages);
      if (totalPages !== undefined) {
        return currentPage < totalPages ? currentPage + 1 : null;
      }
    }
  }

  // Fallback when pagination metadata is omitted: continue only if the page was full
  return itemCount >= WHOP_PER_PAGE ? currentPage + 1 : null;
}

function buildPaymentsPageUrl(
  version: 'v1' | 'v5' | 'v2',
  page: number,
  afterCursor?: string,
): string {
  if (version === 'v1') {
    const base = `${WHOP_V1_PAYMENTS_BASE}?first=${WHOP_PER_PAGE}`;
    return afterCursor ? `${base}&after=${encodeURIComponent(afterCursor)}` : base;
  }
  const base = version === 'v5' ? WHOP_V5_PAYMENTS_BASE : WHOP_V2_PAYMENTS_BASE;
  return `${base}?per=${WHOP_PER_PAGE}&page=${page}`;
}

function extractV1EndCursor(payload: unknown): string | null {
  if (!isRecord(payload)) return null;
  const pageInfo = isRecord(payload.page_info) ? payload.page_info : undefined;
  if (!pageInfo) return null;
  if (pageInfo.has_next_page !== true) return null;
  return readString(pageInfo.end_cursor) ?? null;
}

async function fetchJsonWithTimeout(
  url: string,
  apiKey: string,
): Promise<{ status: number; ok: boolean; body: unknown }> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), WHOP_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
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

    return {
      status: response.status,
      ok: response.ok,
      body,
    };
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new WhopClientError(
        'Tempo limite (8s) excedido ao conectar na API da Whop.',
        'TIMEOUT',
      );
    }
    throw new WhopClientError(
      'Não foi possível conectar à API da Whop. Verifique sua conexão e tente novamente.',
      'NETWORK',
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Fetches paid payments from Whop REST API (v5 with automatic v2 fallback),
 * paginating up to 5 pages of 100 payments within the trailing 365 days,
 * and maps them into aggregated revenue, sales count, geo-enriched WhopOrder items,
 * and dailySales series. Never logs or includes apiKey in errors or return values.
 */
export async function fetchWhopSummary({
  apiKey,
  companyId,
  brandId = 'alma-west',
}: FetchWhopSummaryParams): Promise<WhopSummaryResult> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    throw new WhopClientError('WHOP_API_KEY vazia ou inválida.', 'UNAUTHORIZED', 401);
  }

  const attempts: Array<{ version: 'v1' | 'v5' | 'v2'; url: string }> = [
    { version: 'v1', url: buildPaymentsPageUrl('v1', 1) },
    { version: 'v5', url: buildPaymentsPageUrl('v5', 1) },
    { version: 'v2', url: buildPaymentsPageUrl('v2', 1) },
  ];

  let lastError: WhopClientError | null = null;
  let firstPagePayload: unknown = null;
  let endpointUsed: 'v1' | 'v5' | 'v2' = 'v1';

  for (const attempt of attempts) {
    try {
      const res = await fetchJsonWithTimeout(attempt.url, cleanKey);
      if (res.ok) {
        firstPagePayload = res.body;
        endpointUsed = attempt.version;
        lastError = null;
        break;
      }

      if (res.status === 401 || res.status === 403) {
        lastError = new WhopClientError(
          'Chave WHOP_API_KEY inválida ou sem permissão para listar pagamentos.',
          'UNAUTHORIZED',
          res.status,
        );
        // Try fallback version in case the key is scoped to v2 instead of v5
        continue;
      }

      lastError = new WhopClientError(
        `API da Whop retornou status ${res.status}.`,
        'API_ERROR',
        res.status,
      );
    } catch (error) {
      lastError =
        error instanceof WhopClientError
          ? error
          : new WhopClientError('Falha inesperada ao consultar a API da Whop.', 'NETWORK');
    }
  }

  if (lastError) {
    throw lastError;
  }

  const syncedAt = new Date().toISOString();
  const nowMs = Date.now();
  const cutoffMs = nowMs - WHOP_HISTORY_WINDOW_MS;

  const collectedPayments: RawRecord[] = [];
  const seenPaymentIds = new Set<string>();

  const ingestPagePayments = (items: RawRecord[]): { addedNew: number; reachedCutoff: boolean } => {
    let addedNew = 0;
    let oldestInPageMs = Number.POSITIVE_INFINITY;

    for (const payment of items) {
      const id = readString(payment.id);
      if (id && seenPaymentIds.has(id)) {
        continue;
      }
      if (id) {
        seenPaymentIds.add(id);
      }

      const iso = parseTimestampToIso(
        payment.paid_at ?? payment.created_at ?? payment.created,
        syncedAt,
      );
      const ts = Date.parse(iso);
      if (!Number.isNaN(ts)) {
        oldestInPageMs = Math.min(oldestInPageMs, ts);
        if (ts < cutoffMs) {
          continue;
        }
      }

      collectedPayments.push(payment);
      addedNew += 1;
    }

    return {
      addedNew,
      reachedCutoff: oldestInPageMs < cutoffMs,
    };
  };

  let currentPage = 1;
  let currentPayload = firstPagePayload;
  let pageItems = extractPaymentArray(currentPayload);
  let pageResult = ingestPagePayments(pageItems);

  // Paginate up to WHOP_MAX_PAGES (5 pages * 100 = 500 payments) within last 365 days
  while (currentPage < WHOP_MAX_PAGES && !pageResult.reachedCutoff && pageResult.addedNew > 0) {
    let nextUrl: string | null = null;
    let nextPageNum = currentPage + 1;

    if (endpointUsed === 'v1') {
      const cursor = extractV1EndCursor(currentPayload);
      if (!cursor) break;
      nextUrl = buildPaymentsPageUrl('v1', nextPageNum, cursor);
    } else {
      const nextPage = extractNextPageNumber(currentPayload, currentPage, pageItems.length);
      if (!nextPage || nextPage > WHOP_MAX_PAGES) break;
      nextPageNum = nextPage;
      nextUrl = buildPaymentsPageUrl(endpointUsed, nextPage);
    }

    try {
      const nextRes = await fetchJsonWithTimeout(nextUrl, cleanKey);
      if (!nextRes.ok) {
        break;
      }
      currentPage = nextPageNum;
      currentPayload = nextRes.body;
      pageItems = extractPaymentArray(currentPayload);
      if (pageItems.length === 0) {
        break;
      }
      pageResult = ingestPagePayments(pageItems);
    } catch {
      // Preserve payments already fetched from earlier pages
      break;
    }
  }

  const paidPayments = collectedPayments.filter(isPaidPayment);

  let totalRevenue = 0;
  const orders: WhopOrder[] = paidPayments.map((payment, index) => {
    const order = normalizeWhopPaymentToOrder(payment, {
      brandId,
      endpointVersion: endpointUsed === 'v2' ? 'v2' : 'v5',
      source: 'api',
      nowMs,
      fallbackIndex: index,
    });
    totalRevenue += order.amount;
    return order;
  });

  orders.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const dailySeries = aggregateWhopDailySeries(orders);

  return {
    revenue: Math.round(totalRevenue * 100) / 100,
    whopSales: orders.length,
    orders,
    dailySeries,
    companyName:
      extractCompanyName(firstPagePayload, collectedPayments) ?? companyId?.trim() ?? undefined,
    endpointUsed,
    syncedAt,
  };
}
