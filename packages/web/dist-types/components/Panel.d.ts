import type { HTMLAttributes, ReactNode } from 'react';
import './Panel.css';
interface PanelProps extends HTMLAttributes<HTMLDivElement> {
    /** Optional letterpress-style heading rendered above the body. */
    title?: ReactNode;
    children: ReactNode;
}
export declare function Panel({ title, className, children, ...rest }: PanelProps): import("react").JSX.Element;
export {};
//# sourceMappingURL=Panel.d.ts.map