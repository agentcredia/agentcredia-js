/**
 * The browser's own state (plan 05 D6; D160): one flag for each signal of
 * protection mode that the tag reads, nothing about the person. Protection
 * mode sends these and nothing else; measurement mode sends them beside its
 * input summary (D18: measurement is the full set).
 *
 *   script_executed          the tag ran
 *   navigator_webdriver      the browser says it is remote controlled
 *   automation_globals       a known automation framework's globals
 *   injected_script_markers  a known driver's bindings in the page
 *   native_tampering         a native function no longer reads as native
 *   permissions_mismatch     the notification permission disagrees with itself
 *   visibility_focus         the page was visible and focused when it began
 *   webmcp_agent_invoked     a form was submitted by an agent (WebMCP)
 *   webmcp_tool_events       a page tool was activated (WebMCP)
 *   navigation_type          navigate, reload, back_forward or prerender
 *   prerender_state          the page was prerendered
 *   bfcache_restore          the page view was restored from the cache
 *   page_lifecycle           the page was discarded and reloaded
 *
 * `document_interception` is not read yet: nothing reliable shows it from
 * the page (it stays absent, not false). Only names are checked, never a
 * value of the page's.
 */

import { STATE_TOKENS, type StateValue } from './contract/index.js';

import type { Life } from './life.js';

const AUTOMATION_GLOBALS = [
  '_phantom',
  'callPhantom',
  '__nightmare',
  'domAutomation',
  'domAutomationController',
  '_selenium',
  '__webdriver_evaluate',
  '__selenium_evaluate',
  '__driver_evaluate',
  '__webdriver_script_fn',
  '__fxdriver_evaluate',
  '__lastWatirAlert',
];
const INJECTED_MARKERS = [
  '__playwright__binding__',
  '__pwInitScripts',
  '__puppeteer_evaluation_script__',
];

export interface BrowserState {
  /** The flags now. */
  flags(): Record<string, StateValue>;
  /** A page view restored from the cache (D126). */
  restored(on: boolean): void;
  /** The deferred part's classes (row D7, D82): only those it may set, only its words. */
  deferred(flags: Record<string, StateValue>): void;
}

export function startBrowserState(
  w: Window,
  page: { prerendered: boolean },
  life: Life
): BrowserState {
  const doc = w.document;
  const nav = w.navigator as Navigator & { webdriver?: boolean };
  const own = (o: object, name: string) => {
    try {
      return name in o;
    } catch {
      return false;
    }
  };
  const native = (fn: unknown) => {
    try {
      return (
        typeof fn === 'function' &&
        /\[native code\]\s*\}$/.test(Function.prototype.toString.call(fn))
      );
    } catch {
      return true;
    }
  };
  const navEntry = (
    w.performance.getEntriesByType?.('navigation')[0] as { type?: string } | undefined
  )?.type;
  const flags: Record<string, StateValue> = {
    script_executed: true,
    navigator_webdriver: nav.webdriver === true,
    automation_globals:
      AUTOMATION_GLOBALS.some((g) => own(w, g)) ||
      Object.keys(doc).some((k) => k.startsWith('$cdc_') || k.startsWith('cdc_')),
    injected_script_markers: INJECTED_MARKERS.some((g) => own(w, g)),
    native_tampering: ![
      doc.querySelector,
      nav.permissions?.query,
      (w as Window & { HTMLElement?: typeof HTMLElement }).HTMLElement?.prototype?.click,
    ].every((f) => f === undefined || native(f)),
    visibility_focus: doc.visibilityState === 'visible' && doc.hasFocus(),
    webmcp_agent_invoked: false,
    webmcp_tool_events: false,
    prerender_state: page.prerendered,
    bfcache_restore: false,
    page_lifecycle: (doc as Document & { wasDiscarded?: boolean }).wasDiscarded === true,
  };
  if (
    navEntry === 'navigate' ||
    navEntry === 'reload' ||
    navEntry === 'back_forward' ||
    navEntry === 'prerender'
  ) {
    flags.navigation_type = navEntry;
  }
  // An answer that comes later: the permission's two readings disagree.
  try {
    const query = nav.permissions?.query?.({ name: 'notifications' as PermissionName });
    void query
      ?.then((s) => {
        const n = (w as Window & { Notification?: { permission?: string } }).Notification
          ?.permission;
        flags.permissions_mismatch = n === 'denied' && s.state === 'prompt';
      })
      .catch(() => undefined);
  } catch {
    // No permissions interface: not read.
  }
  // WebMCP: a submit the browser says an agent made, and a page tool used.
  // The submit is read for this flag alone, never for a form's content.
  life.listen(
    doc,
    'submit',
    (e: Event) => {
      if ((e as Event & { agentInvoked?: boolean }).agentInvoked === true) {
        flags.webmcp_agent_invoked = true;
      }
    },
    { capture: true, passive: true }
  );
  listenForPageTools(w, life, () => {
    flags.webmcp_tool_events = true;
  });
  return {
    flags: () => ({ ...flags }),
    restored(on) {
      flags.bfcache_restore = on;
    },
    deferred(more) {
      for (const name of ['webgl_renderer', 'media_pointer_hover', 'browser_origin_markers']) {
        const v = more[name];
        if (typeof v === 'string' && STATE_TOKENS[name]?.includes(v)) {
          flags[name] = v;
        }
      }
    },
  };
}

/** How long after the tag starts it looks once more for a page tool API that came late. */
export const MODEL_CONTEXT_RETRY_MS = 3000;

/**
 * WebMCP's page tool events (plan 19 C1), in every browser version. Chrome
 * fired `toolactivated` on `window` until 155, and fires it on
 * `document.modelContext` from 156; an embedder on an older Chromium (an AI
 * browser, an Electron app) may still fire it on `window`. So the tag listens
 * on `window` as before, and also on `document.modelContext` wherever it is
 * an event target, looking once more after the page has had time to load
 * when it was not there yet. Nothing is chosen by a version number. A browser
 * without WebMCP adds nothing here. Both listeners set the same one flag, so
 * an event seen twice counts once. Every read is guarded: a getter that
 * throws, or a page that replaced the object, leaves the flag as it was and
 * never stops the tag. The `submit` event's `agentInvoked` flag is read
 * apart, as before. No listener type is added: the retry is a timer.
 */
export function listenForPageTools(w: Window, life: Life, seen: () => void): void {
  life.listen(w, 'toolactivated', seen, { passive: true });
  const attach = (): boolean => {
    let target: unknown;
    try {
      target = (w.document as Document & { modelContext?: unknown }).modelContext;
    } catch {
      return false;
    }
    if (
      typeof target !== 'object' ||
      target === null ||
      target === (w as unknown) ||
      typeof (target as EventTarget).addEventListener !== 'function'
    ) {
      return false;
    }
    try {
      life.listen(target as EventTarget, 'toolactivated', seen, { passive: true });
      return true;
    } catch {
      return false;
    }
  };
  if (!attach()) {
    life.timer(attach, MODEL_CONTEXT_RETRY_MS);
  }
}
