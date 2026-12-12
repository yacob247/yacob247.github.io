export const VERIFICATION_META_NAME = "envizion-verification";
const PREFIX = "envizion-site-verification=";
const TIMEOUT_MS = 7000;
const MAX_HTML_BYTES = 256 * 1024;

export function expectedValue(token) {
  return `${PREFIX}${token}`;
}

export function verificationInstructions(hostname, token) {
  const value = expectedValue(token);
  return {
    metaName: VERIFICATION_META_NAME,
    value,
    line: `<meta name="${VERIFICATION_META_NAME}" content="${value}">`,
    page: `https://${hostname}/`,
    location: "Paste this one line inside the <head> section of your homepage index.html, then publish the website.",
  };
}

/** Read a single HTML meta element without evaluating or executing page content. */
export function extractVerificationValue(html) {
  const tags = String(html || "").match(/<meta\\b[^>]*>/gi) || [];
  for (const tag of tags) {
    const name = tag.match(/\\bname\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))/i);
    const content = tag.match(/\\bcontent\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))/i);
    const foundName = name && (name[1] ?? name[2] ?? name[3] ?? "");
    const foundContent = content && (content[1] ?? content[2] ?? content[3] ?? "");
    if (String(foundName).toLowerCase() === VERIFICATION_META_NAME) return String(foundContent);
  }
  return "";
}

async function readLimited(response, maxBytes) {
  const reader = response.body && response.body.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let out = "";
  let total = 0;
  try {
    while (total < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      const remaining = maxBytes - total;
      const chunk = value.subarray(0, remaining);
      total += chunk.byteLength;
      out += decoder.decode(chunk, { stream: total < maxBytes });
      if (chunk.byteLength < value.byteLength) break;
    }
  } finally {
    try { await reader.cancel(); } catch {}
  }
  return out;
}

/**
 * Ownership is proved by an exact, random value in the published homepage HTML.
 * Redirects are not followed: the publisher must add the domain's canonical hostname.
 */
export async function verifyOwnership(hostname, token) {
  const expected = expectedValue(token);
  const checks = { homepageMeta: "not_checked" };
  try {
    const response = await fetch(`https://${hostname}/`, {
      method: "GET",
      redirect: "manual",
      headers: {
        "Accept": "text/html",
        "User-Agent": "EnvizionAdsVerifier/2.0",
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status >= 300 && response.status < 400) {
      checks.homepageMeta = "redirected";
      return { verified: false, checks };
    }
    if (response.status !== 200) {
      checks.homepageMeta = `http_${response.status}`;
      return { verified: false, checks };
    }
    const type = (response.headers.get("Content-Type") || "").toLowerCase();
    if (!type.includes("text/html")) {
      checks.homepageMeta = "not_html";
      return { verified: false, checks };
    }
    const declaredLength = Number(response.headers.get("Content-Length") || 0);
    if (declaredLength > MAX_HTML_BYTES) {
      checks.homepageMeta = "homepage_too_large";
      return { verified: false, checks };
    }
    const html = await readLimited(response, MAX_HTML_BYTES);
    const value = extractVerificationValue(html);
    checks.homepageMeta = value === expected ? "match" : value ? "content_mismatch" : "meta_not_found";
    return { verified: value === expected, method: value === expected ? "homepage_meta" : undefined, checks };
  } catch {
    checks.homepageMeta = "unreachable";
    return { verified: false, checks };
  }
}
