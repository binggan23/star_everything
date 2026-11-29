import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';

/**
 * jsdom has no layout engine and no WebGL, but the React Bits components and the
 * specular surfaces still mount: they observe their own box, observe visibility, and
 * fall back to a static decorative element when the context cannot be created. Stub the
 * observers so the shells mount instead of throwing; the boxes stay 0×0, which is what
 * the components already guard for.
 */
class NoopResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

class NoopIntersectionObserver {
  root = null;
  rootMargin = '';
  thresholds: number[] = [];
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }
}

beforeEach(() => {
  vi.stubGlobal('fetch', () => {
    throw new Error('Live network requests are not allowed in tests.');
  });
  vi.stubGlobal('ResizeObserver', NoopResizeObserver);
  // jsdom's own `getContext` raises a "not implemented" jsdomError, which surfaces as a
  // `console.error` call. The components already fail soft on a null context, so answer
  // null quietly and keep the console clean for tests that assert on logging.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () => null as unknown as RenderingContext,
  );
  vi.stubGlobal('IntersectionObserver', NoopIntersectionObserver);
  // jsdom ships no `matchMedia`; the app never reads the motion query for behaviour,
  // but theme resolution subscribes to `(prefers-color-scheme: light)`.
  if (typeof window.matchMedia !== 'function') {
    vi.stubGlobal(
      'matchMedia',
      (query: string) =>
        ({
          matches: false,
          media: query,
          onchange: null,
          addEventListener: () => {},
          removeEventListener: () => {},
          addListener: () => {},
          removeListener: () => {},
          dispatchEvent: () => false,
        }) as unknown as MediaQueryList,
    );
  }
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
