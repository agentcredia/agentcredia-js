// Copied from AgentCredia's contract (packages/contract/src/speculative.ts) at release.
// Change it there, not here.

/**
 * A speculative fetch (plan 08 E1, the review's question 12; D219).
 *
 * A browser fetches pages a visitor may open next, without the person: a
 * framework's router does it for the links on a page, and a page can ask
 * for it with `<link rel="prefetch">`. Such a request is no interaction of
 * the visitor's. The server SDK reports the mark it carried as a fact,
 * `facts.speculative`, and decides nothing: whether it is counted is ours
 * to say (`interactionKindOf`), and only inside a session where the tag
 * also reported a page view, because any client can send either mark.
 *
 * The marks, read by the same rules in every SDK (`speculativeMarkOf`), on a
 * `GET` only:
 *
 *   - `next-router-prefetch`: Next.js's router prefetching a route (read in
 *     the source of Next.js 16.4.6, `app-router-headers.js`);
 *   - `next-router-segment-prefetch`: its prefetch of one segment;
 *   - `sec-purpose`, with `prefetch` as its first token: the browsers' own
 *     mark, which a page's script cannot set (MDN, `Sec-Purpose`).
 *
 * Not told apart, and so still counted: Next.js's full prefetch (a link set
 * to prefetch everything), which carries no prefetch header and reads as a
 * navigation.
 *
 * Next.js removes its router's headers before its proxy runs, so a proxy
 * sees `next-router-prefetch` only where the app sets
 * `skipProxyUrlNormalize: true` (tried on 16.4.6, 2 December 2026).
 */

import type { ActorEvent } from './envelope.js';

/** The facts key a speculative fetch's mark travels under. */
export const SPECULATIVE_FACTS_KEY = 'speculative';

/** The marks, in the order they are read: the first present is the one sent. */
export const SPECULATIVE_MARKS = [
  'next_router_prefetch',
  'next_router_segment_prefetch',
  'sec_purpose_prefetch',
] as const;
export type SpeculativeMark = (typeof SPECULATIVE_MARKS)[number];

/** The request header each mark is read from, by lower-case name. */
export const SPECULATIVE_HEADERS: Readonly<Record<SpeculativeMark, string>> = {
  next_router_prefetch: 'next-router-prefetch',
  next_router_segment_prefetch: 'next-router-segment-prefetch',
  sec_purpose_prefetch: 'sec-purpose',
};

/** The first token of `Sec-Purpose` that marks a speculative fetch. */
export const SEC_PURPOSE_PREFETCH = 'prefetch';

/** The only method a speculative fetch is made with. */
export const SPECULATIVE_METHOD = 'GET';

/** What the SDK reports: the mark the request carried. */
export interface SpeculativeFacts {
  mark: SpeculativeMark;
}

/**
 * The mark a request carries, or null: by its method and its headers, read
 * by lower-case name. A Next.js mark is its header with any value; the
 * browsers' is `Sec-Purpose` whose first token is `prefetch`.
 */
export function speculativeMarkOf(
  method: string,
  header: (name: string) => string | null | undefined
): SpeculativeMark | null {
  if (method.toUpperCase() !== SPECULATIVE_METHOD) {
    return null;
  }
  for (const mark of SPECULATIVE_MARKS) {
    const value = header(SPECULATIVE_HEADERS[mark]);
    if (typeof value !== 'string' || value.trim() === '') {
      continue;
    }
    if (mark !== 'sec_purpose_prefetch') {
      return mark;
    }
    if (value.split(';')[0]!.trim().toLowerCase() === SEC_PURPOSE_PREFETCH) {
      return mark;
    }
  }
  return null;
}

/** The fact as stored, or null for anything else. */
export function readSpeculative(raw: unknown): SpeculativeFacts | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return null;
  }
  const mark = (raw as Record<string, unknown>).mark;
  return typeof mark === 'string' && (SPECULATIVE_MARKS as readonly string[]).includes(mark)
    ? { mark: mark as SpeculativeMark }
    : null;
}

/** The mark an event reports, or null. */
export function speculativeOf(event: Pick<ActorEvent, 'facts'>): SpeculativeMark | null {
  return (
    readSpeculative((event.facts as Record<string, unknown> | undefined)?.[SPECULATIVE_FACTS_KEY])
      ?.mark ?? null
  );
}
