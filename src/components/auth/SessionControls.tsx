'use client';

import * as React from 'react';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import {
  Loader2,
  LogOut,
  Menu,
  MonitorOff,
  X,
} from 'lucide-react';
import type { ViewMode } from '@/lib/types';
import { cn } from '@/lib/utils';
import { DuotoneIcon } from '@/components/icons/DuotoneIcons';

export interface SessionControlsProps {
  className?: string;
  activeView?: ViewMode;
  graphControlsOpen?: boolean;
  hasActiveGraphFilter?: boolean;
  onToggleGraphControls?: () => void;
}

/**
 * Minimalist floating top-right menu button.
 * Stays closed as a single circular frosted-glass icon button; expands into a compact
 * settings dropdown with subtle session status, Graph View controls, Sign Out, and
 * Revoke All Sessions.
 */
export function SessionControls({
  className,
  activeView = 'graph',
  graphControlsOpen = false,
  hasActiveGraphFilter = false,
  onToggleGraphControls,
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

  const handleOpenGraphControls = React.useCallback(() => {
    setMenuOpen(false);
    onToggleGraphControls?.();
  }, [onToggleGraphControls]);

  const frostedGlassPillClass =
    'border border-white/60 bg-white/55 shadow-[0_10px_28px_rgba(12,28,84,0.16),inset_0_1px_0_rgba(255,255,255,0.65)] backdrop-blur-xl';

  return (
    <MotionConfig reducedMotion="user">
      <div
        ref={containerRef}
        className={cn(
          'pointer-events-none fixed top-4 right-5 z-50 flex flex-col items-end',
          className,
        )}
      >
        {/* Single Minimalist Top-Right Menu Circle Button */}
        <button
          ref={triggerRef}
          type="button"
          disabled={isLoggingOut}
          onClick={() => {
            if (graphControlsOpen && !menuOpen && onToggleGraphControls) {
              onToggleGraphControls();
              return;
            }
            setMenuOpen((prev) => !prev);
          }}
          aria-label={
            graphControlsOpen && !menuOpen
              ? 'Fechar controle do gráfico'
              : menuOpen
                ? 'Fechar menu'
                : 'Abrir menu e configurações'
          }
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-controls={menuId}
          title={
            graphControlsOpen && !menuOpen
              ? 'Fechar controle do gráfico'
              : 'Menu e configurações'
          }
          className={cn(
            frostedGlassPillClass,
            'pointer-events-auto relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-slate-900 transition-all duration-150 hover:bg-white/75 active:scale-[0.95] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2048ff]/35 disabled:pointer-events-none disabled:opacity-50',
            (menuOpen || graphControlsOpen) &&
              'border-[#141519] bg-[#141519] text-white shadow-[0_12px_30px_rgba(14,24,60,0.26)] hover:bg-[#23262F]',
          )}
        >
          {menuOpen || graphControlsOpen ? (
            <X aria-hidden="true" className="h-4 w-4" />
          ) : (
            <Menu aria-hidden="true" className="h-4 w-4" />
          )}

          {hasActiveGraphFilter && !menuOpen && !graphControlsOpen ? (
            <span
              aria-hidden="true"
              className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-[#7C4DFF] ring-2 ring-white/80"
            />
          ) : null}
        </button>

        {/* Compact Frosted Settings & Session Dropdown */}
        <AnimatePresence>
          {menuOpen ? (
            <motion.div
              id={menuId}
              role="menu"
              aria-label="Menu de configurações e sessão"
              initial={{ opacity: 0, y: -6, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.97 }}
              transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-auto mt-2 w-[224px] origin-top-right rounded-2xl border border-white/75 bg-white/92 p-1.5 shadow-[0_18px_46px_rgba(12,28,84,0.18),inset_0_1px_0_rgba(255,255,255,0.85)] backdrop-blur-xl"
            >
              {/* Subtle Compact Session Status Row */}
              <div className="flex items-center justify-between px-2.5 py-1.5">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#129A67] ring-2 ring-[#129A67]/20"
                  />
                  <span>Sessão ativa</span>
                </span>
                <span className="font-mono text-[9.5px] uppercase tracking-[0.06em] text-slate-400">
                  Privado
                </span>
              </div>

              <div
                role="separator"
                className="my-1 h-px bg-slate-900/[0.06]"
              />

              {/* Graph View Controls Toggle */}
              {onToggleGraphControls ? (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleOpenGraphControls}
                    className={cn(
                      'flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-[12px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2048ff]/30',
                      graphControlsOpen && activeView === 'graph'
                        ? 'bg-[#EBF3FF] text-[#1554C9]'
                        : 'text-slate-800 hover:bg-slate-900/[0.05] hover:text-[#141519]',
                    )}
                  >
                    <span className="flex items-center gap-2.5">
                      <DuotoneIcon
                        name="sliders"
                        tone={graphControlsOpen ? 'purple' : 'blue'}
                        size={14}
                        className="shrink-0"
                      />
                      <span>Controle do Gráfico</span>
                    </span>
                    {graphControlsOpen && activeView === 'graph' ? (
                      <span className="text-[10px] font-semibold text-[#1554C9]">
                        Ativo
                      </span>
                    ) : hasActiveGraphFilter ? (
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full bg-[#7C4DFF]"
                      />
                    ) : null}
                  </button>

                  <div
                    role="separator"
                    className="my-1 h-px bg-slate-900/[0.06]"
                  />
                </>
              ) : null}

              {/* Single-Browser Sign Out */}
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
                <span>Sair</span>
              </button>

              {/* Global Session Revocation */}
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
