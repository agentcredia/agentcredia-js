/**
 * What the SDK reads from a request (plan 04 G2; D09, D10, D58, D99, D116,
 * D137). It reads, and sends, only:
 *
 *   - the chosen routes (D116): the routes the customer names, and by
 *     default page requests (a GET or HEAD that asks for HTML, Markdown or
 *     anything, `*\/*`, and does not name a static file such as `.js`);
 *   - the path, without its query string or fragment (D99);
 *   - the headers a check needs (`CHECK_HEADERS`, the generated-SDK headers,
 *     and any header a signature covers), exactly as received, never a
 *     header that may carry a credential (`isCredentialHeader`);
 *   - the request's method and the host the client used, which a signature
 *     covers (D09): the `Host` header, or a header the customer declared its
 *     proxy sets (R10);
 *   - as raw facts, the connection's peer address, each forwarding header
 *     by name, the platform, and the proxy layout the customer declared.
 *     It decides nothing about trust: the ingest service does (D10).
 *   - a caller's API key or client ID, only as a one-way code keyed with a
 *     secret that stays in the customer's runtime (D137): HMAC-SHA-256,
 *     base64url. The key never leaves the process.
 *   - the mark of a speculative fetch (D219), by name only and never the
 *     header: a framework's or a browser's prefetch of a page a visitor may
 *     open next. The SDK reports it and decides nothing; whether the request
 *     is counted is decided on our side, by its session.
 *   - whether each of the headers a browser sends on a page load arrived
 *     (`NAVIGATION_HEADERS`), never their values, and `Accept-Language`'s
 *     first language tag (D378); whether the request came over a TLS socket
 *     where the server holds it, and never from a header a client can send;
 *   - where the customer says their pages carry the browser tag
 *     (`tagOnPages`), the mark that a page request was served it (D379);
 *   - a test link's ID (D230): the one thing read from the query string,
 *     the parameter `ac_link` and only a value of the ID's exact shape. It
 *     lets the customer find the traffic that came through a link they made;
 *     it is no evidence, and nothing else of the query is read or sent.
 */

import { createHmac } from 'node:crypto';

import { BROWSER_HEADERS_KEY, browserHeaderFacts, TAG_SERVED_KEY } from './contract/browser-headers.js';
import { DEFAULT_ENVELOPE_LIMITS, routePath, type Facts } from './contract/envelope.js';
import { NAMED_HEADERS_KEY, namedHeadersOf } from './contract/named-headers.js';
import { CHECK_HEADERS, CLOUDFLARE_IPV6_HEADER, CLOUDFLARE_PLATFORM, CLOUDFLARE_PSEUDO_IPV4_HEADER, cloudflareAddress, EDGE_PLATFORM_HEADERS, FORWARDING_HEADERS, GENERATED_SDK_HEADER_PREFIX, isCredentialHeader, NETWORK_FACTS_KEY, NODE_PLATFORM, REQUEST_FACTS_KEY, REQUEST_HEADERS_KEY, type NetworkFacts, type ProxyLayout } from './contract/network.js';
import { CALLER_FACTS_KEY } from './contract/session.js';
import { SPECULATIVE_FACTS_KEY, speculativeMarkOf } from './contract/speculative.js';
import { TEST_LINK_FACTS_KEY, testLinkIdOfUrl } from './contract/test-link.js';

import type { CaptureInput } from './client.js';
import { AgentCrediaConfigError } from './config.js';

/** What the SDK needs of a request: Node's `IncomingMessage` has it, as do most frameworks' requests. */
export interface RequestLike {
  method?: string;
  url?: string;
  /** Express keeps the full path here when a router is mounted on a prefix. */
  originalUrl?: string;
  headers: Readonly<Record<string, string | readonly string[] | undefined>>;
  socket?: { remoteAddress?: string | undefined; encrypted?: boolean | undefined } | null;
}

/** A route the customer chooses: an exact path, a prefix ending in `*`, or a pattern. */
export type RouteChoice = string | RegExp;

export interface RequestOptions {
  /** Routes to report besides page requests (D116), such as named API routes. */
  routes?: readonly RouteChoice[];
  /** Report page requests (default true). */
  pageRequests?: boolean;
  /** How this server is reached (R10): no proxy, or proxies that set a forwarding header. */
  proxy?: ProxyLayout;
  /** A header your proxy sets to the host the client used; else `Host`. */
  hostHeader?: string;
  /**
   * The caller's API key or client ID, turned into a one-way code before
   * anything is sent (D137). The secret stays in your runtime and should
   * not change when you rotate your AgentCredia keys, or callers are counted
   * again.
   */
  /**
   * Your pages' HTML carries the browser tag (D379). A page request's event
   * then says so, and a later request of the same client that the tag never
   * reported is read as such. Leave it off where some pages do not carry it.
   */
  tagOnPages?: boolean;
  callerCode?: {
    /** At least 32 characters. */
    secret: string;
    /** Returns the caller's key or client ID from the request, or nothing. */
    from: (request: RequestLike) => string | null | undefined;
  };
}

/** The settings checked once at start. */
export interface RequestReader {
  /**
   * The event for a request, or null when its route is not one chosen.
   * With `always`, a request on any route (a decision needs its facts,
   * plan 07 E4). Never throws.
   */
  read(request: RequestLike, opts?: { always?: boolean }): CaptureInput | null;
  /**
   * A request's raw network facts (D10, D58): the peer address, each
   * forwarding header by name, the platform and the declared layout. The
   * same facts `read` puts on a request's event; the tag's path sends them
   * in `AgentCredia-Network` (plan 05 E2).
   */
  network(request: RequestLike): NetworkFacts;
}

/** The longest forwarding header value the network header carries (the contract reads no longer). */
const MAX_FORWARDED_VALUE = 1024;

const STATIC_FILE = /\.(?!html?$|md$|txt$)[a-z0-9]{1,8}$/i;
const PAGE_ACCEPT = /text\/html|application\/xhtml\+xml|text\/(?:x-)?markdown|\*\/\*/i;
const MAX_STRING = DEFAULT_ENVELOPE_LIMITS.maxFactStringLength;

const one = (v: string | readonly string[] | undefined): string | undefined =>
  v === undefined ? undefined : typeof v === 'string' ? v : v.join(', ');

/** The header names a `Signature-Input` covers (not derived components such as `@authority`). */
export function coveredHeaderNames(signatureInput: string): string[] {
  const names = new Set<string>();
  for (const list of signatureInput.matchAll(/\(([^)]*)\)/g)) {
    for (const m of list[1]!.matchAll(/"([^"]*)"/g)) {
      if (m[1] && !m[1].startsWith('@')) {
        names.add(m[1].toLowerCase());
      }
    }
  }
  return [...names];
}

/** True when a path is one of the chosen routes. */
export function routeChosen(path: string, routes: readonly RouteChoice[]): boolean {
  return routes.some((r) =>
    typeof r === 'string'
      ? r.endsWith('*')
        ? path.startsWith(r.slice(0, -1))
        : path === r
      : r.test(path)
  );
}

/** A page request (D116): GET or HEAD, asking for a page or anything, not a static file. */
export function isPageRequest(method: string, accept: string | undefined, path: string): boolean {
  return (
    (method === 'GET' || method === 'HEAD') &&
    (accept === undefined || accept === '' || PAGE_ACCEPT.test(accept)) &&
    !STATIC_FILE.test(path)
  );
}

/** The path of a request target, in origin form or absolute form. */
function pathOf(url: string | undefined): string | null {
  if (!url) {
    return null;
  }
  const abs = /^[a-z][a-z0-9+.-]*:\/\/[^/?#]*/i.exec(url);
  const target = abs ? url.slice(abs[0].length) || '/' : url;
  return routePath(target);
}

/** The one-way code of a caller's credential (D137). */
export function callerCodeOf(secret: string, credential: string): string {
  return createHmac('sha256', secret).update(credential, 'utf8').digest('base64url');
}

/**
 * `platform` names where the SDK runs in `facts.network.platform`: Node by
 * default, or an edge platform whose own address header the ingest service
 * trusts (`EDGE_PLATFORM_HEADERS`; D10). Only a platform wrapper sets it,
 * never the customer's options, so a plain server cannot claim one.
 */
export function createRequestReader(
  options: RequestOptions = {},
  platform: string = NODE_PLATFORM
): RequestReader {
  const routes = options.routes ?? [];
  for (const r of routes) {
    if (typeof r !== 'string' && !(r instanceof RegExp)) {
      throw new AgentCrediaConfigError('routes must be paths, prefixes ending in *, or patterns');
    }
    if (typeof r === 'string' && !r.startsWith('/')) {
      throw new AgentCrediaConfigError('a route must start with /');
    }
  }
  const pages = options.pageRequests ?? true;
  const tagOnPages = options.tagOnPages === true;
  const proxy = options.proxy;
  if (
    proxy !== undefined &&
    !(
      proxy.kind === 'direct' ||
      (proxy.kind === 'proxies' &&
        typeof proxy.header === 'string' &&
        /^[a-z0-9-]{1,64}$/i.test(proxy.header) &&
        !isCredentialHeader(proxy.header) &&
        Number.isInteger(proxy.trustedHops) &&
        proxy.trustedHops >= 1 &&
        proxy.trustedHops <= 10)
    )
  ) {
    throw new AgentCrediaConfigError(
      'proxy is { kind: "direct" } or { kind: "proxies", header, trustedHops from 1 to 10 }'
    );
  }
  const hostHeader = options.hostHeader?.toLowerCase();
  if (
    hostHeader !== undefined &&
    (!/^[a-z0-9-]{1,64}$/.test(hostHeader) || isCredentialHeader(hostHeader))
  ) {
    throw new AgentCrediaConfigError('hostHeader is not a header name');
  }
  const caller = options.callerCode;
  if (caller !== undefined) {
    if (typeof caller.secret !== 'string' || caller.secret.length < 32) {
      throw new AgentCrediaConfigError('callerCode.secret must be at least 32 characters');
    }
    if (typeof caller.from !== 'function') {
      throw new AgentCrediaConfigError('callerCode.from must be a function');
    }
  }
  const forwardingNames: string[] = [...FORWARDING_HEADERS];
  if (proxy?.kind === 'proxies' && !forwardingNames.includes(proxy.header.toLowerCase())) {
    forwardingNames.push(proxy.header.toLowerCase());
  }

  const networkOf = (request: RequestLike, maxValue: number): NetworkFacts => {
    const forwarded: Record<string, string> = {};
    for (const name of forwardingNames) {
      const value = one(request.headers[name]);
      if (value !== undefined && value.length <= maxValue) {
        forwarded[name] = value;
      }
    }
    // Cloudflare's Pseudo IPv4 (plan 38 D1): the made-up IPv4 address is not the visitor's.
    if (platform === CLOUDFLARE_PLATFORM) {
      const header = EDGE_PLATFORM_HEADERS[CLOUDFLARE_PLATFORM];
      const own = cloudflareAddress(
        forwarded[header],
        one(request.headers[CLOUDFLARE_PSEUDO_IPV4_HEADER]),
        one(request.headers[CLOUDFLARE_IPV6_HEADER])
      );
      if (own !== undefined && own.length <= maxValue) {
        forwarded[header] = own;
      }
    }
    return {
      ...(request.socket?.remoteAddress ? { peerAddress: request.socket.remoteAddress } : {}),
      forwarded,
      platform,
      ...(proxy ? { proxy } : {}),
    };
  };

  return {
    network: (request: RequestLike) => networkOf(request, MAX_FORWARDED_VALUE),
    read(request: RequestLike, opts: { always?: boolean } = {}): CaptureInput | null {
      const method = (request.method ?? 'GET').toUpperCase();
      const path = pathOf(request.originalUrl ?? request.url);
      if (path === null) {
        return null;
      }
      const raw = request.headers;
      const header = (name: string) => one(raw[name]);
      if (
        !opts.always &&
        !routeChosen(path, routes) &&
        !(pages && isPageRequest(method, header('accept'), path))
      ) {
        return null;
      }

      // The headers a check needs, exactly as received; never a credential.
      const wanted = new Set<string>(CHECK_HEADERS);
      for (const name of Object.keys(raw)) {
        if (name.toLowerCase().startsWith(GENERATED_SDK_HEADER_PREFIX)) {
          wanted.add(name.toLowerCase());
        }
      }
      const signatureInput = header('signature-input');
      if (signatureInput) {
        for (const name of coveredHeaderNames(signatureInput)) {
          wanted.add(name);
        }
      }
      const headers: Record<string, string> = {};
      for (const name of wanted) {
        const value = header(name);
        if (value !== undefined && !isCredentialHeader(name) && value.length <= MAX_STRING) {
          headers[name] = value;
        }
      }

      const network = networkOf(request, MAX_STRING);

      const facts: Facts = {
        [REQUEST_HEADERS_KEY]: headers,
        [NETWORK_FACTS_KEY]: network as unknown as Facts,
      };
      const host = header(hostHeader ?? 'host');
      if (host && host.length <= MAX_STRING) {
        facts[REQUEST_FACTS_KEY] = { method, host: host.split(',')[0]!.trim() };
      }
      // The other headers a listed client names itself by (D265): only the
      // ones the contract names, a header matched by presence without its value.
      const named = namedHeadersOf(header);
      if (named) {
        facts[NAMED_HEADERS_KEY] = named as unknown as Facts;
      }
      // A speculative fetch's mark, read by the contract's rules (D219).
      const mark = speculativeMarkOf(method, header);
      if (mark) {
        facts[SPECULATIVE_FACTS_KEY] = { mark };
      }
      // The navigation headers' presence and the browser language (D378). Secure only from the
      // server's own TLS socket; plain HTTP only where no proxy stands in front. Never a header.
      const secure =
        request.socket?.encrypted === true
          ? true
          : proxy?.kind === 'direct' && request.socket
            ? false
            : undefined;
      facts[BROWSER_HEADERS_KEY] = browserHeaderFacts(header, secure) as unknown as Facts;
      // The tag served on this page (D379): a GET for a page, not for Markdown.
      if (
        tagOnPages &&
        method === 'GET' &&
        isPageRequest(method, header('accept'), path) &&
        !/markdown/i.test(header('accept') ?? '')
      ) {
        facts[TAG_SERVED_KEY] = true;
      }
      // A test link's ID, the one parameter read from the query (D230).
      const link = testLinkIdOfUrl(request.originalUrl ?? request.url);
      if (link) {
        facts[TEST_LINK_FACTS_KEY] = { id: link };
      }
      if (caller) {
        let credential: string | null | undefined;
        try {
          credential = caller.from(request);
        } catch {
          credential = null;
        }
        if (typeof credential === 'string' && credential !== '') {
          facts[CALLER_FACTS_KEY] = { apiKeyCode: callerCodeOf(caller.secret, credential) };
        }
      }
      return { kind: 'request', route: path, facts };
    },
  };
}
