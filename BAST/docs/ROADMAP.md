# BAST implementation roadmap

## Release 0.1.0 — integrated foundation
- Single Chromium extension and shared background coordinator.
- Cross-site content bridge with per-origin opt-in protections.
- Page runtime observations and user-triggered tab discard request.
- Explicit local snapshots and manual broken-link recovery.
- User-confirmed price observations and local comparison.
- Envizion Ads event adapter without changing Envizion Ads source.
- Tests and explicit browser capability limits.

## Release 0.2 — hardening
- Site-specific integration tests across Chromium versions.
- Snapshot index, retention controls and explicit export/delete UI.
- Stronger page-sanitisation tests and capture previews before saving.
- Per-origin navigation timeline and improved error-to-snapshot matching.
- Resource trend graphs without remote telemetry.

## Release 0.3 — site cooperation
- Optional site-owner API for structured price/offer records.
- Open attestation protocol proposal with public verifier and independent security review.
- Browser-specific capability adapters after compatibility testing.

## Non-goals
- Covert browsing surveillance, credential collection, hidden page modification, CAPTCHA solving, bot-defence evasion, fingerprint spoofing, DRM circumvention, or disabling a site's legitimate access controls.
