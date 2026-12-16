// Copied from AgentCredia's contract (packages/contract/src/user-agent.ts) at release.
// Change it there, not here.

/**
 * The reduced user agent of the monthly visitor code (plan 06 B3; D172,
 * D173, D99, D113).
 *
 * The monthly code is made from an address and a reduced user agent: the
 * browser family and the operating system family, with no versions, as
 * `browser|os` (`chrome|macos`, `safari|ios`, `other|other`). Both come from
 * the short closed lists below; anything not on a list is `other`. The
 * reader is fixed, never a general parser, and reads nothing from a string
 * longer than `USER_AGENT_READ_MAX_LENGTH` (D99): such a string is
 * `other|other`.
 *
 * Why closed lists and no versions (D172): browsers ship a new major version
 * about every four weeks, so a version would count one person twice in a
 * month; and one address can make only as many codes as there are pairs,
 * however it changes its string, so it cannot inflate a customer's count.
 *
 * One reader for every sender: a server's request (`facts.headers
 * ['user-agent']`) and a tag event (its reduced form on the queue message,
 * D173) go through `reduceUserAgent`, so the first page request and the
 * tag's page view of the same page give the same code.
 *
 * The reader has a version (`USER_AGENT_READER_VERSION`), stored with a
 * company's monthly key: a change to the lists or the rules is a new
 * version, and applies from a company's next usage month, never inside one.
 * The lists only grow: a family is never renamed or reused.
 *
 * This is for the count only (D173): it is no signal of the tag (D160) and
 * no input to classification.
 */

/** The reader's version: a change to the lists or the rules below is a new one (D172). */
export const USER_AGENT_READER_VERSION = 1;

/** The longest user agent read; a longer one is `other|other` (D99). */
export const USER_AGENT_READ_MAX_LENGTH = 512;

/** The browser families (D172). Append only. */
export const BROWSER_FAMILIES = [
  'chrome',
  'edge',
  'firefox',
  'safari',
  'opera',
  'samsung',
  'other',
] as const;
export type BrowserFamily = (typeof BROWSER_FAMILIES)[number];

/** The operating system families (D172). Append only. */
export const OS_FAMILIES = [
  'windows',
  'macos',
  'ios',
  'android',
  'linux',
  'chromeos',
  'other',
] as const;
export type OsFamily = (typeof OS_FAMILIES)[number];

/** A reduced user agent: `browser|os`. */
export type ReducedUserAgent = `${BrowserFamily}|${OsFamily}`;

/** The reduced form of a user agent that says nothing we read. */
export const UNKNOWN_USER_AGENT: ReducedUserAgent = 'other|other';

// The browser's product token, tried in this order: the browsers built on
// Chrome name their own token before `Chrome/`, and Safari's `Safari/` is on
// every browser built on WebKit or Chrome, so it is last and needs `Version/`.
const BROWSER_RULES: ReadonlyArray<readonly [BrowserFamily, RegExp]> = [
  ['edge', /\b(?:Edg|EdgA|EdgiOS|Edge)\//],
  ['opera', /\b(?:OPR|OPiOS|Opera)\//],
  ['samsung', /\bSamsungBrowser\//],
  ['firefox', /\b(?:Firefox|FxiOS)\//],
  ['chrome', /\b(?:Chrome|CriOS|Chromium)\//],
  ['safari', /\bVersion\/[\d.]+.*\bSafari\//],
];

// The system, tried in this order: iOS and Android before the desktop names
// their strings also carry (`like Mac OS X`, `Linux`).
const OS_RULES: ReadonlyArray<readonly [OsFamily, RegExp]> = [
  ['ios', /\b(?:iPhone|iPad|iPod)\b/],
  ['android', /\bAndroid\b/],
  ['chromeos', /\bCrOS\b/],
  ['windows', /\bWindows\b/],
  ['macos', /\bMacintosh\b|\bMac OS X\b/],
  ['linux', /\bLinux\b/],
];

function firstMatch<F extends string>(
  ua: string,
  rules: ReadonlyArray<readonly [F, RegExp]>,
  other: F
): F {
  for (const [family, rule] of rules) {
    if (rule.test(ua)) {
      return family;
    }
  }
  return other;
}

/**
 * The reduced form of a user agent (D172): `browser|os` from the closed
 * lists, `other` where neither list knows it, and `other|other` for anything
 * that is not a string or is longer than `USER_AGENT_READ_MAX_LENGTH`.
 */
export function reduceUserAgent(userAgent: unknown): ReducedUserAgent {
  if (
    typeof userAgent !== 'string' ||
    userAgent.length === 0 ||
    userAgent.length > USER_AGENT_READ_MAX_LENGTH
  ) {
    return UNKNOWN_USER_AGENT;
  }
  const browser = firstMatch<BrowserFamily>(userAgent, BROWSER_RULES, 'other');
  const os = firstMatch<OsFamily>(userAgent, OS_RULES, 'other');
  return `${browser}|${os}`;
}

/** True for a value of the reduced form, as a queue message carries it. */
export function isReducedUserAgent(value: unknown): value is ReducedUserAgent {
  if (typeof value !== 'string') {
    return false;
  }
  const [browser, os, extra] = value.split('|');
  return (
    extra === undefined &&
    (BROWSER_FAMILIES as readonly string[]).includes(browser ?? '') &&
    (OS_FAMILIES as readonly string[]).includes(os ?? '')
  );
}
