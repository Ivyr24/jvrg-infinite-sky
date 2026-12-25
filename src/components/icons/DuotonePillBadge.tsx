import type React from 'react';
import type { DuotoneTone } from '@/lib/types';
import { cn } from '@/lib/utils';
import {
  DUOTONE_PALETTE,
  DuotoneIcon,
  type DuotoneIconName,
} from './DuotoneIcons';

export interface DuotonePillBadgeProps {
  icon: DuotoneIconName;
  label: string;
  tone: DuotoneTone;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
  onClick?: () => void;
  active?: boolean;
}

const SIZE_STYLES: Record<
  NonNullable<DuotonePillBadgeProps['size']>,
  { pill: string; icon: number }
> = {
  xs: { pill: 'px-2 py-0.5 text-[11px] gap-1', icon: 13 },
  sm: { pill: 'px-2.5 py-1 text-[12px] gap-1.5', icon: 15 },
  md: { pill: 'px-3.5 py-1.5 text-[13.5px] gap-2', icon: 18 },
};

type PillCSSProperties = React.CSSProperties & {
  '--tw-ring-color'?: string;
};

export function DuotonePillBadge({
  icon,
  label,
  tone,
  size = 'sm',
  className,
  onClick,
  active = false,
}: DuotonePillBadgeProps): React.JSX.Element {
  const palette = DUOTONE_PALETTE[tone];
  const sizing = SIZE_STYLES[size];

  const baseClassName = cn(
    'inline-flex items-center justify-center rounded-full border-[1.5px] font-medium leading-none tracking-[-0.01em] whitespace-nowrap select-none',
    sizing.pill,
    active && 'ring-2 ring-offset-1',
    onClick &&
      'cursor-pointer transition-all duration-150 hover:-translate-y-[0.5px] hover:brightness-[0.97] active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1',
    className,
  );

  const style: PillCSSProperties = {
    borderColor: palette.border,
    backgroundColor: palette.bg,
    color: palette.text,
    boxShadow: active
      ? `0 2px 8px ${palette.border}33, 0 1px 0 0 ${palette.border}`
      : `0 1px 0 0 ${palette.border}`,
    '--tw-ring-color': palette.border,
  };

  const content = (
    <>
      <DuotoneIcon
        name={icon}
        tone={tone}
        size={sizing.icon}
        className="shrink-0"
      />
      <span>{label}</span>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        className={baseClassName}
        style={style}
      >
        {content}
      </button>
    );
  }

  return (
    <span className={baseClassName} style={style}>
      {content}
    </span>
  );
}

export default DuotonePillBadge;
