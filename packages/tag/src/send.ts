/**
 * One send to the collector (plan 05 D2; D56): `fetch` with `keepalive`, so
 * it outlives the page, as `text/plain` so a page needs no preflight and
 * without credentials; `sendBeacon` when `fetch` is missing or refuses (a
 * keepalive body over the browser's quota). Never waits, never throws: the
 * page and its forms never wait for us (S5).
 */

/**
 * What the collector answered: its status and, for a refusal, its code; null
 * when nothing could be read (a beacon, a failed request).
 */
export type Answer = { status: number; code: string | null } | null;

export type Sender = (url: string, body: string, onAnswer?: (a: Answer) => void) => void;

export function createSender(w: {
  fetch?: typeof fetch;
  navigator?: { sendBeacon?: (url: string, data: BodyInit) => boolean };
}): Sender {
  const beacon = (url: string, body: string): void => {
    try {
      w.navigator?.sendBeacon?.(url, new Blob([body], { type: 'text/plain' }));
    } catch {
      // Nothing more to try: the send is lost, never the page.
    }
  };
  return (url, body, onAnswer) => {
    if (typeof w.fetch !== 'function') {
      beacon(url, body);
      onAnswer?.(null);
      return;
    }
    try {
      void w
        .fetch(url, {
          method: 'POST',
          body,
          keepalive: true,
          credentials: 'omit',
          headers: { 'content-type': 'text/plain' },
        })
        .then(async (r) => {
          let code: string | null = null;
          if (!r.ok) {
            const j = (await r.json().catch(() => null)) as { code?: unknown } | null;
            code = typeof j?.code === 'string' ? j.code : null;
          }
          onAnswer?.({ status: r.status, code });
        })
        .catch(() => onAnswer?.(null));
    } catch {
      beacon(url, body);
      onAnswer?.(null);
    }
  };
}
