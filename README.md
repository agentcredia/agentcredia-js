<p align="center">
  <a href="https://www.agentcredia.com/?utm_source=sdk_readme&utm_medium=referral&utm_campaign=js&utm_content=logo">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://www.agentcredia.com/logo/agentcredia-logo-dark-mode.svg">
      <img alt="AgentCredia" src="https://www.agentcredia.com/logo/agentcredia-logo.svg" width="280">
    </picture>
  </a>
</p>

<h1 align="center">AgentCredia for JavaScript: AI agent and bot detection for Node.js, Next.js, MCP servers and the browser</h1>

<p align="center"><strong>Proof of Actor by AgentCredia.</strong> Know who's using your app. Decide what happens next.</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@agentcredia/server"><img alt="@agentcredia/server on npm" src="https://img.shields.io/npm/v/@agentcredia/server?label=%40agentcredia%2Fserver"></a>
  <a href="https://www.npmjs.com/package/@agentcredia/tag"><img alt="@agentcredia/tag on npm" src="https://img.shields.io/npm/v/@agentcredia/tag?label=%40agentcredia%2Ftag"></a>
  <a href="packages/server/LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue"></a>
  <a href="https://app.agentcredia.com/signup?utm_source=sdk_readme&utm_medium=referral&utm_campaign=js&utm_content=badge"><img alt="Status: Public Beta" src="https://img.shields.io/badge/status-public%20beta-0052FF"></a>
</p>

<p align="center">
  <a href="https://www.agentcredia.com/?utm_source=sdk_readme&utm_medium=referral&utm_campaign=js&utm_content=nav"><strong>Website</strong></a> &middot;
  <a href="https://docs.agentcredia.com/docs/quickstart-express"><strong>Quickstart</strong></a> &middot;
  <a href="https://docs.agentcredia.com/docs/quickstarts"><strong>Docs</strong></a> &middot;
  <a href="https://app.agentcredia.com/signup?utm_source=sdk_readme&utm_medium=referral&utm_campaign=js&utm_content=nav"><strong>Start free</strong></a> &middot;
  <a href="https://www.agentcredia.com/agent-bot-directory/"><strong>Agent &amp; Bot Directory</strong></a> &middot;
  <a href="https://discord.gg/ZsAqmjP6Yv"><strong>Discord</strong></a>
</p>

This repository holds the JavaScript packages for **Proof of Actor by AgentCredia**. Add them to a Node.js, Next.js, Vercel, Cloudflare Workers or MCP server app, and to your pages, and see which requests come from people, people working with AI, AI agents, crawlers and bots, with the evidence behind each result. Then decide, route by route, what your app does about it. Proof of Actor is in **Public Beta** with self-serve signup and a free plan.

## Packages

| Package                                  | What it is                                                                                                                                           |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`@agentcredia/server`](packages/server) | The server SDK for Node: Express, plain Node, Next.js, Vercel, Cloudflare Workers and MCP servers. No runtime dependencies.                          |
| [`@agentcredia/tag`](packages/tag)       | The browser tag: one async script under 15 KB, as a module for an app that bundles it, and the files served at `cdn.agentcredia.com/tag/<version>/`. |
| [`openapi/`](openapi)                    | The HTTP API's description (OpenAPI 3.1), for a server in any other language.                                                                        |

Using Python? See [agentcredia-python](https://github.com/agentcredia/agentcredia-python).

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

1. [Sign up free](https://app.agentcredia.com/signup?utm_source=sdk_readme&utm_medium=referral&utm_campaign=js&utm_content=quickstart), add your app, and copy its keys from the Integrations page.
2. On your server (Node 20 or later), set `AGENTCREDIA_SECRET_KEY` and `AGENTCREDIA_SOURCE_KEY`, then:

   ```sh
   npm install @agentcredia/server
   ```

   ```js
   import { agentcredia } from "@agentcredia/server/express";

   app.use(agentcredia());
   ```

3. On your pages, add the browser tag ([`@agentcredia/tag`](packages/tag#install)).

Step-by-step guides: [Express](https://docs.agentcredia.com/docs/quickstart-express), [Next.js](https://docs.agentcredia.com/docs/quickstart-nextjs), [Vercel](https://docs.agentcredia.com/docs/quickstart-vercel), [Cloudflare Workers](https://docs.agentcredia.com/docs/quickstart-cloudflare-workers), [MCP servers](https://docs.agentcredia.com/docs/quickstart-mcp-server), [the browser tag](https://docs.agentcredia.com/docs/quickstart-browser-tag).

## Pricing

Detect, Understand and Route are included on every plan.

| Plan           | Price                            | Tracked visitors                       |
| -------------- | -------------------------------- | -------------------------------------- |
| **Free**       | $0, free forever, no card needed | Up to 1,000 a month                    |
| **Pro**        | $99 a month, or $990 a year      | 20,000 a month, more in packs of 1,000 |
| **Enterprise** | Custom                           | Custom, annual contracts               |

[Start free](https://app.agentcredia.com/signup?utm_source=sdk_readme&utm_medium=referral&utm_campaign=js&utm_content=pricing) or see the [full pricing](https://www.agentcredia.com/pricing/?utm_source=sdk_readme&utm_medium=referral&utm_campaign=js&utm_content=pricing).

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

- Website: [agentcredia.com](https://www.agentcredia.com/?utm_source=sdk_readme&utm_medium=referral&utm_campaign=js&utm_content=links)
- Sign up free: [app.agentcredia.com/signup](https://app.agentcredia.com/signup?utm_source=sdk_readme&utm_medium=referral&utm_campaign=js&utm_content=links)
- Developer docs: [docs.agentcredia.com](https://docs.agentcredia.com/docs/quickstarts)
- Agent & Bot Directory: [agentcredia.com/agent-bot-directory](https://www.agentcredia.com/agent-bot-directory/)
- Guides and glossary: [agentcredia.com/learn](https://www.agentcredia.com/learn/)
- Community: [Discord](https://discord.gg/ZsAqmjP6Yv), [r/AgentCredia](https://www.reddit.com/r/AgentCredia/), [X @agentcredia](https://x.com/agentcredia), [LinkedIn](https://www.linkedin.com/company/agentcredia/)
- Questions: hello@agentcredia.com

## About this repository

Each package has no runtime dependency and is published to npm from this repository by npm's trusted publishing, with provenance.

The source here is written at each release from AgentCredia's own repository, where the work is done, so a pull request here cannot be merged as it is. To report a problem or ask a question, write to hello@agentcredia.com. To report a security issue, write to security@agentcredia.com.

Licence: MIT.
