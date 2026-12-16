/**
 * Plain Node (plan 04 G3): wraps a `node:http` request handler, so each
 * request on a chosen route is read after its response has been sent.
 *
 *   import { withAgentCredia } from '@agentcredia/server';
 *   http.createServer(withAgentCredia((req, res) => { ... })).listen(3000);
 */

import type { IncomingMessage, ServerResponse } from 'node:http';

import { createClient, type AgentCrediaClient, type CreateClientOptions } from './client.js';
import { serveTagPath } from './forward.js';

export type WrappedHandler<Req extends IncomingMessage, Res extends ServerResponse> = ((
  req: Req,
  res: Res
) => unknown) & { client: AgentCrediaClient };

/** Starting it throws when either key is missing or malformed (D156). */
export function withAgentCredia<Req extends IncomingMessage, Res extends ServerResponse>(
  handler: (req: Req, res: Res) => unknown,
  options: CreateClientOptions = {}
): WrappedHandler<Req, Res> {
  const client = createClient(options);
  const wrapped = ((req: Req, res: Res) => {
    // The browser tag's same-origin path (plan 05 E2), when `tagPath` is set.
    const route = client.tagPaths?.route(req.url) ?? null;
    if (route && client.tagPaths) {
      return serveTagPath(client.tagPaths, route, req, res, client.network(req));
    }
    client.observe(req, res);
    return handler(req, res);
  }) as WrappedHandler<Req, Res>;
  wrapped.client = client;
  return wrapped;
}
