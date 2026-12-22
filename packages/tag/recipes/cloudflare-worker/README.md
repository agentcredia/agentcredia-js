# The tag on your own site's path, with a Cloudflare Worker

For a site behind Cloudflare that does not run the AgentCredia server SDK (a WordPress site, a static site, a site on a host you cannot add a proxy to). A Worker on one route of your zone serves the browser tag's files from your own site and passes the tag's sends on to AgentCredia. If your server runs `@agentcredia/server` or the Python package, use its `tagPath` or `tag_path` option instead and deploy nothing here.

On the page, the script and its sends then name only your own site:

```html
<script
  async
  src="/_ac/tag/0.1.1/actor.js"
  integrity="sha384-M4mCby8fLqwto5/rJpccK4HzkCdEuQef6l4bT35LeKziLYgq0PTCI+XbuUd6aaZh"
  data-key="ac_pk_..."
  data-mode="measurement"
  data-collector="/_ac"
  data-actor="/_ac"
></script>
```

## Set it up

1. In AgentCredia, on Integrations, under the app's keys, make a **proxy key**. It can pass the tag's requests on and do nothing else: it cannot send your server's events, ask for a decision or delete a visitor's data.
2. In [`wrangler.toml`](wrangler.toml), change both `example.com` to your site's host. Keep `/_ac`, or change it in the route, in `AGENTCREDIA_PATH` and on your pages alike.
3. From this folder:

   ```sh
   wrangler secret put AGENTCREDIA_PROXY_KEY
   wrangler deploy
   ```

4. Open `https://<your site>/_ac/tag/0.1.1/actor.js`: it answers with the script. Then put the element above on your pages.

[`worker.js`](worker.js) is the whole Worker: one file with no import and no dependency. It is built from the source in AgentCredia's repository; take a newer copy rather than editing it.

## What the Worker does

- **The tag's files.** `/_ac/tag/<version>/<file>`, for a version of three numbers and the tag's three file names only, fetched from AgentCredia's address with nothing of the browser's request sent (no header, no cookie, no query), held in Cloudflare's cache and served unchanged with a year's cache line. The bytes are the published ones, so the `integrity` value on your page holds. Any other path under `/_ac/tag/` is a 404 that fetches nothing.
- **The tag's sends.** A POST from your own pages to `/_ac/v1/events` or `/_ac/v1/result`, with a body no larger than a batch, is passed on to AgentCredia with headers the Worker sets itself: the proxy key, a header that says the send is the browser's, the Worker's own name and version, and the visitor's address as Cloudflare gave it to the Worker. Of what the browser sent it passes on the body, the `User-Agent` and its brands (`Sec-CH-UA`), and the tag's own cookies (`ac_session`, `ac_token`); no other header and none of your site's cookies. A request from another site's page is refused.
- **The token cookie.** AgentCredia's answer to the token request comes back as an `HttpOnly` cookie on your site; only the tag's own cookies are passed back. When a visitor withdraws consent the tag asks `/_ac/v1/clear-token`, which the Worker answers itself with the cookie expired.
- **Everything else on the route** goes to your site as if the Worker were not there.

The visitor's address is read from `CF-Connecting-IP`, which Cloudflare sets and a visitor cannot. Where your zone's Pseudo IPv4 setting overwrites that header with a made-up IPv4 address, the Worker reads the visitor's own from `CF-Connecting-IPv6`. No `X-Forwarded-For` is read. Because the address comes from Cloudflare itself, AgentCredia's address checks apply to these sends as they do to a request your own server reports.

## What can break it

- **A rule of your own on the path.** A WAF rule, a bot rule, a rate limit or a challenge page that matches `/_ac/*` answers the tag's requests with a challenge the tag cannot pass, and nothing is recorded. Leave the path out of such rules.
- **Something that rewrites scripts.** A setting that minifies or rewrites JavaScript changes the file's bytes, and the browser then refuses it against the `integrity` value. Leave `/_ac/tag/` out of it.
- **No proxy key, or one that was revoked.** The files still serve, and each send fails. AgentCredia refuses a send that carries a revoked key.
- **A route that does not cover the path.** The route in `wrangler.toml`, `AGENTCREDIA_PATH` and the path on your pages must be the same.

This sends the tag through your own site. It does not promise that every browser extension leaves the path alone: a filter list can name any path once it is known.
