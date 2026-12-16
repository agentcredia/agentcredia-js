// Copied from AgentCredia's contract (packages/contract/src/sender-counts.ts) at release.
// Change it there, not here.

/**
 * A sender's own counts (plan 04 G4; D59, D73): how many events an SDK had
 * accepted, saw rejected and dropped, by reason, since its last report was
 * kept. The loss budget is measured three ways (D73), and this is the
 * second: what the senders say they tried to send.
 *
 * The block travels in the envelope, optional, under `senderCounts`. A
 * block that is not well formed is left out of the validated envelope; it
 * never costs an event. The collector carries it in a queue message of its
 * own and says in its answer whether it was kept (`countsKept`); the sender
 * clears what it reported only then. The ingest service adds it to an hourly
 * table per app, source and SDK.
 *
 * `decisionErrors` (plan 07 G12; D198, D196 d) counts the decisions that
 * failed inside the SDK before a route's settings were read: the request
 * went on, on a fail-closed route too. It is optional; a block without it
 * (an older SDK) reads as none.
 *
 * `excluded` (plan 26 2.5; D350, D353) counts the events the collector
 * answered `excluded`: left untracked by the company's own switches, or a
 * prefetch (D362). Never a refusal or a loss, so never in `rejected`. It
 * is optional, sent and read only when not 0, so a block from before it, or
 * from an SDK that has seen none, is unchanged; a reader takes it as 0 when
 * absent.
 *
 * `held` and `heldAgents` (plan 32 B2; D393) are what the SDK held back
 * while the company's plan was paused: requests it captured and did not
 * queue, and those it cleared from its queue at the pause; and, of those
 * it captured, the most frequent User-Agents with their counts (at most
 * `HELD_AGENTS_MAX`, each cut to `HELD_USER_AGENT_MAX`). The collector reads
 * them on a paused refusal, adds the held requests to the company's
 * `paused` count and matches the User-Agents against the agent list, then
 * answers `heldKept`; the SDK clears only these two then. Optional, sent
 * only when not 0 or empty, absent from an older block.
 */

/** The envelope field the block travels under. */
export const SENDER_COUNTS_FIELD = 'senderCounts';

/** Why a sender dropped an event before the collector could take it. */
export const SENDER_DROP_REASONS = [
  /** Its queue was full. */
  'queue_full',
  /** The event alone does not fit in a batch. */
  'too_large',
  /** Not an event the collector could take. */
  'invalid',
  /** Not sent after every try. */
  'send_failed',
  /** Refused as a whole (400, 413), or held when the keys stopped working. */
  'refused',
  /** The company's plan is paused (D74). */
  'paused',
] as const;
export type SenderDropReason = (typeof SENDER_DROP_REASONS)[number];

/** The largest count one report carries; a sender sends the rest in its next. */
export const SENDER_COUNT_MAX = 1_000_000_000;

/** The sender's name and version, as `name/version`. */
export const SENDER_NAME_PATTERN = /^[A-Za-z0-9._+-]{1,40}\/[A-Za-z0-9._+-]{1,20}$/;

/** The most User-Agents a block's `heldAgents` carries (plan 32 B2). */
export const HELD_AGENTS_MAX = 20;
/** The longest User-Agent a `heldAgents` line carries; longer ones are cut. */
export const HELD_USER_AGENT_MAX = 256;
/** The most distinct User-Agents an SDK tallies while paused; a further one is counted in `held` only. */
export const HELD_AGENTS_TRACKED = 100;

/** One User-Agent of the held requests, and how many carried it. */
export interface HeldAgent {
  userAgent: string;
  n: number;
}

export interface SenderCounts {
  /** `agentcredia-server-node/0.0.1`. */
  sdk: string;
  /** Events the collector accepted. */
  sent: number;
  /** Events the collector read and did not accept, for good. */
  rejected: number;
  /** Events dropped before the collector took them, by reason. */
  dropped: Record<SenderDropReason, number>;
  /**
   * Decisions that failed inside the SDK before a route's settings were read
   * (D198). Optional on the wire; `readSenderCounts` always gives it, 0 when
   * absent. A queue message from before it may lack it.
   */
  decisionErrors?: number;
  /** Events the collector answered `excluded` (plan 26). Optional; 0 when absent. */
  excluded?: number;
  /** Requests held back while paused (plan 32 B2). Optional; 0 when absent. */
  held?: number;
  /** The most frequent User-Agents of the held requests (plan 32 B2). Optional; none when absent. */
  heldAgents?: HeldAgent[];
}

function readHeldAgents(v: unknown): HeldAgent[] | null {
  if (v === undefined) {
    return [];
  }
  if (!Array.isArray(v) || v.length > HELD_AGENTS_MAX) {
    return null;
  }
  const out: HeldAgent[] = [];
  for (const a of v) {
    if (typeof a !== 'object' || a === null || Array.isArray(a)) {
      return null;
    }
    const { userAgent, n } = a as Record<string, unknown>;
    if (
      typeof userAgent !== 'string' ||
      userAgent.length === 0 ||
      userAgent.length > HELD_USER_AGENT_MAX ||
      !isCount(n) ||
      n === 0
    ) {
      return null;
    }
    out.push({ userAgent, n });
  }
  return out;
}

/**
 * The block's `heldAgents` from a tally: the most frequent first (then by
 * User-Agent, so both SDKs give the same), at most `HELD_AGENTS_MAX`, each
 * User-Agent cut to `HELD_USER_AGENT_MAX` and each count capped.
 */
export function heldAgentsReport(tally: readonly HeldAgent[]): HeldAgent[] {
  return [...tally]
    .filter((a) => a.n > 0 && a.userAgent.length > 0)
    .sort(
      (a, b) => b.n - a.n || (a.userAgent < b.userAgent ? -1 : a.userAgent > b.userAgent ? 1 : 0)
    )
    .slice(0, HELD_AGENTS_MAX)
    .map((a) => ({
      userAgent: a.userAgent.slice(0, HELD_USER_AGENT_MAX),
      n: Math.min(a.n, SENDER_COUNT_MAX),
    }));
}

const isCount = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= SENDER_COUNT_MAX;

/** The block when it is well formed (missing drop reasons read as 0), else null. */
export function readSenderCounts(value: unknown): SenderCounts | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null;
  }
  const v = value as Record<string, unknown>;
  if (typeof v.sdk !== 'string' || !SENDER_NAME_PATTERN.test(v.sdk)) {
    return null;
  }
  if (!isCount(v.sent) || !isCount(v.rejected)) {
    return null;
  }
  const raw = v.dropped ?? {};
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return null;
  }
  const dropped = {} as Record<SenderDropReason, number>;
  for (const reason of SENDER_DROP_REASONS) {
    const n = (raw as Record<string, unknown>)[reason] ?? 0;
    if (!isCount(n)) {
      return null;
    }
    dropped[reason] = n;
  }
  const decisionErrors = v.decisionErrors ?? 0;
  if (!isCount(decisionErrors)) {
    return null;
  }
  const excluded = v.excluded ?? 0;
  if (!isCount(excluded)) {
    return null;
  }
  const held = v.held ?? 0;
  if (!isCount(held)) {
    return null;
  }
  const heldAgents = readHeldAgents(v.heldAgents);
  if (heldAgents === null) {
    return null;
  }
  return {
    sdk: v.sdk,
    sent: v.sent,
    rejected: v.rejected,
    dropped,
    decisionErrors,
    // Carried only when not 0, as it is sent (plan 26).
    ...(excluded > 0 ? { excluded } : {}),
    // Carried only when there are some, as they are sent (plan 32 B2).
    ...(held > 0 ? { held } : {}),
    ...(heldAgents.length > 0 ? { heldAgents } : {}),
  };
}

/** True when a block counts nothing. */
export function isEmptySenderCounts(c: SenderCounts): boolean {
  return (
    c.sent === 0 &&
    c.rejected === 0 &&
    (c.decisionErrors ?? 0) === 0 &&
    (c.excluded ?? 0) === 0 &&
    (c.held ?? 0) === 0 &&
    (c.heldAgents ?? []).length === 0 &&
    SENDER_DROP_REASONS.every((r) => c.dropped[r] === 0)
  );
}

/**
 * What an SDK sends from its pending counts (D198): each count at most
 * `SENDER_COUNT_MAX` (the rest goes in its next report), `decisionErrors`
 * always present, and nothing at all when every count is 0. The shared
 * fixture `fixtures/sender-counts.json` holds both SDKs to it (S11).
 */
export function senderCountsReport(pending: SenderCounts): SenderCounts | null {
  const cap = (n: number) => Math.min(n, SENDER_COUNT_MAX);
  const block: SenderCounts = {
    sdk: pending.sdk,
    sent: cap(pending.sent),
    rejected: cap(pending.rejected),
    dropped: Object.fromEntries(
      SENDER_DROP_REASONS.map((r) => [r, cap(pending.dropped[r] ?? 0)])
    ) as Record<SenderDropReason, number>,
    decisionErrors: cap(pending.decisionErrors ?? 0),
    // Sent only when not 0 (plan 26): an older block is unchanged.
    ...((pending.excluded ?? 0) > 0 ? { excluded: cap(pending.excluded ?? 0) } : {}),
    // Sent only when there are some (plan 32 B2).
    ...((pending.held ?? 0) > 0 ? { held: cap(pending.held ?? 0) } : {}),
    ...(heldAgentsReport(pending.heldAgents ?? []).length > 0
      ? { heldAgents: heldAgentsReport(pending.heldAgents ?? []) }
      : {}),
  };
  return isEmptySenderCounts(block) ? null : block;
}
