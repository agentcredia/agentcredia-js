// Copied from AgentCredia's contract (packages/contract/src/decision.ts) at release.
// Change it there, not here.

/**
 * `POST /v1/decision` on the decision service (plan 07 B2; D64, D68, D129,
 * D133, D135). The server SDK asks it for a decision on a route set to
 * enforce, when it holds no usable result (D64).
 *
 * **The request** carries that request's own evidence (D133): one event of
 * kind `request` with the facts the SDK read, and the route as the
 * customer's router names it (S10: the method and path template, or on MCP
 * the tool or resource name), never the raw path with its parameters filled
 * in. The secret key is in the `Authorization` header and needs
 * `decisions:request`; the source's public key is in the body, as at the
 * collector (D156). The service adds what is already stored for the session,
 * classifies, matches the company's policies, records the decision, and
 * files the event as its own (D72, D133), so the SDK does not send it to the
 * collector as well. It never waits for the ingest step.
 *
 * **The answer** (D68) has three parts, a result, the policy that decided
 * and the action, beside:
 *
 *   - `wouldHave`: what each previewing policy would have done;
 *   - `fallback`: true when the action is the route's failure setting, not a
 *     policy's (the service could not assess inside its budget, D64). It is
 *     kept apart from the class: the result stays Unassigned,
 *     `could_not_assess`, and a failure is never a class;
 *   - `decisionId`: an ID the customer can log.
 *
 * Two other statuses carry no result: `paused`, a company paused at its
 * plan's limit (D129), and `not_enforcing`, enforcement stopped for the
 * company by our stop switch (plan 07 D4, D93). For both the SDK applies no
 * policy and the route proceeds as allow, and a fail-closed route does not
 * return its fallback because of them. Neither is a class or a result.
 *
 * **Values grow without breaking an older SDK** (D68). A class, a basis, a
 * reason, an action or a status the reader does not know is kept as text,
 * never refused, and `isKnownAction` tells the SDK whether it can carry an
 * action out. An SDK that meets an action it does not know proceeds as allow
 * and reports the action as not applied.
 */

import { upgradeLegacyResultFields } from './legacy-unassigned.js';
import { AGENT_KINDS, AGENT_NAME_BASES } from './agent.js';
import type { AgentCategory, AgentKind, AgentNameBasis } from './agent.js';
import { PUBLIC_KEY_FIELD } from './answer.js';
import type { EventsRefusal } from './answer.js';
import { ENVELOPE_VERSION, validateEnvelope } from './envelope.js';
import type { ActorEvent, EnvelopeLimits, FieldProblem } from './envelope.js';
import { SENDER_ID_PATTERN } from './identifiers.js';
import { looksLikePublicKey } from './keys.js';
import type { AddressPosition } from './network.js';
import { HTTP_METHODS, ROUTE_KINDS, ROUTE_MAX_LENGTH } from './policy.js';
import type { HttpMethod, RouteKind } from './policy.js';
import {
  ACTIONS,
  ACTOR_CLASSES,
  EVIDENCE_BASES,
  UNASSIGNED_REASONS,
  VERSION_STAMPS,
} from './result.js';
import type {
  ActorClass,
  EvidenceBasis,
  ResultLevel,
  UnassignedReason,
  VersionStamps,
} from './result.js';

/** The path the server SDK asks on: `${ACTOR_URL}${DECISION_PATH}`. */
export const DECISION_PATH = '/v1/decision';

/** The scope a secret key needs to ask for a decision (`vocabulary.ts`'s `SCOPES`). */
export const DECISION_SCOPE = 'decisions:request';

/** The request body's version. */
export const DECISION_REQUEST_VERSION = 1;

/** A request as the server SDK sends it. */
export interface DecisionRequest {
  version: typeof DECISION_REQUEST_VERSION;
  /** The source's public key (`ac_pk_...`, D156). */
  publicKey: string;
  /** When the SDK sent it, by the server's clock (ISO 8601). */
  sentAt: string;
  /** The route as the customer's router names it (S10). */
  route: string;
  routeKind: RouteKind;
  /** The request's HTTP method (an MCP call is a `POST`). */
  method: HttpMethod;
  /** The request's evidence: kind `request`, held to the envelope's checks. */
  event: ActorEvent;
}

/** The request read and checked; the key is kept apart from the evidence. */
export interface DecisionRequestRead {
  ok: true;
  publicKey: string;
  sentAt: string;
  route: string;
  routeKind: RouteKind;
  method: HttpMethod;
  event: ActorEvent;
}

export interface DecisionRequestRefused {
  ok: false;
  code: 'invalid' | 'too_large';
  field: string;
  problem: FieldProblem;
}

/** A refusal: the collector's shape and statuses (`answer.ts`). */
export type DecisionRefusal = EventsRefusal;

// Text a newer service may send that this reader does not know yet (D68).
type Open<T extends string> = T | (string & Record<never, never>);

/** The statuses of an answer. `paused` and `not_enforcing` carry no result. */
export const DECISION_STATUSES = ['decided', 'paused', 'not_enforcing'] as const;
export type DecisionStatus = (typeof DECISION_STATUSES)[number];

/** The result part (D13): the result's own fields, as a policy reads them. */
export interface DecisionResult {
  class: Open<ActorClass>;
  basis: Open<EvidenceBasis>;
  /** Present when the class is Unassigned (D33). */
  unassignedReason?: Open<UnassignedReason>;
  /**
   * A Human or Human + AI result's level (plan 22 C8; D327, D356). Absent
   * or null where it has none; an SDK that does not know it decides on the
   * class.
   */
  level?: Open<ResultLevel> | null;
  /** True where the level was given on context alone (plan 22 D2; D357's Q8). */
  contextAlone?: boolean;
  /** The agent, when the class is Agent or Crawler (D242): its list entry (null for unnamed automation), how its name is known, its kind. */
  agent?: {
    entryId: string | null;
    nameBasis: Open<AgentNameBasis>;
    kind: Open<AgentKind> | null;
    /** What the client is for, from its entry (plan 17 S5); absent from answers before it. */
    category?: Open<AgentCategory> | null;
  };
  /** The rules that decided it (D36). */
  reasons: string[];
  /** The engine, rule set and agent list it was decided under (D36). */
  versions: VersionStamps;
  /** The customer's server reported a step-up passed in this session (D135). Never changes the class. */
  challengePassed: boolean;
  /** Where the caller's address came from, never the address (D10, D87); null when none was read. */
  addressPosition: Open<AddressPosition> | null;
}

/**
 * The class an Unassigned result's session lent it before the request (D316,
 * D317): the definite class of an earlier result of the same client, its
 * agent, and that interaction. A policy that reads it sees basis `borrowed`;
 * an SDK that does not know it decides on the own result.
 */
export interface DecisionBorrowed {
  class: Open<ActorClass>;
  agent?: DecisionResult['agent'];
  /** The lending result's level, on Human and Human + AI (plan 22 C8). */
  level?: Open<ResultLevel> | null;
  /** The interaction the class came from. */
  sourceId: string;
}

/** The policy part: the enforcing policy and rule that decided, or null when none applied. */
export interface DecisionPolicy {
  id: string;
  version: number;
  /** The rule that matched; null when the policy's `onUnassigned` decided. */
  ruleId: string | null;
  /** Which result it read (D317): the own result, or the borrowed class. Absent from answers before it. */
  read?: 'own' | 'borrowed';
}

/** The action part, with what the app needs to carry it out (D65, D66, D132). */
export interface DecisionAction {
  action: Open<DecisionActionName>;
  /** A rate limit's requests a minute. */
  perMinute?: number;
  /** A review's ID, for its status, and when it expires (D66, D128). */
  reviewId?: string;
  expiresAt?: string;
  /** A `503` fallback's `Retry-After`, in seconds (D64). */
  retryAfterSeconds?: number;
}

/** What one previewing policy would have done (D68). Nothing was returned for it. */
export interface WouldHave {
  policyId: string;
  version: number;
  ruleId: string | null;
  action: DecisionAction;
}

export interface DecisionDecided {
  status: 'decided';
  decisionId: string;
  result: DecisionResult;
  /** The class the session lent, where one was (D317); absent or null when none. */
  borrowed?: DecisionBorrowed | null;
  policy: DecisionPolicy | null;
  action: DecisionAction;
  wouldHave: WouldHave[];
  fallback: boolean;
}

export interface DecisionNotApplied {
  status: 'paused' | 'not_enforcing';
  decisionId: string;
}

/** An answer whose status this reader does not know: the SDK proceeds as allow. */
export interface DecisionUnrecognised {
  status: string;
  decisionId: string;
}

export type DecisionAnswer = DecisionDecided | DecisionNotApplied | DecisionUnrecognised;

/** The longest text the reader keeps for an open value. */
export const DECISION_TEXT_MAX_LENGTH = 64;

/** A decision's ID: the shape every identifier has (D154). */
export const DECISION_ID_PATTERN = SENDER_ID_PATTERN;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;

function refused(
  code: DecisionRequestRefused['code'],
  field: string,
  problem: FieldProblem
): DecisionRequestRefused {
  return { ok: false, code, field, problem };
}

/**
 * Validates a request already parsed from JSON. The event goes through the
 * envelope's own checks (D99), so it is held to exactly what the collector
 * holds an event to, and must be a `request`. A refusal never echoes a value.
 */
export function validateDecisionRequest(
  input: unknown,
  options: { byteLength?: number; limits?: Partial<EnvelopeLimits> } = {}
): DecisionRequestRead | DecisionRequestRefused {
  if (!isRecord(input)) {
    return refused('invalid', '', 'wrong_type');
  }
  if (input.version === undefined || input.version === null) {
    return refused('invalid', 'version', 'missing');
  }
  if (input.version !== DECISION_REQUEST_VERSION) {
    return refused('invalid', 'version', 'unsupported_version');
  }
  const key = input[PUBLIC_KEY_FIELD];
  if (key === undefined || key === null) {
    return refused('invalid', PUBLIC_KEY_FIELD, 'missing');
  }
  if (!looksLikePublicKey(key)) {
    return refused('invalid', PUBLIC_KEY_FIELD, 'wrong_type');
  }
  const { route, routeKind } = input;
  if (route === undefined || route === null) {
    return refused('invalid', 'route', 'missing');
  }
  if (typeof route !== 'string' || route.trim().length === 0) {
    return refused('invalid', 'route', 'wrong_type');
  }
  if (CONTROL.test(route)) {
    return refused('invalid', 'route', 'bad_character');
  }
  if (route.length > ROUTE_MAX_LENGTH) {
    return refused('too_large', 'route', 'too_long');
  }
  if (routeKind === undefined || routeKind === null) {
    return refused('invalid', 'routeKind', 'missing');
  }
  if (!(ROUTE_KINDS as readonly unknown[]).includes(routeKind)) {
    return refused('invalid', 'routeKind', 'unknown_kind');
  }
  const { method } = input;
  if (method === undefined || method === null) {
    return refused('invalid', 'method', 'missing');
  }
  if (!(HTTP_METHODS as readonly unknown[]).includes(method)) {
    return refused('invalid', 'method', 'unknown_kind');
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
  if (event.kind !== 'request') {
    return refused('invalid', 'event.kind', 'unknown_kind');
  }
  return {
    ok: true,
    publicKey: key,
    sentAt: read.envelope.sentAt,
    route,
    routeKind: routeKind as RouteKind,
    method: method as HttpMethod,
    event,
  };
}

/**
 * The actions an answer can carry today: a policy's six (D65, D132), and a
 * fail-closed route's `unavailable`, its `503` with `Retry-After` (D64).
 */
export const DECISION_ACTIONS = [...ACTIONS, 'unavailable'] as const;
export type DecisionActionName = (typeof DECISION_ACTIONS)[number];

/** True when the SDK knows how to carry an action out; else it proceeds as allow and reports it unapplied. */
export function isKnownAction(
  action: string,
  known: readonly string[] = DECISION_ACTIONS
): action is DecisionActionName {
  return known.includes(action);
}

function openText(v: unknown): v is string {
  return (
    typeof v === 'string' &&
    v.length > 0 &&
    v.length <= DECISION_TEXT_MAX_LENGTH &&
    !CONTROL.test(v)
  );
}

function id(v: unknown): v is string {
  return typeof v === 'string' && DECISION_ID_PATTERN.test(v);
}

function positiveInteger(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v > 0;
}

function readAction(v: unknown): DecisionAction | null {
  if (!isRecord(v) || !openText(v.action)) {
    return null;
  }
  const out: DecisionAction = { action: v.action };
  if (v.perMinute !== undefined) {
    if (!positiveInteger(v.perMinute)) {
      return null;
    }
    out.perMinute = v.perMinute;
  }
  if (v.reviewId !== undefined) {
    if (!id(v.reviewId)) {
      return null;
    }
    out.reviewId = v.reviewId;
  }
  if (v.expiresAt !== undefined) {
    if (typeof v.expiresAt !== 'string' || Number.isNaN(Date.parse(v.expiresAt))) {
      return null;
    }
    out.expiresAt = v.expiresAt;
  }
  if (v.retryAfterSeconds !== undefined) {
    if (!positiveInteger(v.retryAfterSeconds)) {
      return null;
    }
    out.retryAfterSeconds = v.retryAfterSeconds;
  }
  return out;
}

function readPolicyRef(v: unknown): DecisionPolicy | null | undefined {
  if (v === null) {
    return null;
  }
  if (!isRecord(v) || typeof v.id !== 'string' || v.id.length === 0 || v.id.length > 100) {
    return undefined;
  }
  if (!positiveInteger(v.version) || !(v.ruleId === null || typeof v.ruleId === 'string')) {
    return undefined;
  }
  return {
    id: v.id,
    version: v.version,
    ruleId: v.ruleId,
    ...(v.read === 'own' || v.read === 'borrowed' ? { read: v.read } : {}),
  };
}

/**
 * The borrowed class of an answer (D317). Null when absent, and when it is
 * not one: a borrowed class this reader cannot read is dropped, never the
 * answer, so the SDK decides on the own result.
 */
function readBorrowed(v: unknown): DecisionBorrowed | null {
  if (!isRecord(v) || !openText(v.class) || !id(v.sourceId)) {
    return null;
  }
  const out: DecisionBorrowed = { class: v.class, sourceId: v.sourceId };
  if (v.level !== undefined) {
    if (!(v.level === null || openText(v.level))) {
      return null;
    }
    out.level = v.level;
  }
  if (v.agent !== undefined) {
    const a = v.agent;
    if (
      !isRecord(a) ||
      !(a.entryId === null || openText(a.entryId)) ||
      !openText(a.nameBasis) ||
      !(a.kind === null || openText(a.kind)) ||
      !(a.category === undefined || a.category === null || openText(a.category))
    ) {
      return null;
    }
    out.agent = {
      entryId: a.entryId as string | null,
      nameBasis: a.nameBasis,
      kind: a.kind as string | null,
      ...(a.category !== undefined ? { category: a.category as string | null } : {}),
    };
  }
  return out;
}

function readResult(raw: unknown): DecisionResult | null {
  // An answer from a service before plan 31 says class unknown and unknownReason (D392).
  const v = upgradeLegacyResultFields(raw, 'answer');
  if (!isRecord(v) || !openText(v.class) || !openText(v.basis)) {
    return null;
  }
  if (!Array.isArray(v.reasons) || !v.reasons.every((r) => typeof r === 'string')) {
    return null;
  }
  if (
    !isRecord(v.versions) ||
    !VERSION_STAMPS.every((s) => typeof (v.versions as Record<string, unknown>)[s] === 'string')
  ) {
    return null;
  }
  if (typeof v.challengePassed !== 'boolean') {
    return null;
  }
  if (!(v.addressPosition === null || openText(v.addressPosition))) {
    return null;
  }
  const versions = v.versions as Record<string, string>;
  const out: DecisionResult = {
    class: v.class,
    basis: v.basis,
    reasons: v.reasons as string[],
    versions: {
      engine: versions.engine!,
      rule_set: versions.rule_set!,
      agent_list: versions.agent_list!,
    },
    challengePassed: v.challengePassed,
    addressPosition: v.addressPosition as string | null,
  };
  if (v.unassignedReason !== undefined) {
    if (!openText(v.unassignedReason)) {
      return null;
    }
    out.unassignedReason = v.unassignedReason;
  }
  if (v.level !== undefined) {
    if (!(v.level === null || openText(v.level))) {
      return null;
    }
    out.level = v.level;
  }
  if (v.contextAlone !== undefined) {
    if (typeof v.contextAlone !== 'boolean') {
      return null;
    }
    out.contextAlone = v.contextAlone;
  }
  if (v.agent !== undefined) {
    const a = v.agent;
    if (
      !isRecord(a) ||
      !(a.entryId === null || openText(a.entryId)) ||
      !openText(a.nameBasis) ||
      !(a.kind === null || openText(a.kind)) ||
      !(a.category === undefined || a.category === null || openText(a.category))
    ) {
      return null;
    }
    out.agent = {
      entryId: a.entryId as string | null,
      nameBasis: a.nameBasis,
      kind: a.kind as string | null,
      ...(a.category !== undefined ? { category: a.category as string | null } : {}),
    };
  }
  return out;
}

/**
 * Reads an answer parsed from JSON; null when it is not one. Unknown fields
 * are dropped, and an open value this reader does not know is kept as text
 * (D68): only a broken shape is refused.
 */
export function readDecisionAnswer(input: unknown): DecisionAnswer | null {
  if (!isRecord(input) || !openText(input.status) || !id(input.decisionId)) {
    return null;
  }
  const { status, decisionId } = input;
  if (status !== 'decided') {
    return { status, decisionId };
  }
  const result = readResult(input.result);
  const policy = readPolicyRef(input.policy);
  const action = readAction(input.action);
  if (!result || policy === undefined || !action || typeof input.fallback !== 'boolean') {
    return null;
  }
  if (!Array.isArray(input.wouldHave)) {
    return null;
  }
  const wouldHave: WouldHave[] = [];
  for (const w of input.wouldHave) {
    const ref = isRecord(w)
      ? readPolicyRef({ id: w.policyId, version: w.version, ruleId: w.ruleId })
      : undefined;
    const a = isRecord(w) ? readAction(w.action) : null;
    if (!ref || !a) {
      return null;
    }
    wouldHave.push({ policyId: ref.id, version: ref.version, ruleId: ref.ruleId, action: a });
  }
  const borrowed = readBorrowed(input.borrowed);
  return {
    status,
    decisionId,
    result,
    ...(borrowed ? { borrowed } : {}),
    policy,
    action,
    wouldHave,
    fallback: input.fallback,
  };
}

/** True when the answer tells the SDK to apply no policy: paused, not enforcing, or a status it does not know. */
export function appliesNoPolicy(answer: DecisionAnswer): boolean {
  return answer.status !== 'decided';
}

/** The values a decided answer's fields are drawn from today (for fixtures and the service; readers stay open). */
export const DECISION_KNOWN_VALUES = {
  classes: ACTOR_CLASSES,
  bases: EVIDENCE_BASES,
  unassignedReasons: UNASSIGNED_REASONS,
  agentKinds: AGENT_KINDS,
  agentNameBases: AGENT_NAME_BASES,
  actions: DECISION_ACTIONS,
  statuses: DECISION_STATUSES,
} as const;
