/**
 * Keeping the policy copy (plan 07 E1; D61, D63, D129): the SDK polls the
 * decision service for its app's copy, keeps the last good one, and stays in
 * observe until the first arrives.
 *
 *   - It asks every `POLICY_COPY_POLL_SECONDS` in the background, naming the
 *     version it holds in `If-None-Match`; an unchanged copy is a 304, one
 *     small request.
 *   - A copy is taken only whole (`readPolicyCopy`). A failure, a timeout, a
 *     refusal it can retry or a broken answer keeps what it has.
 *   - A key that may not ask (401, 403) stops the polling: nothing will
 *     change until the key does. The SDK stays as it was, in observe if it
 *     never had a copy, and says so once through `onProblem`.
 *
 * Nothing here is in a request's way: `current` and `enforcement` read
 * memory only, never wait and never throw. With our service down from the
 * start, the SDK never has a copy, so every route proceeds (E1's done-when).
 */

import { copyAppliesNoPolicy, POLICY_COPY_POLL_SECONDS, readPolicyCopy, type PolicyCopy } from './contract/policy-copy.js';
import { matchPolicy, type BorrowedMatch, type MatchResult, type MatchRoute, type PolicyMatch } from './contract/policy-match.js';
import { decidePolicies, type PolicyDecision } from './contract/policy-order.js';
import { HTTP_METHODS, type HttpMethod, type RouteKind, type RouteSettings } from './contract/policy.js';
import { POLICY_COPY_TIMEOUT_MS } from './contract/route-figures.js';

/** How long one poll may take before it is given up (the next one tries again; a contract value, C8). */
export { POLICY_COPY_TIMEOUT_MS };

/**
 * Where the SDK stands on policies: `observe` until a first copy arrives;
 * `apply` with an active copy; `apply_none` with a copy whose status says
 * to apply no policy (paused, D129; not enforcing, D4; or one not known).
 */
export type PolicyMode = 'observe' | 'apply' | 'apply_none';

/** Whether a route enforces right now, and why not when it does not. */
export type Enforcement =
  | { enforce: false; why: 'observe' | 'apply_none' | 'not_enforced' }
  | { enforce: true; settings: RouteSettings };

/** One policy of the copy matched on a held result (E2). */
export interface HeldMatch {
  policyId: string;
  version: number;
  state: 'preview' | 'enforce';
  match: PolicyMatch;
}

/** A request's route, as the match reads it: the router's name (S10), its kind and method. */
export interface RouteInput {
  route: string;
  routeKind: RouteKind;
  method?: string | null;
}

export interface PolicyCopyKeeper {
  /** The copy held, or null until the first arrives. */
  current(): PolicyCopy | null;
  mode(): PolicyMode;
  /**
   * Whether a route, as your router names it (S10), enforces now: only with
   * an active copy whose settings for the route (this source's, else every
   * source's) say so. Reads memory only.
   */
  enforcement(route: string): Enforcement;
  /**
   * Every policy of the copy matched on a result the SDK holds (plan 07 E2;
   * D61): the token from the tag's cookie, or a result in the store. Each
   * policy's own answer, in the app's order (D185). Memory only: no
   * network call, never waits, never throws. Null with no copy to apply
   * (observe, or a copy that applies none).
   */
  match(route: RouteInput, result: MatchResult): HeldMatch[] | null;
  /**
   * The one decision over the copy's policies in the app's order (plan 07
   * C7; D185), as `/v1/decision` and preview make it from the same fixtures:
   * the first enforcing policy whose match is a rule or its `onUnassigned`
   * decides; else allow with no policy; every previewing policy's match is
   * kept as what it would have done. Memory only; null with no copy to apply.
   */
  decide(
    route: RouteInput,
    result: MatchResult,
    /** The class the session lent an Unassigned result (D317); a policy that asks reads it. */
    borrowed?: BorrowedMatch | null
  ): PolicyDecision | null;
  /**
   * What the collector's last answer to this SDK's own send said of the stop
   * switch for enforcement (plan 07 D4; D93): while true, no policy applies
   * and no route enforces, whatever the copy says, so the stop reaches the
   * SDK even when the decision service it stops cannot be reached.
   */
  stoppedByCollector(off: boolean): void;
  /** Asks once now; resolves when the answer is read. Never throws. */
  refresh(): Promise<void>;
  /**
   * Asks now when it is due: while polling, with no copy yet or the last
   * answer older than the poll's interval. For a platform whose background
   * work lasts only inside a request's `waitUntil` (Cloudflare Workers,
   * Vercel), where a poll's timer may never fire (plan 07 G3). Never throws.
   */
  catchUp(): Promise<void>;
  /**
   * Takes a copy read from the customer's store (plan 07 G6; D192) when none
   * is held: used until the service's own answer replaces it, and not
   * counted as an answer, so the next catch-up asks. True when taken.
   */
  seed(copy: PolicyCopy): boolean;
  /** Starts polling in the background (idempotent). */
  start(): void;
  close(): void;
}

/** A request's route as the match reads it, with the copy's settings for it (this source's, else every source's). */
function routeAt(held: PolicyCopy, route: RouteInput): MatchRoute {
  const upper = typeof route.method === 'string' ? route.method.toUpperCase() : null;
  const method =
    upper && (HTTP_METHODS as readonly string[]).includes(upper) ? (upper as HttpMethod) : null;
  const own = held.source
    ? held.routes.find((r) => r.route === route.route && r.source === held.source)
    : undefined;
  const settings = own ?? held.routes.find((r) => r.route === route.route && r.source === null);
  return {
    route: route.route,
    routeKind: route.routeKind,
    method,
    source: held.source,
    sensitive: settings?.sensitive ?? false,
  };
}

/** The keeper's wait between asks while the copy says paused (plan 32 A2). */
export const PAUSED_POLL_MS = 15 * 60_000;

export function createPolicyCopyKeeper(opts: {
  url: string;
  secretKey: string;
  fetch: typeof fetch;
  intervalMs?: number;
  /**
   * While the copy held says `paused`, how long the keeper waits between
   * asks (plan 32 A2, D393): a paused company's SDK costs us one ask in
   * this time, not one every `intervalMs`. Default 15 minutes, the
   * client's pause recheck.
   */
  pausedIntervalMs?: number;
  now?: () => number;
  onRefused?: (status: number) => void;
  /** Each answer that gives or confirms the copy held: a whole copy, or a 304 (D192). */
  onConfirmed?: (copy: PolicyCopy) => void;
}): PolicyCopyKeeper {
  const confirmed = (held: PolicyCopy) => {
    try {
      opts.onConfirmed?.(held);
    } catch {
      // The callback never stops the keeper.
    }
  };
  const now = opts.now ?? Date.now;
  const intervalMs = opts.intervalMs ?? POLICY_COPY_POLL_SECONDS * 1000;
  const pausedIntervalMs = opts.pausedIntervalMs ?? PAUSED_POLL_MS;
  // When the keeper last asked on its timer (plan 32 A2).
  let askedAt: number | null = null;
  // When the service last answered (a copy, or 304: unchanged).
  let answeredAt: number | null = null;
  let copy: PolicyCopy | null = null;
  // The stop switch, as the collector last told it (plan 07 D4).
  let collectorSaysOff = false;
  const appliesNone = (held: PolicyCopy) => collectorSaysOff || copyAppliesNoPolicy(held);
  let stopped = false;
  let timer: ReturnType<typeof setInterval> | null = null;
  let inFlight: Promise<void> | null = null;

  const ask = async (): Promise<void> => {
    if (stopped) {
      return;
    }
    try {
      const res = await opts.fetch(opts.url, {
        method: 'GET',
        headers: {
          accept: 'application/json',
          authorization: `Bearer ${opts.secretKey}`,
          ...(copy ? { 'if-none-match': `"${copy.version}"` } : {}),
        },
        signal: AbortSignal.timeout(POLICY_COPY_TIMEOUT_MS),
      });
      if (res.status === 304) {
        // The version named is current, a seeded one included.
        if (copy) {
          answeredAt = now();
          confirmed(copy);
        }
        return;
      }
      if (res.status === 401 || res.status === 403) {
        stopped = true;
        if (timer) {
          clearInterval(timer);
        }
        opts.onRefused?.(res.status);
        return;
      }
      if (!res.ok) {
        return;
      }
      const read = readPolicyCopy(await res.json());
      if (read) {
        copy = read;
        answeredAt = now();
        confirmed(read);
      }
    } catch {
      // Keep the last good copy; the next poll may succeed.
    }
  };

  const keeper: PolicyCopyKeeper = {
    current: () => copy,
    stoppedByCollector(off) {
      collectorSaysOff = off;
    },
    mode() {
      if (!copy) {
        return 'observe';
      }
      return appliesNone(copy) ? 'apply_none' : 'apply';
    },
    enforcement(route: string): Enforcement {
      try {
        const held = copy;
        if (!held) {
          return { enforce: false, why: 'observe' };
        }
        if (appliesNone(held)) {
          return { enforce: false, why: 'apply_none' };
        }
        const own = held.source
          ? held.routes.find((r) => r.route === route && r.source === held.source)
          : undefined;
        const settings = own ?? held.routes.find((r) => r.route === route && r.source === null);
        return settings?.enforce
          ? { enforce: true, settings }
          : { enforce: false, why: 'not_enforced' };
      } catch {
        return { enforce: false, why: 'observe' };
      }
    },
    match(route, result) {
      try {
        const held = copy;
        if (!held || appliesNone(held)) {
          return null;
        }
        const at = routeAt(held, route);
        return held.policies.map((p) => ({
          policyId: p.id,
          version: p.version,
          state: p.state,
          match: matchPolicy(p, result, at),
        }));
      } catch {
        return null;
      }
    },
    decide(route, result, borrowed = null) {
      try {
        const held = copy;
        if (!held || appliesNone(held)) {
          return null;
        }
        return decidePolicies(held.policies, result, routeAt(held, route), borrowed);
      } catch {
        return null;
      }
    },
    refresh() {
      inFlight ??= ask().finally(() => {
        inFlight = null;
      });
      return inFlight;
    },
    seed(stored) {
      if (copy || stopped) {
        return false;
      }
      copy = stored;
      return true;
    },
    catchUp() {
      if (!timer || stopped) {
        return Promise.resolve();
      }
      const wait = copy?.status === 'paused' ? pausedIntervalMs : intervalMs;
      const due = !copy || answeredAt === null || now() - answeredAt >= wait;
      return due ? keeper.refresh() : Promise.resolve();
    },
    start() {
      if (timer || stopped) {
        return;
      }
      askedAt = now();
      void keeper.refresh();
      // While paused, a tick asks only once the paused interval has passed
      // since the last ask; half a tick of slack absorbs timer drift.
      timer = setInterval(() => {
        const held = copy;
        if (
          held?.status === 'paused' &&
          askedAt !== null &&
          now() - askedAt + intervalMs / 2 < pausedIntervalMs
        ) {
          return;
        }
        askedAt = now();
        void keeper.refresh();
      }, intervalMs);
      (timer as { unref?: () => void }).unref?.();
    },
    close() {
      stopped = true;
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    },
  };
  return keeper;
}
