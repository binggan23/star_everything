import type { FC, ReactNode } from 'react';

export type SpringCheckProps = {
  label?: ReactNode;
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (next: boolean) => void;
  disabled?: boolean;
  color?: string;
  fillColor?: string;
  checkColor?: string;
  boxSize?: number;
  boxRadius?: number;
  fontSize?: number;
  bounce?: number;
  strikeLag?: number;
  doneOpacity?: number;
  strike?: 'left' | 'center' | 'right' | 'none';
  /** A checkbox by default; `radio` serves the delete-mode choices. */
  role?: 'checkbox' | 'radio';
  /** App-controlled motion preference; when defined it wins over the OS query. */
  reducedMotion?: boolean;
  ariaLabel?: string;
  className?: string;
};

declare const SpringCheck: FC<SpringCheckProps>;
export default SpringCheck;
