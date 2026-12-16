/**
 * Proof of Actor's browser tag, bundled into the customer's own code (plan
 * 05 E3; D57): the npm build of `@agentcredia/tag`, not published in this
 * stage.
 *
 *   import { startTag } from '@agentcredia/tag';
 *   startTag({ publicKey: 'ac_pk_...', mode: 'measurement' });
 *
 * The same tag as the script (`boot.ts`), configured by options instead of
 * attributes. Its deferred part is a lazy import the customer's bundler
 * splits off, loaded after the page in measurement mode only. A page that
 * has both the script and the bundle runs one tag. It has no runtime
 * dependency: what it uses of the contract is built in.
 */

import {
  DEFAULT_ACTIVITY_CAPTURE,
  DEFAULT_LINK_ADDRESS,
  isEnvironment,
  looksLikePublicKey,
  readActivityCapture,
  readLinkAddressSetting,
} from './contract/index.js';

import { boot, TAG_HOST } from './boot.js';
import { DEFAULT_MODE, sendBases, type TagConfig } from './config.js';

export interface StartTagOptions {
  /** The web source's public key (`ac_pk_...`). */
  publicKey: string;
  /**
   * Measurement or protection (D102, D160): required, so a page never gets a
   * mode by accident (D164). A call that names neither runs protection.
   */
  mode: 'measurement' | 'protection';
  /** The environment the page runs in (D139); a word we do not know is ignored. */
  environment?: 'production' | 'staging' | 'development';
  /**
   * Where to send, in place of ours: another origin, or a base path on the
   * page's own site such as `/_ac`, which the customer's server passes on
   * (the same-origin path, D57, D163).
   */
  collectorOrigin?: string;
  actorOrigin?: string;
  /**
   * Shows the tag's debug panel on the page (D223): the session ID to copy,
   * the mode and what the tag is doing. A developer's setting; leave it out
   * in production. `agentcredia('debug', true)` in the console does the same
   * for one page.
   */
  debug?: boolean;
  /**
   * What the tag records of what an actor does on a page, in measurement
   * mode (D250): `auto` (the default) records clicks on links and buttons,
   * form submits and the actions you name; `named` only the actions you name
   * (`data-ac-action`, `agentcredia('action', name)`); `off` none.
   */
  actions?: 'auto' | 'named' | 'off';
  /**
   * How much of a clicked link's address is recorded (D398 point 11):
   * `path` (the default) its origin and path, never its query or fragment;
   * `full` the whole address. Ask for `full` only where your links' queries
   * carry nothing about the person.
   */
  linkAddress?: 'path' | 'full';
}

/** Starts the tag on this page; false when the options cannot start it (no well-formed key). */
export function startTag(options: StartTagOptions): boolean {
  if (typeof window === 'undefined' || !looksLikePublicKey(options?.publicKey)) {
    return false;
  }
  const config: TagConfig = {
    publicKey: options.publicKey,
    ...sendBases(options.collectorOrigin, options.actorOrigin, window.location.origin),
    mode:
      options.mode === 'measurement' || options.mode === 'protection' ? options.mode : DEFAULT_MODE,
    ...(isEnvironment(options.environment) ? { environment: options.environment } : {}),
    ...(options.debug === true ? { debug: true } : {}),
    actions: readActivityCapture(options.actions) ?? DEFAULT_ACTIVITY_CAPTURE,
    linkAddress: readLinkAddressSetting(options.linkAddress) ?? DEFAULT_LINK_ADDRESS,
  };
  boot(
    config,
    (onFlags) => {
      void import('./surfaces.js').then((m) => onFlags(m.readSurfaces())).catch(() => undefined);
    },
    () => {
      void import('./debug.js')
        .then((m) => {
          // Asked for and hidden again before it loaded: the last word holds.
          TAG_HOST.panel?.remove();
          TAG_HOST.panel =
            TAG_HOST.info && TAG_HOST.want !== false ? m.showDebug(TAG_HOST.info) : null;
        })
        .catch(() => undefined);
    }
  );
  return true;
}
