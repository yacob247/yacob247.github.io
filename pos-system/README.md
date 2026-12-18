# ENVIZION POS — Stage 1

A self-contained point-of-sale frontend in the pos-system folder. Stage 1 is the browser application. Cloud services and production integrations are deliberately separated into the backend folder for a later stage.

## Open it on your PC

1. Clone or download the repository.
2. Open a terminal in the repository folder.
3. Run: python -m http.server 8080
4. Open: http://localhost:8080/pos-system/ in your browser.

You can also open pos-system/index.html directly, but a local static server is recommended for consistent browser behaviour.

## Pages included

- **Overview** — daily sales, seven-day chart, recent activity and stock alerts.
- **Sales register** — product search, categories, cart quantities, customer details, discounts and checkout.
- **Products & stock** — create, edit, archive and restore products; SKU/barcode field; prices; quantity; low-stock thresholds; CSV export.
- **Transactions** — receipt lookup, transaction search and date filtering.
- **Returns** — partial item returns against original sales, return reason, refund method and stock restoration.
- **Cash management** — opening float, cash in/out, cash ledger, expected drawer and shift close count.
- **Registers & shifts** — store/register/operator labels and shift summary.
- **Reports** — sales, transaction counts, average sale, items sold, payment breakdown and top products.
- **Settings** — business identity, receipt footer, currency, tax rate, JSON backup and restore.

## Frontend data behaviour

For this stage, data is saved in the current browser using localStorage under the key envizion-pos-state-v2. It is not shared between computers, browsers or staff accounts. Clearing browser data can remove these records. Export backups regularly during testing.

The app contains no real card processor. A card transaction is recorded only after the operator confirms that the payment has already been completed externally. A recorded card refund similarly requires confirmation that it has been completed outside this frontend. The app does not send money, connect to a terminal or verify a payment.

The receipt email action opens the computer's configured email application using a mailto draft. It does not send email through a mail server.

The tax setting calculates the tax component as included in the price. It does not determine your legal tax setup or lodge tax records.

## Important production boundary

Do not use this local-only frontend as the sole record system for a real business. Stage 1 is a functional development frontend, not a secure multi-user production POS. Before real users or business transactions, the backend stage must add authentication, server-side authorization, tenant/store isolation, a persistent database, audit history, idempotent transaction APIs, payment-provider integration, email delivery, backups and monitoring. Client-side totals and local browser storage must not be trusted as authoritative server records.

See backend/README.md for the implementation hand-off and intended service boundaries.

## Browser support

Use a current Chromium, Firefox or Safari browser. The frontend uses native browser APIs including localStorage, dialog, the File API, Blob downloads and Intl.NumberFormat. A modern desktop browser is recommended for register workflows and printing.
