// Copied from AgentCredia's contract (packages/contract/src/visitor-deletion.ts) at release.
// Change it there, not here.

/**
 * Deleting one visitor (plan 06 H2; D79, D175, D176).
 *
 * The customer asks, through the API with a secret key that carries
 * `visitors:delete` (never given to a key by default), naming the visitor by
 * one of its own identifiers as its server or the tag made it:
 *
 *   - `account`           the account code the server SDK makes from the
 *                         customer's account ID (`customerCodeOf`);
 *   - `customer_session`  the session code made from its own session ID;
 *   - `tag_session`       the tag's session ID (the `ac_session` cookie).
 *
 * A visitor known only by our monthly code cannot be named: neither the
 * customer nor we can single it out (D175). The request is a job: answered
 * at once with an ID, its state read later; the final answer says what was
 * found and by when the archive's older versions are gone (D176).
 *
 * The count does not go down: the visitor's counted row stays with nothing
 * that identifies it, marked deleted, so the month's totals, the export and
 * the bill still agree (D175).
 */

import type { ActorEvent } from './envelope.js';
import { CUSTOMER_FACTS_KEY } from './session.js';

/** The API's origin, where a customer's server asks for a visitor's deletion (D146). */
export const API_URL = 'https://api.agentcredia.com';

/** The scope a secret key needs to delete a visitor; never given by default. */
export const VISITOR_DELETION_SCOPE = 'visitors:delete';

/** Where a deletion is asked for, and its state read: `<path>` and `<path>/<id>`. */
export const VISITOR_DELETIONS_PATH = '/v1/visitors/deletions';

/** The identifiers a visitor can be named by. */
export const VISITOR_DELETION_KINDS = ['account', 'customer_session', 'tag_session'] as const;
export type VisitorDeletionKind = (typeof VISITOR_DELETION_KINDS)[number];

/** An identifier's value: a one-way code or the tag's session ID. */
export const VISITOR_DELETION_VALUE_PATTERN = /^[A-Za-z0-9_-]{16,200}$/;

/** A deletion's states: waiting (for what the queue still holds), running, done or failed. */
export const VISITOR_DELETION_STATES = ['queued', 'running', 'done', 'failed'] as const;
export type VisitorDeletionState = (typeof VISITOR_DELETION_STATES)[number];

export interface VisitorDeletionRequest {
  kind: VisitorDeletionKind;
  value: string;
}

/** What a finished deletion found and removed. */
export interface VisitorDeletionFound {
  /** Counted visitors marked deleted (their rows stay, with nothing that identifies them). */
  visitors: number;
  /** Their identifier rows deleted. */
  identifiers: number;
  /** Stored events, and the results, shadow results, replays and reports of them. */
  events: number;
  results: number;
  sessions: number;
  /** Archived batches rewritten without the visitor's events, or deleted when nothing else was in them. */
  archiveBatches: number;
}

/** A deletion as the API answers it. */
export interface VisitorDeletion {
  id: string;
  kind: VisitorDeletionKind;
  state: VisitorDeletionState;
  requestedAt: string;
  finishedAt: string | null;
  /** What was found; null until it is done. */
  found: VisitorDeletionFound | null;
  /** By when the archive's older versions are gone (D176); null until it is done. */
  archiveClearBy: string | null;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** True when a value is one of the kinds a visitor can be named by. */
export function isVisitorDeletionKind(value: unknown): value is VisitorDeletionKind {
  return typeof value === 'string' && (VISITOR_DELETION_KINDS as readonly string[]).includes(value);
}

/** The request, read from a body; null when it is not one. */
export function readVisitorDeletionRequest(body: unknown): VisitorDeletionRequest | null {
  if (!isRecord(body)) {
    return null;
  }
  const keys = Object.keys(body);
  if (keys.length !== 2 || !keys.includes('kind') || !keys.includes('value')) {
    return null;
  }
  const { kind, value } = body;
  if (!isVisitorDeletionKind(kind) || typeof value !== 'string') {
    return null;
  }
  return VISITOR_DELETION_VALUE_PATTERN.test(value) ? { kind, value } : null;
}

/**
 * True when an event is the visitor's: it carries the identifier, whatever
 * the tag's mode (a deletion covers every event that names it, not only
 * those the count used).
 */
export function eventIsVisitors(
  event: Pick<ActorEvent, 'sessionId' | 'facts'>,
  who: VisitorDeletionRequest
): boolean {
  if (who.kind === 'tag_session') {
    return event.sessionId === who.value;
  }
  const facts = isRecord(event.facts) ? event.facts : null;
  const customer = facts && isRecord(facts[CUSTOMER_FACTS_KEY]) ? facts[CUSTOMER_FACTS_KEY] : null;
  if (!customer) {
    return false;
  }
  return who.kind === 'account'
    ? customer['accountCode'] === who.value
    : customer['sessionCode'] === who.value;
}

/**
 * Whether an event is the visitor's, by any of its identifiers (plan 06 C6;
 * D179): one that names an account the visitor does not have is that other
 * account's, even in a session the two shared, and is never deleted with it.
 */
export function eventIsTheVisitors(
  event: Pick<ActorEvent, 'sessionId' | 'facts'>,
  who: readonly VisitorDeletionRequest[]
): boolean {
  if (!who.some((w) => eventIsVisitors(event, w))) {
    return false;
  }
  const facts = isRecord(event.facts) ? event.facts : null;
  const customer = facts && isRecord(facts[CUSTOMER_FACTS_KEY]) ? facts[CUSTOMER_FACTS_KEY] : null;
  const account = customer?.['accountCode'];
  return (
    typeof account !== 'string' || who.some((w) => w.kind === 'account' && w.value === account)
  );
}
