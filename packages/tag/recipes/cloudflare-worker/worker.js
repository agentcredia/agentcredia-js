// AgentCredia: a forwarder for the browser tag. https://docs.agentcredia.com
// Built from forwarders/cloudflare-worker.ts of @agentcredia/tag. Do not edit: take a newer copy instead.
/* eslint-disable */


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
var TAG_RELEASE = "0.1.1";
var TAG_DEBUG_FILE = "actor-debug.js";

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

// ../contract/src/network.ts
var SIGNATURE_HEADERS = ["signature", "signature-input", "signature-agent"];
var CHECK_HEADERS = ["user-agent", "accept", "sec-ch-ua", ...SIGNATURE_HEADERS];
var EDGE_PLATFORM_HEADERS = {
  "cloudflare-workers": "cf-connecting-ip",
  "vercel-edge": "x-real-ip",
  "netlify-edge": "x-nf-client-connection-ip"
};
var CLOUDFLARE_PSEUDO_IPV4_HEADER = "cf-pseudo-ipv4";
var CLOUDFLARE_IPV6_HEADER = "cf-connecting-ipv6";
var CLOUDFLARE_PLATFORM = "cloudflare-workers";
function cloudflareAddress(connectingIp, pseudoIpv4, connectingIpv6) {
  if (connectingIp && pseudoIpv4 && connectingIpv6 && pseudoIpv4.trim() === connectingIp.trim()) {
    return connectingIpv6;
  }
  return connectingIp ?? void 0;
}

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

// ../contract/src/tag-path.ts
var TAG_SCRIPT_FILE = "actor.js";
var TAG_DEFERRED_FILE = "actor-deferred.js";
var TAG_FILES = [TAG_SCRIPT_FILE, TAG_DEFERRED_FILE, TAG_DEBUG_FILE];
var TAG_FILES_FOLDER = "/tag";
var TAG_VERSION_PATTERN = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
function tagFilePath(file2 = TAG_SCRIPT_FILE, version = TAG_RELEASE) {
  return `${TAG_FILES_FOLDER}/${version}/${file2}`;
}
var TAG_BASE_PATH_PATTERN = /^(?:\/[A-Za-z0-9._~-]+)+$/;
function readTagBasePath(value) {
  if (typeof value !== "string" || value.length > 128) {
    return null;
  }
  const base = value.replace(/\/$/, "");
  return TAG_BASE_PATH_PATTERN.test(base) ? base : null;
}
function readTagFilePath(path) {
  if (typeof path !== "string" || path.length > 64) {
    return null;
  }
  const parts = path.split("/");
  if (parts.length !== 4 || parts[0] !== "" || `/${parts[1]}` !== TAG_FILES_FOLDER) {
    return null;
  }
  const version = parts[2];
  const file2 = parts[3];
  if (!TAG_VERSION_PATTERN.test(version) || !TAG_FILES.includes(file2)) {
    return null;
  }
  return { version, file: file2 };
}
var TAG_FILE_CACHE_CONTROL = "public, max-age=31536000, immutable";
var TAG_FILE_CONTENT_TYPE = "text/javascript; charset=utf-8";
var TAG_FILE_MAX_BYTES = 262144;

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
function basePath(given) {
  const base = readTagBasePath(given ?? "/_ac");
  if (base === null) {
    throw new Error("The forwarder's path must look like /_ac");
  }
  return base;
}
function proxyKey(given) {
  if (!given || !isWellFormedKey(given, "secret")) {
    throw new Error(
      "The proxy key is not set, or is not a key: make a proxy key on Integrations and set it as AGENTCREDIA_PROXY_KEY"
    );
  }
  return given;
}
function routeOf(base, path) {
  switch (path) {
    case `${base}${EVENTS_PATH}`:
      return "events";
    case `${base}${RESULT_PATH}`:
      return "result";
    case `${base}${TOKEN_CLEAR_PATH}`:
      return "clear";
    default:
      return path.startsWith(`${base}${TAG_FILES_FOLDER}/`) ? "file" : null;
  }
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

// forwarders/cloudflare-worker.ts
var noStore = (status, headers = {}) => new Response(null, { status, headers: { "cache-control": "no-store", ...headers } });
async function file(request, path, files, ctx) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return noStore(405, { allow: "GET, HEAD" });
  }
  const ref = readTagFilePath(path);
  if (ref === null) {
    return noStore(404);
  }
  const address = `${files}${tagFilePath(ref.file, ref.version)}`;
  const cache = caches.default;
  let held = await cache.match(address);
  if (!held) {
    let res;
    try {
      res = await fetch(address, { redirect: "manual", signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch {
      return noStore(502);
    }
    if (res.status === 404 || res.status === 403) {
      return noStore(404);
    }
    if (res.status !== 200) {
      return noStore(502);
    }
    const bytes = await res.arrayBuffer();
    if (bytes.byteLength === 0 || bytes.byteLength > TAG_FILE_MAX_BYTES) {
      return noStore(502);
    }
    const type = res.headers.get("content-type") ?? "";
    held = new Response(bytes, {
      status: 200,
      headers: {
        "content-type": /^(text|application)\/javascript\b/i.test(type) ? type : TAG_FILE_CONTENT_TYPE,
        "cache-control": TAG_FILE_CACHE_CONTROL,
        "x-content-type-options": "nosniff"
      }
    });
    ctx.waitUntil(cache.put(address, held.clone()));
  }
  return request.method === "HEAD" ? new Response(null, held) : held;
}
async function send(request, route, env, host) {
  const h = request.headers;
  if (request.method !== "POST") {
    return noStore(405, { allow: "POST" });
  }
  if (!fromSameOrigin(h.get("sec-fetch-site"), h.get("origin"), host)) {
    return noStore(403);
  }
  const key = proxyKey(env.AGENTCREDIA_PROXY_KEY);
  if (Number(h.get("content-length") ?? 0) > MAX_BODY_BYTES) {
    return noStore(413);
  }
  const body = await request.arrayBuffer();
  if (body.byteLength > MAX_BODY_BYTES) {
    return noStore(413);
  }
  const header = EDGE_PLATFORM_HEADERS[CLOUDFLARE_PLATFORM];
  const address = cloudflareAddress(
    h.get(header),
    h.get(CLOUDFLARE_PSEUDO_IPV4_HEADER),
    h.get(CLOUDFLARE_IPV6_HEADER)
  );
  const network = {
    forwarded: address ? { [header]: address } : {},
    platform: CLOUDFLARE_PLATFORM
  };
  const to = upstreams({
    collector: env.AGENTCREDIA_COLLECTOR_URL,
    actor: env.AGENTCREDIA_ACTOR_URL
  });
  let res;
  try {
    res = await fetch(sendUrl(route, to), {
      method: "POST",
      headers: sendHeaders(key, "cloudflare-worker", network, {
        userAgent: h.get("user-agent"),
        brands: h.get("sec-ch-ua"),
        cookie: h.get("cookie")
      }),
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
  } catch {
    return noStore(502);
  }
  const back = new Headers();
  for (const name of ANSWER_HEADERS) {
    const v = res.headers.get(name);
    if (v !== null) {
      back.set(name, v);
    }
  }
  for (const cookie of tagSetCookies(res.headers.getSetCookie())) {
    back.append("set-cookie", cookie);
  }
  return new Response(res.body, { status: res.status, headers: back });
}
var cloudflare_worker_default = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const route = routeOf(basePath(env.AGENTCREDIA_PATH), url.pathname);
    if (route === null) {
      return fetch(request);
    }
    if (route === "file") {
      const base = basePath(env.AGENTCREDIA_PATH);
      const { files } = upstreams({ files: env.AGENTCREDIA_FILES_URL });
      return file(request, url.pathname.slice(base.length), files, ctx);
    }
    if (route === "clear") {
      if (request.method !== "POST") {
        return noStore(405, { allow: "POST" });
      }
      const h = request.headers;
      if (!fromSameOrigin(h.get("sec-fetch-site"), h.get("origin"), url.host)) {
        return noStore(403);
      }
      return noStore(204, { "set-cookie": CLEARED_TOKEN_COOKIE });
    }
    return send(request, route, env, url.host);
  }
};
export {
  cloudflare_worker_default as default
};
