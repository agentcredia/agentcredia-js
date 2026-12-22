/**
 * The SDK's client (plan 04 G1; D58, D59, D139, D156).
 *
 * `capture` never waits and never throws: it serializes the event, queues
 * it and returns, so the customer's request is never delayed, whatever the
 * collector is doing. Batches go out in the background: every 5 seconds, as
 * soon as 100 events are queued, or as soon as the queued events would pass
 * the collector's batch bytes; one send at a time. What could not be queued
 * or sent is dropped and counted (`stats()`), never retried forever.
 */

import { createHash } from 'node:crypto';

import { EVENTS_PATH, PUBLIC_KEY_FIELD } from './contract/answer.js';
import { CHALLENGE_OUTCOMES, type ChallengeOutcome } from './contract/decision-report.js';
import { DECISION_ID_PATTERN } from './contract/decision.js';
import { DEFAULT_ENVELOPE_LIMITS, ENVELOPE_VERSION, type ActorEvent, type Facts } from './contract/envelope.js';
import { HELD_DECISION_FACTS_KEY, type HeldDecisionFacts } from './contract/held-decision.js';
import { SENDER_ID_PATTERN } from './contract/identifiers.js';
import { MCP_FACTS_KEY, MCP_METHOD_MAX_LENGTH } from './contract/interaction.js';
import type { EdgePlatform, NetworkFacts } from './contract/network.js';
import { NO_DECISION_FACTS_KEY, type NoDecisionFacts } from './contract/no-decision.js';
import { POLICY_COPY_STORED_MAX_AGE_SECONDS, POLICY_COPY_STORED_RECONFIRM_SECONDS, readPolicyCopy, type PolicyCopy } from './contract/policy-copy.js';
import { matchResultOfToken, borrowedOfToken, type BorrowedMatch, type MatchResult } from './contract/policy-match.js';
import type { PolicyDecision } from './contract/policy-order.js';
import { isRetryableRejection } from './contract/result.js';
import { readReviewStatus, type ReviewStatus } from './contract/review.js';
import { REVIEW_POLL_SECONDS } from './contract/route-figures.js';
import { senderCountsReport, SENDER_COUNT_MAX, SENDER_COUNTS_FIELD, SENDER_DROP_REASONS, HELD_AGENTS_TRACKED, HELD_USER_AGENT_MAX, type SenderCounts, type SenderDropReason } from './contract/sender-counts.js';
import { CUSTOMER_FACTS_KEY, IDENTIFIER_SECRET_MIN_LENGTH, SESSION_IDLE_MINUTES } from './contract/session.js';
import { DECLARATION_FACTS_KEY, DECLARATION_FEATURE_PATTERN } from './contract/tag.js';
import { stripControlCharacters } from './contract/text.js';
import { RESULT_TOKEN_LIFETIME_SECONDS } from './contract/token.js';
import type { VisitorDeletion } from './contract/visitor-deletion.js';

import { AgentCrediaConfigError, resolveConfig, type AgentCrediaOptions } from './config.js';
import { EventQueue, utf8Bytes } from './queue.js';
import { createRequestReader, type RequestLike, type RequestOptions } from './request.js';
import { customerCodeOf, customerFactsOf, type CustomerIds } from './identifiers.js';
import {
  createPolicyCopyKeeper,
  type Enforcement,
  type HeldMatch,
  type PolicyMode,
  type RouteInput,
} from './policy-copy.js';
import { decideRequest, type RouteDecision } from './decide.js';
import { createDecisionReporter } from './reports.js';
import { readSignatures, type SignatureReading } from './signatures.js';
import { guardedStore, memoryStore, type HeldStore } from './store.js';
import { createTagCookieReader } from './tag-cookies.js';
import { createTagForwarder, type TagForwarder } from './forward.js';
import {
  BatchSender,
  CircuitBreaker,
  retryDelayMs,
  type BreakerPolicy,
  type RetryPolicy,
  type SenderDeps,
  withUserAgent,
} from './sender.js';
import { sourceCodeOf } from './token.js';
import { SDK_NAME, SDK_VERSION } from './version.js';

/** What the customer's code hands the SDK for one event. */
export interface CaptureInput {
  /** `request` (the default) for a request the server handled, `evidence` for anything else. */
  kind?: 'request' | 'evidence';
  /** The path, required for a request. */
  route?: string;
  /**
   * The route's name as your router knows it, with its method
   * (`POST /orders/:id`; on MCP the tool's or resource's name), on a request
   * (plan 07 C6; D186). Policies and route settings name routes this way.
   */
  routeName?: string;
  /** Your router matched the request to no route (a 404 it gave no name; D188). */
  noRoute?: boolean;
  facts?: Facts;
  /** The tag's session ID, when the request carries it (D123). */
  sessionId?: string;
  pageViewId?: string;
}

export interface Stats {
  /** Events waiting to be sent. */
  queued: number;
  /** Events the collector accepted. */
  sent: number;
  /** Events the collector read and did not accept, each with a reason in its answer. */
  rejected: number;
  /**
   * Events the collector answered `excluded`: left untracked by your
   * company's own settings, or a prefetch (plan 26; D362). Not an error
   * and never retried.
   */
  excluded: number;
  dropped: {
    /** The queue was full. */
    queueFull: number;
    /** One event that alone does not fit in a batch. */
    tooLarge: number;
    /** Not an event the collector could take (a request with no route). */
    invalid: number;
    /** Not sent after every try, or sent while the breaker was open at close. */
    sendFailed: number;
    /** Refused as a whole (400, 413), or held when the key stopped working (401, 403). */
    refused: number;
    /** Held or captured while the company's plan was paused (D74). */
    paused: number;
  };
  /** True once the collector said the keys do not work; nothing more is sent. */
  stopped: boolean;
  /** True while the company's plan is paused (D74); the SDK asks again after a while. */
  paused: boolean;
  /**
   * Decisions the SDK could not make for an error of its own, before the
   * route's settings were read: each request went on, on a fail-closed route
   * too, and `onProblem` was told (`decision_error`; plan 07 I3, D196 d).
   * Also reported to us with the SDK's other counts (`decisionErrors`, D198).
   */
  decisionErrors: number;
}

export interface ClientTuning {
  /** Events the queue holds (default 1,000). */
  maxQueued?: number;
  /** Events per batch (default and most 100). */
  maxEvents?: number;
  /** Bytes per batch (default and most the contract's 200 KiB). */
  maxBatchBytes?: number;
  /** The flush every so often (default 5,000 ms, D58). */
  flushIntervalMs?: number;
  /** How long one send may take (default 10,000 ms). */
  timeoutMs?: number;
  retry?: Partial<RetryPolicy>;
  breaker?: Partial<BreakerPolicy>;
  /** How long a paused plan holds sending before the SDK asks again (default 15 minutes, D74). */
  pauseRecheckMs?: number;
  /** The longest the SDK's own counts wait for a batch to carry them (default 60,000 ms, G4). */
  countsIntervalMs?: number;
}

export interface CreateClientOptions extends AgentCrediaOptions, ClientTuning, RequestOptions {
  /**
   * The secret your account and session IDs are turned into one-way codes
   * with before anything is sent (plan 05 G4; D137): at least 32
   * characters, kept the same over time, or a visitor is counted again.
   * Without it, `identify` sends only the request ID.
   */
  identifierSecret?: string;
  /**
   * Keep the app's policy copy (plan 07 E1; D61): poll it in the background
   * and keep the last good one, so a route's policy is matched here with no
   * call in its way. Until the first copy arrives every route is observed
   * and proceeds. Needs a secret key with `decisions:request`. Off unless set.
   */
  policies?: boolean;
  /**
   * Where held results and rate-limit counters are kept (plan 07 E6; D67,
   * D136): `memoryStore()` by default; on serverless and edge runtimes,
   * `platformStore(kv)` or `redisStore(send)`. A store that cannot be reached
   * holds nothing and allows the request.
   */
  store?: HeldStore;
  /** Told of a stop or the breaker opening; never given a key, an event or a body. */
  onProblem?: (problem: {
    code:
      | 'stopped'
      | 'breaker_open'
      | 'paused'
      | 'policies_refused'
      | 'policy_copy_not_stored'
      | 'decision_error';
    status?: number | null;
  }) => void;
  /**
   * Serve the browser tag's same-origin path at this base path on your site,
   * such as `'/_ac'` (plan 05 E2; D57, D163): the tag is then given
   * `data-collector` and `data-actor` set to it, and the SDK passes its two
   * POSTs on to AgentCredia with your secret key. Off unless set.
   */
  tagPath?: string;
  /** For tests. */
  deps?: Partial<SenderDeps>;
}

/** What `observe` needs of a response: Node's `ServerResponse` has it. */
export interface ResponseLike {
  once(event: 'finish' | 'close', listener: () => void): unknown;
  /** The status sent, read once the response has ended. */
  statusCode?: number;
}

/** What a framework's router says of a request once its response has ended (plan 07 C6). */
export interface RouteSeen {
  routeName?: string | null;
  noRoute?: boolean;
}

/** Reads a request's route from its framework once the response has ended. */
export type RouteReader = (request: RequestLike, response: ResponseLike) => RouteSeen | null;

export interface AgentCrediaClient {
  /** Queues one event. Never waits and never throws. */
  capture(event: CaptureInput): void;
  /**
   * Reads a request (plan 04 G2): when its route is one chosen, queues its
   * facts. Never waits and never throws.
   */
  captureRequest(request: RequestLike, seen?: RouteSeen | null): void;
  /**
   * Names the route a request is on, as your router knows it, with its
   * method (`POST /orders/:id`; plan 07 C6; D186). Express reports it on its
   * own; where your framework cannot give the name (Next.js, plain Node),
   * pass it here before the response ends. Names are matched by equality
   * only: a policy or a route setting on "POST /orders/:id" applies to the
   * requests named so. Never waits and never throws.
   */
  nameRoute(request: RequestLike, name: string): void;
  /**
   * Reads a request once its response has been sent (plan 04 G3): call it
   * when the request arrives; the capture waits for the response's `finish`
   * (or `close`, if the client went away), so it never runs before the
   * customer's answer. Never waits and never throws.
   */
  observe(request: RequestLike, response: ResponseLike, routeOf?: RouteReader): void;
  /** Sends what is queued now; resolves when the queue is empty or nothing more can be sent. */
  flush(): Promise<void>;
  /** Stops the timer and sends what is queued, within `timeoutMs` (default 5,000 ms). */
  close(timeoutMs?: number): Promise<Stats>;
  stats(): Stats;
  /**
   * The tag's same-origin path (plan 05 E2), when `tagPath` is set: which of
   * its two paths a request is, and the pass-on. Null when not set.
   */
  readonly tagPaths: TagForwarder | null;
  /** A request's raw network facts, as the SDK sends them (D10, D58). */
  network(request: RequestLike): NetworkFacts;
  /**
   * Your own identifiers for a request (plan 05 G4): your account ID, your
   * session ID (each sent only as a one-way code made with
   * `identifierSecret`) and your request ID. Call it any time before the
   * response ends. Never waits and never throws.
   */
  identify(request: RequestLike, ids: CustomerIds): void;
  /**
   * Your own AI feature acted on this request (D42; plan 05 H3): recorded as
   * declared by your app, and shown on the interaction's record. It changes
   * no class. `feature` names it (1 to 64 letters, digits, spaces and
   * `._-`); a call with any other name is ignored. Never waits or throws.
   */
  declare(request: RequestLike, declaration?: { feature?: string }): void;
  /**
   * Asks us to delete one of your visitors (plan 06 H2; D175), named by your
   * account ID or your own session ID, each turned into its one-way code with
   * `identifierSecret` here (the ID never leaves your server), or by the
   * tag's session ID. Needs a secret key with the `visitors:delete` scope.
   * Answers at once with the request, queued; read its state with
   * `visitorDeletion`. Its counted row stays, so your month's count does not
   * go down; a deleted visitor who returns is counted again. A code made with
   * an earlier `identifierSecret` needs that secret to be named.
   */
  deleteVisitor(who: VisitorToDelete): Promise<VisitorDeletion>;
  /** A visitor deletion's state: queued, running, done (with what was found) or failed. */
  visitorDeletion(id: string): Promise<VisitorDeletion>;
  /**
   * Where the SDK stands on your policies (plan 07 E1): `observe` until the
   * first copy arrives (and always without `policies: true`), `apply` with
   * one, `apply_none` while your plan is paused (D129). Never waits.
   */
  policyMode(): PolicyMode;
  /**
   * Whether a route, as your router names it (`POST /api/orders`, or an MCP
   * tool's name), enforces now, and why not when it does not. Reads memory
   * only: never waits and never throws. Until a copy arrives, no route does.
   */
  enforcement(route: string): Enforcement;
  /**
   * The result this request carries that the SDK can hold (plan 07 E2; D62):
   * a valid token from the browser tag's cookie for this source and this
   * visit, as the policy match reads it. Null when there is none. Never
   * waits, never throws, never calls us.
   */
  heldResult(request: RequestLike): MatchResult | null;
  /**
   * Every policy of the copy matched on a held result, each with its own
   * answer (plan 07 E2; D61). Memory only: no network call, never waits,
   * never throws. Null with no copy to apply.
   */
  matchPolicies(route: RouteInput, result: MatchResult): HeldMatch[] | null;
  /**
   * The one decision over the copy's policies in your app's order (plan 07
   * C7; D185): the first enforcing policy whose match is a rule or its
   * `onUnassigned` decides, else allow with no policy; each previewing policy's
   * match is kept as what it would have done. The same function and fixtures
   * as `/v1/decision` and preview. Memory only; null with no copy to apply.
   */
  policyDecision(
    route: RouteInput,
    result: MatchResult,
    /** The class the session lent an Unassigned result (D317): read by a policy that asks for it. */
    borrowed?: BorrowedMatch | null
  ): PolicyDecision | null;
  /**
   * The decision for this request on its route, before your handler runs
   * (plan 07 E4; D64, D185, D186): on a route that does not enforce, allow
   * at once with nothing asked; with a result held for this visitor, from
   * memory; else from `/v1/decision`, within the route's own time (never
   * above 2,000 ms), and with no answer in time the route's failure
   * setting: proceed, or its named fallback. Name the route as your router
   * knows it (`POST /orders/:id`), or pass nothing to use `nameRoute`'s.
   * You apply the action (`responseFor` in the actions helpers). Never
   * throws; a request decided by `/v1/decision` is not queued again.
   */
  decide(request: RequestLike, route?: string | RouteInput): Promise<RouteDecision>;
  /**
   * A review's status, by the `reviewId` a review decision named (plan 07
   * F1; D66, D128): `waiting`, then `approved` or `refused` by a person, or
   * `expired` with the outcome its policy named. Its `outcome` is what your
   * app does with the effect it held: `proceed` or `refuse`. Asked no more
   * often than every 5 seconds for one review: a sooner call answers what
   * was read last. Null for a review your app does not have, or when it
   * cannot be read now (ask again later). Never throws.
   */
  reviewStatus(reviewId: string): Promise<ReviewStatus | null>;
  /**
   * The request's Web Bot Auth signatures, verified here with the key
   * material the policy copy carries (plan 07 E3; D63): the key directory and
   * key of each that verified. The SDK never fetches a key directory; with no
   * copy, nothing verifies. No class is decided here. Memory only: no
   * network call, never waits, never throws.
   */
  signatures(request: RequestLike): SignatureReading;
  /**
   * Reports whether your app applied a decision's action (plan 07 E5; D68),
   * by the decision's ID: sent in the background, so returned, applied and
   * unreported are kept apart. Never waits and never throws.
   */
  reportApplied(decisionId: string, applied: boolean): void;
  /**
   * The store held results and counters are kept in (plan 07 E6), held to a
   * time limit: a store that fails or does not answer holds nothing and
   * counts every request as the first. Never throws.
   */
  readonly store: HeldStore;
  /**
   * The key this visitor's state is held under (plan 07 E7; D123, D125): the
   * tag's session cookie; else, for a browser with none, your own session
   * ID, else your account ID, each given by `identify` and kept only as a
   * one-way code; else the monthly code a decision answer named
   * (`monthlyCode`). Null when there is none.
   */
  sessionKey(request: RequestLike, monthlyCode?: string | null): string | null;
  /** Holds a result for this visitor (D62, D125): for its life, 300 seconds by default. Never throws. */
  holdResult(
    request: RequestLike,
    result: MatchResult,
    ttlSeconds?: number,
    /** The class the session lent it, from the decision answer (D317); held beside it. */
    borrowed?: BorrowedMatch | null
  ): Promise<void>;
  /**
   * The result held for this request, as the policy match reads it: the
   * tag's token for this visit, else one held for this visitor; with
   * `challengePassed` when a step-up passed in this session (D135). Null when
   * nothing is held. Reads the store only; never calls us; never throws.
   */
  resultFor(request: RequestLike): Promise<MatchResult | null>;
  /**
   * The class this visitor's session lent the held result (plan 20 C3;
   * D317): the tag's token's, when the token is the result held, else the
   * one held beside a decision answer's result. A policy that reads a
   * borrowed class reads it; null when none was lent. Never throws.
   */
  borrowedFor(request: RequestLike): Promise<BorrowedMatch | null>;
  /**
   * Reports the outcome of the step-up your code ran after a challenge
   * (plan 07 E7; D135): passed, failed or abandoned. A pass holds for this
   * session (D123: 30 idle minutes) and no longer: policies then see
   * `challenge_passed`, and the class and basis do not change (D15). With
   * the decision's ID, the outcome is written to its record. Never throws.
   */
  reportChallenge(
    request: RequestLike,
    outcome: ChallengeOutcome,
    decisionId?: string
  ): Promise<void>;
}

/** Who to delete: one of your own identifiers, or the tag's session ID. */
export type VisitorToDelete =
  | { accountId: string }
  | { sessionId: string }
  | { tagSessionId: string };

/** A deletion the API refused or could not take: its status and error code, never a key or an ID. */
export class AgentCrediaRequestError extends Error {
  override name = 'AgentCrediaRequestError';
  constructor(
    readonly status: number,
    readonly code: string | null
  ) {
    super(`AgentCredia answered ${status}${code ? ` (${code})` : ''}`);
  }
}

const SENT_AT_SHAPE = '2000-01-01T00:00:00.000Z';

/**
 * The route fields an event carries (plan 07 C6; D186, D188): a request's
 * name, cleaned as the contract reads it and left off when it is too long or
 * empty, or that no route matched. Never on anything but a request.
 */
function routeFieldsOf(
  kind: 'request' | 'evidence',
  input: CaptureInput
): Pick<ActorEvent, 'routeName' | 'noRoute'> {
  if (kind !== 'request') {
    return {};
  }
  if (typeof input.routeName === 'string') {
    const name = stripControlCharacters(input.routeName).trim();
    if (name !== '' && input.routeName.length <= DEFAULT_ENVELOPE_LIMITS.maxRouteLength) {
      return { routeName: name };
    }
  }
  return input.noRoute === true ? { noRoute: true } : {};
}

const unrefTimer = (t: ReturnType<typeof setTimeout>) => {
  (t as { unref?: () => void }).unref?.();
  return t;
};

/** Starts the SDK. Throws `AgentCrediaConfigError` when a key is missing or malformed. */
/**
 * What a platform wrapper sets for its client, never the customer's
 * options: the edge platform it runs on (`/vercel`, `/cloudflare`; D10).
 */
export interface ClientPlatform {
  platform?: EdgePlatform;
  /**
   * The SDK's counts ride every send (plan 35 I1; D412, clarified building
   * I1): set by the serverless wrappers, whose client is never closed and
   * whose isolate may end within the minute. An edge platform implies it.
   */
  countsOnEverySend?: boolean;
}

/**
 * What a platform wrapper runs inside the request's `waitUntil` after each
 * request (plan 07 G3; D58): the queued events and decision reports sent,
 * and the policy copy and the token's key set read when they are due. On
 * Cloudflare Workers, and on Vercel, work left running after the response
 * may never finish and a timer may never fire, so everything the SDK does
 * in the background is done here, within a live request. Not part of the
 * package's API.
 */
const settlers = new WeakMap<AgentCrediaClient, () => Promise<void>>();

/**
 * The MCP method a request carries, set by the `/mcp` wrapper (plan 07 G1;
 * D138): sent as `facts.mcp.method`, so a tool call or a resource read is
 * counted and the protocol's housekeeping is observed and not counted. Not
 * part of the package's API.
 */
const mcpMethods = new WeakMap<object, string>();

/** Names the MCP method of a request. Never throws. */
export function setMcpMethod(request: RequestLike, method: string): void {
  try {
    if (
      request &&
      typeof request === 'object' &&
      typeof method === 'string' &&
      method.length > 0 &&
      method.length <= MCP_METHOD_MAX_LENGTH
    ) {
      mcpMethods.set(request, method);
    }
  } catch {
    // Never in the way of the customer's request.
  }
}

/** Runs a client's background work within the current request. Never throws. */
export function settle(client: AgentCrediaClient): Promise<void> {
  try {
    return settlers.get(client)?.() ?? Promise.resolve();
  } catch {
    return Promise.resolve();
  }
}

export function createClient(
  options: CreateClientOptions = {},
  inner: ClientPlatform = {}
): AgentCrediaClient {
  const config = resolveConfig(options, EVENTS_PATH);
  const sdk = `${SDK_NAME}/${SDK_VERSION}`;
  // Every call the SDK makes names it, whichever fetch it was given.
  const namedFetch = withUserAgent(options.deps?.fetch ?? ((...a) => fetch(...a)), sdk);
  const reader = createRequestReader(options, inner.platform);
  const tagPaths =
    options.tagPath === undefined
      ? null
      : createTagForwarder({
          basePath: options.tagPath,
          secretKey: config.secretKey,
          eventsUrl: config.eventsUrl,
          resultUrl: config.resultUrl,
          tagFilesOrigin: config.tagFilesOrigin,
          fetch: namedFetch,
        });
  const limits = DEFAULT_ENVELOPE_LIMITS;
  const maxEvents = Math.min(options.maxEvents ?? limits.maxEvents, limits.maxEvents);
  const maxBatchBytes = Math.min(
    options.maxBatchBytes ?? limits.maxBatchBytes,
    limits.maxBatchBytes
  );
  const deps: SenderDeps = {
    fetch: namedFetch,
    sleep:
      options.deps?.sleep ??
      ((ms) => new Promise((resolve) => unrefTimer(setTimeout(resolve, ms)))),
    random: options.deps?.random ?? Math.random,
    now: options.deps?.now ?? Date.now,
  };

  // The tag's cookies (plan 05 G1): the session ID on the event, the token
  // verified offline with the keys read in the background.
  const tagCookies = createTagCookieReader({
    sourceKey: config.sourceKey,
    tokenKeysUrl: config.tokenKeysUrl,
    fetch: deps.fetch,
    now: deps.now,
  });

  // Held results and counters (plan 07 E6): never in the way, never throwing.
  let copyRefusalSaid = false;
  const copyRefused = () => {
    // Said once (D192): a copy the store will not take is skipped.
    if (copyRefusalSaid) {
      return;
    }
    copyRefusalSaid = true;
    try {
      options.onProblem?.({ code: 'policy_copy_not_stored' });
    } catch {
      // The customer's callback never stops the SDK.
    }
  };
  const store = guardedStore(options.store ?? memoryStore({ now: deps.now }), {
    now: deps.now,
    onCopyRefused: copyRefused,
  });

  // The policy copy kept in the customer's own store too (plan 07 G6; D192),
  // under the code of this source's key, so a fresh instance can enforce
  // from its first request. Memory keeps none. The token's keys are never
  // stored: a key we stopped publishing must stop verifying.
  const copyKey = sourceCodeOf(config.sourceKey);
  let collectorOff = false;
  let copyWrite: Promise<void> | null = null;
  // What this instance last read or wrote of the stored record (G6,
  // reopened; D193): the copy is written when its version changes, and its
  // confirmation only once the stored one is older than the reconfirm share
  // of the age limit, read first so that many instances do not each write.
  type StoredSeen = { version: string; confirmedAt: number; collectorOff: boolean };
  let storedKnown: StoredSeen | null = null;
  const storedSeenOf = (text: string | null): StoredSeen | null => {
    if (text === null) {
      return null;
    }
    try {
      const r = JSON.parse(text) as Record<string, unknown>;
      const version = (r.copy as { version?: unknown } | null)?.version;
      return r.source === copyKey &&
        typeof r.confirmedAt === 'number' &&
        typeof version === 'string'
        ? { version, confirmedAt: r.confirmedAt, collectorOff: r.collectorOff === true }
        : null;
    } catch {
      return null;
    }
  };
  const stillFresh = (seen: StoredSeen | null, held: PolicyCopy): boolean =>
    seen !== null &&
    seen.version === held.version &&
    seen.collectorOff === collectorOff &&
    deps.now() - seen.confirmedAt < POLICY_COPY_STORED_RECONFIRM_SECONDS * 1000;
  const writeCopy = async (held: PolicyCopy): Promise<void> => {
    if (!store.putCopy) {
      return;
    }
    // Public keys only (the worker refuses a directory with private material).
    if (held.keySets.some((set) => set.keys.some((k) => 'd' in k || 'p' in k || 'q' in k))) {
      return;
    }
    // Known to be stored, and confirmed lately: no read, no write.
    if (stillFresh(storedKnown, held)) {
      return;
    }
    // Another instance may have written it: read first.
    if (store.getCopy) {
      const seen = storedSeenOf(await store.getCopy(copyKey));
      if (seen) {
        storedKnown = seen;
      }
      if (stillFresh(seen, held)) {
        return;
      }
    }
    const confirmedAt = deps.now();
    const record = JSON.stringify({ source: copyKey, confirmedAt, collectorOff, copy: held });
    if (store.maxCopyBytes !== undefined && utf8Bytes(record) > store.maxCopyBytes) {
      copyRefused();
      return;
    }
    await store.putCopy(copyKey, record, POLICY_COPY_STORED_MAX_AGE_SECONDS);
    storedKnown = { version: held.version, confirmedAt, collectorOff };
  };

  // How long a paused plan holds sending, and the copy's asks (plan 32 A2).
  const pauseRecheckMs = options.pauseRecheckMs ?? 15 * 60_000;
  // The policy copy (plan 07 E1): kept in the background when asked for.
  const policyCopy = createPolicyCopyKeeper({
    url: config.policyCopyUrl,
    secretKey: config.secretKey,
    fetch: deps.fetch,
    now: deps.now,
    pausedIntervalMs: pauseRecheckMs,
    onRefused: (status) => {
      try {
        options.onProblem?.({ code: 'policies_refused', status });
      } catch {
        // The customer's callback never stops the SDK.
      }
    },
    onConfirmed: (held) => {
      copyWrite = writeCopy(held).catch(() => undefined);
    },
  });
  if (options.policies === true) {
    policyCopy.start();
  }

  /**
   * A fresh instance's stored copy, read once, on its first decision, under
   * the store's time limit (D192). Used only when whole, for this source,
   * and confirmed within the age limit; anything else leaves the SDK as it
   * was, observing. No call to us is made (D64).
   */
  let storedRead: Promise<void> | null = null;
  const readStoredCopy = (): Promise<void> => {
    storedRead ??= (async () => {
      if (options.policies !== true || policyCopy.current() || !store.getCopy) {
        return;
      }
      const text = await store.getCopy(copyKey);
      if (text === null) {
        return;
      }
      storedKnown = storedSeenOf(text) ?? storedKnown;
      try {
        const record = JSON.parse(text) as Record<string, unknown>;
        const at = record.confirmedAt;
        const age = typeof at === 'number' ? deps.now() - at : NaN;
        if (
          record.source !== copyKey ||
          // A minute's skew between two instances' clocks is allowed.
          !(age >= -60_000 && age <= POLICY_COPY_STORED_MAX_AGE_SECONDS * 1000)
        ) {
          return;
        }
        const stored = readPolicyCopy(record.copy);
        if (!stored) {
          return;
        }
        // Off stays off: a stop the collector had said is kept until it says otherwise.
        if (record.collectorOff === true) {
          policyCopy.stoppedByCollector(true);
        }
        policyCopy.seed(stored);
      } catch {
        // A broken record is no record.
      }
    })().catch(() => undefined);
    return storedRead;
  };

  // Decision reports (plan 07 E5), sent in the background.
  const reporter = createDecisionReporter({
    url: config.decisionReportsUrl,
    secretKey: config.secretKey,
    fetch: deps.fetch,
  });

  // The customer's own identifiers (plan 05 G4), held per request until it is read.
  const identifierSecret = options.identifierSecret ?? null;
  if (
    identifierSecret !== null &&
    (typeof identifierSecret !== 'string' || identifierSecret.length < IDENTIFIER_SECRET_MIN_LENGTH)
  ) {
    throw new AgentCrediaConfigError('identifierSecret must be at least 32 characters');
  }
  const identified = new WeakMap<object, CustomerIds>();
  // The API, for a visitor's deletion (plan 06 H2): the secret key as Bearer.
  const apiCall = async (
    method: 'GET' | 'POST',
    url: string,
    body?: unknown
  ): Promise<VisitorDeletion> => {
    const res = await deps.fetch(url, {
      method,
      headers: {
        authorization: `Bearer ${config.secretKey}`,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (!res.ok) {
      let code: string | null = null;
      try {
        const e = (await res.json()) as { error?: { code?: unknown } };
        code = typeof e.error?.code === 'string' ? e.error.code : null;
      } catch {
        code = null;
      }
      throw new AgentCrediaRequestError(res.status, code);
    }
    return (await res.json()) as VisitorDeletion;
  };
  // Declarations by the customer's own AI feature (plan 05 H3), per request.
  const declared = new WeakMap<object, { by: 'customer_app'; feature?: string }>();
  // Each request's route name, as the customer passed it (plan 07 C6).
  const routeNames = new WeakMap<object, string>();

  // The envelope around the events, as sent; `sentAt` is always 24 characters.
  // Every batch has room for the SDK's own counts at their largest (G4).
  const head = (sentAt: string, counts: SenderCounts | null) =>
    `{"version":${ENVELOPE_VERSION},"sentAt":${JSON.stringify(sentAt)},${JSON.stringify(PUBLIC_KEY_FIELD)}:${JSON.stringify(config.sourceKey)},${counts ? `${JSON.stringify(SENDER_COUNTS_FIELD)}:${JSON.stringify(counts)},` : ''}"events":[`;
  const largestCounts: SenderCounts = {
    sdk,
    sent: SENDER_COUNT_MAX,
    rejected: SENDER_COUNT_MAX,
    dropped: Object.fromEntries(SENDER_DROP_REASONS.map((r) => [r, SENDER_COUNT_MAX])) as Record<
      SenderDropReason,
      number
    >,
    decisionErrors: SENDER_COUNT_MAX,
    excluded: SENDER_COUNT_MAX,
  };
  const envelopeBytes = utf8Bytes(`${head(SENT_AT_SHAPE, largestCounts)}]}`);
  const queue = new EventQueue(
    { maxQueued: options.maxQueued ?? 1000, maxEvents, maxBatchBytes },
    envelopeBytes
  );
  const retryPolicy: RetryPolicy = {
    maxAttempts: options.retry?.maxAttempts ?? 4,
    baseDelayMs: options.retry?.baseDelayMs ?? 1_000,
    maxDelayMs: options.retry?.maxDelayMs ?? 30_000,
  };
  const sender = new BatchSender(
    config.eventsUrl,
    config.secretKey,
    sdk,
    options.timeoutMs ?? 10_000,
    retryPolicy,
    deps
  );
  const breaker = new CircuitBreaker(
    {
      failureThreshold: options.breaker?.failureThreshold ?? 3,
      coolDownMs: options.breaker?.coolDownMs ?? 30_000,
    },
    deps.now
  );

  const stats: Omit<Stats, 'queued' | 'paused'> = {
    sent: 0,
    rejected: 0,
    excluded: 0,
    dropped: { queueFull: 0, tooLarge: 0, invalid: 0, sendFailed: 0, refused: 0, paused: 0 },
    stopped: false,
    decisionErrors: 0,
  };
  // The counts not yet reported, or reported and not yet kept (G4).
  const pending: SenderCounts = {
    sdk,
    sent: 0,
    rejected: 0,
    dropped: Object.fromEntries(SENDER_DROP_REASONS.map((r) => [r, 0])) as Record<
      SenderDropReason,
      number
    >,
    decisionErrors: 0,
    excluded: 0,
  };
  const STAT_OF: Record<SenderDropReason, keyof Stats['dropped']> = {
    queue_full: 'queueFull',
    too_large: 'tooLarge',
    invalid: 'invalid',
    send_failed: 'sendFailed',
    refused: 'refused',
    paused: 'paused',
  };
  const drop = (reason: SenderDropReason, n = 1) => {
    if (n > 0) {
      stats.dropped[STAT_OF[reason]] += n;
      pending.dropped[reason] += n;
    }
  };
  const accepted = (n: number) => {
    stats.sent += n;
    pending.sent += n;
  };
  const rejectedFor = (n: number) => {
    stats.rejected += n;
    pending.rejected += n;
  };
  const excludedFor = (n: number) => {
    stats.excluded += n;
    pending.excluded = (pending.excluded ?? 0) + n;
  };
  // The User-Agents of the requests held back while paused (plan 32 B2), bounded.
  const heldAgents = new Map<string, number>();
  /** Requests held back while paused (plan 32 B2): counted, with a bounded tally of their User-Agents. */
  const hold = (userAgent: string | null, n = 1) => {
    if (n <= 0) {
      return;
    }
    pending.held = (pending.held ?? 0) + n;
    if (!userAgent) {
      return;
    }
    const ua = userAgent.slice(0, HELD_USER_AGENT_MAX);
    if (heldAgents.has(ua) || heldAgents.size < HELD_AGENTS_TRACKED) {
      heldAgents.set(ua, (heldAgents.get(ua) ?? 0) + n);
    }
  };
  /** The collector counted the block's held requests and their User-Agents: those are cleared. */
  const heldKept = (block: SenderCounts) => {
    pending.held = (pending.held ?? 0) - (block.held ?? 0);
    for (const a of block.heldAgents ?? []) {
      const left = (heldAgents.get(a.userAgent) ?? 0) - a.n;
      if (left > 0) {
        heldAgents.set(a.userAgent, left);
      } else {
        heldAgents.delete(a.userAgent);
      }
    }
  };
  /** What the next send reports: the pending counts, each at most the contract's largest (D198). */
  const report = (): SenderCounts | null =>
    senderCountsReport({
      ...pending,
      heldAgents: [...heldAgents].map(([userAgent, n]) => ({ userAgent, n })),
    });
  /** A report was kept: what it carried is no longer pending. */
  const kept = (block: SenderCounts) => {
    pending.sent -= block.sent;
    pending.rejected -= block.rejected;
    pending.decisionErrors = (pending.decisionErrors ?? 0) - (block.decisionErrors ?? 0);
    pending.excluded = (pending.excluded ?? 0) - (block.excluded ?? 0);
    for (const r of SENDER_DROP_REASONS) {
      pending.dropped[r] -= block.dropped[r];
    }
    heldKept(block);
  };
  const countsIntervalMs = options.countsIntervalMs ?? 60_000;
  // A long-running server's counts go at most every interval, on a batch or
  // alone, and on close (plan 35 I1); an edge or serverless client's ride
  // every send, since its isolate may end before the interval and is never
  // closed (D412, clarified building I1).
  const countsOnEverySend = inner.countsOnEverySend === true || inner.platform !== undefined;
  let pausedUntil: number | null = null;
  let lastReportAt = deps.now();
  const isPaused = () => {
    if (pausedUntil !== null && deps.now() >= pausedUntil) {
      pausedUntil = null;
    }
    return pausedUntil !== null;
  };
  const problem = (p: Parameters<NonNullable<CreateClientOptions['onProblem']>>[0]) => {
    try {
      options.onProblem?.(p);
    } catch {
      // The customer's handler never breaks the SDK.
    }
  };

  let sending: Promise<void> | null = null;
  let again = false;
  let againForced = false;

  async function drain(force: boolean): Promise<void> {
    while (!stats.stopped && !isPaused()) {
      const withEvents = queue.size > 0 && (force || queue.hasFullBatch());
      const countsTime = closed || deps.now() - lastReportAt >= countsIntervalMs;
      // Counts alone go out at most every so often, and on close (G4).
      const countsDue = !withEvents && force && queue.size === 0 && countsTime;
      // On a batch, at most every so often too (plan 35 I1), but on every send at the edge.
      const counts = withEvents && !countsTime && !countsOnEverySend ? null : report();
      if (!withEvents && !(countsDue && counts)) {
        return;
      }
      if (!breaker.allows()) {
        return;
      }
      const batch = withEvents ? queue.take()! : { events: [], attempts: [], bytes: 0 };
      const body = `${head(new Date(deps.now()).toISOString(), counts)}${batch.events.join(',')}]}`;
      if (counts) {
        lastReportAt = deps.now();
      }
      const outcome = await sender.send(body, batch.events.length);
      switch (outcome.kind) {
        case 'sent': {
          breaker.success();
          // The stop switch for enforcement rides on the collector's answer (plan 07 D4).
          policyCopy.stoppedByCollector(outcome.enforcementOff);
          collectorOff = outcome.enforcementOff === true;
          // The collector took a send, so the plan is no longer paused: a
          // copy still saying paused is asked for again now, not at the
          // keeper's slow paused interval (plan 32 A2).
          if (options.policies === true && policyCopy.current()?.status === 'paused') {
            void policyCopy.refresh();
          }
          if (counts && outcome.countsKept !== false) {
            kept(counts);
          }
          // Never more than were sent: an answer that says so cannot make a
          // closed client's counts change and send again, without end.
          accepted(Math.min(outcome.accepted, batch.events.length));
          // An explicit rejection is obeyed (D59): what may be retried is sent
          // again, up to the tries a batch has; the rest is final.
          const again: Array<{ json: string; attempts: number }> = [];
          let pausedNow = false;
          for (const r of outcome.rejected) {
            const json = batch.events[r.index];
            if (json === undefined) {
              continue;
            }
            const attempts = (batch.attempts[r.index] ?? 0) + 1;
            if (r.code === 'paused') {
              pausedNow = true;
              drop('paused');
            } else if (r.code === 'excluded') {
              // Left untracked by the company's own settings (plan 26): final, never a loss.
              excludedFor(1);
            } else if (!isRetryableRejection(r.code)) {
              rejectedFor(1);
            } else if (attempts < retryPolicy.maxAttempts) {
              again.push({ json, attempts });
            } else {
              drop('send_failed');
            }
          }
          if (pausedNow) {
            pause(outcome.rejected.length > 0 ? 200 : null);
            return;
          }
          if (again.length > 0) {
            queue.requeue(again);
            const tries = Math.max(...again.map((a) => a.attempts));
            await deps.sleep(retryDelayMs(retryPolicy, tries, null, deps.random));
          }
          break;
        }
        case 'refused':
          breaker.success();
          drop('refused', batch.events.length);
          break;
        case 'paused':
          drop('paused', batch.events.length);
          if (counts && outcome.heldKept) {
            heldKept(counts);
          }
          pause(outcome.status);
          return;
        case 'stop':
          stats.stopped = true;
          drop('refused', batch.events.length + queue.clear());
          problem({ code: 'stopped', status: outcome.status });
          return;
        case 'failed': {
          const wasOpen = breaker.isOpen;
          breaker.failure();
          drop('send_failed', batch.events.length);
          if (breaker.isOpen && !wasOpen) {
            problem({ code: 'breaker_open', status: outcome.status });
          }
          break;
        }
      }
    }
  }

  /** A paused plan (D74): what is queued is dropped, and nothing is sent until the recheck. */
  function pause(status: number | null): void {
    pausedUntil = deps.now() + pauseRecheckMs;
    const cleared = queue.clear();
    drop('paused', cleared);
    hold(null, cleared);
    problem({ code: 'paused', status });
  }

  /** Runs one drain at a time; a request during one runs after it. */
  function pump(force: boolean): Promise<void> {
    if (sending) {
      again = true;
      againForced ||= force;
      return sending;
    }
    sending = (async () => {
      try {
        let f = force;
        do {
          again = false;
          await drain(f);
          f = againForced;
          againForced = false;
        } while (again);
      } catch {
        // Never surfaces to the customer.
      } finally {
        sending = null;
      }
    })();
    return sending;
  }

  const timer = setInterval(() => void pump(true), options.flushIntervalMs ?? 5_000);
  (timer as { unref?: () => void }).unref?.();
  let closed = false;

  /** One event as the SDK sends it: queued, or as a decision's evidence (plan 07 E4). */
  const eventOf = (kind: 'request' | 'evidence', input: CaptureInput): ActorEvent => ({
    id: `evt_${globalThis.crypto.randomUUID().replaceAll('-', '')}`,
    kind,
    occurredAt: new Date(deps.now()).toISOString(),
    ...(input.sessionId ? { sessionId: input.sessionId } : {}),
    ...(input.pageViewId ? { pageViewId: input.pageViewId } : {}),
    ...(config.environment ? { environment: config.environment } : {}),
    ...(input.route ? { route: input.route } : {}),
    ...routeFieldsOf(kind, input),
    facts: input.facts ?? {},
  });

  /**
   * A request's facts as the SDK reads them, with the tag's cookies, the
   * customer's own identifiers and declaration, and the route's name. With
   * `always`, a request on any route (a decision needs its facts).
   */
  const inputOf = (
    request: RequestLike,
    seen: RouteSeen | null | undefined,
    always: boolean
  ): CaptureInput | null => {
    const input = reader.read(request, { always });
    if (!input) {
      return null;
    }
    const cookie = request.headers['cookie'];
    const tag = tagCookies.read(typeof cookie === 'string' ? cookie : cookie?.join('; '));
    const customer = customerFactsOf(identifierSecret, identified.get(request));
    // The customer's own name wins over what the framework read.
    const routeName = routeNames.get(request) ?? seen?.routeName ?? undefined;
    return {
      ...input,
      ...(routeName ? { routeName } : seen?.noRoute ? { noRoute: true } : {}),
      ...(tag.sessionId && !input.sessionId ? { sessionId: tag.sessionId } : {}),
      facts: {
        ...input.facts,
        ...tag.facts,
        ...(customer ? { [CUSTOMER_FACTS_KEY]: customer as unknown as Facts } : {}),
        ...(declared.has(request)
          ? { [DECLARATION_FACTS_KEY]: declared.get(request) as unknown as Facts }
          : {}),
        ...(mcpMethods.has(request)
          ? { [MCP_FACTS_KEY]: { method: mcpMethods.get(request)! } as unknown as Facts }
          : {}),
        ...(noDecisions.has(request)
          ? { [NO_DECISION_FACTS_KEY]: noDecisions.get(request) as unknown as Facts }
          : {}),
        ...(heldDecisions.has(request)
          ? { [HELD_DECISION_FACTS_KEY]: heldDecisions.get(request) as unknown as Facts }
          : {}),
      },
    };
  };

  // Each review's last status and when it was read (the poll's floor, D66).
  const reviewsRead = new Map<string, { at: number; status: ReviewStatus | null }>();

  // A request `/v1/decision` answered for: its evidence was filed with the
  // decision, so it is not queued again (D133; plan 06's review, point 2).
  // A request whose decision could not be had is queued at once with the
  // failure on its event (D193), and not again; so is one decided from a
  // held result, with what was done on its event (plan 10 C8).
  const decidedBy = new WeakSet<object>();
  const noDecisions = new WeakMap<object, NoDecisionFacts>();
  const heldDecisions = new WeakMap<object, HeldDecisionFacts>();

  const client: AgentCrediaClient = {
    tagPaths,
    network: (request: RequestLike) => reader.network(request),
    capture(input: CaptureInput): void {
      try {
        if (stats.stopped) {
          drop('refused');
          return;
        }
        if (isPaused()) {
          drop('paused');
          // Held back, and told the collector at the next try (plan 32 B2).
          const headers = input.facts?.headers;
          const ua =
            typeof headers === 'object' && headers !== null && !Array.isArray(headers)
              ? headers['user-agent']
              : undefined;
          hold(typeof ua === 'string' ? ua : null);
          return;
        }
        if (closed) {
          drop('send_failed');
          return;
        }
        const kind = input.kind ?? 'request';
        if ((kind !== 'request' && kind !== 'evidence') || (kind === 'request' && !input.route)) {
          drop('invalid');
          return;
        }
        const event = eventOf(kind, input);
        const outcome = queue.push(JSON.stringify(event));
        if (outcome === 'queue_full') {
          drop('queue_full');
        } else if (outcome === 'too_large') {
          drop('too_large');
        } else if (queue.hasFullBatch()) {
          // After the caller's turn, never inside it.
          setTimeout(() => void pump(false), 0);
        }
      } catch {
        // An event that cannot be serialized (a cycle, a BigInt) is not an event.
        drop('invalid');
      }
    },
    captureRequest(request: RequestLike, seen?: RouteSeen | null): void {
      if (request && typeof request === 'object' && decidedBy.has(request)) {
        return;
      }
      let input: CaptureInput | null;
      try {
        input = inputOf(request, seen, false);
      } catch {
        drop('invalid');
        return;
      }
      if (input) {
        client.capture(input);
      }
    },
    async reviewStatus(reviewId: string): Promise<ReviewStatus | null> {
      try {
        if (typeof reviewId !== 'string' || !SENDER_ID_PATTERN.test(reviewId)) {
          return null;
        }
        const last = reviewsRead.get(reviewId);
        if (last && deps.now() - last.at < REVIEW_POLL_SECONDS * 1000) {
          return last.status;
        }
        const res = await deps.fetch(`${config.reviewsUrl}/${encodeURIComponent(reviewId)}`, {
          headers: { authorization: `Bearer ${config.secretKey}` },
        });
        if (res.status === 404) {
          reviewsRead.set(reviewId, { at: deps.now(), status: null });
          return null;
        }
        if (!res.ok) {
          return last?.status ?? null;
        }
        const status = readReviewStatus(await res.json());
        reviewsRead.delete(reviewId);
        reviewsRead.set(reviewId, { at: deps.now(), status });
        // Remember a bounded number of reviews; the oldest go first.
        if (reviewsRead.size > 10_000) {
          const oldest = reviewsRead.keys().next().value;
          if (oldest !== undefined) {
            reviewsRead.delete(oldest);
          }
        }
        return status;
      } catch {
        return null;
      }
    },
    decide: async (request: RequestLike, route?: string | RouteInput) => {
      // A fresh instance reads its stored copy once, before its first decision (D192).
      if (options.policies === true && !policyCopy.current()) {
        await readStoredCopy();
      }
      return decideRequest(
        {
          config,
          deps,
          policyCopy,
          isPaused,
          resultFor: (r) => client.resultFor(r),
          unforeseen: () => {
            stats.decisionErrors += 1;
            pending.decisionErrors = (pending.decisionErrors ?? 0) + 1;
            problem({ code: 'decision_error' });
          },
          holdResult: (r, m, b) => client.holdResult(r, m, undefined, b),
          borrowedFor: (r) => client.borrowedFor(r),
          eventFor: (r, name) => {
            const input = inputOf(r, { routeName: name }, true);
            return input ? eventOf('request', input) : null;
          },
          routeNameOf: (r) => routeNames.get(r) ?? null,
          decided: (r) => {
            decidedBy.add(r);
          },
          noDecision: (r, failure) => {
            if (!r || typeof r !== 'object' || decidedBy.has(r)) {
              return;
            }
            noDecisions.set(r, failure);
            // Whether or not its route is one chosen: the record needs the event.
            const input = inputOf(r, { routeName: failure.route }, true);
            if (input) {
              client.capture(input);
            }
            decidedBy.add(r);
          },
          heldDecision: (r, held) => {
            if (!r || typeof r !== 'object' || decidedBy.has(r)) {
              return;
            }
            heldDecisions.set(r, held);
            // Whether or not its route is one chosen: the record needs the event.
            const input = inputOf(r, { routeName: held.route }, true);
            if (input) {
              client.capture(input);
            }
            decidedBy.add(r);
          },
        },
        request,
        route
      );
    },
    nameRoute(request: RequestLike, name: string): void {
      try {
        if (request && typeof request === 'object' && typeof name === 'string') {
          routeNames.set(request, name);
        }
      } catch {
        // Never in the way of the customer's request.
      }
    },
    identify(request: RequestLike, ids: CustomerIds): void {
      try {
        if (request && typeof request === 'object' && ids && typeof ids === 'object') {
          identified.set(request, { ...identified.get(request), ...ids });
        }
      } catch {
        // Never in the way of the customer's request.
      }
    },
    async deleteVisitor(who: VisitorToDelete): Promise<VisitorDeletion> {
      let body: { kind: string; value: string };
      if ('tagSessionId' in who && typeof who.tagSessionId === 'string') {
        body = { kind: 'tag_session', value: who.tagSessionId };
      } else {
        if (identifierSecret === null) {
          throw new AgentCrediaConfigError(
            'identifierSecret is not set: it makes the code your account or session ID is known by'
          );
        }
        if ('accountId' in who && typeof who.accountId === 'string' && who.accountId !== '') {
          body = {
            kind: 'account',
            value: customerCodeOf(identifierSecret, 'account', who.accountId),
          };
        } else if (
          'sessionId' in who &&
          typeof who.sessionId === 'string' &&
          who.sessionId !== ''
        ) {
          body = {
            kind: 'customer_session',
            value: customerCodeOf(identifierSecret, 'session', who.sessionId),
          };
        } else {
          throw new AgentCrediaConfigError(
            'name the visitor by accountId, sessionId or tagSessionId'
          );
        }
      }
      return apiCall('POST', config.visitorDeletionsUrl, body);
    },
    async visitorDeletion(id: string): Promise<VisitorDeletion> {
      if (typeof id !== 'string' || !/^[0-9A-HJKMNP-TV-Z]{26}$/.test(id)) {
        throw new AgentCrediaConfigError('id is not a deletion ID');
      }
      return apiCall('GET', `${config.visitorDeletionsUrl}/${id}`);
    },
    declare(request: RequestLike, declaration?: { feature?: string }): void {
      try {
        if (!request || typeof request !== 'object') {
          return;
        }
        const feature = declaration?.feature;
        if (feature === undefined) {
          declared.set(request, { by: 'customer_app' });
        } else if (typeof feature === 'string' && DECLARATION_FEATURE_PATTERN.test(feature)) {
          declared.set(request, { by: 'customer_app', feature });
        }
      } catch {
        // Never in the way of the customer's request.
      }
    },
    observe(request: RequestLike, response: ResponseLike, routeOf?: RouteReader): void {
      let done = false;
      const after = () => {
        if (!done) {
          done = true;
          let seen: RouteSeen | null = null;
          try {
            seen = routeOf ? routeOf(request, response) : null;
          } catch {
            seen = null;
          }
          client.captureRequest(request, seen);
        }
      };
      try {
        response.once('finish', after);
        response.once('close', after);
      } catch {
        drop('invalid');
      }
    },
    policyMode: () => policyCopy.mode(),
    enforcement: (route: string) => policyCopy.enforcement(route),
    heldResult(request: RequestLike): MatchResult | null {
      try {
        const raw = request.headers?.cookie;
        const t = tagCookies.read(typeof raw === 'string' ? raw : raw?.join('; ')).result;
        return t ? matchResultOfToken(t) : null;
      } catch {
        return null;
      }
    },
    matchPolicies: (route: RouteInput, result: MatchResult) => policyCopy.match(route, result),
    policyDecision: (route: RouteInput, result: MatchResult, borrowed?: BorrowedMatch | null) =>
      policyCopy.decide(route, result, borrowed ?? null),
    store,
    sessionKey(request: RequestLike, monthlyCode?: string | null): string | null {
      try {
        const raw = request.headers?.cookie;
        const tag = tagCookies.read(typeof raw === 'string' ? raw : raw?.join('; ')).sessionId;
        if (tag) {
          return `tag:${tag}`;
        }
        const ids = identified.get(request);
        // Never the ID itself: a one-way code, keyed when the secret is set.
        const code = (what: 'account' | 'session', id: string) =>
          identifierSecret
            ? customerCodeOf(identifierSecret, what, id)
            : createHash('sha256').update(`${what}\u0000${id}`).digest('base64url');
        if (ids?.sessionId) {
          return `cs:${code('session', ids.sessionId)}`;
        }
        if (ids?.accountId) {
          return `ac:${code('account', ids.accountId)}`;
        }
        return typeof monthlyCode === 'string' && monthlyCode.length > 0
          ? `mc:${monthlyCode}`
          : null;
      } catch {
        return null;
      }
    },
    async holdResult(
      request: RequestLike,
      result: MatchResult,
      ttlSeconds = RESULT_TOKEN_LIFETIME_SECONDS,
      borrowed: BorrowedMatch | null = null
    ) {
      const key = client.sessionKey(request);
      if (key) {
        const until = Math.floor(deps.now() / 1000) + ttlSeconds;
        await store.putResult(
          `b:${key}`,
          {
            result: { ...result, challengePassed: false },
            until,
            ...(borrowed ? { borrowed } : {}),
          },
          ttlSeconds
        );
      }
    },
    async borrowedFor(request: RequestLike): Promise<BorrowedMatch | null> {
      try {
        // The token, where it is the result held, speaks for its own result.
        const raw = request.headers?.cookie;
        const t = tagCookies.read(typeof raw === 'string' ? raw : raw?.join('; ')).result;
        if (t) {
          return borrowedOfToken(t.borrowed);
        }
        const key = client.sessionKey(request);
        return (key ? (await store.getResult(`b:${key}`))?.borrowed : null) ?? null;
      } catch {
        return null;
      }
    },
    async resultFor(request: RequestLike): Promise<MatchResult | null> {
      try {
        const key = client.sessionKey(request);
        const held =
          client.heldResult(request) ??
          (key ? (await store.getResult(`b:${key}`))?.result : null) ??
          null;
        if (!held) {
          return null;
        }
        const passed = held.challengePassed || (key ? await store.marked(`cp:${key}`) : false);
        return { ...held, challengePassed: passed };
      } catch {
        return null;
      }
    },
    async reportChallenge(request: RequestLike, outcome: ChallengeOutcome, decisionId?: string) {
      try {
        const key = client.sessionKey(request);
        if (outcome === 'passed' && key) {
          await store.mark(`cp:${key}`, SESSION_IDLE_MINUTES * 60);
        }
        // Only a report the service reads: one it refuses refuses its whole batch.
        if (
          typeof decisionId === 'string' &&
          DECISION_ID_PATTERN.test(decisionId) &&
          (CHALLENGE_OUTCOMES as readonly string[]).includes(outcome)
        ) {
          reporter.report(decisionId, 'challenge', outcome);
        }
      } catch {
        // Never in the way of the customer's request.
      }
    },
    reportApplied(decisionId: string, applied: boolean): void {
      if (typeof decisionId === 'string' && DECISION_ID_PATTERN.test(decisionId)) {
        reporter.report(decisionId, applied ? 'applied' : 'not_applied');
      }
    },
    signatures: (request: RequestLike) =>
      readSignatures(request, policyCopy.current(), {
        ...(options.hostHeader ? { hostHeader: options.hostHeader } : {}),
      }),
    flush: () => pump(true),
    async close(timeoutMs = 5_000): Promise<Stats> {
      closed = true;
      clearInterval(timer);
      tagCookies.close();
      policyCopy.close();
      reporter.close();
      let timedOut: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([
        Promise.all([pump(true), reporter.flush()]),
        new Promise<void>((resolve) => {
          timedOut = unrefTimer(setTimeout(resolve, timeoutMs));
        }),
      ]);
      clearTimeout(timedOut);
      return client.stats();
    },
    stats(): Stats {
      return { ...stats, dropped: { ...stats.dropped }, queued: queue.size, paused: isPaused() };
    },
  };
  settlers.set(client, async () => {
    await Promise.all([
      pump(true),
      reporter.flush(),
      options.policies === true
        ? policyCopy.catchUp().then(() => copyWrite ?? undefined)
        : Promise.resolve(),
      tagCookies.catchUp(),
    ]).catch(() => undefined);
  });

  return client;
}
