// Copied from AgentCredia's contract (packages/contract/src/forward.ts) at release.
// Change it there, not here.

/**
 * The same-origin path (D57, D163 and its amendment; plan 05 E2): the tag
 * sends to a path on the customer's own site, and the customer's server
 * passes the send on to us.
 *
 * Who sent an event is said outright, not read from the key:
 *
 *   - a send the tag made straight to us carries its public key: the tag;
 *   - a server's own send carries the secret key: a server;
 *   - a browser's send the customer's server passes on carries the secret
 *     key and `AgentCredia-Sender: tag`. It stays a browser send: its facts
 *     stay tag-read, and the visitor's address is the one the server reports
 *     in `AgentCredia-Network` (the SDK handler's raw network facts, D10,
 *     D58), judged on our side. A plain proxy reports no network facts; it
 *     passes the connection's address in `AgentCredia-Address` (D170), used
 *     only to make the monthly visitor code and then dropped (D87, D113): the
 *     address checks stay "not checked" on that path. Where a send carries
 *     both, the network header is the one used.
 *
 * The three headers are accepted only with a secret key and refused with a
 * public key; the address header also only beside `AgentCredia-Sender: tag`. The customer's server sets them itself and passes on no
 * `AgentCredia-*` and no `Authorization` header the browser sent, and only
 * the tag's own cookies (`TAG_COOKIE_PREFIX`).
 *
 * The tag marks a send it makes to a path on the page's own origin
 * (`FORWARDED_FIELD`). Such a send that reaches us without the secret key
 * and the sender header is refused, `forwarded_without_key`: a server that
 * passed it on without them would otherwise have its own address taken for
 * the visitor's.
 */

import { base64urlDecode, base64urlEncode } from './token.js';
import { FORWARDING_HEADERS, type NetworkFacts, type ProxyLayout } from './network.js';
import type { KeyKind } from './keys.js';
import { TOKEN_COOKIE } from './session.js';

/** The header that says a forwarded send is the tag's (lower case, as HTTP/2 sends it). */
export const SENDER_HEADER = 'agentcredia-sender';
/** The one value it takes. */
export const SENDER_TAG = 'tag';

/** The header that carries the SDK handler's raw network facts, base64url JSON. */
export const NETWORK_HEADER = 'agentcredia-network';

/**
 * The header a plain proxy passes the visitor's address in (D170): the
 * connection's address, as plain text (an IPv4 or IPv6 address). Accepted
 * only with the secret key and `AgentCredia-Sender: tag`; used only for the
 * monthly visitor code, never for an address check, and never stored.
 */
export const ADDRESS_HEADER = 'agentcredia-address';

/** The longest address header read (an IPv6 address with an IPv4 tail is 45). */
export const ADDRESS_HEADER_MAX_LENGTH = 64;

const ADDRESS_TEXT = /^[0-9A-Fa-f.:]+$/;

/**
 * The address header's value as text that can be an address (digits, hex,
 * dots and colons), trimmed; null for anything else. The receiving service
 * also checks it is an address before using it.
 */
export function readAddressHeader(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > ADDRESS_HEADER_MAX_LENGTH) {
    return null;
  }
  const text = value.trim();
  return text.length >= 2 && ADDRESS_TEXT.test(text) ? text : null;
}

/** Every header of ours starts with this; one from the browser is never passed on. */
export const AGENTCREDIA_HEADER_PREFIX = 'agentcredia-';

/** Who sent a batch, as the queue message says. */
export const SENDERS = ['tag', 'server'] as const;
export type Sender = (typeof SENDERS)[number];

/** Who sent a batch that says nothing more than its key (a message from before the sender was said). */
export function senderOfKeyKind(keyKind: KeyKind): Sender {
  return keyKind === 'public' ? 'tag' : 'server';
}

/**
 * The tag's mark on a send it makes to a path on the page's own origin, in
 * the envelope and in a token request: `forwarded: true`.
 */
export const FORWARDED_FIELD = 'forwarded';

/** True when a parsed body carries the tag's forwarded mark. */
export function hasForwardedMark(body: unknown): boolean {
  return (
    typeof body === 'object' &&
    body !== null &&
    !Array.isArray(body) &&
    (body as Record<string, unknown>)[FORWARDED_FIELD] === true
  );
}

/**
 * The base path a customer's site gives the tag's sends in the recipes
 * (`data-collector="/_ac"` and `data-actor="/_ac"`): the tag then sends to
 * `/_ac/v1/events` and `/_ac/v1/result` on the page's own origin.
 */
export const SAME_ORIGIN_BASE_PATH = '/_ac';

/**
 * The same-origin path's third path, answered by the customer's site alone
 * (the CTO, 21 November 2026, a follow-up under E2): when consent is
 * withdrawn, the tag asks it once to clear the token's HttpOnly cookie, which
 * page script cannot delete. The site answers with an expired cookie and
 * passes nothing on: nothing is sent to us.
 */
export const TOKEN_CLEAR_PATH = '/v1/clear-token';

/**
 * The answer's `Set-Cookie`: the token's cookie, expired, with the attributes
 * it was set with (host-only, `Path=/`), so the browser removes it.
 */
export const CLEARED_TOKEN_COOKIE = `${TOKEN_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

/** The longest network header read. */
export const NETWORK_HEADER_MAX_LENGTH = 4096;

const MAX_ADDRESS = 64;
const MAX_FORWARDED_VALUE = 1024;
const MAX_PLATFORM = 32;
const HEADER_NAME = /^[a-z0-9-]{1,64}$/;

function asciiJson(value: unknown): string {
  return JSON.stringify(value).replace(
    /[\u0080-￿]/g,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`
  );
}

/** The network header's value for a server's raw facts. */
export function encodeNetworkHeader(facts: NetworkFacts): string {
  const text = asciiJson(facts);
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) {
    bytes[i] = text.charCodeAt(i);
  }
  return base64urlEncode(bytes);
}

function readProxy(v: unknown): ProxyLayout | null {
  if (typeof v !== 'object' || v === null) {
    return null;
  }
  const o = v as Record<string, unknown>;
  if (o.kind === 'direct') {
    return { kind: 'direct' };
  }
  if (
    o.kind === 'proxies' &&
    typeof o.header === 'string' &&
    HEADER_NAME.test(o.header.toLowerCase()) &&
    typeof o.trustedHops === 'number' &&
    Number.isInteger(o.trustedHops) &&
    o.trustedHops >= 1 &&
    o.trustedHops <= 10
  ) {
    return { kind: 'proxies', header: o.header.toLowerCase(), trustedHops: o.trustedHops };
  }
  return null;
}

/**
 * The network facts a network header carries, read strictly: the peer
 * address, the forwarding headers we know by name and the one a declared
 * layout names, the platform and the layout. Null for anything else, which
 * leaves the address check not checked.
 */
export function readNetworkHeader(value: unknown): NetworkFacts | null {
  if (typeof value !== 'string' || value.length === 0 || value.length > NETWORK_HEADER_MAX_LENGTH) {
    return null;
  }
  const bytes = base64urlDecode(value);
  if (!bytes) {
    return null;
  }
  let raw: unknown;
  try {
    raw = JSON.parse(String.fromCharCode(...bytes));
  } catch {
    return null;
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return null;
  }
  const o = raw as Record<string, unknown>;
  const out: NetworkFacts = {};
  if (o.peerAddress !== undefined) {
    if (typeof o.peerAddress !== 'string' || o.peerAddress.length > MAX_ADDRESS) {
      return null;
    }
    out.peerAddress = o.peerAddress;
  }
  if (o.platform !== undefined) {
    if (typeof o.platform !== 'string' || o.platform.length > MAX_PLATFORM) {
      return null;
    }
    out.platform = o.platform;
  }
  if (o.proxy !== undefined) {
    const proxy = readProxy(o.proxy);
    if (!proxy) {
      return null;
    }
    out.proxy = proxy;
  }
  if (o.forwarded !== undefined) {
    if (typeof o.forwarded !== 'object' || o.forwarded === null || Array.isArray(o.forwarded)) {
      return null;
    }
    const allowed = new Set<string>(FORWARDING_HEADERS);
    if (out.proxy?.kind === 'proxies') {
      allowed.add(out.proxy.header);
    }
    const forwarded: Record<string, string> = {};
    for (const [name, v] of Object.entries(o.forwarded as Record<string, unknown>)) {
      const n = name.toLowerCase();
      if (!allowed.has(n) || typeof v !== 'string' || v.length > MAX_FORWARDED_VALUE) {
        return null;
      }
      forwarded[n] = v;
    }
    out.forwarded = forwarded;
  }
  return out;
}
