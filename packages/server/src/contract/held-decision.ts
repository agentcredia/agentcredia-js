// Copied from AgentCredia's contract (packages/contract/src/held-decision.ts) at release.
// Change it there, not here.

/**
 * An action the SDK took from a held result (plan 10 C8; D398 point 13,
 * the threat model's finding 21; it copies D193's path for a failure).
 *
 * On a route set to enforce, with a result held for the visitor (the tag's
 * token for this visit, or a decision answer's result held in the store),
 * the SDK decides from the policy copy in memory and asks nobody (D61,
 * D62). Such an action reached no decision service, so it left no decision
 * record with us: a stolen token reached an enforcement decision with no
 * trace on our side.
 *
 * The SDK now puts what it did on the request's own event, under
 * `facts.heldDecision`: an ID it makes, the route, the result it held
 * (its class, basis and agent, as the token or the earlier answer gave
 * them), the policy that decided (or none: allow), and the action. The
 * ingest service writes one decision record from it, with the status
 * `held`: a decision a policy made, from memory, told apart from one the
 * service made (`decided`), from a failure (`no_decision`) and from a
 * preview's would-have. It changes no class, count, bill or cap: the
 * interaction is classified from its evidence as any event is.
 *
 * Only a server's send with its secret key is read for it; a browser's
 * never is.
 */

import { AGENT_NAME_BASES, type AgentNameBasis } from './agent.js';
import {
  POLICY_ID_PATTERN,
  RATE_LIMIT_MAX_PER_MINUTE,
  RATE_LIMIT_MIN_PER_MINUTE,
  ROUTE_KINDS,
  ROUTE_MAX_LENGTH,
  type PolicyAction,
  type RouteKind,
} from './policy.js';
import type { MatchResult, PolicyRead } from './policy-match.js';
import type { PolicyDecision } from './policy-order.js';
import {
  ACTOR_CLASSES,
  EVIDENCE_BASES,
  UNASSIGNED_REASONS,
  type ActorClass,
  type EvidenceBasis,
  type UnassignedReason,
} from './result.js';

/** The facts key the held action travels under on the request's event. */
export const HELD_DECISION_FACTS_KEY = 'heldDecision';

/** The decision record's status for an action the SDK took from a held result. */
export const HELD_DECISION_STATUS = 'held';

/** The ID the SDK makes for the record: `hld_` and 32 lower-case hex digits. */
export const HELD_DECISION_ID_PATTERN = /^hld_[0-9a-f]{32}$/;

/** The longest agent list entry ID and rule ID the fact carries. */
export const HELD_DECISION_TEXT_MAX = 100;

/**
 * The actions a held decision can take: a policy's, less a review, which
 * only the decision service opens (D66), so the SDK asks it instead.
 */
export const HELD_DECISION_ACTIONS = [
  'allow',
  'adapt',
  'challenge',
  'rate_limit',
  'block',
] as const;

export type HeldDecisionAction =
  | { action: 'allow' | 'adapt' | 'challenge' | 'block' }
  | { action: 'rate_limit'; perMinute: number };

/** The result the SDK held, as far as the record says it. */
export interface HeldDecisionResult {
  class: ActorClass;
  basis: EvidenceBasis;
  /** Present exactly when the class is Unassigned. */
  unassignedReason: UnassignedReason | null;
  agentEntryId: string | null;
  agentNameBasis: AgentNameBasis | null;
}

export interface HeldDecisionFacts {
  id: string;
  /** The route as the router names it, and its kind. */
  route: string;
  routeKind: RouteKind;
  result: HeldDecisionResult;
  /** The enforcing policy and rule that decided; null when none did (allow). */
  policy: { id: string; version: number; ruleId: string | null; read: PolicyRead } | null;
  action: HeldDecisionAction;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const among = <T extends string>(list: readonly T[], v: unknown): v is T =>
  typeof v === 'string' && (list as readonly string[]).includes(v);

const shortText = (v: unknown): v is string =>
  typeof v === 'string' && v.length > 0 && v.length <= HELD_DECISION_TEXT_MAX;

const onlyKeys = (v: Record<string, unknown>, keys: readonly string[]): boolean =>
  Object.keys(v).every((k) => keys.includes(k));

function readAction(v: unknown): HeldDecisionAction | null {
  if (!isRecord(v) || !among(HELD_DECISION_ACTIONS, v.action)) {
    return null;
  }
  if (v.action === 'rate_limit') {
    const n = v.perMinute;
    return typeof n === 'number' &&
      Number.isInteger(n) &&
      n >= RATE_LIMIT_MIN_PER_MINUTE &&
      n <= RATE_LIMIT_MAX_PER_MINUTE &&
      Object.keys(v).length === 2
      ? { action: 'rate_limit', perMinute: n }
      : null;
  }
  return Object.keys(v).length === 1 ? { action: v.action } : null;
}

function readResult(v: unknown): HeldDecisionResult | null {
  if (
    !isRecord(v) ||
    !onlyKeys(v, ['class', 'basis', 'unassignedReason', 'agentEntryId', 'agentNameBasis'])
  ) {
    return null;
  }
  const reason = v.unassignedReason ?? null;
  const entry = v.agentEntryId ?? null;
  const nameBasis = v.agentNameBasis ?? null;
  if (
    !among(ACTOR_CLASSES, v.class) ||
    !among(EVIDENCE_BASES, v.basis) ||
    !(reason === null || among(UNASSIGNED_REASONS, reason)) ||
    (v.class === 'unassigned') !== (reason !== null) ||
    !(entry === null || shortText(entry)) ||
    !(nameBasis === null || among(AGENT_NAME_BASES, nameBasis))
  ) {
    return null;
  }
  return {
    class: v.class,
    basis: v.basis,
    unassignedReason: reason,
    agentEntryId: entry,
    agentNameBasis: nameBasis,
  };
}

function readPolicy(v: unknown): HeldDecisionFacts['policy'] | undefined {
  if (v === null) {
    return null;
  }
  if (!isRecord(v) || !onlyKeys(v, ['id', 'version', 'ruleId', 'read'])) {
    return undefined;
  }
  const ruleId = v.ruleId ?? null;
  if (
    typeof v.id !== 'string' ||
    !POLICY_ID_PATTERN.test(v.id) ||
    typeof v.version !== 'number' ||
    !Number.isInteger(v.version) ||
    v.version < 1 ||
    !(ruleId === null || shortText(ruleId)) ||
    (v.read !== 'own' && v.read !== 'borrowed')
  ) {
    return undefined;
  }
  return { id: v.id, version: v.version, ruleId, read: v.read };
}

/**
 * The held action an event's facts carry, or null when they carry none or
 * any part of it is not one. Read whole: an unknown field refuses it.
 */
export function readHeldDecisionFacts(facts: unknown): HeldDecisionFacts | null {
  if (!isRecord(facts)) {
    return null;
  }
  const v = facts[HELD_DECISION_FACTS_KEY];
  if (!isRecord(v) || !onlyKeys(v, ['id', 'route', 'routeKind', 'result', 'policy', 'action'])) {
    return null;
  }
  const { id, route, routeKind } = v;
  if (
    typeof id !== 'string' ||
    !HELD_DECISION_ID_PATTERN.test(id) ||
    typeof route !== 'string' ||
    route.length === 0 ||
    route.length > ROUTE_MAX_LENGTH ||
    !among(ROUTE_KINDS, routeKind)
  ) {
    return null;
  }
  const result = readResult(v.result);
  const policy = readPolicy(v.policy ?? null);
  const action = readAction(v.action);
  if (!result || policy === undefined || !action) {
    return null;
  }
  // No policy decided: the request was allowed.
  if (policy === null && action.action !== 'allow') {
    return null;
  }
  return { id, route, routeKind, result, policy, action };
}

/**
 * What the SDK puts on the event for an action it took from a held result,
 * or null when there is nothing to record: a review (the service opens
 * those) or a held result the record cannot say. Pure; both SDKs are held
 * to it by `fixtures/held-decisions.json`.
 */
export function heldDecisionFactsOf(args: {
  id: string;
  route: string;
  routeKind: RouteKind;
  result: MatchResult;
  decision: Pick<PolicyDecision, 'policyId' | 'policyVersion' | 'ruleId' | 'read' | 'action'>;
}): HeldDecisionFacts | null {
  const { result, decision } = args;
  const action = actionOf(decision.action);
  if (!action) {
    return null;
  }
  const facts = {
    id: args.id,
    route: args.route,
    routeKind: args.routeKind,
    result: {
      class: result.class,
      basis: result.basis,
      unassignedReason: result.class === 'unassigned' ? (result.unassignedReason ?? null) : null,
      agentEntryId: result.agentEntryId ?? null,
      agentNameBasis: result.agentNameBasis ?? null,
    },
    policy: decision.policyId
      ? {
          id: decision.policyId,
          version: decision.policyVersion ?? 1,
          ruleId: decision.ruleId ?? null,
          read: decision.read ?? 'own',
        }
      : null,
    action,
  };
  // Held to the same reading the ingest service gives it.
  return readHeldDecisionFacts({ [HELD_DECISION_FACTS_KEY]: facts });
}

function actionOf(a: PolicyAction): HeldDecisionAction | null {
  switch (a.action) {
    case 'review':
      return null;
    case 'rate_limit':
      return { action: 'rate_limit', perMinute: a.perMinute };
    default:
      return { action: a.action };
  }
}
