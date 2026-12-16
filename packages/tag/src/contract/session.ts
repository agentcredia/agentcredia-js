// Copied from AgentCredia's contract (packages/contract/src/session.ts) at release.
// Change it there, not here.

/**
 * The session and its segments (D35, D41, D123, plan 04 S8; plan 04 B2).
 *
 * A session is one visit by one actor to one customer (D123). In a browser
 * it is the tag's session; for a caller that is not a browser it is a run of
 * calls from the same caller, keyed in the order of S8, and it ends after 30
 * minutes with no activity. Evidence attaches to a request or an event, and
 * a result is reported per session with its segments kept (D35): later
 * evidence adds a segment and never re-labels an earlier one. A mixed
 * session reports its segments, never a proportion (D41).
 *
 * Types, lists and guards only. Which session an event belongs to is the
 * ingest service's to work out (plan 04 F1).
 */

import type { AgentIdentity } from './agent.js';
import type { ActorResult } from './result.js';
import { SENDER_ID_MAX_LENGTH, isSenderId } from './identifiers.js';

/** Minutes with no activity after which a session ends (D123; provisional). */
export const SESSION_IDLE_MINUTES = 30;

/**
 * What a session is keyed by. `browser` is the tag's session ID (D123). For
 * a caller that is not a browser, the first that applies, in this order
 * (S8, D62): the one-way code of its API key (D137), a verified agent
 * identity, a declared name with its network.
 *
 * A browser's request with no session cookie (a first hit, a client that
 * keeps no cookies) declares no name: every browser's User-Agent starts
 * with `Mozilla/`, so `mozilla` with its network would make every browser
 * on one network one session. It is keyed by `monthly` instead, the monthly
 * visitor code its actor is counted by (D113, plan 06 C3), so one such
 * session is one actor's; without a code it has no session.
 */
export const SESSION_KEY_KINDS = [
  'browser',
  'api_key_code',
  'verified_agent',
  'declared_name',
  // The customer's own identifiers, for a request with no session cookie
  // (plan 05 G4; D125): its session ID, then its account ID, each as a code.
  'customer_session',
  'account',
  // A browser's request with no session cookie: the monthly visitor code.
  'monthly',
] as const;
export type SessionKeyKind = (typeof SESSION_KEY_KINDS)[number];

/** The keys for a caller that is not a browser, in the order they are tried (S8). */
export const NON_BROWSER_SESSION_KEYS: readonly SessionKeyKind[] = [
  'api_key_code',
  'verified_agent',
  'declared_name',
];

/**
 * What a server SDK sends about the caller (G2 sends it; D137): the one-way
 * code it made of the caller's API key or client ID, keyed with a secret
 * that stays in the customer's runtime. Never the key itself.
 */
export const CALLER_FACTS_KEY = 'caller';
export interface CallerFacts {
  apiKeyCode?: string;
}
/** The shape of an API key's one-way code: base64url or hex, 16 to 128 characters. */
export const API_KEY_CODE_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;

/**
 * The customer's own identifiers for a request (plan 05 G4; D113, D123,
 * D125), sent by the server SDK when the customer's code passes them:
 *
 *   - `accountCode`: a one-way code of the customer's account ID, the first
 *     rung of D113's visitor;
 *   - `sessionCode`: a one-way code of the customer's own session ID;
 *   - `requestId`: the customer's request ID, as given, so our records can
 *     be matched to its logs (D123).
 *
 * The two codes are keyed with a secret that stays in the customer's
 * runtime, as a caller's API key is (D137): we never receive the account or
 * session ID itself, and the customer can make the same code to find a
 * record. A request with no session cookie is grouped by the session code,
 * else the account code (D125).
 */
export const CUSTOMER_FACTS_KEY = 'customer';
export interface CustomerFacts {
  accountCode?: string;
  sessionCode?: string;
  requestId?: string;
}
/** A code of the customer's account or session ID: the shape of an API key's code. */
export const CUSTOMER_CODE_PATTERN = API_KEY_CODE_PATTERN;
/** A request ID as the customer's logs carry it: 1 to 128 of letters, digits and `._:-`. */
export const CUSTOMER_REQUEST_ID_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;
/** The longest account or session ID an SDK reads, in characters (UTF-16 units); a longer one is not sent. */
export const CUSTOMER_ID_MAX_LENGTH = 512;
/** The shortest `identifierSecret` an SDK takes, in characters: the key of the customer's one-way codes (D137). */
export const IDENTIFIER_SECRET_MIN_LENGTH = 32;

/** The longest session key value, in characters. */
export const SESSION_KEY_MAX_LENGTH = 200;

/**
 * A session's key. The value is never a credential (D137): for
 * `api_key_code` it is the one-way code the SDK made of the key; for
 * `verified_agent` the list entry; for `declared_name` the declared name
 * with the network, once address facts exist (plan 04 B3); for `monthly`
 * the monthly visitor code, a one-way code (the address is not kept in it).
 */
export interface SessionKey {
  kind: SessionKeyKind;
  value: string;
}

/**
 * Where a segment starts: the observable boundaries of D41 in a browser,
 * and for a caller that is not a browser the request that brought new
 * evidence (D35: evidence attaches to a request).
 */
export const SEGMENT_BOUNDARIES = [
  'session_start',
  'page_load',
  'focus_change',
  'form_start',
  'form_submit',
  'request',
] as const;
export type SegmentBoundary = (typeof SEGMENT_BOUNDARIES)[number];

/**
 * One segment: what was seen from its boundary to the next, and the result
 * for it. A segment is never rewritten (D35), and nothing in it measures a
 * share of the session (D41).
 */
export interface SessionSegment {
  /** Its place in the session, from 0. */
  index: number;
  boundary: SegmentBoundary;
  /** ISO 8601 times, by our clock. */
  startedAt: string;
  endedAt: string;
  /** How many events the segment holds. */
  events: number;
  result: ActorResult;
  /** Present when the segment's actor is an Agent (D01, D13). */
  agent?: AgentIdentity;
}

/** A session as a result reports it (D35). */
export interface ActorSession {
  id: string;
  key: SessionKey;
  startedAt: string;
  lastSeenAt: string;
  segments: SessionSegment[];
}

export function isSessionKeyKind(value: unknown): value is SessionKeyKind {
  return typeof value === 'string' && (SESSION_KEY_KINDS as readonly string[]).includes(value);
}

export function isSegmentBoundary(value: unknown): value is SegmentBoundary {
  return typeof value === 'string' && (SEGMENT_BOUNDARIES as readonly string[]).includes(value);
}

/**
 * True when a session has gone idle at `now`: at least `SESSION_IDLE_MINUTES`
 * since its last activity (D123). Both times are milliseconds since the epoch.
 */
export function isSessionIdle(lastSeenAtMs: number, nowMs: number): boolean {
  return nowMs - lastSeenAtMs >= SESSION_IDLE_MINUTES * 60_000;
}

/**
 * What is wrong with a session's shape, or null: the key's kind and length;
 * segments numbered from 0 in order, the first at `session_start`, each
 * starting no earlier than the one before ends, all inside the session.
 */
export function sessionProblem(session: ActorSession): string | null {
  if (!isSessionKeyKind(session.key.kind)) {
    return 'unknown key kind';
  }
  if (session.key.value.length === 0 || session.key.value.length > SESSION_KEY_MAX_LENGTH) {
    return 'key value length';
  }
  if (session.segments.length === 0) {
    return 'a session has at least one segment';
  }
  const start = Date.parse(session.startedAt);
  const last = Date.parse(session.lastSeenAt);
  if (Number.isNaN(start) || Number.isNaN(last) || last < start) {
    return 'session times';
  }
  let previousEnd = start;
  for (const [i, s] of session.segments.entries()) {
    if (s.index !== i) {
      return 'segments numbered in order from 0';
    }
    if (!isSegmentBoundary(s.boundary)) {
      return 'unknown boundary';
    }
    if ((i === 0) !== (s.boundary === 'session_start')) {
      return 'only the first segment starts the session';
    }
    const from = Date.parse(s.startedAt);
    const to = Date.parse(s.endedAt);
    if (Number.isNaN(from) || Number.isNaN(to) || to < from) {
      return 'segment times';
    }
    if (from < previousEnd || to > last) {
      return 'segments in order, inside the session';
    }
    if (!Number.isInteger(s.events) || s.events < 1) {
      return 'a segment holds at least one event';
    }
    previousEnd = to;
  }
  return null;
}

// ---------------------------------------------------------------------------
// The tag's two cookies (plan 05 D3; D123, D131, S4): first-party, on the
// customer's main domain, so a visit across its subdomains is one session.
// Neither identifies a person across sessions.
//
// Every cookie the tag sets is named under `ac_` (the CTO, 21 November
// 2026), so none can meet our own app's sign-in cookie
// (`agentcredia_session`) on a domain both reach.

/** The prefix of every cookie the tag sets. */
export const TAG_COOKIE_PREFIX = 'ac_';

/** The session cookie: the session ID and the time of the last activity. */
export const SESSION_COOKIE = 'ac_session';

/** The result token's cookie (row D5): the token, 300 seconds. */
export const TOKEN_COOKIE = 'ac_token';

/**
 * The probe the tag writes for a moment on each parent domain to find the
 * customer's main domain (row D3), removed each time.
 */
export const PROBE_COOKIE = 'ac_probe';

/** How long the session cookie lives after the last activity, in seconds. */
export const SESSION_COOKIE_MAX_AGE_SECONDS = SESSION_IDLE_MINUTES * 60;

/**
 * The session cookie's value: `<session ID>.<last activity, whole seconds
 * since 1970>`. The time lets a reader tell an idle session from a live one
 * by its own clock, whatever the browser did with the cookie's age.
 */
export function formatSessionCookie(sessionId: string, lastActivityMs: number): string {
  return `${sessionId}.${Math.floor(lastActivityMs / 1000)}`;
}

/**
 * The session a cookie names, or null when it names none, is not this shape,
 * or has had no activity for 30 minutes or more (a new session starts).
 */
export function readSessionCookie(
  value: unknown,
  nowMs: number
): { sessionId: string; lastActivityMs: number } | null {
  if (typeof value !== 'string' || value.length > SENDER_ID_MAX_LENGTH + 12) {
    return null;
  }
  const dot = value.lastIndexOf('.');
  const sessionId = value.slice(0, dot);
  const seconds = value.slice(dot + 1);
  if (dot < 0 || !isSenderId(sessionId) || !/^\d{1,11}$/.test(seconds)) {
    return null;
  }
  const lastActivityMs = Number(seconds) * 1000;
  if (lastActivityMs > nowMs + 60_000 || isSessionIdle(lastActivityMs, nowMs)) {
    return null;
  }
  return { sessionId, lastActivityMs };
}
