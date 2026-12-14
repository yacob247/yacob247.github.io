# 2 · Browser-Behavior Firewall (Cloudflare Worker)
**Deploy:** same as folder 1 — paste `worker.js` into a new Worker. Open pages via the Worker URL or the bookmarklet.
Optional variables: `ACCESS_KEY`, and `CFG` to turn categories off for your deployment, e.g. `{"scroll":false,"hud":false}`.

**Blocks:** history trapping (pushState without a user gesture/bursts becomes replaceState) · scrolljacking (passive wheel/touch, neutralised preventDefault, native wheel restored; maps/canvas exempt) · copy/paste/right-click/selection locks (events + inline handlers + CSS) · hijacked shortcuts (Ctrl+F/C/V/A/S/P/U, F12, DevTools keys) · click-hijack popups & scripted `_blank` clicks · custom-protocol app launches (toast offers **Allow once**) · alert/confirm flooding.
Categories: `history, scroll, clipboard, popups, protocols, shortcuts, dialogs, hud`.
