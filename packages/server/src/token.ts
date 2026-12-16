/**
 * The result token, verified offline (plan 05 C2; D62, D63, D100, S3).
 *
 * The decision service signs a token with Ed25519 and publishes the public
 * half of each live key at `TOKEN_KEY_SET_PATH`; the SDK verifies with that
 * set and Node's own crypto, so it needs no dependency and makes no call per
 * request. A token is bound to the source the SDK sends as: its source key
 * (`AGENTCREDIA_SOURCE_KEY`, D156) gives the code the token must carry. Row
 * G1 reads the token from the request's cookie and keeps the set fresh.
 *
 * Nothing here logs or reports the token or a key.
 */

import { createHash, createPublicKey, verify, type KeyObject } from 'node:crypto';

import { readTokenKeySet, sourceKeyCode, verifyResultToken, type ResultTokenClaims, type ResultTokenProblem, type TokenKeySet, type TokenSignatureCheck } from './contract/token.js';

/** The source's key code: the first 16 bytes of the SHA-256 of its public key. */
export function sourceCodeOf(sourceKey: string): string {
  return sourceKeyCode(new Uint8Array(createHash('sha256').update(sourceKey, 'utf8').digest()));
}

/** A signature check over a key set, each key imported once. */
export function keySetSignatureCheck(set: TokenKeySet): TokenSignatureCheck {
  const imported = new Map<string, KeyObject>();
  for (const k of set.keys) {
    imported.set(
      k.kid,
      createPublicKey({ key: { kty: k.kty, crv: k.crv, x: k.x }, format: 'jwk' })
    );
  }
  return (kid, input, signature) => {
    const key = imported.get(kid);
    if (!key) {
      return 'unknown_key';
    }
    try {
      return verify(null, Buffer.from(input, 'ascii'), key, signature) ? 'valid' : 'invalid';
    } catch {
      return 'invalid';
    }
  };
}

/** The key set from the service's answer, already parsed from JSON; null when it is not one. */
export function readKeySet(body: unknown): TokenKeySet | null {
  return readTokenKeySet(body);
}

export interface TokenVerifier {
  /** The token's claims, or why it was not accepted. Never throws. */
  verify(
    token: unknown,
    nowMs?: number
  ): { ok: true; claims: ResultTokenClaims } | { ok: false; problem: ResultTokenProblem };
  /** Takes a newer key set, as the service published it. */
  setKeys(set: TokenKeySet): void;
}

/**
 * A verifier for one source. The key set starts as given and is replaced
 * whole by `setKeys`, so a key the service stopped publishing stops verifying
 * at the next read of the set.
 */
export function createTokenVerifier(opts: {
  sourceKey: string;
  keys: TokenKeySet;
  now?: () => number;
}): TokenVerifier {
  const source = sourceCodeOf(opts.sourceKey);
  const now = opts.now ?? Date.now;
  let check = keySetSignatureCheck(opts.keys);
  return {
    verify(token, nowMs) {
      try {
        const r = verifyResultToken(token, {
          checkSignature: check,
          expected: { source },
          nowMs: nowMs ?? now(),
        });
        return r.ok ? { ok: true, claims: r.claims } : r;
      } catch {
        return { ok: false, problem: 'malformed' };
      }
    },
    setKeys(set) {
      check = keySetSignatureCheck(set);
    },
  };
}
