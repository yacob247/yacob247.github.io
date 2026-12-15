# Web-Annoyance Suite — publisher-controlled website services

Web-Annoyance Suite is configured by the **publisher or developer**, not by each visitor. The publisher adds a website they own or manage, completes the one-time ownership check, selects services, and installs the visitor runtime. Visitors do not submit URLs, verify domains, create Envizion accounts or configure browser protections.

## Service roles

| # | Service | Runs as | Publisher-controlled behaviour |
|---|---|---|---|
| 1 | Resource Governor | Visitor runtime | Manages selected timers, animation scheduling and WebGL context limits on eligible visitor pages. |
| 2 | Behavior Firewall | Visitor runtime | Helps preserve normal navigation, scrolling, clipboard and browser interactions on eligible visitor pages. |
| 3 | Human Attestation | Publisher backend | Token issuance and one-time redemption must be connected to the publisher's own protected server action. |
| 4 | Link Resilience | Publisher workflow | Archive/resolver service used to create resilient links; it does not automatically rewrite every visitor page. |
| 5 | Price Auditor | Publisher monitoring | Scheduled price and offer checks configured through the publisher's watchlist. |

## One-time visitor runtime installation

Resource Governor and Behavior Firewall share one root-scoped publisher service worker. The publisher performs the following installation once for each website origin:

1. In the portal, add the website, complete the publisher ownership check, and select Resource Governor and/or Behavior Firewall.
2. Download `was-domain-governor-sw.js` and upload it to the website root.
3. Upload the selected runtime files to that same root:
   - `was-resource-governor.js` for Resource Governor.
   - `was-behavior-firewall.js` for Behavior Firewall.
4. Copy the generated publisher installation code into the root `index.html` inside `<head>`.
5. Visit the HTTPS homepage once so the service worker can install and claim its `/` scope.

After activation, the service worker injects the selected browser services into same-origin HTML navigations in its scope. Every visitor to those pages receives the publisher's selected runtime automatically. Visitors do not install a bookmarklet or open pages through a proxy.

The registration URL carries the selected visitor-service list. If the publisher later changes those selections, regenerate the installation code and update the registration snippet on the website. The two runtime files themselves can remain in place.

## Scope and existing service workers

- The runtime covers same-origin HTML documents under the installed origin and scope. It does not cover other subdomains or third-party iframe documents.
- Static assets, API requests and non-HTML responses are not transformed.
- A restrictive Content Security Policy may block the injected runtime scripts.
- An existing unrelated root-scoped service worker must be integrated, never replaced.
- A more-specific nested service worker controls its own pages and must call the publisher transform from its own fetch handler.

For a nested worker, the adapter must be imported **inside the service-worker script**, not from page JavaScript:

```js
self.WAS_PUBLISHER_SERVICES = ["governor", "firewall"]; // only selected services
self.WAS_RG_LIBRARY_ONLY = true;
importScripts("/was-domain-governor-sw.js");

// Inside the existing navigation fetch handler:
const response = await fetch(event.request);
return await self.WASPublisherTransform(response, event.request);
```

Do not add a second fetch handler that competes with the existing one. Merge the transform into the existing navigation handler. The Envizion repository's restored COI service workers are intentionally left untouched and therefore still require a separate adapter integration for their more-specific scopes.

## Publisher-only integrations

- **Human Attestation:** use the client library from the publisher website and redeem tokens on the publisher's backend. Never place `REDEEM_KEY` in browser code.
- **Link Resilience:** configure the Worker and D1 archive/resolver workflow, then provide resilient links or archive actions where appropriate.
- **Price Auditor:** configure the Google Sheets Watchlist and scheduled Apps Script checks. It monitors publisher-selected product URLs; it is not a visitor page script.

## Build

From this directory, run:

```sh
node build.js
```

The build regenerates the two standalone Cloudflare Worker proxy files and Human Attestation Apps Script bundle, and synchronises the `was-resource-governor.js` and `was-behavior-firewall.js` visitor runtime downloads inside this BAST directory.
