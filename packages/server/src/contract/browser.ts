// Copied from AgentCredia's contract (packages/contract/src/browser.ts) at release.
// Change it there, not here.

/**
 * The browser as the record shows it (plan 19 C2; D312; R20 section 7): its
 * engine, the browser product on a longer list than the monthly code's, the
 * product it runs inside (its origin: an in-app browser, an AI app) and how
 * that origin is known.
 *
 * Display only. This is what the client said, shown as said (D220): it is no
 * check. The monthly visitor code keeps its own short lists and reader
 * (`reduceUserAgent`, D172), untouched, so no visitor count moves.
 *
 * Two inputs:
 *
 *   - the `User-Agent`, read by R20 section 7.3's ordered list, the first
 *     match winning, a product's own token before the tokens it copies;
 *   - the low-entropy `Sec-CH-UA` header, when a Chromium browser sent it,
 *     read by brand name, never by position, with the GREASE brand left out.
 *     A brand names the product where the user agent says only Chrome.
 *
 * Every list here is append only: a value is never renamed or reused.
 */

import { stripControlCharacters } from './text.js';
import { USER_AGENT_READ_MAX_LENGTH } from './user-agent.js';

/** The rendering engines. Every iOS browser is WebKit. */
export const ENGINES = ['blink', 'webkit', 'gecko', 'other'] as const;
export type Engine = (typeof ENGINES)[number];

/** The browser products the record names (R20 section 7.1). Append only. */
export const BROWSERS = [
  'chrome',
  'edge',
  'firefox',
  'safari',
  'opera',
  'samsung',
  'brave',
  'vivaldi',
  'opera_gx',
  'yandex',
  'duckduckgo',
  'uc',
  'whale',
  'huawei',
  'miui',
  'silk',
  'ecosia',
  'firefox_focus',
  'chromium',
  'headless_chrome',
  'electron',
  'android_webview',
  'ios_webview',
  'edge_webview2',
  'other',
] as const;
export type Browser = (typeof BROWSERS)[number];

/**
 * The products a browser runs inside (R20 section 7.1). `chatgpt_desktop`
 * and `comet` are known only from the browser tag's markers (plan 19 C6);
 * the others from the user agent. Append only.
 */
export const BROWSER_ORIGINS = [
  'facebook',
  'messenger',
  'instagram',
  'tiktok',
  'snapchat',
  'pinterest',
  'x',
  'linkedin',
  'wechat',
  'line',
  'telegram',
  'google_app',
  'whatsapp',
  'claude_desktop',
  'chatgpt_desktop',
  'comet',
] as const;
export type BrowserOrigin = (typeof BROWSER_ORIGINS)[number];

/**
 * The origins that are an app's own browser (D312, D327's Medium (c)): a
 * social or messaging app showing a page inside itself. Append only.
 */
export const IN_APP_BROWSERS = [
  'facebook',
  'messenger',
  'instagram',
  'tiktok',
  'snapchat',
  'pinterest',
  'x',
  'linkedin',
  'wechat',
  'line',
  'telegram',
  'google_app',
  'whatsapp',
] as const satisfies readonly BrowserOrigin[];

/**
 * The origins that are an AI browser (D312, D313, D356): a product a person
 * and an agent share. Append only.
 */
export const AI_BROWSERS = [
  'claude_desktop',
  'chatgpt_desktop',
  'comet',
] as const satisfies readonly BrowserOrigin[];

/** The kinds of Browser origin a rule reads (plan 22 C1): an app's own browser, or an AI browser. */
export const ORIGIN_KINDS = ['in_app', 'ai_browser'] as const;
export type OriginKind = (typeof ORIGIN_KINDS)[number];

/** The kind of a Browser origin, or null for none. */
export function originKindOf(origin: BrowserOrigin | null | undefined): OriginKind | null {
  if (!origin) {
    return null;
  }
  if ((IN_APP_BROWSERS as readonly string[]).includes(origin)) {
    return 'in_app';
  }
  if ((AI_BROWSERS as readonly string[]).includes(origin)) {
    return 'ai_browser';
  }
  return null;
}

/**
 * The origins whose tag marker the lab has confirmed on that product (plan
 * 19 C8; D356's Q6). A marker the tag found counts toward a level only for
 * an origin listed here; a user agent or a brand counts from the start.
 * Empty until C8's run; an origin is appended when the lab confirms it.
 */
export const TAG_MARKER_CONFIRMED_ORIGINS: readonly BrowserOrigin[] = [];

/** How an origin is known: a token in the user agent, a client hint brand, or a marker the tag found. */
export const ORIGIN_BASES = ['user_agent', 'brand', 'tag_marker'] as const;
export type OriginBasis = (typeof ORIGIN_BASES)[number];

/**
 * The kind of a Browser origin as a rule may read it (D356's Q6), or null: a
 * user agent or a brand counts from the start, and a marker the tag found
 * counts only for an origin in `TAG_MARKER_CONFIRMED_ORIGINS`.
 */
export function countedOriginKindOf(
  origin: BrowserOrigin | null | undefined,
  basis: OriginBasis | null | undefined
): OriginKind | null {
  const kind = originKindOf(origin);
  if (!kind || !basis) {
    return null;
  }
  if (basis === 'tag_marker' && !TAG_MARKER_CONFIRMED_ORIGINS.includes(origin!)) {
    return null;
  }
  return kind;
}

/** The browser as the record shows it. */
export interface BrowserDetail {
  engine: Engine;
  browser: Browser;
  /** The token's version, where the product's own token carries one. */
  version: string | null;
  origin: BrowserOrigin | null;
  originBasis: OriginBasis | null;
}

/** The longest `Sec-CH-UA` header read; a longer one is not read (D99). */
export const BRANDS_READ_MAX_LENGTH = 512;

/**
 * The brand names of a `Sec-CH-UA` header (`"Chromium";v="158", ...`), in
 * order, the GREASE brand left out, or null when the header is absent, too
 * long or names none.
 */
export function brandsOf(header: unknown): string[] | null {
  if (typeof header !== 'string' || header.length === 0 || header.length > BRANDS_READ_MAX_LENGTH) {
    return null;
  }
  const names: string[] = [];
  for (const m of header.matchAll(/"([^"]{1,64})"\s*;\s*v\s*=\s*"[^"]{0,32}"/g)) {
    const name = m[1]!.trim();
    // GREASE: "Not.A/Brand", "Not:A-Brand", "Not A(Brand" and the like.
    if (!/^not.a.brand$/i.test(name.replace(/[^A-Za-z]/g, '.').replace(/\.+/g, '.'))) {
      names.push(name);
    }
  }
  return names.length > 0 ? names : null;
}

/** The request header the brands travel in, lower case. */
export const SEC_CH_UA_HEADER = 'sec-ch-ua';

/** A `Sec-CH-UA` header as it is kept: 1 to `BRANDS_READ_MAX_LENGTH` characters, cleaned, else null (D99). */
export function keptSecChUa(value: unknown): string | null {
  if (typeof value !== 'string' || value.length === 0 || value.length > BRANDS_READ_MAX_LENGTH) {
    return null;
  }
  // A header a client wrote: cleaned as every sender's text is (D99).
  return stripControlCharacters(value) || null;
}

const readable = (ua: unknown): ua is string =>
  typeof ua === 'string' && ua.length > 0 && ua.length <= USER_AGENT_READ_MAX_LENGTH;

/** The longest version kept, in characters (as `client.ts`). */
const VERSION_MAX_LENGTH = 24;

/** In-app origins, Messenger before Facebook (R20 section 7.3 step 3). They set the origin only. */
const IN_APP: ReadonlyArray<readonly [BrowserOrigin, RegExp]> = [
  ['messenger', /FBAN\/MessengerForiOS|FB_IAB\/MESSENGER/],
  ['facebook', /\bFBAN\/|\bFB_IAB\/|\bFBAV\//],
  ['instagram', /\bInstagram [\d.]+/],
  ['tiktok', /\bmusical_ly|\bBytedanceWebview\/|\btrill_\d/],
  ['snapchat', /\bSnapchat\/[\d.]+/],
  ['pinterest', /\[Pinterest\/|\bPinterest for Android\//],
  ['x', /\bTwitter for iP(?:hone|ad)\b|\bTwitterAndroid\b/],
  ['linkedin', /\[LinkedInApp\]/],
  ['wechat', /\bMicroMessenger\//],
  ['line', /\bLine\/[\d.]+/],
  ['telegram', /\bTelegram-Android\//],
  ['google_app', /\bGSA\/[\d.]+/],
  ['whatsapp', /\bWA4A\/|\bWAiOS\//],
];

/** The browser products by their own token, in R20 section 7.3's order (steps 5 to 18). */
const BY_TOKEN: ReadonlyArray<readonly [Browser, RegExp]> = [
  ['edge_webview2', /\bEdgW\/([\d.]+)/],
  ['edge', /\b(?:Edg|EdgA|EdgiOS|Edge)\/([\d.]+)/],
  ['opera_gx', /\bOPX\/([\d.]+)/],
  ['opera', /\b(?:OPR|OPiOS|Opera)\/([\d.]+)/],
  ['samsung', /\bSamsungBrowser\/([\d.]+)/],
  ['yandex', /\b(?:YaBrowser|YaSearchBrowser)\/([\d.]+)/],
  ['whale', /\bWhale\/([\d.]+)/],
  ['vivaldi', /\bVivaldi\/([\d.]+)/],
  ['duckduckgo', /\b(?:Ddg|DuckDuckGo)\/([\d.]+)/],
  ['uc', /\bUCBrowser\/([\d.]+)|\bUCWEB|\bUCMobile/],
  ['huawei', /\bHuaweiBrowser\/([\d.]+)|\bHBPC\/([\d.]+)/],
  ['miui', /\bMiuiBrowser\/([\d.]+)/],
  ['silk', /\bSilk\/([\d.]+)/],
  ['ecosia', /\bEcosia (?:ios|android)@([\d.]+)/],
  // Brave on iOS ends its Safari user agent in `Brave` or `Brave/<v>`; on other systems it says nothing.
  ['brave', /\bBrave(?:\/([\d.]+))?\s*$/],
  ['firefox_focus', /\b(?:Focus|Klar)\/([\d.]+)/],
  ['firefox', /\b(?:Firefox|FxiOS)\/([\d.]+)/],
];

/** Brands that name the product, by name (R20 section 7.3, "Then brands override"). */
const BY_BRAND: ReadonlyArray<readonly [Browser, RegExp]> = [
  ['brave', /^Brave$/i],
  ['edge', /^Microsoft Edge$/i],
  ['opera_gx', /^Opera GX$/i],
  ['opera', /^Opera$/i],
  ['samsung', /^Samsung (?:Browser|Internet)$/i],
  ['yandex', /^(?:YaBrowser|Yandex)$/i],
  ['headless_chrome', /^HeadlessChrome$/i],
  ['chrome', /^Google Chrome$/i],
];

const isIos = (ua: string) => /\b(?:iPhone|iPad|iPod)\b/.test(ua);

function engineOf(ua: string, browser: Browser): Engine {
  if (isIos(ua)) {
    return 'webkit';
  }
  if (browser === 'firefox' || browser === 'firefox_focus' || /\bGecko\/\d/.test(ua)) {
    return /\bAppleWebKit\//.test(ua) ? 'blink' : 'gecko';
  }
  if (/\b(?:Chrome|Chromium|HeadlessChrome|CriOS)\//.test(ua) || browser === 'android_webview') {
    return 'blink';
  }
  if (/\bAppleWebKit\//.test(ua)) {
    return 'webkit';
  }
  return 'other';
}

/**
 * The browser a user agent and its brands name, or null for a string that is
 * not read (not a string, empty, or longer than the reader's limit, D99). A
 * client that names itself after `compatible;` and no browser token (a
 * crawler, a library) is `other`; its own name is `client.ts`'s `product`.
 */
export function browserOf(userAgent: unknown, secChUa?: unknown): BrowserDetail | null {
  if (!readable(userAgent)) {
    return null;
  }
  const ua = userAgent;
  const brands = brandsOf(secChUa);

  let origin: BrowserOrigin | null = null;
  let originBasis: OriginBasis | null = null;
  for (const [o, re] of IN_APP) {
    if (re.test(ua)) {
      origin = o;
      originBasis = 'user_agent';
      break;
    }
  }
  // Claude's desktop app puts its own token before `Chrome/` (R20 section 4.1).
  if (!origin && /\bClaude\/[\d.]+ (?:[^ ]+ )*Chrome\//.test(ua)) {
    origin = 'claude_desktop';
    originBasis = 'user_agent';
  }

  let browser = 'other' as Browser;
  let version: string | null = null;
  const take = (b: Browser, re: RegExp) => {
    browser = b;
    const m = re.exec(ua);
    const v = m?.slice(1).find((x) => x !== undefined);
    version = v && v.length <= VERSION_MAX_LENGTH ? v.replace(/\.+$/, '') || null : null;
  };

  const token = BY_TOKEN.find(([, re]) => re.test(ua));
  if (/\bHeadlessChrome\//.test(ua)) {
    take('headless_chrome', /\bHeadlessChrome\/([\d.]+)/);
  } else if (/\bElectron\/[\d.]+/.test(ua)) {
    take('electron', /\bElectron\/([\d.]+)/);
  } else if (token) {
    take(token[0], token[1]);
  } else if (/;\s*wv\)/.test(ua) && /\bChrome\//.test(ua)) {
    take('android_webview', /\bChrome\/([\d.]+)/);
  } else if (/\bCriOS\//.test(ua)) {
    take('chrome', /\bCriOS\/([\d.]+)/);
  } else if (/\bChromium\//.test(ua)) {
    take('chromium', /\bChromium\/([\d.]+)/);
  } else if (/\bChrome\//.test(ua)) {
    take('chrome', /\bChrome\/([\d.]+)/);
  } else if (/\bVersion\/[\d.]+.*\bSafari\//.test(ua)) {
    take('safari', /\bVersion\/([\d.]+)/);
  } else if (isIos(ua) && /\bAppleWebKit\//.test(ua) && !/\bSafari\//.test(ua)) {
    browser = 'ios_webview';
  }

  // The brands name the product where the user agent says only Chrome.
  if (brands && (browser === 'chrome' || browser === 'chromium')) {
    const named = BY_BRAND.find(([, re]) => brands.some((b) => re.test(b)));
    if (named && named[0] !== 'chrome') {
      browser = named[0];
    } else if (!named && brands.some((b) => /^Chromium$/i.test(b))) {
      // A Chromium build with no product brand: Vivaldi, Dia, an unbranded build.
      browser = 'chromium';
    }
  }
  return { engine: engineOf(ua, browser), browser, version, origin, originBasis };
}

/**
 * Whether the operating system's version a user agent states is one its
 * browser freezes (R20 section 5.2): Chrome's `Windows NT 10.0` (Windows 10
 * and 11 alike), `Mac OS X 10_15_7` from Chrome, Safari and Firefox, Chrome's
 * `Android 10; K`, and Safari 26's iOS `18_6`. Such a version says nothing
 * about the machine and is shown as frozen, never as its version.
 */
export function osVersionFrozen(userAgent: unknown): boolean {
  if (!readable(userAgent)) {
    return false;
  }
  const ua = userAgent;
  if (/\bWindows NT 10\.0\b/.test(ua)) {
    return true;
  }
  if (/\bMac OS X 10[._]15(?:[._]7)?\b/.test(ua) && !isIos(ua)) {
    return true;
  }
  if (/\bAndroid 10; K\)/.test(ua)) {
    return true;
  }
  if (/\bOS 18_6(?:_\d+)? like Mac OS X\b/.test(ua) && /\bVersion\/(?:2[6-9]|[3-9]\d)\b/.test(ua)) {
    return true;
  }
  return false;
}
