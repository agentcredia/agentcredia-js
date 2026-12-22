/**
 * The tag's same-origin path (plan 05 E2; D57, D100, D163 and its
 * amendment): with `tagPath: '/_ac'`, the SDK serves the browser tag's two
 * paths on the customer's own site and passes each request on to us.
 *
 *   POST /_ac/v1/events  to the collector
 *   POST /_ac/v1/result  to the decision service
 *   POST /_ac/v1/clear-token  answered here, passed on to no one: the tag's
 *                        HttpOnly token cookie expired, when consent is
 *                        withdrawn (a follow-up under E2)
 *
 * It accepts only a POST on those two paths, from the site's own pages
 * (same origin), with a body no larger than a batch. It passes the body on
 * as it came, to hosts fixed by the SDK's configuration and never taken
 * from the request, with headers it sets itself:
 *
 *   - the app's secret key (`Authorization: Bearer ...`);
 *   - `AgentCredia-Sender: tag`: the send is the browser's, not the server's;
 *   - `AgentCredia-Network`: the raw network facts the SDK sends for its own
 *     requests (the peer address, the forwarding headers, the declared proxy
 *     layout), so the visitor's address is judged on our side (D10);
 *   - the tag's own cookies (`ac_...`) and no other cookie of the site.
 *
 * Nothing the browser sent besides the body is passed on: no `AgentCredia-*`
 * header, no `Authorization` header, no other cookie. The answer comes back
 * with its status, its type and a `Set-Cookie` for the tag's own cookie
 * only: the decision service puts the token there, HttpOnly, and none in
 * the body (D100).
 *
 * Since plan 38 C1 (D417) it also serves the tag's own files under the same
 * base path, so a page can load the script from its own site:
 *
 *   GET /_ac/tag/<version>/actor.js           and the two files beside it
 *
 * Each is the published file, byte for byte, so its integrity value holds:
 * fetched once from our own address (never from anything the request
 * names), only for a version and a file name of the contract's shape
 * (`readTagFilePath`), and held in memory, since a version's files never
 * change. A path that is not of that shape fetches nothing and is a 404; a
 * miss or a failed fetch is never held. And each passed-on send names this
 * forwarder (`AgentCredia-Forwarder: sdk-node/<version>`).
 */

import { EVENTS_PATH, SECRET_KEY_AUTH_SCHEME } from './contract/answer.js';
import { keptSecChUa, SEC_CH_UA_HEADER } from './contract/browser.js';
import { DEFAULT_ENVELOPE_LIMITS } from './contract/envelope.js';
import { CLEARED_TOKEN_COOKIE, encodeNetworkHeader, NETWORK_HEADER, SENDER_HEADER, SENDER_TAG, TOKEN_CLEAR_PATH } from './contract/forward.js';
import { FORWARDER_HEADER, forwarderHeader } from './contract/forwarder.js';
import type { NetworkFacts } from './contract/network.js';
import { RESULT_PATH } from './contract/result-request.js';
import { TAG_COOKIE_PREFIX } from './contract/session.js';
import { readTagBasePath, readTagFilePath, TAG_FILE_CACHE_CONTROL, TAG_FILE_CONTENT_TYPE, TAG_FILE_MAX_BYTES, TAG_FILE_VERSIONS_HELD, TAG_FILES_FOLDER, tagFileUrl, type TagFile } from './contract/tag-path.js';
import { TAG_CDN_ORIGIN } from './contract/tag.js';
import { USER_AGENT_READ_MAX_LENGTH } from './contract/user-agent.js';

import { AgentCrediaConfigError } from './config.js';
import { SDK_VERSION } from './version.js';

/**
 * The paths, under the base path: two passed on, one answered here, and the
 * tag's own files (plan 38 C1).
 */
export type TagRoute = 'events' | 'result' | 'clear' | 'file';

/** How many of the tag's files are fetched from our address at once; more wait their turn as a 503. */
export const TAG_FILE_FETCHES_AT_ONCE = 4;

/** The largest body passed on: a whole batch (the collector's own limit). */
export const TAG_PATH_MAX_BODY_BYTES = DEFAULT_ENVELOPE_LIMITS.maxBatchBytes;

/** How long a pass-on may take before the browser is told it failed. */
export const TAG_PATH_TIMEOUT_MS = 10_000;

/** What the forwarder needs of a request: its method, headers and body; and its network facts. */
export interface TagPathRequest {
  method: string;
  /** By lower-case name. */
  headers: Readonly<Record<string, string | undefined>>;
  body: Uint8Array;
  network: NetworkFacts;
  /** The request's path, which names the file on the `file` route (its query ignored). */
  path?: string;
}

/** What goes back to the browser. */
export interface TagPathAnswer {
  status: number;
  headers: Record<string, string | string[]>;
  body: Uint8Array;
}

export interface TagForwarder {
  /** Which of the tag's paths a request path is (its query ignored), or null. */
  route(path: string | undefined): TagRoute | null;
  /** Passes one request on. Never throws: a failure is a 502 to the browser. */
  forward(route: TagRoute, request: TagPathRequest): Promise<TagPathAnswer>;
}

/** A base path a customer may give, checked at start. */
export function checkTagPath(value: unknown): string {
  const base = readTagBasePath(value);
  if (base === null) {
    throw new AgentCrediaConfigError(
      "tagPath is a path on your site such as '/_ac': it starts with / and holds letters, digits, '.', '_', '~' and '-'"
    );
  }
  return base;
}

const empty = new Uint8Array(0);
const answer = (status: number): TagPathAnswer => ({ status, headers: {}, body: empty });
/** An answer of the files' route that is no file: never cached by anything in front. */
const noFile = (status: number, more: Record<string, string> = {}): TagPathAnswer => ({
  status,
  headers: { 'cache-control': 'no-store', ...more },
  body: empty,
});

/** The tag's own cookies from a Cookie header, and no other. */
export function tagCookies(header: string | undefined): string | null {
  if (!header) {
    return null;
  }
  const kept = header
    .split(';')
    .map((p) => p.trim())
    .filter((p) => {
      const eq = p.indexOf('=');
      return eq > 0 && p.slice(0, eq).startsWith(TAG_COOKIE_PREFIX);
    });
  return kept.length > 0 ? kept.join('; ') : null;
}

/** True for a request the site's own pages sent (same origin). */
export function fromSameOrigin(headers: Readonly<Record<string, string | undefined>>): boolean {
  const fetchSite = headers['sec-fetch-site'];
  if (fetchSite !== undefined) {
    return fetchSite === 'same-origin';
  }
  const origin = headers['origin'];
  const host = headers['host'];
  if (!origin || !host) {
    return false;
  }
  try {
    return new URL(origin).host.toLowerCase() === host.split(',')[0]!.trim().toLowerCase();
  } catch {
    return false;
  }
}

export function createTagForwarder(o: {
  basePath: string;
  secretKey: string;
  eventsUrl: string;
  resultUrl: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
  /** The origin the tag's files are fetched from; ours unless a test names another. */
  tagFilesOrigin?: string;
}): TagForwarder {
  const base = checkTagPath(o.basePath);
  const doFetch = o.fetch ?? globalThis.fetch;
  const timeoutMs = o.timeoutMs ?? TAG_PATH_TIMEOUT_MS;
  const filesUnder = `${base}${TAG_FILES_FOLDER}/`;
  const filesOrigin = o.tagFilesOrigin ?? TAG_CDN_ORIGIN;
  // The files held, by version in the order first held, then by name.
  const held = new Map<string, Map<TagFile, { body: Uint8Array; type: string }>>();
  // One fetch a file at a time, whoever asks; and few at once in all.
  const fetching = new Map<string, Promise<TagPathAnswer>>();
  const fileAnswer = (f: { body: Uint8Array; type: string }, head: boolean): TagPathAnswer => ({
    status: 200,
    headers: {
      'content-type': f.type,
      'cache-control': TAG_FILE_CACHE_CONTROL,
      'x-content-type-options': 'nosniff',
      'content-length': String(f.body.byteLength),
    },
    body: head ? empty : f.body,
  });
  const fetchFile = async (version: string, file: TagFile): Promise<TagPathAnswer> => {
    try {
      const res = await doFetch(
        tagFileUrl({ version, file }).replace(TAG_CDN_ORIGIN, filesOrigin),
        { method: 'GET', redirect: 'error', signal: AbortSignal.timeout(timeoutMs) }
      );
      if (res.status === 404 || res.status === 403) {
        // Not a published file: our address answers either for a key it does not hold.
        return noFile(404);
      }
      if (res.status !== 200) {
        return noFile(502);
      }
      const body = new Uint8Array(await res.arrayBuffer());
      if (body.byteLength === 0 || body.byteLength > TAG_FILE_MAX_BYTES) {
        return noFile(502);
      }
      const sent = res.headers.get('content-type') ?? '';
      const type = /^(?:text|application)\/javascript\b/i.test(sent) ? sent : TAG_FILE_CONTENT_TYPE;
      let files = held.get(version);
      if (!files) {
        if (held.size >= TAG_FILE_VERSIONS_HELD) {
          held.delete(held.keys().next().value as string);
        }
        files = new Map();
        held.set(version, files);
      }
      files.set(file, { body, type });
      return fileAnswer({ body, type }, false);
    } catch {
      return noFile(502);
    }
  };
  const serveFile = async (request: TagPathRequest): Promise<TagPathAnswer> => {
    const method = request.method.toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') {
      return noFile(405, { allow: 'GET, HEAD' });
    }
    const bare = (request.path ?? '').split(/[?#]/, 1)[0]!;
    const ref = bare.startsWith(`${base}/`) ? readTagFilePath(bare.slice(base.length)) : null;
    if (!ref) {
      return noFile(404);
    }
    const head = method === 'HEAD';
    const have = held.get(ref.version)?.get(ref.file);
    if (have) {
      return fileAnswer(have, head);
    }
    const key = `${ref.version}/${ref.file}`;
    let going = fetching.get(key);
    if (!going) {
      if (fetching.size >= TAG_FILE_FETCHES_AT_ONCE) {
        return noFile(503, { 'retry-after': '1' });
      }
      going = fetchFile(ref.version, ref.file).finally(() => fetching.delete(key));
      fetching.set(key, going);
    }
    const a = await going;
    return head && a.status === 200 ? { ...a, body: empty } : a;
  };
  const paths: Record<string, TagRoute> = {
    [`${base}${EVENTS_PATH}`]: 'events',
    [`${base}${RESULT_PATH}`]: 'result',
    [`${base}${TOKEN_CLEAR_PATH}`]: 'clear',
  };

  return {
    route(path) {
      if (typeof path !== 'string') {
        return null;
      }
      const bare = path.split(/[?#]/, 1)[0]!;
      // Everything under the files' folder is ours to answer, a file or a 404.
      return paths[bare] ?? (bare.startsWith(filesUnder) ? 'file' : null);
    },
    async forward(route, request) {
      if (route === 'file') {
        return serveFile(request);
      }
      if (request.method.toUpperCase() !== 'POST') {
        return { status: 405, headers: { allow: 'POST' }, body: empty };
      }
      if (!fromSameOrigin(request.headers)) {
        return answer(403);
      }
      if (route === 'clear') {
        // Consent withdrawn: the token's HttpOnly cookie expired here. Nothing
        // is passed on (a follow-up under E2).
        return {
          status: 204,
          headers: { 'set-cookie': [CLEARED_TOKEN_COOKIE], 'cache-control': 'no-store' },
          body: empty,
        };
      }
      if (request.body.byteLength > TAG_PATH_MAX_BODY_BYTES) {
        return answer(413);
      }
      // Every header is ours: nothing the browser sent but its body, the tag's cookies and its User-Agent (D173).
      const headers: Record<string, string> = {
        'content-type': 'text/plain;charset=UTF-8',
        authorization: `${SECRET_KEY_AUTH_SCHEME} ${o.secretKey}`,
        [SENDER_HEADER]: SENDER_TAG,
        [NETWORK_HEADER]: encodeNetworkHeader(request.network),
        // Which forwarder passed it on (plan 38 B1): for Integrations only.
        [FORWARDER_HEADER]: forwarderHeader('sdk-node', SDK_VERSION),
      };
      // The browser's User-Agent, as the request's own, so the visitor's
      // browser and system families can be counted as on the direct path
      // (D172, D173); one too long to be read is not passed on.
      const ua = request.headers['user-agent'];
      const userAgent = Array.isArray(ua) ? ua[0] : ua;
      if (typeof userAgent === 'string' && userAgent.length <= USER_AGENT_READ_MAX_LENGTH) {
        headers['user-agent'] = userAgent;
      }
      // And its brands, where a Chromium browser sent them (plan 19 C3; D312).
      const brands = request.headers[SEC_CH_UA_HEADER];
      const secChUa = keptSecChUa(Array.isArray(brands) ? brands[0] : brands);
      if (secChUa) {
        headers[SEC_CH_UA_HEADER] = secChUa;
      }
      const cookies = tagCookies(request.headers['cookie']);
      if (cookies) {
        headers['cookie'] = cookies;
      }
      try {
        const res = await doFetch(route === 'events' ? o.eventsUrl : o.resultUrl, {
          method: 'POST',
          headers,
          body: request.body,
          redirect: 'manual',
          signal: AbortSignal.timeout(timeoutMs),
        });
        const back: Record<string, string | string[]> = {};
        for (const name of ['content-type', 'cache-control', 'retry-after']) {
          const v = res.headers.get(name);
          if (v !== null) {
            back[name] = v;
          }
        }
        const setCookies = res.headers
          .getSetCookie()
          .filter((c) => c.trim().startsWith(TAG_COOKIE_PREFIX));
        if (setCookies.length > 0) {
          back['set-cookie'] = setCookies;
        }
        return { status: res.status, headers: back, body: new Uint8Array(await res.arrayBuffer()) };
      } catch {
        return answer(502);
      }
    },
  };
}

/** What the Node adapter needs of a request: Node's `IncomingMessage` has it. */
export interface NodeRequestLike {
  method?: string;
  url?: string;
  originalUrl?: string;
  headers: Readonly<Record<string, string | readonly string[] | undefined>>;
  on(event: 'data', listener: (chunk: Uint8Array) => void): unknown;
  on(event: 'end' | 'error', listener: (err?: unknown) => void): unknown;
}

/** What it needs of a response: Node's `ServerResponse` has it. */
export interface NodeResponseLike {
  statusCode: number;
  setHeader(name: string, value: string | string[]): unknown;
  end(body?: Uint8Array): unknown;
}

const oneHeader = (v: string | readonly string[] | undefined): string | undefined =>
  v === undefined ? undefined : typeof v === 'string' ? v : v.join(', ');

/** Reads a body up to the limit; null when it is larger (the rest is drained, not kept). */
function readBody(req: NodeRequestLike, max: number): Promise<Uint8Array | null> {
  return new Promise((resolve) => {
    const chunks: Uint8Array[] = [];
    let size = 0;
    let over = false;
    req.on('data', (c: Uint8Array) => {
      size += c.byteLength;
      if (size > max) {
        over = true;
        chunks.length = 0;
      } else if (!over) {
        chunks.push(c);
      }
    });
    req.on('end', () => {
      if (over) {
        resolve(null);
        return;
      }
      const out = new Uint8Array(size);
      let at = 0;
      for (const c of chunks) {
        out.set(c, at);
        at += c.byteLength;
      }
      resolve(out);
    });
    req.on('error', () => resolve(null));
  });
}

/**
 * Serves one of the tag's paths on a Node request: reads the body, passes it
 * on and writes the answer. `network` gives the request's raw facts.
 */
export async function serveTagPath(
  forwarder: TagForwarder,
  route: TagRoute,
  req: NodeRequestLike,
  res: NodeResponseLike,
  network: NetworkFacts
): Promise<void> {
  const headers: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(req.headers)) {
    headers[k.toLowerCase()] = oneHeader(v);
  }
  const declared = Number(headers['content-length']);
  // One of the tag's files is asked for with no body: none is read.
  const body =
    route === 'file'
      ? empty
      : Number.isFinite(declared) && declared > TAG_PATH_MAX_BODY_BYTES
        ? null
        : await readBody(req, TAG_PATH_MAX_BODY_BYTES);
  const a = body
    ? await forwarder.forward(route, {
        method: req.method ?? 'GET',
        headers,
        body,
        network,
        path: req.originalUrl ?? req.url,
      })
    : answer(413);
  try {
    res.statusCode = a.status;
    for (const [k, v] of Object.entries(a.headers)) {
      res.setHeader(k, v);
    }
    res.end(a.body);
  } catch {
    // The browser went away: nothing to tell it.
  }
}
