# Envizion Ads

Envizion Ads is a publisher-installed advertising support and access-notice integration. Publisher websites are not routed through Envizion and are never proxied.

## Services used

- **Firebase Authentication** creates publisher accounts, signs users in, and sends forgotten-password emails. Envizion never stores readable passwords.
- **Google Apps Script** is the hosted data service for publisher website records, verification, settings, and public widget configuration. It automatically creates a Google Sheet owned by the Apps Script account on first use. No server or database needs to be administered.
- **Stripe** remains external. Publishers can enter their own Stripe Payment Link. Envizion does not collect Stripe passwords, bank information, card numbers, or secret Stripe keys.

This is a single flat folder: `index.html` (dashboard, styles, Firebase config, Apps Script client and app code), `widget.js` (publisher script), `Code.gs` (pasted into Google Apps Script).

## One-time setup

### 1. Enable Firebase email/password accounts

In Firebase Console for project `envizionwork`:

1. Open **Authentication → Sign-in method**.
2. Enable **Email/Password**.
3. Under **Authentication → Settings → Authorized domains**, add `yacob247.github.io`.
4. Save the changes.

The Firebase web configuration is in `index.html`. Its API key and app identifiers are public client configuration, not passwords or service-account credentials. Never add a service-account JSON file, private key, or account password to this repository.

### 2. Create the Apps Script data service

1. Open Google Apps Script and create a new standalone project.
2. Replace the contents of `Code.gs` with `Code.gs` from this repository.
3. (No other files are needed; `Bridge.html` is no longer used.)
4. Select **Deploy → New deployment → Web app**.
5. Set **Execute as** to your Google account and **Who has access** to **Anyone**.
6. Deploy and copy the Web App URL ending in `/exec`.

The script validates Firebase ID tokens by asking Firebase Authentication to look up the signed-in user. Only the account owner can list, change, verify, or remove that account's sites. The public widget request returns only non-sensitive settings for a verified and enabled hostname.

The first authenticated request creates an `Envizion Ads Publisher Data` spreadsheet in the Google account that owns the Apps Script deployment. The spreadsheet stores website settings and a basic audit log, not user passwords or payment credentials.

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
6. Envizion checks the public HTTPS homepage through Apps Script.
7. Once verified, the publisher copies the generated integration script into their shared website template.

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
- A publisher-provided Stripe Payment Link opens the publisher's own checkout. A payment link alone does not verify payment or automatically unlock access.

The integration does not disable, evade, conceal itself from, or rewrite browser ad-blocking/privacy controls. If the widget itself is blocked, it cannot run or show a message.

## Scope and current limitations

- Firebase owns authentication and password-reset emails; Apps Script owns the publisher site list and configuration.
- Stripe is only linked through the publisher's external payment URL. Payments are confirmed on the success page and re-checked hourly (see Billing setup).
- Central visitor analytics are not yet collected; the dashboard currently reports zero totals and clearly labels analytics as unavailable.
- Automatic GitHub installation is not enabled. The available publisher setup is manual copy/paste of the single script tag.
- No Cloudflare Worker, D1 database, proxy, DNS change, or origin change is required for this Firebase + Apps Script architecture.

## Data and security notes

- Do not store plaintext passwords. Firebase Authentication handles password storage and reset flows.
- Do not ask publishers for their Stripe login, bank details, card data, or secret API keys. Keep checkout on Stripe-hosted pages.
- The Google Sheet is owned by the account that deploys the Apps Script. Restrict access to that spreadsheet in Google Drive.
- The Apps Script URL is public by design; requests that modify publisher data must include a valid Firebase ID token. Public reads are limited to the enabled widget configuration for a hostname.

## Billing and admin setup

1. **No Stripe key needed.** With only Payment Links, a completed payment is recorded as *pending*. Open `admin.html` → Users & subscriptions, check the payment in your Stripe dashboard (the email matches), and click **Grant plan**. (Optional later: add `STRIPE_SECRET_KEY` in Script properties for automatic confirmation.)
2. **Payment Links:** in `index.html` put one Stripe Payment Link per plan in `ENVIZION_PAYMENT_LINKS`. In each link choose **After payment → Don't show confirmation page → Redirect** to `https://YOUR-SITE/?session_id={CHECKOUT_SESSION_ID}#/payment-success`.
3. **Background sync:** only needed if you add a Stripe key (then run `installTriggers` once). Skip it otherwise.
4. **Redeploy** the Apps Script web app (**Deploy → Manage deployments → Edit → New version**) after pasting the new `Code.gs`.
5. **Admin:** open `admin.html` and sign in with Google using `yacob13579@gmail.com` (the only admin, set as `ADMIN_EMAIL` at the top of `Code.gs`; password sign-in is not accepted).
