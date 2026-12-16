/**
 * The tag's life on the page (plan 05 D6; D23, D102): every listener,
 * observer and timer the tag sets goes through here, so that when consent is
 * withdrawn the tag stops: each is removed, the cookies are deleted, and
 * nothing more is sent. A stopped tag does not start again on that page.
 */

export interface Life {
  /** Adds a listener, and remembers it to remove it on stop. */
  listen<E extends Event = Event>(
    target: EventTarget,
    type: string,
    fn: (e: E) => void,
    options?: AddEventListenerOptions | boolean
  ): void;
  timer(fn: () => void, ms: number): unknown;
  clear(t: unknown): void;
  /** Called once, in order, when the tag stops. */
  onStop(fn: () => void): void;
  stopped(): boolean;
  stop(): void;
}

export function startLife(): Life {
  let stopped = false;
  const removers: Array<() => void> = [];
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const stops: Array<() => void> = [];
  return {
    listen<E extends Event>(
      target: EventTarget,
      type: string,
      fn: (e: E) => void,
      options?: AddEventListenerOptions | boolean
    ) {
      if (stopped) {
        return;
      }
      const guarded = (e: Event) => {
        if (!stopped) {
          fn(e as E);
        }
      };
      target.addEventListener(type, guarded, options);
      removers.push(() => target.removeEventListener(type, guarded, options));
    },
    timer(fn, ms) {
      if (stopped) {
        return null;
      }
      const t = setTimeout(() => {
        timers.delete(t);
        if (!stopped) {
          fn();
        }
      }, ms);
      timers.add(t);
      return t;
    },
    clear(t) {
      if (t !== null && t !== undefined) {
        clearTimeout(t as ReturnType<typeof setTimeout>);
        timers.delete(t as ReturnType<typeof setTimeout>);
      }
    },
    onStop(fn) {
      stops.push(fn);
    },
    stopped: () => stopped,
    stop() {
      if (stopped) {
        return;
      }
      for (const fn of stops) {
        try {
          fn();
        } catch {
          // A stop step that fails never keeps the others from running.
        }
      }
      stopped = true;
      for (const r of removers.splice(0)) {
        r();
      }
      for (const t of timers) {
        clearTimeout(t);
      }
      timers.clear();
    },
  };
}
