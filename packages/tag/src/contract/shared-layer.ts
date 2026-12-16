// Copied from AgentCredia's contract (packages/contract/src/shared-layer.ts) at release.
// Change it there, not here.

/**
 * The shared layer's keys (plan 09 phase E; D52, D54).
 *
 * Only four kinds of key may enter anything combined across customers, and
 * only from what a customer's server observed, never from what the tag read
 * on a visitor's device (D52): a declared product name, a contact domain, a
 * network number, and a hash of a client software fingerprint. None is about
 * a visitor. No interaction, visitor identifier, route or path is a key.
 *
 * Every key counted is first written to the contribution log with the
 * company that contributed it and the week of the batch (D54), so anything
 * derived from a company can be traced and removed.
 */

import { contactDomain, declaredProductToken } from './automation.js';
import { CLIENT_FACTS_KEY, SENDER_FACTS_KEY, TAG_SENDER_NAME, readStoredSender } from './client.js';
import type { Facts } from './envelope.js';
import { ADDRESS_FACTS_KEY, REQUEST_HEADERS_KEY } from './network.js';

/** The kinds of key, and nothing else, that may enter the shared layer (D52). */
export const SHARED_KEY_KINDS = [
  'product_token',
  'contact_domain',
  'network',
  'fingerprint',
] as const;
export type SharedKeyKind = (typeof SHARED_KEY_KINDS)[number];

/** The longest shared key, in characters. */
export const SHARED_KEY_MAX_LENGTH = 200;

/** A shared key: its kind and its value, lower case as it is counted. */
export interface SharedKey {
  kind: SharedKeyKind;
  value: string;
}

export function isSharedKeyKind(v: unknown): v is SharedKeyKind {
  return (SHARED_KEY_KINDS as readonly unknown[]).includes(v);
}

/**
 * A key as it is logged and counted: trimmed, lower case and bounded; null
 * for a kind that is not one of the four, or a value that is empty, too
 * long, or holds a space or a control character (no key has either).
 */
export function sharedKey(kind: unknown, value: unknown): SharedKey | null {
  if (!isSharedKeyKind(kind) || typeof value !== 'string') {
    return null;
  }
  const v = value.trim().toLowerCase();
  // eslint-disable-next-line no-control-regex
  if (v.length === 0 || v.length > SHARED_KEY_MAX_LENGTH || /[\s\u0000-\u001f\u007f]/.test(v)) {
    return null;
  }
  return { kind, value: v };
}

/**
 * The batch week a moment falls in: the UTC date of its Monday, as
 * `YYYY-MM-DD`. Counts are made once a week, in weekly batches (D54).
 */
export function sharedBatchWeek(at: Date): string {
  const day = Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate());
  const sinceMonday = (at.getUTCDay() + 6) % 7;
  return new Date(day - sinceMonday * 86_400_000).toISOString().slice(0, 10);
}

/**
 * The fixed buckets a weekly count is stored in (plan 09 E3; D54, S8): the
 * lower bound of each, in order. A key that 7 paying companies contributed
 * is stored as 5, never as 7. Starting figures, ours to set, used only to
 * order our own review; they are confirmed before the shared layer is
 * switched on (row F1). The first is 1.
 */
export const SHARED_COUNT_BUCKET_FLOORS = [1, 2, 3, 5, 10, 25] as const;

/** The bucket a number of companies falls in, as its lower bound; null for less than one. */
export function sharedCountBucket(companies: number): number | null {
  if (!Number.isInteger(companies) || companies < 1) {
    return null;
  }
  let floor: number = SHARED_COUNT_BUCKET_FLOORS[0];
  for (const f of SHARED_COUNT_BUCKET_FLOORS) {
    if (f <= companies) {
      floor = f;
    }
  }
  return floor;
}

/** A network number as the address facts give it (`AS64500`), and nothing else. */
const NETWORK_NUMBER = /^AS\d{1,10}$/i;

const objectAt = (facts: Facts, key: string): Record<string, unknown> | null => {
  const v = facts[key];
  return typeof v === 'object' && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null;
};

/**
 * True when a stored event's facts say a customer's server reported it: it
 * names its sender, the sender is not the tag, and it carries none of the
 * tag's own facts. An event that names no sender is not taken as a server's.
 */
export function isServerSideFacts(facts: Facts): boolean {
  const sender = readStoredSender(facts[SENDER_FACTS_KEY]);
  if (sender === null || sender.startsWith(`${TAG_SENDER_NAME}/`)) {
    return false;
  }
  return facts[CLIENT_FACTS_KEY] === undefined;
}

/**
 * The keys one stored event may give the shared layer (plan 09 E2; D52,
 * S7), and nothing else: the product token its User-Agent declares, the
 * contact domain that User-Agent names, and the network number of its
 * trusted address. Only from an event a customer's server reported: the
 * tag's sends give none.
 *
 * It reads three things of the facts (the sender, the request's User-Agent
 * and the address facts' network) and returns values of those shapes only,
 * so no address, visitor identifier, route or path can come out of it. The
 * fourth kind, a fingerprint hash, is a named gap (D263): no source reads
 * one, and it is never returned.
 */
export function sharedKeysOf(facts: Facts): SharedKey[] {
  if (!isServerSideFacts(facts)) {
    return [];
  }
  const found: Array<SharedKey | null> = [];
  const ua = objectAt(facts, REQUEST_HEADERS_KEY)?.['user-agent'];
  if (typeof ua === 'string') {
    const token = declaredProductToken(ua);
    if (token) {
      found.push(sharedKey('product_token', token));
      const domain = contactDomain(ua);
      if (domain) {
        found.push(sharedKey('contact_domain', domain));
      }
    }
  }
  const network = objectAt(facts, ADDRESS_FACTS_KEY)?.network;
  if (typeof network === 'string' && NETWORK_NUMBER.test(network)) {
    found.push(sharedKey('network', network));
  }
  const out = new Map<string, SharedKey>();
  for (const k of found) {
    if (k) {
      out.set(`${k.kind}\u0000${k.value}`, k);
    }
  }
  return [...out.values()];
}
