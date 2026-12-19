# ENVIZION Platform Foundation

Version: 0.1.0  
Development stage: Stage 1 — Foundation  
Current status: Functional foundation prototype; not production-ready.

This folder is an isolated full-stack ENVIZION workspace. It does not replace the existing root website, Envizion Academy, Web-Annoyance Suite, or other repository projects.

## What exists in this stage

- Firebase Authentication for account registration, sign-in, sign-out and password-reset emails.
- Firebase ID-token signature and claim validation in the Cloudflare Worker.
- Hashed, expiring server-side ENVIZION sessions issued only after Firebase identity is verified.
- HTTP-only, Secure, SameSite session cookies.
- CSRF token checks on authenticated write requests.
- Exact-origin checking and configurable origin allowlisting.
- Business creation and multi-business switching.
- Server-side business membership checks.
- Baseline business roles: owner, business administrator, manager, employee, accountant and viewer.
- Business-scoped custom role creation, editing and deletion.
- Permission grants for roles and explicit allow/deny permission overrides for individual members.
- Application-scoped permission code registration, ready for independent application APIs to enforce.
- A database-backed application registry populated from the source catalogue.
- Independent application catalogue entries and per-business installation records.
- Application lifecycle statuses and server-side production-readiness gates.
- A redesigned responsive workspace shell, single-page navigation, dashboard, launcher and marketplace.
- Editable personal display name and business profile.
- Business-scoped notification read/unread actions and an audit-history screen gated by the audit permission.
- Platform-admin application lifecycle controls backed by server-side readiness gates.
- Workspace integration, billing, employee and customer pages that show accurate connection/readiness states rather than fabricated records.
- A progress register, application scaffold generator and automated GitHub Actions validation workflow.

The catalogue deliberately does not contain a universal all-industries POS product. Industry workflows are separate entries such as Restaurant POS, Retail POS, Salon POS and Gym POS. These are planned entries, not implemented checkout systems.

## Technology boundary

- Frontend: one page at public/index.html. Workspace CSS and browser application logic remain inline in that page.
- Identity: Firebase Authentication using the existing `envizionwork` Firebase project.
- Backend: Cloudflare Worker in worker.js.
- Database: Cloudflare D1, schema migrations in migrations.
- Static delivery: Workers Static Assets, served by the same Worker as the API.
- Tests: Node's built-in test runner. No extra runtime framework is required.

The repository root has an existing CommonJS package configuration and existing website projects. This folder uses its own ES-module package configuration so the foundation does not change root package behaviour.

## Deployment path and URL mapping

This project is intentionally isolated from the existing repository-root website.

For Cloudflare Workers Builds, use the `main` production branch, set the root directory to `envizion-platform`, leave the build command empty, and use `npm run deploy` as the deploy command. Keep builds enabled. The deploy command runs Wrangler from this folder, so it reads this folder's `wrangler.jsonc` and its `public/` asset directory.

The `assets.directory` setting in `wrangler.jsonc` is `./public`. Therefore, `public/index.html` is served at the Worker URL root (`/`). Do not append `/envizion-platform/public` to the URL; that is a repository filesystem path, not a public URL path.

First verify the application using the Worker-specific `workers.dev` URL, for example `https://envizion-platform.<your-workers-subdomain>.workers.dev/`. The existing repository-root `index.html` belongs to the existing main website and must remain unchanged. Opening the existing root domain (currently `https://envizion.work/`) will continue to show that main website unless you deliberately configure a Cloudflare custom-domain route for the Worker.

Do not attach the Worker to the existing apex/root domain if the intention is to preserve the current website. If a branded hostname is desired later, use a separate subdomain such as `platform.envizion.work` and configure that hostname manually in Cloudflare after the `workers.dev` deployment has been verified. This repository does not create or change DNS records, Worker custom domains, or routes.

## Firebase Authentication setup

ENVIZION uses the existing shared Firebase Web project with project ID `envizionwork` (the same project used by ENVIZION Ads). The Firebase Web configuration is public client configuration and is embedded in the ENVIZION sign-in page. Enable the Email/Password provider in Firebase Authentication and add the deployed Worker hostname (and any final ENVIZION hostname) to Firebase Authentication's authorised domains.

Firebase manages user passwords and password-reset emails. The browser sends a Firebase ID token to the Worker; the Worker verifies its signature and project claims against Google's signing keys, then issues the existing HTTP-only ENVIZION session cookie. The session continues to identify the D1 user and enforce the current business membership, role and permission model. New D1 user records use the Firebase UID as their user ID. The legacy D1 password columns remain for schema compatibility and contain non-credential marker values for Firebase-managed accounts. The old password-based Worker registration and login routes are disabled.

Email verification is not yet enforced before workspace access. Do not treat that as a completed security control.

## Run checks on your PC

Use Node.js 20 or later. Open a terminal in this folder.

    npm run check
    npm test

These checks validate JavaScript syntax, security helper behaviour, catalogue integrity, the single-page inline CSS/JS rule, required responsive workspace controls, and unauthenticated access rejection for account and notification write routes. The database migrations can also be applied to a clean in-memory SQLite database with the migration checker:
    
    python3 check-migrations.py

On Windows, use:

    py -3 check-migrations.py

The GitHub Actions workflow runs this migration check automatically alongside the JavaScript checks and tests.

## Create the D1 database

Run:

    npx wrangler login
    npm run db:create

Wrangler prints a database identifier after creating the database. Copy that identifier into the database_id field in wrangler.jsonc, replacing the all-zero local placeholder. Keep the binding name as DB and database name as envizion-platform-db.

Do not paste account tokens or API keys into source files. Wrangler handles the authenticated Cloudflare session locally.

## Apply local migrations and run the development server

    npm run db:migrate:local
    npm run dev

Open the local URL printed by Wrangler. The Worker serves the frontend and API on the same origin. The API health endpoint is /api/v1/health.

## Apply remote migrations and deploy

After the database identifier has been replaced and local checks pass:

    npm run db:migrate:remote
    npm run deploy

Verify the Worker deployment on its workers.dev address before attaching any custom hostname. Custom-domain routing and DNS changes are intentionally not performed by this repository commit.

## Optional environment configuration

Copy .dev.vars.example to .dev.vars for local development. Do not commit .dev.vars.

- APP_ORIGINS: comma-separated, exact browser origins only. Usually unnecessary when the Worker serves both assets and API on one origin.
- REGISTRATION_ENABLED: set to false to disable public account registration.
- LOG_ERRORS: set to false to suppress structured internal error logging.

## Platform administrator bootstrap

New registrations always receive the ordinary user platform role. They cannot grant themselves platform administrator privileges.

After creating your own initial account, use the D1 console or Wrangler to promote that exact account:

    npx wrangler d1 execute envizion-platform-db --remote --command "UPDATE users SET platform_role='platform_admin' WHERE email='your-address@example.com';"

Replace the example email with the address of your own platform-owner account. Do not promote ordinary business accounts. Sign out and sign in again to refresh the platform role in the session response.

## Important production boundary

This foundation is not yet a production SaaS release. Before handling real business-critical records, enforce email verification, add MFA and invitation workflows, complete full per-application permission enforcement inside each application backend, ownership-transfer procedures, backup/restore drills, monitoring and a formal security review. Custom business roles and permission assignment exist in this foundation, but that does not automatically secure future application-specific endpoints.

No payment processor, billing provider, email sender, SMS provider, AI provider, external integration or business application is connected in this stage. The marketplace disables installation until an application has been implemented, tested, marked production-ready and explicitly published. It does not display fake payment or installation success.

The application catalogue is a registry and roadmap. A catalogue entry is not a functional application.

## Folder map

- public/index.html: the only ENVIZION frontend page; all browser CSS and JavaScript are inside this file.
- worker.js: Cloudflare Worker API and static-asset delivery.
- security.js and catalogue.js: server-side Worker modules, not browser scripts.
- migrations/: the SQL migrations Wrangler requires.
- Root-level test files and utility scripts: kept separate from the frontend.
