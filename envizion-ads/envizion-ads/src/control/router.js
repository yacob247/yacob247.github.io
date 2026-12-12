import { HttpError, json, readJson, requireDb, methodNotAllowed } from "../util/http.js";
import { safeEqual } from "../security/crypto.js";
import { register, login, logout, me, requireSession, requireCsrf, checkOrigin } from "../auth/auth.js";
import { listSites, createSite, getOwnedSite, updateSite, deleteSite, verifySite, siteDto } from "../publishers/sites.js";
import { getAnalytics } from "../analytics/metrics.js";
import { audit, listAudit } from "../analytics/audit.js";
import { publicEmbedConfig } from "../embedding/config.js";

const DASHBOARD_HEADERS = {
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Strict-Transport-Security": "max-age=31536000",
};

export async function handleControl(request, env, ctx, requestId) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (path === "/health" || path === "/__envizion/health") return health(env);
  if (path.startsWith("/api/")) return handleApi(request, env, url);
  return serveDashboard(request, env);
}

async function health(env) {
  const assets = Boolean(env.ASSETS && typeof env.ASSETS.fetch === "function");
  let db = false;
  try {
    requireDb(env);
    await env.DB.prepare("SELECT 1").first();
    db = true;
  } catch {
    db = false;
  }
  return json({
    ok: true,
    service: "envizion-ads",
    version: "1.0.0",
    status: assets && db ? "ok" : "degraded",
    time: new Date().toISOString(),
    bindings: { ASSETS: assets, DB: db },
    adminApiEnabled: Boolean(env.ENVIZION_ADMIN_TOKEN),
  });
}

async function serveDashboard(request, env) {
  if (request.method !== "GET" && request.method !== "HEAD") throw methodNotAllowed(["GET", "HEAD"]);
  if (!env.ASSETS || typeof env.ASSETS.fetch !== "function") {
    throw new HttpError(503, "assets_binding_missing", "The ASSETS binding is not configured.");
  }
  const res = await env.ASSETS.fetch(request);
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(DASHBOARD_HEADERS)) headers.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

const SITE_ID = "(site_[0-9a-f]{16})";

async function handleApi(request, env, url) {
  requireDb(env);
  const path = url.pathname;
  const method = request.method;

  // Public read-only embed configuration. This endpoint does not require a publisher session.
  if (path === "/api/embed/config") {
    if (method !== "GET") throw methodNotAllowed(["GET"]);
    return publicEmbedConfig(request, env, url);
  }

  if (path.startsWith("/api/admin/")) return handleAdmin(request, env, url);

  if (path === "/api/auth/register") {
    if (method !== "POST") throw methodNotAllowed(["POST"]);
    return register(request, env, url);
  }
  if (path === "/api/auth/login") {
    if (method !== "POST") throw methodNotAllowed(["POST"]);
    return login(request, env, url);
  }

  const session = await requireSession(request, env);
  if (method !== "GET" && method !== "HEAD") {
    checkOrigin(request, url);
    await requireCsrf(request, session);
  }
  const publisher = session.publisher;

  if (path === "/api/me") {
    if (method !== "GET") throw methodNotAllowed(["GET"]);
    return me(session);
  }
  if (path === "/api/auth/logout") {
    if (method !== "POST") throw methodNotAllowed(["POST"]);
    return logout(env, session);
  }
  if (path === "/api/sites") {
    if (method === "GET") return json({ sites: await listSites(env, publisher.id) });
    if (method === "POST") return json({ site: await createSite(env, publisher, await readJson(request)) }, 201);
    throw methodNotAllowed(["GET", "POST"]);
  }

  const m = path.match(new RegExp(`^/api/sites/${SITE_ID}(?:/(verify|analytics|audit))?$`));
  if (m) {
    const [, siteId, action] = m;
    if (!action) {
      if (method === "GET") return json({ site: siteDto(await getOwnedSite(env, publisher.id, siteId)) });
      if (method === "PATCH") return json({ site: await updateSite(env, publisher, siteId, await readJson(request)) });
      if (method === "DELETE") {
        await deleteSite(env, publisher, siteId);
        return json({ ok: true });
      }
      throw methodNotAllowed(["GET", "PATCH", "DELETE"]);
    }
    if (action === "verify") {
      if (method !== "POST") throw methodNotAllowed(["POST"]);
      return json(await verifySite(env, publisher, siteId));
    }
    if (method !== "GET") throw methodNotAllowed(["GET"]);
    await getOwnedSite(env, publisher.id, siteId);
    if (action === "analytics") {
      const days = Math.min(90, Math.max(1, parseInt(url.searchParams.get("days") || "30", 10) || 30));
      return json(await getAnalytics(env, siteId, days));
    }
    return json({ events: await listAudit(env, siteId) });
  }
  throw new HttpError(404, "not_found", "Unknown API route.");
}

// Internal staff only: read + suspend/unsuspend.
async function handleAdmin(request, env, url) {
  if (!env.ENVIZION_ADMIN_TOKEN) {
    throw new HttpError(501, "admin_disabled", "The admin API is disabled because ENVIZION_ADMIN_TOKEN is not set.");
  }
  const match = (request.headers.get("Authorization") || "").match(/^Bearer\s+(.+)$/i);
  if (!match || !(await safeEqual(match[1], env.ENVIZION_ADMIN_TOKEN))) {
    throw new HttpError(401, "unauthorized", "Missing or invalid credentials.");
  }
  const path = url.pathname;
  if (path === "/api/admin/sites") {
    if (request.method !== "GET") throw methodNotAllowed(["GET"]);
    const { results } = await env.DB.prepare(
      `SELECT s.id, s.hostname, s.status, s.enabled, s.verified_at, p.email AS publisher_email
         FROM sites s JOIN publishers p ON p.id = s.publisher_id ORDER BY s.created_at DESC LIMIT 500`
    ).all();
    return json({ sites: results });
  }
  const m = path.match(new RegExp(`^/api/admin/sites/${SITE_ID}/status$`));
  if (m) {
    if (request.method !== "POST") throw methodNotAllowed(["POST"]);
    checkOrigin(request, url);
    const body = await readJson(request);
    const row = await env.DB.prepare("SELECT id, status FROM sites WHERE id = ?1").bind(m[1]).first();
    if (!row) throw new HttpError(404, "site_not_found", "Site not found.");
    if (body.status !== "suspended" && body.status !== "pending") {
      throw new HttpError(400, "invalid_status", "status must be 'suspended' or 'pending'.");
    }
    // Lifting a suspension never restores "verified": the publisher must verify again.
    await env.DB.prepare("UPDATE sites SET status = ?1, enabled = 0, updated_at = ?2 WHERE id = ?3")
      .bind(body.status, new Date().toISOString(), row.id).run();
    await audit(env, { actorType: "admin", siteId: row.id, action: `admin.status_${body.status}`, detail: { previous: row.status } });
    return json({ ok: true, status: body.status });
  }
  throw new HttpError(404, "not_found", "Unknown admin route.");
}
