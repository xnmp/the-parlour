import type { ButtonHTMLAttributes, ReactNode } from 'react';
import './Button.css';
type Variant = 'brass' | 'quiet' | 'danger';
interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: Variant;
    children: ReactNode;
}
export declare function Button({ variant, className, type, children, ...rest }: ButtonProps): import("react").JSX.Element;
export {};
//# sourceMappingURL=Button.d.ts.map