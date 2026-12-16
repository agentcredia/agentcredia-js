// Copied from AgentCredia's contract (packages/contract/src/policy-copy.ts) at release.
// Change it there, not here.

/**
 * The policy copy (plan 07 D3; D61, D63, D129): what the server SDK polls
 * from the decision service and keeps, so it can match locally (D61) and
 * verify a request's signature itself (D63), with no call in the request
 * path.
 *
 * One copy is one app's, under the app's secret key (`decisions:request`),
 * for the source whose public key the SDK names (`?publicKey=`, the source key
 * of D156; plan 07 E1), so the SDK knows its own source's ID:
 *
 *   - `source`: that source's ID, or null when no source key was named;
 *
 *   - `policies`: the app's previewing and enforcing policies in the app's
 *     own order (D185: each with its `position`, the first first), each at
 *     its latest version; a policy in observe or retired is not in it, since
 *     the SDK does nothing with one. A reorder changes the copy's version;
 *   - `routes`: the app's route settings (enforce, the timeout, the failure
 *     setting and fallback, the sensitive mark): those for every source, and
 *     those for the named source only;
 *   - `status`: `active`; `paused` while the company is paused at its plan's
 *     limit (D129), when the SDK applies no policy and every route proceeds
 *     as allow; further values (row D4's `not_enforcing`) mean the same to an
 *     SDK that does not know them;
 *   - `agentList` and `keySets`: the agent list's version and the public
 *     keys of each key directory we resolved, by the directory's URL. The
 *     SDK never fetches a key directory (D63).
 *
 * All of it is under one `version`, sent as the answer's ETag. The SDK asks
 * with `If-None-Match`; an unchanged copy is a `304` with no body, one small
 * request (D3's done-when). It keeps the last good copy and stays in observe
 * until the first arrives (row E1).
 */

import { upgradeLegacyPolicy } from './legacy-unassigned.js';
import { readPolicyDraft, readRouteSettings } from './policy.js';
import type { PolicyAction, PolicyCondition, PolicyRule, RouteSettings } from './policy.js';

/** The path the server SDK polls: `${ACTOR_URL}${POLICY_COPY_PATH}`. */
export const POLICY_COPY_PATH = '/v1/policy-copy';

/** The query parameter the SDK names its source key in: the source's public key, safe in a URL. */
export const POLICY_COPY_SOURCE_PARAM = 'publicKey';

/** How often the SDK asks, in seconds (provisional; a 304 costs one small request). */
export const POLICY_COPY_POLL_SECONDS = 30;

/**
 * How long a policy copy kept in the customer's own store may be used by a
 * fresh instance after the service last confirmed it, in seconds (plan 07
 * G6; D192, D153). An older one is not used: the instance observes until
 * its own copy arrives.
 */
export const POLICY_COPY_STORED_MAX_AGE_SECONDS = 3600;

/**
 * How old the stored copy's confirmation may grow before an instance writes
 * it again, in seconds (plan 07 G6, reopened; D193, D153): a third of the
 * age limit. A copy whose version changed is written at once. Below this
 * the confirmation is not written, so a store's write allowance goes to the
 * held results it exists for; and an instance reads the stored one first,
 * so that many instances do not each write it.
 */
export const POLICY_COPY_STORED_RECONFIRM_SECONDS = 1200;

/**
 * How long writing the copy to the customer's store may take, in
 * milliseconds (plan 07 G6; D192). The write runs after the response,
 * within the request's `waitUntil`, never in its way; past this it is
 * given up as a store that would not take it.
 */
export const POLICY_COPY_STORE_WRITE_TIMEOUT_MS = 2000;

/** The copy's statuses. Any status but `active` means the SDK applies no policy. */
export const POLICY_COPY_STATUSES = ['active', 'paused', 'not_enforcing'] as const;
export type PolicyCopyStatus = (typeof POLICY_COPY_STATUSES)[number];

/** A version: hex, as the copy's ETag carries it. */
export const POLICY_COPY_VERSION_PATTERN = /^[0-9a-f]{16,64}$/;

/** One policy as the copy carries it: what the match reads, and its ID and version for the record. */
export interface PolicyCopyPolicy {
  id: string;
  version: number;
  /** Its place in the app's order (D185); the copy lists policies by it, the first first. */
  position: number;
  state: 'preview' | 'enforce';
  where: PolicyCondition[];
  rules: PolicyRule[];
  onUnassigned: PolicyAction;
  /** Read a borrowed class for an Unassigned result (D317); absent is false. */
  readBorrowed?: boolean;
}

/** One key directory's public keys (JWKs), by the URL it was fetched from. */
export interface PolicyCopyKeySet {
  url: string;
  keys: Array<Record<string, unknown>>;
}

export interface PolicyCopy {
  version: string;
  appId: string;
  /** The source the copy is for, by ID; null when the SDK named none. */
  source: string | null;
  status: string;
  policies: PolicyCopyPolicy[];
  routes: RouteSettings[];
  agentList: string;
  keySets: PolicyCopyKeySet[];
}

/** The most policies, routes and key sets a copy carries (provisional bounds). */
export const POLICY_COPY_MAX_POLICIES = 200;
export const POLICY_COPY_MAX_ROUTES = 2000;
export const POLICY_COPY_MAX_KEY_SETS = 500;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** True when the copy tells the SDK to apply no policy (paused, not enforcing, or a status it does not know). */
export function copyAppliesNoPolicy(copy: Pick<PolicyCopy, 'status'>): boolean {
  return copy.status !== 'active';
}

/**
 * A copy read from JSON, or null when any part of it is not one. The SDK
 * keeps its last good copy rather than take a broken one. Every policy is
 * read by the contract's own validator, with Human and Human + AI allowed
 * (the API decides what may be saved; the copy carries what was).
 */
export function readPolicyCopy(input: unknown): PolicyCopy | null {
  if (!isRecord(input)) {
    return null;
  }
  const { version, appId, source, status, policies, routes, agentList, keySets } = input;
  if (
    typeof version !== 'string' ||
    !POLICY_COPY_VERSION_PATTERN.test(version) ||
    typeof appId !== 'string' ||
    appId.length === 0 ||
    appId.length > 64 ||
    !(
      source === null ||
      (typeof source === 'string' && source.length > 0 && source.length <= 64)
    ) ||
    typeof status !== 'string' ||
    status.length === 0 ||
    status.length > 32 ||
    typeof agentList !== 'string' ||
    !Array.isArray(policies) ||
    policies.length > POLICY_COPY_MAX_POLICIES ||
    !Array.isArray(routes) ||
    routes.length > POLICY_COPY_MAX_ROUTES ||
    !Array.isArray(keySets) ||
    keySets.length > POLICY_COPY_MAX_KEY_SETS
  ) {
    return null;
  }
  const outPolicies: PolicyCopyPolicy[] = [];
  let lastPosition = 0;
  for (const raw of policies) {
    // A copy from before plan 31 says onUnknown and class unknown (D392).
    const p = upgradeLegacyPolicy(raw);
    if (
      !isRecord(p) ||
      typeof p.id !== 'string' ||
      typeof p.version !== 'number' ||
      !Number.isInteger(p.version) ||
      p.version < 1 ||
      // In the app's order: positions are whole numbers, each above the one before (D185).
      typeof p.position !== 'number' ||
      !Number.isInteger(p.position) ||
      p.position <= lastPosition ||
      (p.state !== 'preview' && p.state !== 'enforce')
    ) {
      return null;
    }
    const read = readPolicyDraft(
      {
        name: p.id,
        state: p.state,
        where: p.where,
        rules: p.rules,
        onUnassigned: p.onUnassigned,
        ...(p.readBorrowed !== undefined ? { readBorrowed: p.readBorrowed } : {}),
      },
      // A copy carries what was saved; every reader takes a category (plan 17 S6).
      { allowHumanConditions: true, allowCategoryConditions: true }
    );
    if (!read.ok) {
      return null;
    }
    const { where, rules, onUnassigned, readBorrowed } = read.value;
    lastPosition = p.position;
    outPolicies.push({
      id: p.id,
      version: p.version,
      position: p.position,
      state: p.state,
      where,
      rules,
      onUnassigned,
      ...(readBorrowed ? { readBorrowed } : {}),
    });
  }
  const outRoutes: RouteSettings[] = [];
  for (const r of routes) {
    const read = readRouteSettings(r);
    if (!read.ok) {
      return null;
    }
    outRoutes.push(read.value);
  }
  const outKeySets: PolicyCopyKeySet[] = [];
  for (const k of keySets) {
    if (
      !isRecord(k) ||
      typeof k.url !== 'string' ||
      !/^https?:\/\//.test(k.url) ||
      !Array.isArray(k.keys) ||
      !k.keys.every(isRecord)
    ) {
      return null;
    }
    outKeySets.push({ url: k.url, keys: k.keys as Array<Record<string, unknown>> });
  }
  return {
    version,
    appId,
    source: source as string | null,
    status,
    policies: outPolicies,
    routes: outRoutes,
    agentList,
    keySets: outKeySets,
  };
}
