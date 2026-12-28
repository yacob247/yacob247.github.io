/* HumanAttest client: blind-signature (RSA-FDH, Chaum) anti-abuse tokens.
 * The issuer signs a BLINDED value, so it can never link a spent token back to the issuance request,
 * and the token carries no browser fingerprint. Usage:
 *   <script src="client.js"></script>
 *   HumanAttest.configure({ issuer: 'https://script.google.com/macros/s/XXXX/exec' });
 *   const token = await HumanAttest.getToken();   // send to your server, which calls the issuer's "redeem"
 */
(function (g) {
  'use strict';
  const enc = new TextEncoder();
  const hex = (u) => Array.from(u, (b) => b.toString(16).padStart(2, '0')).join('');
  const unhex = (h) => { if (h.length % 2) h = '0' + h; const u = new Uint8Array(h.length / 2); for (let i = 0; i < u.length; i++) u[i] = parseInt(h.substr(2 * i, 2), 16); return u; };
  const big = (h) => BigInt('0x' + (h || '0'));
  const b64u = (u) => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  function modPow(b, e, m) { let r = 1n; b %= m; while (e > 0n) { if (e & 1n) r = (r * b) % m; e >>= 1n; b = (b * b) % m; } return r; }
  function gcd(a, b) { while (b) [a, b] = [b, a % b]; return a; }
  function modInv(a, m) { let [r0, r1, t0, t1] = [m, a % m, 0n, 1n]; while (r1) { const q = r0 / r1; [r0, r1] = [r1, r0 - q * r1]; [t0, t1] = [t1, t0 - q * t1]; } if (r0 !== 1n) throw new Error('no inverse'); return ((t0 % m) + m) % m; }
  function randBelow(n) { const u = new Uint8Array(Math.ceil(n.toString(16).length / 2) + 8); g.crypto.getRandomValues(u); return big(hex(u)) % n; }
  const u32 = (i) => new Uint8Array([i >>> 24, (i >>> 16) & 255, (i >>> 8) & 255, i & 255]);
  function cat(...a) { const o = new Uint8Array(a.reduce((s, x) => s + x.length, 0)); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; }
  // Full-domain hash: SHA-256 counter-mode expansion to (|n| - 1) bytes. MUST match Code.gs fdh().
  async function fdh(msg, n) {
    const k = Math.ceil(n.toString(16).length / 2) - 1, out = new Uint8Array(k), pre = enc.encode('human-attest-v1');
    for (let off = 0, c = 0; off < k; c++) {
      const d = new Uint8Array(await g.crypto.subtle.digest('SHA-256', cat(pre, msg, u32(c))));
      const take = Math.min(32, k - off); out.set(d.subarray(0, take), off); off += take;
    }
    return big(hex(out));
  }
  function lzb(d) { let n = 0; for (const b of d) { if (b === 0) { n += 8; continue; } n += Math.clz32(b) - 24; break; } return n; }
  async function pow(seed, bits) {
    for (let n = 0; ; n++) {
      const d = new Uint8Array(await g.crypto.subtle.digest('SHA-256', enc.encode(seed + ':' + n)));
      if (lzb(d) >= bits) return n;
      if (n % 3000 === 2999) await new Promise((r) => setTimeout(r));
    }
  }

  const S = { issuer: null };
  function issuerUrl() {
    if (S.issuer) return S.issuer;
    const cs = g.document && g.document.currentScript;
    if (cs && cs.dataset && cs.dataset.issuer) return (S.issuer = cs.dataset.issuer);
    throw new Error('HumanAttest.configure({issuer}) not called');
  }
  const store = {
    get() { try { return JSON.parse(g.localStorage.getItem('ha1:' + issuerUrl()) || '[]'); } catch { return []; } },
    set(v) { try { g.localStorage.setItem('ha1:' + issuerUrl(), JSON.stringify(v)); } catch {} },
  };
  async function api(a, body) {
    const r = body === undefined
      ? await g.fetch(issuerUrl() + (issuerUrl().includes('?') ? '&' : '?') + 'a=' + a)
      : await g.fetch(issuerUrl(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ a }, body)) });
    const j = await r.json();
    if (j.error) throw new Error(j.error);
    return j;
  }

  async function refill() {
    const info = await api('key'), ch = await api('challenge');
    const n = big(info.n), e = big(info.e);
    const nonce = await pow(ch.seed, ch.bits);
    const items = [];
    for (let i = 0; i < info.batch; i++) {
      const msg = g.crypto.getRandomValues(new Uint8Array(32)), m = await fdh(msg, n);
      let r; do { r = randBelow(n); } while (r < 2n || gcd(r, n) !== 1n);
      items.push({ msg, r, blinded: ((m * modPow(r, e, n)) % n).toString(16) });
    }
    const { signed } = await api('issue', { seed: ch.seed, nonce, blinded: items.map((x) => x.blinded) });
    const pool = store.get();
    for (let i = 0; i < items.length; i++) {
      const sig = (big(signed[i]) * modInv(items[i].r, n)) % n;                 // unblind
      if (modPow(sig, e, n) === (await fdh(items[i].msg, n)))                  // verify before keeping
        pool.push({ m: hex(items[i].msg), s: sig.toString(16), k: info.kid });
    }
    store.set(pool);
    return pool.length;
  }

  g.HumanAttest = {
    configure(o) { S.issuer = o.issuer; },
    async getToken() {
      let pool = store.get();
      if (!pool.length) { await refill(); pool = store.get(); }
      if (!pool.length) throw new Error('issuer returned no valid tokens');
      const t = pool.shift(); store.set(pool);
      return 'ha1.' + b64u(enc.encode(JSON.stringify(t)));                      // one-time bearer token
    },
    count() { return store.get().length; },
    refill,
  };
})(typeof window !== 'undefined' ? window : globalThis);
