import { useEffect, useState } from 'react';

/** The edge a row-detail pane opens from. */
export type DetailSide = 'left' | 'right';

/** Docked beside the list, sharing its height, or a dismissible sheet over it. */
export type DetailPlacement = 'docked' | 'sheet';

/**
 * A pane docks only while the list keeps usable column width beside it. The collections
 * page opens its detail on the right and also carries the folder tree, so it runs out of
 * room earlier than the filter and trash pages, which only hold the list
 * (`docs/srsV0.1.1.md` §11: sheet at 1080x720 on collections, docked at 1440x720).
 */
export const DETAIL_DOCK_MIN_WIDTH: Readonly<Record<DetailSide, number>> = {
  left: 990,
  right: 1240,
};

export function detailPlacement(side: DetailSide, viewportWidth: number): DetailPlacement {
  return viewportWidth >= DETAIL_DOCK_MIN_WIDTH[side] ? 'docked' : 'sheet';
}

/** Tracks the window width so a pane can switch between docked and sheet as it resizes. */
export function useViewportWidth(): number {
  const [width, setWidth] = useState(() => (typeof window === 'undefined' ? 0 : window.innerWidth));

  useEffect(() => {
    const sync = () => setWidth(window.innerWidth);
    sync();
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, []);

  return width;
}
