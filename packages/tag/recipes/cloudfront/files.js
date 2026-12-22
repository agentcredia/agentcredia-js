// AgentCredia: a forwarder for the browser tag. https://docs.agentcredia.com
// Built from forwarders/cloudfront-files.ts of @agentcredia/tag. Do not edit: take a newer copy instead.
/* eslint-disable */


// forwarders/cloudfront-files.ts
var FILE = /^(?:\/[A-Za-z0-9._~-]+)+(\/tag\/\d{1,4}\.\d{1,4}\.\d{1,4}\/(?:actor|actor-deferred|actor-debug)\.js)$/;
var refused = (statusCode, statusDescription) => ({
  statusCode,
  statusDescription,
  headers: { "cache-control": { value: "no-store" } }
});
function handler(event) {
  const request = event.request;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return refused(405, "Method Not Allowed");
  }
  const m = FILE.exec(request.uri);
  if (m === null) {
    return refused(404, "Not Found");
  }
  request.uri = m[1];
  request.querystring = {};
  request.cookies = {};
  return request;
}
