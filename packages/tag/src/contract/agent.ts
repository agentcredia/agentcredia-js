// Copied from AgentCredia's contract (packages/contract/src/agent.ts) at release.
// Change it there, not here.

/**
 * The agent as a result carries it (D01, D06, D13, D47; plan 04 B2): its
 * name and operator where known, its kind, whether the operator is direct or
 * an intermediary, how the name is known, the scope of a pass, and the
 * operator's own statements, kept as claims. Types, lists and guards only:
 * nothing here decides who an actor is (D36).
 */

import type { CheckScope } from './result.js';

/**
 * The kinds of the Agent class (D243): a client acting on a task for
 * someone, now.
 */
export const AGENT_CLASS_KINDS = [
  'user_fetcher',
  'cloud_browser_agent',
  'device_browser_agent',
  'coding_agent',
  'framework_client',
  'scraper',
] as const;

/**
 * The kinds of the Crawler class (D243): a client that collects or checks
 * pages on its operator's own schedule, with no person's task waiting.
 */
export const CRAWLER_KINDS = [
  'training_crawler',
  'search_crawler',
  'seo_tool',
  'monitor',
  'scanner',
  'other_crawler',
] as const;

/**
 * Kinds that are read, never given (D243, plan 15 S8): stored results,
 * rollups, tokens, lab runs, policies and the list's history hold them. A
 * retired kind's class is Agent, as it was.
 */
export const RETIRED_KINDS = ['classic_automation'] as const;

/**
 * The kinds that replace a retired one (D243): an entry of the retired kind
 * is placed again in one of them, so a policy that named the retired kind
 * names these beside it (D244 step 2, plan 15 S6).
 */
export const RETIRED_KIND_SUCCESSORS: Readonly<
  Record<(typeof RETIRED_KINDS)[number], readonly AgentKind[]>
> = {
  classic_automation: ['scraper', 'seo_tool', 'monitor', 'scanner', 'other_crawler'],
};

/**
 * Every kind a result, a token, a policy or a list entry may carry (D01,
 * D243), grouped by class and then the retired. The kind is `null` for an
 * automated client we cannot place. The name keeps "agent" because the
 * fields that carry it do (`agent_kind`, `agent.kind`).
 */
export const AGENT_KINDS = [...AGENT_CLASS_KINDS, ...CRAWLER_KINDS, ...RETIRED_KINDS] as const;
export type AgentKind = (typeof AGENT_KINDS)[number];
export type CrawlerKind = (typeof CRAWLER_KINDS)[number];

/** True for a kind of the Crawler class. */
export function isCrawlerKind(value: unknown): value is CrawlerKind {
  return typeof value === 'string' && (CRAWLER_KINDS as readonly string[]).includes(value);
}

/** True for a kind a new list entry or a rule may be given (every kind but the retired). */
export function isGivenKind(value: unknown): value is AgentKind {
  return isAgentKind(value) && !(RETIRED_KINDS as readonly string[]).includes(value);
}

/**
 * The class a kind belongs to (D242, D243, plan 15 S1): `crawler` for a
 * crawler kind, `agent` for every other kind, the retired included. Only the
 * engine gives a class with it (D36); everything else reads the stored class.
 */
export function classOfKind(kind: AgentKind): 'agent' | 'crawler' {
  return isCrawlerKind(kind) ? 'crawler' : 'agent';
}

/**
 * What a client is for (plan 17 S4; D257): the fifteen categories of the
 * website's agent and bot directory, by its ids, in its order. A list
 * entry's category is shown, filtered on and may be named by a policy. It
 * never decides a class or a kind, and no code maps one to the other: the
 * kind says what a client is, the category what it is for. Its words are
 * the web app's copy.
 */
export const AGENT_CATEGORIES = [
  'advertising_and_marketing',
  'aggregator',
  'ai_agent',
  'ai_assistant',
  'ai_browser',
  'ai_crawler',
  'ai_search',
  'browser_automation',
  'ecommerce',
  'monitoring_and_analytics',
  'other',
  'scraping',
  'search_engine_crawler',
  'security',
  'search_engine_optimization',
] as const;
export type AgentCategory = (typeof AGENT_CATEGORIES)[number];

/** True for one of the fifteen categories. */
export function isAgentCategory(value: unknown): value is AgentCategory {
  return typeof value === 'string' && (AGENT_CATEGORIES as readonly string[]).includes(value);
}

/** The longest description shown beside a list entry (plan 17 S7, D258). */
export const AGENT_DESCRIPTION_MAX = 400;

/**
 * Who can send an agent's traffic (D01): `direct`, one operator and only that
 * operator; `intermediary`, a service many end users or developers operate
 * through. A verified intermediary identifies the platform, not who is
 * behind it (D06).
 */
export const OPERATOR_MODELS = ['direct', 'intermediary'] as const;
export type OperatorModel = (typeof OPERATOR_MODELS)[number];

/**
 * How the agent's name is known on this result.
 * - `verified`: a named check confirmed it, with the scope of the pass (D06).
 * - `declared`: the client states it and no check confirmed or refuted it (D34).
 * - `withheld`: a check the operator says is always present was refuted, so
 *   the actor stays an Agent, the name is not shown, and the refutation is
 *   (D08, D37, D46; plan 04 D4).
 */
export const AGENT_NAME_BASES = ['verified', 'declared', 'withheld'] as const;
export type AgentNameBasis = (typeof AGENT_NAME_BASES)[number];

/** What an operator states about its agent, recorded as its claim, never as our finding (D46, D47). */
export const OPERATOR_CLAIM_TOPICS = ['purpose', 'robots'] as const;
export type OperatorClaimTopic = (typeof OPERATOR_CLAIM_TOPICS)[number];

/** The operator's own statement on robots.txt, as the seed list records it. */
export const ROBOTS_STATEMENTS = ['honors', 'may_ignore', 'not_applicable', 'unknown'] as const;
export type RobotsStatement = (typeof ROBOTS_STATEMENTS)[number];

/** One claim the operator makes, in its words, with where it says so. */
export interface OperatorClaim {
  topic: OperatorClaimTopic;
  /** For `robots`, one of `ROBOTS_STATEMENTS`; for `purpose`, the operator's wording. */
  statement: string;
  /** The page on the operator's own domain that says it, when we have one. */
  source: string | null;
}

/**
 * The agent's identity on a result (D13: "the agent's name and kind where
 * known"). Absent from a result whose actor is not automated (Agent or
 * Crawler, D242).
 */
export interface AgentIdentity {
  /** The agent list entry it matched (D47), or `null` for unnamed automation (D48). */
  entryId: string | null;
  /** The name shown; `null` when withheld or when no entry matched. */
  name: string | null;
  /** The operator's name, as the list records it. */
  operator: string | null;
  kind: AgentKind | null;
  /**
   * What the client is for, from the entry it names (plan 17 S5; D257):
   * absent or null when the result names no entry or the entry has none.
   * Never a class or a kind.
   */
  category?: AgentCategory | null;
  operatorModel: OperatorModel | null;
  nameBasis: AgentNameBasis;
  /**
   * What the confirmed check identifies (D06), present only when
   * `nameBasis` is `verified`. A `platform` pass names the platform, never
   * a verified agent: "Verified platform: <name>".
   */
  scope?: CheckScope;
  /** The operator's claims, shown as claims (D47). */
  claims: OperatorClaim[];
}

export function isAgentKind(value: unknown): value is AgentKind {
  return typeof value === 'string' && (AGENT_KINDS as readonly string[]).includes(value);
}

export function isOperatorModel(value: unknown): value is OperatorModel {
  return typeof value === 'string' && (OPERATOR_MODELS as readonly string[]).includes(value);
}

export function isRobotsStatement(value: unknown): value is RobotsStatement {
  return typeof value === 'string' && (ROBOTS_STATEMENTS as readonly string[]).includes(value);
}

/**
 * What is wrong with an identity's internal consistency, or null when it
 * holds together: a scope only with a verified name; a verified name always
 * with its scope; a withheld name never shown; a robots claim from the list
 * of statements.
 */
export function agentIdentityProblem(identity: AgentIdentity): string | null {
  if (identity.nameBasis === 'verified' && identity.scope === undefined) {
    return 'a verified name needs the scope of its pass';
  }
  if (identity.nameBasis !== 'verified' && identity.scope !== undefined) {
    return 'only a verified name has a scope';
  }
  if (identity.nameBasis === 'withheld' && identity.name !== null) {
    return 'a withheld name is not shown';
  }
  if (identity.entryId === null && identity.nameBasis === 'verified') {
    return 'a verified name belongs to a list entry';
  }
  if (identity.category !== undefined && identity.category !== null) {
    // A category is the entry's (plan 17 S5): only a result that names one carries it.
    if (!isAgentCategory(identity.category)) {
      return 'a category is one of the fifteen';
    }
    if (identity.entryId === null) {
      return 'a category belongs to a list entry';
    }
  }
  for (const claim of identity.claims) {
    if (claim.topic === 'robots' && !isRobotsStatement(claim.statement)) {
      return 'a robots claim is one of the known statements';
    }
  }
  return null;
}
