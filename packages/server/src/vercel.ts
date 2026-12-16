/**
 * `@agentcredia/server/vercel` (plan 07 G2; D55, D58, D136, D144, D190):
 * Vercel's Routing Middleware, for an app that is not Next.js. With
 * `AGENTCREDIA_SECRET_KEY` and `AGENTCREDIA_SOURCE_KEY` set:
 *
 *   // proxy.js, named in vercel.json: { "proxy": { "entrypoint": "proxy.js" } }
 *   import { getCache, next } from '@vercel/functions';
 *   import { agentcredia, runtimeCacheStore } from '@agentcredia/server/vercel';
 *
 *   export default agentcredia({
 *     next,
 *     store: runtimeCacheStore(getCache()),
 *     routeName: (request) => ...,        // 'POST /api/orders/:id', or nothing
 *   });
 *
 * The older file convention, `middleware.js` at the project root, takes the
 * same function with `export const config = { runtime: 'nodejs' }`. A
 * Next.js app on Vercel uses `@agentcredia/server/next` instead: Vercel's
 * proxy cannot be used with Next.js.
 *
 * Each request is read in the proxy and its facts are sent within the
 * request's own life through the platform's `waitUntil` (D58), after the
 * proxy has answered. On a route your app names and has set to enforce,
 * the decision is asked for first (D64): the route's fallback is answered
 * here when the decision could not be had in time and the route is set to
 * fail closed, and with `apply: true` a challenge, a rate limit, a review
 * or a block is answered too. Otherwise the request goes on with `next()`.
 *
 * Vercel sets the client's address in `x-real-ip` itself, and the SDK
 * names the platform so the ingest service reads it from there (D10).
 *
 * The SDK imports nothing of Vercel's: the app passes `next`, the cache
 * and, where the platform passes no context, `waitUntil`, all from
 * `@vercel/functions` (D158, D190). It needs Node's crypto, which the
 * Node.js runtime has; on a runtime without it, starting it throws.
 *
 * A fresh instance enforces from its first request when the store holds a
 * policy copy an earlier instance wrote (plan 07 G6; D192): the Runtime
 * Cache and Redis keep one, memory does not. With none, or one too old, it
 * observes until its own copy arrives in the background; no call is added
 * to the request path (D64).
 */

import { responseFor, toFetchResponse } from './actions.js';
import {
  createClient,
  settle,
  type AgentCrediaClient,
  type CreateClientOptions,
} from './client.js';
import { AgentCrediaConfigError } from './config.js';
import type { RouteDecision } from './decide.js';
import type { RequestLike } from './request.js';
import { requireNodeCrypto } from './runtime.js';
import { asRequestLike, serveTagRequest } from './web.js';

/** What Vercel passes the proxy besides the request. */
export interface VercelContext {
  waitUntil(promise: Promise<unknown>): void;
}

export interface VercelOptions extends CreateClientOptions {
  /** `next` from `@vercel/functions`: the answer that lets the request go on. */
  next: () => Response;
  /**
   * `waitUntil` from `@vercel/functions`, used where the platform passes the
   * proxy no context. The events are sent within the request's life (D58).
   */
  waitUntil?: (promise: Promise<unknown>) => void;
  /**
   * The route's name as your app knows it, with its method
   * (`POST /api/orders/:id`; plan 07 C6; D186). The proxy runs before your
   * routes, so it cannot read the name itself: return it here, or nothing
   * for a request you do not name (it is then reported by its path, with
   * its IDs grouped, and never enforced). Names are matched by equality.
   */
  routeName?: (request: Request) => string | null | undefined;
  /** Also answer a challenge, a rate limit, a review or a block (default: only the route's fallback). */
  apply?: boolean;
  /** For a challenge on an API or MCP route: your auth layer's `WWW-Authenticate` (D65). */
  wwwAuthenticate?: string;
  /** For a review: your own status address, where the client waits (D66). */
  statusUrl?: string;
  /**
   * Your own answer for a decision, before the SDK's: return a `Response`
   * to answer the request with it, or nothing to go on as set. Your code
   * applies the action (D65); an adapt is yours to serve.
   */
  respond?: (
    decision: RouteDecision,
    request: Request
  ) => Response | null | undefined | Promise<Response | null | undefined>;
}

export type VercelProxy = ((request: Request, context?: VercelContext) => Promise<Response>) & {
  client: AgentCrediaClient;
};

const ON_VERCEL =
  "on Vercel, use the Node.js runtime (the default; with middleware.js, export const config = { runtime: 'nodejs' })";

/**
 * The proxy: Vercel's default export. Starting it throws
 * `AgentCrediaConfigError` when a key is missing or malformed (D156), when
 * `next` is not passed, or when Node's crypto is missing. Its `client`
 * flushes on shutdown; `proxy.client.identify` and `declare` take
 * `requestOf(request)`.
 */
export function agentcredia(options: VercelOptions): VercelProxy {
  const {
    next,
    waitUntil,
    routeName,
    apply = false,
    wwwAuthenticate,
    statusUrl,
    respond,
    ...clientOptions
  } = options ?? ({} as VercelOptions);
  if (typeof next !== 'function') {
    throw new AgentCrediaConfigError('next is not set: pass next from @vercel/functions');
  }
  requireNodeCrypto(ON_VERCEL);
  const client = createClient(clientOptions, { platform: 'vercel-edge' });

  const inBackground = (context: VercelContext | undefined, work: Promise<unknown>) => {
    try {
      if (context && typeof context.waitUntil === 'function') {
        context.waitUntil(work);
      } else if (typeof waitUntil === 'function') {
        waitUntil(work);
      }
    } catch {
      // Never in the way: the queue's own timer sends it later.
    }
  };

  const decided = async (
    request: Request,
    like: RequestLike,
    name: string
  ): Promise<Response | null> => {
    const decision = await client.decide(like, name);
    if (respond) {
      try {
        const own = await respond(decision, request);
        if (own instanceof Response) {
          if (decision.decisionId) {
            client.reportApplied(decision.decisionId, true);
          }
          return own;
        }
      } catch {
        // Your callback never stops the request; the route's setting applies.
      }
    }
    if (!(decision.fallback || apply)) {
      return null;
    }
    const answer = responseFor(decision.action, {
      ...(wwwAuthenticate ? { wwwAuthenticate } : {}),
      ...(statusUrl ? { statusUrl } : {}),
    });
    if (!answer) {
      return null;
    }
    if (decision.decisionId) {
      client.reportApplied(decision.decisionId, true);
    }
    return toFetchResponse(answer);
  };

  const proxy = (async (request: Request, context?: VercelContext): Promise<Response> => {
    let answer: Response | null = null;
    try {
      // The browser tag's same-origin path (plan 05 E2), when `tagPath` is set.
      const tagRoute = client.tagPaths?.route(new URL(request.url).pathname) ?? null;
      if (tagRoute && client.tagPaths) {
        return await serveTagRequest(client, tagRoute, request);
      }
      const like = asRequestLike(request);
      let name: string | null | undefined;
      try {
        name = routeName?.(request);
      } catch {
        name = null;
      }
      if (typeof name === 'string' && name !== '') {
        client.nameRoute(like, name);
        answer = await decided(request, like, name);
      }
      // A request the decision service answered for is not queued again.
      client.captureRequest(like, name ? { routeName: name } : null);
      inBackground(context, settle(client));
    } catch {
      // Never in the way of the customer's request.
    }
    return answer ?? next();
  }) as VercelProxy;
  proxy.client = client;
  return proxy;
}

/** A request as the client's `identify` and `declare` take it, from the proxy's `Request`. */
export function requestOf(request: Request): RequestLike {
  return asRequestLike(request);
}

export {
  runtimeCacheStore,
  redisStore,
  type RuntimeCacheLike,
  type RedisCommand,
} from './store.js';
export { AgentCrediaConfigError } from './config.js';
export type { CreateClientOptions } from './client.js';
export type { RouteDecision } from './decide.js';
