# BAST tools — usage guide

BAST is a collection of standalone local programs, not a browser extension. Run commands from the BAST directory using `python bast.py`.

## Install

Requirements: Python 3.11 or newer.

```powershell
cd BAST
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
python -m playwright install chromium
python bast.py --help
python bast.py demo
```

On macOS/Linux activate with `source .venv/bin/activate`.

BAST launches its own visible Playwright-managed Chromium window for interactive website tools. It does not attach to, read or modify your normal browser profile. Set `BAST_HOME` to choose where databases, archive blobs and attestation replay records are stored; otherwise BAST uses `~/.bast`.

## Test website

Start the local sample website:

```powershell
python bast.py demo
```

Open `http://127.0.0.1:8765` in a second terminal-launched BAST browser:

```powershell
python bast.py browse http://127.0.0.1:8765 --firewall --governor
```

The demo provides a test price with structured Product/Offer data, buttons to change price and availability, a 30-entry History API test, an external popup request, custom-protocol link, copy/context-menu/selection interference, and archive navigation pages. Try price monitoring in another terminal with `python bast.py price watch http://127.0.0.1:8765 --interval 5`, then change the price in the browser.

## 1. Resource & tab-tax governor

```powershell
python bast.py resource watch https://example.com --cpu-budget 70 --heap-budget-mb 500
```

Samples Chromium renderer task time, JavaScript heap use and DOM node counts using CDP. On threshold breach it can apply 2.5× CPU throttling. Add `--auto-close` to close that managed tab if its JS heap exceeds the selected limit. Closing loses unsaved page state, so it is opt-in.

The browser exposes no reliable hard per-origin GPU memory quota. CPU is an estimate against one renderer core, not whole-system CPU.

## 2. Browser-behaviour firewall

```powershell
python bast.py firewall browse https://example.com
python bast.py firewall browse https://example.com --history-limit 12 --allow-popup-origin https://login.example.com
python bast.py browse https://example.com --firewall --governor
```

The firewall protects right-click, copy/cut, text selection and scroll events against page-script cancellation; limits repeated `history.pushState`; blocks untrusted popups and custom external-protocol links. It runs inside the managed Chromium window only. Some complex SPAs may break if history pushes are suppressed.

## 3. CDN and bot-defence diagnostics

```powershell
python bast.py cdn check https://example.com --output report.json
```

Reports redirects, status, selected edge headers, TLS certificate details and common challenge markers. It does not spoof JA4 or browser fingerprints, solve CAPTCHAs or bypass access controls. Results describe the current machine/network only.

## 4. Automatic archive and link resilience

Capture one URL:

```powershell
python bast.py archive capture https://example.com/article
python bast.py archive capture https://example.com/app --rendered
```

Browse and automatically snapshot stable page URLs as you visit them in the managed browser:

```powershell
python bast.py archive browse https://example.com
```

Review and recover saved pages:

```powershell
python bast.py archive list
python bast.py archive verify-links --limit 100
python bast.py archive recover https://example.com/article
python bast.py archive open 1
python bast.py archive export 1 --output .\article.html
```

The archive removes scripts, styles, forms, frames, embedded objects and external media references; it stores sanitised HTML as SHA-256-addressed blobs. Link verification records last status and check time. Snapshots are static historical copies, not complete offline versions of dynamic or authenticated applications. Visible page text may still be private, so do not archive confidential pages.

## 5. Platform portability auditor

```powershell
python bast.py portability scan "C:\Users\You\Documents" --output inventory.json
python bast.py portability export "C:\Users\You\Documents" --output portable-bundle.zip
```

Inventories local formats, sizes and hashes, then packages ordinary accessible files while flagging likely DRM licence containers for authorised provider export. Originals are copied without conversion; DRM is not removed.

## 6. Price and offer integrity auditor

One-time capture:

```powershell
python bast.py price capture https://store.example/product
python bast.py price capture https://store.example/product --rendered --selector ".current-price" --terms "Sale ends 31 December" --shipping "Standard shipping $8"
python bast.py price compare https://store.example/product
```

Watch a page during an interactive session and record only changed offer observations:

```powershell
python bast.py price watch https://store.example/product --interval 15 --selector ".current-price"
```

Prefers Schema.org Product/Offer data and product metadata. Price changes are observations, not proof of personalised discrimination or deceptive intent. Shipping and promotional terms must be supplied by the user when they are not represented in structured data.

## 7. Blind-signed attestation prototype

This tool implements an experimental RSA full-domain-hash blind-signature flow. The client blinds a random payload; the issuer signs the blinded value without seeing the final serial/claims; the client unblinds; the relying party checks signature, audience, nonce, expiry and one-use redemption.

```powershell
$env:BAST_ATTEST_KEY_PASSWORD = "use-a-long-random-local-secret"
python bast.py attest keygen --audience https://relying-party.example --scope access
python bast.py attest challenge --audience https://relying-party.example --out challenge.json
python bast.py attest prepare --challenge challenge.json --scope access --state client-state.json --request-out blind-request.json
python bast.py attest blind-sign --audience https://relying-party.example --scope access --request blind-request.json --out issuer-response.json
python bast.py attest unblind --state client-state.json --response issuer-response.json --out token.json
python bast.py attest verify --token token.json --challenge challenge.json
```

Keep the issuer private key, client blinding state and password confidential. The prototype is not standards-certified or independently audited. It does not prove humanity: a trusted issuer must conduct a separate eligibility process before issuing a scope with real-world meaning. A distributed verifier requires shared replay storage and key management.

## Tests

```powershell
python -m unittest discover -s tests -v
```
