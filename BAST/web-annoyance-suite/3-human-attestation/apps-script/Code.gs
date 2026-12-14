/**
 * Human & Reputation Attestation — issuer/verifier on Google Apps Script (free, no server to run).
 * Setup: see README. Needs Script Property KEY_JWK (from generate-key.html). Bound to a Google Sheet (stores spent tokens).
 */
const CLIENT_JS = "/* HumanAttest client: blind-signature (RSA-FDH, Chaum) anti-abuse tokens.\n * The issuer signs a BLINDED value, so it can never link a spent token back to the issuance request,\n * and the token carries no browser fingerprint. Usage:\n *   <script src=\"client.js\"></script>\n *   HumanAttest.configure({ issuer: 'https://script.google.com/macros/s/XXXX/exec' });\n *   const token = await HumanAttest.getToken();   // send to your server, which calls the issuer's \"redeem\"\n */\n(function (g) {\n  'use strict';\n  const enc = new TextEncoder();\n  const hex = (u) => Array.from(u, (b) => b.toString(16).padStart(2, '0')).join('');\n  const unhex = (h) => { if (h.length % 2) h = '0' + h; const u = new Uint8Array(h.length / 2); for (let i = 0; i < u.length; i++) u[i] = parseInt(h.substr(2 * i, 2), 16); return u; };\n  const big = (h) => BigInt('0x' + (h || '0'));\n  const b64u = (u) => btoa(String.fromCharCode(...u)).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');\n  function modPow(b, e, m) { let r = 1n; b %= m; while (e > 0n) { if (e & 1n) r = (r * b) % m; e >>= 1n; b = (b * b) % m; } return r; }\n  function gcd(a, b) { while (b) [a, b] = [b, a % b]; return a; }\n  function modInv(a, m) { let [r0, r1, t0, t1] = [m, a % m, 0n, 1n]; while (r1) { const q = r0 / r1; [r0, r1] = [r1, r0 - q * r1]; [t0, t1] = [t1, t0 - q * t1]; } if (r0 !== 1n) throw new Error('no inverse'); return ((t0 % m) + m) % m; }\n  function randBelow(n) { const u = new Uint8Array(Math.ceil(n.toString(16).length / 2) + 8); g.crypto.getRandomValues(u); return big(hex(u)) % n; }\n  const u32 = (i) => new Uint8Array([i >>> 24, (i >>> 16) & 255, (i >>> 8) & 255, i & 255]);\n  function cat(...a) { const o = new Uint8Array(a.reduce((s, x) => s + x.length, 0)); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; }\n  // Full-domain hash: SHA-256 counter-mode expansion to (|n| - 1) bytes. MUST match Code.gs fdh().\n  async function fdh(msg, n) {\n    const k = Math.ceil(n.toString(16).length / 2) - 1, out = new Uint8Array(k), pre = enc.encode('human-attest-v1');\n    for (let off = 0, c = 0; off < k; c++) {\n      const d = new Uint8Array(await g.crypto.subtle.digest('SHA-256', cat(pre, msg, u32(c))));\n      const take = Math.min(32, k - off); out.set(d.subarray(0, take), off); off += take;\n    }\n    return big(hex(out));\n  }\n  function lzb(d) { let n = 0; for (const b of d) { if (b === 0) { n += 8; continue; } n += Math.clz32(b) - 24; break; } return n; }\n  async function pow(seed, bits) {\n    for (let n = 0; ; n++) {\n      const d = new Uint8Array(await g.crypto.subtle.digest('SHA-256', enc.encode(seed + ':' + n)));\n      if (lzb(d) >= bits) return n;\n      if (n % 3000 === 2999) await new Promise((r) => setTimeout(r));\n    }\n  }\n\n  const S = { issuer: null };\n  function issuerUrl() {\n    if (S.issuer) return S.issuer;\n    const cs = g.document && g.document.currentScript;\n    if (cs && cs.dataset && cs.dataset.issuer) return (S.issuer = cs.dataset.issuer);\n    throw new Error('HumanAttest.configure({issuer}) not called');\n  }\n  const store = {\n    get() { try { return JSON.parse(g.localStorage.getItem('ha1:' + issuerUrl()) || '[]'); } catch { return []; } },\n    set(v) { try { g.localStorage.setItem('ha1:' + issuerUrl(), JSON.stringify(v)); } catch {} },\n  };\n  async function api(a, body) {\n    const r = body === undefined\n      ? await g.fetch(issuerUrl() + (issuerUrl().includes('?') ? '&' : '?') + 'a=' + a)\n      : await g.fetch(issuerUrl(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ a }, body)) });\n    const j = await r.json();\n    if (j.error) throw new Error(j.error);\n    return j;\n  }\n\n  async function refill() {\n    const info = await api('key'), ch = await api('challenge');\n    const n = big(info.n), e = big(info.e);\n    const nonce = await pow(ch.seed, ch.bits);\n    const items = [];\n    for (let i = 0; i < info.batch; i++) {\n      const msg = g.crypto.getRandomValues(new Uint8Array(32)), m = await fdh(msg, n);\n      let r; do { r = randBelow(n); } while (r < 2n || gcd(r, n) !== 1n);\n      items.push({ msg, r, blinded: ((m * modPow(r, e, n)) % n).toString(16) });\n    }\n    const { signed } = await api('issue', { seed: ch.seed, nonce, blinded: items.map((x) => x.blinded) });\n    const pool = store.get();\n    for (let i = 0; i < items.length; i++) {\n      const sig = (big(signed[i]) * modInv(items[i].r, n)) % n;                 // unblind\n      if (modPow(sig, e, n) === (await fdh(items[i].msg, n)))                  // verify before keeping\n        pool.push({ m: hex(items[i].msg), s: sig.toString(16), k: info.kid });\n    }\n    store.set(pool);\n    return pool.length;\n  }\n\n  g.HumanAttest = {\n    configure(o) { S.issuer = o.issuer; },\n    async getToken() {\n      let pool = store.get();\n      if (!pool.length) { await refill(); pool = store.get(); }\n      if (!pool.length) throw new Error('issuer returned no valid tokens');\n      const t = pool.shift(); store.set(pool);\n      return 'ha1.' + b64u(enc.encode(JSON.stringify(t)));                      // one-time bearer token\n    },\n    count() { return store.get().length; },\n    refill,\n  };\n})(typeof window !== 'undefined' ? window : globalThis);\n";
const POW_BITS = 16;          // client must find a SHA-256 hash with this many leading zero bits (~0.5-3 s) per batch
const BATCH = 5;              // tokens per issuance
const DAILY_CAP = 2000;       // global tokens/day (Apps Script cannot see client IPs, so cap globally)
const FDH_PREFIX = 'human-attest-v1';

function doGet(e) {
  const a = (e && e.parameter && e.parameter.a) || 'info';
  if (a === 'client.js') return ContentService.createTextOutput(CLIENT_JS).setMimeType(ContentService.MimeType.JAVASCRIPT);
  if (a === 'key') return out(pubInfo());
  if (a === 'challenge') return out(challenge());
  return out({ ok: true, service: 'human-attestation', actions: ['key', 'challenge', 'client.js', 'POST issue|verify|redeem'] });
}
function doPost(e) {
  let b; try { b = JSON.parse(e.postData.contents); } catch (_) { return out({ error: 'bad json' }); }
  try {
    if (b.a === 'issue') return out(issue(b));
    if (b.a === 'verify') return out(verify(b, false));
    if (b.a === 'redeem') return out(verify(b, true));
    return out({ error: 'unknown action' });
  } catch (err) { return out({ error: String(err && err.message || err) }); }
}
const out = (o) => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);

// ---------- bytes / bigint helpers (Apps Script byte arrays are signed) ----------
const toSigned = (a) => a.map((b) => (b > 127 ? b - 256 : b));
const toUnsigned = (a) => Array.from(a, (b) => b & 255);
const sha256 = (arr) => toUnsigned(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, toSigned(arr)));
const ascii = (s) => Array.from(s, (c) => c.charCodeAt(0));
const hex = (a) => a.map((b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (h) => { if (h.length % 2) h = '0' + h; const o = []; for (let i = 0; i < h.length; i += 2) o.push(parseInt(h.substr(i, 2), 16)); return o; };
const big = (h) => BigInt('0x' + (h || '0'));
function b64uHex(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return hex(toUnsigned(Utilities.base64Decode(s))); }
function modPow(b, e, m) { let r = 1n; b %= m; while (e > 0n) { if (e & 1n) r = (r * b) % m; e >>= 1n; b = (b * b) % m; } return r; }
function fdh(msgBytes, n) {
  const k = Math.ceil(n.toString(16).length / 2) - 1, o = [];
  for (let c = 0; o.length < k; c++) {
    const d = sha256(ascii(FDH_PREFIX).concat(msgBytes, [(c >>> 24) & 255, (c >>> 16) & 255, (c >>> 8) & 255, c & 255]));
    for (const b of d) if (o.length < k) o.push(b);
  }
  return big(hex(o));
}
function lzb(d) { let n = 0; for (const b of d) { if (b === 0) { n += 8; continue; } n += Math.clz32(b) - 24; break; } return n; }

// ---------- key ----------
let _key;
function key() {
  if (_key) return _key;
  const raw = PropertiesService.getScriptProperties().getProperty('KEY_JWK');
  if (!raw) throw new Error('KEY_JWK script property missing');
  const j = JSON.parse(raw);
  _key = { n: b64uHex(j.n), e: b64uHex(j.e), p: b64uHex(j.p), q: b64uHex(j.q), dp: b64uHex(j.dp), dq: b64uHex(j.dq), qi: b64uHex(j.qi) };
  _key.kid = hex(sha256(ascii(_key.n))).slice(0, 16);
  return _key;
}
function pubInfo() { const k = key(); return { n: k.n, e: k.e, kid: k.kid, powBits: POW_BITS, batch: BATCH }; }
function signRaw(c) {                       // RSA private op with CRT (fast)
  const k = key(), p = big(k.p), q = big(k.q);
  const m1 = modPow(c % p, big(k.dp), p), m2 = modPow(c % q, big(k.dq), q);
  let h = (big(k.qi) * (((m1 - m2) % p) + p)) % p;
  return m2 + h * q;
}

// ---------- issuance ----------
function challenge() {
  const seed = Utilities.getUuid().replace(/-/g, '');
  CacheService.getScriptCache().put('c_' + seed, '1', 180);
  return { seed, bits: POW_BITS };
}
function issue(b) {
  const cache = CacheService.getScriptCache();
  if (!b.seed || cache.get('c_' + b.seed) !== '1') throw new Error('bad or expired challenge');
  cache.remove('c_' + b.seed);
  if (lzb(sha256(ascii(b.seed + ':' + b.nonce))) < POW_BITS) throw new Error('proof-of-work insufficient');
  if (!Array.isArray(b.blinded) || b.blinded.length < 1 || b.blinded.length > BATCH) throw new Error('bad batch');
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const props = PropertiesService.getScriptProperties();
    const day = 'cap_' + Utilities.formatDate(new Date(), 'UTC', 'yyyyMMdd');
    const used = Number(props.getProperty(day) || 0);
    if (used + b.blinded.length > DAILY_CAP) throw new Error('daily issuance cap reached');
    props.setProperty(day, String(used + b.blinded.length));
  } finally { lock.releaseLock(); }
  const n = big(key().n);
  const signed = b.blinded.map((h) => { const c = big(h); if (c <= 0n || c >= n) throw new Error('bad blinded value'); return signRaw(c).toString(16); });
  return { signed, kid: key().kid };
}

// ---------- verification / redemption ----------
function parseToken(b) {
  let t = b;
  if (b.token) { let s = String(b.token).replace(/^ha1\./, '').replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; t = JSON.parse(Utilities.newBlob(Utilities.base64Decode(s)).getDataAsString()); t = { msg: t.m, sig: t.s }; }
  return t;
}
function verify(b, spend) {
  const t = parseToken(b), k = key(), n = big(k.n);
  if (!t.msg || !t.sig) return { valid: false, reason: 'malformed' };
  const msg = unhex(t.msg);
  if (msg.length !== 32 || modPow(big(t.sig), big(k.e), n) !== fdh(msg, n)) return { valid: false, reason: 'bad signature' };
  if (!spend) return { valid: true, spent: spentHas(hex(sha256(msg))) };
  const rk = PropertiesService.getScriptProperties().getProperty('REDEEM_KEY');
  if (!rk || b.key !== rk) throw new Error('REDEEM_KEY required');
  const id = hex(sha256(msg)), lock = LockService.getScriptLock(); lock.waitLock(20000);
  try { if (spentHas(id)) return { valid: false, reason: 'already spent' }; spentAdd(id); } finally { lock.releaseLock(); }
  return { valid: true, spent: true };
}
function spentSheet() { const ss = SpreadsheetApp.getActiveSpreadsheet(); return ss.getSheetByName('spent') || ss.insertSheet('spent'); }
function spentHas(id) { const sh = spentSheet(), n = sh.getLastRow(); return n > 0 && !!sh.getRange(1, 1, n, 1).createTextFinder(id).matchEntireCell(true).findNext(); }
function spentAdd(id) { spentSheet().appendRow([id, new Date()]); }
