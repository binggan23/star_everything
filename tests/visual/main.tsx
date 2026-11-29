import { createRoot } from 'react-dom/client';

import { App } from '../../src/app/App';
import type { MetadataRecognizer } from '../../src/domain/metadata';
import '../../src/styles.css';
import { createVisualRepository } from './fixture';

/**
 * The visual harness entry point: the real `App` on a deterministic, read-only fixture.
 * Loaded only through `visual.html` by Playwright — never by `src/main.tsx`, never by
 * `npm run build`.
 */

const recognizer: MetadataRecognizer = {
  async recognize() {
    return { platform: null, url: null, title: null, author: null, problem: 'NO_INPUT' };
  },
};

// Deterministic appearance: by default reduced motion, so every static scene is
// comparable; `?motion=full` keeps it off so the transition and WebGL tests can observe
// real motion. Surface opacity stays at its default.
const fullMotion = new URLSearchParams(window.location.search).get('motion') === 'full';
window.localStorage.clear();
window.localStorage.setItem(
  'star-everything.appearance',
  JSON.stringify({ surfaceOpacity: 91, reducedMotion: !fullMotion }),
);

const root = document.getElementById('root');
if (root === null) throw new Error('Missing #root element');

createRoot(root).render(<App repository={createVisualRepository()} recognizer={recognizer} />);
