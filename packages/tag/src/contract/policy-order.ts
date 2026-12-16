// Copied from AgentCredia's contract (packages/contract/src/policy-order.ts) at release.
// Change it there, not here.

/**
 * Which policy decides (plan 07 C7; D185, D61, D68). One function, run by
 * the server SDK on the copy it keeps, by `/v1/decision`, and by our side's
 * preview, on the same fixtures, so they can never disagree.
 *
 * An app's policies are in the customer's own order (a position each; a new
 * one is placed last). For one result and route:
 *
 *   1. enforcing policies are tried in that order; the first whose match is
 *      a rule (an allow rule included: it is how an exception is written)
 *      or its `onUnassigned` decides;
 *   2. a policy that does not apply, or that applies and matches nothing
 *      (its default allow), does not decide, and the next one is tried;
 *   3. if none decides, the answer is allow with no policy.
 *
 * Previewing policies never decide. Each one's match is kept beside the
 * answer as what it would have done (D68's "would have"), in the same order.
 *
 * Each policy reads its own result, or, where it asks for one, the class the
 * session lent an Unassigned result (D317, `readingFor`); the decision and each
 * "would have" say which it read.
 *
 * `decidesEveryRequestOf` is the editor's warning (D185): a policy above
 * already decides every request this one covers, as far as equal
 * conditions tell. It is a warning, never a reason to refuse a save.
 */

import type { PolicyAction, PolicyCondition, PolicyDraft, PolicyState } from './policy.js';
import {
  matchPolicy,
  readingFor,
  type BorrowedMatch,
  type MatchResult,
  type MatchRoute,
  type PolicyMatch,
  type PolicyRead,
} from './policy-match.js';

/** One policy in its app's order, as the decision reads it. */
export interface OrderedPolicy
  extends Pick<PolicyDraft, 'where' | 'rules' | 'onUnassigned' | 'readBorrowed'> {
  id: string;
  version: number;
  state: PolicyState;
}

/** What a previewing policy would have done (D68). */
export interface PolicyWouldHave {
  policyId: string;
  policyVersion: number;
  match: PolicyMatch;
  /** Which result it read (D317). */
  read: PolicyRead;
}

/** The decision over an app's ordered policies. */
export interface PolicyDecision {
  /** The enforcing policy that decided, or null when none did (allow with no policy). */
  policyId: string | null;
  policyVersion: number | null;
  /** How it decided: a rule or its `onUnassigned`; null when no policy decided. */
  by: 'rule' | 'on_unassigned' | null;
  ruleId: string | null;
  action: PolicyAction;
  /** Which result the deciding policy read (D317); null when no policy decided. */
  read: PolicyRead | null;
  /** Every previewing policy's match, in the app's order. */
  wouldHave: PolicyWouldHave[];
}

const ALLOW: PolicyAction = { action: 'allow' };

/** True when a match is a decision: a rule or `onUnassigned`, not "does not apply" or the default allow. */
export function matchDecides(
  m: PolicyMatch
): m is Extract<PolicyMatch, { applies: true }> & { by: 'rule' | 'on_unassigned' } {
  return m.applies && (m.by === 'rule' || m.by === 'on_unassigned');
}

/**
 * The one enforcing policy that decides, tried in the order given (the
 * app's order), and every previewing policy's "would have". Pure.
 */
export function decidePolicies(
  policies: readonly OrderedPolicy[],
  result: MatchResult,
  route: MatchRoute,
  /** The class the session lent, where it lent one before the request (D317). */
  borrowed: BorrowedMatch | null = null
): PolicyDecision {
  let decided: PolicyDecision | null = null;
  const wouldHave: PolicyWouldHave[] = [];
  for (const p of policies) {
    const reading = readingFor(p, result, borrowed);
    if (p.state === 'preview') {
      wouldHave.push({
        policyId: p.id,
        policyVersion: p.version,
        match: matchPolicy(p, reading.result, route),
        read: reading.read,
      });
      continue;
    }
    if (p.state !== 'enforce' || decided) {
      continue;
    }
    const m = matchPolicy(p, reading.result, route);
    if (matchDecides(m)) {
      decided = {
        policyId: p.id,
        policyVersion: p.version,
        by: m.by,
        ruleId: m.ruleId,
        action: m.action,
        read: reading.read,
        wouldHave,
      };
    }
  }
  return (
    decided ?? {
      policyId: null,
      policyVersion: null,
      by: null,
      ruleId: null,
      action: ALLOW,
      read: null,
      wouldHave,
    }
  );
}

/** One condition as text that is equal for equal conditions (an `in` set's order does not count). */
function conditionKey(c: PolicyCondition): string {
  if (c.op === 'equals') {
    return JSON.stringify([c.field, 'equals', c.value]);
  }
  const values = [...c.values].map((v) => JSON.stringify(v)).sort();
  return JSON.stringify([c.field, 'in', values]);
}

/**
 * True when `above` already decides every request `below` would decide, as
 * far as equal conditions tell (D185), so `below` is never reached for a
 * decision:
 *
 *   - every `where` condition of `above` is one of `below`'s, so `above`
 *     applies wherever `below` does;
 *   - every rule of `below` has a rule in `above` whose conditions are all
 *     among that rule's, so where `below`'s rule would decide, a rule of
 *     `above` (or an earlier one) decides first;
 *   - an Unassigned result `below` would decide by its `onUnassigned` is decided
 *     by `above`'s rules or its own `onUnassigned`.
 *
 * Anything that cannot be told from equal conditions is not claimed: false.
 * An `in` set equals another with the same values in any order.
 */
export function decidesEveryRequestOf(
  above: Pick<PolicyDraft, 'where' | 'rules'>,
  below: Pick<PolicyDraft, 'where' | 'rules'>
): boolean {
  const within = (some: readonly PolicyCondition[], all: readonly PolicyCondition[]) => {
    const keys = new Set(all.map(conditionKey));
    return some.every((c) => keys.has(conditionKey(c)));
  };
  if (!within(above.where, below.where)) {
    return false;
  }
  return below.rules.every((b) => above.rules.some((a) => within(a.when, b.when)));
}
