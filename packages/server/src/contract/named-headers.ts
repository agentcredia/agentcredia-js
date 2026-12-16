// Copied from AgentCredia's contract (packages/contract/src/named-headers.ts) at release.
// Change it there, not here.

/**
 * The other ways a client names itself: request headers beside the
 * User-Agent (plan 09 B6; D09, D46, D257, D265).
 *
 * Some listed clients document a header of their own (`X-Lightcrawl-Crawler:
 * 1`), a `From` address or a `Signature-Agent` as the way a site may know
 * them. Such a header is a declared name and nothing more: any client can
 * send it, so it never verifies anything.
 *
 * How it travels (D265):
 *
 *   1. A server SDK sends the headers named here, and no other, under
 *      `facts.namedHeaders`: the value of a header matched by its value, and
 *      only the fact that it was present for a header matched by presence
 *      (its value may hold a visitor's address or another site's secret, so
 *      it never leaves the customer's server).
 *   2. The ingest service keeps one only when it matches a pattern of the
 *      agent list, and keeps which pattern matched, never the value as
 *      sent: `keepDeclaredHeaders` replaces `facts.namedHeaders` with
 *      `facts.declaredHeaders`, the matched patterns, before the archive
 *      and the store. `From` can hold a person's email address: its raw
 *      value is never stored or archived, in any part of an event.
 *   3. The engine reads `facts.declaredHeaders` as a declared name of the
 *      entry that holds the pattern.
 *
 * A pattern of kind `header` (the agent list's `match_kind`):
 *
 *   `name`          the header is present (a header matched by presence)
 *   `name=value`    its value equals `value`, ignoring case and outer space
 *   `name*=value`   its value contains `value`, ignoring case
 *
 * For `signature-agent` the value is an address, compared with each address
 * the header names, whatever form it was sent in.
 */

import type { Facts } from './envelope.js';
import { REQUEST_HEADERS_KEY } from './network.js';

/** The facts key the named headers travel under, as a server SDK sends them. */
export const NAMED_HEADERS_KEY = 'namedHeaders';
/** The facts key the matched patterns are kept under, written by the ingest service only. */
export const DECLARED_HEADERS_KEY = 'declaredHeaders';

/** The longest value of a named header an SDK sends; a longer one is not sent. */
export const NAMED_HEADER_VALUE_MAX = 300;
/** The most patterns kept on one event. */
export const DECLARED_HEADERS_MAX = 20;

/**
 * The headers a server SDK sends by name (D265), and how each is matched:
 * `value` headers are sent with their value, `presence` headers only as
 * present. This list is the whole of it: a header that is not here is not
 * sent, and a pattern may name no other header (but `signature-agent`,
 * which the SDKs already send for the signature check).
 *
 * Left out on purpose, each with its reason in its entry's evidence: a
 * header whose value is a secret or differs per site (`Honeybadger-Token`,
 * `CRAWLER-IDENT`, `X-Panache-Bot`), a `Cookie`, a `Referer` and an
 * `Accept`.
 */
/**
 * The header whose value can be a person's address: never kept as sent
 * (D265). Written as a template so the copy-out's reader of imports, which
 * looks for the word before a quote, does not take it for one.
 */
export const FROM_HEADER = `from`;

export const NAMED_HEADERS = [
  { sends: 'value', name: FROM_HEADER },
  { name: 'x-datadog-origin', sends: 'value' },
  { name: 'x-requested-by', sends: 'value' },
  { name: 'x-lightcrawl-crawler', sends: 'value' },
  { name: 'x-shieldmarc-probe', sends: 'value' },
  { name: 'x-site-qwality-check', sends: 'value' },
  { name: 'x-gt-real-user-agent', sends: 'presence' },
  { name: 'x-gt-clientip', sends: 'presence' },
  { name: 'x-infranest-check', sends: 'presence' },
  { name: 'x-kpikit-probe', sends: 'presence' },
  { name: 'x-sentinel-about', sends: 'presence' },
  { name: 'x-sentinel-abuse', sends: 'presence' },
  { name: 'x-sentinel-signature', sends: 'presence' },
] as const;
export type NamedHeaderSends = (typeof NAMED_HEADERS)[number]['sends'];

/** The one header a pattern may name that is not in `NAMED_HEADERS`: the SDKs send it for the signature check. */
export const SIGNATURE_AGENT_HEADER = 'signature-agent';

const SENDS: ReadonlyMap<string, NamedHeaderSends> = new Map(
  NAMED_HEADERS.map((h) => [h.name, h.sends])
);

/** What a server SDK sends under `facts.namedHeaders`. */
export interface NamedHeadersSent {
  /** Each `value` header the request carried, by lower-case name. */
  values?: Record<string, string>;
  /** Each `presence` header the request carried, by lower-case name; never its value. */
  present?: string[];
}

/**
 * What a server SDK sends of a request's named headers, or null when it
 * carried none. `header` returns a header's value by lower-case name.
 */
export function namedHeadersOf(
  header: (name: string) => string | undefined
): NamedHeadersSent | null {
  const values: Record<string, string> = {};
  const present: string[] = [];
  for (const h of NAMED_HEADERS) {
    const value = header(h.name);
    if (value === undefined) {
      continue;
    }
    if (h.sends === 'presence') {
      present.push(h.name);
    } else if (value.length <= NAMED_HEADER_VALUE_MAX) {
      values[h.name] = value;
    }
  }
  if (present.length === 0 && Object.keys(values).length === 0) {
    return null;
  }
  return {
    ...(Object.keys(values).length > 0 ? { values } : {}),
    ...(present.length > 0 ? { present } : {}),
  };
}

export type HeaderPatternOp = 'present' | 'equals' | 'contains';
export interface HeaderPattern {
  name: string;
  op: HeaderPatternOp;
  /** Empty for `present`. */
  value: string;
}

const HEADER_NAME = /^[a-z0-9][a-z0-9-]{0,62}$/;

/** A pattern of kind `header` read into its parts, or null when it is not one. */
export function parseHeaderPattern(pattern: string): HeaderPattern | null {
  const at = pattern.indexOf('=');
  if (at === -1) {
    return HEADER_NAME.test(pattern) ? { name: pattern, op: 'present', value: '' } : null;
  }
  const contains = pattern[at - 1] === '*';
  const name = pattern.slice(0, contains ? at - 1 : at);
  const value = pattern.slice(at + 1);
  if (!HEADER_NAME.test(name) || value.length === 0 || value !== value.trim()) {
    return null;
  }
  return { name, op: contains ? 'contains' : 'equals', value };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Why a pattern of kind `header` may not join the list, or null (D46: a
 * pattern must be specific). The agent list's `patternProblem` asks this
 * for the kind `header`, after its own checks of length and characters.
 */
export function headerPatternProblem(pattern: string): string | null {
  const p = parseHeaderPattern(pattern);
  if (!p) {
    return 'not a header pattern (name, name=value or name*=value, the name in lower case)';
  }
  if (p.name === SIGNATURE_AGENT_HEADER) {
    return p.op === 'equals' && /^https:\/\/[^\s/]+\.[^\s/]+/.test(p.value)
      ? null
      : 'a signature-agent pattern is signature-agent=<https address>';
  }
  const sends = SENDS.get(p.name);
  if (sends === undefined) {
    return 'not a header the SDKs send';
  }
  if (sends === 'presence') {
    return p.op === 'present' ? null : 'that header is matched by presence only';
  }
  if (p.op === 'present') {
    return 'that header is matched by its value';
  }
  if (p.name === FROM_HEADER) {
    return p.op === 'equals' && EMAIL.test(p.value) ? null : 'a from pattern is from=<address>';
  }
  if (p.op === 'contains' && p.value.length < 3) {
    return 'too generic';
  }
  return null;
}

/** The addresses a `Signature-Agent` header names, lower case, without a trailing slash. */
export function signatureAgentAddresses(value: string): string[] {
  const quoted = [...value.matchAll(/"([^"]{1,500})"/g)].map((m) => m[1]!);
  return (quoted.length > 0 ? quoted : [value.trim()])
    .map((a) => a.trim().toLowerCase().replace(/\/+$/, ''))
    .filter((a) => a.length > 0);
}

const record = (v: unknown): Record<string, unknown> | null =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

/** `facts.namedHeaders` read as hostile: only named headers, in the shapes an SDK sends. */
export function readNamedHeaders(raw: unknown): Required<NamedHeadersSent> {
  const values: Record<string, string> = {};
  const present: string[] = [];
  const sent = record(raw);
  for (const [k, v] of Object.entries(record(sent?.values) ?? {})) {
    const name = k.toLowerCase();
    if (
      SENDS.get(name) === 'value' &&
      typeof v === 'string' &&
      v.length <= NAMED_HEADER_VALUE_MAX
    ) {
      values[name] = v;
    }
  }
  for (const k of Array.isArray(sent?.present) ? sent.present.slice(0, NAMED_HEADERS.length) : []) {
    if (typeof k === 'string' && SENDS.get(k.toLowerCase()) === 'presence') {
      present.push(k.toLowerCase());
    }
  }
  return { values, present };
}

/** True when what a request carried meets the pattern. */
export function headerPatternMatches(
  pattern: string,
  sent: Required<NamedHeadersSent>,
  signatureAgent: string | undefined
): boolean {
  const p = parseHeaderPattern(pattern);
  if (!p || headerPatternProblem(pattern) !== null) {
    return false;
  }
  if (p.name === SIGNATURE_AGENT_HEADER) {
    const want = p.value.toLowerCase().replace(/\/+$/, '');
    return signatureAgent !== undefined && signatureAgentAddresses(signatureAgent).includes(want);
  }
  if (p.op === 'present') {
    return sent.present.includes(p.name);
  }
  const value = sent.values[p.name];
  if (value === undefined) {
    return false;
  }
  const have = value.trim().toLowerCase();
  const want = p.value.toLowerCase();
  return p.op === 'equals' ? have === want : have.includes(want);
}

/**
 * An event's facts as they are kept (D265): `facts.namedHeaders` is gone,
 * and `facts.declaredHeaders` holds the list's patterns that matched,
 * sorted, when any did. Whatever a sender put under `facts.declaredHeaders`
 * is dropped: only this function writes it.
 *
 * A signature that covers a named header puts it in `facts.headers`, so it
 * can be verified. It is read there like the rest; `From`, and a header
 * matched by presence, are then removed from there too, since their values
 * are never kept. A signature that covers one of those cannot be verified
 * from what is kept, as with a credential header (D137).
 */
export function keepDeclaredHeaders(facts: Facts, patterns: readonly string[]): Facts {
  const sent = readNamedHeaders(facts[NAMED_HEADERS_KEY]);
  const headers = record(facts[REQUEST_HEADERS_KEY]);
  let keptHeaders: Record<string, unknown> | null = null;
  let signatureAgent: string | undefined;
  for (const [k, v] of Object.entries(headers ?? {})) {
    const name = k.toLowerCase();
    if (name === SIGNATURE_AGENT_HEADER && typeof v === 'string') {
      signatureAgent = v;
    }
    const sends = SENDS.get(name);
    if (sends === undefined) {
      continue;
    }
    // A named header a signature covered: read like the rest, and not kept.
    if (typeof v === 'string') {
      if (sends === 'presence') {
        if (!sent.present.includes(name)) {
          sent.present.push(name);
        }
      } else if (sent.values[name] === undefined && v.length <= NAMED_HEADER_VALUE_MAX) {
        sent.values[name] = v;
      }
    }
    // Kept only where the value is no person's and a signature may need it.
    if (sends === 'presence' || name === FROM_HEADER) {
      keptHeaders ??= { ...headers };
      delete keptHeaders[k];
    }
  }
  const matched = [
    ...new Set(patterns.filter((p) => headerPatternMatches(p, sent, signatureAgent))),
  ]
    .sort()
    .slice(0, DECLARED_HEADERS_MAX);
  const out: Record<string, unknown> = { ...facts };
  delete out[NAMED_HEADERS_KEY];
  delete out[DECLARED_HEADERS_KEY];
  if (keptHeaders) {
    out[REQUEST_HEADERS_KEY] = keptHeaders;
  }
  if (matched.length > 0) {
    out[DECLARED_HEADERS_KEY] = matched;
  }
  return out as Facts;
}

/** The matched patterns an event keeps, read strictly. */
export function declaredHeadersOf(facts: Facts): string[] {
  const raw = facts[DECLARED_HEADERS_KEY];
  return Array.isArray(raw)
    ? raw.filter((p): p is string => typeof p === 'string').slice(0, DECLARED_HEADERS_MAX)
    : [];
}
