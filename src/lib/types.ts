/**
 * Shared TypeScript contracts for JVRG Infinite Sky.
 * Single source of truth consumed by Wave 2 & Wave 3 modules.
 */

export type ViewMode = 'graph' | 'isometric' | 'dashboard';

/**
 * - 'live': real metrics ($0 starting baseline or live Whop API revenue/orders).
 * - 'preview': realistic mockup-v3 dataset ($10,450 revenue / 142,800 views) for visual review.
 */
export type DataMode = 'live' | 'preview';

export type AccentTone = 'coral' | 'cobalt' | 'gold' | 'rose';

/**
 * 6 exact duotone icon & pill badge families (Reference Image 8).
 */
export type DuotoneTone =
  | 'blue'
  | 'green'
  | 'purple'
  | 'orange'
  | 'navy'
  | 'cyan';

export type ObsidianNodeGroup =
  | 'brand'
  | 'product'
  | 'videos'
  | 'bio'
  | 'whop'
  | 'refs'
  | 'ideas'
  | 'skills'
  | 'other-brand';

export type ObsidianNodeKind = 'hub' | 'branch' | 'leaf' | 'brand-mini';

export type ObsidianLinkKind = 'hierarchy' | 'crosslink' | 'funnel';

export interface ObsidianGraphNode {
  id: string;
  label: string;
  group: ObsidianNodeGroup;
  tone: DuotoneTone;
  brandId: string;
  kind: ObsidianNodeKind;
  phaseId?: string;
  branchId?: string;
  metricHint?: string;
  description?: string;
  logoImage?: string;
  heroImage?: string;
  url?: string;
  degree?: number;
}

export interface ObsidianGraphLink {
  source: string;
  target: string;
  kind: ObsidianLinkKind;
}

export interface ObsidianGraphData {
  nodes: ObsidianGraphNode[];
  links: ObsidianGraphLink[];
}

export interface GraphPhysicsConfig {
  centerForce: number;
  repelForce: number;
  linkForce: number;
  linkDistance: number;
  textFadeThreshold: number;
  nodeSizeScale: number;
  linkThickness: number;
  showArrows: boolean;
  showOrphans: boolean;
}

export type GoalUnit = 'currency' | 'views' | 'count';

export type GoalBarTone = 'coral-cobalt' | 'gold-rose';

export interface GoalMetric {
  id: string;
  label: string;
  current: number;
  target: number;
  unit: GoalUnit;
  tone: GoalBarTone;
}

export interface FunnelStats {
  views: number;
  viewsTarget: number;
  bioClicks: number;
  ctr: number;
  whopSales: number;
  revenue: number;
  revenueTarget: number;
  videosPosted: number;
  instagramFollowers: number;
}

export interface WeeklyPoint {
  week: string;
  views: number;
  sales: number;
  bioClicks: number;
}

export type MediaKind = 'photo' | 'video' | 'frame';

export type MediaStatus = 'Aprovado' | 'Em análise' | 'Postado' | 'Real';

export interface MediaItem {
  id: string;
  title: string;
  caption: string;
  kind: MediaKind;
  assetPath: string;
  status?: MediaStatus;
}

export type BranchCategory =
  | 'brand'
  | 'product'
  | 'videos'
  | 'bio'
  | 'whop'
  | 'refs'
  | 'ideas'
  | 'skills';

export interface NodePosition {
  x: number;
  y: number;
}

export interface BranchItem {
  title: string;
  detail: string;
  status?: string;
}

export interface BranchNodeData {
  id: string;
  code: string;
  label: string;
  category: BranchCategory;
  tone: AccentTone;
  metricHint?: string;
  description: string;
  phaseId: string;
  position: NodePosition;
  url?: string;
  items?: BranchItem[];
}

export type PhaseNumber = '01' | '02' | '03' | '04';

export interface PhaseMetric {
  label: string;
  value: string;
}

export interface PhaseChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export interface PhaseLayer {
  id: string;
  number: PhaseNumber;
  title: string;
  subtitle: string;
  summary: string;
  tone: AccentTone;
  progress: number;
  metrics: PhaseMetric[];
  branchIds: string[];
  checklist: PhaseChecklistItem[];
}

export interface WhopOrder {
  id: string;
  productName: string;
  amount: number;
  currency: string;
  createdAt: string;
  relativeTime: string;
  brandId: string;
  customerHint?: string;
  countryCode?: string;
  countryName?: string;
  city?: string;
  source?: 'webhook' | 'api' | 'preview';
}

export type BrandStatus = 'active' | 'planning' | 'paused';

export interface BrandProject {
  id: string;
  slug: string;
  name: string;
  niche: string;
  tagline: string;
  status: BrandStatus;
  tone: AccentTone;
  logoImage?: string;
  heroImage?: string;
  hubPosition: NodePosition;
  liveStats: FunnelStats;
  previewStats: FunnelStats;
  weeklySeries: WeeklyPoint[];
  branches: BranchNodeData[];
  phases: PhaseLayer[];
  productGallery: MediaItem[];
  referenceMedia: MediaItem[];
  whopCompanyId?: string;
  whopProductUrl?: string;
  siteUrl?: string;
  instagramUrl?: string;
  facebookUrl?: string;
}

export interface BrandUrlsPatch {
  siteUrl?: string;
  whopProductUrl?: string;
  instagramUrl?: string;
  facebookUrl?: string;
}

export type WhopConfigSource = 'env' | 'runtime' | 'none';

export interface WhopConfigStatus {
  connected: boolean;
  mode: DataMode;
  companyName?: string;
  lastSyncedAt?: string;
  source: WhopConfigSource;
  error?: string;
}

export interface WorkspaceData {
  brands: BrandProject[];
  activeBrandId: string;
  dataMode: DataMode;
  whopOrders: WhopOrder[];
  whopStatus: WhopConfigStatus;
  updatedAt: string;
}

export interface CreateBrandPayload {
  name: string;
  niche: string;
  tagline?: string;
  status?: BrandStatus;
  tone?: AccentTone;
  logoImage?: string;
  heroImage?: string;
  revenueTarget?: number;
  viewsTarget?: number;
  whopCompanyId?: string;
  whopProductUrl?: string;
  siteUrl?: string;
  instagramUrl?: string;
  facebookUrl?: string;
}

/* -------------------------------------------------------------------------- */
/* v7 Analytics, Meta Graph API, Whop Time-Series & Global Traffic Contracts  */
/* -------------------------------------------------------------------------- */

export type TimeframeKey = '1d' | '7d' | '30d' | '1y';

export interface MetaDailyPoint {
  date: string;
  label: string;
  instagramViews: number;
  facebookViews: number;
  totalViews: number;
  instagramReach: number;
  facebookReach: number;
  bioClicks: number;
}

export interface MetaVideoItem {
  id: string;
  platform: 'instagram' | 'facebook';
  title: string;
  publishedAt: string;
  views: number;
  likes: number;
  permalink?: string;
}

export type MetaConfigSource = 'env' | 'runtime' | 'none';

export interface MetaConfigStatus {
  connected: boolean;
  source: MetaConfigSource;
  instagramUsername?: string;
  facebookPageName?: string;
  lastSyncedAt?: string;
  error?: string;
}

export interface WhopDailySalesPoint {
  date: string;
  label: string;
  revenue: number;
  orders: number;
  checkoutsStarted: number;
  conversionRate: number;
}

export interface RegionTrafficPoint {
  countryCode: string;
  countryName: string;
  regionLabel: string;
  lat: number;
  lng: number;
  visits: number;
  uniqueVisitors: number;
  whopCheckouts: number;
  revenue: number;
  sharePct: number;
}

export type TrafficSourceName = 'Instagram' | 'Facebook' | 'Direto' | 'Outros';

export interface TrafficSourcePoint {
  source: TrafficSourceName;
  visits: number;
  sharePct: number;
}

export type TrafficEventKind = 'pageview' | 'checkout_start' | 'checkout_complete';

export interface TrafficEventRecord {
  id: string;
  brandId: string;
  timestamp: string;
  countryCode: string;
  countryName: string;
  city?: string;
  source: TrafficSourceName;
  event: TrafficEventKind;
  path?: string;
  referrer?: string;
  visitorId?: string;
  revenue?: number;
}

export interface AnalyticsSnapshot {
  brandId: string;
  timeframe: TimeframeKey;
  mode: DataMode;
  meta: {
    status: MetaConfigStatus;
    totalViews: number;
    instagramViews: number;
    facebookViews: number;
    viewsDeltaPct: number;
    instagramFollowers: number;
    facebookFollowers: number;
    series: MetaDailyPoint[];
    topVideos: MetaVideoItem[];
  };
  whop: {
    status: WhopConfigStatus;
    webhookSynced: boolean;
    totalRevenue: number;
    totalOrders: number;
    aov: number;
    checkoutConversionRate: number;
    revenueDeltaPct: number;
    series: WhopDailySalesPoint[];
    recentOrders: WhopOrder[];
  };
  traffic: {
    totalVisits: number;
    uniqueVisitors: number;
    liveOnlineEstimate: number;
    visitsDeltaPct: number;
    topSources: TrafficSourcePoint[];
    regions: RegionTrafficPoint[];
  };
  updatedAt: string;
}

/* -------------------------------------------------------------------------- */
/* Single-Owner Cloudflare-Native Authentication Contracts                    */
/* -------------------------------------------------------------------------- */

export interface AuthSessionInfo {
  sid: string;
  createdAt: string;
  expiresAt: string;
  rememberMe: boolean;
  epoch: number;
}

export interface AuthLoginPayload {
  email: string;
  password: string;
  rememberMe?: boolean;
  turnstileToken?: string;
}

export type AuthLoginResponse =
  | {
      ok: true;
      session: AuthSessionInfo;
    }
  | {
      ok: false;
      error: string;
      retryAfterSeconds?: number;
    };

export type AuthAuditEventKind =
  | 'login_success'
  | 'login_failed'
  | 'login_rate_limited'
  | 'logout'
  | 'logout_all';

export interface AuthAuditEntry {
  id: string;
  kind: AuthAuditEventKind;
  timestamp: string;
  ipHash?: string;
  country?: string;
  userAgent?: string;
  sid?: string;
  reason?: string;
}
