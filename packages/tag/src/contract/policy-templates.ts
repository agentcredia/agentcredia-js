// Copied from AgentCredia's contract (packages/contract/src/policy-templates.ts) at release.
// Change it there, not here.

/**
 * The starting templates of a policy (plan 07 C3; D40, D65, D128, D132, S4;
 * plan 15 S7), the six the editor offers (SCREENS.md 4.08), written in the
 * contract's terms so the editor and the API read the same thing.
 *
 *   - **One blocks, by the customer's choice** (D132, D242): block is never a
 *     default. `crawlers_by_purpose` blocks training crawlers because the
 *     customer picks it, and it is saved in observe like every new policy,
 *     so nothing is refused until the customer enforces it.
 *   - **Agent or Crawler where a crawler is worth the same care** (plan 15
 *     S7): a crawler that writes is worth a look, and a sensitive place asks
 *     the same step of it. A different page for a search crawler than for
 *     people is cloaking, so `structured_for_agents` stays Agent only.
 *   - **None is complete where the customer must choose** (D128): a review
 *     names no expiry and no outcome, and a template with a review is not a
 *     policy until the customer has chosen both. `templateNeeds` lists them.
 *   - **None acts on an Inferred result** (D218): every rule names a
 *     verified or a declared Agent (`NOT_INFERRED`), or a Crawler, which is
 *     never Inferred (D242), so an inferred Agent is
 *     shown and counted and no template challenges, slows or reviews a
 *     person on it. A customer who wants that writes the rule themselves,
 *     and acknowledges `inferred_strong_action` like any other warning (S4).
 *
 * The names and descriptions are copy, in the web app by the template's ID;
 * this module holds no text a person reads.
 */

import { AUTOMATED_CLASSES } from './result.js';
import {
  NEW_POLICY_STATE,
  WRITE_METHODS,
  type PolicyAction,
  type PolicyCondition,
  type PolicyDraft,
} from './policy.js';

/** A rule as a template writes it: a review may wait for its expiry and outcome. */
export interface TemplateRule {
  id: string;
  when: PolicyCondition[];
  then: PolicyAction | { action: 'review' };
}

export interface PolicyTemplate {
  id: string;
  where: PolicyCondition[];
  rules: TemplateRule[];
  onUnassigned: PolicyAction;
}

const AN_AGENT: PolicyCondition = { field: 'class', op: 'equals', value: 'agent' };
const A_CRAWLER: PolicyCondition = { field: 'class', op: 'equals', value: 'crawler' };
/** Agent or Crawler (plan 15 S3), from the contract's own list. */
const AUTOMATED: PolicyCondition = { field: 'class', op: 'in', values: [...AUTOMATED_CLASSES] };

/** A result a check verified or the client declared: never one that was only inferred (D218). */
export const NOT_INFERRED: PolicyCondition = {
  field: 'basis',
  op: 'in',
  values: ['verified', 'declared'],
};

export const POLICY_TEMPLATES: readonly PolicyTemplate[] = [
  {
    // Agents read anything; where something changes, the team sees it first.
    id: 'review_changes',
    where: [{ field: 'method', op: 'in', values: [...WRITE_METHODS] }],
    rules: [{ id: 'agents', when: [AUTOMATED, NOT_INFERRED], then: { action: 'review' } }],
    onUnassigned: { action: 'allow' },
  },
  {
    // Verified agents get the representation made for them, on pages.
    id: 'structured_for_agents',
    where: [{ field: 'route_kind', op: 'equals', value: 'page' }],
    rules: [
      {
        id: 'verified',
        when: [AN_AGENT, { field: 'basis', op: 'equals', value: 'verified' }],
        then: { action: 'adapt' },
      },
    ],
    onUnassigned: { action: 'allow' },
  },
  {
    // On the places marked sensitive, an agent passes an extra step.
    id: 'confirm_sensitive',
    where: [{ field: 'sensitive', op: 'equals', value: true }],
    rules: [{ id: 'agents', when: [AUTOMATED, NOT_INFERRED], then: { action: 'challenge' } }],
    onUnassigned: { action: 'allow' },
  },
  {
    // Automated clients that give no name, held to a steady rate everywhere.
    id: 'slow_unnamed',
    where: [],
    rules: [
      {
        id: 'unnamed',
        when: [AN_AGENT, { field: 'agent_named', op: 'equals', value: false }, NOT_INFERRED],
        then: { action: 'rate_limit', perMinute: 30 },
      },
    ],
    onUnassigned: { action: 'allow' },
  },
  {
    // A request that uses the name of an agent whose check is refuted: the
    // name is withheld (D37), and the team looks first.
    id: 'hold_claimed',
    where: [],
    rules: [
      {
        id: 'claimed',
        when: [
          AN_AGENT,
          { field: 'agent_name_basis', op: 'equals', value: 'withheld' },
          NOT_INFERRED,
        ],
        then: { action: 'review' },
      },
    ],
    onUnassigned: { action: 'allow' },
  },
  {
    // Search crawlers in, training crawlers out, on every route (D242). Only
    // a Crawler is matched: a refuted crawler name stays an Agent (D37), and
    // a crawler on no list is no Crawler.
    id: 'crawlers_by_purpose',
    where: [],
    rules: [
      {
        id: 'search',
        when: [A_CRAWLER, { field: 'agent_kind', op: 'equals', value: 'search_crawler' }],
        then: { action: 'allow' },
      },
      {
        id: 'training',
        when: [A_CRAWLER, { field: 'agent_kind', op: 'equals', value: 'training_crawler' }],
        then: { action: 'block' },
      },
    ],
    onUnassigned: { action: 'allow' },
  },
];

/** The rules of a template that wait for the customer's choice: a review's expiry and outcome (D128). */
export function templateNeeds(template: PolicyTemplate): string[] {
  return template.rules
    .filter((r) => r.then.action === 'review' && !('onExpiry' in r.then))
    .map((r) => r.id);
}

/**
 * A draft from a template, named by the customer, in observe. A review is
 * completed only with the choices passed for its rule; without them the draft
 * is refused by `readPolicyDraft` (`policy.review_incomplete`), as D128 asks.
 */
export function draftFromTemplate(
  template: PolicyTemplate,
  name: string,
  reviews: Readonly<
    Record<string, { expiresAfterMinutes: number; onExpiry: 'proceed' | 'refuse' }>
  > = {}
): PolicyDraft {
  return {
    name,
    state: NEW_POLICY_STATE,
    where: template.where.map((c) => (c.op === 'in' ? { ...c, values: [...c.values] } : { ...c })),
    rules: template.rules.map((r) => ({
      id: r.id,
      when: r.when.map((c) => (c.op === 'in' ? { ...c, values: [...c.values] } : { ...c })),
      then:
        r.then.action === 'review' && reviews[r.id]
          ? { action: 'review', ...reviews[r.id]! }
          : (r.then as PolicyAction),
    })),
    onUnassigned: { ...template.onUnassigned },
  };
}
