export const MAX_SNAPSHOT_BYTES = 300_000;
export const MAX_SNAPSHOTS = 20;
export function safePageUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    url.username = ""; url.password = ""; url.search = ""; url.hash = "";
    return url.href;
  } catch { return null; }
}
export function validateSnapshot(snapshot) {
  if (!snapshot || typeof snapshot !== "object") return { ok: false, reason: "Invalid snapshot." };
  const url = safePageUrl(snapshot.url);
  if (!url) return { ok: false, reason: "Only HTTP and HTTPS pages can be archived." };
  if (typeof snapshot.html !== "string" || snapshot.html.length < 20) return { ok: false, reason: "Snapshot content is empty." };
  const size = new TextEncoder().encode(snapshot.html).byteLength;
  if (size > MAX_SNAPSHOT_BYTES) return { ok: false, reason: "Snapshot exceeds the local size limit." };
  return { ok: true, url };
}
export function linkMatchesPage(savedUrl, failedUrl) {
  const a = safePageUrl(savedUrl), b = safePageUrl(failedUrl);
  return Boolean(a && b && a === b);
}
