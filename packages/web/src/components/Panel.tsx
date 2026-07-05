import type { HTMLAttributes, ReactNode } from 'react';
import './Panel.css';

interface PanelProps extends HTMLAttributes<HTMLDivElement> {
  /** Optional letterpress-style heading rendered above the body. */
  heading?: ReactNode;
  children: ReactNode;
}

export function Panel({ heading, className, children, ...rest }: PanelProps) {
  const cls = ['panel', className].filter(Boolean).join(' ');
  return (
    <div className={cls} {...rest}>
      {heading != null && <div className="panel__title">{heading}</div>}
      {children}
    </div>
  );
}
