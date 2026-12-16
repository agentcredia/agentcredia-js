// Copied from AgentCredia's contract (packages/contract/src/result-request.ts) at release.
// Change it there, not here.

/**
 * `POST /v1/result` on the decision service (plan 05 B2; D72, D124, D133, S2,
 * S6). The tag asks it for a result token.
 *
 * A request carries its own evidence (D133, S2): one event of kind
 * `evidence`, with the session and the page view it belongs to, and the
 * tag's current summary in its facts. The service adds what is already
 * stored for the session, classifies, answers with a token, and queues that
 * same event for the ingest step, so the tag never sends it to the collector
 * as well. It never waits for the ingest step.
 *
 * The public key comes in the body, as the collector's does (a page can send
 * it with no header). The page's host must be on the source's list
 * (`domain_not_allowed`, as at the collector).
 *
 * The answers:
 *
 *   200  `{ paused: false, token, expiresAt, readInput }`: the token, its end
 *        as an ISO 8601 time, and whether the tag may read input (false
 *        while input rules are off for the company, plan 05 F5: the tag
 *        stops reading input for that page); or `{ paused: true }`: the
 *        company is paused, and the tag stops for that page (D140). Not
 *        given before stage 4.
 *   4xx, 503  a refusal, the collector's shape and statuses (`answer.ts`'s
 *        `EventsRefusal` and `refusalStatus`).
 *
 * A token that has not arrived is simply not there: the tag never waits for
 * one (D56, S5).
 */

import { ENVELOPE_VERSION, validateEnvelope } from './envelope.js';
import type { ActorEvent, EnvelopeLimits, FieldProblem } from './envelope.js';
import type { EventsRefusal } from './answer.js';
import { PUBLIC_KEY_FIELD } from './answer.js';
import { looksLikePublicKey } from './keys.js';

/** The decision service's origin in production (D146). */
export const ACTOR_URL = 'https://actor.agentcredia.com';

/** The path the tag asks for a token on: `${ACTOR_URL}${RESULT_PATH}`. */
export const RESULT_PATH = '/v1/result';

/** The request body's version. */
export const RESULT_REQUEST_VERSION = 1;

/**
 * Why the tag asks (D124, D134, S6):
 *   - `first`: after the page view's first send;
 *   - `evidence_changed`: while a form is filled, when the evidence changed
 *     in a way that could change the result;
 *   - `renewal`: shortly before the token's end, while the page is visible
 *     and there has been activity;
 *   - `form_submit`: at submit, sent as evidence and never waited for.
 */
export const TOKEN_REQUEST_TRIGGERS = [
  'first',
  'evidence_changed',
  'renewal',
  'form_submit',
] as const;
export type TokenRequestTrigger = (typeof TOKEN_REQUEST_TRIGGERS)[number];

/**
 * Token requests in one page view (S6): the first, up to three while a form
 * is filled, and renewals, five in all to start. Provisional: one of the
 * costs measured in the first month (D117).
 */
export const TOKEN_REQUESTS_PER_PAGE_VIEW_MAX = 5;

/** A request as the tag sends it. */
export interface ResultRequest {
  version: typeof RESULT_REQUEST_VERSION;
  /** The source's public key (`ac_pk_...`). */
  publicKey: string;
  /** When the tag sent it, by the page's clock (ISO 8601). */
  sentAt: string;
  trigger: TokenRequestTrigger;
  /** The evidence: kind `evidence`, with `sessionId` and `pageViewId`. */
  event: ActorEvent;
}

/** The answer when a token was issued. */
export interface ResultIssued {
  paused: false;
  /**
   * The token (`token.ts`); a bearer credential. Absent when the request was
   * forwarded by the customer's own site (D163's amendment): the token is
   * then in an HttpOnly `Set-Cookie` header (`TOKEN_COOKIE`), hidden from
   * page script (D100), and the tag writes no cookie of its own.
   */
  token?: string;
  /** When it ends (ISO 8601). */
  expiresAt: string;
  /**
   * False while input rules are off for the company (plan 05 F5; D93,
   * D153): the tag stops reading input for the page. It reaches the tag by
   * the decision service, not by anything the switch stops.
   */
  readInput: boolean;
}

/** The answer for a paused company (D140): the tag stops for this page. */
export interface ResultPaused {
  paused: true;
}

export type ResultAnswer = ResultIssued | ResultPaused;

/** A refusal: the collector's shape (`answer.ts`), with its statuses. */
export type ResultRefusal = EventsRefusal;

/** The request read and checked; the key is kept apart from the evidence. */
export interface ResultRequestRead {
  ok: true;
  publicKey: string;
  sentAt: string;
  trigger: TokenRequestTrigger;
  event: ActorEvent & { sessionId: string; pageViewId: string };
}

export interface ResultRequestRefused {
  ok: false;
  code: 'invalid' | 'too_large';
  field: string;
  problem: FieldProblem;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function refused(
  code: ResultRequestRefused['code'],
  field: string,
  problem: FieldProblem
): ResultRequestRefused {
  return { ok: false, code, field, problem };
}

/**
 * Validates a request already parsed from JSON. The event goes through the
 * envelope's own checks (control characters stripped, limits, D99), so a
 * token request's evidence is held to exactly what the collector holds an
 * event to; it must then be an `evidence` event that names its session and
 * page view. A refusal never echoes a value.
 */
export function validateResultRequest(
  input: unknown,
  options: { byteLength?: number; limits?: Partial<EnvelopeLimits> } = {}
): ResultRequestRead | ResultRequestRefused {
  if (!isPlainObject(input)) {
    return refused('invalid', '', 'wrong_type');
  }
  if (input.version === undefined || input.version === null) {
    return refused('invalid', 'version', 'missing');
  }
  if (input.version !== RESULT_REQUEST_VERSION) {
    return refused('invalid', 'version', 'unsupported_version');
  }
  const key = input[PUBLIC_KEY_FIELD];
  if (key === undefined || key === null) {
    return refused('invalid', PUBLIC_KEY_FIELD, 'missing');
  }
  if (!looksLikePublicKey(key)) {
    return refused('invalid', PUBLIC_KEY_FIELD, 'wrong_type');
  }
  if (input.trigger === undefined || input.trigger === null) {
    return refused('invalid', 'trigger', 'missing');
  }
  if (!(TOKEN_REQUEST_TRIGGERS as readonly unknown[]).includes(input.trigger)) {
    return refused('invalid', 'trigger', 'unknown_kind');
  }
  if (input.event === undefined || input.event === null) {
    return refused('invalid', 'event', 'missing');
  }
  const read = validateEnvelope(
    { version: ENVELOPE_VERSION, sentAt: input.sentAt, events: [input.event] },
    options
  );
  if (!read.ok) {
    return refused(read.code, read.field, read.problem);
  }
  const rejected = read.rejected[0];
  if (rejected !== undefined) {
    return refused(
      rejected.code,
      `event${rejected.field === '' ? '' : `.${rejected.field}`}`,
      rejected.problem
    );
  }
  const event = read.envelope.events[0] as ActorEvent;
  if (event.kind !== 'evidence') {
    return refused('invalid', 'event.kind', 'unknown_kind');
  }
  if (event.sessionId === undefined) {
    return refused('invalid', 'event.sessionId', 'missing');
  }
  if (event.pageViewId === undefined) {
    return refused('invalid', 'event.pageViewId', 'missing');
  }
  return {
    ok: true,
    publicKey: key,
    sentAt: read.envelope.sentAt,
    trigger: input.trigger as TokenRequestTrigger,
    event: event as ActorEvent & { sessionId: string; pageViewId: string },
  };
}
