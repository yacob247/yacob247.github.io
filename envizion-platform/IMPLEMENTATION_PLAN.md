# Repository Inspection and Implementation Plan

Inspection date: 19 December 2026  
Repository: yacob247/yacob247.github.io  
Default branch observed: main

## Findings from inspected repository files

1. The root README describes the existing site as a static, browser-based utility collection. It describes client-side processing rather than a pre-existing multi-tenant business platform.
2. The root package.json is CommonJS and contains existing dependencies for Transformers, Cheerio, CORS and Express. Its current test script exits with an intentional “no test specified” error.
3. The root firebase-config.js points at the existing puzzlesapp Firebase project. That project has not been assumed to be ENVIZION's identity or business database and is not reused by this foundation.
4. The repository already contains a large root main.html website.
5. The coding-languages/index.html project exists and is left untouched.
6. BAST/web-annoyance-suite/index.html exists and is left untouched.
7. No root firebase.json, wrangler.toml or wrangler.jsonc was found at the inspected paths.
8. The earlier POS prototype was stored under pos-system. Its frontend and hand-off files have been removed from the default branch. No generic POS folder is part of this foundation.
9. The available repository inspection did not provide a complete recursive directory listing. The implementation therefore avoids broad root-level rewrites and adds one isolated folder.

## Architectural decision

Create envizion-platform as a self-contained full-stack Worker application. Its own package.json, Wrangler configuration, frontend, API, D1 migrations and tests avoid changing the root CommonJS setup or existing static projects.

Cloudflare Workers Static Assets serves the frontend, while the Worker handles /api/* requests first. D1 owns account, business, membership, session, application registry, installation, entitlement, notification and audit records.

The current catalogue lists industry-specific products independently. Restaurant POS, Retail POS, Salon POS and Gym POS are separate planned applications. There is no generic universal register application.

## Stage sequence

### Stage 1 — Foundation

- Implement account registration and sign-in.
- Establish business records and active-business context.
- Enforce server-side membership checks.
- Register applications and track lifecycle/installation state.
- Provide the workspace dashboard, launcher and marketplace.
- Add a secure application template, tests and progress register.
- Implement custom business roles and permission assignment; initial role and member management interfaces are now included.
- Complete email verification, MFA, invitations, ownership-transfer procedures and application-backend enforcement of app-specific permission codes before production readiness.

### Stage 2 — First independent business applications

Build each as a separate product with its own manifest, frontend, API, database migrations, permissions, AI configuration, tests and documentation. The first candidates from the supplied specification are Employee Management, Invoicing, Inventory Manager, CRM, Booking Manager, Expense Manager, Supplier Manager, Business Tasks and Document Manager.

Industry-specific checkout applications must be designed separately for each industry. Do not reintroduce a universal POS.

### Stage 3 — Shared mathematical services

Implement deterministic decimal-safe money calculations, financial functions, statistics, dates, scheduling, optimisation and forecasting behind an audited API.

### Stage 4 — Modular AI services

Implement model adapters, a prompt loader, context schemas, permission-checked tool registry, confirmation flows, cost tracking and application-specific prompts. Load only the active application's prompt and relevant context.

### Stage 5 — Marketplace and billing

Add verified billing-provider integration, entitlements, trials, upgrades, downgrades, cancellations, invoices and usage tracking. Keep prices configurable.

### Stage 6 — Additional applications

Add the remaining commerce, HR, finance, inventory, customer, booking, productivity, automation, digital and industry-specific applications through the application template.

### Stage 7 — Enterprise capabilities

Add advanced administration, multi-location controls, advanced roles, monitoring, integrations, retention policies, backup and recovery.

### Stage 8 — Quality assurance and release

Complete independent application tests, cross-tenant security tests, integration tests, operational runbooks, documentation and deployment review before production status.

## Preservation rules

- Do not replace the root package.json or root homepage as part of this stage.
- Do not reuse the existing Firebase project as ENVIZION's database without a separate architecture decision.
- Do not modify Envizion Academy, the Web-Annoyance Suite or unrelated projects.
- Do not claim a catalogue entry is implemented because it appears in the launcher.
