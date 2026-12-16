// Copied from AgentCredia's contract (packages/contract/src/interaction.ts) at release.
// Change it there, not here.

/**
 * What one interaction is (plan 06 D1; D114, D126, D127, D138).
 *
 * The interaction pool (D114) counts:
 *
 *   - a page view, once: the tag's `page_view` (its later sends of the same
 *     page view are `evidence`, D126); a page view seen by both the tag and
 *     the server SDK counts once, the second half of the pair not again
 *     (D127);
 *   - an API request: a server's `request`;
 *   - an MCP tool call or resource read (D138): a server's `request` whose
 *     MCP method (`facts.mcp.method`) is one of `MCP_COUNTED_METHODS`.
 *
 * Not counted: `evidence` (a later send of a page view, and the evidence of
 * a result request the decision service queues, D124), MCP protocol
 * housekeeping (setup, listing, pings, notifications: any other method),
 * and a speculative fetch (D219; `speculative.ts`): a server's request that
 * carried a prefetch mark, in a session where the tag also reported a page
 * view. The mark is the client's to set, so outside such a session it is an
 * API request as any other. It is stored as evidence in its session and is
 * no row of the feed.
 *
 * A server's request carries `facts.mcp` only where the customer's MCP
 * server reports it (the MCP adapter of D55); without it a request is an API
 * request.
 */

import type { ActorEvent, EventKind } from './envelope.js';
import type { Sender } from './forward.js';
import { speculativeOf } from './speculative.js';

/** The facts key an MCP request's protocol method travels under (D138). */
export const MCP_FACTS_KEY = 'mcp';

/** What an MCP server's adapter reports about a request: its JSON-RPC method. */
export interface McpFacts {
  method: string;
}

/** The longest MCP method read. */
export const MCP_METHOD_MAX_LENGTH = 64;

/** The MCP methods that are an interaction (D138): a tool call, a resource read. */
export const MCP_COUNTED_METHODS = ['tools/call', 'resources/read'] as const;

/** The kinds of event that can be an interaction. */
export const INTERACTION_KINDS: readonly EventKind[] = ['page_view', 'request'];

/**
 * What an event is, for the pool: the values `interactionKindOf` gives, and
 * the values `actor_results.interaction_kind` stores (D249, plan 16 S1).
 * `none` is the tag's evidence and the evidence a result request queued.
 */
export const STORED_INTERACTION_KINDS = [
  'page_view',
  'api_request',
  'mcp_call',
  'mcp_housekeeping',
  'speculative_fetch',
  'none',
] as const;

/** What an event is, for the pool. */
export type InteractionKind = (typeof STORED_INTERACTION_KINDS)[number];

/**
 * The kinds the pool counts, listed and counted alike (D249): a page view,
 * an API request, an MCP call. The one list of them; SQL that filters on
 * the stored column is written from it.
 */
export const COUNTED_INTERACTION_KINDS = [
  'page_view',
  'api_request',
  'mcp_call',
] as const satisfies readonly InteractionKind[];

/** True for a value `actor_results.interaction_kind` may hold. */
export function isInteractionKind(value: unknown): value is InteractionKind {
  return (
    typeof value === 'string' && (STORED_INTERACTION_KINDS as readonly string[]).includes(value)
  );
}

/** What we know of an event's session when its kind is read. */
export interface InteractionSession {
  /** True when the tag reported a page view in the event's session (D219's guard). */
  tagPageView: boolean;
}

/** The MCP method an event reports, or null. */
export function mcpMethodOf(event: Pick<ActorEvent, 'facts'>): string | null {
  const mcp = (event.facts as Record<string, unknown> | undefined)?.[MCP_FACTS_KEY];
  const method =
    typeof mcp === 'object' && mcp !== null && !Array.isArray(mcp)
      ? (mcp as Record<string, unknown>).method
      : undefined;
  return typeof method === 'string' && method.length > 0 && method.length <= MCP_METHOD_MAX_LENGTH
    ? method
    : null;
}

/**
 * What an event is for the pool, before pairing: a page view from the tag, a
 * server's API request or MCP call, MCP housekeeping, a speculative fetch,
 * or nothing countable. A marked request is a speculative fetch only with
 * its session given and the tag's page view in it; without, an API request.
 */
export function interactionKindOf(
  event: Pick<ActorEvent, 'kind' | 'facts'>,
  sender: Sender,
  session?: InteractionSession | null
): InteractionKind {
  if (event.kind === 'page_view') {
    return sender === 'tag' ? 'page_view' : 'none';
  }
  if (event.kind === 'request' && sender === 'server') {
    const method = mcpMethodOf(event);
    if (method === null) {
      return session?.tagPageView === true && speculativeOf(event) !== null
        ? 'speculative_fetch'
        : 'api_request';
    }
    return (MCP_COUNTED_METHODS as readonly string[]).includes(method)
      ? 'mcp_call'
      : 'mcp_housekeeping';
  }
  return 'none';
}

/** True for the kinds the pool counts. */
export function isCountedInteraction(kind: InteractionKind): boolean {
  return (COUNTED_INTERACTION_KINDS as readonly string[]).includes(kind);
}

/**
 * True for a stored result that is an interaction's row (D249): its kind is
 * counted. A result stored before the kind was (a null kind, plan 16 S3) is
 * listed as it was until it is filled, so nothing disappears before then.
 */
export function isListedInteractionKind(kind: InteractionKind | null): boolean {
  return kind === null || isCountedInteraction(kind);
}
