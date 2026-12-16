/**
 * Reporting whether the app applied a decision's action (plan 07 E5; D68):
 * returned, applied and unreported stay apart. The SDK queues each report
 * and sends them in the background, at most `DECISION_REPORTS_MAX` a send,
 * every few seconds and on close, as it sends events.
 *
 *   - `report` never waits, never throws and never calls us in a request's
 *     way; a full queue drops the newest report (an unreported decision).
 *   - A send that gets no answer, a 429 or a 5xx keeps its reports for the
 *     next; any other refusal drops them (they would never be kept).
 */

import { isRetryableStatus } from './contract/answer.js';
import { DECISION_REPORTS_MAX, type ChallengeOutcome, type DecisionReport, type DecisionReportKind } from './contract/decision-report.js';
import { DECISION_REPORTS_INTERVAL_MS, DECISION_REPORTS_QUEUE_MAX, DECISION_REPORTS_SEND_TIMEOUT_MS } from './contract/route-figures.js';

/** The most reports held while they wait to be sent (a contract value, C8). */
export const REPORTS_QUEUE_MAX = DECISION_REPORTS_QUEUE_MAX;
/** How often waiting reports are sent (a contract value, C8). */
export const REPORTS_INTERVAL_MS = DECISION_REPORTS_INTERVAL_MS;
const SEND_TIMEOUT_MS = DECISION_REPORTS_SEND_TIMEOUT_MS;

export interface DecisionReporter {
  report(decisionId: string, kind: DecisionReportKind, challengeOutcome?: ChallengeOutcome): void;
  /** Sends what is waiting; resolves when it is sent or cannot be now. Never throws. */
  flush(): Promise<void>;
  /** Waiting to be sent, and dropped because the queue was full. */
  stats(): { waiting: number; dropped: number };
  close(): void;
}

export function createDecisionReporter(opts: {
  url: string;
  secretKey: string;
  fetch: typeof fetch;
  intervalMs?: number;
}): DecisionReporter {
  const waiting: DecisionReport[] = [];
  let dropped = 0;
  let sending: Promise<void> | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;

  const sendOnce = async (): Promise<boolean> => {
    const batch = waiting.slice(0, DECISION_REPORTS_MAX);
    if (batch.length === 0) {
      return false;
    }
    try {
      const res = await opts.fetch(opts.url, {
        method: 'POST',
        headers: { authorization: `Bearer ${opts.secretKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({ reports: batch }),
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
      });
      if (!res.ok && isRetryableStatus(res.status)) {
        return false;
      }
    } catch {
      return false;
    }
    // Kept, or refused for good: either way these are done.
    waiting.splice(0, batch.length);
    return waiting.length > 0;
  };

  const flush = (): Promise<void> => {
    sending ??= (async () => {
      while (await sendOnce()) {
        // Next batch.
      }
    })().finally(() => {
      sending = null;
    });
    return sending;
  };

  const start = () => {
    if (timer) {
      return;
    }
    timer = setInterval(() => void flush(), opts.intervalMs ?? REPORTS_INTERVAL_MS);
    (timer as { unref?: () => void }).unref?.();
  };

  return {
    report(decisionId, kind, challengeOutcome) {
      try {
        if (waiting.length >= REPORTS_QUEUE_MAX) {
          dropped += 1;
          return;
        }
        // A step-up's report names its outcome, or it is not one.
        if (kind === 'challenge' && !challengeOutcome) {
          return;
        }
        waiting.push(
          kind === 'challenge' ? { decisionId, kind, challengeOutcome } : { decisionId, kind }
        );
        start();
        if (waiting.length >= DECISION_REPORTS_MAX) {
          void flush();
        }
      } catch {
        // Never in the way of the customer's request.
      }
    },
    flush,
    stats: () => ({ waiting: waiting.length, dropped }),
    close() {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    },
  };
}
