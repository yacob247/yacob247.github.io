export const VERIFICATION_FILE_PATH = "/.well-known/envizion-verification.txt";
export const VERIFICATION_DNS_LABEL = "_envizion";
const PREFIX = "envizion-site-verification=";
const TIMEOUT_MS = 5000;

export function expectedValue(token) {
  return `${PREFIX}${token}`;
}

export function verificationInstructions(hostname, token) {
  const value = expectedValue(token);
  return {
    fileOption: { url: `https://${hostname}${VERIFICATION_FILE_PATH}`, content: value },
    dnsOption: { type: "TXT", name: `${VERIFICATION_DNS_LABEL}.${hostname}`, value },
  };
}

async function readLimited(response, max) {
  const reader = response.body && response.body.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let out = "";
  let total = 0;
  while (total < max) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    out += decoder.decode(value, { stream: true });
  }
  reader.cancel().catch(() => {});
  return out.slice(0, max);
}

/** Redirects are never followed. Hostnames are validated before they get here. */
export async function verifyOwnership(hostname, token) {
  const expected = expectedValue(token);
  const checks = { wellKnownFile: "not_found", dnsTxt: "not_found" };

  try {
    const res = await fetch(`https://${hostname}${VERIFICATION_FILE_PATH}`, {
      redirect: "manual",
      headers: { "User-Agent": "EnvizionAdsVerifier/1.0" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status === 200) {
      const text = (await readLimited(res, 512)).trim();
      if (text === expected) return { verified: true, method: "well_known_file", checks: { ...checks, wellKnownFile: "match" } };
      checks.wellKnownFile = "content_mismatch";
    } else {
      checks.wellKnownFile = `http_${res.status}`;
    }
  } catch {
    checks.wellKnownFile = "unreachable";
  }

  try {
    const name = `${VERIFICATION_DNS_LABEL}.${hostname}`;
    const res = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=TXT`, {
      headers: { Accept: "application/dns-json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.ok) {
      const data = await res.json();
      const answers = Array.isArray(data.Answer) ? data.Answer : [];
      const found = answers.some(
        (a) => a.type === 16 && typeof a.data === "string" && a.data.replace(/"\s+"/g, "").replace(/^"|"$/g, "") === expected
      );
      if (found) return { verified: true, method: "dns_txt", checks: { ...checks, dnsTxt: "match" } };
      checks.dnsTxt = "no_matching_record";
    } else {
      checks.dnsTxt = `http_${res.status}`;
    }
  } catch {
    checks.dnsTxt = "lookup_failed";
  }
  return { verified: false, checks };
}
