// Copied from AgentCredia's contract (packages/contract/src/result.ts) at release.
// Change it there, not here.

/**
 * The result shape and the rejection codes: types and constant lists only.
 * No code here classifies; classification happens in the engine alone (D36).
 * The fact codes and the shape of reason codes (a rule's ID, D36) are in
 * `facts.ts`.
 */

import type { AgentIdentity } from './agent.js';
import type { ReasonCode } from './facts.js';

/**
 * The five public actor classes (brief 4.4, D242), in the order every chart,
 * legend and table lists them.
 */
export const ACTOR_CLASSES = ['human', 'human_ai', 'agent', 'crawler', 'unassigned'] as const;
export type ActorClass = (typeof ACTOR_CLASSES)[number];

/**
 * The classes of an automated client (plan 15 S3): what "not a person" reads
 * everywhere, the count and the bill among them (S5). A place that means the
 * Agent class itself compares to `'agent'` and is listed in plan 15's
 * INVENTORY.md.
 */
export const AUTOMATED_CLASSES = ['agent', 'crawler'] as const;
export type AutomatedClass = (typeof AUTOMATED_CLASSES)[number];

/** True for the class of an automated client: Agent or Crawler. */
export function isAutomated(value: unknown): value is AutomatedClass {
  return typeof value === 'string' && (AUTOMATED_CLASSES as readonly string[]).includes(value);
}

/**
 * The levels a Human or a Human + AI result carries (D327, D356; plan 22),
 * highest first. A level names the rule that gave the result: it is no
 * figure and sums no weights (D14, D31), and every level keeps D32's
 * sentence. Append only.
 */
export const RESULT_LEVELS = ['high', 'medium', 'low'] as const;
export type ResultLevel = (typeof RESULT_LEVELS)[number];

/** True for one of `RESULT_LEVELS`. */
export function isResultLevel(value: unknown): value is ResultLevel {
  return typeof value === 'string' && (RESULT_LEVELS as readonly string[]).includes(value);
}

/**
 * The classes a level is given to (D327, D356). An Agent's and a Crawler's
 * basis word says how they were reached, and an Unknown has its reason: none
 * of them ever carries a level.
 */
export const LEVELED_CLASSES = ['human', 'human_ai'] as const;
export type LeveledClass = (typeof LEVELED_CLASSES)[number];

/** True for a class that may carry a level: Human or Human + AI. */
export function isLeveledClass(value: unknown): value is LeveledClass {
  return typeof value === 'string' && (LEVELED_CLASSES as readonly string[]).includes(value);
}

/**
 * What is wrong with a level beside a class, or null when the pair is
 * allowed: no level at all (a result stored before, or given by a rule set
 * that gives none), or a level on Human or Human + AI. A level beside an
 * Agent, a Crawler or an Unassigned result is refused, as is a word not in
 * `RESULT_LEVELS`.
 */
export function levelProblem(actorClass: ActorClass, level: unknown): string | null {
  if (level === null || level === undefined) {
    return null;
  }
  if (!isResultLevel(level)) {
    return `level must be one of ${RESULT_LEVELS.join(', ')}`;
  }
  if (!isLeveledClass(actorClass)) {
    return `a ${actorClass} result carries no level`;
  }
  return null;
}

/**
 * The evidence basis, shown apart from the class (brief 4.5), defined by
 * what was checked (D34).
 */
export const EVIDENCE_BASES = ['verified', 'declared', 'inferred', 'unknown'] as const;
export type EvidenceBasis = (typeof EVIDENCE_BASES)[number];

/**
 * The named checks Verified may rest on (D02, D07): a request signature
 * against a key the operator publishes; an address inside a range the operator
 * publishes; confirmed reverse DNS to the operator's host name; a client
 * certificate validated by the customer's own endpoint; and, from plan 19 D2
 * (D314), the address on a network the operator owns and nobody else runs
 * code on, at operator scope, never refuting. Append only.
 */
export const CHECKS = [
  'signature',
  'address_range',
  'reverse_dns',
  'client_certificate',
  'operator_asn',
] as const;
export type Check = (typeof CHECKS)[number];

/**
 * The checks every list entry carries a row for, applying or not: the four
 * first ones. `operator_asn` is written only for an entry whose operator owns
 * a network that qualifies (plan 19 D2), and listed only where it is.
 */
export const ENTRY_CHECKS = [
  'signature',
  'address_range',
  'reverse_dns',
  'client_certificate',
] as const satisfies readonly Check[];

/** The checks an entry lists: the four every entry has, and the operator's network where it has one. */
export function entryChecksOf(has: (check: Check) => boolean): Check[] {
  return [...ENTRY_CHECKS, ...(has('operator_asn') ? (['operator_asn'] as const) : [])];
}

/**
 * The three outcomes of every check (D08). "Claimed, not verified" is shown
 * only when a check is refuted.
 */
export const CHECK_OUTCOMES = ['confirmed', 'refuted', 'not_checked'] as const;
export type CheckOutcome = (typeof CHECK_OUTCOMES)[number];

/**
 * What a confirmed check identifies (D06): one agent, its operator, or a
 * platform many parties operate through. A platform pass is never a verified agent.
 */
export const CHECK_SCOPES = ['agent', 'operator', 'platform'] as const;
export type CheckScope = (typeof CHECK_SCOPES)[number];

/** One check on one interaction. The scope is present only when the check is confirmed. */
export interface CheckResult {
  check: Check;
  outcome: CheckOutcome;
  scope?: CheckScope;
}

/**
 * The seven reasons for Unassigned, in their priority order (D33, D227).
 * `person_below_minimum` and `below_minimum` are two sides of one place in
 * that order: inferred facts were there and no inferred rule was reached.
 * The first is given when every one of those facts is person-side (input of
 * the kind a person produces, from too few families for Human); the second
 * when any of them is an agent-side indicator. Neither says who it was.
 */
export const UNASSIGNED_REASONS = [
  'conflict',
  'could_not_assess',
  'tells_explained',
  'person_below_minimum',
  'below_minimum',
  'unrecognised_declaration',
  'nothing_observed',
] as const;
export type UnassignedReason = (typeof UNASSIGNED_REASONS)[number];

/**
 * What an install can observe (D19, D33): every result says which of these
 * it saw and which it could not, so an empty screen is not read as "no
 * agents".
 *   - `request_headers`: the headers as a server received them;
 *   - `request_signatures`: Web Bot Auth signatures (D09);
 *   - `trusted_address`: the caller's address from a trusted position (D10);
 *   - `client_certificate`: the customer endpoint's certificate result (D07);
 *   - `browser_environment`: what the tag reads in a browser (stage 3);
 *   - `scriptless_clients`: crawlers and clients that run no script.
 */
export const OBSERVABLES = [
  'request_headers',
  'request_signatures',
  'trusted_address',
  'client_certificate',
  'browser_environment',
  'scriptless_clients',
] as const;
export type Observable = (typeof OBSERVABLES)[number];

/** What the install could and could not see for one result (D33). */
export interface ResultView {
  saw: Observable[];
  couldNotSee: Observable[];
}

/**
 * Where a result's evidence was seen from: a server (the request as it
 * arrived, whoever sent it on: the server SDK, a proxy or the HTTP API), the
 * browser (what the tag read), or both when one visit was seen from each.
 */
export const SEEN_BY = ['server', 'browser'] as const;
export type SeenBy = (typeof SEEN_BY)[number];

/** The observable only the tag gives; every other one is seen from a server. */
export const BROWSER_OBSERVABLE: Observable = 'browser_environment';

/** Where a result was seen from, from what it saw: server first, then browser; empty when it saw nothing. */
export function seenByOf(saw: readonly string[] | null | undefined): SeenBy[] {
  const list = Array.isArray(saw) ? saw : [];
  const out: SeenBy[] = [];
  if (
    list.some((o) => o !== BROWSER_OBSERVABLE && (OBSERVABLES as readonly string[]).includes(o))
  ) {
    out.push('server');
  }
  if (list.includes(BROWSER_OBSERVABLE)) {
    out.push('browser');
  }
  return out;
}

/** The feed's filter on it: seen from a server only, from the browser only, or from both. */
export const SEEN_FILTERS = ['server', 'browser', 'both'] as const;
export type SeenFilter = (typeof SEEN_FILTERS)[number];

/**
 * Faults in an assessment (D36, D64): any of these makes the result Unassigned,
 * `could_not_assess`, never another class.
 */
export const ASSESSMENT_FAULTS = [
  'agent_list_unavailable',
  'rule_set_unavailable',
  'observation_unreadable',
  'decision_timed_out',
  'engine_error',
] as const;
export type AssessmentFault = (typeof ASSESSMENT_FAULTS)[number];

/** The three version stamps every result carries (D36). */
export const VERSION_STAMPS = ['engine', 'rule_set', 'agent_list'] as const;
export type VersionStamp = (typeof VERSION_STAMPS)[number];
export type VersionStamps = Readonly<Record<VersionStamp, string>>;

/**
 * A classification result as independent fields (D13). Its reasons are the
 * IDs of the rules that decided it (D36), in the shape `isReasonCode` checks.
 */
export interface ActorResult {
  actorClass: ActorClass;
  basis: EvidenceBasis;
  /**
   * The level of a Human or a Human + AI result under a rule set that gives
   * levels (D327, D356); null or absent otherwise, and on every other class
   * (`levelProblem`).
   */
  level?: ResultLevel | null;
  /**
   * True when the level was given on context alone, with no input observed
   * (Human at Low, at Medium by device and network; Human + AI at Low): every
   * rule that decided it is marked `context` (plan 22 C5). Absent otherwise.
   * The session reads it, never the level (HUMAN-LEVELS.md section 7).
   */
  contextAlone?: true;
  /** Present when the class is Unassigned (D33). */
  unassignedReason?: UnassignedReason;
  checks: CheckResult[];
  /** The agent, when the class is Agent (D01, D13; `agent.ts`). */
  agent?: AgentIdentity;
  reasons: ReasonCode[];
  versions: VersionStamps;
  /** What the install could and could not see (D33). */
  view: ResultView;
}

/**
 * The six actions a policy can return (D65, D132). The customer's code
 * carries them out. Block is listed last and is never a default.
 */
export const ACTIONS = ['allow', 'adapt', 'challenge', 'review', 'rate_limit', 'block'] as const;
export type Action = (typeof ACTIONS)[number];

/**
 * The codes an event can be rejected with (D59, D74). `missing_scope` is a
 * key that works but may not write events (a secret key without
 * `events:write`; the CTO's review of plan 03, 2026-11-19).
 * `missing_source` is a server send (a secret key) that names no source
 * key (D156). `forwarded_without_key` is a send the tag marked as made to a
 * path on the page's own site that reached us without the secret key and
 * the sender header (D163's amendment). `paused` is a company whose tracking
 * is paused at its plan's limit (D74; plan 06 E3). `excluded` is an event
 * the company left untracked (D350, D353; plan 26): final, never a
 * failure, and counted apart from the refusals.
 */
export const REJECTION_CODES = [
  'invalid',
  'too_large',
  'unknown_key',
  'missing_scope',
  'missing_source',
  'domain_not_allowed',
  'forwarded_without_key',
  'rate_limited',
  'unavailable',
  'paused',
  'excluded',
] as const;
export type RejectionCode = (typeof REJECTION_CODES)[number];

/**
 * The rejections a sender retries (D59: senders retry only on 429, 502, 503
 * and 504, honoring `Retry-After`). Every other code is final; a paused
 * company's events are not retried (D74).
 */
export const RETRYABLE_REJECTION_CODES: readonly RejectionCode[] = ['rate_limited', 'unavailable'];

/** True when a sender should retry an event rejected with this code. */
export function isRetryableRejection(code: RejectionCode): boolean {
  return RETRYABLE_REJECTION_CODES.includes(code);
}
