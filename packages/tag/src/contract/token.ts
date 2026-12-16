// Copied from AgentCredia's contract (packages/contract/src/token.ts) at release.
// Change it there, not here.

/**
 * The result token (plan 05 B2; D62, D100, D124, S3).
 *
 * A result is carried forward in a short token signed with a key pair of
 * ours. The decision service (`actor.agentcredia.com`) signs it; the server
 * SDK verifies it offline with the public half. It lives 300 seconds, is
 * bound to the company and the source, and is small enough for a cookie.
 *
 * **It is a bearer credential** (D100, R16 B4): whoever holds it is treated
 * as its original owner until it expires. Where the customer serves the tag
 * from its own origin, the cookie is hidden from page script (D57).
 *
 * The format, four parts joined by dots:
 *
 *   r1.<key id>.<claims>.<signature>
 *
 *   - `r1`: the format's version;
 *   - the key id names the signing key, so two keys can be live at once
 *     during a rotation (plan 05 C2);
 *   - the claims are JSON in base64url (no padding), ASCII only;
 *   - the signature is Ed25519 over the ASCII bytes of `r1.<key id>.<claims>`,
 *     in base64url (no padding).
 *
 * The contract has no runtime dependency, so it neither signs nor checks a
 * signature itself: the caller passes the check in (`verifyResultToken`),
 * and the service and the SDK each bring their own (C2). Everything read
 * from a token is treated as hostile text (D99).
 */

import { upgradeLegacyTokenResult } from './legacy-unassigned.js';
import {
  ACTOR_CLASSES,
  EVIDENCE_BASES,
  RESULT_LEVELS,
  UNASSIGNED_REASONS,
  isAutomated,
  isLeveledClass,
} from './result.js';
import type { ActorClass, EvidenceBasis, ResultLevel, UnassignedReason } from './result.js';
import { AGENT_CATEGORIES, AGENT_KINDS, AGENT_NAME_BASES } from './agent.js';
import type { AgentCategory, AgentKind, AgentNameBasis } from './agent.js';
import { isReasonCode } from './facts.js';
import { isDefiniteClass, type DefiniteClass } from './session-view.js';
import type { ReasonCode } from './facts.js';
import { isSenderId } from './identifiers.js';

/** The format's version, the token's first part. */
export const RESULT_TOKEN_VERSION = 'r1';

/** The signature algorithm (S3): Ed25519, a 64-byte signature. */
export const RESULT_TOKEN_ALGORITHM = 'Ed25519';

/** Bytes of an Ed25519 signature. */
export const RESULT_TOKEN_SIGNATURE_BYTES = 64;

/** How long a token lives, in seconds (D62: 300 to start; provisional). */
export const RESULT_TOKEN_LIFETIME_SECONDS = 300;

/**
 * How far the verifier's clock may be behind the signer's, in seconds: a
 * token issued up to this far in the verifier's future is still read. It
 * never extends a token's end.
 */
export const RESULT_TOKEN_CLOCK_SKEW_SECONDS = 60;

/** The longest token, in characters (a cookie holds about 4,096 bytes). */
export const RESULT_TOKEN_MAX_LENGTH = 1024;

/** A key id: short, URL-safe, chosen by us (`2026-11-21.1`, for example). */
export const RESULT_TOKEN_KEY_ID_PATTERN = /^[A-Za-z0-9._-]{1,32}$/;

/** The most reason codes a token carries; the rest stay in the stored result. */
export const RESULT_TOKEN_MAX_REASONS = 4;

/**
 * Bytes of a source's key code: the first 16 bytes of the SHA-256 of the
 * source's public key (`ac_pk_...`), in base64url. The SDK holds that key
 * (`AGENTCREDIA_SOURCE_KEY`, D156) and can make the code; the service has
 * the same hash in the key directory. The key itself is never in a token.
 */
export const SOURCE_KEY_CODE_BYTES = 16;

/** A source key code: 16 bytes in base64url, 22 characters. */
export const SOURCE_KEY_CODE_PATTERN = /^[A-Za-z0-9_-]{22}$/;

/** A company (workspace) ID: a UUID, lower case. */
export const COMPANY_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** An agent list entry's ID, as the seed and the list write it. */
export const AGENT_ENTRY_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;

/** A rule set version, as the database checks it (plan 04 E4). */
export const RULE_SET_VERSION_PATTERN = /^\d{4}-\d{2}-\d{2}\.\d{1,3}$/;

/** The result a token carries: the result's own fields, reduced (D13). */
export interface TokenResult {
  class: ActorClass;
  basis: EvidenceBasis;
  /** Present exactly when the class is Unassigned (D33). */
  unassigned?: UnassignedReason;
  /** The agent list entry, when an Agent is named (D37: never a refuted name). */
  agent?: string;
  /**
   * How the agent's name is known: beside `agent` when it is named, or
   * `withheld` alone when a check refuted the name (D37), so a policy on a
   * withheld name matches as our side's does (plan 07 E2).
   */
  name?: AgentNameBasis;
  /** The agent's kind, when the class is Agent and the kind is known (D01; plan 07 E2). */
  kind?: AgentKind;
  /**
   * What the client is for, from the entry it names (plan 17 S5; D257): only
   * beside `agent`, so a withheld name never carries its entry's category.
   */
  category?: AgentCategory;
  /**
   * A Human or Human + AI result's level (plan 22 C8; D327, D356): only on
   * those two classes, and absent where the result has none.
   */
  level?: ResultLevel;
  /** Said only as true, and only beside a level (plan 22 D2; D357's Q8): the level was given on context alone. */
  contextAlone?: true;
  /**
   * The customer's server reported a step-up passed in this session, within
   * the session's idle time (D135, D123; plan 07 E7). Never present when
   * false; never a change to the class or the basis (D15).
   */
  challengePassed?: true;
  /** The rules that decided it, at most `RESULT_TOKEN_MAX_REASONS`. */
  reasons: ReasonCode[];
  /** The rule set it was decided under, or `unknown` when none could be read (D36, D64). */
  ruleSet: string;
  /**
   * The class the session lent an Unassigned result before it was issued (D316,
   * D317), only beside `unknown` and never for a conflict. A reader that does
   * not know it refuses the token and asks `/v1/decision` instead.
   */
  borrowed?: TokenBorrowed;
}

/** A borrowed class as a token carries it (D317): the class, its agent as `TokenResult` names one, and its source. */
export interface TokenBorrowed {
  class: DefiniteClass;
  agent?: string;
  name?: AgentNameBasis;
  kind?: AgentKind;
  category?: AgentCategory;
  /** The lending result's level, only on Human and Human + AI (plan 22 C8). */
  level?: ResultLevel;
  /** The interaction the class came from. */
  source: string;
}

/** An interaction's ID as a token carries it: a result's ID (a ULID, D76). */
const INTERACTION_ID_PATTERN = /^[0-9A-Za-z]{1,32}$/;

/** What a token says, signed. Times are whole seconds since 1970 (UTC). */
export interface ResultTokenClaims {
  /** The company the token was issued for (its workspace ID). */
  company: string;
  /** The source, as its key code (`SOURCE_KEY_CODE_PATTERN`). */
  source: string;
  /** The session the request named, when it named one (D123). */
  session?: string;
  issuedAt: number;
  expiresAt: number;
  result: TokenResult;
}

/** Why a token was not accepted. Never the token or a value from it. */
export type ResultTokenProblem =
  /** Not a token of this format: parts, version, encoding, JSON or a claim's shape. */
  | 'malformed'
  /** Over `RESULT_TOKEN_MAX_LENGTH`. */
  | 'too_long'
  /** Signed with a key the verifier does not hold (unknown, or rotated out). */
  | 'unknown_key'
  /** The signature does not match. */
  | 'bad_signature'
  /** Past its end. */
  | 'expired'
  /** Issued in the verifier's future, beyond the clock allowance. */
  | 'not_yet_valid'
  /** Claims a life longer than `RESULT_TOKEN_LIFETIME_SECONDS`. */
  | 'lifetime_too_long'
  /** Issued for another company. */
  | 'wrong_company'
  /** Issued for another source. */
  | 'wrong_source';

/** Every reason a token may be refused, in the order `ResultTokenProblem` names them. */
export const RESULT_TOKEN_PROBLEMS = [
  'malformed',
  'too_long',
  'unknown_key',
  'bad_signature',
  'expired',
  'not_yet_valid',
  'lifetime_too_long',
  'wrong_company',
  'wrong_source',
] as const satisfies readonly ResultTokenProblem[];

/**
 * What the server SDK found in the tag's token cookie (plan 05 G1; D62,
 * D63), sent on its event under `TOKEN_FACTS_KEY`. Never the token itself.
 *
 *   - `valid`: the token verified offline, for this source;
 *   - `absent`: the request carried the session cookie and no token;
 *   - `no_keys`: the SDK has not read the service's key set yet;
 *   - else why it was refused (`RESULT_TOKEN_PROBLEMS`).
 *
 * `sameSession` says, for a valid token, whether it was issued for the
 * session the session cookie names.
 */
export const TOKEN_FACTS_KEY = 'token';

export const TOKEN_OUTCOMES = ['valid', 'absent', 'no_keys', ...RESULT_TOKEN_PROBLEMS] as const;
export type TokenOutcome = (typeof TOKEN_OUTCOMES)[number];

export interface TokenFacts {
  outcome: TokenOutcome;
  /** For a valid token: issued for the session the session cookie names. */
  sameSession?: boolean;
}

/** A token taken apart, before its signature or its binding is checked. */
export interface ReadResultToken {
  keyId: string;
  /** The exact text the signature covers: `r1.<key id>.<claims>`. */
  signingInput: string;
  signature: Uint8Array;
  claims: ResultTokenClaims;
}

// ---------------------------------------------------------------------------
// base64url, hand-written: the contract has no runtime dependency, and the
// tag and the SDKs run where Buffer or atob may be missing.

function charRange(from: string, to: string): string {
  let out = '';
  for (let c = from.charCodeAt(0); c <= to.charCodeAt(0); c++) {
    out += String.fromCharCode(c);
  }
  return out;
}

const B64URL = `${charRange('A', 'Z')}${charRange('a', 'z')}${charRange('0', '9')}-_`;
const B64URL_INDEX: Readonly<Record<string, number>> = Object.fromEntries(
  [...B64URL].map((c, i) => [c, i])
);
const B64URL_TEXT = /^[A-Za-z0-9_-]*$/;

/** Bytes to base64url with no padding. */
export function base64urlEncode(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i] as number;
    const b = i + 1 < bytes.length ? (bytes[i + 1] as number) : 0;
    const c = i + 2 < bytes.length ? (bytes[i + 2] as number) : 0;
    const n = (a << 16) | (b << 8) | c;
    out += B64URL[(n >> 18) & 63];
    out += B64URL[(n >> 12) & 63];
    if (i + 1 < bytes.length) {
      out += B64URL[(n >> 6) & 63];
    }
    if (i + 2 < bytes.length) {
      out += B64URL[n & 63];
    }
  }
  return out;
}

/** base64url with no padding to bytes; null when it is not that. */
export function base64urlDecode(text: string): Uint8Array | null {
  if (!B64URL_TEXT.test(text) || text.length % 4 === 1) {
    return null;
  }
  const out = new Uint8Array(Math.floor((text.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < text.length; i += 4) {
    const chunk = text.slice(i, i + 4);
    let n = 0;
    for (let j = 0; j < 4; j++) {
      n = (n << 6) | (j < chunk.length ? (B64URL_INDEX[chunk[j] as string] as number) : 0);
    }
    out[o++] = (n >> 16) & 255;
    if (chunk.length > 2) {
      out[o++] = (n >> 8) & 255;
    }
    if (chunk.length > 3) {
      out[o++] = n & 255;
    }
  }
  // A last character that carries bits beyond the bytes is not canonical.
  if (base64urlEncode(out) !== text) {
    return null;
  }
  return out;
}

function asciiBytes(text: string): Uint8Array | null {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 0x20 || c > 0x7e) {
      return null;
    }
    out[i] = c;
  }
  return out;
}

function asciiText(bytes: Uint8Array): string | null {
  let out = '';
  for (const c of bytes) {
    if (c < 0x20 || c > 0x7e) {
      return null;
    }
    out += String.fromCharCode(c);
  }
  return out;
}

/** The key code of a source: the first 16 bytes of its public key's SHA-256, in base64url. */
export function sourceKeyCode(sha256OfPublicKey: Uint8Array): string {
  if (sha256OfPublicKey.length < SOURCE_KEY_CODE_BYTES) {
    throw new Error('a SHA-256 digest has 32 bytes');
  }
  return base64urlEncode(sha256OfPublicKey.subarray(0, SOURCE_KEY_CODE_BYTES));
}

// ---------------------------------------------------------------------------
// Claims

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isSeconds(v: unknown): v is number {
  return typeof v === 'number' && Number.isSafeInteger(v) && v > 0;
}

function oneOf<T extends string>(list: readonly T[], v: unknown): v is T {
  return typeof v === 'string' && (list as readonly string[]).includes(v);
}

function tokenResult(raw: unknown): TokenResult | null {
  // A token issued before plan 31 says class unknown and claim unknown (D392).
  const v = upgradeLegacyTokenResult(raw);
  if (!isPlainObject(v)) {
    return null;
  }
  const known = new Set([
    'class',
    'basis',
    'unassigned',
    'agent',
    'name',
    'kind',
    'category',
    'level',
    'contextAlone',
    'challengePassed',
    'reasons',
    'ruleSet',
    'borrowed',
  ]);
  if (Object.keys(v).some((k) => !known.has(k))) {
    return null;
  }
  // A borrowed class is only an Unassigned result's, and never a conflict's (D317).
  const borrowed = v.borrowed === undefined ? undefined : tokenBorrowed(v.borrowed);
  if (
    borrowed === null ||
    (borrowed !== undefined && (v.class !== 'unassigned' || v.unassigned === 'conflict'))
  ) {
    return null;
  }
  if (!oneOf(ACTOR_CLASSES, v.class) || !oneOf(EVIDENCE_BASES, v.basis)) {
    return null;
  }
  // An Unassigned result names its reason and nothing else does (D33).
  if (
    v.class === 'unassigned' ? !oneOf(UNASSIGNED_REASONS, v.unassigned) : v.unassigned !== undefined
  ) {
    return null;
  }
  // Only an automated client (Agent or Crawler, D242) names an agent, and a
  // name always says how it is known; a withheld name stands alone, never
  // beside the entry it withholds (D37).
  if (v.agent !== undefined || v.name !== undefined) {
    const withheld = v.name === 'withheld' && v.agent === undefined;
    if (
      !isAutomated(v.class) ||
      (!withheld &&
        (typeof v.agent !== 'string' ||
          !AGENT_ENTRY_ID_PATTERN.test(v.agent) ||
          !oneOf(AGENT_NAME_BASES, v.name) ||
          v.name === 'withheld'))
    ) {
      return null;
    }
  }
  // A level is only a person's (plan 22 C8).
  if (v.level !== undefined && (!isLeveledClass(v.class) || !oneOf(RESULT_LEVELS, v.level))) {
    return null;
  }
  // Given on context alone: said only as true, and only beside a level (plan 22 D2).
  if (v.contextAlone !== undefined && (v.contextAlone !== true || v.level === undefined)) {
    return null;
  }
  // A passed step-up is said only as true.
  if (v.challengePassed !== undefined && v.challengePassed !== true) {
    return null;
  }
  // Only an automated client has a kind (D243).
  if (v.kind !== undefined && (!isAutomated(v.class) || !oneOf(AGENT_KINDS, v.kind))) {
    return null;
  }
  // A category is the named entry's (plan 17 S5): never without `agent`.
  if (v.category !== undefined && (v.agent === undefined || !oneOf(AGENT_CATEGORIES, v.category))) {
    return null;
  }
  if (
    !Array.isArray(v.reasons) ||
    v.reasons.length > RESULT_TOKEN_MAX_REASONS ||
    !v.reasons.every((r) => isReasonCode(r))
  ) {
    return null;
  }
  if (
    typeof v.ruleSet !== 'string' ||
    (v.ruleSet !== 'unknown' && !RULE_SET_VERSION_PATTERN.test(v.ruleSet))
  ) {
    return null;
  }
  return {
    class: v.class,
    basis: v.basis,
    ...(v.unassigned !== undefined ? { unassigned: v.unassigned as UnassignedReason } : {}),
    ...(v.agent !== undefined ? { agent: v.agent as string } : {}),
    ...(v.name !== undefined ? { name: v.name as AgentNameBasis } : {}),
    ...(v.kind !== undefined ? { kind: v.kind as AgentKind } : {}),
    ...(v.category !== undefined ? { category: v.category as AgentCategory } : {}),
    ...(v.level !== undefined ? { level: v.level as ResultLevel } : {}),
    ...(v.contextAlone === true ? { contextAlone: true as const } : {}),
    ...(v.challengePassed === true ? { challengePassed: true as const } : {}),
    reasons: [...(v.reasons as ReasonCode[])],
    ruleSet: v.ruleSet,
    ...(borrowed !== undefined ? { borrowed } : {}),
  };
}

/** A borrowed class's shape, checked as `tokenResult` checks an agent; null when it is not one. */
function tokenBorrowed(v: unknown): TokenBorrowed | null {
  if (!isPlainObject(v)) {
    return null;
  }
  const known = new Set(['class', 'agent', 'name', 'kind', 'category', 'level', 'source']);
  if (Object.keys(v).some((k) => !known.has(k))) {
    return null;
  }
  if (
    !isDefiniteClass(v.class) ||
    typeof v.source !== 'string' ||
    !INTERACTION_ID_PATTERN.test(v.source)
  ) {
    return null;
  }
  if (v.agent !== undefined || v.name !== undefined) {
    const withheld = v.name === 'withheld' && v.agent === undefined;
    if (
      !isAutomated(v.class) ||
      (!withheld &&
        (typeof v.agent !== 'string' ||
          !AGENT_ENTRY_ID_PATTERN.test(v.agent) ||
          !oneOf(AGENT_NAME_BASES, v.name) ||
          v.name === 'withheld'))
    ) {
      return null;
    }
  }
  if (v.kind !== undefined && (!isAutomated(v.class) || !oneOf(AGENT_KINDS, v.kind))) {
    return null;
  }
  if (v.category !== undefined && (v.agent === undefined || !oneOf(AGENT_CATEGORIES, v.category))) {
    return null;
  }
  if (v.level !== undefined && (!isLeveledClass(v.class) || !oneOf(RESULT_LEVELS, v.level))) {
    return null;
  }
  return {
    class: v.class,
    ...(v.agent !== undefined ? { agent: v.agent as string } : {}),
    ...(v.name !== undefined ? { name: v.name as AgentNameBasis } : {}),
    ...(v.kind !== undefined ? { kind: v.kind as AgentKind } : {}),
    ...(v.category !== undefined ? { category: v.category as AgentCategory } : {}),
    ...(v.level !== undefined ? { level: v.level as ResultLevel } : {}),
    source: v.source,
  };
}

/** The claims, checked for shape only; null when any claim is not what it should be. */
export function readTokenClaims(v: unknown): ResultTokenClaims | null {
  if (!isPlainObject(v)) {
    return null;
  }
  const known = new Set(['company', 'source', 'session', 'issuedAt', 'expiresAt', 'result']);
  if (Object.keys(v).some((k) => !known.has(k))) {
    return null;
  }
  if (typeof v.company !== 'string' || !COMPANY_ID_PATTERN.test(v.company)) {
    return null;
  }
  if (typeof v.source !== 'string' || !SOURCE_KEY_CODE_PATTERN.test(v.source)) {
    return null;
  }
  if (v.session !== undefined && !isSenderId(v.session)) {
    return null;
  }
  if (!isSeconds(v.issuedAt) || !isSeconds(v.expiresAt) || v.expiresAt <= v.issuedAt) {
    return null;
  }
  const result = tokenResult(v.result);
  if (result === null) {
    return null;
  }
  return {
    company: v.company,
    source: v.source,
    ...(v.session !== undefined ? { session: v.session as string } : {}),
    issuedAt: v.issuedAt,
    expiresAt: v.expiresAt,
    result,
  };
}

// ---------------------------------------------------------------------------
// Signing side: the decision service builds the input, signs it with its own
// key (C2), and joins the parts.

/**
 * The text to sign for these claims under this key: `r1.<key id>.<claims>`.
 * Throws when the claims or the key id are not well formed, so a bad token
 * is never issued.
 */
export function resultTokenSigningInput(keyId: string, claims: ResultTokenClaims): string {
  if (!RESULT_TOKEN_KEY_ID_PATTERN.test(keyId)) {
    throw new Error('the key id is not well formed');
  }
  if (readTokenClaims(claims) === null) {
    throw new Error('the claims are not well formed');
  }
  if (claims.expiresAt - claims.issuedAt > RESULT_TOKEN_LIFETIME_SECONDS) {
    throw new Error('a token lives at most RESULT_TOKEN_LIFETIME_SECONDS');
  }
  const bytes = asciiBytes(JSON.stringify(claims));
  if (bytes === null) {
    throw new Error('the claims are ASCII only');
  }
  return `${RESULT_TOKEN_VERSION}.${keyId}.${base64urlEncode(bytes)}`;
}

/** The token: the signing input and the signature, joined. */
export function assembleResultToken(signingInput: string, signature: Uint8Array): string {
  if (signature.length !== RESULT_TOKEN_SIGNATURE_BYTES) {
    throw new Error('an Ed25519 signature has 64 bytes');
  }
  const token = `${signingInput}.${base64urlEncode(signature)}`;
  if (token.length > RESULT_TOKEN_MAX_LENGTH) {
    throw new Error('the token is over RESULT_TOKEN_MAX_LENGTH');
  }
  return token;
}

// ---------------------------------------------------------------------------
// Reading side.

/** Takes a token apart and checks its shape; the signature and binding are not checked yet. */
export function readResultToken(
  token: unknown
): { ok: true; token: ReadResultToken } | { ok: false; problem: 'malformed' | 'too_long' } {
  if (typeof token !== 'string') {
    return { ok: false, problem: 'malformed' };
  }
  if (token.length > RESULT_TOKEN_MAX_LENGTH) {
    return { ok: false, problem: 'too_long' };
  }
  const parts = token.split('.');
  // The key id may itself hold dots, so the claims and the signature are the last two parts.
  if (parts.length < 4 || parts[0] !== RESULT_TOKEN_VERSION) {
    return { ok: false, problem: 'malformed' };
  }
  const sigText = parts[parts.length - 1] as string;
  const claimsText = parts[parts.length - 2] as string;
  const keyId = parts.slice(1, -2).join('.');
  if (!RESULT_TOKEN_KEY_ID_PATTERN.test(keyId)) {
    return { ok: false, problem: 'malformed' };
  }
  const signature = base64urlDecode(sigText);
  const claimsBytes = base64urlDecode(claimsText);
  if (
    signature === null ||
    signature.length !== RESULT_TOKEN_SIGNATURE_BYTES ||
    claimsBytes === null
  ) {
    return { ok: false, problem: 'malformed' };
  }
  const json = asciiText(claimsBytes);
  if (json === null) {
    return { ok: false, problem: 'malformed' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, problem: 'malformed' };
  }
  const claims = readTokenClaims(parsed);
  if (claims === null) {
    return { ok: false, problem: 'malformed' };
  }
  return {
    ok: true,
    token: {
      keyId,
      signingInput: `${RESULT_TOKEN_VERSION}.${keyId}.${claimsText}`,
      signature,
      claims,
    },
  };
}

/**
 * The verifier's own signature check (C2): `unknown_key` when it holds no
 * public key by that id, else whether the signature is good.
 */
export type TokenSignatureCheck = (
  keyId: string,
  signingInput: string,
  signature: Uint8Array
) => 'valid' | 'invalid' | 'unknown_key';

/** What the verifier expects the token to be bound to. */
export interface ExpectedBinding {
  /** The source's key code (`sourceKeyCode`). Always checked. */
  source: string;
  /** The company, where the verifier knows it (the service, the ingest step). */
  company?: string;
}

export interface VerifyResultTokenOptions {
  checkSignature: TokenSignatureCheck;
  expected: ExpectedBinding;
  /** The verifier's clock, in milliseconds since 1970. */
  nowMs: number;
}

/**
 * Verifies a token in a fixed order: shape, key, signature, life, binding.
 * The binding is checked only on a token whose signature is good, so the
 * answer never says what a forged token claimed.
 */
export function verifyResultToken(
  token: unknown,
  options: VerifyResultTokenOptions
):
  | { ok: true; claims: ResultTokenClaims; keyId: string }
  | { ok: false; problem: ResultTokenProblem } {
  const read = readResultToken(token);
  if (!read.ok) {
    return read;
  }
  const t = read.token;
  const sig = options.checkSignature(t.keyId, t.signingInput, t.signature);
  if (sig === 'unknown_key') {
    return { ok: false, problem: 'unknown_key' };
  }
  if (sig !== 'valid') {
    return { ok: false, problem: 'bad_signature' };
  }
  const c = t.claims;
  if (c.expiresAt - c.issuedAt > RESULT_TOKEN_LIFETIME_SECONDS) {
    return { ok: false, problem: 'lifetime_too_long' };
  }
  const now = Math.floor(options.nowMs / 1000);
  if (c.issuedAt > now + RESULT_TOKEN_CLOCK_SKEW_SECONDS) {
    return { ok: false, problem: 'not_yet_valid' };
  }
  if (now >= c.expiresAt) {
    return { ok: false, problem: 'expired' };
  }
  if (options.expected.company !== undefined && c.company !== options.expected.company) {
    return { ok: false, problem: 'wrong_company' };
  }
  if (c.source !== options.expected.source) {
    return { ok: false, problem: 'wrong_source' };
  }
  return { ok: true, claims: c, keyId: t.keyId };
}

// ---------------------------------------------------------------------------
// The public key set (plan 05 C2; S3): the decision service publishes the
// public half of each key a verifier may meet, at a versioned address, and
// the SDK verifies offline against it. Two keys at most: the one that signs,
// and during a rotation the other (the next one, published before it signs,
// or the last one, kept until its tokens have expired).

/** Where the key set is served: `${ACTOR_URL}${TOKEN_KEY_SET_PATH}`. */
export const TOKEN_KEY_SET_PATH = '/v1/token-keys';

/** The most keys in the set (S3: two at once, for a rotation). */
export const TOKEN_KEY_SET_MAX_KEYS = 2;

/** An Ed25519 public key as a JWK (RFC 8037), named by its key id. */
export interface TokenPublicKey {
  kid: string;
  kty: 'OKP';
  crv: 'Ed25519';
  /** The 32-byte public key in base64url (43 characters). */
  x: string;
}

/** The key set's body. */
export interface TokenKeySet {
  keys: TokenPublicKey[];
}

const ED25519_X_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/**
 * Reads a key set already parsed from JSON; null when it is not one: more
 * than two keys, a key id twice, or a key that is not an Ed25519 public key.
 * A private part (`d`) refuses the whole set.
 */
export function readTokenKeySet(input: unknown): TokenKeySet | null {
  if (!isPlainObject(input) || !Array.isArray(input.keys)) {
    return null;
  }
  if (input.keys.length > TOKEN_KEY_SET_MAX_KEYS) {
    return null;
  }
  const keys: TokenPublicKey[] = [];
  for (const k of input.keys) {
    if (
      !isPlainObject(k) ||
      k.d !== undefined ||
      k.kty !== 'OKP' ||
      k.crv !== 'Ed25519' ||
      typeof k.x !== 'string' ||
      !ED25519_X_PATTERN.test(k.x) ||
      typeof k.kid !== 'string' ||
      !RESULT_TOKEN_KEY_ID_PATTERN.test(k.kid) ||
      keys.some((seen) => seen.kid === k.kid)
    ) {
      return null;
    }
    const x = base64urlDecode(k.x);
    if (x === null || x.length !== 32) {
      return null;
    }
    keys.push({ kid: k.kid, kty: 'OKP', crv: 'Ed25519', x: k.x });
  }
  return { keys };
}
