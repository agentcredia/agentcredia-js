/**
 * `@agentcredia/server/next` (plan 05 G3; D55, D144, D156, D164): Next.js 16.
 * Set up in two places, with `AGENTCREDIA_SECRET_KEY` and
 * `AGENTCREDIA_SOURCE_KEY` set:
 *
 *   // proxy.ts
 *   import { agentcredia } from '@agentcredia/server/next';
 *   export const proxy = agentcredia();
 *
 *   // app/layout.tsx, inside <head>
 *   import { tagScript } from '@agentcredia/server/next';
 *   <script {...tagScript({ mode: 'measurement' })} />
 *
 * The server side reads each request on a chosen route in Next.js's proxy
 * and queues its facts; it never delays the request and sends in the
 * background. The tag is the browser script, placed by the attributes
 * `tagScript` returns, with the source's key and the mode named (D164).
 *
 * Nothing here imports Next.js or React: the proxy takes the standard
 * `Request`, and `tagScript` gives the attributes the customer's own JSX
 * renders, so the published package keeps no runtime dependency (D158).
 */

import { ACTIVITY_CAPTURES, LINK_ADDRESS_SETTINGS, type ActivityCapture, type LinkAddressSetting } from './contract/activity.js';
import { isWellFormedKey, SOURCE_KEY_ENV_VAR } from './contract/keys.js';
import { TAG_MODES, type TagMode } from './contract/summary.js';
import { tagScriptPath } from './contract/tag-path.js';
import { TAG_RELEASE_INTEGRITY } from './contract/tag-release.js';
import { TAG_ATTRIBUTES, tagScriptUrl } from './contract/tag.js';
import { isEnvironment, type Environment } from './contract/vocabulary.js';

import { createClient, type AgentCrediaClient, type CreateClientOptions } from './client.js';
import { AgentCrediaConfigError } from './config.js';
import { checkTagPath } from './forward.js';
import type { RequestLike } from './request.js';
import { asRequestLike, serveTagRequest } from './web.js';

/** What the proxy is given besides the request: Next.js's `NextFetchEvent` has it. */
export interface WaitUntilLike {
  waitUntil(promise: Promise<unknown>): void;
}

export interface NextOptions extends CreateClientOptions {
  /**
   * True on a platform that may stop the process once the response is sent
   * (a serverless function): each request's events are then sent within the
   * request's own life, through the platform's `waitUntil` (D58). Off by
   * default: a long-running server sends every 5 seconds or 100 events.
   */
  serverless?: boolean;
  /**
   * The route's name as your app knows it, with its method
   * (`GET /orders/[id]`), for a request (plan 07 C6; D186). Next.js's proxy
   * runs before routing, so it cannot read the name itself: return it here,
   * or nothing for a request you do not name (it is then reported by its
   * path, with its IDs grouped). Names are matched by equality only.
   */
  routeName?: (request: Request) => string | null | undefined;
}

export type NextProxy = ((
  request: Request,
  event?: WaitUntilLike
) => undefined | Promise<Response>) & {
  client: AgentCrediaClient;
};

/**
 * The proxy (`export const proxy = agentcredia()`). It returns nothing, so
 * the request goes on as if there were no proxy. Starting it throws when
 * either key is missing or malformed (D156). Its `client` flushes on
 * shutdown (`await proxy.client.close()`); `proxy.client.identify` and
 * `declare` take the same `Request` the proxy was given.
 */
export function agentcredia(options: NextOptions = {}): NextProxy {
  const { serverless = false, routeName, ...clientOptions } = options;
  // A serverless function's client is never closed: its counts ride every send (plan 35 I1).
  const client = createClient(clientOptions, serverless ? { countsOnEverySend: true } : {});
  const proxy = ((request: Request, event?: WaitUntilLike) => {
    // The browser tag's same-origin path (plan 05 E2), when `tagPath` is set:
    // answered here, passed on to AgentCredia.
    const route = client.tagPaths?.route(new URL(request.url).pathname) ?? null;
    if (route && client.tagPaths) {
      return serveTagRequest(client, route, request);
    }
    try {
      let name: string | null | undefined;
      try {
        name = routeName?.(request);
      } catch {
        name = null;
      }
      client.captureRequest(asRequestLike(request), name ? { routeName: name } : null);
      if (serverless && event && typeof event.waitUntil === 'function') {
        event.waitUntil(client.flush());
      }
    } catch {
      // Never in the way of the customer's request.
    }
    return undefined;
  }) as NextProxy;
  proxy.client = client;
  return proxy;
}

/** A request as the client's `identify` and `declare` take it, from the proxy's `Request`. */
export function requestOf(request: Request): RequestLike {
  return asRequestLike(request);
}

export interface TagScriptOptions {
  /**
   * Measurement or protection (D102, D160): required, so a page never gets a
   * mode by accident (D164).
   */
  mode: TagMode;
  /** The web source's key (`ac_pk_...`); else `AGENTCREDIA_SOURCE_KEY`. It is public. */
  publicKey?: string;
  /** The environment the page runs in (D139). */
  environment?: Environment;
  /**
   * What the tag records of what an actor did on a page, in measurement
   * mode (D250): `auto` (the default) the clicks on links and buttons, the
   * form submits and the actions the page names; `named` only the named
   * ones; `off` none.
   */
  actions?: ActivityCapture;
  /**
   * How much of a clicked link's address the tag records (D398 point 11):
   * `path` (the default) its origin and path, never its query or fragment;
   * `full` the whole address.
   */
  linkAddress?: LinkAddressSetting;
  /**
   * The same path the proxy was given as `tagPath` (`'/_ac'`): the script is
   * then loaded from your own site and the tag sends through it, so the page
   * asks no other origin for anything (plan 38 C3). The file is the published
   * one, byte for byte, so the integrity value still holds.
   */
  tagPath?: string;
  /** Read in place of `process.env`. */
  env?: Readonly<Record<string, string | undefined>>;
}

/** The attributes of the tag's `<script>` element, as React spells them. */
export interface TagScriptAttributes {
  async: true;
  src: string;
  /** The published file's integrity value (D57): the browser refuses any other file at the address. */
  integrity: string;
  /** Needed for the browser to check a script from another origin; absent on your own path. */
  crossOrigin?: 'anonymous';
  'data-collector'?: string;
  'data-actor'?: string;
  'data-key': string;
  'data-mode': TagMode;
  'data-env'?: Environment;
  'data-actions'?: ActivityCapture;
  'data-link-address'?: LinkAddressSetting;
}

/**
 * The tag's script element, as attributes for `<script {...tagScript(...)} />`
 * in the root layout's head. Throws `AgentCrediaConfigError` when the mode
 * is not named or the key is missing or malformed, so a page never runs a
 * tag that cannot start.
 */
export function tagScript(options: TagScriptOptions): TagScriptAttributes {
  const mode = options?.mode;
  if (!(TAG_MODES as readonly unknown[]).includes(mode)) {
    throw new AgentCrediaConfigError(
      `tagScript needs a mode: ${TAG_MODES.map((m) => `'${m}'`).join(' or ')}`
    );
  }
  const env = options.env ?? (typeof process !== 'undefined' ? process.env : {});
  const key = options.publicKey ?? env[SOURCE_KEY_ENV_VAR];
  if (key === undefined || key === '') {
    throw new AgentCrediaConfigError(
      `${SOURCE_KEY_ENV_VAR} is not set: set it, or pass publicKey to tagScript`
    );
  }
  if (!isWellFormedKey(key, 'public')) {
    throw new AgentCrediaConfigError(
      'publicKey is not an AgentCredia source key: it should start ac_pk_ and be followed by 32 letters and digits'
    );
  }
  if (options.environment !== undefined && !isEnvironment(options.environment)) {
    throw new AgentCrediaConfigError('environment is not one of production, staging, development');
  }
  if (
    options.actions !== undefined &&
    !(ACTIVITY_CAPTURES as readonly unknown[]).includes(options.actions)
  ) {
    throw new AgentCrediaConfigError(
      `actions is not one of ${ACTIVITY_CAPTURES.map((c) => `'${c}'`).join(', ')}`
    );
  }
  if (
    options.linkAddress !== undefined &&
    !(LINK_ADDRESS_SETTINGS as readonly unknown[]).includes(options.linkAddress)
  ) {
    throw new AgentCrediaConfigError(
      `linkAddress is not one of ${LINK_ADDRESS_SETTINGS.map((c) => `'${c}'`).join(', ')}`
    );
  }
  // Checked as the proxy checks it, so the element and the proxy cannot disagree on its shape.
  const base = options.tagPath === undefined ? null : checkTagPath(options.tagPath);
  return {
    async: true,
    src: base === null ? tagScriptUrl() : tagScriptPath(base),
    integrity: TAG_RELEASE_INTEGRITY,
    // Same-origin on the site's own path: the browser checks the file with no CORS request.
    ...(base === null ? { crossOrigin: 'anonymous' } : {}),
    [TAG_ATTRIBUTES.key]: key,
    [TAG_ATTRIBUTES.mode]: mode,
    ...(base === null ? {} : { [TAG_ATTRIBUTES.collector]: base, [TAG_ATTRIBUTES.actor]: base }),
    ...(options.environment ? { [TAG_ATTRIBUTES.env]: options.environment } : {}),
    // The tag's default is `auto`: named only when the page sets another.
    ...(options.actions ? { [TAG_ATTRIBUTES.actions]: options.actions } : {}),
    // The tag's default is `path`: named only when the page asks for the whole address.
    ...(options.linkAddress ? { [TAG_ATTRIBUTES.linkAddress]: options.linkAddress } : {}),
  } as TagScriptAttributes;
}

export { AgentCrediaConfigError } from './config.js';
export type { CreateClientOptions } from './client.js';
