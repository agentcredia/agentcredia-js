// Copied from AgentCredia's contract (packages/contract/src/exclusion.ts) at release.
// Change it there, not here.

/**
 * What a company leaves untracked (plan 26; D350, D353, D362).
 *
 * One reader, called by the collector before the queue and by the decision
 * service before it queues a request's evidence, so the two never differ on
 * whether an event is left out (plan 26 S3). It takes what it needs as
 * arguments and reads no clock, no database and no network.
 *
 *   1. The name claimed: the agent list entries an event's client names by
 *      its User-Agent (the longest token winning, then a reviewed pair's
 *      link, `declaredByUserAgent`; D415) and, for a server's event whose
 *      User-Agent names none, by the listed headers it carries (D265), as the
 *      engine names them. For a
 *      tag's send, the browser's User-Agent as the collector read it, direct
 *      or passed on (D310). No check runs and no address is read: an
 *      excluded name hides whoever claims it (D350).
 *   2. Why it is left out, the first that holds, or nothing:
 *        - `agent`: the entry is one the app stopped tracking;
 *        - `crawler`: the entry's kind is a crawler's and the app, or the
 *          event's matched domain, leaves crawlers untracked;
 *        - `crawler_prefetch` and `prefetch`: the event carries a prefetch
 *          mark (D219), the tag's session ID, and no request signature, for
 *          every company and whoever sent it (D353, D362). It is a crawler's
 *          when every entry the client claims is a crawler, else `prefetch`.
 *          It needs no name, so it holds with no agent list loaded.
 *   3. The matched domain: the page's host for a tag's send, the request's
 *      own host (`facts.request.host`) for a server's event, compared exactly,
 *      as the domain's environment is (D139).
 *
 * An event that claims several entries is left out by name only when every
 * one of them is, and then for the first entry's reason: a request that also
 * claims a tracked name stays tracked, unless it is a prefetch.
 *
 * A signed prefetch is kept (D362): a signature is never on the tag's send,
 * so a signed prefetch can be the only signed request of its session, and
 * the strongest evidence in it. Either signature header keeps it, so a
 * client that sends one stays recorded rather than disappears.
 */

import { classOfKind, type AgentKind } from './agent.js';
import { declaredByUserAgent } from './agent-list.js';
import type { ActorEvent } from './envelope.js';
import {
  NAMED_HEADERS_KEY,
  SIGNATURE_AGENT_HEADER,
  headerPatternMatches,
  readNamedHeaders,
} from './named-headers.js';
import { REQUEST_FACTS_KEY, REQUEST_HEADERS_KEY } from './network.js';
import { speculativeOf } from './speculative.js';

/** Why an event is left untracked, in the order they are tried. */
export const EXCLUSION_REASONS = ['agent', 'crawler', 'crawler_prefetch', 'prefetch'] as const;
export type ExclusionReason = (typeof EXCLUSION_REASONS)[number];

/**
 * The reasons the collector's summary and the hourly rejections count an
 * excluded event under (plan 26 2.3): every prefetch on a line of its own
 * (D353's counter, D362), every other reason as `excluded`.
 */
export const EXCLUSION_COUNT_REASONS = ['excluded', 'excluded_prefetch'] as const;
export type ExclusionCountReason = (typeof EXCLUSION_COUNT_REASONS)[number];

/** The counter an excluded event is counted under. */
export function exclusionCountReason(reason: ExclusionReason): ExclusionCountReason {
  return reason === 'crawler_prefetch' || reason === 'prefetch' ? 'excluded_prefetch' : 'excluded';
}

/**
 * The API's two refusals (D351, D355): switching tracking off while a policy
 * names what would be left out, and saving such a policy while tracking is
 * off for it. Each names what is in the way.
 */
export const EXCLUSION_REFUSALS = {
  /** A switch refused: the policies in the way are listed. */
  switchRefused: 'tracking.policy_in_the_way',
  /** A policy refused: the switch in the way is named. */
  policyRefused: 'policies.tracking_off_in_the_way',
} as const;
export type ExclusionRefusal = (typeof EXCLUSION_REFUSALS)[keyof typeof EXCLUSION_REFUSALS];

/** One agent list entry as the collector holds it: no display data. */
export interface ExclusionEntry {
  id: string;
  /** Null for an entry not yet placed: never a crawler. */
  kind: AgentKind | null;
  userAgentPatterns: readonly string[];
  /** Patterns of kind `header` (D265). */
  headerPatterns: readonly string[];
  /**
   * The listed entries this one wins over (D415, plan 36): the same links the
   * engine reads, applied by the same matcher (`declaredByUserAgent`).
   */
  overrides?: readonly string[];
}

/** An app's switches, as they ride with its key (plan 26 2.2). */
export interface ExclusionSettings {
  /** Crawlers are not tracked on any source of the app. */
  appExcludesCrawlers: boolean;
  /** The allowed domains, by host, on which crawlers are not tracked. */
  crawlerExcludedHosts: readonly string[];
  /** The agent list entries the app stopped tracking, by ID. */
  untrackedEntries: readonly string[];
}

/** No switch on: only a prefetch is ever left out (D353, D362). */
export const NO_EXCLUSIONS: Readonly<ExclusionSettings> = {
  appExcludesCrawlers: false,
  crawlerExcludedHosts: [],
  untrackedEntries: [],
};

/** What the reader needs of one event. */
export interface ExclusionInput {
  event: Pick<ActorEvent, 'facts' | 'sessionId'>;
  /**
   * A tag's send, direct or passed on: the browser's User-Agent as the
   * collector read it, and the page's host. Absent for a server's own
   * event, whose name and host travel in its facts.
   */
  tag?: { userAgent: string | null; pageHost: string | null };
}

const record = (v: unknown): Record<string, unknown> | null =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

/** A header of the request's facts, by lower-case name, whatever case it was sent in. */
function factHeader(facts: unknown, name: string): string | undefined {
  const headers = record(record(facts)?.[REQUEST_HEADERS_KEY]);
  for (const [k, v] of Object.entries(headers ?? {})) {
    if (k.toLowerCase() === name && typeof v === 'string') {
      return v;
    }
  }
  return undefined;
}

/** The entries an event's client claims, in the list's order. */
export function claimedEntries<E extends ExclusionEntry>(
  entries: readonly E[],
  input: ExclusionInput
): E[] {
  const facts = input.event.facts;
  if (input.tag) {
    return declaredByUserAgent(entries, input.tag.userAgent ?? '');
  }
  const byUserAgent = new Set(declaredByUserAgent(entries, factHeader(facts, 'user-agent') ?? ''));
  const sent = readNamedHeaders(record(facts)?.[NAMED_HEADERS_KEY]);
  const signatureAgent = factHeader(facts, SIGNATURE_AGENT_HEADER);
  // The engine's rule (plan 09 B6; plan 36 B3, S3): a header names an entry
  // only when the User-Agent names none, or the same one, so an entry a link
  // set aside never comes back by a header as a second claimed name.
  return entries.filter(
    (e) =>
      byUserAgent.has(e) ||
      (byUserAgent.size === 0 &&
        e.headerPatterns.some((p) => headerPatternMatches(p, sent, signatureAgent)))
  );
}

/** The host the event's domain is matched by, or null. */
export function exclusionHostOf(input: ExclusionInput): string | null {
  if (input.tag) {
    return input.tag.pageHost;
  }
  const host = record(record(input.event.facts)?.[REQUEST_FACTS_KEY])?.host;
  return typeof host === 'string' && host.length > 0 ? host : null;
}

/** Why one claimed entry is left out by name, or null. */
function reasonFor(
  entry: ExclusionEntry,
  settings: ExclusionSettings,
  host: string | null
): ExclusionReason | null {
  if (settings.untrackedEntries.includes(entry.id)) {
    return 'agent';
  }
  if (entry.kind === null || classOfKind(entry.kind) !== 'crawler') {
    return null;
  }
  if (
    settings.appExcludesCrawlers ||
    (host !== null && settings.crawlerExcludedHosts.includes(host))
  ) {
    return 'crawler';
  }
  return null;
}

/** The request headers that sign a request (RFC 9421); either one keeps a prefetch. */
const SIGNING_HEADERS = ['signature', 'signature-input'] as const;

/** True when the event's request carried a signature header. */
function isSigned(facts: unknown): boolean {
  return SIGNING_HEADERS.some((name) => factHeader(facts, name) !== undefined);
}

/**
 * True for a prefetch the reader leaves out (D353, D362): a prefetch mark,
 * the tag's session ID, and no signature.
 */
function isDroppedPrefetch(event: ExclusionInput['event']): boolean {
  const sessionId = event.sessionId;
  return (
    speculativeOf(event) !== null &&
    typeof sessionId === 'string' &&
    sessionId !== '' &&
    !isSigned(event.facts)
  );
}

const isCrawlerEntry = (e: ExclusionEntry): boolean =>
  e.kind !== null && classOfKind(e.kind) === 'crawler';

/**
 * Why an event is left untracked, or null when it is tracked. `entries` is
 * the agent list as the collector holds it; with none loaded nothing is
 * left out by name, and a prefetch still is (D362).
 */
export function exclusionOf(
  input: ExclusionInput,
  settings: ExclusionSettings,
  entries: readonly ExclusionEntry[]
): ExclusionReason | null {
  const claimed = claimedEntries(entries, input);
  if (claimed.length > 0) {
    const host = exclusionHostOf(input);
    const reasons = claimed.map((e) => reasonFor(e, settings, host));
    if (reasons.every((r) => r !== null)) {
      return reasons[0]!;
    }
  }
  if (isDroppedPrefetch(input.event)) {
    return claimed.length > 0 && claimed.every(isCrawlerEntry) ? 'crawler_prefetch' : 'prefetch';
  }
  return null;
}
