// Copied from AgentCredia's contract (packages/contract/src/no-decision.ts) at release.
// Change it there, not here.

/**
 * A request whose decision could not be had (plan 07 I2; D64, D129, D193).
 *
 * On a route set to enforce, the SDK asks `/v1/decision` within the route's
 * own time. When no answer comes in time, the service is unavailable,
 * refuses, or answers something the SDK cannot read, the route's failure
 * setting applies: it proceeds, or it returns its named fallback (D64).
 * The decision's result is then Unassigned, `could_not_assess`: that is what
 * the SDK hands the app at that moment. The interaction's class still comes
 * from its evidence, as for any event, so our downtime never changes a
 * customer's count, bill or traffic figures (D193).
 *
 * The SDK records the failure on the request's own event, under
 * `facts.noDecision`, because the decision reports go to the service that
 * is down. The ingest service writes one decision record from it, with the
 * status `no_decision`: a failure is a status, never a class, as `paused`
 * is (D129). Only a server's send with its secret key is read for it; a
 * browser's never is.
 */

import { DECISION_STATUSES } from './decision.js';
import { HELD_DECISION_STATUS } from './held-decision.js';
import {
  RATE_LIMIT_MAX_PER_MINUTE,
  RATE_LIMIT_MIN_PER_MINUTE,
  RETRY_AFTER_MAX_SECONDS,
  RETRY_AFTER_MIN_SECONDS,
  ROUTE_FAILURE_MODES,
  ROUTE_KINDS,
  ROUTE_MAX_LENGTH,
  type RouteFailureMode,
  type RouteKind,
} from './policy.js';

/** The facts key the failure travels under on the request's event. */
export const NO_DECISION_FACTS_KEY = 'noDecision';

/** The decision record's status for a request whose decision could not be had. */
export const NO_DECISION_STATUS = 'no_decision';

/**
 * Every status a decision record has: the service's answers, ours for a
 * failure, and an action the SDK took from a held result (plan 10 C8).
 */
export const DECISION_RECORD_STATUSES = [
  ...DECISION_STATUSES,
  NO_DECISION_STATUS,
  HELD_DECISION_STATUS,
] as const;
export type DecisionRecordStatus = (typeof DECISION_RECORD_STATUSES)[number];

/** Why no decision was had: the SDK's own reading (a closed list). */
export const NO_DECISION_REASONS = ['timeout', 'unavailable', 'refused', 'unreadable'] as const;
export type NoDecisionReason = (typeof NO_DECISION_REASONS)[number];

/** The ID the SDK makes for the record: `nod_` and 32 lower-case hex digits. */
export const NO_DECISION_ID_PATTERN = /^nod_[0-9a-f]{32}$/;

/** What the route did: proceeded (`allow`), or returned its named fallback. */
export type NoDecisionAction =
  | { action: 'allow' }
  | { action: 'challenge' }
  | { action: 'rate_limit'; perMinute: number }
  | { action: 'unavailable'; retryAfterSeconds: number };

export interface NoDecisionFacts {
  id: string;
  reason: NoDecisionReason;
  /** The route's failure setting (D64). */
  onFailure: RouteFailureMode;
  /** The route as the router names it, and its kind. */
  route: string;
  routeKind: RouteKind;
  action: NoDecisionAction;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isInteger = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

function readAction(v: unknown, onFailure: RouteFailureMode): NoDecisionAction | null {
  if (!isRecord(v)) {
    return null;
  }
  // Proceeding is allow; a fallback is one of the route's three (D64).
  if (onFailure === 'proceed') {
    return v.action === 'allow' && Object.keys(v).length === 1 ? { action: 'allow' } : null;
  }
  switch (v.action) {
    case 'challenge':
      return Object.keys(v).length === 1 ? { action: 'challenge' } : null;
    case 'rate_limit':
      return isInteger(v.perMinute, RATE_LIMIT_MIN_PER_MINUTE, RATE_LIMIT_MAX_PER_MINUTE) &&
        Object.keys(v).length === 2
        ? { action: 'rate_limit', perMinute: v.perMinute }
        : null;
    case 'unavailable':
      return isInteger(v.retryAfterSeconds, RETRY_AFTER_MIN_SECONDS, RETRY_AFTER_MAX_SECONDS) &&
        Object.keys(v).length === 2
        ? { action: 'unavailable', retryAfterSeconds: v.retryAfterSeconds }
        : null;
    default:
      return null;
  }
}

/**
 * The failure an event's facts carry, or null when they carry none or any
 * part of it is not one. Read whole: an unknown field refuses it.
 */
export function readNoDecisionFacts(facts: unknown): NoDecisionFacts | null {
  if (!isRecord(facts)) {
    return null;
  }
  const v = facts[NO_DECISION_FACTS_KEY];
  if (!isRecord(v)) {
    return null;
  }
  const known = ['id', 'reason', 'onFailure', 'route', 'routeKind', 'action'];
  if (Object.keys(v).some((k) => !known.includes(k))) {
    return null;
  }
  const { id, reason, onFailure, route, routeKind } = v;
  if (
    typeof id !== 'string' ||
    !NO_DECISION_ID_PATTERN.test(id) ||
    !(NO_DECISION_REASONS as readonly unknown[]).includes(reason) ||
    !(ROUTE_FAILURE_MODES as readonly unknown[]).includes(onFailure) ||
    typeof route !== 'string' ||
    route.length === 0 ||
    route.length > ROUTE_MAX_LENGTH ||
    !(ROUTE_KINDS as readonly unknown[]).includes(routeKind)
  ) {
    return null;
  }
  const action = readAction(v.action, onFailure as RouteFailureMode);
  if (!action) {
    return null;
  }
  return {
    id,
    reason: reason as NoDecisionReason,
    onFailure: onFailure as RouteFailureMode,
    route,
    routeKind: routeKind as RouteKind,
    action,
  };
}
