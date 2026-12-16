// Copied from AgentCredia's contract (packages/contract/src/page-view-view.ts) at release.
// Change it there, not here.

/**
 * The page view view (D249 point 7, plan 16 S6, S7): a second value beside a
 * page view's own result, the class the latest result of its own evidence
 * gave (the tag's later sends of the same `pageViewId` and the evidence of
 * its token requests). The page view's own result is fixed at its early
 * send and never changes; nothing is counted, billed or routed by a view.
 *
 * Names, and the order a row is shown by. No code here works a page view
 * view out; the engine does, alone (`pageViewView` in `@agentcredia/engine`).
 * The order below only chooses among values already stored, so the engine,
 * its tests and the API's filter read one statement of it.
 */

import type { ActorClass, ResultLevel, UnassignedReason } from './result.js';
import type { SessionView } from './session-view.js';

/**
 * One page view's view: the class the latest evidence result gave, and
 * that result's ID. A page view with no evidence result has none (null).
 */
export interface PageViewView {
  actorClass: ActorClass;
  sourceId: string;
  /**
   * The level of the send it came from, on Human and Human + AI (plan 22
   * C6; D356's Q3). Absent where that send has none.
   */
  level?: ResultLevel;
  /**
   * Where a later send with a sign of automation replaced a class given on
   * context alone (D356's Q3): that send's reason. Absent otherwise.
   */
  unassignedReason?: UnassignedReason;
}

/**
 * Where the class a row is shown by came from:
 *
 *   - `page_view`: its page view's evidence (the page view view);
 *   - `own`: its own result;
 *   - `session`: another interaction of its session (the session view, D222).
 */
export const SHOWN_SOURCES = ['page_view', 'own', 'session'] as const;
export type ShownSource = (typeof SHOWN_SOURCES)[number];

/** The class a row is shown by, where it came from, and the result it was taken from (null for its own). */
export interface ShownClass {
  actorClass: ActorClass;
  source: ShownSource;
  sourceId: string | null;
}

/**
 * The class a row is shown by (D249 point 7): the page view view where its
 * evidence gave a result, else the own result; and where what that gives is
 * Unassigned, the session view (D222). The most specific thing true of the
 * page view first, the session only where the page view had nothing
 * definite. A session view whose `sourceId` is null holds the row's own
 * class, so it is shown as the own result.
 */
export function shownClassOf(row: {
  own: ActorClass;
  pageView: PageViewView | null;
  session: SessionView | null;
}): ShownClass {
  const first: ShownClass = row.pageView
    ? { actorClass: row.pageView.actorClass, source: 'page_view', sourceId: row.pageView.sourceId }
    : { actorClass: row.own, source: 'own', sourceId: null };
  if (
    first.actorClass !== 'unassigned' ||
    !row.session ||
    row.session.actorClass === 'unassigned'
  ) {
    return first;
  }
  return row.session.sourceId === null
    ? { actorClass: row.session.actorClass, source: 'own', sourceId: null }
    : { actorClass: row.session.actorClass, source: 'session', sourceId: row.session.sourceId };
}
