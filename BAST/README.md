# BAST — Browser Autonomy & Stability Tools

**BAST** is a collection of independent, runnable desktop and command-line tools for systemic website problems. It is **not a browser extension**.

Every tool is implemented under `tools/`, with shared browser infrastructure under `bast_core/`. The single command-line entry point is `bast.py`. Tools that need to interact with websites use a separate, visible Playwright-managed Chromium session rather than modifying your normal browser profile.

## Tools

| Tool | Folder | What it does |
|---|---|---|
| Resource & Tab-Tax Governor | `tools/resource_governor/` | Samples renderer task time, JS heap and DOM counts; applies a user-set CPU throttle and optional tab-close policy. |
| Browser-Behaviour Firewall | `tools/browser_firewall/` | Protects scroll, copy, context menu and selection; limits History API spam; blocks unapproved popups and custom protocols in the managed browser. |
| CDN & Bot-Defence Diagnostics | `tools/cdn_diagnostics/` | Tests HTTP responses, redirects, edge headers, TLS certificates and common challenge indicators. |
| Archive & Link Resilience | `tools/archive_engine/` | Captures sanitised static HTML, stores SHA-256 content-addressed blobs, verifies links and restores saved copies. |
| Platform Portability Auditor | `tools/portability_auditor/` | Inventories local formats, hashes files and creates export bundles from accessible non-DRM files. |
| Price & Offer Integrity Auditor | `tools/price_auditor/` | Extracts structured prices, captures terms/shipping you supply, keeps history and compares changes. |
| Blind-Signed Attestation Prototype | `tools/attestation/` | Demonstrates one-use RSA blind-signed tokens with audience, nonce, expiry and replay checking. |

## Quick start

For a visual test environment, run `BAST-SETUP.bat` on Windows, then `BAST-MENU.bat`. Choose **1** to start the local demo site, then choose **2** in a second launcher window to open the demo with the firewall and governor enabled. The demo includes a sample product whose price and stock can be changed, history-push and popup tests, ordinary copy/selection tests, and archive test pages.

Install Python 3.11+, dependencies and the managed Chromium runtime:

```powershell
cd BAST
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m playwright install chromium
python bast.py --help
```

Usage and full commands are in [docs/USAGE.md](docs/USAGE.md). The full one-file collection specification is [BAST-SYSTEM-COLLECTION.md](BAST-SYSTEM-COLLECTION.md).

## Repository structure

```
BAST/
├── envizion-ads/                  # Original Envizion Ads project, unchanged
├── bast.py                        # Unified CLI
├── BAST-SETUP.bat                 # Windows dependency installer
├── BAST-MENU.bat                  # Windows tool menu
├── BAST-TEST.bat                  # Windows automated test launcher
├── demo-site/                     # Local browser/price/archive test site
├── bast_core/                     # Shared browser runner and local paths
├── tools/
│   ├── resource_governor/
│   ├── browser_firewall/
│   ├── cdn_diagnostics/
│   ├── archive_engine/
│   ├── portability_auditor/
│   ├── price_auditor/
│   └── attestation/
├── tests/
├── docs/
├── requirements.txt
├── pyproject.toml
└── BAST-SYSTEM-COLLECTION.md
```

The repository's original root-level `envizion-ads/` folder remains in place for the existing published URL. The `BAST/envizion-ads/` folder is an exact copy using the original six Git blobs. No Envizion Ads source is modified.

## Important capability boundaries

- Chromium exposes renderer task-time and JavaScript heap measurements, not reliable hard per-origin GPU or RAM quotas. The governor throttles the managed tab and can optionally close it; it cannot safely terminate arbitrary individual scripts in ordinary Chrome tabs.
- The firewall applies only inside the visible BAST-managed Chromium window. It does not alter your normal Chrome/Edge browsing session.
- CDN diagnostics are transparent diagnostics, not anti-bot evasion.
- Archives are static sanitized snapshots, not complete mirrors of authenticated or DRM-controlled applications.
- Portability export skips potential DRM licence containers; use authorised provider export.
- Price differences are observations, not proof of discrimination.
- Blind-signed tokens hide token details from the issuer but do not prove humanity. The attestation prototype is not independently audited.

## Local data

Set `BAST_HOME` to choose the local data directory. Otherwise BAST uses `~/.bast`. No analytics or telemetry endpoint is configured.

Run tests:

```powershell
python -m unittest discover -s tests -v
```
