# 7 - Plugins

A home for optional third-party API integrations that extend the Web-Annoyance Suite.

## Existing infrastructure

This folder is a client-side plugin catalogue and connector framework. It does **not** create another Cloudflare Worker, D1 database, or Google Apps Script project.

The parent suite already has:
- Firebase Google sign-in in the main portal.
- The existing Apps Script bridge and authenticated account API in ../Code.gs.
- The existing Cloudflare Workers for the six browser services.

Keep using those shared services. The main account backend currently accepts the actions listed in its privateAction_ router. A plugin connector must not assume that a new backend action exists until it has been added to that existing router.

## Files

- index.html - standalone plugin catalogue page.
- styles.css - catalogue styling.
- plugin-manager.js - loads the catalogue and runs local connector modules.
- catalog.json - the list of plugins. It starts empty until real integrations are added.
- manifest.schema.json - JSON schema for catalogue entries.
- connectors/template.js - safe starter file for a connector.
- connectors/README.md - instructions for adding each provider connector.

## Add a plugin

1. Copy connectors/template.js to connectors/<plugin-id>.js.
2. Implement the provider's connect, disconnect, and optional getStatus functions.
3. Add an entry to catalog.json. Its module path must be exactly ./connectors/<plugin-id>.js.
4. Open index.html and test the connection flow.

Use a short lowercase id containing letters, numbers, and hyphens. The module path is intentionally restricted to this local connectors folder; the catalogue cannot load arbitrary remote JavaScript.

## Authentication and secrets

- Never put API secrets, private keys, client secrets, or bearer tokens in catalog.json or source files.
- Do not commit real credentials to GitHub.
- Browser-only integrations should use provider-supported public OAuth flows (prefer Authorization Code with PKCE) or public APIs with suitable CORS support.
- If a provider requires a private server credential, add the required action to the **existing** Apps Script backend and store the credential in that existing project's Script Properties. Do not create a new Worker or backend for the plugin.
- plugin-manager.js only stores a local connected-state marker in this browser. It does not store API keys or OAuth tokens.

## Connector contract

Each connector is an ES module with:
- connect({ plugin, config, signal }) - start the provider connection and return { connected: true } after success.
- disconnect({ plugin }) - optional; revoke or clear the provider connection where supported.
- getStatus({ plugin }) - optional; return { connected: true|false }.

The config object comes from the plugin's publicConfig field in catalog.json. It is for non-secret settings only.

The catalogue starts empty intentionally. Add actual providers and their connector code when you are ready to connect them.
