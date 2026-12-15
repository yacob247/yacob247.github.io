/* Web-Annoyance Suite — root-scope Resource Governor installer. */
(function () {
  "use strict";
  async function transformGovernorHtml(response, request) {
    if (!response || !request || request.method !== "GET" || request.mode !== "navigate") return response;
    if (response.type === "opaque" || response.type === "opaqueredirect" || response.status === 0) return response;
    let finalUrl;
    try { finalUrl = new URL(response.url || request.url); } catch (_) { return response; }
    if (finalUrl.origin !== self.location.origin) return response;
    const contentType = response.headers.get("content-type") || "";
    if (!/\btext\/html\b/i.test(contentType)) return response;
    const html = await response.clone().text();
    if (html.includes("data-was-resource-governor")) return response;
    const tag = '<script data-was-resource-governor src="/was-resource-governor.js"></script>';
    let updated = html;
    if (/<head\b[^>]*>/i.test(updated)) updated = updated.replace(/<head\b[^>]*>/i, match => match + tag);
    else if (/<body\b[^>]*>/i.test(updated)) updated = updated.replace(/<body\b[^>]*>/i, match => match + tag);
    else updated = tag + updated;
    const headers = new Headers(response.headers);
    ["content-length","content-encoding","content-md5","etag","last-modified","accept-ranges","content-range"].forEach(name => headers.delete(name));
    headers.set("x-was-resource-governor", "injected");
    return new Response(updated, { status: response.status, statusText: response.statusText, headers });
  }
  self.WASResourceGovernorTransform = transformGovernorHtml;
  if (self.WAS_RG_LIBRARY_ONLY === true) return;
  self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
  self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));
  self.addEventListener("fetch", event => {
    const request = event.request;
    if (request.method !== "GET" || request.mode !== "navigate") return;
    let requestUrl;
    try { requestUrl = new URL(request.url); } catch (_) { return; }
    if (requestUrl.origin !== self.location.origin) return;
    event.respondWith((async () => {
      const response = await fetch(request);
      try { return await transformGovernorHtml(response, request); }
      catch (error) { console.error("[Web-Annoyance Suite] Could not inject Resource Governor:", error); return response; }
    })());
  });
})();
