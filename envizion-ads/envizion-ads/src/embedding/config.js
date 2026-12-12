import { HttpError, json } from "../util/http.js";
import { normaliseHostname } from "../security/hosts.js";

/**
 * Public, read-only configuration for the browser integration.
 * The Origin header must match the verified hostname; no arbitrary CORS origin is reflected.
 */
export async function publicEmbedConfig(request, env, url) {
  const host = normaliseHostname(url.searchParams.get("host") || "");
  if (!host) throw new HttpError(400, "invalid_host", "A valid website hostname is required.");

  const originHeader = request.headers.get("Origin") || "";
  let origin;
  try { origin = new URL(originHeader); }
  catch { throw new HttpError(403, "origin_required", "The publisher website origin is required."); }

  if (origin.protocol !== "https:" || origin.hostname.toLowerCase() !== host) {
    throw new HttpError(403, "origin_mismatch", "This integration request did not originate from the verified website.");
  }

  const row = await env.DB.prepare(
    "SELECT hostname, status, enabled, scope_type, scope_value, access_policy, publisher_name, policy_url, alt_url, ad_provider, ad_script_url, grace_visits, overlay_delay_seconds FROM sites WHERE hostname = ?1 AND status = 'verified' LIMIT 1"
  ).bind(host).first();

  if (!row || row.enabled !== 1) {
    return json({ enabled: false }, 200, { "Access-Control-Allow-Origin": origin.origin, "Vary": "Origin" });
  }

  const payload = {
    enabled: true,
    hostname: row.hostname,
    publisherName: row.publisher_name || row.hostname,
    scope: { type: row.scope_type, value: row.scope_value },
    accessPolicy: row.access_policy,
    policyUrl: row.policy_url || "",
    paymentUrl: row.alt_url || "",
    graceVisits: Number.isInteger(row.grace_visits) ? row.grace_visits : 3,
    overlayDelaySeconds: Number.isInteger(row.overlay_delay_seconds) ? row.overlay_delay_seconds : 60,
    ads: {
      provider: row.ad_provider,
      scriptUrl: row.ad_script_url,
    },
  };

  return json(payload, 200, {
    "Access-Control-Allow-Origin": origin.origin,
    "Vary": "Origin",
    "Cache-Control": "no-store",
  });
}
