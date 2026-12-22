<p align="center">
  <a href="https://www.agentcredia.com/?utm_source=sdk_readme&utm_medium=referral&utm_campaign=js_tag&utm_content=logo">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://www.agentcredia.com/logo/agentcredia-logo-dark-mode.svg">
      <img alt="AgentCredia" src="https://www.agentcredia.com/logo/agentcredia-logo.svg" width="280">
    </picture>
  </a>
</p>

<h1 align="center">@agentcredia/tag: the browser tag for telling people, AI agents and bots apart</h1>

<p align="center"><strong>Proof of Actor by AgentCredia.</strong> Know who's using your app. Decide what happens next.</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@agentcredia/tag"><img alt="npm" src="https://img.shields.io/npm/v/@agentcredia/tag"></a>
  <a href="#install"><img alt="Under 15 KB" src="https://img.shields.io/badge/size-under%2015%20KB-brightgreen"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue"></a>
  <a href="https://app.agentcredia.com/signup?utm_source=sdk_readme&utm_medium=referral&utm_campaign=js_tag&utm_content=badge"><img alt="Status: Public Beta" src="https://img.shields.io/badge/status-public%20beta-0052FF"></a>
</p>

<p align="center">
  <a href="https://www.agentcredia.com/?utm_source=sdk_readme&utm_medium=referral&utm_campaign=js_tag&utm_content=nav"><strong>Website</strong></a> &middot;
  <a href="https://docs.agentcredia.com/docs/quickstart-browser-tag"><strong>Quickstart</strong></a> &middot;
  <a href="https://docs.agentcredia.com/docs/quickstarts"><strong>Docs</strong></a> &middot;
  <a href="https://app.agentcredia.com/signup?utm_source=sdk_readme&utm_medium=referral&utm_campaign=js_tag&utm_content=nav"><strong>Start free</strong></a> &middot;
  <a href="https://www.agentcredia.com/agent-bot-directory/"><strong>Agent &amp; Bot Directory</strong></a> &middot;
  <a href="https://discord.gg/ZsAqmjP6Yv"><strong>Discord</strong></a>
</p>

`@agentcredia/tag` is the browser tag for **Proof of Actor by AgentCredia**. One async script, under 15 KB and with no dependencies, that reads what only a browser can show, so you can see which visitors are people, people working with AI, AI agents, crawlers and bots, with the evidence behind each result. It works on any website and in React, Vue, Nuxt, Angular, Svelte and Next.js apps. Proof of Actor is in **Public Beta** with self-serve signup and a free plan.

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

1. [Sign up free](https://app.agentcredia.com/signup?utm_source=sdk_readme&utm_medium=referral&utm_campaign=js_tag&utm_content=quickstart), add your site as a "Web app or website" source, and copy its public key (`ac_pk_...`).
2. Paste the script tag from [Install](#install) below into the `<head>` of every page, or bundle it:

   ```sh
   npm install @agentcredia/tag
   ```

   ```js
   import { startTag } from '@agentcredia/tag';

   startTag({ publicKey: 'ac_pk_...', mode: 'measurement' });
   ```

3. Add a server SDK ([Node](https://github.com/agentcredia/agentcredia-js/tree/main/packages/server) or [Python](https://github.com/agentcredia/agentcredia-python)) so your server reads the tag's result on every request.

Your visitors show up in the AgentCredia dashboard, classified, with their evidence. Step-by-step guides: [the browser tag](https://docs.agentcredia.com/docs/quickstart-browser-tag), [React, Vue, Nuxt, Angular and Svelte](https://docs.agentcredia.com/docs/recipe-browser-frameworks), [Next.js](https://docs.agentcredia.com/docs/quickstart-nextjs).

## Pricing

Detect, Understand and Route are included on every plan.

| Plan           | Price                            | Tracked visitors                       |
| -------------- | -------------------------------- | -------------------------------------- |
| **Free**       | $0, free forever, no card needed | Up to 1,000 a month                    |
| **Pro**        | $99 a month, or $990 a year      | 20,000 a month, more in packs of 1,000 |
| **Enterprise** | Custom                           | Custom, annual contracts               |

[Start free](https://app.agentcredia.com/signup?utm_source=sdk_readme&utm_medium=referral&utm_campaign=js_tag&utm_content=pricing) or see the [full pricing](https://www.agentcredia.com/pricing/?utm_source=sdk_readme&utm_medium=referral&utm_campaign=js_tag&utm_content=pricing).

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

- Website: [agentcredia.com](https://www.agentcredia.com/?utm_source=sdk_readme&utm_medium=referral&utm_campaign=js_tag&utm_content=links)
- Sign up free: [app.agentcredia.com/signup](https://app.agentcredia.com/signup?utm_source=sdk_readme&utm_medium=referral&utm_campaign=js_tag&utm_content=links)
- Developer docs: [docs.agentcredia.com](https://docs.agentcredia.com/docs/quickstarts)
- Agent & Bot Directory: [agentcredia.com/agent-bot-directory](https://www.agentcredia.com/agent-bot-directory/)
- Guides and glossary: [agentcredia.com/learn](https://www.agentcredia.com/learn/)
- Community: [Discord](https://discord.gg/ZsAqmjP6Yv), [r/AgentCredia](https://www.reddit.com/r/AgentCredia/), [X @agentcredia](https://x.com/agentcredia), [LinkedIn](https://www.linkedin.com/company/agentcredia/)
- Questions: hello@agentcredia.com

## Reference

The full reference for the `@agentcredia/tag` package.

The browser tag for AgentCredia's Proof of Actor. It runs on your pages and sends what the page and the browser show, as counts, flags and classes, to AgentCredia, and asks for a result token your server reads. It makes no decision about a visitor and changes nothing on the page. Your page never waits for it: it loads async, and no send holds up a form or a navigation.

One script with no dependencies, under 15 KB as delivered.

### Install

Paste the tag once inside the `<head>` of every page, with your source's key from the app's Integrations page in AgentCredia. The key is public:

```html
<script
  async
  src="https://cdn.agentcredia.com/tag/0.1.1/actor.js"
  integrity="sha384-M4mCby8fLqwto5/rJpccK4HzkCdEuQef6l4bT35LeKziLYgq0PTCI+XbuUd6aaZh"
  crossorigin="anonymous"
  data-key="ac_pk_..."
  data-mode="measurement"
></script>
```

Or, in an app that bundles its scripts, start it once on the client where the app starts:

```sh
npm install @agentcredia/tag
```

```js
import { startTag } from '@agentcredia/tag';

startTag({ publicKey: 'ac_pk_...', mode: 'measurement' });
```

On Next.js 16, `tagScript` from `@agentcredia/server/next` gives the same element for your root layout (see that package's README).

### Choose a mode

Every setup names its mode. There is no default to fall into: a script tag with no valid `data-mode` runs in protection mode.

| Mode          | What it reads                                                                                                                                                                                              | When it starts                                                                                        |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `measurement` | The state of the browser and the timing of input, such as keystrokes and pointer movement, never the keys or what is typed. It records what was done on each page and how long the page was shown (below). | When your page calls `agentcredia('consent', true)`, or a consent tool on IAB TCF v2 reports consent. |
| `protection`  | The state of the browser only. No input, no actions, no page time.                                                                                                                                         | As the page loads.                                                                                    |

Both set two first-party cookies, `ac_session` and `ac_token`. In either mode, `agentcredia('consent', false)` stops the tag, removes its listeners and deletes its cookies.

### What was done on a page

In measurement mode the tag records what was done on each page view, in the order it happened, each with its time from the page view's start. Choose how much with `data-actions` on the script tag, or `actions` in `startTag` and `tagScript`:

| Setting          | What it records                                                                                                                                                                                                                                                                                           |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `auto` (default) | Clicks on links, buttons, submit, reset and button inputs, and elements with `role="button"`, with the element's kind, its `id`, its visible text (up to 200 characters) and a link's address without its query or fragment; form submits, by the form's `id` or `name`; and the actions your page names. |
| `named`          | Only the actions your page names.                                                                                                                                                                                                                                                                         |
| `off`            | No actions.                                                                                                                                                                                                                                                                                               |

```html
<script async src="..." data-key="ac_pk_..." data-mode="measurement" data-actions="named"></script>
```

A link's address is recorded as its origin and path, such as `https://shop.example/pricing`: never its query string or fragment, which can carry a person's details. To record the whole address, set `data-link-address="full"` on the script tag, or `linkAddress: 'full'` in `startTag` and `tagScript`; set it only where your links' queries carry nothing about the person. Our collector cuts the address of any link sent without that setting.

```html
<script
  async
  src="..."
  data-key="ac_pk_..."
  data-mode="measurement"
  data-link-address="full"
></script>
```

It never records what is typed in a field, a file's name or the clipboard. At most 50 actions are kept a page view; past that, the page view says the limit was reached. The actions leave with the tag's send when the page is hidden, at the page view's end, when a form is submitted, and on `agentcredia('flush')`, never one request a click.

**Name an action** on an element or a form, or from your code. A name is lower case letters, digits, `_`, `.`, `:` and `-`, up to 64 characters; one of another shape is dropped.

```html
<button data-ac-action="checkout.start">Check out</button>
```

```js
window.agentcredia('action', 'plan.upgraded');
```

**Send no text for part of a page** that shows a person's own details: `data-ac-text="off"` on an element or any ancestor. Its clicks are still recorded, without their text.

```html
<section data-ac-text="off">...</section>
```

**Page time.** In every setting, each send of a page view carries how long the page has been open and how long it was shown, by the page's own clock; the page view's last send says it ended. A page closed without a last send keeps the totals of its latest one, shown as "at least".

AgentCredia shows these on the interaction's record, on the session's timeline and, by class, on each page in Routes. They are never used to classify an interaction.

### The page's calls

The tag defines `window.agentcredia` as soon as it loads; calls made before then are queued if your page defines the queue first:

```html
<script>
  window.agentcredia =
    window.agentcredia ||
    function () {
      (window.agentcredia.q = window.agentcredia.q || []).push(arguments);
    };
</script>
```

| Call                                         | What it does                                                              |
| -------------------------------------------- | ------------------------------------------------------------------------- |
| `agentcredia('consent', true \| false)`      | Starts measurement mode, or stops the tag and deletes its cookies.        |
| `agentcredia('action', '<name>')`            | Records a named action on this page view.                                 |
| `agentcredia('declare', { feature: '...' })` | Says your own AI feature acted on this page view. It changes no class.    |
| `agentcredia('flush')`                       | Sends the page view's evidence now.                                       |
| `agentcredia('session')`                     | Returns the tag's session ID, to find this session on Interactions.       |
| `agentcredia('debug', true \| false)`        | Shows or hides the debug panel on this page. It sends and stores nothing. |

### Sending through your own site

The tag can load and send through your own site instead of AgentCredia's hosts, in two ways:

- **A path on your site,** such as `/k7m2q`: `src` is `/k7m2q/tag/<version>/actor.js`, and `data-collector` and `data-actor` are `/k7m2q` (`collectorOrigin` and `actorOrigin` in `startTag`). Something of yours serves the path: the server SDK (`tagPath`), the Python package (`tag_path`), or a forwarder from this package's recipes, which takes a proxy key:
  - [recipes/cloudflare-worker](recipes/cloudflare-worker/README.md), for a site behind Cloudflare;
  - [recipes/cloudfront](recipes/cloudfront/README.md), for a site behind a CloudFront distribution of your own;
  - [recipes/same-origin](recipes/same-origin/README.md), for nginx or Caddy.
- **A subdomain of your site,** such as `m.example.com`, pointed at AgentCredia in DNS and added on Integrations: `src` is `https://m.example.com/tag/<version>/actor.js`, with `crossorigin="anonymous"`, and `data-collector` and `data-actor` are `https://m.example.com`.

Either way the file is the published one, byte for byte, so the `integrity` value holds. An element names one route: if it does not answer, the tag does not load, and it does not fall back to another. This loads and sends the tag through your own site; it does not promise that every browser extension leaves the route alone.

### Security

To report a weakness in this package or in AgentCredia, write to security@agentcredia.com with what you found and how to see it again. Please do not open a public issue for it. We answer within 3 working days, and we tell affected customers within 72 hours of confirming a compromise of one of our keys or releases.

What a result can and cannot tell you: a verified result is checked, and names its check; an inferred result describes what was observed and can be produced on purpose by automation that takes the trouble; a result of Human does not prove a person.

### Licence

MIT.
