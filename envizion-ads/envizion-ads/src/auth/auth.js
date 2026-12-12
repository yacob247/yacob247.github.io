import { HttpError, json, readJson, parseCookies, cookieString, clientIp } from "../util/http.js";
import { hashPassword, verifyPassword, randomToken, sha256Hex, safeEqual } from "../security/crypto.js";
import { rateLimit } from "../security/ratelimit.js";
import { audit } from "../analytics/audit.js";

export const SESSION_COOKIE = "__Host-envizion_session";
const SESSION_TTL_SECONDS = 7 * 24 * 3600;
const DUMMY_HASH = `pbkdf2-sha256$100000$${"00".repeat(16)}$${"00".repeat(32)}`;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Browsers send Origin on cross-site POSTs; if present it must be this host. */
export function checkOrigin(request, url) {
  const origin = request.headers.get("Origin");
  if (origin && origin !== url.origin) throw new HttpError(403, "bad_origin", "Cross-origin request rejected.");
}

async function createSession(env, publisherId) {
  const token = randomToken(32);
  const csrf = randomToken(24);
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare(
    "INSERT INTO sessions (token_hash, publisher_id, csrf_token, created_at, expires_at) VALUES (?1, ?2, ?3, ?4, ?5)"
  )
    .bind(await sha256Hex(token), publisherId, csrf, new Date().toISOString(), now + SESSION_TTL_SECONDS)
    .run();
  return cookieString(SESSION_COOKIE, token, { maxAge: SESSION_TTL_SECONDS, httpOnly: true, sameSite: "Lax" });
}

export async function register(request, env, url) {
  if (String(env.REGISTRATION_OPEN).toLowerCase() === "false") {
    throw new HttpError(403, "registration_closed", "Registration is currently closed.");
  }
  checkOrigin(request, url);
  await rateLimit(env, `register:${clientIp(request)}`, 5, 3600);
  const body = await readJson(request);
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!EMAIL_RE.test(email) || email.length > 254) throw new HttpError(400, "invalid_email", "Enter a valid email address.");
  if (password.length < 12 || password.length > 128) {
    throw new HttpError(400, "weak_password", "Password must be 12 to 128 characters.");
  }
  const id = `pub_${randomToken(8)}`;
  try {
    await env.DB.prepare("INSERT INTO publishers (id, email, password_hash, created_at) VALUES (?1, ?2, ?3, ?4)")
      .bind(id, email, await hashPassword(password), new Date().toISOString())
      .run();
  } catch (err) {
    if (/UNIQUE/i.test(String(err && err.message))) {
      throw new HttpError(409, "email_in_use", "An account with that email already exists.");
    }
    throw err;
  }
  await audit(env, { actorType: "publisher", actorId: id, action: "account.register" });
  const cookie = await createSession(env, id);
  return json({ publisher: { id, email } }, 201, { "Set-Cookie": cookie });
}

export async function login(request, env, url) {
  checkOrigin(request, url);
  const body = await readJson(request);
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (email.length > 254 || password.length > 128) {
    throw new HttpError(400, "invalid_credentials", "Incorrect email or password.");
  }
  await rateLimit(env, `login-ip:${clientIp(request)}`, 20, 600);
  await rateLimit(env, `login-email:${email}`, 8, 600);

  const row = await env.DB.prepare("SELECT id, email, password_hash FROM publishers WHERE email = ?1").bind(email).first();
  const ok = await verifyPassword(password, row ? row.password_hash : DUMMY_HASH);
  if (!row || !ok) {
    await audit(env, { actorType: "system", action: "account.login_failed" });
    throw new HttpError(401, "invalid_credentials", "Incorrect email or password.");
  }
  await env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?1").bind(Math.floor(Date.now() / 1000)).run();
  const cookie = await createSession(env, row.id);
  await audit(env, { actorType: "publisher", actorId: row.id, action: "account.login" });
  return json({ publisher: { id: row.id, email: row.email } }, 200, { "Set-Cookie": cookie });
}

export async function requireSession(request, env) {
  const token = parseCookies(request).get(SESSION_COOKIE);
  if (!token) throw new HttpError(401, "unauthenticated", "Sign in required.");
  const row = await env.DB.prepare(
    `SELECT s.token_hash, s.csrf_token, p.id AS publisher_id, p.email
       FROM sessions s JOIN publishers p ON p.id = s.publisher_id
      WHERE s.token_hash = ?1 AND s.expires_at > ?2`
  )
    .bind(await sha256Hex(token), Math.floor(Date.now() / 1000))
    .first();
  if (!row) throw new HttpError(401, "unauthenticated", "Sign in required.");
  return { publisher: { id: row.publisher_id, email: row.email }, csrf: row.csrf_token, tokenHash: row.token_hash };
}

export async function requireCsrf(request, session) {
  const sent = request.headers.get("X-CSRF-Token") || "";
  if (!sent || !(await safeEqual(sent, session.csrf))) {
    throw new HttpError(403, "csrf_failed", "Missing or invalid CSRF token.");
  }
}

export async function logout(env, session) {
  await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?1").bind(session.tokenHash).run();
  await audit(env, { actorType: "publisher", actorId: session.publisher.id, action: "account.logout" });
  return json({ ok: true }, 200, { "Set-Cookie": cookieString(SESSION_COOKIE, "", { maxAge: 0, httpOnly: true }) });
}

export function me(session) {
  return json({ publisher: session.publisher, csrfToken: session.csrf });
}
