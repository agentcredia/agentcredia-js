// Copied from AgentCredia's contract (packages/contract/src/decision-report.ts) at release.
// Change it there, not here.

/**
 * What the customer's app reports about a decision it was given (plan 07 E5;
 * D68, D135): that it applied the action, or did not. Returned, applied and
 * unreported are kept apart: a decision with no report is unreported.
 *
 * The server SDK sends reports in the background, as it sends events, to
 * `POST ${ACTOR_URL}${DECISION_REPORTS_PATH}` under the app's secret key
 * (`decisions:request`). The service keeps a report only for a decision of
 * that company; any other is not kept and counted, never echoed. A step-up
 * the customer's code ran after a challenge is reported too (plan 07 E7;
 * D135): kind `challenge`, with its outcome.
 */

import { SENDER_ID_PATTERN } from './identifiers.js';

/** Where reports are sent, on the decision service. */
export const DECISION_REPORTS_PATH = '/v1/decision/reports';

/** The kinds a report has today. */
export const DECISION_REPORT_KINDS = ['applied', 'not_applied', 'challenge'] as const;
export type DecisionReportKind = (typeof DECISION_REPORT_KINDS)[number];

/** A step-up's outcome (D135). Only `passed` lets a policy allow what it challenged. */
export const CHALLENGE_OUTCOMES = ['passed', 'failed', 'abandoned'] as const;
export type ChallengeOutcome = (typeof CHALLENGE_OUTCOMES)[number];

/** The most reports one send carries. */
export const DECISION_REPORTS_MAX = 100;

/** The most bytes one send of reports may be: 100 reports of the longest IDs fit with room (plan 07 C8). */
export const DECISION_REPORTS_MAX_BYTES = 16 * 1024;

/** One report. When it was made is the service's receive time, never the sender's clock. */
export interface DecisionReport {
  decisionId: string;
  kind: DecisionReportKind;
  /** Present exactly when the kind is `challenge`. */
  challengeOutcome?: ChallengeOutcome;
}

export interface DecisionReportsBody {
  reports: DecisionReport[];
}

/** The answer: how many reports were kept, and how many named no decision of the company. */
export interface DecisionReportsAnswer {
  kept: number;
  unknown: number;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** The body read and checked; null when any part of it is not one. A refusal never echoes a value. */
export function readDecisionReports(body: unknown): DecisionReportsBody | null {
  if (
    !isRecord(body) ||
    Object.keys(body).some((k) => k !== 'reports') ||
    !Array.isArray(body.reports)
  ) {
    return null;
  }
  if (body.reports.length === 0 || body.reports.length > DECISION_REPORTS_MAX) {
    return null;
  }
  const reports: DecisionReport[] = [];
  for (const r of body.reports) {
    if (
      !isRecord(r) ||
      Object.keys(r).some((k) => !['decisionId', 'kind', 'challengeOutcome'].includes(k)) ||
      typeof r.decisionId !== 'string' ||
      !SENDER_ID_PATTERN.test(r.decisionId) ||
      typeof r.kind !== 'string' ||
      !(DECISION_REPORT_KINDS as readonly string[]).includes(r.kind) ||
      // A step-up's outcome is named exactly when the kind is `challenge`.
      (r.kind === 'challenge') !==
        (typeof r.challengeOutcome === 'string' &&
          (CHALLENGE_OUTCOMES as readonly string[]).includes(r.challengeOutcome)) ||
      (r.kind !== 'challenge' && r.challengeOutcome !== undefined)
    ) {
      return null;
    }
    reports.push({
      decisionId: r.decisionId,
      kind: r.kind as DecisionReportKind,
      ...(r.kind === 'challenge'
        ? { challengeOutcome: r.challengeOutcome as ChallengeOutcome }
        : {}),
    });
  }
  return { reports };
}
