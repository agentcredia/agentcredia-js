/**
 * The SDK's settings at start (plan 04 G1; D58, D139, D146, D156).
 *
 * Both keys are required: the app's secret key (`AGENTCREDIA_SECRET_KEY`),
 * sent as the bearer, and its source's key (`AGENTCREDIA_SOURCE_KEY`), sent
 * in the envelope's `publicKey`, as the collector requires of a server send
 * (a send with no source is refused as `missing_source`). Either may be
 * passed at start instead of read from the environment. A missing or
 * malformed key stops the start with an error that names the variable and
 * never its value.
 */

import { COLLECTOR_URL } from './contract/answer.js';
import { DECISION_REPORTS_PATH } from './contract/decision-report.js';
import { DECISION_PATH } from './contract/decision.js';
import { isWellFormedKey, KEY_PREFIXES, SECRET_KEY_ENV_VAR, SOURCE_KEY_ENV_VAR } from './contract/keys.js';
import { POLICY_COPY_PATH, POLICY_COPY_SOURCE_PARAM } from './contract/policy-copy.js';
import { ACTOR_URL, RESULT_PATH } from './contract/result-request.js';
import { REVIEW_STATUS_PATH } from './contract/review.js';
import { TAG_CDN_ORIGIN } from './contract/tag.js';
import { TOKEN_KEY_SET_PATH } from './contract/token.js';
import { API_URL, VISITOR_DELETIONS_PATH } from './contract/visitor-deletion.js';
import { ENVIRONMENTS, isEnvironment, type Environment } from './contract/vocabulary.js';

/** A setting the SDK cannot start with. The message names the setting, never its value. */
export class AgentCrediaConfigError extends Error {
  override name = 'AgentCrediaConfigError';
}

export interface AgentCrediaOptions {
  /** The app's secret key; else `AGENTCREDIA_SECRET_KEY`. */
  secretKey?: string;
  /** The source's key; else `AGENTCREDIA_SOURCE_KEY`. */
  sourceKey?: string;
  /** The environment every event is sent under (D139): production, staging or development. */
  environment?: Environment;
  /** The collector's origin; `https://ingest.agentcredia.com` unless set. Plain http only to this machine. */
  endpoint?: string;
  /**
   * The decision service's origin, where the result token's public keys are
   * read (plan 05 G1); `https://actor.agentcredia.com` unless set. Plain
   * http only to this machine.
   */
  actorEndpoint?: string;
  /**
   * The origin the browser tag's files are fetched from, for `tagPath`
   * (plan 38 C1); `https://cdn.agentcredia.com` unless set. Plain http only
   * to this machine.
   */
  tagEndpoint?: string;
  /**
   * The API's origin, where a visitor's deletion is asked for (plan 06 H2);
   * `https://api.agentcredia.com` unless set. Plain http only to this machine.
   */
  apiEndpoint?: string;
  /** Read in place of `process.env`. */
  env?: Readonly<Record<string, string | undefined>>;
}

export interface ResolvedConfig {
  secretKey: string;
  sourceKey: string;
  environment: Environment | null;
  /** The full URL events are posted to. */
  eventsUrl: string;
  /** The full URL the token's key set is read from (plan 05 G1). */
  tokenKeysUrl: string;
  /** The full URL the tag's token requests are passed on to (plan 05 E2). */
  resultUrl: string;
  /** The origin the tag's files are fetched from, for `tagPath` (plan 38 C1). */
  tagFilesOrigin: string;
  /** The full URL a visitor's deletion is asked for and read at (plan 06 H2). */
  visitorDeletionsUrl: string;
  /** The full URL the policy copy is polled at, naming this source (plan 07 E1). */
  policyCopyUrl: string;
  /** The full URL decision reports are sent to (plan 07 E5). */
  decisionReportsUrl: string;
  /** The full URL a decision is asked for in the request path (plan 07 E4). */
  decisionUrl: string;
  /** The full URL a review's status is read under, `/{reviewId}` added (plan 07 F1). */
  reviewsUrl: string;
}

const LOOPBACK = /^(localhost|127(?:\.\d{1,3}){3}|\[::1\])$/i;

function keyFrom(
  given: string | undefined,
  env: Readonly<Record<string, string | undefined>>,
  variable: string,
  option: string,
  kind: 'secret' | 'public'
): string {
  const prefix = KEY_PREFIXES[kind];
  const value = given ?? env[variable];
  if (value === undefined || value === '') {
    throw new AgentCrediaConfigError(
      `${variable} is not set: set it, or pass ${option} when you start the SDK`
    );
  }
  if (!isWellFormedKey(value, kind)) {
    throw new AgentCrediaConfigError(
      `${given !== undefined ? option : variable} is not an AgentCredia ${kind === 'secret' ? 'secret' : 'source'} key: it should start ${prefix} and be followed by 32 letters and digits`
    );
  }
  return value;
}

export function resolveConfig(
  options: AgentCrediaOptions = {},
  eventsPath: string
): ResolvedConfig {
  const env = options.env ?? (typeof process !== 'undefined' ? process.env : {});
  const secretKey = keyFrom(options.secretKey, env, SECRET_KEY_ENV_VAR, 'secretKey', 'secret');
  const sourceKey = keyFrom(options.sourceKey, env, SOURCE_KEY_ENV_VAR, 'sourceKey', 'public');
  let environment: Environment | null = null;
  if (options.environment !== undefined) {
    if (!isEnvironment(options.environment)) {
      throw new AgentCrediaConfigError(`environment is not one of ${ENVIRONMENTS.join(', ')}`);
    }
    environment = options.environment;
  }
  let url: URL;
  try {
    url = new URL(options.endpoint ?? COLLECTOR_URL);
  } catch {
    throw new AgentCrediaConfigError('endpoint is not a URL');
  }
  // The secret key never travels in clear text off this machine.
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && LOOPBACK.test(url.hostname))) {
    throw new AgentCrediaConfigError('endpoint must be https (plain http only to this machine)');
  }
  let actor: URL;
  try {
    actor = new URL(options.actorEndpoint ?? ACTOR_URL);
  } catch {
    throw new AgentCrediaConfigError('actorEndpoint is not a URL');
  }
  if (
    actor.protocol !== 'https:' &&
    !(actor.protocol === 'http:' && LOOPBACK.test(actor.hostname))
  ) {
    throw new AgentCrediaConfigError(
      'actorEndpoint must be https (plain http only to this machine)'
    );
  }
  let tag: URL;
  try {
    tag = new URL(options.tagEndpoint ?? TAG_CDN_ORIGIN);
  } catch {
    throw new AgentCrediaConfigError('tagEndpoint is not a URL');
  }
  if (tag.protocol !== 'https:' && !(tag.protocol === 'http:' && LOOPBACK.test(tag.hostname))) {
    throw new AgentCrediaConfigError('tagEndpoint must be https (plain http only to this machine)');
  }
  let api: URL;
  try {
    api = new URL(options.apiEndpoint ?? API_URL);
  } catch {
    throw new AgentCrediaConfigError('apiEndpoint is not a URL');
  }
  if (api.protocol !== 'https:' && !(api.protocol === 'http:' && LOOPBACK.test(api.hostname))) {
    throw new AgentCrediaConfigError('apiEndpoint must be https (plain http only to this machine)');
  }
  return {
    secretKey,
    sourceKey,
    environment,
    visitorDeletionsUrl: `${api.origin}${VISITOR_DELETIONS_PATH}`,
    eventsUrl: `${url.origin}${eventsPath}`,
    tokenKeysUrl: `${actor.origin}${TOKEN_KEY_SET_PATH}`,
    resultUrl: `${actor.origin}${RESULT_PATH}`,
    tagFilesOrigin: tag.origin,
    decisionReportsUrl: `${actor.origin}${DECISION_REPORTS_PATH}`,
    decisionUrl: `${actor.origin}${DECISION_PATH}`,
    reviewsUrl: `${actor.origin}${REVIEW_STATUS_PATH}`,
    policyCopyUrl: `${actor.origin}${POLICY_COPY_PATH}?${POLICY_COPY_SOURCE_PARAM}=${encodeURIComponent(sourceKey)}`,
  };
}
