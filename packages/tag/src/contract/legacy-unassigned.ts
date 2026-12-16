// Copied from AgentCredia's contract (packages/contract/src/legacy-unassigned.ts) at release.
// Change it there, not here.

/**
 * The old spelling of the class Unassigned, read for a while (plan 31, D392).
 *
 * Until 14 December 2026 the class was spelled `unknown`, its reason field
 * `unknownReason` (`unknown_reason` in a policy condition), a token's reason
 * claim `unknown` and a policy's fallback `onUnknown`. Nothing writes those
 * any more. What can still arrive in them: a result token issued in the five
 * minutes before a deploy, a policy body from an older page or SDK, a decision
 * answer during a deploy, a saved link with `class=unknown`.
 *
 * Each function here takes raw input before it is checked and returns it in
 * the new spelling, telling the listener once for each old spelling it read.
 * The evidence basis keeps `unknown` and is never touched: only the class, its
 * reason and the fallback are mapped. Plan 31 row H2 removes this module once
 * the listener has heard nothing for 7 days.
 */

/** Where an old spelling was read, for the counter (no values, D392). */
export type LegacyReadPlace = 'token' | 'policy' | 'answer' | 'class_filter' | 'stored';

type Listener = (place: LegacyReadPlace) => void;
let listener: Listener = () => {};

/**
 * Called once for each old spelling read. A service sets it to count
 * `legacy_unknown_read` by place, with the `[legacy-unknown]` log prefix.
 */
export function setLegacyReadListener(fn: Listener): void {
  listener = fn;
}

function heard(place: LegacyReadPlace): void {
  try {
    listener(place);
  } catch {
    // A failing counter never changes what is read.
  }
}

/**
 * Tells the listener of an old spelling read elsewhere: a saved address's
 * `where` condition, which `@agentcredia/shared/filters` upgrades itself.
 */
export function noteLegacyRead(place: LegacyReadPlace): void {
  heard(place);
}

/** The host's timers: the contract is built without Node's or the DOM's types. */
const timers = globalThis as unknown as {
  setInterval(fn: () => void, ms: number): unknown;
  clearInterval(handle: unknown): void;
};

/**
 * Counts the old spellings read, by place, and hands the counts to `flush`
 * once a period when there were any (plan 31 section 5 point 3). A service
 * logs them as `legacy_unknown_read` with the `[legacy-unknown]` prefix, so
 * a log metric counts them without a line for every read. Returns a stop
 * function; the timer never keeps a process alive.
 */
export function countLegacyReads(
  flush: (counts: Partial<Record<LegacyReadPlace, number>>) => void,
  everyMs = 60_000
): () => void {
  let counts: Partial<Record<LegacyReadPlace, number>> = {};
  setLegacyReadListener((place) => {
    counts[place] = (counts[place] ?? 0) + 1;
  });
  const timer = timers.setInterval(() => {
    if (Object.keys(counts).length === 0) {
      return;
    }
    const out = counts;
    counts = {};
    try {
      flush(out);
    } catch {
      // A failing log never stops the count.
    }
  }, everyMs);
  (timer as { unref?: () => void }).unref?.();
  return () => {
    timers.clearInterval(timer);
    setLegacyReadListener(() => {});
  };
}

const OLD_CLASS = 'unknown';
const NEW_CLASS = 'unassigned';

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** A class value: `unknown` read as `unassigned`; anything else as it came. */
export function upgradeLegacyClass(
  value: unknown,
  place: LegacyReadPlace = 'class_filter'
): unknown {
  if (value === OLD_CLASS) {
    heard(place);
    return NEW_CLASS;
  }
  return value;
}

/** Renames one key of a copy, telling the listener, when the old key is there and the new is not. */
function renameKey(
  v: Record<string, unknown>,
  from: string,
  to: string,
  place: LegacyReadPlace
): Record<string, unknown> {
  if (!(from in v) || to in v) {
    return v;
  }
  heard(place);
  const out: Record<string, unknown> = {};
  for (const [k, val] of Object.entries(v)) {
    out[k === from ? to : k] = val;
  }
  return out;
}

/**
 * A token's result claims: class `unknown` and the reason claim `unknown`.
 * The `ruleSet` claim may say `unknown` (no rule set could be read) and the
 * basis may say `unknown`: neither is the class, so neither changes.
 */
export function upgradeLegacyTokenResult(v: unknown): unknown {
  if (!isRecord(v)) {
    return v;
  }
  let out = v;
  if (out.class === OLD_CLASS) {
    heard('token');
    out = { ...out, class: NEW_CLASS };
  }
  return renameKey(out, 'unknown', 'unassigned', 'token');
}

/** A decision answer or a stored result: class `unknown` and `unknownReason`. */
export function upgradeLegacyResultFields(v: unknown, place: LegacyReadPlace = 'answer'): unknown {
  if (!isRecord(v)) {
    return v;
  }
  let out = v;
  for (const key of ['class', 'actorClass']) {
    if (out[key] === OLD_CLASS) {
      heard(place);
      out = { ...out, [key]: NEW_CLASS };
    }
  }
  return renameKey(out, 'unknownReason', 'unassignedReason', place);
}

/** A condition, or a group of them, at any depth: the class field's values and the reason field's name. */
function upgradeConditions(v: unknown): unknown {
  if (Array.isArray(v)) {
    return v.map(upgradeConditions);
  }
  if (!isRecord(v)) {
    return v;
  }
  let out: Record<string, unknown> = {};
  for (const [k, val] of Object.entries(v)) {
    out[k] = typeof val === 'object' && val !== null ? upgradeConditions(val) : val;
  }
  if (out.field === 'unknown_reason') {
    heard('policy');
    out = { ...out, field: 'unassigned_reason' };
  }
  if (out.field === 'class') {
    if (out.value === OLD_CLASS) {
      heard('policy');
      out = { ...out, value: NEW_CLASS };
    }
    if (Array.isArray(out.values) && out.values.includes(OLD_CLASS)) {
      heard('policy');
      out = { ...out, values: out.values.map((x) => (x === OLD_CLASS ? NEW_CLASS : x)) };
    }
  }
  return out;
}

/** A policy body: `onUnknown` and the conditions of its `where` and its rules. */
export function upgradeLegacyPolicy(body: unknown): unknown {
  if (!isRecord(body)) {
    return body;
  }
  const out = renameKey(body, 'onUnknown', 'onUnassigned', 'policy');
  return {
    ...out,
    ...('where' in out ? { where: upgradeConditions(out.where) } : {}),
    ...('rules' in out ? { rules: upgradeConditions(out.rules) } : {}),
  };
}
