# 1 · Resource & Tab-Tax Governor (Cloudflare Worker)
**Deploy (2 min, free):** dash.cloudflare.com → Workers & Pages → Create → *Hello World* Worker → **Edit code** → paste all of `worker.js` → Deploy.
Open your `*.workers.dev` URL, enter a page, or drag the bookmarklet shown there to your bookmarks bar.

**Optional variables** (Settings → Variables): `ACCESS_KEY` (visit once with `?key=…` so strangers can't use your quota) and `CFG`, e.g. `{"suspendAfterSec":20,"throttleFps":24,"maxWebGL":4,"hud":false}`.

**What it enforces (per page, in the page's own runtime):** hidden tabs: timers delayed, then suspended/coalesced after `suspendAfterSec` (exempt if audio/video/call is active) and resumed on focus · long-task budget → throttled mode (timers ×2, rAF capped to `throttleFps`) · unfocused window → `focusLostFps` · WebGL contexts beyond `maxWebGL` are reclaimed · heap shown on the HUD (click it to collapse).
**For your own sites:** `<script>window.__CFG={}</script><script src="https://YOUR-WORKER/inject.js"></script>` as the first scripts in `<head>`.
Files: `governor.js` (the logic), `worker.js` (single-file deploy), `wrangler.toml` (CLI users).


## Domain-wide same-origin installation

For a site you control, the root-scoped installer can apply the Governor to all same-origin HTML pages under the domain, including separate files in subfolders. Place `was-domain-governor-sw.js` and `was-resource-governor.js` in the site root, then add the generated registration code to the root `index.html` inside `<head>`. Visit the homepage once to install and activate the `/` service-worker scope.

The service worker only transforms same-origin HTML navigations. It does not control other subdomains or third-party iframe content. Do not replace an existing root-scoped service worker; merge the transform into it. Any nested service worker with a more-specific scope must import the adapter and call `WASResourceGovernorTransform(response, request)` in its existing fetch handler. The original Worker proxy/bookmarklet mode remains available.