import { HttpError, json, readJson, cookieString, escapeHtml, parseCookies, clientIp } from "../util/http.js";
import { countMetric } from "../analytics/metrics.js";
import { rateLimit } from "../security/ratelimit.js";

export const CONSENT_COOKIE = "envizion_consent";
const CONSENT_MAX_AGE = 180 * 24 * 3600;

/** A visitor's stored choice for THIS site. Only "granted" ever allows ads. */
export function consentState(request) {
  const raw = parseCookies(request).get(CONSENT_COOKIE);
  const choice = raw === "granted" || raw === "denied" ? raw : "unknown";
  const signal = request.headers.get("Sec-GPC") === "1" || request.headers.get("DNT") === "1";
  return { choice, signal };
}

/** A stored acceptance never overrides a current browser privacy opt-out signal. */
export function adsAllowed(request) {
  const state = consentState(request);
  return state.choice === "granted" && !state.signal;
}

export function assertSameOrigin(request, url) {
  const origin = request.headers.get("Origin");
  if (origin) {
    if (origin !== url.origin) throw new HttpError(403, "bad_origin", "Cross-origin request rejected.");
    return;
  }
  const site = request.headers.get("Sec-Fetch-Site");
  if (site !== "same-origin" && site !== "none") throw new HttpError(403, "bad_origin", "Cross-origin request rejected.");
}

/** Only same-site relative paths (blocks open redirects). */
export function safeReturnPath(value) {
  const v = typeof value === "string" ? value : "";
  if (!v.startsWith("/") || v.startsWith("//") || /[\\\u0000-\u001f]/.test(v) || v.length > 2048) return "/";
  return v;
}

export async function handleConsentPost(request, env, ctx, site, url) {
  assertSameOrigin(request, url);
  await rateLimit(env, `consent:${site.id}:${clientIp(request)}`, 60, 60);
  const isForm = (request.headers.get("Content-Type") || "").toLowerCase().includes("application/x-www-form-urlencoded");
  let choice;
  let returnPath = "/";
  if (isForm) {
    const form = await request.formData();
    choice = String(form.get("choice") || "");
    returnPath = safeReturnPath(String(form.get("return") || "/"));
  } else {
    choice = String((await readJson(request, 1024)).choice || "");
  }
  if (choice !== "granted" && choice !== "denied") {
    throw new HttpError(400, "invalid_choice", "choice must be 'granted' or 'denied'.");
  }
  if (choice === "granted" && consentState(request).signal) {
    throw new HttpError(403, "privacy_signal_active", "Advertising stays off while your browser sends a privacy opt-out signal.");
  }
  countMetric(env, ctx, site.id, choice === "granted" ? "consent_granted" : "consent_denied");
  const cookie = cookieString(CONSENT_COOKIE, choice, { maxAge: CONSENT_MAX_AGE, sameSite: "Lax" });
  if (isForm) {
    return new Response(null, { status: 303, headers: { Location: returnPath, "Set-Cookie": cookie, "Cache-Control": "no-store" } });
  }
  return json({ consent: choice }, 200, { "Set-Cookie": cookie });
}

const BEACON_EVENTS = { ad_script_loaded: "ad_script_loaded", ad_script_failed: "ad_script_failed" };

export async function handleBeacon(request, env, ctx, site, url) {
  assertSameOrigin(request, url);
  await rateLimit(env, `beacon:${site.id}:${clientIp(request)}`, 120, 60);
  const body = await readJson(request, 512);
  const metric = BEACON_EVENTS[body.event];
  if (!metric) throw new HttpError(400, "invalid_event", "Unknown event.");
  if (adsAllowed(request)) countMetric(env, ctx, site.id, metric);
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}

/** Server-enforced gate for the 'alternative' and 'restricted' access policies. */
export function renderGatePage(site, { returnPath, choice, signal }) {
  const name = escapeHtml(site.publisher_name || site.hostname);
  const policy = site.access_policy;
  const intro =
    policy === "alternative"
      ? `${name} is supported by advertising. You can accept advertising to read this content, or use the publisher's alternative.`
      : `${name} is supported by advertising. This content is available only if you accept advertising on this site.`;
  const declined = choice === "denied" ? `<p class="note">You declined advertising. This content stays unavailable unless you accept${policy === "alternative" ? " or use the alternative below" : ""}.</p>` : "";
  const signalNote = signal ? `<p class="note">Your browser is sending a privacy opt-out signal. Envizion will not request optional advertising scripts for this visit.</p>` : "";
  const alt = policy === "alternative" && site.alt_url ? `<p><a href="${escapeHtml(site.alt_url)}">Use the publisher's alternative</a></p>` : "";
  const priv = site.policy_url ? `<p><a href="${escapeHtml(site.policy_url)}" rel="noopener noreferrer">Privacy policy</a></p>` : "";
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>${name}: advertising choice</title>
<style>body{font:16px/1.55 system-ui,sans-serif;max-width:34rem;margin:12vh auto;padding:0 1rem;color:#111}
form{display:flex;gap:.75rem;flex-wrap:wrap;margin:1.25rem 0}button{font:inherit;padding:.6rem 1.2rem;border:1px solid #111;background:#fff;color:#111;border-radius:4px;cursor:pointer}
.note{border-left:3px solid #111;padding-left:.75rem}</style></head><body><main>
<h1>${name}</h1><p>${intro}</p>${declined}${signalNote}
<p>If you accept, ads may be requested from Envizion's approved provider and your choice is stored in a cookie on this site. It is used only for advertising on this site.</p>
<form method="post" action="/__envizion/consent"><input type="hidden" name="return" value="${escapeHtml(returnPath)}">
<button type="submit" name="choice" value="granted">Accept and continue</button>
<button type="submit" name="choice" value="denied">Decline</button></form>${alt}${priv}</main></body></html>`;
  return new Response(html, {
    status: 403,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Envizion-Gate": "1",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
    },
  });
}
