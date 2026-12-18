# ENVIZION POS backend — Stage 1 hand-off

**Status: not implemented yet.** The Stage 1 frontend is intentionally local-only. This folder documents the backend boundary so that the server can be built without rewriting the UI.

## Planned service layout

The backend should remain owned by the POS application and versioned in this folder:

- worker/ — server API entry point, request routing, CORS policy, request validation and error handling.
- db/ — schema migrations and seed/reference data.
- apps-script/ — optional Google Sheets / Apps Script connector for controlled export or reporting workflows. It must not be the primary transactional database.
- contracts/ — API request and response schemas shared with the frontend.
- tests/ — authorization, tenant isolation, validation, idempotency and transaction tests.
- infra/ — environment configuration examples and deployment notes. Never commit credentials.

Do not deploy empty placeholder endpoints and do not use a browser-exposed secret as a substitute for authentication.

## Planned core entities

- tenants: business account boundary.
- stores: stores owned by a tenant.
- registers: named point-of-sale terminals assigned to a store.
- users and memberships: authenticated operators and role assignments.
- products and inventory_movements: product catalogue and stock ledger.
- sales and sale_lines: immutable completed sales and line snapshots.
- payments: payment intent/provider reference/status; never store raw card numbers or security codes.
- returns and refunds: return ledger linked to original sale lines and external refund references.
- register_shifts and cash_movements: opening float, paid-in, paid-out, close count and variance.
- audit_events: append-only history for sensitive business actions.

All business-owned records must carry a tenant/store scope enforced on the server. Do not trust tenant IDs, prices, discounts, tax values, permissions or totals supplied by a browser without server-side lookup and validation.

## Planned API groups

| Group | Proposed routes | Purpose |
|---|---|---|
| Identity | POST /v1/auth/session; DELETE /v1/auth/session; GET /v1/me | Sign-in and current operator |
| Stores | GET /v1/stores; GET /v1/stores/:id | Authorized store selection |
| Registers | GET /v1/registers; POST /v1/registers/:id/shifts; POST /v1/shifts/:id/close | Register and shift lifecycle |
| Products | GET /v1/products; POST /v1/products; PATCH /v1/products/:id | Product management |
| Inventory | GET /v1/inventory; POST /v1/inventory/adjustments | Stock ledger and adjustments |
| Sales | POST /v1/sales; GET /v1/sales; GET /v1/sales/:id | Authoritative sale creation and history |
| Payments | POST /v1/payments/intents; GET /v1/payments/:id | Payment-provider hand-off and status |
| Returns | POST /v1/sales/:id/returns; GET /v1/returns | Return and refund workflow |
| Cash | POST /v1/shifts/:id/cash-movements; GET /v1/shifts/:id/cash-ledger | Cash drawer ledger |
| Reports | GET /v1/reports/sales; GET /v1/reports/products | Server-derived reporting |

The exact schemas and route choices will be implemented and tested in the backend build. These are planning contracts, not live endpoints.

## Transaction integrity requirements

1. Use a database transaction to create a sale, decrement inventory and create payment records atomically.
2. Require an idempotency key for sale/payment creation to prevent duplicate checkout on retries.
3. Calculate prices, discounts, tax and totals on the server from authorized product and store settings.
4. Keep original sale line snapshots so later product edits do not alter historical receipts.
5. Record returns against the original sale line and cap return quantities/amounts against remaining refundable balances.
6. Record payment provider references and statuses; never handle or persist raw card data.
7. Enforce role checks and tenant isolation for every read and write.
8. Write audit events for inventory adjustments, refunds, shift closures, permission changes and settings changes.
9. Use UTC timestamps in storage and render the store's configured timezone in the UI.
10. Provide migrations, backup/restore procedures, structured logs and automated tests.

## Apps Script boundary

Apps Script may later be used for scheduled exports, administrative notifications or a controlled Google Workspace reporting bridge. It should not be trusted for high-volume, concurrent checkout writes or as the authoritative ledger. Its deployment URL and access policy must be configured intentionally; do not put private API credentials into HTML or frontend JavaScript.

## Deployment is not ready

No Worker, database, Apps Script deployment, API secret, payment provider, or user authentication is configured by this folder yet. The backend must be implemented before connecting the POS to real users or treating its data as authoritative.
