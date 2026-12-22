/**
 * The page's life (plan 05 D2; D56, D126): when the tag sends, and which
 * page view each send belongs to.
 *
 *   - One page view ID per page view, in memory only, on every send (D126).
 *     A page view starts at a full load, at a route change in a single-page
 *     app (the path changes, no reload), and at a page restored from the
 *     back/forward cache. A query or fragment change alone starts none, and
 *     neither does a tab hidden and shown again.
 *   - One early send when the page view starts: its `page_view` event.
 *   - A send when the page is hidden (`visibilitychange`), with `pagehide` as
 *     the backup, once per hiding: an `evidence` event of the page view, the
 *     place rows D4 and D6 put the summary.
 *   - A send when input goes quiet (D229; plan 14 C4): the same `evidence`
 *     event, when the input has changed since the last one and has then been
 *     quiet for `QUIET_SEND_MS`, the page visible; at most `QUIET_SENDS_MAX`
 *     a page view, `QUIET_SEND_GAP_MS` apart. A tab left open and visible
 *     would otherwise say nothing after its page view. Measurement mode
 *     only: protection mode reads no input, so nothing calls for it.
 *   - A prerendered page sends nothing until it is shown; one never shown
 *     sends nothing at all.
 *   - In a frame, the tag counts that document's own page views and reacts
 *     to nothing of the page around it.
 *
 * A page view whose address carries a test link's parameter reports the
 * link's ID as a fact (D230): the one thing the tag reads from a query
 * string, taken only when it has the ID's exact shape. It is no evidence;
 * it lets the customer find the traffic that came through a link they made.
 *
 * Every send carries the session ID (D123; `session.ts`) and is an envelope
 * with the public key and the page's origin
 * (`PAGE_ORIGIN_FIELD`), so the collector can check the host even when a
 * page-exit beacon carries none in its headers.
 */

import {
  ENVELOPE_VERSION,
  EVENTS_PATH,
  FORWARDED_FIELD,
  PAGE_ORIGIN_FIELD,
  PUBLIC_KEY_FIELD,
  type ActorEvent,
} from './contract/index.js';

import {
  DECLARATION_FACTS_KEY,
  SEND_FACTS_KEY,
  SENDER_NAME_FIELD,
  SUMMARY_FACTS_KEY,
  TAG_RELEASE,
  TAG_SENDER_NAME,
  TEST_LINK_FACTS_KEY,
  summaryFacts,
  testLinkIdOfQuery,
  type TagEvidenceSend,
} from './contract/index.js';

import type { TagConfig } from './config.js';
import { newId } from './ids.js';
import type { Answer, Sender } from './send.js';
import type { Session } from './session.js';
import type { Life } from './life.js';
import type { InputSummary } from './summary.js';

/** How long the input must be quiet before the page view's evidence is sent (D229). A first guess. */
export const QUIET_SEND_MS = 5_000;
/** The least time between two quiet sends of a page view (D229). */
export const QUIET_SEND_GAP_MS = 30_000;
/** The most quiet sends a page view (D229). */
export const QUIET_SENDS_MAX = 3;

/** What the tag needs of the window; a test passes its own. */
export interface PageWindow {
  location: { pathname: string; origin: string; search?: string };
  history: History;
  document: Document;
  addEventListener: Window['addEventListener'];
  removeEventListener: Window['removeEventListener'];
  dispatchEvent: Window['dispatchEvent'];
}

export interface PageLife {
  /** Starts the first page view (now, or when a prerendered page is shown). */
  start(): void;
  /** The current page view's ID; null before the page is shown. */
  pageViewId(): string | null;
  /** The facts an evidence send carries now (the summary, D4). */
  evidence(): ActorEvent['facts'];
  /** Sends the current page view's evidence to the collector now. */
  sendEvidence(): void;
  /** Called on activity (a count): arms the quiet send (D229). */
  activity(): void;
  /** Called after each page view's early send (the token's first request, D5). */
  onPageView(fn: (how: { restored?: boolean }) => void): void;
  /** Called on the first paused answer from the collector (D140). */
  onPaused(fn: () => void): void;
  /** Sends a declaration by the customer's own AI feature (D42; row D6). */
  sendDeclaration(declaration: ActorEvent['facts'][string]): void;
  /** Adds what a later row computes to an evidence send (D6). */
  setEvidence(build: () => ActorEvent['facts']): void;
  /**
   * The page view's activity (D250, plan 16 C5): `facts` gives the page time
   * and, with `actions`, the actions not sent yet, or null; it rides every
   * collector send of the page view as a second event, the actions only on
   * the send when hidden, the end, a submit and a send the page asks for
   * (plan 35 H2). `newPageView` is called as a page view begins.
   */
  setActivity(activity: {
    facts(ended: boolean, actions: boolean): ActorEvent['facts'] | null;
    newPageView(): void;
  }): void;
  /** Sends the current page view's activity now, alone, when there is any (a submit). */
  sendActivity(): void;
}

export function startPageLife(
  w: PageWindow,
  config: TagConfig,
  send: Sender,
  session: Session,
  input: InputSummary | null,
  life: Life,
  now: () => Date = () => new Date()
): PageLife {
  const doc = w.document;
  let pageViewId: string | null = null;
  let path = w.location.pathname;
  let sentSinceHidden = false;
  // The quiet send (D229): how much was counted when evidence last left the
  // page (to the collector, or with a token request), and this page view's
  // quiet sends so far.
  const counted = (): number => input?.revision() ?? 0;
  let sentAt = 0;
  let quietSends = 0;
  let lastQuiet = -Infinity;
  let quietTimer: unknown = null;
  const pageViewHooks: Array<(how: { restored?: boolean }) => void> = [];
  const pausedHooks: Array<() => void> = [];
  let evidence: () => ActorEvent['facts'] = () =>
    (input ? { [SUMMARY_FACTS_KEY]: summaryFacts(input.summary()) } : {}) as ActorEvent['facts'];
  let activity: {
    facts(ended: boolean, actions: boolean): ActorEvent['facts'] | null;
    newPageView(): void;
  } | null = null;
  // Whether the page view's last send, with `ended`, has gone (D250 point 3).
  let endSent = false;

  // `actions`: whether this send carries the actions waiting (plan 35 H2; D412
  // Q7 clarified): the send when hidden, the page view's end, a submit and a
  // send the page asks for. The early send, the quiet sends and a declaration
  // carry page time alone, which stays on every send (D250 point 3).
  const post = (
    event: ActorEvent,
    onAnswer?: (a: Answer) => void,
    ended = false,
    actions = false
  ): void => {
    if (life.stopped()) {
      return;
    }
    // Every send is activity, and carries the session (D123) and, where the
    // page names it, its environment (D139).
    session.touch();
    event.sessionId = session.id();
    if (config.environment) {
      event.environment = config.environment;
    }
    const at = now().toISOString();
    const events = [event];
    // What the actor did since the last send (D250 point 4): a second event
    // of the same page view, never a request of its own but for a submit.
    const done =
      event.kind !== 'activity' && event.pageViewId
        ? activity?.facts(ended || endSent, actions)
        : null;
    if (done) {
      events.push({
        id: newId(),
        kind: 'activity',
        occurredAt: at,
        sessionId: event.sessionId,
        pageViewId: event.pageViewId,
        ...(config.environment ? { environment: config.environment } : {}),
        facts: done,
      });
    }
    send(
      `${config.collectorOrigin}${EVENTS_PATH}`,
      JSON.stringify({
        version: ENVELOPE_VERSION,
        sentAt: at,
        [PUBLIC_KEY_FIELD]: config.publicKey,
        [PAGE_ORIGIN_FIELD]: w.location.origin,
        // The tag's own name and version, for the record's screens (D220).
        [SENDER_NAME_FIELD]: `${TAG_SENDER_NAME}/${TAG_RELEASE}`,
        // Sent to the page's own site: the customer's server passes it on (D163's amendment).
        ...(config.collectorForwarded ? { [FORWARDED_FIELD]: true } : {}),
        events,
      }),
      (a) => {
        // The first paused answer stops the tag for the page (D140).
        if (a?.code === 'paused') {
          pausedHooks.forEach((fn) => fn());
        } else {
          onAnswer?.(a);
        }
      }
    );
  };

  // `send` names what sent it (D249's amendment): a send asked for by the
  // page (a submit past the token cap, `flush`) carries none.
  const sendEvidence = (send?: TagEvidenceSend, ended = false): void => {
    if (pageViewId === null) {
      return;
    }
    sentAt = counted();
    post(
      {
        id: newId(),
        kind: 'evidence',
        occurredAt: now().toISOString(),
        pageViewId,
        facts: send ? { ...evidence(), [SEND_FACTS_KEY]: send } : evidence(),
      },
      undefined,
      ended,
      // Every send but a quiet one: hidden, the end, and a send the page asks for.
      send !== 'quiet'
    );
  };

  // The page view's activity alone, when there is any: a submit's, or the end's.
  const sendActivity = (ended = false): void => {
    const done = pageViewId !== null ? activity?.facts(ended || endSent, true) : null;
    if (done) {
      post({
        id: newId(),
        kind: 'activity',
        occurredAt: now().toISOString(),
        pageViewId: pageViewId!,
        facts: done,
      });
    }
  };

  // The page view's last send (D250 point 3): its evidence when its input
  // changed (or, leaving, when it has not sent since it was hidden), else its
  // activity alone; with `ended`, once.
  const endPageView = (send: TagEvidenceSend): void => {
    if (pageViewId === null || endSent) {
      return;
    }
    if (input?.changed() || (send === 'hidden' && !sentSinceHidden)) {
      sentSinceHidden = true;
      sendEvidence(send, true);
    } else {
      sendActivity(true);
    }
    endSent = true;
  };

  const startPageView = (how: { restored?: boolean } = {}): void => {
    // The page view that ends sends what it saw since its last send (D4) and
    // what its actor did and for how long (D250), before the next begins:
    // whether or not its input changed.
    endPageView('page_end');
    endSent = false;
    activity?.newPageView();
    input?.newPageView(how);
    pageViewId = newId();
    path = w.location.pathname;
    sentSinceHidden = false;
    sentAt = counted();
    quietSends = 0;
    lastQuiet = -Infinity;
    if (quietTimer !== null) {
      life.clear(quietTimer);
      quietTimer = null;
    }
    // A test link's ID, when this page view's address carries one (D230).
    const link = testLinkIdOfQuery(w.location.search);
    // The token's first request waits for the early send's answer, so a
    // paused company's page sends one request and no more (D140).
    post(
      {
        id: newId(),
        kind: 'page_view',
        occurredAt: now().toISOString(),
        pageViewId,
        route: path,
        facts: link ? { [TEST_LINK_FACTS_KEY]: { id: link } } : {},
      },
      () => {
        for (const fn of pageViewHooks) {
          fn(how);
        }
      }
    );
  };

  const hidden = (): void => {
    if (pageViewId === null || sentSinceHidden) {
      return;
    }
    sentSinceHidden = true;
    sendEvidence('hidden');
  };

  life.listen(doc, 'visibilitychange', () => {
    if (doc.visibilityState === 'hidden') {
      hidden();
    } else {
      sentSinceHidden = false;
    }
  });
  // Leaving the page, or entering the back/forward cache: the page view's end.
  life.listen(w, 'pagehide', () => endPageView('hidden'));
  // A page restored from the back/forward cache is a new page view (D126).
  life.listen(w, 'pageshow', (e) => {
    if ((e as PageTransitionEvent).persisted && pageViewId !== null) {
      startPageView({ restored: true });
    }
  });

  // A single-page app's route change: the path changes with no reload.
  const routeMaybeChanged = (): void => {
    if (pageViewId !== null && w.location.pathname !== path) {
      startPageView();
    }
  };
  for (const name of ['pushState', 'replaceState'] as const) {
    const original = w.history[name];
    w.history[name] = function (this: History, ...args: Parameters<History['pushState']>) {
      const r = original.apply(this, args);
      if (!life.stopped()) {
        routeMaybeChanged();
      }
      return r;
    };
    // A stopped tag gives the page its history back.
    life.onStop(() => {
      w.history[name] = original;
    });
  }
  life.listen(w, 'popstate', routeMaybeChanged);

  return {
    start() {
      // A prerendered page waits until it is shown; one never shown sends nothing.
      const prerendering = (doc as Document & { prerendering?: boolean }).prerendering === true;
      if (prerendering) {
        life.listen(doc, 'prerenderingchange', () => startPageView(), { once: true });
      } else {
        startPageView();
      }
    },
    pageViewId: () => pageViewId,
    // Asked for by a token request, which carries it to us: sent, as far as
    // the quiet send is concerned.
    evidence: () => {
      sentAt = counted();
      return evidence();
    },
    sendEvidence: () => sendEvidence(),
    activity() {
      if (quietSends >= QUIET_SENDS_MAX) {
        return;
      }
      if (quietTimer !== null) {
        life.clear(quietTimer);
      }
      quietTimer = life.timer(() => {
        quietTimer = null;
        const at = now().getTime();
        if (
          pageViewId !== null &&
          doc.visibilityState !== 'hidden' &&
          counted() > sentAt &&
          at - lastQuiet >= QUIET_SEND_GAP_MS
        ) {
          quietSends += 1;
          lastQuiet = at;
          sendEvidence('quiet');
        }
      }, QUIET_SEND_MS);
    },
    onPageView(fn) {
      pageViewHooks.push(fn);
    },
    onPaused(fn) {
      pausedHooks.push(fn);
    },
    sendDeclaration(declaration) {
      if (pageViewId === null) {
        return;
      }
      post({
        id: newId(),
        kind: 'evidence',
        occurredAt: now().toISOString(),
        pageViewId,
        facts: { [DECLARATION_FACTS_KEY]: declaration },
      });
    },
    setEvidence(build) {
      evidence = build;
    },
    setActivity(a) {
      activity = a;
    },
    sendActivity,
  };
}
