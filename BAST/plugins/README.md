# Envizion Plugins

This directory contains the downloadable Envizion Plugins module archive. The archive is stored as ordered text segments so it can be served by static GitHub Pages hosting.

## Download

Open `index.html` from the published site and choose **Download module ZIP**. The page combines the eight `archive.part*.txt` segments into the original ZIP in the browser. Extract that ZIP to obtain:

```text
plugins/
  index.html
  catalog.json
  README.md
  worker/
    src/index.js
    README.md
    wrangler.example.toml
    migrations/0001_init.sql
```

## Architecture

The Plugins module is separate from the existing Web Annoyance Suite Apps Script project. It uses the existing Envizion Firebase project for sign-in and a separate Cloudflare Worker + D1 database for plugin sites, selections, usage and entitlement records. Do not replace or edit the existing Web Annoyance Suite Apps Script as part of this module.

The catalogue distinguishes API integrations, supported browser embeds and official-service links. It does not copy or repackage proprietary third-party extensions, resell provider accounts, or claim that ChatGPT/Claude subscriptions include API usage.

## Worker deployment

1. Extract the ZIP and open `plugins/worker/`.
2. Create a Cloudflare D1 database and apply `migrations/0001_init.sql`.
3. Copy `wrangler.example.toml` to `wrangler.toml`, then insert the real D1 database ID, the exact portal origin and your Firebase Web API key.
4. Set the Worker secrets described in `worker/README.md`. Never put provider secrets or administrator secrets in browser code.
5. Deploy the Worker and configure the matching API base URL in `plugins/index.html`.
6. Test with a domain you control and a test account before enabling real customers.

## Payments and access

The starter uses Stripe Payment Links only; it does not use the Stripe API. Payment claims stay pending until an authorised administrator verifies the payment and grants the entitlement. A successful browser redirect is not proof of payment. Recurring renewals and cancellations are not automatically synchronised in this starter, so do not advertise automated subscription management.

Before accepting payments, ensure the payment account is owned and operated by an adult who meets the payment provider's eligibility rules.
