// Copied from AgentCredia's contract (packages/contract/src/text.ts) at release.
// Change it there, not here.

/**
 * A sender's text, cleaned before it is stored or shown (D99).
 *
 * Removed: the control characters (C0, DEL and C1); the characters that
 * override or isolate the direction text is drawn in (U+202A to U+202E and
 * U+2066 to U+2069), with which a value can be made to read as another on a
 * screen; and the line and paragraph separators (U+2028, U+2029), which end
 * a line where no line break was sent.
 *
 * Kept on purpose: the zero-width joiner and non-joiner, which Hindi,
 * Persian and other scripts and many emoji are written with, and the
 * left-to-right and right-to-left marks, which change no other character's
 * order. Removing those would change what a person wrote.
 */

// eslint-disable-next-line no-control-regex
const REMOVED = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\u2028\u2029]/g;

/** A sender's text with its control and direction-override characters removed (D99). */
export function stripControlCharacters(value: string): string {
  return value.replace(REMOVED, '');
}
