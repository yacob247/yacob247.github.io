import { HttpError } from "../util/http.js";
import { randomToken } from "../security/crypto.js";
import { normaliseHostname, isReservedHostname } from "../security/hosts.js";
import { rateLimit } from "../security/ratelimit.js";
import { parseScope } from "./scope.js";
import { validateAdSettings } from "../advertising/providers.js";
import { verifyOwnership, verificationInstructions } from "../verification/verify.js";
import { audit } from "../analytics/audit.js";

export const ACCESS_POLICIES = ["open", "alternative", "restricted"];
const MAX_SITES_PER_PUBLISHER = 50;
const ALLOWED_KEYS = [
  "url", "hostname", "scope", "accessPolicy", "notice", "ads", "enabled",
  "graceVisits", "overlayDelaySeconds", "paymentUrl"
];

function configFromRow(row) {
  return {
    scope: { type: row.scope_type, value: row.scope_value },
    accessPolicy: row.access_policy,
    notice: { publisherName: row.publisher_name, policyUrl: row.policy_url },
    paymentUrl: row.alt_url || "",
    ads: { provider: row.ad_provider, scriptUrl: row.ad_script_url },
    graceVisits: Number.isInteger(row.grace_visits) ? row.grace_visits : 3,
    overlayDelaySeconds: Number.isInteger(row.overlay_delay_seconds) ? row.overlay_delay_seconds : 60,
    enabled: row.enabled === 1,
  };
}

export function siteDto(row) {
  return {
    id: row.id,
    hostname: row.hostname,
    status: row.status,
    ...configFromRow(row),
    verification: row.status === "verified"
      ? { verifiedAt: row.verified_at, method: row.verification_method }
      : { token: row.verification_token, ...verificationInstructions(row.hostname, row.verification_token) },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function httpsUrlOrEmpty(value, field) {
  if (value === undefined || value === null || value === "") return "";
  let u;
  try { u = new URL(String(value)); }
  catch { throw new HttpError(400, "invalid_url", `${field} must be an absolute https URL.`); }
  if (u.protocol !== "https:" || u.username || u.password || String(value).length > 500) {
    throw new HttpError(400, "invalid_url", `${field} must be an https URL under 500 characters.`);
  }
  return u.href;
}

function boundedInteger(value, fallback, min, max, field) {
  if (value === undefined || value === null || value === "") return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new HttpError(400, "invalid_setting", `${field} must be a whole number from ${min} to ${max}.`);
  }
  return n;
}

function mergeConfig(base, patch) {
  const out = { ...base };
  for (const key of ["scope", "accessPolicy", "enabled", "graceVisits", "overlayDelaySeconds", "paymentUrl"]) {
    if (patch[key] !== undefined) out[key] = patch[key];
  }
  if (patch.notice !== undefined) {
    if (!patch.notice || typeof patch.notice !== "object" || Array.isArray(patch.notice)) {
      throw new HttpError(400, "invalid_notice", "`notice` must be an object.");
    }
    out.notice = { ...base.notice, ...patch.notice };
  }
  if (patch.ads !== undefined) {
    if (!patch.ads || typeof patch.ads !== "object" || Array.isArray(patch.ads)) {
      throw new HttpError(400, "invalid_ads", "`ads` must be an object.");
    }
    out.ads = { ...base.ads, ...patch.ads };
  }
  return out;
}

function validateConfig(env, hostname, status, cfg) {
  if (!ACCESS_POLICIES.includes(cfg.accessPolicy)) {
    throw new HttpError(400, "invalid_access_policy", `accessPolicy must be one of: ${ACCESS_POLICIES.join(", ")}.`);
  }
  const n = cfg.notice || {};
  const publisherName = typeof n.publisherName === "string" ? n.publisherName.trim() : "";
  if (publisherName.length > 120) throw new HttpError(400, "invalid_notice", "notice.publisherName is limited to 120 characters.");
  const notice = {
    publisherName: publisherName || hostname,
    policyUrl: httpsUrlOrEmpty(n.policyUrl, "notice.policyUrl"),
  };
  const paymentUrl = httpsUrlOrEmpty(cfg.paymentUrl || n.alternativeUrl || "", "paymentUrl");
  if (typeof cfg.enabled !== "boolean") throw new HttpError(400, "invalid_enabled", "`enabled` must be true or false.");
  if (cfg.enabled && status !== "verified") {
    throw new HttpError(409, "not_verified", "Verify ownership before enabling the integration.");
  }
  return {
    scope: parseScope(cfg.scope),
    accessPolicy: cfg.accessPolicy,
    notice,
    paymentUrl,
    ads: validateAdSettings(env, cfg.ads),
    graceVisits: boundedInteger(cfg.graceVisits, 3, 0, 10, "graceVisits"),
    overlayDelaySeconds: boundedInteger(cfg.overlayDelaySeconds, 60, 0, 600, "overlayDelaySeconds"),
    enabled: cfg.enabled,
  };
}

function rejectUnknownKeys(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new HttpError(400, "invalid_body", "Send a JSON object.");
  }
  for (const k of Object.keys(body)) {
    if (!ALLOWED_KEYS.includes(k)) throw new HttpError(400, "unknown_field", `Unknown field: ${k}`);
  }
}

export async function getOwnedSite(env, publisherId, siteId) {
  const row = await env.DB.prepare("SELECT * FROM sites WHERE id = ?1 AND publisher_id = ?2").bind(siteId, publisherId).first();
  if (!row) throw new HttpError(404, "site_not_found", "Site not found.");
  return row;
}

export async function listSites(env, publisherId) {
  const { results } = await env.DB.prepare("SELECT * FROM sites WHERE publisher_id = ?1 ORDER BY created_at DESC")
    .bind(publisherId).all();
  return results.map(siteDto);
}

export async function createSite(env, publisher, body) {
  rejectUnknownKeys(body);
  const hostname = normaliseHostname(body.url !== undefined ? body.url : body.hostname);
  if (!hostname) throw new HttpError(400, "invalid_url", "Enter a public website URL or hostname (not an IP address or local name).");
  if (isReservedHostname(hostname, env)) throw new HttpError(400, "reserved_hostname", "That hostname belongs to Envizion and cannot be connected.");

  await rateLimit(env, `site-create:${publisher.id}`, 30, 86400);
  const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM sites WHERE publisher_id = ?1").bind(publisher.id).first();
  if (count.n >= MAX_SITES_PER_PUBLISHER) throw new HttpError(409, "site_limit", "Site limit reached.");

  const defaults = {
    scope: { type: "hostname", value: null },
    accessPolicy: "alternative",
    notice: { publisherName: "", policyUrl: "" },
    paymentUrl: "",
    ads: { provider: "none", scriptUrl: "" },
    graceVisits: 3,
    overlayDelaySeconds: 60,
    enabled: false,
  };
  const cfg = validateConfig(env, hostname, "pending", mergeConfig(defaults, body));
  const id = `site_${randomToken(8)}`;
  const now = new Date().toISOString();
  try {
    await env.DB.prepare(
      `INSERT INTO sites (id, publisher_id, hostname, origin, status, enabled, verification_token, scope_type, scope_value,
        access_policy, publisher_name, policy_url, alt_url, ad_provider, ad_script_url, grace_visits, overlay_delay_seconds, created_at, updated_at)
       VALUES (?1, ?2, ?3, NULL, 'pending', 0, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?15)`
    ).bind(
      id, publisher.id, hostname, randomToken(24), cfg.scope.type, cfg.scope.value, cfg.accessPolicy,
      cfg.notice.publisherName, cfg.notice.policyUrl, cfg.paymentUrl, cfg.ads.provider, cfg.ads.scriptUrl,
      cfg.graceVisits, cfg.overlayDelaySeconds, now
    ).run();
  } catch (err) {
    if (/UNIQUE/i.test(String(err && err.message))) throw new HttpError(409, "site_exists", "You have already added that hostname.");
    throw err;
  }
  await audit(env, { actorType: "publisher", actorId: publisher.id, siteId: id, action: "site.create", detail: { hostname } });
  return siteDto(await getOwnedSite(env, publisher.id, id));
}

export async function updateSite(env, publisher, siteId, body) {
  rejectUnknownKeys(body);
  if (body.url !== undefined || body.hostname !== undefined) {
    throw new HttpError(400, "hostname_immutable", "A site's hostname cannot be changed. Add a new site instead.");
  }
  const row = await getOwnedSite(env, publisher.id, siteId);
  if (row.status === "suspended") throw new HttpError(403, "site_suspended", "This site is suspended.");
  const cfg = validateConfig(env, row.hostname, row.status, mergeConfig(configFromRow(row), body));
  await env.DB.prepare(
    `UPDATE sites SET origin = NULL, enabled = ?1, scope_type = ?2, scope_value = ?3, access_policy = ?4,
      publisher_name = ?5, policy_url = ?6, alt_url = ?7, ad_provider = ?8, ad_script_url = ?9,
      grace_visits = ?10, overlay_delay_seconds = ?11, updated_at = ?12
     WHERE id = ?13 AND publisher_id = ?14`
  ).bind(
    cfg.enabled ? 1 : 0, cfg.scope.type, cfg.scope.value, cfg.accessPolicy, cfg.notice.publisherName,
    cfg.notice.policyUrl, cfg.paymentUrl, cfg.ads.provider, cfg.ads.scriptUrl, cfg.graceVisits,
    cfg.overlayDelaySeconds, new Date().toISOString(), siteId, publisher.id
  ).run();
  await audit(env, { actorType: "publisher", actorId: publisher.id, siteId, action: "site.update", detail: { fields: Object.keys(body) } });
  return siteDto(await getOwnedSite(env, publisher.id, siteId));
}

export async function deleteSite(env, publisher, siteId) {
  await getOwnedSite(env, publisher.id, siteId);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM metrics WHERE site_id = ?1").bind(siteId),
    env.DB.prepare("DELETE FROM sites WHERE id = ?1 AND publisher_id = ?2").bind(siteId, publisher.id),
  ]);
  await audit(env, { actorType: "publisher", actorId: publisher.id, siteId, action: "site.delete" });
}

export async function verifySite(env, publisher, siteId) {
  const row = await getOwnedSite(env, publisher.id, siteId);
  if (row.status === "suspended") throw new HttpError(403, "site_suspended", "This site is suspended.");
  await rateLimit(env, `verify:${siteId}`, 10, 3600);
  const result = await verifyOwnership(row.hostname, row.verification_token);
  if (!result.verified) {
    await audit(env, { actorType: "publisher", actorId: publisher.id, siteId, action: "site.verify_failed", detail: result.checks });
    return {
      verified: false,
      message: "Envizion could not find the exact verification meta tag in the published homepage. Check the canonical hostname and try again.",
      checks: result.checks,
      site: siteDto(row),
    };
  }
  const now = new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare(
      "UPDATE sites SET status = 'pending', enabled = 0, updated_at = ?1 WHERE hostname = ?2 AND status = 'verified' AND id != ?3"
    ).bind(now, row.hostname, siteId),
    env.DB.prepare(
      "UPDATE sites SET status = 'verified', verified_at = ?1, verification_method = ?2, updated_at = ?1 WHERE id = ?3 AND publisher_id = ?4"
    ).bind(now, result.method, siteId, publisher.id),
  ]);
  await audit(env, { actorType: "publisher", actorId: publisher.id, siteId, action: "site.verified", detail: { method: result.method } });
  return { verified: true, method: result.method, site: siteDto(await getOwnedSite(env, publisher.id, siteId)) };
}
