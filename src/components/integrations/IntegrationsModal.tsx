'use client';

import * as React from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Code2,
  Copy,
  Eye,
  EyeOff,
  Globe2,
  HelpCircle,
  Info,
  KeyRound,
  Link2,
  Loader2,
  Radio,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Webhook,
} from 'lucide-react';
import type {
  BrandUrlsPatch,
  DataMode,
  MetaConfigStatus,
  WhopConfigStatus,
} from '@/lib/types';
import { cn } from '@/lib/utils';
import { CountryFlag } from '@/components/ui/CountryFlag';
import {
  FacebookLogo,
  InstagramLogo,
  WhopLogo,
} from '@/components/icons/BrandLogos';
import {
  MinimalSectionGroup,
  MinimalStatusPill,
} from '@/components/ui/MinimalCard';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/primitives';
import type {
  SyncWhopOptions,
  SyncWhopResult,
  WhopSyncFeedback,
} from '@/hooks/useWorkspace';

export type IntegrationsTab = 'whop' | 'meta' | 'traffic';

export interface IntegrationsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultTab?: IntegrationsTab;
  whopStatus: WhopConfigStatus;
  dataMode: DataMode;
  activeBrandId: string;
  activeBrandName: string;
  activeBrandLogoImage?: string;
  activeBrandCompanyId?: string;
  activeBrandUrls?: {
    siteUrl?: string;
    whopProductUrl?: string;
    instagramUrl?: string;
    facebookUrl?: string;
  };
  isSyncingWhop: boolean;
  whopSyncFeedback: WhopSyncFeedback | null;
  onChangeDataMode: (mode: DataMode) => void;
  onSyncWhop: (options?: SyncWhopOptions) => Promise<SyncWhopResult>;
  onUpdateBrandUrls?: (brandId: string, urls: BrandUrlsPatch) => Promise<void>;
  onAnalyticsMutated?: () => void;
}

interface MetaStatusResponse extends MetaConfigStatus {
  configured?: boolean;
  hasIgAccountId?: boolean;
  hasFbPageId?: boolean;
  missingPermissions?: string[];
  warning?: string;
  igLinked?: boolean;
}

interface TestCountryOption {
  code: string;
  label: string;
}

const TEST_COUNTRIES: readonly TestCountryOption[] = [
  { code: 'BR', label: 'Brasil' },
  { code: 'US', label: 'Estados Unidos' },
  { code: 'PT', label: 'Portugal' },
  { code: 'MX', label: 'México' },
  { code: 'GB', label: 'Reino Unido' },
];

function formatSyncTimestamp(iso?: string): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function getSourceLabel(source: 'env' | 'runtime' | 'none'): string {
  switch (source) {
    case 'env':
      return '.env / Secrets';
    case 'runtime':
      return 'Salvo no servidor (KV)';
    default:
      return 'Não configurada';
  }
}

function getBrandMonogram(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'JV';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

export function IntegrationsModal({
  open,
  onOpenChange,
  defaultTab = 'whop',
  whopStatus,
  dataMode,
  activeBrandId,
  activeBrandName,
  activeBrandLogoImage,
  activeBrandCompanyId,
  activeBrandUrls,
  isSyncingWhop,
  whopSyncFeedback,
  onChangeDataMode,
  onSyncWhop,
  onUpdateBrandUrls,
  onAnalyticsMutated,
}: IntegrationsModalProps) {
  const [activeTab, setActiveTab] = React.useState<IntegrationsTab>(defaultTab);
  const [origin, setOrigin] = React.useState('http://localhost:3000');

  // Whop tab state (secrets cleared immediately on modal close)
  const [whopApiKey, setWhopApiKey] = React.useState('');
  const [whopCompanyId, setWhopCompanyId] = React.useState(
    activeBrandCompanyId ?? '',
  );
  const [showWhopKey, setShowWhopKey] = React.useState(false);
  const [switchToLiveOnSync, setSwitchToLiveOnSync] = React.useState(true);
  const [webhookSignatureEnabled, setWebhookSignatureEnabled] =
    React.useState(false);
  const [copiedWebhook, setCopiedWebhook] = React.useState(false);

  // Meta tab state (secrets cleared immediately on modal close)
  const [metaAccessToken, setMetaAccessToken] = React.useState('');
  const [igAccountId, setIgAccountId] = React.useState('');
  const [fbPageId, setFbPageId] = React.useState('');
  const [showMetaToken, setShowMetaToken] = React.useState(false);
  const [metaStatus, setMetaStatus] = React.useState<MetaStatusResponse>({
    connected: false,
    source: 'none',
    configured: false,
    hasIgAccountId: false,
    hasFbPageId: false,
    missingPermissions: [],
    warning: undefined,
    igLinked: false,
  });
  const [isSyncingMeta, setIsSyncingMeta] = React.useState(false);
  const [metaFeedback, setMetaFeedback] = React.useState<{
    synced: boolean;
    message: string;
  } | null>(null);
  const [showMetaGuide, setShowMetaGuide] = React.useState(false);

  // Site pixel / traffic tab state
  const [copiedPixel, setCopiedPixel] = React.useState(false);
  const [selectedTestCountry, setSelectedTestCountry] = React.useState('BR');
  const [isSendingPing, setIsSendingPing] = React.useState(false);
  const [pingFeedback, setPingFeedback] = React.useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  // Editable Brand URLs state (Graph, Isometric, Dashboard, Globe)
  const [siteUrlDraft, setSiteUrlDraft] = React.useState(
    activeBrandUrls?.siteUrl ?? '',
  );
  const [whopUrlDraft, setWhopUrlDraft] = React.useState(
    activeBrandUrls?.whopProductUrl ?? '',
  );
  const [instagramUrlDraft, setInstagramUrlDraft] = React.useState(
    activeBrandUrls?.instagramUrl ?? '',
  );
  const [facebookUrlDraft, setFacebookUrlDraft] = React.useState(
    activeBrandUrls?.facebookUrl ?? '',
  );
  const [savingUrlGroup, setSavingUrlGroup] = React.useState<
    IntegrationsTab | null
  >(null);
  const [savedUrlGroup, setSavedUrlGroup] = React.useState<
    IntegrationsTab | null
  >(null);

  // Sync active tab when opened
  React.useEffect(() => {
    if (open) {
      setActiveTab(defaultTab);
    }
  }, [open, defaultTab]);

  // Capture browser origin on client
  React.useEffect(() => {
    if (typeof window !== 'undefined' && window.location.origin) {
      setOrigin(window.location.origin);
    }
  }, []);

  // Security: NEVER keep raw API keys or tokens lingering in client state when closed
  React.useEffect(() => {
    if (!open) {
      setWhopApiKey('');
      setShowWhopKey(false);
      setMetaAccessToken('');
      setShowMetaToken(false);
      setCopiedWebhook(false);
      setCopiedPixel(false);
      return;
    }

    setWhopCompanyId(activeBrandCompanyId ?? '');
    setSiteUrlDraft(activeBrandUrls?.siteUrl ?? '');
    setWhopUrlDraft(activeBrandUrls?.whopProductUrl ?? '');
    setInstagramUrlDraft(activeBrandUrls?.instagramUrl ?? '');
    setFacebookUrlDraft(activeBrandUrls?.facebookUrl ?? '');
    setSavedUrlGroup(null);
    setPingFeedback(null);

    const controller = new AbortController();

    async function loadStatuses() {
      const [metaRes, webhookRes] = await Promise.all([
        fetch(
          `/api/meta/sync?brandId=${encodeURIComponent(activeBrandId)}`,
          {
            cache: 'no-store',
            signal: controller.signal,
          },
        ).catch(() => null),
        fetch('/api/whop/webhook', {
          cache: 'no-store',
          signal: controller.signal,
        }).catch(() => null),
      ]);

      if (metaRes && metaRes.ok) {
        const data = (await metaRes.json().catch(() => null)) as
          | MetaStatusResponse
          | null;
        if (data && typeof data.connected === 'boolean') {
          setMetaStatus(data);
        }
      }

      if (webhookRes && webhookRes.ok) {
        const data = (await webhookRes.json().catch(() => null)) as {
          signatureVerificationEnabled?: boolean;
        } | null;
        if (data) {
          setWebhookSignatureEnabled(Boolean(data.signatureVerificationEnabled));
        }
      }
    }

    void loadStatuses();
    return () => {
      controller.abort();
    };
  }, [
    open,
    activeBrandId,
    activeBrandCompanyId,
    activeBrandUrls?.siteUrl,
    activeBrandUrls?.whopProductUrl,
    activeBrandUrls?.instagramUrl,
    activeBrandUrls?.facebookUrl,
  ]);

  const webhookUrl = `${origin}/api/whop/webhook`;
  const pixelSnippet = `<script defer src="${origin}/api/traffic/track?format=script&brandId=${encodeURIComponent(activeBrandId)}"></script>`;

  const handleCopyText = async (
    value: string,
    kind: 'webhook' | 'pixel',
  ) => {
    try {
      await navigator.clipboard.writeText(value);
      if (kind === 'webhook') {
        setCopiedWebhook(true);
        window.setTimeout(() => setCopiedWebhook(false), 2000);
      } else {
        setCopiedPixel(true);
        window.setTimeout(() => setCopiedPixel(false), 2000);
      }
    } catch {
      // Fallback ignored if clipboard permissions are blocked
    }
  };

  /* --------------------------- Whop Handlers --------------------------- */
  const isLiveMode = dataMode === 'live';
  const isWhopConnected = whopStatus.connected;
  const hasTypedWhopKey = whopApiKey.trim().length > 0;
  const hasWhopServerCredentials =
    isWhopConnected || whopStatus.source !== 'none';
  const formattedWhopSync = formatSyncTimestamp(whopStatus.lastSyncedAt);
  const whopFeedbackMsg =
    whopSyncFeedback?.message ?? whopStatus.error ?? null;
  const whopFeedbackSuccess = Boolean(
    whopSyncFeedback?.synced && !whopStatus.error,
  );

  const handleWhopSubmit = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    const result = await onSyncWhop({
      apiKey: whopApiKey.trim() || undefined,
      companyId: whopCompanyId.trim() || undefined,
      brandId: activeBrandId,
      switchToLive: switchToLiveOnSync,
    });
    if (result.synced) {
      setWhopApiKey('');
      setShowWhopKey(false);
    }
    onAnalyticsMutated?.();
  };

  const handleWhopQuickSync = async () => {
    await onSyncWhop({
      companyId: whopCompanyId.trim() || undefined,
      brandId: activeBrandId,
    });
    onAnalyticsMutated?.();
  };

  const handleClearWhopKey = async () => {
    await onSyncWhop({ clearKey: true });
    setWhopApiKey('');
    setShowWhopKey(false);
    onAnalyticsMutated?.();
  };

  /* --------------------------- Meta Handlers --------------------------- */
  const isMetaConnected = metaStatus.connected;
  const hasMetaServerCredentials =
    isMetaConnected ||
    Boolean(metaStatus.configured) ||
    metaStatus.source !== 'none';
  const formattedMetaSync = formatSyncTimestamp(metaStatus.lastSyncedAt);
  const metaFeedbackMsg = metaFeedback?.message ?? metaStatus.error ?? null;
  const metaFeedbackSuccess = Boolean(
    metaFeedback?.synced && !metaStatus.error,
  );

  const metaAccountLabel = React.useMemo(() => {
    const parts: string[] = [];
    if (metaStatus.instagramUsername) {
      parts.push(
        metaStatus.instagramUsername.startsWith('@')
          ? metaStatus.instagramUsername
          : `@${metaStatus.instagramUsername}`,
      );
    }
    if (metaStatus.facebookPageName) {
      parts.push(metaStatus.facebookPageName);
    }
    if (parts.length > 0) return parts.join(' · ');
    return activeBrandName;
  }, [metaStatus.instagramUsername, metaStatus.facebookPageName, activeBrandName]);

  const handleMetaSubmit = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    setIsSyncingMeta(true);
    setMetaFeedback(null);

    try {
      const body: Record<string, unknown> = { brandId: activeBrandId };
      if (metaAccessToken.trim()) {
        body.accessToken = metaAccessToken.trim();
      }
      if (igAccountId.trim()) {
        body.igAccountId = igAccountId.trim();
      }
      if (fbPageId.trim()) {
        body.fbPageId = fbPageId.trim();
      }

      const response = await fetch('/api/meta/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        synced?: boolean;
        message?: string;
        error?: string;
        status?: MetaConfigStatus;
        configured?: boolean;
        hasIgAccountId?: boolean;
        hasFbPageId?: boolean;
        missingPermissions?: string[];
        warning?: string;
        igLinked?: boolean;
      };

      const synced = Boolean(payload.synced);
      const message =
        payload.message ??
        payload.error ??
        (synced
          ? 'Meta sincronizada com sucesso.'
          : 'Não foi possível sincronizar a Meta.');

      if (payload.status) {
        setMetaStatus({
          ...payload.status,
          configured: payload.configured ?? synced,
          hasIgAccountId: payload.hasIgAccountId,
          hasFbPageId: payload.hasFbPageId,
          missingPermissions: payload.missingPermissions ?? [],
          warning: payload.warning,
          igLinked: payload.igLinked,
        });
      }

      setMetaFeedback({ synced, message });
      if (synced) {
        setMetaAccessToken('');
        setShowMetaToken(false);
      }
      onAnalyticsMutated?.();
    } catch {
      setMetaFeedback({
        synced: false,
        message: 'Erro de conexão ao sincronizar a Meta Graph API.',
      });
    } finally {
      setIsSyncingMeta(false);
    }
  };

  const handleClearMetaToken = async () => {
    setIsSyncingMeta(true);
    try {
      const response = await fetch('/api/meta/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brandId: activeBrandId, clearKey: true }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        message?: string;
        status?: MetaConfigStatus;
        configured?: boolean;
        hasIgAccountId?: boolean;
        hasFbPageId?: boolean;
      };

      setMetaAccessToken('');
      setShowMetaToken(false);
      setMetaStatus({
        connected: false,
        source: payload.status?.source ?? 'none',
        configured: Boolean(payload.configured),
        hasIgAccountId: Boolean(payload.hasIgAccountId),
        hasFbPageId: Boolean(payload.hasFbPageId),
        missingPermissions: [],
        warning: undefined,
        igLinked: false,
      });
      setMetaFeedback({
        synced: false,
        message:
          payload.message ?? 'Token Meta removido da memória do servidor.',
      });
      onAnalyticsMutated?.();
    } catch {
      setMetaFeedback({
        synced: false,
        message: 'Não foi possível remover o token Meta agora.',
      });
    } finally {
      setIsSyncingMeta(false);
    }
  };

  /* ------------------------- Traffic Ping Handler ------------------------- */
  const handleSendTestPing = async () => {
    setIsSendingPing(true);
    setPingFeedback(null);

    try {
      const response = await fetch('/api/traffic/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brandId: activeBrandId,
          countryCode: selectedTestCountry,
          source: 'Instagram',
          event: 'pageview',
        }),
      });

      if (!response.ok) {
        setPingFeedback({
          ok: false,
          message: 'Não foi possível registrar a visita de teste.',
        });
        return;
      }

      const country =
        TEST_COUNTRIES.find((c) => c.code === selectedTestCountry)?.label ??
        selectedTestCountry;
      const clock = new Intl.DateTimeFormat('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).format(new Date());

      setPingFeedback({
        ok: true,
        message: `Visita registrada em ${country} (${selectedTestCountry}) às ${clock}. O Globo 3D já foi atualizado.`,
      });
      onAnalyticsMutated?.();
    } catch {
      setPingFeedback({
        ok: false,
        message: 'Erro de conexão ao enviar visita de teste.',
      });
    } finally {
      setIsSendingPing(false);
    }
  };

  /* ------------------------- Brand URLs Handler ------------------------- */
  const handleSaveBrandUrls = async (
    group: IntegrationsTab,
    patch: BrandUrlsPatch,
  ) => {
    if (!onUpdateBrandUrls) return;
    setSavingUrlGroup(group);
    setSavedUrlGroup(null);
    try {
      await onUpdateBrandUrls(activeBrandId, patch);
      setSavedUrlGroup(group);
      window.setTimeout(() => {
        setSavedUrlGroup((prev) => (prev === group ? null : prev));
      }, 2400);
    } finally {
      setSavingUrlGroup(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] max-w-[580px] flex-col overflow-hidden rounded-[22px] border border-slate-900/[0.08] bg-white p-0 text-[#141519] shadow-[0_24px_64px_rgba(14,32,96,0.18)]">
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-5 pb-6">
          <DialogHeader className="pr-8">
            <div className="flex items-center gap-3">
              <div
                className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-900/[0.08] bg-slate-50"
                style={{
                  backgroundColor: activeBrandLogoImage ? '#1D1714' : '#141519',
                }}
              >
                {activeBrandLogoImage ? (
                  <img
                    src={activeBrandLogoImage}
                    alt={activeBrandName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="text-[11px] font-semibold tracking-tight text-white">
                    {getBrandMonogram(activeBrandName)}
                  </span>
                )}
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <DialogTitle className="text-[19px] font-semibold tracking-[-0.03em] text-[#141519]">
                    Integrações · {activeBrandName}
                  </DialogTitle>
                  <MinimalStatusPill tone={isLiveMode ? 'blue' : 'amber'} dot>
                    {isLiveMode ? 'Modo Real' : 'Preview'}
                  </MinimalStatusPill>
                </div>
                <DialogDescription className="mt-0.5 text-[12.5px] leading-snug text-slate-500">
                  Conecte Whop, Meta (Facebook &amp; Instagram) e o Pixel do
                  site em uma única central limpa.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <Tabs
            value={activeTab}
            onValueChange={(value) => setActiveTab(value as IntegrationsTab)}
            className="mt-4"
          >
            <TabsList className="grid w-full grid-cols-3 rounded-full border border-slate-900/[0.06] bg-slate-100/85 p-1">
              <TabsTrigger
                value="whop"
                className="gap-1.5 rounded-full py-1.5 text-[12px] font-medium data-[state=active]:bg-white data-[state=active]:font-semibold data-[state=active]:text-[#141519] data-[state=active]:shadow-[0_2px_8px_rgba(14,32,96,0.08)]"
              >
                <WhopLogo variant="badge" size={18} />
                <span>Whop</span>
              </TabsTrigger>
              <TabsTrigger
                value="meta"
                className="gap-1.5 rounded-full py-1.5 text-[12px] font-medium data-[state=active]:bg-white data-[state=active]:font-semibold data-[state=active]:text-[#141519] data-[state=active]:shadow-[0_2px_8px_rgba(14,32,96,0.08)]"
              >
                <span className="inline-flex items-center gap-1">
                  <InstagramLogo size={16} />
                  <FacebookLogo size={16} />
                </span>
                <span>Meta</span>
              </TabsTrigger>
              <TabsTrigger
                value="traffic"
                className="gap-1.5 rounded-full py-1.5 text-[12px] font-medium data-[state=active]:bg-white data-[state=active]:font-semibold data-[state=active]:text-[#141519] data-[state=active]:shadow-[0_2px_8px_rgba(14,32,96,0.08)]"
              >
                <Globe2 className="h-3.5 w-3.5 text-[#2052E8]" />
                <span>Pixel Globo</span>
              </TabsTrigger>
            </TabsList>

            {/* ==================== TAB 1: WHOP ==================== */}
            <TabsContent value="whop" className="mt-4 space-y-3.5">
              {/* Data Mode Switcher */}
              <div className="rounded-[16px] border border-slate-900/[0.06] bg-slate-50/70 p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.11em] text-slate-400">
                      Modo de Dados
                    </p>
                    <p className="mt-0.5 text-[12.5px] font-medium text-[#141519]">
                      {isLiveMode
                        ? 'Modo Real ativo ($0 inicial ou dados Whop/Meta)'
                        : 'Modo Preview ativo ($10,450 · 142.8K views)'}
                    </p>
                  </div>
                  <Switch
                    aria-label="Alternar entre Modo Preview e Modo Real"
                    checked={isLiveMode}
                    onCheckedChange={(checked) =>
                      onChangeDataMode(checked ? 'live' : 'preview')
                    }
                  />
                </div>

                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onChangeDataMode('preview')}
                    className={cn(
                      'cursor-pointer rounded-[12px] border px-3 py-2 text-left transition-all',
                      !isLiveMode
                        ? 'border-slate-900/[0.12] bg-white text-[#141519] shadow-[0_2px_8px_rgba(14,32,96,0.06)]'
                        : 'border-slate-900/[0.05] bg-white/60 text-slate-500 hover:bg-white hover:text-[#141519]',
                    )}
                  >
                    <div className="flex items-center gap-1.5 text-[12px] font-semibold">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#D98218]" />
                      <span>Modo Preview</span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                      $10,450 · 142.8K views
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => onChangeDataMode('live')}
                    className={cn(
                      'cursor-pointer rounded-[12px] border px-3 py-2 text-left transition-all',
                      isLiveMode
                        ? 'border-slate-900/[0.12] bg-white text-[#141519] shadow-[0_2px_8px_rgba(14,32,96,0.06)]'
                        : 'border-slate-900/[0.05] bg-white/60 text-slate-500 hover:bg-white hover:text-[#141519]',
                    )}
                  >
                    <div className="flex items-center gap-1.5 text-[12px] font-semibold">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#2052E8]" />
                      <span>Modo Real</span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                      $0 inicial / APIs ao vivo
                    </p>
                  </button>
                </div>
              </div>

              {/* Whop Connection Status Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-slate-900/[0.06] bg-white px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <WhopLogo variant="badge" size={20} />
                  <MinimalStatusPill
                    tone={isWhopConnected ? 'green' : 'amber'}
                    dot
                  >
                    {isWhopConnected ? 'Whop Conectada' : 'Aguardando chave'}
                  </MinimalStatusPill>
                  <span className="text-[12.5px] font-medium text-[#141519]">
                    {isWhopConnected
                      ? (whopStatus.companyName ?? activeBrandName)
                      : activeBrandName}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-slate-400 tabular-nums">
                  <span>{getSourceLabel(whopStatus.source)}</span>
                  {formattedWhopSync ? (
                    <>
                      <span>·</span>
                      <span>Sync {formattedWhopSync}</span>
                    </>
                  ) : null}
                </div>
              </div>

              {whopFeedbackMsg ? (
                <div
                  role="status"
                  className={cn(
                    'flex items-start gap-2 rounded-[14px] border px-3.5 py-2.5 text-[12px] leading-snug',
                    whopFeedbackSuccess
                      ? 'border-[#147A4B]/20 bg-[#EAF7F0]/60 text-[#141519]'
                      : 'border-[#C4325B]/20 bg-[#FDECEF]/60 text-[#141519]',
                  )}
                >
                  {whopFeedbackSuccess ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#147A4B]" />
                  ) : (
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C4325B]" />
                  )}
                  <span>{whopFeedbackMsg}</span>
                </div>
              ) : null}

              {/* Whop Credentials Form */}
              <form onSubmit={handleWhopSubmit} className="space-y-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <Label
                      htmlFor="integrations-whop-key"
                      className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500"
                    >
                      WHOP_API_KEY
                    </Label>
                    <span className="inline-flex items-center gap-1 text-[10.5px] text-slate-400">
                      <ShieldCheck className="h-3 w-3 text-[#147A4B]" />
                      Apenas memória do servidor
                    </span>
                  </div>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <Input
                      id="integrations-whop-key"
                      type={showWhopKey ? 'text' : 'password'}
                      value={whopApiKey}
                      onChange={(e) => setWhopApiKey(e.target.value)}
                      placeholder={
                        hasWhopServerCredentials
                          ? 'Chave ativa no servidor (digite para substituir)'
                          : 'whop_...'
                      }
                      autoComplete="off"
                      spellCheck={false}
                      disabled={isSyncingWhop}
                      className="rounded-[12px] border-slate-900/[0.09] bg-slate-50/70 pl-8 pr-9 font-mono text-[12px] focus-visible:bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowWhopKey((prev) => !prev)}
                      aria-label={
                        showWhopKey ? 'Ocultar chave' : 'Mostrar chave'
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded p-1 text-slate-400 transition-colors hover:text-[#141519]"
                    >
                      {showWhopKey ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <Label
                    htmlFor="integrations-whop-company"
                    className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500"
                  >
                    Company ID{' '}
                    <span className="font-normal lowercase text-slate-400">
                      (opcional)
                    </span>
                  </Label>
                  <Input
                    id="integrations-whop-company"
                    type="text"
                    value={whopCompanyId}
                    onChange={(e) => setWhopCompanyId(e.target.value)}
                    placeholder="biz_..."
                    autoComplete="off"
                    spellCheck={false}
                    disabled={isSyncingWhop}
                    className="rounded-[12px] border-slate-900/[0.09] bg-slate-50/70 font-mono text-[12px] focus-visible:bg-white"
                  />
                </div>

                <label className="flex cursor-pointer items-center justify-between gap-3 rounded-[12px] border border-slate-900/[0.06] bg-slate-50/60 px-3 py-2">
                  <span className="text-[12px] text-slate-600">
                    Ativar Modo Real automaticamente após sincronizar
                  </span>
                  <Switch
                    checked={switchToLiveOnSync}
                    onCheckedChange={setSwitchToLiveOnSync}
                    disabled={isSyncingWhop}
                  />
                </label>

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <Button
                    type="submit"
                    variant="default"
                    disabled={isSyncingWhop}
                    className="flex-1 rounded-full bg-[#141519] hover:bg-[#23262F]"
                  >
                    <RefreshCw
                      className={cn(
                        'h-3.5 w-3.5',
                        isSyncingWhop && 'animate-spin',
                      )}
                    />
                    {isSyncingWhop
                      ? 'Sincronizando...'
                      : hasTypedWhopKey
                        ? 'Conectar & Sincronizar Whop'
                        : 'Sincronizar Whop'}
                  </Button>

                  {hasWhopServerCredentials && hasTypedWhopKey ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        void handleWhopQuickSync();
                      }}
                      disabled={isSyncingWhop}
                      className="rounded-full"
                    >
                      Sincronizar atual
                    </Button>
                  ) : null}

                  {isWhopConnected || whopStatus.source === 'runtime' ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        void handleClearWhopKey();
                      }}
                      disabled={isSyncingWhop}
                      className="rounded-full text-slate-500 hover:bg-[#FDECEF] hover:text-[#C4325B]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remover chave
                    </Button>
                  ) : null}
                </div>
              </form>

              {/* Webhook Automático do Site */}
              <MinimalSectionGroup
                title="WEBHOOK AUTOMÁTICO DO SITE"
                rightSlot={
                  <MinimalStatusPill
                    tone={webhookSignatureEnabled ? 'green' : 'blue'}
                    dot
                  >
                    {webhookSignatureEnabled
                      ? 'HMAC Verificado'
                      : 'Pronto p/ Whop'}
                  </MinimalStatusPill>
                }
                divided={false}
              >
                <div className="space-y-2.5 p-3.5">
                  <div className="flex items-center justify-between gap-2 rounded-[12px] border border-slate-900/[0.06] bg-slate-50/80 px-3 py-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <Webhook className="h-3.5 w-3.5 shrink-0 text-[#147A4B]" />
                      <code className="truncate font-mono text-[11.5px] text-[#141519]">
                        {webhookUrl}
                      </code>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void handleCopyText(webhookUrl, 'webhook');
                      }}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border border-slate-900/[0.08] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#141519] transition-colors hover:bg-slate-50"
                    >
                      {copiedWebhook ? (
                        <>
                          <Check className="h-3 w-3 text-[#147A4B]" />
                          <span>Copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3 text-slate-500" />
                          <span>Copiar</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-[11.5px] leading-relaxed text-slate-500">
                    Cole este endpoint no painel de Webhooks da Whop: eventos{' '}
                    <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[10.5px] text-slate-700">
                      payment.succeeded
                    </code>{' '}
                    e{' '}
                    <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[10.5px] text-slate-700">
                      membership.went_valid
                    </code>{' '}
                    sincronizam cada finalização de compra automaticamente.
                  </p>
                </div>
              </MinimalSectionGroup>

              {/* Brand Whop Checkout URL */}
              {onUpdateBrandUrls ? (
                <MinimalSectionGroup
                  title="URL DA MARCA · CHECKOUT WHOP"
                  meta="Mapa · Isométrica · Dashboard"
                  divided={false}
                >
                  <div className="flex flex-col gap-2 p-3.5 sm:flex-row sm:items-center">
                    <div className="relative flex-1">
                      <Link2 className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <Input
                        id="integrations-whop-url"
                        type="url"
                        value={whopUrlDraft}
                        onChange={(e) => setWhopUrlDraft(e.target.value)}
                        placeholder="https://whop.com/sua-marca"
                        className="rounded-[12px] border-slate-900/[0.09] bg-slate-50/70 pl-8 text-[12px] focus-visible:bg-white"
                      />
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={savingUrlGroup === 'whop'}
                      onClick={() => {
                        void handleSaveBrandUrls('whop', {
                          whopProductUrl: whopUrlDraft.trim(),
                        });
                      }}
                      className="shrink-0 rounded-full"
                    >
                      {savedUrlGroup === 'whop' ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#147A4B]" />
                          <span>Salvo</span>
                        </>
                      ) : savingUrlGroup === 'whop' ? (
                        <span>Salvando...</span>
                      ) : (
                        <span>Salvar URL</span>
                      )}
                    </Button>
                  </div>
                </MinimalSectionGroup>
              ) : null}
            </TabsContent>

            {/* ==================== TAB 2: META FB/IG ==================== */}
            <TabsContent value="meta" className="mt-4 space-y-3.5">
              {/* Connection status badge */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-slate-900/[0.06] bg-white px-3.5 py-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="inline-flex shrink-0 items-center gap-1">
                    <InstagramLogo size={16} />
                    <FacebookLogo size={16} />
                  </span>
                  <MinimalStatusPill
                    tone={isMetaConnected ? 'green' : 'amber'}
                    dot
                  >
                    {isMetaConnected ? 'Meta Conectada' : 'Aguardando token'}
                  </MinimalStatusPill>
                  <span className="truncate text-[12.5px] font-medium text-[#141519]">
                    {metaAccountLabel}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-slate-400 tabular-nums">
                  <span>{getSourceLabel(metaStatus.source)}</span>
                  {formattedMetaSync ? (
                    <>
                      <span>·</span>
                      <span>Sync {formattedMetaSync}</span>
                    </>
                  ) : null}
                </div>
              </div>

              {metaFeedbackMsg &&
              !(isMetaConnected && metaStatus.warning && metaFeedbackMsg === metaStatus.warning) ? (
                <div
                  role="status"
                  className={cn(
                    'flex items-start gap-2 rounded-[14px] border px-3.5 py-2.5 text-[12px] leading-snug',
                    metaFeedbackSuccess
                      ? 'border-[#2052E8]/20 bg-[#EEF4FF]/70 text-[#141519]'
                      : 'border-[#C4325B]/20 bg-[#FDECEF]/60 text-[#141519]',
                  )}
                >
                  {metaFeedbackSuccess ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2052E8]" />
                  ) : (
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C4325B]" />
                  )}
                  <span>{metaFeedbackMsg}</span>
                </div>
              ) : null}

              {/* Diagnostic Alert: Missing Permissions or Unlinked Instagram */}
              {isMetaConnected &&
              (Boolean(metaStatus.warning) ||
                (metaStatus.missingPermissions &&
                  metaStatus.missingPermissions.length > 0) ||
                metaStatus.igLinked === false) ? (
                <div
                  role="alert"
                  className="space-y-2 rounded-[14px] border border-[#D98218]/25 bg-[#FEF6E6]/85 px-3.5 py-3 text-[12px] leading-snug text-[#141519]"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B4690E]" />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-[#7C4706]">
                          Diagnóstico da conexão Meta
                        </span>
                        {metaStatus.igLinked === false ? (
                          <MinimalStatusPill tone="amber">
                            IG não vinculado
                          </MinimalStatusPill>
                        ) : null}
                      </div>
                      <p className="text-[11.5px] leading-relaxed text-slate-700">
                        {metaStatus.warning ??
                          (metaStatus.missingPermissions &&
                          metaStatus.missingPermissions.length > 0
                            ? `O token atual está sem as permissões necessárias (${metaStatus.missingPermissions.join(', ')}) para ler visualizações.`
                            : 'Instagram ainda não está vinculado à Página do Facebook selecionada.')}
                      </p>
                    </div>
                  </div>

                  {metaStatus.missingPermissions &&
                  metaStatus.missingPermissions.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5 pl-6">
                      <span className="text-[10.5px] font-medium text-slate-500">
                        Permissões ausentes:
                      </span>
                      {metaStatus.missingPermissions.map((perm) => (
                        <code
                          key={perm}
                          className="rounded-md border border-[#D98218]/25 bg-white/90 px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#9A5508]"
                        >
                          {perm}
                        </code>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}

              <form onSubmit={handleMetaSubmit} className="space-y-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <Label
                      htmlFor="integrations-meta-token"
                      className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500"
                    >
                      META_ACCESS_TOKEN
                    </Label>
                    <span className="inline-flex items-center gap-1 text-[10.5px] text-slate-400">
                      <ShieldCheck className="h-3 w-3 text-[#2052E8]" />
                      Salvo no servidor / Cloudflare KV
                    </span>
                  </div>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <Input
                      id="integrations-meta-token"
                      type={showMetaToken ? 'text' : 'password'}
                      value={metaAccessToken}
                      onChange={(e) => setMetaAccessToken(e.target.value)}
                      placeholder={
                        hasMetaServerCredentials
                          ? 'Token ativo no servidor (digite para substituir)'
                          : 'IGAA... (Instagram direto) ou EAA... (Meta)'
                      }
                      autoComplete="off"
                      spellCheck={false}
                      disabled={isSyncingMeta}
                      className="rounded-[12px] border-slate-900/[0.09] bg-slate-50/70 pl-8 pr-9 font-mono text-[12px] focus-visible:bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowMetaToken((prev) => !prev)}
                      aria-label={
                        showMetaToken ? 'Ocultar token' : 'Mostrar token'
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded p-1 text-slate-400 transition-colors hover:text-[#141519]"
                    >
                      {showMetaToken ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label
                      htmlFor="integrations-ig-id"
                      className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500"
                    >
                      Instagram Business ID
                    </Label>
                    <Input
                      id="integrations-ig-id"
                      type="text"
                      value={igAccountId}
                      onChange={(e) => setIgAccountId(e.target.value)}
                      placeholder={
                        metaStatus.hasIgAccountId
                          ? 'Configurado no servidor'
                          : '178414...'
                      }
                      autoComplete="off"
                      spellCheck={false}
                      disabled={isSyncingMeta}
                      className="rounded-[12px] border-slate-900/[0.09] bg-slate-50/70 font-mono text-[12px] focus-visible:bg-white"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label
                      htmlFor="integrations-fb-id"
                      className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500"
                    >
                      Facebook Page ID
                    </Label>
                    <Input
                      id="integrations-fb-id"
                      type="text"
                      value={fbPageId}
                      onChange={(e) => setFbPageId(e.target.value)}
                      placeholder={
                        metaStatus.hasFbPageId
                          ? 'Configurado no servidor'
                          : '104928...'
                      }
                      autoComplete="off"
                      spellCheck={false}
                      disabled={isSyncingMeta}
                      className="rounded-[12px] border-slate-900/[0.09] bg-slate-50/70 font-mono text-[12px] focus-visible:bg-white"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <Button
                    type="submit"
                    variant="default"
                    disabled={isSyncingMeta}
                    className="flex-1 rounded-full bg-[#141519] hover:bg-[#2052E8]"
                  >
                    <RefreshCw
                      className={cn(
                        'h-3.5 w-3.5',
                        isSyncingMeta && 'animate-spin',
                      )}
                    />
                    {isSyncingMeta
                      ? 'Sincronizando Meta...'
                      : 'Sincronizar Meta Agora'}
                  </Button>

                  {isMetaConnected ||
                  metaStatus.source === 'runtime' ||
                  metaStatus.configured ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        void handleClearMetaToken();
                      }}
                      disabled={isSyncingMeta}
                      className="rounded-full text-slate-500 hover:bg-[#FDECEF] hover:text-[#C4325B]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remover token
                    </Button>
                  ) : null}
                </div>
              </form>

              {/* Collapsible Permanent Token Guide */}
              <div className="overflow-hidden rounded-[14px] border border-slate-900/[0.07] bg-slate-50/75">
                <button
                  type="button"
                  onClick={() => setShowMetaGuide((prev) => !prev)}
                  aria-expanded={showMetaGuide}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-2.5 text-left transition-colors hover:bg-slate-100/70"
                >
                  <span className="inline-flex items-center gap-2 text-[12px] font-semibold text-[#141519]">
                    <HelpCircle className="h-3.5 w-3.5 shrink-0 text-[#2052E8]" />
                    <span>
                      Como conectar Facebook + Instagram permanentemente (Token
                      que nunca expira)
                    </span>
                  </span>
                  <ChevronDown
                    className={cn(
                      'h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150',
                      showMetaGuide && 'rotate-180 text-[#2052E8]',
                    )}
                  />
                </button>

                {showMetaGuide ? (
                  <div className="space-y-2.5 border-t border-slate-900/[0.06] bg-white/80 px-3.5 py-3 text-[11.5px] leading-relaxed text-slate-600">
                    <ol className="list-decimal space-y-1.5 pl-4">
                      <li>
                        Abra o{' '}
                        <strong className="font-semibold text-[#141519]">
                          Meta Business Suite
                        </strong>{' '}
                        →{' '}
                        <strong className="font-semibold text-[#141519]">
                          Configurações do negócio
                        </strong>{' '}
                        →{' '}
                        <strong className="font-semibold text-[#141519]">
                          Usuários do sistema
                        </strong>{' '}
                        e selecione (ou crie) um Usuário do Sistema Administrador.
                      </li>
                      <li>
                        Em{' '}
                        <strong className="font-semibold text-[#141519]">
                          Atribuir ativos
                        </strong>
                        , adicione sua{' '}
                        <strong className="font-semibold text-[#141519]">
                          Página do Facebook
                        </strong>{' '}
                        e a{' '}
                        <strong className="font-semibold text-[#141519]">
                          conta do Instagram Business
                        </strong>{' '}
                        (garanta que o Instagram esteja vinculado à Página).
                      </li>
                      <li>
                        Clique em{' '}
                        <strong className="font-semibold text-[#141519]">
                          Gerar novo token
                        </strong>
                        , escolha seu App e selecione validade{' '}
                        <strong className="font-semibold text-[#147A4B]">
                          &quot;Nunca expira&quot;
                        </strong>
                        .
                      </li>
                      <li>
                        Marque as 5 permissões obrigatórias:
                        <div className="mt-1 flex flex-wrap gap-1">
                          {[
                            'pages_show_list',
                            'pages_read_engagement',
                            'read_insights',
                            'instagram_basic',
                            'instagram_manage_insights',
                          ].map((scope) => (
                            <code
                              key={scope}
                              className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-700"
                            >
                              {scope}
                            </code>
                          ))}
                        </div>
                      </li>
                      <li>
                        Cole o token e o ID da Página acima e clique em{' '}
                        <strong className="font-semibold text-[#141519]">
                          Sincronizar Meta Agora
                        </strong>
                        . O token fica salvo permanentemente no{' '}
                        <strong className="font-semibold text-[#141519]">
                          Cloudflare KV
                        </strong>{' '}
                        e o Instagram vinculado é descoberto automaticamente.
                      </li>
                    </ol>
                  </div>
                ) : null}
              </div>

              <div className="rounded-[14px] border border-slate-900/[0.06] bg-slate-50/70 px-3.5 py-2.5">
                <p className="text-[11px] font-medium text-slate-600">
                  Permissões recomendadas na Meta Graph API (v21.0+) ou via{' '}
                  <code className="rounded bg-white px-1 py-0.5 font-mono text-[10.5px] text-slate-800">
                    .env.local
                  </code>
                  :
                </p>
                <pre className="mt-1.5 overflow-x-auto font-mono text-[10.5px] leading-relaxed text-slate-500">
                  {`META_ACCESS_TOKEN=EAAG...\nMETA_IG_ACCOUNT_ID=178414...\nMETA_FB_PAGE_ID=104928...`}
                </pre>
              </div>

              {/* Brand Social URLs (Instagram & Facebook) */}
              {onUpdateBrandUrls ? (
                <MinimalSectionGroup
                  title="URLS DA MARCA · INSTAGRAM & FACEBOOK"
                  meta="Mapa · Isométrica · Meta"
                  divided={false}
                >
                  <div className="space-y-2.5 p-3.5">
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label
                          htmlFor="integrations-ig-url"
                          className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-500"
                        >
                          Instagram URL
                        </Label>
                        <div className="relative">
                          <Link2 className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                          <Input
                            id="integrations-ig-url"
                            type="url"
                            value={instagramUrlDraft}
                            onChange={(e) =>
                              setInstagramUrlDraft(e.target.value)
                            }
                            placeholder="https://instagram.com/suamarca"
                            className="rounded-[12px] border-slate-900/[0.09] bg-slate-50/70 pl-8 text-[12px] focus-visible:bg-white"
                          />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <Label
                          htmlFor="integrations-fb-url"
                          className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-slate-500"
                        >
                          Facebook URL
                        </Label>
                        <div className="relative">
                          <Link2 className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                          <Input
                            id="integrations-fb-url"
                            type="url"
                            value={facebookUrlDraft}
                            onChange={(e) =>
                              setFacebookUrlDraft(e.target.value)
                            }
                            placeholder="https://facebook.com/suamarca"
                            className="rounded-[12px] border-slate-900/[0.09] bg-slate-50/70 pl-8 text-[12px] focus-visible:bg-white"
                          />
                        </div>
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={savingUrlGroup === 'meta'}
                        onClick={() => {
                          void handleSaveBrandUrls('meta', {
                            instagramUrl: instagramUrlDraft.trim(),
                            facebookUrl: facebookUrlDraft.trim(),
                          });
                        }}
                        className="rounded-full"
                      >
                        {savedUrlGroup === 'meta' ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[#147A4B]" />
                            <span>URLs salvas</span>
                          </>
                        ) : savingUrlGroup === 'meta' ? (
                          <span>Salvando...</span>
                        ) : (
                          <span>Salvar URLs</span>
                        )}
                      </Button>
                    </div>
                  </div>
                </MinimalSectionGroup>
              ) : null}
            </TabsContent>

            {/* ==================== TAB 3: PIXEL DE TRÁFEGO ==================== */}
            <TabsContent value="traffic" className="mt-4 space-y-3.5">
              <MinimalSectionGroup
                title="SCRIPT DO PIXEL · 1 LINHA"
                rightSlot={
                  <MinimalStatusPill tone="blue" dot>
                    Auto Checkout Whop
                  </MinimalStatusPill>
                }
                divided={false}
              >
                <div className="space-y-3 p-3.5">
                  <p className="text-[12px] leading-relaxed text-slate-500">
                    Cole esta linha antes do{' '}
                    <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[10.5px] text-slate-700">
                      &lt;/head&gt;
                    </code>{' '}
                    do seu site ou loja Whop para mapear visitas no Globo
                    Mundial e cliques de checkout automaticamente.
                  </p>

                  <div className="rounded-[12px] border border-slate-900/[0.07] bg-slate-50/90 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <code className="block break-all font-mono text-[11px] leading-relaxed text-[#141519]">
                        {pixelSnippet}
                      </code>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-slate-900/[0.06] pt-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
                        <Code2 className="h-3.5 w-3.5 text-[#2052E8]" />
                        Marca vinculada:{' '}
                        <strong className="font-semibold text-slate-600">
                          {activeBrandId}
                        </strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          void handleCopyText(pixelSnippet, 'pixel');
                        }}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#141519] px-3 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#2052E8]"
                      >
                        {copiedPixel ? (
                          <>
                            <Check className="h-3 w-3" />
                            <span>Snippet copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>Copiar snippet</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </MinimalSectionGroup>

              {/* Interactive Test Ping Card */}
              <MinimalSectionGroup
                title="TESTAR TRÁFEGO NO GLOBO AO VIVO"
                meta="POST /api/traffic/track"
                divided={false}
              >
                <div className="space-y-3 p-3.5">
                  <p className="text-[12px] text-slate-500">
                    Escolha um país e envie uma visita simulada de teste para
                    validar a ingestão ao vivo no Globo 3D.
                  </p>

                  <div
                    role="radiogroup"
                    aria-label="Selecionar país para visita de teste"
                    className="flex flex-wrap items-center gap-1.5"
                  >
                    {TEST_COUNTRIES.map((country) => {
                      const selected = selectedTestCountry === country.code;
                      return (
                        <button
                          key={country.code}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => setSelectedTestCountry(country.code)}
                          className={cn(
                            'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11.5px] font-medium transition-all',
                            selected
                              ? 'border-[#2052E8] bg-[#EEF4FF] font-semibold text-[#2052E8]'
                              : 'border-slate-900/[0.08] bg-white text-slate-600 hover:border-slate-900/20 hover:text-[#141519]',
                          )}
                        >
                          <CountryFlag
                            code={country.code}
                            label={country.label}
                            size="xs"
                            shape="rect"
                          />
                          <span>{country.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="default"
                      disabled={isSendingPing}
                      onClick={() => {
                        void handleSendTestPing();
                      }}
                      className="rounded-full bg-[#141519] hover:bg-[#2052E8]"
                    >
                      {isSendingPing ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Radio className="h-3.5 w-3.5 text-[#34D399]" />
                      )}
                      <span>
                        {isSendingPing
                          ? 'Enviando visita...'
                          : `Enviar Visita de Teste (${selectedTestCountry})`}
                      </span>
                    </Button>
                  </div>

                  {pingFeedback ? (
                    <div
                      role="status"
                      className={cn(
                        'flex items-start gap-2 rounded-[12px] border px-3 py-2 text-[12px]',
                        pingFeedback.ok
                          ? 'border-[#147A4B]/20 bg-[#EAF7F0]/70 text-[#141519]'
                          : 'border-[#C4325B]/20 bg-[#FDECEF]/70 text-[#141519]',
                      )}
                    >
                      {pingFeedback.ok ? (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#147A4B]" />
                      ) : (
                        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C4325B]" />
                      )}
                      <span>{pingFeedback.message}</span>
                    </div>
                  ) : null}
                </div>
              </MinimalSectionGroup>

              {/* Brand Site / Link na Bio URL */}
              {onUpdateBrandUrls ? (
                <MinimalSectionGroup
                  title="URL DO SITE / LINK NA BIO"
                  meta="Globo · Mapa · Isométrica"
                  divided={false}
                >
                  <div className="flex flex-col gap-2 p-3.5 sm:flex-row sm:items-center">
                    <div className="relative flex-1">
                      <Link2 className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <Input
                        id="integrations-site-url"
                        type="url"
                        value={siteUrlDraft}
                        onChange={(e) => setSiteUrlDraft(e.target.value)}
                        placeholder="https://suamarca.whop.site"
                        className="rounded-[12px] border-slate-900/[0.09] bg-slate-50/70 pl-8 text-[12px] focus-visible:bg-white"
                      />
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={savingUrlGroup === 'traffic'}
                      onClick={() => {
                        void handleSaveBrandUrls('traffic', {
                          siteUrl: siteUrlDraft.trim(),
                        });
                      }}
                      className="shrink-0 rounded-full"
                    >
                      {savedUrlGroup === 'traffic' ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#147A4B]" />
                          <span>Salvo</span>
                        </>
                      ) : savingUrlGroup === 'traffic' ? (
                        <span>Salvando...</span>
                      ) : (
                        <span>Salvar URL</span>
                      )}
                    </Button>
                  </div>
                </MinimalSectionGroup>
              ) : null}
            </TabsContent>
          </Tabs>

          <DialogFooter className="mt-5 border-t border-slate-900/[0.06] pt-3.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="rounded-full"
            >
              Fechar
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default IntegrationsModal;
