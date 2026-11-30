# Vendored React Bits components

Source: [React Bits](https://reactbits.dev) by **David Haz**, vendored from the finalized
local prototype (`prototype/src/components/`). License: MIT + Commons Clause — see
[`LICENSE.md`](./LICENSE.md).

These are the real components the design specification names (`GradientWaves`,
`CrystalizedBall`, `CardSwap`, `GooeyNav`, `LaserFlow`, `SpecularButton`, `SpringCheck`,
`WakeSlider`). They are vendored rather than depended on so the app can make the
modifications below. Keep the `.css` files next to the `.jsx` files; the components import
them directly.

## Local modifications

Every modification is additive: with the new prop left `undefined`, behaviour matches
upstream.

1. **`reducedMotion` prop (all eight components).** Motion preference is an in-app setting
   (`Settings` in SQLite keeps only `theme` and `recognizeMetadata`; motion lives in
   `localStorage` via `src/app/appearance.ts`). Each component accepts an optional
   `reducedMotion?: boolean` that, when defined, wins over its internal
   `matchMedia('(prefers-reduced-motion: reduce)')` / `useReducedMotion()` read. The OS
   query is only consulted as a fallback when the prop is omitted.
   - `GradientWaves`, `CardSwap`, `CrystalizedBall`, `GooeyNav`, `LaserFlow`,
     `SpecularButton`: internal OS read replaced by `reducedMotion ?? <os read>`.
   - `SpringCheck`, `WakeSlider`: `reducedMotion ?? useReducedMotion()`.
2. **WebGL fails soft.** Context/renderer creation is wrapped in `try`/`catch` in
   `GradientWaves`, `CrystalizedBall`, `GooeyNav`, `LaserFlow` and `SpecularButton`.
   When WebGL2 is unavailable (jsdom under `npm test`, a WebView with the context blocked,
   a lost context) the component renders a plain decorative element of the same box size
   instead of throwing: `CrystalizedBall` appends `span.crystalized-ball__static`, the
   others keep their transparent canvas and existing CSS background.
3. **Accessible names.** `GooeyNav` accepts `label`, mapped to `aria-label` on its `<nav>`;
   `CardSwap` accepts `ariaLabel` (upstream hard-coded `"Card stack"`).

Upstream typography, colours and animation timing are unchanged; the Dusk palette and
sizes are passed as props from `src/components/*.tsx` wrappers.
