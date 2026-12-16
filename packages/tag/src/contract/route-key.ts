// Copied from AgentCredia's contract (packages/contract/src/route-key.ts) at release.
// Change it there, not here.

/**
 * A result's route key (plan 07 C6; D186, D188, S10): the one function the
 * ingest step and the decision service use to name the route an interaction
 * happened on, for the rollups, the by-route usage and what reads them.
 *
 * In order:
 *   1. the router's name, where the server SDK reported one (`routeName`,
 *      with its method: `POST /orders/:id`; on MCP the tool's or resource's
 *      name): basis `named`;
 *   2. a request the customer's router matched to no route (`noRoute`):
 *      `METHOD (no route)`, basis `no_route`;
 *   3. else the method and the path, with its ID-like segments grouped as
 *      `:id`: basis `grouped` when a segment was grouped, `path` otherwise.
 *
 * A segment is ID-like only when it is all digits, a UUID, or hex of 16
 * characters or more. Nothing else is guessed: a word is never grouped. A
 * grouped key is marked as grouped by us (its basis), so a screen never
 * presents it as the router's own name.
 *
 * The caps past that (`(other paths)` and `(other routes)`, D188) are
 * applied where the day's keys are known, in the ingest step; their keys
 * come from `summedRouteKey` here. Only a `named` key can be set to enforce;
 * every other basis can be filtered, previewed and observed (D188).
 *
 * The grouping rule has a version. A change to it applies from the start of
 * a UTC day: `routeGroupingVersionOn` gives the version of a day, so one
 * day's keys are all made by one rule. The cases are
 * `fixtures/route-keys.json`, run here, by the ingest step and by the
 * decision service.
 */

import { HTTP_METHODS } from './policy.js';
import type { HttpMethod } from './policy.js';

/** How a route key was made. */
export const ROUTE_BASES = [
  'named',
  'path',
  'grouped',
  'no_route',
  'other_paths',
  'other_routes',
] as const;
export type RouteBasis = (typeof ROUTE_BASES)[number];

/** The bases a route can be set to enforce on: the router's own name only (D188). */
export const ENFORCEABLE_ROUTE_BASES: readonly RouteBasis[] = ['named'];

/** The bases whose key counts toward a source's day of unnamed keys (D188). */
export const UNNAMED_ROUTE_BASES: readonly RouteBasis[] = ['path', 'grouped'];

/** What a grouped segment is shown as. */
export const ROUTE_ID_PLACEHOLDER = ':id';

/** The grouping rule's versions, each with the UTC day it applies from. */
export const ROUTE_GROUPING_VERSIONS: ReadonlyArray<{ version: number; from: string }> = [
  { version: 1, from: '1970-01-01' },
];

/** The version this module applies when none is named. */
export const ROUTE_GROUPING_VERSION = 1;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The grouping rule's version on a UTC day (`YYYY-MM-DD`, or any time on it). */
export function routeGroupingVersionOn(day: string): number {
  const d = DAY.test(day) ? day : new Date(day).toISOString().slice(0, 10);
  let out = ROUTE_GROUPING_VERSIONS[0]!.version;
  for (const v of ROUTE_GROUPING_VERSIONS) {
    if (v.from <= d) {
      out = v.version;
    }
  }
  return out;
}

const DIGITS = /^[0-9]+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LONG_HEX = /^[0-9a-f]{16,}$/i;

/** True when a path segment is an ID under the rule's version (D188). */
export function isIdLikeSegment(
  segment: string,
  version: number = ROUTE_GROUPING_VERSION
): boolean {
  if (version !== 1) {
    throw new RangeError(`unknown route grouping version ${version}`);
  }
  return DIGITS.test(segment) || UUID.test(segment) || LONG_HEX.test(segment);
}

/** A path with its ID-like segments shown as `:id`, and whether any was. */
export function groupPath(
  path: string,
  version: number = ROUTE_GROUPING_VERSION
): { path: string; grouped: boolean } {
  let grouped = false;
  const out = path
    .split('/')
    .map((s) => {
      if (s !== '' && isIdLikeSegment(s, version)) {
        grouped = true;
        return ROUTE_ID_PLACEHOLDER;
      }
      return s;
    })
    .join('/');
  return { path: out, grouped };
}

/** The key a summed basis is counted under, with the method where one is known. */
export function summedRouteKey(
  basis: 'no_route' | 'other_paths' | 'other_routes',
  method: HttpMethod | null
): string {
  if (basis === 'other_routes') {
    return '(other routes)';
  }
  const label = basis === 'no_route' ? '(no route)' : '(other paths)';
  return method ? `${method} ${label}` : label;
}

/** A request's method as a route key names it, or null when it is not one we know. */
export function routeMethodOf(method: unknown): HttpMethod | null {
  const upper = typeof method === 'string' ? method.toUpperCase() : null;
  return upper && (HTTP_METHODS as readonly string[]).includes(upper)
    ? (upper as HttpMethod)
    : null;
}

export interface RouteKeyInput {
  /** The event's kind: a tag's page view is a `GET`. */
  kind: string;
  /** The path as received, without its query. */
  path?: string | null;
  /** The request's method, from its facts. */
  method?: string | null;
  /** The router's name, as the server SDK reported it. */
  routeName?: string | null;
  /** The customer's router matched the request to no route. */
  noRoute?: boolean | null;
}

export interface RouteKey {
  key: string;
  basis: RouteBasis;
  /** The request's method, kept for a summed key the caps may give. */
  method: HttpMethod | null;
}

/** A result's route key before the caps, or null when the event names no route. */
export function routeKeyOf(
  input: RouteKeyInput,
  version: number = ROUTE_GROUPING_VERSION
): RouteKey | null {
  const method = input.kind === 'page_view' ? 'GET' : routeMethodOf(input.method);
  if (typeof input.routeName === 'string' && input.routeName !== '') {
    return { key: input.routeName, basis: 'named', method };
  }
  if (input.noRoute === true) {
    return { key: summedRouteKey('no_route', method), basis: 'no_route', method };
  }
  if (typeof input.path !== 'string' || input.path === '') {
    return null;
  }
  const g = groupPath(input.path, version);
  return {
    key: method ? `${method} ${g.path}` : g.path,
    basis: g.grouped ? 'grouped' : 'path',
    method,
  };
}
