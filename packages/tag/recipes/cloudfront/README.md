# The tag on your own site's path, on CloudFront

For a site behind a CloudFront distribution of your own that does not run the AgentCredia server SDK. Two cache behaviours on your distribution serve the browser tag's files from your own site and pass the tag's sends on to AgentCredia. If your server runs `@agentcredia/server` or the Python package, use its `tagPath` or `tag_path` option instead and deploy nothing here.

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

## What is here

| File                               | What it is                                                                                                                      |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| [`files.js`](files.js)             | A CloudFront Function for `/_ac/tag/*`. It only removes the path's prefix; CloudFront fetches and caches the file itself.       |
| [`sends/index.js`](sends/index.js) | A Lambda@Edge function for `/_ac/v1/*`, on the origin request with the body. It passes each send on to AgentCredia and answers. |
| [`template.yaml`](template.yaml)   | A CloudFormation template that makes both functions, their role and their policies.                                             |
| [`terraform/`](terraform/)         | A Terraform module that makes the same.                                                                                         |

Each function is one file with no dependency, built from the source in AgentCredia's repository; take a newer copy rather than editing it. Neither the template nor the module touches your distribution: they make the pieces, and you add two origins and two behaviours from their outputs.

## Set it up

1. **A proxy key.** In AgentCredia, on Integrations, under the app's keys, make a proxy key. It can pass the tag's requests on and do nothing else.
2. **The key in Secrets Manager.** In `us-east-1`, make a secret whose text is the key and nothing else (not JSON):

   ```sh
   aws secretsmanager create-secret --region us-east-1 --name agentcredia-proxy-key --secret-string 'ac_sk_...'
   ```

   The key is never in a template, a variable or Terraform's state: only the secret's ARN is.

3. **The pieces.** Either way, in `us-east-1`, where Lambda@Edge is made.

   With CloudFormation, zip `sends/index.js`, put the zip in a bucket of yours in `us-east-1`, and create the stack:

   ```sh
   (cd sends && zip ../sends.zip index.js)
   aws s3 cp sends.zip s3://<your bucket>/agentcredia/sends.zip
   aws cloudformation deploy --region us-east-1 --stack-name agentcredia-forwarder \
     --template-file template.yaml --capabilities CAPABILITY_IAM \
     --parameter-overrides ProxyKeySecretArn=<the secret's ARN> CodeBucket=<your bucket> CodeKey=agentcredia/sends.zip
   ```

   With Terraform, the module zips the function itself:

   ```hcl
   module "agentcredia_forwarder" {
     source               = "./cloudfront/terraform"
     providers            = { aws = aws.us_east_1 }
     proxy_key_secret_arn = "<the secret's ARN>"
   }
   ```

4. **Two origins and two behaviours on your distribution,** from the outputs. Put both behaviours above your default one.

   | Behaviour    | Origin                                                                                                            | Methods      | Cache policy                       | Origin request policy | Function                                                           | Response headers policy |
   | ------------ | ----------------------------------------------------------------------------------------------------------------- | ------------ | ---------------------------------- | --------------------- | ------------------------------------------------------------------ | ----------------------- |
   | `/_ac/tag/*` | `cdn.agentcredia.com`, HTTPS only                                                                                 | GET, HEAD    | CachingOptimized (the output's ID) | none                  | `files`, on the viewer request                                     | the `files` policy      |
   | `/_ac/v1/*`  | `ingest.agentcredia.com`, HTTPS only, with the custom header `x-agentcredia-proxy-key-secret: <the secret's ARN>` | every method | CachingDisabled (the output's ID)  | the `sends` policy    | the `sends` version, on the origin request, with the body included | none                    |

   In Terraform, inside your own `aws_cloudfront_distribution`:

   ```hcl
   origin {
     origin_id   = "agentcredia-files"
     domain_name = module.agentcredia_forwarder.files_origin_domain
     custom_origin_config {
       http_port              = 80
       https_port             = 443
       origin_protocol_policy = "https-only"
       origin_ssl_protocols   = ["TLSv1.2"]
     }
   }

   origin {
     origin_id   = "agentcredia-sends"
     domain_name = module.agentcredia_forwarder.sends_origin_domain
     custom_origin_config {
       http_port              = 80
       https_port             = 443
       origin_protocol_policy = "https-only"
       origin_ssl_protocols   = ["TLSv1.2"]
     }
     custom_header {
       name  = module.agentcredia_forwarder.sends_origin_custom_header.name
       value = module.agentcredia_forwarder.sends_origin_custom_header.value
     }
   }

   ordered_cache_behavior {
     path_pattern               = "/_ac/tag/*"
     target_origin_id           = "agentcredia-files"
     viewer_protocol_policy     = "redirect-to-https"
     allowed_methods            = ["GET", "HEAD"]
     cached_methods             = ["GET", "HEAD"]
     cache_policy_id            = module.agentcredia_forwarder.files_cache_policy_id
     response_headers_policy_id = module.agentcredia_forwarder.files_response_headers_policy_id
     function_association {
       event_type   = "viewer-request"
       function_arn = module.agentcredia_forwarder.files_function_arn
     }
   }

   ordered_cache_behavior {
     path_pattern             = "/_ac/v1/*"
     target_origin_id         = "agentcredia-sends"
     viewer_protocol_policy   = "redirect-to-https"
     allowed_methods          = ["DELETE", "GET", "HEAD", "OPTIONS", "PATCH", "POST", "PUT"]
     cached_methods           = ["GET", "HEAD"]
     cache_policy_id          = module.agentcredia_forwarder.sends_cache_policy_id
     origin_request_policy_id = module.agentcredia_forwarder.sends_origin_request_policy_id
     lambda_function_association {
       event_type   = "origin-request"
       lambda_arn   = module.agentcredia_forwarder.sends_function_version_arn
       include_body = true
     }
   }
   ```

5. Open `https://<your site>/_ac/tag/0.1.1/actor.js`: it answers with the script. Then put the element above on your pages.

To use another path, change `/_ac` in the two path patterns and on your pages; the functions read whatever path the behaviour gives them.

## What the two functions do

- **The tag's files.** `/_ac/tag/<version>/<file>`, for a version of three numbers and the tag's three file names only, has its prefix removed and is fetched by CloudFront from AgentCredia's address, with no header, cookie or query string of the browser's, and cached by CloudFront. The bytes are the published ones, so the `integrity` value on your page holds. Any other path under `/_ac/tag/` is answered 404 by the function and reaches no origin. No Lambda runs for a file.
- **The tag's sends.** A POST from your own pages to `/_ac/v1/events` or `/_ac/v1/result`, with a body no larger than a batch, is passed on to AgentCredia with headers the function sets itself: the proxy key, a header that says the send is the browser's, the function's own name and version, and the visitor's address as CloudFront gave it to the function. Of what the browser sent it passes on the body, the `User-Agent` and its brands (`Sec-CH-UA`), and the tag's own cookies (`ac_session`, `ac_token`); the behaviour's origin request policy lets nothing else reach the function. A request from another site's page is refused, and any other path under `/_ac/v1/` is answered 404.
- **The token cookie.** AgentCredia's answer to the token request comes back as an `HttpOnly` cookie on your site, each cookie on a line of its own; only the tag's own cookies are passed back. When a visitor withdraws consent the tag asks `/_ac/v1/clear-token`, which the function answers itself with the cookie expired.
- **The key.** Read from your secret with the function's own role, which may read that one secret and write its logs, and held in memory for five minutes. After you change the secret, the new key is in use within five minutes.

The visitor's address is the one CloudFront gives the function for the connection (`clientIp`). No `X-Forwarded-For` is read. Because the address comes from CloudFront itself, AgentCredia's address checks apply to these sends as they do to a request your own server reports. The second behaviour's origin is never called: the function answers every request itself.

## What can break it

- **A rule of your own on the path.** An AWS WAF rule, a rate limit or a challenge on `/_ac/*` answers the tag's requests before the functions run, and nothing is recorded. Leave the path out of such rules.
- **Another policy on the behaviours.** The sends need exactly the origin request policy made here: without `Sec-Fetch-Site`, `Origin` and `Host` the function refuses every send, and without the two cookies a visit's sends are not joined. An origin request policy on the files' behaviour would pass the browser's headers to AgentCredia's address; set none.
- **The body not included.** The Lambda association must include the body, or every send is empty.
- **No key the function can read.** The files still serve and each send is answered 500: the secret is missing, is in another region than its ARN says, holds something other than the key's text, or the key was revoked.
- **Limits of Lambda@Edge.** A request body is passed to the function up to 1 MB and an answer it makes may be 1 MB; a batch is far below both.

This sends the tag through your own site. It does not promise that every browser extension leaves the path alone: a filter list can name any path once it is known.
