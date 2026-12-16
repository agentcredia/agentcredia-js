/**
 * The call in the request path (plan 07 E4; D64, D69, D129, D133, D185,
 * D186, S5): what the customer's server does on a route, before its
 * handler runs.
 *
 *   1. A route that does not enforce is never in the way: no call, no wait.
 *      Nor is one while the SDK applies no policy (a paused plan, D129, or
 *      enforcement stopped, plan 07 D4), nor while the plan's hold is on
 *      (plan 06 E4): the request proceeds as allow, and a fail-closed route
 *      does not fall back.
 *   2. With a result held for this visitor (the tag's token, or one held in
 *      the store, E2, E6, E7), the copy's policies decide from memory, in
 *      the app's order (D185). A review is opened only by the decision
 *      service (D66), so a review is asked for, never made up here. What
 *      was done is reported on the request's event (`facts.heldDecision`,
 *      plan 10 C8), and the ingest service records it as `held`.
 *   3. Otherwise the SDK asks `POST /v1/decision`, within the route's own
 *      time (its setting, never above 2,000 ms, D64). Its answer is applied
 *      as given, and its result is held for the visitor's next request; the
 *      request is not queued again, because its evidence was filed with the
 *      decision (D133).
 *   4. With no answer in time, a refusal, or one it cannot read, the route's
 *      failure setting applies: proceed, or its named fallback. A failure is
 *      never a class (D64).
 *
 * The SDK returns the action; the customer's code applies it (the plan's
 * first rule), with the helpers of `actions.ts`. Never throws.
 */

import { DECISION_REQUEST_VERSION, readDecisionAnswer, type DecisionAction, type DecisionPolicy } from './contract/decision.js';
import type { ActorEvent } from './contract/envelope.js';
import { heldDecisionFactsOf, type HeldDecisionFacts } from './contract/held-decision.js';
import type { NoDecisionFacts } from './contract/no-decision.js';
import { matchResultOfDecision, borrowedOfDecision, type BorrowedMatch, type MatchResult } from './contract/policy-match.js';
import { ROUTE_TIMEOUT_MAX_MS, ROUTE_TIMEOUT_MIN_MS, type PolicyAction, type RouteFallback, type RouteKind } from './contract/policy.js';

import type { ResolvedConfig } from './config.js';
import type { PolicyCopyKeeper, RouteInput } from './policy-copy.js';
import { isPageRequest, type RequestLike } from './request.js';
import type { SenderDeps } from './sender.js';

/** How a route's decision was reached. */
export type DecidedBy =
  /** The route does not enforce, or no copy says it does: nothing was asked. */
  | 'not_enforced'
  /** The SDK applies no policy now (enforcement stopped, or a status it does not know). */
  | 'not_enforcing'
  /** The plan is paused (D129): every route proceeds as allow. */
  | 'paused'
  /** Decided from a result held for the visitor, from memory. */
  | 'held'
  /** Decided by `/v1/decision`. */
  | 'decision'
  /** No decision in time or none readable: the route's fallback. */
  | 'fallback'
  /** No decision in time or none readable: the route proceeds, as it is set. */
  | 'proceed';

/** Why the decision service gave no decision, when it did not. */
export type DecisionFailure = 'timeout' | 'unavailable' | 'refused' | 'unreadable';

/** What the customer's code does on this route, and how it was reached. */
export interface RouteDecision {
  /** The action to apply; `allow` when the request goes on. */
  action: DecisionAction;
  by: DecidedBy;
  /** True when the action is the route's own fallback, not a policy's (D64). */
  fallback: boolean;
  /** Why the service gave no decision, or null. */
  failure: DecisionFailure | null;
  /** The decision's ID, for `reportApplied` and a review's status; null when none was made. */
  decisionId: string | null;
  /** The enforcing policy and rule that decided, or null. */
  policy: DecisionPolicy | null;
}

export interface DecideDeps {
  config: Pick<ResolvedConfig, 'decisionUrl' | 'secretKey' | 'sourceKey'>;
  deps: Pick<SenderDeps, 'fetch' | 'now'>;
  policyCopy: Pick<PolicyCopyKeeper, 'enforcement' | 'decide'>;
  isPaused: () => boolean;
  resultFor: (request: RequestLike) => Promise<MatchResult | null>;
  /** Holds a decision answer's result, and the class the session lent it (D317). */
  holdResult: (
    request: RequestLike,
    result: MatchResult,
    borrowed: BorrowedMatch | null
  ) => Promise<void>;
  /** The class the session lent the held result (D317); none when absent. */
  borrowedFor?: (request: RequestLike) => Promise<BorrowedMatch | null>;
  /** The request's evidence, as the decision service reads it, named by its route. */
  eventFor: (request: RequestLike, routeName: string) => ActorEvent | null;
  routeNameOf: (request: RequestLike) => string | null;
  /** Marks a request the service answered for, so it is not queued again. */
  decided: (request: RequestLike) => void;
  /**
   * Reports a request whose decision could not be had, with the failure on
   * its event (plan 07 I2; D193), so a decision record says so once the
   * event is stored. Never throws.
   */
  noDecision: (request: RequestLike, facts: NoDecisionFacts) => void;
  /**
   * Reports a request decided from a held result, with what was done on its
   * event (plan 10 C8; D398 point 13), so a decision record says so once the
   * event is stored. Optional, as a test's stand-in may leave it out. Never
   * throws.
   */
  heldDecision?: (request: RequestLike, facts: HeldDecisionFacts) => void;
  /**
   * An error of the SDK's own before the route's settings were read: the
   * request goes on (D196 d), and the client counts it and tells `onProblem`.
   */
  unforeseen?: () => void;
}

const ALLOW: DecisionAction = { action: 'allow' };

const proceeding = (
  by: DecidedBy,
  extra: Partial<Pick<RouteDecision, 'failure' | 'decisionId'>> = {}
): RouteDecision => ({
  action: ALLOW,
  by,
  fallback: false,
  failure: extra.failure ?? null,
  decisionId: extra.decisionId ?? null,
  policy: null,
});

/** A policy's action as the app receives it. */
export function decisionActionOf(a: PolicyAction): DecisionAction {
  return a.action === 'rate_limit'
    ? { action: 'rate_limit', perMinute: a.perMinute }
    : { action: a.action };
}

/** A route's named fallback as the app receives it (D64). */
export function fallbackActionOf(f: RouteFallback): DecisionAction {
  switch (f.action) {
    case 'challenge':
      return { action: 'challenge' };
    case 'rate_limit':
      return { action: 'rate_limit', perMinute: f.perMinute };
    case 'unavailable':
      return { action: 'unavailable', retryAfterSeconds: f.retryAfterSeconds };
  }
}

/** The route's time for the call, never outside the contract's bounds (D64). */
export const routeTimeoutMs = (timeoutMs: number): number =>
  Math.min(ROUTE_TIMEOUT_MAX_MS, Math.max(ROUTE_TIMEOUT_MIN_MS, Math.floor(timeoutMs) || 0));

const header = (request: RequestLike, name: string): string | undefined => {
  const v = request.headers[name];
  return typeof v === 'string' ? v : Array.isArray(v) ? v[0] : undefined;
};

/** The decision for one request on one route. Never throws. */
export async function decideRequest(
  d: DecideDeps,
  request: RequestLike,
  route?: string | RouteInput
): Promise<RouteDecision> {
  try {
    const name =
      typeof route === 'string' ? route : (route?.route ?? d.routeNameOf(request) ?? null);
    if (!name) {
      return proceeding('not_enforced');
    }
    const enforcement = d.policyCopy.enforcement(name);
    if (!enforcement.enforce) {
      return proceeding(enforcement.why === 'apply_none' ? 'not_enforcing' : 'not_enforced');
    }
    // The plan's hold (plan 06 E4) applies to the call as to the queue.
    if (d.isPaused()) {
      return proceeding('paused');
    }
    const method = (
      (typeof route === 'object' ? route.method : null) ??
      request.method ??
      'GET'
    ).toUpperCase();
    const path = (request.originalUrl ?? request.url ?? '/').split(/[?#]/, 1)[0] || '/';
    const routeKind: RouteKind =
      typeof route === 'object'
        ? route.routeKind
        : isPageRequest(method, header(request, 'accept'), path)
          ? 'page'
          : 'endpoint';
    const input: RouteInput = { route: name, routeKind, method };

    // A result held for the visitor: decided from memory, unless a review.
    const held = await d.resultFor(request);
    if (held) {
      // A policy that reads a borrowed class reads the one held beside it (D317).
      const borrowed = (await d.borrowedFor?.(request)) ?? null;
      const local = d.policyCopy.decide(input, held, borrowed);
      if (local && local.action.action !== 'review') {
        // Recorded with us too, so an action from memory leaves a trace (plan 10 C8).
        try {
          const facts = heldDecisionFactsOf({
            id: `hld_${globalThis.crypto.randomUUID().replaceAll('-', '')}`,
            route: name,
            routeKind,
            result: held,
            decision: local,
          });
          if (facts) {
            d.heldDecision?.(request, facts);
          }
        } catch {
          // Never in the way of the customer's request.
        }
        return {
          action: decisionActionOf(local.action),
          by: 'held',
          fallback: false,
          failure: null,
          decisionId: null,
          policy: local.policyId
            ? {
                id: local.policyId,
                version: local.policyVersion ?? 1,
                ruleId: local.ruleId,
                read: local.read ?? 'own',
              }
            : null,
        };
      }
    }

    const settings = enforcement.settings;
    const failed = (failure: DecisionFailure): RouteDecision => {
      const decision: RouteDecision =
        settings.onFailure === 'fallback' && settings.fallback
          ? {
              action: fallbackActionOf(settings.fallback),
              by: 'fallback',
              fallback: true,
              failure,
              decisionId: null,
              policy: null,
            }
          : proceeding('proceed', { failure });
      // The decision's result is Unassigned, could_not_assess, and the failure
      // is recorded as its own status; the interaction keeps the class of
      // its evidence (D64, D193).
      try {
        d.noDecision(request, {
          id: `nod_${globalThis.crypto.randomUUID().replaceAll('-', '')}`,
          reason: failure,
          onFailure: decision.fallback ? 'fallback' : 'proceed',
          route: name,
          routeKind,
          action: (decision.fallback
            ? decision.action
            : { action: 'allow' }) as NoDecisionFacts['action'],
        });
      } catch {
        // Never in the way of the customer's request.
      }
      return decision;
    };

    const event = d.eventFor(request, name);
    if (!event) {
      return failed('unreadable');
    }
    const body = JSON.stringify({
      version: DECISION_REQUEST_VERSION,
      publicKey: d.config.sourceKey,
      sentAt: new Date(d.deps.now()).toISOString(),
      route: name,
      routeKind,
      method,
      event,
    });

    // The route's own time, for the call and the answer together.
    const timeoutMs = routeTimeoutMs(settings.timeoutMs);
    const abort = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      abort.abort();
    }, timeoutMs);
    (timer as { unref?: () => void }).unref?.();
    let parsed: unknown;
    let status: number;
    try {
      const res = await d.deps.fetch(d.config.decisionUrl, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${d.config.secretKey}`,
          'content-type': 'application/json',
        },
        body,
        signal: abort.signal,
      });
      status = res.status;
      parsed = res.ok ? await res.json() : null;
    } catch {
      return failed(timedOut ? 'timeout' : 'unavailable');
    } finally {
      clearTimeout(timer);
    }
    if (status === 503 || status >= 500) {
      return failed('unavailable');
    }
    if (status !== 200) {
      return failed('refused');
    }
    const answer = readDecisionAnswer(parsed);
    if (!answer) {
      return failed('unreadable');
    }
    // Answered: its evidence was filed with it, so it is not queued again.
    d.decided(request);
    if (answer.status !== 'decided' || !('action' in answer)) {
      // Paused, not enforcing, or a status this SDK does not know: allow, no policy.
      return proceeding(answer.status === 'paused' ? 'paused' : 'not_enforcing', {
        decisionId: answer.decisionId,
      });
    }
    const result = matchResultOfDecision(answer.result);
    if (result) {
      try {
        // The class the session lent it, where the answer said one (D317); an
        // answer before it says none, and the next request reads the own result.
        await d.holdResult(request, result, borrowedOfDecision(answer.borrowed));
      } catch {
        // A store that fails holds nothing; the next request asks again.
      }
    }
    return {
      action: answer.action,
      by: 'decision',
      fallback: answer.fallback,
      failure: null,
      decisionId: answer.decisionId,
      policy: answer.policy,
    };
  } catch {
    // Never in the way: anything unforeseen lets the request go on, on a
    // fail-closed route too (D196 d); it is counted and told.
    try {
      d.unforeseen?.();
    } catch {
      // Never in the way of the customer's request.
    }
    return proceeding('proceed', { failure: 'unreadable' });
  }
}
