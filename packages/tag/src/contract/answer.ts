// Copied from AgentCredia's contract (packages/contract/src/answer.ts) at release.
// Change it there, not here.

/**
 * How a sender reaches the collector and what it answers (plan 03 F3; D59,
 * D70, S10). Field names and codes live here, so the collector, the tag and
 * the SDKs agree on them.
 *
 *   POST /v1/events
 *
 * A secret key comes in the `Authorization` header as `Bearer ac_sk_...`. A
 * public key comes inside the envelope, in `publicKey`, because a browser's
 * page-exit send cannot set headers. A server send carries both: the app's
 * secret key in the header and its source's key in `publicKey`, so every
 * event says which source sent it (PRODUCT-UX-DECISIONS 4.1, D156): a source
 * key of another app refuses the whole request (`unknown_key`, problem
 * `wrong_app`), and a secret key with no source key is refused as
 * `missing_source` (the canary's reserved company, D155, is the one
 * exception). The validated envelope never keeps a key: the validator copies
 * known fields only.
 *
 * The answers follow D59's retry rules:
 *
 *   200  the envelope was read. `accepted` counts the events queued; every
 *        other event is in `rejected` with its index and code. Never retried
 *        as a whole; a sender retries only the events whose code is
 *        retryable (`unavailable`, `rate_limited`).
 *   400  the envelope cannot be read (`invalid`), or a server send names no
 *        source (`missing_source`, field `publicKey`, problem `missing`);
 *        not retried.
 *   401  no key, or not one that works now (`unknown_key`); the sender stops.
 *   403  the key works but may not write events (`missing_scope`), or the
 *        page is not on the source's list (`domain_not_allowed`); the sender
 *        stops.
 *   413  over a batch limit (`too_large`); not retried as sent.
 *   503  nothing could be queued (`unavailable`), with `Retry-After`; retried.
 *
 * A refusal never echoes a value the sender sent.
 */

import type { FieldProblem } from './envelope.js';
import type { RejectionCode } from './result.js';

/** The collector's origin in production (D146): events go to `${COLLECTOR_URL}${EVENTS_PATH}`. */
export const COLLECTOR_URL = 'https://ingest.agentcredia.com';

/** The path events are sent to. */
export const EVENTS_PATH = '/v1/events';

/**
 * The statuses a sender retries (D59), and nothing else: 429 and 503 from the
 * collector, 502 and 504 from what stands in front of it. A sender waits at
 * least what `Retry-After` says (in seconds) before the next try.
 */
export const RETRYABLE_STATUSES: readonly number[] = [429, 502, 503, 504];

/** The answer header that says how long to wait before retrying, in seconds. */
export const RETRY_AFTER_HEADER = 'retry-after';

/** True for a status a sender retries (D59). */
export function isRetryableStatus(status: number): boolean {
  return RETRYABLE_STATUSES.includes(status);
}

/** The envelope field that carries a public key. */
export const PUBLIC_KEY_FIELD = 'publicKey';

/** The scheme a secret key is sent with: `Authorization: Bearer ac_sk_...`. */
export const SECRET_KEY_AUTH_SCHEME = 'Bearer';

/**
 * The public key a parsed envelope carries, as sent (not yet checked), or
 * undefined when it carries none.
 */
export function envelopePublicKey(input: unknown): unknown {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return undefined;
  }
  return (input as Record<string, unknown>)[PUBLIC_KEY_FIELD];
}

/** What was wrong with a request as a whole, beyond a field of the envelope. */
export type RequestProblem =
  | FieldProblem
  /** The body is not JSON. */
  | 'not_json'
  /** A public key in the header, or a secret key in the envelope. */
  | 'wrong_place'
  /** A source key beside a secret key that belongs to another app. */
  | 'wrong_app'
  /** A header of ours that only a secret key may carry (`AgentCredia-Sender`, `AgentCredia-Network`, `AgentCredia-Address`). */
  | 'needs_secret_key';

/** One event that was not queued. `field` and `problem` are present for `invalid` and `too_large`. */
export interface EventsRejection {
  /** The event's position in the sender's list. */
  index: number;
  /** The event's ID when it fits the identifier shape, else null. */
  id: string | null;
  code: RejectionCode;
  field?: string;
  problem?: FieldProblem;
}

/** The answer when the envelope was read (200). */
export interface EventsAnswer {
  /** How many events were queued. */
  accepted: number;
  /** Every event that was not, in the sender's order. */
  rejected: EventsRejection[];
  /**
   * Present when the envelope carried the sender's counts (plan 04 G4):
   * whether they were kept. A sender clears what it reported only when true,
   * and reports it again otherwise.
   */
  countsKept?: boolean;
  /**
   * Present, and true, on the answer to a server's send while enforcement is
   * switched off for its company (plan 07 D4; D93, D129): the server SDK
   * applies no policy, every route proceeds as allow, until an answer comes
   * without it. It rides on the collector's answer so the stop reaches the
   * SDK by a route that does not depend on the decision service it stops.
   * Absent otherwise; an SDK that does not know it ignores it.
   */
  enforcementOff?: true;
}

/**
 * The codes a request can be refused with as a whole: every rejection code
 * but `excluded`, which is only ever one event's answer. A batch left out
 * whole is answered 200, since nothing failed (plan 26 2.3; D350).
 */
export type RefusalCode = Exclude<RejectionCode, 'excluded'>;

/** The answer when the request was refused as a whole. */
export interface EventsRefusal {
  code: RefusalCode;
  field?: string;
  problem?: RequestProblem;
  /**
   * On a `paused` refusal only: the collector read the counts block's `held`
   * and `heldAgents` and counted them (plan 32 B2; D393). The sender clears
   * those two then, and nothing else.
   */
  heldKept?: true;
}

/** The status a refusal is sent with. */
export function refusalStatus(refusal: EventsRefusal): number {
  switch (refusal.code) {
    case 'invalid':
      return 400;
    case 'too_large':
      return 413;
    case 'unknown_key':
      return 401;
    case 'missing_scope':
      return 403;
    case 'missing_source':
      return 400;
    case 'domain_not_allowed':
      return 403;
    case 'forwarded_without_key':
      return 401;
    case 'rate_limited':
      return 429;
    case 'unavailable':
      return 503;
    case 'paused':
      // The company's tracking is paused at its plan's limit (D74; plan 06 E3).
      return 403;
  }
}
