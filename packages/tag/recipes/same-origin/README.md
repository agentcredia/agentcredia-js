# The tag on your own site's path

The browser tag can send to a path on your own site instead of to AgentCredia's hosts, and your server passes each request on. On the page:

```html
<script
  async
  src="https://cdn.agentcredia.com/tag/0.1.0/actor.js"
  integrity="sha384-LMeCmjWjD0ffR4ETYpWpXg4Wuq1eZAvMqYR7q2X6IZMWRYud41jI/3XUd9tW9PFi"
  crossorigin="anonymous"
  data-key="ac_pk_..."
  data-mode="measurement"
  data-collector="/_ac"
  data-actor="/_ac"
></script>
```

The tag then sends to `/_ac/v1/events` and `/_ac/v1/result` on the page's own origin (and, when consent is withdrawn, to `/_ac/v1/clear-token`, which your site answers itself), and marks each send as made to your site. Your server must pass both on with your app's secret key and the header `AgentCredia-Sender: tag`. A marked send that reaches AgentCredia without them is refused (`forwarded_without_key`) and counted on your install check, so a proxy set up without the key shows up rather than being trusted.

There are two ways to pass them on.

## On Node.js: the server SDK

`@agentcredia/server` serves the two paths when you give it `tagPath`:

```js
app.use(agentcredia({ tagPath: '/_ac' }));
```

It is the same middleware that reports your server's requests, so put it before any body parser. It accepts only a POST from your own pages on those two paths, with a body no larger than a batch, and passes it on to AgentCredia's hosts, never to a host taken from the request. It sets every header itself: your secret key, `AgentCredia-Sender: tag`, `AgentCredia-Network`, the connection facts it already sends for your server's own requests, and the browser's `User-Agent`, of which AgentCredia keeps only the browser and system families. With those, AgentCredia judges the visitor's address as it does for your server's requests: trusted when you declared your proxy layout (the SDK's `proxy` option), and the address checks then apply.

## Any other server: a plain proxy

[`nginx.conf.template`](nginx.conf.template) does the same with nginx. Set `AGENTCREDIA_SECRET_KEY` in the proxy's own environment. The official nginx image fills it in from files in `/etc/nginx/templates/`. The proxy:

- accepts only a POST from your own pages;
- passes on the body and the browser's `User-Agent`, and nothing else the browser sent: no `Authorization` header, no `AgentCredia-*` header, none of your site's cookies other than the tag's own (`ac_session`, `ac_token`);
- adds your secret key and `AgentCredia-Sender: tag`;
- adds `AgentCredia-Address`, the address of the connection it received, which AgentCredia uses only to count unique visitors and then drops (it is never stored);
- limits each visitor to 10 requests a second.

**The browser's `User-Agent`** travels as the request's own, as it does when the tag sends to AgentCredia directly. AgentCredia keeps only its browser and system families (Chrome on macOS, say) to count unique visitors, never the string. A proxy set up from an earlier copy of this recipe sends its own `User-Agent` instead, so its visitors are under-counted: update it. The server SDK's `tagPath` passes it on too.

**With a CDN or a load balancer in front of nginx,** set nginx's real-address module (`set_real_ip_from` and `real_ip_header`) so that `$remote_addr` is the visitor's address. Otherwise every visitor looks like your CDN, and visitors are under-counted.

What a plain proxy cannot do:

- **The visitor's address is not checked.** Every visitor's requests reach AgentCredia from your proxy, which passes only the address for counting and nothing else about the connection. An address check on a request that came this way is "not checked", and the evidence record says why.
- **The limits are your key's.** With the secret key, these requests are held to your key's limit rather than to one limit for your proxy's address. The per-client limit in the recipe stops one visitor from using it up.

## What was done on a page

In measurement mode the tag's sends to `/_ac/v1/events` also carry what was done on each page and how long it was shown, as its setup's `data-actions` says (the tag's README). Both ways pass the body on unchanged, so nothing else is needed here; `data-actions` and `data-ac-text` go on your pages, not on the proxy.

## The result token

On this path, AgentCredia's answer to the tag's token request carries no token in its body. The token comes back as a cookie, `ac_token`, set on your site with `HttpOnly; Secure; SameSite=Lax`, for the token's five minutes. Your page's script cannot read it, and your server reads it on the page's next request, as the server SDK does. Both ways pass the cookie through unchanged.

A browser keeps a `Secure` cookie only over https, and on `http://localhost`. On another plain-http address the token is dropped, and your server sees none.

When a visitor withdraws consent, the tag deletes the cookie it wrote itself (`ac_session`) and asks your site once, at `/_ac/v1/clear-token`, to clear `ac_token`, which is HttpOnly and which page script cannot delete. Your site answers that request itself, with an expired cookie, and passes nothing on: nothing is sent to AgentCredia. The server SDK's `tagPath` does this, and so does the recipe.
