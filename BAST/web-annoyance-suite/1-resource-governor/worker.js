// Cloudflare Worker: "clean lens" proxy. Fetches the HTML of a page, strips its CSP, injects a protective script
// FIRST in <head>, and routes in-page links back through itself. Subresources (images/CSS/JS) load straight from
// the original site's CDN, so only HTML passes through the Worker (cheap on the free tier).
const NAME = "Resource Governor Lens";
const INJECT = "// Runs in the page's MAIN world at document_start so it can wrap timers/rAF/WebGL before any site code runs.\n(() => {\n  'use strict';\n  if (window.__resourceGovernor) return;\n  Object.defineProperty(window, '__resourceGovernor', { value: true });\n\n  const cfg = { enabled: true, suspendAfterSec: 30, minBgInterval: 1000, longTaskBudgetMs: 2000,\n                throttleFps: 30, focusLostFps: 15, maxWebGL: 6, memWarnMB: 1500 };\n  const st = { suspendedCalls: 0, coalesced: 0, resumed: 0, framesSkipped: 0, throttleEntries: 0,\n               longTaskMs: 0, webglLost: 0, heapMB: 0, mode: 'normal' };\n  const now = () => performance.now();\n  const N = { st: window.setTimeout, si: window.setInterval, ct: window.clearTimeout, ci: window.clearInterval,\n              raf: window.requestAnimationFrame.bind(window), caf: window.cancelAnimationFrame.bind(window) };\n\n  let hiddenSince = document.hidden ? now() : 0;\n  let throttled = false, throttleUntil = 0;\n  const audioCtxs = new Set(), rtcConns = new Set();\n\n  // ---- Exemptions: never starve pages that are legitimately busy in the background (music, calls)\n  if (window.AudioContext) {\n    const AC = window.AudioContext;\n    window.AudioContext = class extends AC { constructor(...a) { super(...a); audioCtxs.add(this); } };\n  }\n  if (window.RTCPeerConnection) {\n    const RC = window.RTCPeerConnection;\n    window.RTCPeerConnection = class extends RC { constructor(...a) { super(...a); rtcConns.add(this); } };\n  }\n  let mc = { t: -1e9, v: false };\n  function mediaActive() {\n    const t = now();\n    if (t - mc.t < 1500) return mc.v;\n    let v = false;\n    try {\n      if (navigator.mediaSession && navigator.mediaSession.playbackState === 'playing') v = true;\n      if (!v) for (const m of document.querySelectorAll('video,audio')) if (!m.paused && !m.ended && !m.muted && m.readyState > 2) { v = true; break; }\n      if (!v) for (const c of audioCtxs) if (c.state === 'running') { v = true; break; }\n      if (!v) for (const p of rtcConns) if (p.connectionState === 'connected') { v = true; break; }\n      if (!v && document.pictureInPictureElement) v = true;\n    } catch (_) {}\n    mc = { t, v };\n    return v;\n  }\n  const suspended = () => cfg.enabled && document.hidden && hiddenSince &&\n    now() - hiddenSince > cfg.suspendAfterSec * 1000 && !mediaActive();\n\n  // ---- Timers: delay in background, suspend (coalesce) after N seconds hidden, resume on visibility\n  const deferred = new Map();\n  function adjust(d) {\n    d = Number(d) || 0;\n    if (!cfg.enabled) return d;\n    if (throttled) d = Math.max(d < 50 ? 50 : d, d * 2);\n    if (document.hidden && !mediaActive()) d = Math.max(d, cfg.minBgInterval);\n    return d;\n  }\n  window.setTimeout = function (fn, d, ...a) {\n    if (typeof fn !== 'function' || !cfg.enabled) return N.st.call(window, fn, d, ...a);\n    const id = N.st.call(window, function () {\n      if (suspended()) { st.suspendedCalls++; deferred.set(id, () => fn.apply(this, a)); return; }\n      fn.apply(this, a);\n    }, adjust(d));\n    return id;\n  };\n  window.setInterval = function (fn, d, ...a) {\n    if (typeof fn !== 'function' || !cfg.enabled) return N.si.call(window, fn, d, ...a);\n    const id = N.si.call(window, function () {\n      if (suspended()) {\n        st.suspendedCalls++;\n        if (deferred.has(id)) st.coalesced++;\n        deferred.set(id, () => fn.apply(this, a));\n        return;\n      }\n      fn.apply(this, a);\n    }, adjust(d));\n    return id;\n  };\n  window.clearTimeout = function (id) { deferred.delete(id); return N.ct.call(window, id); };\n  window.clearInterval = function (id) { deferred.delete(id); return N.ci.call(window, id); };\n\n  document.addEventListener('visibilitychange', () => {\n    if (document.hidden) { hiddenSince = now(); return; }\n    hiddenSince = 0;\n    let i = 0;\n    for (const [id, run] of deferred) {            // resume: run each coalesced callback once, staggered\n      deferred.delete(id); st.resumed++;\n      N.st.call(window, () => { try { run(); } catch (e) { setTimeout(() => { throw e; }); } }, 16 * i++);\n    }\n  }, true);\n\n  // ---- requestAnimationFrame: cap fps when the page is hogging the main thread or the window is unfocused\n  let vid = 0, lastRun = 0, decision = { ts: -1, skip: false };\n  const rafMap = new Map();\n  window.requestAnimationFrame = function (cb) {\n    if (!cfg.enabled) return N.raf(cb);\n    const v = ++vid;\n    const run = (ts) => {\n      const fps = throttled ? cfg.throttleFps : (!document.hasFocus() ? cfg.focusLostFps : 0);\n      if (decision.ts !== ts) {\n        const min = fps ? 1000 / fps : 0;\n        decision = { ts, skip: !!fps && ts - lastRun < min - 1 };\n        if (!decision.skip) lastRun = ts;\n      }\n      if (decision.skip) { st.framesSkipped++; rafMap.set(v, N.raf(run)); return; }\n      rafMap.delete(v);\n      cb(ts);\n    };\n    rafMap.set(v, N.raf(run));\n    return v;\n  };\n  window.cancelAnimationFrame = function (v) {\n    if (rafMap.has(v)) { N.caf(rafMap.get(v)); rafMap.delete(v); } else N.caf(v);\n  };\n\n  // ---- Long-task budget (layout thrash / heavy JS) -> enter throttled mode\n  const lt = [];\n  try {\n    new PerformanceObserver((list) => {\n      for (const e of list.getEntries()) { lt.push([now(), e.duration]); st.longTaskMs += e.duration; }\n    }).observe({ type: 'longtask', buffered: false });\n  } catch (_) {}\n  N.si.call(window, () => {\n    const t = now();\n    while (lt.length && t - lt[0][0] > 10000) lt.shift();\n    const sum = lt.reduce((s, x) => s + x[1], 0);\n    if (cfg.enabled && !throttled && sum > cfg.longTaskBudgetMs) {\n      throttled = true; throttleUntil = t + 15000; st.throttleEntries++;\n    } else if (throttled && t > throttleUntil && sum < cfg.longTaskBudgetMs / 2) throttled = false;\n    st.mode = !cfg.enabled ? 'off' : suspended() ? 'suspended' : throttled ? 'throttled' : 'normal';\n    if (performance.memory) st.heapMB = Math.round(performance.memory.usedJSHeapSize / 1048576);\n  }, 2000);\n\n  // ---- WebGL context cap: lose the oldest contexts beyond the limit\n  const glList = [];\n  const origGet = HTMLCanvasElement.prototype.getContext;\n  HTMLCanvasElement.prototype.getContext = function (type, ...r) {\n    const c = origGet.call(this, type, ...r);\n    if (cfg.enabled && c && /webgl/i.test(type) && !glList.some(w => w.deref() === c)) {\n      glList.push(new WeakRef(c));\n      for (let i = glList.length - 1; i >= 0; i--) if (!glList[i].deref()) glList.splice(i, 1);\n      while (glList.length > cfg.maxWebGL) {\n        const old = glList.shift().deref();\n        const ext = old && old.getExtension && old.getExtension('WEBGL_lose_context');\n        if (ext) { try { ext.loseContext(); st.webglLost++; } catch (_) {} }\n      }\n    }\n    return c;\n  };\n\n  // ---- Config + HUD (no extension APIs: config comes from window.__CFG, injected by the Worker or your own <script>)\n  Object.assign(cfg, window.__CFG || {});\n  window.__gov = { cfg, stats: st };\n  if (cfg.hud !== false && window === window.top) {\n    const mount = () => {\n      const host = document.createElement('div');\n      const root = host.attachShadow({ mode: 'closed' });\n      root.innerHTML = '<style>div{position:fixed;left:8px;bottom:8px;z-index:2147483647;font:11px/1.3 system-ui,sans-serif;background:#111c;color:#fff;padding:4px 8px;border-radius:12px;cursor:pointer;backdrop-filter:blur(4px)}</style><div></div>';\n      const el = root.querySelector('div');\n      let hidden = false;\n      el.onclick = () => { hidden = !hidden; paint(); };\n      const paint = () => {\n        el.textContent = hidden ? '\\u26A1' : `\\u26A1 ${st.mode} \\u00B7 suspended ${st.suspendedCalls} \\u00B7 frames skipped ${st.framesSkipped} \\u00B7 heap ${st.heapMB}MB`;\n      };\n      paint(); N.si.call(window, paint, 2000);\n      document.documentElement.appendChild(host);\n    };\n    document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', mount) : mount();\n  }\n})();\n";

const BLOCKED_HOST = /^(localhost|.*\.local|.*\.internal|0\.0\.0\.0|127\..*|10\..*|192\.168\..*|169\.254\..*|172\.(1[6-9]|2\d|3[01])\..*|\[?::1\]?)$/i;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function landing(origin) {
  const bm = `javascript:location.href='${origin}/?u='+encodeURIComponent(location.href)`;
  return new Response(`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>${NAME}</title><style>:root{color-scheme:light dark}body{font:16px/1.5 system-ui;max-width:560px;margin:10vh auto;padding:0 16px}
input{width:100%;padding:10px;font:inherit;box-sizing:border-box}button{padding:10px 16px;font:inherit;margin-top:8px}code{word-break:break-all}</style>
<h1>${NAME}</h1><p>Open any article/page through this lens.</p>
<form action="/" method=get><input name=u placeholder="https://example.com/article" required autofocus><button>Open</button></form>
<p>Bookmarklet (drag to your bookmarks bar): <a href="${esc(bm)}">Open in ${NAME}</a></p>`,
    { headers: { 'content-type': 'text/html;charset=utf-8' } });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/inject.js')
      return new Response(INJECT, { headers: { 'content-type': 'application/javascript', 'cache-control': 'public,max-age=3600', 'access-control-allow-origin': '*' } });

    // Optional access key (set ACCESS_KEY in Worker variables) so strangers can't burn your free quota
    if (env.ACCESS_KEY) {
      const ck = /(?:^|;\s*)pk=([^;]+)/.exec(req.headers.get('cookie') || '');
      if (url.searchParams.get('key') === env.ACCESS_KEY) {
        url.searchParams.delete('key');
        return new Response(null, { status: 302, headers: { location: url.pathname + url.search, 'set-cookie': `pk=${env.ACCESS_KEY}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=31536000` } });
      }
      if (!ck || decodeURIComponent(ck[1]) !== env.ACCESS_KEY) return new Response('Access key required: add ?key=YOUR_KEY once.', { status: 401 });
    }

    let target = url.searchParams.get('u');
    if (!target) return landing(url.origin);
    if (!/^https?:\/\//i.test(target)) target = 'https://' + target;
    let t; try { t = new URL(target); } catch { return new Response('Bad URL', { status: 400 }); }
    if (!/^https?:$/.test(t.protocol) || BLOCKED_HOST.test(t.hostname) || t.hostname === url.hostname) return new Response('Blocked target', { status: 400 });
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('GET only', { status: 405 });

    const up = await fetch(t.href, {
      headers: { 'user-agent': req.headers.get('user-agent') || 'Mozilla/5.0', accept: 'text/html,application/xhtml+xml,*/*;q=0.8', 'accept-language': req.headers.get('accept-language') || 'en' },
      redirect: 'manual',
    });
    const loc = up.headers.get('location');
    if (up.status >= 300 && up.status < 400 && loc)
      return Response.redirect(`${url.origin}/?u=${encodeURIComponent(new URL(loc, t).href)}`, 302);
    const ct = up.headers.get('content-type') || '';
    if (!/text\/html|application\/xhtml/i.test(ct)) return Response.redirect(t.href, 302); // not a page: let the browser go direct

    let cfg = '{}';
    try { cfg = JSON.stringify(JSON.parse(env.CFG || '{}')).replace(/</g, '\\u003c'); } catch {}
    const inject = `<base href="${esc(up.url || t.href)}"><script>window.__CFG=${cfg}</script><script src="${url.origin}/inject.js"></script>`;
    let injected = false;
    const rw = new HTMLRewriter()
      .on('head', { element(el) { injected = true; el.prepend(inject, { html: true }); } })
      .on('body', { element(el) { if (!injected) { injected = true; el.prepend(inject, { html: true }); } } })
      .on('a[href]', { element(el) {
        const h = el.getAttribute('href');
        if (!h || h.startsWith('#') || /^(mailto|tel|sms|javascript):/i.test(h)) return;
        try { const abs = new URL(h, up.url || t.href); if (/^https?:$/.test(abs.protocol)) el.setAttribute('href', `${url.origin}/?u=${encodeURIComponent(abs.href)}`); } catch {}
      } })
      .on('meta[http-equiv]', { element(el) { if (/refresh|content-security-policy/i.test(el.getAttribute('http-equiv'))) el.remove(); } });

    const h = new Headers();
    h.set('content-type', ct);
    h.set('cache-control', 'no-store');
    h.set('x-proxied-by', NAME);
    h.set('referrer-policy', 'no-referrer');
    return rw.transform(new Response(up.body, { status: up.status, headers: h }));
  },
};
