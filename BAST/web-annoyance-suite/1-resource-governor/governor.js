// Runs in the page's MAIN world at document_start so it can wrap timers/rAF/WebGL before any site code runs.
(() => {
  'use strict';
  if (window.__resourceGovernor) return;
  Object.defineProperty(window, '__resourceGovernor', { value: true });

  const cfg = { enabled: true, suspendAfterSec: 30, minBgInterval: 1000, longTaskBudgetMs: 2000,
                throttleFps: 30, focusLostFps: 15, maxWebGL: 6, memWarnMB: 1500 };
  const st = { suspendedCalls: 0, coalesced: 0, resumed: 0, framesSkipped: 0, throttleEntries: 0,
               longTaskMs: 0, webglLost: 0, heapMB: 0, mode: 'normal' };
  const now = () => performance.now();
  const N = { st: window.setTimeout, si: window.setInterval, ct: window.clearTimeout, ci: window.clearInterval,
              raf: window.requestAnimationFrame.bind(window), caf: window.cancelAnimationFrame.bind(window) };

  let hiddenSince = document.hidden ? now() : 0;
  let throttled = false, throttleUntil = 0;
  const audioCtxs = new Set(), rtcConns = new Set();

  // ---- Exemptions: never starve pages that are legitimately busy in the background (music, calls)
  if (window.AudioContext) {
    const AC = window.AudioContext;
    window.AudioContext = class extends AC { constructor(...a) { super(...a); audioCtxs.add(this); } };
  }
  if (window.RTCPeerConnection) {
    const RC = window.RTCPeerConnection;
    window.RTCPeerConnection = class extends RC { constructor(...a) { super(...a); rtcConns.add(this); } };
  }
  let mc = { t: -1e9, v: false };
  function mediaActive() {
    const t = now();
    if (t - mc.t < 1500) return mc.v;
    let v = false;
    try {
      if (navigator.mediaSession && navigator.mediaSession.playbackState === 'playing') v = true;
      if (!v) for (const m of document.querySelectorAll('video,audio')) if (!m.paused && !m.ended && !m.muted && m.readyState > 2) { v = true; break; }
      if (!v) for (const c of audioCtxs) if (c.state === 'running') { v = true; break; }
      if (!v) for (const p of rtcConns) if (p.connectionState === 'connected') { v = true; break; }
      if (!v && document.pictureInPictureElement) v = true;
    } catch (_) {}
    mc = { t, v };
    return v;
  }
  const suspended = () => cfg.enabled && document.hidden && hiddenSince &&
    now() - hiddenSince > cfg.suspendAfterSec * 1000 && !mediaActive();

  // ---- Timers: delay in background, suspend (coalesce) after N seconds hidden, resume on visibility
  const deferred = new Map();
  function adjust(d) {
    d = Number(d) || 0;
    if (!cfg.enabled) return d;
    if (throttled) d = Math.max(d < 50 ? 50 : d, d * 2);
    if (document.hidden && !mediaActive()) d = Math.max(d, cfg.minBgInterval);
    return d;
  }
  window.setTimeout = function (fn, d, ...a) {
    if (typeof fn !== 'function' || !cfg.enabled) return N.st.call(window, fn, d, ...a);
    const id = N.st.call(window, function () {
      if (suspended()) { st.suspendedCalls++; deferred.set(id, () => fn.apply(this, a)); return; }
      fn.apply(this, a);
    }, adjust(d));
    return id;
  };
  window.setInterval = function (fn, d, ...a) {
    if (typeof fn !== 'function' || !cfg.enabled) return N.si.call(window, fn, d, ...a);
    const id = N.si.call(window, function () {
      if (suspended()) {
        st.suspendedCalls++;
        if (deferred.has(id)) st.coalesced++;
        deferred.set(id, () => fn.apply(this, a));
        return;
      }
      fn.apply(this, a);
    }, adjust(d));
    return id;
  };
  window.clearTimeout = function (id) { deferred.delete(id); return N.ct.call(window, id); };
  window.clearInterval = function (id) { deferred.delete(id); return N.ci.call(window, id); };

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenSince = now(); return; }
    hiddenSince = 0;
    let i = 0;
    for (const [id, run] of deferred) {            // resume: run each coalesced callback once, staggered
      deferred.delete(id); st.resumed++;
      N.st.call(window, () => { try { run(); } catch (e) { setTimeout(() => { throw e; }); } }, 16 * i++);
    }
  }, true);

  // ---- requestAnimationFrame: cap fps when the page is hogging the main thread or the window is unfocused
  let vid = 0, lastRun = 0, decision = { ts: -1, skip: false };
  const rafMap = new Map();
  window.requestAnimationFrame = function (cb) {
    if (!cfg.enabled) return N.raf(cb);
    const v = ++vid;
    const run = (ts) => {
      const fps = throttled ? cfg.throttleFps : (!document.hasFocus() ? cfg.focusLostFps : 0);
      if (decision.ts !== ts) {
        const min = fps ? 1000 / fps : 0;
        decision = { ts, skip: !!fps && ts - lastRun < min - 1 };
        if (!decision.skip) lastRun = ts;
      }
      if (decision.skip) { st.framesSkipped++; rafMap.set(v, N.raf(run)); return; }
      rafMap.delete(v);
      cb(ts);
    };
    rafMap.set(v, N.raf(run));
    return v;
  };
  window.cancelAnimationFrame = function (v) {
    if (rafMap.has(v)) { N.caf(rafMap.get(v)); rafMap.delete(v); } else N.caf(v);
  };

  // ---- Long-task budget (layout thrash / heavy JS) -> enter throttled mode
  const lt = [];
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) { lt.push([now(), e.duration]); st.longTaskMs += e.duration; }
    }).observe({ type: 'longtask', buffered: false });
  } catch (_) {}
  N.si.call(window, () => {
    const t = now();
    while (lt.length && t - lt[0][0] > 10000) lt.shift();
    const sum = lt.reduce((s, x) => s + x[1], 0);
    if (cfg.enabled && !throttled && sum > cfg.longTaskBudgetMs) {
      throttled = true; throttleUntil = t + 15000; st.throttleEntries++;
    } else if (throttled && t > throttleUntil && sum < cfg.longTaskBudgetMs / 2) throttled = false;
    st.mode = !cfg.enabled ? 'off' : suspended() ? 'suspended' : throttled ? 'throttled' : 'normal';
    if (performance.memory) st.heapMB = Math.round(performance.memory.usedJSHeapSize / 1048576);
  }, 2000);

  // ---- WebGL context cap: lose the oldest contexts beyond the limit
  const glList = [];
  const origGet = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...r) {
    const c = origGet.call(this, type, ...r);
    if (cfg.enabled && c && /webgl/i.test(type) && !glList.some(w => w.deref() === c)) {
      glList.push(new WeakRef(c));
      for (let i = glList.length - 1; i >= 0; i--) if (!glList[i].deref()) glList.splice(i, 1);
      while (glList.length > cfg.maxWebGL) {
        const old = glList.shift().deref();
        const ext = old && old.getExtension && old.getExtension('WEBGL_lose_context');
        if (ext) { try { ext.loseContext(); st.webglLost++; } catch (_) {} }
      }
    }
    return c;
  };

  // ---- Config + HUD (no extension APIs: config comes from window.__CFG, injected by the Worker or your own <script>)
  Object.assign(cfg, window.__CFG || {});
  window.__gov = { cfg, stats: st };
  if (cfg.hud !== false && window === window.top) {
    const mount = () => {
      const host = document.createElement('div');
      const root = host.attachShadow({ mode: 'closed' });
      root.innerHTML = '<style>div{position:fixed;left:8px;bottom:8px;z-index:2147483647;font:11px/1.3 system-ui,sans-serif;background:#111c;color:#fff;padding:4px 8px;border-radius:12px;cursor:pointer;backdrop-filter:blur(4px)}</style><div></div>';
      const el = root.querySelector('div');
      let hidden = false;
      el.onclick = () => { hidden = !hidden; paint(); };
      const paint = () => {
        el.textContent = hidden ? '\u26A1' : `\u26A1 ${st.mode} \u00B7 suspended ${st.suspendedCalls} \u00B7 frames skipped ${st.framesSkipped} \u00B7 heap ${st.heapMB}MB`;
      };
      paint(); N.si.call(window, paint, 2000);
      document.documentElement.appendChild(host);
    };
    document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', mount) : mount();
  }
})();
