# Technical limits and capability boundaries

| Requested capability | BAST implementation | Browser/platform boundary |
|---|---|---|
| CPU/GPU/RAM governor | Long Task, JS heap (when exposed), DOM and third-party-origin observations; user can discard the active tab | Extensions cannot assign hard CPU/GPU/memory quotas to another origin or kill an individual site's script process. Tab discard is a browser-managed action, not a resource quota. |
| Scroll and interaction firewall | Optional scroll CSS normalisation; best-effort capture-phase restoration of context-menu, copy and selection events | A page can use other mechanisms, browser APIs do not expose a universal event firewall, and CSS cannot neutralise every custom scroll engine. |
| History protection | Main-world observer detects rapid History API pushState calls | The extension does not falsify history entries or override browser Back/Forward. It reports pressure instead of silently rewriting navigation. |
| CDN/bot-defence compatibility | Local third-party resource-origin diagnostic | No TLS/JA4/canvas/WebGL spoofing, CAPTCHA bypass, stealth scraping or access-control evasion. A site operator must provide a legitimate verification integration. |
| Local archives | User-triggered sanitised HTML snapshots and manual recovery links after observed navigation errors | No complete offline mirror of scripts, images, cross-origin frames, DRM streams, private app state or authenticated APIs. |
| Price integrity | User-selected visible text plus a confirmed numeric amount, timestamped and compared with previous observations | Generic websites do not expose a trustworthy universal product/price schema. A change is not proof of personalised or deceptive pricing. |
| Privacy-preserving attestation | Readiness contract and documented integration safeguards | A valid credential requires a cooperating relying party, verifier, protocol and public specification. BAST cannot prove a user is human on arbitrary sites. |

## Why no hard resource kill switch?

Browser extensions are sandboxed by the browser. They can observe selected performance entries, manage tabs with user consent and apply limited document-level policies. They do not own the renderer process scheduler and cannot reliably stop an arbitrary site's GPU queue or allocate a strict per-origin memory cap. Presenting an advisory signal as a hard governor would be misleading and could destabilise legitimate sites.

## Future integration gates

Before implementing a deeper capability, define browser API support, user consent and per-origin scope, threat model, false-positive recovery and tests on representative sites. Never introduce stealth, credential interception, automatic form capture or anti-abuse evasion as a shortcut.
