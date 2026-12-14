# BAST — Browser Autonomy & Stability Technologies
## Complete system collection, problem catalogue and implementation specification

**Acronym:** BAST  
**Full name:** Browser Autonomy & Stability Technologies  
**Project type:** Independent local software tools, not a browser extension.  
**Common interface:** One Python command-line entry point (`bast.py`) with independent programs under `tools/`.  
**Website access:** Visible Playwright-managed Chromium sessions for tools that need to interact with pages. Other tools work directly with explicit URLs or user-selected local files.  
**Local state:** SQLite databases and content-addressed files under `BAST_HOME` or `~/.bast`.

---

# Part I — Deep systemic annoyances beyond simple DOM blockers

## 1. Silent background CPU/GPU and memory drain

Heavy single-page applications, unthrottled WebGL/Canvas loops, bloated telemetry scripts and runaway background tabs can consume resources and increase thermal load even when a tab is not visible. The systemic problem is the lack of meaningful per-origin resource accountability.

## 2. Hijacked browser mechanics: scrolljacking and history pollution

Websites can replace ordinary scrolling with custom motion, repeatedly manipulate History API state, suppress context menus, interfere with copy/cut or disable text selection. The result is reduced control over navigation and ordinary browser functionality.

## 3. Hostile CDN and bot-defence fingerprinting

Edge firewalls and anti-abuse systems can challenge legitimate privacy tools, VPN users and automated accessibility/testing clients. Signals can include TLS characteristics, browser APIs, canvas/WebGL and behavioural telemetry. The intended solution is transparent compatibility diagnosis and legitimate site-owner integration—not fingerprint spoofing or bypass.

## 4. Link rot and ephemeral knowledge

Citations, tutorials, documentation and social posts can disappear because a domain expires, a page is removed or a route changes. Resilience requires user-controlled preservation, integrity checks, link verification and clear identification of a historical snapshot.

## 5. Platform lock-in and walled-garden format traps

Content may be tied to proprietary applications, non-exportable formats or DRM-controlled media. The solution is to identify portability risks, inventory files, package formats the user can lawfully access and point to authorised export methods. The system does not break DRM or access controls.

## 6. Dynamic pricing and inventory theatre

Prices, promotional terms, availability and shipping may vary across visits or sessions. Auditing requires dated observations, comparable product identity, currency, terms and stock data, with explicit evidence rather than assumptions about intent.

---

# Part II — The serious tools

## Tool 1 — True Resource & Tab-Tax Governor
**Directory:** `tools/resource_governor/`

### Objective
Provide visibility and enforceable user-selected limits within a BAST-managed browser session so one page cannot silently consume an unlimited share of the managed browser's resources.

### Implemented features
- Connects to Chromium's DevTools Protocol for each managed page.
- Samples renderer `TaskDuration` and estimates CPU percentage against one renderer core.
- Samples JavaScript heap size and DOM node count.
- Applies configurable thresholds for renderer CPU and JS heap.
- Applies 2.5× renderer CPU throttling when a configured threshold is exceeded.
- Restores normal CPU rate when the measured pressure falls below thresholds.
- Offers an explicit `--auto-close` policy to close a managed tab whose JavaScript heap exceeds the selected limit.
- Prints timestamped runtime samples and the action taken.

### Example
```powershell
python bast.py resource watch https://example.com --cpu-budget 70 --heap-budget-mb 500
```

### Engineering boundary
The browser does not provide a reliable hard per-origin GPU-memory quota or a safe API to kill arbitrary JavaScript in a user's normal browser. The tool therefore throttles the managed renderer and can close its tab by explicit policy. GPU usage, background wakeups and whole-system process memory are not claimed as per-site measurements.

## Tool 2 — Browser-Behaviour Firewall
**Directory:** `tools/browser_firewall/`

### Objective
Give users predictable browser behaviour within a browser session they launch and control through BAST.

### Implemented features
- Ignores page-script cancellation attempts for trusted context-menu, copy, cut and selection events.
- Can normalise native scroll behaviour and ignore page-script cancellation of wheel/touch scroll events.
- Counts calls to `history.pushState` in a rolling 60-second window and stops pushes above the selected threshold.
- Blocks `window.open` requests to origins not explicitly trusted, apart from same-origin popups.
- Blocks unapproved newly opened tabs and windows at the Playwright context boundary.
- Blocks custom-protocol links such as application-specific URI schemes by default.
- Emits local page events for diagnostic visibility.
- Supports origin allowlists for popups and an explicit history-push threshold.

### Example
```powershell
python bast.py firewall browse https://example.com --history-limit 12 --allow-popup-origin https://login.example.com
```

### Engineering boundary
The firewall operates only in the separate BAST-managed Chromium window. It is not an extension and does not reach into the user's normal browser profile. Blocking abusive History API pushes can affect single-page applications; users can close the managed session to return to ordinary site behaviour. Ctrl+F and native browser Back/Forward shortcuts are not intercepted.

## Tool 3 — CDN & Bot-Defence Diagnostics
**Directory:** `tools/cdn_diagnostics/`

### Objective
Explain what an ordinary client receives from a website/CDN and identify likely compatibility failures.

### Implemented features
- Performs a transparent HTTP GET and follows redirects.
- Reports status code, final URL and redirect chain.
- Records common CDN/edge response headers.
- Inspects the TLS certificate subject, issuer, expiry and negotiated protocol.
- Searches returned HTML for common Cloudflare, CAPTCHA and generic access-denied challenge markers.
- Emits a JSON report suitable for later comparison.

### Example
```powershell
python bast.py cdn check https://example.com --output report.json
```

### Engineering boundary
A remote server does not reveal all of its private risk-scoring inputs. This tool does not calculate or spoof JA4, canvas/WebGL fingerprints, browser identity, behavioural signals or CAPTCHA responses. It does not evade a firewall or access control.

## Tool 4 — Automatic Archive & Link-Resilience Engine
**Directory:** `tools/archive_engine/`

### Objective
Preserve user-selected public web pages as verifiable local snapshots and identify links that later decay.

### Implemented features
- Captures an HTML document through HTTP or a rendered Chromium page.
- Removes executable scripts, stylesheets, forms, input controls, frames, embedded objects, external media references and inline event handlers.
- Removes common tracking and sensitive URL parameters from saved links.
- Computes SHA-256 for the sanitised document.
- Stores content-addressed HTML blobs and metadata in local SQLite.
- Records outbound links found in the saved page.
- Checks recorded links using HEAD with a range-GET fallback when HEAD is unsupported.
- Records the last status and check time for each link.
- Finds saved snapshots for a requested URL and opens or exports a static local copy.
- Verifies the blob hash before export.

### Examples
```powershell
python bast.py archive capture https://example.com/article
python bast.py archive capture https://example.com/app --rendered
python bast.py archive verify-links --limit 100
python bast.py archive recover https://example.com/article
python bast.py archive open 1
```

### Engineering boundary
An HTML snapshot is not a complete archive of a dynamic application. External images/media, authenticated state, scripts, API calls, cross-origin frames and DRM-protected streams are not mirrored. Visible personal information can remain in page text; sensitive pages should not be archived.

## Tool 5 — Platform Portability Auditor
**Directory:** `tools/portability_auditor/`

### Objective
Inventory local files, identify formats that may be hard to migrate and produce a portable package of ordinary readable files.

### Implemented features
- Recursively inventories a user-selected directory without following symlinks.
- Records format, MIME type, size and SHA-256.
- Identifies common document/media/archive formats.
- Flags likely DRM or licence containers such as ACSM, LCPL and potentially protected Kindle formats.
- Builds a ZIP bundle containing copyable files with their relative paths preserved.
- Includes a JSON manifest with hashes and explicit reasons for excluded files.
- Never decrypts or modifies the originals.

### Examples
```powershell
python bast.py portability scan "C:\Users\You\Documents" --output inventory.json
python bast.py portability export "C:\Users\You\Documents" --output portable-bundle.zip
```

### Engineering boundary
File extensions are indicators, not definitive DRM detection. The tool does not remove DRM, circumvent restrictions or make legal judgements about ownership. Potentially protected files are listed for authorised export through the publisher or provider.

## Tool 6 — Price & Offer Integrity Auditor
**Directory:** `tools/price_auditor/`

### Objective
Build an evidence-based history of visible product price and offer changes across visits.

### Implemented features
- Reads Schema.org Product/Offer JSON-LD.
- Reads product price metadata such as OpenGraph/product price tags.
- Supports a CSS selector for a visible price when structured data is absent.
- Supports rendered capture for JavaScript-heavy pages.
- Records URL, product label, numeric amount, currency, availability, observation time and user-supplied terms/shipping.
- Compares new observations against the previous observation for the same canonical URL, label and currency.
- Reports price direction, absolute and percentage change, and changes to terms, shipping or availability.

### Examples
```powershell
python bast.py price capture https://store.example/product
python bast.py price capture https://store.example/product --rendered --selector ".current-price" --terms "Offer ends 31 December" --shipping "Standard shipping $8"
python bast.py price compare https://store.example/product
```

### Engineering boundary
Structured data may be absent or stale, and pages can vary by session, currency or location. Price differences are evidence of changed observations, not proof of personalised discrimination, bait-and-switch intent or unlawful conduct. Automated purchasing is not part of this tool.

## Tool 7 — Cryptographic Human & Reputation Attestation Prototype
**Directory:** `tools/attestation/`

### Objective
Demonstrate a privacy-preserving one-use token flow in which an issuer can sign a token without seeing its final serial or claims.

### Implemented features
- Generates per-audience, per-scope RSA signing keypairs.
- Encrypts issuer private keys at rest with a user-provided password.
- Generates relying-party challenges with random nonces and expiry.
- Creates client-side token payloads containing audience, scope, nonce, random serial and expiry.
- Blinds the token representative before sending the signing request.
- Lets the issuer sign the blinded representative without seeing the final token contents.
- Unblinds the signature on the client and verifies it locally.
- Verifies audience, scope-bound key identifier, challenge nonce, expiry and signature.
- Stores redeemed serials in SQLite to reject replay.

### Example workflow
```powershell
$env:BAST_ATTEST_KEY_PASSWORD = "use-a-long-random-local-secret"
python bast.py attest keygen --audience https://relying-party.example --scope access
python bast.py attest challenge --audience https://relying-party.example --out challenge.json
python bast.py attest prepare --challenge challenge.json --scope access --state client-state.json --request-out blind-request.json
python bast.py attest blind-sign --audience https://relying-party.example --scope access --request blind-request.json --out issuer-response.json
python bast.py attest unblind --state client-state.json --response issuer-response.json --out token.json
python bast.py attest verify --token token.json --challenge challenge.json
```

### Engineering boundary
This is an experimental RSA full-domain-hash blind-signature protocol implementation, not a standards-certified Privacy Pass deployment and not independently audited. Blind issuance hides token contents from the signer; it does not prove that a holder is human. A scope like `human-verified` is meaningful only when a trusted issuer separately performs and documents the required eligibility checks. A distributed verifier needs shared replay storage and key management.

---

# Part III — Shared website interaction model

The tools that need a live page use Playwright and Chromium DevTools Protocol. BAST launches a separate visible browser instance. The user can browse, click, scroll and interact normally inside that instance. Resource monitoring and behaviour protection attach to its managed tabs. No extension is installed, and the user's existing Chrome/Edge profile is not modified or read.

Other tools do not need to run inside the browser:
- CDN diagnostics make an explicit HTTP/TLS request.
- Archive capture can use direct HTTP or a rendered headless page.
- Portability auditing works on user-selected local files.
- Price capture uses direct HTTP or rendered page data.
- Attestation runs locally and exchanges blind request/response files.

All persistent data is local beneath `BAST_HOME` or `~/.bast`. There is no remote telemetry endpoint.

---

# Part IV — Directory structure

```
BAST/
├── envizion-ads/                  # Exact copy of original Envizion Ads files
├── bast.py                        # Unified command-line entry point
├── bast_core/
│   ├── __init__.py
│   ├── paths.py
│   └── browser.py
├── tools/
│   ├── resource_governor/
│   │   ├── __init__.py
│   │   └── engine.py
│   ├── browser_firewall/
│   │   ├── __init__.py
│   │   ├── policy.py
│   │   └── runner.py
│   ├── cdn_diagnostics/
│   │   ├── __init__.py
│   │   └── check.py
│   ├── archive_engine/
│   │   ├── __init__.py
│   │   ├── store.py
│   │   └── rendered.py
│   ├── portability_auditor/
│   │   ├── __init__.py
│   │   └── audit.py
│   ├── price_auditor/
│   │   ├── __init__.py
│   │   ├── engine.py
│   │   └── rendered.py
│   └── attestation/
│       ├── __init__.py
│       └── issuer.py
├── tests/
│   └── test_tools.py
├── docs/
│   ├── USAGE.md
│   ├── ARCHITECTURE.md
│   └── SECURITY.md
├── requirements.txt
├── pyproject.toml
├── README.md
└── BAST-SYSTEM-COLLECTION.md
```

The root-level repository `envizion-ads/` remains unchanged for its existing site route. `BAST/envizion-ads/` contains the same six source files with matching original Git blob IDs.

---

# Part V — Installation and verification

Python 3.11 or newer is required. From inside the BAST directory:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m playwright install chromium
python bast.py --help
python -m unittest discover -s tests -v
```

Choose a custom local storage directory with the `BAST_HOME` environment variable.

---

# Part VI — Development and release criteria

A tool is not considered complete because a folder exists. It must have:
1. Executable implementation rather than placeholder UI.
2. Validated inputs and useful failure messages.
3. Explicit local-state and privacy behaviour.
4. Tests covering core functions and failure paths.
5. Installation and usage instructions.
6. Honest reporting of browser, operating-system and protocol limits.

Production release of the resource governor requires browser-specific stress testing. Production release of the behaviour firewall requires compatibility testing against representative SPAs. The archive needs retention/export UI and larger-site testing. Attestation requires independent cryptographic review before any real identity or anti-abuse deployment.

**Current release target:** BAST 0.2 — independent runnable tool collection. It is designed to be installed and run locally; it is not a browser extension.
