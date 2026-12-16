// Copied from AgentCredia's contract (packages/contract/src/certificate.ts) at release.
// Change it there, not here.

/**
 * The client certificate check (plan 04 D3; D06, D07, D08, D10; R02
 * Findings 9): a customer's endpoint validated a client certificate under
 * an operator's published certificate authority and says so. We never see
 * that TLS connection, so the result names the check as verified by the
 * customer's endpoint, and its scope is the platform (D06): today one
 * operator offers it, ChatGPT calling MCP servers.
 *
 * A server SDK sends the endpoint's statement under `facts.clientCertificate`
 * (G2 sends it). It is taken only on a server-side source (api or mcp), and
 * a statement a proxy put in a header only from a trusted position, the same
 * rule as the address (D10). The statement is replaced by the outcome.
 */

/** The key the endpoint's statement travels under in an event's facts. */
export const CLIENT_CERTIFICATE_FACTS_KEY = 'clientCertificate';
/** The key the outcome is written under, once the statement is dropped. */
export const CERTIFICATE_RESULT_KEY = 'certificate';

/** What the customer's endpoint says about the client certificate it saw. */
export interface ClientCertificateFacts {
  /**
   * Where the server read it: its own TLS connection, or a header the
   * customer's TLS-terminating proxy set (RFC 9440 Client-Cert, or the
   * platform's equivalent), which counts only from a trusted position.
   */
  from: 'tls_connection' | 'proxy_header';
  /** The endpoint validated the chain against the authority it was configured to trust. */
  validated: boolean;
  /** The certificate's DNS subject alternative names. */
  subjectNames: string[];
  /** The SHA-256 fingerprint (hex) of the authority the chain ended in, when the endpoint reports it. */
  authorityFingerprint?: string;
}

/** The sources a statement is taken on: a server's, never the browser tag's. */
export const CERTIFICATE_SOURCE_TYPES = ['api', 'mcp'] as const;

/** Why a client certificate check was not checked (D08). */
export const CERTIFICATE_NOT_CHECKED_REASONS = [
  /** The endpoint said nothing about a certificate. */
  'not_stated',
  /** A statement on a source where an endpoint cannot make one (the web tag). */
  'not_a_server_source',
  /** A statement from a proxy header, and the position is not trusted (D10). */
  'untrusted_position',
  /** The certificate's name or authority is not one an entry publishes. */
  'unknown_authority',
  /** The certificate failed, but the operator does not say it is always presented (D08). */
  'not_always_present',
] as const;
export type CertificateNotCheckedReason = (typeof CERTIFICATE_NOT_CHECKED_REASONS)[number];

export interface CertificateCheckOutcome {
  /** Null when no entry publishes the certificate's name. */
  entryId: string | null;
  check: 'client_certificate';
  outcome: 'confirmed' | 'refuted' | 'not_checked';
  reason: CertificateNotCheckedReason | null;
  scope: 'agent' | 'operator' | 'platform' | null;
  /** Who verified: always the customer's endpoint, never us (D07). */
  verifiedBy: 'customer_endpoint';
}

/** What replaces the statement in a stored event. */
export interface CertificateFacts {
  from: ClientCertificateFacts['from'] | null;
  checks: CertificateCheckOutcome[];
}

/**
 * Reads where an entry's certificate is published: `SAN <dns name>`,
 * optionally followed by `; CA sha256:<hex>` when the authority's
 * fingerprint is known. Null when the reference is neither.
 */
export function parseCertificateRef(
  ref: string | null
): { subjectName: string; authorityFingerprint: string | null } | null {
  const m = /^\s*SAN\s+([a-z0-9.*-]+)\s*(?:;\s*CA\s+sha256:([0-9a-f]{64}))?\s*$/i.exec(ref ?? '');
  if (!m) {
    return null;
  }
  return {
    subjectName: m[1]!.toLowerCase(),
    authorityFingerprint: m[2] ? m[2].toLowerCase() : null,
  };
}
