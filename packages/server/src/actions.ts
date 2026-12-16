/**
 * Carrying out a decision's action (plan 07 E5; D65, D66, D132, D64). We
 * return the action; the customer's code applies it (the plan's first
 * rule). These helpers give that code the response each action calls for,
 * as a framework-neutral `{ status, headers, body }`, with writers for
 * Node's response and the standard `Response`.
 *
 *   - **allow:** nothing; the request goes on.
 *   - **adapt:** the customer serves another representation, with
 *     `adaptHeaders`: adapting on what the client asked for may be cached
 *     (`Vary: Accept`); adapting on our classification is marked `private`,
 *     or one visitor's version could be served to another (D65).
 *   - **challenge:** for an agent, a `403` with `Accept-Signature` asking it
 *     to sign its next request (the Web Bot Auth draft, section 5; RFC 9421
 *     section 5); on an API or MCP route whose own auth layer has a
 *     challenge, a `401` with that `WWW-Authenticate` (D65). For a person,
 *     the customer's own step-up, which no response here stands in for.
 *   - **rate_limit:** a `429` with `Retry-After`.
 *   - **review:** a `202` pointing to the customer's own status address,
 *     where its client waits while the effect is held (D66), and
 *     `Retry-After: 5`, the poll's floor.
 *   - **block:** a plain `403`, with no invitation to sign (D132).
 *   - **unavailable**, a fail-closed route's fallback (D64): a `503` with
 *     `Retry-After`.
 *
 * An action the SDK does not know gives no response: the request proceeds
 * as allow, and the app reports it not applied (D68).
 */

import type { DecisionAction } from './contract/decision.js';
import { RATE_LIMIT_RETRY_AFTER_DEFAULT_SECONDS, REVIEW_POLL_SECONDS, UNAVAILABLE_RETRY_AFTER_DEFAULT_SECONDS } from './contract/route-figures.js';
import { WEB_BOT_AUTH_TAG } from './contract/signature.js';

export interface ActionResponse {
  status: number;
  headers: Record<string, string>;
  body: string | null;
}

/** The label the challenge asks the agent to sign under. */
export const CHALLENGE_LABEL = 'sig1';

/** What `Accept-Signature` asks for: the authority and the Signature-Agent member, with a lifetime and our tag. */
export function acceptSignature(label = CHALLENGE_LABEL): string {
  return `${label}=("@authority" "signature-agent";key="${label}");created;expires;tag="${WEB_BOT_AUTH_TAG}"`;
}

const NO_STORE = { 'cache-control': 'no-store' };

export function challengeResponse(opts: { wwwAuthenticate?: string } = {}): ActionResponse {
  if (opts.wwwAuthenticate) {
    return {
      status: 401,
      headers: { 'www-authenticate': opts.wwwAuthenticate, ...NO_STORE },
      body: null,
    };
  }
  return {
    status: 403,
    headers: { 'accept-signature': acceptSignature(), ...NO_STORE },
    body: null,
  };
}

export function rateLimitResponse(retryAfterSeconds = 60): ActionResponse {
  return {
    status: 429,
    headers: { 'retry-after': String(Math.max(1, Math.ceil(retryAfterSeconds))), ...NO_STORE },
    body: null,
  };
}

/** The poll's floor (D66): an app asks for a review's answer no more often than this (a contract value, C8). */
export { REVIEW_POLL_SECONDS };

export function reviewResponse(opts: { statusUrl?: string } = {}): ActionResponse {
  return {
    status: 202,
    headers: {
      ...(opts.statusUrl ? { location: opts.statusUrl } : {}),
      'retry-after': String(REVIEW_POLL_SECONDS),
      'content-type': 'application/json',
      ...NO_STORE,
    },
    body: JSON.stringify({
      status: 'pending',
      ...(opts.statusUrl ? { statusUrl: opts.statusUrl } : {}),
    }),
  };
}

export function blockResponse(): ActionResponse {
  return { status: 403, headers: { ...NO_STORE }, body: null };
}

export function unavailableResponse(retryAfterSeconds = 30): ActionResponse {
  return {
    status: 503,
    headers: { 'retry-after': String(Math.max(1, Math.ceil(retryAfterSeconds))), ...NO_STORE },
    body: null,
  };
}

/**
 * The headers for an adapted response (D65): `request` when the variant
 * follows what the client asked for (such as `Accept: text/markdown`),
 * which a cache may keep by `Accept`; `classification` when it follows our
 * result, which no shared cache may keep.
 */
export function adaptHeaders(basis: 'request' | 'classification'): Record<string, string> {
  return basis === 'classification'
    ? { 'cache-control': 'private', vary: 'Accept' }
    : { vary: 'Accept' };
}

/**
 * The response an action calls for, or null when the request goes on
 * (allow, adapt, or an action this SDK does not know). Never throws.
 */
export function responseFor(
  action: Pick<DecisionAction, 'action' | 'retryAfterSeconds'>,
  ctx: { wwwAuthenticate?: string; statusUrl?: string; retryAfterSeconds?: number } = {}
): ActionResponse | null {
  switch (action.action) {
    case 'challenge':
      return challengeResponse(ctx.wwwAuthenticate ? { wwwAuthenticate: ctx.wwwAuthenticate } : {});
    case 'rate_limit':
      return rateLimitResponse(
        ctx.retryAfterSeconds ?? action.retryAfterSeconds ?? RATE_LIMIT_RETRY_AFTER_DEFAULT_SECONDS
      );
    case 'review':
      return reviewResponse(ctx.statusUrl ? { statusUrl: ctx.statusUrl } : {});
    case 'block':
      return blockResponse();
    case 'unavailable':
      return unavailableResponse(
        action.retryAfterSeconds ?? UNAVAILABLE_RETRY_AFTER_DEFAULT_SECONDS
      );
    default:
      return null;
  }
}

/** What Node's `ServerResponse` offers. */
export interface ResponseWriter {
  statusCode: number;
  setHeader(name: string, value: string): unknown;
  end(body?: string): unknown;
}

/** Writes an action's response to Node's response. */
export function writeAction(res: ResponseWriter, r: ActionResponse): void {
  res.statusCode = r.status;
  for (const [name, value] of Object.entries(r.headers)) {
    res.setHeader(name, value);
  }
  res.end(r.body ?? undefined);
}

/** An action's response as a standard `Response` (Next.js, Workers, Vercel). */
export function toFetchResponse(r: ActionResponse): Response {
  return new Response(r.body, { status: r.status, headers: r.headers });
}
