# 2 · Browser-Behavior Firewall (Cloudflare Worker)
**Deploy:** same as folder 1 — paste `worker.js` into a new Worker. Open pages via the Worker URL or the bookmarklet.
Optional variables: `ACCESS_KEY`, and `CFG` to turn categories off for your deployment, e.g. `{"scroll":false,"hud":false}`.

**Blocks:** history trapping (pushState without a user gesture/bursts becomes replaceState) · scrolljacking (passive wheel/touch, neutralised preventDefault, native wheel restored; maps/canvas exempt) · copy/paste/right-click/selection locks (events + inline handlers + CSS) · hijacked shortcuts (Ctrl+F/C/V/A/S/P/U, F12, DevTools keys) · click-hijack popups & scripted `_blank` clicks · custom-protocol app launches (toast offers **Allow once**) · alert/confirm flooding.
Categories: `history, scroll, clipboard, popups, protocols, shortcuts, dialogs, hud`.

## Publisher visitor runtime installation

For websites the publisher controls, Behavior Firewall can be selected alongside Resource Governor in the Web-Annoyance Suite portal. Upload `was-domain-governor-sw.js` and `was-behavior-firewall.js` to the website root, then use the generated publisher registration snippet in the root `index.html`. The same root service worker injects the enabled runtime into eligible same-origin HTML documents for every visitor. Visitors do not need to install a bookmarklet or open the site through the proxy.

The standalone Worker proxy and bookmarklet remain optional tools for visiting external pages; they are not the publisher website integration. Test the Firewall against the publisher's own forms, editors, maps, media controls and popups before enabling it for all visitors.
