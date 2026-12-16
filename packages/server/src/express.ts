/**
 * `@agentcredia/server/express` (plan 04 G3; D55, D144, D156): Express-style
 * servers (Express, Connect, and anything that passes `(req, res, next)`).
 * Two lines of setup, with `AGENTCREDIA_SECRET_KEY` and
 * `AGENTCREDIA_SOURCE_KEY` set:
 *
 *   import { agentcredia } from '@agentcredia/server/express';
 *   app.use(agentcredia());
 *
 * Each request on a chosen route is read after its response has been sent
 * and sent in the background; the request is never delayed. The
 * middleware's `client` flushes on shutdown (`await mw.client.close()`).
 *
 * The route's name (plan 07 C6; D186): once the response has ended, the
 * route Express matched is reported with its method and its router's mount
 * point (`GET /orders/:id`), so two requests with different IDs are one
 * route. A request Express matched to no route and answered 404 is reported
 * as matching none. A route whose path is a pattern or a list has no single
 * name: pass one with `client.nameRoute(req, 'GET /orders/:id')`.
 *
 * Enforcing (plan 07 E4; D64, D186): `mw.enforce()` is mounted on the route
 * or the router whose requests a policy may decide, where Express knows the
 * route's name before the handler runs:
 *
 *   app.post('/orders/:id', mw.enforce(), (req, res) => {
 *     const decision = res.locals.agentcredia; // the action to apply
 *   });
 *
 * On a route that does not enforce it calls next() at once. Otherwise it
 * asks for the decision within the route's own time, puts it on
 * `res.locals.agentcredia`, answers the route's fallback itself when the
 * decision could not be had in time and the route is set to fail closed,
 * and with `apply: true` also answers a challenge, a rate limit, a review or
 * a block for you. The app-wide middleware still reports every request once
 * its response ends.
 *
 * With `tagPath: '/_ac'` it also serves the browser tag's same-origin path
 * (plan 05 E2; `forward.ts`): put it before any body parser, so it reads the
 * tag's body as sent.
 */

import {
  createClient,
  type AgentCrediaClient,
  type CreateClientOptions,
  type ResponseLike,
  type RouteSeen,
} from './client.js';
import { responseFor, writeAction, type ResponseWriter } from './actions.js';
import type { RouteDecision } from './decide.js';
import { serveTagPath, type NodeRequestLike, type NodeResponseLike } from './forward.js';
import type { RequestLike } from './request.js';

type Next = (err?: unknown) => void;

export interface EnforceOptions {
  /** Also answer a challenge, a rate limit, a review or a block (default: only the route's fallback). */
  apply?: boolean;
  /** For a challenge on an API or MCP route: your auth layer's `WWW-Authenticate` (D65). */
  wwwAuthenticate?: string;
  /** For a review: your own status address, where the client waits (D66). */
  statusUrl?: string;
}

/** What the enforcing step needs of Express's response. */
type EnforceResponse = ResponseLike &
  ResponseWriter & { locals?: Record<string, unknown>; headersSent?: boolean };

export type ExpressStyleMiddleware = ((req: RequestLike, res: ResponseLike, next: Next) => void) & {
  client: AgentCrediaClient;
  /** The step that enforces, mounted on a route or a router (plan 07 E4). */
  enforce(
    options?: EnforceOptions
  ): (req: RequestLike, res: ResponseLike, next: Next) => Promise<void>;
};

/** The decision `enforce()` put on the response, or null. */
export function decisionOf(res: ResponseLike): RouteDecision | null {
  const locals = (res as EnforceResponse).locals;
  return (locals?.agentcredia as RouteDecision | undefined) ?? null;
}

/** What Express leaves on a request once a route has matched it. */
interface ExpressRouted {
  method?: string;
  baseUrl?: string;
  route?: { path?: unknown } | null;
}

/**
 * The route Express matched, as its router names it, once the response has
 * ended: the method, the router's mount point and the route's path. None
 * when no route matched; matching none when that request was answered 404.
 */
export function expressRouteOf(request: RequestLike, response: ResponseLike): RouteSeen | null {
  const r = request as RequestLike & ExpressRouted;
  const path = r.route?.path;
  const method = typeof r.method === 'string' ? r.method.toUpperCase() : null;
  if (typeof path === 'string' && method) {
    const base = typeof r.baseUrl === 'string' ? r.baseUrl : '';
    const full = base !== '' && path === '/' ? base : `${base}${path}`;
    return { routeName: `${method} ${full}` };
  }
  if (!r.route && response.statusCode === 404) {
    return { noRoute: true };
  }
  return null;
}

/** The middleware. Starting it throws when either key is missing or malformed (D156). */
export function agentcredia(options: CreateClientOptions = {}): ExpressStyleMiddleware {
  const client = createClient(options);
  const middleware = ((req, res, next) => {
    const route = client.tagPaths?.route(req.originalUrl ?? req.url) ?? null;
    if (route && client.tagPaths) {
      void serveTagPath(
        client.tagPaths,
        route,
        req as unknown as NodeRequestLike,
        res as unknown as NodeResponseLike,
        client.network(req)
      );
      return;
    }
    client.observe(req, res, expressRouteOf);
    next();
  }) as ExpressStyleMiddleware;
  middleware.client = client;
  middleware.enforce =
    (opts: EnforceOptions = {}) =>
    async (req: RequestLike, res: ResponseLike, next: Next) => {
      let decision: RouteDecision;
      try {
        // Mounted on the route, Express already knows its name.
        const name = expressRouteOf(req, res)?.routeName ?? undefined;
        decision = await client.decide(req, name);
      } catch {
        next();
        return;
      }
      const out = res as EnforceResponse;
      if (out.locals) {
        out.locals.agentcredia = decision;
      }
      if ((decision.fallback || opts.apply) && !out.headersSent) {
        const response = responseFor(decision.action, {
          ...(opts.wwwAuthenticate ? { wwwAuthenticate: opts.wwwAuthenticate } : {}),
          ...(opts.statusUrl ? { statusUrl: opts.statusUrl } : {}),
        });
        if (response) {
          writeAction(out, response);
          if (decision.decisionId) {
            client.reportApplied(decision.decisionId, true);
          }
          return;
        }
      }
      next();
    };
  return middleware;
}

export { AgentCrediaConfigError } from './config.js';
export type { CreateClientOptions } from './client.js';
