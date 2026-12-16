// Copied from AgentCredia's request signature verifier (packages/verifier/src/keys.ts) at release.
// Change it there, not here.

/**
 * Public keys: their RFC 7638 thumbprint, the published test keys, and one
 * signature check per key type, on the platform's own cryptography (S2).
 * Ed25519 is what every signer uses today (R02 Findings 3); P-256 and RSA
 * are verified too, as RFC 9421 defines them.
 */

import { createHash, createPublicKey, verify, constants } from 'node:crypto';

/** A public key as a key set or the agent list holds it; unknown members are ignored. */
export interface PublicJwk {
  kty: string;
  crv?: string;
  x?: string;
  y?: string;
  n?: string;
  e?: string;
  kid?: string | null;
  thumbprint?: string;
  [member: string]: unknown;
}

/** RFC 7638: the SHA-256 of the required members in order, base64url; null for a type we do not use. */
export function jwkThumbprint(k: PublicJwk): string | null {
  const required =
    k.kty === 'OKP'
      ? { crv: k.crv, kty: k.kty, x: k.x }
      : k.kty === 'EC'
        ? { crv: k.crv, kty: k.kty, x: k.x, y: k.y }
        : k.kty === 'RSA'
          ? { e: k.e, kty: k.kty, n: k.n }
          : null;
  if (!required || Object.values(required).some((v) => typeof v !== 'string')) {
    return null;
  }
  return createHash('sha256').update(JSON.stringify(required)).digest('base64url');
}

/**
 * The test keys of RFC 9421 Appendix B, by thumbprint, computed from the
 * RFC's own keys: their private halves are published, so a signature by one
 * proves nothing (draft 6.8). B.1.2 and B.1.4 sign the draft's test vectors.
 */
export const TEST_KEY_THUMBPRINTS: ReadonlyMap<string, string> = new Map([
  ['BHj8s0GPnMEQtkaULIM-PLgEhLBbuGUQ1vMxmBWZzEo', 'RFC 9421 B.1.1 RSA'],
  ['oD0HwocPBSfpNy5W3bpJeyFGY_IQ_YpqxSjQ3Yd-CLA', 'RFC 9421 B.1.2 RSA-PSS'],
  ['ydQXMtvbsOsZyFir-Y7A8t7fKEM1gbKPvyFkdpu4fvI', 'RFC 9421 B.1.3 ECC P-256'],
  ['poqkLGiymh_W0uP6PZFw-dvez3QJT5SolqXBCW38r0U', 'RFC 9421 B.1.4 Ed25519'],
]);

/** The algorithm a key verifies with, given the signature's `alg` (optional). */
export type KeyAlgorithm = 'ed25519' | 'ecdsa-p256-sha256' | 'rsa-pss-sha512' | 'rsa-v1_5-sha256';

/**
 * Which algorithm to use, `mismatch` when `alg` names one the key cannot
 * do, or `unsupported` for a key type we do not verify.
 */
export function algorithmFor(
  key: PublicJwk,
  alg: string | undefined
): KeyAlgorithm | 'mismatch' | 'unsupported' {
  const allowed: KeyAlgorithm[] =
    key.kty === 'OKP' && key.crv === 'Ed25519'
      ? ['ed25519']
      : key.kty === 'EC' && key.crv === 'P-256'
        ? ['ecdsa-p256-sha256']
        : key.kty === 'RSA'
          ? ['rsa-pss-sha512', 'rsa-v1_5-sha256']
          : [];
  if (allowed.length === 0) {
    return 'unsupported';
  }
  if (alg === undefined) {
    return allowed[0]!;
  }
  return (allowed as string[]).includes(alg) ? (alg as KeyAlgorithm) : 'mismatch';
}

/** True when `signature` over `data` verifies with `key` under `algorithm`. Never throws. */
export function verifyWith(
  key: PublicJwk,
  algorithm: KeyAlgorithm,
  data: Buffer,
  signature: Buffer
): boolean {
  try {
    const material = {
      kty: key.kty,
      ...(key.crv ? { crv: key.crv } : {}),
      ...(key.x ? { x: key.x } : {}),
      ...(key.y ? { y: key.y } : {}),
      ...(key.n ? { n: key.n } : {}),
      ...(key.e ? { e: key.e } : {}),
    };
    const pub = createPublicKey({ key: material as never, format: 'jwk' });
    switch (algorithm) {
      case 'ed25519':
        return verify(null, data, pub, signature);
      case 'ecdsa-p256-sha256':
        return verify('sha256', data, { key: pub, dsaEncoding: 'ieee-p1363' }, signature);
      case 'rsa-pss-sha512':
        return verify(
          'sha512',
          data,
          { key: pub, padding: constants.RSA_PKCS1_PSS_PADDING, saltLength: 64 },
          signature
        );
      case 'rsa-v1_5-sha256':
        return verify('sha256', data, pub, signature);
    }
  } catch {
    return false;
  }
}
