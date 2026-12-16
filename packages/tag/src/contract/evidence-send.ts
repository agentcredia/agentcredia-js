// Copied from AgentCredia's contract (packages/contract/src/evidence-send.ts) at release.
// Change it there, not here.

/**
 * What sent a page view's later send (D249's amendment of 4 December 2026):
 * the send mark, `facts.send`, on an `evidence` event, so a page view's
 * record can name each of its sends.
 *
 *   - `quiet`: the tag's quiet send (D229);
 *   - `hidden`: the tag's send when the page is hidden (or `pagehide`);
 *   - `page_end`: the tag's send when its page view ends (a route change, a
 *     page entering the back/forward cache);
 *   - `token_request`: the evidence of a token request, set only by the
 *     decision service on the event it queues. A page cannot claim it: the
 *     envelope's check drops it from every event a sender gives us.
 *
 * A send that carries a declaration is named from `facts.declaration`, not
 * here. A missing or unknown value is a later send with no name ("A later
 * send") and never refuses its event: the envelope's check drops what it
 * does not keep. The engine never reads the mark; it names a send on the
 * record and changes no result, count, bill, policy or decision.
 */

/** The facts key the mark travels under. */
export const SEND_FACTS_KEY = 'send';

/** Every send a mark names. */
export const EVIDENCE_SENDS = ['quiet', 'hidden', 'page_end', 'token_request'] as const;
export type EvidenceSend = (typeof EVIDENCE_SENDS)[number];

/** The sends the tag names itself; the envelope keeps these and no other. */
export const TAG_EVIDENCE_SENDS = [
  'quiet',
  'hidden',
  'page_end',
] as const satisfies readonly EvidenceSend[];
export type TagEvidenceSend = (typeof TAG_EVIDENCE_SENDS)[number];

/** The send only the decision service names, on the event it queues from a token request. */
export const TOKEN_REQUEST_SEND: EvidenceSend = 'token_request';

/** A stored mark as a send, or null when it is missing or one this version does not know. */
export function readEvidenceSend(raw: unknown): EvidenceSend | null {
  return typeof raw === 'string' && (EVIDENCE_SENDS as readonly string[]).includes(raw)
    ? (raw as EvidenceSend)
    : null;
}

/** True for a mark a sender may give us itself. */
export function isTagEvidenceSend(raw: unknown): raw is TagEvidenceSend {
  return typeof raw === 'string' && (TAG_EVIDENCE_SENDS as readonly string[]).includes(raw);
}
