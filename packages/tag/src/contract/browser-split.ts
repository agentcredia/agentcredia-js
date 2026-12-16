// Copied from AgentCredia's contract (packages/contract/src/browser-split.ts) at release.
// Change it there, not here.

/**
 * The browser split (D349): an interaction's browser and the product it ran
 * inside, read once from its event when it arrives (`actor_results.browser`,
 * `.origin`), exactly as the record and the feed read them (D312, D313), so
 * Overview's cards, the record and the feed never disagree.
 *
 *   1. The request's own `User-Agent` and `Sec-CH-UA` (a server's request).
 *   2. Else the string and client hints the tag's send kept (`facts.client`).
 *   3. Else the kept browser family alone (a send from before D221), mapped
 *      to the longer list where it names the same product.
 *   4. Nothing read: `other`.
 *
 * Then the session's origin marker (`withOriginMarker`), on the feed's rules:
 * ChatGPT's browser only where nothing else named an origin; Brave only where
 * the user agent said Chrome or Chromium.
 */

import {
  BROWSERS,
  SEC_CH_UA_HEADER,
  browserOf,
  type Browser,
  type BrowserOrigin,
} from './browser.js';
import { CLIENT_FACTS_KEY, readClient, readStoredClient } from './client.js';
import { REQUEST_HEADERS_KEY } from './network.js';

/** The tag's origin markers a session can carry (plan 19 C6; D313). */
export const SESSION_ORIGIN_MARKERS = ['chatgpt_webmcp', 'brave'] as const;
export type SessionOriginMarker = (typeof SESSION_ORIGIN_MARKERS)[number];

export interface BrowserSplit {
  browser: Browser;
  origin: BrowserOrigin | null;
}

const isBrowser = (v: string): v is Browser => (BROWSERS as readonly string[]).includes(v);

const record = (v: unknown): Record<string, unknown> | null =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

/** What one event's facts say of its browser, before its session's marker. */
export function browserOfFacts(facts: unknown): BrowserSplit {
  const f = record(facts);
  const headers = record(f?.[REQUEST_HEADERS_KEY]);
  const fromRequest = readClient(headers?.['user-agent'], headers?.[SEC_CH_UA_HEADER]);
  if (fromRequest?.detail) {
    return { browser: fromRequest.detail.browser, origin: fromRequest.detail.origin };
  }
  const kept = readStoredClient(f?.[CLIENT_FACTS_KEY]);
  if (kept?.userAgent) {
    const detail = browserOf(kept.userAgent, kept.secChUa);
    if (detail) {
      return { browser: detail.browser, origin: detail.origin };
    }
  }
  if (kept && isBrowser(kept.browser)) {
    return { browser: kept.browser, origin: null };
  }
  return { browser: 'other', origin: null };
}

/** The marker one event's summary carries, if any. */
export function originMarkerOfFacts(facts: unknown): SessionOriginMarker | null {
  const marker = record(record(record(facts)?.summary)?.state)?.browser_origin_markers;
  return (SESSION_ORIGIN_MARKERS as readonly unknown[]).includes(marker)
    ? (marker as SessionOriginMarker)
    : null;
}

/** A split with its session's marker applied, as the feed applies it. */
export function withOriginMarker(
  s: BrowserSplit,
  marker: SessionOriginMarker | string | null | undefined
): BrowserSplit {
  if (marker === 'chatgpt_webmcp' && s.origin === null) {
    return { browser: s.browser, origin: 'chatgpt_desktop' };
  }
  if (marker === 'brave' && (s.browser === 'chrome' || s.browser === 'chromium')) {
    return { browser: 'brave', origin: s.origin };
  }
  return s;
}
