# ENVIZION Platform Architecture

## Architectural principles

1. Every business application is an independent product.
2. Shared infrastructure provides identity, business context, access control, storage, events, search, notifications and billing contracts.
3. A shared service does not own every application's business records.
4. Each application owns its own schema, migrations, authoritative records, permissions, prompt and tests.
5. Cross-application access uses documented APIs and events; browser-supplied identifiers are never trusted for authorization.
6. Application status is explicit and cannot be inferred from the presence of a card in the marketplace.

## Current foundation topology

Browser
  -> Cloudflare Worker
      -> D1 identity and business data
      -> D1 application registry and installations
      -> D1 audit and notification records
      -> Workers Static Assets frontend

The worker serves frontend assets and the versioned API from one origin by default. If assets are hosted separately, configure an exact APP_ORIGINS allowlist.

## Tenant context

A session identifies one user and one active business. Every business-scoped operation verifies an active membership and reads or writes with that business identifier in the server-side query.

Switching businesses updates the server-side active business for the current session after verifying membership. A client-supplied business ID is only a selection request; it is not proof of access.

Business records must not be queried by a globally supplied record ID without the tenant boundary in the same query.

## Identity and sessions

Passwords are derived with PBKDF2-SHA-256 through Web Crypto using a per-user random salt. Session tokens are random and only their SHA-256 hashes are stored in D1. Browser session cookies are Secure, HttpOnly and SameSite=Lax. Write operations require the separate CSRF token and an allowed Origin.

Login attempts are rate-limited by a hash derived from the normalised email and connecting IP address. Authentication error messages do not disclose whether an email account exists.

Email verification, password recovery, multi-factor authentication and invited-member onboarding are not yet implemented. These are release blockers for a public production service.

## Application registry and lifecycle

A manifest identifies an application and declares its category, version, entry point, permissions, dependencies, data ownership and AI configuration. The lifecycle is Planned, In Development, Functional Prototype, Testing, Production Ready, Published or Suspended.

An application can only be installed when its registry status is Published and a valid entry point is registered. The marketplace must not treat a planned catalogue item as functional.

Every installed application belongs to a business. Its data and entitlements must be scoped to that business.

## Role and permission model

The foundation implements baseline built-in business roles, custom business roles, per-role permission grants and member-level allow/deny overrides. Role and member management is scoped to the current business. Business ownership cannot be changed through an ordinary role assignment; ownership transfer needs a separate future workflow.

Application-scoped permission codes use the form app:<application-slug>:<operation>. The foundation can register these codes and attach them to roles or members, but each independent application backend must still enforce its own codes on every endpoint and data operation. A permission displayed in Team & Access is not a substitute for a server-side authorization check in that application's service. High-impact operations require explicit permission, confirmation and an audit record.

The current role system is a functional foundation prototype, not a completed enterprise IAM system. Invitations, custom role templates across businesses, owner transfer, MFA, delegated administration and complete per-application enforcement remain future work.

## Future shared event flow

When one application completes an authoritative business action, it records the action in its own database transaction and emits a versioned event. Subscribed applications may consume that event only when the business has enabled the integration and the receiving actor/service is authorised.

Events require unique IDs, tenant scope, schema version, delivery state, idempotency and retry handling. Receiving applications create their own derived records; they must not silently overwrite the source application's authoritative record.

## Financial data

All authoritative monetary calculations must use integer minor units or an explicitly decimal-safe representation. Avoid binary floating-point for stored money totals. Posted accounting journals must balance and correction must use reversals rather than silent mutation.

## AI boundary

Shared AI infrastructure selects a model and loads only the current application's system prompt, context schema and authorised tool definitions. Every proposed tool action is re-authorised by the backend. Sensitive writes require confirmation. AI output is not a substitute for deterministic calculations or an authoritative accounting record.


## Shared mathematics service (planned)

The mathematics service is deterministic shared infrastructure, not a chatbot. Application modules will call named, versioned functions for decimal-safe arithmetic, financial calculations, double-entry journal validation, statistics, dates and timezones, scheduling, inventory calculations and forecasting. Financial values use integer minor units or explicit decimal-safe representations, never binary floating-point as the authoritative money store. Each function requires normal, zero, invalid, large and boundary test vectors.

## Modular AI service (planned)

Shared AI infrastructure will provide model adapters, a model registry, prompt loader, context manager, permission-checked tool registry, confirmation flows, usage tracking and cost controls. Each application owns its own system prompt, tool definitions, context schema, permissions and tests. Only the active application's prompt and authorised context are loaded. AI output is never an authority: backend permissions are rechecked, and sensitive or irreversible actions require explicit confirmation and an audit record. Provider credentials remain server-side.
