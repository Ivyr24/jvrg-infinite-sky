'use client';

import * as React from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import {
  ChevronDown,
  Loader2,
  LogOut,
  MonitorOff,
  ShieldCheck,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export interface SessionControlsProps {
  className?: string;
}

/**
 * Ultra-discreet floating top-right frosted glass session control matching TopBrandMark.
 * Provides instant sign-out for the current browser and a compact popover to revoke
 * all active sessions across devices.
 */
export function SessionControls({
  className,
}: SessionControlsProps): React.JSX.Element {
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [logoutScope, setLogoutScope] = React.useState<'single' | 'all' | null>(
    null,
  );

  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const triggerRef = React.useRef<HTMLButtonElement | null>(null);
  const menuId = React.useId();

  const isLoggingOut = logoutScope !== null;

  // Close menu on outside click or Escape key
  React.useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (containerRef.current && target && !containerRef.current.contains(target)) {
        setMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMenuOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const handleLogout = React.useCallback(async (allDevices: boolean) => {
    if (isLoggingOut) return;
    setLogoutScope(allDevices ? 'all' : 'single');

    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ allDevices }),
      });
    } catch {
      // Redirect to login even if the network request fails
    } finally {
      setMenuOpen(false);
      window.location.replace('/login');
    }
  }, [isLoggingOut]);

  const frostedGlassPillClass =
    'border border-white/60 bg-white/55 shadow-[0_10px_28px_rgba(12,28,84,0.16),inset_0_1px_0_rgba(255,255,255,0.65)] backdrop-blur-xl';

  return (
    <MotionConfig reducedMotion="user">
      <div
        ref={containerRef}
        className={cn(
          'pointer-events-none fixed top-4 right-5 z-30 flex flex-col items-end',
          className,
        )}
      >
        {/* Top-Right Compact Session Pill */}
        <div
          className={cn(
            frostedGlassPillClass,
            'pointer-events-auto inline-flex items-center gap-1 rounded-full py-1 pl-2.5 pr-1 text-[12px] tracking-[-0.015em] text-slate-900 transition-all duration-150',
          )}
        >
          {/* Active Session Indicator */}
          <span
            className="inline-flex items-center gap-1.5 pr-1"
            title="Sessão autenticada e criptografada"
          >
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#147A4B] ring-2 ring-[#147A4B]/20"
            />
            <ShieldCheck
              aria-hidden="true"
              className="h-3.5 w-3.5 shrink-0 text-slate-700"
            />
            <span className="hidden whitespace-nowrap text-[11.5px] font-medium text-slate-700 sm:inline">
              Sessão ativa
            </span>
          </span>

          <span
            aria-hidden="true"
            className="h-3 w-px shrink-0 bg-slate-900/15"
          />

          {/* Quick Sign Out Button */}
          <button
            type="button"
            disabled={isLoggingOut}
            onClick={() => {
              void handleLogout(false);
            }}
            aria-label="Sair deste navegador"
            title="Sair deste navegador"
            className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-full px-2 text-[11.5px] font-semibold tracking-[-0.015em] text-slate-900 transition-colors duration-150 hover:bg-white/70 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2048ff]/35 disabled:pointer-events-none disabled:opacity-55"
          >
            {logoutScope === 'single' ? (
              <Loader2
                aria-hidden="true"
                className="h-3 w-3 animate-spin text-slate-700"
              />
            ) : (
              <LogOut
                aria-hidden="true"
                className="h-3 w-3 text-slate-700"
              />
            )}
            <span>Sair</span>
          </button>

          {/* Compact Popover Toggle */}
          <button
            ref={triggerRef}
            type="button"
            disabled={isLoggingOut}
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label="Opções de sessão"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-controls={menuId}
            title="Mais opções de sessão"
            className={cn(
              'inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-slate-600 transition-all duration-150 hover:bg-white/75 hover:text-slate-900 active:scale-[0.95] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2048ff]/35 disabled:pointer-events-none disabled:opacity-50',
              menuOpen && 'bg-white/80 text-slate-950',
            )}
          >
            <ChevronDown
              aria-hidden="true"
              className={cn(
                'h-3.5 w-3.5 transition-transform duration-150',
                menuOpen && 'rotate-180',
              )}
            />
          </button>
        </div>

        {/* Compact Frosted Session Popover */}
        <AnimatePresence>
          {menuOpen ? (
            <motion.div
              id={menuId}
              role="menu"
              aria-label="Opções de encerramento de sessão"
              initial={{ opacity: 0, y: -6, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.97 }}
              transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-auto mt-1.5 w-[228px] origin-top-right rounded-2xl border border-white/75 bg-white/90 p-1.5 shadow-[0_18px_46px_rgba(12,28,84,0.18),inset_0_1px_0_rgba(255,255,255,0.85)] backdrop-blur-xl"
            >
              <button
                type="button"
                role="menuitem"
                disabled={isLoggingOut}
                onClick={() => {
                  void handleLogout(false);
                }}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[12px] font-medium text-slate-800 transition-colors hover:bg-slate-900/[0.05] hover:text-[#141519] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2048ff]/30 disabled:pointer-events-none disabled:opacity-55"
              >
                {logoutScope === 'single' ? (
                  <Loader2
                    aria-hidden="true"
                    className="h-3.5 w-3.5 shrink-0 animate-spin text-slate-600"
                  />
                ) : (
                  <LogOut
                    aria-hidden="true"
                    className="h-3.5 w-3.5 shrink-0 text-slate-500"
                  />
                )}
                <span>Sair deste navegador</span>
              </button>

              <div
                role="separator"
                className="my-1 h-px bg-slate-900/[0.06]"
              />

              <button
                type="button"
                role="menuitem"
                disabled={isLoggingOut}
                onClick={() => {
                  void handleLogout(true);
                }}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[12px] font-medium text-[#C4325B] transition-colors hover:bg-[#FDECEF]/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4325B]/30 disabled:pointer-events-none disabled:opacity-55"
              >
                {logoutScope === 'all' ? (
                  <Loader2
                    aria-hidden="true"
                    className="h-3.5 w-3.5 shrink-0 animate-spin text-[#C4325B]"
                  />
                ) : (
                  <MonitorOff
                    aria-hidden="true"
                    className="h-3.5 w-3.5 shrink-0 text-[#C4325B]"
                  />
                )}
                <span>Encerrar todas as sessões</span>
              </button>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}

export default SessionControls;
