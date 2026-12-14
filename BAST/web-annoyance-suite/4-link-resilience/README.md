# 4 · Automatic Archive & Link-Resilience Engine (Cloudflare Worker + D1)
**Deploy (free, no card):**
1. Dashboard → Storage & Databases → **D1** → Create database `link-archive`.
2. Workers & Pages → Create Worker → paste `worker.js` → Deploy.
3. Worker → Settings → **Bindings** → Add → D1 database → variable name **`DB`** → select `link-archive`.
4. Settings → **Variables & Secrets** → add secret **`ACCESS_KEY`** (long random). (Tables are created automatically.)
5. Open the Worker URL, enter the key.

**Use:** *Archive* a URL (server fetch) or use the **bookmarklet** to snapshot the page exactly as you see it (rendered DOM, CSS inlined, small images embedded). Snapshots are SHA-256 content-addressed, deduplicated, versioned (20 per page), flagged if content shrinks >60%, and verified in your browser on every view (✓ / ✗). Served under a sandbox CSP (no scripts).
**Resolver:** `https://YOUR-WORKER/r?u=ORIGINAL_URL` → live if alive (404/410/5xx/timeout = dead) → your snapshot → Wayback. Add `&json=1` for JSON. Set `PUBLIC_READ=1` to let others follow `/r` and `/a` links.
**No lock-in:** `/api/export` returns every version as NDJSON (gzip+base64).
