export class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const BASE_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cache-Control": "no-store",
};

export function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...BASE_HEADERS, ...extra },
  });
}

export function plain(status, message, extra = {}) {
  return new Response(message + "\n", {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", ...BASE_HEADERS, ...extra },
  });
}

export function errorResponse(err, requestId) {
  const extra = {};
  if (err.allow) extra.Allow = err.allow;
  if (err.retryAfter) extra["Retry-After"] = String(err.retryAfter);
  return json({ error: err.code, message: err.message, requestId }, err.status, extra);
}

export async function readJson(request, maxBytes = 16 * 1024) {
  const type = (request.headers.get("Content-Type") || "").toLowerCase();
  if (!type.includes("application/json")) {
    throw new HttpError(415, "unsupported_media_type", "Send the body as application/json.");
  }
  const declared = Number(request.headers.get("Content-Length") || 0);
  if (declared > maxBytes) throw new HttpError(413, "body_too_large", "Request body is too large.");
  const text = await request.text();
  if (text.length > maxBytes) throw new HttpError(413, "body_too_large", "Request body is too large.");
  try {
    const value = JSON.parse(text);
    if (value && typeof value === "object" && !Array.isArray(value)) return value;
  } catch {
    /* fall through */
  }
  throw new HttpError(400, "invalid_json", "The body must be a valid JSON object.");
}

export function parseCookies(request) {
  const out = new Map();
  for (const part of (request.headers.get("Cookie") || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out.set(part.slice(0, i).trim(), part.slice(i + 1).trim());
  }
  return out;
}

export function cookieString(name, value, { maxAge, httpOnly = false, sameSite = "Lax", path = "/" } = {}) {
  let c = `${name}=${value}; Path=${path}; Secure; SameSite=${sameSite}`;
  if (httpOnly) c += "; HttpOnly";
  if (maxAge !== undefined) c += `; Max-Age=${maxAge}`;
  return c;
}

export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function clientIp(request) {
  return request.headers.get("CF-Connecting-IP") || "unknown";
}

export function requireDb(env) {
  if (!env || !env.DB || typeof env.DB.prepare !== "function") {
    throw new HttpError(503, "database_binding_missing", "The DB (D1) binding is not configured.");
  }
}

export function methodNotAllowed(allowed) {
  const err = new HttpError(405, "method_not_allowed", `Allowed methods: ${allowed.join(", ")}.`);
  err.allow = allowed.join(", ");
  return err;
}
