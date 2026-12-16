/**
 * The tag's cookies, read by the server SDK (plan 05 G1; D62, D63, D123).
 *
 * The browser tag keeps two first-party cookies on the customer's domain
 * (plan 05 D3): the session (`SESSION_COOKIE`) and the result token
 * (`TOKEN_COOKIE`). When a request carries them the SDK:
 *
 *   - puts the session ID on its own event, so the browser's events and the
 *     server's events of one visit share a session in the store (D123);
 *   - verifies the token offline (D63), with the public keys the decision
 *     service publishes, and sends only the outcome (`TOKEN_FACTS_KEY`):
 *     valid, absent, no keys yet, or why it was refused. Never the token.
 *
 * Only those two cookies are read; the `Cookie` header is never sent (it is
 * a credential header). The key set is read in the background, first when a
 * token is seen and then every five minutes, never in a request's way; a
 * failed read keeps the last set. A server that never sees the tag's cookies
 * never reads it.
 */

import type { Facts } from './contract/envelope.js';
import { SESSION_COOKIE, TOKEN_COOKIE, readSessionCookie } from './contract/session.js';
import { TOKEN_FACTS_KEY, type TokenFacts, type TokenResult } from './contract/token.js';

import { createTokenVerifier, readKeySet, type TokenVerifier } from './token.js';

/** How often the key set is read again, as the service caches it. */
export const TOKEN_KEYS_REFRESH_MS = 300_000;
/** How long one read of the key set may take. */
export const TOKEN_KEYS_TIMEOUT_MS = 5_000;

/** The values of one cookie in a `Cookie` header, in order (a name may come twice). */
export function cookieValues(header: string | undefined, name: string): string[] {
  if (!header) {
    return [];
  }
  const out: string[] = [];
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === name) {
      out.push(part.slice(eq + 1).trim());
    }
  }
  return out;
}

export interface TagReading {
  sessionId?: string;
  facts?: Facts;
  /**
   * The result a valid token for this source carries (plan 07 E2; D62): one
   * of the results the SDK holds to match the policy copy against. Absent
   * when no token verifies, or when it is another session's.
   */
  result?: TokenResult;
}

export interface TagCookieReader {
  /** What the request's cookies say. Never throws, never waits. */
  read(cookieHeader: string | undefined): TagReading;
  /**
   * Reads the key set now when it is due: once a token has been seen, while
   * no set is held or the last one is older than the refresh interval.
   * For a platform whose background work lasts only inside a request's
   * `waitUntil` (Cloudflare Workers, Vercel), where a timer or a read left
   * running after the response may never finish (plan 07 G3). Never throws.
   */
  catchUp(): Promise<void>;
  /** Stops reading the key set. */
  close(): void;
}

export function createTagCookieReader(opts: {
  sourceKey: string;
  tokenKeysUrl: string;
  fetch: typeof fetch;
  now: () => number;
}): TagCookieReader {
  let verifier: TokenVerifier | null = null;
  let started = false;
  let timer: ReturnType<typeof setInterval> | null = null;
  let closed = false;
  let readAt: number | null = null;
  let reading: Promise<void> | null = null;

  const read = async (): Promise<void> => {
    try {
      const res = await opts.fetch(opts.tokenKeysUrl, {
        method: 'GET',
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(TOKEN_KEYS_TIMEOUT_MS),
      });
      if (!res.ok) {
        return;
      }
      const set = readKeySet(await res.json());
      if (!set) {
        return;
      }
      if (verifier) {
        verifier.setKeys(set);
      } else {
        verifier = createTokenVerifier({ sourceKey: opts.sourceKey, keys: set, now: opts.now });
      }
      readAt = opts.now();
    } catch {
      // Keep the last set; the next read may succeed.
    }
  };
  /** One read at a time: a read already running is the one awaited. */
  const refresh = (): Promise<void> => {
    reading ??= read().finally(() => {
      reading = null;
    });
    return reading;
  };
  const start = (): void => {
    if (started || closed) {
      return;
    }
    started = true;
    void refresh();
    timer = setInterval(() => void refresh(), TOKEN_KEYS_REFRESH_MS);
    (timer as { unref?: () => void }).unref?.();
  };

  return {
    read(cookieHeader) {
      try {
        const now = opts.now();
        const session = cookieValues(cookieHeader, SESSION_COOKIE)
          .map((v) => readSessionCookie(v, now))
          .find((s) => s !== null);
        const tokens = cookieValues(cookieHeader, TOKEN_COOKIE);
        if (!session && tokens.length === 0) {
          return {};
        }
        let token: TokenFacts = { outcome: 'absent' };
        let result: TokenResult | undefined;
        if (tokens.length > 0) {
          start();
          if (!verifier) {
            token = { outcome: 'no_keys' };
          } else {
            // A token valid for this source wins over one that is not.
            const results = tokens.map((t) => verifier!.verify(t, now));
            const ok = results.find((r) => r.ok);
            if (ok && ok.ok) {
              token = {
                outcome: 'valid',
                ...(session ? { sameSession: ok.claims.session === session.sessionId } : {}),
              };
              // Held only when it is this visit's: no session cookie, or the same session.
              if (!session || ok.claims.session === session.sessionId) {
                result = ok.claims.result;
              }
            } else {
              const first = results[0]!;
              token = { outcome: first.ok ? 'valid' : first.problem };
            }
          }
        }
        return {
          ...(session ? { sessionId: session.sessionId } : {}),
          facts: { [TOKEN_FACTS_KEY]: token as unknown as Facts },
          ...(result ? { result } : {}),
        };
      } catch {
        return {};
      }
    },
    catchUp() {
      if (!started || closed) {
        return Promise.resolve();
      }
      const due = !verifier || readAt === null || opts.now() - readAt >= TOKEN_KEYS_REFRESH_MS;
      return due ? refresh() : Promise.resolve();
    },
    close() {
      closed = true;
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    },
  };
}
