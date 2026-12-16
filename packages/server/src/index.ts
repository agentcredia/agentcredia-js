/**
 * `@agentcredia/server` (plan 04 G; D58, S9): Proof of Actor's server SDK
 * for Node. It sends a server's raw request facts to the collector in the
 * background and makes no trust decision and no classification (D10, D36).
 */

export { AgentCrediaConfigError, type AgentCrediaOptions } from './config.js';
export {
  AgentCrediaRequestError,
  createClient,
  type VisitorToDelete,
  type AgentCrediaClient,
  type CaptureInput,
  type ClientTuning,
  type CreateClientOptions,
  type ResponseLike,
  type RouteReader,
  type RouteSeen,
  type Stats,
} from './client.js';
export {
  callerCodeOf,
  type RequestLike,
  type RequestOptions,
  type RouteChoice,
} from './request.js';
export { customerCodeOf, type CustomerIds } from './identifiers.js';
export {
  type Enforcement,
  type HeldMatch,
  type PolicyMode,
  type RouteInput,
} from './policy-copy.js';
export { type SignatureReading, type VerifiedSignature } from './signatures.js';
export {
  acceptSignature,
  adaptHeaders,
  blockResponse,
  challengeResponse,
  rateLimitResponse,
  responseFor,
  reviewResponse,
  toFetchResponse,
  unavailableResponse,
  writeAction,
  type ActionResponse,
  type ResponseWriter,
} from './actions.js';
export {
  guardedStore,
  memoryStore,
  platformStore,
  rateLimit,
  redisStore,
  runtimeCacheStore,
  type HeldEntry,
  type HeldStore,
  type Hit,
  type KvLike,
  type RedisCommand,
  type RuntimeCacheLike,
} from './store.js';
export {
  decisionActionOf,
  fallbackActionOf,
  routeTimeoutMs,
  type DecidedBy,
  type DecisionFailure,
  type RouteDecision,
} from './decide.js';
export { withAgentCredia, type WrappedHandler } from './node.js';
export { SDK_NAME, SDK_VERSION } from './version.js';
