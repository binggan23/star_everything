import type { ReactNode } from 'react';

import SpringCheck from './rb/SpringCheck';
import { useLightTheme } from './useLightTheme';

/**
 * SpringCheck takes concrete colours (they drive CSS variables), so the theme-aware
 * palette lives here instead of at every call site. Selection is conveyed by the tick
 * and fill, never by darkening a row.
 */
const PALETTES = {
  dark: { color: '#ece7ff', fillColor: '#c4b5fd', checkColor: '#17102b' },
  light: { color: '#3b2f63', fillColor: '#6b46ff', checkColor: '#ffffff' },
} as const;

export type CheckProps = {
  label: ReactNode;
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (next: boolean) => void;
  disabled?: boolean;
  boxSize?: number;
  boxRadius?: number;
  fontSize?: number;
  bounce?: number;
  strike?: 'left' | 'center' | 'right' | 'none';
  role?: 'checkbox' | 'radio';
  /** App-controlled motion preference; when defined it wins over the OS query. */
  reducedMotion?: boolean;
  ariaLabel?: string;
  className?: string;
};

export function Check({ reducedMotion, ...rest }: CheckProps) {
  const light = useLightTheme();
  return (
    <SpringCheck {...PALETTES[light ? 'light' : 'dark']} reducedMotion={reducedMotion} {...rest} />
  );
}
