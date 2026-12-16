// Copied from AgentCredia's contract (packages/contract/src/summary.ts) at release.
// Change it there, not here.

/**
 * The tag's summary (plan 05 B1; D20, D21, D38, D39, D41, D102, D106, D160,
 * S7).
 *
 * What the tag sends about a page view is counters and flags computed in the
 * browser: no key value, no pointer path or coordinate, no timing series
 * ever leaves the page (D20, D106). It travels in an event's facts under
 * `SUMMARY_FACTS_KEY`, on a `page_view` or an `evidence` event, and the
 * envelope's validator refuses a summary that is not exactly this shape.
 *
 *   {
 *     "version": 1,
 *     "mode": "protection" | "measurement",
 *     "state": { <signal id>: true | false | <one of its tokens> },
 *     "segments": [ { "index", "boundary", "qualifiers", <counter>: n, ... } ]
 *   }
 *
 * - `state` is the browser's own state, one flag per signal of the mode's
 *   list (`tag-signals.ts`, generated from the catalogue's `modes` field).
 * - `segments` hold the input indicators, cut at the browser boundaries of
 *   D41. Protection mode reads no input (D160), so it sends none.
 * - A segment is flat: its counters are its own keys, and its qualifiers are
 *   one integer whose bits follow `SUMMARY_QUALIFIERS` (the envelope allows
 *   facts four levels deep).
 *
 * Only the engine turns counters into facts (D36): what counts as "enough"
 * is its thresholds, not the tag's. Every value is checked as hostile (D99).
 */

import type { SegmentBoundary } from './session.js';
import { MEASUREMENT_SIGNALS, PROTECTION_SIGNALS } from './tag-signals.js';

/** The facts key a summary travels under. */
export const SUMMARY_FACTS_KEY = 'summary';

/** The summary's version. */
export const SUMMARY_VERSION = 1;

/** The tag's two modes (D102, D160). */
export const TAG_MODES = ['protection', 'measurement'] as const;
export type TagMode = (typeof TAG_MODES)[number];

/** The boundaries a browser segment starts at (D41): `session.ts`'s, the browser's part. */
export const BROWSER_SEGMENT_BOUNDARIES = [
  'page_load',
  'focus_change',
  'form_start',
  'form_submit',
] as const satisfies readonly SegmentBoundary[];
export type BrowserSegmentBoundary = (typeof BROWSER_SEGMENT_BOUNDARIES)[number];

/**
 * The innocent explanations observed beside an input tell (D21). Bit i of a
 * segment's `qualifiers` is the i-th name. Append only: a bit is never
 * moved or reused.
 */
export const SUMMARY_QUALIFIERS = [
  'autofill',
  'paste',
  'input_method_editor',
  'touch',
  'keyboard_activation',
  'prerender',
  'restored_page',
  'frame',
] as const;
export type SummaryQualifier = (typeof SUMMARY_QUALIFIERS)[number];

/**
 * A segment's counters (measurement mode). Each is a count of events in the
 * segment, never a time, a position or a value.
 *
 * What was observed, for the engine's minimums:
 *   - `pointer_moves`, `clicks`, `key_presses`, `touches`, `fields_changed`.
 *
 * The positive evidence for a person (D38):
 *   - `device_rate_moves` (H1): the most trusted moves in one movement that
 *     each carried two or more coalesced samples;
 *   - `curved_paths` (H2): pointer paths of 10 or more samples that are not a
 *     straight, evenly stepped line;
 *   - `held_keys` (H3): trusted key presses held over 20 ms, and
 *     `varied_holds`, 1 when those holds were not all alike;
 *   - `overlapping_keys` (H4): cases of ordinary character keys held at once;
 *   - `touches_with_duration` (H5): touches down and up 30 ms or more apart,
 *     not at the exact center.
 *
 * The constraint-based agent indicators (D39; R07's G1 to G9):
 *   - `zero_holds` (G1), `fast_gaps` (G2: key gaps under 30 ms),
 *     `equal_intervals` (G3: the longest run agreeing within 2 ms),
 *     `collinear_steps` (G4: the longest run of equal, collinear steps),
 *     `clicks_without_travel` (G5), `center_clicks` (G6),
 *     `zero_press_clicks` (G7), `values_without_input` (G8),
 *     `early_actions` (G9).
 *
 * The wheel (D228; R07's H10, which rests on a typical range, not on a
 * physical constraint):
 *   - `wheel_steps`: trusted wheel events;
 *   - `varied_wheel_runs`: scroll runs of 8 or more wheel events, none more
 *     than 100 ms after the one before, whose steps took 5 or more different
 *     sizes, as a trackpad or a free-spinning wheel gives. A notched wheel
 *     gives equal steps and adds nothing here.
 *
 * Append only, as the qualifiers.
 */
export const SUMMARY_COUNTERS = [
  'pointer_moves',
  'clicks',
  'key_presses',
  'touches',
  'fields_changed',
  'device_rate_moves',
  'curved_paths',
  'held_keys',
  'varied_holds',
  'overlapping_keys',
  'touches_with_duration',
  'zero_holds',
  'fast_gaps',
  'equal_intervals',
  'collinear_steps',
  'clicks_without_travel',
  'center_clicks',
  'zero_press_clicks',
  'values_without_input',
  'early_actions',
  'wheel_steps',
  'varied_wheel_runs',
] as const;
export type SummaryCounter = (typeof SUMMARY_COUNTERS)[number];

/** The largest count a summary carries; a larger one is refused, not clipped. */
export const SUMMARY_COUNT_MAX = 100_000;

/** The most segments in one page view's summary. */
export const SUMMARY_MAX_SEGMENTS = 32;

/**
 * The few browser-state signals whose flag is a word, not true or false,
 * and the words each may be. Every other state signal is a boolean.
 */
export const STATE_TOKENS: Readonly<Partial<Record<string, readonly string[]>>> = {
  navigation_type: ['navigate', 'reload', 'back_forward', 'prerender'],
  // The deferred part's surfaces (plan 05 D7; D82): each reduced to a class,
  // never a string, a value or a hash of the surface.
  webgl_renderer: ['hardware', 'software', 'unavailable'],
  media_pointer_hover: ['fine', 'coarse', 'none'],
  // Browser origin markers (plan 19 C6; D313): which product's named globals were present, if any.
  browser_origin_markers: ['chatgpt_webmcp', 'brave', 'none'],
};

/** The state signals each mode may send (D160). */
export const MODE_STATE_SIGNALS: Readonly<Record<TagMode, readonly string[]>> = {
  protection: PROTECTION_SIGNALS,
  measurement: MEASUREMENT_SIGNALS,
};

export type StateValue = boolean | string;

export interface SummarySegment {
  /** Its place in the page view, from 0. */
  index: number;
  boundary: BrowserSegmentBoundary;
  /** The qualifiers observed, as bits (`SUMMARY_QUALIFIERS`). */
  qualifiers: number;
  /** The counters observed; an absent counter is 0. */
  counts: Partial<Record<SummaryCounter, number>>;
}

/**
 * The longest a tag says it began listening after its page view started
 * (10 minutes); a later start is sent as this.
 */
export const LISTENING_AFTER_MAX_MS = 600_000;

export interface TagSummary {
  version: typeof SUMMARY_VERSION;
  mode: TagMode;
  state: Readonly<Record<string, StateValue>>;
  segments: SummarySegment[];
  /**
   * How long after the page view started the tag began listening to input,
   * in milliseconds (plan 08 E1, the review's question 3): on a full load,
   * the time from the page's own start to the tag's. A fact about the tag,
   * never about a person's input: a tag that starts late sends a summary
   * that looks whole and is not, and without this "nothing was typed" and
   * "it was typed before I was listening" read alike. Measurement mode
   * only. Absent from a tag that does not send it, which says nothing.
   */
  listeningAfter?: number;
}

/** Why a summary was refused: the path to the first bad part, and what was wrong. */
export interface SummaryProblem {
  path: string;
  problem:
    | 'wrong_type'
    | 'unknown_field'
    | 'unsupported_version'
    | 'not_in_mode'
    | 'out_of_range'
    | 'too_many'
    | 'out_of_order';
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isCount(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= SUMMARY_COUNT_MAX;
}

const ALL_QUALIFIER_BITS = (1 << SUMMARY_QUALIFIERS.length) - 1;

/** The qualifiers' bits from their names. */
export function qualifierBits(names: readonly SummaryQualifier[]): number {
  let bits = 0;
  for (const n of names) {
    bits |= 1 << SUMMARY_QUALIFIERS.indexOf(n);
  }
  return bits;
}

/** The qualifiers' names from their bits, in list order. */
export function qualifierNames(bits: number): SummaryQualifier[] {
  return SUMMARY_QUALIFIERS.filter((_, i) => (bits & (1 << i)) !== 0);
}

const bad = (path: string, problem: SummaryProblem['problem']) =>
  ({ ok: false, path, problem }) as const;

function readSegment(
  raw: unknown,
  at: string
): { ok: true; segment: SummarySegment } | ({ ok: false } & SummaryProblem) {
  if (!isPlainObject(raw)) {
    return bad(at, 'wrong_type');
  }
  const counts: Partial<Record<SummaryCounter, number>> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (k === 'index' || k === 'boundary' || k === 'qualifiers') {
      continue;
    }
    if (!(SUMMARY_COUNTERS as readonly string[]).includes(k)) {
      return bad(`${at}.${k}`, 'unknown_field');
    }
    if (typeof v !== 'number') {
      return bad(`${at}.${k}`, 'wrong_type');
    }
    if (!isCount(v)) {
      return bad(`${at}.${k}`, 'out_of_range');
    }
    if (v > 0) {
      counts[k as SummaryCounter] = v;
    }
  }
  if (!isCount(raw.index)) {
    return bad(`${at}.index`, raw.index === undefined ? 'wrong_type' : 'out_of_range');
  }
  if (!(BROWSER_SEGMENT_BOUNDARIES as readonly unknown[]).includes(raw.boundary)) {
    return bad(`${at}.boundary`, 'wrong_type');
  }
  const q = raw.qualifiers ?? 0;
  if (typeof q !== 'number' || !Number.isInteger(q)) {
    return bad(`${at}.qualifiers`, 'wrong_type');
  }
  if (q < 0 || (q & ~ALL_QUALIFIER_BITS) !== 0) {
    return bad(`${at}.qualifiers`, 'out_of_range');
  }
  return {
    ok: true,
    segment: {
      index: raw.index,
      boundary: raw.boundary as BrowserSegmentBoundary,
      qualifiers: q,
      counts,
    },
  };
}

/**
 * Reads a summary already parsed from JSON. Strict: an unknown field, a
 * string where a count belongs, a list where a flag belongs, a state signal
 * outside the mode's list or any input in protection mode refuses the whole
 * summary, so a raw value has nowhere to hide. Returns a fresh copy.
 */
export function readSummary(
  input: unknown
): { ok: true; summary: TagSummary } | ({ ok: false } & SummaryProblem) {
  if (!isPlainObject(input)) {
    return bad('', 'wrong_type');
  }
  for (const k of Object.keys(input)) {
    if (!['version', 'mode', 'state', 'segments', 'listeningAfter'].includes(k)) {
      return bad(k, 'unknown_field');
    }
  }
  if (input.version !== SUMMARY_VERSION) {
    return bad('version', 'unsupported_version');
  }
  if (!(TAG_MODES as readonly unknown[]).includes(input.mode)) {
    return bad('mode', 'wrong_type');
  }
  const mode = input.mode as TagMode;
  const allowed = MODE_STATE_SIGNALS[mode];
  const rawState = input.state ?? {};
  if (!isPlainObject(rawState)) {
    return bad('state', 'wrong_type');
  }
  const state: Record<string, StateValue> = {};
  for (const [k, v] of Object.entries(rawState)) {
    if (!allowed.includes(k)) {
      return bad(`state.${k}`, 'not_in_mode');
    }
    const tokens = STATE_TOKENS[k];
    if (tokens ? !(typeof v === 'string' && tokens.includes(v)) : typeof v !== 'boolean') {
      return bad(`state.${k}`, 'wrong_type');
    }
    state[k] = v as StateValue;
  }
  const rawSegments = input.segments ?? [];
  if (!Array.isArray(rawSegments)) {
    return bad('segments', 'wrong_type');
  }
  if (mode === 'protection' && rawSegments.length > 0) {
    // Protection mode reads no input (D160).
    return bad('segments', 'not_in_mode');
  }
  const after = input.listeningAfter;
  if (after !== undefined) {
    if (mode === 'protection') {
      // It listens to no input, so it has no start to report.
      return bad('listeningAfter', 'not_in_mode');
    }
    if (typeof after !== 'number') {
      return bad('listeningAfter', 'wrong_type');
    }
    if (!Number.isInteger(after) || after < 0 || after > LISTENING_AFTER_MAX_MS) {
      return bad('listeningAfter', 'out_of_range');
    }
  }
  if (rawSegments.length > SUMMARY_MAX_SEGMENTS) {
    return bad('segments', 'too_many');
  }
  const segments: SummarySegment[] = [];
  for (const [i, raw] of rawSegments.entries()) {
    const r = readSegment(raw, `segments.${i}`);
    if (!r.ok) {
      return r;
    }
    const last = segments[segments.length - 1];
    if (last && r.segment.index <= last.index) {
      return bad(`segments.${i}.index`, 'out_of_order');
    }
    segments.push(r.segment);
  }
  return {
    ok: true,
    summary: {
      version: SUMMARY_VERSION,
      mode,
      state,
      segments,
      ...(after !== undefined ? { listeningAfter: after as number } : {}),
    },
  };
}

/** The summary as it travels: a segment's counters flattened beside its index. */
export function summaryFacts(summary: TagSummary): Record<string, unknown> {
  return {
    version: summary.version,
    mode: summary.mode,
    state: { ...summary.state },
    segments: summary.segments.map((s) => ({
      index: s.index,
      boundary: s.boundary,
      qualifiers: s.qualifiers,
      ...s.counts,
    })),
    ...(summary.listeningAfter !== undefined ? { listeningAfter: summary.listeningAfter } : {}),
  };
}
