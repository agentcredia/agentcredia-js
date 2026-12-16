// Copied from AgentCredia's contract (packages/contract/src/browser-version-age.ts) at release.
// Change it there, not here.

/**
 * A browser version far behind the release of its day (plan 30 row D2; D385):
 * a supporting sign of automation, never decisive. A browser that updates
 * itself is rarely a year behind; a client with a User-Agent copied once and
 * never changed often is (plan 30's research-old-versions.md).
 *
 * Read from the User-Agent's major version and the day the request was
 * received, against each major's first stable date, so a replay reads what
 * the request read: past dates never change, and a major newer than the
 * table is never stale.
 *
 *   - Chrome and Edge (and a browser that names only Chrome's token): more
 *     than twelve months behind. Never a major that was the last for an
 *     operating system (UA reduction hides the real system), never an in-app
 *     browser, a WebView, an Electron app or a Chromium browser with a
 *     schedule of its own (Samsung Internet, Yandex, UC, QQ, WeChat).
 *   - Firefox: the same; Extended Support Release majors never.
 *   - Safari, and every browser on iOS: never (tied to the system).
 */

/** How far behind, in months, a version is stale (the founder, 13 December 2026, plan 30 Q3). */
export const STALE_VERSION_MONTHS = 12;

/** Chromium majors' first stable dates, from Chromium Dash (fetched 13 December 2026). 82 was never released. */
export const CHROMIUM_STABLE_DATES: Readonly<Record<number, string>> = {
  80: '2020-02-04',
  81: '2020-04-07',
  83: '2020-05-19',
  84: '2020-07-14',
  85: '2020-08-25',
  86: '2020-10-06',
  87: '2020-11-17',
  88: '2021-01-19',
  89: '2021-03-02',
  90: '2021-04-13',
  91: '2021-05-25',
  92: '2021-07-20',
  93: '2021-08-31',
  94: '2021-09-21',
  95: '2021-10-19',
  96: '2021-11-16',
  97: '2022-01-04',
  98: '2022-02-01',
  99: '2022-03-01',
  100: '2022-03-29',
  101: '2022-04-26',
  102: '2022-05-24',
  103: '2022-06-21',
  104: '2022-08-02',
  105: '2022-08-30',
  106: '2022-09-27',
  107: '2022-10-25',
  108: '2022-11-29',
  109: '2023-01-10',
  110: '2023-02-07',
  111: '2023-03-07',
  112: '2023-04-04',
  113: '2023-05-02',
  114: '2023-05-30',
  115: '2023-07-18',
  116: '2023-08-15',
  117: '2023-09-12',
  118: '2023-10-10',
  119: '2023-10-31',
  120: '2023-12-05',
  121: '2024-01-23',
  122: '2024-02-20',
  123: '2024-03-19',
  124: '2024-04-16',
  125: '2024-05-14',
  126: '2024-06-11',
  127: '2024-07-23',
  128: '2024-08-20',
  129: '2024-09-17',
  130: '2024-10-15',
  131: '2024-11-12',
  132: '2025-01-14',
  133: '2025-02-04',
  134: '2025-03-04',
  135: '2025-04-01',
  136: '2025-04-29',
  137: '2025-05-27',
  138: '2025-06-24',
  139: '2025-08-05',
  140: '2025-09-02',
  141: '2025-09-30',
  142: '2025-10-28',
  143: '2025-12-02',
  144: '2026-01-13',
  145: '2026-02-10',
  146: '2026-03-10',
  147: '2026-04-07',
  148: '2026-05-05',
  149: '2026-06-02',
  150: '2026-06-30',
  151: '2026-07-28',
  152: '2026-08-25',
  153: '2026-09-08',
  154: '2026-09-22',
  155: '2026-10-06',
  156: '2026-10-20',
  157: '2026-11-03',
  158: '2026-11-17',
  159: '2026-12-08',
  160: '2027-01-05',
};

/** Firefox majors' release dates, from Mozilla's product details (fetched 13 December 2026). */
export const FIREFOX_RELEASE_DATES: Readonly<Record<number, string>> = {
  100: '2022-05-03',
  101: '2022-05-31',
  102: '2022-06-28',
  103: '2022-07-26',
  104: '2022-08-23',
  105: '2022-09-20',
  106: '2022-10-18',
  107: '2022-11-15',
  108: '2022-12-13',
  109: '2023-01-17',
  110: '2023-02-14',
  111: '2023-03-14',
  112: '2023-04-11',
  113: '2023-05-09',
  114: '2023-06-06',
  115: '2023-07-04',
  116: '2023-08-01',
  117: '2023-08-29',
  118: '2023-09-26',
  119: '2023-10-24',
  120: '2023-11-21',
  121: '2023-12-19',
  122: '2024-01-23',
  123: '2024-02-20',
  124: '2024-03-19',
  125: '2024-04-16',
  126: '2024-05-14',
  127: '2024-06-11',
  128: '2024-07-09',
  129: '2024-08-06',
  130: '2024-09-03',
  131: '2024-10-01',
  132: '2024-10-29',
  133: '2024-11-26',
  134: '2025-01-07',
  135: '2025-02-04',
  136: '2025-03-04',
  137: '2025-04-01',
  138: '2025-04-29',
  139: '2025-05-27',
  140: '2025-06-24',
  141: '2025-07-22',
  142: '2025-08-19',
  143: '2025-09-16',
  144: '2025-10-14',
  145: '2025-11-11',
  146: '2025-12-09',
  147: '2026-01-13',
  148: '2026-02-24',
  149: '2026-03-24',
  150: '2026-04-21',
  151: '2026-05-19',
  152: '2026-06-16',
  153: '2026-07-21',
  154: '2026-08-18',
  155: '2026-09-01',
  156: '2026-09-15',
  157: '2026-09-29',
  158: '2026-10-13',
  159: '2026-10-27',
  160: '2026-11-10',
  161: '2026-11-24',
  162: '2026-12-08',
};

/** Chromium majors that were the last for an operating system (Windows 7 and 8.1, old macOS, old Android). */
export const CHROMIUM_LAST_FOR_A_SYSTEM: readonly number[] = [
  106, 109, 116, 119, 125, 128, 137, 138, 150,
];

/** Firefox Extended Support Release majors. */
export const FIREFOX_ESR: readonly number[] = [115, 128, 140, 153];

/** Browsers whose engine follows a schedule of its own, or that run in another app or on iOS: never read. */
const NOT_READ =
  /; wv\)|\bElectron\/|\bSamsungBrowser\/|\bYaBrowser\/|\bUCBrowser\/|\bQQBrowser\/|\bMicroMessenger\/|\bHuaweiBrowser\/|\bMiuiBrowser\/|\bHeyTapBrowser\/|\bSilk\/|\bPuffin\/|\b(?:iPhone|iPad|iPod)\b|\bCriOS\/|\bFxiOS\/|\bEdgiOS\//;

const monthsBefore = (atMs: number, months: number): number => {
  const d = new Date(atMs);
  d.setUTCMonth(d.getUTCMonth() - months);
  return d.getTime();
};

function staleIn(
  table: Readonly<Record<number, string>>,
  exempt: readonly number[],
  major: number,
  atMs: number
): boolean {
  if (exempt.includes(major)) {
    return false;
  }
  const date = table[major];
  if (date === undefined) {
    // Older than the table is stale; newer than it, or a major never released, is not.
    return major < Math.min(...Object.keys(table).map(Number));
  }
  return Date.parse(`${date}T00:00:00Z`) < monthsBefore(atMs, STALE_VERSION_MONTHS);
}

/** What a User-Agent's browser version is, read against its day (plan 30 E1 shows it on the record). */
export interface BrowserVersionAge {
  browser: 'chromium' | 'firefox';
  major: number;
  /** The major's first stable date, or null for a major newer than the table or never released. */
  firstStable: string | null;
  /** Read as stale: more than a year behind, and not exempt. */
  stale: boolean;
  /** Why it is never stale, where it is exempt. */
  exempt: 'last_for_a_system' | 'extended_support' | null;
}

/**
 * The browser version a User-Agent names and how it reads on the day it was
 * received, or null for a browser this does not read (Safari, iOS, an in-app
 * browser, a WebView, Electron, a client that names no browser).
 */
export function browserVersionAge(
  userAgent: string | undefined,
  receivedAtMs: number
): BrowserVersionAge | null {
  if (typeof userAgent !== 'string' || !Number.isFinite(receivedAtMs) || NOT_READ.test(userAgent)) {
    return null;
  }
  const firefox = /\bFirefox\/(\d+)\./.exec(userAgent);
  const chromium = firefox ? null : /\b(?:Chrome|Edg)\/(\d+)\./.exec(userAgent);
  const m = firefox ?? chromium;
  if (!m) {
    return null;
  }
  const major = Number(m[1]);
  const table = firefox ? FIREFOX_RELEASE_DATES : CHROMIUM_STABLE_DATES;
  const exemptList = firefox ? FIREFOX_ESR : CHROMIUM_LAST_FOR_A_SYSTEM;
  return {
    browser: firefox ? 'firefox' : 'chromium',
    major,
    firstStable: table[major] ?? null,
    stale: staleIn(table, exemptList, major, receivedAtMs),
    exempt: exemptList.includes(major)
      ? firefox
        ? 'extended_support'
        : 'last_for_a_system'
      : null,
  };
}

/**
 * Whether a User-Agent names a browser version more than a year behind the
 * release of the day it was received. False for a browser this does not read.
 */
export function browserVersionStale(userAgent: string | undefined, receivedAtMs: number): boolean {
  return browserVersionAge(userAgent, receivedAtMs)?.stale === true;
}
