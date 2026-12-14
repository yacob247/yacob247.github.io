# BAST architecture

BAST is deliberately a toolbox, not a browser add-on.

- `bast.py` provides one command line and dispatches to independent tools.
- `bast_core/browser.py` provides a separately launched, interactive Chromium session through Playwright and CDP.
- `tools/resource_governor` measures per-target renderer task time, JS heap estimates and DOM counts. Its actions are CPU throttling and an explicitly opted-in tab close.
- `tools/browser_firewall` injects a configurable early document script into only the BAST-managed browser context. It never modifies a user's ordinary browser profile.
- `tools/cdn_diagnostics` performs transparent HTTP/TLS diagnostics.
- `tools/archive_engine` sanitises HTML, stores content-addressed blobs and checks links in SQLite.
- `tools/portability_auditor` inventories local files, identifies likely DRM containers and packages ordinary accessible files.
- `tools/price_auditor` extracts Schema.org Offer or metadata prices, supports rendered pages and stores dated observations in SQLite.
- `tools/attestation` implements a prototype blind RSA token issuance and redemption flow.

All local state is stored beneath `BAST_HOME` or `~/.bast`. The tools make no telemetry uploads. The archive and price tools perform network requests only when explicitly invoked.
