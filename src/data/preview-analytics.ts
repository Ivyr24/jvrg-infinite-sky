import type {
  AnalyticsSnapshot,
  BrandProject,
  MetaDailyPoint,
  MetaVideoItem,
  RegionTrafficPoint,
  TimeframeKey,
  TrafficSourcePoint,
  WhopDailySalesPoint,
  WhopOrder,
} from '@/lib/types';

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

interface RegionTemplate {
  countryCode: string;
  countryName: string;
  regionLabel: string;
  lat: number;
  lng: number;
  visitShare: number;
  checkoutFactor: number;
  sampleCities: string[];
}

const WORLD_REGIONS: RegionTemplate[] = [
  {
    countryCode: 'BR',
    countryName: 'Brasil',
    regionLabel: 'América do Sul',
    lat: -14.235,
    lng: -51.9253,
    visitShare: 0.31,
    checkoutFactor: 0.94,
    sampleCities: ['São Paulo, BR', 'Belo Horizonte, BR', 'Curitiba, BR', 'Goiânia, BR'],
  },
  {
    countryCode: 'US',
    countryName: 'Estados Unidos',
    regionLabel: 'América do Norte',
    lat: 37.0902,
    lng: -95.7129,
    visitShare: 0.27,
    checkoutFactor: 1.24,
    sampleCities: ['Austin, TX', 'Nashville, TN', 'Dallas, TX', 'Scottsdale, AZ'],
  },
  {
    countryCode: 'PT',
    countryName: 'Portugal',
    regionLabel: 'Europa',
    lat: 39.3999,
    lng: -8.2245,
    visitShare: 0.11,
    checkoutFactor: 1.02,
    sampleCities: ['Lisboa, PT', 'Porto, PT', 'Cascais, PT'],
  },
  {
    countryCode: 'MX',
    countryName: 'México',
    regionLabel: 'América do Norte',
    lat: 23.6345,
    lng: -102.5528,
    visitShare: 0.08,
    checkoutFactor: 0.92,
    sampleCities: ['Monterrey, MX', 'Ciudad de México, MX', 'Guadalajara, MX'],
  },
  {
    countryCode: 'GB',
    countryName: 'Reino Unido',
    regionLabel: 'Europa',
    lat: 55.3781,
    lng: -3.436,
    visitShare: 0.065,
    checkoutFactor: 1.12,
    sampleCities: ['London, UK', 'Manchester, UK'],
  },
  {
    countryCode: 'CA',
    countryName: 'Canadá',
    regionLabel: 'América do Norte',
    lat: 56.1304,
    lng: -106.3468,
    visitShare: 0.055,
    checkoutFactor: 1.08,
    sampleCities: ['Calgary, CA', 'Toronto, CA'],
  },
  {
    countryCode: 'AR',
    countryName: 'Argentina',
    regionLabel: 'América do Sul',
    lat: -38.4161,
    lng: -63.6167,
    visitShare: 0.04,
    checkoutFactor: 0.78,
    sampleCities: ['Buenos Aires, AR', 'Córdoba, AR'],
  },
  {
    countryCode: 'ES',
    countryName: 'Espanha',
    regionLabel: 'Europa',
    lat: 40.4637,
    lng: -3.7492,
    visitShare: 0.038,
    checkoutFactor: 0.96,
    sampleCities: ['Madrid, ES', 'Barcelona, ES'],
  },
  {
    countryCode: 'AU',
    countryName: 'Austrália',
    regionLabel: 'Oceania',
    lat: -25.2744,
    lng: 133.7751,
    visitShare: 0.032,
    checkoutFactor: 1.15,
    sampleCities: ['Sydney, AU', 'Melbourne, AU'],
  },
];

// Realistic 24-hour diurnal distribution (00h..23h), sums to 1.0
const HOURLY_WEIGHTS: readonly number[] = [
  0.015, 0.011, 0.008, 0.007, 0.008, 0.012,
  0.022, 0.034, 0.044, 0.051, 0.055, 0.058,
  0.061, 0.056, 0.052, 0.054, 0.059, 0.066,
  0.074, 0.081, 0.077, 0.052, 0.028, 0.015,
];

interface DailySyntheticRecord {
  date: string;
  monthKey: string;
  dayOfWeek: number;
  instagramViews: number;
  facebookViews: number;
  totalViews: number;
  instagramReach: number;
  facebookReach: number;
  bioClicks: number;
  visits: number;
  checkoutsStarted: number;
  orders: number;
  revenue: number;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createRng(seed: number): () => number {
  let state = seed || 1;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getBrandScaleFactor(brand: BrandProject): {
  viewsScale: number;
  revenueScale: number;
  ticketAvg: number;
} {
  if (brand.id === 'alma-west') {
    return { viewsScale: 1, revenueScale: 1, ticketAvg: 192 };
  }

  const seed = hashSeed(brand.id);
  const ratioFromPreviewViews =
    brand.previewStats.views > 0 ? brand.previewStats.views / 142_800 : 0;
  const ratioFromPreviewRevenue =
    brand.previewStats.revenue > 0 ? brand.previewStats.revenue / 10_450 : 0;

  const fallbackScale = 0.28 + ((seed % 32) / 100); // 0.28x .. 0.59x for planning brands
  return {
    viewsScale: ratioFromPreviewViews > 0 ? clamp(ratioFromPreviewViews, 0.2, 4) : fallbackScale,
    revenueScale: ratioFromPreviewRevenue > 0 ? clamp(ratioFromPreviewRevenue, 0.2, 4) : fallbackScale,
    ticketAvg: 129 + (seed % 70),
  };
}

function build365DaySeries(brand: BrandProject, anchorToday: Date): DailySyntheticRecord[] {
  const { viewsScale, revenueScale, ticketAvg } = getBrandScaleFactor(brand);
  const rng = createRng(hashSeed(`${brand.id}:v7:365d`));

  // Build 365 days ending on anchorToday with realistic organic ramp + weekly seasonality + viral Reels spikes
  const rawRecords: DailySyntheticRecord[] = [];
  for (let offset = 364; offset >= 0; offset--) {
    const day = new Date(
      anchorToday.getFullYear(),
      anchorToday.getMonth(),
      anchorToday.getDate() - offset,
      12,
      0,
      0,
      0,
    );
    const dateKey = toLocalDateKey(day);
    const monthKey = dateKey.slice(0, 7);
    const dow = day.getDay();

    // Organic growth curve from 0.24x a year ago -> 1.18x today
    const progress = (364 - offset) / 364;
    const growthCurve = 0.24 + Math.pow(progress, 1.45) * 0.94;

    // Weekend & Thu-Sun fashion browsing boost
    const dowFactor =
      dow === 0 ? 1.16 : dow === 6 ? 1.22 : dow === 5 ? 1.12 : dow === 4 ? 1.05 : 0.92;

    // Periodic Reel breakout spikes (every ~17–23 days)
    const wave = 1 + Math.sin((364 - offset) * 0.42) * 0.14;
    const spikeRoll = rng();
    const viralSpike = spikeRoll > 0.91 ? 1.48 + rng() * 0.45 : 1;
    const noise = 0.86 + rng() * 0.28;

    const baseViews = 4_120 * viewsScale * growthCurve * dowFactor * wave * viralSpike * noise;
    const igRatio = 0.66 + (rng() - 0.5) * 0.08; // ~66–70% Instagram, ~30–34% Facebook
    const instagramViews = Math.max(120, Math.round(baseViews * igRatio));
    const facebookViews = Math.max(60, Math.round(baseViews * (1 - igRatio)));
    const totalViews = instagramViews + facebookViews;

    const instagramReach = Math.round(instagramViews * (0.76 + rng() * 0.08));
    const facebookReach = Math.round(facebookViews * (0.72 + rng() * 0.09));
    const bioClicks = Math.max(4, Math.round(totalViews * (0.0125 + rng() * 0.004)));

    // Site traffic: bio clicks + direct + returning visitors
    const visits = Math.max(10, Math.round(bioClicks * (2.35 + rng() * 0.45)));
    const checkoutsStarted = Math.max(1, Math.round(visits * (0.055 + rng() * 0.025)));

    const orderSignal =
      (visits * (0.0095 + rng() * 0.0045)) * (revenueScale / Math.max(0.15, viewsScale));
    const orders = Math.max(offset < 45 ? 1 : 0, Math.round(orderSignal));
    const revenue =
      orders > 0
        ? Math.round(orders * ticketAvg * (0.93 + rng() * 0.15))
        : 0;

    rawRecords.push({
      date: dateKey,
      monthKey,
      dayOfWeek: dow,
      instagramViews,
      facebookViews,
      totalViews,
      instagramReach,
      facebookReach,
      bioClicks,
      visits,
      checkoutsStarted: Math.max(checkoutsStarted, orders),
      orders,
      revenue,
    });
  }

  // Calibrate the trailing 30 days for Alma West so 30D matches Alma West's canonical previewStats ($10,450 / 142,800 views / 64 orders)
  if (brand.id === 'alma-west') {
    const last30 = rawRecords.slice(-30);
    const sumViews = last30.reduce((s, r) => s + r.totalViews, 0);
    const sumRev = last30.reduce((s, r) => s + r.revenue, 0);
    const sumOrders = last30.reduce((s, r) => s + r.orders, 0);

    const viewNorm = sumViews > 0 ? 142_800 / sumViews : 1;
    const revNorm = sumRev > 0 ? 10_450 / sumRev : 1;
    const ordNorm = sumOrders > 0 ? 64 / sumOrders : 1;

    for (const r of rawRecords) {
      r.instagramViews = Math.max(80, Math.round(r.instagramViews * viewNorm));
      r.facebookViews = Math.max(40, Math.round(r.facebookViews * viewNorm));
      r.totalViews = r.instagramViews + r.facebookViews;
      r.instagramReach = Math.round(r.instagramReach * viewNorm);
      r.facebookReach = Math.round(r.facebookReach * viewNorm);
      r.bioClicks = Math.max(4, Math.round(r.bioClicks * viewNorm));
      r.visits = Math.max(12, Math.round(r.visits * viewNorm));
      r.orders = Math.max(r.orders > 0 ? 1 : 0, Math.round(r.orders * ordNorm));
      r.checkoutsStarted = Math.max(r.orders + 1, Math.round(r.checkoutsStarted * viewNorm));
      r.revenue = r.orders > 0 ? Math.max(165, Math.round(r.revenue * revNorm)) : 0;
    }

    // Exact rounding adjustment on the latest day so 30D Alma West hits exact headline targets
    const final30Views = last30.reduce((s, r) => s + r.totalViews, 0);
    const viewDiff = 142_800 - final30Views;
    const latest = rawRecords[rawRecords.length - 1];
    latest.instagramViews = Math.max(100, latest.instagramViews + viewDiff);
    latest.totalViews = latest.instagramViews + latest.facebookViews;

    const final30Rev = last30.reduce((s, r) => s + r.revenue, 0);
    const revDiff = 10_450 - final30Rev;
    latest.revenue = Math.max(189, latest.revenue + revDiff);
  }

  return rawRecords;
}

function buildTopVideos(
  brand: BrandProject,
  timeframe: TimeframeKey,
  totalViews: number,
): MetaVideoItem[] {
  const isAlmaWest = brand.id === 'alma-west';
  const templates: Array<{
    id: string;
    platform: 'instagram' | 'facebook';
    title: string;
    daysAgo: number;
    share: number;
    likeRatio: number;
  }> = isAlmaWest
    ? [
        {
          id: 'aw-vid-01',
          platform: 'instagram',
          title: 'REF-07 · Presente Embrulhado (Bota Marrom)',
          daysAgo: 2,
          share: 0.27,
          likeRatio: 0.068,
        },
        {
          id: 'aw-vid-02',
          platform: 'instagram',
          title: 'REF-08 · Movimento Western — Franjas 2K',
          daysAgo: 5,
          share: 0.21,
          likeRatio: 0.062,
        },
        {
          id: 'aw-vid-03',
          platform: 'facebook',
          title: 'Camurça Marrom vs. Preta · Passo Lateral',
          daysAgo: 7,
          share: 0.16,
          likeRatio: 0.049,
        },
        {
          id: 'aw-vid-04',
          platform: 'instagram',
          title: 'REF-01 · Calce no Banco → Look Cowgirl',
          daysAgo: 11,
          share: 0.14,
          likeRatio: 0.058,
        },
        {
          id: 'aw-vid-05',
          platform: 'facebook',
          title: 'Unboxing Alma West · Papel de Seda ASMR',
          daysAgo: 16,
          share: 0.12,
          likeRatio: 0.044,
        },
      ]
    : [
        {
          id: `${brand.id}-vid-01`,
          platform: 'instagram',
          title: `${brand.name} · Reel Hero 9:16`,
          daysAgo: 2,
          share: 0.29,
          likeRatio: 0.061,
        },
        {
          id: `${brand.id}-vid-02`,
          platform: 'instagram',
          title: `${brand.name} · Detalhe Produto Close`,
          daysAgo: 6,
          share: 0.22,
          likeRatio: 0.055,
        },
        {
          id: `${brand.id}-vid-03`,
          platform: 'facebook',
          title: `${brand.name} · Prova Social & Movimento`,
          daysAgo: 10,
          share: 0.18,
          likeRatio: 0.047,
        },
        {
          id: `${brand.id}-vid-04`,
          platform: 'instagram',
          title: `${brand.name} · Gancho Curiosidade 10s`,
          daysAgo: 14,
          share: 0.14,
          likeRatio: 0.052,
        },
      ];

  const now = new Date();
  const timeframeLimitDays =
    timeframe === '1d' ? 1 : timeframe === '7d' ? 7 : timeframe === '30d' ? 30 : 365;

  return templates.map((item, idx) => {
    const views = Math.max(180, Math.round(totalViews * item.share));
    const likes = Math.max(14, Math.round(views * item.likeRatio));
    const clampedDaysAgo = Math.min(item.daysAgo, Math.max(0, timeframeLimitDays - 1));
    const published = new Date(
      now.getTime() - clampedDaysAgo * 86_400_000 - (idx + 1) * 3_600_000,
    );
    return {
      id: item.id,
      platform: item.platform,
      title: item.title,
      publishedAt: published.toISOString(),
      views,
      likes,
      permalink:
        item.platform === 'instagram'
          ? 'https://instagram.com'
          : 'https://facebook.com',
    };
  });
}

function buildPreviewOrders(
  brand: BrandProject,
  timeframe: TimeframeKey,
  now: Date,
  targetOrdersCount: number,
  aov: number,
): WhopOrder[] {
  const isAlmaWest = brand.id === 'alma-west';
  const products = isAlmaWest
    ? [
        { name: 'Alma West · Bota Franjas Marrom', price: 189 },
        { name: 'Alma West · Bota Western Preta', price: 189 },
        { name: 'Alma West · Combo Dupla Marrom + Preta', price: 348 },
        { name: 'Alma West · Bota Camurça Ed. Limitada', price: 215 },
      ]
    : [
        { name: `${brand.name} · Produto Principal`, price: Math.round(aov) },
        { name: `${brand.name} · Kit Completo`, price: Math.round(aov * 1.35) },
        { name: `${brand.name} · Edição Exclusiva`, price: Math.round(aov * 1.15) },
      ];

  const orderSlots: Array<{
    minutesAgo: number;
    regionIdx: number;
    productIdx: number;
    minTimeframes: TimeframeKey[];
  }> = [
    // HOJE (Today)
    { minutesAgo: 14, regionIdx: 0, productIdx: 0, minTimeframes: ['1d', '7d', '30d', '1y'] },
    { minutesAgo: 58, regionIdx: 1, productIdx: 1, minTimeframes: ['1d', '7d', '30d', '1y'] },
    { minutesAgo: 185, regionIdx: 2, productIdx: 3, minTimeframes: ['1d', '7d', '30d', '1y'] },
    { minutesAgo: 310, regionIdx: 1, productIdx: 0, minTimeframes: ['1d', '7d', '30d', '1y'] },
    // ONTEM (Yesterday)
    { minutesAgo: 1_560, regionIdx: 0, productIdx: 2, minTimeframes: ['7d', '30d', '1y'] },
    { minutesAgo: 1_790, regionIdx: 3, productIdx: 1, minTimeframes: ['7d', '30d', '1y'] },
    { minutesAgo: 2_040, regionIdx: 4, productIdx: 0, minTimeframes: ['7d', '30d', '1y'] },
    // ANTERIORES (Earlier)
    { minutesAgo: 3_620, regionIdx: 5, productIdx: 3, minTimeframes: ['7d', '30d', '1y'] },
    { minutesAgo: 5_180, regionIdx: 0, productIdx: 0, minTimeframes: ['7d', '30d', '1y'] },
    { minutesAgo: 10_800, regionIdx: 1, productIdx: 2, minTimeframes: ['30d', '1y'] },
    { minutesAgo: 17_280, regionIdx: 6, productIdx: 1, minTimeframes: ['30d', '1y'] },
    { minutesAgo: 28_800, regionIdx: 7, productIdx: 0, minTimeframes: ['30d', '1y'] },
    { minutesAgo: 64_800, regionIdx: 8, productIdx: 3, minTimeframes: ['1y'] },
  ];

  const eligible = orderSlots.filter((slot) => slot.minTimeframes.includes(timeframe));
  const maxItems = timeframe === '1d' ? Math.max(2, Math.min(4, targetOrdersCount || 3)) : eligible.length;

  return eligible.slice(0, maxItems).map((slot, idx) => {
    const region = WORLD_REGIONS[slot.regionIdx % WORLD_REGIONS.length];
    const city = region.sampleCities[idx % region.sampleCities.length];
    const product = products[slot.productIdx % products.length];
    const createdDate = new Date(now.getTime() - slot.minutesAgo * 60_000);
    const orderNum = 100 + Math.max(1, targetOrdersCount) - idx;

    return {
      id: `whop-prev-${brand.id}-${timeframe}-${orderNum}`,
      productName: `${product.name} #${String(orderNum).padStart(3, '0')}`,
      amount: product.price,
      currency: 'USD',
      createdAt: createdDate.toISOString(),
      relativeTime: formatRelativeTimeCompact(slot.minutesAgo),
      brandId: brand.id,
      customerHint: city,
      countryCode: region.countryCode,
      countryName: region.countryName,
      city,
      source: 'preview',
    };
  });
}

function buildRegionsAndSources(
  brand: BrandProject,
  totalVisits: number,
  totalOrders: number,
  totalRevenue: number,
): { regions: RegionTrafficPoint[]; topSources: TrafficSourcePoint[] } {
  const rng = createRng(hashSeed(`${brand.id}:geo:v7`));

  // Slight deterministic brand tilt on shares while preserving exact 100% sum
  const rawWeights = WORLD_REGIONS.map((region) => {
    const tilt = brand.id === 'alma-west' ? 1 : 0.88 + rng() * 0.24;
    return region.visitShare * tilt;
  });
  const weightSum = rawWeights.reduce((s, w) => s + w, 0);

  const normalizedShares = rawWeights.map((w) => w / weightSum);

  const checkoutWeights = WORLD_REGIONS.map(
    (region, idx) => normalizedShares[idx] * region.checkoutFactor,
  );
  const checkoutWeightSum = checkoutWeights.reduce((s, w) => s + w, 0);

  let remainingVisits = totalVisits;
  let remainingOrders = totalOrders;
  let remainingRevenue = totalRevenue;

  const regions: RegionTrafficPoint[] = WORLD_REGIONS.map((region, idx) => {
    const isLast = idx === WORLD_REGIONS.length - 1;
    const share = normalizedShares[idx];
    const visits = isLast
      ? Math.max(1, remainingVisits)
      : Math.max(1, Math.round(totalVisits * share));
    remainingVisits -= visits;

    const uniqueVisitors = Math.max(1, Math.round(visits * (0.71 + (idx % 3) * 0.03)));
    const checkoutShare = checkoutWeights[idx] / checkoutWeightSum;
    const whopCheckouts = isLast
      ? Math.max(0, remainingOrders)
      : Math.max(0, Math.round(totalOrders * checkoutShare));
    remainingOrders -= whopCheckouts;

    const revenue = isLast
      ? Math.max(0, Math.round(remainingRevenue))
      : Math.max(0, Math.round(totalRevenue * checkoutShare));
    remainingRevenue -= revenue;

    return {
      countryCode: region.countryCode,
      countryName: region.countryName,
      regionLabel: region.regionLabel,
      lat: region.lat,
      lng: region.lng,
      visits,
      uniqueVisitors,
      whopCheckouts,
      revenue,
      sharePct: roundOneDecimal(share * 100),
    };
  }).sort((a, b) => b.visits - a.visits);

  // Source split: Instagram (~58%), Facebook (~24%), Direto (~12%), Outros (~6%)
  const igVisits = Math.round(totalVisits * 0.58);
  const fbVisits = Math.round(totalVisits * 0.24);
  const directVisits = Math.round(totalVisits * 0.12);
  const otherVisits = Math.max(0, totalVisits - igVisits - fbVisits - directVisits);

  const topSources: TrafficSourcePoint[] = [
    {
      source: 'Instagram',
      visits: igVisits,
      sharePct: totalVisits > 0 ? roundOneDecimal((igVisits / totalVisits) * 100) : 0,
    },
    {
      source: 'Facebook',
      visits: fbVisits,
      sharePct: totalVisits > 0 ? roundOneDecimal((fbVisits / totalVisits) * 100) : 0,
    },
    {
      source: 'Direto',
      visits: directVisits,
      sharePct: totalVisits > 0 ? roundOneDecimal((directVisits / totalVisits) * 100) : 0,
    },
    {
      source: 'Outros',
      visits: otherVisits,
      sharePct: totalVisits > 0 ? roundOneDecimal((otherVisits / totalVisits) * 100) : 0,
    },
  ];

  return { regions, topSources };
}

/**
 * Deterministic, realistic 365-day preview analytics generator aligned with Alma West
 * (and scaling gracefully for other brands) across all 4 timeframes: 1d, 7d, 30d, 1y.
 */
export function buildPreviewAnalyticsSnapshot(
  brand: BrandProject,
  timeframe: TimeframeKey,
): AnalyticsSnapshot {
  const now = new Date();
  const anchorToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);
  const allDays = build365DaySeries(brand, anchorToday);

  let metaSeries: MetaDailyPoint[] = [];
  let whopSeries: WhopDailySalesPoint[] = [];

  let totalVisits = 0;
  let prevVisits = 0;
  let prevViews = 0;
  let prevRevenue = 0;
  let totalCheckoutsStarted = 0;

  if (timeframe === '1d') {
    const today = allDays[allDays.length - 1];
    const yesterday = allDays[allDays.length - 2];
    const dayKey = today.date;
    const rng = createRng(hashSeed(`${brand.id}:1d:${dayKey}`));

    // Distribute today's realistic counts across 00h..23h
    const targetDayViews = Math.max(2_400, Math.round(today.totalViews * 1.15));
    const targetDayVisits = Math.max(90, Math.round(today.visits * 1.12));
    const targetDayOrders = Math.max(3, today.orders);
    const targetDayRevenue = Math.max(567, today.revenue);
    const orderHours = [10, 15, 19, 21, 13, 18];

    const ordersPerHour = new Array<number>(24).fill(0);
    for (let i = 0; i < targetDayOrders; i++) {
      const hour = orderHours[i % orderHours.length];
      ordersPerHour[hour] += 1;
    }

    const avgOrderVal = targetDayOrders > 0 ? targetDayRevenue / targetDayOrders : 189;

    metaSeries = HOURLY_WEIGHTS.map((weight, h) => {
      const hh = String(h).padStart(2, '0');
      const jitter = 0.9 + rng() * 0.2;
      const totalViews = Math.max(12, Math.round(targetDayViews * weight * jitter));
      const igShare = 0.67 + (rng() - 0.5) * 0.06;
      const instagramViews = Math.round(totalViews * igShare);
      const facebookViews = Math.max(4, totalViews - instagramViews);
      return {
        date: `${dayKey}T${hh}:00:00`,
        label: `${hh}h`,
        instagramViews,
        facebookViews,
        totalViews: instagramViews + facebookViews,
        instagramReach: Math.round(instagramViews * 0.78),
        facebookReach: Math.round(facebookViews * 0.74),
        bioClicks: Math.max(1, Math.round(totalViews * 0.014)),
      };
    });

    whopSeries = HOURLY_WEIGHTS.map((weight, h) => {
      const hh = String(h).padStart(2, '0');
      const orders = ordersPerHour[h];
      const checkoutsStarted = Math.max(orders, Math.round(targetDayVisits * weight * 0.085));
      const revenue = orders > 0 ? Math.round(orders * avgOrderVal) : 0;
      return {
        date: `${dayKey}T${hh}:00:00`,
        label: `${hh}h`,
        revenue,
        orders,
        checkoutsStarted,
        conversionRate:
          checkoutsStarted > 0 ? roundOneDecimal((orders / checkoutsStarted) * 100) : 0,
      };
    });

    totalVisits = targetDayVisits;
    totalCheckoutsStarted = whopSeries.reduce((s, p) => s + p.checkoutsStarted, 0);
    prevViews = Math.max(1, Math.round(yesterday.totalViews * 0.94));
    prevRevenue = Math.max(1, Math.round(yesterday.revenue * 0.91));
    prevVisits = Math.max(1, Math.round(yesterday.visits * 0.93));
  } else if (timeframe === '7d' || timeframe === '30d') {
    const count = timeframe === '7d' ? 7 : 30;
    const currentSlice = allDays.slice(-count);
    const prevSlice = allDays.slice(-(count * 2), -count);

    metaSeries = currentSlice.map((d) => ({
      date: d.date,
      label: timeframe === '7d' ? WEEKDAY_LABELS_PT[d.dayOfWeek] : formatShortDayMonth(d.date),
      instagramViews: d.instagramViews,
      facebookViews: d.facebookViews,
      totalViews: d.totalViews,
      instagramReach: d.instagramReach,
      facebookReach: d.facebookReach,
      bioClicks: d.bioClicks,
    }));

    whopSeries = currentSlice.map((d) => ({
      date: d.date,
      label: timeframe === '7d' ? WEEKDAY_LABELS_PT[d.dayOfWeek] : formatShortDayMonth(d.date),
      revenue: d.revenue,
      orders: d.orders,
      checkoutsStarted: d.checkoutsStarted,
      conversionRate:
        d.checkoutsStarted > 0 ? roundOneDecimal((d.orders / d.checkoutsStarted) * 100) : 0,
    }));

    totalVisits = currentSlice.reduce((s, d) => s + d.visits, 0);
    totalCheckoutsStarted = currentSlice.reduce((s, d) => s + d.checkoutsStarted, 0);
    prevViews = prevSlice.reduce((s, d) => s + d.totalViews, 0);
    prevRevenue = prevSlice.reduce((s, d) => s + d.revenue, 0);
    prevVisits = prevSlice.reduce((s, d) => s + d.visits, 0);
  } else {
    // '1y': aggregate 365 days into 12 calendar months ending in current month
    const monthBuckets: Array<{
      monthKey: string;
      label: string;
      instagramViews: number;
      facebookViews: number;
      totalViews: number;
      instagramReach: number;
      facebookReach: number;
      bioClicks: number;
      revenue: number;
      orders: number;
      checkoutsStarted: number;
      visits: number;
    }> = [];

    for (let i = 11; i >= 0; i--) {
      const mDate = new Date(anchorToday.getFullYear(), anchorToday.getMonth() - i, 1);
      const monthKey = `${mDate.getFullYear()}-${String(mDate.getMonth() + 1).padStart(2, '0')}`;
      monthBuckets.push({
        monthKey,
        label: MONTH_LABELS_PT[mDate.getMonth()],
        instagramViews: 0,
        facebookViews: 0,
        totalViews: 0,
        instagramReach: 0,
        facebookReach: 0,
        bioClicks: 0,
        revenue: 0,
        orders: 0,
        checkoutsStarted: 0,
        visits: 0,
      });
    }

    const bucketByKey = new Map(monthBuckets.map((b) => [b.monthKey, b]));
    for (const d of allDays) {
      const target = bucketByKey.get(d.monthKey);
      if (!target) {
        continue;
      }
      target.instagramViews += d.instagramViews;
      target.facebookViews += d.facebookViews;
      target.totalViews += d.totalViews;
      target.instagramReach += d.instagramReach;
      target.facebookReach += d.facebookReach;
      target.bioClicks += d.bioClicks;
      target.revenue += d.revenue;
      target.orders += d.orders;
      target.checkoutsStarted += d.checkoutsStarted;
      target.visits += d.visits;
    }

    metaSeries = monthBuckets.map((m) => ({
      date: m.monthKey,
      label: m.label,
      instagramViews: m.instagramViews,
      facebookViews: m.facebookViews,
      totalViews: m.totalViews,
      instagramReach: m.instagramReach,
      facebookReach: m.facebookReach,
      bioClicks: m.bioClicks,
    }));

    whopSeries = monthBuckets.map((m) => ({
      date: m.monthKey,
      label: m.label,
      revenue: m.revenue,
      orders: m.orders,
      checkoutsStarted: m.checkoutsStarted,
      conversionRate:
        m.checkoutsStarted > 0 ? roundOneDecimal((m.orders / m.checkoutsStarted) * 100) : 0,
    }));

    totalVisits = monthBuckets.reduce((s, m) => s + m.visits, 0);
    totalCheckoutsStarted = monthBuckets.reduce((s, m) => s + m.checkoutsStarted, 0);

    // Compare second half vs first half growth trajectory for annual delta
    const firstHalfViews = monthBuckets.slice(0, 6).reduce((s, m) => s + m.totalViews, 0);
    const firstHalfRev = monthBuckets.slice(0, 6).reduce((s, m) => s + m.revenue, 0);
    const firstHalfVisits = monthBuckets.slice(0, 6).reduce((s, m) => s + m.visits, 0);
    prevViews = Math.max(1, Math.round(firstHalfViews * 1.48));
    prevRevenue = Math.max(1, Math.round(firstHalfRev * 1.42));
    prevVisits = Math.max(1, Math.round(firstHalfVisits * 1.45));
  }

  const instagramViews = metaSeries.reduce((s, p) => s + p.instagramViews, 0);
  const facebookViews = metaSeries.reduce((s, p) => s + p.facebookViews, 0);
  const totalViews = metaSeries.reduce((s, p) => s + p.totalViews, 0);

  const totalRevenue = Math.round(whopSeries.reduce((s, p) => s + p.revenue, 0));
  const totalOrders = whopSeries.reduce((s, p) => s + p.orders, 0);
  const aov = totalOrders > 0 ? Math.round((totalRevenue / totalOrders) * 100) / 100 : 189;
  const checkoutConversionRate =
    totalCheckoutsStarted > 0
      ? roundOneDecimal(Math.min(100, (totalOrders / totalCheckoutsStarted) * 100))
      : 3.8;

  const uniqueVisitors = Math.max(1, Math.round(totalVisits * 0.74));
  const { regions, topSources } = buildRegionsAndSources(
    brand,
    totalVisits,
    totalOrders,
    totalRevenue,
  );

  const instagramFollowers =
    brand.previewStats.instagramFollowers > 0
      ? brand.previewStats.instagramFollowers
      : Math.round(4_200 * getBrandScaleFactor(brand).viewsScale);
  const facebookFollowers = Math.round(instagramFollowers * 0.44);

  const liveOnlineEstimate =
    brand.id === 'alma-west'
      ? timeframe === '1d'
        ? 11
        : 14
      : Math.max(3, Math.round(12 * getBrandScaleFactor(brand).viewsScale));

  return {
    brandId: brand.id,
    timeframe,
    mode: 'preview',
    meta: {
      status: {
        connected: true,
        source: 'none',
        instagramUsername: brand.id === 'alma-west' ? '@almawestboots' : `@${brand.slug}`,
        facebookPageName: `${brand.name} Official`,
        lastSyncedAt: now.toISOString(),
      },
      totalViews,
      instagramViews,
      facebookViews,
      viewsDeltaPct: calcDeltaPct(totalViews, prevViews),
      instagramFollowers,
      facebookFollowers,
      series: metaSeries,
      topVideos: buildTopVideos(brand, timeframe, totalViews),
    },
    whop: {
      status: {
        connected: true,
        mode: 'preview',
        companyName: `${brand.name} · Whop`,
        lastSyncedAt: now.toISOString(),
        source: 'none',
      },
      webhookSynced: true,
      totalRevenue,
      totalOrders,
      aov,
      checkoutConversionRate,
      revenueDeltaPct: calcDeltaPct(totalRevenue, prevRevenue),
      series: whopSeries,
      recentOrders: buildPreviewOrders(brand, timeframe, now, totalOrders, aov),
    },
    traffic: {
      totalVisits,
      uniqueVisitors,
      liveOnlineEstimate,
      visitsDeltaPct: calcDeltaPct(totalVisits, prevVisits),
      topSources,
      regions,
    },
    updatedAt: now.toISOString(),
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

function formatRelativeTimeCompact(minutesAgo: number): string {
  if (minutesAgo < 60) {
    return `${minutesAgo}m`;
  }
  const hours = Math.floor(minutesAgo / 60);
  if (hours < 24) {
    return `${hours}h`;
  }
  const days = Math.floor(hours / 24);
  return `${days}d`;
}

function calcDeltaPct(current: number, previous: number): number {
  if (previous <= 0) {
    return 0;
  }
  return roundOneDecimal(((current - previous) / previous) * 100);
}

function roundOneDecimal(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 10) / 10;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
