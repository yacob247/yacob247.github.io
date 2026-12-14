/**
 * Price & Offer Integrity Auditor — Google Sheets + Apps Script (free).
 * Every run it fetches each watched product page under several "personas" (desktop, mobile, search referral, ad click,
 * other locale, and a 3x returning visitor with cookies), extracts price/was-price/stock/countdown, logs history, and flags:
 *  - context pricing (same moment + same IP, different headers/cookies, different price)
 *  - repeat-visit escalation, price rises/drops/new lows
 *  - fake "was" prices never seen in your history, static scarcity ("only 3 left" forever), resetting countdowns
 * Setup: Extensions ▸ Apps Script ▸ paste this file ▸ reload the sheet ▸ menu "Price Auditor" ▸ "1. Set up sheets".
 */
const SHEET = { W: 'Watchlist', H: 'History', F: 'Flags', S: 'Summary' };
const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
const PROFILES = [
  { id: 'desktop-direct', ua: CHROME, lang: 'en-US,en;q=0.9' },
  { id: 'mobile', ua: IPHONE, lang: 'en-US,en;q=0.9' },
  { id: 'search-referral', ua: CHROME, lang: 'en-US,en;q=0.9', referer: 'https://www.google.com/' },
  { id: 'ad-click', ua: CHROME, lang: 'en-US,en;q=0.9', referer: 'https://www.google.com/', query: 'utm_source=google&utm_medium=cpc&gclid=audit' },
  { id: 'other-locale', ua: CHROME, lang: 'de-DE,de;q=0.9' },
  { id: 'returning', ua: CHROME, lang: 'en-US,en;q=0.9', repeat: 3, cookies: true },
];
const HIST_COLS = ['Time', 'URL', 'Label', 'Profile', 'Price', 'Currency', 'Was', 'Stock', 'Urgency', 'TimerSec', 'Status', 'Run'];
const TIME_BUDGET_MS = 270000;

// ============================ menu / setup ============================
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Price Auditor')
    .addItem('1. Set up sheets', 'setup').addItem('2. Check now', 'checkAll')
    .addItem('3. Install schedule (every 6 h)', 'installSchedule').addItem('Remove schedule', 'removeSchedule')
    .addItem('Rebuild summary', 'buildSummary').addToUi();
}
function setup() {
  const ss = SpreadsheetApp.getActive();
  const mk = (n, head) => { let s = ss.getSheetByName(n) || ss.insertSheet(n); if (s.getLastRow() === 0) { s.appendRow(head); s.getRange(1, 1, 1, head.length).setFontWeight('bold'); s.setFrozenRows(1); } return s; };
  const w = mk(SHEET.W, ['URL', 'Label', 'Alert % (default 5)', 'Last checked']);
  if (w.getLastRow() === 1) w.appendRow(['https://example.com/product/123', 'Example product', 5, '']);
  mk(SHEET.H, HIST_COLS); mk(SHEET.F, ['Time', 'URL', 'Label', 'Severity', 'Type', 'Message']); mk(SHEET.S, ['Label', 'URL', 'Last price', 'Min', 'Max', 'Observations', 'Last flag']);
  SpreadsheetApp.getUi().alert('Done. Paste product URLs into "Watchlist" (one per row), then run "2. Check now".');
}
function installSchedule() { removeSchedule(); ScriptApp.newTrigger('checkAll').timeBased().everyHours(6).create(); SpreadsheetApp.getActive().toast('Scheduled every 6 hours.'); }
function removeSchedule() { ScriptApp.getProjectTriggers().filter((t) => t.getHandlerFunction() === 'checkAll').forEach((t) => ScriptApp.deleteTrigger(t)); }

// ============================ main loop ============================
function checkAll() {
  const ss = SpreadsheetApp.getActive(), w = ss.getSheetByName(SHEET.W), hs = ss.getSheetByName(SHEET.H);
  if (!w || !hs) { setup(); return; }
  const props = PropertiesService.getScriptProperties();
  const rows = w.getRange(2, 1, Math.max(w.getLastRow() - 1, 0), 3).getValues();
  const hist = loadHistory(hs);
  const t0 = Date.now(), runId = Utilities.getUuid().slice(0, 8);
  let i = Number(props.getProperty('cursor') || 0), newFlags = [];
  if (i >= rows.length) i = 0;
  for (; i < rows.length; i++) {
    if (Date.now() - t0 > TIME_BUDGET_MS) break;
    const [url, label, alert] = rows[i];
    if (!/^https?:\/\//i.test(String(url))) continue;
    const obs = checkOne(String(url).trim(), runId);
    const logRows = obs.map((o) => [new Date(o.t), url, label, o.profile, o.price, o.currency, o.was, o.stock, o.urgency, o.timer, o.status, runId]);
    if (logRows.length) hs.getRange(hs.getLastRow() + 1, 1, logRows.length, HIST_COLS.length).setValues(logRows);
    const prior = (hist[url] || []).slice();
    const flags = analyzeRun(obs, prior, Number(alert) || 5, Date.now());
    (hist[url] = hist[url] || []).push(...obs);
    flags.forEach((f) => newFlags.push(Object.assign({ url, label }, f)));
    w.getRange(i + 2, 4).setValue(new Date());
  }
  props.setProperty('cursor', i >= rows.length ? '0' : String(i));
  writeFlags(newFlags);
  buildSummary();
}
function loadHistory(hs) {
  const n = hs.getLastRow() - 1, out = {};
  if (n < 1) return out;
  hs.getRange(2, 1, n, HIST_COLS.length).getValues().forEach((r) => {
    (out[r[1]] = out[r[1]] || []).push({ t: new Date(r[0]).getTime(), profile: r[3], price: r[4] === '' ? null : Number(r[4]), was: r[6] === '' ? null : Number(r[6]), stock: r[7] === '' ? null : Number(r[7]), timer: r[9] === '' ? null : Number(r[9]), status: r[10] });
  });
  return out;
}

// ============================ fetching personas ============================
function checkOne(url, runId) {
  const res = [];
  for (const p of PROFILES) {
    let jar = {};
    for (let v = 1; v <= (p.repeat || 1); v++) {
      const target = p.query ? url + (url.includes('?') ? '&' : '?') + p.query : url;
      const headers = { 'User-Agent': p.ua, 'Accept-Language': p.lang, Accept: 'text/html,application/xhtml+xml,*/*;q=0.8' };
      if (p.referer) headers.Referer = p.referer;
      if (p.cookies && Object.keys(jar).length) headers.Cookie = Object.keys(jar).map((k) => k + '=' + jar[k]).join('; ');
      const id = p.repeat ? p.id + '-v' + v : p.id;
      let o = { t: Date.now(), profile: id, price: '', currency: '', was: '', stock: '', urgency: '', timer: '', status: '' };
      try {
        const r = UrlFetchApp.fetch(target, { headers, muteHttpExceptions: true, followRedirects: true });
        const code = r.getResponseCode();
        if (p.cookies) mergeCookies(jar, r.getAllHeaders()['Set-Cookie']);
        if (code >= 400) o.status = 'HTTP ' + code;
        else { const x = extract(r.getContentText()); o = Object.assign(o, { price: x.price == null ? '' : x.price, currency: x.currency, was: x.was == null ? '' : x.was, stock: x.stock == null ? '' : x.stock, urgency: x.urgency, timer: x.timer == null ? '' : x.timer, status: x.price == null ? 'no-price (JS-rendered or blocked?)' : x.source }); }
      } catch (e) { o.status = 'error: ' + String(e.message).slice(0, 80); }
      res.push(o);
      Utilities.sleep(350);
    }
  }
  return res.map((o) => Object.assign({}, o, { price: o.price === '' ? null : o.price, was: o.was === '' ? null : o.was, stock: o.stock === '' ? null : o.stock, timer: o.timer === '' ? null : o.timer }));
}
function mergeCookies(jar, sc) {
  [].concat(sc || []).forEach((line) => { const m = /^\s*([^=;\s]+)=([^;]*)/.exec(String(line)); if (m) jar[m[1]] = m[2]; });
}

// ============================ extraction ============================
function num(v) {
  if (v == null) return null;
  let s = String(v).replace(/[^\d.,]/g, '');
  if (!s) return null;
  const lc = s.lastIndexOf(','), ld = s.lastIndexOf('.');
  if (lc >= 0 && ld >= 0) s = lc > ld ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (lc >= 0) s = /,\d{1,2}$/.test(s) ? s.replace(',', '.') : s.replace(/,/g, '');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = parseFloat(s);
  return isFinite(n) && n > 0 ? n : null;
}
const SYM = { '$': 'USD', '€': 'EUR', '£': 'GBP', '¥': 'JPY', '₹': 'INR' };
function extract(html) {
  const out = { price: null, currency: '', was: null, stock: null, urgency: '', timer: null, source: '' };
  const offers = [];
  const walk = (o) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) { o.forEach(walk); return; }
    if ([].concat(o['@type'] || []).indexOf('Product') >= 0)
      [].concat(o.offers || []).forEach((f) => { const p = num(f.price != null ? f.price : f.lowPrice != null ? f.lowPrice : f.priceSpecification && f.priceSpecification.price); if (p != null) offers.push({ price: p, cur: f.priceCurrency || '' }); });
    if (o['@graph']) walk(o['@graph']);
  };
  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) { try { walk(JSON.parse(m[1].trim())); } catch (e) {} }
  if (offers.length) { out.price = offers[0].price; out.currency = offers[0].cur; out.source = 'json-ld'; }
  if (out.price == null) {
    const metas = [/<meta[^>]+(?:property|name|itemprop)=["'](?:product:price:amount|og:price:amount|price)["'][^>]*content=["']([^"']+)["']/i, /<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name|itemprop)=["'](?:product:price:amount|og:price:amount|price)["']/i, /itemprop=["']price["'][^>]*content=["']([\d.,]+)["']/i];
    for (const re of metas) { const m = re.exec(html); if (m && num(m[1])) { out.price = num(m[1]); out.source = 'meta'; break; } }
    const c = /<meta[^>]+(?:property|itemprop)=["'](?:product:price:currency|og:price:currency|priceCurrency)["'][^>]*content=["']([A-Z]{3})["']/i.exec(html); if (c) out.currency = c[1];
  }
  const text = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
  if (out.price == null) {
    const m = /(?:price|now|sale|our price)[^$€£\d]{0,30}([$€£¥₹])\s?(\d[\d.,]*)/i.exec(text);
    if (m && num(m[2])) { out.price = num(m[2]); out.currency = SYM[m[1]] || ''; out.source = 'text-heuristic'; }
  }
  if (out.price != null) {
    const re = /<(?:del|s|strike)[^>]*>\s*([^<]{0,40}\d[^<]{0,20})</gi, re2 = /class=["'][^"']*(?:\bwas\b|was-price|original-price|compare-at|old-price|list-price|strike)[^"']*["'][^>]*>\s*([^<]{0,40}\d[^<]{0,20})</gi;
    for (const rx of [re, re2]) for (const m of html.matchAll(rx)) { const w = num(m[1]); if (w && w > out.price * 1.02 && w < out.price * 10) { out.was = w; break; } if (out.was) break; }
    if (!out.currency) { const s = /([$€£¥₹])\s?\d/.exec(text); if (s) out.currency = SYM[s[1]] || ''; }
  }
  const sm = /only\s+(\d{1,3})\s+(?:left|remaining|in stock|available)/i.exec(text) || /\b(\d{1,3})\s+(?:items?\s+)?left\s+in\s+stock/i.exec(text);
  if (sm) out.stock = Number(sm[1]);
  const um = text.match(/selling fast|almost gone|low stock|limited (?:time|stock|quantity)|last chance|\d+\s+(?:people|others|shoppers)\s+(?:are\s+)?(?:viewing|looking at)|in \d+ (?:carts|baskets)/gi);
  if (um) out.urgency = Array.from(new Set(um.map((s) => s.toLowerCase()))).slice(0, 4).join('; ');
  const tm = /(?:ends?|expires?|left|remaining|hurry)[^\d]{0,30}(\d{1,2}):(\d{2}):(\d{2})/i.exec(text);
  if (tm) out.timer = Number(tm[1]) * 3600 + Number(tm[2]) * 60 + Number(tm[3]);
  return out;
}

// ============================ analysis (pure; unit-tested) ============================
function median(a) { const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
function analyzeRun(run, hist, alertPct, now) {
  const F = [], f2 = (n) => Number(n).toFixed(2), ok = run.filter((r) => r.price != null);
  if (ok.length >= 2) {
    const lo = ok.reduce((a, b) => (b.price < a.price ? b : a)), hi = ok.reduce((a, b) => (b.price > a.price ? b : a));
    if (hi.price / lo.price - 1 >= 0.02)
      F.push({ sev: 'warn', type: 'context-pricing', msg: `Same moment, same IP, different price by persona: ${f2(lo.price)} (${lo.profile}) vs ${f2(hi.price)} (${hi.profile}), +${((hi.price / lo.price - 1) * 100).toFixed(1)}%. Only headers/cookies differed.` });
  }
  const rv = [1, 2, 3].map((v) => ok.find((r) => r.profile === 'returning-v' + v));
  if (rv.every(Boolean) && rv[2].price >= rv[0].price * 1.01 && rv[1].price >= rv[0].price)
    F.push({ sev: 'warn', type: 'repeat-visit-escalation', msg: `Price rose across 3 back-to-back visits with cookies: ${f2(rv[0].price)} → ${f2(rv[1].price)} → ${f2(rv[2].price)}.` });

  const base = run.find((r) => r.profile === 'desktop-direct' && r.price != null);
  const hb = hist.filter((r) => r.profile === 'desktop-direct' && r.price != null).sort((a, b) => a.t - b.t);
  if (base && hb.length) {
    const week = hb.filter((r) => now - r.t <= 7 * 864e5), ref = median((week.length ? week : hb.slice(-5)).map((r) => r.price));
    const pct = (base.price / ref - 1) * 100;
    if (pct >= alertPct) F.push({ sev: 'warn', type: 'price-increase', msg: `Price ${f2(base.price)} is ${pct.toFixed(1)}% above its recent median ${f2(ref)}.` });
    else if (pct <= -alertPct) F.push({ sev: 'good', type: 'price-drop', msg: `Price ${f2(base.price)} is ${Math.abs(pct).toFixed(1)}% below its recent median ${f2(ref)}.` });
    if (base.price < Math.min(...hb.map((r) => r.price)) * 0.995) F.push({ sev: 'good', type: 'new-low', msg: `New lowest price seen: ${f2(base.price)}.` });
    if (base.was && base.was > base.price * 1.05) {
      const span = (now - hb[0].t) / 864e5, top = Math.max(...hb.map((r) => r.price));
      if (hb.length >= 4 && span >= 7 && top < base.was * 0.98)
        F.push({ sev: 'warn', type: 'unverified-was-price', msg: `Claims "was ${f2(base.was)}" but the highest price ever observed over ${Math.round(span)} days (${hb.length} checks) is ${f2(top)}.` });
    }
    const series = hb.concat([Object.assign({ t: now }, base)]);
    const st = series.filter((r) => r.stock != null).slice(-4);
    if (st.length >= 3 && st.every((r) => r.stock === st[0].stock) && st[st.length - 1].t - st[0].t >= 864e5)
      F.push({ sev: 'warn', type: 'static-scarcity', msg: `"Only ${st[0].stock} left" has not changed across ${st.length} checks over ${Math.round((st[st.length - 1].t - st[0].t) / 36e5)} h.` });
    const tm = series.filter((r) => r.timer != null);
    for (let i = 1; i < tm.length; i++) {
      const dt = (tm[i].t - tm[i - 1].t) / 1000;
      if (dt >= 3600 && tm[i].timer > tm[i - 1].timer - dt + 300) { F.push({ sev: 'warn', type: 'countdown-reset', msg: `Countdown showed ${Math.round(tm[i - 1].timer / 60)} min left, ${Math.round(dt / 60)} min later it shows ${Math.round(tm[i].timer / 60)} min: it resets.` }); break; }
    }
  }
  return F;
}

// ============================ output ============================
function writeFlags(flags) {
  if (!flags.length) return;
  const fs = SpreadsheetApp.getActive().getSheetByName(SHEET.F);
  const recent = fs.getLastRow() > 1 ? fs.getRange(Math.max(2, fs.getLastRow() - 300), 1, Math.min(300, fs.getLastRow() - 1), 6).getValues() : [];
  const seen = new Set(recent.filter((r) => Date.now() - new Date(r[0]).getTime() < 864e5).map((r) => r[1] + '|' + r[4] + '|' + r[5]));
  const fresh = flags.filter((f) => !seen.has(f.url + '|' + f.type + '|' + f.msg));
  if (!fresh.length) return;
  fs.getRange(fs.getLastRow() + 1, 1, fresh.length, 6).setValues(fresh.map((f) => [new Date(), f.url, f.label, f.sev, f.type, f.msg]));
  const worth = fresh.filter((f) => f.sev !== 'info');
  if (worth.length) {
    try { MailApp.sendEmail(Session.getEffectiveUser().getEmail(), `Price Auditor: ${worth.length} flag(s)`, worth.map((f) => `[${f.sev.toUpperCase()}] ${f.label || f.url}\n${f.msg}\n${f.url}`).join('\n\n')); } catch (e) {}
  }
}
function buildSummary() {
  const ss = SpreadsheetApp.getActive(), s = ss.getSheetByName(SHEET.S), hs = ss.getSheetByName(SHEET.H), fs = ss.getSheetByName(SHEET.F), w = ss.getSheetByName(SHEET.W);
  if (!s || !hs || hs.getLastRow() < 2) return;
  const hist = loadHistory(hs), labels = {};
  if (w.getLastRow() > 1) w.getRange(2, 1, w.getLastRow() - 1, 2).getValues().forEach((r) => (labels[r[0]] = r[1]));
  const lastFlag = {};
  if (fs.getLastRow() > 1) fs.getRange(2, 1, fs.getLastRow() - 1, 6).getValues().forEach((r) => (lastFlag[r[1]] = r[3] + ': ' + r[5]));
  const rows = Object.keys(hist).map((u) => {
    const d = hist[u].filter((r) => r.profile === 'desktop-direct' && r.price != null).sort((a, b) => a.t - b.t), p = d.map((r) => r.price);
    return [labels[u] || '', u, p.length ? p[p.length - 1] : '', p.length ? Math.min(...p) : '', p.length ? Math.max(...p) : '', p.length, lastFlag[u] || ''];
  });
  s.clearContents(); s.appendRow(['Label', 'URL', 'Last price', 'Min', 'Max', 'Observations', 'Last flag']); s.getRange(1, 1, 1, 7).setFontWeight('bold');
  if (rows.length) s.getRange(2, 1, rows.length, 7).setValues(rows);
}
