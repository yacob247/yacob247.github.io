# Shared BAST integration API

All modules are part of one extension runtime. Content scripts and the background service worker communicate through the extension message channel. The Envizion adapter is a page-event bridge, not a remote API.

## Extension message contract

| Message | Direction | Purpose |
|---|---|---|
| `BAST_GET_SITE_CONFIG` | content → background | Resolve protection settings for the current origin |
| `BAST_APPLY_SETTINGS` | background → content | Apply the latest per-origin settings |
| `BAST_RUNTIME_METRICS` | content → background | Submit local performance summary |
| `BAST_NAVIGATION_INTENT` | content → background | Remember a clicked HTTP(S) destination for error correlation |
| `BAST_HISTORY_PRESSURE` | content → background | Report frequent History API pushes |
| `BAST_CAPTURE_PAGE` | background → content | Request a user-initiated sanitised page snapshot |
| `BAST_START_PRICE_PICKER` | background → content | Start the user-controlled visible-element picker |
| `BAST_PRICE_CANDIDATE` | content → background | Return text explicitly selected by the user |
| `BAST_GET_DASHBOARD` | popup → background | Read the unified state for the active tab |
| `BAST_TOGGLE_SITE` / `BAST_SET_FIREWALL` | popup → background | Change origin-specific protections |
| `BAST_CAPTURE_ACTIVE` / `BAST_SAVE_PRICE` | popup → background | Save explicit local user observations |
| `BAST_GET_SNAPSHOT` / `BAST_OPEN_SNAPSHOT` | viewer/popup → background | Read and display a static local snapshot |

The background validates sender tabs for page-origin messages, strips URL query strings before persisting references, bounds local records and returns errors rather than silently pretending an action succeeded.

## Page-level events

These events carry non-secret status data only.

- A site component may dispatch `new CustomEvent("envizion:request-bast-status")`.
- The adapter dispatches `envizion:bast-status` with `available`, `origin` and integration metadata.
- BAST runtime summaries are mirrored to `envizion:bast-runtime`.
- History pressure notices are available as `bast:status`.

The current Envizion Ads files are not modified to consume these events. A site component must explicitly add a listener before it can show BAST information.

## Rules for future integrations

1. Never expose cookies, passwords, payment values, authentication tokens or full query strings.
2. Require a user gesture for page capture, price recording, export or destructive tab actions.
3. Keep site-specific settings keyed to exact origins and provide an easy off switch.
4. Never make third-party requests from the content bridge without an explicit, documented feature and permission.
5. Keep browser-internal pages and protected browser surfaces out of scope.
