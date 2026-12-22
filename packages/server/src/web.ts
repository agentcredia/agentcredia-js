/**
 * A standard `Request` as the SDK reads one, and the browser tag's
 * same-origin path answered with a standard `Response` (plan 05 E2). Shared
 * by the wrappers whose platform hands them a `Request`: `/next`,
 * `/vercel` and `/cloudflare`.
 */

import type { AgentCrediaClient } from './client.js';
import { TAG_PATH_MAX_BODY_BYTES, type TagRoute } from './forward.js';
import type { RequestLike } from './request.js';

/** A standard `Request` as the SDK reads one; the same object each time for the same request. */
export const asRequestLike = (() => {
  const seen = new WeakMap<Request, RequestLike>();
  return (request: Request): RequestLike => {
    let r = seen.get(request);
    if (!r) {
      const headers: Record<string, string> = {};
      request.headers.forEach((value, name) => {
        headers[name] = value;
      });
      // A `Request` carries no peer address. Behind `next start` the
      // connection's address is added to X-Forwarded-For, which a declared
      // proxy layout reads; an edge platform sets its own header (D10).
      r = { method: request.method, url: request.url, headers, socket: null };
      seen.set(request, r);
    }
    return r;
  };
})();

/** The tag's same-origin path, answered with a standard `Response`. */
export async function serveTagRequest(
  client: AgentCrediaClient,
  route: TagRoute,
  request: Request
): Promise<Response> {
  const like = asRequestLike(request);
  const declared = Number(request.headers.get('content-length'));
  let body: Uint8Array | null = null;
  if (route === 'file') {
    // One of the tag's files (plan 38 C1): asked for with no body.
    body = new Uint8Array(0);
  } else if (!(Number.isFinite(declared) && declared > TAG_PATH_MAX_BODY_BYTES)) {
    try {
      body = new Uint8Array(await request.arrayBuffer());
    } catch {
      body = null;
    }
  }
  const a =
    body && body.byteLength <= TAG_PATH_MAX_BODY_BYTES
      ? await client.tagPaths!.forward(route, {
          method: request.method,
          headers: like.headers as Record<string, string | undefined>,
          body,
          network: client.network(like),
          path: new URL(request.url).pathname,
        })
      : { status: 413, headers: {}, body: new Uint8Array(0) };
  const headers = new Headers();
  for (const [k, v] of Object.entries(a.headers)) {
    for (const one of Array.isArray(v) ? v : [v]) {
      headers.append(k, one);
    }
  }
  // A HEAD's answer names the file's length and carries no body.
  if (a.body.byteLength === 0) {
    headers.delete('content-length');
  }
  return new Response(a.status === 204 || a.body.byteLength === 0 ? null : a.body, {
    status: a.status,
    headers,
  });
}
