// Copied from AgentCredia's contract (packages/contract/src/automation.ts) at release.
// Change it there, not here.

/**
 * The exact keys unnamed automation is grouped by (plan 04 H3; D44, D48).
 *
 * Automation that matches no agent list entry is shown to the customer
 * grouped by exact keys, never by a guess: the product token it declares
 * with the contact domain its User-Agent names, else with its network (the
 * `AS..` of a trusted address), else with `unknown`. D44's third key, a
 * fingerprint with the network, is a named gap (D263): nothing reads a
 * fingerprint until a source does and the lawyer has answered (D51), so
 * automation that declares no token has no key, and is counted under its
 * kind alone.
 *
 *   `crawlbot+example.com`    a token and the contact domain it names
 *   `crawlbot@AS64500`        a token and its network
 *   `crawlbot@unknown`        a token, from an untrusted position
 */

import { ADDRESS_FACTS_KEY, REQUEST_HEADERS_KEY } from './network.js';
import type { Facts } from './envelope.js';

/** The longest automation key, in characters. */
export const AUTOMATION_KEY_MAX_LENGTH = 200;

/**
 * What a key ends in when its token came from an untrusted position, so no
 * network is known. Such a key is shown to the customer and is never a
 * candidate for the agent list (plan 09 B3): it is neither of D44's keys.
 */
export const AUTOMATION_KEY_NO_NETWORK = '@unknown';

/** True for D44's two keys: a token with its contact domain, or with its network. */
export function isCandidateAutomationKey(key: string): boolean {
  return key !== '' && !key.endsWith(AUTOMATION_KEY_NO_NETWORK);
}

const TOKEN = '[A-Za-z0-9][A-Za-z0-9._+-]{0,59}';

/**
 * The product token a User-Agent declares: the one after `compatible;` when
 * it has one (`Mozilla/5.0 (compatible; CrawlBot/1.2)` gives `crawlbot`),
 * else its first token other than `Mozilla`; null when there is none.
 */
export function declaredProductToken(userAgent: string): string | null {
  const compatible = new RegExp(`compatible;\\s*(${TOKEN})\\/`, 'i').exec(userAgent);
  if (compatible) {
    return compatible[1]!.toLowerCase();
  }
  for (const m of userAgent.matchAll(new RegExp(`(?:^|[\\s(;])(${TOKEN})\\/`, 'g'))) {
    const token = m[1]!.toLowerCase();
    if (token !== 'mozilla') {
      return token;
    }
  }
  return null;
}

/** The contact domain a User-Agent names (`+https://example.com/bot` gives `example.com`), or null. */
export function contactDomain(userAgent: string): string | null {
  const m = /https?:\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,})/i.exec(userAgent);
  return m ? m[1]!.toLowerCase().replace(/^www\./, '') : null;
}

/** The exact key of an event's automation (D44), or '' when it declares no token. */
export function automationKey(facts: Facts): string {
  const headers = facts[REQUEST_HEADERS_KEY];
  const ua =
    typeof headers === 'object' && headers !== null && !Array.isArray(headers)
      ? (headers as Record<string, unknown>)['user-agent']
      : undefined;
  if (typeof ua !== 'string') {
    return '';
  }
  const token = declaredProductToken(ua);
  if (!token) {
    return '';
  }
  const domain = contactDomain(ua);
  if (domain) {
    return `${token}+${domain}`.slice(0, AUTOMATION_KEY_MAX_LENGTH);
  }
  const address = facts[ADDRESS_FACTS_KEY];
  const network =
    typeof address === 'object' && address !== null && !Array.isArray(address)
      ? (address as Record<string, unknown>).network
      : undefined;
  return (
    typeof network === 'string' && network
      ? `${token}@${network}`
      : `${token}${AUTOMATION_KEY_NO_NETWORK}`
  ).slice(0, AUTOMATION_KEY_MAX_LENGTH);
}
