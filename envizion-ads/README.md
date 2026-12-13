# Envizion Ads

Envizion Ads is a publisher-installed advertising support and access-notice integration. Publisher websites are not routed through Envizion and are never proxied.

## Services used

- **Firebase Authentication** creates publisher accounts, signs users in, and sends forgotten-password emails. Envizion never stores readable passwords.
- **Google Apps Script** is the hosted data service for publisher website records, verification, settings, and public widget configuration. It automatically creates a Google Sheet owned by the Apps Script account on first use. No server or database needs to be administered.
- **Stripe Checkout** handles one non-recurring AUD $0.50 payment after a publisher signs in and passes the website ownership test. The Stripe secret key stays in Apps Script Script Properties. Envizion does not collect card details.

This is a single flat folder: `index.html` (dashboard, styles, Firebase config, Apps Script client and app code), `widget.js` (publisher script), `Code.gs` (pasted into Google Apps Script).

## One-time setup

### 1. Enable Firebase email/password accounts

In Firebase Console for project `envizionwork`:

1. Open **Authentication → Sign-in method**.
2. Enable **Email/Password**.
3. Under **Authentication → Settings → Authorized domains**, add both `yacob247.github.io` and `envizion.work`.
4. Save the changes.

The Firebase web configuration is in `index.html`. Its API key and app identifiers are public client configuration, not passwords or service-account credentials. Never add a service-account JSON file, private key, or account password to this repository.

### 2. Create the Apps Script data service

1. Open Google Apps Script and create a new standalone project.
2. Replace the contents of `Code.gs` with `Code.gs` from this repository.
3. (No other files are needed; `Bridge.html` is no longer used.)
4. Select **Deploy → New deployment → Web app**.
5. Set **Execute as** to your Google account and **Who has access** to **Anyone**.
6. Deploy and copy the Web App URL ending in `/exec`.

The script validates Firebase ID tokens by asking Firebase Authentication to look up the signed-in user. Only the account owner can list, change, verify, or remove that account's sites. It stores one-time account access after Stripe confirms the AUD $0.50 payment. The public widget request returns only non-sensitive settings for a verified and enabled hostname.

The first authenticated request creates an `Envizion Ads Publisher Data` spreadsheet in the Google account that owns the Apps Script deployment. The spreadsheet stores website settings, one-time access records and a basic audit log, not user passwords or card details.

### 3. Connect the dashboard

Open `index.html`, find `ENVIZION_APPS_SCRIPT_URL` and set:

```js
window.ENVIZION_APPS_SCRIPT_URL = "https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec";
```

Use the real URL copied from the Apps Script deployment. Commit the file to the repository and let GitHub Pages publish it. Do not use the Apps Script `/dev` test URL.

## Publisher installation flow

1. A publisher creates an account with an email address and password, or signs in to an existing account.
2. If the password is forgotten, the sign-in screen's **Forgot password?** control asks Firebase to email a reset link.
3. A publisher enters their canonical website address.
4. Envizion generates a unique verification meta tag.
5. The publisher pastes that line into the `<head>` of the homepage `index.html` and publishes the change.
6. Envizion checks the public HTTPS homepage through Apps Script. This is the required website test.
7. After the test succeeds, the publisher completes one Stripe Checkout payment of AUD $0.50. This is a one-time payment; there is no monthly or yearly subscription.
8. Once payment is confirmed, the publisher can enable the service and copy the generated integration script into their shared website template.

Example verification line:

```html
<meta name="envizion-verification" content="envizion-site-verification-UNIQUE_TOKEN">
```

The generated installation tag includes the published widget URL and the Apps Script Web App URL. Paste that one tag into the shared header/footer template so it appears across pages using that template. Independent static HTML pages need the tag on each page unless a supported repository integration is added later.

## Visitor experience

- Ad-block detection is a browser-side heuristic, not proof. Cosmetic filters, privacy extensions, network rules, browser settings, and script blockers can produce false positives or false negatives.
- The default policy allows three detected visits and displays a dismissible warning after the configured delay (60 seconds by default).
- The `strict` policy immediately covers the publisher page with a plain white screen when the widget detects an ad blocker. It displays “Ad blocker is on and it has corrupted the page,” offers a recheck button, and periodically checks again; when the blocker is no longer detected, the page reloads.
- After the grace visits, `alternative` and `restricted` policies show a publisher notice with a recheck action. `open` is warning-only and never restricts access.
- Global Privacy Control and Do Not Track signals bypass advertising and Envizion's enforcement flow.
- The grace counter is stored locally in each visitor's browser. It is not cross-device or fraud-proof.
- The widget retrieves only public settings for the verified hostname through the Apps Script bridge.
- The publisher dashboard creates a Stripe Checkout Session server-side for exactly AUD $0.50 (50 cents AUD) in payment mode. Apps Script confirms that the completed session belongs to the signed-in Firebase account and matches the exact amount and currency before granting access.

The integration does not disable, evade, conceal itself from, or rewrite browser ad-blocking/privacy controls. If the widget itself is blocked, it cannot run or show a message.

## Scope and current limitations

- Firebase owns authentication and password-reset emails; Apps Script owns the publisher site list and configuration.
- Stripe Checkout is created by Apps Script after a publisher passes the website ownership test. A successful payment grants one-time account access with no renewal or subscription.
- Central visitor analytics are not yet collected; the dashboard currently reports zero totals and clearly labels analytics as unavailable.
- Automatic GitHub installation is not enabled. The available publisher setup is manual copy/paste of the single script tag.
- No Cloudflare Worker, D1 database, proxy, DNS change, or origin change is required for this Firebase + Apps Script architecture.

## Data and security notes

- Do not store plaintext passwords. Firebase Authentication handles password storage and reset flows.
- Do not ask publishers for their Stripe login, bank details, card data, or secret API keys. Keep checkout on Stripe-hosted pages.
- The Google Sheet is owned by the account that deploys the Apps Script. Restrict access to that spreadsheet in Google Drive.
- The Apps Script URL is public by design; requests that modify publisher data must include a valid Firebase ID token. Public reads are limited to the enabled widget configuration for a hostname.

## One-time payment and admin setup

1. In Google Apps Script, open **Project Settings → Script Properties** and add `STRIPE_SECRET_KEY`. The key must have permission to create and read **Checkout Sessions**. Keep it in Script Properties; never put it in `index.html` or `admin.html`.
2. Optionally add `PUBLIC_APP_URL` with the published app URL, for example `https://envizion.work/envizion-ads/`. If omitted, that URL is used by default.
3. The publisher flow is enforced by Apps Script: sign in, register a website, complete the ownership test, then start checkout. The server creates a Stripe Checkout Session for exactly 50 cents AUD (`amount=50`, `currency=aud`, `mode=payment`) and confirms those values before granting one-time access.
4. No Payment Link, monthly price, yearly price, subscription product, or hourly subscription sync is used. Access is stored against the Firebase account after Stripe confirms the successful payment. Any recurring subscriptions created before this change are separate Stripe subscriptions and are not automatically canceled by this code.
5. **Redeploy** the Apps Script web app (**Deploy → Manage deployments → Edit → New version**) after pasting the updated `Code.gs`.
6. **Admin:** open `admin.html` and sign in with Google using the account set as `ADMIN_EMAIL` at the top of `Code.gs`. The admin page can grant or revoke one-time access manually.
