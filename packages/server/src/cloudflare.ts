/**
 * `@agentcredia/server/cloudflare` (plan 07 G3; D10, D55, D58, D136, D144,
 * D190): Cloudflare Workers. With `AGENTCREDIA_SECRET_KEY` and
 * `AGENTCREDIA_SOURCE_KEY` set as the Worker's secrets, and the
 * `nodejs_compat` compatibility flag on:
 *
 *   import { agentcredia, platformStore } from '@agentcredia/server/cloudflare';
 *
 *   export default agentcredia(
 *     (env) => ({
 *       store: platformStore(env.AGENTCREDIA_KV),
 *       routeName: (request) => ...,     // 'POST /api/orders', or nothing
 *     }),
 *     async (request, env, ctx) => new Response('your Worker'),
 *   );
 *
 * The options are read from the Worker's bindings at its first request,
 * since a Worker has no environment before then: pass them as a function
 * of `env`, so `identifierSecret` and `callerCode`'s secret can be secrets
 * of the Worker too, or as an object. *
 * `agentcredia` wraps your Worker's `fetch` and returns the module's
 * default export. Each request on a chosen route is read, your Worker
 * answers, and its facts are sent after the response, within the request's
 * life, through `ctx.waitUntil` (D58). On a route your Worker names and has
 * set to enforce, the decision is asked for first (D64): the route's
 * fallback is answered when the decision could not be had in time and the
 * route is set to fail closed, and with `apply: true` a challenge, a rate
 * limit, a review or a block is answered too; otherwise your Worker
 * answers.
 *
 * Cloudflare sets the client's address in `CF-Connecting-IP` itself, and
 * the SDK names the platform so the ingest service reads it from there
 * (D10). Held results and counters go to Workers KV through its binding
 * (`platformStore`, D136); KV is eventually consistent, so counters are
 * approximate, as D67 allows.
 * KV also keeps the policy copy, so a fresh isolate enforces from its
 * first request (plan 07 G6; D192).
 *
 * The SDK uses Node's crypto, which Workers offers with `nodejs_compat`
 * (on by default from compatibility date 2026-08-04). The keys are read
 * from the Worker's `env` at its first request; a missing or malformed key
 * throws there (D156). Nothing of Cloudflare's is imported (D158).
 */

import { responseFor, toFetchResponse } from './actions.js';
import {
  createClient,
  settle,
  type AgentCrediaClient,
  type CreateClientOptions,
} from './client.js';
import type { RouteDecision } from './decide.js';
import type { RequestLike } from './request.js';
import { requireNodeCrypto } from './runtime.js';
import type { HeldStore } from './store.js';
import { asRequestLike, serveTagRequest } from './web.js';

/** What Workers passes a Worker's `fetch` beside the request and its bindings. */
export interface WorkerContext {
  waitUntil(promise: Promise<unknown>): void;
}

/** A Worker's bindings: its secrets and variables, and its KV namespaces. */
export type WorkerEnv = Record<string, unknown>;

export type WorkerFetch<Env extends WorkerEnv> = (
  request: Request,
  env: Env,
  ctx: WorkerContext
) => Response | Promise<Response>;

export interface CloudflareOptions extends Omit<CreateClientOptions, 'env'> {
  /**
   * Where held results and counters are kept: Workers KV through its
   * binding, `platformStore(env.AGENTCREDIA_KV)` (D136). Memory does not
   * last between a Worker's requests.
   */
  store?: HeldStore;
  /**
   * The route's name as your Worker knows it, with its method
   * (`POST /api/orders/:id`; plan 07 C6; D186): return it, or nothing for
   * a request you do not name (it is then reported by its path, with its
   * IDs grouped, and never enforced). Names are matched by equality.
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

export interface CloudflareWorker<Env extends WorkerEnv> {
  fetch(request: Request, env: Env, ctx: WorkerContext): Promise<Response>;
  /** The client, once the first request has started it; null before. */
  client(): AgentCrediaClient | null;
}

const ON_WORKERS =
  'on Cloudflare Workers, add the nodejs_compat compatibility flag (on by default from compatibility date 2026-08-04)';

/** The Worker's string bindings, which hold its secrets and variables. */
function stringsOf(env: WorkerEnv): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(env ?? {})) {
    if (typeof v === 'string') {
      out[k] = v;
    }
  }
  return out;
}

/**
 * Your Worker, wrapped: the module's default export. Throws
 * `AgentCrediaConfigError` at once when Node's crypto is missing, and at
 * the first request when a key is missing or malformed.
 */
export function agentcredia<Env extends WorkerEnv = WorkerEnv>(
  options: CloudflareOptions | ((env: Env) => CloudflareOptions),
  handler: WorkerFetch<Env>
): CloudflareWorker<Env> {
  requireNodeCrypto(ON_WORKERS);
  let started: {
    client: AgentCrediaClient;
    routeName: CloudflareOptions['routeName'];
    apply: boolean;
    wwwAuthenticate: string | undefined;
    statusUrl: string | undefined;
    respond: CloudflareOptions['respond'];
  } | null = null;

  const start = (env: Env) => {
    if (!started) {
      const given = (typeof options === 'function' ? options(env) : options) ?? {};
      const {
        routeName,
        apply = false,
        wwwAuthenticate,
        statusUrl,
        respond,
        ...clientOptions
      } = given;
      started = {
        client: createClient(
          { ...clientOptions, env: stringsOf(env) },
          { platform: 'cloudflare-workers' }
        ),
        routeName,
        apply,
        wwwAuthenticate,
        statusUrl,
        respond,
      };
    }
    return started;
  };

  const decided = async (
    s: NonNullable<typeof started>,
    request: Request,
    like: RequestLike,
    name: string
  ): Promise<Response | null> => {
    const { client: c, respond, apply, wwwAuthenticate, statusUrl } = s;
    const decision = await c.decide(like, name);
    if (respond) {
      try {
        const own = await respond(decision, request);
        if (own instanceof Response) {
          if (decision.decisionId) {
            c.reportApplied(decision.decisionId, true);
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
      c.reportApplied(decision.decisionId, true);
    }
    return toFetchResponse(answer);
  };

  return {
    client: () => started?.client ?? null,
    async fetch(request: Request, env: Env, ctx: WorkerContext): Promise<Response> {
      // A missing or malformed key throws here, at the Worker's first request (D156).
      const s = start(env);
      const c = s.client;
      const send = () => {
        try {
          ctx.waitUntil(settle(c));
        } catch {
          // Never in the way: the queue's own timer sends it later.
        }
      };
      const like = asRequestLike(request);
      let name: string | null = null;
      try {
        // The browser tag's same-origin path (plan 05 E2), when `tagPath` is set.
        const tagRoute = c.tagPaths?.route(new URL(request.url).pathname) ?? null;
        if (tagRoute && c.tagPaths) {
          return await serveTagRequest(c, tagRoute, request);
        }
        try {
          name = s.routeName?.(request) || null;
        } catch {
          name = null;
        }
        if (name) {
          c.nameRoute(like, name);
          const answer = await decided(s, request, like, name);
          if (answer) {
            c.captureRequest(like, { routeName: name });
            send();
            return answer;
          }
        }
      } catch {
        // Never in the way of the customer's Worker.
      }
      let response: Response | undefined;
      try {
        response = await handler(request, env, ctx);
        return response;
      } finally {
        try {
          // A request the decision service answered for is not queued again.
          c.captureRequest(
            like,
            name ? { routeName: name } : response?.status === 404 ? { noRoute: true } : null
          );
          send();
        } catch {
          // Never in the way of the customer's Worker.
        }
      }
    },
  };
}

/** A request as the client's `identify` and `declare` take it, from the Worker's `Request`. */
export function requestOf(request: Request): RequestLike {
  return asRequestLike(request);
}

export { platformStore, redisStore, type KvLike, type RedisCommand } from './store.js';
export { AgentCrediaConfigError } from './config.js';
export type { CreateClientOptions } from './client.js';
export type { RouteDecision } from './decide.js';
