/* Web-Annoyance Suite — publisher-controlled, root-scope visitor runtime.
 * The publisher chooses enabled services in the portal. The generated registration URL
 * carries that selection; this file is copied to the publisher's own website root.
 */
(function () {
  "use strict";

  const allowed = new Set(["governor", "firewall"]);
  const fromPage = Array.isArray(self.WAS_PUBLISHER_SERVICES)
    ? self.WAS_PUBLISHER_SERVICES
    : (new URL(self.location.href).searchParams.get("services") || "").split(",");
  const services = new Set(fromPage.map(String).map(x => x.trim()).filter(x => allowed.has(x)));

  async function transformPublisherHtml(response, request) {
    if (!response || !request || request.method !== "GET" || request.mode !== "navigate") return response;
    if (response.type === "opaque" || response.type === "opaqueredirect" || response.status === 0) return response;
    let finalUrl;
    try { finalUrl = new URL(response.url || request.url); } catch (_) { return response; }
    if (finalUrl.origin !== self.location.origin) return response;
    const contentType = response.headers.get("content-type") || "";
    if (!/\btext\/html\b/i.test(contentType)) return response;

    const html = await response.clone().text();
    const tags = [];
    if (services.has("governor") && !html.includes("data-was-resource-governor")) {
      tags.push('<script data-was-resource-governor src="/was-resource-governor.js"></script>');
    }
    if (services.has("firewall") && !html.includes("data-was-behavior-firewall")) {
      tags.push('<script data-was-behavior-firewall src="/was-behavior-firewall.js"></script>');
    }
    if (!tags.length) return response;

    const injection = tags.join("");
    let updated = html;
    if (/<head\b[^>]*>/i.test(updated)) updated = updated.replace(/<head\b[^>]*>/i, match => match + injection);
    else if (/<body\b[^>]*>/i.test(updated)) updated = updated.replace(/<body\b[^>]*>/i, match => match + injection);
    else updated = injection + updated;

    const headers = new Headers(response.headers);
    ["content-length","content-encoding","content-md5","etag","last-modified","accept-ranges","content-range"].forEach(name => headers.delete(name));
    headers.set("x-was-publisher-runtime", Array.from(services).join(","));
    return new Response(updated, { status: response.status, statusText: response.statusText, headers });
  }

  // Backward-compatible name for existing nested service-worker adapters.
  self.WASPublisherTransform = transformPublisherHtml;
  self.WASResourceGovernorTransform = transformPublisherHtml;
  if (self.WAS_RG_LIBRARY_ONLY === true) return;

  self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
  self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));
  self.addEventListener("fetch", event => {
    const request = event.request;
    if (request.method !== "GET" || request.mode !== "navigate" || services.size === 0) return;
    let requestUrl;
    try { requestUrl = new URL(request.url); } catch (_) { return; }
    if (requestUrl.origin !== self.location.origin) return;
    event.respondWith((async () => {
      const response = await fetch(request);
      try { return await transformPublisherHtml(response, request); }
      catch (error) {
        console.error("[Web-Annoyance Suite] Could not apply publisher runtime:", error);
        return response;
      }
    })());
  });
})();
