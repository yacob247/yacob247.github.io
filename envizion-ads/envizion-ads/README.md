# Envizion Ads

A Cloudflare Worker with two planes:

- **Control plane** (`*.workers.dev` and `CONTROL_HOSTNAMES`): publisher dashboard (`public/`) and `/api/*`.
- **Tenant plane** (every other hostname): a connected, verified publisher site, proxied from its origin, with a visitor advertising notice injected only inside the chosen scope.

## What it guarantees

- A URL alone grants nothing. A site stays `pending` until ownership is proven (well-known file or DNS TXT).
- Only `verified` + `enabled` sites are modified; everything else is served untouched or not proxied at all.
- Scope: whole hostname, exact URL, or path and subpaths.
- Ads load only after the visitor presses Accept. Browser privacy signals are shown to the visitor and never overridden. No ad-blocker evasion.
- Metrics count only what is observed. "Ad script loaded" is not "ad shown"; impressions and clicks are not measured.
- No ad network is built in. The `script` provider only loads HTTPS hosts you list in `ADS_SCRIPT_ALLOWLIST`.

## Setup

```bash
npm install
npx wrangler login
npx wrangler d1 create envizion-ads        # copy the database_id into wrangler.toml
npm run db:migrate:remote
# optional: staff API
npx wrangler secret put ENVIZION_ADMIN_TOKEN
npm test
npm run deploy                              # you run this; nothing deploys automatically
```

Edit `wrangler.toml`: set `database_id`, `CONTROL_HOSTNAMES` (after adding a Custom Domain for the dashboard), `RESERVED_DOMAINS`, and `ADS_SCRIPT_ALLOWLIST`.

## Connecting a publisher hostname

The Worker only sees hostnames that Cloudflare routes to it (Custom Domain, Route on a zone in your account, or Cloudflare for SaaS custom hostnames). Adding a site in the dashboard does not create that routing, and this project never changes DNS.

1. Publisher adds the site and proves ownership (DNS TXT is the most reliable once routing is live).
2. Publisher sets an origin on their own domain (for example `origin.example.com`) where the real site lives.
3. Publisher sets scope, privacy policy URL, access policy, then switches the integration on.

## Notes

- `restricted` access policy blocks content until the visitor accepts advertising. That can conflict with privacy law in some regions and hides content from search crawlers. It is the publisher's responsibility.
- Local development: `npm run db:migrate:local` then `npm run dev`.
