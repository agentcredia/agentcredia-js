/**
 * The tag's settings, read once from its own script element (plan 05 D2;
 * `TAG_ATTRIBUTES`). Without a well-formed public key the tag does nothing.
 */

import {
  ACTOR_URL,
  COLLECTOR_URL,
  TAG_ATTRIBUTES,
  TAG_MODES,
  DEFAULT_ACTIVITY_CAPTURE,
  DEFAULT_LINK_ADDRESS,
  isEnvironment,
  readActivityCapture,
  readLinkAddressSetting,
  type ActivityCapture,
  type LinkAddressSetting,
  looksLikePublicKey,
  type Environment,
  type TagMode,
} from './contract/index.js';

export interface TagConfig {
  publicKey: string;
  /**
   * Where events go: our collector, or the page's own setting: another
   * origin (our tests), or a base path on the page's own site (the
   * same-origin path, D57, D163), such as `https://shop.example/_ac`.
   */
  collectorOrigin: string;
  /** Where token requests go (row D5), set the same way. */
  actorOrigin: string;
  /**
   * True when events go to the page's own origin: the customer's server
   * passes them on, and each send carries the forwarded mark (D163's
   * amendment), so a server that passes it on without the secret key is
   * refused rather than trusted.
   */
  collectorForwarded?: boolean;
  /**
   * True when token requests go to the page's own origin: each carries the
   * mark, and its answer's HttpOnly cookie is kept (credentials same-origin).
   */
  actorForwarded?: boolean;
  /**
   * The mode (D102, D160; row D6). A page that names none gets protection
   * mode: it reads the least and waits for nothing. Measurement mode waits
   * for consent before it does anything on the device.
   */
  mode: TagMode;
  /** The environment the page names (D139); none when it names none or one we do not know. */
  environment?: Environment;
  /** Where the tag was loaded from, to load its deferred part beside it (D82). */
  scriptSrc?: string;
  /** True when the page asked for the debug panel (D223): a developer's setting. */
  debug?: boolean;
  /**
   * What the tag records of an actor's actions in measurement mode (D250,
   * plan 16 S13): `auto` (the default), `named` or `off`. Protection mode
   * records none, whatever it says.
   */
  actions?: ActivityCapture;
  /**
   * How much of a clicked link's address the tag keeps (D398 point 11):
   * `path` (the default), its origin and path; `full`, the whole address.
   */
  linkAddress?: LinkAddressSetting;
}

/**
 * The mode a page gets when it names none (row D6): protection, the one
 * that reads the least (D164). Every setup we generate names the mode.
 */
export const DEFAULT_MODE: TagMode = 'protection';

const BASE = /^(https?:\/\/[^/?#\s]+)((?:\/[A-Za-z0-9._~-]+)*)\/?$/i;
const PATH = /^((?:\/[A-Za-z0-9._~-]+)+)\/?$/;

/**
 * Where a page sends, as it set it: an http(s) origin with an optional base
 * path, or a base path on the page's own site (`/_ac`). Null for anything
 * else, and the tag then sends to ours. `forwarded` is true when it is the
 * page's own origin (D163's amendment).
 */
export function sendBase(
  v: string | null | undefined,
  pageOrigin: string
): { url: string; forwarded: boolean } | null {
  if (typeof v !== 'string') {
    return null;
  }
  const t = v.trim();
  const p = PATH.exec(t);
  if (p) {
    return pageOrigin ? { url: `${pageOrigin}${p[1]}`, forwarded: true } : null;
  }
  const m = BASE.exec(t);
  if (!m) {
    return null;
  }
  return {
    url: `${m[1]}${m[2] ?? ''}`,
    forwarded: m[1]!.toLowerCase() === pageOrigin.toLowerCase(),
  };
}

/** The send addresses a page set, and whether each is its own site. */
export function sendBases(
  collector: string | null | undefined,
  actor: string | null | undefined,
  pageOrigin: string
): Pick<TagConfig, 'collectorOrigin' | 'actorOrigin' | 'collectorForwarded' | 'actorForwarded'> {
  const c = sendBase(collector, pageOrigin);
  const a = sendBase(actor, pageOrigin);
  return {
    collectorOrigin: c?.url ?? COLLECTOR_URL,
    actorOrigin: a?.url ?? ACTOR_URL,
    ...(c?.forwarded ? { collectorForwarded: true } : {}),
    ...(a?.forwarded ? { actorForwarded: true } : {}),
  };
}

/** The debug attribute as a page sets it: present, and not `false`, asks for the panel (D223). */
export function debugAsked(v: string | null | undefined): boolean {
  return typeof v === 'string' && v.trim().toLowerCase() !== 'false';
}

export function readConfig(
  script: Pick<Element, 'getAttribute'> | null,
  pageOrigin: string = typeof location !== 'undefined' ? location.origin : ''
): TagConfig | null {
  if (!script) {
    return null;
  }
  const key = script.getAttribute(TAG_ATTRIBUTES.key);
  if (!looksLikePublicKey(key)) {
    return null;
  }
  return {
    publicKey: key,
    ...sendBases(
      script.getAttribute(TAG_ATTRIBUTES.collector),
      script.getAttribute(TAG_ATTRIBUTES.actor),
      pageOrigin
    ),
    mode: ((TAG_MODES as readonly string[]).includes(script.getAttribute(TAG_ATTRIBUTES.mode) ?? '')
      ? script.getAttribute(TAG_ATTRIBUTES.mode)
      : DEFAULT_MODE) as TagMode,
    ...(isEnvironment(script.getAttribute(TAG_ATTRIBUTES.env))
      ? { environment: script.getAttribute(TAG_ATTRIBUTES.env) as Environment }
      : {}),
    ...(debugAsked(script.getAttribute(TAG_ATTRIBUTES.debug)) ? { debug: true } : {}),
    actions:
      readActivityCapture(script.getAttribute(TAG_ATTRIBUTES.actions)) ?? DEFAULT_ACTIVITY_CAPTURE,
    linkAddress:
      readLinkAddressSetting(script.getAttribute(TAG_ATTRIBUTES.linkAddress)) ??
      DEFAULT_LINK_ADDRESS,
    ...(typeof (script as { src?: unknown }).src === 'string'
      ? { scriptSrc: (script as unknown as { src: string }).src }
      : {}),
  };
}
