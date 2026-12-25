'use client';

import * as React from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { DataMode, WhopConfigStatus } from '@/lib/types';
import { cn } from '@/lib/utils';
import { PixelMosaicBorder } from '@/components/art/PixelMosaicBorder';
import { DuotonePillBadge } from '@/components/icons/DuotonePillBadge';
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
} from '@/components/ui/primitives';
import type {
  SyncWhopOptions,
  SyncWhopResult,
  WhopSyncFeedback,
} from '@/hooks/useWorkspace';

export interface WhopConnectModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  whopStatus: WhopConfigStatus;
  dataMode: DataMode;
  activeBrandId: string;
  activeBrandName: string;
  activeBrandLogoImage?: string;
  activeBrandCompanyId?: string;
  isSyncing: boolean;
  syncFeedback: WhopSyncFeedback | null;
  onChangeDataMode: (mode: DataMode) => void;
  onSyncWhop: (options?: SyncWhopOptions) => Promise<SyncWhopResult>;
}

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

function getSourceLabel(source: WhopConfigStatus['source']): string {
  switch (source) {
    case 'env':
      return '.env.local';
    case 'runtime':
      return 'Memória do servidor';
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

export function WhopConnectModal({
  open,
  onOpenChange,
  whopStatus,
  dataMode,
  activeBrandId,
  activeBrandName,
  activeBrandLogoImage,
  activeBrandCompanyId,
  isSyncing,
  syncFeedback,
  onChangeDataMode,
  onSyncWhop,
}: WhopConnectModalProps) {
  const [apiKey, setApiKey] = React.useState('');
  const [companyId, setCompanyId] = React.useState(activeBrandCompanyId ?? '');
  const [showKey, setShowKey] = React.useState(false);
  const [switchToLiveOnSync, setSwitchToLiveOnSync] = React.useState(true);

  // Never keep raw API keys lingering in client state when closed
  React.useEffect(() => {
    if (!open) {
      setApiKey('');
      setShowKey(false);
      return;
    }
    setCompanyId(activeBrandCompanyId ?? '');
  }, [open, activeBrandCompanyId]);

  const isLiveMode = dataMode === 'live';
  const isConnected = whopStatus.connected;
  const hasTypedApiKey = apiKey.trim().length > 0;
  const hasServerCredentials = isConnected || whopStatus.source !== 'none';
  const formattedLastSync = formatSyncTimestamp(whopStatus.lastSyncedAt);
  const statusCompanyLabel = isConnected
    ? (whopStatus.companyName ?? activeBrandName)
    : `${activeBrandName} · ${isLiveMode ? 'Modo Real' : 'Preview'}`;

  const feedbackMessage = syncFeedback?.message ?? whopStatus.error ?? null;
  const feedbackIsSuccess = Boolean(syncFeedback?.synced && !whopStatus.error);

  const handleConnectSubmit = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    const result = await onSyncWhop({
      apiKey: apiKey.trim() || undefined,
      companyId: companyId.trim() || undefined,
      brandId: activeBrandId,
      switchToLive: switchToLiveOnSync,
    });
    if (result.synced) {
      setApiKey('');
      setShowKey(false);
    }
  };

  const handleQuickSync = async () => {
    await onSyncWhop({
      companyId: companyId.trim() || undefined,
      brandId: activeBrandId,
    });
  };

  const handleClearKey = async () => {
    await onSyncWhop({ clearKey: true });
    setApiKey('');
    setShowKey(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92vh] max-w-[540px] flex-col overflow-hidden border-slate-900/[0.1] bg-white p-0 shadow-[0_24px_64px_rgba(14,32,96,0.22)]">
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-5 pb-10">
          <DialogHeader>
            {/* Duotone Pill Badges + Brand Telemetry Tag */}
            <div className="mb-2 flex flex-wrap items-center gap-2 pr-8">
              <DuotonePillBadge
                icon="finance"
                label="Finance"
                tone="green"
                size="xs"
              />
              <DuotonePillBadge
                icon="fluid"
                label="Fluid"
                tone="cyan"
                size="xs"
              />
              <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-medium uppercase tracking-[0.09em] text-slate-400">
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full"
                  style={{
                    backgroundColor: isConnected ? '#16A34A' : '#FF8A1E',
                    boxShadow: isConnected
                      ? '0 0 8px rgba(22, 163, 74, 0.55)'
                      : '0 0 8px rgba(255, 138, 30, 0.55)',
                  }}
                />
                WHOP API · {activeBrandName}
              </span>
            </div>

            {/* Active Brand Crest + Crisp Switzer Headline */}
            <div className="flex items-start gap-3.5">
              <div
                className="relative mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-900/15 p-1 shadow-[0_6px_16px_rgba(20,21,25,0.14)]"
                style={{
                  backgroundColor: activeBrandLogoImage ? '#1D1714' : '#141519',
                }}
              >
                {activeBrandLogoImage ? (
                  <img
                    src={activeBrandLogoImage}
                    alt={activeBrandName}
                    className="h-full w-full rounded-lg object-contain"
                  />
                ) : (
                  <span className="font-sans text-[12px] font-semibold tracking-[-0.03em] text-white">
                    {getBrandMonogram(activeBrandName)}
                  </span>
                )}
              </div>

              <div className="min-w-0">
                <DialogTitle className="font-sans text-[23px] font-semibold leading-[1.12] tracking-[-0.03em] text-slate-950">
                  Integração Whop &amp; Modo de Dados
                </DialogTitle>
                <DialogDescription className="pt-0.5 font-sans text-[12.5px] leading-snug text-slate-500">
                  Alterne entre dados demonstrativos e métricas reais
                  sincronizadas diretamente da sua loja Whop.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {/* Subtle Image 4 Stipple Rule */}
          <div
            aria-hidden="true"
            className="sky-stipple-bar mt-3 h-[3px] w-full rounded-full opacity-90"
          />

          <div className="mt-3.5 space-y-3">
            {/* 1. Data Mode Toggle: Preview vs Real ($0 / Whop API) */}
            <div className="rounded-xl border border-slate-900/[0.08] bg-[#FAF9F6] p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-mono text-[10.5px] font-medium uppercase tracking-[0.08em] text-slate-500">
                    Modo de Visualização
                  </p>
                  <p className="mt-0.5 text-[12px] text-slate-700">
                    {isLiveMode
                      ? 'Modo Real ativo ($0 inicial ou vendas Whop)'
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
                    'rounded-xl border px-3 py-1.5 text-left transition-all cursor-pointer',
                    !isLiveMode
                      ? 'border-slate-900/20 bg-white text-slate-950 shadow-[0_2px_8px_rgba(14,32,96,0.06)]'
                      : 'border-slate-900/[0.06] bg-white/55 text-slate-500 hover:bg-white hover:text-slate-800',
                  )}
                >
                  <div className="flex items-center gap-1.5 text-[12px] font-medium">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#FF8A1E]" />
                    <span>Modo Preview</span>
                  </div>
                  <p className="mt-0.5 font-mono text-[10.5px] text-slate-500 tabular-nums">
                    $10,450 · 142.8K views
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onChangeDataMode('live')}
                  className={cn(
                    'rounded-xl border px-3 py-1.5 text-left transition-all cursor-pointer',
                    isLiveMode
                      ? 'border-slate-900/20 bg-white text-slate-950 shadow-[0_2px_8px_rgba(14,32,96,0.06)]'
                      : 'border-slate-900/[0.06] bg-white/55 text-slate-500 hover:bg-white hover:text-slate-800',
                  )}
                >
                  <div className="flex items-center gap-1.5 text-[12px] font-medium">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#2048FF]" />
                    <span>Modo Real</span>
                  </div>
                  <p className="mt-0.5 font-mono text-[10.5px] text-slate-500 tabular-nums">
                    $0 inicial / Whop API
                  </p>
                </button>
              </div>
            </div>

            {/* 2. Connection Status Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-900/[0.08] bg-white px-3.5 py-2 shadow-[0_1px_3px_rgba(14,32,96,0.04)]">
              <div className="flex items-center gap-2">
                <DuotonePillBadge
                  icon={isConnected ? 'secure' : 'sync'}
                  label={isConnected ? 'Conectado' : 'Aguardando chave'}
                  tone={isConnected ? 'green' : 'orange'}
                  size="xs"
                />
                <span className="text-[12px] font-medium text-slate-800">
                  {statusCompanyLabel}
                </span>
              </div>

              <div className="flex items-center gap-2 font-mono text-[10.5px] text-slate-500">
                <span>{getSourceLabel(whopStatus.source)}</span>
                {formattedLastSync ? (
                  <>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="tabular-nums">
                      Sync {formattedLastSync}
                    </span>
                  </>
                ) : null}
              </div>
            </div>

            {/* 3. Server Feedback Banner */}
            {feedbackMessage ? (
              <div
                role="status"
                className={cn(
                  'flex items-start gap-2 rounded-xl border px-3.5 py-2 text-[12px] leading-snug',
                  feedbackIsSuccess
                    ? 'border-[#2048FF]/20 bg-[#2048FF]/[0.05] text-slate-800'
                    : 'border-[#F43F3F]/25 bg-[#F43F3F]/[0.05] text-slate-800',
                )}
              >
                {feedbackIsSuccess ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2048FF]" />
                ) : (
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F43F3F]" />
                )}
                <span>{feedbackMessage}</span>
              </div>
            ) : null}

            {/* 4. Credentials Form (Server-memory only, never localStorage) */}
            <form onSubmit={handleConnectSubmit} className="space-y-2.5">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <Label
                    htmlFor="whop-api-key"
                    className="font-sans text-[12px] font-semibold tracking-[-0.015em] text-slate-700"
                  >
                    WHOP_API_KEY
                  </Label>
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-400">
                    <ShieldCheck className="h-3 w-3" />
                    Apenas memória do servidor
                  </span>
                </div>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <Input
                    id="whop-api-key"
                    type={showKey ? 'text' : 'password'}
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    placeholder={
                      hasServerCredentials
                        ? 'Chave ativa no servidor (digite para substituir)'
                        : 'whop_...'
                    }
                    autoComplete="off"
                    spellCheck={false}
                    disabled={isSyncing}
                    className="bg-[#FAF9F6] pl-8 pr-9 font-mono text-[12px] focus-visible:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((prev) => !prev)}
                    aria-label={showKey ? 'Ocultar chave' : 'Mostrar chave'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 transition-colors hover:text-slate-700 cursor-pointer"
                  >
                    {showKey ? (
                      <EyeOff className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <Label
                  htmlFor="whop-company-id"
                  className="font-sans text-[12px] font-semibold tracking-[-0.015em] text-slate-700"
                >
                  WHOP_COMPANY_ID{' '}
                  <span className="font-normal lowercase text-slate-400">
                    (opcional)
                  </span>
                </Label>
                <Input
                  id="whop-company-id"
                  type="text"
                  value={companyId}
                  onChange={(e) => setCompanyId(e.target.value)}
                  placeholder="biz_..."
                  autoComplete="off"
                  spellCheck={false}
                  disabled={isSyncing}
                  className="bg-[#FAF9F6] font-mono text-[12px] focus-visible:bg-white"
                />
              </div>

              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-900/[0.06] bg-[#FAF9F6] px-3 py-1.5">
                <span className="text-[12px] text-slate-600">
                  Ativar Modo Real automaticamente após sincronizar
                </span>
                <Switch
                  checked={switchToLiveOnSync}
                  onCheckedChange={setSwitchToLiveOnSync}
                  disabled={isSyncing}
                />
              </label>

              {/* Primary & Secondary Actions */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button
                  type="submit"
                  variant="default"
                  disabled={isSyncing}
                  className="flex-1 rounded-full bg-[#141519] hover:bg-[#23262F]"
                >
                  <RefreshCw
                    className={cn('h-3.5 w-3.5', isSyncing && 'animate-spin')}
                  />
                  {isSyncing
                    ? 'Sincronizando...'
                    : hasTypedApiKey
                      ? 'Conectar & Sincronizar'
                      : 'Sincronizar agora'}
                </Button>

                {hasServerCredentials && hasTypedApiKey ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      void handleQuickSync();
                    }}
                    disabled={isSyncing}
                    className="rounded-full"
                  >
                    <RefreshCw
                      className={cn('h-3.5 w-3.5', isSyncing && 'animate-spin')}
                    />
                    Sincronizar agora
                  </Button>
                ) : null}
              </div>

              {isConnected || whopStatus.source === 'runtime' ? (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      void handleClearKey();
                    }}
                    disabled={isSyncing}
                    className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-medium text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-45 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                    Limpar chave em memória
                  </button>
                </div>
              ) : null}
            </form>

            {/* 5. Brief Persistence Note (.env.local) */}
            <div className="rounded-xl border border-slate-900/[0.07] bg-[#FAF9F6] px-3.5 py-2">
              <p className="text-[11px] font-medium text-slate-600">
                Para persistir entre reinícios, adicione ao arquivo{' '}
                <code className="rounded bg-white px-1 py-0.5 font-mono text-[10.5px] text-slate-800 shadow-[0_1px_2px_rgba(14,32,96,0.06)]">
                  .env.local
                </code>
                :
              </p>
              <pre className="mt-1 overflow-x-auto font-mono text-[10.5px] leading-relaxed text-slate-600">
                {`WHOP_API_KEY=whop_...\nWHOP_COMPANY_ID=biz_...`}
              </pre>
            </div>
          </div>

          <DialogFooter className="mt-3">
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

        {/* Image 5 signature sky-blue pixel mosaic skirt */}
        <PixelMosaicBorder
          variant="sky-blue"
          rows={3}
          className="w-full shrink-0 bg-white"
        />
      </DialogContent>
    </Dialog>
  );
}

export default WhopConnectModal;
