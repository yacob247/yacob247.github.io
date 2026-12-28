# Envizion Plugins — starter module

This folder is designed to sit inside your existing local **Base/Bast** project as `plugins/`.
It is a separate module; it does not replace or modify Web Annoyance Suite.

## What this gives you

- A matching Envizion/Web Annoyance Suite-style dashboard in `index.html`.
- Google sign-in using the existing `envizionwork` Firebase project.
- A separate Cloudflare Worker API and D1 database for plugin sites, selections, usage and entitlements.
- DNS TXT domain verification.
- A Worker-generated, site-specific installation string:

```html
<script async src="https://plugins-api.envizion.work/v1/embed.js?site=YOUR_SITE_ID"></script>
```

- One browser API surface: `window.EnvizionPlugins.run(plugin, action, payload)`.
- A working public GitHub repository lookup adapter.
- An Adobe PDF Embed helper that uses Adobe's official browser SDK.
- Official outbound links for Edge Add-ons, ChatGPT and Claude where an embeddable API is not available as a free drop-in.
- Stripe Payment Link placeholders, with manual entitlement approval. No Stripe API is used.

## Important architecture decision

The current Web Annoyance Suite Apps Script has a fixed `WAS_SERVICE_IDS` allowlist containing only `governor`, `firewall`, `attestation`, `resilience` and `auditor`. Its private actions and validation endpoint are designed around those five tools. Copying that Apps Script unchanged would not create plugin records or recognise new plugin IDs.

To preserve the existing suite, this module **does not change its Apps Script project**. It uses the same Firebase identity project and a separate Cloudflare Worker + D1 database. Domain registration and verification are therefore stored separately for this module. The old Web Annoyance Suite records remain untouched.

## Integration reality

This product is an integration gateway, not a way to bundle or resell other companies' accounts or proprietary browser extensions.

| Provider | What is included here | What is not included |
|---|---|---|
| GitHub | Public repository lookup through the GitHub API | Private repository access until you register and configure a GitHub App with minimal permissions and OAuth token handling |
| Adobe PDF Embed | Browser-side helper for Adobe's free PDF Embed API | Adobe paid PDF Services operations or an Adobe account being resold |
| Microsoft Edge | Official Edge Add-ons store link | Executing or re-hosting third-party Edge extensions inside arbitrary websites |
| ChatGPT | Official service link | Reselling ChatGPT accounts or assuming a ChatGPT subscription pays for API usage |
| Claude | Official service link | An API adapter or free API quota that has not been configured and authorised |

Free upstream access is still subject to the provider's own eligibility, quotas, terms and credentials. Only redistribute source code or extensions when the relevant licence and publisher terms permit it. The catalogue intentionally links to third-party services instead of copying their packages.

## Local structure

```text
plugins/
  index.html
  catalog.json
  README.md
  worker/
    wrangler.example.toml
    migrations/0001_init.sql
    src/index.js
```

## Deployment overview

1. Host `index.html` under your site as `/plugins/` (or change your routing as appropriate).
2. From `plugins/worker`, create a Cloudflare D1 database named `envizion-plugins` with `npx wrangler d1 create envizion-plugins`, then copy its returned database ID into `wrangler.toml`.
3. Apply the schema with `npx wrangler d1 execute envizion-plugins --remote --file=./migrations/0001_init.sql`.
4. Copy `worker/wrangler.example.toml` to `worker/wrangler.toml`, then insert the real D1 database ID and exact portal origin.
5. Deploy the Worker from the `worker` directory.
6. Set the Worker secrets `ADMIN_UID`, `STRIPE_LINK_GITHUB` and `STRIPE_LINK_ADOBE_PDF` only if you will offer paid Envizion access for those integration services. Keep secrets out of HTML and client JS.
7. Set `PUBLIC_API_BASE` to the deployed Worker URL and set the same URL in `index.html` as `API_BASE`.
8. Test with a domain you control and a test account before publishing to customers.

The Firebase Web API key in the HTML is public client configuration. The Worker validates each Firebase ID token server-side through Firebase Identity Toolkit. Do not add provider API secrets or OAuth client secrets to the HTML.

## Stripe Payment Links only — no Stripe API

The Worker creates a pending payment claim and redirects the customer to the configured Stripe Payment Link. It deliberately does not grant access just because a customer returns from checkout: without a Stripe API verification call or a signed webhook, a browser redirect is not proof that money was received. An administrator must check the payment in Stripe and then approve the claim using the protected `/v1/admin/grant` endpoint. Find outstanding claims in D1 with `SELECT claim_id,owner_email,plugin_id,site_id,created_at FROM payment_claims WHERE status='pending' ORDER BY created_at DESC;`, then POST `{"claimId":"..."}` to `/v1/admin/grant` using the administrator Firebase ID token. This avoids granting paid access based on a fake success URL. Because renewal and cancellation events are not synchronised, use one-time Payment Links for this starter or manually suspend access when a recurring customer cancels; do not promise automatic subscription management.

For anyone under 18, Stripe requires a legal guardian to become the account owner before the account can accept charges and transfer funds. The adult account owner must manage the payment account and fulfilment responsibility. See Stripe's current age requirement: https://support.stripe.com/questions/age-requirement-to-create-a-stripe-account?locale=en-GB

## API routes in this starter

- `GET /v1/health`
- `GET /v1/catalog`
- `GET /v1/sites` — signed-in dashboard
- `POST /v1/sites` — register a domain and issue its DNS TXT challenge
- `POST /v1/sites/:siteId/verify` — verify TXT ownership
- `GET /v1/sites/:siteId/plugins` — list enabled plugins and account entitlements
- `PUT /v1/sites/:siteId/plugins` — save allowed selections
- `GET /v1/sites/:siteId/install` — generate the site-specific script string
- `GET /v1/embed.js?site=...` — public loader script
- `POST /v1/run/github/getPublicRepository` — sample API action
- `POST /v1/checkout` — create a pending claim and return a configured Stripe Payment Link
- `POST /v1/admin/grant` — manually approve a paid Envizion entitlement

## Current status

This is a starter implementation, not a live deployed service. It has not been connected to a live Cloudflare account, D1 database, custom Worker hostname, provider developer accounts, or Stripe Payment Links. The GitHub public-repository adapter is implemented; private GitHub access and additional providers need their own authorised adapters. The generated browser identifier is public and domain-Origin checking is a useful browser restriction, not strong authentication against non-browser clients that can forge request headers. Before charging for production usage, add per-site quotas/rate limits and provider OAuth/token storage server-side; never treat the public snippet as a secret API key. The Adobe helper requires an Adobe client ID issued for the domain using it.
