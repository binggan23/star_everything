import type { ForwardRefExoticComponent, ReactNode, RefAttributes } from 'react';

export type CardSwapHandle = { next: () => void; prev: () => void };

export type CardSwapProps = {
  items?: readonly unknown[];
  width?: number;
  height?: number;
  cardDistance?: number;
  verticalDistance?: number;
  depth?: number;
  skewAmount?: number;
  visibleCards?: number;
  delay?: number;
  autoplay?: boolean;
  pauseOnHover?: boolean;
  draggable?: boolean;
  speed?: number;
  bounce?: number;
  parallax?: number;
  hoverSpread?: number;
  dim?: number;
  cardRadius?: number;
  intro?: boolean;
  theme?: 'dark' | 'light';
  onCardClick?: (index: number) => void;
  onChange?: (frontIndex: number) => void;
  /** App-controlled motion preference; when defined it wins over the OS query. */
  reducedMotion?: boolean;
  /** Accessible name for the deck region. */
  ariaLabel?: string;
  className?: string;
  children?: ReactNode;
};

declare const CardSwap: ForwardRefExoticComponent<CardSwapProps & RefAttributes<CardSwapHandle>>;
export default CardSwap;

export type CardProps = {
  customClass?: string;
  className?: string;
  children?: ReactNode;
} & Record<string, unknown>;

export declare const Card: ForwardRefExoticComponent<CardProps & RefAttributes<HTMLDivElement>>;
