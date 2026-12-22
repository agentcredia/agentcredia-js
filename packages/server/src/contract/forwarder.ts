// Copied from AgentCredia's contract (packages/contract/src/forwarder.ts) at release.
// Change it there, not here.

/**
 * What a forwarder is and may do (plan 38 B1; D417): something on the
 * customer's side that passes the tag's sends on to us, and serves the tag's
 * files, under a path of the customer's own site. Our server SDKs are
 * forwarders (`tagPath`), and so are the standalone ones: a Cloudflare
 * Worker, a CloudFront function, an nginx or a Caddy configuration.
 *
 * In a module of its own, beside `forward.ts` (the headers and the mark a
 * passed-on send carries): nothing here is used by the tag, so none of it is
 * in the tag's bytes.
 *
 *   - **The proxy key.** A secret key (`ac_sk_`, D146) that holds the scope
 *     `tag:forward` can pass the tag's sends on and nothing else: it sends
 *     no server event, asks for no decision, reads nothing and deletes no
 *     visitor (plan 38 S4). A key that holds `events:write` keeps working as
 *     a forwarder's key, so no installed site breaks.
 *   - **The forwarder's name.** `AgentCredia-Forwarder: <name>/<version>`,
 *     accepted only with a secret key, like the other headers of a passed-on
 *     send. It says which forwarder passed a send on, for Integrations, and
 *     decides nothing: a value we cannot read is ignored, never refused, so
 *     a forwarder's own name can never stop a send.
 *   - **The site's host is not named by a forwarder** (plan 38 B1's
 *     question, from row A1): the tag's envelope and its token request both
 *     carry the page's origin, which is where a refusal's host comes from
 *     when the browser's own headers are not passed on.
 *   - **A standalone forwarder at an edge names its platform**, and the
 *     address is read only where that platform gives it for the connection
 *     (D10; plan 38 S3; `EDGE_PLATFORM_HEADERS` and `EDGE_PLATFORM_PEERS` in
 *     `network.ts`), never from `X-Forwarded-For`.
 */

import { SCOPES, type Scope } from './vocabulary.js';

/** The scope of a proxy key: pass the tag's sends on, and nothing else (D417 point 4). */
export const TAG_FORWARD_SCOPE = 'tag:forward' satisfies Scope;

/** The scope a secret key needs to send a server's own events. */
export const EVENTS_SCOPE = 'events:write' satisfies Scope;

/** The scopes either of which lets a secret key pass the tag's sends on (plan 38 S4). */
export const TAG_FORWARDING_SCOPES = [TAG_FORWARD_SCOPE, EVENTS_SCOPE] as const;

/** True when a key's scopes let it pass the tag's sends on. */
export function mayForwardTag(scopes: readonly string[]): boolean {
  return TAG_FORWARDING_SCOPES.some((s) => scopes.includes(s));
}

/**
 * True when a key's scopes make it a proxy key and nothing more: it holds
 * `tag:forward` and no other scope. What the screens call "Proxy key".
 */
export function isProxyKeyScopes(scopes: readonly string[]): boolean {
  return scopes.length > 0 && scopes.every((s) => s === TAG_FORWARD_SCOPE);
}

/** The scopes a key can be given beside `tag:forward`: every other one. */
export const NON_FORWARD_SCOPES: readonly Scope[] = SCOPES.filter((s) => s !== TAG_FORWARD_SCOPE);

/** The header a forwarder names itself in (lower case, as HTTP/2 sends it). */
export const FORWARDER_HEADER = 'agentcredia-forwarder';

/**
 * The forwarders we publish, by name: the two server SDKs' `tagPath`, and the
 * standalone ones. A name that is not here is not read.
 */
export const FORWARDER_NAMES = [
  'sdk-node',
  'sdk-python',
  'cloudflare-worker',
  'cloudfront',
  'nginx',
  'caddy',
] as const;
export type ForwarderName = (typeof FORWARDER_NAMES)[number];

/** A forwarder's version: one to three numbers with dots (`1`, `0.2.0`). */
export const FORWARDER_VERSION_PATTERN = /^\d{1,4}(?:\.\d{1,4}){0,2}$/;

/** The longest forwarder header read. */
export const FORWARDER_HEADER_MAX_LENGTH = 48;

/** Which forwarder passed a send on. */
export interface Forwarder {
  name: ForwarderName;
  version: string;
}

/** The header's value for a forwarder: `<name>/<version>`. */
export function forwarderHeader(name: ForwarderName, version: string): string {
  return `${name}/${version}`;
}

/**
 * The forwarder a header names, read strictly: one of our names, a slash and
 * a version of the shape above. Null for anything else, which is then
 * ignored.
 */
export function readForwarderHeader(value: unknown): Forwarder | null {
  if (typeof value !== 'string' || value.length > FORWARDER_HEADER_MAX_LENGTH) {
    return null;
  }
  const slash = value.indexOf('/');
  if (slash < 1) {
    return null;
  }
  const name = value.slice(0, slash);
  const version = value.slice(slash + 1);
  if (
    !(FORWARDER_NAMES as readonly string[]).includes(name) ||
    !FORWARDER_VERSION_PATTERN.test(version)
  ) {
    return null;
  }
  return { name: name as ForwarderName, version };
}
