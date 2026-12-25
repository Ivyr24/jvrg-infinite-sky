'use client';

import * as React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ImageIcon,
  Maximize2,
  Play,
} from 'lucide-react';
import type { DuotoneTone, MediaItem } from '@/lib/types';
import { cn } from '@/lib/utils';
import type { DuotoneIconName } from '@/components/icons/DuotoneIcons';
import { DuotonePillBadge } from '@/components/icons/DuotonePillBadge';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/primitives';

export interface RealMediaGalleryProps {
  productGallery: MediaItem[];
  referenceMedia: MediaItem[];
  brandName: string;
  brandLogo?: string;
  className?: string;
}

type GalleryTab = 'photos' | 'references';

function getStatusPillConfig(
  status?: MediaItem['status'],
): { icon: DuotoneIconName; tone: DuotoneTone } {
  switch (status) {
    case 'Aprovado':
      return { icon: 'check', tone: 'green' };
    case 'Postado':
      return { icon: 'fast', tone: 'orange' };
    case 'Em análise':
      return { icon: 'spark', tone: 'purple' };
    case 'Real':
      return { icon: 'secure', tone: 'blue' };
    default:
      return { icon: 'digital', tone: 'navy' };
  }
}

function getKindLabel(kind: MediaItem['kind']): string {
  switch (kind) {
    case 'photo':
      return 'FOTO REAL';
    case 'video':
      return 'VÍDEO MP4';
    case 'frame':
      return 'PAINEL DE CENAS';
  }
}

export function RealMediaGallery({
  productGallery,
  referenceMedia,
  brandName,
  brandLogo,
  className,
}: RealMediaGalleryProps) {
  const [activeTab, setActiveTab] = React.useState<GalleryTab>('photos');
  const [lightboxOpen, setLightboxOpen] = React.useState(false);
  const [lightboxIndex, setLightboxIndex] = React.useState(0);

  // Reset to photos tab whenever brand switches
  React.useEffect(() => {
    setActiveTab('photos');
    setLightboxOpen(false);
    setLightboxIndex(0);
  }, [brandName]);

  const activeItems =
    activeTab === 'photos' ? productGallery : referenceMedia;
  const previewStrip = activeItems.slice(0, 3);
  const remainingCount = Math.max(0, activeItems.length - previewStrip.length);
  const hasAnyMedia = productGallery.length > 0 || referenceMedia.length > 0;

  const selectedItem = activeItems[lightboxIndex] ?? activeItems[0] ?? null;

  const openLightboxAt = React.useCallback((index: number) => {
    setLightboxIndex(index);
    setLightboxOpen(true);
  }, []);

  const handleStep = React.useCallback(
    (delta: number) => {
      if (activeItems.length === 0) return;
      setLightboxIndex(
        (prev) => (prev + delta + activeItems.length) % activeItems.length,
      );
    },
    [activeItems.length],
  );

  // Keyboard navigation while lightbox is open
  React.useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleStep(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleStep(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen, handleStep]);

  const switchTab = (nextTab: GalleryTab) => {
    setActiveTab(nextTab);
    setLightboxIndex(0);
  };

  if (!hasAnyMedia) {
    return (
      <div
        className={cn(
          'flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-900/[0.12] bg-slate-50/70 px-4 py-5 text-center',
          className,
        )}
      >
        <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-full border border-slate-900/[0.08] bg-white text-slate-400">
          <ImageIcon className="h-3.5 w-3.5" />
        </div>
        <p className="text-[12.5px] font-medium text-slate-700">
          Nenhuma mídia real vinculada ainda
        </p>
        <p className="mt-0.5 text-[11px] text-slate-400">
          Fotos reais do produto e vídeos de referência aparecerão aqui.
        </p>
      </div>
    );
  }

  return (
    <div className={cn('space-y-2.5', className)}>
      {/* Image 8 DuotonePillBadge Tabs + "Ver todas" trigger */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="tablist"
          aria-label="Tipo de mídia da marca"
        >
          <DuotonePillBadge
            icon="boot"
            label={`Fotos Reais (${productGallery.length})`}
            tone="blue"
            size="xs"
            active={activeTab === 'photos'}
            onClick={() => switchTab('photos')}
            className={cn(
              activeTab === 'photos' ? 'opacity-100' : 'opacity-65 hover:opacity-100',
            )}
          />
          <DuotonePillBadge
            icon="video"
            label={`Referências & Vídeos (${referenceMedia.length})`}
            tone="cyan"
            size="xs"
            active={activeTab === 'references'}
            onClick={() => switchTab('references')}
            className={cn(
              activeTab === 'references'
                ? 'opacity-100'
                : 'opacity-65 hover:opacity-100',
            )}
          />
        </div>

        {activeItems.length > 0 && (
          <button
            type="button"
            onClick={() => openLightboxAt(0)}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 transition-colors hover:text-slate-950 cursor-pointer"
          >
            <span>Ver todas ({activeItems.length})</span>
            <Maximize2 className="h-3 w-3" />
          </button>
        )}
      </div>

      {/* 3-Column Crisp Real Media Strip */}
      {previewStrip.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-900/[0.11] bg-slate-50/60 px-3 py-5 text-center text-[11.5px] text-slate-400">
          Nenhuma mídia nesta aba ainda
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2.5">
          {previewStrip.map((item, idx) => {
            const isFeaturedBootPhoto = activeTab === 'photos' && idx === 0;
            const isMoreTile = idx === 2 && remainingCount > 0;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => openLightboxAt(idx)}
                className="group flex flex-col text-left focus:outline-none cursor-pointer"
              >
                <div className="relative aspect-[1/0.92] w-full overflow-hidden rounded-xl border border-slate-900/[0.09] bg-slate-100/80 shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
                  {item.kind === 'video' ? (
                    <>
                      <video
                        src={item.assetPath}
                        muted
                        playsInline
                        preload="metadata"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                      />
                      <div className="absolute inset-0 flex items-center justify-center bg-slate-950/18 transition-colors group-hover:bg-slate-950/28">
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/95 text-slate-900 shadow-sm backdrop-blur-sm">
                          <Play className="ml-0.5 h-3 w-3 fill-current" />
                        </span>
                      </div>
                      <span className="absolute right-1.5 top-1.5 rounded-md bg-[#161922]/85 px-1.5 py-0.5 font-mono text-[9px] font-medium uppercase tracking-wider text-white">
                        MP4
                      </span>
                    </>
                  ) : (
                    <img
                      src={item.assetPath}
                      alt={item.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                    />
                  )}

                  {/* Subtle Real Alma West Logo Badge anchored on the featured boot photo card */}
                  {isFeaturedBootPhoto && brandLogo && (
                    <span
                      className="absolute bottom-1.5 left-1.5 flex h-7 w-7 items-center justify-center overflow-hidden rounded-lg bg-[#1A1512]/92 p-1 ring-1 ring-white/40 shadow-[0_4px_12px_rgba(0,0,0,0.34)]"
                      title={`Logo ${brandName}`}
                    >
                      <img
                        src={brandLogo}
                        alt={`Logo ${brandName}`}
                        className="h-full w-full object-contain"
                      />
                    </span>
                  )}

                  {/* Remaining count pill on the 3rd thumbnail */}
                  {isMoreTile && (
                    <span className="absolute bottom-1.5 right-1.5 rounded-full bg-[#161922]/85 px-1.5 py-0.5 font-mono text-[9.5px] font-medium text-white backdrop-blur-sm">
                      +{remainingCount}
                    </span>
                  )}
                </div>

                <span className="mt-1.5 block w-full truncate text-[11px] font-medium tracking-[-0.005em] text-slate-600 transition-colors group-hover:text-slate-950">
                  {item.title}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Full-Resolution Editorial Lightbox Dialog */}
      <Dialog open={lightboxOpen} onOpenChange={setLightboxOpen}>
        <DialogContent className="max-w-3xl bg-white p-5 sm:p-6">
          <DialogHeader className="pr-8">
            <div className="flex flex-wrap items-center gap-2">
              {brandLogo && (
                <span className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-md bg-[#1A1512] p-0.5 ring-1 ring-slate-900/10">
                  <img
                    src={brandLogo}
                    alt={`Logo ${brandName}`}
                    className="h-full w-full object-contain"
                  />
                </span>
              )}
              <span className="font-mono text-[10.5px] font-medium uppercase tracking-[0.08em] text-slate-400">
                {brandName} {'//'}{' '}
                {selectedItem ? getKindLabel(selectedItem.kind) : 'GALERIA'} ·{' '}
                {activeItems.length > 0
                  ? `${String(lightboxIndex + 1).padStart(2, '0')} / ${String(activeItems.length).padStart(2, '0')}`
                  : '00 / 00'}
              </span>
              {selectedItem?.status && (
                <DuotonePillBadge
                  icon={getStatusPillConfig(selectedItem.status).icon}
                  label={selectedItem.status}
                  tone={getStatusPillConfig(selectedItem.status).tone}
                  size="xs"
                />
              )}
            </div>
            <DialogTitle className="pt-1 font-serif text-[25px] font-normal leading-tight text-slate-950">
              {selectedItem?.title ?? `Acervo ${brandName}`}
            </DialogTitle>
            {selectedItem?.caption && (
              <DialogDescription className="text-[12.5px] text-slate-500">
                {selectedItem.caption}
              </DialogDescription>
            )}
          </DialogHeader>

          {/* Lightbox Tab Bar using Image 8 DuotonePillBadges */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-900/[0.08] pb-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <DuotonePillBadge
                icon="boot"
                label={`Fotos Reais (${productGallery.length})`}
                tone="blue"
                size="xs"
                active={activeTab === 'photos'}
                onClick={() => switchTab('photos')}
                className={cn(
                  activeTab === 'photos'
                    ? 'opacity-100'
                    : 'opacity-65 hover:opacity-100',
                )}
              />
              <DuotonePillBadge
                icon="video"
                label={`Referências & Vídeos (${referenceMedia.length})`}
                tone="cyan"
                size="xs"
                active={activeTab === 'references'}
                onClick={() => switchTab('references')}
                className={cn(
                  activeTab === 'references'
                    ? 'opacity-100'
                    : 'opacity-65 hover:opacity-100',
                )}
              />
            </div>

            {activeItems.length > 1 && (
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => handleStep(-1)}
                  aria-label="Mídia anterior"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => handleStep(1)}
                  aria-label="Próxima mídia"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>

          {/* High-res Photo or Native Video Stage */}
          <div className="mt-3 flex min-h-[280px] items-center justify-center overflow-hidden rounded-xl border border-slate-900/[0.08] bg-slate-50/85">
            {selectedItem ? (
              selectedItem.kind === 'video' ? (
                <video
                  key={selectedItem.id}
                  src={selectedItem.assetPath}
                  controls
                  playsInline
                  className="max-h-[54vh] w-full bg-slate-950 object-contain"
                />
              ) : (
                <img
                  key={selectedItem.id}
                  src={selectedItem.assetPath}
                  alt={selectedItem.title}
                  className="max-h-[54vh] w-full object-contain"
                />
              )
            ) : (
              <p className="py-12 text-[12.5px] text-slate-400">
                Nenhuma mídia vinculada ainda
              </p>
            )}
          </div>

          {/* Filmstrip Thumbnail Selector */}
          {activeItems.length > 1 && (
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
              {activeItems.map((item, idx) => {
                const isSelected = idx === lightboxIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setLightboxIndex(idx)}
                    className={cn(
                      'relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border transition-all cursor-pointer focus:outline-none',
                      isSelected
                        ? 'border-[#FF8A1E] ring-2 ring-[#FF8A1E]/35 opacity-100'
                        : 'border-slate-900/[0.09] opacity-65 hover:opacity-100',
                    )}
                    title={item.title}
                  >
                    {item.kind === 'video' ? (
                      <>
                        <video
                          src={item.assetPath}
                          muted
                          playsInline
                          preload="metadata"
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute inset-0 flex items-center justify-center bg-slate-950/25 text-white">
                          <Play className="h-3 w-3 fill-current" />
                        </span>
                      </>
                    ) : (
                      <img
                        src={item.assetPath}
                        alt={item.title}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default RealMediaGallery;
