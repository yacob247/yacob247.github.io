# 3 · Human & Reputation Attestation (Google Apps Script)
Privacy: the issuer signs a *blinded* value (RSA-FDH blind signatures, Chaum). It can never link a token you later spend to your issuance request, and tokens contain no fingerprint. Each token is one-time (double-spend rejected).

**Deploy (5 min, free):**
1. Open `generate-key.html` locally → *Generate* → copy the JSON (never share it).
2. Google Sheets → new sheet → **Extensions ▸ Apps Script**. Paste `apps-script/Code.gs` (replace everything).
3. ⚙ Project Settings → **Script Properties**: add `KEY_JWK` (the JSON) and `REDEEM_KEY` (a long random string).
4. **Deploy ▸ New deployment ▸ Web app**: Execute as *Me*, Access *Anyone*. Copy the `/exec` URL.
5. Open `demo.html`, paste the URL, **Get token**, **Verify**.

**On your site:** `<script src="client.js"></script>` (or `ISSUER_URL?a=client.js`), then `HumanAttest.configure({issuer})`, `const token = await HumanAttest.getToken()`; send it to your backend, which POSTs `{"a":"redeem","token":"…","key":REDEEM_KEY}` (text/plain) to the issuer. `valid:true` ⇒ accept; spent tokens return `already spent`.
Tuning (top of Code.gs): `POW_BITS` (cost to mint), `BATCH`, `DAILY_CAP`. Apps Script can't see IPs, so the cap is global.
