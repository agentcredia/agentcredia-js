// Copied from AgentCredia's request signature verifier (packages/verifier/src/structured.ts) at release.
// Change it there, not here.

/**
 * The part of HTTP Structured Fields (RFC 8941) that Signature-Input,
 * Signature and Signature-Agent use: a Dictionary split into its members,
 * an Inner List of strings with parameters, parameters, a String and a Byte
 * Sequence. Strict where the value is ours to judge (a malformed field is
 * refused, never guessed at), and bounded: every input is a request header a
 * stranger wrote.
 */

/** The longest header value read; longer is refused as malformed. */
export const MAX_FIELD_LENGTH = 8_192;

export class FieldError extends Error {}

export type BareItem = string | number | boolean;

/**
 * Splits a Dictionary into members, label to the member's raw text. A member
 * with no `=` is a Boolean true, kept as `?1` with its parameters.
 */
export function splitDictionary(value: string): Map<string, string> {
  if (value.length > MAX_FIELD_LENGTH) {
    throw new FieldError('field too long');
  }
  const out = new Map<string, string>();
  let depth = 0;
  let inString = false;
  let inBytes = false;
  let current = '';
  const push = () => {
    const m = current.trim();
    current = '';
    if (m === '') {
      return;
    }
    const eq = m.indexOf('=');
    const semi = m.indexOf(';');
    const isBoolean = eq === -1 || (semi !== -1 && semi < eq);
    const label = isBoolean ? (semi === -1 ? m : m.slice(0, semi)) : m.slice(0, eq);
    if (!/^[a-z*][a-z0-9_\-.*]*$/.test(label)) {
      throw new FieldError('bad dictionary key');
    }
    out.set(label, isBoolean ? `?1${semi === -1 ? '' : m.slice(semi)}` : m.slice(eq + 1));
  };
  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i]!;
    if (inString) {
      current += ch;
      if (ch === '\\') {
        current += value[i + 1] ?? '';
        i += 1;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (inBytes) {
      current += ch;
      if (ch === ':') {
        inBytes = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === ':') {
      inBytes = true;
    } else if (ch === '(') {
      depth += 1;
    } else if (ch === ')') {
      depth -= 1;
    } else if (ch === ',' && depth === 0) {
      push();
      continue;
    }
    current += ch;
  }
  if (inString || inBytes || depth !== 0) {
    throw new FieldError('unterminated');
  }
  push();
  return out;
}

/** Reads `;a=1;b="x";c` into a map. */
export function parseParameters(text: string): Map<string, BareItem> {
  const params = new Map<string, BareItem>();
  const re = /;\s*([a-z*][a-z0-9_\-.*]*)(?:=("(?:[^"\\]|\\.)*"|[^;\s]+))?/gy;
  const rest = text.trim();
  let m: RegExpExecArray | null;
  let consumed = 0;
  while ((m = re.exec(rest)) !== null) {
    consumed = re.lastIndex;
    const raw = m[2];
    let v: BareItem;
    if (raw === undefined) {
      v = true;
    } else if (raw.startsWith('"')) {
      v = raw.slice(1, -1).replace(/\\(.)/g, '$1');
    } else if (/^-?\d{1,15}$/.test(raw)) {
      v = Number(raw);
    } else if (raw === '?1' || raw === '?0') {
      v = raw === '?1';
    } else if (/^[A-Za-z*][A-Za-z0-9:/!#$%&'*+\-.^_`|~]*$/.test(raw)) {
      v = raw;
    } else {
      throw new FieldError('bad parameter value');
    }
    params.set(m[1]!, v);
  }
  if (consumed !== rest.length) {
    throw new FieldError('bad parameters');
  }
  return params;
}

export interface CoveredComponent {
  /** The component name, lower case: `@authority`, `signature-agent`. */
  name: string;
  params: Map<string, BareItem>;
  /** Exactly as written, for the signature base: `"signature-agent";key="sig1"`. */
  raw: string;
}

/** Reads one Signature-Input member: `("@authority" "a";key="x");created=1;...`. */
export function parseSignatureInput(member: string): {
  components: CoveredComponent[];
  params: Map<string, BareItem>;
} {
  const text = member.trim();
  const close = text.indexOf(')');
  if (!text.startsWith('(') || close === -1) {
    throw new FieldError('not an inner list');
  }
  const inner = text.slice(1, close);
  const components: CoveredComponent[] = [];
  const re = /\s*"([^"\\]*)"((?:;[a-z*][a-z0-9_\-.*]*(?:="(?:[^"\\]|\\.)*"|=[^\s;")]+)?)*)/gy;
  let m: RegExpExecArray | null;
  let consumed = 0;
  while ((m = re.exec(inner)) !== null) {
    consumed = re.lastIndex;
    components.push({ name: m[1]!, params: parseParameters(m[2] ?? ''), raw: m[0].trim() });
  }
  if (inner.slice(consumed).trim() !== '') {
    throw new FieldError('bad inner list');
  }
  return { components, params: parseParameters(text.slice(close + 1)) };
}

/** A String item's value, or null when the text is not one. */
export function parseString(text: string): string | null {
  const t = text.trim();
  const m = /^"((?:[^"\\]|\\["\\])*)"$/.exec(t);
  return m ? m[1]!.replace(/\\(["\\])/g, '$1') : null;
}

/** A Byte Sequence's bytes (`:base64:`), or null. */
export function parseBytes(text: string): Buffer | null {
  const m = /^:([A-Za-z0-9+/]*={0,2}):$/.exec(text.trim());
  return m ? Buffer.from(m[1]!, 'base64') : null;
}
