import type { CSSProperties } from 'react';

import CrystalizedBall from './rb/CrystalizedBall';

/**
 * Entry-screen ball: `design.md`'s eclipse configuration, unchanged.
 */
const ENTRY_PROPS = {
  preset: 'eclipse',
  color: '#FFFFFF',
  size: 0.7,
  crackle: 0.5,
  fill: 0.5,
  hoverStrength: 0.7,
  strands: 4,
  flares: 0.4,
  glow: 0.7,
  sparks: 0.35,
  particleCount: 14000,
  motion: 'drift',
  depth: 0.7,
  haze: 0.5,
  dustSpeed: 0.8,
} as const;

/** The top-left ball after entering: sparser, tinted to the Dusk accent. */
const MINI_PROPS = {
  preset: 'plasma',
  color: '#F25BD0',
  size: 0.7,
  crackle: 0.4,
  fill: 0.55,
  hoverStrength: 0.6,
  glow: 0.6,
  particleCount: 900,
  twinkle: 0.35,
} as const;

export type OrbProps = {
  variant?: 'entry' | 'mini';
  interactive?: boolean;
  paused?: boolean;
  /** App-controlled motion preference; when defined it wins over the OS query. */
  reducedMotion?: boolean;
  className?: string;
  style?: CSSProperties;
};

export function Orb({
  variant = 'entry',
  interactive = true,
  paused = false,
  reducedMotion,
  className,
  style,
}: OrbProps) {
  return (
    <CrystalizedBall
      {...(variant === 'mini' ? MINI_PROPS : ENTRY_PROPS)}
      interactive={interactive}
      paused={paused}
      reducedMotion={reducedMotion}
      className={className}
      style={style}
    />
  );
}
