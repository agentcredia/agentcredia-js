// Copied from AgentCredia's contract (packages/contract/src/visitor.ts) at release.
// Change it there, not here.

/**
 * The identifiers a visitor is recognized by (plan 06 B1; D113, D137, D151,
 * D169, S1, S4).
 *
 * Within one company and one usage month, a visitor is new only when none of
 * a request's identifiers is in the month's set, and every identifier the
 * request carries is then added to it (S1). The order below is the order
 * the identifiers are tried in, and so which kind recognized a visitor (the
 * figure of D169 for S11), and the kind the export names first.
 *
 *   1. `account`           the customer's account ID, as the one-way code its
 *                          server made (D113's first rung; D151: never the ID)
 *   2. `customer_session`  the customer's own session ID, as a one-way code,
 *                          wherever its server passes one, in any mode (D169)
 *   3. `tag_session`       the tag's session ID, only from an event the tag
 *                          sent in measurement mode; never in protection mode
 *                          (D169: the second rung is the session, no new
 *                          cookie)
 *   4. `monthly`           the monthly one-way code the ingest step makes
 *                          from the address (the whole IPv4 address, the
 *                          IPv6 /64) and a reduced user agent, with the
 *                          company's key for the month (D113, D169, S3)
 *
 * and for a caller that is not a browser, after those (D113):
 *
 *   5. `api_key_code`      the one-way code of its API key or client ID (D137)
 *   6. `verified_agent`    a verified agent's list entry: one visitor a month,
 *                          whatever the size of its fleet
 *   7. `declared_name`     a declared name with its network
 *   8. `client_fingerprint` a client software fingerprint with its network;
 *                          reserved: nothing makes one yet (D44's third key
 *                          is not built, `automation.ts`), so no event
 *                          carries it until one does
 *
 * The first three are read from the event as it arrives
 * (`customerVisitorIdentifiers`); the others are made in the ingest step
 * from what the checks and the engine found. No device fingerprint is ever
 * an identifier (D82). No identifier is an address or a credential: the
 * address is used in memory for the monthly code and dropped (D87), and a
 * credential reaches us only as a one-way code (D137).
 */

import type { ActorEvent, Facts } from './envelope.js';
import {
  CALLER_FACTS_KEY,
  CUSTOMER_CODE_PATTERN,
  CUSTOMER_FACTS_KEY,
  API_KEY_CODE_PATTERN,
  SESSION_KEY_MAX_LENGTH,
} from './session.js';
import { SUMMARY_FACTS_KEY, TAG_MODES, type TagMode } from './summary.js';

/** Every kind of visitor identifier, in the order they are tried (D113, D169). */
export const VISITOR_IDENTIFIER_KINDS = [
  'account',
  'customer_session',
  'tag_session',
  'monthly',
  'api_key_code',
  'verified_agent',
  'declared_name',
  'client_fingerprint',
] as const;
export type VisitorIdentifierKind = (typeof VISITOR_IDENTIFIER_KINDS)[number];

/** The kinds that recognize a caller that is not a browser, in order (D113). */
export const CALLER_VISITOR_IDENTIFIER_KINDS: readonly VisitorIdentifierKind[] = [
  'api_key_code',
  'verified_agent',
  'declared_name',
  'client_fingerprint',
];

/**
 * The kinds that are an identity of their own (plan 06 C6; D179): an account
 * is a person, an API key is a caller, a verified agent is an agent. Two of
 * one kind are two visitors, whatever else they share (an address and a
 * browser family behind one office, a network, a session). A request with a
 * new one joins the visitor its other identifiers match only when that
 * visitor has none of that kind yet (browse, then sign in: one visitor).
 *
 * The others do not tell people apart and are not identities: the
 * customer's session code and the tag's session ID (a person may sign in to
 * a second account in one), the monthly code (an address and a browser
 * family), a declared name (a claim anyone can make, D168) and a client
 * fingerprint.
 */
export const VISITOR_IDENTITY_KINDS: readonly VisitorIdentifierKind[] = [
  'account',
  'api_key_code',
  'verified_agent',
];

/** Whether a kind of identifier is an identity of its own (D179). */
export function isVisitorIdentityKind(kind: VisitorIdentifierKind): boolean {
  return VISITOR_IDENTITY_KINDS.includes(kind);
}

/** The modes in which the tag's session ID is a counting identifier (D169). */
export const TAG_SESSION_COUNTING_MODES: readonly TagMode[] = ['measurement'];

/** The longest identifier value, in characters: a session key's. */
export const VISITOR_IDENTIFIER_MAX_LENGTH = SESSION_KEY_MAX_LENGTH;

/** One identifier of a visitor. The value is never an address or a credential. */
export interface VisitorIdentifier {
  kind: VisitorIdentifierKind;
  value: string;
}

export function isVisitorIdentifierKind(value: unknown): value is VisitorIdentifierKind {
  return (
    typeof value === 'string' && (VISITOR_IDENTIFIER_KINDS as readonly string[]).includes(value)
  );
}

/** The place of a kind in the order: lower is tried first. */
export function visitorIdentifierRank(kind: VisitorIdentifierKind): number {
  return VISITOR_IDENTIFIER_KINDS.indexOf(kind);
}

/** Identifiers in the order they are tried, one of each kind and value. */
export function orderVisitorIdentifiers(ids: readonly VisitorIdentifier[]): VisitorIdentifier[] {
  const seen = new Set<string>();
  const out: VisitorIdentifier[] = [];
  for (const id of [...ids].sort(
    (a, b) => visitorIdentifierRank(a.kind) - visitorIdentifierRank(b.kind)
  )) {
    const key = `${id.kind}\u0000${id.value}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(id);
    }
  }
  return out;
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/**
 * The mode the tag sent an event in, from its summary (every send of the
 * tag carries one, `summary.mode`); null for an event with no summary, such
 * as a server's request.
 */
export function tagModeOf(facts: Facts | undefined): TagMode | null {
  const mode = record(record(facts)?.[SUMMARY_FACTS_KEY])?.['mode'];
  return typeof mode === 'string' && (TAG_MODES as readonly string[]).includes(mode)
    ? (mode as TagMode)
    : null;
}

/**
 * The identifiers an event carries as it arrives, in order: the customer's
 * account and session codes (any mode, D169), the tag's session ID where the
 * tag sent the event in measurement mode, and a caller's API key code. A
 * value that does not have its shape is not an identifier. The rest of the
 * ladder (the monthly code, a verified agent, a declared name) is made in
 * the ingest step.
 *
 * A server's request that carries the tag's session ID (the SDK reads the
 * cookie) has no summary, so the mode it was set in is unknown, and the
 * session ID is not used to count from it: the tag's own events add it.
 */
export function customerVisitorIdentifiers(
  event: Pick<ActorEvent, 'sessionId' | 'facts'>
): VisitorIdentifier[] {
  const out: VisitorIdentifier[] = [];
  const customer = record(record(event.facts)?.[CUSTOMER_FACTS_KEY]);
  const accountCode = customer?.['accountCode'];
  if (typeof accountCode === 'string' && CUSTOMER_CODE_PATTERN.test(accountCode)) {
    out.push({ kind: 'account', value: accountCode });
  }
  const sessionCode = customer?.['sessionCode'];
  if (typeof sessionCode === 'string' && CUSTOMER_CODE_PATTERN.test(sessionCode)) {
    out.push({ kind: 'customer_session', value: sessionCode });
  }
  const mode = tagModeOf(event.facts);
  if (
    typeof event.sessionId === 'string' &&
    event.sessionId.length <= VISITOR_IDENTIFIER_MAX_LENGTH &&
    mode !== null &&
    TAG_SESSION_COUNTING_MODES.includes(mode)
  ) {
    out.push({ kind: 'tag_session', value: event.sessionId });
  }
  const apiKeyCode = record(record(event.facts)?.[CALLER_FACTS_KEY])?.['apiKeyCode'];
  if (typeof apiKeyCode === 'string' && API_KEY_CODE_PATTERN.test(apiKeyCode)) {
    out.push({ kind: 'api_key_code', value: apiKeyCode });
  }
  return out;
}
