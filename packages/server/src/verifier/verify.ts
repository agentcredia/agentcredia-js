// Copied from AgentCredia's request signature verifier (packages/verifier/src/verify.ts) at release.
// Change it there, not here.

/**
 * Verifying Web Bot Auth request signatures (plan 04 D1; D02, D06, D09;
 * RFC 9421; draft-ietf-webbotauth-httpsig-protocol-01; R02 Findings 4).
 *
 * Every signature tagged `web-bot-auth` on a request gets one record with
 * one of three outcomes (D09): `verified`, `invalid` (with the reason) or
 * `unverified` (we could not decide). The rules, by R02's table:
 *
 *   1. both forms of Signature-Agent: the dictionary, and the bare string
 *      signers still send, read as a dictionary with one member keyed to
 *      the signature's label; a value that is only an origin means the
 *      well-known directory there;
 *   2. keyid matched to the key's thumbprint, then to its `kid` label
 *      (Google's agent signs that way), and noted when it was the label;
 *   3. keys looked up by the pair (directory URL, key), never by key alone:
 *      the caller hands the key set for that URL, from what was fetched in
 *      the background (C3, C4). Nothing is ever fetched here;
 *   4. the tag, created, expires, the authority (or target URI) and the
 *      Signature-Agent member must be covered; what was covered and the
 *      lifetime are recorded;
 *   5. the authority is the one in the URL the caller passes: behind a
 *      proxy, the SDK passes the host the client used (R10);
 *   9. the RFC's published test keys are refused, and the accepted lifetime
 *      is capped from `created` (D09);
 *  10. there is no nonce store (D09): a pass means "signed for this host
 *      inside the window", and every record says replay was not excluded;
 *  11. a key set at the well-known path speaks for the domain, one at
 *      another path only for its URL;
 *  12. unknown members of a key set are ignored; a key's `exp` is not read.
 *
 * A signer whose URL is not on the agent list still verifies: the record
 * names the directory and its host, and naming the agent is the engine's.
 */

import { createHash } from 'node:crypto';

import { KEY_DIRECTORY_PATH, KEY_DIRECTORY_TAG, SIGNATURE_CLOCK_SKEW_SECONDS, SIGNATURE_MAX_LIFETIME_SECONDS, WEB_BOT_AUTH_TAG, type SignatureOutcome, type SignatureReason } from '../contract/signature.js';

import {
  TEST_KEY_THUMBPRINTS,
  algorithmFor,
  jwkThumbprint,
  verifyWith,
  type KeyAlgorithm,
  type PublicJwk,
} from './keys.js';
import {
  FieldError,
  parseBytes,
  parseSignatureInput,
  parseString,
  splitDictionary,
  type BareItem,
  type CoveredComponent,
} from './structured.js';

export type HeaderBag = Record<string, string | string[] | undefined>;

export interface SignedRequest {
  method: string;
  /** The absolute URL as the client used it (its host is the signed authority). */
  url: string;
  headers: HeaderBag;
}

export interface KeySet {
  keys: readonly PublicJwk[];
}

export interface VerifyOptions {
  /** The key set fetched from exactly this URL, or null when none is in hand. */
  keySetFor: (directoryUrl: string) => KeySet | null;
  /** Unix seconds. */
  now?: number;
  maxLifetimeSeconds?: number;
  clockSkewSeconds?: number;
  /** Only for the published test vectors: accept the RFC's test keys. */
  allowTestKeys?: boolean;
}

export interface SignatureRecord {
  label: string;
  outcome: SignatureOutcome;
  /** Null when verified. */
  reason: SignatureReason | null;
  signatureAgent: {
    /** As the header gave it. */
    value: string;
    form: 'dictionary' | 'string';
    /** Where the keys were looked up. */
    directoryUrl: string;
    host: string;
    /** A key set at the well-known path speaks for the domain; elsewhere for its URL only. */
    speaksFor: 'domain' | 'url';
  } | null;
  keyid: string | null;
  key: {
    thumbprint: string;
    matchedBy: 'thumbprint' | 'kid';
    kty: string;
    crv: string | null;
  } | null;
  algorithm: KeyAlgorithm | null;
  /** The covered components, as written. */
  covered: string[];
  created: number | null;
  expires: number | null;
  lifetimeSeconds: number | null;
  /** The end of the window this record accepted: the earlier of expires and created plus the cap. */
  acceptedUntil: number | null;
  nonce: 'present' | 'absent';
  /** No nonce store at launch (D09): a replay inside the window is not excluded. */
  replay: 'not_excluded';
  notes: string[];
}

class Refusal extends Error {
  constructor(
    readonly outcome: Exclude<SignatureOutcome, 'verified'>,
    readonly reason: SignatureReason
  ) {
    super(reason);
  }
}
const invalid = (reason: SignatureReason) => new Refusal('invalid', reason);
const unverified = (reason: SignatureReason) => new Refusal('unverified', reason);

/** Lower-case names, repeated values joined as HTTP joins them. */
export function normalizeHeaders(headers: HeaderBag): Map<string, string> {
  const out = new Map<string, string>();
  for (const [k, v] of Object.entries(headers)) {
    if (v === undefined) {
      continue;
    }
    const value = Array.isArray(v) ? v.join(', ') : v;
    const name = k.toLowerCase();
    out.set(name, out.has(name) ? `${out.get(name)}, ${value}` : value);
  }
  return out;
}

interface Message {
  method?: string;
  url?: string;
  status?: number;
  headers: Map<string, string>;
  /** Signature-Agent read as a dictionary (the string form keyed to the label). */
  agentMembers?: Map<string, string>;
}

class MissingComponent extends Error {}
class UnsupportedComponent extends Error {}

function componentValue(c: CoveredComponent, msg: Message): string {
  for (const p of c.params.keys()) {
    if (p !== 'key' && p !== 'req' && p !== 'name') {
      throw new UnsupportedComponent(`${c.raw}: parameter ${p}`);
    }
  }
  if (c.name.startsWith('@')) {
    const u = msg.url ? new URL(msg.url) : null;
    if (c.name === '@status') {
      if (msg.status === undefined) {
        throw new MissingComponent(c.raw);
      }
      return String(msg.status);
    }
    if (!u) {
      throw new MissingComponent(c.raw);
    }
    switch (c.name) {
      case '@method':
        return (msg.method ?? '').toUpperCase();
      case '@authority':
        return u.host.toLowerCase();
      case '@scheme':
        return u.protocol.slice(0, -1);
      case '@target-uri':
        return u.href;
      case '@path':
        return u.pathname || '/';
      case '@query':
        return u.search || '?';
      case '@request-target':
        return `${u.pathname}${u.search}`;
      case '@query-param': {
        const name = c.params.get('name');
        const v = typeof name === 'string' ? u.searchParams.get(name) : null;
        if (v === null) {
          throw new MissingComponent(c.raw);
        }
        return encodeURIComponent(v);
      }
      default:
        throw new UnsupportedComponent(c.raw);
    }
  }
  const key = c.params.get('key');
  if (key !== undefined) {
    const members =
      c.name === 'signature-agent' && msg.agentMembers
        ? msg.agentMembers
        : msg.headers.has(c.name)
          ? splitDictionary(msg.headers.get(c.name)!)
          : null;
    const member = typeof key === 'string' ? members?.get(key) : undefined;
    if (member === undefined) {
      throw new MissingComponent(c.raw);
    }
    return member.trim();
  }
  const value = msg.headers.get(c.name);
  if (value === undefined) {
    throw new MissingComponent(c.raw);
  }
  return value.trim().replace(/\s*\r?\n\s*/g, ' ');
}

/** RFC 9421 2.5: one line per covered component, then the parameters as written. */
export function signatureBase(
  components: readonly CoveredComponent[],
  paramsAsWritten: string,
  msg: Message,
  req?: Message,
  notes: string[] = []
): string {
  const lines = components.map((c) => {
    let source = c.params.get('req') === true ? req : msg;
    if (
      c.params.get('req') === undefined &&
      c.name.startsWith('@') &&
      c.name !== '@status' &&
      !msg.url &&
      req
    ) {
      // R02: three directories write @authority on a response without ;req.
      source = req;
      notes.push(`${c.raw} on a response without ;req`);
    }
    if (!source) {
      throw new MissingComponent(c.raw);
    }
    return `${c.raw}: ${componentValue(c, source)}`;
  });
  lines.push(`"@signature-params": ${paramsAsWritten}`);
  return lines.join('\n');
}

const num = (v: BareItem | undefined): number | null => (typeof v === 'number' ? v : null);

/** Finds the key a keyid names in a key set: by thumbprint, then by its kid label. */
function findKey(
  keys: readonly PublicJwk[],
  keyid: string,
  notes: string[]
): { key: PublicJwk; thumbprint: string; matchedBy: 'thumbprint' | 'kid' } | null {
  for (const key of keys) {
    const t = key.thumbprint ?? jwkThumbprint(key);
    if (t && t === keyid) {
      return { key, thumbprint: t, matchedBy: 'thumbprint' };
    }
  }
  for (const key of keys) {
    const t = key.thumbprint ?? jwkThumbprint(key);
    if (t && typeof key.kid === 'string' && key.kid === keyid) {
      notes.push('keyid is the kid label of the key, not its thumbprint');
      return { key, thumbprint: t, matchedBy: 'kid' };
    }
  }
  return null;
}

/** Where a Signature-Agent value points: the key set's URL, its host and what it speaks for. */
export function directoryOf(
  value: string,
  notes: string[] = []
): { directoryUrl: string; host: string; speaksFor: 'domain' | 'url' } | null {
  let u: URL;
  try {
    u = new URL(value);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.username || u.password || !u.hostname) {
    return null;
  }
  if ((u.pathname === '/' || u.pathname === '') && !u.search) {
    notes.push('Signature-Agent names an origin, read as its well-known directory');
    u = new URL(KEY_DIRECTORY_PATH, u.origin);
  }
  u.hash = '';
  return {
    directoryUrl: u.href,
    host: u.hostname.toLowerCase(),
    speaksFor: u.pathname === KEY_DIRECTORY_PATH ? 'domain' : 'url',
  };
}

/** Verifies every Web Bot Auth signature on a request (D09). */
export function verifyRequestSignatures(
  request: SignedRequest,
  opts: VerifyOptions
): SignatureRecord[] {
  const now = opts.now ?? Math.floor(Date.now() / 1000);
  const skew = opts.clockSkewSeconds ?? SIGNATURE_CLOCK_SKEW_SECONDS;
  const maxLifetime = opts.maxLifetimeSeconds ?? SIGNATURE_MAX_LIFETIME_SECONDS;
  const headers = normalizeHeaders(request.headers);
  const records: SignatureRecord[] = [];

  let inputs: Map<string, string>;
  let signatures: Map<string, string>;
  try {
    inputs = splitDictionary(headers.get('signature-input') ?? '');
    signatures = splitDictionary(headers.get('signature') ?? '');
  } catch {
    // Unreadable fields: nothing can be attributed to a label.
    return headers.has('signature-input') ? [blankRecord('', 'invalid', 'malformed')] : [];
  }

  for (const [label, member] of inputs) {
    const notes: string[] = [];
    const record = blankRecord(label, 'invalid', null);
    record.notes = notes;
    let parsed: ReturnType<typeof parseSignatureInput>;
    try {
      parsed = parseSignatureInput(member);
    } catch {
      if (/tag\s*=\s*"web-bot-auth"/.test(member)) {
        record.reason = 'malformed';
        records.push(record);
      }
      continue;
    }
    if (parsed.params.get('tag') !== WEB_BOT_AUTH_TAG) {
      continue; // another profile's signature is not ours to judge
    }
    records.push(record);
    record.covered = parsed.components.map((c) => c.raw);
    record.created = num(parsed.params.get('created'));
    record.expires = num(parsed.params.get('expires'));
    record.nonce = parsed.params.has('nonce') ? 'present' : 'absent';
    if (record.created !== null && record.expires !== null) {
      record.lifetimeSeconds = record.expires - record.created;
      record.acceptedUntil = Math.min(record.expires, record.created + maxLifetime);
    }
    const keyid = parsed.params.get('keyid');
    record.keyid = typeof keyid === 'string' ? keyid : null;

    try {
      const sigRaw = signatures.get(label);
      if (sigRaw === undefined) {
        throw invalid('no_signature_for_label');
      }
      const sigBytes = parseBytes(sigRaw);
      if (!sigBytes || sigBytes.length === 0) {
        throw invalid('malformed');
      }
      if (record.created === null) {
        throw invalid('missing_created');
      }
      if (record.expires === null) {
        throw invalid('missing_expires');
      }
      const plain = (name: string) =>
        parsed.components.some((c) => c.name === name && c.params.size === 0);
      if (!plain('@authority') && !plain('@target-uri')) {
        throw invalid('authority_not_covered');
      }

      // Signature-Agent: the member this signature covers (rule 1).
      const agentHeader = headers.get('signature-agent');
      const covering = parsed.components.find((c) => c.name === 'signature-agent');
      if (!covering) {
        throw invalid('signature_agent_not_covered');
      }
      if (agentHeader === undefined || agentHeader.trim() === '') {
        throw invalid('no_signature_agent');
      }
      const form = agentHeader.trim().startsWith('"') ? 'string' : 'dictionary';
      let members: Map<string, string>;
      try {
        members =
          form === 'string' ? new Map([[label, agentHeader.trim()]]) : splitDictionary(agentHeader);
      } catch {
        throw invalid('malformed');
      }
      const coveredKey = covering.params.get('key');
      const memberKey = typeof coveredKey === 'string' ? coveredKey : label;
      if (form === 'dictionary' && coveredKey === undefined) {
        notes.push('the whole Signature-Agent field is covered, not one member');
      }
      if (form === 'string' && coveredKey !== undefined) {
        notes.push('the string form of Signature-Agent covered as a member');
      }
      const memberRaw = members.get(memberKey);
      // A member that is not a plain string (it carries parameters) is ignored (draft 5.2.1).
      const agentValue = memberRaw === undefined ? null : parseString(memberRaw);
      if (agentValue === null) {
        throw invalid('no_signature_agent');
      }
      const where = directoryOf(agentValue, notes);
      if (!where) {
        throw invalid('signature_agent_not_https');
      }
      record.signatureAgent = { value: agentValue, form, ...where };

      if (record.keyid === null) {
        throw invalid('malformed');
      }
      // Rule 3: the key set fetched from that URL, never a key found elsewhere.
      const keySet = opts.keySetFor(where.directoryUrl);
      if (!keySet) {
        throw unverified('key_set_unknown');
      }
      const found = findKey(keySet.keys, record.keyid, notes);
      if (!found) {
        throw unverified('keyid_not_in_key_set');
      }
      record.key = {
        thumbprint: found.thumbprint,
        matchedBy: found.matchedBy,
        kty: found.key.kty,
        crv: typeof found.key.crv === 'string' ? found.key.crv : null,
      };
      if (TEST_KEY_THUMBPRINTS.has(found.thumbprint) && !opts.allowTestKeys) {
        throw invalid('test_key');
      }
      const alg = parsed.params.get('alg');
      const algorithm = algorithmFor(found.key, typeof alg === 'string' ? alg : undefined);
      if (algorithm === 'unsupported') {
        throw invalid('unsupported_algorithm');
      }
      if (algorithm === 'mismatch') {
        throw invalid('algorithm_mismatch');
      }
      record.algorithm = algorithm;

      let base: string;
      try {
        base = signatureBase(parsed.components, member.trim(), {
          method: request.method,
          url: request.url,
          headers,
          agentMembers: members,
        });
      } catch (err) {
        if (err instanceof UnsupportedComponent) {
          throw invalid('unsupported_component');
        }
        if (err instanceof MissingComponent || err instanceof FieldError) {
          throw invalid('covered_component_missing');
        }
        throw invalid('malformed');
      }
      if (!verifyWith(found.key, algorithm, Buffer.from(base, 'utf8'), sigBytes)) {
        throw invalid('signature_mismatch');
      }

      // Time last, so a good signature out of its window says so (rule 9, D09).
      if (record.created > now + skew) {
        throw invalid('created_in_future');
      }
      if (record.expires < now - skew) {
        throw invalid('expired');
      }
      if (record.created + maxLifetime < now - skew) {
        throw invalid('past_accepted_lifetime');
      }
      record.outcome = 'verified';
      record.reason = null;
    } catch (err) {
      if (!(err instanceof Refusal)) {
        throw err;
      }
      record.outcome = err.outcome;
      record.reason = err.reason;
    }
  }
  return records;
}

function blankRecord(
  label: string,
  outcome: SignatureOutcome,
  reason: SignatureReason | null
): SignatureRecord {
  return {
    label,
    outcome,
    reason,
    signatureAgent: null,
    keyid: null,
    key: null,
    algorithm: null,
    covered: [],
    created: null,
    expires: null,
    lifetimeSeconds: null,
    acceptedUntil: null,
    nonce: 'absent',
    replay: 'not_excluded',
    notes: [],
  };
}

export interface DirectoryProof {
  label: string;
  outcome: SignatureOutcome;
  reason: SignatureReason | null;
  keyThumbprint: string | null;
  coversContentDigest: boolean;
  created: number | null;
  expires: number | null;
  notes: string[];
}

/**
 * The proof a key directory signs its own response with (draft Appendix B;
 * E.2.3): checked against the keys in its own body, bound to the authority
 * the directory was fetched from. R02 found most proofs cover only the
 * authority and three write it without `;req`; both are accepted and noted.
 * A Content-Digest that is covered must match the body; a proof created in
 * the future is refused. Fetched keys are usable with or without a proof
 * (draft 5.5), so this informs, it does not gate.
 */
export function verifyDirectoryProof(
  fetched: { requestUrl: string; headers: HeaderBag; body: Buffer | string },
  keys: readonly PublicJwk[],
  opts: Pick<VerifyOptions, 'now' | 'clockSkewSeconds' | 'allowTestKeys'> = {}
): DirectoryProof[] {
  const now = opts.now ?? Math.floor(Date.now() / 1000);
  const skew = opts.clockSkewSeconds ?? SIGNATURE_CLOCK_SKEW_SECONDS;
  const headers = normalizeHeaders(fetched.headers);
  const body = typeof fetched.body === 'string' ? Buffer.from(fetched.body) : fetched.body;
  const out: DirectoryProof[] = [];
  let inputs: Map<string, string>;
  let signatures: Map<string, string>;
  try {
    inputs = splitDictionary(headers.get('signature-input') ?? '');
    signatures = splitDictionary(headers.get('signature') ?? '');
  } catch {
    return [];
  }
  for (const [label, member] of inputs) {
    const notes: string[] = [];
    const proof: DirectoryProof = {
      label,
      outcome: 'invalid',
      reason: null,
      keyThumbprint: null,
      coversContentDigest: false,
      created: null,
      expires: null,
      notes,
    };
    try {
      const parsed = parseSignatureInput(member);
      if (parsed.params.get('tag') !== KEY_DIRECTORY_TAG) {
        continue;
      }
      out.push(proof);
      proof.created = num(parsed.params.get('created'));
      proof.expires = num(parsed.params.get('expires'));
      proof.coversContentDigest = parsed.components.some((c) => c.name === 'content-digest');
      const sig = parseBytes(signatures.get(label) ?? '');
      const keyid = parsed.params.get('keyid');
      if (!sig || typeof keyid !== 'string') {
        throw invalid('malformed');
      }
      const found = findKey(keys, keyid, notes);
      if (!found) {
        throw unverified('keyid_not_in_key_set');
      }
      proof.keyThumbprint = found.thumbprint;
      if (TEST_KEY_THUMBPRINTS.has(found.thumbprint) && !opts.allowTestKeys) {
        throw invalid('test_key');
      }
      if (proof.coversContentDigest && !contentDigestMatches(headers.get('content-digest'), body)) {
        throw invalid('content_digest_mismatch');
      }
      if (!proof.coversContentDigest) {
        notes.push('the proof does not cover content-digest');
      }
      const alg = parsed.params.get('alg');
      const algorithm = algorithmFor(found.key, typeof alg === 'string' ? alg : undefined);
      if (algorithm === 'unsupported' || algorithm === 'mismatch') {
        throw invalid(algorithm === 'unsupported' ? 'unsupported_algorithm' : 'algorithm_mismatch');
      }
      const base = signatureBase(
        parsed.components,
        member.trim(),
        { headers },
        { method: 'GET', url: fetched.requestUrl, headers: new Map() },
        notes
      );
      if (!verifyWith(found.key, algorithm, Buffer.from(base, 'utf8'), sig)) {
        throw invalid('signature_mismatch');
      }
      if (proof.created !== null && proof.created > now + skew) {
        throw invalid('created_in_future');
      }
      if (proof.expires !== null && proof.expires < now - skew) {
        throw invalid('expired');
      }
      proof.outcome = 'verified';
    } catch (err) {
      if (err instanceof Refusal) {
        proof.outcome = err.outcome;
        proof.reason = err.reason;
      } else if (out.includes(proof)) {
        proof.reason = 'malformed';
      }
    }
  }
  return out;
}

/** Every digest the field gives that we compute (sha-256, sha-512) matches the body, and there is one. */
export function contentDigestMatches(field: string | undefined, body: Buffer): boolean {
  if (!field) {
    return false;
  }
  let members: Map<string, string>;
  try {
    members = splitDictionary(field);
  } catch {
    return false;
  }
  let checked = 0;
  for (const [alg, raw] of members) {
    const hash = alg === 'sha-256' ? 'sha256' : alg === 'sha-512' ? 'sha512' : null;
    if (!hash) {
      continue;
    }
    const want = parseBytes(raw);
    if (!want || !createHash(hash).update(body).digest().equals(want)) {
      return false;
    }
    checked += 1;
  }
  return checked > 0;
}
