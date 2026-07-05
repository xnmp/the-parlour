/**
 * Whole seconds remaining until `deadlineTs` (ms epoch), re-rendering at ~4Hz.
 * Returns 0 when there is no deadline or it has passed. The interval is a
 * genuine external clock; the derived seconds are computed during render.
 */
export declare function useCountdown(deadlineTs: number | null | undefined): number;
//# sourceMappingURL=useCountdown.d.ts.map