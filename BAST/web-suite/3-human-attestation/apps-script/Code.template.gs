/**
 * Human & Reputation Attestation — issuer/verifier on Google Apps Script (free, no server to run).
 * Setup: see README. Needs Script Property KEY_JWK (from generate-key.html). Bound to a Google Sheet (stores spent tokens).
 */
const CLIENT_JS = __CLIENT_JS__;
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
