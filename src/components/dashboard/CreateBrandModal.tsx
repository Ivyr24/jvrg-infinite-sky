'use client';

import * as React from 'react';
import type { AccentTone, CreateBrandPayload, DuotoneTone } from '@/lib/types';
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
} from '@/components/ui/primitives';
import type { DuotoneIconName } from '@/components/icons/DuotoneIcons';
import { DuotonePillBadge } from '@/components/icons/DuotonePillBadge';
import { PixelMosaicBorder } from '@/components/art/PixelMosaicBorder';

export interface CreateBrandModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreateBrand: (payload: CreateBrandPayload) => Promise<void>;
}

interface ToneOption {
  tone: AccentTone;
  label: string;
  pillTone: DuotoneTone;
  icon: DuotoneIconName;
}

const TONE_OPTIONS: ToneOption[] = [
  {
    tone: 'coral',
    label: 'Solar',
    pillTone: 'orange',
    icon: 'flame',
  },
  {
    tone: 'cobalt',
    label: 'Ultramarine',
    pillTone: 'blue',
    icon: 'digital',
  },
  {
    tone: 'gold',
    label: 'Sky',
    pillTone: 'cyan',
    icon: 'fluid',
  },
  {
    tone: 'rose',
    label: 'Lavender',
    pillTone: 'purple',
    icon: 'simple',
  },
];

function parseNumericField(raw: string, fallback: number): number {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  if (!cleaned) return fallback;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : fallback;
}

export function CreateBrandModal({
  open,
  onOpenChange,
  onCreateBrand,
}: CreateBrandModalProps) {
  const [name, setName] = React.useState('');
  const [niche, setNiche] = React.useState('');
  const [tagline, setTagline] = React.useState('');
  const [tone, setTone] = React.useState<AccentTone>('coral');
  const [revenueTarget, setRevenueTarget] = React.useState('100000');
  const [viewsTarget, setViewsTarget] = React.useState('1000000');
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const resetForm = React.useCallback(() => {
    setName('');
    setNiche('');
    setTagline('');
    setTone('coral');
    setRevenueTarget('100000');
    setViewsTarget('1000000');
    setError(null);
  }, []);

  React.useEffect(() => {
    if (!open) {
      setError(null);
    }
  }, [open]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = name.trim();
    const trimmedNiche = niche.trim();

    if (!trimmedName) {
      setError('Informe o nome da marca para continuar.');
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      const payload: CreateBrandPayload = {
        name: trimmedName,
        niche: trimmedNiche || 'Nova Vertical',
        tagline:
          tagline.trim() ||
          `${trimmedNiche || 'Nova Vertical'} · IG/FB → Whop`,
        tone,
        revenueTarget: parseNumericField(revenueTarget, 100_000),
        viewsTarget: parseNumericField(viewsTarget, 1_000_000),
      };

      await onCreateBrand(payload);
      resetForm();
      onOpenChange(false);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Não foi possível criar a marca. Tente novamente.';
      setError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[520px] overflow-hidden border-slate-900/[0.1] bg-white p-0 shadow-[0_24px_64px_rgba(14,32,96,0.22)]">
        <div className="p-6 pb-5">
          <DialogHeader>
            <div className="mb-2.5 flex flex-wrap items-center gap-2 pr-8">
              <DuotonePillBadge
                icon="spark"
                label="New Brand"
                tone="purple"
                size="xs"
              />
              <DuotonePillBadge
                icon="finance"
                label="Whop Ready"
                tone="green"
                size="xs"
              />
            </div>
            <DialogTitle className="font-sans text-[26px] font-semibold leading-[1.1] tracking-[-0.03em] text-slate-950">
              Adicionar nova marca
            </DialogTitle>
            <DialogDescription className="pt-1 font-sans text-[13px] text-slate-500">
              Crie uma nova constelação no céu JVRG com metas próprias de
              faturamento Whop e alcance orgânico.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="space-y-1.5">
              <Label
                htmlFor="create-brand-name"
                className="font-sans text-[12px] font-semibold tracking-[-0.015em] text-slate-700"
              >
                Nome da Marca
              </Label>
              <Input
                id="create-brand-name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Ex: Solara Western"
                autoFocus
                disabled={isSubmitting}
                className="bg-[#FAF9F6] focus-visible:bg-white"
              />
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label
                  htmlFor="create-brand-niche"
                  className="font-sans text-[12px] font-semibold tracking-[-0.015em] text-slate-700"
                >
                  Nicho
                </Label>
                <Input
                  id="create-brand-niche"
                  value={niche}
                  onChange={(e) => setNiche(e.target.value)}
                  placeholder="Ex: Cowgirl Boots"
                  disabled={isSubmitting}
                  className="bg-[#FAF9F6] focus-visible:bg-white"
                />
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="create-brand-tagline"
                  className="font-sans text-[12px] font-semibold tracking-[-0.015em] text-slate-700"
                >
                  Tagline / Funil
                </Label>
                <Input
                  id="create-brand-tagline"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  placeholder={`${niche.trim() || 'Nicho'} · IG/FB → Whop`}
                  disabled={isSubmitting}
                  className="bg-[#FAF9F6] focus-visible:bg-white"
                />
              </div>
            </div>

            {/* Duotone Pill Tone Selector */}
            <div className="space-y-2">
              <Label className="font-sans text-[12px] font-semibold tracking-[-0.015em] text-slate-700">
                Paleta da Constelação
              </Label>
              <div className="flex flex-wrap items-center gap-2">
                {TONE_OPTIONS.map((option) => (
                  <DuotonePillBadge
                    key={option.tone}
                    icon={option.icon}
                    label={option.label}
                    tone={option.pillTone}
                    size="sm"
                    active={tone === option.tone}
                    onClick={() => {
                      if (!isSubmitting) setTone(option.tone);
                    }}
                    className={
                      tone === option.tone
                        ? 'opacity-100 shadow-sm'
                        : 'opacity-70 hover:opacity-100'
                    }
                  />
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label
                  htmlFor="create-brand-revenue-target"
                  className="font-sans text-[12px] font-semibold tracking-[-0.015em] text-slate-700"
                >
                  Meta Faturamento (USD)
                </Label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[12.5px] text-slate-400">
                    $
                  </span>
                  <Input
                    id="create-brand-revenue-target"
                    type="text"
                    inputMode="numeric"
                    value={revenueTarget}
                    onChange={(e) => setRevenueTarget(e.target.value)}
                    className="bg-[#FAF9F6] pl-6 tabular-nums focus-visible:bg-white"
                    placeholder="100000"
                    disabled={isSubmitting}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="create-brand-views-target"
                  className="font-sans text-[12px] font-semibold tracking-[-0.015em] text-slate-700"
                >
                  Meta Views
                </Label>
                <Input
                  id="create-brand-views-target"
                  type="text"
                  inputMode="numeric"
                  value={viewsTarget}
                  onChange={(e) => setViewsTarget(e.target.value)}
                  className="bg-[#FAF9F6] tabular-nums focus-visible:bg-white"
                  placeholder="1000000"
                  disabled={isSubmitting}
                />
              </div>
            </div>

            {error ? (
              <p className="rounded-lg border border-red-500/20 bg-red-50/90 px-3 py-2 text-[12px] text-red-700">
                {error}
              </p>
            ) : null}

            <DialogFooter className="pt-1">
              <Button
                type="button"
                variant="ghost"
                onClick={() => onOpenChange(false)}
                disabled={isSubmitting}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                variant="default"
                disabled={isSubmitting}
                className="rounded-full bg-[#141519] px-5 hover:bg-[#23262F]"
              >
                {isSubmitting ? 'Criando marca...' : 'Criar marca'}
              </Button>
            </DialogFooter>
          </form>
        </div>

        {/* Image 5 signature sky-blue pixel mosaic skirt */}
        <PixelMosaicBorder variant="sky-blue" rows={3} className="w-full" />
      </DialogContent>
    </Dialog>
  );
}

export default CreateBrandModal;
