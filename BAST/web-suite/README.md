# Web-Annoyance Suite

Web-Annoyance Suite has two separate account workspaces: **Personal Use** and **Publisher Use**. Plugins are an additional publisher service within the existing publisher workflow.

## Personal Use

Ordinary users can add multiple public domains to **My Domains**. These are personal browsing targets, not publisher registrations:

- No DNS TXT verification is required.
- A personal domain may be added by multiple different accounts; it does not claim ownership of the website.
- Each account's personal domain list and service selections are stored separately.
- Personal service options are Resource Governor, Behavior Firewall, Link Resilience and Price Auditor.
- **Human Attestation is not available in Personal Use.**

The dashboard currently persists personal domain entries and per-domain service selections through the authenticated account API. A saved selection is a management record; it does not, by itself, install code on a third-party website or automatically intercept ordinary Chrome navigation. The relevant Worker/proxy or price-monitoring integration must be connected for the service to execute.

## Publisher Use

Publishers have a separate **Publisher Websites** list:

- A publisher must prove control of each domain with a DNS TXT record.
- Each publisher domain has its own stable site identifier and publisher service configuration.
- Publisher runtime installation remains domain-specific.
- Human Attestation is exclusively a publisher integration; tokens must be redeemed by the publisher's server-side action.

Resource Governor and Behavior Firewall share one root-scoped publisher service worker. The publisher performs the following installation once for each website origin:

1. In the portal, add the website under **Publisher Websites**, complete the publisher ownership check, and select Resource Governor and/or Behavior Firewall.
2. Download `was-domain-governor-sw.js` and upload it to the website root.
3. Upload the selected runtime files to that same root:
   - `was-resource-governor.js` for Resource Governor.
   - `was-behavior-firewall.js` for Behavior Firewall.
4. Copy the generated publisher installation code into the root `index.html` inside `<head>`.
5. Visit the HTTPS homepage once so the service worker can install and claim its `/` scope.

After activation, the service worker injects the selected browser services into same-origin HTML navigations in its scope. It does not cover other subdomains or unrelated third-party iframe documents.

## JavaScript Plugins

Plugins are an additional publisher service in the same account and website workflow. They do not have their own sign-in, customer database, Stripe account, Worker or DNS process.

1. Add and verify the publisher website using the existing **Publisher Websites** workflow.
2. In **Publisher Services**, enable **Plugins** for that website. Plugins share the account's 11-day free trial and then cost **AUD $0.50 per month**.
3. Copy the generated installation code into the website's shared header/template. The code includes the hosted plugin loader and the existing Apps Script API URL.
4. The loader checks the registered site ID, hostname, selected service and current account entitlement through the existing Apps Script backend. Only after that check succeeds does it load the plugin catalogue and its JavaScript files.

### Add a plugin

- Add one browser JavaScript file under `7-Plugins/plugins/<plugin-id>.js`.
- Add its metadata to `7-Plugins/catalog.js` using the same ID and exact local file path: `./plugins/<plugin-id>.js`.
- The catalogue contains only plugin metadata. Each plugin's behaviour lives in its own JavaScript file; there are no connector modules or connect/disconnect wrappers.
- The loader accepts local files in the `plugins/` directory only. Do not put API secrets, private keys, or server credentials in a browser plugin.
- `plugins/template.js` is a starter file and is not loaded until it is added to the catalogue.

The Plugins checkout uses the existing `WAS_STRIPE_SECRET_KEY` Script Property to create a Stripe Checkout Session at **AUD $0.50/month**. It records the subscription in the existing Payments and Entitlements sheets. No new Stripe Payment Link is required. The optional `WAS_PUBLIC_APP_URL` Script Property can override the default return URL, `https://envizion.work/BAST/web-suite/index.html`.

## Backend files and deployment

- `index.html`: public site and account dashboard.
- `publisher-control.js`: publisher-specific service controls.
- `7-Plugins/`: the JavaScript plugin catalogue, loader and plugin files. It uses the existing account API and Stripe billing.
- `Code.gs`: main account Apps Script backend (Firebase authentication, accounts, publisher Sites, personal UserDomains, billing and entitlements).
- `5-price-auditor/Code.gs`: separate spreadsheet-bound Price Auditor script. Do not confuse it with the main account backend.
- `3-human-attestation/apps-script/Code.gs`: Human Attestation issuer build output. This is also a separate Apps Script project.

The main account backend source is `Code.gs` at this directory root. To activate the new personal-domain API, copy that file into the **existing main WAS account Apps Script project**, replace its current `Code.gs`, save, then deploy **Manage deployments → Edit → New version**. Keep the existing Web App deployment URL used in `index.html`. Run `setup_()` once if the customer-data spreadsheet has not previously been initialised; it creates the `UserDomains` sheet as well as the existing account sheets.

The personal domain APIs are authenticated with the same Firebase ID-token verification as the rest of the account API. They write to a separate `UserDomains` sheet; they do not alter the publisher `Sites` records or their DNS verification state.

## Cloudflare service notes

Resource Governor and Behavior Firewall Workers currently provide proxy/lens workflows that open a supplied page through the Worker and inject the relevant runtime. Their source code does not currently read a user's `UserDomains` service selections. Link Resilience currently uses its Worker access-key model and D1 archive tables; personal-account data isolation must be connected before it can be treated as a multi-customer personal archive service.

Price Auditor's separate spreadsheet script monitors individual product URLs in its Watchlist. Adding a retailer domain alone does not identify every product in that retailer's catalogue. Personal product watchlists and automated price observations need their own account-aware monitoring integration.

## Build

From this directory, run:

```sh
node build.js
```

The build regenerates the two standalone Cloudflare Worker proxy files and the Human Attestation Apps Script bundle, and synchronises the Resource Governor and Behavior Firewall runtime downloads. The main account `Code.gs` is a separate backend source and is not deployed by this build script.


## Adaptive browser-wide Resource Governor

The optional `6-browser-resource-governor` folder contains a Chrome/Edge Manifest V3 companion. It coordinates recent page-local pressure estimates across tabs and broadcasts a shared throttling signal. It is opt-in and requests HTTP/HTTPS host access only when enabled.

The canonical governor runtime now includes an adaptive pressure estimator and a cooperative chunk scheduler exposed as `window.WASResourceGovernor.scheduleChunked(step, options)`. Chunking works for tasks that explicitly cooperate; a browser script cannot safely split arbitrary third-party synchronous work or read total-machine GPU utilisation.

For local extension testing, follow `6-browser-resource-governor/README.md`. This is a client-side companion, not an operating-system governor. Apps Script remains the server for account authentication, entitlements and billing; never put private credentials or server-only business logic in the extension.
