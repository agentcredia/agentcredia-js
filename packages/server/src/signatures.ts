/**
 * Verifying a request's signature in the customer's runtime (plan 07 E3;
 * D63, D09, D62).
 *
 * A signature covers one request, so a result held for an earlier request
 * cannot stand in for it: the SDK verifies each signed request itself, with
 * the embedded verifier (packages/verifier, copied into the published
 * package at release) and the key material the policy copy carries. It
 * never fetches a key directory: a signature whose directory is not in the
 * copy is unverified, never invalid (D63; the verifier's rule 1).
 *
 * Verifying is arithmetic, not a trust decision (D63): the answer is which
 * key directory and which key signed, the identity a held result is kept
 * under (D62), never a class. Every judgement stays on our side. Memory
 * only: no network call, never throws.
 */

import type { PolicyCopy } from './contract/policy-copy.js';
import type { PublicJwk } from './verifier/keys.js';
import { verifyRequestSignatures } from './verifier/verify.js';

import type { RequestLike } from './request.js';

/** One signature the SDK verified: the directory and key that signed, and how long it stands. */
export interface VerifiedSignature {
  label: string;
  /** The key directory's URL the signature names, as its keys are held in the copy. */
  directoryUrl: string;
  /** The signing key's RFC 7638 thumbprint. */
  thumbprint: string;
  /** Unix seconds: the end of the window the signature was accepted for. */
  acceptedUntil: number | null;
}

/** What one request's signatures came to here: those verified, and how many were not. */
export interface SignatureReading {
  verified: VerifiedSignature[];
  /** Signatures present that did not verify here (invalid, or no key set in the copy). */
  notVerified: number;
}

const NONE: SignatureReading = { verified: [], notVerified: 0 };

const one = (v: string | readonly string[] | undefined): string | undefined =>
  Array.isArray(v) ? v[0] : (v as string | undefined);

/**
 * The signatures on a request, verified against the copy's key sets. With no
 * copy the SDK holds no keys, so nothing verifies. The request's URL is
 * rebuilt as the client used it: `https`, the host it named (`hostHeader`
 * when the customer declares one, else `Host`) and the path with its query.
 */
export function readSignatures(
  request: RequestLike,
  copy: PolicyCopy | null,
  opts: { hostHeader?: string; now?: number } = {}
): SignatureReading {
  try {
    const headers = request.headers ?? {};
    if (one(headers['signature-input']) === undefined) {
      return NONE;
    }
    const host = one(headers[(opts.hostHeader ?? 'host').toLowerCase()])
      ?.split(',')[0]
      ?.trim();
    const path = request.originalUrl ?? request.url ?? '/';
    if (!host) {
      return NONE;
    }
    const sets = new Map(copy?.keySets.map((k) => [k.url, k.keys]) ?? []);
    const records = verifyRequestSignatures(
      {
        method: (request.method ?? 'GET').toUpperCase(),
        url: `https://${host}${path.startsWith('/') ? path : `/${path}`}`,
        headers: headers as Record<string, string | string[] | undefined>,
      },
      {
        keySetFor: (url) => {
          const keys = sets.get(url);
          return keys ? { keys: keys as unknown as PublicJwk[] } : null;
        },
        ...(opts.now !== undefined ? { now: opts.now } : {}),
      }
    );
    const verified: VerifiedSignature[] = [];
    let notVerified = 0;
    for (const r of records) {
      if (r.outcome === 'verified' && r.signatureAgent && r.key) {
        verified.push({
          label: r.label,
          directoryUrl: r.signatureAgent.directoryUrl,
          thumbprint: r.key.thumbprint,
          acceptedUntil: r.acceptedUntil,
        });
      } else {
        notVerified += 1;
      }
    }
    return { verified, notVerified };
  } catch {
    return NONE;
  }
}
