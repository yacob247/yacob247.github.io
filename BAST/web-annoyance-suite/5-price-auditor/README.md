# 5 · Price & Offer Integrity Auditor (Google Sheet + Apps Script)
**Deploy (3 min, free):** new Google Sheet → **Extensions ▸ Apps Script** → paste `Code.gs` → save → reload the sheet.
Menu **Price Auditor**: *1. Set up sheets* → add product URLs to **Watchlist** → *2. Check now* → *3. Install schedule (every 6 h)*. Authorise when asked. Flags are emailed to you (Gmail quota: 100/day) and written to **Flags**; **Summary** shows last/min/max per product; **History** keeps every observation.

**Personas per check:** desktop-direct (baseline) · mobile · search-referral · ad-click (utm+gclid) · other-locale (de-DE) · returning ×3 (cookie jar).
**Flags:** `context-pricing` · `repeat-visit-escalation` · `price-increase` / `price-drop` / `new-low` (vs 7-day median, threshold per row) · `unverified-was-price` (needs ≥4 checks over ≥7 days) · `static-scarcity` · `countdown-reset`.
Reads JSON-LD, meta tags, then text heuristics. Pages that render prices only with JavaScript show `no-price`. Be polite: 6-hour cadence, 20–40 products is comfortable within Apps Script limits (it resumes automatically if a run hits the 6-minute cap).
