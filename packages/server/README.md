<p align="center">
  <a href="https://www.agentcredia.com/?utm_source=sdk_readme&utm_medium=referral&utm_campaign=js_server&utm_content=logo">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://www.agentcredia.com/logo/agentcredia-logo-dark-mode.svg">
      <img alt="AgentCredia" src="https://www.agentcredia.com/logo/agentcredia-logo.svg" width="280">
    </picture>
  </a>
</p>

<h1 align="center">@agentcredia/server: AI agent and bot detection for Node.js, Next.js and MCP servers</h1>

<p align="center"><strong>Proof of Actor by AgentCredia.</strong> Know who's using your app. Decide what happens next.</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@agentcredia/server"><img alt="npm" src="https://img.shields.io/npm/v/@agentcredia/server"></a>
  <a href="https://www.npmjs.com/package/@agentcredia/server"><img alt="Node 20+" src="https://img.shields.io/node/v/@agentcredia/server"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue"></a>
  <a href="https://app.agentcredia.com/signup?utm_source=sdk_readme&utm_medium=referral&utm_campaign=js_server&utm_content=badge"><img alt="Status: Public Beta" src="https://img.shields.io/badge/status-public%20beta-0052FF"></a>
</p>

<p align="center">
  <a href="https://www.agentcredia.com/?utm_source=sdk_readme&utm_medium=referral&utm_campaign=js_server&utm_content=nav"><strong>Website</strong></a> &middot;
  <a href="https://docs.agentcredia.com/docs/quickstart-express"><strong>Quickstart</strong></a> &middot;
  <a href="https://docs.agentcredia.com/docs/quickstarts"><strong>Docs</strong></a> &middot;
  <a href="https://app.agentcredia.com/signup?utm_source=sdk_readme&utm_medium=referral&utm_campaign=js_server&utm_content=nav"><strong>Start free</strong></a> &middot;
  <a href="https://www.agentcredia.com/agent-bot-directory/"><strong>Agent &amp; Bot Directory</strong></a> &middot;
  <a href="https://discord.gg/ZsAqmjP6Yv"><strong>Discord</strong></a>
</p>

`@agentcredia/server` is the Node server SDK for **Proof of Actor by AgentCredia**. Add it to Express, Next.js, Vercel, Cloudflare Workers, an MCP server or plain Node, and see which requests come from people, people working with AI, AI agents, crawlers and bots, with the evidence behind each result. Then decide, route by route, what your app does about it. No runtime dependencies. Proof of Actor is in **Public Beta** with self-serve signup and a free plan.

## What is AgentCredia?

AgentCredia builds **Proof of Actor**, actor intelligence for SaaS apps, websites, APIs and MCP servers. Your app already serves people, people working with AI assistants and autonomous AI agents through the same pages, endpoints and tools. A login tells you which account is signed in. It does not tell you who, or what, is acting right now.

Proof of Actor classifies each interaction into one of five classes from the evidence available, shows you that evidence, and lets your own code decide what happens next:

- **Detect.** Gather actor signals from your server, your pages and verified agent identities, such as a request signature that validates against a published key ([Web Bot Auth](https://datatracker.ietf.org/wg/webbotauth/documents/), HTTP Message Signatures).
- **Understand.** See human, AI-assisted, AI agent, crawler and Unassigned traffic by route, workflow and time, with the evidence behind every result.
- **Route.** Write per-route policies (allow, adapt, challenge, review or rate-limit), preview them on real traffic, and enforce only when your team confirms.

Installing it changes nothing in your app. It observes first, and your policies act only on the routes you choose.

## Who is using your app? Five answers, each with its evidence

| Actor class    | What it means                                                                                                                               |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| **Human**      | The evidence fits a person using a browser, with no sign of automation.                                                                     |
| **Human + AI** | AI assistance was declared, or detected by an integration that can observe it.                                                              |
| **Agent**      | Automated or AI agent traffic, backed by a verified identity or a clearly labeled inference.                                                |
| **Crawler**    | A named client collecting or checking pages on its operator's schedule: a search crawler, an AI training crawler, an SEO tool or a monitor. |
| **Unassigned** | The evidence does not support a class, so none is guessed. Unassigned is a result, not a suspicion.                                         |

Every result also names its **evidence basis**: _Verified_ (a check passed, and the result names it), _Declared_ (the actor or your app said so) or _Inferred_ (drawn from behavior and context). You always know how much a result rests on. More on [how it works](https://docs.agentcredia.com/docs/how-it-works) and on [what a result says](https://docs.agentcredia.com/docs/what-a-result-says).

## Built for the teams that run the app

| Use case                                                                  | What you get                                                                                                                                                   |
| ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [SaaS apps](https://www.agentcredia.com/use-cases/saas-apps/)             | See how each workflow is really used, give each actor the right experience, and add review to sensitive account changes without treating every agent as abuse. |
| [Websites](https://www.agentcredia.com/use-cases/websites/)               | Know which visitors are people and which are AI agents, crawlers or bots, and which pages each one reads.                                                      |
| [APIs](https://www.agentcredia.com/use-cases/apis/)                       | Separate the agent's identity from the API key it uses. Allow low-risk calls and ask for more on high-impact ones.                                             |
| [MCP servers](https://www.agentcredia.com/use-cases/mcp-servers/)         | Classify every MCP tool call and set tool-level policies by impact, separate from the credential that authorizes the call.                                     |
| [Mobile app backends](https://www.agentcredia.com/use-cases/mobile-apps/) | Know what is calling your mobile app's backend, with per-endpoint policies.                                                                                    |

## 510+ AI agents and bots, catalogued

The public [AgentCredia Agent & Bot Directory](https://www.agentcredia.com/agent-bot-directory/) catalogs more than 510 AI agents, crawlers and bots across 15 categories: AI agents, AI assistants, AI browsers, AI crawlers, AI search, browser automation, search crawlers, SEO tools, scraping, monitoring, security, advertising, ecommerce, aggregators and more. Each entry names its operator and how it can be identified. Look up what is visiting your site, then see it in your own traffic with Proof of Actor.

## Integrations

| Your stack                                           | Integration                         | Get started                                                                                                                                                                                                                                                                  |
| ---------------------------------------------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Python: FastAPI, Flask, Django, any ASGI or WSGI app | `agentcredia` on PyPI               | [agentcredia-python](https://github.com/agentcredia/agentcredia-python) &middot; [FastAPI](https://docs.agentcredia.com/docs/quickstart-fastapi), [Flask](https://docs.agentcredia.com/docs/quickstart-flask), [Django](https://docs.agentcredia.com/docs/quickstart-django) |
| Node.js and Express                                  | `@agentcredia/server` on npm        | [agentcredia-js](https://github.com/agentcredia/agentcredia-js) &middot; [Express quickstart](https://docs.agentcredia.com/docs/quickstart-express)                                                                                                                          |
| Next.js                                              | `@agentcredia/server`               | [Next.js quickstart](https://docs.agentcredia.com/docs/quickstart-nextjs)                                                                                                                                                                                                    |
| Vercel                                               | `@agentcredia/server`               | [Vercel quickstart](https://docs.agentcredia.com/docs/quickstart-vercel)                                                                                                                                                                                                     |
| Cloudflare Workers                                   | `@agentcredia/server`               | [Cloudflare Workers quickstart](https://docs.agentcredia.com/docs/quickstart-cloudflare-workers)                                                                                                                                                                             |
| MCP servers                                          | `@agentcredia/server`               | [MCP server quickstart](https://docs.agentcredia.com/docs/quickstart-mcp-server)                                                                                                                                                                                             |
| Any website, React, Vue, Nuxt, Angular, Svelte       | `@agentcredia/tag`, the browser tag | [Browser tag quickstart](https://docs.agentcredia.com/docs/quickstart-browser-tag) &middot; [framework recipes](https://docs.agentcredia.com/docs/recipe-browser-frameworks)                                                                                                 |
| Go, Ruby, PHP or any other stack                     | The HTTP API (OpenAPI 3.1)          | [HTTP API](https://docs.agentcredia.com/docs/http-api) &middot; [Go](https://docs.agentcredia.com/docs/recipe-go), [Ruby](https://docs.agentcredia.com/docs/recipe-ruby), [PHP](https://docs.agentcredia.com/docs/recipe-php)                                                |

Pair a server SDK with the browser tag for the strongest evidence: the server sees every request, and the tag sees what only a browser can show.

## Quickstart

1. [Sign up free](https://app.agentcredia.com/signup?utm_source=sdk_readme&utm_medium=referral&utm_campaign=js_server&utm_content=quickstart), add your app, and copy its two keys from the Integrations page.
2. Install the SDK (Node 20 or later):

   ```sh
   npm install @agentcredia/server
   ```

3. Set `AGENTCREDIA_SECRET_KEY` (`ac_sk_...`) and `AGENTCREDIA_SOURCE_KEY` (`ac_pk_...`) in your server's environment, and add two lines. With Express:

   ```js
   import { agentcredia } from '@agentcredia/server/express';

   app.use(agentcredia());
   ```

Your app's traffic shows up in the AgentCredia dashboard, classified, with its evidence. When you are ready, enforce a route (see [Enforcing a route](#enforcing-a-route) below). Step-by-step guides: [Express](https://docs.agentcredia.com/docs/quickstart-express), [Next.js](https://docs.agentcredia.com/docs/quickstart-nextjs), [Vercel](https://docs.agentcredia.com/docs/quickstart-vercel), [Cloudflare Workers](https://docs.agentcredia.com/docs/quickstart-cloudflare-workers), [MCP servers](https://docs.agentcredia.com/docs/quickstart-mcp-server).

## Pricing

Detect, Understand and Route are included on every plan.

| Plan           | Price                            | Tracked visitors                       |
| -------------- | -------------------------------- | -------------------------------------- |
| **Free**       | $0, free forever, no card needed | Up to 1,000 a month                    |
| **Pro**        | $99 a month, or $990 a year      | 20,000 a month, more in packs of 1,000 |
| **Enterprise** | Custom                           | Custom, annual contracts               |

[Start free](https://app.agentcredia.com/signup?utm_source=sdk_readme&utm_medium=referral&utm_campaign=js_server&utm_content=pricing) or see the [full pricing](https://www.agentcredia.com/pricing/?utm_source=sdk_readme&utm_medium=referral&utm_campaign=js_server&utm_content=pricing).

## FAQ

**Is AgentCredia a bot blocker or a CAPTCHA?**
No. Many AI agents are legitimate users of your app. Proof of Actor classifies and explains each interaction, and your app decides: allow, adapt, challenge, review or rate-limit. Blocking is one choice among several, and it is always yours.

**Will it slow down my app?**
No. The server SDK sends each request's facts in the background, after your response has gone out. Only a route you choose to enforce asks for a decision, within a time limit you set. The browser tag loads async and never holds up rendering, navigation or a form.

**What data leaves my server?**
The server SDKs send only the facts a check needs, such as the path and selected headers: never a cookie, an `Authorization` header, an API key, a token or a session. The browser tag sends counts, flags and classes: never what is typed or a field's value. Each SDK's reference lists exactly what is sent, and what never is.

**What if AgentCredia cannot be reached?**
A route that does not enforce never waits. On a route that enforces, the failure setting you chose applies: go ahead, or your fallback.

**Does it replace Cloudflare, bot management or my analytics?**
It works alongside them. Edge tools act before your app, and analytics count sessions. Proof of Actor works inside your app, per route and per workflow, and gives your own code an evidence-backed result to act on.

**Does it identify the person behind a request?**
No. It does no identity checks, KYC or biometrics. It classifies the interaction, not the person or the account. See the [Trust Center](https://www.agentcredia.com/trust/).

## Links

- Website: [agentcredia.com](https://www.agentcredia.com/?utm_source=sdk_readme&utm_medium=referral&utm_campaign=js_server&utm_content=links)
- Sign up free: [app.agentcredia.com/signup](https://app.agentcredia.com/signup?utm_source=sdk_readme&utm_medium=referral&utm_campaign=js_server&utm_content=links)
- Developer docs: [docs.agentcredia.com](https://docs.agentcredia.com/docs/quickstarts)
- Agent & Bot Directory: [agentcredia.com/agent-bot-directory](https://www.agentcredia.com/agent-bot-directory/)
- Guides and glossary: [agentcredia.com/learn](https://www.agentcredia.com/learn/)
- Community: [Discord](https://discord.gg/ZsAqmjP6Yv), [r/AgentCredia](https://www.reddit.com/r/AgentCredia/), [X @agentcredia](https://x.com/agentcredia), [LinkedIn](https://www.linkedin.com/company/agentcredia/)
- Questions: hello@agentcredia.com

## Reference

The full reference for the `@agentcredia/server` package.

The Node server SDK for AgentCredia's Proof of Actor. Your server hands it each request it handles, and it sends the request's facts to AgentCredia in the background after your response has gone out. It makes no decision about the request and changes nothing in it.

Node 20 or later. No runtime dependencies and no install scripts.

### Install

```sh
npm install @agentcredia/server
```

### Set both variables

Both come from your app's Integrations page in AgentCredia. The SDK refuses to start without either one, and its error names the variable, never its value.

| Variable                 | What it is                                                                               |
| ------------------------ | ---------------------------------------------------------------------------------------- |
| `AGENTCREDIA_SECRET_KEY` | The app's secret key (`ac_sk_...`). Keep it on the server only.                          |
| `AGENTCREDIA_SOURCE_KEY` | The key of the source this server sends as (`ac_pk_...`), so its requests show under it. |

You can also pass both keys in code as `secretKey` and `sourceKey`.

### Express

Two lines:

```js
import { agentcredia } from '@agentcredia/server/express';

app.use(agentcredia());
```

Put it before your routes. It reads `req.originalUrl`, so a router mounted on a prefix reports the full path.

Each request is also reported by its route's name, as your router knows it, once the response ends: `GET /orders/:id`, with the router's mount point, so requests to `/orders/7` and `/orders/8` are one route. A request no route matched, answered `404`, is reported as matching none. A route whose path is a pattern or a list has no single name: pass one with `actor.client.nameRoute(req, 'GET /orders/:id')`. Where no name is reported, the route is counted by its method and path, with any segment that is all digits, a UUID or long hex shown as `:id`.

To send what is still queued when the process stops:

```js
const actor = agentcredia();
app.use(actor);

process.on('SIGTERM', async () => {
  await actor.client.close();
  process.exit(0);
});
```

#### Enforcing a route

Reporting needs no more than the two lines. To have your policies decide a route's requests, turn on the policy copy with `policies: true`, set the route to enforce in Routes, and mount the step that enforces on that route or its router, where Express knows the route's name. The app-wide middleware observes and reports the name once the response ends; the step on the route asks for the decision before your handler runs:

```js
const actor = agentcredia({ policies: true });
app.use(actor);

app.post('/orders/:id', actor.enforce(), (req, res) => {
  const decision = res.locals.agentcredia;
  // decision.action.action is allow, adapt, challenge, rate_limit, review or block: you apply it.
});
```

On a route that does not enforce, the step calls `next()` at once and asks nothing. Otherwise, with a result already held for this visitor it decides from memory, else it asks Proof of Actor within the route's own time (200 ms unless set, never above 2,000 ms). With no answer in time the route's own setting applies: the request goes on, or the step answers the route's fallback itself (a challenge, a rate limit, or a `503` with `Retry-After`). Either way the SDK reports that request at once, saying no decision could be had, why, and what the route did. Your feed then shows it beside the class its evidence gives, and the request is counted as it would have been had the decision come. The decision is on `res.locals.agentcredia`; your code applies it, with the helpers below, or pass `enforce({ apply: true })` to have the step answer a challenge, a rate limit, a review or a block for you.

Elsewhere, ask for the decision yourself: `await actor.client.decide(req, 'POST /orders/:id')`.

#### A review

When the decision is `review`, your app holds the request's effect (a pending order, say), answers its own client with a `202` and your own status address (`responseFor` gives that response), and asks for the reviewer's answer:

```js
const status = await actor.client.reviewStatus(decision.action.reviewId);
// status.state: waiting, approved, refused or expired
// status.outcome: proceed or refuse, once it is not waiting
```

Ask no more often than every 5 seconds; the SDK answers a sooner call with what it read last. The Owner and Admins answer reviews on the review queue in AgentCredia. A review nobody answers before it expires ends as `expired`, with the outcome the policy named when it was saved.

### Next.js

For Next.js 16, two lines in `proxy.ts` (or `proxy.js`) at the root of your app:

```js
import { agentcredia } from '@agentcredia/server/next';

export const proxy = agentcredia();
```

And the browser tag, in the root layout's `<head>` (`app/layout.tsx`):

```jsx
import { tagScript } from '@agentcredia/server/next';

<script {...tagScript({ mode: 'measurement' })} />;
```

`tagScript` gives the tag's script element with `AGENTCREDIA_SOURCE_KEY` as its key, or `publicKey` if you pass one. The mode is required:

- `'measurement'` reads the state of the browser and the timing of input, such as keystrokes and pointer movement, never the keys or text themselves. It starts when your page calls `window.agentcredia('consent', true)`, or when a consent tool on the IAB TCF v2 framework reports consent.
- `'protection'` reads only the state of the browser and no input. It starts as the page loads.

The proxy reads each page request, and any route you name in `routes`, as it arrives: it queues the facts, sends them in the background, and returns nothing, so the request goes on as before and is never delayed. If you already have a proxy, call ours first inside it:

```js
const actor = agentcredia();

export function proxy(request, event) {
  actor(request, event);
  // your own proxy
}
```

Next.js gives a proxy no peer address. `next start` puts the connection's address in `X-Forwarded-For`, so a server reached directly declares `proxy: { kind: 'proxies', header: 'x-forwarded-for', trustedHops: 1 }`, and one more for each proxy you run in front of it. On a platform that may stop the process once the response is sent, such as a serverless function, pass `serverless: true`: each request's events are then sent within the request, through the platform's `waitUntil`.

`identify` and `declare` take the request the proxy was given: `actor.client.identify(requestOf(request), { accountId })`, with `requestOf` from `@agentcredia/server/next`.

The proxy runs before Next.js routes the request, so it cannot read the route's name. Pass it with `routeName`, which returns the name for a request, or nothing:

```js
export const proxy = agentcredia({
  routeName: (request) =>
    new URL(request.url).pathname.startsWith('/orders/') ? 'GET /orders/[id]' : null,
});
```

### MCP servers

`@agentcredia/server/mcp` has two hooks. Use one of them for a server, not both. Tested with `@modelcontextprotocol/sdk` 1.32.2 and zod 3.25.76.

The route is the tool's or the resource's name, so a policy can treat one tool differently from another. One tool call or one resource read is one interaction. Setup, listing, pings and notifications are reported with their MCP method and are not counted.

**At the HTTP layer**, in front of the Streamable HTTP transport, after your body parser:

```js
import { agentcredia } from '@agentcredia/server/mcp';

const actor = agentcredia({ policies: true });

app.post('/mcp', express.json(), actor.http({ apply: true }), async (req, res) => {
  // your server and transport
  await transport.handleRequest(req, res, req.body);
});
```

- Each request to your MCP path (`/mcp` unless you set `path`) is reported once its response has ended.
- A tool call is named by its tool. A resource read is named by its URI, or by what `resourceName(uri)` returns, so reads of one resource template are one route (`shop://orders/{id}`).
- On a tool or resource you have set to enforce, it asks for the decision before the transport runs. When the decision cannot be had in time and the route is set to fail closed, it answers the route's fallback. With `apply: true` it also answers a challenge, a rate limit, a review or a block, as HTTP.
- A challenge is a `401` with your auth layer's `WWW-Authenticate` when you pass `wwwAuthenticate`, else a `403` asking the agent to sign its requests.
- Without Express, `await actor.check(req, res, body, { apply: true })` does the same and resolves `true` when it answered the request itself.

**At the MCP layer**, for any transport, stdio included, around a tool's or a resource's own handler:

```js
server.registerTool('place_order', config, actor.tool('place_order', handler, { apply: true }));
server.registerResource('order', template, metadata, actor.resource('shop://orders/{id}', read));
```

The handler's request carries no connection there, only the headers the transport passed on (none over stdio), so the address checks have nothing to read. An action cannot be an HTTP status at this layer: a tool answers with an MCP error result naming it, and a resource read with a JSON-RPC error. For the statuses above, use the HTTP hook.

### Vercel

Which to use on Vercel:

- **A Next.js app** uses `@agentcredia/server/next` (above). Vercel's own proxy cannot be used with Next.js.
- **Any other app** uses `@agentcredia/server/vercel` in Vercel's Routing Middleware, as below.

Name the proxy in `vercel.json`:

```json
{ "proxy": { "entrypoint": "proxy.ts", "matcher": "/api/:path*" } }
```

And in `proxy.ts`, with `@vercel/functions` installed in your app:

```ts
import { getCache, next } from '@vercel/functions';
import { agentcredia, runtimeCacheStore } from '@agentcredia/server/vercel';

export default agentcredia({
  next,
  store: runtimeCacheStore(getCache()),
  policies: true,
  routes: ['/api/*'],
  routeName: (request) => {
    const path = new URL(request.url).pathname;
    return path === '/api/orders' ? `${request.method} /api/orders` : null;
  },
});
```

The older file convention also works: the same default export in `middleware.ts` at the root of your project, with no `proxy` key in `vercel.json`, and `export const config = { runtime: 'nodejs' };`. Use one or the other.

What it does with each request:

- It reads the request and sends its facts after the proxy has answered, within the request's life, through the `waitUntil` Vercel passes the proxy, with the SDK's other work (decision reports, reading your policies and the token's keys when they are due). Where the platform passes none, give it `waitUntil` from `@vercel/functions`.
- Vercel sets the visitor's address in `x-real-ip` itself, and the SDK tells us it runs on Vercel, so that address is the one we read.
- The proxy runs before your routes, so it cannot read a route's name. Return it from `routeName`; a request you do not name is reported by its path and never enforced.
- On a named route you have set to enforce, it asks for the decision first, within the route's own time. When the decision cannot be had in time and the route is set to fail closed, it answers the route's fallback. With `apply: true` it also answers a challenge, a rate limit, a review or a block. Otherwise the request goes on with `next()`. To answer a decision yourself, pass `respond(decision, request)` and return a `Response`.
- A fresh instance enforces from its first request when your store holds the copy of your policies an earlier instance kept there (see [Your policies in your store](#your-policies-in-your-store)).
- Each held result, counted request, passed step-up and copy of your policies is a write to the store: see [What a store costs in writes](#what-a-store-costs-in-writes).

The SDK needs Node's crypto, which Vercel's Node.js runtime has. Starting it on a runtime without it throws, and says so.

#### Where results are held on Vercel

Memory does not last between requests on Vercel. Pass a store:

- **Vercel's Runtime Cache** (`runtimeCacheStore(getCache())`) is the one to use. It is on every Vercel plan, with nothing to set up. See [Vercel's Runtime Cache pricing](https://vercel.com/docs/runtime-cache#pricing).
  - Each region has its own cache, and an entry may be dropped before its time is up. A held result that is gone means the SDK asks again.
  - Rate-limit counters are approximate and per region.
  - A lost record of a passed step-up reads as not passed, so the visitor may be asked to step up again.
- **Redis** (`redisStore(send)`) counts exactly across regions. `send` runs one command with your own client. For a Redis you reach over HTTP, a sender written with `fetch` in your own code is enough. This one is for a service that takes one command as a JSON array and answers `{ result }`:

```ts
import { redisStore } from '@agentcredia/server/vercel';

const send = async (args: string[]) => {
  const res = await fetch(process.env.REDIS_REST_URL!, {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.REDIS_REST_TOKEN}` },
    body: JSON.stringify(args),
  });
  return ((await res.json()) as { result: unknown }).result;
};

const store = redisStore(send);
```

### Cloudflare Workers

Wrap your Worker's `fetch` with `@agentcredia/server/cloudflare`. It becomes the module's default export:

```js
import { agentcredia, platformStore } from '@agentcredia/server/cloudflare';

export default agentcredia(
  (env) => ({
    store: platformStore(env.AGENTCREDIA_KV),
    policies: true,
    routes: ['/api/*'],
    routeName: (request) => {
      const path = new URL(request.url).pathname;
      return path === '/api/orders' ? `${request.method} /api/orders` : null;
    },
  }),
  async (request, env, ctx) => {
    // your Worker
    return new Response('ok');
  }
);
```

In `wrangler.jsonc`, turn on Node's APIs, which the SDK needs for its crypto, and bind a KV namespace for held results and counters:

```jsonc
{
  "compatibility_flags": ["nodejs_compat"],
  "kv_namespaces": [{ "binding": "AGENTCREDIA_KV", "id": "<your namespace id>" }],
}
```

`nodejs_compat` is on by default from compatibility date 2026-08-04; with an earlier date, set it. Without it the Worker does not start: the Workers runtime refuses the import of `node:crypto` and names the flag. Set `AGENTCREDIA_SECRET_KEY` and `AGENTCREDIA_SOURCE_KEY` as the Worker's secrets.

What it does with each request:

- The options are read from your Worker's bindings at its first request, since a Worker has no environment before then. Pass them as a function of `env`, so `identifierSecret` and the secret in `callerCode` can be secrets of the Worker too. A missing or malformed key throws there.
- It reads the request, your Worker answers, and the facts are sent after the response, within the request's life, through `ctx.waitUntil`. The SDK's other work (decision reports, reading your policies and the token's keys when they are due) is done there too, since a Worker may never run a timer after its response.
- Cloudflare sets the visitor's address in `CF-Connecting-IP` itself, and the SDK tells us it runs on Workers, so that address is the one we read.
- On a named route you have set to enforce, it asks for the decision first, as the Vercel wrapper does: the fail-closed fallback answered for you, the action too with `apply: true`, your own `Response` from `respond(decision, request)`. Otherwise your Worker answers.
- Workers KV is eventually consistent, so counters are approximate. For exact counts, pass `redisStore(send)` with a sender for your own Redis.
- A fresh isolate enforces from its first request when KV holds the copy of your policies an earlier one kept there (see [Your policies in your store](#your-policies-in-your-store)).
- Each held result, counted request, passed step-up and copy of your policies is a KV write: see [What a store costs in writes](#what-a-store-costs-in-writes), and Workers KV's daily write allowance.

`identify` and `declare` take `requestOf(request)` from `@agentcredia/server/cloudflare`, through the client your Worker's export holds: `worker.client()?.identify(requestOf(request), { accountId })`.

### Your policies in your store

On Vercel and Cloudflare Workers an instance starts fresh often. With your policies only in its memory, a route set to enforce would let every request through until the SDK had fetched them. So when you give the SDK a store that can keep them (Workers KV, Vercel's Runtime Cache or Redis), it keeps a copy of your policies there too:

- **Written** when your policies change, and otherwise only to keep the stored confirmation recent: once it is older than 20 minutes, an instance reads it and, if no other instance has confirmed it since, writes it again. So all your instances together write the copy about three times an hour, plus once for each change. On Vercel and Workers the write happens after the response, within `waitUntil`, never in your request's way.
- **Read** once, by an instance that has none in memory, on its first request that may enforce, under the store's time limit. It is used only when it is whole, is for this source, and was confirmed in the last hour. The SDK's own fetch then replaces it.
- **Otherwise** (no store, nothing stored, a store that does not answer in time, a broken copy, or one older than an hour) the instance observes until its own copy arrives, as before. No call to AgentCredia is added to the request, and nothing throws.
- **Off stays off:** a stored copy that applies no policy, because your plan is paused or enforcement was stopped, is honoured. One case can be stale: a policy you turned off may still apply on a fresh instance's first requests until its own fetch lands, and never once the stored copy is an hour old.
- **What it holds:** your app's policies and route settings and the public keys of agents' key directories. No key of yours, no visitor's data. The token's keys are never stored, so a key we stop publishing stops verifying at once: a fresh instance asks us on a route that enforces until it has them.
- **A copy the store will not take** (larger than Vercel's 2 MB item limit, or a write that fails) is skipped, and `onProblem` is told once (`policy_copy_not_stored`).

Without such a store (memory, the default), the gap remains: a fresh instance enforces nothing until its own fetch lands.

#### What a store costs in writes

On Workers KV, Vercel's Runtime Cache or Redis, each of these is one write:

- each result held for a visitor (a decision from Proof of Actor that names the visitor's session or account);
- each request counted against a rate limit, on a route whose policy rate-limits;
- each passed step-up you report;
- and the copy of your policies: once for each change, and about three times an hour across all your instances.

Reads are one for each held result looked up and each counter, plus a fresh instance's one read of the copy. Workers KV's free plan has a daily write allowance, and writes to one key are limited to one a second, so a busy rate-limited route counts approximately there: see [Cloudflare's KV limits](https://developers.cloudflare.com/kv/platform/limits/) and [pricing](https://developers.cloudflare.com/kv/platform/pricing/). For Vercel, see [the Runtime Cache's pricing](https://vercel.com/docs/runtime-cache#pricing). A store that refuses a write, at its limit or otherwise, holds nothing for that request: the SDK asks again, and a counter starts from one.

### Plain Node

```js
import { createServer } from 'node:http';
import { withAgentCredia } from '@agentcredia/server';

const handler = withAgentCredia((req, res) => {
  res.end('ok');
});

createServer(handler).listen(3000);
```

`handler.client.close()` sends what is queued before you exit.

Plain Node has no router, so pass the route's name yourself before the response ends: `handler.client.nameRoute(req, 'GET /orders/:id')`.

For any other framework, create a client and call `observe` with Node's request and response:

```js
import { createClient } from '@agentcredia/server';

const client = createClient();
// In your request handler:
client.observe(req, res);
```

### The tag on your own site's path

The browser tag can load from a path on your own site and send to it, and this SDK serves that path. Give it the path:

```js
app.use(agentcredia({ tagPath: '/_ac' }));
```

Then load the tag from `/_ac/tag/<version>/actor.js` with `data-collector="/_ac"` and `data-actor="/_ac"` (or `collectorOrigin: '/_ac'` and `actorOrigin: '/_ac'` in `startTag`); in Next.js, `tagScript({ tagPath: '/_ac' })` writes that element. Any path your site does not use will do. Put the middleware before any body parser. `withAgentCredia` and the Next.js proxy take `tagPath` too.

It serves the tag's files at `/_ac/tag/<version>/<file>`, for the tag's own file names only: fetched from AgentCredia's address once, held in memory and answered unchanged, so the published `integrity` value holds. Any other path under `/_ac/tag/` is a 404 that fetches nothing.

Of the tag's sends, it accepts only a POST from your own pages on `/_ac/v1/events` and `/_ac/v1/result`, with a body no larger than a batch. It passes each one on to AgentCredia with headers it sets itself:

- your secret key;
- a header that says the send is the browser's;
- the connection facts it sends for your own requests, so the visitor's address is checked as your server's requests are, when you declare your `proxy` layout.
- the browser's `User-Agent`, of which AgentCredia keeps only the browser and system families (Chrome on macOS, say), to count unique visitors.

It passes on nothing else the browser sent, and none of your site's cookies but the tag's own (`ac_...`). The result token comes back as an HttpOnly cookie on your site, which your page's script cannot read. When a visitor withdraws consent, the tag asks `/_ac/v1/clear-token`, which the SDK answers itself with the cookie expired, passing nothing on. The Python SDK serves the same path (`tag_path`). For a site that does not run an SDK, the browser tag's package has forwarders that take a proxy key: a Cloudflare Worker (`recipes/cloudflare-worker/`), CloudFront functions (`recipes/cloudfront/`), and nginx and Caddy (`recipes/same-origin/`).

### Your request is never delayed

- `observe`, `captureRequest` and `capture` never wait and never throw. Nothing in them touches the network.
- The one other call the SDK makes, reading the public keys AgentCredia signs result tokens with, starts in the background the first time a request carries the browser tag's token cookie, and is repeated every 5 minutes. A failed read keeps the last keys.
- A request is read only after its response has been sent (on the response's `finish`, or `close` if the client went away).
- Events are sent in the background: every 5 seconds, or sooner when a batch is full.
- The queue holds at most 1,000 events. When it is full, new events are dropped and counted, never held.
- If AgentCredia cannot be reached, a batch is retried a few times with growing waits, and then dropped and counted. After repeated failures the SDK waits before trying again.
- The SDK writes nothing to your logs. Pass `onProblem` to hear when it stops sending; it is given a code and a status, never a key, an event or a body.

`client.stats()` shows what was sent, rejected and dropped, by reason, and what was not tracked: `excluded` counts the events the collector answered `excluded`, because your company's own settings leave them untracked (crawlers on the app or a domain, or an agent you stopped tracking) or because they were a prefetch (a page fetched in case it was opened next, sent with the browser tag's session and not signed). They are not an error, are never sent again, and are reported apart from the rejected ones.

### What is sent, and what never is

By default the SDK reports page requests: `GET` or `HEAD` requests that ask for a page, or for anything other than a static file. Add your API routes with `routes`:

```js
app.use(agentcredia({ routes: ['/api/*', '/v1/orders'] }));
```

For each request it reports, it sends:

- the path, without its query string
- the method, and the host the client used
- the `User-Agent` and `Accept` headers
- the `Signature`, `Signature-Input` and `Signature-Agent` headers, and any header a signature covers
- headers that start with `x-stainless-`
- the other headers by which some listed clients name themselves. With their value: `From`, `X-Datadog-Origin`, `X-Requested-By`, `X-Lightcrawl-Crawler`, `X-Shieldmarc-Probe` and `X-Site-Qwality-Check` (at most 300 characters each). Only that the request carried them, never their value: `X-GT-Real-User-Agent`, `X-GT-ClientIP`, `X-InfraNest-Check`, `X-KPIKit-Probe`, `X-Sentinel-About`, `X-Sentinel-Abuse` and `X-Sentinel-Signature`. On our side one is kept only when it matches a pattern on our agent list, and then as the pattern it matched, not as it was sent; the rest are dropped before anything is stored. `From` can hold a person's email address: its value is never stored.
- whether the request carried each of `Sec-Fetch-Site`, `Sec-Fetch-Mode`, `Sec-Fetch-Dest`, `Upgrade-Insecure-Requests` and `Accept-Language`, never their values, and the first language of `Accept-Language` as sent (such as `en-US`), which the record shows as the browser language. A browser sends these on every page load; a client that copies only a browser's `User-Agent` does not.
- if you set `tagOnPages: true` (your pages' HTML carries the AgentCredia browser tag): that a page request was served the tag. A later request from the same client that the tag never reported can then be read as such.
- the address the request came from and the forwarding headers by name (such as `X-Forwarded-For`), as received, plus how your server is reached if you set `proxy`
- an event ID and the time
- when the request carries the AgentCredia browser tag's cookies: the tag's session ID, so the visit's browser and server events are one session, and whether the tag's result token verified (checked in your process with AgentCredia's published public keys), or why not. Never the token or the cookie itself.
- the SDK's own counts of what it sent and dropped, and how many decisions failed for an error of its own (shown for the source on Integrations when above zero)
- if you call `identify`: your request ID as given, and your account and session IDs only as one-way codes (see below)
- if you call `declare`: that your own AI feature acted on this request, and the feature's name if you give one

It never sends:

- the query string
- the request body or the response
- `Authorization`, `Cookie`, or any header whose name suggests a credential (such as one containing `token`, `secret`, `session` or `api-key`), even when a signature covers it
- what an identity proxy in front of your app wrote about the signed-in person: a signed assertion (a name containing `jwt`, `assertion`, `oidc` or `principal`), `X-Forwarded-Email`, `X-Forwarded-User`, `X-Forwarded-Preferred-Username`, `X-Forwarded-Groups` or `Remote-User`, even when a client's signature names it
- your callers' API keys. If you set `callerCode`, a caller's key is turned into a one-way code with a secret that stays in your runtime, and only the code is sent.

### Your own identifiers

Your code can tell the SDK who a request is from, as you know it:

```js
const ac = agentcredia({ identifierSecret: process.env.AGENTCREDIA_IDENTIFIER_SECRET });
app.use(ac);

app.get('/account', (req, res) => {
  ac.client.identify(req, { accountId: user.id, sessionId: req.sessionID, requestId: req.id });
  res.send('...');
});
```

- Your account ID and your session ID never leave your server. Each is turned into a one-way code with `identifierSecret` (at least 32 characters) and only the code is sent. You can make the same code with `customerCodeOf(secret, 'account', id)` to find a record. Keep the secret the same over time.
- Without `identifierSecret`, only the request ID is sent.
- The request ID is sent as given when it is 1 to 128 letters, digits or `._:-`, so you can match our records to your logs.
- A request that carries no session cookie of the browser tag is grouped into a session by your session ID, else your account ID.

#### How visitors are counted

Your plan's allowance is a number of visitors each month, which runs from the day your company signed up. A visitor is counted once a week, Monday to Sunday in UTC, and your month adds up the weeks that have four or more of their days in it, so a visitor who comes back in another week counts again. Within a week, a visitor is recognized by any of these, in this order: your account ID, your session ID, the tag's session (in measurement mode), and a one-way code made each week from the visitor's address and browser family (its key is destroyed 30 days after the month ends). A visitor is new only when none of them has been seen that week.

Each account is a person: two accounts are two visitors, even behind one connection and one browser family, or in one session (someone who signs in to a second account). A visitor who browses and then signs in is one visitor. An API key and a verified agent count the same way: two of them behind one network are two visitors.

Passing your account ID, or your own session ID, makes the count more accurate: the same person on a phone, a laptop and another network is recognized as one visitor instead of one for each. Without them, a person whose address changes can count more than once. People who share one address and browser family in a week, such as an office behind one connection, count as one visitor only where no account ID is passed.

### Deleting one visitor

When one of your visitors asks you to delete their data, your server can ask us to delete what we hold about them. It needs a secret key that carries the "Can delete a visitor on request" choice (the `visitors:delete` scope), which a key never has unless you turn it on when you create it.

```js
const asked = await ac.client.deleteVisitor({ accountId: user.id });
// later
const state = await ac.client.visitorDeletion(asked.id);
// state.state is 'queued', 'running', 'done' or 'failed'
```

- Name the visitor by your account ID or your own session ID (each turned into its one-way code with `identifierSecret` here, so the ID never leaves your server), or by the tag's session ID: `{ tagSessionId }`.
- The request is answered at once with an ID and runs a few minutes later, so events still on their way are deleted too. It is not a block: a later visit is recorded as usual, and a deleted visitor who returns is counted again.
- Done, it deletes the visitor's events, results, sessions and identifiers, and rewrites our archive without them; `archiveClearBy` says by when the archive's older copies are gone. Backups are gone within 14 days.
- For up to an hour after it is done we keep the identifiers it matched, and nothing else of the visitor, so that an event of theirs that reaches our archive late is removed too. Then those identifiers are destroyed.
- Your month's count does not go down: the visitor's counted row stays, marked deleted.
- A visitor we know only by our one-way code from the address (no account ID, session ID or tag session) cannot be named.
- A code made with an earlier `identifierSecret` can be named only with that secret.
- A refusal throws `AgentCrediaRequestError` with its status and error code.

### Your own AI feature

When your own AI feature acts on a request, say so, and the interaction's record shows it as declared by your app. It does not change the class.

```js
ac.client.declare(req, { feature: 'Writing assistant' });
```

The feature's name is 1 to 64 letters, digits, spaces or `._-`; a call with any other name is ignored. In the browser, the tag has the same call: `agentcredia('declare', { feature: 'Writing assistant' })`.

### Options

| Option             | What it does                                                                                                                                                                               |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `secretKey`        | The app's secret key, in place of `AGENTCREDIA_SECRET_KEY`.                                                                                                                                |
| `sourceKey`        | The source's key, in place of `AGENTCREDIA_SOURCE_KEY`.                                                                                                                                    |
| `environment`      | `production`, `staging` or `development`, sent with every event.                                                                                                                           |
| `routes`           | Routes to report besides page requests: an exact path, a prefix ending in `*`, or a regular expression.                                                                                    |
| `pageRequests`     | Report page requests (default `true`).                                                                                                                                                     |
| `proxy`            | How your server is reached: `{ kind: 'direct' }`, or `{ kind: 'proxies', header: 'x-forwarded-for', trustedHops: 1 }` for proxies you run or rent in front of it.                          |
| `hostHeader`       | A header your proxy sets to the host the client used, in place of `Host`.                                                                                                                  |
| `actorEndpoint`    | Where the result token's public keys are read: `https://actor.agentcredia.com` unless set.                                                                                                 |
| `apiEndpoint`      | Where a visitor's deletion is asked for: `https://api.agentcredia.com` unless set.                                                                                                         |
| `identifierSecret` | The secret your account and session IDs are turned into one-way codes with before they are sent: at least 32 characters.                                                                   |
| `callerCode`       | `{ secret, from }`: a secret of at least 32 characters, and a function that returns the caller's API key or client ID from the request.                                                    |
| `store`            | Where held results and counters are kept: `memoryStore()` (the default), `runtimeCacheStore(getCache())` on Vercel, `platformStore(env.AGENTCREDIA_KV)` on Workers, or `redisStore(send)`. |
| `serverless`       | Next.js only: send each request's events within the request, through the platform's `waitUntil`, where the process may stop once the response is sent.                                     |
| `tagPath`          | Serve the browser tag's files and pass its sends on at this base path on your site, such as `'/_ac'`.                                                                                      |
| `onProblem`        | Called when the SDK stops sending, opens its breaker, the plan is paused, or a decision fails for an error of its own (`decision_error`).                                                  |

### Security

To report a weakness in this package or in AgentCredia, write to security@agentcredia.com with what you found and how to see it again. Please do not open a public issue for it. We answer within 3 working days, and we tell affected customers within 72 hours of confirming a compromise of one of our keys or releases.

What a result can and cannot tell you: a verified result is checked, and names its check; an inferred result describes what was observed and can be produced on purpose by automation that takes the trouble; a result of Human does not prove a person.

### Licence

MIT. See [LICENSE](LICENSE).
