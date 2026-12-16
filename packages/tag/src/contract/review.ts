// Copied from AgentCredia's contract (packages/contract/src/review.ts) at release.
// Change it there, not here.

/**
 * A review's status, as the customer's app polls it (plan 07 F1; D66,
 * D128, S8).
 *
 * A review holds the business effect, not the connection (D66): the app
 * records the effect as pending, answers its own client with a `202` and
 * its own status address, and polls us for the reviewer's answer, no more
 * often than every 5 seconds (`REVIEW_POLL_SECONDS`). There are no webhooks.
 *
 * A review is `waiting`, then `approved` or `refused` by a person, or
 * `expired` when nobody answered in time (D128). Its `outcome` is what the
 * app does with the held effect: `proceed` or `refuse`; an expired review's
 * is the one the policy named when it was saved, never a default, and the
 * review is recorded as expired, never as approved or refused.
 *
 * Asked at `GET ${ACTOR_URL}${REVIEW_STATUS_PATH}/{reviewId}` with the app's
 * secret key and the `decisions:request` scope.
 */

import { REVIEW_EXPIRY_OUTCOMES, type ReviewExpiryOutcome } from './policy.js';
import { SENDER_ID_PATTERN } from './identifiers.js';

/** Where a review's status is read: `${REVIEW_STATUS_PATH}/{reviewId}` on the decision service. */
export const REVIEW_STATUS_PATH = '/v1/reviews';

/** A review's states (D128). */
export const REVIEW_STATES = ['waiting', 'approved', 'refused', 'expired'] as const;
export type ReviewState = (typeof REVIEW_STATES)[number];

export interface ReviewStatus {
  reviewId: string;
  state: ReviewState;
  /** What the app does with the held effect; null while waiting. */
  outcome: ReviewExpiryOutcome | null;
  /** When it expires, or expired (ISO 8601). */
  expiresAt: string;
  /** When it was closed, by a person or by its expiry; null while waiting. */
  closedAt: string | null;
}

/** The outcome a review's state gives: a person's answer, else the policy's named outcome at expiry. */
export function reviewOutcome(
  state: ReviewState,
  onExpiry: ReviewExpiryOutcome
): ReviewExpiryOutcome | null {
  switch (state) {
    case 'approved':
      return 'proceed';
    case 'refused':
      return 'refuse';
    case 'expired':
      return onExpiry;
    case 'waiting':
      return null;
  }
}

/**
 * A review as it stands at `now`: one still waiting past its expiry is
 * expired, with the policy's outcome, even before the worker records it.
 */
export function reviewAt(
  r: {
    state: ReviewState;
    onExpiry: ReviewExpiryOutcome;
    expiresAt: Date;
    closedAt: Date | null;
  },
  now: Date
): { state: ReviewState; outcome: ReviewExpiryOutcome | null; closedAt: Date | null } {
  if (r.state === 'waiting' && r.expiresAt.getTime() <= now.getTime()) {
    return { state: 'expired', outcome: r.onExpiry, closedAt: r.expiresAt };
  }
  return { state: r.state, outcome: reviewOutcome(r.state, r.onExpiry), closedAt: r.closedAt };
}

const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$/;

/** Reads a status parsed from JSON; null when it is not one. */
export function readReviewStatus(input: unknown): ReviewStatus | null {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return null;
  }
  const v = input as Record<string, unknown>;
  const time = (t: unknown) =>
    typeof t === 'string' && TIME.test(t) && !Number.isNaN(Date.parse(t));
  if (
    typeof v.reviewId !== 'string' ||
    !SENDER_ID_PATTERN.test(v.reviewId) ||
    typeof v.state !== 'string' ||
    !(REVIEW_STATES as readonly string[]).includes(v.state) ||
    !(v.outcome === null || (REVIEW_EXPIRY_OUTCOMES as readonly unknown[]).includes(v.outcome)) ||
    !time(v.expiresAt) ||
    !(v.closedAt === null || time(v.closedAt))
  ) {
    return null;
  }
  const state = v.state as ReviewState;
  // A waiting review has no outcome; a closed one always has one.
  if ((state === 'waiting') !== (v.outcome === null)) {
    return null;
  }
  return {
    reviewId: v.reviewId,
    state,
    outcome: v.outcome as ReviewExpiryOutcome | null,
    expiresAt: v.expiresAt as string,
    closedAt: v.closedAt as string | null,
  };
}
