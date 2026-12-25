'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

export {
  WhopLogo,
  type WhopLogoProps,
  type WhopLogoVariant,
} from '@/components/icons/WhopLogo';

export interface SocialLogoProps {
  size?: number;
  className?: string;
}

/**
 * Official Instagram app emblem (`/assets/logos/instagram.png`).
 */
export function InstagramLogo({ size = 18, className }: SocialLogoProps) {
  return (
    <img
      src="/assets/logos/instagram.png"
      alt="Instagram"
      width={size}
      height={size}
      draggable={false}
      className={cn(
        'inline-block shrink-0 rounded-[22%] object-contain select-none',
        className,
      )}
      style={{ width: size, height: size }}
    />
  );
}

/**
 * Official Facebook app emblem (`/assets/logos/facebook.png`).
 */
export function FacebookLogo({ size = 18, className }: SocialLogoProps) {
  return (
    <img
      src="/assets/logos/facebook.png"
      alt="Facebook"
      width={size}
      height={size}
      draggable={false}
      className={cn(
        'inline-block shrink-0 rounded-full object-contain select-none',
        className,
      )}
      style={{ width: size, height: size }}
    />
  );
}
