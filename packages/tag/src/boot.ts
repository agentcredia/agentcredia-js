/**
 * The tag's start (plan 05; rows D2 to D7, E3): shared by the script
 * (`actor.ts`, reading its attributes) and the bundled build (`npm.ts`,
 * taking options).
 *
 *   page.ts     the page's life: page views, the early send, the send when
 *               hidden, the guards (row D2)
 *   session.ts  the session and its cookie on the main domain (row D3)
 *   summary.ts  the input summary, measurement mode only (row D4)
 *   tokens.ts   the token requests (row D5)
 *   state.ts    the browser's own state, protection mode's signals (row D6)
 *   consent.ts  consent; life.ts stops everything when it is withdrawn (D6)
 *   surfaces.ts the rendering surfaces, reduced to classes, read by the
 *               deferred part after the page in measurement mode (D7)
 *
 * The two modes (D102, D160), protection when none is named:
 *   - protection reads the browser's own state and adds no listener for
 *     pointer, key, touch, wheel, scroll, input, clipboard or composition
 *     events; it starts at once;
 *   - measurement reads the full set and does nothing on the device, no
 *     cookie, no storage, no request, until consent is given (D23, S8).
 * In either, consent withdrawn stops the tag: listeners removed, both
 * cookies deleted, nothing more sent. The first paused answer stops it too,
 * deleting and storing nothing (D140). The environment, where named, is on
 * every event (D139).
 *
 * The page's calls (`TAG_GLOBAL`, queued until the tag loads):
 * `agentcredia('consent', true | false)`, `agentcredia('declare', { feature })`
 * and `agentcredia('flush')`.
 *
 * For the person at the keyboard (D223), sending nothing and adding nothing
 * to the evidence: `agentcredia('session')` returns the session ID (null
 * while the tag is not running), and `agentcredia('debug', true | false)`
 * shows or hides the debug panel, which a page may also ask for in its setup
 * (`data-debug`, or `debug: true`). The panel is a file of its own
 * (`debug.ts`), loaded only then.
 */

import {
  ACTION_COMMAND,
  SESSION_COOKIE,
  activityFactsOf,
  SUMMARY_FACTS_KEY,
  SUMMARY_VERSION,
  TAG_GLOBAL,
  TAG_RELEASE,
  TOKEN_CLEAR_PATH,
  TOKEN_COOKIE,
  readDeclaration,
  summaryFacts,
  type ActorEvent,
  type StateValue,
  type TagDebugInfo,
  type TagSummary,
} from './contract/index.js';

import { startActions, type Actions } from './actions.js';
import { startPageTime } from './page-time.js';
import type { TagConfig } from './config.js';
import { watchConsent } from './consent.js';
import { startLife, type Life } from './life.js';
import { startPageLife, type PageLife } from './page.js';
import { createSender, type Answer } from './send.js';
import { startSession } from './session.js';
import { startBrowserState } from './state.js';
import { startInputSummary } from './summary.js';
import { startTokenRequests, type TokenRequests } from './tokens.js';

const LOADED = '__agentcrediaTag';

/**
 * The tag's private global: where a script-loaded deferred part hands its
 * classes back, and where the debug panel reads what the tag is doing and
 * leaves its own handle (D223).
 */
export const TAG_HOST: {
  deferred?: (flags: Record<string, StateValue>) => void;
  info?: () => TagDebugInfo;
  panel?: { remove(): void } | null;
  /** The last word on the panel: shown or hidden, for a panel still loading. */
  want?: boolean;
} = {};

/** The sends to the collector from this page, for the debug panel: a count and the last answer. */
interface Sends {
  n: number;
  last: Answer;
}

/** The tag once it runs: its page's life and its session. */
interface Running {
  page: PageLife;
  session: () => string;
  /** Measurement mode's alone (D250, D160): null in protection mode. */
  actions: Actions | null;
}

/** Shows the debug panel (D223; the entry's own way, as the deferred part's). */
export type DebugLoader = () => void;

/** Consent withdrawn, as opposed to a pause: only then are the cookies deleted. */
let withdrawn = false;

type Call = [string, ...unknown[]];

/** Loads the deferred part and hands its classes on (D82; the entry's own way). */
export type DeferredLoader = (onFlags: (flags: Record<string, StateValue>) => void) => void;

/** Starts the tag's work on the page; returns the page's life and its session for the calls. */
function run(
  config: TagConfig,
  life: Life,
  loadDeferred: DeferredLoader | null,
  pause: () => void,
  sends: Sends
): Running {
  const prerendered = (document as Document & { prerendering?: boolean }).prerendering === true;
  const page_ = {
    jar: document,
    hostname: location.hostname,
    secure: location.protocol === 'https:',
  };
  const session = startSession({ ...page_, now: () => Date.now(), stopped: life.stopped });
  const state = startBrowserState(window, { prerendered }, life);
  const measuring = config.mode === 'measurement';
  let tokens: TokenRequests | null = null;
  let quiet: (() => void) | null = null;
  // The input summary is measurement mode's alone (D160), with a life of its
  // own, so that input rules switched off (row F5) stop it and nothing else.
  const inputLife = startLife();
  life.onStop(() => inputLife.stop());
  const input = measuring
    ? startInputSummary(
        window,
        {
          prerendered,
          inFrame: window.top !== window.self,
          onActivity: () => {
            tokens?.activity();
            quiet?.();
          },
        },
        inputLife
      )
    : null;
  const send = createSender(window);
  const page = startPageLife(
    window,
    config,
    (url, body, onAnswer) => {
      if (!life.stopped()) {
        sends.n += 1;
        send(url, body, (a) => {
          sends.last = a;
          onAnswer?.(a);
        });
      }
    },
    session,
    input,
    life
  );
  quiet = page.activity;
  // What the actor did and for how long (D250): measurement mode only, so
  // protection mode adds no listener for it (D160). Page time rides every
  // send of the page view whatever the capture setting says; the actions
  // wait for the send when hidden, the page view's end or a send the page
  // asks for, and a submit sends at once (plan 35 H2; D412 Q7 clarified).
  const actions = measuring
    ? startActions(
        window,
        config.actions ?? 'auto',
        life,
        () => page.sendActivity(),
        config.linkAddress ?? 'path'
      )
    : null;
  if (measuring) {
    const timer = startPageTime(document, life);
    page.setActivity({
      facts: (ended, withActions) => {
        const taken = withActions ? actions?.take() : null;
        return activityFactsOf({
          actions: taken?.actions ?? [],
          actionsCapped: taken?.capped ?? false,
          pageTime: timer.totals(ended),
          // Said only when the page asked for the whole address (D398 point 11).
          ...(config.linkAddress === 'full' ? { linkAddress: 'full' as const } : {}),
        }) as ActorEvent['facts'];
      },
      newPageView: () => {
        actions?.newPageView();
        timer.newPageView();
      },
    });
  }
  page.setEvidence(() => {
    const base: TagSummary = input
      ? input.summary()
      : {
          version: SUMMARY_VERSION,
          mode: measuring ? 'measurement' : 'protection',
          state: {},
          segments: [],
        };
    return {
      [SUMMARY_FACTS_KEY]: summaryFacts({ ...base, state: state.flags() }),
    } as ActorEvent['facts'];
  });
  const t = startTokenRequests({
    config,
    cookies: session.cookies,
    fetch: typeof fetch === 'function' ? fetch.bind(window) : undefined,
    visible: () => document.visibilityState !== 'hidden',
    pageViewId: page.pageViewId,
    sessionId: session.id,
    evidence: page.evidence,
    revision: () => input?.revision() ?? 0,
    filling: () => input?.filling() ?? false,
    now: () => Date.now(),
    setTimer: life.timer,
    clearTimer: life.clear,
    stopped: life.stopped,
    onPaused: pause,
    // Input rules off for the company (row F5): every input listener goes,
    // and the summary carries no input from now on.
    onInputOff: () => inputLife.stop(),
  });
  tokens = t;
  page.onPaused(pause);
  // The deferred part (row D7): measurement mode only, after the page has
  // loaded and settled, by the entry's own loader (a script beside the tag,
  // or a module the customer's bundler split off, row E3).
  if (measuring && loadDeferred) {
    const load = (): void => {
      life.timer(() => loadDeferred((flags) => !life.stopped() && state.deferred(flags)), 1_000);
    };
    if (document.readyState === 'complete') {
      load();
    } else {
      life.listen(window, 'load', load, { once: true });
    }
  }
  page.onPageView((how) => {
    state.restored(how.restored === true);
    t.pageViewStarted();
  });
  // A submit asks for a token as evidence and never waits; past the cap its
  // evidence goes to the collector instead (D124, S5).
  life.listen(
    document,
    'submit',
    (e: Event) => {
      if (e.isTrusted && !t.submitted()) {
        page.sendEvidence();
      }
    },
    { passive: true }
  );
  // Withdrawn consent: both cookies deleted before the tag stops. A pause
  // deletes nothing and stores nothing (D140). On the same-origin path the
  // token's cookie is HttpOnly, which script cannot delete: the tag asks the
  // page's own site once to clear it, and nothing goes to us (a follow-up
  // under E2).
  life.onStop(() => {
    if (withdrawn) {
      session.cookies.write(SESSION_COOKIE, '', 0);
      session.cookies.write(TOKEN_COOKIE, '', 0);
      if (config.actorForwarded && typeof fetch === 'function') {
        try {
          void fetch(`${config.actorOrigin}${TOKEN_CLEAR_PATH}`, {
            method: 'POST',
            keepalive: true,
            credentials: 'same-origin',
          }).catch(() => undefined);
        } catch {
          // The page and its forms never wait for us.
        }
      }
    }
  });
  page.start();
  return { page, session: session.id, actions };
}

/**
 * Starts the tag on this page, once however many entries ask (a script and a
 * bundle together run one tag). `host` is the tag's private global, where a
 * script-loaded deferred part hands its classes back.
 */
export function boot(
  config: TagConfig,
  loadDeferred: DeferredLoader | null,
  loadDebug: DebugLoader | null = null
): void {
  const w = window as unknown as Window & Record<string, unknown>;
  if (w[LOADED]) {
    return;
  }
  w[LOADED] = TAG_HOST;
  const life = startLife();
  const sends: Sends = { n: 0, last: null };
  let running: Running | null = null;
  // The first paused answer (D140): the tag stops for this page, remembering
  // the pause in memory only; the next page load starts afresh.
  const pause = (): void => life.stop();
  const measuring = config.mode === 'measurement';
  const consent = watchConsent(window, (granted) => {
    if (!granted) {
      // Refused or withdrawn: a running tag stops; one waiting never starts.
      if (running) {
        withdrawn = true;
        life.stop();
      }
      return;
    }
    if (!running && measuring && !life.stopped()) {
      running = run(config, life, loadDeferred, pause, sends);
    }
  });
  if (!measuring && consent.current() !== false) {
    running = run(config, life, loadDeferred, pause, sends);
  }
  // What the debug panel reads (D223): about the tag on this page, sent nowhere.
  TAG_HOST.info = () => {
    const on = running !== null && !life.stopped();
    return {
      version: TAG_RELEASE,
      mode: config.mode,
      state: on
        ? 'running'
        : withdrawn || consent.current() === false
          ? 'consent_withdrawn'
          : running
            ? 'paused'
            : 'waiting_for_consent',
      session: on ? running!.session() : null,
      pageView: on ? running!.page.pageViewId() : null,
      sends: sends.n,
      last: sends.last,
      // The page view's actions (D250), as recorded: the panel lists them.
      actions: on
        ? (running!.actions?.list() ?? []).map((a) => ({
            type: a.type,
            atMs: a.atMs,
            label: a.name ?? a.text ?? a.element ?? null,
          }))
        : [],
    };
  };
  const debug = (show: boolean): void => {
    TAG_HOST.want = show;
    TAG_HOST.panel?.remove();
    TAG_HOST.panel = null;
    if (show) {
      loadDebug?.();
    }
  };

  // The page's calls, and those it queued before the tag loaded.
  const queued = (w[TAG_GLOBAL] as { q?: ArrayLike<unknown>[] } | undefined)?.q ?? [];
  const call = (name: unknown, arg?: unknown): unknown => {
    const page = running?.page;
    if (name === 'session') {
      return TAG_HOST.info!().session;
    }
    if (name === 'debug') {
      debug(arg !== false);
    } else if (name === 'consent' && typeof arg === 'boolean') {
      consent.set(arg);
    } else if (name === 'declare' && page && !life.stopped()) {
      const d = readDeclaration({
        by: 'customer_app',
        ...(typeof arg === 'object' && arg ? arg : {}),
      });
      if (d) {
        page.sendDeclaration(d as unknown as ActorEvent['facts'][string]);
      }
    } else if (name === 'flush' && page && !life.stopped()) {
      page.sendEvidence();
    } else if (name === ACTION_COMMAND && !life.stopped()) {
      // An action the customer names (D250): recorded in measurement mode, riding the next send.
      running?.actions?.named(arg);
    }
    return undefined;
  };
  w[TAG_GLOBAL] = (...args: unknown[]) => call(args[0], args[1]);
  for (const args of Array.from(queued)) {
    const a = Array.from(args) as Call;
    call(a[0], a[1]);
  }
  if (config.debug) {
    debug(true);
  }
}
