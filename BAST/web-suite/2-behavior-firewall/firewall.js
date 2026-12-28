// Browser-Behavior Firewall. Must run before page scripts (the Worker injects it first in <head>).
(() => {
  'use strict';
  if (window.__bfw) return;
  Object.defineProperty(window, '__bfw', { value: true });
  const cfg = { history: true, scroll: true, clipboard: true, popups: true, protocols: true, shortcuts: true, dialogs: true, hud: true };
  Object.assign(cfg, window.__CFG || {});
  const cnt = { history: 0, scroll: 0, clipboard: 0, popups: 0, protocols: 0, shortcuts: 0, dialogs: 0 };
  window.__bfwStats = cnt;
  const on = (k) => cfg[k] !== false;
  const active = () => !!(navigator.userActivation && navigator.userActivation.isActive);
  const now = () => performance.now();
  const hit = (k, text, action) => { cnt[k]++; if (text) toast(text, action); };

  // ---------- toast UI (closed shadow root so the page can't style/read it) ----------
  let tbox;
  function toast(text, action) {
    if (!document.documentElement) return;
    if (!tbox) {
      const host = document.createElement('div');
      const root = host.attachShadow({ mode: 'closed' });
      root.innerHTML = '<style>.b{position:fixed;right:10px;bottom:10px;z-index:2147483647;display:flex;flex-direction:column;gap:6px;font:12px/1.35 system-ui,sans-serif}.t{background:#1f2937;color:#fff;padding:8px 10px;border-radius:8px;max-width:320px;word-break:break-all;box-shadow:0 2px 10px #0006}button{margin-left:8px;font:inherit;border:0;border-radius:5px;padding:2px 8px;background:#60a5fa;color:#000;cursor:pointer}</style><div class="b"></div>';
      tbox = root.querySelector('.b');
      document.documentElement.appendChild(host);
    }
    while (tbox.children.length >= 3) tbox.firstChild.remove();
    const t = document.createElement('div'); t.className = 't'; t.textContent = text;
    if (action) { const b = document.createElement('button'); b.textContent = action.label; b.onclick = () => { action.fn(); t.remove(); }; t.append(b); }
    tbox.append(t);
    setTimeout(() => t.remove(), 9000);
  }
  const isEditable = (el) => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

  // ---------- 1. History pollution: pushState without user activation (or in bursts) becomes replaceState ----------
  const H = History.prototype, push = H.pushState, rep = H.replaceState, pushTimes = [];
  H.pushState = function (s, t, u) {
    if (on('history')) {
      const t0 = now();
      while (pushTimes.length && t0 - pushTimes[0] > 2000) pushTimes.shift();
      pushTimes.push(t0);
      if (!active() || pushTimes.length > 3) { hit('history'); return rep.call(this, s, t, u); }
    }
    return push.call(this, s, t, u);
  };

  // ---------- 2. Scroll physics: passive wheel/touch listeners, neutralised preventDefault, native wheel restored ----------
  const WHEEL = new Set(['wheel', 'mousewheel', 'DOMMouseScroll', 'touchstart', 'touchmove']);
  const ael = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (type, fn, opt) {
    if (on('scroll') && WHEEL.has(type)) {
      if (opt === undefined || typeof opt === 'boolean') opt = { capture: !!opt, passive: true };
      else if (opt && typeof opt === 'object' && opt.passive !== true) opt = Object.assign({}, opt, { passive: true });
    }
    return ael.call(this, type, fn, opt);
  };
  const NOCLIP = new Set(['contextmenu', 'copy', 'cut', 'paste', 'selectstart', 'dragstart']);
  const pd = Event.prototype.preventDefault;
  Event.prototype.preventDefault = function () {
    if (this.isTrusted) {
      const t = this.type;
      if (on('scroll') && (t === 'wheel' || t === 'mousewheel' || t === 'touchmove')) { hit('scroll'); return; }
      if (on('clipboard') && NOCLIP.has(t) && !((t === 'copy' || t === 'cut' || t === 'paste') && isEditable(this.target))) { hit('clipboard'); return; }
    }
    return pd.call(this);
  };
  const WHEEL_OK = 'canvas,iframe,video,textarea,select,[contenteditable],.leaflet-container,.mapboxgl-map,.gm-style,.ol-viewport,[data-allow-wheel]';
  ael.call(window, 'wheel', (e) => {
    if (!on('scroll') || e.ctrlKey || !e.isTrusted) return;
    const el = e.target;
    if (el && el.closest && el.closest(WHEEL_OK)) return;
    e.stopImmediatePropagation(); // page-side wheel handlers (scrolljacking libs) never see it; the browser scrolls natively
    cnt.scroll++;
  }, { capture: true, passive: true });

  // ---------- 3. Copy / paste / right-click / selection locks ----------
  for (const t of NOCLIP) {
    ael.call(window, t, (e) => {
      if (!on('clipboard') || !e.isTrusted) return;
      if ((t === 'copy' || t === 'cut' || t === 'paste') && isEditable(e.target)) return;
      const el = e.target, de = document.documentElement, b = document.body;
      const inline = [el, de, b].some(n => n && n.getAttribute && n.getAttribute('on' + t) !== null);
      e.stopImmediatePropagation();
      if (inline) cnt.clipboard++;
    }, true);
    const name = 'on' + t;
    for (const target of [window, Document.prototype, HTMLElement.prototype]) {
      try { Object.defineProperty(target, name, { configurable: true, get() { return null; }, set(v) { if (v && on('clipboard')) cnt.clipboard++; } }); } catch (_) {}
    }
  }
  const css = document.createElement('style');
  css.textContent = '*,*::before,*::after{-webkit-user-select:text!important;user-select:text!important;-webkit-touch-callout:default!important}';
  if (on('clipboard')) (document.head || document.documentElement).appendChild(css);

  // ---------- 4. Keyboard shortcut hijacking (Ctrl+F/C/V/A/S/P/U, F12, DevTools keys) ----------
  ael.call(window, 'keydown', (e) => {
    if (!on('shortcuts') || !e.isTrusted || !e.key) return;
    const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
    const dev = e.key === 'F12' || (mod && e.shiftKey && 'ijc'.includes(k) && k.length === 1) || (mod && k === 'u');
    const std = mod && k.length === 1 && 'fcvxaspg'.includes(k) && !isEditable(e.target);
    if (dev || std) { e.stopImmediatePropagation(); cnt.shortcuts++; }
  }, true);

  // ---------- 5. Popups / pop-unders / click hijacks ----------
  let lastClick = { t: 0, el: null, trusted: false };
  const SAFE = /^(https?|mailto|tel|sms|blob|data|about|javascript|ftp):/i;
  const custom = (u) => { try { const s = String(u); return /^[a-z][a-z0-9+.-]*:/i.test(s) && !SAFE.test(s); } catch { return false; } };
  const sameOrigin = (u) => { try { return new URL(u, location.href).origin === location.origin; } catch { return false; } };
  const wopen = window.open;
  window.open = function (u, ...r) {
    if (on('protocols') && u && custom(u)) { hit('protocols', 'Blocked app launch: ' + String(u).slice(0, 80), { label: 'Allow once', fn: () => wopen.call(window, u) }); return null; }
    if (on('popups')) {
      const el = lastClick.el;
      const real = active() && lastClick.trusted && now() - lastClick.t < 1000 && el && el.closest && el.closest('a,button,input,summary,[role=button],[role=link]');
      if (!real && !(u && sameOrigin(u) && active())) {
        hit('popups', 'Blocked popup' + (u ? ': ' + String(u).slice(0, 80) : ''), u ? { label: 'Open', fn: () => wopen.call(window, u, ...r) } : null);
        return null;
      }
    }
    return wopen.call(this, u, ...r);
  };
  ael.call(window, 'click', (e) => {
    lastClick = { t: now(), el: e.target, trusted: e.isTrusted };
    const a = e.target && e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    if (on('protocols') && custom(a.getAttribute('href'))) {
      e.preventDefault(); e.stopImmediatePropagation();
      hit('protocols', 'Blocked app launch: ' + a.getAttribute('href').slice(0, 80), { label: 'Allow once', fn: () => { location.href = a.getAttribute('href'); } });
      return;
    }
    if (on('popups') && !e.isTrusted && !a.hasAttribute('download') && (a.target === '_blank' || a.origin !== location.origin)) {
      e.preventDefault(); e.stopImmediatePropagation();
      hit('popups', 'Blocked scripted link click to ' + a.href.slice(0, 80), { label: 'Open', fn: () => wopen.call(window, a.href) });
    }
  }, true);

  // ---------- 6. alert/confirm/prompt flooding ----------
  const dl = [];
  for (const n of ['alert', 'confirm', 'prompt']) {
    const orig = window[n];
    window[n] = function (...a) {
      if (on('dialogs')) {
        const t = now(); while (dl.length && t - dl[0] > 15000) dl.shift();
        dl.push(t);
        if (dl.length > 3 || (!active() && dl.length > 1)) { hit('dialogs'); return n === 'confirm' ? false : null; }
      }
      return orig.apply(this, a);
    };
  }

  // ---------- 7. Hidden iframes that launch custom protocols; inline on* lock handlers ----------
  const LOCKS = ['oncontextmenu', 'onselectstart', 'oncopy', 'oncut', 'onpaste', 'ondragstart'];
  const sweep = (n) => {
    if (!n || n.nodeType !== 1) return;
    if (n.tagName === 'IFRAME' && on('protocols') && custom(n.getAttribute('src'))) { n.remove(); cnt.protocols++; return; }
    if (on('clipboard')) for (const a of LOCKS) if (n.hasAttribute(a)) { n.removeAttribute(a); cnt.clipboard++; }
  };
  new MutationObserver((ms) => {
    for (const m of ms) { if (m.type === 'attributes') sweep(m.target); else m.addedNodes.forEach(sweep); }
  }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', ...LOCKS] });
  document.addEventListener('DOMContentLoaded', () => { sweep(document.documentElement); sweep(document.body); }, { once: true });

  // ---------- HUD ----------
  if (cfg.hud !== false && window === window.top) {
    const mount = () => {
      const host = document.createElement('div'), root = host.attachShadow({ mode: 'closed' });
      root.innerHTML = '<style>div{position:fixed;left:8px;bottom:8px;z-index:2147483647;font:11px/1.3 system-ui,sans-serif;background:#111c;color:#fff;padding:4px 8px;border-radius:12px;cursor:pointer}</style><div></div>';
      const el = root.querySelector('div'); let hidden = false;
      const paint = () => { const n = Object.values(cnt).reduce((a, b) => a + b, 0); el.textContent = hidden ? '\u{1F6E1}' : `\u{1F6E1} blocked ${n} (hist ${cnt.history} \u00B7 scroll ${cnt.scroll} \u00B7 clip ${cnt.clipboard} \u00B7 popup ${cnt.popups} \u00B7 proto ${cnt.protocols})`; };
      el.onclick = () => { hidden = !hidden; paint(); };
      paint(); setInterval(paint, 1500);
      document.documentElement.appendChild(host);
    };
    document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', mount) : mount();
  }
})();
