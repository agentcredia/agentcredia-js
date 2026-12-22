// Copied from AgentCredia's contract (packages/contract/src/python-constants.ts) at release.
// Change it there, not here.

/**
 * The contract's names and values as the Python SDK reads them (plan 07 G4;
 * S11, D189). The Python SDK is a second implementation of the contract, not
 * a port (S11), but its names, codes and limits are this package's, never
 * typed again by hand: `pythonConstants()` is written to
 * `packages/python/src/agentcredia/_contract.json` by
 * `pnpm --filter @agentcredia/contract python:constants`, and this package's
 * own suite fails when that file is not what the contract says today.
 *
 * Patterns are their source text; each is anchored with `^` and `$` where
 * the contract anchors it, and the Python side reads an anchored pattern as
 * a whole-string match (a JavaScript `$` never matches before a final
 * newline; Python's does). Not exported from the package's index: it is
 * tooling, not a contract a sender uses.
 */

import { AGENT_CATEGORIES, AGENT_KINDS, AGENT_NAME_BASES } from './agent.js';
import {
  COLLECTOR_URL,
  EVENTS_PATH,
  PUBLIC_KEY_FIELD,
  RETRY_AFTER_HEADER,
  RETRYABLE_STATUSES,
  SECRET_KEY_AUTH_SCHEME,
} from './answer.js';
import {
  DECISION_PATH,
  DECISION_REQUEST_VERSION,
  DECISION_STATUSES,
  DECISION_TEXT_MAX_LENGTH,
  DECISION_ACTIONS,
} from './decision.js';
import { DEFAULT_ENVELOPE_LIMITS, ENVELOPE_VERSION, EVENT_TIME_PATTERN } from './envelope.js';
import {
  CODE_MAX_LENGTH,
  CODE_SHAPE_PATTERN,
  FACT_TIERS,
  REASON_CODE_PREFIX,
  RETIRED_CODES,
} from './facts.js';
import {
  CLEARED_TOKEN_COOKIE,
  NETWORK_HEADER,
  NETWORK_HEADER_MAX_LENGTH,
  SENDER_HEADER,
  SENDER_TAG,
  TOKEN_CLEAR_PATH,
} from './forward.js';
import {
  SENDER_COUNT_MAX,
  HELD_AGENTS_MAX,
  HELD_USER_AGENT_MAX,
  HELD_AGENTS_TRACKED,
  SENDER_COUNTS_FIELD,
  SENDER_DROP_REASONS,
  SENDER_NAME_PATTERN,
} from './sender-counts.js';
import { USER_AGENT_READ_MAX_LENGTH } from './user-agent.js';
import {
  NO_DECISION_FACTS_KEY,
  NO_DECISION_ID_PATTERN,
  NO_DECISION_REASONS,
} from './no-decision.js';
import {
  HELD_DECISION_ACTIONS,
  HELD_DECISION_FACTS_KEY,
  HELD_DECISION_ID_PATTERN,
} from './held-decision.js';
import {
  CHALLENGE_OUTCOMES,
  DECISION_REPORT_KINDS,
  DECISION_REPORTS_MAX,
  DECISION_REPORTS_MAX_BYTES,
  DECISION_REPORTS_PATH,
} from './decision-report.js';
import {
  DECLARATION_BY,
  DECLARATION_FACTS_KEY,
  DECLARATION_FEATURE_PATTERN,
  TAG_ATTRIBUTES,
  TAG_CDN_ORIGIN,
  TAG_RELEASE,
} from './tag.js';
import { TAG_RELEASE_INTEGRITY } from './tag-release.js';
import { ACTIVITY_CAPTURES, LINK_ADDRESS_SETTINGS } from './activity.js';
import { TAG_MODES } from './summary.js';
import {
  TAG_FILES,
  TAG_FILES_FOLDER,
  TAG_FILE_CACHE_CONTROL,
  TAG_FILE_CONTENT_TYPE,
  TAG_FILE_MAX_BYTES,
  TAG_FILE_VERSIONS_HELD,
  TAG_SCRIPT_FILE,
  TAG_VERSION_PATTERN,
} from './tag-path.js';
import { FORWARDER_HEADER, forwarderHeader } from './forwarder.js';
import { SENDER_ID_MAX_LENGTH, SENDER_ID_PATTERN } from './identifiers.js';
import {
  SEC_PURPOSE_PREFETCH,
  SPECULATIVE_FACTS_KEY,
  SPECULATIVE_HEADERS,
  SPECULATIVE_MARKS,
  SPECULATIVE_METHOD,
} from './speculative.js';
import { TEST_LINK_FACTS_KEY, TEST_LINK_ID_PATTERN, TEST_LINK_PARAM } from './test-link.js';
import {
  KEY_BODY_ALPHABET,
  KEY_BODY_LENGTH,
  KEY_PREFIXES,
  SECRET_KEY_ENV_VAR,
  SOURCE_KEY_ENV_VAR,
} from './keys.js';
import {
  BROWSER_HEADERS_KEY,
  BROWSER_LANGUAGE_MAX_LENGTH,
  NAVIGATION_HEADERS,
  TAG_SERVED_KEY,
} from './browser-headers.js';
import { NAMED_HEADERS, NAMED_HEADERS_KEY, NAMED_HEADER_VALUE_MAX } from './named-headers.js';
import {
  CHECK_HEADERS,
  CREDENTIAL_HEADER_PATTERN,
  FORWARDING_HEADERS,
  GENERATED_SDK_HEADER_PREFIX,
  NETWORK_FACTS_KEY,
  PYTHON_PLATFORM,
  REQUEST_FACTS_KEY,
  REQUEST_HEADERS_KEY,
} from './network.js';
import {
  POLICY_COPY_MAX_KEY_SETS,
  POLICY_COPY_MAX_POLICIES,
  POLICY_COPY_MAX_ROUTES,
  POLICY_COPY_PATH,
  POLICY_COPY_POLL_SECONDS,
  POLICY_COPY_SOURCE_PARAM,
  POLICY_COPY_STATUSES,
  POLICY_COPY_VERSION_PATTERN,
} from './policy-copy.js';
import {
  CONDITION_MAX_VALUES,
  CONDITION_OPERATORS,
  HTTP_METHODS,
  POLICY_ERRORS,
  POLICY_ID_PATTERN,
  POLICY_MAX_CONDITIONS,
  POLICY_MAX_RULES,
  POLICY_NAME_MAX_LENGTH,
  POLICY_STATES,
  RATE_LIMIT_MAX_PER_MINUTE,
  RATE_LIMIT_MIN_PER_MINUTE,
  RESULT_FIELDS,
  RETRY_AFTER_MAX_SECONDS,
  RETRY_AFTER_MIN_SECONDS,
  REVIEW_EXPIRY_MAX_MINUTES,
  REVIEW_EXPIRY_MIN_MINUTES,
  REVIEW_EXPIRY_OUTCOMES,
  ROUTE_FAILURE_MODES,
  ROUTE_FALLBACKS,
  ROUTE_FIELDS,
  ROUTE_KINDS,
  CONDITION_BASES,
  ROUTE_MAX_LENGTH,
  ROUTE_TIMEOUT_DEFAULT_MS,
  ROUTE_TIMEOUT_MAX_MS,
  ROUTE_TIMEOUT_MIN_MS,
} from './policy.js';
import {
  ACTIONS,
  ACTOR_CLASSES,
  AUTOMATED_CLASSES,
  EVIDENCE_BASES,
  LEVELED_CLASSES,
  RESULT_LEVELS,
  RETRYABLE_REJECTION_CODES,
  UNASSIGNED_REASONS,
  VERSION_STAMPS,
} from './result.js';
import { ACTOR_URL, RESULT_PATH } from './result-request.js';
import { REVIEW_STATES, REVIEW_STATUS_PATH } from './review.js';
import {
  DECISION_REPORTS_INTERVAL_MS,
  DECISION_REPORTS_QUEUE_MAX,
  DECISION_REPORTS_SEND_TIMEOUT_MS,
  MEMORY_STORE_MAX_ENTRIES,
  STORE_TIMEOUT_MS,
  RATE_LIMIT_RETRY_AFTER_DEFAULT_SECONDS,
  REVIEW_POLL_SECONDS,
  POLICY_COPY_TIMEOUT_MS,
  UNAVAILABLE_RETRY_AFTER_DEFAULT_SECONDS,
} from './route-figures.js';
import {
  CALLER_FACTS_KEY,
  CUSTOMER_FACTS_KEY,
  CUSTOMER_ID_MAX_LENGTH,
  CUSTOMER_REQUEST_ID_PATTERN,
  IDENTIFIER_SECRET_MIN_LENGTH,
  SESSION_COOKIE,
  TAG_COOKIE_PREFIX,
  SESSION_IDLE_MINUTES,
  TOKEN_COOKIE,
} from './session.js';
import {
  KEY_DIRECTORY_PATH,
  SIGNATURE_CLOCK_SKEW_SECONDS,
  SIGNATURE_INVALID_REASONS,
  SIGNATURE_MAX_LIFETIME_SECONDS,
  SIGNATURE_OUTCOMES,
  SIGNATURE_UNVERIFIED_REASONS,
  WEB_BOT_AUTH_TAG,
} from './signature.js';
import { ENVIRONMENTS } from './vocabulary.js';
import { BRANDS_READ_MAX_LENGTH, SEC_CH_UA_HEADER } from './browser.js';
import {
  AGENT_ENTRY_ID_PATTERN,
  COMPANY_ID_PATTERN,
  RESULT_TOKEN_CLOCK_SKEW_SECONDS,
  RESULT_TOKEN_KEY_ID_PATTERN,
  RESULT_TOKEN_LIFETIME_SECONDS,
  RESULT_TOKEN_MAX_LENGTH,
  RESULT_TOKEN_MAX_REASONS,
  RESULT_TOKEN_SIGNATURE_BYTES,
  RESULT_TOKEN_VERSION,
  RULE_SET_VERSION_PATTERN,
  SOURCE_KEY_CODE_BYTES,
  SOURCE_KEY_CODE_PATTERN,
  TOKEN_FACTS_KEY,
  TOKEN_KEY_SET_MAX_KEYS,
  TOKEN_KEY_SET_PATH,
} from './token.js';
import {
  API_URL,
  VISITOR_DELETION_KINDS,
  VISITOR_DELETION_STATES,
  VISITOR_DELETION_VALUE_PATTERN,
  VISITOR_DELETIONS_PATH,
} from './visitor-deletion.js';

/** Every C0 and C1 control character and DEL, as the contract strips and refuses them. */
const CONTROL_CHARACTERS = '[\\u0000-\\u001f\\u007f-\\u009f]';

/** The values, written to the Python SDK's `_contract.json` in this order. */
export function pythonConstants(): Record<string, unknown> {
  return {
    $comment:
      'Generated from packages/contract by `pnpm --filter @agentcredia/contract python:constants` (plan 07 G4). Do not edit: the contract suite fails when this file is not current.',
    urls: { collector: COLLECTOR_URL, actor: ACTOR_URL, api: API_URL },
    paths: {
      events: EVENTS_PATH,
      decision: DECISION_PATH,
      tokenKeys: TOKEN_KEY_SET_PATH,
      result: RESULT_PATH,
      policyCopy: POLICY_COPY_PATH,
      reviewStatus: REVIEW_STATUS_PATH,
      decisionReports: DECISION_REPORTS_PATH,
      visitorDeletions: VISITOR_DELETIONS_PATH,
    },
    keys: {
      prefixes: KEY_PREFIXES,
      bodyLength: KEY_BODY_LENGTH,
      bodyAlphabet: KEY_BODY_ALPHABET,
      secretEnvVar: SECRET_KEY_ENV_VAR,
      sourceEnvVar: SOURCE_KEY_ENV_VAR,
      publicKeyField: PUBLIC_KEY_FIELD,
      authScheme: SECRET_KEY_AUTH_SCHEME,
    },
    envelope: {
      version: ENVELOPE_VERSION,
      limits: DEFAULT_ENVELOPE_LIMITS,
      timePattern: EVENT_TIME_PATTERN.source,
      environments: ENVIRONMENTS,
      retryableStatuses: RETRYABLE_STATUSES,
      retryableRejections: RETRYABLE_REJECTION_CODES,
      retryAfterHeader: RETRY_AFTER_HEADER,
      senderHeader: SENDER_HEADER,
    },
    result: {
      classes: ACTOR_CLASSES,
      automatedClasses: AUTOMATED_CLASSES,
      bases: EVIDENCE_BASES,
      // A Human or Human + AI result's level (D327, D356; plan 22 C1).
      levels: RESULT_LEVELS,
      leveledClasses: LEVELED_CLASSES,
      unassignedReasons: UNASSIGNED_REASONS,
      agentKinds: AGENT_KINDS,
      agentCategories: AGENT_CATEGORIES,
      agentNameBases: AGENT_NAME_BASES,
      actions: ACTIONS,
      versionStamps: VERSION_STAMPS,
      factTiers: FACT_TIERS,
      reasonCodePrefix: REASON_CODE_PREFIX,
      codeMaxLength: CODE_MAX_LENGTH,
      codeShape: CODE_SHAPE_PATTERN.source,
      retiredCodes: RETIRED_CODES,
    },
    policy: {
      states: POLICY_STATES,
      // The bases a rule may name, `borrowed` among them (D317).
      conditionBases: CONDITION_BASES,
      resultFields: RESULT_FIELDS,
      routeFields: ROUTE_FIELDS,
      routeKinds: ROUTE_KINDS,
      httpMethods: HTTP_METHODS,
      operators: CONDITION_OPERATORS,
      reviewExpiryOutcomes: REVIEW_EXPIRY_OUTCOMES,
      reviewExpiryMinMinutes: REVIEW_EXPIRY_MIN_MINUTES,
      reviewExpiryMaxMinutes: REVIEW_EXPIRY_MAX_MINUTES,
      rateLimitMinPerMinute: RATE_LIMIT_MIN_PER_MINUTE,
      rateLimitMaxPerMinute: RATE_LIMIT_MAX_PER_MINUTE,
      nameMaxLength: POLICY_NAME_MAX_LENGTH,
      maxRules: POLICY_MAX_RULES,
      maxConditions: POLICY_MAX_CONDITIONS,
      conditionMaxValues: CONDITION_MAX_VALUES,
      routeMaxLength: ROUTE_MAX_LENGTH,
      idPattern: POLICY_ID_PATTERN.source,
      errors: POLICY_ERRORS,
      failureModes: ROUTE_FAILURE_MODES,
      fallbacks: ROUTE_FALLBACKS,
      retryAfterMinSeconds: RETRY_AFTER_MIN_SECONDS,
      retryAfterMaxSeconds: RETRY_AFTER_MAX_SECONDS,
      timeoutDefaultMs: ROUTE_TIMEOUT_DEFAULT_MS,
      timeoutMinMs: ROUTE_TIMEOUT_MIN_MS,
      timeoutMaxMs: ROUTE_TIMEOUT_MAX_MS,
    },
    policyCopy: {
      sourceParam: POLICY_COPY_SOURCE_PARAM,
      pollSeconds: POLICY_COPY_POLL_SECONDS,
      timeoutMs: POLICY_COPY_TIMEOUT_MS,
      statuses: POLICY_COPY_STATUSES,
      versionPattern: POLICY_COPY_VERSION_PATTERN.source,
      maxPolicies: POLICY_COPY_MAX_POLICIES,
      maxRoutes: POLICY_COPY_MAX_ROUTES,
      maxKeySets: POLICY_COPY_MAX_KEY_SETS,
    },
    decision: {
      requestVersion: DECISION_REQUEST_VERSION,
      statuses: DECISION_STATUSES,
      actions: DECISION_ACTIONS,
      textMaxLength: DECISION_TEXT_MAX_LENGTH,
      idPattern: SENDER_ID_PATTERN.source,
      memoryStoreMaxEntries: MEMORY_STORE_MAX_ENTRIES,
      storeTimeoutMs: STORE_TIMEOUT_MS,
      rateLimitRetryAfterSeconds: RATE_LIMIT_RETRY_AFTER_DEFAULT_SECONDS,
      unavailableRetryAfterSeconds: UNAVAILABLE_RETRY_AFTER_DEFAULT_SECONDS,
      webBotAuthTag: WEB_BOT_AUTH_TAG,
    },
    signature: {
      outcomes: SIGNATURE_OUTCOMES,
      invalidReasons: SIGNATURE_INVALID_REASONS,
      unverifiedReasons: SIGNATURE_UNVERIFIED_REASONS,
      tag: WEB_BOT_AUTH_TAG,
      keyDirectoryPath: KEY_DIRECTORY_PATH,
      maxLifetimeSeconds: SIGNATURE_MAX_LIFETIME_SECONDS,
      clockSkewSeconds: SIGNATURE_CLOCK_SKEW_SECONDS,
    },
    noDecision: {
      factsKey: NO_DECISION_FACTS_KEY,
      reasons: NO_DECISION_REASONS,
      idPattern: NO_DECISION_ID_PATTERN.source,
    },
    heldDecision: {
      factsKey: HELD_DECISION_FACTS_KEY,
      actions: HELD_DECISION_ACTIONS,
      idPattern: HELD_DECISION_ID_PATTERN.source,
    },
    decisionReports: {
      kinds: DECISION_REPORT_KINDS,
      challengeOutcomes: CHALLENGE_OUTCOMES,
      max: DECISION_REPORTS_MAX,
      maxBytes: DECISION_REPORTS_MAX_BYTES,
      queueMax: DECISION_REPORTS_QUEUE_MAX,
      intervalMs: DECISION_REPORTS_INTERVAL_MS,
      sendTimeoutMs: DECISION_REPORTS_SEND_TIMEOUT_MS,
    },
    review: {
      states: REVIEW_STATES,
      pollSeconds: REVIEW_POLL_SECONDS,
    },
    token: {
      version: RESULT_TOKEN_VERSION,
      signatureBytes: RESULT_TOKEN_SIGNATURE_BYTES,
      lifetimeSeconds: RESULT_TOKEN_LIFETIME_SECONDS,
      clockSkewSeconds: RESULT_TOKEN_CLOCK_SKEW_SECONDS,
      maxLength: RESULT_TOKEN_MAX_LENGTH,
      maxReasons: RESULT_TOKEN_MAX_REASONS,
      keyIdPattern: RESULT_TOKEN_KEY_ID_PATTERN.source,
      companyIdPattern: COMPANY_ID_PATTERN.source,
      agentEntryIdPattern: AGENT_ENTRY_ID_PATTERN.source,
      ruleSetVersionPattern: RULE_SET_VERSION_PATTERN.source,
      sourceKeyCodeBytes: SOURCE_KEY_CODE_BYTES,
      sourceKeyCodePattern: SOURCE_KEY_CODE_PATTERN.source,
      keySetMaxKeys: TOKEN_KEY_SET_MAX_KEYS,
      factsKey: TOKEN_FACTS_KEY,
    },
    session: {
      cookie: SESSION_COOKIE,
      tokenCookie: TOKEN_COOKIE,
      idleMinutes: SESSION_IDLE_MINUTES,
      senderIdPattern: SENDER_ID_PATTERN.source,
      senderIdMaxLength: SENDER_ID_MAX_LENGTH,
    },
    customer: {
      factsKey: CUSTOMER_FACTS_KEY,
      requestIdPattern: CUSTOMER_REQUEST_ID_PATTERN.source,
      idMaxLength: CUSTOMER_ID_MAX_LENGTH,
      secretMinLength: IDENTIFIER_SECRET_MIN_LENGTH,
    },
    declaration: {
      factsKey: DECLARATION_FACTS_KEY,
      by: DECLARATION_BY,
      featurePattern: DECLARATION_FEATURE_PATTERN.source,
    },
    speculative: {
      factsKey: SPECULATIVE_FACTS_KEY,
      marks: SPECULATIVE_MARKS,
      headers: SPECULATIVE_HEADERS,
      secPurposePrefetch: SEC_PURPOSE_PREFETCH,
      method: SPECULATIVE_METHOD,
    },
    namedHeaders: {
      factsKey: NAMED_HEADERS_KEY,
      headers: NAMED_HEADERS,
      valueMax: NAMED_HEADER_VALUE_MAX,
    },
    testLink: {
      factsKey: TEST_LINK_FACTS_KEY,
      param: TEST_LINK_PARAM,
      idPattern: TEST_LINK_ID_PATTERN.source,
    },
    network: {
      platform: PYTHON_PLATFORM,
      checkHeaders: CHECK_HEADERS,
      forwardingHeaders: FORWARDING_HEADERS,
      generatedSdkHeaderPrefix: GENERATED_SDK_HEADER_PREFIX,
      credentialHeaderPattern: CREDENTIAL_HEADER_PATTERN.source,
      networkFactsKey: NETWORK_FACTS_KEY,
      requestHeadersKey: REQUEST_HEADERS_KEY,
      requestFactsKey: REQUEST_FACTS_KEY,
      callerFactsKey: CALLER_FACTS_KEY,
    },
    // The navigation headers' presence and the browser language (plan 29 A1; D378), and the
    // mark of a page that served the browser tag (D379).
    browserHeaders: {
      factsKey: BROWSER_HEADERS_KEY,
      headers: NAVIGATION_HEADERS,
      languageMaxLength: BROWSER_LANGUAGE_MAX_LENGTH,
      tagServedKey: TAG_SERVED_KEY,
    },
    senderCounts: {
      field: SENDER_COUNTS_FIELD,
      dropReasons: SENDER_DROP_REASONS,
      max: SENDER_COUNT_MAX,
      namePattern: SENDER_NAME_PATTERN.source,
      decisionErrorsField: 'decisionErrors',
      // Events the collector answered `excluded` (plan 26): sent only when not 0.
      excludedField: 'excluded',
      excludedCode: 'excluded',
      // What the SDK held back while paused (plan 32 B2; D393).
      heldField: 'held',
      heldAgentsField: 'heldAgents',
      heldAgentsMax: HELD_AGENTS_MAX,
      heldUserAgentMax: HELD_USER_AGENT_MAX,
      heldAgentsTracked: HELD_AGENTS_TRACKED,
      heldKeptField: 'heldKept',
    },
    tagPath: {
      senderHeader: SENDER_HEADER,
      senderTag: SENDER_TAG,
      networkHeader: NETWORK_HEADER,
      networkHeaderMaxLength: NETWORK_HEADER_MAX_LENGTH,
      tokenClearPath: TOKEN_CLEAR_PATH,
      clearedTokenCookie: CLEARED_TOKEN_COOKIE,
      tagCookiePrefix: TAG_COOKIE_PREFIX,
      userAgentReadMaxLength: USER_AGENT_READ_MAX_LENGTH,
      // The browser's Sec-CH-UA, passed on beside its User-Agent (plan 19 C3; D312).
      secChUaHeader: SEC_CH_UA_HEADER,
      brandsReadMaxLength: BRANDS_READ_MAX_LENGTH,
      // The forwarder's own name (plan 38 B1; D417): the version is the package's.
      forwarderHeader: FORWARDER_HEADER,
      forwarderName: forwarderHeader('sdk-python', '0').split('/')[0]!,
      // The tag's files under the path (plan 38 S1): what is served, and from where.
      files: {
        origin: TAG_CDN_ORIGIN,
        folder: TAG_FILES_FOLDER,
        names: TAG_FILES,
        versionPattern: TAG_VERSION_PATTERN.source,
        cacheControl: TAG_FILE_CACHE_CONTROL,
        contentType: TAG_FILE_CONTENT_TYPE,
        versionsHeld: TAG_FILE_VERSIONS_HELD,
        maxBytes: TAG_FILE_MAX_BYTES,
      },
      // The tag's element, for the helper that writes it (plan 38 C3).
      element: {
        release: TAG_RELEASE,
        integrity: TAG_RELEASE_INTEGRITY,
        script: TAG_SCRIPT_FILE,
        attributes: TAG_ATTRIBUTES,
        modes: TAG_MODES,
        actions: ACTIVITY_CAPTURES,
        linkAddresses: LINK_ADDRESS_SETTINGS,
        sourceKeyEnvVar: SOURCE_KEY_ENV_VAR,
      },
    },
    visitorDeletion: {
      kinds: VISITOR_DELETION_KINDS,
      states: VISITOR_DELETION_STATES,
      valuePattern: VISITOR_DELETION_VALUE_PATTERN.source,
    },
    controlCharacters: CONTROL_CHARACTERS,
  };
}
