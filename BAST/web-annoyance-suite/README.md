# Web-Annoyance Suite — free-tier, no servers, no extensions

Everything runs on **Cloudflare Workers / D1 (free, no card)** or **Google Apps Script (free)**. Nothing to host, nothing to pay.

| # | Folder | Runs on | What it does |
|---|--------|---------|--------------|
| 1 | `1-resource-governor` | Cloudflare Worker | "Clean lens" proxy that injects a runtime budgeter: suspends hidden-tab timers, caps fps under load, reclaims WebGL contexts |
| 2 | `2-behavior-firewall` | Cloudflare Worker | Same proxy, injects a firewall: no history trapping, scrolljacking, copy/right-click/Ctrl+F locks, popunders, app-launch protocols |
| 3 | `3-human-attestation` | Google Apps Script | Blind-signature (Chaum RSA-FDH) tokens: prove "not a bot" without fingerprints or CAPTCHAs; one-time redemption |
| 4 | `4-link-resilience` | Cloudflare Worker + D1 | Content-addressed snapshots, integrity-verified viewer, `/r?u=` resolver (live → snapshot → Wayback) |
| 5 | `5-price-auditor` | Google Sheet + Apps Script | Fetches products as 6 personas on a schedule; flags context pricing, repeat-visit hikes, fake "was" prices, fake scarcity, resetting timers |

Each folder has its own README with the exact paste-and-click steps (dashboard only; wrangler optional).
`node build.js` regenerates `worker.js` (1, 2) and `Code.gs` (3) from sources.

## Honest limits
- **1 & 2 only protect pages opened through your Worker URL** (bookmarklet provided). Without an extension, no site can be governed otherwise. Proxying suits articles/blogs/news; web apps that need cookies/logins or call their own APIs will break, and some sites block Cloudflare IPs.
- **3** can't see client IPs on Apps Script, so abuse resistance is proof-of-work + a global daily cap. Sites redeem tokens server-side with your `REDEEM_KEY`.
- **4** stores ≤1.4 MB (compressed) per page; private by default; don't archive logged-in pages.
- **5** fetches raw HTML: prices rendered only by JavaScript show as "no-price". All personas share Google's IP, so differences you see come from headers/cookies, not location.
- Free-tier ceilings: Workers 100k requests/day, D1 5 GB, Apps Script ~20k fetches/day and 6 min/run (the auditor resumes automatically).
