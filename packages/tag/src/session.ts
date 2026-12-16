/**
 * The session (plan 05 D3; D123, D131, S4): one visit, from the first page
 * view to 30 minutes with no activity. The tag makes the session ID; it is
 * kept in the first-party cookie `SESSION_COOKIE` on the customer's main
 * domain, so a visit across `www` and `app` is one session, and separate
 * domains are separate sessions. It identifies no one across sessions.
 *
 * The main domain is found without a list of public suffixes: the tag writes
 * a short-lived probe cookie on each parent domain, shortest first, and keeps
 * the first the browser accepts (a browser refuses a public suffix such as
 * `co.uk`). On `localhost`, an address or a one-label host the cookie is the
 * host's own.
 *
 * The cookie holds the last activity's time beside the ID, so the 30 minutes
 * are judged by the page's clock; its `Max-Age` (30 minutes, renewed on each
 * activity) is the browser's own backstop.
 */

import {
  PROBE_COOKIE,
  SESSION_COOKIE,
  SESSION_COOKIE_MAX_AGE_SECONDS,
  formatSessionCookie,
  readSessionCookie,
} from './contract/index.js';

import { newId } from './ids.js';

/** What the session needs of the page; a test passes its own. */
export interface CookieJar {
  cookie: string;
}

const PROBE = PROBE_COOKIE;
/** A write at most this often while the page is active, in milliseconds. */
const TOUCH_EVERY_MS = 60_000;

function readCookie(jar: CookieJar, name: string): string | null {
  for (const part of jar.cookie.split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === name) {
      return decodeURIComponent(part.slice(eq + 1).trim());
    }
  }
  return null;
}

/** The main domain for a host, by probing; null for a host-only cookie. */
export function mainDomain(jar: CookieJar, hostname: string): string | null {
  if (!hostname.includes('.') || /^[\d.]+$/.test(hostname) || hostname.includes(':')) {
    return null;
  }
  const labels = hostname.split('.');
  for (let i = labels.length - 2; i >= 0; i--) {
    const candidate = labels.slice(i).join('.');
    const value = newId();
    jar.cookie = `${PROBE}=${value}; Domain=${candidate}; Path=/; Max-Age=10; SameSite=Lax`;
    const stuck = readCookie(jar, PROBE) === value;
    jar.cookie = `${PROBE}=; Domain=${candidate}; Path=/; Max-Age=0; SameSite=Lax`;
    if (stuck) {
      return candidate;
    }
  }
  return null;
}

/** Writes the tag's cookies on the main domain, with the same attributes. */
export interface CookieWriter {
  write(name: string, value: string, maxAgeSeconds: number): void;
  read(name: string): string | null;
}

export function cookieWriter(page: {
  jar: CookieJar;
  hostname: string;
  secure: boolean;
  /** True once the tag has stopped: only deletions are written (row D6). */
  stopped?: () => boolean;
}): CookieWriter {
  const domain = mainDomain(page.jar, page.hostname);
  const tail = `${domain ? `; Domain=${domain}` : ''}; Path=/; SameSite=Lax${page.secure ? '; Secure' : ''}`;
  return {
    write(name, value, maxAgeSeconds) {
      if (page.stopped?.() && maxAgeSeconds > 0) {
        return;
      }
      page.jar.cookie = `${name}=${encodeURIComponent(value)}; Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}${tail}`;
    },
    read: (name) => readCookie(page.jar, name),
  };
}

export interface Session {
  /** The session ID every send carries. */
  id(): string;
  /** The writer of the tag's cookies, on the session's domain. */
  cookies: CookieWriter;
  /** Activity: keeps the session alive, and starts a new one after 30 idle minutes. */
  touch(): void;
}

export function startSession(page: {
  jar: CookieJar;
  hostname: string;
  secure: boolean;
  now: () => number;
  stopped?: () => boolean;
}): Session {
  const cookies = cookieWriter(page);
  const stored = readSessionCookie(cookies.read(SESSION_COOKIE), page.now());
  let id = stored?.sessionId ?? newId();
  let written = 0;

  const write = (at: number): void => {
    cookies.write(SESSION_COOKIE, formatSessionCookie(id, at), SESSION_COOKIE_MAX_AGE_SECONDS);
    written = at;
  };

  const touch = (): void => {
    const at = page.now();
    // Another tab may have moved the session on, or it may have gone idle.
    const current = readSessionCookie(cookies.read(SESSION_COOKIE), at);
    if (current) {
      id = current.sessionId;
    } else if (written === 0 || at - written >= SESSION_COOKIE_MAX_AGE_SECONDS * 1000) {
      id = newId();
      written = 0;
    }
    if (written === 0 || at - written >= TOUCH_EVERY_MS || !current) {
      write(at);
    }
  };

  touch();
  return { id: () => id, touch, cookies };
}
