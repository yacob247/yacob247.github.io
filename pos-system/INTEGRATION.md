# Frontend / backend integration notes

The frontend is currently a standalone local-first application. The next backend implementation should introduce a single API adapter module and replace direct local-only persistence for authenticated business data.

## Frontend functions to migrate

| Current browser workflow | Backend-owned operation |
|---|---|
| Product list and editor | Authorized product API and inventory ledger |
| Checkout | Server-calculated sale transaction with idempotency key |
| Payment confirmation | Provider-created payment intent and verified webhook result |
| Returns | Server-validated return and provider refund result |
| Cash movement | Server cash ledger attached to an open shift |
| Shift close | Server close operation with counted cash and variance |
| Reports | Server-side aggregation scoped by tenant/store |
| Backup/restore | Admin-only export and audited restore process |

## API client requirements

The future client adapter should:
- use a configured same-origin API base URL by default;
- attach an authenticated session using secure, HTTP-only cookies where supported;
- never embed API secrets, database credentials or provider keys in browser code;
- handle 401, 403, 409, 422 and retryable network failures distinctly;
- generate an idempotency key once per checkout attempt and reuse it on safe retries;
- avoid optimistic success for payments, refunds or stock updates;
- retain a clearly labelled offline mode only if a deliberate sync/conflict strategy is implemented.

## Current frontend limitation

Until this integration exists, localStorage is the only data store and each browser profile is separate. The interface's payment records are operator-entered records, not payment verification.
