# Worker setup notes

Run the SQL in `migrations/0001_init.sql` against your D1 database, then deploy `src/index.js` with a `wrangler.toml` based on `wrangler.example.toml`.

Set `ADMIN_UID` to the Firebase UID of the adult/admin account that will review payment claims. Set payment-link secrets only after the Payment Links exist. No Stripe secret API key is used by this module.

For production hardening before public launch: add per-site and per-account rate limits, request-size limits, abuse monitoring, provider-specific OAuth callbacks and encrypted token storage for any future authenticated connectors, a privacy policy/data-retention policy, and automated payment confirmation only if you later decide to add a signed Stripe webhook or verified checkout-session flow.
