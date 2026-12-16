// Copied from AgentCredia's contract (packages/contract/src/policy.ts) at release.
// Change it there, not here.

/**
 * A policy and a route's settings (plan 07 B1; D61, D64, D65, D128, D132,
 * D135; S1 to S3, S5, S8).
 *
 * A policy is written as the mock's editor writes it (SCREENS.md 4.08): where
 * it applies, its rules in order, and what happens when the evidence was not
 * enough to say. Each rule is S1's unit: conditions and one action. A
 * condition is equality or set membership on one field of the result or of
 * the route (D61): no expression language, no number to compare, no script,
 * so the SDK needs no interpreter.
 *
 * How a policy decides one interaction (the match itself is row C4's, one
 * module both sides run):
 *
 *   1. it applies only where every `where` condition holds on the route;
 *   2. the first rule whose conditions all hold returns its action;
 *   3. else an Unassigned result gets `onUnassigned`, never treated as a person or
 *      an agent;
 *   4. else allow.
 *
 * Rules come before `onUnassigned` so that a rule on "challenge passed in this
 * session" can allow what was challenged before, whatever the class (D135).
 *
 * What happens when we do not answer in time is the route's, not the
 * policy's (D64, S5): see `RouteSettings`.
 *
 * Types, lists and validators only. Nothing here classifies (D36).
 */

import { upgradeLegacyPolicy } from './legacy-unassigned.js';
import { AGENT_CATEGORIES, AGENT_KINDS, AGENT_NAME_BASES, isCrawlerKind } from './agent.js';
import type { AgentCategory, AgentKind } from './agent.js';
import { DEFAULT_ENVELOPE_LIMITS } from './envelope.js';
import {
  ACTIONS,
  ACTOR_CLASSES,
  EVIDENCE_BASES,
  RESULT_LEVELS,
  UNASSIGNED_REASONS,
} from './result.js';
import type { Action } from './result.js';

/**
 * A policy's three states (S2): `observe` returns nothing and records no
 * "would have" (the screens call it Draft); `preview` records what it would
 * have done and returns nothing; `enforce` returns its action to the app. A
 * new policy starts in `observe`: nothing enforces by default (D36).
 */
export const POLICY_STATES = ['observe', 'preview', 'enforce'] as const;
export type PolicyState = (typeof POLICY_STATES)[number];

/** The state a new policy is saved in. */
export const NEW_POLICY_STATE: PolicyState = 'observe';

/**
 * The fields of a result a rule's condition may read (D61, D135):
 *
 *   - `class`, `basis`, `unassigned_reason`: the result's own fields (D13, D33, D34);
 *   - `agent`: the agent list entry the result names, by its ID (D47);
 *   - `agent_kind`, `agent_name_basis`: how the agent is placed and how its
 *     name is known (D01, D37);
 *   - `agent_named`: the result names an agent list entry; false for unnamed
 *     automation (D48);
 *   - `challenge_passed`: the customer's server reported a step-up passed in
 *     this session (D135). It never changes the class or the basis (D15).
 *   - `agent_category`: what the named entry is for (plan 17; D257). Read by
 *     the match and by every policy copy; a policy the API saves may name it
 *     (`allowCategoryConditions`, on in the API since plan 17 row D3; S6).
 *   - `level`: a Human or Human + AI result's level (plan 22 C7; D327,
 *     D356). It holds only on those two classes, and a result of theirs with
 *     no level (stored before, or given by a set that gives none) reads as
 *     `high`, so a policy that names High decides on it as it did on Human.
 *     It is about people, so it is named only where Human may be
 *     (`allowHumanConditions`).
 */
export const RESULT_FIELDS = [
  'class',
  'basis',
  'unassigned_reason',
  'agent',
  'agent_kind',
  'agent_name_basis',
  'agent_named',
  'challenge_passed',
  'agent_category',
  'level',
] as const;
export type ResultField = (typeof RESULT_FIELDS)[number];

/**
 * The fields of the route a policy's `where` may read (D61, S10):
 *
 *   - `route`: the method and path as the customer's router names them, or
 *     on MCP the tool or resource name (D138), never a raw path with its
 *     parameters filled in;
 *   - `route_kind`: a page, or an endpoint (an API route or an MCP tool);
 *   - `method`: the request's HTTP method (an MCP call is a `POST`);
 *   - `source`: the app's source it is reached through, by ID;
 *   - `sensitive`: the route's settings mark it sensitive.
 */
export const ROUTE_FIELDS = ['route', 'route_kind', 'method', 'source', 'sensitive'] as const;
export type RouteField = (typeof ROUTE_FIELDS)[number];

export type ConditionField = ResultField | RouteField;

/** What a route is: a page, or an endpoint (an API route, an MCP tool or resource). */
export const ROUTE_KINDS = ['page', 'endpoint'] as const;
export type RouteKind = (typeof ROUTE_KINDS)[number];

/** The HTTP methods a route's `method` may name. */
export const HTTP_METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'] as const;
export type HttpMethod = (typeof HTTP_METHODS)[number];

/** The methods that change something: the template "what agents change" names them. */
export const WRITE_METHODS: readonly HttpMethod[] = ['POST', 'PUT', 'PATCH', 'DELETE'];

/** The only two ways a condition compares (S1). Anything else is refused. */
export const CONDITION_OPERATORS = ['equals', 'in'] as const;
export type ConditionOperator = (typeof CONDITION_OPERATORS)[number];

export type ConditionValue = string | boolean;

/** One condition: a field equals a value, or is one of a set. */
export type PolicyCondition =
  | { field: ConditionField; op: 'equals'; value: ConditionValue }
  | { field: ConditionField; op: 'in'; values: ConditionValue[] };

/** What a review does when nobody answers before it expires (D128). There is no default. */
export const REVIEW_EXPIRY_OUTCOMES = ['proceed', 'refuse'] as const;
export type ReviewExpiryOutcome = (typeof REVIEW_EXPIRY_OUTCOMES)[number];

/** A review's expiry, in minutes: at least one, at most seven days (provisional). */
export const REVIEW_EXPIRY_MIN_MINUTES = 1;
export const REVIEW_EXPIRY_MAX_MINUTES = 7 * 24 * 60;

/** A rate limit's requests a minute (provisional bounds; counters are approximate, D67). */
export const RATE_LIMIT_MIN_PER_MINUTE = 1;
export const RATE_LIMIT_MAX_PER_MINUTE = 100_000;

/**
 * An action as a policy names it, with what the action needs: a rate for a
 * rate limit, and for a review its expiry and outcome, both chosen when the
 * policy is saved (D128, S8).
 */
export type PolicyAction =
  | { action: Exclude<Action, 'rate_limit' | 'review'> }
  | { action: 'rate_limit'; perMinute: number }
  | { action: 'review'; expiresAfterMinutes: number; onExpiry: ReviewExpiryOutcome };

/** One rule: conditions on the result, all of which must hold, and one action (S1). */
export interface PolicyRule {
  id: string;
  when: PolicyCondition[];
  then: PolicyAction;
}

/** A policy as the customer writes it (an API body), before it has an ID or a version. */
export interface PolicyDraft {
  name: string;
  state: PolicyState;
  /** Conditions on the route, all of which must hold; none means every route. */
  where: PolicyCondition[];
  rules: PolicyRule[];
  /** For an Unassigned result no rule matched. Unassigned is never a person or an agent. */
  onUnassigned: PolicyAction;
  /**
   * Read a borrowed class for an Unassigned result (D317, plan 20 C1): where
   * the result is Unassigned, its evidence did not conflict, and its session
   * lent a class from the same client before the request, the rules see that
   * class with basis `borrowed`. Absent or false: the own result, as before.
   */
  readBorrowed?: boolean;
}

/**
 * The bases a rule may name: a result's, and `borrowed` (D317), which only a
 * policy that reads a borrowed class ever meets. A rule naming other bases
 * never matches a borrowed result.
 */
export const CONDITION_BASES = [...EVIDENCE_BASES, 'borrowed'] as const;
export type ConditionBasis = (typeof CONDITION_BASES)[number];

/** A saved policy: its ID, and the version each change makes. */
export interface Policy extends PolicyDraft {
  id: string;
  version: number;
}

/** Limits on a policy's size and text. */
export const POLICY_NAME_MAX_LENGTH = 120;
export const POLICY_MAX_RULES = 20;
export const POLICY_MAX_CONDITIONS = 10;
export const CONDITION_MAX_VALUES = 50;
/** A route's text, as long as an event's route may be. */
export const ROUTE_MAX_LENGTH = DEFAULT_ENVELOPE_LIMITS.maxRouteLength;
/** A rule's ID, an agent list entry's ID, a source's ID. */
export const POLICY_ID_PATTERN = /^[A-Za-z0-9._-]{1,100}$/;

/**
 * What happens on a route set to enforce when we do not answer in time
 * (D64, S5): proceed (the default; the result is Unassigned, `could_not_assess`),
 * or return the route's named fallback. A failure is never a class.
 */
export const ROUTE_FAILURE_MODES = ['proceed', 'fallback'] as const;
export type RouteFailureMode = (typeof ROUTE_FAILURE_MODES)[number];

/** The fallbacks a fail-closed route may name (D64): a challenge, a rate limit, or a 503 with `Retry-After`. */
export const ROUTE_FALLBACKS = ['challenge', 'rate_limit', 'unavailable'] as const;
export type RouteFallbackKind = (typeof ROUTE_FALLBACKS)[number];

export type RouteFallback =
  | { action: 'challenge' }
  | { action: 'rate_limit'; perMinute: number }
  | { action: 'unavailable'; retryAfterSeconds: number };

/** The `Retry-After` of an `unavailable` fallback, in seconds (provisional bounds). */
export const RETRY_AFTER_MIN_SECONDS = 1;
export const RETRY_AFTER_MAX_SECONDS = 3600;

/** The call in the request path's timeout (D64): 200 ms to start, never above 2,000 ms. */
export const ROUTE_TIMEOUT_DEFAULT_MS = 200;
export const ROUTE_TIMEOUT_MIN_MS = 10;
export const ROUTE_TIMEOUT_MAX_MS = 2000;

/** One route's settings, per source or for all the app's sources. */
export interface RouteSettings {
  route: string;
  /** The source, or null for every source of the app. */
  source: string | null;
  sensitive: boolean;
  /** Whether the route enforces: only then may a call to us sit in the request path (D64). */
  enforce: boolean;
  timeoutMs: number;
  onFailure: RouteFailureMode;
  /** The named fallback when `onFailure` is `fallback`; null otherwise. */
  fallback: RouteFallback | null;
}

/** Why a policy or a route's settings were refused. Namespaced and stable (D68). */
export const POLICY_ERRORS = [
  'policy.not_an_object',
  'policy.unknown_field',
  'policy.missing_field',
  'policy.bad_name',
  'policy.bad_state',
  'policy.unknown_condition_field',
  'policy.comparison',
  'policy.bad_condition_value',
  'policy.human_condition',
  'policy.result_field_in_where',
  'policy.route_field_in_rule',
  'policy.unknown_action',
  'policy.bad_rate',
  'policy.review_incomplete',
  'policy.bad_count',
  'policy.duplicate_rule',
  'policy.block_on_inferred_human_ai',
  'policy.bad_read_borrowed',
  'route.bad_route',
  'route.bad_timeout',
  'route.bad_fallback',
] as const;
export type PolicyError = (typeof POLICY_ERRORS)[number];

export type PolicyReading<T> =
  | { ok: true; value: T }
  | { ok: false; error: PolicyError; at: string };

/** Options a validator reads. */
export interface PolicyOptions {
  /**
   * Whether a condition may name Human or Human + AI. False until those
   * classes are visible (plan 05's review: every visible result from the tag
   * is Unassigned until stage 6); the API sets it from the engine's
   * `SUMMARY_DECIDES`.
   */
  allowHumanConditions?: boolean;
  /**
   * Whether a condition may name `agent_category` (plan 17 S6). Every reader
   * takes it (the match, the SDKs' policy copy, which sets it); the API sets
   * it since row D3. Refused as an unknown field where it is not set.
   */
  allowCategoryConditions?: boolean;
}

class Refusal extends Error {
  constructor(
    readonly code: PolicyError,
    readonly at: string
  ) {
    super(code);
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

// Control characters are refused in a policy's text (D99), as agent-list.ts refuses them.
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;

function only(obj: Record<string, unknown>, allowed: readonly string[], at: string): void {
  for (const key of Object.keys(obj)) {
    if (!allowed.includes(key)) {
      throw new Refusal('policy.unknown_field', `${at}.${key}`);
    }
  }
}

function need(obj: Record<string, unknown>, keys: readonly string[], at: string): void {
  for (const key of keys) {
    if (!(key in obj)) {
      throw new Refusal('policy.missing_field', `${at}.${key}`);
    }
  }
}

function isInteger(v: unknown, min: number, max: number): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
}

function text(v: unknown, max: number): v is string {
  return typeof v === 'string' && v.trim().length > 0 && v.length <= max && !CONTROL.test(v);
}

const HUMAN_CLASSES: readonly string[] = ['human', 'human_ai'];

/** True when a value is allowed for a field. */
function valueFits(field: ConditionField, value: unknown): boolean {
  const among = (list: readonly string[]) => typeof value === 'string' && list.includes(value);
  switch (field) {
    case 'class':
      return among(ACTOR_CLASSES);
    case 'basis':
      return among(CONDITION_BASES);
    case 'unassigned_reason':
      return among(UNASSIGNED_REASONS);
    case 'agent':
    case 'source':
      return typeof value === 'string' && POLICY_ID_PATTERN.test(value);
    case 'agent_kind':
      return among(AGENT_KINDS);
    case 'agent_category':
      return among(AGENT_CATEGORIES);
    case 'level':
      return among(RESULT_LEVELS);
    case 'agent_name_basis':
      return among(AGENT_NAME_BASES);
    case 'route':
      return text(value, ROUTE_MAX_LENGTH);
    case 'route_kind':
      return among(ROUTE_KINDS);
    case 'method':
      return among(HTTP_METHODS);
    case 'agent_named':
    case 'challenge_passed':
    case 'sensitive':
      return typeof value === 'boolean';
    default: {
      const never: never = field;
      return never;
    }
  }
}

function readCondition(
  raw: unknown,
  fields: readonly ConditionField[],
  at: string,
  options: PolicyOptions
): PolicyCondition {
  if (!isRecord(raw)) {
    throw new Refusal('policy.not_an_object', at);
  }
  const { field, op } = raw;
  if (typeof op !== 'string' || !(CONDITION_OPERATORS as readonly string[]).includes(op)) {
    throw new Refusal('policy.comparison', `${at}.op`);
  }
  if (op === 'equals') {
    only(raw, ['field', 'op', 'value'], at);
    need(raw, ['field', 'value'], at);
  } else {
    only(raw, ['field', 'op', 'values'], at);
    need(raw, ['field', 'values'], at);
  }
  const all = [...RESULT_FIELDS, ...ROUTE_FIELDS] as readonly string[];
  if (typeof field !== 'string' || !all.includes(field)) {
    throw new Refusal('policy.unknown_condition_field', `${at}.field`);
  }
  if (field === 'agent_category' && !options.allowCategoryConditions) {
    throw new Refusal('policy.unknown_condition_field', `${at}.field`);
  }
  if (!(fields as readonly string[]).includes(field)) {
    const isResult = (RESULT_FIELDS as readonly string[]).includes(field);
    throw new Refusal(
      isResult ? 'policy.result_field_in_where' : 'policy.route_field_in_rule',
      `${at}.field`
    );
  }
  const f = field as ConditionField;
  const values = op === 'equals' ? [raw.value] : raw.values;
  if (
    !Array.isArray(values) ||
    values.length === 0 ||
    values.length > CONDITION_MAX_VALUES ||
    new Set(values).size !== values.length
  ) {
    throw new Refusal('policy.bad_condition_value', at);
  }
  for (const value of values) {
    if (!valueFits(f, value)) {
      throw new Refusal('policy.bad_condition_value', at);
    }
    if (f === 'class' && !options.allowHumanConditions && HUMAN_CLASSES.includes(value as string)) {
      throw new Refusal('policy.human_condition', at);
    }
    // A level is a person's (plan 22 C7): named only where Human may be.
    if (f === 'level' && !options.allowHumanConditions) {
      throw new Refusal('policy.human_condition', at);
    }
  }
  return op === 'equals'
    ? { field: f, op: 'equals', value: raw.value as ConditionValue }
    : { field: f, op: 'in', values: values as ConditionValue[] };
}

function readConditions(
  raw: unknown,
  fields: readonly ConditionField[],
  at: string,
  options: PolicyOptions,
  min: number
): PolicyCondition[] {
  if (!Array.isArray(raw)) {
    throw new Refusal('policy.not_an_object', at);
  }
  if (raw.length < min || raw.length > POLICY_MAX_CONDITIONS) {
    throw new Refusal('policy.bad_count', at);
  }
  return raw.map((c, i) => readCondition(c, fields, `${at}[${i}]`, options));
}

/** An action as a policy names it, read from a body; refuses an unknown action or a review without its expiry and outcome. */
function readAction(raw: unknown, at: string): PolicyAction {
  if (!isRecord(raw)) {
    throw new Refusal('policy.not_an_object', at);
  }
  const { action } = raw;
  if (typeof action !== 'string' || !(ACTIONS as readonly string[]).includes(action)) {
    throw new Refusal('policy.unknown_action', `${at}.action`);
  }
  if (action === 'rate_limit') {
    only(raw, ['action', 'perMinute'], at);
    if (!isInteger(raw.perMinute, RATE_LIMIT_MIN_PER_MINUTE, RATE_LIMIT_MAX_PER_MINUTE)) {
      throw new Refusal('policy.bad_rate', `${at}.perMinute`);
    }
    return { action, perMinute: raw.perMinute };
  }
  if (action === 'review') {
    only(raw, ['action', 'expiresAfterMinutes', 'onExpiry'], at);
    const { expiresAfterMinutes, onExpiry } = raw;
    if (
      !isInteger(expiresAfterMinutes, REVIEW_EXPIRY_MIN_MINUTES, REVIEW_EXPIRY_MAX_MINUTES) ||
      typeof onExpiry !== 'string' ||
      !(REVIEW_EXPIRY_OUTCOMES as readonly string[]).includes(onExpiry)
    ) {
      throw new Refusal('policy.review_incomplete', at);
    }
    return { action, expiresAfterMinutes, onExpiry: onExpiry as ReviewExpiryOutcome };
  }
  only(raw, ['action'], at);
  return { action: action as Exclude<Action, 'rate_limit' | 'review'> };
}

function reading<T>(read: () => T): PolicyReading<T> {
  try {
    return { ok: true, value: read() };
  } catch (err) {
    if (err instanceof Refusal) {
      return { ok: false, error: err.code, at: err.at };
    }
    throw err;
  }
}

const DRAFT_FIELDS = ['name', 'state', 'where', 'rules', 'onUnassigned'] as const;

/**
 * A policy draft, read from a body. Refuses an unknown field anywhere, a
 * comparison other than equality or set membership, a number to compare, a
 * review without its expiry and outcome, and (unless the options allow it) a
 * condition on Human or Human + AI.
 */
export function readPolicyDraft(
  body: unknown,
  options: PolicyOptions = {}
): PolicyReading<PolicyDraft> {
  return reading(() => {
    // A body in the old spelling (onUnknown, class unknown) is read in the new (D392).
    body = upgradeLegacyPolicy(body);
    if (!isRecord(body)) {
      throw new Refusal('policy.not_an_object', 'policy');
    }
    only(body, [...DRAFT_FIELDS, 'readBorrowed'], 'policy');
    need(body, DRAFT_FIELDS, 'policy');
    // Optional (D317): absent is false, so every policy saved before it reads as it did.
    if (body.readBorrowed !== undefined && typeof body.readBorrowed !== 'boolean') {
      throw new Refusal('policy.bad_read_borrowed', 'policy.readBorrowed');
    }
    if (!text(body.name, POLICY_NAME_MAX_LENGTH)) {
      throw new Refusal('policy.bad_name', 'policy.name');
    }
    if (
      typeof body.state !== 'string' ||
      !(POLICY_STATES as readonly string[]).includes(body.state)
    ) {
      throw new Refusal('policy.bad_state', 'policy.state');
    }
    const where = readConditions(body.where, ROUTE_FIELDS, 'policy.where', options, 0);
    if (!Array.isArray(body.rules)) {
      throw new Refusal('policy.not_an_object', 'policy.rules');
    }
    if (body.rules.length > POLICY_MAX_RULES) {
      throw new Refusal('policy.bad_count', 'policy.rules');
    }
    const ids = new Set<string>();
    const rules = body.rules.map((raw, i): PolicyRule => {
      const at = `policy.rules[${i}]`;
      if (!isRecord(raw)) {
        throw new Refusal('policy.not_an_object', at);
      }
      only(raw, ['id', 'when', 'then'], at);
      need(raw, ['id', 'when', 'then'], at);
      if (typeof raw.id !== 'string' || !POLICY_ID_PATTERN.test(raw.id)) {
        throw new Refusal('policy.bad_condition_value', `${at}.id`);
      }
      if (ids.has(raw.id)) {
        throw new Refusal('policy.duplicate_rule', `${at}.id`);
      }
      ids.add(raw.id);
      const rule: PolicyRule = {
        id: raw.id,
        when: readConditions(raw.when, RESULT_FIELDS, `${at}.when`, options, 1),
        then: readAction(raw.then, `${at}.then`),
      };
      // An inferred Human + AI result is never the only trigger of a block
      // (D40, D132, S4), whatever the options.
      if (rule.then.action === 'block' && admitsInferredHumanAi(rule.when)) {
        throw new Refusal('policy.block_on_inferred_human_ai', `${at}.then`);
      }
      return rule;
    });
    return {
      name: body.name as string,
      state: body.state as PolicyState,
      where,
      rules,
      onUnassigned: readAction(body.onUnassigned, 'policy.onUnassigned'),
      ...(body.readBorrowed === true ? { readBorrowed: true } : {}),
    };
  });
}

/** What one field of a result can be, for asking whether a rule's conditions admit it. */
type Probe = Partial<Record<ResultField, ConditionValue | readonly ConditionValue[]>>;

/** True when a condition holds for some value the probe allows for its field (an absent field holds for none). */
function conditionAdmits(c: PolicyCondition, probe: Probe): boolean {
  const allowed = probe[c.field as ResultField];
  if (allowed === undefined) {
    return false;
  }
  const options = Array.isArray(allowed) ? allowed : [allowed];
  const wanted = c.op === 'equals' ? [c.value] : c.values;
  return options.some((v) => wanted.includes(v));
}

/** True when every condition of a rule can hold for one result the probe describes. */
function ruleAdmits(when: readonly PolicyCondition[], probe: Probe): boolean {
  return when.every((c) => conditionAdmits(c, probe));
}

/**
 * An inferred Human + AI result (D40): class `human_ai`, basis `inferred`, no
 * agent named and no Unassigned reason, with or without a passed challenge.
 */
const INFERRED_HUMAN_AI: Probe = {
  class: 'human_ai',
  // A borrowed Human + AI is no stronger than an inferred one (D317).
  basis: ['inferred', 'borrowed'],
  agent_named: false,
  challenge_passed: [true, false],
  // At any level (D356): Low and Medium are inferred from the product, not from what was done.
  level: RESULT_LEVELS,
};

/** True when a rule's conditions can all hold for an inferred Human + AI result. */
export function admitsInferredHumanAi(when: readonly PolicyCondition[]): boolean {
  return ruleAdmits(when, INFERRED_HUMAN_AI);
}

/** The actions stronger than adapt (S4): each warns on an Inferred result. */
export const ACTIONS_STRONGER_THAN_ADAPT: readonly Action[] = [
  'challenge',
  'review',
  'rate_limit',
  'block',
];

/**
 * The warnings the editor shows and the API holds until acknowledged (S4,
 * D65, D107):
 *
 *   - `inferred_strong_action`: an action stronger than adapt on a rule that
 *     can match an Inferred result;
 *   - `affects_people`: an action stronger than adapt on a rule that can
 *     match Human or Human + AI. The result is evidence; it is not to be the
 *     only basis of a decision with a legal or similar effect on a person
 *     (D107).
 */
export const POLICY_WARNINGS = [
  'inferred_strong_action',
  'affects_people',
  'borrowed_strong_action',
] as const;
export type PolicyWarningCode = (typeof POLICY_WARNINGS)[number];

export interface PolicyWarning {
  code: PolicyWarningCode;
  /** The rule's ID, or `onUnassigned`. */
  rule: string;
}

/** A warning as one string, the shape an acknowledgment names it by. */
export function warningKey(w: PolicyWarning): string {
  return `${w.code}:${w.rule}`;
}

// An Inferred result of any class that can be Inferred. It has no Unassigned
// reason (only Unknown does, and its basis is unknown); its agent's fields
// are left free. Crawler is not here: it is given only from a named entry,
// Verified or Declared, never Inferred (D242, plan 15 B1).
const ANY_INFERRED: Probe = {
  class: ['agent', 'human', 'human_ai'],
  basis: 'inferred',
  unassigned_reason: [],
  agent_named: [true, false],
  challenge_passed: [true, false],
};

// A borrowed result (D317): a definite class its session lent, of any agent.
const ANY_BORROWED: Probe = {
  class: ['agent', 'crawler', 'human', 'human_ai'],
  basis: 'borrowed',
  unassigned_reason: [],
  agent_named: [true, false],
  challenge_passed: [true, false],
};

// A result about a person: Human, or Human + AI on any basis.
const ANY_PERSON: Probe = {
  class: ['human', 'human_ai'],
  basis: ['verified', 'declared', 'inferred'],
  unassigned_reason: [],
  agent_named: [true, false],
  challenge_passed: [true, false],
};

/** Opens a probe to every value of the fields it leaves free, so a condition on them can hold. */
function open(probe: Probe, when: readonly PolicyCondition[]): Probe {
  const out: Probe = { ...probe };
  for (const c of when) {
    if (
      out[c.field as ResultField] === undefined &&
      (RESULT_FIELDS as readonly string[]).includes(c.field)
    ) {
      out[c.field as ResultField] = c.op === 'equals' ? [c.value] : c.values;
    }
  }
  return out;
}

/**
 * The warnings a policy carries, in its order. A rule's conditions on
 * fields a probe does not pin (an agent's list entry, its kind) are taken as
 * able to hold.
 */
export function policyWarnings(
  draft: Pick<PolicyDraft, 'rules' | 'onUnassigned' | 'readBorrowed'>
): PolicyWarning[] {
  const out: PolicyWarning[] = [];
  // The bases a person's result can reach this policy with.
  const personBases = draft.readBorrowed
    ? ['verified', 'declared', 'inferred', 'borrowed']
    : ['verified', 'declared', 'inferred'];
  for (const rule of draft.rules) {
    if (!ACTIONS_STRONGER_THAN_ADAPT.includes(rule.then.action)) {
      continue;
    }
    const inferred: Probe = { ...open(ANY_INFERRED, rule.when), basis: 'inferred' };
    if (ruleAdmits(rule.when, inferred)) {
      out.push({ code: 'inferred_strong_action', rule: rule.id });
    }
    const person: Probe = {
      ...open(ANY_PERSON, rule.when),
      class: ['human', 'human_ai'],
      basis: personBases,
    };
    if (ruleAdmits(rule.when, person)) {
      out.push({ code: 'affects_people', rule: rule.id });
    }
    // A borrowed class is not evidence about this interaction (D316, D317).
    const borrowed: Probe = { ...open(ANY_BORROWED, rule.when), basis: 'borrowed' };
    if (draft.readBorrowed && ruleAdmits(rule.when, borrowed)) {
      out.push({ code: 'borrowed_strong_action', rule: rule.id });
    }
  }
  return out;
}

/** True when a value is a valid policy draft under the options. */
export function isPolicyDraft(body: unknown, options: PolicyOptions = {}): body is PolicyDraft {
  return readPolicyDraft(body, options).ok;
}

function readFallback(raw: unknown): RouteFallback {
  const at = 'route.fallback';
  if (!isRecord(raw) || typeof raw.action !== 'string') {
    throw new Refusal('route.bad_fallback', at);
  }
  switch (raw.action) {
    case 'challenge':
      only(raw, ['action'], at);
      return { action: 'challenge' };
    case 'rate_limit':
      only(raw, ['action', 'perMinute'], at);
      if (!isInteger(raw.perMinute, RATE_LIMIT_MIN_PER_MINUTE, RATE_LIMIT_MAX_PER_MINUTE)) {
        throw new Refusal('policy.bad_rate', `${at}.perMinute`);
      }
      return { action: 'rate_limit', perMinute: raw.perMinute };
    case 'unavailable':
      only(raw, ['action', 'retryAfterSeconds'], at);
      if (!isInteger(raw.retryAfterSeconds, RETRY_AFTER_MIN_SECONDS, RETRY_AFTER_MAX_SECONDS)) {
        throw new Refusal('route.bad_fallback', `${at}.retryAfterSeconds`);
      }
      return { action: 'unavailable', retryAfterSeconds: raw.retryAfterSeconds };
    default:
      throw new Refusal('route.bad_fallback', `${at}.action`);
  }
}

const ROUTE_SETTINGS_FIELDS = [
  'route',
  'source',
  'sensitive',
  'enforce',
  'timeoutMs',
  'onFailure',
  'fallback',
] as const;

/**
 * A route's settings, read from a body. The timeout is never above 2,000 ms
 * (D64); a fail-closed route names its fallback, a fail-open route names none.
 */
export function readRouteSettings(body: unknown): PolicyReading<RouteSettings> {
  return reading(() => {
    if (!isRecord(body)) {
      throw new Refusal('policy.not_an_object', 'route');
    }
    only(body, ROUTE_SETTINGS_FIELDS, 'route');
    need(body, ROUTE_SETTINGS_FIELDS, 'route');
    if (!text(body.route, ROUTE_MAX_LENGTH)) {
      throw new Refusal('route.bad_route', 'route.route');
    }
    if (
      body.source !== null &&
      !(typeof body.source === 'string' && POLICY_ID_PATTERN.test(body.source))
    ) {
      throw new Refusal('policy.bad_condition_value', 'route.source');
    }
    if (typeof body.sensitive !== 'boolean' || typeof body.enforce !== 'boolean') {
      throw new Refusal('policy.bad_condition_value', 'route');
    }
    if (!isInteger(body.timeoutMs, ROUTE_TIMEOUT_MIN_MS, ROUTE_TIMEOUT_MAX_MS)) {
      throw new Refusal('route.bad_timeout', 'route.timeoutMs');
    }
    const onFailure = body.onFailure;
    if (
      typeof onFailure !== 'string' ||
      !(ROUTE_FAILURE_MODES as readonly string[]).includes(onFailure)
    ) {
      throw new Refusal('route.bad_fallback', 'route.onFailure');
    }
    let fallback: RouteFallback | null = null;
    if (onFailure === 'fallback') {
      fallback = readFallback(body.fallback);
    } else if (body.fallback !== null) {
      throw new Refusal('route.bad_fallback', 'route.fallback');
    }
    return {
      route: body.route as string,
      source: body.source as string | null,
      sensitive: body.sensitive,
      enforce: body.enforce,
      timeoutMs: body.timeoutMs,
      onFailure: onFailure as RouteFailureMode,
      fallback,
    };
  });
}

/** A route's settings before the customer changes them: observed, fail-open, 200 ms. */
export function defaultRouteSettings(route: string, source: string | null = null): RouteSettings {
  return {
    route,
    source,
    sensitive: false,
    enforce: false,
    timeoutMs: ROUTE_TIMEOUT_DEFAULT_MS,
    onFailure: 'proceed',
    fallback: null,
  };
}

/**
 * The switches' guard (plan 26 2.6; D351, D355): which policies stand in
 * the way of leaving crawlers, or one entry, untracked. The API reads both
 * ways, under one lock per app. A retired policy never counts; every other
 * state does, which is the caller's to filter.
 */

/** The values a condition names. */
function conditionValues(c: PolicyCondition): ConditionValue[] {
  return c.op === 'equals' ? [c.value] : c.values;
}

/**
 * True when a rule names crawlers (D355, Q1 (a)): it can match nothing but a
 * crawler. Its class condition is Crawler alone, or it names a crawler kind,
 * or an agent list entry whose kind is a crawler's. A rule for Agent and
 * Crawler together is an automation rule and names none.
 */
export function ruleNamesCrawlers(
  when: readonly PolicyCondition[],
  kindOfEntry: (id: string) => AgentKind | null | undefined
): boolean {
  return when.some((c) => {
    const values = conditionValues(c);
    switch (c.field) {
      case 'class':
        return values.length > 0 && values.every((v) => v === 'crawler');
      case 'agent_kind':
        return values.some((v) => isCrawlerKind(v));
      case 'agent':
        return values.some((v) => typeof v === 'string' && isCrawlerKind(kindOfEntry(v)));
      default:
        return false;
    }
  });
}

/** True when one of a policy's rules names crawlers. */
export function policyNamesCrawlers(
  policy: Pick<PolicyDraft, 'rules'>,
  kindOfEntry: (id: string) => AgentKind | null | undefined
): boolean {
  return policy.rules.some((r) => ruleNamesCrawlers(r.when, kindOfEntry));
}

/** What the guard needs of one agent list entry. */
export interface GuardEntry {
  id: string;
  kind: AgentKind | null;
  category: AgentCategory | null;
}

/**
 * True when a rule names an entry (D355, Q2 (a)): a condition on the entry
 * itself, on its kind or on its category. A rule on the class alone names
 * none.
 */
export function ruleNamesEntry(when: readonly PolicyCondition[], entry: GuardEntry): boolean {
  return when.some((c) => {
    const values = conditionValues(c);
    switch (c.field) {
      case 'agent':
        return values.includes(entry.id);
      case 'agent_kind':
        return entry.kind !== null && values.includes(entry.kind);
      case 'agent_category':
        return entry.category !== null && values.includes(entry.category);
      default:
        return false;
    }
  });
}

/** True when one of a policy's rules names the entry. */
export function policyNamesEntry(policy: Pick<PolicyDraft, 'rules'>, entry: GuardEntry): boolean {
  return policy.rules.some((r) => ruleNamesEntry(r.when, entry));
}
