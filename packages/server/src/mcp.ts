/**
 * `@agentcredia/server/mcp` (plan 07 G1; D55, D65, D138, D144, S10): MCP
 * servers. Two hooks; use one of them for a server, not both.
 *
 * At the HTTP layer, in front of the Streamable HTTP transport:
 *
 *   import { agentcredia } from '@agentcredia/server/mcp';
 *   const actor = agentcredia({ policies: true });
 *
 *   app.post('/mcp', express.json(), actor.http({ apply: true }), (req, res) =>
 *     transport.handleRequest(req, res, req.body));
 *
 * At the MCP layer, for any transport (stdio included), around a tool's or
 * a resource's own handler:
 *
 *   server.registerTool('place_order', config, actor.tool('place_order', handler));
 *
 * The route is the tool's or the resource's name (D138), so a policy can
 * treat one tool differently from another. One tool call or one resource
 * read is one interaction; the protocol's housekeeping (setup, listing,
 * pings, notifications) is reported with its method and is not counted.
 *
 * At the HTTP layer each JSON-RPC message's method is read from the parsed
 * body: a tool call is named by its tool, a resource read by its URI (or
 * the name `resourceName` gives it). On a tool or resource set to enforce,
 * the decision is asked for before the transport runs (D64): the route's
 * fallback is answered when the decision could not be had in time and the
 * route fails closed, and with `apply: true` the action too, as HTTP: a
 * challenge is a `401` with your auth layer's `WWW-Authenticate` when you
 * give one, else a `403` with `Accept-Signature` (D65). The request is
 * reported once its response has ended.
 *
 * At the MCP layer the handler's request carries no connection, only the
 * headers the transport passed on (none over stdio), so the address checks
 * have nothing to read. An action is answered as the MCP result of an
 * error naming it, since no HTTP status can be set there; for the statuses
 * D65 describes, use the HTTP hook.
 *
 * Nothing here imports the MCP SDK: the hooks read JSON-RPC messages and
 * wrap handlers by their shape (D158).
 */

import { MCP_COUNTED_METHODS } from './contract/interaction.js';

import { responseFor, writeAction, type ResponseWriter } from './actions.js';
import {
  createClient,
  setMcpMethod,
  type AgentCrediaClient,
  type CreateClientOptions,
  type ResponseLike,
} from './client.js';
import type { RouteDecision } from './decide.js';
import type { RequestLike } from './request.js';

export interface McpOptions extends CreateClientOptions {
  /** The path your MCP endpoint is served at (default `/mcp`); its requests are always read. */
  path?: string;
  /**
   * The route a resource read is named by, from its URI: the name your
   * server registered the resource under, or a template, so reads of one
   * resource are one route. Default: the URI itself. Return nothing to
   * leave a read unnamed (reported, never enforced).
   */
  resourceName?: (uri: string) => string | null | undefined;
}

export interface McpEnforceOptions {
  /** Also answer a challenge, a rate limit, a review or a block (default: only the route's fallback). */
  apply?: boolean;
  /** For a challenge: your auth layer's `WWW-Authenticate`, answered as a `401` (D65). */
  wwwAuthenticate?: string;
  /** For a review: your own status address, where the client waits (D66). */
  statusUrl?: string;
}

/** A JSON-RPC message, as far as the hooks read one. */
interface Message {
  method: string;
  params?: { name?: unknown; uri?: unknown } | null;
}

/** What a tool's or a resource's handler is given last: the MCP SDK's `extra`. */
interface HandlerExtra {
  requestInfo?: { headers?: Record<string, string | string[] | undefined>; url?: URL };
}

/** A tool's result as the MCP SDK takes it: an error naming the action. */
export interface McpToolError {
  isError: true;
  content: Array<{ type: 'text'; text: string }>;
}

type Next = (err?: unknown) => void;

export interface McpActor {
  client: AgentCrediaClient;
  /**
   * The HTTP hook as Express-style middleware, after your body parser and
   * before the transport. Never in the way: anything unforeseen calls next().
   */
  http(
    options?: McpEnforceOptions
  ): (req: RequestLike & { body?: unknown }, res: ResponseLike, next: Next) => Promise<void>;
  /**
   * The HTTP hook for any Node server: reads the parsed body, reports the
   * request once its response ends, and decides on an enforcing tool.
   * Resolves true when it answered the request itself (do not pass it on
   * to the transport), false when the transport should handle it.
   */
  check(
    req: RequestLike,
    res: ResponseLike & ResponseWriter,
    body: unknown,
    options?: McpEnforceOptions
  ): Promise<boolean>;
  /** A tool's handler, wrapped at the MCP layer: reported, and decided on when the tool enforces. */
  tool<A extends unknown[], R>(
    name: string,
    handler: (...args: A) => R | Promise<R>,
    options?: { apply?: boolean }
  ): (...args: A) => Promise<R | McpToolError>;
  /**
   * A resource's read handler, wrapped at the MCP layer. A refusal is an
   * error the MCP SDK answers as a JSON-RPC error naming the action.
   */
  resource<A extends unknown[], R>(
    name: string,
    handler: (...args: A) => R | Promise<R>,
    options?: { apply?: boolean }
  ): (...args: A) => Promise<R>;
}

const COUNTED = MCP_COUNTED_METHODS as readonly string[];

/** The JSON-RPC messages a body holds: one, or a batch. */
function messagesOf(body: unknown): Message[] {
  const all = Array.isArray(body) ? body : [body];
  return all.filter(
    (m): m is Message =>
      typeof m === 'object' && m !== null && typeof (m as { method?: unknown }).method === 'string'
  );
}

/** The text of the error an action is answered with at the MCP layer. */
function refusalText(decision: RouteDecision): string {
  const a = decision.action;
  return a.action === 'rate_limit' && a.retryAfterSeconds
    ? `Refused by this server's policy: ${a.action}. Try again after ${a.retryAfterSeconds} seconds.`
    : `Refused by this server's policy: ${a.action}.`;
}

/** Whether a decision is answered here, and not left to go on. */
const answers = (decision: RouteDecision, apply: boolean) =>
  (decision.fallback || apply) && responseFor(decision.action) !== null;

/** The MCP hooks. Starting them throws when either key is missing or malformed (D156). */
export function agentcredia(options: McpOptions = {}): McpActor {
  const { path = '/mcp', resourceName, ...clientOptions } = options;
  const client = createClient({
    ...clientOptions,
    routes: [...(clientOptions.routes ?? []), path],
  });

  /** A message's route: the tool's name, or the resource's, else null. */
  const routeOf = (m: Message): string | null => {
    const p = m.params && typeof m.params === 'object' ? m.params : null;
    if (m.method === 'tools/call' && typeof p?.name === 'string' && p.name !== '') {
      return p.name;
    }
    if (m.method === 'resources/read' && typeof p?.uri === 'string' && p.uri !== '') {
      try {
        const named = resourceName ? resourceName(p.uri) : p.uri;
        return typeof named === 'string' && named !== '' ? named : null;
      } catch {
        return null;
      }
    }
    return null;
  };

  const decideOn = (like: RequestLike, route: string) =>
    client.decide(like, { route, routeKind: 'endpoint', method: 'POST' });

  const check: McpActor['check'] = async (req, res, body, opts = {}) => {
    try {
      const messages = messagesOf(body);
      const counted = messages.filter((m) => COUNTED.includes(m.method));
      // One event for the HTTP request: its tool call, else its first method.
      const first = counted[0] ?? messages[0];
      if (first) {
        setMcpMethod(req, first.method);
      }
      const name = counted.map(routeOf).find((r): r is string => r !== null) ?? null;
      if (name) {
        client.nameRoute(req, name);
      }
      client.observe(req, res, () => (name ? { routeName: name } : null));
      // Each tool call or resource read in the request is decided on.
      for (const m of counted) {
        const route = routeOf(m);
        if (!route) {
          continue;
        }
        const decision = await decideOn(req, route);
        if (!answers(decision, opts.apply === true)) {
          continue;
        }
        const response = responseFor(decision.action, {
          ...(opts.wwwAuthenticate ? { wwwAuthenticate: opts.wwwAuthenticate } : {}),
          ...(opts.statusUrl ? { statusUrl: opts.statusUrl } : {}),
        });
        if (response && !(res as { headersSent?: boolean }).headersSent) {
          writeAction(res, response);
          if (decision.decisionId) {
            client.reportApplied(decision.decisionId, true);
          }
          return true;
        }
      }
    } catch {
      // Never in the way: the transport handles the request.
    }
    return false;
  };

  /** A request as the SDK reads one, from what the MCP layer passed the handler. */
  const requestOfExtra = (extra: unknown): RequestLike => {
    const info = (extra as HandlerExtra | undefined)?.requestInfo;
    return {
      method: 'POST',
      url: info?.url instanceof URL ? info.url.pathname : path,
      headers: { ...(info?.headers ?? {}) },
      socket: null,
    };
  };

  /** The MCP-layer step around a handler: decide, run, report. */
  const wrap =
    <A extends unknown[], R, F>(
      method: 'tools/call' | 'resources/read',
      name: string,
      handler: (...args: A) => R | Promise<R>,
      apply: boolean,
      refused: (decision: RouteDecision) => F
    ) =>
    async (...args: A): Promise<R | F> => {
      const like = requestOfExtra(args[args.length - 1]);
      setMcpMethod(like, method);
      client.nameRoute(like, name);
      let refusal: RouteDecision | null = null;
      try {
        const decision = await decideOn(like, name);
        if (answers(decision, apply)) {
          refusal = decision;
          if (decision.decisionId) {
            client.reportApplied(decision.decisionId, true);
          }
          client.captureRequest(like, { routeName: name });
        }
      } catch {
        // Never in the way: the handler runs.
      }
      if (refusal) {
        return refused(refusal);
      }
      try {
        return await handler(...args);
      } finally {
        // A request the decision service answered for is not queued again.
        client.captureRequest(like, { routeName: name });
      }
    };

  return {
    client,
    check,
    http:
      (opts = {}) =>
      async (req, res, next) => {
        let answered = false;
        try {
          answered = await check(req, res as ResponseLike & ResponseWriter, req.body, opts);
        } catch {
          answered = false;
        }
        if (!answered) {
          next();
        }
      },
    tool: (name, handler, opts = {}) =>
      wrap('tools/call', name, handler, opts.apply === true, (decision) => ({
        isError: true as const,
        content: [{ type: 'text' as const, text: refusalText(decision) }],
      })),
    resource: (name, handler, opts = {}) => {
      const wrapped = wrap('resources/read', name, handler, opts.apply === true, (decision) => {
        throw new Error(refusalText(decision));
      });
      return wrapped as (
        ...args: Parameters<typeof handler>
      ) => Promise<Awaited<ReturnType<typeof handler>>>;
    },
  };
}

export { AgentCrediaConfigError } from './config.js';
export type { CreateClientOptions } from './client.js';
export type { RouteDecision } from './decide.js';
