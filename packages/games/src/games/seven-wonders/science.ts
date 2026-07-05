/**
 * Science scoring. Each symbol scores count², and each complete triad (one of
 * each symbol) scores 7 more — i.e. 7 × min(compass, gear, tablet). Wildcards
 * (Babylon stage 2, Scientists' Guild) each become one symbol; the assignment
 * that maximises the total is found by brute force.
 */

export interface ScienceCounts {
  compass: number;
  gear: number;
  tablet: number;
}

/** Score a fixed (already-assigned) set of symbol counts. */
export function scoreFixed(counts: ScienceCounts): number {
  const { compass, gear, tablet } = counts;
  return compass * compass + gear * gear + tablet * tablet + 7 * Math.min(compass, gear, tablet);
}

/**
 * Best achievable science score given base symbol counts plus `wildcards`
 * tokens, each assignable to any one symbol. Brute force over all assignments
 * (3^wildcards; wildcards is at most 2 in the base game).
 */
export function bestScienceScore(base: ScienceCounts, wildcards: number): number {
  if (wildcards <= 0) return scoreFixed(base);
  let best = 0;
  // Distribute `wildcards` across the three symbols (stars-and-bars).
  for (let c = 0; c <= wildcards; c++) {
    for (let g = 0; g <= wildcards - c; g++) {
      const t = wildcards - c - g;
      const score = scoreFixed({
        compass: base.compass + c,
        gear: base.gear + g,
        tablet: base.tablet + t,
      });
      if (score > best) best = score;
    }
  }
  return best;
}
