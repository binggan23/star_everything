import type { CSSProperties, FC, ReactNode } from 'react';

export type LaserFlowProps = {
  surfaceRef?: unknown;
  beamPosition?: number;
  surfaceLevel?: number;
  color?: string;
  intensity?: number;
  beamWidth?: number;
  flare?: number;
  spread?: number;
  spill?: number;
  fog?: number;
  dust?: number;
  streaks?: number;
  dots?: number;
  pulse?: number;
  speed?: number;
  seed?: number;
  mouseInteraction?: boolean;
  revealImage?: unknown;
  revealRadius?: number;
  revealOpacity?: number;
  intro?: boolean;
  theme?: 'dark' | 'light';
  paused?: boolean;
  /** App-controlled motion preference; when defined it wins over the OS query. */
  reducedMotion?: boolean;
  dpr?: number;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
};

declare const LaserFlow: FC<LaserFlowProps>;
export default LaserFlow;
