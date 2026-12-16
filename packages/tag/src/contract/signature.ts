// Copied from AgentCredia's contract (packages/contract/src/signature.ts) at release.
// Change it there, not here.

/**
 * Request signatures (plan 04 D1; D02, D08, D09; R02 Findings 2 to 4): the
 * names the verifier gives what it found, so a stored record and the screens
 * that show it read the same codes. The verifier is `packages/verifier`.
 *
 * Three outcomes, kept apart (D09, draft C.1): `verified` (the signature
 * matched a key the URL in Signature-Agent publishes), `invalid` (it did not,
 * or a rule refused it) and `unverified` (we could not decide: no key set in
 * hand for that URL, or no such key in it). They map to D08's confirmed,
 * refuted and not checked; whether a refusal can refute is D08's rule, not
 * the verifier's.
 */

export const SIGNATURE_OUTCOMES = ['verified', 'invalid', 'unverified'] as const;
export type SignatureOutcome = (typeof SIGNATURE_OUTCOMES)[number];

/** Why a signature was invalid. */
export const SIGNATURE_INVALID_REASONS = [
  /** A header could not be read as the structured field it must be. */
  'malformed',
  /** Signature-Input names a label that Signature does not carry. */
  'no_signature_for_label',
  /** No Signature-Agent member for the signature, or one with parameters. */
  'no_signature_agent',
  /** The Signature-Agent value is not an absolute HTTPS address. */
  'signature_agent_not_https',
  'missing_created',
  'missing_expires',
  /** Neither @authority nor @target-uri is covered. */
  'authority_not_covered',
  /** The Signature-Agent member is not covered, so the URL is not bound. */
  'signature_agent_not_covered',
  /** A covered header is not on the message. */
  'covered_component_missing',
  /** A covered derived component the verifier does not compute. */
  'unsupported_component',
  /** The key's type, or the alg parameter, is not one we verify. */
  'unsupported_algorithm',
  /** The alg parameter names another algorithm than the key's. */
  'algorithm_mismatch',
  /** A published test key (RFC 9421 Appendix B): its private half is public (draft 6.8). */
  'test_key',
  /** The signature does not match the message and the key. */
  'signature_mismatch',
  /** created is later than now, past the clock allowance. */
  'created_in_future',
  /** expires has passed. */
  'expired',
  /** Older than the accepted lifetime, though its own expires has not passed (D09). */
  'past_accepted_lifetime',
  /** A directory proof's Content-Digest is absent, or does not match the body. */
  'content_digest_mismatch',
] as const;
export type SignatureInvalidReason = (typeof SIGNATURE_INVALID_REASONS)[number];

/** Why a signature could not be decided. */
export const SIGNATURE_UNVERIFIED_REASONS = [
  /** No key set in hand for the URL in Signature-Agent (keys are never fetched in the request path). */
  'key_set_unknown',
  /** The key set holds no key with that keyid. */
  'keyid_not_in_key_set',
] as const;
export type SignatureUnverifiedReason = (typeof SIGNATURE_UNVERIFIED_REASONS)[number];

export type SignatureReason = SignatureInvalidReason | SignatureUnverifiedReason;

/** The tag of a Web Bot Auth request signature; a signature with another tag is not ours. */
export const WEB_BOT_AUTH_TAG = 'web-bot-auth';
/** The tag a key directory puts on the proof it signs its own response with. */
export const KEY_DIRECTORY_TAG = 'http-message-signatures-directory';
/** Where a key set speaks for the whole domain (draft 4.5); elsewhere it speaks for its URL only. */
export const KEY_DIRECTORY_PATH = '/.well-known/http-message-signatures-directory';
/** The media type a key directory is served with (draft 4.1). */
export const KEY_DIRECTORY_MEDIA_TYPE = 'application/http-message-signatures-directory+json';

/**
 * Our own signing test agent (D11, S10; plan 04 I1). It visits a company's
 * app only when someone in that company asks, from the app's Integrations
 * page, with one signed GET. Its key directory is on its own host
 * (`TEST_AGENT_HOST`: test-agent.agentcredia.com in production,
 * dev-test-agent.agentcredia.com in development, served by the API
 * locally); its entry in the agent list is ours.
 */
export const TEST_AGENT_ENTRY_ID = 'agentcredia-test-agent';
/** The product token the test agent's User-Agent starts with. */
export const TEST_AGENT_PRODUCT_TOKEN = 'AgentCredia-TestAgent';
/** How long a test agent's signature lives, in seconds. */
export const TEST_AGENT_SIGNATURE_LIFETIME_SECONDS = 300;
/** The least time between two test visits to one source, in seconds. */
export const TEST_AGENT_VISIT_INTERVAL_SECONDS = 30;
/** Why a test visit did not reach the app, as the API answers it. */
export const TEST_AGENT_NOT_REACHED = [
  'port',
  'no_address',
  'private_address',
  'tls',
  'network',
  'timeout',
] as const;
export type TestAgentNotReached = (typeof TEST_AGENT_NOT_REACHED)[number];
/** The key directory's URL for a test agent host. */
export function testAgentDirectoryUrl(host: string): string {
  return `https://${host}${KEY_DIRECTORY_PATH}`;
}

/**
 * The longest lifetime accepted from `created` (D09: no nonce store at
 * launch, so the lifetime is capped). The draft recommends no more than 24
 * hours (5.2); signers seen use 60 seconds to an hour (R02 Findings 3).
 */
export const SIGNATURE_MAX_LIFETIME_SECONDS = 86_400;
/** The clock difference allowed either side of created and expires. */
export const SIGNATURE_CLOCK_SKEW_SECONDS = 60;
