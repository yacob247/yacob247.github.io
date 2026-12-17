# WAS Browser Resource Governor

An optional Manifest V3 companion for Chrome and Microsoft Edge. It coordinates the existing Resource Governor runtime across supported HTTP/HTTPS tabs.

## Install for local testing

1. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge.
2. Enable Developer mode.
3. Choose **Load unpacked**.
4. Select this `6-browser-resource-governor` folder.
5. Open the extension popup and choose **Enable Governor**.
6. Review and grant the requested HTTP/HTTPS website access.

The extension injects the same `governor.js` runtime at document start on future navigations and into currently open supported tabs. Browser-internal pages, extension pages and restricted URLs are skipped.

## What it coordinates

- Uses tab activation and browser-window focus to identify the foreground tab.
- Receives a small, page-local pressure estimate from each injected runtime.
- Combines recent reports in the extension service worker and broadcasts a shared pressure level.
- Gives foreground work a larger cooperative time slice; background tabs receive smaller slices and stronger timer/frame throttling.
- Offers `window.WASResourceGovernor.scheduleChunked(step, options)` to code that deliberately cooperates with chunking.

A cooperative task's `step(context)` callback should perform a small unit of work and return `true` when complete or `false` when it needs another slice. The context supplies `timeRemaining()`, `shouldYield()`, `deadline` and `pressure`. A synchronous callback cannot be interrupted after it starts.

## Important limits

This is not an operating-system resource manager. Ordinary extensions and webpage JavaScript do not receive a reliable cross-browser total CPU/GPU utilisation meter, and cannot pre-empt arbitrary code inside unrelated pages. The combined pressure score is an estimate based on injected pages' long tasks, event-loop delays and (where Chromium exposes it) JavaScript heap information. It is not a measurement in CPU percentages or GPU percentages.

The Governor can reduce work only where the runtime can observe and regulate it: timers, animation callbacks, WebGL context counts and tasks explicitly scheduled through the cooperative API. It does not guarantee that every third-party page will become faster, and some sites may behave differently when timers or animation frames are throttled.

## Privacy and server boundaries

Telemetry is kept in the extension service worker's memory and is not uploaded. The extension does not collect page URLs, page text, form contents or browsing history. Website permission is optional and requested only when the user enables the feature.

The existing Apps Script backend remains responsible for authenticated account actions, billing, publisher site verification and entitlements. This extension does not contain Apps Script credentials, Firebase private keys, Stripe secrets or server-side account logic.

The browser runtime must execute on the user's device and can be inspected by that user. Apps Script protects server-side logic and secrets, but cannot make client-side JavaScript invisible. Keep valuable private business logic and credentials on the server.

## Source relationship

`governor.js` is generated from `../1-resource-governor/governor.js` by the parent `build.js` script. Edit the canonical runtime, then run `node build.js` from `BAST/web-annoyance-suite`.
