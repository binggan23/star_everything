import type { ComponentProps } from 'react';

import SpecularButton from './rb/SpecularButton';
import { useLightTheme } from './useLightTheme';

/**
 * One wrapper so every button in the app shares the SpecularButton surface, the 18px
 * radius and the Dusk line colours. A tone changes the light and tint, never the shape.
 */
const TONES = {
  plain: {
    lineColor: '#cbb8ff',
    baseColor: '#5b4a86',
    textColor: '#efeaff',
    tint: '#ffffff',
    tintOpacity: 0.05,
  },
  primary: {
    lineColor: '#ffffff',
    baseColor: '#b39dff',
    textColor: '#1b1230',
    tint: '#c4b5fd',
    tintOpacity: 0.96,
  },
  danger: {
    lineColor: '#ff9ffc',
    baseColor: '#7a2a6a',
    textColor: '#ffd9f2',
    tint: '#ff9ffc',
    tintOpacity: 0.08,
  },
} as const;

/** The dark palette washes out on a light surface, and the shader wants real colours. */
const LIGHT_TONES = {
  plain: {
    lineColor: '#8b7bc4',
    baseColor: '#e7e1f6',
    textColor: '#2a2142',
    tint: '#ffffff',
    tintOpacity: 0.9,
  },
  primary: {
    lineColor: '#7c5cff',
    baseColor: '#c9b8ff',
    textColor: '#1b1230',
    tint: '#ffffff',
    tintOpacity: 0.86,
  },
  danger: {
    lineColor: '#c2508f',
    baseColor: '#f3d9e9',
    textColor: '#7c2352',
    tint: '#ffffff',
    tintOpacity: 0.86,
  },
} as const;

export type ButtonTone = keyof typeof TONES;

export type ButtonProps = ComponentProps<typeof SpecularButton> & {
  tone?: ButtonTone;
};

export function Button({ tone = 'plain', className = '', children, ...rest }: ButtonProps) {
  const light = useLightTheme();
  const palette = light ? LIGHT_TONES : TONES;
  const colors = palette[tone] ?? palette.plain;
  return (
    <SpecularButton
      size="sm"
      radius={18}
      intensity={1}
      idleIntensity={0.35}
      shineSize={9}
      shineFade={30}
      thickness={1.2}
      glow={1}
      speed={0.35}
      className={`app-button${tone !== 'plain' ? ` app-button--${tone}` : ''}${
        className ? ` ${className}` : ''
      }`}
      {...colors}
      {...rest}
    >
      {children}
    </SpecularButton>
  );
}
