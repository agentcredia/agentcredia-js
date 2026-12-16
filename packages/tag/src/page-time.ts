/**
 * Page time (D250 point 3; plan 16 C6, S14): how long a page view was open
 * and how long it was shown, by the page's own clock (`performance.now()`),
 * so a device's wall clock that is wrong or changes moves nothing.
 *
 *   - `openMs`: from the page view's start (a prerendered page: when it was
 *     shown; a restored page: at `pageshow`; a route change: at the change);
 *   - `visibleMs`: the time the page was visible since then, summed across
 *     `visibilitychange`;
 *   - `ended`: on the page view's last send (a route change, `pagehide`, a
 *     page entering the back/forward cache).
 *
 * Each is capped at 24 hours. Every send of the page view carries the
 * running totals, never one number at its end: a phone often ends a page
 * with no `pagehide`, and the last send's totals then stand. Measurement mode
 * only; protection mode never starts this.
 */

import { PAGE_TIME_MAX_MS, type PageTime } from './contract/index.js';

import type { Life } from './life.js';

export interface PageTimer {
  /** A page view begins now. */
  newPageView(): void;
  /** The totals so far, `ended` as the send says. */
  totals(ended: boolean): PageTime;
}

const cap = (ms: number): number => Math.min(PAGE_TIME_MAX_MS, Math.max(0, Math.round(ms)));

export function startPageTime(
  doc: Pick<Document, 'visibilityState'> & EventTarget,
  life: Life,
  now: () => number = () => performance.now()
): PageTimer {
  const visible = (): boolean => doc.visibilityState !== 'hidden';
  let start = now();
  let shownBefore = 0;
  let shownSince: number | null = visible() ? start : null;

  life.listen(doc, 'visibilitychange', () => {
    const t = now();
    if (visible()) {
      shownSince ??= t;
    } else if (shownSince !== null) {
      shownBefore += t - shownSince;
      shownSince = null;
    }
  });

  return {
    newPageView() {
      start = now();
      shownBefore = 0;
      shownSince = visible() ? start : null;
    },
    totals(ended) {
      const t = now();
      return {
        visibleMs: cap(shownBefore + (shownSince !== null ? t - shownSince : 0)),
        openMs: cap(t - start),
        ended,
      };
    },
  };
}
