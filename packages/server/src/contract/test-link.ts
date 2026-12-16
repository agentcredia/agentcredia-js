// Copied from AgentCredia's contract (packages/contract/src/test-link.ts) at release.
// Change it there, not here.

/**
 * A test link (D230): an address of the customer's own site that carries one
 * parameter of ours, `ac_link=<id>`, so the person who made it can find the
 * traffic that came through it. They make a link in the app, give it to an
 * agent or open it themselves, and filter Interactions by it.
 *
 * It is a mark for finding, and nothing more:
 *
 *   - **No evidence.** The engine never reads it, and it changes no result,
 *     count, bill, policy or decision. Anyone who holds the link can use it.
 *   - **It says which link, never who.** One link can be opened by several
 *     clients (an agent's fetcher, its browser, a crawler that comes back,
 *     the person who clicks it in an answer). Each row's own result and
 *     client tell them apart.
 *   - **The one parameter the SDKs read from a query string** (D99 otherwise
 *     holds: the path is sent without its query). Only this name is looked
 *     for, and only a value of the ID's exact shape is taken; nothing else
 *     of the query is read, kept or sent.
 *
 * How it travels: the server SDK and the browser tag put the ID on the
 * event of the request or page view whose address carried it
 * (`facts.testLink`). On our side an ID is kept only when it is a live link
 * of the same app. A session that is one browser or one of the customer's
 * own sessions then carries it to its later interactions
 * (`carriesTestLink`); any other session holds several actors, so there
 * only the requests that carried the parameter are marked.
 */

import type { ActorEvent } from './envelope.js';
import type { SessionKeyKind } from './session.js';

/** The query parameter a test link carries. */
export const TEST_LINK_PARAM = 'ac_link';

/** The facts key the ID travels under, on a `request` or a `page_view`. */
export const TEST_LINK_FACTS_KEY = 'testLink';

/** A test link's ID: made by us, random, lower case. */
export const TEST_LINK_ID_PREFIX = 'tl_';
/** The characters after the prefix. */
export const TEST_LINK_ID_BODY_LENGTH = 24;
/** The characters of the body: lower-case letters, then digits. A function, so a bundle that never asks drops it. */
export function testLinkIdAlphabet(): string {
  let out = '';
  for (const [first, last] of [
    ['a', 'z'],
    ['0', '9'],
  ] as const) {
    for (let c = first.charCodeAt(0); c <= last.charCodeAt(0); c += 1) {
      out += String.fromCharCode(c);
    }
  }
  return out;
}
export const TEST_LINK_ID_PATTERN = /^tl_[a-z0-9]{24}$/;

export function isTestLinkId(value: unknown): value is string {
  return typeof value === 'string' && TEST_LINK_ID_PATTERN.test(value);
}

/** How long a link works, in days: the choices, and the one taken when none is named. */
export const TEST_LINK_DAYS = [1, 7, 30] as const;
export type TestLinkDays = (typeof TEST_LINK_DAYS)[number];
export const TEST_LINK_DEFAULT_DAYS: TestLinkDays = 7;

/** The longest note a person gives a link, and the longest path it opens. */
export const TEST_LINK_LABEL_MAX = 80;
export const TEST_LINK_PATH_MAX = 512;

/** The most links of one app that work at a time. */
export const TEST_LINKS_PER_APP_MAX = 100;

/** What an SDK or the tag reports: the link's ID. */
export interface TestLinkFacts {
  id: string;
}

/**
 * The test link ID in a query string, or null. `search` is a query with or
 * without its `?`, and may be followed by a fragment. Only `ac_link` is
 * looked for, and its value is taken only when it has the ID's exact shape
 * (which needs no decoding); the first one wins.
 */
export function testLinkIdOfQuery(search: string | null | undefined): string | null {
  if (typeof search !== 'string' || search.length < TEST_LINK_PARAM.length + 1) {
    return null;
  }
  const hash = search.indexOf('#');
  const query = (hash < 0 ? search : search.slice(0, hash)).replace(/^\?/, '');
  for (const pair of query.split('&')) {
    if (pair.startsWith(`${TEST_LINK_PARAM}=`)) {
      const value = pair.slice(TEST_LINK_PARAM.length + 1);
      return isTestLinkId(value) ? value : null;
    }
  }
  return null;
}

/**
 * The test link ID of a request target or a whole URL (`/pricing?ac_link=...`,
 * `https://shop.example/?ac_link=...`), or null.
 */
export function testLinkIdOfUrl(url: string | null | undefined): string | null {
  if (typeof url !== 'string') {
    return null;
  }
  // A fragment is no part of the query, wherever a `?` stands in it.
  const hash = url.indexOf('#');
  const before = hash < 0 ? url : url.slice(0, hash);
  const at = before.indexOf('?');
  return at < 0 ? null : testLinkIdOfQuery(before.slice(at));
}

/** The fact as stored, or null for anything else. */
export function readTestLink(raw: unknown): TestLinkFacts | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return null;
  }
  const id = (raw as Record<string, unknown>).id;
  return isTestLinkId(id) ? { id } : null;
}

/** The test link ID an event reports, or null. */
export function testLinkOf(event: Pick<ActorEvent, 'facts'>): string | null {
  return (
    readTestLink((event.facts as Record<string, unknown> | undefined)?.[TEST_LINK_FACTS_KEY])?.id ??
    null
  );
}

/**
 * The sessions that carry a link to their later interactions: one browser,
 * or one of the customer's own sessions. A session keyed by a declared name,
 * an API key, an account or a verified agent can hold several actors, so it
 * carries none.
 */
export const TEST_LINK_SESSION_KEY_KINDS = [
  'browser',
  'customer_session',
] as const satisfies readonly SessionKeyKind[];

export function carriesTestLink(keyKind: unknown): boolean {
  return (
    typeof keyKind === 'string' &&
    (TEST_LINK_SESSION_KEY_KINDS as readonly string[]).includes(keyKind)
  );
}

const THIS_MACHINE = /^(?:localhost|127\.0\.0\.1|\[::1\]|[a-z0-9.-]+\.localhost)(?::\d+)?$/i;

/**
 * The address a person is given: the site's page with the parameter added.
 * `path` starts with `/` and may hold a query and a fragment of its own.
 */
export function testLinkUrl(host: string, path: string, id: string): string {
  const hash = path.indexOf('#');
  const before = hash < 0 ? path : path.slice(0, hash);
  const fragment = hash < 0 ? '' : path.slice(hash);
  const joiner = before.includes('?') ? '&' : '?';
  // A site on this machine is reached without TLS; every other one with it.
  const scheme = THIS_MACHINE.test(host) ? 'http' : 'https';
  return `${scheme}://${host}${before}${joiner}${TEST_LINK_PARAM}=${id}${fragment}`;
}

/**
 * A path a link may open, or the problem with it: it starts with one `/`
 * (never `//host`), holds no space or control character, does not already
 * carry our parameter, and is no longer than `TEST_LINK_PATH_MAX`.
 */
export function testLinkPathProblem(path: unknown): 'not_a_path' | 'too_long' | 'has_link' | null {
  if (typeof path !== 'string' || !/^\/(?!\/)[\x21-\x7e]*$/.test(path)) {
    return 'not_a_path';
  }
  if (path.length > TEST_LINK_PATH_MAX) {
    return 'too_long';
  }
  if (new RegExp(`[?&]${TEST_LINK_PARAM}=`).test(path)) {
    return 'has_link';
  }
  return null;
}
