/**
 * Sending a batch (plan 04 G1; D58, D59; plan 03's review of F3).
 *
 *   - Retries only on the statuses the contract names (429, 502, 503, 504),
 *     and when no answer came at all (the collector down or a timeout),
 *     which is treated as `unavailable`. Each wait is at least what
 *     `Retry-After` says, grows on each try, and has a random part, so
 *     senders do not all come back in the same second.
 *   - 401 and 403: the key does not work or may not write events; the
 *     sender stops for good. Any other answer is final for that batch.
 *   - A circuit breaker: after a run of batches that could not be sent, it
 *     opens and nothing is sent until a cool-down has passed; then one batch
 *     is tried, and its outcome closes or reopens it.
 *
 * Nothing here logs a key, an event or a body.
 */

import { isRetryableStatus, RETRY_AFTER_HEADER, SECRET_KEY_AUTH_SCHEME, type EventsAnswer, type EventsRefusal } from './contract/answer.js';
import type { RejectionCode } from './contract/result.js';

export interface RetryPolicy {
  /** Tries per batch, the first included. */
  maxAttempts: number;
  /** The wait before the second try; doubled on each later one. */
  baseDelayMs: number;
  /** The longest wait a backoff gives (a longer `Retry-After` is still honoured). */
  maxDelayMs: number;
}

export interface BreakerPolicy {
  /** Batches in a row that could not be sent before it opens. */
  failureThreshold: number;
  /** How long it stays open. */
  coolDownMs: number;
}

/** What became of one batch. */
export type SendOutcome =
  | {
      kind: 'sent';
      accepted: number;
      /** Each event the collector read and did not accept: its place in the batch and why. */
      rejected: Array<{ index: number; code: RejectionCode }>;
      /** Whether the counts the batch carried were kept; undefined when the answer does not say. */
      countsKept: boolean | undefined;
      /** The collector says enforcement is switched off for this company (plan 07 D4). */
      enforcementOff: boolean;
    }
  /** The company's plan is paused (D74): not retried; the sender holds off. */
  | {
      kind: 'paused';
      status: number;
      /** The collector counted what the block says was held back (plan 32 B2). */
      heldKept: boolean;
    }
  /** Not sent after its tries, or a final 5xx: the events are lost. */
  | { kind: 'failed'; status: number | null }
  /** A final answer other than 401 or 403 (400, 413): the events are refused. */
  | { kind: 'refused'; status: number }
  /** 401 or 403: the key does not work here; send nothing more. */
  | { kind: 'stop'; status: number };

/**
 * A fetch whose every call names the SDK. A call that set no `user-agent`
 * went out under the runtime's default, and an edge check may refuse a
 * default: on development (25 November 2026) Cloudflare's Browser Integrity
 * Check answered 403 (error 1010) to every Python call but the events send,
 * the one call that named the SDK. A caller's own `user-agent` is kept: the
 * tag's same-origin path passes the browser's (D173).
 */
export function withUserAgent(inner: typeof fetch, userAgent: string): typeof fetch {
  return (input, init) => {
    const given = init?.headers;
    if (given === undefined) {
      return inner(input, { ...init, headers: { 'user-agent': userAgent } });
    }
    if (given instanceof Headers || Array.isArray(given)) {
      const headers = new Headers(given);
      if (!headers.has('user-agent')) {
        headers.set('user-agent', userAgent);
      }
      return inner(input, { ...init, headers });
    }
    if (Object.keys(given).some((name) => name.toLowerCase() === 'user-agent')) {
      return inner(input, init);
    }
    return inner(input, { ...init, headers: { ...given, 'user-agent': userAgent } });
  };
}

export interface SenderDeps {
  fetch: typeof fetch;
  sleep: (ms: number) => Promise<void>;
  random: () => number;
  now: () => number;
}

/** The wait before try `attempt + 1` (attempt counts from 1). */
export function retryDelayMs(
  policy: RetryPolicy,
  attempt: number,
  retryAfterSeconds: number | null,
  random: () => number
): number {
  const backoff = Math.min(policy.maxDelayMs, policy.baseDelayMs * 2 ** (attempt - 1));
  const jittered = backoff + Math.floor(random() * backoff * 0.5);
  const floor = retryAfterSeconds === null ? 0 : retryAfterSeconds * 1000;
  return Math.max(floor, jittered) + (floor > 0 ? Math.floor(random() * 1000) : 0);
}

/** `Retry-After` as seconds: a number of seconds or an HTTP date; null when absent or unreadable. */
export function retryAfterSeconds(value: string | null, now: number): number | null {
  if (value === null || value.trim() === '') {
    return null;
  }
  if (/^\d+$/.test(value.trim())) {
    return Number(value.trim());
  }
  const at = Date.parse(value);
  return Number.isNaN(at) ? null : Math.max(0, Math.ceil((at - now) / 1000));
}

export class CircuitBreaker {
  private failures = 0;
  private openedAt: number | null = null;

  constructor(
    private readonly policy: BreakerPolicy,
    private readonly now: () => number
  ) {}

  /** Whether a batch may be sent now (closed, or half-open after the cool-down). */
  allows(): boolean {
    return this.openedAt === null || this.now() - this.openedAt >= this.policy.coolDownMs;
  }

  get isOpen(): boolean {
    return this.openedAt !== null;
  }

  success(): void {
    this.failures = 0;
    this.openedAt = null;
  }

  failure(): void {
    this.failures += 1;
    if (this.openedAt !== null || this.failures >= this.policy.failureThreshold) {
      this.openedAt = this.now();
    }
  }
}

export class BatchSender {
  constructor(
    private readonly url: string,
    private readonly secretKey: string,
    private readonly userAgent: string,
    private readonly timeoutMs: number,
    private readonly retry: RetryPolicy,
    private readonly deps: SenderDeps
  ) {}

  /** Sends one body, trying again while the answer allows it. */
  async send(body: string, eventCount: number): Promise<SendOutcome> {
    let status: number | null = null;
    for (let attempt = 1; attempt <= this.retry.maxAttempts; attempt += 1) {
      let retryAfter: number | null = null;
      try {
        const res = await this.deps.fetch(this.url, {
          method: 'POST',
          headers: {
            authorization: `${SECRET_KEY_AUTH_SCHEME} ${this.secretKey}`,
            'content-type': 'application/json',
            'user-agent': this.userAgent,
          },
          body,
          signal: AbortSignal.timeout(this.timeoutMs),
        });
        status = res.status;
        if (res.ok) {
          const answer = (await res.json().catch(() => null)) as EventsAnswer | null;
          const rejected = Array.isArray(answer?.rejected)
            ? answer.rejected
                .filter((r) => Number.isInteger(r?.index) && typeof r?.code === 'string')
                .map((r) => ({ index: r.index, code: r.code }))
            : [];
          return {
            kind: 'sent',
            accepted: typeof answer?.accepted === 'number' ? answer.accepted : eventCount,
            rejected,
            countsKept: typeof answer?.countsKept === 'boolean' ? answer.countsKept : undefined,
            enforcementOff: answer?.enforcementOff === true,
          };
        }
        // The refusal's code says which: a paused plan, or a key that does not work.
        const refusal = (await res.json().catch(() => null)) as EventsRefusal | null;
        if (refusal?.code === 'paused') {
          return { kind: 'paused', status: res.status, heldKept: refusal.heldKept === true };
        }
        if (res.status === 401 || res.status === 403) {
          return { kind: 'stop', status: res.status };
        }
        if (!isRetryableStatus(res.status)) {
          return res.status >= 500
            ? { kind: 'failed', status: res.status }
            : { kind: 'refused', status: res.status };
        }
        retryAfter = retryAfterSeconds(res.headers.get(RETRY_AFTER_HEADER), this.deps.now());
      } catch {
        // No answer: the collector is down or slow. Treated as unavailable.
        status = null;
      }
      if (attempt < this.retry.maxAttempts) {
        await this.deps.sleep(retryDelayMs(this.retry, attempt, retryAfter, this.deps.random));
      }
    }
    return { kind: 'failed', status };
  }
}
