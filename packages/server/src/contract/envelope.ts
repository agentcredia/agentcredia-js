// Copied from AgentCredia's contract (packages/contract/src/envelope.ts) at release.
// Change it there, not here.

/**
 * The event envelope, version 1 (D59), and its validator.
 *
 * One envelope carries the version, the sender's send time and a list of
 * events. Our receive time, stamped by the collector, is the time of record;
 * the sender's times are kept to correct drift (D59). Field names follow the
 * API's camelCase and times are ISO 8601 with a zone.
 *
 * The validator never drops an event silently: every event gets an explicit
 * result, accepted or rejected with a code (D59). Unknown fields are ignored
 * and are not copied into the result. Every value is treated as hostile text
 * (D99): it is length-limited, its control characters are removed (after the
 * limits are checked), and a rejection never echoes a value the sender sent
 * except an event ID that fits the identifier shape.
 *
 * The limits are those of plan 03 S12 and are provisional until the load test
 * of stage 8 (D97). They are settings, not constants (S16): the defaults are
 * here, and a caller passes the values it read from the settings.
 */

import { ACTIVITY_FACTS_KEYS, activityFactsOf, readActivityFacts } from './activity.js';
import { SEND_FACTS_KEY, isTagEvidenceSend } from './evidence-send.js';
import { senderIdProblem } from './identifiers.js';
import type { RejectionCode } from './result.js';
import { readSenderCounts, type SenderCounts } from './sender-counts.js';
import { SUMMARY_FACTS_KEY, readSummary, summaryFacts } from './summary.js';
import { DECLARATION_FACTS_KEY, readDeclaration } from './tag.js';
import { stripControlCharacters } from './text.js';
import { ENVIRONMENTS, type Environment } from './vocabulary.js';

/** The version of the envelope this module validates. */
export const ENVELOPE_VERSION = 1;

/**
 * The kinds of event (plan 03 B2). `activity` (D250) is what an actor did on
 * a page and how long it was shown: no interaction and no evidence, never
 * read by the engine (`activity.ts`).
 */
export const EVENT_KINDS = ['page_view', 'request', 'evidence', 'activity'] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

/** The kinds that may carry a route's name or say no route matched (plan 07 C6). */
export const KINDS_WITH_ROUTE_NAME: readonly EventKind[] = ['request'];

/** Kinds that must name the route they happened on. */
export const KINDS_WITH_ROUTE: readonly EventKind[] = ['page_view', 'request'];

/** Kinds that take no route of their own: activity is its page view's (D249, D250). */
export const KINDS_WITHOUT_ROUTE: readonly EventKind[] = ['activity'];

/** Kinds that must name their session and their page view (D250 point 1). */
export const KINDS_WITH_PAGE_VIEW: readonly EventKind[] = ['activity'];

/** The kinds that may carry the tag's summary (`summary.ts`, plan 05 B1). */
export const KINDS_WITH_SUMMARY: readonly EventKind[] = ['page_view', 'evidence'];

/** The open object later stages type. Values are JSON. */
export type FactValue =
  | string
  | number
  | boolean
  | null
  | FactValue[]
  | { [key: string]: FactValue };
export type Facts = { [key: string]: FactValue };

/** One event as the validator returns it: known fields only, route without its query. */
export interface ActorEvent {
  /** The sender's event ID, used to remove duplicates (D59, D154). */
  id: string;
  kind: EventKind;
  /** When it happened, by the sender's clock (ISO 8601). */
  occurredAt: string;
  sessionId?: string;
  pageViewId?: string;
  /** Absent when none was sent or the value is not one we know (D139). */
  environment?: Environment;
  /** A path, with any query string and fragment removed. */
  route?: string;
  /**
   * The route's name as the customer's router knows it, with its method
   * (`POST /orders/:id`; on MCP the tool's or resource's name), reported by
   * the server SDK on a request (plan 07 C6; D186). The customer's text:
   * length-limited, control characters removed (D99).
   */
  routeName?: string;
  /** The customer's router matched the request to no route (D188), on a request with no name. */
  noRoute?: true;
  facts: Facts;
}

export interface Envelope {
  version: typeof ENVELOPE_VERSION;
  /** When the sender sent it, by the sender's clock (ISO 8601). */
  sentAt: string;
  events: ActorEvent[];
  /** The sender's own counts (plan 04 G4), when it sent a well-formed block. */
  senderCounts?: SenderCounts;
}

/**
 * The limits the validator applies. Defaults are S12 for the batch and
 * provisional figures for the strings and facts.
 */
export interface EnvelopeLimits {
  /** Events in one envelope (S12: 100). */
  maxEvents: number;
  /** Bytes of one envelope as received (S12: 200 KB, read as 200 x 1,024). */
  maxBatchBytes: number;
  /** Characters of a route. */
  maxRouteLength: number;
  /** Bytes of one event's facts, serialized as JSON. */
  maxFactsBytes: number;
  /** Characters of a key inside facts. */
  maxFactKeyLength: number;
  /** Characters of a string inside facts. */
  maxFactStringLength: number;
  /** Items in an array inside facts. */
  maxFactArrayItems: number;
  /** Levels of nesting inside facts; the facts object itself is level 1. */
  maxFactDepth: number;
}

export const DEFAULT_ENVELOPE_LIMITS: Readonly<EnvelopeLimits> = {
  maxEvents: 100,
  maxBatchBytes: 200 * 1024,
  maxRouteLength: 2048,
  maxFactsBytes: 16 * 1024,
  maxFactKeyLength: 64,
  maxFactStringLength: 1024,
  maxFactArrayItems: 100,
  maxFactDepth: 4,
};

/** Characters of a time string; an ISO 8601 time with nanoseconds and a zone fits. */
export const MAX_TIME_LENGTH = 40;

/** The rejection codes the validator can give; the full list is `REJECTION_CODES`. */
export type EnvelopeRejectionCode = Extract<RejectionCode, 'invalid' | 'too_large'>;

/** What was wrong, for a developer reading the answer. Never the value itself. */
export type FieldProblem =
  | 'missing'
  | 'wrong_type'
  | 'unsupported_version'
  | 'unknown_kind'
  | 'bad_time'
  | 'not_a_path'
  | 'too_long'
  | 'too_many'
  | 'too_deep'
  | 'not_a_string'
  | 'too_short'
  | 'bad_character'
  // The tag's summary (`summary.ts`, plan 05 B1): see `SummaryProblem`.
  | 'unknown_field'
  | 'not_in_mode'
  | 'out_of_range'
  | 'out_of_order';

export interface EventRejection {
  /** The event's position in the sender's list. */
  index: number;
  /** The event's ID when it fits the identifier shape, else null. */
  id: string | null;
  code: EnvelopeRejectionCode;
  /** The field at fault, as a dotted path from the event (`facts` for anything inside it). */
  field: string;
  problem: FieldProblem;
}

export interface AcceptedEvent {
  index: number;
  event: ActorEvent;
}

/** The whole envelope was refused: nothing in it is accepted. */
export interface EnvelopeRefused {
  ok: false;
  code: EnvelopeRejectionCode;
  field: string;
  problem: FieldProblem;
}

/** The envelope was read: every event is either accepted or rejected. */
export interface EnvelopeRead {
  ok: true;
  envelope: Envelope;
  accepted: AcceptedEvent[];
  rejected: EventRejection[];
}

export type EnvelopeResult = EnvelopeRefused | EnvelopeRead;

export interface ValidateEnvelopeOptions {
  /** The size of the body as received, when the caller knows it. */
  byteLength?: number;
  /** Limits read from the settings; any not given take the default. */
  limits?: Partial<EnvelopeLimits>;
}

/** An event's time: ISO 8601 with a zone, to the nanosecond at most. */
export const EVENT_TIME_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$/;
const TIME_PATTERN = EVENT_TIME_PATTERN;

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** True when a value is an ISO 8601 date and time with a zone that names a real instant. */
export function isEventTime(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= MAX_TIME_LENGTH &&
    TIME_PATTERN.test(value) &&
    !Number.isNaN(Date.parse(value))
  );
}

/**
 * The path of a route with its query string and fragment removed, or null
 * when it is not a path (it must start with `/`).
 */
export function routePath(value: string): string | null {
  const cut = value.search(/[?#]/);
  const path = cut === -1 ? value : value.slice(0, cut);
  return path.startsWith('/') ? path : null;
}

/** A copy of a JSON value with control characters removed from every string and key. */
function stripFacts(v: FactValue): FactValue {
  if (typeof v === 'string') {
    return stripControlCharacters(v);
  }
  if (Array.isArray(v)) {
    return v.map(stripFacts);
  }
  if (v !== null && typeof v === 'object') {
    const out: { [key: string]: FactValue } = {};
    for (const [k, inner] of Object.entries(v)) {
      out[stripControlCharacters(k)] = stripFacts(inner);
    }
    return out;
  }
  return v;
}

function utf8Length(s: string): number {
  let n = 0;
  for (let i = 0; i < s.length; i += 1) {
    const c = s.charCodeAt(i);
    if (c < 0x80) {
      n += 1;
    } else if (c < 0x800) {
      n += 2;
    } else if (c >= 0xd800 && c <= 0xdbff) {
      n += 4;
      i += 1;
    } else {
      n += 3;
    }
  }
  return n;
}

type FactsCheck =
  | { ok: true; facts: Facts }
  | { ok: false; code: EnvelopeRejectionCode; problem: FieldProblem };

function checkFactValue(v: unknown, depth: number, limits: EnvelopeLimits): FieldProblem | null {
  if (v === null || typeof v === 'boolean') {
    return null;
  }
  if (typeof v === 'number') {
    return Number.isFinite(v) ? null : 'wrong_type';
  }
  if (typeof v === 'string') {
    return v.length > limits.maxFactStringLength ? 'too_long' : null;
  }
  if (Array.isArray(v)) {
    if (depth >= limits.maxFactDepth) {
      return 'too_deep';
    }
    if (v.length > limits.maxFactArrayItems) {
      return 'too_many';
    }
    for (const item of v) {
      const p = checkFactValue(item, depth + 1, limits);
      if (p) {
        return p;
      }
    }
    return null;
  }
  if (isPlainObject(v)) {
    if (depth >= limits.maxFactDepth) {
      return 'too_deep';
    }
    return checkFactObject(v, depth + 1, limits);
  }
  return 'wrong_type';
}

function checkFactObject(
  o: Record<string, unknown>,
  depth: number,
  limits: EnvelopeLimits
): FieldProblem | null {
  for (const [k, v] of Object.entries(o)) {
    if (k.length > limits.maxFactKeyLength) {
      return 'too_long';
    }
    const p = checkFactValue(v, depth, limits);
    if (p) {
      return p;
    }
  }
  return null;
}

function checkFacts(v: unknown, limits: EnvelopeLimits): FactsCheck {
  if (v === undefined || v === null) {
    return { ok: true, facts: {} };
  }
  if (!isPlainObject(v)) {
    return { ok: false, code: 'invalid', problem: 'wrong_type' };
  }
  const problem = checkFactObject(v, 1, limits);
  if (problem) {
    return { ok: false, code: 'invalid', problem };
  }
  const json = JSON.stringify(v);
  if (utf8Length(json) > limits.maxFactsBytes) {
    return { ok: false, code: 'too_large', problem: 'too_long' };
  }
  // A fresh copy, so the caller holds no reference into the sender's object,
  // with control characters removed (D99). The limits were checked first.
  return { ok: true, facts: stripFacts(JSON.parse(json) as Facts) as Facts };
}

type EventCheck =
  | { ok: true; event: ActorEvent }
  | { ok: false; code: EnvelopeRejectionCode; field: string; problem: FieldProblem };

function invalid(field: string, problem: FieldProblem): EventCheck {
  return { ok: false, code: 'invalid', field, problem };
}

function checkOptionalId(v: unknown, field: string): EventCheck | string | undefined {
  if (v === undefined || v === null) {
    return undefined;
  }
  const p = senderIdProblem(v);
  return p ? invalid(field, p) : (v as string);
}

function checkEvent(raw: unknown, limits: EnvelopeLimits): EventCheck {
  if (!isPlainObject(raw)) {
    return invalid('', 'wrong_type');
  }

  if (raw.id === undefined || raw.id === null) {
    return invalid('id', 'missing');
  }
  const idProblem = senderIdProblem(raw.id);
  if (idProblem) {
    return invalid('id', idProblem);
  }
  const id = raw.id as string;

  if (raw.kind === undefined || raw.kind === null) {
    return invalid('kind', 'missing');
  }
  if (typeof raw.kind !== 'string' || !(EVENT_KINDS as readonly string[]).includes(raw.kind)) {
    return invalid('kind', 'unknown_kind');
  }
  const kind = raw.kind as EventKind;

  if (raw.occurredAt === undefined || raw.occurredAt === null) {
    return invalid('occurredAt', 'missing');
  }
  if (!isEventTime(raw.occurredAt)) {
    return invalid('occurredAt', 'bad_time');
  }

  const sessionId = checkOptionalId(raw.sessionId, 'sessionId');
  if (typeof sessionId === 'object') {
    return sessionId;
  }
  const pageViewId = checkOptionalId(raw.pageViewId, 'pageViewId');
  if (typeof pageViewId === 'object') {
    return pageViewId;
  }
  if (KINDS_WITH_PAGE_VIEW.includes(kind)) {
    if (sessionId === undefined) {
      return invalid('sessionId', 'missing');
    }
    if (pageViewId === undefined) {
      return invalid('pageViewId', 'missing');
    }
  }

  // A value that is not one we know is ignored, not refused (D139).
  const environment =
    typeof raw.environment === 'string' &&
    (ENVIRONMENTS as readonly string[]).includes(raw.environment)
      ? (raw.environment as Environment)
      : undefined;

  let route: string | undefined;
  if (raw.route === undefined || raw.route === null) {
    if (KINDS_WITH_ROUTE.includes(kind)) {
      return invalid('route', 'missing');
    }
  } else {
    if (KINDS_WITHOUT_ROUTE.includes(kind)) {
      return invalid('route', 'unknown_field');
    }
    if (typeof raw.route !== 'string') {
      return invalid('route', 'wrong_type');
    }
    if (raw.route.length > limits.maxRouteLength) {
      return invalid('route', 'too_long');
    }
    const path = routePath(raw.route);
    if (path === null) {
      return invalid('route', 'not_a_path');
    }
    route = stripControlCharacters(path);
  }

  // The router's name (plan 07 C6; D186), on a request only.
  let routeName: string | undefined;
  if (raw.routeName !== undefined && raw.routeName !== null) {
    if (!KINDS_WITH_ROUTE_NAME.includes(kind)) {
      return invalid('routeName', 'unknown_field');
    }
    if (typeof raw.routeName !== 'string') {
      return invalid('routeName', 'wrong_type');
    }
    if (raw.routeName.length > limits.maxRouteLength) {
      return invalid('routeName', 'too_long');
    }
    const name = stripControlCharacters(raw.routeName).trim();
    if (name === '') {
      return invalid('routeName', 'too_short');
    }
    routeName = name;
  }
  let noRoute: true | undefined;
  if (raw.noRoute !== undefined && raw.noRoute !== null) {
    if (!KINDS_WITH_ROUTE_NAME.includes(kind)) {
      return invalid('noRoute', 'unknown_field');
    }
    if (raw.noRoute !== true) {
      return invalid('noRoute', 'wrong_type');
    }
    // A route matched and none matched cannot both be true.
    if (routeName !== undefined) {
      return invalid('noRoute', 'unknown_field');
    }
    noRoute = true;
  }

  const facts = checkFacts(raw.facts, limits);
  if (!facts.ok) {
    return { ok: false, code: facts.code, field: 'facts', problem: facts.problem };
  }
  // The tag's summary (plan 05 B1): exactly its shape, on a page view or
  // evidence only, so no raw value travels inside it (D20, D106).
  if (facts.facts[SUMMARY_FACTS_KEY] !== undefined) {
    const at = `facts.${SUMMARY_FACTS_KEY}`;
    if (!KINDS_WITH_SUMMARY.includes(kind)) {
      return invalid(at, 'unknown_field');
    }
    const s = readSummary(facts.facts[SUMMARY_FACTS_KEY]);
    if (!s.ok) {
      return invalid(s.path === '' ? at : `${at}.${s.path}`, s.problem);
    }
    facts.facts[SUMMARY_FACTS_KEY] = summaryFacts(s.summary) as FactValue;
  }
  // A declaration (plan 05 D6, D42): exactly its shape, on evidence only.
  if (facts.facts[DECLARATION_FACTS_KEY] !== undefined) {
    const at = `facts.${DECLARATION_FACTS_KEY}`;
    if (kind !== 'evidence') {
      return invalid(at, 'unknown_field');
    }
    const d = readDeclaration(facts.facts[DECLARATION_FACTS_KEY]);
    if (!d) {
      return invalid(at, 'wrong_type');
    }
    facts.facts[DECLARATION_FACTS_KEY] = d as unknown as FactValue;
  }

  // Activity (D250): exactly its shape, on an activity event only, and an
  // activity event's facts are its activity and nothing else.
  if (kind === 'activity') {
    const a = readActivityFacts(facts.facts);
    if (!a.ok) {
      return invalid(`facts.${a.path}`, a.problem);
    }
    facts.facts = activityFactsOf(a.activity) as Facts;
  } else {
    for (const key of ACTIVITY_FACTS_KEYS) {
      if (facts.facts[key] !== undefined) {
        return invalid(`facts.${key}`, 'unknown_field');
      }
    }
  }

  // The send mark (D249's amendment): kept on evidence when it is one the tag
  // names itself, else dropped, never refused. `token_request` is the
  // decision service's to set after this check, so no sender can claim it.
  if (
    facts.facts[SEND_FACTS_KEY] !== undefined &&
    !(kind === 'evidence' && isTagEvidenceSend(facts.facts[SEND_FACTS_KEY]))
  ) {
    delete facts.facts[SEND_FACTS_KEY];
  }
  const event: ActorEvent = { id, kind, occurredAt: raw.occurredAt, facts: facts.facts };
  if (sessionId !== undefined) {
    event.sessionId = sessionId;
  }
  if (pageViewId !== undefined) {
    event.pageViewId = pageViewId;
  }
  if (environment !== undefined) {
    event.environment = environment;
  }
  if (route !== undefined) {
    event.route = route;
  }
  if (routeName !== undefined) {
    event.routeName = routeName;
  }
  if (noRoute !== undefined) {
    event.noRoute = noRoute;
  }
  return { ok: true, event };
}

function refuse(
  code: EnvelopeRejectionCode,
  field: string,
  problem: FieldProblem
): EnvelopeRefused {
  return { ok: false, code, field, problem };
}

/**
 * Validates an envelope that has already been parsed from JSON. The envelope
 * as a whole is refused only when it cannot be read (wrong shape, version or
 * send time) or is over a batch limit; otherwise every event gets its own
 * result, and one bad event never costs the others.
 */
export function validateEnvelope(
  input: unknown,
  options: ValidateEnvelopeOptions = {}
): EnvelopeResult {
  const limits: EnvelopeLimits = { ...DEFAULT_ENVELOPE_LIMITS, ...options.limits };

  if (options.byteLength !== undefined && options.byteLength > limits.maxBatchBytes) {
    return refuse('too_large', '', 'too_long');
  }
  if (!isPlainObject(input)) {
    return refuse('invalid', '', 'wrong_type');
  }
  if (input.version === undefined || input.version === null) {
    return refuse('invalid', 'version', 'missing');
  }
  if (input.version !== ENVELOPE_VERSION) {
    return refuse('invalid', 'version', 'unsupported_version');
  }
  if (input.sentAt === undefined || input.sentAt === null) {
    return refuse('invalid', 'sentAt', 'missing');
  }
  if (!isEventTime(input.sentAt)) {
    return refuse('invalid', 'sentAt', 'bad_time');
  }
  if (input.events === undefined || input.events === null) {
    return refuse('invalid', 'events', 'missing');
  }
  if (!Array.isArray(input.events)) {
    return refuse('invalid', 'events', 'wrong_type');
  }
  if (input.events.length > limits.maxEvents) {
    return refuse('too_large', 'events', 'too_many');
  }

  const accepted: AcceptedEvent[] = [];
  const rejected: EventRejection[] = [];
  input.events.forEach((raw, index) => {
    const r = checkEvent(raw, limits);
    if (r.ok) {
      accepted.push({ index, event: r.event });
      return;
    }
    const id = isPlainObject(raw) && senderIdProblem(raw.id) === null ? (raw.id as string) : null;
    rejected.push({ index, id, code: r.code, field: r.field, problem: r.problem });
  });

  // A sender's counts (G4): kept when well formed, else left out; never a reason to refuse.
  const senderCounts = readSenderCounts(input.senderCounts);
  return {
    ok: true,
    envelope: {
      version: ENVELOPE_VERSION,
      sentAt: input.sentAt,
      events: accepted.map((a) => a.event),
      ...(senderCounts ? { senderCounts } : {}),
    },
    accepted,
    rejected,
  };
}
