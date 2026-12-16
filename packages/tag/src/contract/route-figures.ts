// Copied from AgentCredia's contract (packages/contract/src/route-figures.ts) at release.
// Change it there, not here.

/**
 * The figures the server SDKs are built on for Route (plan 07 C8; D153,
 * D187). Each SDK (Node now, Python at G4) reads them from here, so they
 * agree, and a change to one is a contract version, never a setting: the
 * console cannot reach a customer's running SDK (D153, "what the console
 * never does").
 *
 * Plan 07's other contract values live beside what they bound: a review's
 * expiry and a rate's limits (`policy.ts`), a route's timeout
 * (`policy.ts`), the copy's poll and sizes (`policy-copy.ts`), and a report
 * batch's size and bytes (`decision-report.ts`). Figures of ours that we may
 * tune are console settings, read by the service that uses them, not here.
 * All are provisional until the stage 8 load test.
 */

/** How long one call to a held-result store may take before the SDK behaves as if it is unreachable (E6, S7). */
export const STORE_TIMEOUT_MS = 50;

/** The most entries the in-process store holds; the oldest is dropped past it (E6). */
export const MEMORY_STORE_MAX_ENTRIES = 10_000;

/** The shortest expiry an edge platform's store takes (Workers KV refuses less than 60 seconds; E6). */
export const PLATFORM_STORE_MIN_TTL_SECONDS = 60;

/** A review's poll floor (D66): an app asks for a review's answer no more often than this. */
export const REVIEW_POLL_SECONDS = 5;

/** A rate limit's `Retry-After` when neither the counter nor the answer gives one (E5). */
export const RATE_LIMIT_RETRY_AFTER_DEFAULT_SECONDS = 60;

/** A `503` fallback's `Retry-After` when the answer gives none (E5; D64). */
export const UNAVAILABLE_RETRY_AFTER_DEFAULT_SECONDS = 30;

/** How long one poll of the policy copy may take before it is given up (E1); the next poll tries again. */
export const POLICY_COPY_TIMEOUT_MS = 5_000;

/** The most decision reports held while they wait to be sent; past it they are dropped and counted (E5). */
export const DECISION_REPORTS_QUEUE_MAX = 1000;

/** How often waiting decision reports are sent (E5). */
export const DECISION_REPORTS_INTERVAL_MS = 5_000;

/** How long one send of decision reports may take (E5). */
export const DECISION_REPORTS_SEND_TIMEOUT_MS = 5_000;
