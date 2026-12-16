/**
 * The customer's own identifiers (plan 05 G4; D113, D123, D125, D137).
 *
 * The customer's code may say, for a request, its own account ID, its own
 * session ID and its request ID:
 *
 *   client.identify(req, { accountId, sessionId, requestId });
 *
 * The account and session IDs never leave the customer's runtime: each is
 * turned into a one-way code, HMAC-SHA-256 keyed with `identifierSecret`
 * (base64url), as a caller's API key is (D137), and only the code is sent.
 * The customer can make the same code to find a record. Without
 * `identifierSecret` they are not sent at all. The request ID is sent as
 * given, when it has the shape of one (letters, digits and `._:-`, up to
 * 128), so our records can be matched to the customer's logs (D123).
 *
 * A request with no session cookie is grouped by the session code, else the
 * account code (D125). With none of them, how it is grouped waits for the
 * monthly code of stage 4 (D113).
 */

import { createHmac } from 'node:crypto';

import { CUSTOMER_ID_MAX_LENGTH, CUSTOMER_REQUEST_ID_PATTERN, type CustomerFacts } from './contract/session.js';

/** What the customer's code may pass for a request. */
export interface CustomerIds {
  /** Your own account ID for the person or caller, if you know it. */
  accountId?: string;
  /** Your own session ID, if you keep one. */
  sessionId?: string;
  /** Your request ID, as your logs carry it. */
  requestId?: string;
}

/** The longest account or session ID read, in characters; a longer one is not sent (a contract value). */
export { CUSTOMER_ID_MAX_LENGTH };

/** The one-way code of one of the customer's identifiers, separated by what it is. */
export function customerCodeOf(secret: string, what: 'account' | 'session', id: string): string {
  return createHmac('sha256', secret).update(`${what}\u0000${id}`, 'utf8').digest('base64url');
}

const usable = (v: unknown): v is string =>
  typeof v === 'string' && v.length > 0 && v.length <= CUSTOMER_ID_MAX_LENGTH;

/** What is sent of the identifiers, or null when nothing is. Never throws. */
export function customerFactsOf(
  secret: string | null,
  ids: CustomerIds | undefined
): CustomerFacts | null {
  if (!ids || typeof ids !== 'object') {
    return null;
  }
  const out: CustomerFacts = {};
  try {
    if (secret && usable(ids.accountId)) {
      out.accountCode = customerCodeOf(secret, 'account', ids.accountId);
    }
    if (secret && usable(ids.sessionId)) {
      out.sessionCode = customerCodeOf(secret, 'session', ids.sessionId);
    }
    if (typeof ids.requestId === 'string' && CUSTOMER_REQUEST_ID_PATTERN.test(ids.requestId)) {
      out.requestId = ids.requestId;
    }
  } catch {
    return null;
  }
  return Object.keys(out).length > 0 ? out : null;
}
