# BAST — Complete System Collection and Integrated Engineering Specification

**Full name:** Browser Autonomy & Stability Technologies  
**Short name:** BAST  
**Release target:** Chromium Manifest V3 integrated extension  
**Operating principle:** one installed extension, one shared website bridge, one coordinator and one control centre.

This is the compiled master document for the entire collection. The individual source files under `background/`, `content/`, `modules/`, `integrations/` and `ui/` implement the initial platform. This document preserves the original problem catalogue and defines how the systems work together, what is live in release 0.1, and what requires browser-vendor or website cooperation.

---

## Part I — Deep systemic annoyances beyond simple DOM blockers

### 1. Silent background CPU/GPU and memory drain
Heavy single-page applications, unthrottled WebGL/Canvas loops, bloated telemetry scripts and runaway background tabs can consume resources and increase heat even when a tab is not visible. The key problem is not merely a slow page; it is an absence of transparent per-origin resource accountability.

### 2. Hijacked browser mechanics: scrolljacking and history pollution
Some sites replace ordinary scrolling with custom motion, repeatedly manipulate History API state, or intercept context menus, copying and text selection. This can make normal browser controls unreliable and reduce the user's ability to leave, inspect or use content.

### 3. Hostile CDN and bot-defence fingerprinting
Edge firewalls and anti-abuse systems may challenge or reject legitimate privacy tools, VPN users or automated accessibility/testing tools. Fingerprint-based systems may consider canvas, WebGL, TLS characteristics and behavioural signals. BAST's role is diagnosis and legitimate integration—not deception or bypass.

### 4. Link rot and ephemeral knowledge
References can become unavailable because a domain expires, a page is removed, a social post disappears or a site changes its route. A useful resilience layer needs user-controlled preservation, integrity metadata and a clear distinction between a live page and a saved historical copy.

### 5. Platform lock-in and walled-garden format traps
Some content is tied to proprietary applications, export-restricted formats or DRM-controlled media. BAST can document ownership and portability problems and preserve ordinary web pages the user is permitted to save. It must not defeat DRM or access controls.

### 6. Dynamic pricing and inventory theatre
Prices, offers and availability can vary between sessions or change after a promotion expires. A trustworthy audit needs dated observations, comparable item identity, currency, terms and clear evidence—not a guess based on one screen.

---

## Part II — Required systems and their shared integration

### A. Integrated browser core
All modules share the same extension identity and configuration store. The service worker coordinates messages, the content bridge interacts with the currently loaded website, and the popup is the common control surface. Site controls are keyed by origin and are explicitly enabled by the user.

**Live in 0.1:** Manifest V3 extension scaffold, content bridge on ordinary HTTP/HTTPS pages, shared service worker, per-origin settings and dashboard.

**Not in scope:** browser-internal pages, extension stores, built-in PDF viewers, pages where the browser refuses extension access, or sites for which the user has not granted host access.

### B. True resource and tab-tax governor
**Problem coverage:** background CPU use, long main-thread tasks, memory pressure, excessive DOM growth and third-party resource proliferation.

**0.1 implementation:** sample Long Tasks and resource timing in the page; collect Chromium's approximate `performance.memory` value when available; count DOM nodes and unique third-party origins; score the resulting page-level signals; expose a user-triggered tab discard action.

**Designed extension points:** trend history, tab comparisons, per-origin warning thresholds and a user-selected policy for when a tab should be suggested for discard.

**Hard boundary:** a normal extension cannot impose a strict per-origin CPU scheduler budget, GPU command budget or memory quota on an arbitrary renderer. It cannot reliably kill a rogue site's individual JavaScript loop. Browser-managed tab discard or closing a tab is not the same as a true process governor. The interface must call this advisory until browser APIs provide enforceable quotas.

### C. Browser-behaviour firewall
**Problem coverage:** scroll hijacking, right-click suppression, copy/cut suppression, text-selection suppression and repeated History API pushes.

**0.1 implementation:** per-origin opt-in CSS normalisation; capture-phase event handling to stop site handlers from suppressing context menu, copy/cut and selection events; a main-world observer that detects unusually frequent `history.pushState` calls and reports pressure.

**Designed extension points:** configurable rules by origin, exceptions for web applications that rely on custom interactions, a reviewable event log and compatibility tests.

**Hard boundary:** this is best effort, not a browser-level firewall. Sites can use alternative mechanisms, the browser may restrict injection, and BAST does not take over Ctrl+F or Back/Forward shortcuts. A page that traps navigation should be reported, not silently rewritten by BAST.

### D. CDN, privacy and bot-defence diagnostics
**Problem coverage:** third-party dependencies, legitimate privacy-tool compatibility and opaque security challenges.

**0.1 implementation:** identify third-party resource origins from page Performance APIs and display them as local diagnostic signals.

**Designed extension points:** explain which resources failed, distinguish a browser permission problem from a site challenge, and provide an opt-in integration endpoint for site operators.

**Hard boundary:** no TLS/JA4 spoofing, canvas/WebGL fingerprint spoofing, forged gestures, CAPTCHA solving, stealth scraping or circumvention of access control. A site owner must provide a legitimate authentication or anti-abuse verification mechanism for an automated client.

### E. Automatic archive and link-resilience engine
**Problem coverage:** expired links, removed references and changed pages.

**0.1 implementation:** capture a page only when the user asks. Remove scripts, forms, frames, embedded objects, inline event handlers, style attributes and external resource references. Store a bounded snapshot locally. When a navigation error is observed, compare the failed destination with links in saved snapshots and show a manual recovery entry.

**Designed extension points:** preview-before-save, content hashes, visible capture timestamps, retention and delete controls, explicit export, and archive indexes.

**Hard boundary:** the initial system does not create a complete offline mirror. It will not preserve authenticated application state, hidden page data, cross-origin frames, external assets, DRM streams or script-driven interactions. A static snapshot is labelled as a historical copy, not a live authoritative page.

### F. Price and offer integrity auditor
**Problem coverage:** changed prices and terms, expired discounts and inconsistent offer presentation.

**0.1 implementation:** the user selects visible text, confirms an item name and numeric amount, and saves a dated local observation. Later captures for the same site/item/currency are compared to show the observed delta.

**Designed extension points:** structured product data from cooperating merchants, tax/shipping/term fields, stock status and comparison across sessions or explicitly selected locations.

**Hard boundary:** generic pages do not expose a trustworthy universal schema. The extension must not infer discriminatory intent or call a price difference proof of personalised pricing. No automated checkout or purchase actions are included.

### G. Privacy-preserving human/reputation attestation
**Problem coverage:** legitimate users being forced into repetitive anti-abuse challenges and privacy-hostile fingerprinting.

**0.1 implementation:** a documented integration-readiness module and safeguards. It does not claim to authenticate a human.

**Required future protocol:** a participating relying party, published challenge format, verifier, key lifecycle, origin binding, expiration, revocation plan, privacy analysis and independent security review. Any proof must be voluntary, purpose-limited and user-approved.

**Hard boundary:** no fake human proofs, CAPTCHA bypass or impersonation. A credential should prove only the property that its issuer and verifier actually establish.

### H. Envizion Ads integration
Envizion Ads is included as a directory inside BAST using the exact same Git blobs as the existing root `envizion-ads/` project. A page adapter exposes a small event contract so a participating Envizion component can request BAST status or consume runtime status events. The existing Envizion Ads source is not modified in this release.

The original `/envizion-ads/` location remains in the repository to preserve the currently published site route. The copy inside `/BAST/envizion-ads/` is byte-for-byte the same Git blob content, not a second modified implementation.

---

## Part III — Shared operating flow

1. The browser loads an HTTP/HTTPS page for which the user has granted BAST site access.
2. The content bridge starts in the isolated extension world; an optional minimal page-world observer reports History API pressure.
3. The bridge sends small local metric summaries to the service worker. It does not transmit browsing telemetry to a server.
4. The service worker resolves the origin's settings and returns them to the content bridge.
5. The user can enable or disable the behaviour protections for that origin.
6. A user can explicitly request an archive capture or start a price-element picker.
7. The service worker validates the request, applies local size and URL restrictions, and writes the record to extension storage.
8. The popup reads the shared state and shows performance, protection settings, snapshots, failures, price history and attestation readiness.

No module operates as an unrelated application. They share the same origin identity, message channel, storage area and user-facing control centre.

---

## Part IV — Repository map

- `manifest.json`: extension permissions, page matching, background and popup registration.
- `background/service-worker.js`: shared command router, local storage and browser navigation events.
- `content/bridge.js`: page telemetry, per-origin protections, user-driven page capture and price selection.
- `content/page-bridge.js`: minimal main-world History API pressure observer.
- `modules/resource-governor.js`: runtime pressure scoring.
- `modules/behavior-firewall.js`: safe policy defaults and validation.
- `modules/archive-engine.js`: URL and snapshot validation.
- `modules/price-integrity.js`: amount normalisation and observation comparison.
- `modules/attestation.js`: honest readiness state and integration safeguards.
- `integrations/envizion-ads-bridge.js`: optional page-event adapter.
- `ui/popup.*`: single integrated control centre.
- `ui/archive-viewer.*`: isolated, script-disabled local snapshot viewer.
- `docs/`: installation, privacy, roadmap and technical limits.
- `tests/core.test.js`: pure module tests.

## Part V — Release gates

A capability is not marked complete merely because a folder exists. Each future subsystem must include working code, permission rationale, failure handling, privacy documentation, automated tests and manual browser compatibility tests. Features that require browser-vendor APIs or website-owner cooperation remain clearly labelled as integration-required until those dependencies exist.

**Current status:** integrated 0.1 foundation committed on the BAST working branch. The platform is installable in principle after repository checkout, but it must still be validated in a real Chrome/Edge profile and hardened through the 0.2 test plan.
