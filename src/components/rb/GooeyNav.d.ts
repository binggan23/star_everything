import type { CSSProperties, FC, ReactNode } from 'react';

export type GooeyNavItem = { label?: string; href?: string; icon?: ReactNode };

export type GooeyNavProps = {
  items?: readonly GooeyNavItem[];
  initialActiveIndex?: number;
  activeIndex?: number;
  onChange?: (index: number, item: GooeyNavItem) => void;
  theme?: 'dark' | 'light';
  color?: string;
  activeTextColor?: string;
  colors?: readonly string[];
  size?: 'sm' | 'md' | 'lg';
  frame?: boolean;
  animationTime?: number;
  particleCount?: number;
  timeVariance?: number;
  spread?: number;
  gooeyness?: number;
  wobble?: number;
  hoverEffect?: boolean;
  /** App-controlled motion preference; when defined it wins over the OS query. */
  reducedMotion?: boolean;
  /** Accessible name for the navigation landmark. */
  label?: string;
  className?: string;
  style?: CSSProperties;
};

declare const GooeyNav: FC<GooeyNavProps>;
export default GooeyNav;
