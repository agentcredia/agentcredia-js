/**
 * Where the SDK keeps held results and rate-limit counters (plan 07 E6; D62,
 * D67, D125, D136, S7): one interface, three adapters.
 *
 *   - `memoryStore`: in the process. The default on a long-running server.
 *   - `platformStore`: the edge platform's own key-value store, such as a
 *     Cloudflare Workers KV namespace (`get`, and `put` with
 *     `expirationTtl`). On serverless and edge runtimes memory does not
 *     last between requests, so this is the one to use there (D136).
 *   - `runtimeCacheStore`: Vercel's Runtime Cache, the object `getCache()`
 *     from `@vercel/functions` returns, passed in by the customer's app (plan
 *     07 G2; D190). The one to use on Vercel.
 *   - `redisStore`: the customer's own Redis, through the client it already
 *     has, given as a function that sends one command (no dependency here:
 *     `(args) => client.sendCommand(args)` for node-redis,
 *     `(args) => client.call(...args)` for ioredis).
 *
 * A held result stays in the customer's store, never ours (D136). Counters
 * are approximate (D67): a fixed window per key, counted as the store
 * allows. Nothing here throws to its caller: `guardedStore` gives every
 * adapter a time limit, and a store that cannot be reached behaves as if
 * nothing is held and every counter is under its limit, so the request is
 * allowed (D64, D67, S7).
 */

import { POLICY_COPY_STORE_WRITE_TIMEOUT_MS } from './contract/policy-copy.js';
import type { BorrowedMatch, MatchResult } from './contract/policy-match.js';
import { MEMORY_STORE_MAX_ENTRIES, PLATFORM_STORE_MIN_TTL_SECONDS, STORE_TIMEOUT_MS } from './contract/route-figures.js';

/** A result the SDK holds, and until when (unix seconds; the token's 300-second life, D62). */
export interface HeldEntry {
  result: MatchResult;
  until: number;
  /** The class the session lent it, as the decision answer said (D317); absent when none. */
  borrowed?: BorrowedMatch | null;
}

export interface Hit {
  /** The count in the current window, this hit included. */
  count: number;
  /** When the window ends (unix seconds). */
  resetAt: number;
}

export interface HeldStore {
  getResult(key: string): Promise<HeldEntry | null>;
  putResult(key: string, entry: HeldEntry, ttlSeconds: number): Promise<void>;
  /** Counts one request against `key` in a window of `windowSeconds`. */
  hit(key: string, windowSeconds: number): Promise<Hit>;
  /** Marks a key for `ttlSeconds`: a session's passed step-up (plan 07 E7; D135). */
  mark(key: string, ttlSeconds: number): Promise<void>;
  /** Whether a key is marked now. */
  marked(key: string): Promise<boolean>;
  /**
   * The policy copy's stored record (plan 07 G6; D192), so a fresh instance
   * can enforce from its first request: its text, or null. A store without
   * these (memory) keeps none.
   */
  getCopy?(key: string): Promise<string | null>;
  putCopy?(key: string, record: string, ttlSeconds: number): Promise<void>;
  /** The largest record the store takes, in bytes, where it has a limit. */
  readonly maxCopyBytes?: number;
}

const RESULT_PREFIX = 'ac:r:';
const COUNTER_PREFIX = 'ac:c:';
const MARK_PREFIX = 'ac:m:';
const COPY_PREFIX = 'ac:p:';

/** The largest value Workers KV takes (Cloudflare's documented limit, 25 MiB). */
export const KV_VALUE_MAX_BYTES = 25 * 1024 * 1024;
/** The largest item Vercel's Runtime Cache keeps (Vercel's documented limit, 2 MB). */
export const RUNTIME_CACHE_ITEM_MAX_BYTES = 2 * 1000 * 1000;

const windowOf = (nowSeconds: number, windowSeconds: number) =>
  Math.floor(nowSeconds / windowSeconds) * windowSeconds;

function readEntry(text: string | null | undefined, nowSeconds: number): HeldEntry | null {
  if (typeof text !== 'string') {
    return null;
  }
  try {
    const e = JSON.parse(text) as HeldEntry;
    return typeof e?.until === 'number' && e.until > nowSeconds && e.result ? e : null;
  } catch {
    return null;
  }
}

/** A mark holds its own end, so it ends on time whatever the store keeps (as a result's `until` does). */
function markHolds(text: string | null, nowSeconds: number): boolean {
  return text !== null && Number(text) > nowSeconds;
}

/** In the process: the default on a long-running server. At most `maxEntries` held at once. */
export function memoryStore(opts: { now?: () => number; maxEntries?: number } = {}): HeldStore {
  const now = () => (opts.now ?? Date.now)() / 1000;
  const max = opts.maxEntries ?? MEMORY_STORE_MAX_ENTRIES;
  const values = new Map<string, { value: string; expiresAt: number }>();
  const put = (key: string, value: string, ttlSeconds: number) => {
    if (values.size >= max && !values.has(key)) {
      // Drop the oldest; held results are a convenience, never owed.
      const first = values.keys().next().value;
      if (first !== undefined) {
        values.delete(first);
      }
    }
    values.set(key, { value, expiresAt: now() + ttlSeconds });
  };
  const get = (key: string) => {
    const v = values.get(key);
    if (!v) {
      return null;
    }
    if (v.expiresAt <= now()) {
      values.delete(key);
      return null;
    }
    return v.value;
  };
  return {
    async getResult(key) {
      return readEntry(get(RESULT_PREFIX + key), now());
    },
    async putResult(key, entry, ttlSeconds) {
      put(RESULT_PREFIX + key, JSON.stringify(entry), ttlSeconds);
    },
    async hit(key, windowSeconds) {
      const start = windowOf(now(), windowSeconds);
      const k = `${COUNTER_PREFIX}${key}:${start}`;
      const count = Number(get(k) ?? '0') + 1;
      put(k, String(count), windowSeconds);
      return { count, resetAt: start + windowSeconds };
    },
    async mark(key, ttlSeconds) {
      put(MARK_PREFIX + key, String(now() + ttlSeconds), ttlSeconds);
    },
    async marked(key) {
      return markHolds(get(MARK_PREFIX + key), now());
    },
  };
}

/** The platform's key-value store, as Cloudflare Workers KV offers it. */
export interface KvLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, opts: { expirationTtl: number }): Promise<void>;
}

/** The shortest expiry a platform store takes (Workers KV refuses less than 60 seconds; a contract value, C8). */
export const PLATFORM_MIN_TTL_SECONDS = PLATFORM_STORE_MIN_TTL_SECONDS;

/**
 * The edge platform's own store (D136). Its counters are read and written
 * back, so two requests at once may count as one: approximate, as D67 allows.
 */
export function platformStore(kv: KvLike, opts: { now?: () => number } = {}): HeldStore {
  const now = () => (opts.now ?? Date.now)() / 1000;
  const ttl = (s: number) => Math.max(PLATFORM_MIN_TTL_SECONDS, Math.ceil(s));
  return {
    async getResult(key) {
      return readEntry(await kv.get(RESULT_PREFIX + key), now());
    },
    async putResult(key, entry, ttlSeconds) {
      await kv.put(RESULT_PREFIX + key, JSON.stringify(entry), { expirationTtl: ttl(ttlSeconds) });
    },
    async hit(key, windowSeconds) {
      const start = windowOf(now(), windowSeconds);
      const k = `${COUNTER_PREFIX}${key}:${start}`;
      const count = Number((await kv.get(k)) ?? '0') + 1;
      await kv.put(k, String(count), { expirationTtl: ttl(windowSeconds) });
      return { count, resetAt: start + windowSeconds };
    },
    async mark(key, ttlSeconds) {
      await kv.put(MARK_PREFIX + key, String(now() + ttlSeconds), {
        expirationTtl: ttl(ttlSeconds),
      });
    },
    async marked(key) {
      return markHolds(await kv.get(MARK_PREFIX + key), now());
    },
    maxCopyBytes: KV_VALUE_MAX_BYTES,
    async getCopy(key) {
      return kv.get(COPY_PREFIX + key);
    },
    async putCopy(key, record, ttlSeconds) {
      await kv.put(COPY_PREFIX + key, record, { expirationTtl: ttl(ttlSeconds) });
    },
  };
}

/** Vercel's Runtime Cache, as `getCache()` from `@vercel/functions` returns it. */
export interface RuntimeCacheLike {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown, options?: { name?: string; ttl?: number }): Promise<void>;
}

/**
 * Vercel's Runtime Cache (plan 07 G2; D136, D190): the platform's own store
 * on Vercel, on every plan, with nothing to set up. Pass the cache your app
 * gets from `getCache()`; the SDK imports nothing of Vercel's.
 *
 * What it keeps, and what it may lose:
 *
 *   - Each region has its own cache, and an entry may be dropped before
 *     its ttl. A held result that is gone means the SDK asks again (D64).
 *   - Counters are read and written back in the region's cache, so they
 *     are approximate and per region (D67). Redis (`redisStore`) counts
 *     exactly across regions.
 *   - A lost mark (a session's passed step-up, D135) reads as not marked:
 *     policies stop seeing `challenge_passed` and the visitor may be asked
 *     to step up again. That is what a store that cannot be reached does.
 *   - `getCache()` hashes each key to 32 bits, so two keys can share one
 *     entry. Each entry here carries its own key, and an entry holding
 *     another key's value reads as missing: one visitor never gets
 *     another's result.
 *   - Entries are set with an empty `name`, so no visitor's key is sent to
 *     Vercel's observability as an entry's name.
 */
export function runtimeCacheStore(
  cache: RuntimeCacheLike,
  opts: { now?: () => number } = {}
): HeldStore {
  const kv: KvLike = {
    async get(key) {
      const held = await cache.get(key);
      if (typeof held !== 'string') {
        return null;
      }
      try {
        const pair = JSON.parse(held) as unknown;
        return Array.isArray(pair) && pair[0] === key && typeof pair[1] === 'string'
          ? pair[1]
          : null;
      } catch {
        return null;
      }
    },
    async put(key, value, { expirationTtl }) {
      await cache.set(key, JSON.stringify([key, value]), { ttl: expirationTtl, name: '' });
    },
  };
  // The entry wraps the record with its key: room kept for both.
  return { ...platformStore(kv, opts), maxCopyBytes: RUNTIME_CACHE_ITEM_MAX_BYTES - 1024 };
}

/** One Redis command, sent with the customer's own client. */
export type RedisCommand = (args: string[]) => Promise<unknown>;

/** The customer's Redis (D67, D136): results with `SET ... EX`, counters with `INCR` and `EXPIRE`. */
export function redisStore(send: RedisCommand, opts: { now?: () => number } = {}): HeldStore {
  const now = () => (opts.now ?? Date.now)() / 1000;
  return {
    async getResult(key) {
      const v = await send(['GET', RESULT_PREFIX + key]);
      // node-redis answers a string, ioredis a string or a Buffer, both null when absent.
      const text = typeof v === 'string' ? v : v === null || v === undefined ? null : String(v);
      return readEntry(text, now());
    },
    async putResult(key, entry, ttlSeconds) {
      await send([
        'SET',
        RESULT_PREFIX + key,
        JSON.stringify(entry),
        'EX',
        String(Math.max(1, Math.ceil(ttlSeconds))),
      ]);
    },
    async hit(key, windowSeconds) {
      const start = windowOf(now(), windowSeconds);
      const k = `${COUNTER_PREFIX}${key}:${start}`;
      const count = Number(await send(['INCR', k]));
      if (count === 1) {
        await send(['EXPIRE', k, String(Math.ceil(windowSeconds))]);
      }
      return { count, resetAt: start + windowSeconds };
    },
    async mark(key, ttlSeconds) {
      await send([
        'SET',
        MARK_PREFIX + key,
        String(now() + ttlSeconds),
        'EX',
        String(Math.max(1, Math.ceil(ttlSeconds))),
      ]);
    },
    async marked(key) {
      const v = await send(['GET', MARK_PREFIX + key]);
      return markHolds(v === null || v === undefined ? null : String(v), now());
    },
    async getCopy(key) {
      const v = await send(['GET', COPY_PREFIX + key]);
      return v === null || v === undefined ? null : String(v);
    },
    async putCopy(key, record, ttlSeconds) {
      await send([
        'SET',
        COPY_PREFIX + key,
        record,
        'EX',
        String(Math.max(1, Math.ceil(ttlSeconds))),
      ]);
    },
  };
}

/** How long one store call may take before the SDK behaves as if it is unreachable (a contract value, C8). */
export { STORE_TIMEOUT_MS };

const within = <T>(p: Promise<T>, ms: number): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('store_timeout')), ms);
    (t as { unref?: () => void }).unref?.();
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e: unknown) => {
        clearTimeout(t);
        reject(e);
      }
    );
  });

/**
 * Any adapter, held to a time limit and never throwing (S7): a store that
 * fails or does not answer in time holds nothing, keeps nothing, and counts
 * every request as the first, so the request is allowed.
 */
export function guardedStore(
  store: HeldStore,
  opts: {
    timeoutMs?: number;
    now?: () => number;
    onFailure?: () => void;
    /** A policy copy the store would not take (plan 07 G6). */
    onCopyRefused?: () => void;
  } = {}
): HeldStore {
  const ms = opts.timeoutMs ?? STORE_TIMEOUT_MS;
  const now = () => (opts.now ?? Date.now)() / 1000;
  const failed = () => {
    try {
      opts.onFailure?.();
    } catch {
      // The customer's callback never stops the SDK.
    }
  };
  return {
    async getResult(key) {
      try {
        return await within(store.getResult(key), ms);
      } catch {
        failed();
        return null;
      }
    },
    async putResult(key, entry, ttlSeconds) {
      try {
        await within(store.putResult(key, entry, ttlSeconds), ms);
      } catch {
        failed();
      }
    },
    async hit(key, windowSeconds) {
      try {
        return await within(store.hit(key, windowSeconds), ms);
      } catch {
        failed();
        return { count: 1, resetAt: windowOf(now(), windowSeconds) + windowSeconds };
      }
    },
    async mark(key, ttlSeconds) {
      try {
        await within(store.mark(key, ttlSeconds), ms);
      } catch {
        failed();
      }
    },
    async marked(key) {
      // Unreachable: nothing is treated as held (S7), so no pass is either.
      try {
        return await within(store.marked(key), ms);
      } catch {
        failed();
        return false;
      }
    },
    ...(store.getCopy && store.putCopy
      ? {
          ...(store.maxCopyBytes !== undefined ? { maxCopyBytes: store.maxCopyBytes } : {}),
          async getCopy(key: string) {
            // Unreachable, slow or broken: no stored copy, as with none (D192).
            try {
              const text = await within(store.getCopy!(key), ms);
              return typeof text === 'string' ? text : null;
            } catch {
              failed();
              return null;
            }
          },
          async putCopy(key: string, record: string, ttlSeconds: number) {
            try {
              // After the response, within waitUntil: a write's own, longer limit.
              await within(
                store.putCopy!(key, record, ttlSeconds),
                Math.max(ms, POLICY_COPY_STORE_WRITE_TIMEOUT_MS)
              );
            } catch {
              try {
                opts.onCopyRefused?.();
              } catch {
                // The callback never stops the SDK.
              }
            }
          },
        }
      : {}),
  };
}

/** A rate limit of `perMinute` on a key: allowed while under it, else when to try again. */
export async function rateLimit(
  store: HeldStore,
  key: string,
  perMinute: number,
  now: () => number = Date.now
): Promise<{ allowed: true } | { allowed: false; retryAfterSeconds: number }> {
  const h = await store.hit(key, 60);
  if (h.count <= perMinute) {
    return { allowed: true };
  }
  return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil(h.resetAt - now() / 1000)) };
}
