// Copied from AgentCredia's contract (packages/contract/src/keys.ts) at release.
// Change it there, not here.

/**
 * Key prefixes (D146) and the parser that tells a public key from a secret
 * key (D59, D96).
 *
 * A public key is for the tag; its allowed-domains check is hygiene, not
 * security. A secret key is for servers, and only it can be trusted to say
 * which customer is speaking (D59). The `ac_` prefix keeps our keys apart from
 * other vendors' `pk_` and `sk_` keys in secret scanners (D146).
 */

/** The prefix of every public key (D146). */
export const PUBLIC_KEY_PREFIX = 'ac_pk_';
/** The prefix of every secret key (D146). */
export const SECRET_KEY_PREFIX = 'ac_sk_';

/** The two kinds of key. */
export const KEY_KINDS = ['public', 'secret'] as const;
export type KeyKind = (typeof KEY_KINDS)[number];

/** Each kind's prefix. */
export const KEY_PREFIXES: Readonly<Record<KeyKind, string>> = {
  public: PUBLIC_KEY_PREFIX,
  secret: SECRET_KEY_PREFIX,
};

/** The environment variable a customer's server reads its secret key from (D146). */
export const SECRET_KEY_ENV_VAR = 'AGENTCREDIA_SECRET_KEY';

/**
 * The environment variable a customer's server reads its source's public key
 * from, beside the secret key (D156): every server send names its source, and
 * our SDKs require both at start.
 */
export const SOURCE_KEY_ENV_VAR = 'AGENTCREDIA_SOURCE_KEY';

/**
 * Tells a public key from a secret key by its prefix alone. It does not know
 * whether the key is valid, live or revoked: that is the key lookup's job.
 * Returns `null` for a value that is not a string, has neither prefix, or has
 * nothing after the prefix.
 */
export function keyKind(value: unknown): KeyKind | null {
  if (typeof value !== 'string') {
    return null;
  }
  for (const kind of KEY_KINDS) {
    const prefix = KEY_PREFIXES[kind];
    if (value.length > prefix.length && value.startsWith(prefix)) {
      return kind;
    }
  }
  return null;
}

/** True when a value carries the public key prefix. */
export function looksLikePublicKey(value: unknown): value is string {
  return keyKind(value) === 'public';
}

/** True when a value carries the secret key prefix. */
export function looksLikeSecretKey(value: unknown): value is string {
  return keyKind(value) === 'secret';
}

/**
 * The part of a key after its prefix: 32 characters of base62 (`0-9`, `A-Z`,
 * `a-z`), about 190 random bits, drawn without bias. The body is opaque: no
 * sender parses it, and only the prefix says what kind of key it is.
 */
export const KEY_BODY_LENGTH = 32;
export const KEY_BODY_ALPHABET: string = range('0', '9') + range('A', 'Z') + range('a', 'z');

/** Every character from `first` to `last`, inclusive. */
function range(first: string, last: string): string {
  let out = '';
  for (let c = first.charCodeAt(0); c <= last.charCodeAt(0); c += 1) {
    out += String.fromCharCode(c);
  }
  return out;
}

/** How many body characters a key's display prefix shows, after the prefix. */
export const KEY_DISPLAY_BODY_CHARS = 4;
/** How many characters a key's display end shows. */
export const KEY_DISPLAY_LAST_CHARS = 4;

/** True when a value has the full shape of a key of this kind: its prefix and a 32-character base62 body. */
export function isWellFormedKey(value: unknown, kind?: KeyKind): value is string {
  const k = keyKind(value);
  if (k === null || (kind !== undefined && k !== kind)) {
    return false;
  }
  const body = (value as string).slice(KEY_PREFIXES[k].length);
  if (body.length !== KEY_BODY_LENGTH) {
    return false;
  }
  for (let i = 0; i < body.length; i += 1) {
    if (!KEY_BODY_ALPHABET.includes(body[i]!)) {
      return false;
    }
  }
  return true;
}

/** The start and the end of a key, enough to tell two keys apart and nothing more. */
export function keyDisplay(key: string): { prefix: string; last4: string } {
  const k = keyKind(key);
  const head = k === null ? 0 : KEY_PREFIXES[k].length;
  return {
    prefix: key.slice(0, head + KEY_DISPLAY_BODY_CHARS),
    last4: key.slice(-KEY_DISPLAY_LAST_CHARS),
  };
}
