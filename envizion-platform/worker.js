import { APPLICATION_CATALOGUE, getApplicationBySlug } from "./catalogue.js";
import {
  canManageBusiness,
  cookie,
  createPasswordHash,
  hasPermission,
  isValidEmail,
  isValidPassword,
  normalizeEmail,
  parseCookies,
  randomToken,
  sha256,
  slugify,
  verifyPassword
} from "./security.js";

const SESSION_TTL_SECONDS = 60 * 60 * 12;
let firebaseJwksCache = null;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 8;
const APP_STATUS = ["planned", "in_development", "functional_prototype", "testing", "production_ready", "published", "suspended"];
const DEFAULT_ROLE_PERMISSIONS = {
  business_admin: ["business:read","business:update","members:read","members:manage","apps:read","apps:install","reports:read","billing:read","audit:read","settings:manage"],
  manager: ["business:read","members:read","apps:read","apps:use","reports:read"],
  employee: ["business:read","apps:read","apps:use"],
  accountant: ["business:read","apps:read","apps:use:finance","reports:read","billing:read"],
  viewer: ["business:read","apps:read","reports:read"]
};

function isoNow() {
  return new Date().toISOString();
}

function json(data, status, headers) {
  const outputHeaders = new Headers(headers || {});
  outputHeaders.set("Content-Type", "application/json; charset=utf-8");
  outputHeaders.set("Cache-Control", "no-store");
  outputHeaders.set("X-Content-Type-Options", "nosniff");
  outputHeaders.set("Referrer-Policy", "strict-origin-when-cross-origin");
  return new Response(JSON.stringify(data), { status: status || 200, headers: outputHeaders });
}

function errorResponse(code, message, status, details) {
  return json({ ok: false, error: { code: code, message: message, details: details || undefined } }, status || 400);
}

function addCookies(response, cookieValues) {
  const headers = new Headers(response.headers);
  (cookieValues || []).forEach(function (value) { headers.append("Set-Cookie", value); });
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers: headers });
}

function sessionCookies(sessionToken, csrfToken) {
  return [
    cookie("envizion_session", sessionToken, { httpOnly: true, maxAge: SESSION_TTL_SECONDS, sameSite: "Lax" }),
    cookie("envizion_csrf", csrfToken, { httpOnly: false, maxAge: SESSION_TTL_SECONDS, sameSite: "Lax" })
  ];
}

function clearSessionCookies() {
  return [
    cookie("envizion_session", "", { httpOnly: true, maxAge: 0, sameSite: "Lax" }),
    cookie("envizion_csrf", "", { httpOnly: false, maxAge: 0, sameSite: "Lax" })
  ];
}

function cookieValues(request) {
  return parseCookies(request.headers.get("Cookie") || "");
}

async function cspHash(value) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
  let binary = "";
  for (let index = 0; index < digest.length; index += 1) binary += String.fromCharCode(digest[index]);
  return "'sha256-" + btoa(binary) + "'";
}

async function withSecurityHeaders(response) {
  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  let scriptSources = "'self'";
  let styleSources = "'self'";
  const contentType = headers.get("Content-Type") || "";
  if (contentType.toLowerCase().includes("text/html")) {
    const html = await response.clone().text();
    const scripts = Array.from(html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi));
    const styles = Array.from(html.matchAll(/<style(?:\s[^>]*)?>([\s\S]*?)<\/style>/gi));
    const scriptHashes = await Promise.all(scripts.map(function (match) { return cspHash(match[1]); }));
    const styleHashes = await Promise.all(styles.map(function (match) { return cspHash(match[1]); }));
    scriptSources += scriptHashes.length ? " " + scriptHashes.join(" ") : "";
    styleSources += styleHashes.length ? " " + styleHashes.join(" ") : "";
  }
  headers.set(
    "Content-Security-Policy",
    "default-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; img-src 'self' data:; script-src " +
      scriptSources + " https://www.gstatic.com; style-src " + styleSources + "; connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firebaseinstallations.googleapis.com https://www.googleapis.com; object-src 'none'"
  );
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers: headers });
}
function checkOrigin(request, env) {
  const origin = request.headers.get("Origin");
  if (!origin) return true;
  const allowed = new Set([new URL(request.url).origin]);
  String(env.APP_ORIGINS || "").split(",").map(function (item) { return item.trim(); }).filter(Boolean).forEach(function (item) {
    allowed.add(item);
  });
  return allowed.has(origin);
}

function corsHeaders(request, env) {
  const headers = new Headers();
  const origin = request.headers.get("Origin");
  if (origin && checkOrigin(request, env)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Credentials", "true");
    headers.set("Vary", "Origin");
  }
  headers.set("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS");
  headers.set("Access-Control-Allow-Headers", "Content-Type,X-CSRF-Token");
  headers.set("Access-Control-Max-Age", "600");
  return headers;
}

async function readJson(request, maximumBytes) {
  const limit = maximumBytes || 16000;
  const length = Number(request.headers.get("Content-Length") || 0);
  if (length > limit) throw new Error("REQUEST_TOO_LARGE");
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > limit) throw new Error("REQUEST_TOO_LARGE");
  try {
    const value = JSON.parse(text || "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("INVALID_JSON");
    return value;
  } catch {
    throw new Error("INVALID_JSON");
  }
}

function csrfValid(request) {
  const cookies = cookieValues(request);
  const cookieToken = cookies.envizion_csrf || "";
  const headerToken = request.headers.get("X-CSRF-Token") || "";
  if (!cookieToken || !headerToken || cookieToken.length !== headerToken.length) return false;
  let result = 0;
  for (let i = 0; i < cookieToken.length; i += 1) result |= cookieToken.charCodeAt(i) ^ headerToken.charCodeAt(i);
  return result === 0;
}

async function requireCsrf(request) {
  if (!csrfValid(request)) return errorResponse("CSRF_REJECTED", "The request could not be verified. Refresh the page and try again.", 403);
  return null;
}

async function writeAudit(db, businessId, actorId, eventType, targetType, targetId, metadata) {
  await db.prepare(
    "INSERT INTO audit_events (id,business_id,actor_user_id,event_type,target_type,target_id,metadata_json,created_at) VALUES (?,?,?,?,?,?,?,?)"
  ).bind(
    crypto.randomUUID(),
    businessId || null,
    actorId || null,
    eventType,
    targetType,
    targetId || null,
    JSON.stringify(metadata || {}),
    isoNow()
  ).run();
}

async function issueSession(db, userId, activeBusinessId) {
  const token = randomToken(32);
  const csrf = randomToken(24);
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000).toISOString();
  await db.prepare(
    "INSERT INTO sessions (id,user_id,token_hash,active_business_id,expires_at,created_at,last_seen_at) VALUES (?,?,?,?,?,?,?)"
  ).bind(
    crypto.randomUUID(),
    userId,
    await sha256(token),
    activeBusinessId || null,
    expires,
    now.toISOString(),
    now.toISOString()
  ).run();
  return { token: token, csrf: csrf };
}

async function authenticate(request, env) {
  const token = cookieValues(request).envizion_session;
  if (!token) return null;
  const tokenHash = await sha256(decodeURIComponent(token));
  const session = await env.DB.prepare(
    "SELECT s.id AS session_id,s.user_id,s.token_hash,s.active_business_id,s.expires_at,u.email,u.display_name,u.status AS user_status,u.platform_role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? LIMIT 1"
  ).bind(tokenHash, isoNow()).first();
  if (!session || session.user_status !== "active") return null;

  let membership = null;
  let business = null;
  if (session.active_business_id) {
    membership = await env.DB.prepare(
      "SELECT m.role_key,m.status AS membership_status,b.id AS business_id,b.name AS business_name,b.slug,b.status AS business_status,b.timezone,b.currency FROM business_memberships m JOIN businesses b ON b.id=m.business_id WHERE m.user_id=? AND m.business_id=? AND m.status='active' LIMIT 1"
    ).bind(session.user_id, session.active_business_id).first();
    if (membership && membership.business_status === "active") business = membership;
  }
  if (!business) {
    const first = await env.DB.prepare(
      "SELECT m.role_key,m.status AS membership_status,b.id AS business_id,b.name AS business_name,b.slug,b.status AS business_status,b.timezone,b.currency FROM business_memberships m JOIN businesses b ON b.id=m.business_id WHERE m.user_id=? AND m.status='active' AND b.status='active' ORDER BY m.created_at ASC LIMIT 1"
    ).bind(session.user_id).first();
    if (first) {
      business = first;
      membership = first;
      session.active_business_id = first.business_id;
      await env.DB.prepare("UPDATE sessions SET active_business_id=?,last_seen_at=? WHERE id=?")
        .bind(first.business_id, isoNow(), session.session_id).run();
    }
  }
  return { session: session, user: { id: session.user_id, email: session.email, displayName: session.display_name, platformRole: session.platform_role }, membership: membership, business: business };
}

function authRequired(context) {
  if (context) return null;
  return errorResponse("AUTH_REQUIRED", "Sign in to continue.", 401);
}

function businessRequired(context) {
  if (context && context.business && context.membership) return null;
  return errorResponse("BUSINESS_REQUIRED", "Create or select an active business to continue.", 409);
}

async function hasBusinessPermission(db, context, permission) {
  const role = context.membership.role_key;
  if (role === "owner") return true;
  if (permission === "members:manage") return role === "business_admin";
  const override = await db.prepare(
    "SELECT effect FROM membership_permission_overrides WHERE business_id=? AND user_id=? AND permission_code=? LIMIT 1"
  ).bind(context.business.business_id, context.user.id, permission).first();
  if (override) return override.effect === "allow";
  if (hasPermission(role, permission)) return true;
  const grant = await db.prepare(
    "SELECT permission_code FROM role_permissions WHERE business_id=? AND role_key=? AND permission_code=? LIMIT 1"
  ).bind(context.business.business_id, role, permission).first();
  return !!grant;
}

async function ensurePermissionCode(db, code) {
  const value = String(code || "").trim();
  if (value.length > 140) return false;
  const existing = await db.prepare("SELECT code FROM permissions WHERE code=? LIMIT 1").bind(value).first();
  if (existing) return true;
  const match = /^app:([a-z0-9]+(?:-[a-z0-9]+)*):([a-z0-9][a-z0-9._-]*)$/.exec(value);
  if (!match) return false;
  const app = await db.prepare("SELECT slug FROM applications WHERE slug=? LIMIT 1").bind(match[1]).first();
  if (!app) return false;
  await db.prepare("INSERT OR IGNORE INTO permissions (code,description,scope) VALUES (?,?, 'application')")
    .bind(value, "Application-specific permission: " + value).run();
  return true;
}

async function rateLimitKey(request, email) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  return sha256(normalizeEmail(email) + "|" + ip);
}

async function checkLoginLimit(db, key) {
  const record = await db.prepare("SELECT window_started_at,attempts FROM auth_attempts WHERE identifier_hash=?").bind(key).first();
  if (!record) return false;
  if (Date.now() - Number(record.window_started_at) > LOGIN_WINDOW_MS) return false;
  return Number(record.attempts) >= LOGIN_MAX_ATTEMPTS;
}

async function recordFailedLogin(db, key) {
  const now = Date.now();
  await db.prepare(
    "INSERT INTO auth_attempts (identifier_hash,window_started_at,attempts) VALUES (?,?,1) " +
    "ON CONFLICT(identifier_hash) DO UPDATE SET " +
    "attempts=CASE WHEN ?-window_started_at>? THEN 1 ELSE attempts+1 END," +
    "window_started_at=CASE WHEN ?-window_started_at>? THEN ? ELSE window_started_at END"
  ).bind(key, now, now, LOGIN_WINDOW_MS, now, LOGIN_WINDOW_MS, now).run();
}

async function clearFailedLogin(db, key) {
  await db.prepare("DELETE FROM auth_attempts WHERE identifier_hash=?").bind(key).run();
}

async function ensureCatalogue(db) {
  const count = await db.prepare("SELECT COUNT(*) AS total FROM applications").first();
  if (Number(count && count.total) >= APPLICATION_CATALOGUE.length + 1) return;
  const now = isoNow();
  const statements = APPLICATION_CATALOGUE.map(function (app) {
    const id = "app_" + app.slug;
    return db.prepare(
      "INSERT OR IGNORE INTO applications (id,slug,name,description,category,version,status,frontend_status,backend_status,database_status,ai_status,tests_status,documentation_status,subscription_status,entrypoint,manifest_json,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)"
    ).bind(
      id, app.slug, app.name, app.description, app.category, app.version,
      app.status, app.frontendStatus, app.backendStatus, app.databaseStatus,
      app.aiStatus, app.testsStatus, app.documentationStatus, app.subscription,
      app.entrypoint, JSON.stringify(app.manifest), now, now
    );
  });
  for (let index = 0; index < statements.length; index += 40) {
    await db.batch(statements.slice(index, index + 40));
  }
}

async function createBusiness(db, userId, name) {
  const id = crypto.randomUUID();
  const slug = slugify(name) + "-" + id.slice(0, 6);
  const now = isoNow();
  const statements = [
    db.prepare("INSERT INTO businesses (id,name,slug,status,timezone,currency,created_at,updated_at) VALUES (?,?,?,'active','Australia/Sydney','AUD',?,?)")
      .bind(id, name, slug, now, now),
    db.prepare("INSERT INTO business_memberships (id,business_id,user_id,role_key,status,created_at) VALUES (?,?,?,'owner','active',?)")
      .bind(crypto.randomUUID(), id, userId, now),
    db.prepare("INSERT INTO business_settings (business_id,settings_json,updated_at) VALUES (?,'{}',?)")
      .bind(id, now)
  ];
  const roleNames = {
    owner: ["Owner", "Full control of this business."],
    business_admin: ["Business Administrator", "Manage business settings, members and application installation."],
    manager: ["Manager", "Manage day-to-day authorised business operations."],
    employee: ["Employee", "Use applications granted to the employee."],
    accountant: ["Accountant", "Use authorised finance functions and reports."],
    viewer: ["Read-only User", "View authorised business information."]
  };
  Object.entries(roleNames).forEach(function (entry) {
    statements.push(db.prepare(
      "INSERT INTO business_roles (id,business_id,role_key,name,description,is_system,created_at,updated_at) VALUES (?,?,?,?,?,1,?,?)"
    ).bind(crypto.randomUUID(), id, entry[0], entry[1][0], entry[1][1], now, now));
  });
  Object.entries(DEFAULT_ROLE_PERMISSIONS).forEach(function (entry) {
    entry[1].forEach(function (permission) {
      statements.push(db.prepare(
        "INSERT INTO role_permissions (business_id,role_key,permission_code,created_at) VALUES (?,?,?,?)"
      ).bind(id, entry[0], permission, now));
    });
  });
  await db.batch(statements);
  return { id: id, name: name, slug: slug, role: "owner", timezone: "Australia/Sydney", currency: "AUD" };
}

async function businessList(db, userId) {
  const result = await db.prepare(
    "SELECT b.id,b.name,b.slug,b.status,b.timezone,b.currency,m.role_key AS role FROM businesses b JOIN business_memberships m ON m.business_id=b.id WHERE m.user_id=? AND m.status='active' AND b.status='active' ORDER BY b.created_at ASC"
  ).bind(userId).all();
  return result.results || [];
}

async function getAppsForBusiness(db, businessId) {
  await ensureCatalogue(db);
  const results = await db.prepare(
    "SELECT a.id,a.slug,a.name,a.description,a.category,a.version,a.status,a.frontend_status,a.backend_status,a.database_status,a.ai_status,a.tests_status,a.documentation_status,a.subscription_status,a.entrypoint,i.status AS installation_status,e.status AS entitlement_status " +
    "FROM applications a " +
    "LEFT JOIN business_app_installations i ON i.application_id=a.id AND i.business_id=? " +
    "LEFT JOIN app_entitlements e ON e.application_id=a.id AND e.business_id=? " +
    "WHERE a.slug<>'envizion-workspace' AND a.status<>'suspended' ORDER BY a.category ASC,a.name ASC"
  ).bind(businessId, businessId).all();
  return results.results || [];
}

function publicUser(context) {
  return {
    id: context.user.id,
    email: context.user.email,
    displayName: context.user.displayName,
    platformRole: context.user.platformRole
  };
}

async function handleRegister(request, env) {
  let body;
  try { body = await readJson(request); } catch (error) {
    return errorResponse(error.message, "Please submit a valid registration form.", 400);
  }
  if (String(env.REGISTRATION_ENABLED || "true").toLowerCase() === "false") {
    return errorResponse("REGISTRATION_DISABLED", "New account registration is currently disabled.", 403);
  }
  const name = String(body.name || "").trim();
  const businessName = String(body.businessName || "").trim();
  const email = normalizeEmail(body.email);
  const password = body.password;
  if (name.length < 2 || name.length > 80 || businessName.length < 2 || businessName.length > 100) {
    return errorResponse("VALIDATION_ERROR", "Enter your name and a business name using the allowed lengths.", 422);
  }
  if (!isValidEmail(email)) return errorResponse("INVALID_EMAIL", "Enter a valid email address.", 422);
  if (!isValidPassword(password)) return errorResponse("WEAK_PASSWORD", "Use a password between 12 and 128 characters.", 422);

  const existing = await env.DB.prepare("SELECT id FROM users WHERE email=? COLLATE NOCASE LIMIT 1").bind(email).first();
  if (existing) return errorResponse("EMAIL_IN_USE", "An account with that email already exists.", 409);

  const passwordRecord = await createPasswordHash(password);
  const userId = crypto.randomUUID();
  const now = isoNow();
  try {
    await env.DB.prepare(
      "INSERT INTO users (id,email,display_name,password_salt,password_hash,status,platform_role,created_at,updated_at) VALUES (?,?,?,?,?,'active','user',?,?)"
    ).bind(userId, email, name, passwordRecord.salt, passwordRecord.hash, now, now).run();
  } catch {
    return errorResponse("EMAIL_IN_USE", "An account with that email already exists.", 409);
  }
  const business = await createBusiness(env.DB, userId, businessName);
  const session = await issueSession(env.DB, userId, business.id);
  await writeAudit(env.DB, business.id, userId, "account.registered", "user", userId, {});
  const response = json({ ok: true, user: { id: userId, email: email, displayName: name, platformRole: "user" }, business: business });
  return addCookies(response, sessionCookies(session.token, session.csrf));
}

async function handleLogin(request, env) {
  let body;
  try { body = await readJson(request); } catch (error) {
    return errorResponse(error.message, "Please submit a valid sign-in form.", 400);
  }
  const email = normalizeEmail(body.email);
  const password = typeof body.password === "string" ? body.password : "";
  if (!isValidEmail(email) || !password || password.length > 128) {
    return errorResponse("INVALID_CREDENTIALS", "The email or password is incorrect.", 401);
  }
  const key = await rateLimitKey(request, email);
  if (await checkLoginLimit(env.DB, key)) {
    return errorResponse("LOGIN_RATE_LIMITED", "Too many sign-in attempts. Try again after the temporary limit resets.", 429);
  }
  const user = await env.DB.prepare(
    "SELECT id,email,display_name,password_salt,password_hash,status,platform_role FROM users WHERE email=? COLLATE NOCASE LIMIT 1"
  ).bind(email).first();
  if (!user || user.status !== "active" || !(await verifyPassword(password, user.password_salt, user.password_hash))) {
    await recordFailedLogin(env.DB, key);
    return errorResponse("INVALID_CREDENTIALS", "The email or password is incorrect.", 401);
  }
  await clearFailedLogin(env.DB, key);
  const businesses = await businessList(env.DB, user.id);
  const session = await issueSession(env.DB, user.id, businesses.length ? businesses[0].id : null);
  await env.DB.prepare("UPDATE users SET last_login_at=?,updated_at=? WHERE id=?").bind(isoNow(), isoNow(), user.id).run();
  await writeAudit(env.DB, businesses.length ? businesses[0].id : null, user.id, "account.signed_in", "user", user.id, {});
  const response = json({ ok: true, user: { id: user.id, email: user.email, displayName: user.display_name, platformRole: user.platform_role } });
  return addCookies(response, sessionCookies(session.token, session.csrf));
}

function decodeJwtJson(segment) {
  const base64 = String(segment || "").replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return JSON.parse(new TextDecoder().decode(bytes));
}

function decodeJwtBytes(segment) {
  const base64 = String(segment || "").replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function firebasePublicKeys(forceRefresh) {
  if (!forceRefresh && firebaseJwksCache && firebaseJwksCache.expiresAt > Date.now()) return firebaseJwksCache.keys;
  const response = await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com");
  if (!response.ok) throw new Error("Firebase signing keys could not be retrieved.");
  const data = await response.json();
  if (!Array.isArray(data.keys) || !data.keys.length) throw new Error("Firebase signing keys were invalid.");
  const cacheControl = response.headers.get("Cache-Control") || "";
  const maxAge = Number((cacheControl.match(/max-age=(\d+)/i) || [])[1] || 3600);
  firebaseJwksCache = { keys: data.keys, expiresAt: Date.now() + Math.max(60, Math.min(maxAge, 3600)) * 1000 };
  return firebaseJwksCache.keys;
}

async function verifyFirebaseIdToken(token, env) {
  if (typeof token !== "string" || token.length > 8192) throw new Error("Invalid Firebase token.");
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Malformed Firebase token.");
  const header = decodeJwtJson(parts[0]);
  const claims = decodeJwtJson(parts[1]);
  if (header.alg !== "RS256" || !header.kid) throw new Error("Unsupported Firebase token signature.");
  const projectId = String(env.FIREBASE_PROJECT_ID || "").trim();
  if (!projectId) throw new Error("Firebase project ID is not configured on the Worker.");
  let keys = await firebasePublicKeys(false);
  let jwk = keys.find(key => key.kid === header.kid);
  if (!jwk) {
    keys = await firebasePublicKeys(true);
    jwk = keys.find(key => key.kid === header.kid);
  }
  if (!jwk) throw new Error("Unknown Firebase signing key.");
  const publicKey = await crypto.subtle.importKey(
    "jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]
  );
  const signatureValid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5", publicKey, decodeJwtBytes(parts[2]),
    new TextEncoder().encode(parts[0] + "." + parts[1])
  );
  const now = Math.floor(Date.now() / 1000);
  if (!signatureValid ||
      claims.iss !== "https://securetoken.google.com/" + projectId ||
      claims.aud !== projectId ||
      !Number.isFinite(claims.exp) || claims.exp <= now ||
      !Number.isFinite(claims.iat) || claims.iat > now + 60 ||
      !Number.isFinite(claims.auth_time) || claims.auth_time > now + 60 ||
      typeof claims.sub !== "string" || !claims.sub || claims.sub.length > 128 ||
      !isValidEmail(claims.email)) {
    throw new Error("Firebase token signature or claims are invalid.");
  }
  return claims;
}

async function handleFirebaseSession(request, env) {
  const authorization = request.headers.get("Authorization") || "";
  const match = authorization.match(/^Bearer\\s+(.+)$/i);
  if (!match) return errorResponse("FIREBASE_TOKEN_REQUIRED", "Sign in with Firebase to continue.", 401);
  let body;
  try { body = await readJson(request); }
  catch { return errorResponse("INVALID_JSON", "Please submit valid account details.", 400); }
  let claims;
  try { claims = await verifyFirebaseIdToken(match[1].trim(), env); }
  catch { return errorResponse("FIREBASE_TOKEN_INVALID", "Firebase could not verify this sign-in. Refresh the page and try again.", 401); }
  const email = normalizeEmail(claims.email);
  const userId = claims.sub;
  let user = await env.DB.prepare(
    "SELECT id,email,display_name,status,platform_role FROM users WHERE id=? LIMIT 1"
  ).bind(userId).first();
  if (!user) {
    const emailOwner = await env.DB.prepare(
      "SELECT id FROM users WHERE email=? COLLATE NOCASE LIMIT 1"
    ).bind(email).first();
    if (emailOwner) {
      return errorResponse("ACCOUNT_LINK_REQUIRED", "This email already belongs to an older ENVIZION account. Account linking is required before using Firebase sign-in.", 409);
    }
    if (String(env.REGISTRATION_ENABLED || "true").toLowerCase() === "false") {
      return errorResponse("REGISTRATION_DISABLED", "New ENVIZION accounts are currently disabled.", 403);
    }
    const name = String(body.name || claims.name || email.split("@")[0] || "ENVIZION user").trim().slice(0, 80);
    const businessName = String(body.businessName || (name + "'s workspace")).trim().slice(0, 100);
    if (name.length < 2 || businessName.length < 2) {
      return errorResponse("VALIDATION_ERROR", "Enter a name and business name to create your workspace.", 422);
    }
    const now = isoNow();
    try {
      await env.DB.prepare(
        "INSERT INTO users (id,email,display_name,password_salt,password_hash,status,platform_role,created_at,updated_at) VALUES (?,?,?,'firebase-managed','firebase-managed','active','user',?,?)"
      ).bind(userId, email, name, now, now).run();
    } catch {
      return errorResponse("ACCOUNT_CREATE_FAILED", "The ENVIZION account could not be created. Please try again.", 500);
    }
    user = { id: userId, email: email, display_name: name, status: "active", platform_role: "user" };
    const business = await createBusiness(env.DB, userId, businessName);
    await writeAudit(env.DB, business.id, userId, "account.registered", "user", userId, { provider: "firebase" });
  }
  if (String(user.email || "").toLowerCase() !== email || user.status !== "active") {
    return errorResponse("ACCOUNT_UNAVAILABLE", "This ENVIZION account is unavailable.", 403);
  }
  let businesses = await businessList(env.DB, userId);
  if (!businesses.length) {
    const name = String(body.name || user.display_name || claims.name || email.split("@")[0] || "ENVIZION user").trim().slice(0, 80);
    const businessName = String(body.businessName || (name + "'s workspace")).trim().slice(0, 100);
    await createBusiness(env.DB, userId, businessName);
    businesses = await businessList(env.DB, userId);
  }
  const activeBusinessId = businesses.length ? businesses[0].id : null;
  const session = await issueSession(env.DB, userId, activeBusinessId);
  const now = isoNow();
  await env.DB.prepare("UPDATE users SET last_login_at=?,updated_at=? WHERE id=?").bind(now, now, userId).run();
  await writeAudit(env.DB, activeBusinessId, userId, "account.signed_in", "user", userId, { provider: "firebase" });
  return addCookies(json({
    ok: true,
    user: { id: user.id, email: user.email, displayName: user.display_name, platformRole: user.platform_role }
  }), sessionCookies(session.token, session.csrf));
}
async function handleLogout(request, env, context) {
  const csrfError = await requireCsrf(request);
  if (csrfError) return csrfError;
  await env.DB.prepare("DELETE FROM sessions WHERE id=?").bind(context.session.session_id).run();
  return addCookies(json({ ok: true }), clearSessionCookies());
}

async function handleMe(env, context) {
  const businesses = await businessList(env.DB, context.user.id);
  return json({
    ok: true,
    user: publicUser(context),
    businesses: businesses,
    activeBusiness: context.business ? {
      id: context.business.business_id,
      name: context.business.business_name,
      slug: context.business.slug,
      role: context.membership.role_key,
      timezone: context.business.timezone,
      currency: context.business.currency
    } : null
  });
}

async function handleCreateBusiness(request, env, context) {
  const csrfError = await requireCsrf(request);
  if (csrfError) return csrfError;
  let body;
  try { body = await readJson(request); } catch {
    return errorResponse("INVALID_JSON", "Please submit a valid business name.", 400);
  }
  const name = String(body.name || "").trim();
  if (name.length < 2 || name.length > 100) return errorResponse("INVALID_NAME", "Business name must be between 2 and 100 characters.", 422);
  const count = await env.DB.prepare("SELECT COUNT(*) AS total FROM business_memberships WHERE user_id=? AND status='active'").bind(context.user.id).first();
  if (Number(count.total) >= 25) return errorResponse("BUSINESS_LIMIT", "This account has reached the current business workspace limit.", 409);
  const business = await createBusiness(env.DB, context.user.id, name);
  await env.DB.prepare("UPDATE sessions SET active_business_id=? WHERE id=?").bind(business.id, context.session.session_id).run();
  await writeAudit(env.DB, business.id, context.user.id, "business.created", "business", business.id, {});
  return json({ ok: true, business: business });
}

async function handleSwitchBusiness(request, env, context) {
  const csrfError = await requireCsrf(request);
  if (csrfError) return csrfError;
  let body;
  try { body = await readJson(request); } catch {
    return errorResponse("INVALID_JSON", "Please select a valid business.", 400);
  }
  const businessId = String(body.businessId || "");
  const membership = await env.DB.prepare(
    "SELECT b.id,b.name,b.slug,b.timezone,b.currency,m.role_key FROM business_memberships m JOIN businesses b ON b.id=m.business_id WHERE m.user_id=? AND m.business_id=? AND m.status='active' AND b.status='active' LIMIT 1"
  ).bind(context.user.id, businessId).first();
  if (!membership) return errorResponse("BUSINESS_ACCESS_DENIED", "You do not have access to that business.", 403);
  await env.DB.prepare("UPDATE sessions SET active_business_id=? WHERE id=?").bind(businessId, context.session.session_id).run();
  await writeAudit(env.DB, businessId, context.user.id, "business.context_switched", "business", businessId, {});
  return json({ ok: true, business: membership });
}

async function handleUpdateBusiness(request, env, context) {
async function handleUpdateAccount(request, env, context) {
  const csrfError = await requireCsrf(request);
  if (csrfError) return csrfError;
  let body;
  try { body = await readJson(request, 4000); } catch {
    return errorResponse("INVALID_JSON", "Please submit valid account details.", 400);
  }
  const displayName = String(body.displayName || "").trim().replace(/\s+/g, " ");
  if (displayName.length < 2 || displayName.length > 80) {
    return errorResponse("INVALID_NAME", "Your name must be between 2 and 80 characters.", 422);
  }
  await env.DB.prepare("UPDATE users SET display_name=?,updated_at=? WHERE id=?")
    .bind(displayName, isoNow(), context.user.id).run();
  context.user.displayName = displayName;
  await writeAudit(
    env.DB,
    context.business ? context.business.business_id : null,
    context.user.id,
    "account.profile_updated",
    "user",
    context.user.id,
    {}
  );
  return json({ ok: true, user: publicUser(context) });
}


  if (!(await hasBusinessPermission(env.DB, context, "business:update"))) {
    return errorResponse("PERMISSION_DENIED", "Your business role cannot change these settings.", 403);
  }
  const csrfError = await requireCsrf(request);
  if (csrfError) return csrfError;
  let body;
  try { body = await readJson(request); } catch {
    return errorResponse("INVALID_JSON", "Please submit valid business settings.", 400);
  }
  const name = String(body.name || "").trim();
  const currency = String(body.currency || "").trim().toUpperCase();
  const timezone = String(body.timezone || "").trim();
  if (name.length < 2 || name.length > 100) return errorResponse("INVALID_NAME", "Business name must be between 2 and 100 characters.", 422);
  if (!/^[A-Z]{3}$/.test(currency)) return errorResponse("INVALID_CURRENCY", "Currency must be a three-letter ISO-style code.", 422);
  try { new Intl.DateTimeFormat("en-AU", { timeZone: timezone }); } catch {
    return errorResponse("INVALID_TIMEZONE", "Choose a supported timezone.", 422);
  }
  await env.DB.prepare("UPDATE businesses SET name=?,currency=?,timezone=?,updated_at=? WHERE id=?")
    .bind(name, currency, timezone, isoNow(), context.business.business_id).run();
  await writeAudit(env.DB, context.business.business_id, context.user.id, "business.settings_updated", "business", context.business.business_id, { currency: currency, timezone: timezone });
  return json({ ok: true, business: { id: context.business.business_id, name: name, currency: currency, timezone: timezone } });
}

async function handleApps(env, context) {
  const businessId = context.business ? context.business.business_id : "";
  if (!businessId) return json({ ok: true, applications: [] });
  const applications = await getAppsForBusiness(env.DB, businessId);
  return json({
    ok: true,
    applications: applications.map(function (app) {
      return {
        id: app.id,
        slug: app.slug,
        name: app.name,
        description: app.description,
        category: app.category,
        version: app.version,
        status: app.status,
        frontendStatus: app.frontend_status,
        backendStatus: app.backend_status,
        databaseStatus: app.database_status,
        aiStatus: app.ai_status,
        testsStatus: app.tests_status,
        documentationStatus: app.documentation_status,
        subscriptionStatus: app.subscription_status,
        entrypoint: app.entrypoint,
        installationStatus: app.installation_status || "not_installed",
        entitlementStatus: app.entitlement_status || "not_entitled",
        canInstall: app.status === "published" && (!app.installation_status || app.installation_status === "uninstalled")
      };
    })
  });
}

async function handleInstallApp(request, env, context, slug) {
  if (!(await hasBusinessPermission(env.DB, context, "apps:install"))) {
    return errorResponse("PERMISSION_DENIED", "Only a business owner or administrator can install applications.", 403);
  }
  const csrfError = await requireCsrf(request);
  if (csrfError) return csrfError;
  await ensureCatalogue(env.DB);
  const app = await env.DB.prepare("SELECT id,slug,name,status,entrypoint FROM applications WHERE slug=? LIMIT 1").bind(slug).first();
  if (!app) return errorResponse("APPLICATION_NOT_FOUND", "That application is not registered.", 404);
  if (app.status !== "published" || !app.entrypoint) {
    return errorResponse("APPLICATION_NOT_PUBLISHED", "This application is registered but is not published for installation yet.", 409);
  }
  const existing = await env.DB.prepare("SELECT id,status FROM business_app_installations WHERE business_id=? AND application_id=? LIMIT 1")
    .bind(context.business.business_id, app.id).first();
  if (existing && existing.status !== "uninstalled") return errorResponse("ALREADY_INSTALLED", "This application is already installed.", 409);
  const now = isoNow();
  if (existing) {
    await env.DB.prepare("UPDATE business_app_installations SET status='installed',installed_by=?,installed_at=?,updated_at=? WHERE id=?")
      .bind(context.user.id, now, now, existing.id).run();
  } else {
    await env.DB.prepare("INSERT INTO business_app_installations (id,business_id,application_id,status,installed_by,configuration_json,installed_at,updated_at) VALUES (?,?,?,'installed',?,'{}',?,?)")
      .bind(crypto.randomUUID(), context.business.business_id, app.id, context.user.id, now, now).run();
  }
  await writeAudit(env.DB, context.business.business_id, context.user.id, "application.installed", "application", app.id, { slug: app.slug });
  return json({ ok: true, application: { slug: app.slug, name: app.name, entrypoint: app.entrypoint } });
}

async function handleMembers(env, context) {
  if (!(await hasBusinessPermission(env.DB, context, "members:read"))) {
    return errorResponse("PERMISSION_DENIED", "Your business role cannot view the member directory.", 403);
  }
  const result = await env.DB.prepare(
    "SELECT u.id,u.email,u.display_name,m.role_key,COALESCE(r.name,m.role_key) AS role_name,m.status,m.created_at FROM business_memberships m JOIN users u ON u.id=m.user_id LEFT JOIN business_roles r ON r.business_id=m.business_id AND r.role_key=m.role_key WHERE m.business_id=? ORDER BY m.created_at ASC"
  ).bind(context.business.business_id).all();
  return json({ ok: true, members: result.results || [] });
}



async function handleRoles(env, context) {
  if (!(await hasBusinessPermission(env.DB, context, "members:read"))) {
    return errorResponse("PERMISSION_DENIED", "Your business role cannot view role information.", 403);
  }
  const canManage = await hasBusinessPermission(env.DB, context, "members:manage");
  const roles = await env.DB.prepare(
    "SELECT id,role_key,name,description,is_system,created_at,updated_at FROM business_roles WHERE business_id=? ORDER BY is_system DESC,name ASC"
  ).bind(context.business.business_id).all();
  const output = [];
  for (const role of roles.results || []) {
    const permissions = await env.DB.prepare(
      "SELECT permission_code FROM role_permissions WHERE business_id=? AND role_key=? ORDER BY permission_code"
    ).bind(context.business.business_id, role.role_key).all();
    output.push({ ...role, permissions: (permissions.results || []).map(function (item) { return item.permission_code; }) });
  }
  return json({ ok: true, roles: output, canManage: canManage });
}

async function validateRolePermissions(db, permissions) {
  if (!Array.isArray(permissions) || permissions.length > 100) return null;
  const unique = Array.from(new Set(permissions.map(function (value) { return String(value).trim(); })));
  if (unique.some(function (code) { return !code || code.length > 140 || code === "members:manage"; })) return null;
  for (const code of unique) {
    if (!(await ensurePermissionCode(db, code))) return null;
  }
  return unique;
}

async function handleCreateRole(request, env, context) {
  if (!(await hasBusinessPermission(env.DB, context, "members:manage"))) {
    return errorResponse("PERMISSION_DENIED", "Only authorised business administrators can create roles.", 403);
  }
  const csrfError = await requireCsrf(request);
  if (csrfError) return csrfError;
  let body;
  try { body = await readJson(request); } catch { return errorResponse("INVALID_JSON", "Please submit a valid role.", 400); }
  const name = String(body.name || "").trim();
  const description = String(body.description || "").trim().slice(0, 240);
  if (name.length < 2 || name.length > 70) return errorResponse("INVALID_ROLE_NAME", "Role name must be between 2 and 70 characters.", 422);
  const permissions = await validateRolePermissions(env.DB, body.permissions || []);
  if (!permissions) return errorResponse("INVALID_PERMISSIONS", "One or more permission codes are invalid or not registered for an application.", 422);
  const roleKey = "custom-" + slugify(name);
  const now = isoNow();
  try {
    await env.DB.prepare(
      "INSERT INTO business_roles (id,business_id,role_key,name,description,is_system,created_at,updated_at) VALUES (?,?,?,?,?,0,?,?)"
    ).bind(crypto.randomUUID(), context.business.business_id, roleKey, name, description, now, now).run();
  } catch {
    return errorResponse("ROLE_EXISTS", "A role with that name already exists in this business.", 409);
  }
  if (permissions.length) {
    await env.DB.batch(permissions.map(function (permission) {
      return env.DB.prepare("INSERT INTO role_permissions (business_id,role_key,permission_code,created_at) VALUES (?,?,?,?)")
        .bind(context.business.business_id, roleKey, permission, now);
    }));
  }
  await writeAudit(env.DB, context.business.business_id, context.user.id, "business.role_created", "role", roleKey, { permissions: permissions });
  return json({ ok: true, role: { roleKey: roleKey, name: name, permissions: permissions } }, 201);
}

async function handleUpdateRole(request, env, context, roleKey) {
  if (!(await hasBusinessPermission(env.DB, context, "members:manage"))) {
    return errorResponse("PERMISSION_DENIED", "Only authorised business administrators can update roles.", 403);
  }
  const csrfError = await requireCsrf(request);
  if (csrfError) return csrfError;
  const role = await env.DB.prepare("SELECT id,is_system,name FROM business_roles WHERE business_id=? AND role_key=? LIMIT 1")
    .bind(context.business.business_id, roleKey).first();
  if (!role) return errorResponse("ROLE_NOT_FOUND", "That role does not exist in this business.", 404);
  if (Number(role.is_system) === 1 || roleKey === "owner") return errorResponse("SYSTEM_ROLE_LOCKED", "Built-in roles cannot be replaced. Create a custom role instead.", 409);
  let body;
  try { body = await readJson(request); } catch { return errorResponse("INVALID_JSON", "Please submit a valid role update.", 400); }
  const name = body.name === undefined ? role.name : String(body.name || "").trim();
  if (name.length < 2 || name.length > 70) return errorResponse("INVALID_ROLE_NAME", "Role name must be between 2 and 70 characters.", 422);
  let permissions = null;
  if (body.permissions !== undefined) {
    permissions = await validateRolePermissions(env.DB, body.permissions);
    if (!permissions) return errorResponse("INVALID_PERMISSIONS", "One or more permission codes are invalid or not registered for an application.", 422);
  }
  const now = isoNow();
  const statements = [
    env.DB.prepare("UPDATE business_roles SET name=?,updated_at=? WHERE id=?")
      .bind(name, now, role.id)
  ];
  if (permissions !== null) {
    statements.push(env.DB.prepare("DELETE FROM role_permissions WHERE business_id=? AND role_key=?")
      .bind(context.business.business_id, roleKey));
    permissions.forEach(function (permission) {
      statements.push(env.DB.prepare("INSERT INTO role_permissions (business_id,role_key,permission_code,created_at) VALUES (?,?,?,?)")
        .bind(context.business.business_id, roleKey, permission, now));
    });
  }
  await env.DB.batch(statements);
  await writeAudit(env.DB, context.business.business_id, context.user.id, "business.role_updated", "role", roleKey, { name: name, permissions: permissions });
  return json({ ok: true, role: { roleKey: roleKey, name: name, permissions: permissions } });
}

async function handleDeleteRole(request, env, context, roleKey) {
  if (!(await hasBusinessPermission(env.DB, context, "members:manage"))) {
    return errorResponse("PERMISSION_DENIED", "Only authorised business administrators can delete roles.", 403);
  }
  const csrfError = await requireCsrf(request);
  if (csrfError) return csrfError;
  const role = await env.DB.prepare("SELECT id,is_system FROM business_roles WHERE business_id=? AND role_key=? LIMIT 1")
    .bind(context.business.business_id, roleKey).first();
  if (!role) return errorResponse("ROLE_NOT_FOUND", "That role does not exist in this business.", 404);
  if (Number(role.is_system) === 1) return errorResponse("SYSTEM_ROLE_LOCKED", "Built-in roles cannot be deleted.", 409);
  const assigned = await env.DB.prepare("SELECT COUNT(*) AS total FROM business_memberships WHERE business_id=? AND role_key=?")
    .bind(context.business.business_id, roleKey).first();
  if (Number(assigned.total) > 0) return errorResponse("ROLE_IN_USE", "Reassign all members before deleting this role.", 409);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM role_permissions WHERE business_id=? AND role_key=?").bind(context.business.business_id, roleKey),
    env.DB.prepare("DELETE FROM business_roles WHERE business_id=? AND role_key=?").bind(context.business.business_id, roleKey)
  ]);
  await writeAudit(env.DB, context.business.business_id, context.user.id, "business.role_deleted", "role", roleKey, {});
  return json({ ok: true });
}

async function handleChangeMemberRole(request, env, context, targetUserId) {
  if (!(await hasBusinessPermission(env.DB, context, "members:manage"))) {
    return errorResponse("PERMISSION_DENIED", "Only authorised business administrators can change member roles.", 403);
  }
  const csrfError = await requireCsrf(request);
  if (csrfError) return csrfError;
  let body;
  try { body = await readJson(request); } catch { return errorResponse("INVALID_JSON", "Please submit a valid role assignment.", 400); }
  const roleKey = String(body.roleKey || "");
  const target = await env.DB.prepare("SELECT role_key FROM business_memberships WHERE business_id=? AND user_id=? AND status='active' LIMIT 1")
    .bind(context.business.business_id, targetUserId).first();
  if (!target) return errorResponse("MEMBER_NOT_FOUND", "That user is not an active member of this business.", 404);
  if (target.role_key === "owner" || roleKey === "owner") {
    return errorResponse("OWNER_TRANSFER_REQUIRED", "Business ownership cannot be changed through an ordinary role assignment.", 409);
  }
  if (context.membership.role_key === "business_admin" && roleKey === "business_admin") {
    return errorResponse("ADMIN_ELEVATION_DENIED", "Only the business owner can assign another business administrator.", 403);
  }
  const role = await env.DB.prepare("SELECT role_key FROM business_roles WHERE business_id=? AND role_key=? LIMIT 1")
    .bind(context.business.business_id, roleKey).first();
  if (!role) return errorResponse("ROLE_NOT_FOUND", "Choose a role that exists in this business.", 422);
  await env.DB.prepare("UPDATE business_memberships SET role_key=? WHERE business_id=? AND user_id=?")
    .bind(roleKey, context.business.business_id, targetUserId).run();
  await writeAudit(env.DB, context.business.business_id, context.user.id, "business.member_role_changed", "user", targetUserId, { previousRole: target.role_key, newRole: roleKey });
  return json({ ok: true, userId: targetUserId, roleKey: roleKey });
}

async function handleMemberPermissionOverrides(request, env, context, targetUserId) {
  if (!(await hasBusinessPermission(env.DB, context, "members:manage"))) {
    return errorResponse("PERMISSION_DENIED", "Only authorised business administrators can manage member permissions.", 403);
  }
  const csrfError = await requireCsrf(request);
  if (csrfError) return csrfError;
  let body;
  try { body = await readJson(request); } catch { return errorResponse("INVALID_JSON", "Please submit valid permission overrides.", 400); }
  if (!Array.isArray(body.overrides) || body.overrides.length > 100) {
    return errorResponse("INVALID_OVERRIDES", "Provide an array of up to 100 permission overrides.", 422);
  }
  const target = await env.DB.prepare("SELECT role_key FROM business_memberships WHERE business_id=? AND user_id=? AND status='active' LIMIT 1")
    .bind(context.business.business_id, targetUserId).first();
  if (!target) return errorResponse("MEMBER_NOT_FOUND", "That user is not an active member of this business.", 404);
  if (target.role_key === "owner") return errorResponse("OWNER_OVERRIDE_DENIED", "The business owner cannot be restricted by member-level overrides.", 409);
  const now = isoNow();
  const statements = [];
  for (const override of body.overrides) {
    const permission = String(override.permission || "");
    const effect = String(override.effect || "");
    if (!["allow", "deny"].includes(effect) || permission === "members:manage" || !(await ensurePermissionCode(env.DB, permission))) {
      return errorResponse("INVALID_OVERRIDE", "Each override must use a valid permission code and an allow or deny effect.", 422);
    }
    statements.push(env.DB.prepare(
      "INSERT INTO membership_permission_overrides (business_id,user_id,permission_code,effect,updated_by,updated_at) VALUES (?,?,?,?,?,?) " +
      "ON CONFLICT(business_id,user_id,permission_code) DO UPDATE SET effect=excluded.effect,updated_by=excluded.updated_by,updated_at=excluded.updated_at"
    ).bind(context.business.business_id, targetUserId, permission, effect, context.user.id, now));
  }
  if (statements.length) await env.DB.batch(statements);
  await writeAudit(env.DB, context.business.business_id, context.user.id, "business.member_permissions_updated", "user", targetUserId, { overrides: body.overrides });
  return json({ ok: true, count: statements.length });
}

async function handleNotifications(env, context) {
  const result = await env.DB.prepare(
    "SELECT id,category,title,body,read_at,created_at FROM notifications WHERE business_id=? AND user_id=? ORDER BY created_at DESC LIMIT 50"
  ).bind(context.business.business_id, context.user.id).all();
  return json({ ok: true, notifications: result.results || [] });
}

async function handleMarkNotificationRead(request, env, context, notificationId) {
  const csrfError = await requireCsrf(request);
  if (csrfError) return csrfError;
  await env.DB.prepare(
    "UPDATE notifications SET read_at=COALESCE(read_at,?) WHERE id=? AND business_id=? AND user_id=?"
  ).bind(isoNow(), notificationId, context.business.business_id, context.user.id).run();
  const item = await env.DB.prepare(
    "SELECT id,read_at FROM notifications WHERE id=? AND business_id=? AND user_id=? LIMIT 1"
  ).bind(notificationId, context.business.business_id, context.user.id).first();
  if (!item) return errorResponse("NOTIFICATION_NOT_FOUND", "That notification could not be found.", 404);
  return json({ ok: true, notification: item });
}

async function handleMarkAllNotificationsRead(request, env, context) {
  const csrfError = await requireCsrf(request);
  if (csrfError) return csrfError;
  const result = await env.DB.prepare(
    "UPDATE notifications SET read_at=COALESCE(read_at,?) WHERE business_id=? AND user_id=? AND read_at IS NULL"
  ).bind(isoNow(), context.business.business_id, context.user.id).run();
  return json({ ok: true, updated: Number(result.meta && result.meta.changes || 0) });
}

async function handleAudit(env, context) {
  if (!(await hasBusinessPermission(env.DB, context, "audit:read"))) {
    return errorResponse("PERMISSION_DENIED", "Only a business owner or administrator can inspect the audit history.", 403);
  }
  const result = await env.DB.prepare(
    "SELECT id,event_type,target_type,target_id,metadata_json,created_at FROM audit_events WHERE business_id=? ORDER BY created_at DESC LIMIT 100"
  ).bind(context.business.business_id).all();
  return json({ ok: true, events: result.results || [] });
}

async function handleOverview(env, context) {
  const businessId = context.business.business_id;
  const counts = await env.DB.prepare(
    "SELECT COUNT(*) AS total FROM business_app_installations WHERE business_id=? AND status IN ('installed','active')"
  ).bind(businessId).first();
  const unread = await env.DB.prepare(
    "SELECT COUNT(*) AS total FROM notifications WHERE business_id=? AND user_id=? AND read_at IS NULL"
  ).bind(businessId, context.user.id).first();
  const recent = await env.DB.prepare(
    "SELECT event_type,target_type,created_at FROM audit_events WHERE business_id=? ORDER BY created_at DESC LIMIT 6"
  ).bind(businessId).all();
  return json({
    ok: true,
    summary: {
      installedApplications: Number(counts.total || 0),
      unreadNotifications: Number(unread.total || 0),
      memberRole: context.membership.role_key
    },
    recentActivity: recent.results || []
  });
}

async function handleGlobalSearch(request, env, context) {
  const url = new URL(request.url);
  const query = String(url.searchParams.get("q") || "").trim().slice(0, 80);
  if (query.length < 2) return json({ ok: true, results: [] });
  const pattern = "%" + query.replace(/[%_]/g, "") + "%";
  const [apps, members] = await Promise.all([
    env.DB.prepare("SELECT slug,name,description,category,status FROM applications WHERE name LIKE ? OR description LIKE ? LIMIT 12")
      .bind(pattern, pattern).all(),
    env.DB.prepare("SELECT u.id,u.display_name AS name,u.email,m.role_key AS role FROM business_memberships m JOIN users u ON u.id=m.user_id WHERE m.business_id=? AND m.status='active' AND (u.display_name LIKE ? OR u.email LIKE ?) LIMIT 10")
      .bind(context.business.business_id, pattern, pattern).all()
  ]);
  const results = [];
  (apps.results || []).forEach(function (app) {
    results.push({ type: "application", id: app.slug, title: app.name, description: app.description, status: app.status, category: app.category });
  });
  if (await hasBusinessPermission(env.DB, context, "members:read")) {
    (members.results || []).forEach(function (member) {
      results.push({ type: "business_member", id: member.id, title: member.name, description: member.email, role: member.role });
    });
  }
  return json({ ok: true, results: results });
}

async function handleAdminOverview(env, context) {
  if (context.user.platformRole !== "platform_admin") return errorResponse("PLATFORM_ADMIN_REQUIRED", "Platform administrator access is required.", 403);
  const [users, businesses, apps, installations] = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) AS total FROM users").first(),
    env.DB.prepare("SELECT COUNT(*) AS total FROM businesses").first(),
    env.DB.prepare("SELECT COUNT(*) AS total FROM applications").first(),
    env.DB.prepare("SELECT COUNT(*) AS total FROM business_app_installations WHERE status IN ('installed','active')").first()
  ]);
  return json({ ok: true, totals: { users: Number(users.total), businesses: Number(businesses.total), registeredApplications: Number(apps.total), activeInstallations: Number(installations.total) } });
}

async function handleAdminUpdateApp(request, env, context, slug) {
  if (context.user.platformRole !== "platform_admin") return errorResponse("PLATFORM_ADMIN_REQUIRED", "Platform administrator access is required.", 403);
  const csrfError = await requireCsrf(request);
  if (csrfError) return csrfError;
  let body;
  try { body = await readJson(request); } catch { return errorResponse("INVALID_JSON", "Please submit a valid application update.", 400); }
  const status = String(body.status || "");
  if (!APP_STATUS.includes(status)) return errorResponse("INVALID_STATUS", "The requested application status is not supported.", 422);
  const app = await env.DB.prepare(
    "SELECT id,status,entrypoint,frontend_status,backend_status,database_status,ai_status,tests_status,documentation_status FROM applications WHERE slug=? LIMIT 1"
  ).bind(slug).first();
  if (!app) return errorResponse("APPLICATION_NOT_FOUND", "That application is not registered.", 404);
  if (status === "production_ready" || status === "published") {
    const requiredChecks = {
      frontend: app.frontend_status === "complete",
      backend: app.backend_status === "complete",
      database: app.database_status === "complete",
      tests: app.tests_status === "passed",
      documentation: app.documentation_status === "complete",
      ai: app.ai_status === "complete" || app.ai_status === "not_required"
    };
    const failedChecks = Object.keys(requiredChecks).filter(function (key) { return !requiredChecks[key]; });
    if (failedChecks.length) {
      return errorResponse(
        "PRODUCTION_CHECK_REQUIRED",
        "The application has not passed all required completion checks.",
        409,
        { incomplete: failedChecks }
      );
    }
    if (status === "published" && app.status !== "production_ready") {
      return errorResponse("PRODUCTION_CHECK_REQUIRED", "An application must first be marked production ready before publication.", 409);
    }
  }
  const entrypoint = body.entrypoint === undefined ? app.entrypoint : String(body.entrypoint || "");
  if (status === "published" && (!entrypoint || !entrypoint.startsWith("/"))) {
    return errorResponse("ENTRYPOINT_REQUIRED", "A published application must have a valid internal entry point.", 422);
  }
  await env.DB.prepare("UPDATE applications SET status=?,entrypoint=?,updated_at=? WHERE id=?")
    .bind(status, entrypoint || null, isoNow(), app.id).run();
  await env.DB.prepare(
    "INSERT INTO audit_events (id,business_id,actor_user_id,event_type,target_type,target_id,metadata_json,created_at) VALUES (?,NULL,?,'platform.application_status_changed','application',?,?,?)"
  ).bind(crypto.randomUUID(), context.user.id, app.id, JSON.stringify({ status: status }), isoNow()).run();
  return json({ ok: true, application: { slug: slug, status: status, entrypoint: entrypoint || null } });
}

async function handleAdminUsers(env, context) {
  if (context.user.platformRole !== "platform_admin") return errorResponse("PLATFORM_ADMIN_REQUIRED", "Platform administrator access is required.", 403);
  const result = await env.DB.prepare(
    "SELECT id,email,display_name,status,platform_role,created_at,last_login_at FROM users ORDER BY created_at DESC LIMIT 100"
  ).all();
  return json({ ok: true, users: result.results || [] });
}

async function handleAdminBusinesses(env, context) {
  if (context.user.platformRole !== "platform_admin") return errorResponse("PLATFORM_ADMIN_REQUIRED", "Platform administrator access is required.", 403);
  const result = await env.DB.prepare(
    "SELECT b.id,b.name,b.slug,b.status,b.created_at,COUNT(m.id) AS member_count FROM businesses b LEFT JOIN business_memberships m ON m.business_id=b.id GROUP BY b.id ORDER BY b.created_at DESC LIMIT 100"
  ).all();
  return json({ ok: true, businesses: result.results || [] });
}

async function routeApi(request, env) {
  if (!env.DB) return errorResponse("DATABASE_NOT_CONFIGURED", "The platform database is not configured. Follow the deployment setup in the project README.", 503);
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = request.method.toUpperCase();

  if (method === "GET" && path === "/api/v1/health") {
    try {
      await env.DB.prepare("SELECT 1 AS ok").first();
      return json({ ok: true, service: "envizion-platform", apiVersion: "v1", database: "connected" });
    } catch {
      return errorResponse("DATABASE_UNAVAILABLE", "The database could not be reached.", 503);
    }
  }

  if (method === "POST" && path === "/api/v1/auth/firebase-session") return handleFirebaseSession(request, env);
  if (method === "POST" && (path === "/api/v1/auth/register" || path === "/api/v1/auth/login")) {
    return errorResponse("FIREBASE_AUTH_REQUIRED", "Use Firebase Authentication for ENVIZION sign-up and sign-in.", 410);
  }

  if (method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(request, env) });

  const context = await authenticate(request, env);
  const authError = authRequired(context);
  if (authError) return authError;

  if (method === "POST" && path === "/api/v1/auth/logout") return handleLogout(request, env, context);
  if (method === "GET" && path === "/api/v1/me") return handleMe(env, context);
  if (method === "GET" && path === "/api/v1/businesses") return json({ ok: true, businesses: await businessList(env.DB, context.user.id) });
  if (method === "POST" && path === "/api/v1/businesses") return handleCreateBusiness(request, env, context);
  if (method === "POST" && path === "/api/v1/businesses/switch") return handleSwitchBusiness(request, env, context);
  if (method === "PATCH" && path === "/api/v1/settings/account") return handleUpdateAccount(request, env, context);


  const businessError = businessRequired(context);
  if (businessError && !path.startsWith("/api/v1/admin/")) return businessError;

  if (method === "GET" && path === "/api/v1/overview") return handleOverview(env, context);
  if (method === "GET" && path === "/api/v1/apps") return handleApps(env, context);
  if (method === "POST" && path.indexOf("/api/v1/apps/") === 0 && path.endsWith("/install")) {
    const slug = path.slice("/api/v1/apps/".length, -"/install".length);
    return handleInstallApp(request, env, context, slug);
  }
  if (method === "GET" && path === "/api/v1/members") return handleMembers(env, context);
  if (method === "GET" && path === "/api/v1/roles") return handleRoles(env, context);
  if (method === "POST" && path === "/api/v1/roles") return handleCreateRole(request, env, context);
  if (path.indexOf("/api/v1/roles/") === 0) {
    const roleKey = path.slice("/api/v1/roles/".length);
    if (method === "PATCH") return handleUpdateRole(request, env, context, roleKey);
    if (method === "DELETE") return handleDeleteRole(request, env, context, roleKey);
  }
  if (path.indexOf("/api/v1/members/") === 0) {
    const parts = path.slice("/api/v1/members/".length).split("/");
    const targetUserId = parts[0];
    if (parts[1] === "role" && method === "POST") return handleChangeMemberRole(request, env, context, targetUserId);
    if (parts[1] === "permissions" && method === "PATCH") return handleMemberPermissionOverrides(request, env, context, targetUserId);
  }
  if (method === "GET" && path === "/api/v1/notifications") return handleNotifications(env, context);
  if (method === "POST" && path === "/api/v1/notifications/read-all") return handleMarkAllNotificationsRead(request, env, context);
  if (path.indexOf("/api/v1/notifications/") === 0 && path.endsWith("/read") && method === "PATCH") {
    const notificationId = decodeURIComponent(path.slice("/api/v1/notifications/".length, -"/read".length));
    return handleMarkNotificationRead(request, env, context, notificationId);
  }
  if (method === "GET" && path === "/api/v1/audit") return handleAudit(env, context);
  if (method === "GET" && path === "/api/v1/settings/business") {
    return json({ ok: true, business: { id: context.business.business_id, name: context.business.business_name, slug: context.business.slug, timezone: context.business.timezone, currency: context.business.currency }, role: context.membership.role_key, canEdit: await hasBusinessPermission(env.DB, context, "business:update") });
  }
  if (method === "PATCH" && path === "/api/v1/settings/business") return handleUpdateBusiness(request, env, context);
  if (method === "GET" && path === "/api/v1/search") return handleGlobalSearch(request, env, context);

  if (method === "GET" && path === "/api/v1/admin/overview") return handleAdminOverview(env, context);
  if (method === "GET" && path === "/api/v1/admin/users") return handleAdminUsers(env, context);
  if (method === "GET" && path === "/api/v1/admin/businesses") return handleAdminBusinesses(env, context);
  if (method === "PATCH" && path.indexOf("/api/v1/admin/applications/") === 0) {
    const slug = path.slice("/api/v1/admin/applications/".length);
    return handleAdminUpdateApp(request, env, context, slug);
  }

  return errorResponse("NOT_FOUND", "The requested API endpoint does not exist.", 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      if (!checkOrigin(request, env)) return errorResponse("ORIGIN_REJECTED", "This origin is not authorised to access the platform API.", 403);
      if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders(request, env) });
      try {
        const response = await routeApi(request, env);
        const headers = new Headers(response.headers);
        const cors = corsHeaders(request, env);
        cors.forEach(function (value, key) { headers.set(key, value); });
        return withSecurityHeaders(new Response(response.body, { status: response.status, statusText: response.statusText, headers: headers }));
      } catch (error) {
        const message = error && error.message ? error.message : "Unknown platform error";
        const id = crypto.randomUUID();
        if (env.LOG_ERRORS !== "false") console.error(JSON.stringify({ id: id, route: url.pathname, message: message }));
        return withSecurityHeaders(errorResponse("INTERNAL_ERROR", "The platform could not complete this request. Reference: " + id, 500));
      }
    }

    if (!env.ASSETS) return new Response("ENVIZION platform assets are not configured.", { status: 503 });
    const assetResponse = await env.ASSETS.fetch(request);
    return withSecurityHeaders(assetResponse);
  }
};
