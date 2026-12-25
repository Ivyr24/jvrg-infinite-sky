import type React from 'react';
import type { DuotoneTone } from '@/lib/types';

export type DuotoneIconName =
  | 'digital'
  | 'finance'
  | 'simple'
  | 'fast'
  | 'secure'
  | 'fluid'
  | 'graph'
  | 'phases'
  | 'dashboard'
  | 'video'
  | 'boot'
  | 'link'
  | 'store'
  | 'spark'
  | 'check'
  | 'flame'
  | 'eye'
  | 'users'
  | 'sync'
  | 'plus'
  | 'sliders'
  | 'search';

export interface DuotonePaletteEntry {
  border: string;
  bg: string;
  text: string;
  primary: string;
  secondary: string;
}

export const DUOTONE_PALETTE: Record<DuotoneTone, DuotonePaletteEntry> = {
  blue:   { border: '#1B66F0', bg: '#EBF3FF', text: '#1554C9', primary: '#1B66F0', secondary: '#8BB6FF' },
  green:  { border: '#129A67', bg: '#E8F8F0', text: '#0E7B52', primary: '#129A67', secondary: '#7CD9B4' },
  purple: { border: '#7C4DFF', bg: '#F2ECFF', text: '#6638DF', primary: '#7C4DFF', secondary: '#C1A7FF' },
  orange: { border: '#F57C00', bg: '#FFF3E6', text: '#C45A00', primary: '#F57C00', secondary: '#FFBE78' },
  navy:   { border: '#213B8C', bg: '#ECEFF9', text: '#1B3175', primary: '#213B8C', secondary: '#8E9FD0' },
  cyan:   { border: '#06A5B8', bg: '#E7F9FB', text: '#067B8A', primary: '#06A5B8', secondary: '#7FDCE7' },
};

const DEFAULT_TONE_BY_ICON: Record<DuotoneIconName, DuotoneTone> = {
  digital: 'blue',
  finance: 'green',
  simple: 'purple',
  fast: 'orange',
  secure: 'navy',
  fluid: 'cyan',
  graph: 'purple',
  phases: 'navy',
  dashboard: 'blue',
  video: 'orange',
  boot: 'orange',
  link: 'cyan',
  store: 'green',
  spark: 'purple',
  check: 'green',
  flame: 'orange',
  eye: 'blue',
  users: 'navy',
  sync: 'cyan',
  plus: 'blue',
  sliders: 'navy',
  search: 'blue',
};

export interface DuotoneIconProps {
  name: DuotoneIconName;
  tone?: DuotoneTone;
  size?: number;
  className?: string;
}

function renderGlyph(
  name: DuotoneIconName,
  primary: string,
  secondary: string,
): React.JSX.Element {
  switch (name) {
    /* 1. Digital (Image 8 exact): plump soft-blue monitor screen + crisp arched stand */
    case 'digital':
      return (
        <>
          <rect x="2.2" y="3.6" width="19.6" height="12.8" rx="3.8" fill={secondary} />
          <path
            d="M6.6 20.3C9.8 18.7 14.2 18.7 17.4 20.3"
            stroke={primary}
            strokeWidth="2.35"
            strokeLinecap="round"
            fill="none"
          />
        </>
      );

    /* 2. Finance (Image 8 exact): plump soft-green briefcase + dark-green handle, flap creases & $ */
    case 'finance':
      return (
        <>
          <path
            d="M8.8 7.5V5.55C8.8 4.45 9.7 3.6 10.8 3.6H13.2C14.3 3.6 15.2 4.45 15.2 5.55V7.5"
            stroke={primary}
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <rect x="2.2" y="6.8" width="19.6" height="13.8" rx="3.8" fill={secondary} />
          <path
            d="M2.2 10.95L6.85 12.55C7.42 12.75 7.72 13.37 7.52 13.94C7.32 14.51 6.7 14.81 6.13 14.61L2.2 13.25V10.95Z"
            fill={primary}
          />
          <path
            d="M21.8 10.95L17.15 12.55C16.58 12.75 16.28 13.37 16.48 13.94C16.68 14.51 17.3 14.81 17.87 14.61L21.8 13.25V10.95Z"
            fill={primary}
          />
          <path
            d="M12 9.15V18.25"
            stroke={primary}
            strokeWidth="1.95"
            strokeLinecap="round"
          />
          <path
            d="M14.35 11.45C14.12 10.55 13.22 10.1 12.05 10.1C10.8 10.1 9.85 10.7 9.85 11.65C9.85 12.6 10.7 13.05 12.05 13.35C13.45 13.65 14.42 14.15 14.42 15.2C14.42 16.25 13.42 16.95 12 16.95C10.75 16.95 9.85 16.45 9.6 15.55"
            stroke={primary}
            strokeWidth="2.05"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </>
      );

    /* 3. Simple (Image 8 exact): plump soft-purple rounded square + graceful overhanging feather */
    case 'simple':
      return (
        <>
          <rect x="3.2" y="4.8" width="15.8" height="15.8" rx="4.2" fill={secondary} />
          <path
            d="M7.6 17.5C9.3 14.1 12.7 10.2 17.4 6.6"
            stroke={primary}
            strokeWidth="2.15"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M20.3 3.3C16.25 3.55 12.1 5.8 9.8 9.2C8.6 11.0 8.15 12.8 8.35 14.4C9.85 14.8 11.85 14.6 13.65 13.6L12.65 12.5L14.85 12.5C16.55 11.2 18.15 9.4 19.25 7.2C19.85 5.9 20.25 4.55 20.3 3.3Z"
            fill={primary}
          />
        </>
      );

    /* 4. Fast (Image 8 exact): soft-orange circle + bold crisp lightning bolt */
    case 'fast':
      return (
        <>
          <circle cx="12" cy="12" r="9.6" fill={secondary} />
          <path
            d="M13.35 5.45C13.65 5.05 14.3 5.32 14.2 5.82L13.15 10.65H16.25C16.75 10.65 17.04 11.22 16.74 11.63L10.65 18.55C10.35 18.95 9.7 18.68 9.8 18.18L10.85 13.35H7.75C7.25 13.35 6.96 12.78 7.26 12.37L13.35 5.45Z"
            fill={primary}
          />
        </>
      );

    /* 5. Secure (Image 8 exact): plump soft-navy shield + bold rounded checkmark */
    case 'secure':
      return (
        <>
          <path
            d="M12 2.6C12.35 2.6 12.7 2.68 13.02 2.82L19.05 5.35C19.86 5.69 20.4 6.48 20.4 7.36V11.85C20.4 16.38 17.28 19.72 12.74 21.22C12.26 21.38 11.74 21.38 11.26 21.22C6.72 19.72 3.6 16.38 3.6 11.85V7.36C3.6 6.48 4.14 5.69 4.95 5.35L10.98 2.82C11.3 2.68 11.65 2.6 12 2.6Z"
            fill={secondary}
          />
          <path
            d="M8.5 12.25L10.95 14.7L15.75 9.65"
            stroke={primary}
            strokeWidth="2.45"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </>
      );

    /* 6. Fluid (Image 8 exact): 3 soft-cyan rounded waves + crisp bottom-right teardrop */
    case 'fluid':
      return (
        <>
          <path
            d="M3.2 7.2C5.0 5.3 7.2 5.3 9.0 7.2C10.8 9.1 13.0 9.1 14.8 7.2C16.4 5.5 18.2 5.5 19.8 7.0"
            stroke={secondary}
            strokeWidth="2.35"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M3.2 12.5C5.0 10.6 7.2 10.6 9.0 12.5C10.2 13.75 11.4 14.0 12.45 13.3"
            stroke={secondary}
            strokeWidth="2.35"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M3.2 17.8C5.0 15.9 7.2 15.9 9.0 17.8C9.95 18.8 10.9 19.05 11.75 18.6"
            stroke={secondary}
            strokeWidth="2.35"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M17.4 10.6C17.65 10.6 17.88 10.74 18.02 10.97C19.25 13.02 20.8 15.05 20.8 16.95C20.8 18.9 19.28 20.45 17.4 20.45C15.52 20.45 14.0 18.9 14.0 16.95C14.0 15.05 15.55 13.02 16.78 10.97C16.92 10.74 17.15 10.6 17.4 10.6Z"
            fill={primary}
          />
        </>
      );

    /* 7. Graph: plump constellation network hub & satellite nodes */
    case 'graph':
      return (
        <>
          <path
            d="M12 12L5.9 6.7M12 12L18.1 6.9M12 12L6.3 17.7M12 12L17.9 17.4"
            stroke={secondary}
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <circle cx="5.9" cy="6.7" r="3.0" fill={secondary} />
          <circle cx="17.9" cy="17.4" r="3.0" fill={secondary} />
          <circle cx="18.1" cy="6.9" r="2.4" fill={primary} />
          <circle cx="6.3" cy="17.7" r="2.4" fill={primary} />
          <circle cx="12" cy="12" r="3.7" fill={primary} />
        </>
      );

    /* 8. Phases: stacked isometric duotone diamond + soft lower layers */
    case 'phases':
      return (
        <>
          <path
            d="M4.2 12.2L12 16.05L19.8 12.2"
            stroke={secondary}
            strokeWidth="2.65"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <path
            d="M4.2 16.4L12 20.25L19.8 16.4"
            stroke={secondary}
            strokeWidth="2.65"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <path
            d="M11.15 3.45C11.68 3.18 12.32 3.18 12.85 3.45L20.05 7.05C20.78 7.42 20.78 8.46 20.05 8.83L12.85 12.43C12.32 12.7 11.68 12.7 11.15 12.43L3.95 8.83C3.22 8.46 3.22 7.42 3.95 7.05L11.15 3.45Z"
            fill={primary}
          />
        </>
      );

    /* 9. Dashboard: plump 2x2 rounded bento cards */
    case 'dashboard':
      return (
        <>
          <rect x="3" y="3" width="8.2" height="10.4" rx="2.6" fill={primary} />
          <rect x="12.8" y="3" width="8.2" height="6.6" rx="2.6" fill={secondary} />
          <rect x="3" y="15" width="8.2" height="6" rx="2.6" fill={secondary} />
          <rect x="12.8" y="11.2" width="8.2" height="9.8" rx="2.6" fill={primary} />
        </>
      );

    /* 10. Video: plump rounded media frame + bold rounded play triangle */
    case 'video':
      return (
        <>
          <rect x="2.4" y="4.2" width="19.2" height="15.6" rx="4.4" fill={secondary} />
          <path
            d="M10.1 9.05C10.1 8.32 10.9 7.88 11.52 8.26L16.3 11.21C16.88 11.57 16.88 12.43 16.3 12.79L11.52 15.74C10.9 16.12 10.1 15.68 10.1 14.95V9.05Z"
            fill={primary}
          />
        </>
      );

    /* 11. Boot: plump Western boot silhouette + crisp sole, heel & V-stitch accent */
    case 'boot':
      return (
        <>
          <path
            d="M7.5 3.2C8.4 3.2 9.4 4.1 10.8 4.1C12.2 4.1 13.2 3.2 14.1 3.2C14.7 3.2 15.2 3.7 15.2 4.4V12.5C15.2 13.4 15.8 14.15 16.7 14.4L19.4 15.1C20.5 15.4 21.2 16.3 21.2 17.4V18.2C21.2 19.3 20.3 20.1 19.2 20.1H6.6C5.6 20.1 4.9 19.3 5.0 18.3L6.3 4.4C6.4 3.7 6.9 3.2 7.5 3.2Z"
            fill={secondary}
          />
          <path
            d="M5.1 18.0H20.85C20.95 19.35 19.9 20.35 18.6 20.35H12.4C11.75 20.35 11.25 19.95 11.05 19.45H10.45V19.9C10.45 20.45 10.0 20.85 9.45 20.85H6.2C5.6 20.85 5.1 20.35 5.1 19.75V18.0Z"
            fill={primary}
          />
          <path
            d="M8.4 8.6L10.65 10.65L12.9 8.6"
            stroke={primary}
            strokeWidth="2.0"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </>
      );

    /* 12. Link: plump pill capsule backdrop + bold interlocking chain link */
    case 'link':
      return (
        <>
          <rect x="2.4" y="5.2" width="19.2" height="13.6" rx="6.8" fill={secondary} />
          <path
            d="M10.1 9.4H8.65C7.2 9.4 6.05 10.55 6.05 12C6.05 13.45 7.2 14.6 8.65 14.6H10.1"
            stroke={primary}
            strokeWidth="2.25"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M13.9 9.4H15.35C16.8 9.4 17.95 10.55 17.95 12C17.95 13.45 16.8 14.6 15.35 14.6H13.9"
            stroke={primary}
            strokeWidth="2.25"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M9.6 12H14.4"
            stroke={primary}
            strokeWidth="2.25"
            strokeLinecap="round"
          />
        </>
      );

    /* 13. Store: plump rounded storefront + bold awning canopy & arched door */
    case 'store':
      return (
        <>
          <rect x="3.8" y="9.0" width="16.4" height="11.6" rx="3.0" fill={secondary} />
          <path
            d="M4.3 3.6H19.7C20.5 3.6 21.15 4.15 21.35 4.9L22.05 7.7C22.3 8.75 21.5 9.8 20.4 9.8H3.6C2.5 9.8 1.7 8.75 1.95 7.7L2.65 4.9C2.85 4.15 3.5 3.6 4.3 3.6Z"
            fill={primary}
          />
          <path
            d="M9.5 20.6V15.35C9.5 14.0 10.62 12.9 12 12.9C13.38 12.9 14.5 14.0 14.5 15.35V20.6H9.5Z"
            fill={primary}
          />
        </>
      );

    /* 14. Spark: plump soft rounded badge + crisp 4-point sparkle star & glint */
    case 'spark':
      return (
        <>
          <rect x="3" y="3" width="18" height="18" rx="5.5" fill={secondary} />
          <path
            d="M10.7 7.4C11.2 10.55 12.25 11.6 15.4 12.1C12.25 12.6 11.2 13.65 10.7 16.8C10.2 13.65 9.15 12.6 6.0 12.1C9.15 11.6 10.2 10.55 10.7 7.4Z"
            fill={primary}
          />
          <circle cx="16.4" cy="7.5" r="1.55" fill={primary} />
        </>
      );

    /* 15. Check: plump soft circle + bold rounded checkmark */
    case 'check':
      return (
        <>
          <circle cx="12" cy="12" r="9.6" fill={secondary} />
          <path
            d="M8.1 12.3L10.75 14.95L16.1 9.4"
            stroke={primary}
            strokeWidth="2.55"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </>
      );

    /* 16. Flame: plump soft outer flame + crisp inner core teardrop */
    case 'flame':
      return (
        <>
          <path
            d="M12.6 2.8C13.1 2.5 13.75 2.9 13.65 3.5C13.35 5.45 14.6 6.95 16.2 8.45C18.25 10.35 19.6 12.25 19.6 14.65C19.6 18.55 16.35 21.4 12.1 21.4C7.7 21.4 4.4 18.4 4.4 14.35C4.4 11.4 6.1 8.85 8.15 6.85C8.55 6.45 9.25 6.75 9.2 7.35C9.12 8.2 9.45 8.95 9.95 9.4C10.15 6.9 11.1 4.1 12.6 2.8Z"
            fill={secondary}
          />
          <path
            d="M12.15 11.5C12.45 11.35 12.8 11.55 12.85 11.9C13.1 13.4 14.6 14.35 14.6 16.25C14.6 17.95 13.4 19.15 11.95 19.15C10.5 19.15 9.35 17.95 9.35 16.35C9.35 14.65 10.55 13.05 11.8 11.75C11.9 11.63 12.02 11.55 12.15 11.5Z"
            fill={primary}
          />
        </>
      );

    /* 17. Eye: plump soft almond eye + crisp solid iris circle */
    case 'eye':
      return (
        <>
          <path
            d="M2.6 11.4C4.4 7.3 8.0 5.1 12 5.1C16.0 5.1 19.6 7.3 21.4 11.4C21.65 11.8 21.65 12.2 21.4 12.6C19.6 16.7 16.0 18.9 12 18.9C8.0 18.9 4.4 16.7 2.6 12.6C2.35 12.2 2.35 11.8 2.6 11.4Z"
            fill={secondary}
          />
          <circle cx="12" cy="12" r="3.85" fill={primary} />
        </>
      );

    /* 18. Users: plump soft companion silhouette + bold foreground user */
    case 'users':
      return (
        <>
          <circle cx="16.4" cy="8.2" r="3.0" fill={secondary} />
          <path
            d="M12.6 19.4H20.2C21.05 19.4 21.7 18.7 21.55 17.85C21.1 15.15 18.95 13.3 16.3 13.3C14.7 13.3 13.25 13.95 12.3 15.05L12.6 19.4Z"
            fill={secondary}
          />
          <circle cx="9.2" cy="7.6" r="3.6" fill={primary} />
          <path
            d="M2.6 18.4C3.05 15.15 5.8 13.1 9.2 13.1C12.6 13.1 15.35 15.15 15.8 18.4C15.92 19.25 15.25 20.0 14.4 20.0H4.0C3.15 20.0 2.48 19.25 2.6 18.4Z"
            fill={primary}
          />
        </>
      );

    /* 19. Sync: plump soft circle + crisp dual curved refresh arrows */
    case 'sync':
      return (
        <>
          <circle cx="12" cy="12" r="9.6" fill={secondary} />
          <path
            d="M7.75 11.15A4.45 4.45 0 0 1 15.55 9.25"
            stroke={primary}
            strokeWidth="2.15"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M16.15 7.15L16.5 10.55L13.1 10.15Z"
            fill={primary}
            stroke={primary}
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
          <path
            d="M16.25 12.85A4.45 4.45 0 0 1 8.45 14.75"
            stroke={primary}
            strokeWidth="2.15"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M7.85 16.85L7.5 13.45L10.9 13.85Z"
            fill={primary}
            stroke={primary}
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
        </>
      );

    /* 20. Plus: plump soft rounded square + bold rounded plus sign */
    case 'plus':
      return (
        <>
          <rect x="3" y="3" width="18" height="18" rx="5.5" fill={secondary} />
          <path
            d="M12 7.8V16.2M7.8 12H16.2"
            stroke={primary}
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </>
      );

    /* 21. Sliders: 3 plump soft horizontal tracks + bold staggered knob dots */
    case 'sliders':
      return (
        <>
          <path
            d="M4.2 6.6H19.8M4.2 12H19.8M4.2 17.4H19.8"
            stroke={secondary}
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <circle cx="9.2" cy="6.6" r="2.75" fill={primary} />
          <circle cx="15.4" cy="12" r="2.75" fill={primary} />
          <circle cx="10.2" cy="17.4" r="2.75" fill={primary} />
        </>
      );

    /* 22. Search: plump soft-filled lens + bold duotone rim & thick rounded handle */
    case 'search':
      return (
        <>
          <path
            d="M15.1 15.1L20.1 20.1"
            stroke={primary}
            strokeWidth="3.3"
            strokeLinecap="round"
          />
          <circle
            cx="10.4"
            cy="10.4"
            r="6.2"
            fill={secondary}
            stroke={primary}
            strokeWidth="2.5"
          />
        </>
      );
  }
}

export function DuotoneIcon({
  name,
  tone,
  size = 18,
  className,
}: DuotoneIconProps): React.JSX.Element {
  const resolvedTone = tone ?? DEFAULT_TONE_BY_ICON[name];
  const palette = DUOTONE_PALETTE[resolvedTone];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      {renderGlyph(name, palette.primary, palette.secondary)}
    </svg>
  );
}

export default DuotoneIcon;
