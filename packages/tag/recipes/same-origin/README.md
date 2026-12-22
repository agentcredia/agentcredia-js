# The tag on your own site's path

The browser tag can send to a path on your own site instead of to AgentCredia's hosts, and your server passes each request on. On the page:

```html
<script
  async
  src="https://cdn.agentcredia.com/tag/0.1.1/actor.js"
  integrity="sha384-M4mCby8fLqwto5/rJpccK4HzkCdEuQef6l4bT35LeKziLYgq0PTCI+XbuUd6aaZh"
  crossorigin="anonymous"
  data-key="ac_pk_..."
  data-mode="measurement"
  data-collector="/_ac"
  data-actor="/_ac"
></script>
```

The plain proxies below also serve the tag's own files on that path, so the script can come from your site too. The file is the published one, byte for byte, so the same `integrity` value holds, and a same-origin script needs no `crossorigin`:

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

Anything in front of your site that rewrites scripts (a CDN's minifier, say) changes the bytes, and the browser then refuses the file: leave `/_ac/tag/` out of it.

The tag then sends to `/_ac/v1/events` and `/_ac/v1/result` on the page's own origin (and, when consent is withdrawn, to `/_ac/v1/clear-token`, which your site answers itself), and marks each send as made to your site. Your server must pass both on with a key of your app's (a proxy key, or a secret key that sends events) and the header `AgentCredia-Sender: tag`. A marked send that reaches AgentCredia without them is refused (`forwarded_without_key`) and counted on your install check, so a proxy set up without the key shows up rather than being trusted.

There are two ways to pass them on.

## On Node.js: the server SDK

`@agentcredia/server` serves the two paths when you give it `tagPath`:

```js
app.use(agentcredia({ tagPath: '/_ac' }));
```

It is the same middleware that reports your server's requests, so put it before any body parser. It accepts only a POST from your own pages on those two paths, with a body no larger than a batch, and passes it on to AgentCredia's hosts, never to a host taken from the request. It sets every header itself: your secret key, `AgentCredia-Sender: tag`, `AgentCredia-Network`, the connection facts it already sends for your server's own requests, and the browser's `User-Agent`, of which AgentCredia keeps only the browser and system families. With those, AgentCredia judges the visitor's address as it does for your server's requests: trusted when you declared your proxy layout (the SDK's `proxy` option), and the address checks then apply.

## Any other server: a plain proxy

[`nginx.conf.template`](nginx.conf.template) does the same with nginx, and [`Caddyfile`](Caddyfile) with Caddy. Set `AGENTCREDIA_PROXY_KEY` in the proxy's own environment, and `SITE_UPSTREAM` to your site. The official nginx image fills both in from files in `/etc/nginx/templates/`; Caddy reads them itself.

**The key is a proxy key.** Make one on Integrations, under the app's keys: it can pass the tag's requests on and do nothing else, so it cannot send your server's events, ask for a decision or delete a visitor's data. A secret key that sends events works as the variable's value too, but a proxy needs no more than a proxy key. A proxy set up from an earlier copy of the nginx recipe reads `AGENTCREDIA_SECRET_KEY`: rename the variable when you update it.

Each proxy:

- serves the tag's files at `/_ac/tag/<version>/<file>`, for a version of three numbers and the tag's three file names only, fetched from AgentCredia's address with nothing of the browser's request passed on (no header, no cookie, no query), unchanged, with a year's cache line; any other path under `/_ac/tag/` is a 404 that fetches nothing. nginx keeps a fetched file in its own cache; Caddy has no cache, so each browser's first request for a file is fetched again;
- names itself on each request it passes on (`AgentCredia-Forwarder: nginx/1` or `caddy/1`);
- accepts only a POST from your own pages on the two send paths;
- passes on the body and the browser's `User-Agent`, and nothing else the browser sent: no `Authorization` header, no `AgentCredia-*` header, none of your site's cookies other than the tag's own (`ac_session`, `ac_token`);
- adds the key and `AgentCredia-Sender: tag`;
- adds `AgentCredia-Address`, the address of the connection it received, which AgentCredia uses only to count unique visitors and then drops (it is never stored);
- in nginx, limits each visitor to 10 requests a second. Caddy has no request limit of its own: limit each visitor in whatever stands in front of it.

**The browser's `User-Agent`** travels as the request's own, as it does when the tag sends to AgentCredia directly. AgentCredia keeps only its browser and system families (Chrome on macOS, say) to count unique visitors, never the string. A proxy set up from an earlier copy of this recipe sends its own `User-Agent` instead, so its visitors are under-counted: update it. The server SDK's `tagPath` passes it on too.

**With a CDN or a load balancer in front of the proxy,** set nginx's real-address module (`set_real_ip_from` and `real_ip_header`) so that `$remote_addr` is the visitor's address, or Caddy's `trusted_proxies` so that `{client_ip}` is. Otherwise every visitor looks like your CDN, and visitors are under-counted.

What a plain proxy cannot do:

- **The visitor's address is not checked.** Every visitor's requests reach AgentCredia from your proxy, which passes only the address for counting and nothing else about the connection. An address check on a request that came this way is "not checked", and the evidence record says why.
- **The limits are your key's.** With the key, these requests are held to your key's limit rather than to one limit for your proxy's address. The per-client limit in the recipe stops one visitor from using it up.

## What was done on a page

In measurement mode the tag's sends to `/_ac/v1/events` also carry what was done on each page and how long it was shown, as its setup's `data-actions` says (the tag's README). Both ways pass the body on unchanged, so nothing else is needed here; `data-actions` and `data-ac-text` go on your pages, not on the proxy.

## The result token

On this path, AgentCredia's answer to the tag's token request carries no token in its body. The token comes back as a cookie, `ac_token`, set on your site with `HttpOnly; Secure; SameSite=Lax`, for the token's five minutes. Your page's script cannot read it, and your server reads it on the page's next request, as the server SDK does. Both ways pass the cookie through unchanged.

A browser keeps a `Secure` cookie only over https, and on `http://localhost`. On another plain-http address the token is dropped, and your server sees none.

When a visitor withdraws consent, the tag deletes the cookie it wrote itself (`ac_session`) and asks your site once, at `/_ac/v1/clear-token`, to clear `ac_token`, which is HttpOnly and which page script cannot delete. Your site answers that request itself, with an expired cookie, and passes nothing on: nothing is sent to AgentCredia. The server SDK's `tagPath` does this, and so does the recipe.
