/**
 * The result token, asked for during the page view (plan 05 D5; D124,
 * D134, S5, S6): the tag asks the decision service (`RESULT_PATH`) and keeps
 * the token in its first-party cookie (`TOKEN_COOKIE`) until it ends, where
 * the customer's server reads it (row G1).
 *
 *   - `first`: once, after the page view's early send;
 *   - `evidence_changed`: while a form is being filled, when the input has
 *     changed since the last token and then been quiet for a moment, so a
 *     token held at submit includes what the person did; at most three;
 *   - `renewal`: shortly before the token ends, only while the page is
 *     visible and there has been activity since the last token (D134); a
 *     hidden or idle tab asks for nothing;
 *   - `form_submit`: at submit, sent as evidence and never waited for.
 *
 * At most five a page view (S6, provisional); past the cap, a submit's
 * evidence goes to the collector instead, so it is not lost. Nothing here
 * waits or stops the page: a form submits at once whatever the token
 * request is doing (D56, S5), and a token that has not arrived is simply not
 * there. A paused answer stops the asking (D140; row D7 stops the rest).
 * An answer that says not to read input (input rules off for the company,
 * row F5) stops the input summary for the page; the rest goes on.
 */

import {
  FORWARDED_FIELD,
  RESULT_PATH,
  RESULT_REQUEST_VERSION,
  TOKEN_COOKIE,
  TOKEN_REQUESTS_PER_PAGE_VIEW_MAX,
  type ActorEvent,
  type TokenRequestTrigger,
} from './contract/index.js';

import type { TagConfig } from './config.js';
import { newId } from './ids.js';
import type { CookieWriter } from './session.js';

/** How long the input must be quiet before a form's change is asked about. */
export const QUIET_MS = 1_500;
/** How long before the token's end it is renewed. */
export const RENEW_BEFORE_MS = 30_000;
/** The most `evidence_changed` requests a page view (S6). */
export const FORM_REQUESTS_MAX = 3;

export interface TokenRequests {
  /** A page view started and its early send went out: ask once. */
  pageViewStarted(): void;
  /** Called on activity (a count): may schedule a form's request. */
  activity(): void;
  /** A form is submitted: ask, never wait. Returns false at the cap. */
  submitted(): boolean;
  /** Whether the service answered paused (the tag stops asking). */
  paused(): boolean;
}

export function startTokenRequests(deps: {
  config: TagConfig;
  cookies: CookieWriter;
  fetch: typeof fetch | undefined;
  visible: () => boolean;
  /** The current page view and session, and its evidence. */
  pageViewId: () => string | null;
  sessionId: () => string;
  evidence: () => ActorEvent['facts'];
  /** How much was counted so far, and whether a form is being filled. */
  revision: () => number;
  filling: () => boolean;
  now: () => number;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (t: unknown) => void;
  /** True once the tag has stopped (consent withdrawn, row D6). */
  stopped: () => boolean;
  /** The first paused answer: the tag stops for the page (D140). */
  onPaused: () => void;
  /** The first answer that says not to read input (row F5). */
  onInputOff?: () => void;
}): TokenRequests {
  let inputOff = false;
  let asked = 0;
  let formAsks = 0;
  let paused = false;
  let lastRevision = -1;
  let expiresAt = 0;
  let quietTimer: unknown = null;
  let renewTimer: unknown = null;

  const ask = (trigger: TokenRequestTrigger): boolean => {
    const pageViewId = deps.pageViewId();
    if (
      deps.stopped() ||
      paused ||
      pageViewId === null ||
      asked >= TOKEN_REQUESTS_PER_PAGE_VIEW_MAX ||
      !deps.fetch
    ) {
      return false;
    }
    asked += 1;
    lastRevision = deps.revision();
    const at = new Date(deps.now()).toISOString();
    const body = JSON.stringify({
      version: RESULT_REQUEST_VERSION,
      publicKey: deps.config.publicKey,
      sentAt: at,
      trigger,
      // Sent to the page's own site: the customer's server passes it on (D163's amendment).
      ...(deps.config.actorForwarded ? { [FORWARDED_FIELD]: true } : {}),
      event: {
        id: newId(),
        kind: 'evidence',
        occurredAt: at,
        sessionId: deps.sessionId(),
        pageViewId,
        // The page's environment, as every other send has it (D139, D249).
        ...(deps.config.environment ? { environment: deps.config.environment } : {}),
        facts: deps.evidence(),
      },
    });
    try {
      void deps
        .fetch(`${deps.config.actorOrigin}${RESULT_PATH}`, {
          method: 'POST',
          body,
          // A submit's request outlives the page it leaves.
          keepalive: trigger === 'form_submit',
          // On the page's own site the token comes back as an HttpOnly cookie,
          // which only a same-origin request keeps (D100, D163's amendment).
          credentials: deps.config.actorForwarded ? 'same-origin' : 'omit',
          headers: { 'content-type': 'text/plain' },
        })
        .then((r) => (r.ok ? r.json() : null))
        .then((answer: unknown) => {
          const a = answer as {
            paused?: unknown;
            token?: unknown;
            expiresAt?: unknown;
            readInput?: unknown;
          } | null;
          if (a?.paused === true) {
            paused = true;
            deps.onPaused();
            return;
          }
          if (deps.stopped()) {
            return;
          }
          if (a?.readInput === false && !inputOff) {
            inputOff = true;
            deps.onInputOff?.();
          }
          if (a && typeof a.expiresAt === 'string') {
            const end = Date.parse(a.expiresAt);
            if (Number.isFinite(end) && end > deps.now()) {
              expiresAt = end;
              // A token in the answer goes in our cookie; none means the page's
              // own site set it, HttpOnly, where page script cannot (D100).
              if (typeof a.token === 'string') {
                deps.cookies.write(TOKEN_COOKIE, a.token, (end - deps.now()) / 1000);
              }
              scheduleRenewal();
            }
          }
        })
        .catch(() => undefined);
    } catch {
      // The request could not start: no token, nothing else.
    }
    return true;
  };

  // D134: renewed shortly before its end, only while visible and after activity.
  const scheduleRenewal = (): void => {
    if (renewTimer !== null) {
      deps.clearTimer(renewTimer);
    }
    renewTimer = deps.setTimer(
      () => {
        renewTimer = null;
        tryRenew();
      },
      Math.max(0, expiresAt - RENEW_BEFORE_MS - deps.now())
    );
  };
  const tryRenew = (): void => {
    if (expiresAt === 0 || deps.now() < expiresAt - RENEW_BEFORE_MS) {
      return;
    }
    if (deps.visible() && deps.revision() > lastRevision) {
      ask('renewal');
    }
  };

  return {
    pageViewStarted() {
      asked = 0;
      formAsks = 0;
      if (quietTimer !== null) {
        deps.clearTimer(quietTimer);
        quietTimer = null;
      }
      ask('first');
    },
    activity() {
      // A renewal that was due while the page was hidden or idle happens now.
      tryRenew();
      if (!deps.filling() || formAsks >= FORM_REQUESTS_MAX) {
        return;
      }
      if (quietTimer !== null) {
        deps.clearTimer(quietTimer);
      }
      quietTimer = deps.setTimer(() => {
        quietTimer = null;
        if (deps.filling() && deps.revision() > lastRevision && formAsks < FORM_REQUESTS_MAX) {
          if (ask('evidence_changed')) {
            formAsks += 1;
          }
        }
      }, QUIET_MS);
    },
    submitted() {
      return ask('form_submit');
    },
    paused: () => paused,
  };
}
