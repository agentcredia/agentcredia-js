// Copied from AgentCredia's contract (packages/contract/src/session-view.ts) at release.
// Change it there, not here.

/**
 * The session view of an interaction (D222, plan 12): a second value beside
 * an interaction's own result, the class its session showed. Names and
 * lists only. No code here works a view out; the engine does, alone
 * (`sessionViews` in `@agentcredia/engine`).
 *
 * An interaction with a definite result has that class as its view. An
 * Unassigned one takes the class of the next definite result in its session,
 * or of the previous one while no later one has come, and stays Unassigned in
 * a session with none. The own result never changes, and nothing is
 * counted, billed or routed by a view.
 */

import type { ActorClass, ResultLevel } from './result.js';
import type { SessionKeyKind } from './session.js';

/**
 * The classes a view can be taken from. Each comes only from the engine's
 * own result for an interaction: two different ones in a session never
 * make a third.
 */
export const DEFINITE_CLASSES = ['human', 'human_ai', 'agent', 'crawler'] as const;
export type DefiniteClass = (typeof DEFINITE_CLASSES)[number];

export function isDefiniteClass(value: unknown): value is DefiniteClass {
  return typeof value === 'string' && (DEFINITE_CLASSES as readonly string[]).includes(value);
}

/**
 * The sessions whose interactions take a view: one browser, one of the
 * customer's own sessions, or a browser's requests with no cookie, keyed by
 * the monthly visitor code (D380). A declared name can be several actors,
 * and an API key or an account can be a person's and their agent's, so
 * those sessions take none; a verified agent's session needs none.
 */
export const SESSION_VIEW_KEY_KINDS = [
  'browser',
  'customer_session',
  'monthly',
] as const satisfies readonly SessionKeyKind[];

export function takesSessionView(keyKind: unknown): boolean {
  return (
    typeof keyKind === 'string' && (SESSION_VIEW_KEY_KINDS as readonly string[]).includes(keyKind)
  );
}

/**
 * The classes a session of each kind lends (D380). A `monthly` session is
 * an address and a user agent, which many people share behind a carrier's
 * or an office's gateway, so it lends only an automated class: a person's
 * class is never handed to the next client on that address.
 */
export const AUTOMATED_ONLY_VIEW_KEY_KINDS = [
  'monthly',
] as const satisfies readonly SessionKeyKind[];

/** True when a session of `keyKind` may lend a result of `actorClass` (D316, D380). */
export function lendsClassIn(keyKind: unknown, actorClass: unknown): boolean {
  if (!isDefiniteClass(actorClass)) {
    return false;
  }
  return (AUTOMATED_ONLY_VIEW_KEY_KINDS as readonly unknown[]).includes(keyKind)
    ? actorClass === 'agent' || actorClass === 'crawler'
    : true;
}

/**
 * How far apart in time a view's source and the row that takes it may be
 * (plan 21 E1; D374): thirty minutes, either way, by the time we received each.
 * A person who hands their own browser to an agent is lent to the agent's
 * rows for at most this long after their last definite result, until the
 * engine's first definite Agent result. The decision service's lender read
 * bounds the session's latest definite result by it too.
 */
export const BORROW_WINDOW_MS = 30 * 60_000;

/** True when a source received at `sourceAt` may lend to a row received at `rowAt` (D374). */
export function withinBorrowWindow(rowAt: number, sourceAt: number): boolean {
  return Math.abs(rowAt - sourceAt) <= BORROW_WINDOW_MS;
}

/**
 * One interaction's view. `sourceId` is the result the class was taken
 * from: null when the class is the interaction's own, and when it is
 * Unassigned.
 */
export interface SessionView {
  actorClass: ActorClass;
  sourceId: string | null;
  /**
   * The level the view's class carries (plan 22 C5): the source's, or the
   * row's own. Present only on Human and Human + AI with a level.
   */
  level?: ResultLevel;
}
