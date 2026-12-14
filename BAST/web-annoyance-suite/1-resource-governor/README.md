# 1 · Resource & Tab-Tax Governor (Cloudflare Worker)
**Deploy (2 min, free):** dash.cloudflare.com → Workers & Pages → Create → *Hello World* Worker → **Edit code** → paste all of `worker.js` → Deploy.
Open your `*.workers.dev` URL, enter a page, or drag the bookmarklet shown there to your bookmarks bar.

**Optional variables** (Settings → Variables): `ACCESS_KEY` (visit once with `?key=…` so strangers can't use your quota) and `CFG`, e.g. `{"suspendAfterSec":20,"throttleFps":24,"maxWebGL":4,"hud":false}`.

**What it enforces (per page, in the page's own runtime):** hidden tabs: timers delayed, then suspended/coalesced after `suspendAfterSec` (exempt if audio/video/call is active) and resumed on focus · long-task budget → throttled mode (timers ×2, rAF capped to `throttleFps`) · unfocused window → `focusLostFps` · WebGL contexts beyond `maxWebGL` are reclaimed · heap shown on the HUD (click it to collapse).
**For your own sites:** `<script>window.__CFG={}</script><script src="https://YOUR-WORKER/inject.js"></script>` as the first scripts in `<head>`.
Files: `governor.js` (the logic), `worker.js` (single-file deploy), `wrangler.toml` (CLI users).
