import type { CSSProperties, FC } from 'react';

export type CrystalizedBallProps = {
  preset?: string;
  color?: string;
  theme?: 'dark' | 'light';
  size?: number;
  strands?: number;
  crackle?: number;
  flares?: number;
  glow?: number;
  sparks?: number;
  particleCount?: number;
  fill?: number;
  motion?: string;
  particleShape?: string;
  depth?: number;
  sway?: number;
  twinkle?: number;
  haze?: number;
  speed?: number;
  dustSpeed?: number;
  interactive?: boolean;
  hoverStrength?: number;
  intro?: boolean;
  paused?: boolean;
  /** App-controlled motion preference; when defined it wins over the OS query. */
  reducedMotion?: boolean;
  className?: string;
  style?: CSSProperties;
};

declare const CrystalizedBall: FC<CrystalizedBallProps>;
export default CrystalizedBall;
