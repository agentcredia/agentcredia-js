// Copied from AgentCredia's contract (packages/contract/src/client.ts) at release.
// Change it there, not here.

/**
 * What a client says it is, for the screens (D220): its browser, operating
 * system and device class as its `User-Agent` states them, and the name and
 * version of the SDK or tag that reported the event.
 *
 * This is what the client said, shown as said. It is no check and no input
 * to classification (D36), and it is not the reader of the monthly visitor
 * code (`user-agent.ts`, D172), whose closed lists and version it borrows
 * and never changes.
 *
 * Two sources, kept apart:
 *
 *   - **A server's request** carries the request's own `User-Agent` header in
 *     its facts (`facts.headers['user-agent']`, G2). `readClient` reads the
 *     families, the versions the string states and the device class from it,
 *     when a screen asks.
 *   - **A tag's send** carries the browser's `User-Agent` on the request
 *     itself. The collector reduces it to the two families (D172) and a
 *     device class (`deviceClassOf`) and, since D221, passes the string
 *     too, length-limited; the ingest service keeps all four with the event
 *     under `CLIENT_FACTS_KEY`. It is kept there and not among the request
 *     headers, so classification does not read it (D173's open question
 *     stays open), and the monthly code still uses the reduced form only.
 *
 * The sender's own name and version (`agentcredia-server-node/0.0.1`,
 * `agentcredia-tag/0.0.1`) is kept under `SENDER_FACTS_KEY`: a server SDK
 * names itself in the `User-Agent` of its sends, and the tag in its
 * envelope (`SENDER_NAME_FIELD`).
 *
 * Both keys are ours to write: the ingest service removes a value a sender
 * put under either before it writes its own.
 */

import {
  USER_AGENT_READ_MAX_LENGTH,
  reduceUserAgent,
  BROWSER_FAMILIES,
  OS_FAMILIES,
  type BrowserFamily,
  type OsFamily,
} from './user-agent.js';
import { browserOf, keptSecChUa, osVersionFrozen, type BrowserDetail } from './browser.js';
import { SENDER_NAME_PATTERN } from './sender-counts.js';
import { stripControlCharacters } from './text.js';

/** The facts key the kept words of a tag send's user agent are stored under. */
export const CLIENT_FACTS_KEY = 'client';

/** The facts key the reporting SDK's or tag's name and version are stored under. */
export const SENDER_FACTS_KEY = 'sender';

/** The envelope field the tag names itself in, as `name/version` (`SENDER_NAME_PATTERN`). */
export const SENDER_NAME_FIELD = 'sdk';

/** The name the tag sends before its version. */
export const TAG_SENDER_NAME = 'agentcredia-tag';

/**
 * The device classes a user agent can state. `other` is anything that names
 * no device we read: a command-line client, a library, a crawler that sends
 * no platform. Append only.
 */
export const DEVICE_CLASSES = ['desktop', 'mobile', 'tablet', 'other'] as const;
export type DeviceClass = (typeof DEVICE_CLASSES)[number];

export function isDeviceClass(value: unknown): value is DeviceClass {
  return typeof value === 'string' && (DEVICE_CLASSES as readonly string[]).includes(value);
}

const readable = (ua: unknown): ua is string =>
  typeof ua === 'string' && ua.length > 0 && ua.length <= USER_AGENT_READ_MAX_LENGTH;

/**
 * The device class a user agent states. A tablet is named before a phone
 * (an Android tablet's string has no `Mobile`), and a desktop is whatever
 * names a desktop system and neither. A string longer than the reader's
 * limit, or not a string, is `other` (D99).
 */
export function deviceClassOf(userAgent: unknown): DeviceClass {
  if (!readable(userAgent)) {
    return 'other';
  }
  const android = /\bAndroid\b/.test(userAgent);
  const mobile = /\bMobi/.test(userAgent);
  if (/\biPad\b|\bTablet\b|\bKindle\b|\bSilk\//.test(userAgent) || (android && !mobile)) {
    return 'tablet';
  }
  if (/\b(?:iPhone|iPod)\b/.test(userAgent) || mobile) {
    return 'mobile';
  }
  if (/\bWindows\b|\bMacintosh\b|\bCrOS\b|\bX11\b|\bLinux\b/.test(userAgent)) {
    return 'desktop';
  }
  return 'other';
}

/**
 * What is kept of a tag send's user agent: its two families and device
 * class (D220) and, since D221, the string itself, length-limited (D99).
 */
export interface StoredClient {
  browser: BrowserFamily;
  os: OsFamily;
  device?: DeviceClass;
  userAgent?: string;
  /** The browser's `Sec-CH-UA` header, where it sent one, length-limited (plan 19 C3; D312). */
  secChUa?: string;
}

/**
 * A user agent as it is kept: a string of 1 to `USER_AGENT_READ_MAX_LENGTH`
 * characters, cleaned as every sender's text is (D99), else null. It is a
 * header a client wrote, read after the envelope was validated, so it is
 * cleaned here.
 */
export function keptUserAgent(value: unknown): string | null {
  if (!readable(value)) {
    return null;
  }
  return stripControlCharacters(value) || null;
}

/** The kept words as stored, when they are well formed; else null. */
export function readStoredClient(value: unknown): StoredClient | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null;
  }
  const v = value as Record<string, unknown>;
  if (
    !(BROWSER_FAMILIES as readonly unknown[]).includes(v.browser) ||
    !(OS_FAMILIES as readonly unknown[]).includes(v.os) ||
    (v.device !== undefined && !isDeviceClass(v.device)) ||
    (v.userAgent !== undefined && !readable(v.userAgent)) ||
    (v.secChUa !== undefined && keptSecChUa(v.secChUa) === null)
  ) {
    return null;
  }
  return {
    browser: v.browser as BrowserFamily,
    os: v.os as OsFamily,
    ...(v.device !== undefined ? { device: v.device as DeviceClass } : {}),
    ...(v.userAgent !== undefined ? { userAgent: v.userAgent as string } : {}),
    ...(v.secChUa !== undefined ? { secChUa: v.secChUa as string } : {}),
  };
}

/** The sender's name and version as stored (`{ name: 'agentcredia-tag/0.0.1' }`), or null. */
export function readStoredSender(value: unknown): string | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null;
  }
  const name = (value as Record<string, unknown>).name;
  return typeof name === 'string' && SENDER_NAME_PATTERN.test(name) ? name : null;
}

/** A sender's name when it has the shape of one (`name/version`), else null. */
export function senderNameOf(value: unknown): string | null {
  return typeof value === 'string' && SENDER_NAME_PATTERN.test(value) ? value : null;
}

/** The longest version read from a user agent, in characters. */
export const CLIENT_VERSION_MAX_LENGTH = 24;

/** A client other than a browser we know, by the product token it names. */
export interface ClientProduct {
  name: string;
  version: string | null;
}

/** A client as its user agent states it. */
export interface ClientView {
  /** `other` when the string names no browser on the list. */
  browser: BrowserFamily;
  browserVersion: string | null;
  /** `other` when the string names no system on the list. */
  os: OsFamily;
  osVersion: string | null;
  device: DeviceClass;
  /**
   * The product the string names for itself when that is not a listed
   * browser alone: `curl`, `python-requests`, or the token after
   * `compatible;` that crawlers and agents use. Null when it names none.
   */
  product: ClientProduct | null;
  /**
   * The browser on the record's longer list, its engine, and the product it
   * runs inside (plan 19 C2; D312), read from the user agent and, where a
   * Chromium browser sent it, the `Sec-CH-UA` header. `browser` above stays
   * the monthly code's family (D172).
   */
  detail: BrowserDetail;
  /** True when `osVersion` is a value the browser freezes (R20 section 5.2): shown as frozen. */
  osVersionFrozen: boolean;
}

// The token that carries each browser's own version, in `user-agent.ts`'s order.
const BROWSER_VERSION: Readonly<Partial<Record<BrowserFamily, RegExp>>> = {
  edge: /\b(?:Edg|EdgA|EdgiOS|Edge)\/([\d.]+)/,
  opera: /\b(?:OPR|OPiOS|Opera)\/([\d.]+)/,
  samsung: /\bSamsungBrowser\/([\d.]+)/,
  firefox: /\b(?:Firefox|FxiOS)\/([\d.]+)/,
  chrome: /\b(?:Chrome|CriOS|Chromium)\/([\d.]+)/,
  safari: /\bVersion\/([\d.]+)/,
};

// Windows states its kernel's version; 10.0 is Windows 10 and 11 alike.
const WINDOWS_NT: Readonly<Record<string, string>> = {
  '10.0': '10',
  '6.3': '8.1',
  '6.2': '8',
  '6.1': '7',
};

const cut = (v: string | undefined): string | null =>
  v && v.length <= CLIENT_VERSION_MAX_LENGTH ? v.replace(/\.+$/, '') || null : null;

function osVersionOf(ua: string, os: OsFamily): string | null {
  switch (os) {
    case 'windows': {
      const nt = /\bWindows NT ([\d.]+)/.exec(ua)?.[1];
      return nt ? (WINDOWS_NT[nt] ?? null) : null;
    }
    case 'macos':
      return cut(/\bMac OS X ([\d_.]+)/.exec(ua)?.[1]?.replaceAll('_', '.'));
    case 'ios':
      return cut(/\bOS ([\d_]+) like Mac OS X/.exec(ua)?.[1]?.replaceAll('_', '.'));
    case 'android':
      return cut(/\bAndroid ([\d.]+)/.exec(ua)?.[1]);
    default:
      return null;
  }
}

const PRODUCT_TOKEN = /^[A-Za-z0-9][A-Za-z0-9._+-]{0,59}$/;

function productOf(ua: string): ClientProduct | null {
  // What crawlers and agents put after `compatible;`, then a headless
  // browser's own token, then a first token that is not the `Mozilla/5.0`
  // every browser starts with.
  const m =
    /\bcompatible;\s*([A-Za-z0-9][A-Za-z0-9._+-]{0,59})(?:\/([\d][A-Za-z0-9._+-]*))?/.exec(ua) ??
    /\b(HeadlessChrome)\/([\d.]+)/.exec(ua) ??
    /^\s*([A-Za-z0-9][A-Za-z0-9._+-]{0,59})(?:\/([A-Za-z0-9._+-]+))?/.exec(ua);
  const name = m?.[1];
  // `MSIE` is how old Internet Explorer named itself after `compatible;`.
  if (!name || name === 'Mozilla' || name === 'MSIE' || !PRODUCT_TOKEN.test(name)) {
    return null;
  }
  return { name, version: cut(m?.[2]) };
}

/**
 * A client as its user agent states it, or null for a string that is not
 * read: not a string, empty, or longer than `USER_AGENT_READ_MAX_LENGTH`
 * (D99). Any client can send any string; this reads it and vouches for
 * nothing.
 */
export function readClient(userAgent: unknown, secChUa?: unknown): ClientView | null {
  if (!readable(userAgent)) {
    return null;
  }
  const detail = browserOf(userAgent, secChUa)!;
  const [browser, os] = reduceUserAgent(userAgent).split('|') as [BrowserFamily, OsFamily];
  const rule = BROWSER_VERSION[browser];
  return {
    browser,
    browserVersion: rule ? cut(rule.exec(userAgent)?.[1]) : null,
    os,
    osVersion: osVersionOf(userAgent, os),
    device: deviceClassOf(userAgent),
    product: productOf(userAgent),
    detail,
    osVersionFrozen: osVersionFrozen(userAgent),
  };
}
