const encoder = new TextEncoder();
const PASSWORD_ITERATIONS = 310000;

function toBase64Url(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function randomBytes(length) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

export function randomToken(length) {
  return toBase64Url(randomBytes(length || 32));
}

export async function sha256(value) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return toBase64Url(new Uint8Array(digest));
}

export async function createPasswordHash(password, saltBytes) {
  const salt = saltBytes || randomBytes(16);
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: salt, iterations: PASSWORD_ITERATIONS, hash: "SHA-256" },
    key,
    256
  );
  return { salt: toBase64Url(salt), hash: toBase64Url(new Uint8Array(bits)) };
}

export async function verifyPassword(password, salt, expectedHash) {
  try {
    const result = await createPasswordHash(password, fromBase64Url(salt));
    return constantTimeEqual(result.hash, expectedHash);
  } catch {
    return false;
  }
}

export function constantTimeEqual(left, right) {
  if (typeof left !== "string" || typeof right !== "string") return false;
  let difference = left.length ^ right.length;
  const length = Math.max(left.length, right.length);
  for (let i = 0; i < length; i += 1) {
    difference |= (left.charCodeAt(i % (left.length || 1)) || 0) ^ (right.charCodeAt(i % (right.length || 1)) || 0);
  }
  return difference === 0;
}

export function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

export function isValidEmail(email) {
  const value = normalizeEmail(email);
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function isValidPassword(password) {
  return typeof password === "string" && password.length >= 12 && password.length <= 128;
}

export function slugify(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "business";
}

export function canManageBusiness(role) {
  return role === "owner" || role === "business_admin";
}

export function hasPermission(role, permission) {
  if (role === "owner") return true;
  const grants = {
    business_admin: ["business:read", "business:update", "members:read", "members:manage", "apps:read", "apps:install", "reports:read", "billing:read", "audit:read", "settings:manage"],
    manager: ["business:read", "members:read", "apps:read", "apps:use", "reports:read"],
    employee: ["business:read", "apps:read", "apps:use"],
    accountant: ["business:read", "apps:read", "apps:use:finance", "reports:read", "billing:read"],
    viewer: ["business:read", "apps:read", "reports:read"]
  };
  return (grants[role] || []).includes(permission);
}

export function parseCookies(header) {
  const result = Object.create(null);
  String(header || "").split(";").forEach(function (part) {
    const separator = part.indexOf("=");
    if (separator < 0) return;
    const name = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    if (name) result[name] = value;
  });
  return result;
}

export function cookie(name, value, options) {
  const opts = options || {};
  let output = name + "=" + encodeURIComponent(value);
  output += "; Path=" + (opts.path || "/");
  output += "; SameSite=" + (opts.sameSite || "Lax");
  if (opts.maxAge !== undefined) output += "; Max-Age=" + String(opts.maxAge);
  if (opts.httpOnly) output += "; HttpOnly";
  if (opts.secure !== false) output += "; Secure";
  return output;
}
