// Copied from AgentCredia's contract (packages/contract/src/agent-list.ts) at release.
// Change it there, not here.

/**
 * The agent list's names and its pattern rule (D46, D47; plan 04 C2).
 *
 * An entry's status, the kinds of declared identifier that match it, and the
 * rule every new pattern passes, wherever it comes from (the seed list now,
 * the admin console in C5, the pipeline in stage 7): a pattern must be
 * specific, and a pattern that matches a browser is refused (D46). Nothing
 * here decides who an actor is (D36).
 */

import { headerPatternProblem } from './named-headers.js';

/** An entry's status in the list (D47). */
export const AGENT_LIST_STATUSES = ['candidate', 'listed', 'verified', 'deprecated'] as const;
export type AgentListStatus = (typeof AGENT_LIST_STATUSES)[number];

/**
 * The kinds of declared identifier a pattern matches (D47): a User-Agent
 * token, an MCP client name, a declared OAuth client identity (recorded
 * under matching, not as a check), or, since plan 09 B6, a request header
 * beside the User-Agent (`named-headers.ts`: its name, or its name and
 * value).
 */
export const PATTERN_KINDS = ['user_agent', 'mcp_client', 'oauth_client', 'header'] as const;
export type PatternKind = (typeof PATTERN_KINDS)[number];

export const PATTERN_MIN_LENGTH = 3;
export const PATTERN_MAX_LENGTH = 120;

/**
 * User-Agent strings of the browsers people use, desktop and mobile. A
 * pattern found in any of them would name people as an agent (D46).
 */
export const BROWSER_USER_AGENTS: readonly string[] = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 OPR/115.0.0.0',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  'Mozilla/5.0 (Linux; Android 14; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
  'Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0',
];

/**
 * Words too common to name one agent: browser and platform tokens, generic
 * automation words, and HTTP libraries many unrelated clients send (D46:
 * patterns must be specific). Compared without case and without a trailing
 * `/`.
 */
export const GENERIC_PATTERNS: readonly string[] = [
  'mozilla',
  'applewebkit',
  'khtml',
  'gecko',
  'chrome',
  'chromium',
  'safari',
  'firefox',
  'edge',
  'opera',
  'mobile',
  'android',
  'iphone',
  'windows',
  'linux',
  'macintosh',
  'bot',
  'crawler',
  'spider',
  'agent',
  'client',
  'browser',
  'headless',
  'python',
  'python-requests',
  'curl',
  'wget',
  'java',
  'go-http-client',
  'okhttp',
  'axios',
  'node',
  'node-fetch',
  'undici',
  'http',
  'https',
  'mcp',
  'test',
];

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/;

/**
 * Why a pattern may not join the list, or null when it may (D46). The same
 * rule for every source of patterns.
 */
export function patternProblem(kind: PatternKind, pattern: string): string | null {
  if (!(PATTERN_KINDS as readonly string[]).includes(kind)) {
    return 'unknown pattern kind';
  }
  if (pattern !== pattern.trim()) {
    return 'leading or trailing space';
  }
  if (pattern.length < PATTERN_MIN_LENGTH || pattern.length > PATTERN_MAX_LENGTH) {
    return 'length';
  }
  if (CONTROL.test(pattern)) {
    return 'control character';
  }
  if (kind === 'oauth_client') {
    return /https:\/\/[^\s/]+\.[^\s/]+/.test(pattern) ? null : 'not an https address';
  }
  if (kind === 'header') {
    return headerPatternProblem(pattern);
  }
  const bare = pattern.toLowerCase().replace(/\/+$/, '');
  if (GENERIC_PATTERNS.includes(bare)) {
    return 'too generic';
  }
  if (kind === 'user_agent') {
    const needle = pattern.toLowerCase();
    if (BROWSER_USER_AGENTS.some((ua) => ua.toLowerCase().includes(needle))) {
      return 'matches a browser';
    }
  }
  return null;
}

/** True when a User-Agent header contains the pattern, ignoring case. */
export function userAgentMatches(pattern: string, userAgent: string): boolean {
  return userAgent.toLowerCase().includes(pattern.toLowerCase());
}

/**
 * The entries a User-Agent declares, the longest token winning (plan 17 S3;
 * D257). An entry is declared when one of its patterns is in the header. When
 * one declared entry's every matching pattern sits inside a longer matching
 * pattern of another declared entry (`Googlebot` inside `Googlebot-Image`),
 * only the longer one is declared: the header names the narrower client.
 * Two patterns that match and neither contains the other are both kept, so
 * the engine still gives a conflict (D33). The order of `entries` is kept.
 *
 * A pair override (D415; plan 36 S1) is applied after that: when exactly two
 * entries are left and one names the other in its `overrides`, only that one
 * is declared. A link is one-way and exact: three or more entries stay a
 * conflict, links do not chain, and two entries that name each other stay a
 * conflict. A link to an entry not in `entries` (deprecated, or not in the
 * list version read) does nothing. It moves the name only (D415 point 1):
 * the set-aside entry is not declared, so no check of its runs for this
 * request.
 *
 * The engine (which entries a request declares), the ingest service (which
 * entries' address checks run) and the exclusion reader (which names a client
 * claims) all read it, so the three agree (plan 36 S3).
 */
export function declaredByUserAgent<
  E extends { id: string; userAgentPatterns: readonly string[]; overrides?: readonly string[] },
>(entries: readonly E[], userAgent: string): E[] {
  const declared = byLongestToken(entries, userAgent);
  if (declared.length !== 2) {
    return declared;
  }
  const [a, b] = declared as [E, E];
  const aOverB = a.overrides?.includes(b.id) === true;
  const bOverA = b.overrides?.includes(a.id) === true;
  if (aOverB && !bOverA) {
    return [a];
  }
  if (bOverA && !aOverB) {
    return [b];
  }
  return declared;
}

/** The entries a User-Agent declares by the longest token alone (plan 17 S3). */
function byLongestToken<E extends { userAgentPatterns: readonly string[] }>(
  entries: readonly E[],
  userAgent: string
): E[] {
  if (userAgent.length === 0) {
    return [];
  }
  const matched = entries
    .map((e) => ({
      e,
      hits: e.userAgentPatterns
        .filter((p) => p.length > 0 && userAgentMatches(p, userAgent))
        .map((p) => p.toLowerCase()),
    }))
    .filter((m) => m.hits.length > 0);
  return matched
    .filter(
      (m) =>
        !m.hits.every((p) =>
          matched.some(
            (other) => other !== m && other.hits.some((q) => q.length > p.length && q.includes(p))
          )
        )
    )
    .map((m) => m.e);
}
