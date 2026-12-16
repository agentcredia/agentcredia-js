// Copied from AgentCredia's contract (packages/contract/src/policy-match.ts) at release.
// Change it there, not here.

/**
 * The policy match (plan 07 C4; D61, S1). One module, run by the server SDK
 * on a result it holds and by our side on every recorded event, for the
 * dashboard, preview and backtest, so the two can never disagree.
 *
 * It is a match, not a classification: it reads a result the engine already
 * made (D36) and the route, and returns the action a policy names. Every
 * condition is equality or set membership on one field (S1); a field the
 * result or the route does not have holds for no value.
 *
 * How a policy decides one interaction (B1):
 *
 *   1. it applies only where every `where` condition holds on the route;
 *   2. the first rule whose conditions all hold returns its action;
 *   3. else an Unassigned result gets `onUnassigned`;
 *   4. else allow.
 *
 * A withheld name (D37) names no entry: `agent` holds for no value on it and
 * `agent_named` is false, whether the result kept the entry (a stored result)
 * or not (a token), so the two sides agree.
 *
 * It reads the result whatever the bill says: unverified automation past the
 * plan's cap is unbilled, not unclassified (D115; plan 06's review, point 3).
 */

import type { AgentCategory, AgentKind, AgentNameBasis } from './agent.js';
import { HTTP_METHODS } from './policy.js';
import type {
  ConditionField,
  ConditionValue,
  HttpMethod,
  PolicyAction,
  PolicyCondition,
  ConditionBasis,
  PolicyDraft,
  RouteKind,
} from './policy.js';
import type { DecisionBorrowed, DecisionResult } from './decision.js';
import { isDefiniteClass, type DefiniteClass } from './session-view.js';
import {
  ACTOR_CLASSES,
  EVIDENCE_BASES,
  isAutomated,
  isLeveledClass,
  isResultLevel,
} from './result.js';
import type { ActorClass, EvidenceBasis, ResultLevel, UnassignedReason } from './result.js';
import type { TokenBorrowed, TokenResult } from './token.js';

/** The fields of a result a policy reads. */
export interface MatchResult {
  class: ActorClass;
  /** A result's basis, or `borrowed` for a class its session lent (D317). */
  basis: ConditionBasis;
  unassignedReason?: UnassignedReason | null;
  /** The agent list entry, or null for unnamed automation and for a result with no agent. */
  agentEntryId?: string | null;
  agentKind?: AgentKind | null;
  /** What the named entry is for (plan 17 S5); never present for a withheld name. */
  agentCategory?: AgentCategory | null;
  agentNameBasis?: AgentNameBasis | null;
  /** A step-up reported passed in this session (D135); false when none was. */
  challengePassed: boolean;
  /**
   * A Human or Human + AI result's level (plan 22 C7); null or absent where
   * it has none, which the match reads as `high`.
   */
  level?: ResultLevel | null;
  /**
   * The level was given on context alone, with no input observed (plan 22
   * D2; D357's Q8): a policy that reads a borrowed class reads it for such a
   * result as for an Unassigned result.
   */
  contextAlone?: boolean;
}

/** The fields of the route a policy reads. */
export interface MatchRoute {
  /** The method and path as the router names them, or an MCP tool or resource name (S10). */
  route: string;
  routeKind: RouteKind;
  method: HttpMethod | null;
  source: string | null;
  sensitive: boolean;
}

/**
 * A class an Unassigned result's session lent it (D316, D317): the definite
 * class of an earlier result of the same client, with that result's agent,
 * and the interaction it came from. Never a basis of its own: a policy that
 * reads it sees basis `borrowed`.
 */
export interface BorrowedMatch {
  class: DefiniteClass;
  agentEntryId: string | null;
  agentKind: AgentKind | null;
  agentCategory: AgentCategory | null;
  agentNameBasis: AgentNameBasis | null;
  /** The interaction the class came from. */
  sourceId: string;
  /** The level of the lending result, on Human and Human + AI (plan 22 C7, C8). */
  level?: ResultLevel | null;
}

/** Which result a policy read: its own, or the class its session lent (D317). */
export type PolicyRead = 'own' | 'borrowed';

/**
 * The result one policy reads (D317): the borrowed class, with basis
 * `borrowed`, where the policy asks for it, the own result is Unassigned, its
 * evidence did not conflict, and a class was lent; else the own result. A
 * step-up passed in the session stays the own result's (D135).
 */
export function readingFor(
  policy: Pick<PolicyDraft, 'readBorrowed'>,
  own: MatchResult,
  borrowed: BorrowedMatch | null | undefined
): { result: MatchResult; read: PolicyRead } {
  // An Unassigned result whose evidence did not conflict, or a person given on context alone (D357's Q8).
  const borrows =
    (own.class === 'unassigned' && own.unassignedReason !== 'conflict') ||
    (own.contextAlone === true && isLeveledClass(own.class));
  if (policy.readBorrowed !== true || !borrowed || !borrows) {
    return { result: own, read: 'own' };
  }
  return {
    result: {
      class: borrowed.class,
      basis: 'borrowed',
      unassignedReason: null,
      agentEntryId: borrowed.agentNameBasis === 'withheld' ? null : borrowed.agentEntryId,
      agentKind: borrowed.agentKind,
      agentCategory: borrowed.agentNameBasis === 'withheld' ? null : borrowed.agentCategory,
      agentNameBasis: borrowed.agentNameBasis,
      challengePassed: own.challengePassed,
      ...(borrowed.level ? { level: borrowed.level } : {}),
    },
    read: 'borrowed',
  };
}

export type PolicyMatch =
  | { applies: false }
  | {
      applies: true;
      /** What decided: a rule, the policy's `onUnassigned`, or nothing (allow). */
      by: 'rule' | 'on_unassigned' | 'default';
      ruleId: string | null;
      action: PolicyAction;
    };

const ALLOW: PolicyAction = { action: 'allow' };

/** True when a value is neither null nor absent. */
const present = (v: unknown): boolean => v !== null && v !== undefined;

function hasAgent(r: MatchResult): boolean {
  return (
    r.class !== 'unassigned' &&
    (present(r.agentEntryId) || present(r.agentKind) || present(r.agentNameBasis))
  );
}

/** The value a field has on this result and route; undefined when it has none. */
function valueOf(
  field: ConditionField,
  r: MatchResult,
  route: MatchRoute
): ConditionValue | undefined {
  switch (field) {
    case 'class':
      return r.class;
    case 'basis':
      return r.basis;
    case 'unassigned_reason':
      return r.unassignedReason ?? undefined;
    case 'agent':
      // A withheld name names no entry (D37): a refuted claim is not the agent.
      return r.agentNameBasis === 'withheld' ? undefined : (r.agentEntryId ?? undefined);
    case 'agent_kind':
      return r.agentKind ?? undefined;
    case 'agent_category':
      // A withheld name names no entry (D37), so it has no entry's category.
      return r.agentNameBasis === 'withheld' ? undefined : (r.agentCategory ?? undefined);
    case 'agent_name_basis':
      return r.agentNameBasis ?? undefined;
    case 'agent_named':
      return isAutomated(r.class) || hasAgent(r)
        ? present(r.agentEntryId) && r.agentNameBasis !== 'withheld'
        : undefined;
    case 'challenge_passed':
      return r.challengePassed;
    case 'level':
      // Only a person's result has a level; one with none reads as High (plan 22 C7).
      return isLeveledClass(r.class) ? (r.level ?? 'high') : undefined;
    case 'route':
      return route.route;
    case 'route_kind':
      return route.routeKind;
    case 'method':
      return route.method ?? undefined;
    case 'source':
      return route.source ?? undefined;
    case 'sensitive':
      return route.sensitive;
    default: {
      const never: never = field;
      return never;
    }
  }
}

function holds(c: PolicyCondition, r: MatchResult, route: MatchRoute): boolean {
  const v = valueOf(c.field, r, route);
  if (v === undefined) {
    return false;
  }
  return c.op === 'equals' ? c.value === v : c.values.includes(v);
}

/** The match of one policy on one result and route. Pure: no clock, no network. */
export function matchPolicy(
  policy: Pick<PolicyDraft, 'where' | 'rules' | 'onUnassigned'>,
  result: MatchResult,
  route: MatchRoute
): PolicyMatch {
  if (!policy.where.every((c) => holds(c, result, route))) {
    return { applies: false };
  }
  for (const rule of policy.rules) {
    if (rule.when.every((c) => holds(c, result, route))) {
      return { applies: true, by: 'rule', ruleId: rule.id, action: rule.then };
    }
  }
  if (result.class === 'unassigned') {
    return { applies: true, by: 'on_unassigned', ruleId: null, action: policy.onUnassigned };
  }
  return { applies: true, by: 'default', ruleId: null, action: ALLOW };
}

/**
 * A recorded event's route as a policy reads it (C4): the method and the
 * path (`GET /pricing`), its kind, and its method. A tag's page view is a
 * `GET` page; a server's request is a page when it is a `GET` or `HEAD`
 * that accepts HTML, as the server SDK reports page requests (D116), and an
 * endpoint otherwise. An MCP call is an endpoint named by its route.
 *
 * Until the server SDK reports the router's own name for a route (S10, the
 * SDK's rows), a recorded route with parameters is its path as received.
 */
export function routeOfEvent(event: {
  kind: string;
  route: string;
  method?: string | null;
  accept?: string | null;
}): Pick<MatchRoute, 'route' | 'routeKind' | 'method'> {
  if (event.kind === 'page_view') {
    return { route: `GET ${event.route}`, routeKind: 'page', method: 'GET' };
  }
  const upper = typeof event.method === 'string' ? event.method.toUpperCase() : null;
  const method =
    upper && (HTTP_METHODS as readonly string[]).includes(upper) ? (upper as HttpMethod) : null;
  const page =
    (method === 'GET' || method === 'HEAD') &&
    typeof event.accept === 'string' &&
    event.accept.toLowerCase().includes('text/html');
  return {
    route: method ? `${method} ${event.route}` : event.route,
    routeKind: page ? 'page' : 'endpoint',
    method,
  };
}

/**
 * The result a decision answer carries, as the match reads it (plan 07 E4):
 * what the SDK holds for the visitor after `/v1/decision` decided, so its
 * next request on an enforcing route is decided from memory. A withheld
 * name names no entry (D37). Null for a class or basis this reader does
 * not know (D68): an open value is never guessed into a known one.
 */
export function matchResultOfDecision(r: DecisionResult): MatchResult | null {
  if (
    !(ACTOR_CLASSES as readonly string[]).includes(r.class) ||
    !(EVIDENCE_BASES as readonly string[]).includes(r.basis) ||
    // A level this reader does not know is never guessed into one it does (D68; plan 22 C8).
    !levelReadable(r.level)
  ) {
    return null;
  }
  const agent = r.agent;
  return {
    class: r.class as ActorClass,
    basis: r.basis as EvidenceBasis,
    unassignedReason: (r.unassignedReason ?? null) as UnassignedReason | null,
    agentEntryId: agent?.nameBasis === 'withheld' ? null : (agent?.entryId ?? null),
    agentKind: (agent?.kind ?? null) as AgentKind | null,
    agentCategory:
      agent?.nameBasis === 'withheld' ? null : ((agent?.category ?? null) as AgentCategory | null),
    agentNameBasis: (agent?.nameBasis ?? null) as AgentNameBasis | null,
    challengePassed: r.challengePassed,
    ...levelOf(r.class, r.level),
    ...contextOf(r.class, r.level, r.contextAlone),
  };
}

/** Given on context alone, held only beside a level a person's result carries. */
const contextOf = (
  actorClass: string,
  level: string | null | undefined,
  contextAlone: boolean | undefined
): { contextAlone?: true } =>
  contextAlone === true && isLeveledClass(actorClass) && isResultLevel(level)
    ? { contextAlone: true }
    : {};

/** True for no level, or one of `RESULT_LEVELS`. */
const levelReadable = (level: string | null | undefined): boolean =>
  level === null || level === undefined || isResultLevel(level);

/** A level as the match holds it: only on Human and Human + AI, and only a known one. */
const levelOf = (actorClass: string, level: string | null | undefined): { level?: ResultLevel } =>
  isLeveledClass(actorClass) && isResultLevel(level) ? { level } : {};

/**
 * The result a verified token carries, as the match reads it (plan 07 E2;
 * D62). A token from the browser tag's cookie is one of the two results the
 * SDK holds; `challengePassed` comes from the session's step-up report (E7).
 */
export function matchResultOfToken(t: TokenResult, challengePassed = false): MatchResult {
  return {
    class: t.class,
    basis: t.basis,
    unassignedReason: t.unassigned ?? null,
    agentEntryId: t.agent ?? null,
    agentKind: t.kind ?? null,
    agentCategory: t.category ?? null,
    agentNameBasis: t.name ?? null,
    // The token says a step-up passed in this session, or the SDK's own store does.
    challengePassed: challengePassed || t.challengePassed === true,
    ...levelOf(t.class, t.level),
    ...contextOf(t.class, t.level, t.contextAlone),
  };
}

/**
 * The borrowed class a decision answer carries (D317), as the match reads
 * it. Null when it carries none, or one this reader cannot read: the SDK
 * then decides on the own result, as one that does not know it does.
 */
export function borrowedOfDecision(b: DecisionBorrowed | null | undefined): BorrowedMatch | null {
  if (
    !b ||
    !isDefiniteClass(b.class) ||
    typeof b.sourceId !== 'string' ||
    b.sourceId === '' ||
    !levelReadable(b.level)
  ) {
    return null;
  }
  const agent = b.agent;
  return {
    class: b.class,
    agentEntryId: agent?.entryId ?? null,
    agentKind: (agent?.kind ?? null) as AgentKind | null,
    agentCategory: (agent?.category ?? null) as AgentCategory | null,
    agentNameBasis: (agent?.nameBasis ?? null) as AgentNameBasis | null,
    sourceId: b.sourceId,
    ...levelOf(b.class, b.level),
  };
}

/** The borrowed class a verified token carries (D317), as the match reads it; null when none. */
export function borrowedOfToken(b: TokenBorrowed | undefined): BorrowedMatch | null {
  if (!b) {
    return null;
  }
  return {
    class: b.class,
    agentEntryId: b.agent ?? null,
    agentKind: b.kind ?? null,
    agentCategory: b.category ?? null,
    agentNameBasis: b.name ?? null,
    sourceId: b.source,
    ...levelOf(b.class, b.level),
  };
}
