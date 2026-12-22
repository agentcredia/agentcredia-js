// AgentCredia: a forwarder for the browser tag. https://docs.agentcredia.com
// Built from forwarders/cloudfront-sends.ts of @agentcredia/tag. Do not edit: take a newer copy instead.
/* eslint-disable */

"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// forwarders/cloudfront-sends.ts
var cloudfront_sends_exports = {};
__export(cloudfront_sends_exports, {
  KEY_HELD_MS: () => KEY_HELD_MS,
  PROXY_KEY_SECRET_HEADER: () => PROXY_KEY_SECRET_HEADER,
  createHandler: () => createHandler,
  handler: () => handler
});
module.exports = __toCommonJS(cloudfront_sends_exports);

// ../contract/src/vocabulary.ts
var SCOPES = [
  "events:write",
  "decisions:request",
  "data:read",
  "visitors:delete",
  "tag:forward"
];

// ../contract/src/keys.ts
var PUBLIC_KEY_PREFIX = "ac_pk_";
var SECRET_KEY_PREFIX = "ac_sk_";
var KEY_KINDS = ["public", "secret"];
var KEY_PREFIXES = {
  public: PUBLIC_KEY_PREFIX,
  secret: SECRET_KEY_PREFIX
};
function keyKind(value) {
  if (typeof value !== "string") {
    return null;
  }
  for (const kind of KEY_KINDS) {
    const prefix = KEY_PREFIXES[kind];
    if (value.length > prefix.length && value.startsWith(prefix)) {
      return kind;
    }
  }
  return null;
}
var KEY_BODY_LENGTH = 32;
var KEY_BODY_ALPHABET = range("0", "9") + range("A", "Z") + range("a", "z");
function range(first, last) {
  let out = "";
  for (let c = first.charCodeAt(0); c <= last.charCodeAt(0); c += 1) {
    out += String.fromCharCode(c);
  }
  return out;
}
function isWellFormedKey(value, kind) {
  const k = keyKind(value);
  if (k === null || kind !== void 0 && k !== kind) {
    return false;
  }
  const body = value.slice(KEY_PREFIXES[k].length);
  if (body.length !== KEY_BODY_LENGTH) {
    return false;
  }
  for (let i = 0; i < body.length; i += 1) {
    if (!KEY_BODY_ALPHABET.includes(body[i])) {
      return false;
    }
  }
  return true;
}

// ../contract/src/tag.ts
var TAG_CDN_ORIGIN = "https://cdn.agentcredia.com";

// ../contract/src/text.ts
var REMOVED = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\u2028\u2029]/g;
function stripControlCharacters(value) {
  return value.replace(REMOVED, "");
}

// ../contract/src/envelope.ts
var DEFAULT_ENVELOPE_LIMITS = {
  maxEvents: 100,
  maxBatchBytes: 200 * 1024,
  maxRouteLength: 2048,
  maxFactsBytes: 16 * 1024,
  maxFactKeyLength: 64,
  maxFactStringLength: 1024,
  maxFactArrayItems: 100,
  maxFactDepth: 4
};

// ../contract/src/session.ts
var SESSION_IDLE_MINUTES = 30;
var TAG_COOKIE_PREFIX = "ac_";
var TOKEN_COOKIE = "ac_token";
var SESSION_COOKIE_MAX_AGE_SECONDS = SESSION_IDLE_MINUTES * 60;

// ../contract/src/answer.ts
var COLLECTOR_URL = "https://ingest.agentcredia.com";
var EVENTS_PATH = "/v1/events";
var SECRET_KEY_AUTH_SCHEME = "Bearer";

// ../contract/src/user-agent.ts
var USER_AGENT_READ_MAX_LENGTH = 512;

// ../contract/src/browser.ts
var BRANDS_READ_MAX_LENGTH = 512;
var SEC_CH_UA_HEADER = "sec-ch-ua";
function keptSecChUa(value) {
  if (typeof value !== "string" || value.length === 0 || value.length > BRANDS_READ_MAX_LENGTH) {
    return null;
  }
  return stripControlCharacters(value) || null;
}

// ../contract/src/token.ts
var RESULT_TOKEN_PROBLEMS = [
  "malformed",
  "too_long",
  "unknown_key",
  "bad_signature",
  "expired",
  "not_yet_valid",
  "lifetime_too_long",
  "wrong_company",
  "wrong_source"
];
var TOKEN_OUTCOMES = ["valid", "absent", "no_keys", ...RESULT_TOKEN_PROBLEMS];
function charRange(from, to) {
  let out = "";
  for (let c = from.charCodeAt(0); c <= to.charCodeAt(0); c++) {
    out += String.fromCharCode(c);
  }
  return out;
}
var B64URL = `${charRange("A", "Z")}${charRange("a", "z")}${charRange("0", "9")}-_`;
var B64URL_INDEX = Object.fromEntries(
  [...B64URL].map((c, i) => [c, i])
);
function base64urlEncode(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const n = a << 16 | b << 8 | c;
    out += B64URL[n >> 18 & 63];
    out += B64URL[n >> 12 & 63];
    if (i + 1 < bytes.length) {
      out += B64URL[n >> 6 & 63];
    }
    if (i + 2 < bytes.length) {
      out += B64URL[n & 63];
    }
  }
  return out;
}

// ../contract/src/result-request.ts
var ACTOR_URL = "https://actor.agentcredia.com";
var RESULT_PATH = "/v1/result";

// ../contract/src/forward.ts
var SENDER_HEADER = "agentcredia-sender";
var SENDER_TAG = "tag";
var NETWORK_HEADER = "agentcredia-network";
var TOKEN_CLEAR_PATH = "/v1/clear-token";
var CLEARED_TOKEN_COOKIE = `${TOKEN_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
function asciiJson(value) {
  return JSON.stringify(value).replace(
    /[\u0080-￿]/g,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`
  );
}
function encodeNetworkHeader(facts) {
  const text = asciiJson(facts);
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) {
    bytes[i] = text.charCodeAt(i);
  }
  return base64urlEncode(bytes);
}

// ../contract/src/forwarder.ts
var TAG_FORWARD_SCOPE = "tag:forward";
var NON_FORWARD_SCOPES = SCOPES.filter((s) => s !== TAG_FORWARD_SCOPE);
var FORWARDER_HEADER = "agentcredia-forwarder";
function forwarderHeader(name, version) {
  return `${name}/${version}`;
}

// forwarders/core.ts
var FORWARDER_VERSION = "1";
var MAX_BODY_BYTES = DEFAULT_ENVELOPE_LIMITS.maxBatchBytes;
var TIMEOUT_MS = 1e4;
var origin = (given, ours) => {
  if (!given) {
    return ours;
  }
  const url = new URL(given);
  return url.origin;
};
function upstreams(given) {
  return {
    collector: origin(given.collector, COLLECTOR_URL),
    actor: origin(given.actor, ACTOR_URL),
    files: origin(given.files, TAG_CDN_ORIGIN)
  };
}
function proxyKey(given) {
  if (!given || !isWellFormedKey(given, "secret")) {
    throw new Error(
      "The proxy key is not set, or is not a key: make a proxy key on Integrations and set it as AGENTCREDIA_PROXY_KEY"
    );
  }
  return given;
}
function tagCookies(header) {
  if (!header) {
    return null;
  }
  const kept = header.split(";").map((p) => p.trim()).filter((p) => {
    const eq = p.indexOf("=");
    return eq > 0 && p.slice(0, eq).startsWith(TAG_COOKIE_PREFIX);
  });
  return kept.length > 0 ? kept.join("; ") : null;
}
function fromSameOrigin(fetchSite, originHeader, host) {
  if (fetchSite) {
    return fetchSite === "same-origin";
  }
  if (!originHeader || !host) {
    return false;
  }
  try {
    return new URL(originHeader).host.toLowerCase() === host.trim().toLowerCase();
  } catch {
    return false;
  }
}
function sendHeaders(key, name, network, browser) {
  const headers = {
    "content-type": "text/plain;charset=UTF-8",
    authorization: `${SECRET_KEY_AUTH_SCHEME} ${key}`,
    [SENDER_HEADER]: SENDER_TAG,
    [NETWORK_HEADER]: encodeNetworkHeader(network),
    [FORWARDER_HEADER]: forwarderHeader(name, FORWARDER_VERSION)
  };
  if (browser.userAgent && browser.userAgent.length <= USER_AGENT_READ_MAX_LENGTH) {
    headers["user-agent"] = browser.userAgent;
  }
  const brands = keptSecChUa(browser.brands ?? void 0);
  if (brands) {
    headers[SEC_CH_UA_HEADER] = brands;
  }
  const cookies = tagCookies(browser.cookie);
  if (cookies) {
    headers["cookie"] = cookies;
  }
  return headers;
}
function sendUrl(route, to) {
  return route === "events" ? `${to.collector}${EVENTS_PATH}` : `${to.actor}${RESULT_PATH}`;
}
var ANSWER_HEADERS = ["content-type", "cache-control", "retry-after"];
function tagSetCookies(all) {
  return all.filter((c) => c.trim().startsWith(TAG_COOKIE_PREFIX));
}

// forwarders/cloudfront-sends.ts
var PROXY_KEY_SECRET_HEADER = "x-agentcredia-proxy-key-secret";
var KEY_HELD_MS = 5 * 60 * 1e3;
var PLATFORM = "cloudfront";
var SEGMENTS = "(?:/[A-Za-z0-9._~-]+)+";
var ROUTES = [
  [new RegExp(`^${SEGMENTS}${EVENTS_PATH}$`), "events"],
  [new RegExp(`^${SEGMENTS}${RESULT_PATH}$`), "result"],
  [new RegExp(`^${SEGMENTS}${TOKEN_CLEAR_PATH}$`), "clear"]
];
var STATUS = {
  200: "OK",
  202: "Accepted",
  204: "No Content",
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  405: "Method Not Allowed",
  413: "Content Too Large",
  429: "Too Many Requests",
  500: "Internal Server Error",
  502: "Bad Gateway",
  503: "Service Unavailable"
};
var answer = (status, headers = {}) => {
  const out = {};
  for (const [name, values] of Object.entries({ "cache-control": ["no-store"], ...headers })) {
    out[name] = values.map((value) => ({ key: name, value }));
  }
  return { status: String(status), statusDescription: STATUS[status] ?? "Error", headers: out };
};
var one = (headers, name) => headers?.[name]?.[0]?.value ?? null;
function bodyBytes(body) {
  if (!body?.data) {
    return new Uint8Array(0);
  }
  if (body.encoding === "base64") {
    const text = atob(body.data);
    const bytes = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i += 1) {
      bytes[i] = text.charCodeAt(i);
    }
    return bytes;
  }
  return new TextEncoder().encode(body.data);
}
function base64(bytes) {
  let text = "";
  for (let i = 0; i < bytes.length; i += 32768) {
    text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  }
  return btoa(text);
}
function createHandler(deps) {
  let held = null;
  const keyOf = async (id) => {
    if (held && held.id === id && held.until > deps.now()) {
      return held.key;
    }
    const key = proxyKey((await deps.getSecret(id)).trim());
    held = { id, key, until: deps.now() + KEY_HELD_MS };
    return key;
  };
  return async (event) => {
    const request = event.Records[0].cf.request;
    const route = ROUTES.find(([path]) => path.test(request.uri))?.[1];
    if (route === void 0) {
      return answer(404);
    }
    if (request.method !== "POST") {
      return answer(405, { allow: ["POST"] });
    }
    const h = request.headers;
    if (!fromSameOrigin(one(h, "sec-fetch-site"), one(h, "origin"), one(h, "host"))) {
      return answer(403);
    }
    if (route === "clear") {
      return answer(204, { "set-cookie": [CLEARED_TOKEN_COOKIE] });
    }
    if (request.body?.inputTruncated) {
      return answer(413);
    }
    const body = bodyBytes(request.body);
    if (body.byteLength > MAX_BODY_BYTES) {
      return answer(413);
    }
    const secret = one(request.origin?.custom?.customHeaders, PROXY_KEY_SECRET_HEADER);
    let key;
    try {
      if (!secret) {
        throw new Error("no secret named");
      }
      key = await keyOf(secret);
    } catch {
      return answer(500);
    }
    const network = { peerAddress: request.clientIp, platform: PLATFORM };
    let res;
    try {
      res = await deps.fetch(sendUrl(route, upstreams({})), {
        method: "POST",
        headers: sendHeaders(key, "cloudfront", network, {
          userAgent: one(h, "user-agent"),
          brands: one(h, "sec-ch-ua"),
          cookie: (h["cookie"] ?? []).map((c) => c.value).join("; ")
        }),
        body,
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS)
      });
    } catch {
      return answer(502);
    }
    const back = {};
    for (const name of ANSWER_HEADERS) {
      const v = res.headers.get(name);
      if (v !== null) {
        back[name] = [v];
      }
    }
    const cookies = tagSetCookies(res.headers.getSetCookie());
    if (cookies.length > 0) {
      back["set-cookie"] = cookies;
    }
    const out = answer(res.status, back);
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.byteLength > 0) {
      out.body = base64(bytes);
      out.bodyEncoding = "base64";
    }
    return out;
  };
}
async function secretFromSecretsManager(id) {
  const region = /^arn:[^:]+:secretsmanager:([a-z0-9-]+):/.exec(id)?.[1] ?? "us-east-1";
  const name = "@aws-sdk/client-secrets-manager";
  const sdk = await import(name);
  const out = await new sdk.SecretsManagerClient({ region }).send(
    new sdk.GetSecretValueCommand({ SecretId: id })
  );
  if (typeof out.SecretString !== "string") {
    throw new Error("the secret holds no text");
  }
  return out.SecretString;
}
var handler = createHandler({
  getSecret: secretFromSecretsManager,
  fetch: (input, init) => fetch(input, init),
  now: () => Date.now()
});
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  KEY_HELD_MS,
  PROXY_KEY_SECRET_HEADER,
  createHandler,
  handler
});
