/**
 * The summary of a page view's input (plan 05 D4; D20, D21, D38, D39, D41,
 * D106, S7): counters and flags computed in the browser, cut into segments.
 *
 * What leaves the page is `TagSummary` (the contract's shape): per segment,
 * counts and qualifier bits, nothing else. Positions, times and field values
 * are read to compute the counts and kept in memory only for as long as a
 * count needs them (a movement, a key held, a field focused, a scroll run);
 * none is ever put in a send (D20, D106). Only the engine turns counts into
 * facts (D36), so the thresholds below are the indicators' own definitions
 * (D38, D228, R07), not a judgement.
 *
 * Segments start at the page view (`page_load`), when the window gets focus
 * back (`focus_change`), at the first field of a form (`form_start`) and at
 * a form's submit (`form_submit`), at most 32 a page view (D41).
 *
 * Each evidence send carries the page view's summary so far; a later one of
 * the same page view replaces an earlier one.
 */

import {
  LISTENING_AFTER_MAX_MS,
  SUMMARY_COUNT_MAX,
  SUMMARY_MAX_SEGMENTS,
  SUMMARY_QUALIFIERS,
  SUMMARY_VERSION,
  type BrowserSegmentBoundary,
  type SummaryCounter,
  type SummaryQualifier,
  type TagSummary,
} from './contract/index.js';

import type { Life } from './life.js';

interface Segment {
  boundary: BrowserSegmentBoundary;
  counts: Partial<Record<SummaryCounter, number>>;
  qualifiers: number;
}

/** A movement: pointer samples with no gap over 100 ms. */
interface Movement {
  xs: number[];
  ys: number[];
  coalesced: number;
  lastT: number;
}

export interface InputSummary {
  /** The page view's summary so far. */
  summary(): TagSummary;
  /** True when anything was counted since the last `summary()`. */
  changed(): boolean;
  /** A number that grows with every count: activity since a moment is a larger one. */
  revision(): number;
  /** True while a form of this page view is being filled (started, not submitted). */
  filling(): boolean;
  /** A page view starts: its first segment, with the qualifiers of how it began. */
  newPageView(how: { restored?: boolean }): void;
}

const MOVEMENT_GAP_MS = 100;
const MAX_SAMPLES = 200;
/** A varied scroll run (D228): this many wheel steps, of this many different sizes. */
const WHEEL_RUN_STEPS = 8;
const WHEEL_RUN_SIZES = 5;

const isField = (
  el: EventTarget | null
): el is HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement =>
  el instanceof HTMLInputElement ||
  el instanceof HTMLTextAreaElement ||
  el instanceof HTMLSelectElement;

export function startInputSummary(
  w: Window,
  page: { prerendered: boolean; inFrame: boolean; onActivity?: () => void },
  life: Life
): InputSummary {
  const doc = w.document;
  let segments: Segment[] = [];
  let changed = false;
  let revision = 0;
  let toldAt = -Infinity;
  let formsStarted = new WeakSet<object>();

  const bit = (q: SummaryQualifier) => 1 << SUMMARY_QUALIFIERS.indexOf(q);
  const current = () => segments[segments.length - 1];
  const segment = (boundary: BrowserSegmentBoundary, qualifiers = 0): void => {
    if (segments.length >= SUMMARY_MAX_SEGMENTS) {
      return;
    }
    segments.push({
      boundary,
      counts: {},
      qualifiers: qualifiers | (page.inFrame ? bit('frame') : 0),
    });
    changed = true;
  };
  // Nothing is counted before the page view starts (a prerendered page).
  const add = (c: SummaryCounter, n = 1): void => {
    const seg = current();
    if (!seg) {
      return;
    }
    const counts = seg.counts;
    counts[c] = Math.min(SUMMARY_COUNT_MAX, (counts[c] ?? 0) + n);
    changed = true;
    revision += 1;
    // Told at most every 250 ms (pointer moves come at the device's rate).
    const t = w.performance.now();
    if (page.onActivity && t - toldAt >= 250) {
      toldAt = t;
      page.onActivity();
    }
  };
  const atLeast = (c: SummaryCounter, v: number): void => {
    const seg = current();
    if (!seg) {
      return;
    }
    const counts = seg.counts;
    if (v > (counts[c] ?? 0)) {
      counts[c] = Math.min(SUMMARY_COUNT_MAX, v);
      changed = true;
    }
  };
  const qualify = (q: SummaryQualifier): void => {
    const seg = current();
    if (seg) {
      seg.qualifiers |= bit(q);
      changed = true;
    }
  };

  // --- pointer ---------------------------------------------------------------
  let movement: Movement | null = null;
  let stepRun = 1;
  let lastStep: { dx: number; dy: number; len: number } | null = null;
  let last = { x: -1, y: -1, moves: 0 };
  let pressedAt = -1;
  let touchStart: { t: number } | null = null;

  const endMovement = (): void => {
    const m = movement;
    movement = null;
    lastStep = null;
    stepRun = 1;
    if (!m || m.xs.length < 10) {
      return;
    }
    // H2: a path of 10 or more samples that is not a straight, evenly stepped line.
    const n = m.xs.length;
    const x0 = m.xs[0]!;
    const y0 = m.ys[0]!;
    const dx = m.xs[n - 1]! - x0;
    const dy = m.ys[n - 1]! - y0;
    const len = Math.hypot(dx, dy) || 1;
    let deviation = 0;
    const steps: number[] = [];
    for (let i = 1; i < n; i++) {
      deviation = Math.max(deviation, Math.abs((m.xs[i]! - x0) * dy - (m.ys[i]! - y0) * dx) / len);
      steps.push(Math.hypot(m.xs[i]! - m.xs[i - 1]!, m.ys[i]! - m.ys[i - 1]!));
    }
    const mean = steps.reduce((a, b) => a + b, 0) / steps.length;
    const spread = Math.sqrt(steps.reduce((a, b) => a + (b - mean) ** 2, 0) / steps.length);
    if (deviation > 2 || spread > 1) {
      add('curved_paths');
    }
  };

  life.listen(
    w,
    'pointermove',
    (e: PointerEvent) => {
      if (!e.isTrusted) {
        return;
      }
      add('pointer_moves');
      if (!movement || e.timeStamp - movement.lastT > MOVEMENT_GAP_MS) {
        endMovement();
        movement = { xs: [], ys: [], coalesced: 0, lastT: e.timeStamp };
      }
      const m = movement;
      m.lastT = e.timeStamp;
      // H1: trusted moves that each carried two or more coalesced samples, the most in one movement.
      if ((e.getCoalescedEvents?.().length ?? 0) >= 2) {
        m.coalesced += 1;
        atLeast('device_rate_moves', m.coalesced);
      }
      // G4: the longest run of equal, collinear steps over 3 px.
      if (m.xs.length > 0) {
        const sx = e.clientX - m.xs[m.xs.length - 1]!;
        const sy = e.clientY - m.ys[m.ys.length - 1]!;
        const slen = Math.hypot(sx, sy);
        if (
          slen > 3 &&
          lastStep &&
          Math.abs(slen - lastStep.len) <= 0.5 &&
          Math.abs(sx * lastStep.dy - sy * lastStep.dx) <= 0.5 * slen
        ) {
          stepRun += 1;
          atLeast('collinear_steps', stepRun);
        } else {
          stepRun = 1;
        }
        lastStep = slen > 3 ? { dx: sx, dy: sy, len: slen } : null;
      }
      if (m.xs.length < MAX_SAMPLES) {
        m.xs.push(e.clientX);
        m.ys.push(e.clientY);
      }
      last = { x: e.clientX, y: e.clientY, moves: last.moves + 1 };
    },
    { passive: true }
  );

  // G9: when each element appeared, to tell an action faster than a reaction.
  const appeared = new WeakMap<Node, number>();
  if (typeof MutationObserver === 'function') {
    const observer = new MutationObserver((records) => {
      const t = w.performance.now();
      for (const r of records) {
        r.addedNodes.forEach((n) => appeared.set(n, t));
      }
    });
    observer.observe(doc.documentElement, { childList: true, subtree: true });
    life.onStop(() => observer.disconnect());
  }

  life.listen(
    w,
    'pointerdown',
    (e: PointerEvent) => {
      if (!e.isTrusted) {
        return;
      }
      endMovement();
      pressedAt = e.timeStamp;
      if (e.pointerType === 'touch') {
        qualify('touch');
        add('touches');
        touchStart = { t: e.timeStamp };
        return;
      }
      // G9: a press on an element within 100 ms of it appearing, from a pointer that was elsewhere.
      const target = e.target instanceof Element ? e.target : null;
      for (let n: Node | null = target; n; n = n.parentNode) {
        const t = appeared.get(n);
        if (t !== undefined) {
          const r = target!.getBoundingClientRect();
          const away = last.x < r.left || last.x > r.right || last.y < r.top || last.y > r.bottom;
          if (e.timeStamp - t <= 100 && away) {
            add('early_actions');
          }
          break;
        }
      }
    },
    { passive: true }
  );

  life.listen(
    w,
    'pointerup',
    (e: PointerEvent) => {
      if (!e.isTrusted) {
        return;
      }
      if (e.pointerType === 'touch' && touchStart) {
        // H5: a touch with duration, not at the exact center.
        const r = e.target instanceof Element ? e.target.getBoundingClientRect() : null;
        const centered =
          r !== null &&
          Math.abs(e.clientX - (r.left + r.width / 2)) <= 1 &&
          Math.abs(e.clientY - (r.top + r.height / 2)) <= 1;
        if (e.timeStamp - touchStart.t >= 30 && !centered) {
          add('touches_with_duration');
        }
        touchStart = null;
      } else if (pressedAt >= 0 && e.timeStamp - pressedAt <= 2) {
        // G7: released within 2 ms of the press.
        add('zero_press_clicks');
      }
      pressedAt = -1;
    },
    { passive: true }
  );

  life.listen(
    w,
    'click',
    (e: MouseEvent) => {
      if (!e.isTrusted) {
        return;
      }
      add('clicks');
      // A click from the keyboard (Enter or Space on a control).
      if (e.detail === 0) {
        qualify('keyboard_activation');
        return;
      }
      // G5: far from where the pointer last was, with at most one move between.
      if (
        last.x >= 0 &&
        Math.hypot(e.clientX - last.x, e.clientY - last.y) > 50 &&
        last.moves <= 1
      ) {
        add('clicks_without_travel');
      }
      // G6: within 1 px of the center of a target at least 24 px across.
      if (e.target instanceof Element) {
        const r = e.target.getBoundingClientRect();
        if (
          r.width >= 24 &&
          r.height >= 24 &&
          Math.abs(e.clientX - (r.left + r.width / 2)) <= 1 &&
          Math.abs(e.clientY - (r.top + r.height / 2)) <= 1
        ) {
          add('center_clicks');
        }
      }
      last = { x: e.clientX, y: e.clientY, moves: 0 };
    },
    { passive: true }
  );

  // --- wheel -------------------------------------------------------------------
  // D228 (R07's H10): a scroll run is wheel events with no gap over 100 ms. It
  // is counted once, when it has 8 steps of 5 different sizes: a trackpad's or
  // a free wheel's, where a notched wheel gives equal steps. A step's size is
  // kept only until its run is counted or ends, and is never sent.
  let run: { n: number; sizes: Set<number> | null; lastT: number } | null = null;
  life.listen(
    w,
    'wheel',
    (e: WheelEvent) => {
      if (!e.isTrusted) {
        return;
      }
      add('wheel_steps');
      if (!run || e.timeStamp - run.lastT > MOVEMENT_GAP_MS) {
        run = { n: 0, sizes: new Set(), lastT: 0 };
      }
      const r = run;
      r.lastT = e.timeStamp;
      r.n += 1;
      if (r.sizes) {
        r.sizes.add(Math.round(Math.max(Math.abs(e.deltaX), Math.abs(e.deltaY))));
        if (r.n >= WHEEL_RUN_STEPS && r.sizes.size >= WHEEL_RUN_SIZES) {
          r.sizes = null;
          add('varied_wheel_runs');
        }
      }
    },
    { passive: true }
  );

  // --- keys --------------------------------------------------------------------
  const down = new Map<string, number>();
  let lastKeyAt = -1;
  let lastGap = -1;
  let gapRun = 1;
  const holds = new Set<number>();
  let composing = false;

  life.listen(
    w,
    'keydown',
    (e: KeyboardEvent) => {
      if (!e.isTrusted || e.repeat) {
        return;
      }
      add('key_presses');
      markCaused(e.target);
      if (composing || e.isComposing) {
        return;
      }
      const t = e.timeStamp;
      // A character key: one character long. Its value is never kept.
      const isChar = e.key.length === 1;
      if (isChar) {
        // H4: ordinary character keys held at once.
        for (const [code] of down) {
          if (code !== e.code) {
            add('overlapping_keys');
            break;
          }
        }
      }
      down.set(e.code, t);
      if (lastKeyAt >= 0) {
        const gap = t - lastKeyAt;
        // G2: gaps under the human floor.
        if (gap < 30) {
          add('fast_gaps');
        }
        // G3: the longest run of intervals agreeing within 2 ms.
        if (lastGap >= 0 && Math.abs(gap - lastGap) <= 2) {
          gapRun += 1;
          atLeast('equal_intervals', gapRun);
        } else {
          gapRun = 1;
        }
        lastGap = gap;
      }
      lastKeyAt = t;
    },
    { passive: true }
  );

  life.listen(
    w,
    'keyup',
    (e: KeyboardEvent) => {
      if (!e.isTrusted) {
        return;
      }
      const at = down.get(e.code);
      down.delete(e.code);
      if (at === undefined || composing || e.isComposing) {
        return;
      }
      const held = e.timeStamp - at;
      if (held < 1) {
        // G1: a key with no hold at all.
        add('zero_holds');
      } else if (held > 20) {
        // H3: keys held with variation.
        add('held_keys');
        holds.add(Math.round(held));
        if (holds.size > 1) {
          atLeast('varied_holds', 1);
        }
      }
    },
    { passive: true }
  );

  // --- fields ------------------------------------------------------------------
  // Per focused field: whether a key, paste, drop, composition or autofill
  // changed it, and its value at focus to compare with (never sent).
  const fields = new WeakMap<Element, { caused: boolean; at: string }>();
  let changedFields = new WeakSet<Element>();
  function markCaused(target: EventTarget | null): void {
    if (target instanceof Element) {
      const f = fields.get(target);
      if (f) {
        f.caused = true;
      }
    }
  }
  const autofilled = (el: Element): boolean => {
    for (const s of [':autofill', ':-webkit-autofill']) {
      try {
        if (el.matches(s)) {
          return true;
        }
      } catch {
        // A selector this browser does not know.
      }
    }
    return false;
  };

  life.listen(doc, 'focusin', (e) => {
    const el = e.target;
    if (!e.isTrusted || !isField(el)) {
      return;
    }
    fields.set(el, { caused: false, at: el.value });
    const form = el.form;
    if (form && !formsStarted.has(form)) {
      formsStarted.add(form);
      segment('form_start');
    }
  });
  for (const [name, q] of [
    ['paste', 'paste'],
    ['drop', null],
    ['compositionstart', 'input_method_editor'],
  ] as const) {
    life.listen(doc, name, (e) => {
      if (!e.isTrusted) {
        return;
      }
      if (name === 'compositionstart') {
        composing = true;
      }
      if (q) {
        qualify(q);
      }
      markCaused(e.target);
    });
  }
  life.listen(doc, 'compositionend', () => {
    composing = false;
  });
  life.listen(doc, 'input', (e) => {
    const el = e.target;
    if (!e.isTrusted || !isField(el)) {
      return;
    }
    const type = (e as InputEvent).inputType;
    if (type === 'insertReplacementText' || type === undefined || autofilled(el)) {
      qualify('autofill');
      markCaused(el);
    }
    if (!changedFields.has(el)) {
      changedFields.add(el);
      add('fields_changed');
    }
  });
  life.listen(doc, 'focusout', (e) => {
    const el = e.target;
    if (!e.isTrusted || !isField(el)) {
      return;
    }
    const f = fields.get(el);
    fields.delete(el);
    if (!f) {
      return;
    }
    if (autofilled(el)) {
      qualify('autofill');
      return;
    }
    // G8: a field's value changed with no key, paste, drop, composition or autofill.
    if (el.value !== f.at && !f.caused) {
      add('values_without_input');
    }
  });
  life.listen(doc, 'submit', (e) => {
    if (e.isTrusted) {
      segment('form_submit');
    }
  });

  // --- focus ---------------------------------------------------------------------
  let blurred = false;
  life.listen(w, 'blur', () => {
    blurred = true;
  });
  life.listen(w, 'focus', () => {
    if (blurred) {
      blurred = false;
      segment('focus_change');
    }
  });

  let first = true;
  // How long after its page view started the tag began listening (the
  // review's question 3): on a full load, the time since the page's own
  // start. A route change, a restored page and a prerendered one start when
  // the tag is already here, so theirs is zero.
  let listeningAfter = 0;
  const newPageView = (how: { restored?: boolean }): void => {
    // Stopped (input rules off, row F5, or the tag stopped): nothing more.
    if (life.stopped()) {
      return;
    }
    endMovement();
    // Only the page view the page was prerendered for began that way.
    const prerendered = first && page.prerendered;
    listeningAfter =
      first && !prerendered && !how.restored
        ? Math.min(LISTENING_AFTER_MAX_MS, Math.max(0, Math.round(w.performance.now())))
        : 0;
    first = false;
    segments = [];
    formsStarted = new WeakSet();
    changedFields = new WeakSet();
    holds.clear();
    down.clear();
    lastKeyAt = -1;
    lastGap = -1;
    gapRun = 1;
    last = { x: -1, y: -1, moves: 0 };
    run = null;
    segment(
      'page_load',
      (prerendered ? bit('prerender') : 0) | (how.restored ? bit('restored_page') : 0)
    );
  };

  return {
    summary() {
      changed = false;
      if (life.stopped()) {
        // No input once stopped (row F5): what was counted goes too.
        segments = [];
      }
      return {
        version: SUMMARY_VERSION,
        mode: 'measurement',
        state: {},
        segments: segments.map((s, index) => ({
          index,
          boundary: s.boundary,
          qualifiers: s.qualifiers,
          counts: { ...s.counts },
        })),
        // A fact about the tag's own start, sent with what it then counted.
        ...(segments.length > 0 ? { listeningAfter } : {}),
      };
    },
    changed: () => changed && !life.stopped(),
    revision: () => revision,
    filling: () => {
      const b = current()?.boundary;
      return (
        b === 'form_start' ||
        (b === 'focus_change' && segments.some((s) => s.boundary === 'form_start'))
      );
    },
    newPageView,
  };
}
