// Copied from AgentCredia's contract (packages/contract/src/http-api.ts) at release.
// Change it there, not here.

/**
 * The HTTP API's description (plan 10 E2; D55): what a customer's server
 * sends and asks over plain HTTP, with no SDK, as an OpenAPI 3.1 document.
 *
 * It is built here, from this package's own names, codes and limits, so the
 * published description cannot say something the contract does not:
 * `httpApiDescription()` is written to `docs/developers/api/openapi.json` by
 * `pnpm --filter @agentcredia/contract http-api`, and this package's suite
 * fails when that file is not what the contract says today.
 *
 * It describes what a sender without an SDK needs: sending events, asking
 * for a decision, reporting what was done with it, a review's status, and a
 * visitor's deletion. It leaves out what only our own senders use (the tag's
 * result token request, the policy copy the SDKs keep and match locally).
 *
 * Not exported from the package's index: it is tooling, not a contract a
 * sender uses.
 */

import {
  COLLECTOR_URL,
  EVENTS_PATH,
  PUBLIC_KEY_FIELD,
  RETRYABLE_STATUSES,
  SECRET_KEY_AUTH_SCHEME,
} from './answer.js';
import { AGENT_CATEGORIES, AGENT_KINDS, AGENT_NAME_BASES } from './agent.js';
import {
  DECISION_ACTIONS,
  DECISION_PATH,
  DECISION_REQUEST_VERSION,
  DECISION_SCOPE,
  DECISION_STATUSES,
} from './decision.js';
import {
  CHALLENGE_OUTCOMES,
  DECISION_REPORT_KINDS,
  DECISION_REPORTS_MAX,
  DECISION_REPORTS_PATH,
} from './decision-report.js';
import { DEFAULT_ENVELOPE_LIMITS, ENVELOPE_VERSION, MAX_TIME_LENGTH } from './envelope.js';
import { SENDER_ID_PATTERN } from './identifiers.js';
import { KEY_BODY_LENGTH, PUBLIC_KEY_PREFIX, SECRET_KEY_PREFIX } from './keys.js';
import { ADDRESS_POSITIONS, FORWARDING_HEADERS, SIGNATURE_HEADERS } from './network.js';
import { HTTP_METHODS, REVIEW_EXPIRY_OUTCOMES, ROUTE_KINDS, ROUTE_MAX_LENGTH } from './policy.js';
import {
  ACTOR_CLASSES,
  EVIDENCE_BASES,
  REJECTION_CODES,
  RESULT_LEVELS,
  UNASSIGNED_REASONS,
  VERSION_STAMPS,
} from './result.js';
import { ACTOR_URL } from './result-request.js';
import { REVIEW_STATES, REVIEW_STATUS_PATH } from './review.js';
import { REVIEW_POLL_SECONDS } from './route-figures.js';
import {
  API_URL,
  VISITOR_DELETION_KINDS,
  VISITOR_DELETION_SCOPE,
  VISITOR_DELETION_STATES,
  VISITOR_DELETION_VALUE_PATTERN,
  VISITOR_DELETIONS_PATH,
} from './visitor-deletion.js';
import { ENVIRONMENTS } from './vocabulary.js';

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

/** The scope a secret key needs to send events (`vocabulary.ts`'s `SCOPES`). */
const EVENTS_SCOPE = 'events:write';

const ID = SENDER_ID_PATTERN.source;
const PUBLIC_KEY = `^${PUBLIC_KEY_PREFIX}[0-9A-Za-z]{${KEY_BODY_LENGTH}}$`;
const EXAMPLE_PUBLIC_KEY = `${PUBLIC_KEY_PREFIX}${'example0'.padEnd(KEY_BODY_LENGTH, '0')}`;

const time = (description: string): Json => ({
  type: 'string',
  format: 'date-time',
  maxLength: MAX_TIME_LENGTH,
  description: `${description} ISO 8601 with a zone.`,
});

const ref = (name: string): Json => ({ $ref: `#/components/schemas/${name}` });
const json = (schema: Json, example?: Json): Json => ({
  'application/json': example === undefined ? { schema } : { schema, example },
});
const refused = (description: string): Json => ({ description, content: json(ref('Refusal')) });

/** One event of kind `request`, as a server reports it. */
const EXAMPLE_EVENT: Json = {
  id: 'evt_0123456789abcdef',
  kind: 'request',
  occurredAt: '2026-12-14T10:00:00.000Z',
  route: '/orders/7',
  routeName: 'GET /orders/:id',
  environment: 'production',
  facts: {
    request: { method: 'GET', host: 'shop.example' },
    headers: { 'user-agent': 'ExampleAgent/1.0 (+https://agent.example/about)', accept: '*/*' },
    network: { peerAddress: '203.0.113.9', proxy: { kind: 'direct' } },
  },
};

/** The examples, for this package's suite to hold to its own validators. */
export const HTTP_API_EXAMPLES = {
  envelope: {
    version: ENVELOPE_VERSION,
    sentAt: '2026-12-14T10:00:00.250Z',
    [PUBLIC_KEY_FIELD]: EXAMPLE_PUBLIC_KEY,
    events: [EXAMPLE_EVENT],
  },
  decisionRequest: {
    version: DECISION_REQUEST_VERSION,
    [PUBLIC_KEY_FIELD]: EXAMPLE_PUBLIC_KEY,
    sentAt: '2026-12-14T10:00:00.050Z',
    route: 'POST /orders',
    routeKind: 'endpoint',
    method: 'POST',
    event: {
      id: 'evt_fedcba9876543210',
      kind: 'request',
      occurredAt: '2026-12-14T10:00:00.000Z',
      route: '/orders',
      facts: {
        request: { method: 'POST', host: 'shop.example' },
        headers: { 'user-agent': 'ExampleAgent/1.0 (+https://agent.example/about)' },
        network: { peerAddress: '203.0.113.9', proxy: { kind: 'direct' } },
      },
    },
  },
  decisionAnswer: {
    status: 'decided',
    decisionId: 'dec_01JD00000000000001',
    result: {
      class: 'agent',
      basis: 'declared',
      agent: { entryId: 'example-agent', nameBasis: 'declared', kind: 'user_fetcher' },
      reasons: ['rule.declared.agent_token'],
      versions: { engine: '0.2.16', rule_set: '2026-12-14.1', agent_list: '199' },
      challengePassed: false,
      addressPosition: 'declared_direct',
    },
    policy: { id: 'pol_orders', version: 3, ruleId: 'r1' },
    action: { action: 'challenge' },
    wouldHave: [],
    fallback: false,
  },
  reports: { reports: [{ decisionId: 'dec_01JD00000000000001', kind: 'applied' }] },
  reviewStatus: {
    reviewId: 'rev_01JD00000000000001',
    state: 'waiting',
    outcome: null,
    expiresAt: '2026-12-14T11:00:00.000Z',
    closedAt: null,
  },
  visitorDeletion: { kind: 'tag_session', value: 'Sess_0123456789abcdef' },
} as const;

function schemas(): { [name: string]: Json } {
  const L = DEFAULT_ENVELOPE_LIMITS;
  const agent: Json = {
    type: 'object',
    description: 'The agent, when the class is Agent or Crawler.',
    required: ['entryId', 'nameBasis', 'kind'],
    properties: {
      entryId: {
        type: ['string', 'null'],
        description:
          'Its entry on the agent list; null for unnamed automation, or a name a check refuted.',
      },
      nameBasis: {
        type: 'string',
        description: `How the name is known. Today: ${AGENT_NAME_BASES.join(', ')}.`,
      },
      kind: { type: ['string', 'null'], description: `Today: ${AGENT_KINDS.join(', ')}.` },
      category: {
        type: ['string', 'null'],
        description: `What the client is for. Today: ${AGENT_CATEGORIES.join(', ')}.`,
      },
    },
  };
  const action: Json = {
    type: 'object',
    required: ['action'],
    properties: {
      action: {
        type: 'string',
        description: `Today: ${DECISION_ACTIONS.join(', ')}. \`unavailable\` is a route's own fallback, a 503 for your client. Your code applies the action. Proceed as allow on one you do not know, and report it as not applied.`,
      },
      perMinute: { type: 'integer', description: "A rate limit's requests a minute." },
      reviewId: { type: 'string', pattern: ID, description: "A review's ID, for its status." },
      expiresAt: time('When the review expires.'),
      retryAfterSeconds: { type: 'integer', description: "A 503 fallback's Retry-After." },
    },
  };
  return {
    Event: {
      type: 'object',
      required: ['id', 'kind', 'occurredAt'],
      description:
        'One thing your server saw. Unknown fields are ignored. Every value is treated as text: length-limited, with control characters removed.',
      properties: {
        id: {
          type: 'string',
          pattern: ID,
          description:
            "Your ID for the event: random, never a person's identifier. An event sent twice with one ID is stored once, so a retry is safe.",
        },
        kind: {
          type: 'string',
          enum: ['request'],
          description: "A server reports `request`. The other kinds are the browser tag's own.",
        },
        occurredAt: time('When it happened, by your clock.'),
        route: {
          type: 'string',
          maxLength: L.maxRouteLength,
          description:
            'The path, starting with `/`. A query string or fragment is dropped; do not send one. Required on a request.',
        },
        routeName: {
          type: 'string',
          maxLength: ROUTE_MAX_LENGTH,
          description:
            'The route as your router names it, with its method: `GET /orders/:id`. Without it the route is counted by its method and path, with ID-like segments shown as `:id`.',
        },
        noRoute: {
          type: 'boolean',
          enum: [true],
          description: 'Your router matched no route (a 404). Not beside `routeName`.',
        },
        sessionId: {
          type: 'string',
          pattern: ID,
          description:
            "The session: the browser tag's session ID when the request carried its `ac_session` cookie (the cookie's value up to its last dot), else a one-way code of your own session ID. Never the session ID itself.",
        },
        environment: {
          type: 'string',
          enum: [...ENVIRONMENTS],
          description: 'A word we do not know is ignored.',
        },
        facts: ref('RequestFacts'),
      },
    },
    RequestFacts: {
      type: 'object',
      description: `What your server read from the request. At most ${L.maxFactsBytes} bytes as JSON, ${L.maxFactDepth} levels deep, strings of at most ${L.maxFactStringLength} characters. Never send the query string, the body, \`Authorization\`, \`Cookie\` or any header that may carry a credential.`,
      properties: {
        request: {
          type: 'object',
          required: ['method', 'host'],
          properties: {
            method: { type: 'string', description: 'The HTTP method.' },
            host: { type: 'string', description: 'The host the client used.' },
          },
        },
        headers: {
          type: 'object',
          description: `Request headers by lower-case name, exactly as received: \`user-agent\`, \`accept\`, \`sec-ch-ua\`, and for a signed request ${SIGNATURE_HEADERS.map((h) => `\`${h}\``).join(', ')} with every header the signature covers. A named agent is recognized from these.`,
          additionalProperties: { type: 'string' },
        },
        network: {
          type: 'object',
          description:
            "The connection, so the caller's address can be read from a position you declare. Without it no address check is made and no country or network is shown.",
          properties: {
            peerAddress: {
              type: 'string',
              description: "The connection's peer address as your server saw it.",
            },
            forwarded: {
              type: 'object',
              description: `Each forwarding header the request carried, by lower-case name, exactly as received: ${FORWARDING_HEADERS.map((h) => `\`${h}\``).join(', ')}.`,
              additionalProperties: { type: 'string' },
            },
            proxy: {
              description:
                'How your server is reached. Declare it truthfully: an address is trusted only from the position you name.',
              oneOf: [
                {
                  type: 'object',
                  required: ['kind'],
                  properties: { kind: { type: 'string', enum: ['direct'] } },
                  description: 'No proxy in front: the peer address is the caller.',
                },
                {
                  type: 'object',
                  required: ['kind', 'header', 'trustedHops'],
                  properties: {
                    kind: { type: 'string', enum: ['proxies'] },
                    header: {
                      type: 'string',
                      description: 'The forwarding header your proxies write, lower case.',
                    },
                    trustedHops: {
                      type: 'integer',
                      minimum: 1,
                      description: 'How many proxies you run or rent in front.',
                    },
                  },
                  description:
                    'Proxies in front: the caller is the entry `trustedHops` from the right of the named header.',
                },
              ],
            },
          },
        },
      },
      additionalProperties: true,
    },
    Envelope: {
      type: 'object',
      required: ['version', 'sentAt', PUBLIC_KEY_FIELD, 'events'],
      properties: {
        version: { type: 'integer', enum: [ENVELOPE_VERSION] },
        sentAt: time('When you sent it, by your clock.'),
        [PUBLIC_KEY_FIELD]: {
          type: 'string',
          pattern: PUBLIC_KEY,
          description:
            'The key of the source this server sends as. It must belong to the same app as the secret key.',
        },
        events: { type: 'array', maxItems: L.maxEvents, items: ref('Event') },
      },
    },
    EventsAnswer: {
      type: 'object',
      required: ['accepted', 'rejected'],
      properties: {
        accepted: { type: 'integer', description: 'How many events were queued.' },
        rejected: {
          type: 'array',
          description: 'Every event that was not, in your order.',
          items: {
            type: 'object',
            required: ['index', 'id', 'code'],
            properties: {
              index: { type: 'integer', description: "The event's position in your list." },
              id: {
                type: ['string', 'null'],
                description: "The event's ID when it has the shape of one.",
              },
              code: ref('RejectionCode'),
              field: { type: 'string', description: 'The field at fault, never its value.' },
              problem: { type: 'string' },
            },
          },
        },
        enforcementOff: {
          type: 'boolean',
          description:
            'Present and true while enforcement is switched off for your company: apply no policy until an answer comes without it.',
        },
      },
    },
    RejectionCode: {
      type: 'string',
      enum: [...REJECTION_CODES],
      description:
        'Retry only `rate_limited` and `unavailable`. `excluded` is final and is no failure: your app leaves that client untracked. `paused`: your plan reached its limit; stop sending until it clears.',
    },
    Refusal: {
      type: 'object',
      required: ['code'],
      description: 'The request was refused as a whole. A refusal never repeats a value you sent.',
      properties: {
        code: ref('RejectionCode'),
        field: { type: 'string' },
        problem: { type: 'string' },
      },
    },
    DecisionRequest: {
      type: 'object',
      required: ['version', PUBLIC_KEY_FIELD, 'sentAt', 'route', 'routeKind', 'method', 'event'],
      properties: {
        version: { type: 'integer', enum: [DECISION_REQUEST_VERSION] },
        [PUBLIC_KEY_FIELD]: { type: 'string', pattern: PUBLIC_KEY },
        sentAt: time('When you sent it, by your clock.'),
        route: {
          type: 'string',
          maxLength: ROUTE_MAX_LENGTH,
          description:
            'The route as your router names it (`POST /orders/:id`), never the path with its parameters filled in. It is the name your route settings and policies use.',
        },
        routeKind: { type: 'string', enum: [...ROUTE_KINDS] },
        method: { type: 'string', enum: [...HTTP_METHODS] },
        event: {
          allOf: [ref('Event')],
          description:
            "This request's own evidence. It is stored as the request's event: do not send it to the collector as well.",
        },
      },
    },
    DecisionResult: {
      type: 'object',
      required: ['class', 'basis', 'reasons', 'versions', 'challengePassed', 'addressPosition'],
      description:
        'Values grow over time: keep a class, a basis or a reason you do not know as text, and do not fail on it.',
      properties: {
        class: { type: 'string', description: `Today: ${ACTOR_CLASSES.join(', ')}.` },
        basis: { type: 'string', description: `Today: ${EVIDENCE_BASES.join(', ')}.` },
        unassignedReason: {
          type: 'string',
          description: `Present when the class is unassigned. Today: ${UNASSIGNED_REASONS.join(', ')}.`,
        },
        level: {
          type: ['string', 'null'],
          description: `On human and human_ai only: ${RESULT_LEVELS.join(', ')}. It names the kind of evidence. It is not a probability or a score.`,
        },
        contextAlone: { type: 'boolean', description: 'The level was given on context alone.' },
        agent,
        reasons: {
          type: 'array',
          items: { type: 'string' },
          description: 'The rules that decided it.',
        },
        versions: {
          type: 'object',
          required: [...VERSION_STAMPS],
          properties: Object.fromEntries(VERSION_STAMPS.map((v) => [v, { type: 'string' }])),
        },
        challengePassed: {
          type: 'boolean',
          description:
            'Your server reported a step-up passed in this session. It never changes the class.',
        },
        addressPosition: {
          type: ['string', 'null'],
          description: `Where the caller's address was read from, never the address. Today: ${ADDRESS_POSITIONS.join(', ')}.`,
        },
      },
    },
    DecisionAction: action,
    DecisionAnswer: {
      type: 'object',
      required: ['status', 'decisionId'],
      description: `\`decided\` carries the rest. \`paused\` (your plan reached its limit) and \`not_enforcing\` (enforcement is switched off for your company) carry nothing more: apply no policy and let the request proceed. Do the same for a status you do not know.`,
      properties: {
        status: { type: 'string', description: `Today: ${DECISION_STATUSES.join(', ')}.` },
        decisionId: {
          type: 'string',
          pattern: ID,
          description: 'An ID you can log, and report against.',
        },
        result: ref('DecisionResult'),
        borrowed: {
          type: ['object', 'null'],
          description:
            'The class an earlier result of the same client in this session lent an Unassigned one. A policy reads it only when it opts in.',
          properties: {
            class: { type: 'string' },
            agent,
            level: { type: ['string', 'null'] },
            sourceId: { type: 'string', description: 'The interaction the class came from.' },
          },
        },
        policy: {
          type: ['object', 'null'],
          description:
            'The enforcing policy and rule that decided; null when none applied, and the action is then allow.',
          properties: {
            id: { type: 'string' },
            version: { type: 'integer' },
            ruleId: { type: ['string', 'null'] },
            read: { type: 'string', enum: ['own', 'borrowed'] },
          },
        },
        action: ref('DecisionAction'),
        wouldHave: {
          type: 'array',
          description: 'What each policy in preview would have done. Nothing was done for these.',
          items: {
            type: 'object',
            properties: {
              policyId: { type: 'string' },
              version: { type: 'integer' },
              ruleId: { type: ['string', 'null'] },
              action: ref('DecisionAction'),
            },
          },
        },
        fallback: {
          type: 'boolean',
          description:
            "True when the action is the route's failure setting, not a policy's: the request could not be assessed in time.",
        },
      },
    },
    DecisionReports: {
      type: 'object',
      required: ['reports'],
      additionalProperties: false,
      properties: {
        reports: {
          type: 'array',
          minItems: 1,
          maxItems: DECISION_REPORTS_MAX,
          items: {
            type: 'object',
            required: ['decisionId', 'kind'],
            additionalProperties: false,
            properties: {
              decisionId: { type: 'string', pattern: ID },
              kind: { type: 'string', enum: [...DECISION_REPORT_KINDS] },
              challengeOutcome: {
                type: 'string',
                enum: [...CHALLENGE_OUTCOMES],
                description:
                  'Present exactly when the kind is `challenge`: how the step-up your code ran ended.',
              },
            },
          },
        },
      },
    },
    DecisionReportsAnswer: {
      type: 'object',
      required: ['kept', 'unknown'],
      properties: {
        kept: { type: 'integer' },
        unknown: { type: 'integer', description: 'Reports that named no decision of your app.' },
      },
    },
    ReviewStatus: {
      type: 'object',
      required: ['reviewId', 'state', 'outcome', 'expiresAt', 'closedAt'],
      properties: {
        reviewId: { type: 'string', pattern: ID },
        state: { type: 'string', enum: [...REVIEW_STATES] },
        outcome: {
          type: ['string', 'null'],
          enum: [...REVIEW_EXPIRY_OUTCOMES, null],
          description:
            'What your app does with the held effect; null while waiting. An expired review takes the outcome its policy named.',
        },
        expiresAt: time('When it expires, or expired.'),
        closedAt: { type: ['string', 'null'], format: 'date-time' },
      },
    },
    VisitorDeletionRequest: {
      type: 'object',
      required: ['kind', 'value'],
      additionalProperties: false,
      properties: {
        kind: {
          type: 'string',
          enum: [...VISITOR_DELETION_KINDS],
          description:
            "`tag_session`: the tag's session ID. `account` and `customer_session`: the one-way code you sent for your account or session ID, never the ID itself.",
        },
        value: { type: 'string', pattern: VISITOR_DELETION_VALUE_PATTERN.source },
      },
    },
    VisitorDeletion: {
      type: 'object',
      required: ['id', 'kind', 'state', 'requestedAt', 'finishedAt', 'found', 'archiveClearBy'],
      properties: {
        id: { type: 'string' },
        kind: { type: 'string', enum: [...VISITOR_DELETION_KINDS] },
        state: { type: 'string', enum: [...VISITOR_DELETION_STATES] },
        requestedAt: { type: 'string', format: 'date-time' },
        finishedAt: { type: ['string', 'null'], format: 'date-time' },
        found: {
          type: ['object', 'null'],
          description: 'What was found and removed; null until it is done.',
          properties: Object.fromEntries(
            ['visitors', 'identifiers', 'events', 'results', 'sessions', 'archiveBatches'].map(
              (k) => [k, { type: 'integer', minimum: 0 }]
            )
          ),
        },
        archiveClearBy: {
          type: ['string', 'null'],
          format: 'date-time',
          description: "By when the archive's older versions are gone; null until it is done.",
        },
      },
    },
  };
}

/** The HTTP API as an OpenAPI 3.1 document, built from the contract. */
export function httpApiDescription(): Json {
  const L = DEFAULT_ENVELOPE_LIMITS;
  const E = HTTP_API_EXAMPLES as unknown as { [name: string]: Json };
  const retry = RETRYABLE_STATUSES.join(', ');
  const secret = (scope: string): Json => [{ secretKey: [scope] }];
  const collector: Json = [{ url: COLLECTOR_URL, description: 'The collector' }];
  const actor: Json = [{ url: ACTOR_URL, description: 'The decision service' }];
  const api: Json = [{ url: API_URL, description: 'The API' }];
  const retryAfter: Json = {
    'Retry-After': {
      schema: { type: 'integer' },
      description: 'Seconds to wait before the next try.',
    },
  };
  return {
    openapi: '3.1.0',
    info: {
      title: 'AgentCredia Proof of Actor: the HTTP API',
      version: String(ENVELOPE_VERSION),
      summary: 'What a server sends and asks over HTTP, with no SDK.',
      description: [
        "This describes what a server without one of our SDKs sends and asks: events, a decision on a route you set to enforce, what you did with it, a review's status, and one visitor's deletion.",
        '',
        `**Keys.** A secret key (\`${SECRET_KEY_PREFIX}...\`) goes in the \`Authorization\` header as \`${SECRET_KEY_AUTH_SCHEME} <key>\`. Keep it on your server. The source's key (\`${PUBLIC_KEY_PREFIX}...\`) goes in the body as \`${PUBLIC_KEY_FIELD}\`, so every event says which source sent it.`,
        '',
        `**Retries.** Retry only on ${retry}, after at least what \`Retry-After\` says. Every other answer is final. An event sent again with the same ID is stored once.`,
        '',
        '**Never in the way.** Send events after your response, in the background. Nothing here blocks by default: a decision names an action, and your code applies it.',
        '',
        '**TLS.** Every host accepts TLS 1.3 only.',
        '',
        '**What is not sent.** The query string, the request body, `Authorization`, `Cookie`, any header that may carry a credential, and any identifier of a person as itself.',
      ].join('\n'),
      contact: { name: 'AgentCredia', email: 'hello@agentcredia.com' },
    },
    servers: collector,
    tags: [
      { name: 'events', description: 'Reporting what your server saw.' },
      {
        name: 'decisions',
        description:
          'Asking what your policies decide for a request, on a route you set to enforce.',
      },
      { name: 'visitors', description: "Deleting one visitor's data." },
    ],
    paths: {
      [EVENTS_PATH]: {
        servers: collector,
        post: {
          operationId: 'sendEvents',
          tags: ['events'],
          summary: 'Send events.',
          description: `At most ${L.maxEvents} events and ${L.maxBatchBytes} bytes a request. The answer names every event that was not queued; nothing is dropped silently.`,
          security: secret(EVENTS_SCOPE),
          requestBody: { required: true, content: json(ref('Envelope'), E.envelope) },
          responses: {
            '200': {
              description:
                'The envelope was read. Events not queued are in `rejected`, each with its code.',
              content: json(ref('EventsAnswer'), { accepted: 1, rejected: [] }),
            },
            '400': refused(
              'The body cannot be read (`invalid`), or it names no source (`missing_source`). Not retried.'
            ),
            '401': refused('No key, or not one that works now (`unknown_key`). Stop sending.'),
            '403': refused(
              'The key may not write events (`missing_scope`), or your plan is paused at its limit (`paused`). Stop sending.'
            ),
            '413': refused('Over a batch limit (`too_large`). Not retried as sent.'),
            '429': {
              ...(refused('Over the rate limit (`rate_limited`). Retried.') as {
                [k: string]: Json;
              }),
              headers: retryAfter,
            },
            '503': {
              ...(refused('Nothing could be queued (`unavailable`). Retried.') as {
                [k: string]: Json;
              }),
              headers: retryAfter,
            },
          },
        },
      },
      [DECISION_PATH]: {
        servers: actor,
        post: {
          operationId: 'askDecision',
          tags: ['decisions'],
          summary: 'Ask for a decision on one request.',
          description:
            "Ask only on a route you set to enforce in Routes, before your handler runs, with your own time limit (the SDKs use the route's own, 200 ms unless set, never above 2,000 ms). With no answer in time, apply the route's failure setting yourself. The request is classified, your app's policies are decided in their order, and the decision is recorded. The answer's action is for your code to apply.",
          security: secret(DECISION_SCOPE),
          requestBody: { required: true, content: json(ref('DecisionRequest'), E.decisionRequest) },
          responses: {
            '200': {
              description: 'A decision, or a status that carries none.',
              content: json(ref('DecisionAnswer'), E.decisionAnswer),
            },
            '400': refused('The request cannot be read (`invalid`, `missing_source`).'),
            '401': refused('No key, or not one that works now (`unknown_key`).'),
            '403': refused(`The key lacks \`${DECISION_SCOPE}\` (\`missing_scope\`).`),
            '413': refused('The request is too large (`too_large`).'),
            '429': {
              ...(refused('Over the rate limit (`rate_limited`).') as { [k: string]: Json }),
              headers: retryAfter,
            },
            '503': {
              ...(refused(
                "No decision could be had in the service's own time (`unavailable`). Apply the route's failure setting."
              ) as { [k: string]: Json }),
              headers: retryAfter,
            },
          },
        },
      },
      [DECISION_REPORTS_PATH]: {
        servers: actor,
        post: {
          operationId: 'reportDecisions',
          tags: ['decisions'],
          summary: 'Report what your code did with decisions.',
          description:
            'Sent in the background. `applied` or `not_applied` for an action, and `challenge` with its outcome for a step-up your code ran. A decision with no report is shown as unreported.',
          security: secret(DECISION_SCOPE),
          requestBody: { required: true, content: json(ref('DecisionReports'), E.reports) },
          responses: {
            '200': {
              description: 'How many were kept.',
              content: json(ref('DecisionReportsAnswer'), { kept: 1, unknown: 0 }),
            },
            '400': refused('The body is not a list of reports (`invalid`).'),
            '401': refused('No key, or not one that works now (`unknown_key`).'),
            '403': refused(`The key lacks \`${DECISION_SCOPE}\` (\`missing_scope\`).`),
            '429': {
              ...(refused('Over the rate limit (`rate_limited`).') as { [k: string]: Json }),
              headers: retryAfter,
            },
            '503': refused('The reports could not be kept (`unavailable`). Retried.'),
          },
        },
      },
      [`${REVIEW_STATUS_PATH}/{reviewId}`]: {
        servers: actor,
        get: {
          operationId: 'readReviewStatus',
          tags: ['decisions'],
          summary: "A review's status.",
          description: `When a decision's action is \`review\`, your app holds the request's effect, answers its own client, and asks here for the reviewer's answer, no more often than every ${REVIEW_POLL_SECONDS} seconds. There are no webhooks.`,
          security: secret(DECISION_SCOPE),
          parameters: [
            {
              name: 'reviewId',
              in: 'path',
              required: true,
              schema: { type: 'string', pattern: ID },
            },
          ],
          responses: {
            '200': {
              description: 'The review as it stands.',
              content: json(ref('ReviewStatus'), E.reviewStatus),
            },
            '401': refused('No key, or not one that works now (`unknown_key`).'),
            '403': refused(`The key lacks \`${DECISION_SCOPE}\` (\`missing_scope\`).`),
            '404': { description: 'No such review of your app.' },
            '429': {
              description: `Asked again within ${REVIEW_POLL_SECONDS} seconds.`,
              headers: retryAfter,
            },
          },
        },
      },
      [VISITOR_DELETIONS_PATH]: {
        servers: api,
        post: {
          operationId: 'deleteVisitor',
          tags: ['visitors'],
          summary: 'Ask to delete one visitor.',
          description: `With a secret key that carries \`${VISITOR_DELETION_SCOPE}\`, a scope no key is given by default. The request is a job: answered at once with an ID, its state read later. The visitor's counted row stays, with nothing that identifies it, so neither its week's count nor the month's totals change.`,
          security: secret(VISITOR_DELETION_SCOPE),
          requestBody: {
            required: true,
            content: json(ref('VisitorDeletionRequest'), E.visitorDeletion),
          },
          responses: {
            '202': { description: 'The request, queued.', content: json(ref('VisitorDeletion')) },
            '400': { description: 'The body names no visitor.' },
            '401': { description: 'No key, or not one that works now.' },
            '403': { description: `The key lacks \`${VISITOR_DELETION_SCOPE}\`.` },
          },
        },
      },
      [`${VISITOR_DELETIONS_PATH}/{id}`]: {
        servers: api,
        get: {
          operationId: 'readVisitorDeletion',
          tags: ['visitors'],
          summary: "A visitor deletion's state.",
          security: secret(VISITOR_DELETION_SCOPE),
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: {
            '200': { description: "The request's state.", content: json(ref('VisitorDeletion')) },
            '401': { description: 'No key, or not one that works now.' },
            '403': { description: `The key lacks \`${VISITOR_DELETION_SCOPE}\`.` },
            '404': { description: 'No such request of your company.' },
          },
        },
      },
    },
    components: {
      securitySchemes: {
        secretKey: {
          type: 'http',
          scheme: SECRET_KEY_AUTH_SCHEME.toLowerCase(),
          description: `Your app's secret key, \`${SECRET_KEY_PREFIX}\` and ${KEY_BODY_LENGTH} letters and digits. Each operation names the scope the key needs.`,
        },
      },
      schemas: schemas(),
    },
  };
}
