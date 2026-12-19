# ENVIZION Development Register

Last updated: 20 December 2026  
Current stage: Stage 1 — Foundation  
Platform version: 0.1.0

## Status definitions

- Planned: requirements recorded; implementation has not started.
- In Development: active implementation work.
- Functional Prototype: essential workflow runs, but production controls may remain incomplete.
- Testing: implementation is feature-complete for its agreed scope and is undergoing verification.
- Production Ready: security, backend validation, persistence, tests, recovery and operational checks have passed.
- Published: explicitly released to authorised users.
- Suspended: unavailable pending an operational or security decision.

## Platform components

| Component | Status | Frontend | Backend | Database | Tests | Notes |
|---|---|---|---|---|---|---|
| Workspace shell | Functional Prototype | Yes | Partial | No | Testing | Redesigned single public/index.html with responsive navigation, mobile drawer, dashboard, marketplace and workspace pages |
| Frontend layout regression | Testing | Yes | N/A | N/A | Testing | CI checks one inline stylesheet/script, responsive layout markers, required controls and browser-script syntax |
| Account registration | Functional Prototype | Yes | Yes | Yes | In progress | Email verification and recovery remain |
| Sign-in and sessions | Functional Prototype | Yes | Yes | Yes | In progress | PBKDF2, hashed sessions and rate-limited login |
| Business accounts | Functional Prototype | Yes | Yes | Yes | In progress | Create and switch business contexts |
| Roles and permissions | Functional Prototype | Yes | Yes | Yes | In progress | Built-in and custom business roles, role grants, member overrides; application services must still enforce app-specific codes |
| Application registry | Functional Prototype | Yes | Yes | Yes | In progress | Source catalogue seeds the D1 registry |
| Application marketplace | Functional Prototype | Yes | Yes | Yes | In progress | Planned applications cannot be installed |
| Application scaffold generator | Functional Prototype | CLI | N/A | N/A | In progress | Generates independent application folders |
| Database migration validation | Testing | N/A | N/A | Yes | Passed | All 3 migrations applied; custom-role relations and foreign-key integrity passed in CI |
| Platform administration | Functional Prototype | Yes | Yes | Yes | In progress | Platform-admin overview, user listing and application lifecycle controls with server-side release gates |
| Email verification and reset | Planned | No | No | Partial | No | Requires delivery provider and token lifecycle |
| MFA and account recovery | Planned | No | No | No | No | Required before production public launch |
| Application-specific permission enforcement | In Development | Partial | Partial | Partial | In progress | Codes can be registered and assigned; each app backend must enforce its own permissions |
| Audit and notifications | Functional Prototype | Yes | Yes | Yes | In progress | Business-scoped audit history, per-notification read and mark-all-read operations |
| Billing and subscriptions | Planned | Status page only | No | Partial | No | Explicitly reports that no payment provider, subscription plans or payment processing are connected |
| Shared mathematics engine | Planned | No | No | No | No | See services/mathematics/README.md |
| Modular AI engine | Planned | No | No | No | No | See services/ai/README.md |

## Application catalogue

All industry and business applications are currently registered as Planned. Their frontend, backend, database, AI and test completion fields remain explicitly incomplete.

The registry includes separate industry-specific point-of-sale products for restaurant, retail, salon and gym operations. There is no generic all-industries POS application.

The registry is designed to accept 500+ independent manifests. Catalogue size is not a measure of implementation completion.

## Workspace interactions added in this update

- Account display-name editing with authenticated, CSRF-protected server-side validation.
- Per-notification and bulk read-state actions restricted to the signed-in user and active business.
- Audit history view protected by the `audit:read` permission.
- Administrator application lifecycle editor that continues to rely on backend readiness gates before publication.
- Responsive sidebar drawer and page styling for mobile/tablet layouts.

## Current blockers before production

1. Add verified email delivery, email verification and password reset.
2. Add MFA and secure account recovery.
3. Enforce app-specific permissions inside every independent application's backend and complete member-level access review.
4. Add invitation and membership lifecycle workflows.
5. Add D1 backup, restore and disaster-recovery procedures.
6. Add monitoring, operational alerts and security review.
7. Run the local D1 migration and Worker integration suite; the GitHub Actions syntax and automated test workflow currently passes.
8. Configure a production custom domain only after the Worker deployment is independently verified.

## Completion rule

No application may be marked Production Ready or Published until its backend validation, tenant isolation, permissions, database migrations, normal/boundary/invalid tests, operational documentation and release checks pass.
