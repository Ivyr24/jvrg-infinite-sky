'use client';

import * as React from 'react';
import { motion, MotionConfig } from 'framer-motion';
import {
  AlertCircle,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
} from 'lucide-react';
import type { SkyBackdropVariant } from '@/lib/art-system';
import { cn } from '@/lib/utils';
import { ContinuousSkyBg } from '@/components/sky/ContinuousSkyBg';
import { DuotonePillBadge } from '@/components/icons/DuotonePillBadge';
import { MinimalCard } from '@/components/ui/MinimalCard';
import { Input, Label, Switch } from '@/components/ui/primitives';

export interface LoginScreenProps {
  nextPath?: string;
  turnstileSiteKey?: string;
}

interface LoginApiSuccess {
  ok: true;
  session: {
    expiresAt: string;
  };
}

interface LoginApiError {
  ok: false;
  error: string;
  retryAfterSeconds?: number;
}

type LoginApiResponse = LoginApiSuccess | LoginApiError;

interface TurnstileRenderOptions {
  sitekey: string;
  theme?: 'light' | 'dark' | 'auto';
  callback?: (token: string) => void;
  'expired-callback'?: () => void;
  'error-callback'?: () => void;
}

interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: TurnstileRenderOptions,
  ) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const TURNSTILE_SCRIPT_SRC =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

const SKY_VARIANT_META: Record<
  SkyBackdropVariant,
  { label: string; dotClass: string; next: SkyBackdropVariant; nextLabel: string }
> = {
  'light-a': {
    label: 'Claro A',
    dotClass: 'bg-[#8CC0FF]',
    next: 'light-b',
    nextLabel: 'Claro B',
  },
  'light-b': {
    label: 'Claro B',
    dotClass: 'bg-[#F5C57A]',
    next: 'light-a',
    nextLabel: 'Claro A',
  },
};

function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function getSafeClientRedirect(candidate?: string): string {
  if (!candidate || typeof candidate !== 'string') return '/';
  const trimmed = candidate.trim();
  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\') ||
    trimmed === '/login' ||
    trimmed.startsWith('/login?') ||
    trimmed.startsWith('/login/')
  ) {
    return '/';
  }
  return trimmed;
}

function parseRetryAfterHeader(headerValue: string | null): number | undefined {
  if (!headerValue) return undefined;
  const parsed = Number.parseInt(headerValue.trim(), 10);
  if (Number.isFinite(parsed) && parsed > 0) {
    return parsed;
  }
  return undefined;
}

export function LoginScreen({
  nextPath = '/',
  turnstileSiteKey,
}: LoginScreenProps): React.JSX.Element {
  const normalizedTurnstileKey = turnstileSiteKey?.trim() ?? '';
  const hasTurnstile = normalizedTurnstileKey.length > 0;

  const [skyVariant, setSkyVariant] =
    React.useState<SkyBackdropVariant>('light-a');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);
  const [rememberMe, setRememberMe] = React.useState(false);
  const [turnstileToken, setTurnstileToken] = React.useState('');
  const [turnstileReady, setTurnstileReady] = React.useState(!hasTurnstile);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = React.useState(0);

  const turnstileContainerRef = React.useRef<HTMLDivElement | null>(null);
  const turnstileWidgetIdRef = React.useRef<string | null>(null);

  const isRateLimited = cooldownSeconds > 0;
  const wasRateLimitedRef = React.useRef(false);

  // Live 1-second rate-limit countdown timer
  React.useEffect(() => {
    if (isRateLimited) {
      wasRateLimitedRef.current = true;
      const timer = window.setInterval(() => {
        setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
      }, 1000);

      return () => {
        window.clearInterval(timer);
      };
    }

    if (wasRateLimitedRef.current) {
      wasRateLimitedRef.current = false;
      setErrorMessage(null);
    }
    return undefined;
  }, [isRateLimited]);

  const resetTurnstileWidget = React.useCallback(() => {
    if (!hasTurnstile) return;
    setTurnstileToken('');
    if (
      typeof window !== 'undefined' &&
      window.turnstile &&
      turnstileWidgetIdRef.current
    ) {
      try {
        window.turnstile.reset(turnstileWidgetIdRef.current);
      } catch {
        // Ignore reset errors if widget was unmounted
      }
    }
  }, [hasTurnstile]);

  // Load and render Cloudflare Turnstile ONLY when TURNSTILE_SITE_KEY is configured
  React.useEffect(() => {
    if (!hasTurnstile) return;

    let cancelled = false;

    const mountWidget = () => {
      if (cancelled) return;
      const container = turnstileContainerRef.current;
      const api = window.turnstile;
      if (!container || !api) return;

      if (turnstileWidgetIdRef.current) {
        try {
          api.remove(turnstileWidgetIdRef.current);
        } catch {
          // Ignore cleanup failure
        }
        turnstileWidgetIdRef.current = null;
      }

      container.innerHTML = '';
      const widgetId = api.render(container, {
        sitekey: normalizedTurnstileKey,
        theme: 'light',
        callback: (token) => {
          if (!cancelled) {
            setTurnstileToken(token);
          }
        },
        'expired-callback': () => {
          if (!cancelled) {
            setTurnstileToken('');
          }
        },
        'error-callback': () => {
          if (!cancelled) {
            setTurnstileToken('');
          }
        },
      });

      turnstileWidgetIdRef.current = widgetId;
      setTurnstileReady(true);
    };

    if (window.turnstile) {
      mountWidget();
    } else {
      const existingScript = document.querySelector<HTMLScriptElement>(
        `script[src="${TURNSTILE_SCRIPT_SRC}"]`,
      );

      if (existingScript) {
        existingScript.addEventListener('load', mountWidget, { once: true });
      } else {
        const script = document.createElement('script');
        script.src = TURNSTILE_SCRIPT_SRC;
        script.async = true;
        script.defer = true;
        script.addEventListener('load', mountWidget, { once: true });
        script.addEventListener(
          'error',
          () => {
            if (!cancelled) {
              setErrorMessage(
                'Não foi possível carregar a verificação de segurança. Recarregue a página.',
              );
            }
          },
          { once: true },
        );
        document.head.appendChild(script);
      }
    }

    return () => {
      cancelled = true;
      if (window.turnstile && turnstileWidgetIdRef.current) {
        try {
          window.turnstile.remove(turnstileWidgetIdRef.current);
        } catch {
          // Ignore unmount cleanup error
        }
        turnstileWidgetIdRef.current = null;
      }
    };
  }, [hasTurnstile, normalizedTurnstileKey]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting || cooldownSeconds > 0) return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMessage('Informe e-mail e senha para continuar.');
      return;
    }

    if (hasTurnstile && !turnstileToken) {
      setErrorMessage('Conclua a verificação de segurança antes de entrar.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: trimmedEmail,
          password,
          rememberMe,
          ...(hasTurnstile ? { turnstileToken } : {}),
        }),
      });

      let payload: LoginApiResponse | null = null;
      try {
        payload = (await response.json()) as LoginApiResponse;
      } catch {
        payload = null;
      }

      if (response.ok && payload && payload.ok) {
        const destination = getSafeClientRedirect(nextPath);
        window.location.replace(destination);
        return;
      }

      if (response.status === 429) {
        const retryFromBody =
          payload && !payload.ok && typeof payload.retryAfterSeconds === 'number'
            ? payload.retryAfterSeconds
            : undefined;
        const retryFromHeader = parseRetryAfterHeader(
          response.headers.get('Retry-After'),
        );
        const seconds = Math.max(1, Math.ceil(retryFromBody ?? retryFromHeader ?? 60));

        setCooldownSeconds(seconds);
        setErrorMessage(
          payload && !payload.ok && payload.error
            ? payload.error
            : 'Muitas tentativas recentes. Aguarde antes de tentar novamente.',
        );
        resetTurnstileWidget();
        setIsSubmitting(false);
        return;
      }

      setErrorMessage(
        payload && !payload.ok && payload.error
          ? payload.error
          : 'Credenciais inválidas. Verifique e tente novamente.',
      );
      resetTurnstileWidget();
      setIsSubmitting(false);
    } catch {
      setErrorMessage(
        'Não foi possível conectar ao servidor. Tente novamente em instantes.',
      );
      resetTurnstileWidget();
      setIsSubmitting(false);
    }
  };

  const skyMeta = SKY_VARIANT_META[skyVariant];
  const isSubmitDisabled =
    isSubmitting ||
    isRateLimited ||
    (hasTurnstile && (!turnstileReady || !turnstileToken));

  const frostedGlassPillClass =
    'border border-white/60 bg-white/55 shadow-[0_10px_28px_rgba(12,28,84,0.16),inset_0_1px_0_rgba(255,255,255,0.65)] backdrop-blur-xl';

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-dvh w-full overflow-x-hidden text-[#141519]">
        {/* Continuous Sky Stipple Animated Backdrop */}
        <ContinuousSkyBg variant={skyVariant} />

        {/* Discreet Floating Top-Left Brand Mark (Zero Private Brand/Metric Leakage) */}
        <div className="pointer-events-none fixed top-4 left-5 z-30">
          <div
            aria-label="JVRG — Infinite Sky"
            className={cn(
              frostedGlassPillClass,
              'pointer-events-auto inline-flex items-center gap-2 rounded-full px-3 py-1',
            )}
          >
            <span className="shrink-0 text-[12.5px] font-semibold tracking-[-0.02em] text-slate-900">
              JVRG
            </span>
            <span
              aria-hidden="true"
              className="h-3 w-px shrink-0 bg-slate-900/15"
            />
            <span className="truncate text-[12px] font-medium tracking-[-0.015em] text-slate-700">
              Infinite Sky
            </span>
          </div>
        </div>

        {/* Centered Frosted Authentication Card */}
        <main className="relative z-10 flex min-h-dvh w-full items-center justify-center px-4 py-16">
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-[404px]"
          >
            <MinimalCard variant="frosted" padding="lg" className="w-full">
              {/* Card Header */}
              <div className="flex flex-col items-start">
                <DuotonePillBadge
                  icon="secure"
                  label="Acesso Privado"
                  tone="navy"
                  size="sm"
                />
                <h1 className="mt-3.5 text-[24px] font-semibold leading-tight tracking-[-0.03em] text-[#141519]">
                  Entrar no JVRG
                </h1>
                <p className="mt-1 text-[13px] leading-relaxed text-slate-500">
                  Área restrita ao proprietário do workspace.
                </p>
              </div>

              {/* Inline Frosted Coral/Rose Error or Rate-Limit Banner */}
              {(errorMessage || isRateLimited) ? (
                <div
                  role="alert"
                  aria-live="polite"
                  className="mt-5 flex items-start gap-2.5 rounded-xl border border-[#f43f3f]/25 bg-[#FDECEF]/90 px-3.5 py-2.5 text-[12.5px] leading-snug text-[#C4325B] backdrop-blur-md"
                >
                  {isRateLimited ? (
                    <Clock
                      aria-hidden="true"
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#C4325B]"
                    />
                  ) : (
                    <AlertCircle
                      aria-hidden="true"
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#C4325B]"
                    />
                  )}
                  <div className="min-w-0 flex-1 space-y-0.5">
                    {isRateLimited ? (
                      <p className="font-medium tabular-nums">
                        Aguarde {formatCountdown(cooldownSeconds)} antes de
                        tentar novamente
                      </p>
                    ) : null}
                    {errorMessage ? (
                      <p className={cn(isRateLimited && 'text-[11.5px] opacity-90')}>
                        {errorMessage}
                      </p>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {/* Credentials Form */}
              <form
                onSubmit={handleSubmit}
                noValidate
                className="mt-5 space-y-4"
              >
                {/* Email Field */}
                <div className="space-y-1.5">
                  <Label htmlFor="login-email">E-mail</Label>
                  <div className="relative">
                    <Mail
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                    />
                    <Input
                      id="login-email"
                      type="email"
                      name="email"
                      autoComplete="username"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      required
                      disabled={isSubmitting}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nome@exemplo.com"
                      className="h-10 rounded-xl border-slate-900/[0.11] bg-white/85 pl-9 pr-3 text-[13.5px] shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] focus-visible:border-[#2048ff]/45 focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-[#2048ff]/15"
                    />
                  </div>
                </div>

                {/* Password Field */}
                <div className="space-y-1.5">
                  <Label htmlFor="login-password">Senha</Label>
                  <div className="relative">
                    <KeyRound
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                    />
                    <Input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      name="password"
                      autoComplete="current-password"
                      required
                      disabled={isSubmitting}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="h-10 rounded-xl border-slate-900/[0.11] bg-white/85 pl-9 pr-10 text-[13.5px] shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] focus-visible:border-[#2048ff]/45 focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-[#2048ff]/15"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      disabled={isSubmitting}
                      aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      aria-pressed={showPassword}
                      className="absolute top-1/2 right-1.5 inline-flex h-7 w-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-900/[0.05] hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2048ff]/30 disabled:pointer-events-none disabled:opacity-45"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Remember Session Switch */}
                <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-900/[0.06] bg-white/55 px-3.5 py-2.5">
                  <label
                    htmlFor="login-remember"
                    className="cursor-pointer text-[12.5px] font-medium tracking-[-0.01em] text-slate-700 select-none"
                  >
                    Manter conectado por 7 dias
                  </label>
                  <Switch
                    id="login-remember"
                    checked={rememberMe}
                    onCheckedChange={setRememberMe}
                    disabled={isSubmitting}
                  />
                </div>

                {/* Optional Cloudflare Turnstile Widget (strictly omitted when unconfigured) */}
                {hasTurnstile ? (
                  <div className="flex min-h-[65px] items-center justify-center rounded-xl border border-slate-900/[0.06] bg-white/50 p-2">
                    <div ref={turnstileContainerRef} />
                  </div>
                ) : null}

                {/* Obsidian Primary Submit Button */}
                <button
                  type="submit"
                  disabled={isSubmitDisabled}
                  className={cn(
                    'inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#141519] bg-gradient-to-b from-[#26272c] via-[#141519] to-[#0f1013] px-4 text-[13.5px] font-medium tracking-[-0.015em] text-white shadow-[0_3px_12px_rgba(0,0,0,0.3),0_1px_2px_rgba(0,0,0,0.2),inset_0_1px_0.5px_rgba(255,255,255,0.2)] transition-all duration-150 select-none',
                    'hover:from-[#2e3037] hover:via-[#181a20] hover:to-[#111216] active:scale-[0.99]',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2048ff]/45 focus-visible:ring-offset-2 focus-visible:ring-offset-white/80',
                    'disabled:pointer-events-none disabled:opacity-55',
                  )}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2
                        aria-hidden="true"
                        className="h-4 w-4 animate-spin text-white/90"
                      />
                      <span>Entrando...</span>
                    </>
                  ) : isRateLimited ? (
                    <>
                      <Clock
                        aria-hidden="true"
                        className="h-3.5 w-3.5 text-white/80"
                      />
                      <span className="tabular-nums">
                        Aguarde {formatCountdown(cooldownSeconds)}
                      </span>
                    </>
                  ) : (
                    <>
                      <Lock
                        aria-hidden="true"
                        className="h-3.5 w-3.5 text-white/85"
                      />
                      <span>Entrar</span>
                    </>
                  )}
                </button>
              </form>

              {/* Card Security Footer */}
              <div className="mt-6 border-t border-slate-900/[0.06] pt-4 text-center">
                <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-slate-400">
                  CLOUDFLARE EDGE · SESSÃO CRIPTOGRAFADA
                </p>
              </div>
            </MinimalCard>
          </motion.div>
        </main>

        {/* Discreet Floating Bottom Sky Variant Pill (Claro A / Claro B) */}
        <div className="pointer-events-none fixed bottom-4 left-1/2 z-20 -translate-x-1/2">
          <button
            type="button"
            onClick={() => setSkyVariant(skyMeta.next)}
            aria-label={`Alternar fundo do céu (atual: ${skyMeta.label}, próximo: ${skyMeta.nextLabel})`}
            title={`Céu: ${skyMeta.label} · clique para mudar para ${skyMeta.nextLabel}`}
            className={cn(
              frostedGlassPillClass,
              'pointer-events-auto group inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium tracking-[-0.015em] text-slate-900 transition-all duration-150 hover:bg-white/75 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2048ff]/35',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'h-2 w-2 shrink-0 rounded-full ring-1 ring-slate-900/15 transition-transform duration-150 group-hover:scale-110',
                skyMeta.dotClass,
              )}
            />
            <span className="whitespace-nowrap">{skyMeta.label}</span>
          </button>
        </div>
      </div>
    </MotionConfig>
  );
}

export default LoginScreen;
