# Web Suite Plugins

This folder contains optional browser-side JavaScript plugins for Web-Annoyance Suite. It is part of the existing publisher account, billing, website-verification and installation system.

## Existing infrastructure is reused

- Sign-in and identity: the existing Firebase Google sign-in in the Web Suite portal.
- Accounts, website records and entitlements: the existing Apps Script API and Google Sheets.
- Website ownership: the existing Publisher Websites registration and DNS TXT verification.
- Payments: the existing Stripe secret and subscription records in the main Web Suite Apps Script project.
- Installation: the existing generated publisher installation code. When Plugins is enabled, the same code includes the plugin loader tag.

No additional Firebase project, Apps Script project, Stripe account, Worker, D1 database or DNS process is created for plugins.

## Customer setup

1. Sign in to the Web Suite and add the publisher website.
2. Complete the existing DNS TXT ownership check.
3. Open Publisher Services and enable Plugins for that website.
4. Plugins are free during the account's existing 11-day trial. After the trial, the Plugins service is AUD $0.50 per month.
5. Open Installation, copy the generated publisher installation code and paste it into the website's shared header/template.
6. The generated loader checks the registered site ID, hostname, Plugins selection and current account entitlement through the existing Apps Script API. It loads the catalogue and plugin JavaScript only when the check succeeds.

The plugin loader is hosted at /BAST/web-suite/7-Plugins/plugin-loader.js. It does not require the publisher to upload another Worker or create another backend.

## Add a JavaScript plugin

1. Copy plugins/template.js to plugins/<plugin-id>.js.
2. Give the file a short lowercase ID, using letters, numbers and hyphens.
3. Add an entry to the plugins array in catalog.js. Example:

```js
{
  id: 'example-plugin',
  name: 'Example Plugin',
  description: 'A short explanation of what this plugin does.',
  version: '1.0.0',
  file: './plugins/example-plugin.js'
}
```

4. Commit the JavaScript file and catalogue change. The existing publisher installation tag loads the catalogue and then the listed plugins.

Each plugin is a normal browser JavaScript file. There are no connector wrappers, provider-specific connect/disconnect functions or remote JavaScript module paths. The loader accepts plugin files in this local plugins/ directory only.

## Security and compatibility

- Plugin code runs in the publisher website's page context and can access that page's DOM. Only list code that you own or trust.
- Never include private API keys, Stripe secrets, private keys, passwords or server credentials in browser JavaScript.
- If a plugin needs a private server credential, implement that operation in the existing trusted backend and expose it through an authenticated API action. Do not create a second backend for the plugin.
- The loader validates the site and active Plugins entitlement on page load. If the DNS-verified site is not selected for Plugins, or the account entitlement is inactive, plugin files are not loaded.
- A restrictive Content Security Policy on the publisher website must allow scripts from https://envizion.work and the existing Apps Script endpoint used for the entitlement check.
- Test each plugin on a staging page before enabling it on a live publisher website.

## Billing implementation

The Plugins service uses the existing WAS_STRIPE_SECRET_KEY Script Property and the existing Payments and Entitlements sheets. The existing Apps Script creates a Stripe Checkout Session for a recurring AUD 50-cent monthly price and verifies the returned session and subscription before recording access. No new Stripe Payment Link is needed. The optional WAS_PUBLIC_APP_URL Script Property can override the default Web Suite return URL.
