import { useEffect, useRef } from 'react';
import type { ElementType, HTMLAttributes, ReactNode } from 'react';

import SpecularButton from './rb/SpecularButton';
import { useLightTheme } from './useLightTheme';

export type EdgeSurfaceProps = {
  radius?: number;
  tone?: 'plain' | 'danger';
  className?: string;
  children?: ReactNode;
  as?: ElementType;
  /** App-controlled motion preference; when defined it wins over the OS query. */
  reducedMotion?: boolean;
} & HTMLAttributes<HTMLElement>;

/**
 * Surfaces (table shells, panes, dialogs) get the same specular rim as buttons, rendered
 * by the same component and dimmed so it reads as an edge rather than a control. The rim
 * is a transparent overlay, so everything inside keeps its own pointer behaviour.
 */
export function EdgeSurface({
  radius = 15,
  tone = 'plain',
  className = '',
  children,
  as = 'div',
  reducedMotion,
  ...rest
}: EdgeSurfaceProps) {
  const hostRef = useRef<HTMLElement | null>(null);
  const overlayRef = useRef<HTMLSpanElement | null>(null);
  const light = useLightTheme();

  useEffect(() => {
    const host = hostRef.current;
    const overlay = overlayRef.current;
    if (!host || !overlay) return undefined;
    const sync = () => {
      overlay.style.width = `${host.offsetWidth}px`;
      overlay.style.height = `${host.offsetHeight}px`;
    };
    sync();
    if (typeof ResizeObserver !== 'function') return undefined;
    const observer = new ResizeObserver(sync);
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  const Tag = as as ElementType;

  return (
    <Tag
      ref={hostRef}
      className={`edge-surface${className ? ` ${className}` : ''}`}
      style={{ borderRadius: radius }}
      {...rest}
    >
      {children}
      <span className="edge-surface__rim" ref={overlayRef} aria-hidden="true">
        <SpecularButton
          className={`edge-surface__light edge-surface__light--${tone}`}
          radius={radius}
          size="sm"
          type="button"
          tabIndex={-1}
          intensity={1}
          idleIntensity={0.32}
          shineSize={9}
          shineFade={26}
          thickness={1.3}
          glow={0.8}
          speed={0.22}
          followMouse
          proximity={220}
          tint="#000000"
          tintOpacity={0}
          textColor="transparent"
          lineColor={light ? '#8b7bc4' : '#c4b5fd'}
          baseColor={light ? '#ece7fb' : '#2a2140'}
          reducedMotion={reducedMotion}
        >
          {''}
        </SpecularButton>
      </span>
    </Tag>
  );
}
