import { HttpError, plain, escapeHtml, requireDb } from "../util/http.js";
import { matchesScope } from "../publishers/scope.js";
import { consentState, renderGatePage, handleConsentPost, handleBeacon, safeReturnPath } from "../consent/consent.js";
import { NOTICE_SCRIPT } from "../consent/notice-script.js";
import { countMetric } from "../analytics/metrics.js";

const HOP_BY_HOP = ["connection", "keep-alive", "proxy-authenticate", "proxy-authorization", "te", "trailer", "transfer-encoding", "upgrade"];

async function findTenantSite(env, hostname) {
  return env.DB.prepare(
    `SELECT * FROM sites WHERE hostname = ?1 AND status IN ('verified','suspended')
     ORDER BY (status = 'verified') DESC LIMIT 1`
  )
    .bind(hostname)
    .first();
}

function isDocumentRequest(request) {
  if (request.method !== "GET" && request.method !== "HEAD") return false;
  const dest = request.headers.get("Sec-Fetch-Dest");
  if (dest) return dest === "document";
  return (request.headers.get("Accept") || "").toLowerCase().includes("text/html");
}

export async function handleTenant(request, env, ctx, requestId) {
  requireDb(env);
  const url = new URL(request.url);

  if (request.headers.has("X-Envizion-Hop")) {
    throw new HttpError(508, "loop_detected", "Request loop detected.");
  }

  const site = await findTenantSite(env, url.hostname);
  // No verified authorisation, no traffic.
  if (!site) return plain(404, "This hostname is not connected to Envizion.");
  // A suspended publisher must not continue receiving proxied traffic.
  if (site.status === "suspended") return plain(403, "This website's Envizion integration is suspended.");

  const live = site.status === "verified" && site.enabled === 1;

  if (url.pathname.startsWith("/__envizion/")) {
    if (!live) return plain(404, "Not found.");
    return handleTenantRoute(request, env, ctx, site, url);
  }
  if (!site.origin) return plain(502, "This site has no origin configured.");

  const inScope = live && matchesScope(url, { type: site.scope_type, value: site.scope_value });
  const isDoc = inScope && isDocumentRequest(request);
  const privacySignal = consentState(request).signal;
  const hasAdsProvider = site.ad_provider !== "none";

  // Privacy opt-out signals disable ads and bypass ad-consent content gates.
  // A configured provider is required before an access policy may gate content.
  if (isDoc && hasAdsProvider && site.access_policy !== "open" && !privacySignal) {
    const state = consentState(request);
    if (state.choice !== "granted") {
      countMetric(env, ctx, site.id, "gated_documents");
      return renderGatePage(site, { returnPath: safeReturnPath(url.pathname + url.search), choice: state.choice, signal: state.signal });
    }
  }

  const target = new URL(url.pathname + url.search, site.origin);
  const headers = new Headers(request.headers);
  for (const h of HOP_BY_HOP) headers.delete(h);
  headers.delete("host");
  headers.set("X-Forwarded-Host", url.hostname);
  headers.set("X-Forwarded-Proto", "https");
  headers.set("X-Envizion-Hop", "1");
  if (isDoc) {
    headers.delete("If-None-Match");
    headers.delete("If-Modified-Since");
  }

  let upstream;
  try {
    upstream = await fetch(target.toString(), {
      method: request.method,
      headers,
      body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
      redirect: "manual",
    });
  } catch (err) {
    console.error(JSON.stringify({ requestId, where: "origin_fetch", host: url.hostname, message: err && err.message }));
    if (live) countMetric(env, ctx, site.id, "origin_errors");
    return plain(502, "The origin server could not be reached.");
  }

  const out = new Headers();
  for (const [k, v] of upstream.headers) if (k.toLowerCase() !== "set-cookie") out.append(k, v);
  for (const c of upstream.headers.getSetCookie()) out.append("Set-Cookie", c.replace(/;\s*domain=[^;]*/i, ""));
  const location = out.get("Location");
  if (location) {
    try {
      const l = new URL(location, target);
      if (l.hostname === target.hostname) {
        l.protocol = "https:";
        l.host = url.host;
        out.set("Location", l.toString());
      }
    } catch {
      /* leave as-is */
    }
  }

  const isHtml = (out.get("Content-Type") || "").toLowerCase().includes("text/html");
  if (isDoc && request.method === "GET" && upstream.status === 200 && isHtml) {
    if (hasAdsProvider) {
      if (site.access_policy !== "open") {
        if (!/no-store/i.test(out.get("Cache-Control") || "")) out.set("Cache-Control", "private");
        out.append("Vary", "Cookie");
      }
      out.delete("ETag");
      out.delete("Content-Length");
      out.delete("Content-Encoding");
      out.set("X-Envizion-Ads", "notice-injected");
      countMetric(env, ctx, site.id, "pageviews");
      return new HTMLRewriter()
        .on("body", { element: (el) => el.append(noticeTag(site, privacySignal), { html: true }) })
        .transform(new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: out }));
    }
    countMetric(env, ctx, site.id, "pageviews");
  }

  return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: out });
}

function noticeTag(site, privacySignal) {
  if (site.ad_provider === "none") return "";
  const a = (name, value) => (value !== undefined && value !== null && value !== "" ? ` ${name}="${escapeHtml(value)}"` : "");
  return (
    `<script defer src="/__envizion/notice.js" data-envizion-notice` +
    a("data-publisher", site.publisher_name || site.hostname) +
    a("data-policy-url", site.policy_url) +
    a("data-alt-url", site.access_policy === "alternative" ? site.alt_url : "") +
    a("data-policy", site.access_policy) +
    a("data-ad-provider", site.ad_provider) +
    a("data-ad-src", site.ad_provider === "script" ? site.ad_script_url : "") +
    a("data-privacy-signal", privacySignal ? "true" : "false") +
    `></script>`
  );
}

async function handleTenantRoute(request, env, ctx, site, url) {
  const path = url.pathname;
  const only = (...methods) => {
    if (!methods.includes(request.method)) {
      const err = new HttpError(405, "method_not_allowed", `Allowed methods: ${methods.join(", ")}.`);
      err.allow = methods.join(", ");
      throw err;
    }
  };
  if (path === "/__envizion/notice.js") {
    only("GET", "HEAD");
    return new Response(NOTICE_SCRIPT, {
      headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff" },
    });
  }
  if (path === "/__envizion/consent") {
    only("POST");
    return handleConsentPost(request, env, ctx, site, url);
  }
  if (path === "/__envizion/beacon") {
    only("POST");
    return handleBeacon(request, env, ctx, site, url);
  }
  return plain(404, "Not found.");
}
