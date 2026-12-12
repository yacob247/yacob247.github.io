const HOST_RE =
  /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+([a-z]{2,63}|xn--[a-z0-9-]{1,59})$/;

// Not a full Public Suffix List; a short list of common shared suffixes.
const SHARED_SUFFIXES = new Set([
  "co.uk", "org.uk", "ac.uk", "gov.uk", "com.au", "net.au", "org.au", "edu.au", "gov.au",
  "co.nz", "co.jp", "co.in", "co.za", "com.br", "com.cn", "github.io", "pages.dev",
  "workers.dev", "netlify.app", "vercel.app", "herokuapp.com", "blogspot.com",
  "wordpress.com", "web.app", "firebaseapp.com", "azurewebsites.net", "appspot.com",
]);

export function normaliseHostname(input) {
  if (typeof input !== "string") return null;
  let host = input.trim().toLowerCase();
  if (!host) return null;
  if (host.includes("://")) {
    try {
      host = new URL(host).hostname;
    } catch {
      return null;
    }
  }
  host = host.replace(/\.$/, "");
  if (!HOST_RE.test(host)) return null;
  if (/\.(local|localhost|internal|lan|home|test|invalid|example|onion)$/.test(host)) return null;
  return host;
}

function list(value) {
  return String(value || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export function isControlHost(hostname, env) {
  const h = String(hostname).toLowerCase();
  return h.endsWith(".workers.dev") || list(env && env.CONTROL_HOSTNAMES).includes(h);
}

export function isReservedHostname(hostname, env) {
  if (isControlHost(hostname, env)) return true;
  return list(env && env.RESERVED_DOMAINS).some((d) => hostname === d || hostname.endsWith(`.${d}`));
}

function isSharedSuffix(domain) {
  return domain.split(".").length < 2 || SHARED_SUFFIXES.has(domain);
}

export function normaliseOrigin(input) {
  if (typeof input !== "string" || !input.trim()) return null;
  let u;
  try {
    u = new URL(input.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password || (u.port && u.port !== "443")) return null;
  if (u.pathname !== "/" || u.search || u.hash) return null;
  const hostname = normaliseHostname(u.hostname);
  if (!hostname) return null;
  return { origin: `https://${hostname}`, hostname };
}

export function originAllowedForSite(siteHost, originHost, env) {
  if (originHost === siteHost || isReservedHostname(originHost, env)) return false;
  const labels = siteHost.split(".");
  const bases = [siteHost];
  if (labels.length >= 3) bases.push(labels.slice(1).join("."));
  return bases
    .filter((b) => !isSharedSuffix(b))
    .some((b) => originHost === b || originHost.endsWith(`.${b}`));
}
