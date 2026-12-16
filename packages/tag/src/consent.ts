/**
 * Consent (plan 05 D6; D23, D102, S8): where the page asks for it,
 * measurement mode does nothing on the device until it is given, and when it
 * is withdrawn the tag stops (`life.ts`).
 *
 * Consent comes from the page's call (`agentcredia('consent', true)`), or
 * from the page's consent tool where it is the IAB's TCF v2 (`__tcfapi`):
 * consent is given where the regulation does not apply to the visitor or
 * the visitor consented to purpose 1 (store or access information on a
 * device). The latest word, from either, is what counts.
 */

export type ConsentListener = (granted: boolean) => void;

interface TcfData {
  eventStatus?: string;
  gdprApplies?: boolean;
  purpose?: { consents?: Record<string, boolean> };
}

export interface Consent {
  /** The page's call. */
  set(granted: boolean): void;
  /** The latest word: true, false, or null when nobody has said. */
  current(): boolean | null;
}

export function watchConsent(w: Window, onChange: ConsentListener): Consent {
  let state: boolean | null = null;
  const set = (granted: boolean): void => {
    if (granted !== state) {
      state = granted;
      onChange(granted);
    }
  };
  const tcf = (w as Window & { __tcfapi?: (...args: unknown[]) => void }).__tcfapi;
  if (typeof tcf === 'function') {
    try {
      tcf('addEventListener', 2, (data: TcfData | null, ok: boolean) => {
        if (
          !ok ||
          !data ||
          (data.eventStatus !== 'tcloaded' && data.eventStatus !== 'useractioncomplete')
        ) {
          return;
        }
        set(data.gdprApplies === false || data.purpose?.consents?.['1'] === true);
      });
    } catch {
      // A consent tool that fails to answer gives no consent.
    }
  }
  return { set, current: () => state };
}
