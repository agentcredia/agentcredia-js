// Copied from AgentCredia's contract (packages/contract/src/identifiers.ts) at release.
// Change it there, not here.

/**
 * The identifiers a sender creates (D59, D123, D126), in the one shape D154
 * fixes for all of them.
 *
 * - **Event ID:** created by every sender for each event; it removes
 *   duplicates (D59).
 * - **Session ID:** created by the tag for one visit by one actor (D123). A
 *   site with the server SDK and no tag keys its sessions by a one-way code
 *   (D125, D151), which fits the same shape.
 * - **Page view ID:** created by the tag for one page view and put on every
 *   send from that page (D126).
 *
 * **The rule every sender follows (D154).** An identifier is random or a
 * one-way code, and never a person's identifier: not an account ID, an email
 * address or a phone number. The collector cannot tell, so this is a stated
 * rule, not a check. A session ID must be unguessable: random, or a one-way
 * code, never a counter or a timestamp.
 *
 * **How ours are made (D154).** The tag uses `crypto.getRandomValues` with at
 * least 122 random bits (`crypto.randomUUID` is missing on pages not served
 * over HTTPS). The server SDKs use the platform's UUID generator.
 *
 * IDs are case-sensitive and compared by exact match.
 */

/** The kinds of identifier a sender creates. */
export const SENDER_ID_KINDS = ['event_id', 'session_id', 'page_view_id'] as const;
export type SenderIdKind = (typeof SENDER_ID_KINDS)[number];

/** The fewest characters an identifier may have (D154). */
export const SENDER_ID_MIN_LENGTH = 16;
/** The most characters an identifier may have (D154). */
export const SENDER_ID_MAX_LENGTH = 64;

/** The characters an identifier may use (D154): `A-Z`, `a-z`, `0-9`, `_` and `-`. */
export const SENDER_ID_ALPHABET: string =
  charRange('A', 'Z') + charRange('a', 'z') + charRange('0', '9') + '_-';

/** Every character from `first` to `last`, inclusive. */
function charRange(first: string, last: string): string {
  let out = '';
  for (let c = first.charCodeAt(0); c <= last.charCodeAt(0); c += 1) {
    out += String.fromCharCode(c);
  }
  return out;
}

/** The whole shape as one pattern, for a sender that prefers a regular expression. */
export const SENDER_ID_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;

/** The format of each identifier. All three share one shape (D154). */
export const SENDER_ID_FORMATS: Readonly<
  Record<SenderIdKind, { readonly minLength: number; readonly maxLength: number }>
> = {
  event_id: { minLength: SENDER_ID_MIN_LENGTH, maxLength: SENDER_ID_MAX_LENGTH },
  session_id: { minLength: SENDER_ID_MIN_LENGTH, maxLength: SENDER_ID_MAX_LENGTH },
  page_view_id: { minLength: SENDER_ID_MIN_LENGTH, maxLength: SENDER_ID_MAX_LENGTH },
};

/** Why a value is not an identifier. Every one is rejected as `invalid`. */
export type SenderIdProblem = 'not_a_string' | 'too_short' | 'too_long' | 'bad_character';

function isAllowedCharCode(c: number): boolean {
  return (
    (c >= 0x41 && c <= 0x5a) || // A-Z
    (c >= 0x61 && c <= 0x7a) || // a-z
    (c >= 0x30 && c <= 0x39) || // 0-9
    c === 0x5f || // _
    c === 0x2d // -
  );
}

/**
 * Checks a value against the identifier shape. Returns `null` when it fits,
 * or the first problem found. The length is checked before the characters,
 * so an oversized value is refused without being scanned.
 */
export function senderIdProblem(value: unknown): SenderIdProblem | null {
  if (typeof value !== 'string') {
    return 'not_a_string';
  }
  if (value.length < SENDER_ID_MIN_LENGTH) {
    return 'too_short';
  }
  if (value.length > SENDER_ID_MAX_LENGTH) {
    return 'too_long';
  }
  for (let i = 0; i < value.length; i += 1) {
    if (!isAllowedCharCode(value.charCodeAt(i))) {
      return 'bad_character';
    }
  }
  return null;
}

/** True when a value fits the identifier shape of D154. */
export function isSenderId(value: unknown): value is string {
  return senderIdProblem(value) === null;
}
