// Copied from AgentCredia's contract (packages/contract/src/vocabulary.ts) at release.
// Change it there, not here.

/**
 * The small closed lists the contract names: the contract version, the scopes
 * of a secret key, the source types and the environments.
 */

/**
 * The version of the contract between a sender and the collector. The event
 * envelope carries it (D59), and SDK versions have a stated support period
 * against it.
 */
export const CONTRACT_VERSION = 1;

/**
 * What a secret key may do (D96): write events, request decisions, read data,
 * delete one visitor on the customer's request (plan 06 H2, D175), a scope
 * never given to a key by default, and pass the browser tag's sends on from
 * the customer's own site (plan 38 B1, D417; `forwarder.ts`), the one scope
 * of a proxy key.
 */
export const SCOPES = [
  'events:write',
  'decisions:request',
  'data:read',
  'visitors:delete',
  'tag:forward',
] as const;
export type Scope = (typeof SCOPES)[number];

/** True when a value is one of the scopes. */
export function isScope(value: unknown): value is Scope {
  return typeof value === 'string' && (SCOPES as readonly string[]).includes(value);
}

/** The places an app runs that can be added as a source today (S7, D149). */
export const SOURCE_TYPES = ['web', 'api', 'mcp'] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

/**
 * Source types shown as planned and not selectable (S7, D149; D22 says no
 * mobile at launch). The API refuses them.
 */
export const PLANNED_SOURCE_TYPES = ['android', 'ios'] as const;
export type PlannedSourceType = (typeof PLANNED_SOURCE_TYPES)[number];

/** True when a value is a source type that can be added today. */
export function isSourceType(value: unknown): value is SourceType {
  return typeof value === 'string' && (SOURCE_TYPES as readonly string[]).includes(value);
}

/**
 * The environments an allowed domain, the tag and the server SDK may name
 * (D139). There is no test mode: test traffic is shown under its environment.
 */
export const ENVIRONMENTS = ['production', 'staging', 'development'] as const;
export type Environment = (typeof ENVIRONMENTS)[number];

/** True when a value is one of the environments. */
export function isEnvironment(value: unknown): value is Environment {
  return typeof value === 'string' && (ENVIRONMENTS as readonly string[]).includes(value);
}
