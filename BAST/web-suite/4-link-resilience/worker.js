// Link-Resilience Engine — Cloudflare Worker + D1 (both free tier, no card).
// Content-addressed (SHA-256) page snapshots, integrity-verified viewer, and a resolver (/r?u=URL) that sends you to the
// live page when it is alive and to your verified snapshot (then Wayback) when it is dead.
// Bindings: D1 database as `DB`; variable ACCESS_KEY (secret). Optional: PUBLIC_READ=1 makes /a /raw /r readable by anyone.

const MAX_HTML = 8_000_000, MAX_GZ = 1_400_000, KEEP = 20;
const UA = 'Mozilla/5.0 (compatible; LinkResilience/1.0)';
const enc = new TextEncoder();
const J = (o, s = 200, h = {}) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', ...CORS, ...h } });
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type,x-key', 'access-control-allow-methods': 'GET,POST,OPTIONS' };

const sha = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
async function gz(str) { return new Uint8Array(await new Response(new Blob([str]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()); }
async function gunz(u8) { return new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'))).text(); }
const toB64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
const fromB64 = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
function norm(u) {
  try { const x = new URL(u); x.hash = ''; for (const k of [...x.searchParams.keys()]) if (/^(utm_|fbclid|gclid|msclkid|mc_|igshid)/i.test(k)) x.searchParams.delete(k); return x.toString().replace(/\/$/, ''); } catch { return u; }
}
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

async function ensure(env) {
  if (ensure.done) return;
  await env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS snaps(hash TEXT PRIMARY KEY, body TEXT NOT NULL, size INTEGER, created INTEGER)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS pages(key TEXT NOT NULL, hash TEXT NOT NULL, url TEXT, title TEXT, t INTEGER, text_len INTEGER, flag TEXT, PRIMARY KEY(key,hash))'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS pages_k ON pages(key,t)'),
  ]);
  ensure.done = true;
}
const cookieKey = (req) => { const m = /(?:^|;\s*)ak=([^;]+)/.exec(req.headers.get('cookie') || ''); return m ? decodeURIComponent(m[1]) : ''; };
function authed(req, env, readRoute) {
  if (!env.ACCESS_KEY) return false;
  if (readRoute && env.PUBLIC_READ === '1') return true;
  const k = req.headers.get('x-key') || cookieKey(req);
  return k.length === env.ACCESS_KEY.length && k === env.ACCESS_KEY;
}
const loginCookie = (env) => `ak=${encodeURIComponent(env.ACCESS_KEY)}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=31536000`;

async function save(env, { url, title, html, textLen }) {
  if (!/^https?:\/\//i.test(url || '')) throw new Error('bad url');
  if (!html) ({ html, title: title = title, textLen } = await serverCapture(url));
  if (html.length > MAX_HTML) throw new Error('page too large');
  const hash = await sha(html), body = await gz(html);
  if (body.length > MAX_GZ) throw new Error('page too large after compression (>1.4MB)');
  const key = norm(url), t = Date.now();
  const last = await env.DB.prepare('SELECT hash,text_len FROM pages WHERE key=? ORDER BY t DESC LIMIT 1').bind(key).first();
  if (last && last.hash === hash) return { hash, dup: true };
  const flag = last && last.text_len > 500 && textLen < last.text_len * 0.4 ? 'shrunk' : last ? 'changed' : null;
  await env.DB.batch([
    env.DB.prepare('INSERT OR IGNORE INTO snaps(hash,body,size,created) VALUES(?,?,?,?)').bind(hash, toB64(body), html.length, t),
    env.DB.prepare('INSERT OR REPLACE INTO pages(key,hash,url,title,t,text_len,flag) VALUES(?,?,?,?,?,?,?)').bind(key, hash, url, (title || '').slice(0, 300), t, textLen || 0, flag),
    env.DB.prepare('DELETE FROM pages WHERE key=? AND hash NOT IN (SELECT hash FROM pages WHERE key=? ORDER BY t DESC LIMIT ?)').bind(key, key, KEEP),
    env.DB.prepare('DELETE FROM snaps WHERE hash NOT IN (SELECT hash FROM pages)'),
  ]);
  return { hash, dup: false, flag };
}

async function serverCapture(url) {
  const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'text/html,*/*;q=0.8' }, redirect: 'follow', signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error('upstream HTTP ' + r.status);
  if (!/html/i.test(r.headers.get('content-type') || '')) throw new Error('not an HTML page');
  let title = '';
  const rw = new HTMLRewriter()
    .on('script,iframe,object,embed,link[rel=preload],link[rel=modulepreload],link[rel=prefetch],meta[http-equiv=refresh],base', { element(e) { e.remove(); } })
    .on('title', { text(t) { title += t.text; } })
    .on('head', { element(e) { e.prepend(`<base href="${esc(r.url)}">`, { html: true }); } });
  const html = await rw.transform(r).text();
  return { html, title: title.trim(), textLen: html.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, '').length };
}

async function getBody(env, hash) {
  const row = await env.DB.prepare('SELECT body FROM snaps WHERE hash=?').bind(hash).first();
  return row ? gunz(fromB64(row.body)) : null;
}

async function viewer(env, hash, why) {
  const p = await env.DB.prepare('SELECT key,url,title,t,flag FROM pages WHERE hash=? ORDER BY t DESC LIMIT 1').bind(hash).first();
  if (!p) return new Response('Snapshot not found', { status: 404 });
  const vs = (await env.DB.prepare('SELECT hash,t,flag FROM pages WHERE key=? ORDER BY t DESC').bind(p.key).all()).results;
  const opts = vs.map((v) => `<option value="${v.hash}" ${v.hash === hash ? 'selected' : ''}>${new Date(v.t).toISOString().slice(0, 16).replace('T', ' ')}${v.flag ? ' · ' + v.flag : ''}</option>`).join('');
  const html = `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Archived: ${esc(p.title)}</title>
<style>:root{color-scheme:light dark}html,body{height:100%;margin:0}body{display:flex;flex-direction:column;font:13px/1.4 system-ui}
header{padding:8px 12px;background:#1e293b;color:#fff;display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center}header a{color:#93c5fd}
select{font:inherit}.ok{color:#4ade80}.bad{color:#f87171}iframe{flex:1;border:0;background:#fff}</style>
<header><b>Archived copy</b><span>${esc(p.url)}</span><span>${new Date(p.t).toUTCString()}</span>
<select onchange="location.href='/a/'+this.value">${opts}</select>
<span id=v>verifying…</span><a href="${esc(p.url)}" rel="noreferrer noopener">Try live page</a>
<a href="https://web.archive.org/web/2/${esc(p.url)}" rel="noreferrer noopener">Wayback</a>${why ? `<span class=bad>${esc(why)}</span>` : ''}${p.flag === 'shrunk' ? '<span class=bad>content shrank sharply vs previous version</span>' : ''}</header>
<iframe sandbox src="/raw/${hash}"></iframe>
<script>fetch('/raw/${hash}').then(r=>r.text()).then(async t=>{const d=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)));
const h=[...d].map(b=>b.toString(16).padStart(2,'0')).join('');const v=document.getElementById('v');
v.className=h==='${hash}'?'ok':'bad';v.textContent=h==='${hash}'?'✓ integrity verified sha256:'+h.slice(0,12)+'…':'✗ HASH MISMATCH';})</script>`;
  return new Response(html, { headers: { 'content-type': 'text/html;charset=utf-8', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-src 'self'; connect-src 'self'", 'referrer-policy': 'no-referrer' } });
}

async function resolve(env, u, asJson) {
  const key = norm(u);
  let live = false, status = 0;
  try {
    const r = await fetch(u, { method: 'GET', headers: { 'user-agent': UA }, redirect: 'follow', signal: AbortSignal.timeout(6000) });
    status = r.status; live = !(r.status === 404 || r.status === 410 || r.status >= 500);
    r.body && r.body.cancel();
  } catch { status = 0; }
  const snap = await env.DB.prepare("SELECT hash,t FROM pages WHERE key=? ORDER BY (flag='shrunk') ASC, t DESC LIMIT 1").bind(key).first();
  if (asJson) return J({ live, status, snapshot: snap ? { hash: snap.hash, t: snap.t, url: '/a/' + snap.hash } : null });
  if (live) return Response.redirect(u, 302);
  if (snap) return new Response(null, { status: 302, headers: { location: `/a/${snap.hash}?why=${encodeURIComponent('live page unavailable (' + (status || 'no response') + ')')}` } });
  return Response.redirect('https://web.archive.org/web/2/' + u, 302);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), p = url.pathname;
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (p === '/' ) return ui(url.origin);
    if (!env.ACCESS_KEY) return new Response('Set the ACCESS_KEY variable in Worker settings.', { status: 500 });
    if (!env.DB) return new Response('Bind a D1 database as DB (Worker → Settings → Bindings).', { status: 500 });
    await ensure(env);
    try {
      if (p === '/api/login' && req.method === 'POST')
        return authed(req, env) ? J({ ok: true }, 200, { 'set-cookie': loginCookie(env) }) : J({ error: 'bad key' }, 401);

      if (p === '/api/save' && req.method === 'POST') {
        const ct = req.headers.get('content-type') || '';
        let b, form = false;
        if (/json/.test(ct)) { if (!authed(req, env)) return J({ error: 'unauthorized' }, 401); b = await req.json(); }
        else { form = true; const f = await req.formData(); b = Object.fromEntries(f); b.textLen = Number(b.textLen) || 0; if (b.k !== env.ACCESS_KEY) return new Response('unauthorized', { status: 401 }); }
        const r = await save(env, b);
        return form ? new Response(null, { status: 303, headers: { location: '/a/' + r.hash, 'set-cookie': loginCookie(env) } }) : J({ ...r, view: '/a/' + r.hash });
      }
      const read = /^\/(a|raw|r)(\/|$)/.test(p);
      if (!authed(req, env, read)) return p.startsWith('/api/') ? J({ error: 'unauthorized' }, 401) : new Response('Unauthorized. Open the home page and enter your key first.', { status: 401 });

      if (p.startsWith('/a/')) return viewer(env, p.slice(3), url.searchParams.get('why'));
      if (p.startsWith('/raw/')) {
        const body = await getBody(env, p.slice(5));
        if (body === null) return new Response('not found', { status: 404 });
        return new Response(body, { headers: { 'content-type': 'text/html;charset=utf-8', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'content-security-policy': "sandbox; default-src 'none'; img-src * data: blob:; style-src * 'unsafe-inline'; font-src * data:; media-src *" } });
      }
      if (p === '/r') return resolve(env, url.searchParams.get('u') || '', url.searchParams.get('json') === '1');
      if (p === '/api/list') {
        const q = '%' + (url.searchParams.get('q') || '') + '%';
        const rs = await env.DB.prepare('SELECT p.key,p.url,p.title,p.hash,p.t,p.flag,(SELECT COUNT(*) FROM pages x WHERE x.key=p.key) v FROM pages p WHERE p.t=(SELECT MAX(t) FROM pages y WHERE y.key=p.key) AND (p.url LIKE ?1 OR p.title LIKE ?1) ORDER BY p.t DESC LIMIT 200').bind(q).all();
        return J(rs.results);
      }
      if (p === '/api/delete' && req.method === 'POST') {
        const { key } = await req.json();
        await env.DB.batch([env.DB.prepare('DELETE FROM pages WHERE key=?').bind(key), env.DB.prepare('DELETE FROM snaps WHERE hash NOT IN (SELECT hash FROM pages)')]);
        return J({ ok: true });
      }
      if (p === '/api/export') {   // NDJSON, one line per version: your data is never locked in
        const rs = (await env.DB.prepare('SELECT p.key,p.url,p.title,p.t,p.hash,s.body FROM pages p JOIN snaps s ON s.hash=p.hash ORDER BY p.t').all()).results;
        return new Response(rs.map((r) => JSON.stringify({ ...r, encoding: 'gzip+base64' })).join('\n'), { headers: { 'content-type': 'application/x-ndjson', 'content-disposition': 'attachment; filename=link-archive.ndjson' } });
      }
      return new Response('Not found', { status: 404 });
    } catch (e) { return J({ error: String(e.message || e) }, 400); }
  },
};

function capture(o) {  // runs INSIDE the page being archived (bookmarklet); must be self-contained
  (async () => {
    const note = (m, href) => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;z-index:2147483647;right:12px;bottom:12px;background:#111;color:#fff;padding:10px 14px;border-radius:8px;font:13px system-ui'; d.textContent = m + ' '; if (href) { const a = document.createElement('a'); a.href = href; a.target = '_blank'; a.textContent = 'open'; a.style.color = '#93c5fd'; d.append(a); } document.body.append(d); setTimeout(() => d.remove(), 6000); };
    const c = document.documentElement.cloneNode(true);
    c.querySelectorAll('script,noscript,iframe,object,embed,link[rel=preload],link[rel=modulepreload],link[rel=prefetch],meta[http-equiv=refresh],base').forEach((n) => n.remove());
    c.querySelectorAll('input[type=hidden],input[type=password]').forEach((i) => i.removeAttribute('value'));
    c.querySelectorAll('*').forEach((n) => { for (const a of [...n.attributes]) if (/^on/i.test(a.name)) n.removeAttribute(a.name); });
    const sheets = [...document.styleSheets];
    for (const l of c.querySelectorAll('link[rel~=stylesheet]')) {
      const ss = sheets.find((s) => s.href === l.href); if (!ss) continue;
      try { const st = document.createElement('style'); st.textContent = [...ss.cssRules].map((r) => r.cssText).join('\n'); l.replaceWith(st); } catch (e) {}
    }
    const live = [...document.images], imgs = [...c.querySelectorAll('img')], t0 = Date.now(); let total = 0;
    for (let i = 0; i < imgs.length; i++) {
      const l = live[i]; if (!l || !l.currentSrc) continue;
      imgs[i].setAttribute('src', l.currentSrc); imgs[i].removeAttribute('srcset'); imgs[i].removeAttribute('loading');
      if (i < 25 && Date.now() - t0 < 4000 && total < 1500000 && !l.currentSrc.startsWith('data:')) {
        try { const b = await (await fetch(l.currentSrc, { credentials: 'omit' })).blob(); if (b.size < 150000) { total += b.size; imgs[i].setAttribute('src', await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); })); } } catch (e) {}
      }
    }
    const base = document.createElement('base'); base.href = location.href; (c.querySelector('head') || c).prepend(base);
    const body = { url: location.href, title: document.title, html: '<!DOCTYPE html>\n' + c.outerHTML, textLen: (document.body.innerText || '').length };
    try {
      const r = await fetch(o.w + '/api/save', { method: 'POST', headers: { 'content-type': 'application/json', 'x-key': o.k }, body: JSON.stringify(body) });
      const j = await r.json(); if (j.error) throw new Error(j.error);
      note(j.dup ? 'Already archived (unchanged).' : 'Archived ✓', o.w + j.view);
    } catch (e) {   // page CSP blocked fetch? fall back to a form POST in a new tab
      const f = document.createElement('form'); f.method = 'POST'; f.action = o.w + '/api/save'; f.target = '_blank'; f.style.display = 'none';
      for (const [k, v] of Object.entries({ ...body, k: o.k })) { const i = document.createElement('input'); i.name = k; i.value = v; f.append(i); }
      document.body.append(f); f.submit();
    }
  })();
}

function ui(origin) {
  const html = `<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Link Resilience</title>
<style>:root{color-scheme:light dark;--b:#8884}body{font:15px/1.5 system-ui;max-width:860px;margin:5vh auto;padding:0 16px}
input{padding:8px;font:inherit;border:1px solid var(--b);border-radius:6px;background:transparent;color:inherit}button{padding:8px 12px;font:inherit;border-radius:6px;border:1px solid #2563eb;background:#2563eb;color:#fff;cursor:pointer}
button.s{background:transparent;color:#2563eb}.row{display:flex;gap:8px;margin:10px 0;flex-wrap:wrap}.row input{flex:1;min-width:200px}
table{width:100%;border-collapse:collapse}td,th{padding:6px 8px;border-bottom:1px solid var(--b);text-align:left;font-size:13px;word-break:break-all}.w{color:#c2410c}small{color:#888}</style>
<h1>Link Resilience Engine</h1>
<div class=row><input id=key type=password placeholder="Access key"><button id=login>Unlock</button></div><div id=app hidden>
<h3>1 · Archive a page now</h3><div class=row><input id=u placeholder="https://example.com/article"><button id=sv>Archive</button></div>
<h3>2 · Bookmarklet (archives the page <i>as you see it</i>, including paywalled/JS-rendered content)</h3>
<p><a id=bm href="#">📌 Archive this page</a> <small>(drag to your bookmarks bar; contains your key, keep it private)</small></p>
<h3>3 · Resolver link</h3><p>Use <code>${origin}/r?u=THE_URL</code> in your own notes/docs: it opens the live page if alive, otherwise your verified snapshot, otherwise Wayback.</p>
<h3>Archive</h3><div class=row><input id=q placeholder="Search URL or title"><button class=s id=exp>Export (NDJSON)</button></div>
<table><thead><tr><th>Page<th>Versions<th>Last saved<th></tr></thead><tbody id=rows></tbody></table></div>
<script>
const $=id=>document.getElementById(id),O=location.origin;let K=localStorage.getItem('lr_key')||'';
const api=(p,o={})=>fetch(p,{...o,headers:{'x-key':K,'content-type':'application/json'}});
${capture.toString()}
function bm(){$('bm').href='javascript:'+encodeURIComponent('('+capture.toString()+')('+JSON.stringify({w:O,k:K})+')')}
async function load(){const r=await api('/api/list?q='+encodeURIComponent($('q').value));const d=await r.json();
 $('rows').innerHTML=d.map(x=>'<tr><td><a href="/a/'+x.hash+'">'+esc(x.title||x.url)+'</a><br><small>'+esc(x.url)+'</small><td>'+x.v+(x.flag?' <span class=w>'+x.flag+'</span>':'')+'<td>'+new Date(x.t).toLocaleString()+'<td><button class=s data-k="'+esc(x.key)+'">Delete</button></tr>').join('')||'<tr><td colspan=4><small>Nothing archived yet.</small>';}
const esc=s=>String(s||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
async function unlock(){const r=await api('/api/login',{method:'POST'});if(!r.ok){alert('Wrong key');return}localStorage.setItem('lr_key',K);$('app').hidden=false;bm();load();}
$('login').onclick=()=>{K=$('key').value;unlock()};if(K){$('key').value=K;unlock()}
$('sv').onclick=async()=>{$('sv').textContent='…';const r=await api('/api/save',{method:'POST',body:JSON.stringify({url:$('u').value.trim()})});const j=await r.json();$('sv').textContent='Archive';
 if(j.error)alert(j.error);else location.href=j.view;};
$('q').oninput=load;
$('rows').onclick=async e=>{const k=e.target.dataset&&e.target.dataset.k;if(k&&confirm('Delete all versions?')){await api('/api/delete',{method:'POST',body:JSON.stringify({key:k})});load()}};
$('exp').onclick=async()=>{const t=await (await api('/api/export')).blob();const a=document.createElement('a');a.href=URL.createObjectURL(t);a.download='link-archive.ndjson';a.click()};
</script></html>`;
  return new Response(html, { headers: { 'content-type': 'text/html;charset=utf-8' } });
}
