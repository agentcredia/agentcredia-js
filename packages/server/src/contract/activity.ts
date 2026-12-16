// Copied from AgentCredia's contract (packages/contract/src/activity.ts) at release.
// Change it there, not here.

/**
 * Activity (D250; plan 16 C1, S13, S14): what an actor did on a page and how
 * long the page was shown, sent by the browser tag as events of the kind
 * `activity`. It is no interaction and no evidence: the engine never reads
 * it, and no result, count, bill, cap, policy or decision changes with it.
 *
 * An `activity` event names its session and its page view (`sessionId`,
 * `pageViewId`, both required) and no route of its own (it is its page
 * view's, D249). Its facts hold, each optional but not both absent:
 *
 *   - `actions`: the actions since the page view's last send, in the order
 *     they happened, at most 50 in one event; `actionsCapped: true` once the
 *     page view reached the tag's cap of 50 and later actions were dropped;
 *   - `pageTime`: the page view's times so far (S14): `visibleMs`, `openMs`,
 *     and `ended` on the page view's last send. Each time is capped at 24 hours;
 *   - `linkAddress: 'full'`, beside actions, when the page set the tag to keep
 *     a link's whole address (D398 point 11); absent, every link's address is
 *     cut to its origin and path.
 *
 * An action (D250 point 2):
 *
 *   - `type`: `click` (on a link, a button, a submit or reset input, an
 *     element with `role="button"`, or one the customer marked), `submit` (a
 *     form), `named` (the customer's code, `agentcredia('action', '<name>')`);
 *   - `atMs`: milliseconds from the page view's start, by the page's
 *     monotonic clock;
 *   - `name`: the customer's name for it (`data-ac-action`, or the call's),
 *     of a fixed shape; required on a `named` action;
 *   - what the tag reads of the element: its kind (`element`), its `id`, a
 *     form's `id` or `name` (`form`), its visible text (`text`, at most 200
 *     characters; none under `data-ac-text="off"`), and a link's address
 *     (`target`, an absolute http or https address): its origin and path,
 *     with no query and no fragment (D398 point 11, amending D250), unless
 *     the page set the tag to keep the whole address. The collector cuts a
 *     target that arrives with a query or fragment and no `linkAddress: 'full'`,
 *     so an address is kept whole only where the customer asked.
 *
 * Every value the tag read is hostile text (D99): length-limited here,
 * stripped of control characters by the envelope, rendered as text and never
 * as a link. A field's value, a file's name and a clipboard are never read.
 */

import type { FactValue, FieldProblem } from './envelope.js';

/** The facts keys activity travels under. */
export const ACTIONS_FACTS_KEY = 'actions';
export const ACTIONS_CAPPED_FACTS_KEY = 'actionsCapped';
export const PAGE_TIME_FACTS_KEY = 'pageTime';
export const LINK_ADDRESS_FACTS_KEY = 'linkAddress';
/** Every facts key that belongs to activity, and to no other kind of event. */
export const ACTIVITY_FACTS_KEYS = [
  ACTIONS_FACTS_KEY,
  ACTIONS_CAPPED_FACTS_KEY,
  PAGE_TIME_FACTS_KEY,
  LINK_ADDRESS_FACTS_KEY,
] as const;

/** The kinds of action. */
export const ACTION_TYPES = ['click', 'submit', 'named'] as const;
export type ActionType = (typeof ACTION_TYPES)[number];

/** The kinds of element an action is read from. */
export const ACTION_ELEMENTS = ['link', 'button', 'input', 'other'] as const;
export type ActionElement = (typeof ACTION_ELEMENTS)[number];

/** The most actions one `activity` event holds; the collector refuses more. */
export const ACTIONS_PER_EVENT_MAX = 50;
/** The most actions the tag keeps for one page view; past it, `actionsCapped` (D250). */
export const ACTIONS_PER_PAGE_VIEW_MAX = 50;
/** The longest text read of an element (its visible text, a button input's label). */
export const ACTION_TEXT_MAX = 200;
/** The longest element ID and form name kept. */
export const ACTION_ID_MAX = 128;
/** The longest link target kept: the envelope's longest string in facts. */
export const ACTION_TARGET_MAX = 1024;
/** The longest time kept, for `atMs` and page time: 24 hours. */
export const PAGE_TIME_MAX_MS = 86_400_000;

/** A name the customer gives an action: lower case letters, digits, `_`, `.`, `:` and `-`, up to 64. */
export const ACTION_NAME_PATTERN = /^[a-z0-9_.:-]{1,64}$/;

export function isActionName(value: unknown): value is string {
  return typeof value === 'string' && ACTION_NAME_PATTERN.test(value);
}

/** The tag's capture setting (S13): named actions only, named and automatic, or none. */
export const ACTIVITY_CAPTURES = ['auto', 'named', 'off'] as const;
export type ActivityCapture = (typeof ACTIVITY_CAPTURES)[number];
/** The default (D250): `auto`. */
export const DEFAULT_ACTIVITY_CAPTURE: ActivityCapture = 'auto';

export function readActivityCapture(value: unknown): ActivityCapture | null {
  return typeof value === 'string' && (ACTIVITY_CAPTURES as readonly string[]).includes(value)
    ? (value as ActivityCapture)
    : null;
}

/**
 * How much of a clicked link's address the tag keeps (D398 point 11, amending
 * D250): `path`, the default, its origin and path, never its query or
 * fragment; `full`, the whole address, for a customer who asks.
 */
export const LINK_ADDRESS_SETTINGS = ['path', 'full'] as const;
export type LinkAddressSetting = (typeof LINK_ADDRESS_SETTINGS)[number];
/** The default (D398 point 11): `path`. */
export const DEFAULT_LINK_ADDRESS: LinkAddressSetting = 'path';

export function readLinkAddressSetting(value: unknown): LinkAddressSetting | null {
  return typeof value === 'string' && (LINK_ADDRESS_SETTINGS as readonly string[]).includes(value)
    ? (value as LinkAddressSetting)
    : null;
}

/**
 * An address cut to its origin and path: everything from its first `?` or
 * `#` dropped. An address `readActionTarget` takes has neither before its
 * path, so what is left is its scheme, host and path.
 */
export function linkAddressPath(address: string): string {
  const at = address.search(/[?#]/);
  return at < 0 ? address : address.slice(0, at);
}

/** The attributes the customer marks a page with. */
export const ACTIVITY_ATTRIBUTES = {
  /** On the tag's script: the capture setting. */
  capture: 'data-actions',
  /** On an element or a form: the customer's name for its action. */
  action: 'data-ac-action',
  /** On an element or any ancestor, set to `off`: no text is sent for it. */
  text: 'data-ac-text',
} as const;
/** The value of `data-ac-text` that sends no text. */
export const ACTION_TEXT_OFF = 'off';
/** The page's call that names an action: `agentcredia('action', '<name>')`. */
export const ACTION_COMMAND = 'action';

/** One action, as read. */
export interface ActivityAction {
  type: ActionType;
  atMs: number;
  name?: string;
  element?: ActionElement;
  id?: string;
  form?: string;
  text?: string;
  target?: string;
}

/** A page view's times so far (S14). */
export interface PageTime {
  visibleMs: number;
  openMs: number;
  ended: boolean;
}

/** An `activity` event's facts, as read. */
export interface ActivityFacts {
  actions: ActivityAction[];
  actionsCapped: boolean;
  pageTime: PageTime | null;
  /** `full` only when the page set the tag to keep a link's whole address; absent, `path`. */
  linkAddress?: LinkAddressSetting;
}

export type ActivityRead =
  | { ok: true; activity: ActivityFacts }
  | { ok: false; path: string; problem: FieldProblem };

const ACTION_KEYS = new Set(['type', 'atMs', 'name', 'element', 'id', 'form', 'text', 'target']);
const PAGE_TIME_KEYS = new Set(['visibleMs', 'openMs', 'ended']);

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isTime = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= PAGE_TIME_MAX_MS;

function refuse(path: string, problem: FieldProblem): ActivityRead {
  return { ok: false, path, problem };
}

/** An absolute http or https address: a scheme, a host, and no space or control character. */
const TARGET_PATTERN = /^https?:\/\/[^\s/?#@]+(?:[/?#][^\s]*)?$/i;

/** A link's target: an absolute http or https address, as long as the envelope allows. */
export function readActionTarget(value: unknown): string | null {
  return typeof value === 'string' &&
    value.length <= ACTION_TARGET_MAX &&
    TARGET_PATTERN.test(value) &&
    ![...value].some((ch) => ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127)
    ? value
    : null;
}

function readText(
  a: Record<string, unknown>,
  key: string,
  max: number,
  at: string
): { value?: string } | ActivityRead {
  const v = a[key];
  if (v === undefined) {
    return {};
  }
  if (typeof v !== 'string') {
    return refuse(`${at}.${key}`, 'wrong_type');
  }
  if (v.length > max) {
    return refuse(`${at}.${key}`, 'too_long');
  }
  return v.length > 0 ? { value: v } : {};
}

function readAction(
  raw: unknown,
  at: string,
  linkAddress: LinkAddressSetting
): { action: ActivityAction } | ActivityRead {
  if (!isRecord(raw)) {
    return refuse(at, 'wrong_type');
  }
  for (const key of Object.keys(raw)) {
    if (!ACTION_KEYS.has(key)) {
      return refuse(`${at}.${key}`, 'unknown_field');
    }
  }
  if (raw.type === undefined) {
    return refuse(`${at}.type`, 'missing');
  }
  if (typeof raw.type !== 'string' || !(ACTION_TYPES as readonly string[]).includes(raw.type)) {
    return refuse(`${at}.type`, 'unknown_kind');
  }
  if (raw.atMs === undefined) {
    return refuse(`${at}.atMs`, 'missing');
  }
  if (!isTime(raw.atMs)) {
    return refuse(`${at}.atMs`, 'out_of_range');
  }
  const action: ActivityAction = { type: raw.type as ActionType, atMs: raw.atMs };
  if (raw.name !== undefined) {
    if (!isActionName(raw.name)) {
      return refuse(`${at}.name`, 'bad_character');
    }
    action.name = raw.name;
  } else if (action.type === 'named') {
    return refuse(`${at}.name`, 'missing');
  }
  if (raw.element !== undefined) {
    if (
      typeof raw.element !== 'string' ||
      !(ACTION_ELEMENTS as readonly string[]).includes(raw.element)
    ) {
      return refuse(`${at}.element`, 'unknown_kind');
    }
    action.element = raw.element as ActionElement;
  }
  for (const [key, max] of [
    ['id', ACTION_ID_MAX],
    ['form', ACTION_ID_MAX],
    ['text', ACTION_TEXT_MAX],
  ] as const) {
    const r = readText(raw, key, max, at);
    if ('ok' in r) {
      return r;
    }
    if (r.value !== undefined) {
      action[key] = r.value;
    }
  }
  if (raw.target !== undefined) {
    const target = readActionTarget(raw.target);
    if (target === null) {
      return refuse(
        `${at}.target`,
        typeof raw.target === 'string' && raw.target.length > ACTION_TARGET_MAX
          ? 'too_long'
          : 'wrong_type'
      );
    }
    // Kept whole only where the page asked (D398 point 11); else cut here,
    // whatever the sender did.
    action.target = linkAddress === 'full' ? target : linkAddressPath(target);
  }
  return { action };
}

function readPageTime(raw: unknown, at: string): { pageTime: PageTime } | ActivityRead {
  if (!isRecord(raw)) {
    return refuse(at, 'wrong_type');
  }
  for (const key of Object.keys(raw)) {
    if (!PAGE_TIME_KEYS.has(key)) {
      return refuse(`${at}.${key}`, 'unknown_field');
    }
  }
  for (const key of ['visibleMs', 'openMs'] as const) {
    if (raw[key] === undefined) {
      return refuse(`${at}.${key}`, 'missing');
    }
    if (!isTime(raw[key])) {
      return refuse(`${at}.${key}`, 'out_of_range');
    }
  }
  if (raw.ended !== undefined && typeof raw.ended !== 'boolean') {
    return refuse(`${at}.ended`, 'wrong_type');
  }
  return {
    pageTime: {
      visibleMs: raw.visibleMs as number,
      openMs: raw.openMs as number,
      ended: raw.ended === true,
    },
  };
}

/**
 * An `activity` event's facts, read exactly: its actions (at most 50, each of
 * its shape), whether the page view's cap was reached, and its page time;
 * refused with the envelope's problem codes and the path at fault, from
 * `facts`. An event with neither actions nor page time is refused. A link's
 * address is cut to its origin and path unless the facts say `linkAddress:
 * 'full'` (D398 point 11), which is kept only beside actions.
 */
export function readActivityFacts(facts: Record<string, unknown>): ActivityRead {
  const rawActions = facts[ACTIONS_FACTS_KEY];
  const rawCapped = facts[ACTIONS_CAPPED_FACTS_KEY];
  const rawTime = facts[PAGE_TIME_FACTS_KEY];
  const rawLink = facts[LINK_ADDRESS_FACTS_KEY];
  if (rawActions === undefined && rawTime === undefined) {
    return refuse(ACTIONS_FACTS_KEY, 'missing');
  }
  if (rawLink !== undefined && rawLink !== 'full') {
    return refuse(LINK_ADDRESS_FACTS_KEY, 'unknown_kind');
  }
  const linkAddress: LinkAddressSetting = rawLink === 'full' ? 'full' : 'path';
  const actions: ActivityAction[] = [];
  if (rawActions !== undefined) {
    if (!Array.isArray(rawActions)) {
      return refuse(ACTIONS_FACTS_KEY, 'wrong_type');
    }
    if (rawActions.length > ACTIONS_PER_EVENT_MAX) {
      return refuse(ACTIONS_FACTS_KEY, 'too_many');
    }
    for (const [i, raw] of rawActions.entries()) {
      const r = readAction(raw, `${ACTIONS_FACTS_KEY}.${i}`, linkAddress);
      if ('ok' in r) {
        return r;
      }
      actions.push(r.action);
    }
  }
  if (rawCapped !== undefined && rawCapped !== true) {
    return refuse(ACTIONS_CAPPED_FACTS_KEY, 'wrong_type');
  }
  let pageTime: PageTime | null = null;
  if (rawTime !== undefined) {
    const r = readPageTime(rawTime, PAGE_TIME_FACTS_KEY);
    if ('ok' in r) {
      return r;
    }
    pageTime = r.pageTime;
  }
  return {
    ok: true,
    activity: {
      actions,
      actionsCapped: rawCapped === true,
      pageTime,
      ...(linkAddress === 'full' && actions.length > 0 ? { linkAddress } : {}),
    },
  };
}

/** The facts an `activity` event carries, as written from what was read. */
export function activityFactsOf(a: ActivityFacts): Record<string, FactValue> {
  return {
    ...(a.actions.length > 0 ? { [ACTIONS_FACTS_KEY]: a.actions as unknown as FactValue } : {}),
    ...(a.actionsCapped ? { [ACTIONS_CAPPED_FACTS_KEY]: true } : {}),
    ...(a.pageTime ? { [PAGE_TIME_FACTS_KEY]: a.pageTime as unknown as FactValue } : {}),
    ...(a.linkAddress === 'full' && a.actions.length > 0
      ? { [LINK_ADDRESS_FACTS_KEY]: 'full' as FactValue }
      : {}),
  };
}
