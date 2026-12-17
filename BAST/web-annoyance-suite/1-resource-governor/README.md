# 1 · Resource & Tab-Tax Governor (Cloudflare Worker)
**Deploy (2 min, free):** dash.cloudflare.com → Workers & Pages → Create → *Hello World* Worker → **Edit code** → paste all of `worker.js` → Deploy.
Open your `*.workers.dev` URL, enter a page, or drag the bookmarklet shown there to your bookmarks bar.

**Optional variables** (Settings → Variables): `ACCESS_KEY` (visit once with `?key=…` so strangers can't use your quota) and `CFG`, e.g. `{"suspendAfterSec":20,"throttleFps":24,"maxWebGL":4,"hud":false}`.

**What it enforces (per page, in the page's own runtime):** hidden tabs: timers delayed, then suspended/coalesced after `suspendAfterSec` (exempt if audio/video/call is active) and resumed on focus · long-task budget → throttled mode (timers ×2, rAF capped to `throttleFps`) · unfocused window → `focusLostFps` · Optional WebGL context reclamation when `maxWebGL` is configured (disabled by default, to avoid breaking graphics-heavy pages) · performance indicators shown on the HUD (click it to collapse).
**For your own sites:** `<script>window.__CFG={}</script><script src="https://YOUR-WORKER/inject.js"></script>` as the first scripts in `<head>`.
Files: `governor.js` (the logic), `worker.js` (single-file deploy), `wrangler.toml` (CLI users).



## Publisher visitor runtime installation

Resource Governor is one of the visitor-side services supported by the shared publisher runtime. Select it in the Web-Annoyance Suite portal, download `was-domain-governor-sw.js` and `was-resource-governor.js`, upload both to the website root, and paste the generated publisher registration snippet into the root `index.html`. The publisher installs it once; every visitor to eligible same-origin HTML pages is covered after the service worker activates. Visitors do not need an Envizion account or any setup.

The root runtime can be shared with Behavior Firewall. It does not cover other subdomains, third-party iframe documents, restrictive CSP pages, or pages owned by more-specific service workers. Do not replace an existing unrelated root service worker. See the parent README for nested-worker adapter instructions and testing requirements.

## Adaptive scheduling and cooperative chunking

The runtime now estimates page pressure from rolling long-task duration, event-loop delay and available JavaScript heap information. It uses the estimate to adjust timer delays, animation-frame caps and the time budget given to cooperative tasks. The optional browser companion aggregates recent estimates across supported tabs and assigns higher priority to the foreground tab.

Applications that own a long-running workload can opt into cooperative scheduling:

```js
let index = 0;
const task = window.WASResourceGovernor.scheduleChunked((budget) => {
  while (index < items.length && !budget.shouldYield()) {
    processOneItem(items[index++]);
  }
  return index >= items.length; // true means complete; false means another slice is needed
}, { priority: 2 });
```

A chunk callback should remain small and return promptly. The scheduler cannot interrupt a synchronous callback or automatically divide arbitrary third-party code.

## Browser-wide companion

See `../6-browser-resource-governor/README.md` for the optional Chrome/Edge extension. It requests website access only after the user enables it. The companion shares a coarse pressure estimate across tabs locally; it does not collect page URLs or upload browsing telemetry.

The browser does not expose reliable total-system GPU utilisation to ordinary page scripts. WebGL context limits are only an optional context-count safeguard, not a GPU percentage limit; the default is disabled because forcibly losing contexts can disrupt games, maps and graphics applications.
