// Copied from AgentCredia's contract (packages/contract/src/tag.ts) at release.
// Change it there, not here.

/**
 * How a page configures the tag, and what every send of the tag carries
 * besides its events (plan 05 D2; D56, D126, D146).
 *
 *   <script async src="https://cdn.agentcredia.com/tag/<version>/actor.js"
 *           data-key="ac_pk_..."></script>
 *
 * The attributes are read once, from the tag's own script element. Only
 * `data-key` is needed; the others are for a setting a page may change:
 *   - `data-env`: the environment the page runs in (D139; row D7);
 *   - `data-mode`: protection or measurement (D102, D160; row D6);
 *   - `data-collector`, `data-actor`: the collector's and the decision
 *     service's origins, in place of ours (our own tests), or a base path on
 *     the page's own site, such as `/_ac` (the same-origin path, D57, D163,
 *     `forward.ts`); a page that sets them sends only where it says. A send
 *     to the page's own origin carries the forwarded mark;
 *   - `data-debug`: the tag's debug panel on the page (D223).
 */

import type { TagMode } from './summary.js';

/** Where the tag is served from (D146): one folder per version, never changed once published (D60). */
export const TAG_CDN_ORIGIN = 'https://cdn.agentcredia.com';

/**
 * The tag's version the install screens name (plan 05 H1): the version of
 * `@agentcredia/tag` built here, held equal to its package's version by the
 * tag's build test.
 */
export const TAG_RELEASE = '0.1.1';

/** The tag's script address for a version (D146): `https://cdn.agentcredia.com/tag/<version>/actor.js`. */
export function tagScriptUrl(version: string = TAG_RELEASE): string {
  return `${TAG_CDN_ORIGIN}/tag/${version}/actor.js`;
}

/**
 * The npm packages a customer installs (D146), each held equal to its
 * package's name by that package's tests: the tag, for an app that bundles
 * it (`startTag`, plan 05 E3), and the Node server SDK (plan 04 G).
 */
export const TAG_NPM_PACKAGE = '@agentcredia/tag';
export const SERVER_NPM_PACKAGE = '@agentcredia/server';
/** The Python server SDK's package name (D146; plan 07 G4, D189), as `pip install` takes it. */
export const SERVER_PYPI_PACKAGE = 'agentcredia';

/** The tag's script attributes. */
export const TAG_ATTRIBUTES = {
  key: 'data-key',
  env: 'data-env',
  mode: 'data-mode',
  collector: 'data-collector',
  actor: 'data-actor',
  /**
   * The debug panel (D223): present, and not `false`, the tag shows its
   * panel on the page. A developer's setting; no setup we generate names it.
   */
  debug: 'data-debug',
  /** The capture setting for activity (D250, plan 16 S13): `auto` (the default), `named` or `off`. */
  actions: 'data-actions',
  /**
   * How much of a clicked link's address the tag keeps (D398 point 11):
   * `path` (the default), its origin and path; `full`, the whole address.
   */
  linkAddress: 'data-link-address',
} as const;

/** The debug panel's file, built beside the tag and loaded only when asked for (D223). */
export const TAG_DEBUG_FILE = 'actor-debug.js';
/** The debug panel's element on the page; its `data-session` holds the session ID shown. */
export const TAG_DEBUG_ELEMENT_ID = 'agentcredia-debug';

/**
 * What the tag is doing, as its debug panel says it (D223): waiting for
 * consent (measurement mode), running, stopped by a paused answer (D140),
 * or stopped because consent was refused or withdrawn.
 */
export const TAG_STATES = [
  'waiting_for_consent',
  'running',
  'paused',
  'consent_withdrawn',
] as const;
export type TagState = (typeof TAG_STATES)[number];

/**
 * What the tag tells its debug panel (D223): about the tag on this page
 * only. Nothing here is sent anywhere, and none of it is evidence.
 */
export interface TagDebugInfo {
  version: string;
  mode: TagMode;
  state: TagState;
  /** The session ID every send carries; null while the tag is not running. */
  session: string | null;
  /** The current page view's ID; null before the page is shown. */
  pageView: string | null;
  /** How many sends went to the collector from this page. */
  sends: number;
  /** The collector's last answer: its status and a refusal's code; null when none could be read or none came yet. */
  last: { status: number; code: string | null } | null;
  /**
   * The current page view's actions as recorded (D250, plan 16 C5): each
   * one's type, its time from the page view's start, and its name, its text
   * or its element's kind. Empty in protection mode.
   */
  actions?: ReadonlyArray<{ type: string; atMs: number; label: string | null }>;
}

/**
 * The envelope field that carries the page's origin (`https://shop.example`).
 * Every send of the tag carries it, because the collector refuses a public
 * key's request that names no host on the source's list (plan 03 F4), and a
 * page-exit send by `sendBeacon` is a no-cors request whose `Origin` is
 * `null` and whose `Referer` is absent under `Referrer-Policy: no-referrer`.
 * The collector reads it only when the headers name no host; a header the
 * browser set always wins. Any client can set either: the check is hygiene.
 */
export const PAGE_ORIGIN_FIELD = 'pageOrigin';

const ORIGIN =
  /^https?:\/\/((?:[a-z0-9-]+\.)*[a-z0-9-]+(?::\d{1,5})?|\[[0-9a-f:.]+\](?::\d{1,5})?)$/i;

/** The longest origin read. */
export const PAGE_ORIGIN_MAX_LENGTH = 270;

/**
 * The host an envelope's page origin names (lower case, with its port), as
 * a source stores a domain; null when it carries none or not an origin (a
 * path, a query, a scheme other than http or https, `null`).
 */
export function envelopePageHost(input: unknown): string | null {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return null;
  }
  const v = (input as Record<string, unknown>)[PAGE_ORIGIN_FIELD];
  if (typeof v !== 'string' || v.length > PAGE_ORIGIN_MAX_LENGTH) {
    return null;
  }
  const m = ORIGIN.exec(v);
  return m ? (m[1] as string).toLowerCase() : null;
}

// ---------------------------------------------------------------------------
// The page's calls (plan 05 D6; D42, D56): one global function, queued
// until the tag loads, so a page may call it before.
//
//   window.agentcredia = window.agentcredia || function () {
//     (window.agentcredia.q = window.agentcredia.q || []).push(arguments);
//   };
//   agentcredia('consent', true);         // or false: the tag stops (D23, D102)
//   agentcredia('declare', { feature: 'Writing assistant' });   // D42
//   agentcredia('flush');                 // send what the page view has now
//
// Two more for the person at the keyboard (D223), which send nothing:
//   agentcredia('session');               // returns the session ID, or null while the tag is not running
//   agentcredia('debug', true);           // shows the debug panel on this page; false hides it

/** The global the page calls the tag by. */
export const TAG_GLOBAL = 'agentcredia';

/** The calls: three for the page's code (D56), and `session` and `debug` for a developer (D223). */
export const TAG_CALLS = ['consent', 'declare', 'flush', 'session', 'debug'] as const;
export type TagCall = (typeof TAG_CALLS)[number];

/**
 * A declaration by the customer's own AI feature that it acted (D42): a fact
 * about the customer's code, in an evidence event's facts under this key.
 * Until a person's evidence counts it changes no class (D162); the evidence
 * record names who declared.
 */
export const DECLARATION_FACTS_KEY = 'declaration';

/** Who can declare, from the tag: the customer's app. */
export const DECLARATION_BY = ['customer_app'] as const;

/** The feature's name, as the customer gives it: short, plain text. */
export const DECLARATION_FEATURE_PATTERN = /^[A-Za-z0-9 ._-]{1,64}$/;

export interface Declaration {
  by: (typeof DECLARATION_BY)[number];
  /** The feature that acted, when the page names it. */
  feature?: string;
}

/** A declaration, read strictly; null when it is not one. */
export function readDeclaration(v: unknown): Declaration | null {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) {
    return null;
  }
  const o = v as Record<string, unknown>;
  if (Object.keys(o).some((k) => k !== 'by' && k !== 'feature')) {
    return null;
  }
  if (!(DECLARATION_BY as readonly unknown[]).includes(o.by)) {
    return null;
  }
  if (
    o.feature !== undefined &&
    (typeof o.feature !== 'string' || !DECLARATION_FEATURE_PATTERN.test(o.feature))
  ) {
    return null;
  }
  return {
    by: 'customer_app',
    ...(o.feature !== undefined ? { feature: o.feature as string } : {}),
  };
}
