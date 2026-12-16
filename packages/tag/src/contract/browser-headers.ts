// Copied from AgentCredia's contract (packages/contract/src/browser-headers.ts) at release.
// Change it there, not here.

/**
 * The headers a browser sends when it loads a page, as presence only
 * (plan 29 A1; D378, D379, D380).
 *
 * A plain client that copies a browser's User-Agent sends none of the
 * headers that browser sends on a page load (R04 section 4; R06 section 4,
 * "one decisive indicator"). A server SDK sends whether each of
 * `NAVIGATION_HEADERS` arrived, never its value, and the first language tag
 * of `Accept-Language`, which the record shows as the browser language and
 * which decides nothing (D378).
 *
 * Beside it, two marks:
 *
 *   - `tagServed`, a sender's fact: the SDK served the browser tag in this
 *     page's response (D379);
 *   - `clientMarks`, the ingest step's: what it worked out when it stored
 *     the event (the source passes the headers, the tag served earlier was
 *     not reported, the kind of an unlisted client). A sender's value is
 *     never kept: the ingest step writes the key on every event it stores,
 *     so a replay reads what was found then (as D291's mark is read).
 *
 * This module classifies nothing (D36). It says which browsers are expected
 * to send what, and the engine reads it.
 */

import { isClientKind, type ClientKind } from './client-kind.js';

/** The key the presence facts travel under in an event's facts. */
export const BROWSER_HEADERS_KEY = 'browserHeaders';

/** The Fetch Metadata headers every current browser sends on a page load over HTTPS. */
export const FETCH_METADATA_HEADERS = [
  'sec-fetch-site',
  'sec-fetch-mode',
  'sec-fetch-dest',
] as const;

/** The headers whose presence is sent, by lower-case name. `sec-ch-ua` travels as a value (D312). */
export const NAVIGATION_HEADERS = [
  ...FETCH_METADATA_HEADERS,
  'upgrade-insecure-requests',
  'accept-language',
] as const;
export type NavigationHeader = (typeof NAVIGATION_HEADERS)[number];

export const isNavigationHeader = (v: unknown): v is NavigationHeader =>
  (NAVIGATION_HEADERS as readonly unknown[]).includes(v);

/** The longest browser language kept, in characters (D99, D378). */
export const BROWSER_LANGUAGE_MAX_LENGTH = 35;

/** What a server SDK sends about a request's navigation headers. */
export interface BrowserHeaderFacts {
  /** The navigation headers that arrived, in `NAVIGATION_HEADERS` order. */
  present: NavigationHeader[];
  /** `Accept-Language`'s first language tag as sent (`en-US`), when there is one. */
  language?: string;
  /**
   * Whether the request came over HTTPS, where the SDK can tell: a TLS
   * socket, or a forwarding proto header. Absent when it cannot. A browser
   * sends Fetch Metadata only to a secure origin.
   */
  secure?: boolean;
}

const LANGUAGE_TAG = /^[A-Za-z]{1,8}(?:-[A-Za-z0-9]{1,8})*$/;

/**
 * The first language tag of an `Accept-Language` value (`en-US,en;q=0.9`
 * gives `en-US`), as sent; null for none, for `*` and for a tag that is not
 * well formed or is longer than `BROWSER_LANGUAGE_MAX_LENGTH`.
 */
export function firstLanguageTag(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const first = value.split(',')[0]!.split(';')[0]!.trim();
  return first.length <= BROWSER_LANGUAGE_MAX_LENGTH && LANGUAGE_TAG.test(first) ? first : null;
}

/**
 * The facts an SDK sends, from a reader of the request's headers by
 * lower-case name and whether the request was secure, where known.
 */
export function browserHeaderFacts(
  header: (name: string) => string | undefined,
  secure?: boolean
): BrowserHeaderFacts {
  const present = NAVIGATION_HEADERS.filter((name) => {
    const v = header(name);
    return typeof v === 'string';
  });
  const out: BrowserHeaderFacts = { present };
  const language = firstLanguageTag(header('accept-language'));
  if (language) {
    out.language = language;
  }
  if (secure !== undefined) {
    out.secure = secure;
  }
  return out;
}

/** The facts as stored, when they are well formed; else null. */
export function readBrowserHeaders(value: unknown): BrowserHeaderFacts | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null;
  }
  const v = value as Record<string, unknown>;
  if (!Array.isArray(v.present) || !v.present.every(isNavigationHeader)) {
    return null;
  }
  if (v.language !== undefined && firstLanguageTag(v.language) !== v.language) {
    return null;
  }
  if (v.secure !== undefined && typeof v.secure !== 'boolean') {
    return null;
  }
  const out: BrowserHeaderFacts = {
    present: NAVIGATION_HEADERS.filter((h) => (v.present as unknown[]).includes(h)),
  };
  if (typeof v.language === 'string') {
    out.language = v.language;
  }
  if (typeof v.secure === 'boolean') {
    out.secure = v.secure;
  }
  return out;
}

/**
 * The first browser version that sends each, by family (plan 29 Q1, the
 * founder, 13 December 2026): Fetch Metadata from Chromium 80, Firefox 90
 * and Safari 16.4; `Sec-CH-UA` from Chromium 89.
 */
export const FETCH_METADATA_SINCE = { chromium: 80, firefox: 90, safari: [16, 4] } as const;
export const SEC_CH_UA_SINCE = { chromium: 89 } as const;

/** What a User-Agent's browser is expected to send on a page load. */
export interface NavigationExpectation {
  fetchMetadata: boolean;
  secChUa: boolean;
}

const NONE: NavigationExpectation = { fetchMetadata: false, secChUa: false };

/**
 * What a browser named by its User-Agent sends on a page load over HTTPS.
 * Chromium is read from `Chrome/` or `Chromium/` (Edge, Opera and Samsung
 * Internet carry it); Firefox from `Firefox/`; Safari from `Version/` beside
 * `Safari/` with no Chromium token. A browser on iOS other than Safari
 * (`CriOS`, `FxiOS`, `EdgiOS`) runs WebKit under its own version, so nothing
 * is expected of it. Anything else expects nothing.
 */
export function navigationExpectation(userAgent: unknown): NavigationExpectation {
  if (typeof userAgent !== 'string' || !userAgent.startsWith('Mozilla/')) {
    return NONE;
  }
  if (/\b(?:CriOS|FxiOS|EdgiOS|OPiOS)\//.test(userAgent)) {
    return NONE;
  }
  const chromium = /\b(?:Chrome|Chromium)\/(\d+)\./.exec(userAgent);
  if (chromium) {
    const major = Number(chromium[1]);
    return {
      fetchMetadata: major >= FETCH_METADATA_SINCE.chromium,
      secChUa: major >= SEC_CH_UA_SINCE.chromium,
    };
  }
  const firefox = /\bFirefox\/(\d+)\./.exec(userAgent);
  if (firefox) {
    return { fetchMetadata: Number(firefox[1]) >= FETCH_METADATA_SINCE.firefox, secChUa: false };
  }
  const safari = /\bVersion\/(\d+)(?:\.(\d+))?.*\bSafari\//.exec(userAgent);
  if (safari) {
    const [major, minor] = [Number(safari[1]), Number(safari[2] ?? 0)];
    const [m, n] = FETCH_METADATA_SINCE.safari;
    return { fetchMetadata: major > m || (major === m && minor >= n), secChUa: false };
  }
  return NONE;
}

/** True for a `GET` whose `Accept` asks for a page (`text/html`). */
export function isPageLoad(method: unknown, accept: unknown): boolean {
  return (
    typeof method === 'string' &&
    method.toUpperCase() === 'GET' &&
    typeof accept === 'string' &&
    /\btext\/html\b/i.test(accept)
  );
}

/**
 * Whether a request is a browser's name without a browser's headers (D378):
 * `missing` unless all three Fetch Metadata headers arrived, or, for a
 * Chromium of 89 and later, `Sec-CH-UA` did. From what was stored, or
 * `not_read` with why:
 *
 *   - `not_sent`: the SDK sent no presence facts;
 *   - `not_passed`: the source has not passed a `Sec-Fetch-*` header in the
 *     guard's period, so their absence says nothing (`headersGuard`);
 *   - `not_secure`: the request came over plain HTTP;
 *   - `not_page_load`: not a `GET` for a page;
 *   - `not_expected`: the User-Agent names no browser that sends them.
 */
export type BrowserHeadersReading = 'missing' | 'present' | `not_read:${NotReadBecause}`;
export type NotReadBecause =
  | 'not_sent'
  | 'not_passed'
  | 'not_secure'
  | 'not_page_load'
  | 'not_expected';

export function readBrowserHeadersMissing(input: {
  userAgent: unknown;
  method: unknown;
  accept: unknown;
  secChUa: unknown;
  headers: BrowserHeaderFacts | null;
  headersGuard: boolean | undefined;
}): BrowserHeadersReading {
  if (!input.headers) {
    return 'not_read:not_sent';
  }
  if (input.headersGuard !== true) {
    return 'not_read:not_passed';
  }
  if (input.headers.secure === false) {
    return 'not_read:not_secure';
  }
  if (!isPageLoad(input.method, input.accept)) {
    return 'not_read:not_page_load';
  }
  const expected = navigationExpectation(input.userAgent);
  if (!expected.fetchMetadata) {
    return 'not_read:not_expected';
  }
  // A browser's page load carries all three; an HTTP client may add one of its own (Node's
  // fetch adds `Sec-Fetch-Mode: cors`), so only the whole set says a browser sent it.
  const allFetchMetadata = FETCH_METADATA_HEADERS.every((h) => input.headers!.present.includes(h));
  const secChUa = typeof input.secChUa === 'string' && input.secChUa.length > 0;
  const missing = !allFetchMetadata && (!expected.secChUa || !secChUa);
  return missing ? 'missing' : 'present';
}

/** The key the SDK's mark travels under: it served the browser tag in this response (D379). */
export const TAG_SERVED_KEY = 'tagServed';

/** The key the ingest step's marks are stored under. A sender's value is replaced. */
export const CLIENT_MARKS_KEY = 'clientMarks';

/** How long a source counts as passing the navigation headers after it last sent one (Q1). */
export const HEADERS_GUARD_DAYS = 7;

/** What the ingest step worked out about the client when it stored the event. */
export interface ClientMarks {
  /** The source sent all three `Sec-Fetch-*` headers on a request in the last `HEADERS_GUARD_DAYS` days (D378). */
  headersGuard: boolean;
  /**
   * The same client was served the tag on a page within the borrow window,
   * and this request carries no tag cookie (D379). Absent where it was not
   * worked out: a tag event, or an event of a browser that carries the cookie.
   */
  tagNotReported?: boolean;
  /** The kind a person gave the client's product token, where one is recorded (D370, D377). */
  clientKind?: ClientKind;
}

/** The marks as stored, when they are well formed; else null. */
export function readClientMarks(value: unknown): ClientMarks | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null;
  }
  const v = value as Record<string, unknown>;
  if (typeof v.headersGuard !== 'boolean') {
    return null;
  }
  if (v.tagNotReported !== undefined && typeof v.tagNotReported !== 'boolean') {
    return null;
  }
  if (v.clientKind !== undefined && !isClientKind(v.clientKind)) {
    return null;
  }
  const out: ClientMarks = { headersGuard: v.headersGuard };
  if (typeof v.tagNotReported === 'boolean') {
    out.tagNotReported = v.tagNotReported;
  }
  if (isClientKind(v.clientKind)) {
    out.clientKind = v.clientKind;
  }
  return out;
}
