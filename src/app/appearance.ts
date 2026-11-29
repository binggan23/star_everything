import { useCallback, useEffect, useLayoutEffect, useState } from 'react';

import type { Settings } from '../domain/settings';

/**
 * Presentational preferences live in `localStorage`, not in SQLite: panel opacity and
 * reduced motion describe this machine, not the collection. The app setting is the
 * authority for motion — the OS `prefers-reduced-motion` query is never read for
 * behaviour decisions (see `src/components/rb/README.md`).
 */
export type Appearance = { surfaceOpacity: number; reducedMotion: boolean };

export const APPEARANCE_STORAGE_KEY = 'star-everything.appearance';
export const MIN_SURFACE_OPACITY = 55;
export const MAX_SURFACE_OPACITY = 100;

export const defaultAppearance: Appearance = { surfaceOpacity: 91, reducedMotion: false };

const clamp = (value: number) =>
  Math.min(MAX_SURFACE_OPACITY, Math.max(MIN_SURFACE_OPACITY, value));

/** Reads a stored preference, tolerating absent, partial or corrupt values. */
export function readAppearance(storage: Pick<Storage, 'getItem'> | undefined): Appearance {
  try {
    const raw = storage?.getItem(APPEARANCE_STORAGE_KEY);
    if (!raw) return defaultAppearance;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return defaultAppearance;
    const { surfaceOpacity, reducedMotion } = parsed as Partial<Appearance>;
    return {
      surfaceOpacity:
        typeof surfaceOpacity === 'number' && Number.isFinite(surfaceOpacity)
          ? clamp(Math.round(surfaceOpacity))
          : defaultAppearance.surfaceOpacity,
      reducedMotion:
        typeof reducedMotion === 'boolean' ? reducedMotion : defaultAppearance.reducedMotion,
    };
  } catch {
    return defaultAppearance;
  }
}

function browserStorage(): Storage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

/** Applies the panel opacity to `<html>`; CSS derives `--surface` from it. */
export function applySurfaceOpacity(appearance: Appearance): void {
  document.documentElement.style.setProperty(
    '--surface-alpha',
    String(appearance.surfaceOpacity / 100),
  );
}

/**
 * Applies the presentational preferences to `<html>`: the opacity drives `--surface`, and
 * `data-motion` lets CSS opt out of decorative transitions from the app switch instead of
 * the OS query.
 */
export function applyAppearance(appearance: Appearance): void {
  applySurfaceOpacity(appearance);
  document.documentElement.dataset.motion = appearance.reducedMotion ? 'reduced' : 'full';
}

// Apply the stored opacity before the first paint so a restart does not flash the
// default panel opacity for a frame.
if (typeof document !== 'undefined') {
  applyAppearance(readAppearance(browserStorage()));
}

export function useAppearance(): {
  appearance: Appearance;
  setAppearance: (next: Appearance) => void;
} {
  const [appearance, setStored] = useState<Appearance>(() => readAppearance(browserStorage()));

  // A layout effect applies before the browser paints the new value.
  useLayoutEffect(() => {
    applyAppearance(appearance);
  }, [appearance]);

  const setAppearance = useCallback((next: Appearance) => {
    const clean = {
      surfaceOpacity: clamp(Math.round(next.surfaceOpacity)),
      reducedMotion: next.reducedMotion,
    };
    setStored(clean);
    try {
      browserStorage()?.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(clean));
    } catch {
      // A full or blocked storage quota must not break the UI.
    }
  }, []);

  return { appearance, setAppearance };
}

/**
 * Keeps `<html class="light">` and `data-theme` in sync with the saved theme. `system`
 * follows the OS while the app runs; the ported design system keys off the `.light`
 * class, tests read the resolved palette from `data-theme`.
 */
export function useLightThemeClass(theme: Settings['theme']): boolean {
  const [light, setLight] = useState(() => document.documentElement.classList.contains('light'));

  useEffect(() => {
    const query =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: light)')
        : null;
    const apply = () => {
      const next = theme === 'light' || (theme === 'system' && (query?.matches ?? false));
      document.documentElement.classList.toggle('light', next);
      document.documentElement.dataset.theme = next ? 'light' : 'dark';
      setLight(next);
    };
    apply();
    if (theme !== 'system' || query === null) return undefined;
    query.addEventListener('change', apply);
    return () => query.removeEventListener('change', apply);
  }, [theme]);

  return light;
}
