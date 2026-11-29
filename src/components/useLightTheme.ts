import { useEffect, useState } from 'react';

/**
 * The theme is a class on `<html>` (see `src/app/appearance.ts`), so components whose
 * colours live in WebGL shaders — which need real colour strings, not `var()` — can read
 * it from there instead of threading the setting through every prop.
 */
export function useLightTheme(): boolean {
  const [light, setLight] = useState(
    () => typeof document !== 'undefined' && document.documentElement.classList.contains('light'),
  );

  useEffect(() => {
    const read = () => setLight(document.documentElement.classList.contains('light'));
    read();
    const observer = new MutationObserver(read);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  return light;
}
