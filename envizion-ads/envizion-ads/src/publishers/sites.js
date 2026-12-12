import { HttpError } from "../util/http.js";
import { randomToken } from "../security/crypto.js";
import { normaliseHostname, normaliseOrigin, originAllowedForSite, isReservedHostname } from "../security/hosts.js";
import { rateLimit } from "../security/ratelimit.js";
import { parseScope } from "./scope.js";
import { validateAdSettings } from "../advertising/providers.js";
import { verifyOwnership, verificationInstructions } from "../verification/verify.js";
import { audit } from "../analytics/audit.js";

export const ACCESS_POLICIES = ["open", "alternative", "restricted"];
const MAX_SITES_PER_PUBLISHER = 50;
const ALLOWED_KEYS = ["url", "hostname", "origin", "scope", "accessPolicy", "notice", "ads", "enabled"];

function configFromRow(row) {
  return {
    origin: row.origin || "",
    scope: { type: row.scope_type, value: row.scope_value },
    accessPolicy: row.access_policy,
    notice: { publisherName: row.publisher_name, policyUrl: row.policy_url, alternativeUrl: row.alt_url },
    ads: { provider: row.ad_provider, scriptUrl: row.ad_script_url },
    enabled: row.enabled === 1,
  };
}

export function siteDto(row) {
  return {
    id: row.id,
    hostname: row.hostname,
    status: row.status,
    ...configFromRow(row),
    verification:
      row.status === "verified"
        ? { verifiedAt: row.verified_at, method: row.verification_method }
        : { token: row.verification_token, ...verificationInstructions(row.hostname, row.verification_token) },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function httpsUrlOrEmpty(value, field) {
  if (value === undefined || value === null || value === "") return "";
  let u;
  try {
    u = new URL(String(value));
  } catch {
    throw new HttpError(400, "invalid_url", `${field} must be an absolute https URL.`);
  }
  if (u.protocol !== "https:" || u.username || u.password || String(value).length > 500) {
    throw new HttpError(400, "invalid_url", `${field} must be an https URL under 500 characters.`);
  }
  return u.href;
}

function mergeConfig(base, patch) {
  const out = { ...base };
  if (patch.origin !== undefined) out.origin = patch.origin;
  if (patch.scope !== undefined) out.scope = patch.scope;
  if (patch.accessPolicy !== undefined) out.accessPolicy = patch.accessPolicy;
  if (patch.enabled !== undefined) out.enabled = patch.enabled;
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
  let origin = "";
  if (cfg.origin) {
    const o = normaliseOrigin(cfg.origin);
    if (!o) throw new HttpError(400, "invalid_origin", "origin must look like https://origin.example.com (no path or port).");
    if (!originAllowedForSite(hostname, o.hostname, env)) {
      throw new HttpError(
        400,
        "origin_not_allowed",
        "origin must be a different hostname on the same domain as the site (for example origin.example.com), never the site's own hostname."
      );
    }
    origin = o.origin;
  }
  if (!ACCESS_POLICIES.includes(cfg.accessPolicy)) {
    throw new HttpError(400, "invalid_access_policy", `accessPolicy must be one of: ${ACCESS_POLICIES.join(", ")}.`);
  }
  const n = cfg.notice || {};
  const publisherName = typeof n.publisherName === "string" ? n.publisherName.trim() : "";
  if (publisherName.length > 120) throw new HttpError(400, "invalid_notice", "notice.publisherName is limited to 120 characters.");
  const notice = {
    publisherName: publisherName || hostname,
    policyUrl: httpsUrlOrEmpty(n.policyUrl, "notice.policyUrl"),
    alternativeUrl: httpsUrlOrEmpty(n.alternativeUrl, "notice.alternativeUrl"),
  };
  if (cfg.accessPolicy === "alternative" && !notice.alternativeUrl) {
    throw new HttpError(400, "alternative_required", "The 'alternative' policy needs notice.alternativeUrl.");
  }
  if (typeof cfg.enabled !== "boolean") throw new HttpError(400, "invalid_enabled", "`enabled` must be true or false.");
  if (cfg.enabled) {
    if (status !== "verified") throw new HttpError(409, "not_verified", "Verify ownership before enabling the integration.");
    if (!origin) throw new HttpError(400, "origin_required", "Set an origin before enabling the integration.");
    if (!notice.policyUrl) throw new HttpError(400, "policy_url_required", "A privacy-policy URL is required before enabling.");
  }
  return {
    origin,
    scope: parseScope(cfg.scope),
    accessPolicy: cfg.accessPolicy,
    notice,
    ads: validateAdSettings(env, cfg.ads),
    enabled: cfg.enabled,
  };
}

function rejectUnknownKeys(body) {
  for (const k of Object.keys(body)) {
    if (!ALLOWED_KEYS.includes(k)) throw new HttpError(400, "unknown_field", `Unknown field: ${k}`);
  }
}

// Every publisher-facing query filters by publisher_id.
export async function getOwnedSite(env, publisherId, siteId) {
  const row = await env.DB.prepare("SELECT * FROM sites WHERE id = ?1 AND publisher_id = ?2").bind(siteId, publisherId).first();
  if (!row) throw new HttpError(404, "site_not_found", "Site not found.");
  return row;
}

export async function listSites(env, publisherId) {
  const { results } = await env.DB.prepare("SELECT * FROM sites WHERE publisher_id = ?1 ORDER BY created_at DESC")
    .bind(publisherId)
    .all();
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
    origin: "",
    scope: { type: "hostname", value: null },
    accessPolicy: "open",
    notice: { publisherName: "", policyUrl: "", alternativeUrl: "" },
    ads: { provider: "none", scriptUrl: "" },
    enabled: false,
  };
  const cfg = validateConfig(env, hostname, "pending", mergeConfig(defaults, body));
  const id = `site_${randomToken(8)}`;
  const now = new Date().toISOString();
  try {
    await env.DB.prepare(
      `INSERT INTO sites (id, publisher_id, hostname, origin, status, enabled, verification_token, scope_type, scope_value,
         access_policy, publisher_name, policy_url, alt_url, ad_provider, ad_script_url, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, 'pending', 0, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?14)`
    )
      .bind(id, publisher.id, hostname, cfg.origin || null, randomToken(24), cfg.scope.type, cfg.scope.value,
        cfg.accessPolicy, cfg.notice.publisherName, cfg.notice.policyUrl, cfg.notice.alternativeUrl,
        cfg.ads.provider, cfg.ads.scriptUrl, now)
      .run();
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
    `UPDATE sites SET origin = ?1, enabled = ?2, scope_type = ?3, scope_value = ?4, access_policy = ?5,
       publisher_name = ?6, policy_url = ?7, alt_url = ?8, ad_provider = ?9, ad_script_url = ?10, updated_at = ?11
     WHERE id = ?12 AND publisher_id = ?13`
  )
    .bind(cfg.origin || null, cfg.enabled ? 1 : 0, cfg.scope.type, cfg.scope.value, cfg.accessPolicy,
      cfg.notice.publisherName, cfg.notice.policyUrl, cfg.notice.alternativeUrl, cfg.ads.provider, cfg.ads.scriptUrl,
      new Date().toISOString(), siteId, publisher.id)
    .run();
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
      message: "Neither method matched yet. File and DNS changes can take a few minutes to appear.",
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
