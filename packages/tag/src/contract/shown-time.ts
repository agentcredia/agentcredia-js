// Copied from AgentCredia's contract (packages/contract/src/shown-time.ts) at release.
// Change it there, not here.

/**
 * A page view's shown time in fixed bands (plan 18 F1; D297, D331).
 *
 * "What actors do here" on Routes keeps each past day of a route and class
 * as counts in these bands, so the period's median is read from the bands
 * and the screen says "about" beside it. The worker that builds the days
 * (the database function `actor_shown_time_band_edges`, held equal to this
 * list by a test) and the API that reads them use the same bands.
 *
 * Each figure is a band's lower edge in milliseconds; a band runs to the
 * next edge, and the last one has no upper edge.
 */
export const SHOWN_TIME_BANDS_MS: readonly number[] = Object.freeze([
  0, 1_000, 2_000, 3_000, 5_000, 7_500, 10_000, 15_000, 20_000, 30_000, 45_000, 60_000, 90_000,
  120_000, 180_000, 300_000, 600_000, 900_000, 1_800_000, 3_600_000,
]);

/** The most actions a route keeps for one class and day, most first (D331). */
export const ROUTE_ACTIVITY_DAY_ACTIONS_MAX = 20;

/** The band a shown time falls in, from 0; a negative time is in the first band. */
export function shownTimeBand(ms: number): number {
  let band = 0;
  for (let i = 1; i < SHOWN_TIME_BANDS_MS.length; i += 1) {
    if (ms >= SHOWN_TIME_BANDS_MS[i]!) {
      band = i;
    }
  }
  return band;
}

/**
 * The median of the times counted in each band (`counts[i]` in band `i`),
 * read as if each band's times were spread evenly across it; in the last
 * band, its lower edge. Null when nothing is counted.
 */
export function medianFromBands(counts: readonly number[]): number | null {
  const total = counts.reduce((a, b) => a + b, 0);
  if (total <= 0) {
    return null;
  }
  const half = total / 2;
  let before = 0;
  for (let i = 0; i < SHOWN_TIME_BANDS_MS.length; i += 1) {
    const n = counts[i] ?? 0;
    if (n > 0 && before + n >= half) {
      const lower = SHOWN_TIME_BANDS_MS[i]!;
      const upper = SHOWN_TIME_BANDS_MS[i + 1];
      if (upper === undefined) {
        return lower;
      }
      return Math.round(lower + ((half - before) / n) * (upper - lower));
    }
    before += n;
  }
  return SHOWN_TIME_BANDS_MS[SHOWN_TIME_BANDS_MS.length - 1]!;
}
