# BAST — Browser Autonomy & Stability Technologies

BAST is one integrated Chromium Manifest V3 extension for safer, more predictable browsing. Its shared content bridge runs on ordinary HTTP(S) pages (after the user grants site access), its service worker coordinates every module, and its popup is the single control centre.

## Repository layout

```
BAST/
├── envizion-ads/                 # Unchanged copy of the existing Envizion Ads project
├── background/service-worker.js  # Shared coordinator and local data store
├── content/                      # One page bridge + isolated content bridge
├── integrations/                 # Optional page-event adapter for Envizion Ads
├── modules/                      # Resource, behaviour, archive, price and attestation logic
├── ui/                           # One dashboard and safe archive viewer
├── docs/                         # Design, privacy, limits and installation
└── tests/                        # Dependency-free module tests
```

The original repository path `/envizion-ads/` is intentionally retained so the existing GitHub Pages URL continues working. The copy at `BAST/envizion-ads/` reuses the exact existing Git blobs; no Envizion Ads file is edited by this project.

## Integrated operating model

1. Install BAST once as an unpacked extension in Chrome or Edge.
2. Grant the requested HTTP/HTTPS site access in the browser's extension-permission screen.
3. BAST injects one content bridge into each permitted page. It reports local performance summaries, watches for repeated History API pushes, and provides user-invoked page actions.
4. The service worker coordinates the modules, stores snapshots and price observations locally, and returns per-origin settings.
5. The popup is the single dashboard. Protections are opt-in per origin; resource monitoring is passive. The extension does not silently rewrite page content, upload browsing data, or run remote services.

## Current implemented capabilities

- **Resource & tab governor (advisory):** observes Long Tasks, approximate Chromium JS heap usage, DOM size and third-party resource origins. It assigns a pressure level and provides a user-triggered tab discard action. Chromium does not expose a general per-origin CPU/GPU/memory quota API to extensions, so BAST does not claim to hard-cap a site's processes or terminate its scripts.
- **Behaviour firewall (best effort):** per-origin opt-in protection against page-level handlers that suppress context menus, copying or text selection, plus scroll-style normalisation and History API pressure alerts. It does not take over Ctrl+F, browser navigation keys, or the browser's own history controls.
- **CDN/privacy diagnostics:** reports third-party resource origins and runtime observations. It does not spoof TLS/JA4, canvas/WebGL fingerprints, user gestures, CAPTCHA outcomes, or anti-abuse signals; it does not evade a site's bot defence or access controls.
- **Local archive:** a user explicitly captures the current page. The capture removes executable scripts, forms, frames, event-handler attributes and external resource references before storing a bounded HTML snapshot locally. Navigation failures are recorded and the dashboard can show matching saved snapshots as a manual recovery route.
- **Price integrity ledger:** the user selects a visible page element and confirms an item label and numeric price. BAST stores dated observations locally and compares later entries; it does not infer personalised pricing or claim a price change is proof of discrimination.
- **Attestation readiness:** documents a consent-based relying-party integration point. A real privacy-preserving human/reputation credential requires a participating website, published protocol, verifier and threat model. BAST does not forge human proofs or make unsupported claims about being a verified human.
- **Envizion Ads adapter:** an optional event bridge allows a website component to request BAST status and receive status events. The existing Envizion Ads source files remain unchanged; a page must explicitly consume the documented event contract to display BAST data.

## Install

See [docs/INSTALLATION.md](docs/INSTALLATION.md). This initial release targets Chrome/Edge desktop with Manifest V3. Browser-internal pages, extension stores, PDF viewers and other browser-restricted pages are outside the extension API's reach.

## Privacy and safety

See [docs/PRIVACY.md](docs/PRIVACY.md) and [docs/TECHNICAL_LIMITS.md](docs/TECHNICAL_LIMITS.md). All archive and price data stays in browser extension storage unless the user manually exports it through browser developer tools or a future explicit export feature. No analytics endpoint or third-party service is configured.

## Verification

Run the module tests from this folder with Node.js:

```bash
node --test tests/core.test.js
```

BAST is an initial working platform, not a claim that browser vendors expose capabilities they do not provide. See the technical limits before relying on a module for critical work.
