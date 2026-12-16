/**
 * Actions (D250 point 2; plan 16 C5, S13): what an actor did on a page, in
 * measurement mode only. Protection mode never starts this, and so adds no
 * listener for it (D160).
 *
 *   - A **click** on something that acts: a link, a button, a submit, reset
 *     or button input, an element with `role="button"`, or one the customer
 *     marked (`data-ac-action`). A click anywhere else is no action.
 *   - A **submit**: a form, natively or by script (`requestSubmit`).
 *   - A **named** action: the page's call, `agentcredia('action', '<name>')`.
 *
 * With `named`, only what the customer named: a marked element or form, and
 * the page's call. With `off`, nothing. `auto` (the default) records both.
 *
 * Of an element the tag reads its kind, its `id`, a form's `id` or `name`,
 * its visible text (whitespace collapsed, at most 200 characters; a button
 * input's label), none under `data-ac-text="off"` on it or an ancestor, and
 * a link's address as the page resolves it: its origin and path, never its
 * query or fragment, unless the page set `data-link-address="full"` (D398
 * point 11, amending D250). Never a field's value, a
 * file's name or a clipboard. `atMs` is from the page view's start, by the
 * page's own clock.
 *
 * At most 50 actions a page view; past them, the cap's mark. They wait for
 * the page's next send to the collector (`take`), never one request a click;
 * a submit asks for a send at once.
 */

import {
  ACTION_ID_MAX,
  ACTION_TEXT_MAX,
  ACTION_TEXT_OFF,
  ACTIONS_PER_PAGE_VIEW_MAX,
  ACTIVITY_ATTRIBUTES,
  PAGE_TIME_MAX_MS,
  isActionName,
  linkAddressPath,
  readActionTarget,
  type ActionElement,
  type ActivityAction,
  type ActivityCapture,
  type LinkAddressSetting,
} from './contract/index.js';

import type { Life } from './life.js';

/** What can be clicked to act: the selector a click's target is matched against. */
const ACTS = `a[href],button,input[type=submit],input[type=reset],input[type=button],[role=button],[${ACTIVITY_ATTRIBUTES.action}]`;
const NAMED = `[${ACTIVITY_ATTRIBUTES.action}]`;
/** A click's name is its element's or an ancestor's, never a form's: a form's names its submit. */
const NAMED_CLICK = `${NAMED}:not(form)`;

export interface Actions {
  /** The actions since the last send, and whether the cap was reached since; null when none. */
  take(): { actions: ActivityAction[]; capped: boolean } | null;
  /** The page's call: an action the customer names. */
  named(name: unknown): void;
  /** A new page view: its clock starts now, its count from nought. */
  newPageView(): void;
  /** The current page view's actions so far, for the debug panel. */
  list(): readonly ActivityAction[];
}

/** Whitespace collapsed and trimmed, cut to the length kept. */
export function collapse(text: string | null | undefined, max: number): string | undefined {
  const t = (text ?? '').replace(/\s+/g, ' ').trim();
  return t ? t.slice(0, max) : undefined;
}

/** The kind of element an action is read from. */
export function elementKind(tag: string): ActionElement {
  const t = tag.toLowerCase();
  return t === 'a' ? 'link' : t === 'button' ? 'button' : t === 'input' ? 'input' : 'other';
}

/** The customer's name for an action, when it has one of the fixed shape. */
function nameOf(el: Element | null, selector: string): string | undefined {
  const name = el?.closest(selector)?.getAttribute(ACTIVITY_ATTRIBUTES.action);
  return isActionName(name) ? name : undefined;
}

/** True when the element or an ancestor says its text is not to be sent. */
function textOff(el: Element): boolean {
  return el.closest(`[${ACTIVITY_ATTRIBUTES.text}="${ACTION_TEXT_OFF}"]`) !== null;
}

/** What the tag reads of a clicked element (D250 point 2). */
function readElement(
  el: Element,
  linkAddress: LinkAddressSetting
): Omit<ActivityAction, 'type' | 'atMs'> {
  const out: Omit<ActivityAction, 'type' | 'atMs'> = { element: elementKind(el.tagName) };
  const name = nameOf(el, NAMED_CLICK);
  if (name) {
    out.name = name;
  }
  const id = collapse(el.id, ACTION_ID_MAX);
  if (id) {
    out.id = id;
  }
  if (!textOff(el)) {
    const input = el as HTMLInputElement;
    // A button input's label is its value; a field's value is never read.
    const text =
      out.element === 'input'
        ? collapse(input.value, ACTION_TEXT_MAX)
        : collapse((el as HTMLElement).innerText, ACTION_TEXT_MAX);
    if (text) {
      out.text = text;
    }
  }
  if (out.element === 'link') {
    // Cut before it is read, so a long query never costs the path (D398 point 11).
    const href = (el as HTMLAnchorElement).href;
    const target = readActionTarget(linkAddress === 'full' ? href : linkAddressPath(href));
    if (target) {
      out.target = target;
    }
  }
  return out;
}

export function startActions(
  w: Window,
  capture: ActivityCapture,
  life: Life,
  onSubmit: () => void,
  linkAddress: LinkAddressSetting = 'path',
  now: () => number = () => w.performance.now()
): Actions {
  let start = now();
  let count = 0;
  let capped = false;
  let cappedSent = true;
  let pending: ActivityAction[] = [];
  let all: ActivityAction[] = [];

  const record = (a: Omit<ActivityAction, 'atMs'>): void => {
    if (capture === 'off') {
      return;
    }
    if (count >= ACTIONS_PER_PAGE_VIEW_MAX) {
      if (!capped) {
        capped = true;
        cappedSent = false;
      }
      return;
    }
    count += 1;
    const action = {
      ...a,
      atMs: Math.min(PAGE_TIME_MAX_MS, Math.max(0, Math.round(now() - start))),
    } as ActivityAction;
    pending.push(action);
    all.push(action);
  };

  if (capture !== 'off') {
    life.listen(
      w.document,
      'click',
      (e: Event) => {
        const target = e.target instanceof Element ? e.target : null;
        const el = target?.closest(capture === 'named' ? NAMED_CLICK : ACTS) ?? null;
        if (el) {
          record({ type: 'click', ...readElement(el, linkAddress) });
        }
      },
      { capture: true, passive: true }
    );
    life.listen(
      w.document,
      'submit',
      (e: Event) => {
        const form = e.target instanceof Element ? e.target : null;
        if (!form) {
          return;
        }
        const name = form.getAttribute(ACTIVITY_ATTRIBUTES.action);
        const named = isActionName(name) ? name : undefined;
        if (capture === 'named' && !named) {
          return;
        }
        const label = collapse(form.getAttribute('id') ?? form.getAttribute('name'), ACTION_ID_MAX);
        record({
          type: 'submit',
          element: 'other',
          ...(named ? { name: named } : {}),
          ...(label ? { form: label } : {}),
        });
        // A submit leaves at once, with keepalive, as every send does.
        onSubmit();
      },
      { capture: true, passive: true }
    );
  }

  return {
    take() {
      const capMark = capped && !cappedSent;
      if (pending.length === 0 && !capMark) {
        return null;
      }
      const out = { actions: pending, capped: capMark };
      pending = [];
      cappedSent = true;
      return out;
    },
    named(name) {
      if (isActionName(name)) {
        record({ type: 'named', name });
      }
    },
    newPageView() {
      start = now();
      count = 0;
      capped = false;
      cappedSent = true;
      pending = [];
      all = [];
    },
    list: () => all,
  };
}
