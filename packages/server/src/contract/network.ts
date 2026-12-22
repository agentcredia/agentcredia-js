// Copied from AgentCredia's contract (packages/contract/src/network.ts) at release.
// Change it there, not here.

/**
 * Where a caller's address came from, and what the address checks found
 * (plan 04 D2; D02, D08, D10, D58, D87; R10).
 *
 * A server SDK sends raw facts about the connection under `facts.network`
 * and makes no trust decision (D10, D58; the SDK row G2 sends them). We
 * decide here whether the address is from a trusted position:
 *
 *   - `collector_connection`: an event the tag sent straight to our
 *     collector; the address is the collector's own connection;
 *   - `edge_platform`: edge middleware on a platform that sets the client's
 *     address itself (Cloudflare Workers, Vercel, Netlify), read from that
 *     platform's own header;
 *   - `declared_direct`: a server the customer declared has no proxy in
 *     front: the connection's peer is the caller;
 *   - `declared_proxy`: a server behind proxies the customer declared, read
 *     from the forwarding header they named, that many hops from the right;
 *   - `untrusted`: anything else. An address check is then not checked.
 *
 * The address itself is used in memory and dropped: the archive and the
 * store keep the position and the checks' outcomes, never the address (D87).
 */

/** The key a sender's network facts travel under in an event's facts. */
export const NETWORK_FACTS_KEY = 'network';
/**
 * The key the request headers a check needs travel under, by lower-case
 * name, exactly as received (G2 sends them; D2 reads `user-agent` to find
 * the entries a request declares).
 */
export const REQUEST_HEADERS_KEY = 'headers';
/**
 * The key the request line travels under (G2 sends it): its method and the
 * host the client used, which a signature covers (`@method`, `@authority`;
 * behind a proxy the SDK passes the original host, R10). The path is the
 * event's route.
 */
export const REQUEST_FACTS_KEY = 'request';
export interface RequestFacts {
  method: string;
  host: string;
}
/** The headers a request signature travels in (RFC 9421, Web Bot Auth). */
export const SIGNATURE_HEADERS = ['signature', 'signature-input', 'signature-agent'] as const;

/**
 * The request headers a server SDK sends under `facts.headers` (G2; D09,
 * D58): those the checks and rules read, exactly as received. Beside these
 * it sends any header named `GENERATED_SDK_HEADER_PREFIX...` and any header a
 * signature covers, so the signature can be verified, never one that
 * `isCredentialHeader` names. Nothing else. `sec-ch-ua` is the low-entropy
 * client hint a Chromium browser sends on every request: its brands name the
 * browser on the record (plan 19 C3; D312). No high-entropy hint is ever
 * read.
 */
export const CHECK_HEADERS = ['user-agent', 'accept', 'sec-ch-ua', ...SIGNATURE_HEADERS] as const;

/** The prefix of the headers a Stainless-generated SDK adds (R04 signal `x_stainless_headers`). */
export const GENERATED_SDK_HEADER_PREFIX = 'x-stainless-';

/**
 * The forwarding headers a server SDK sends by name under
 * `facts.network.forwarded`, raw (D10): the standard ones and the edge
 * platforms' own, beside the one a customer's declared proxy layout names.
 * They carry addresses: the ingest service replaces them with the
 * position and the checks' outcomes before the archive (D87).
 */
export const FORWARDING_HEADERS = [
  'forwarded',
  'x-forwarded-for',
  'x-real-ip',
  'true-client-ip',
  'cf-connecting-ip',
  'fastly-client-ip',
  'x-nf-client-connection-ip',
  'x-vercel-forwarded-for',
  'x-client-ip',
  'x-cluster-client-ip',
] as const;

/** The platform a server SDK on Node names in `facts.network.platform`. */
export const NODE_PLATFORM = 'node';

/** The platform the Python SDK names in `facts.network.platform` (plan 07 G4). */
export const PYTHON_PLATFORM = 'python';

/**
 * A header name that may carry a credential, matched without regard to case
 * (D137). Since plan 10 C2 that includes the headers an identity proxy in
 * front of the customer's app writes about the signed-in person (a signed
 * assertion, or the person's name, email or groups): a client can name any
 * header in its own `Signature-Input`, and none of these may leave the
 * customer's server because a client asked for it.
 */
export const CREDENTIAL_HEADER_PATTERN =
  /(authorization|cookie|api[-_]?key|token|secret|passw(or)?d|session|credential|^auth|-auth|auth-|jwt|assertion|oidc|principal|remote-user|forwarded-(email|user|preferred-username|groups))/i;
const CREDENTIAL_HEADER = CREDENTIAL_HEADER_PATTERN;

/**
 * True for a header that may carry a credential (D137): never sent by an
 * SDK, whatever covers or names it. A signature that covers one cannot be
 * verified from what we receive.
 */
export function isCredentialHeader(name: string): boolean {
  return CREDENTIAL_HEADER.test(name);
}

/** The key the derived outcome is written under, once the network facts are dropped. */
export const ADDRESS_FACTS_KEY = 'address';

/**
 * How the customer says their server is reached (R10; declared in the SDK's
 * configuration and sent with the facts). Absent means not declared.
 */
export type ProxyLayout =
  /** No proxy in front: the peer address is the caller. */
  | { kind: 'direct' }
  /**
   * Proxies the customer runs or rents in front: the caller is the entry
   * `trustedHops` from the right of the named header (X-Forwarded-For style).
   */
  | { kind: 'proxies'; header: string; trustedHops: number };

/** Edge platforms that set the client's address in a header of their own. */
export const EDGE_PLATFORM_HEADERS = {
  'cloudflare-workers': 'cf-connecting-ip',
  'vercel-edge': 'x-real-ip',
  'netlify-edge': 'x-nf-client-connection-ip',
} as const;
export type EdgePlatform = keyof typeof EDGE_PLATFORM_HEADERS;

/**
 * Edge platforms that give the function the viewer's address itself, with no
 * header (plan 38 B1; D417 point 5): a forwarder there reports it as the
 * peer address. CloudFront gives a Lambda@Edge function the viewer's address
 * as the request's `clientIp`; its `CloudFront-Viewer-Address` header also
 * carries a port and is not read. Only a standalone forwarder names one of
 * these.
 */
export const EDGE_PLATFORM_PEERS = ['cloudfront'] as const;
export type EdgePeerPlatform = (typeof EDGE_PLATFORM_PEERS)[number];

/**
 * Cloudflare's Pseudo IPv4 (plan 38 A1): where a zone overwrites
 * `CF-Connecting-IP` with a made-up IPv4 address, `Cf-Pseudo-IPv4` holds the
 * same value and the visitor's own address is in `CF-Connecting-IPv6`. A
 * forwarder on Cloudflare then reports that one.
 */
export const CLOUDFLARE_PSEUDO_IPV4_HEADER = 'cf-pseudo-ipv4';
export const CLOUDFLARE_IPV6_HEADER = 'cf-connecting-ipv6';

/** The platform name of Cloudflare Workers, as `EDGE_PLATFORM_HEADERS` keys it. */
export const CLOUDFLARE_PLATFORM = 'cloudflare-workers' satisfies EdgePlatform;

/**
 * The visitor's address as Cloudflare gave it to a Worker (plan 38 D1):
 * `CF-Connecting-IP`, unless Pseudo IPv4 overwrote it (`Cf-Pseudo-IPv4`
 * holds the same value) and `CF-Connecting-IPv6` is there, which is then
 * the visitor's own. What a Worker reports under `cf-connecting-ip`.
 */
export function cloudflareAddress(
  connectingIp: string | null | undefined,
  pseudoIpv4: string | null | undefined,
  connectingIpv6: string | null | undefined
): string | undefined {
  if (connectingIp && pseudoIpv4 && connectingIpv6 && pseudoIpv4.trim() === connectingIp.trim()) {
    return connectingIpv6;
  }
  return connectingIp ?? undefined;
}

/** What a server SDK sends about the connection, as raw facts (D10, D58). */
export interface NetworkFacts {
  /** The connection's peer address as the server saw it. */
  peerAddress?: string;
  /** Each forwarding header the request carried, by lower-case name, exactly as received. */
  forwarded?: Record<string, string>;
  /** Where the SDK runs: `node`, or an edge platform. */
  platform?: string;
  proxy?: ProxyLayout;
}

export const ADDRESS_POSITIONS = [
  'collector_connection',
  'edge_platform',
  'declared_direct',
  'declared_proxy',
  'untrusted',
] as const;
export type AddressPosition = (typeof ADDRESS_POSITIONS)[number];

/** Why an address check was not checked (D08). */
export const ADDRESS_NOT_CHECKED_REASONS = [
  /** The address is not from a trusted position (D10). */
  'untrusted_position',
  /** No address to check. */
  'no_address',
  /** The entry has no ranges in hand, or names no host for reverse DNS. */
  'nothing_published',
  /** It missed, but the operator does not say the check is always present, so it cannot refute (D08, D46). */
  'not_always_present',
  /** The reverse lookup failed or found nothing. */
  'lookup_failed',
  'lookup_timed_out',
  /** The company's reverse lookups for this minute are used up (S6). */
  'limit_reached',
] as const;
export type AddressNotCheckedReason = (typeof ADDRESS_NOT_CHECKED_REASONS)[number];

/** One address check's outcome for one entry. */
export interface AddressCheckOutcome {
  entryId: string;
  check: 'address_range' | 'reverse_dns' | 'operator_asn';
  outcome: 'confirmed' | 'refuted' | 'not_checked';
  /** Null unless not checked. */
  reason: AddressNotCheckedReason | null;
  /** The scope a pass gives (D06), from the entry. */
  scope: 'agent' | 'operator' | 'platform' | null;
}

/**
 * The network's type, as IPinfo's lookup gives it (plan 13 S6; D226). Any
 * other word an answer gives is read as `unknown`.
 */
export const NETWORK_TYPES = [
  'hosting',
  'isp',
  'business',
  'education',
  'government',
  'unknown',
] as const;
export type NetworkType = (typeof NETWORK_TYPES)[number];

/** True for one of `NETWORK_TYPES`. */
export function isNetworkType(value: unknown): value is NetworkType {
  return typeof value === 'string' && (NETWORK_TYPES as readonly string[]).includes(value);
}

/**
 * What the network lookup reads, field by field (plan 13 S5): the network's
 * type and the hosting flag, the one flag for all masking (`anonymous`, the
 * Core plan's `is_anonymous`), the four kinds and residential proxy, and the
 * masking service's name. Each is present and true, present and false, or
 * not checked with its reason.
 */
export const NETWORK_LOOKUP_FIELDS = [
  'networkType',
  'hosting',
  'anonymous',
  'vpn',
  'proxy',
  'tor',
  'relay',
  'residentialProxy',
  'service',
] as const;
export type NetworkLookupField = (typeof NETWORK_LOOKUP_FIELDS)[number];

/**
 * Why a field of the network lookup was not checked (plan 13 S2, S4, S5, S8
 * to S11). A list of its own beside `ADDRESS_NOT_CHECKED_REASONS`, which is
 * the address checks'; the words the two share mean the same.
 */
export const NETWORK_LOOKUP_NOT_CHECKED_REASONS = [
  /** The address is not from a trusted position (D10): nothing is looked up. */
  'untrusted_position',
  /** The lookups are off: no token in this environment (S4). */
  'off',
  /**
   * No public address to look up: private, loopback, link-local, reserved
   * or not an address at all. Never sent to IPinfo (S2; added by plan 13 B2).
   */
  'not_public',
  /** The answer had no such field: the plan does not give it (S5). */
  'not_in_plan',
  /** The month's budget for callers' lookups is spent (S9). */
  'budget_spent',
  /** The company's lookups for this minute, or those in flight, are used up (S10). */
  'limit_reached',
  /** The lookup failed, or was refused, or its answer was not of the expected shape (S5, S8). */
  'lookup_failed',
  'lookup_timed_out',
  /** The cache could not be read, so no lookup was made (S11). */
  'cache_unavailable',
  /**
   * The masking flag, the address's own, was not asked: no result of this
   * event depended on it (D303; plan 13 F1). The network's type is asked by
   * the network's own address and says nothing of this address's masking.
   */
  'not_needed',
  /**
   * The address facts file names no network for the address, so its type
   * could not be asked by the network's own address (D303; plan 13 F1).
   */
  'network_not_known',
] as const;
export type NetworkLookupNotCheckedReason = (typeof NETWORK_LOOKUP_NOT_CHECKED_REASONS)[number];

/**
 * What the network lookup found for a trusted address (plan 13 S5, S14),
 * stored with the event under `facts.address.lookup`. `null` is not checked,
 * and its reason is under `notChecked`; the address is never in it.
 */
export interface NetworkLookup {
  networkType: NetworkType | null;
  hosting: boolean | null;
  anonymous: boolean | null;
  vpn: boolean | null;
  proxy: boolean | null;
  tor: boolean | null;
  relay: boolean | null;
  residentialProxy: boolean | null;
  /**
   * The masking service's name, where the plan gives it; `''` when the plan
   * gives names and this answer named none (plan 13 B2).
   */
  service: string | null;
  /** The reason of each field that is null. */
  notChecked: Partial<Record<NetworkLookupField, NetworkLookupNotCheckedReason>>;
  /** The day the answer was had from IPinfo (`YYYY-MM-DD`, UTC); null when nothing was. */
  checkedAt: string | null;
  /**
   * The network's own name and domain as IPinfo's answer gives them (`as.name`,
   * `as.domain`; the founder, 7 December 2026, row D1): an organization's, never
   * a person's. Null when the answer gave none; absent on a lookup stored
   * before row D1, which the record shows by its AS number alone.
   */
  networkName?: string | null;
  networkDomain?: string | null;
  /**
   * The engine needed this address's masking flag for a result (D303), so it
   * was asked, whatever came of it. Absent on a lookup that did not need it
   * and on every lookup stored before D303's design (plan 13 F1); with it, a
   * flag that could not be had keeps hosting from counting (D304).
   */
  maskingNeeded?: true;
}

/**
 * Why a masking flag the engine needed could not be had, each of which keeps
 * hosting from counting (D304, amending D292's last line).
 */
export const MASKING_NOT_HAD_REASONS = [
  'budget_spent',
  'limit_reached',
  'lookup_failed',
  'lookup_timed_out',
] as const satisfies readonly NetworkLookupNotCheckedReason[];

/** The longest network name and domain kept from an answer. */
export const NETWORK_NAME_MAX = 200;
export const NETWORK_DOMAIN_MAX = 253;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * A stored lookup read back, field by field (for the record's screens): null
 * when it is not an object, and any field not of its kind read as not
 * checked, never guessed.
 */
export function readStoredLookup(v: unknown): NetworkLookup | null {
  if (!isRecord(v)) {
    return null;
  }
  const flag = (x: unknown): boolean | null => (typeof x === 'boolean' ? x : null);
  const word = (x: unknown, max: number): string | null =>
    typeof x === 'string' && x.length <= max ? x : null;
  const raw = isRecord(v.notChecked) ? v.notChecked : {};
  const notChecked: NetworkLookup['notChecked'] = {};
  for (const field of NETWORK_LOOKUP_FIELDS) {
    const reason = raw[field];
    if ((NETWORK_LOOKUP_NOT_CHECKED_REASONS as readonly unknown[]).includes(reason)) {
      notChecked[field] = reason as NetworkLookupNotCheckedReason;
    }
  }
  const out: NetworkLookup = {
    networkType: isNetworkType(v.networkType) ? v.networkType : null,
    hosting: flag(v.hosting),
    anonymous: flag(v.anonymous),
    vpn: flag(v.vpn),
    proxy: flag(v.proxy),
    tor: flag(v.tor),
    relay: flag(v.relay),
    residentialProxy: flag(v.residentialProxy),
    service: word(v.service, 100),
    notChecked,
    // The day only, from a stored day or a stored time.
    checkedAt:
      typeof v.checkedAt === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v.checkedAt)
        ? v.checkedAt.slice(0, 10)
        : null,
  };
  if ('networkName' in v) {
    out.networkName = word(v.networkName, NETWORK_NAME_MAX);
  }
  if ('networkDomain' in v) {
    out.networkDomain = word(v.networkDomain, NETWORK_DOMAIN_MAX);
  }
  if (v.maskingNeeded === true) {
    out.maskingNeeded = true;
  }
  return out;
}

/** A lookup with every field not checked for one reason: the address untrusted, the lookups off. */
export function networkLookupNotChecked(reason: NetworkLookupNotCheckedReason): NetworkLookup {
  const notChecked: Partial<Record<NetworkLookupField, NetworkLookupNotCheckedReason>> = {};
  for (const field of NETWORK_LOOKUP_FIELDS) {
    notChecked[field] = reason;
  }
  return {
    networkType: null,
    hosting: null,
    anonymous: null,
    vpn: null,
    proxy: null,
    tor: null,
    relay: null,
    residentialProxy: null,
    service: null,
    notChecked,
    checkedAt: null,
  };
}

/**
 * Why a hosting network does not count (D226, D291, D292, D304): a VPN or a
 * relay flagged, the one masking flag set with the kind not checked, a
 * network on the reviewed list of networks that carry people, or a masking
 * flag the engine needed that could not be had (which of
 * `MASKING_NOT_HAD_REASONS` is under the lookup's `notChecked.anonymous`).
 */
export const HOSTING_NOT_COUNTED_REASONS = [
  'vpn',
  'relay',
  'masked_kind_not_checked',
  'network_carries_people',
  'masking_not_checked',
] as const;
export type HostingNotCountedReason = (typeof HOSTING_NOT_COUNTED_REASONS)[number];

/** Whether an event's network is a hosting one, and whether that counts (D291). */
export interface HostingCount {
  /** The lookup typed the network `hosting`. */
  hosting: boolean;
  /** It is hosting and nothing below keeps it from counting. */
  counts: boolean;
  /** Why a hosting network does not count; null when it counts or is not hosting. */
  notCountedBecause: HostingNotCountedReason | null;
}

/**
 * The one reader that says whether hosting counts (D291, D292), from the
 * stored address facts alone: the engine gives `inferred.network.hosting`
 * only where it counts, and the API shows what it says. It reads no list:
 * the mark of a network that carries people was set when the event was
 * stored. Only a flag that was set holds hosting back; masking not checked
 * at all does not (plan 13 S9), unless the engine needed the flag and it
 * could not be had (D304, amending D292): a lookup marked `maskingNeeded`
 * whose one flag is not checked for one of `MASKING_NOT_HAD_REASONS` gives
 * `masking_not_checked`. A lookup stored before D303's design has no mark,
 * so it reads as it did.
 */
export function hostingCount(address: AddressFacts | null | undefined): HostingCount {
  const lookup = address?.lookup;
  if (!address || address.position === 'untrusted' || lookup?.networkType !== 'hosting') {
    return { hosting: false, counts: false, notCountedBecause: null };
  }
  const notCounted = (because: HostingNotCountedReason): HostingCount => ({
    hosting: true,
    counts: false,
    notCountedBecause: because,
  });
  if (address.networkCarriesPeople === true) {
    return notCounted('network_carries_people');
  }
  if (lookup.vpn === true) {
    return notCounted('vpn');
  }
  if (lookup.relay === true) {
    return notCounted('relay');
  }
  if (lookup.anonymous === true && (lookup.vpn !== false || lookup.relay !== false)) {
    return notCounted('masked_kind_not_checked');
  }
  const notHad = lookup.notChecked?.anonymous;
  if (
    lookup.maskingNeeded === true &&
    lookup.anonymous === null &&
    notHad !== undefined &&
    (MASKING_NOT_HAD_REASONS as readonly string[]).includes(notHad)
  ) {
    return notCounted('masking_not_checked');
  }
  return { hosting: true, counts: true, notCountedBecause: null };
}

/**
 * The masking flags any one of which, known and set, keeps a network from
 * reading as an ISP's (D327): what an ISP's address gives cannot be said of
 * an address that masks another.
 */
const ISP_MASKING_FLAGS = [
  'anonymous',
  'vpn',
  'proxy',
  'tor',
  'relay',
  'residentialProxy',
] as const;

/**
 * The one reader that says an event's network is an ISP's (plan 22 C1;
 * D327), beside `hostingCount`, from the stored address facts alone: a
 * trusted position, the lookup's type `isp`, and no masking flag known and
 * set. A lookup not made, or stored before plan 13, gives no ISP. Masking
 * not checked is no reason to ask for it: a level is never a reason to send
 * an address (`maskingMatters`, D308).
 */
export function ispNetwork(address: AddressFacts | null | undefined): boolean {
  const lookup = address?.lookup;
  if (!address || address.position === 'untrusted' || lookup?.networkType !== 'isp') {
    return false;
  }
  return !ISP_MASKING_FLAGS.some((flag) => lookup[flag] === true);
}

/** What replaces the network facts in a stored event (D87). */
export interface AddressFacts {
  position: AddressPosition;
  /**
   * The country (ISO 3166 alpha-2) and network (`AS<number>`) of a trusted
   * address, from the address facts file (plan 04 B3; credit "IP address
   * data powered by IPinfo"); null when untrusted or unknown. An untrusted
   * address could be any the caller chose, so it gives neither.
   */
  country?: string | null;
  network?: string | null;
  /** Why the position is untrusted, in words a person reads; null when trusted. */
  untrustedBecause: string | null;
  /**
   * The caller's address, from a trusted position (D221, which amends D87);
   * null when untrusted, and absent on an event stored before D221. Kept
   * for the record's screens; no rule reads it.
   */
  ip?: string | null;
  checks: AddressCheckOutcome[];
  /**
   * What the network lookup found (plan 13; D226, S14). Absent on an event
   * stored before plan 13, which shows Not read and gives no fact.
   */
  lookup?: NetworkLookup;
  /**
   * The network is on the reviewed list of networks that carry people,
   * marked when the event was stored (D291); a replay reads the mark and no
   * list. Absent before plan 13.
   */
  networkCarriesPeople?: boolean;
}
