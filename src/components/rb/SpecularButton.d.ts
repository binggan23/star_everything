import type { ButtonHTMLAttributes, FC, ReactNode } from 'react';

export type SpecularButtonProps = {
  size?: 'sm' | 'md' | 'lg';
  radius?: number;
  lineColor?: string;
  baseColor?: string;
  textColor?: string;
  tint?: string;
  tintOpacity?: number;
  blur?: number;
  intensity?: number;
  idleIntensity?: number;
  shineSize?: number;
  shineFade?: number;
  thickness?: number;
  glow?: number;
  speed?: number;
  followMouse?: boolean;
  proximity?: number;
  autoAnimate?: boolean;
  /** App-controlled motion preference; when defined it wins over the OS query. */
  reducedMotion?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  className?: string;
  style?: Record<string, string | number>;
  children?: ReactNode;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'style' | 'onClick'>;

declare const SpecularButton: FC<SpecularButtonProps>;
export default SpecularButton;
