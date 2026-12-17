// Resource Governor runtime. Runs in the page's MAIN world.
// It can regulate cooperative page work and page-owned timers/animation; it cannot read
// operating-system CPU/GPU utilisation or pre-empt arbitrary third-party JavaScript.
(() => {
  'use strict';
  if (window.__resourceGovernor) return;
  Object.defineProperty(window, '__resourceGovernor', { value: true });

  const defaults = {
    enabled: true,
    suspendAfterSec: 30,
    minBgInterval: 1000,
    longTaskBudgetMs: 1800,
    eventLoopLagTargetMs: 70,
    throttleFps: 24,
    focusLostFps: 12,
    minActiveFps: 15,
    maxActiveFps: 30,
    maxWebGL: 0,
    memWarnMB: 1500,
    minChunkMs: 1,
    maxChunkMs: 7,
    maxChunksPerSlice: 8,
    backgroundChunkDelayMs: 250,
    telemetryIntervalMs: 2500
  };
  const cfg = Object.assign({}, defaults, window.__CFG || {});
  const st = {
    mode: 'normal',
    localPressure: 0,
    globalPressure: 0,
    pressure: 0,
    eventLoopLagMs: 0,
    longTaskMs: 0,
    heapMB: 0,
    heapLimitMB: 0,
    chunkBudgetMs: cfg.maxChunkMs,
    queuedChunks: 0,
    suspendedCalls: 0,
    coalesced: 0,
    resumed: 0,
    framesSkipped: 0,
    throttleEntries: 0,
    webglLost: 0,
    activeTab: true,
    activeTasks: 0
  };

  const now = () => performance.now();
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, Number(n) || 0));
  const N = {
    st: window.setTimeout,
    si: window.setInterval,
    ct: window.clearTimeout,
    ci: window.clearInterval,
    raf: window.requestAnimationFrame.bind(window),
    caf: window.cancelAnimationFrame.bind(window)
  };

  let hiddenSince = document.hidden ? now() : 0;
  let audioCheck = { at: -1e9, active: false };
  let globalPressure = 0;
  let isActiveTab = !document.hidden && document.hasFocus();
  const audioContexts = new Set();
  const peerConnections = new Set();

  if (window.AudioContext) {
    const OriginalAudioContext = window.AudioContext;
    window.AudioContext = class extends OriginalAudioContext {
      constructor(...args) {
        super(...args);
        audioContexts.add(this);
      }
    };
  }
  if (window.RTCPeerConnection) {
    const OriginalPeerConnection = window.RTCPeerConnection;
    window.RTCPeerConnection = class extends OriginalPeerConnection {
      constructor(...args) {
        super(...args);
        peerConnections.add(this);
      }
    };
  }

  function mediaActive() {
    const t = now();
    if (t - audioCheck.at < 1500) return audioCheck.active;
    let active = false;
    try {
      if (navigator.mediaSession && navigator.mediaSession.playbackState === 'playing') active = true;
      if (!active) {
        for (const media of document.querySelectorAll('video,audio')) {
          if (!media.paused && !media.ended && !media.muted && media.readyState > 2) {
            active = true;
            break;
          }
        }
      }
      if (!active) for (const context of audioContexts) if (context.state === 'running') { active = true; break; }
      if (!active) for (const peer of peerConnections) if (peer.connectionState === 'connected') { active = true; break; }
      if (!active && document.pictureInPictureElement) active = true;
    } catch (_) {}
    audioCheck = { at: t, active };
    return active;
  }

  const suspended = () => cfg.enabled && document.hidden && hiddenSince &&
    now() - hiddenSince > cfg.suspendAfterSec * 1000 && !mediaActive();

  function currentPressure() {
    const local = st.localPressure;
    const combined = isActiveTab ? local * 0.72 + globalPressure * 0.28
      : Math.max(local * 0.75, globalPressure);
    return clamp(combined, 0, 1);
  }

  function computeChunkBudget() {
    const p = currentPressure();
    const min = Math.max(0.5, Number(cfg.minChunkMs) || 1);
    const max = Math.max(min, Number(cfg.maxChunkMs) || 7);
    let budget = max - p * (max - min);
    if (!isActiveTab || document.hidden) budget *= 0.55;
    return clamp(budget, 0.5, max);
  }

  function adjustDelay(delay) {
    let d = Math.max(0, Number(delay) || 0);
    if (!cfg.enabled) return d;
    const p = currentPressure();
    if (p > 0.12) d = Math.max(d < 50 ? 50 : d, d * (1 + p * 2.2));
    if (document.hidden && !mediaActive()) d = Math.max(d, cfg.minBgInterval);
    return d;
  }

  // Background timers are delayed. Repeating callbacks are coalesced rather than replayed
  // in a burst when the tab becomes visible again.
  const deferred = new Map();
  window.setTimeout = function (fn, delay, ...args) {
    if (typeof fn !== 'function' || !cfg.enabled) return N.st.call(window, fn, delay, ...args);
    let id;
    id = N.st.call(window, function () {
      if (suspended()) {
        st.suspendedCalls++;
        deferred.set(id, () => fn.apply(this, args));
        return;
      }
      fn.apply(this, args);
    }, adjustDelay(delay));
    return id;
  };
  window.setInterval = function (fn, delay, ...args) {
    if (typeof fn !== 'function' || !cfg.enabled) return N.si.call(window, fn, delay, ...args);
    const id = N.si.call(window, function () {
      if (suspended()) {
        st.suspendedCalls++;
        if (deferred.has(id)) st.coalesced++;
        deferred.set(id, () => fn.apply(this, args));
        return;
      }
      fn.apply(this, args);
    }, adjustDelay(delay));
    return id;
  };
  window.clearTimeout = function (id) { deferred.delete(id); return N.ct.call(window, id); };
  window.clearInterval = function (id) { deferred.delete(id); return N.ci.call(window, id); };

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      hiddenSince = now();
      isActiveTab = false;
      return;
    }
    hiddenSince = 0;
    let index = 0;
    for (const [id, run] of deferred) {
      deferred.delete(id);
      st.resumed++;
      N.st.call(window, () => {
        try { run(); } catch (error) { N.st.call(window, () => { throw error; }, 0); }
      }, Math.min(500, 24 * index++));
    }
  }, true);

  window.addEventListener('focus', () => { isActiveTab = !document.hidden; }, true);
  window.addEventListener('blur', () => { isActiveTab = false; }, true);

  // Cooperative chunk scheduler. A task must do a small amount of work and return true
  // when complete, or false when it needs another slice. A synchronous task cannot be
  // interrupted in the middle of a callback.
  let nextTaskId = 1;
  let chunkQueue = [];
  let chunkPumpScheduled = false;
  function schedulePump(delay) {
    if (chunkPumpScheduled || !cfg.enabled || !chunkQueue.length) return;
    chunkPumpScheduled = true;
    N.st.call(window, () => {
      chunkPumpScheduled = false;
      pumpChunks();
    }, Math.max(0, delay || 0));
  }
  function pumpChunks() {
    if (!cfg.enabled || !chunkQueue.length) {
      st.queuedChunks = chunkQueue.length;
      return;
    }
    const budget = computeChunkBudget();
    const deadline = now() + budget;
    let slices = 0;
    chunkQueue.sort((a, b) => b.priority - a.priority || a.createdAt - b.createdAt);
    while (chunkQueue.length && now() < deadline && slices < cfg.maxChunksPerSlice) {
      const task = chunkQueue.shift();
      if (task.cancelled) continue;
      let done = false;
      try {
        done = task.step({
          deadline,
          pressure: currentPressure(),
          timeRemaining: () => Math.max(0, deadline - now()),
          shouldYield: () => now() >= deadline || (!isActiveTab && currentPressure() > 0.82)
        }) === true;
      } catch (error) {
        task.cancelled = true;
        if (typeof task.onError === 'function') {
          try { task.onError(error); } catch (_) {}
        }
      }
      if (done) task.cancelled = true;
      else if (!task.cancelled) chunkQueue.push(task);
      slices++;
    }
    st.queuedChunks = chunkQueue.length;
    st.activeTasks = chunkQueue.length;
    st.chunkBudgetMs = budget;
    if (chunkQueue.length) schedulePump(document.hidden ? cfg.backgroundChunkDelayMs : 12);
  }

  function scheduleChunked(step, options) {
    if (typeof step !== 'function') throw new TypeError('scheduleChunked expects a function.');
    const opts = options || {};
    const task = {
      id: nextTaskId++,
      step,
      priority: clamp(opts.priority == null ? 0 : opts.priority, -10, 10),
      createdAt: now(),
      cancelled: false,
      onError: opts.onError
    };
    chunkQueue.push(task);
    st.queuedChunks = chunkQueue.length;
    schedulePump(0);
    return Object.freeze({
      id: task.id,
      cancel: () => {
        task.cancelled = true;
        chunkQueue = chunkQueue.filter(item => item !== task);
        st.queuedChunks = chunkQueue.length;
      }
    });
  }

  // requestAnimationFrame is capped according to pressure and tab priority.
  let rafId = 0;
  let lastFrameTime = 0;
  let rafDecision = { timestamp: -1, skip: false };
  const rafMap = new Map();
  window.requestAnimationFrame = function (callback) {
    if (!cfg.enabled) return N.raf(callback);
    const id = ++rafId;
    const run = (timestamp) => {
      const p = currentPressure();
      let fps = 0;
      if (document.hidden || !isActiveTab || !document.hasFocus()) fps = cfg.focusLostFps;
      else if (p > 0.18) {
        const maxFps = Number(cfg.maxActiveFps) || 30;
        const minFps = Number(cfg.minActiveFps) || 15;
        fps = maxFps - p * (maxFps - minFps);
      }
      if (rafDecision.timestamp !== timestamp) {
        const minimum = fps ? 1000 / fps : 0;
        rafDecision = { timestamp, skip: !!fps && timestamp - lastFrameTime < minimum - 1 };
        if (!rafDecision.skip) lastFrameTime = timestamp;
      }
      if (rafDecision.skip) {
        st.framesSkipped++;
        rafMap.set(id, N.raf(run));
        return;
      }
      rafMap.delete(id);
      callback(timestamp);
    };
    rafMap.set(id, N.raf(run));
    return id;
  };
  window.cancelAnimationFrame = function (id) {
    if (rafMap.has(id)) {
      N.caf(rafMap.get(id));
      rafMap.delete(id);
    } else N.caf(id);
  };

  // Long-task, event-loop-lag and heap observations form a pressure estimate. The
  // browser does not expose reliable total-machine GPU utilisation to ordinary pages.
  const longTasks = [];
  let expectedTick = now() + 1000;
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        longTasks.push([now(), entry.duration]);
        st.longTaskMs += entry.duration;
      }
    }).observe({ type: 'longtask', buffered: false });
  } catch (_) {}

  function updateMetrics() {
    const t = now();
    const lag = Math.max(0, t - expectedTick);
    expectedTick = t + 1000;
    st.eventLoopLagMs = document.hidden ? 0 : lag;
    while (longTasks.length && t - longTasks[0][0] > 10000) longTasks.shift();
    const longTotal = longTasks.reduce((sum, entry) => sum + entry[1], 0);
    let heapRatio = 0;
    if (performance.memory) {
      st.heapMB = Math.round(performance.memory.usedJSHeapSize / 1048576);
      st.heapLimitMB = Math.round(performance.memory.jsHeapSizeLimit / 1048576);
      if (st.heapLimitMB > 0) heapRatio = st.heapMB / st.heapLimitMB;
    }
    const longRatio = longTotal / Math.max(250, Number(cfg.longTaskBudgetMs) || 1800);
    const lagRatio = document.hidden ? 0 : st.eventLoopLagMs / Math.max(25, Number(cfg.eventLoopLagTargetMs) || 70);
    st.localPressure = clamp(Math.max(longRatio, lagRatio, heapRatio > 0.72 ? (heapRatio - 0.55) / 0.4 : 0), 0, 1);
    st.globalPressure = globalPressure;
    st.pressure = currentPressure();
    st.chunkBudgetMs = computeChunkBudget();
    st.queuedChunks = chunkQueue.length;
    st.activeTab = isActiveTab;
    st.mode = !cfg.enabled ? 'off' : suspended() ? 'background-suspended'
      : st.pressure > 0.72 ? 'high-pressure' : st.pressure > 0.25 ? 'balanced' : 'normal';

    if (now() - lastTelemetryAt >= cfg.telemetryIntervalMs) {
      lastTelemetryAt = now();
      try {
        window.postMessage({
          source: 'WAS_RESOURCE_GOVERNOR',
          type: 'WAS_GOV_TELEMETRY',
          telemetry: {
            localPressure: st.localPressure,
            eventLoopLagMs: st.eventLoopLagMs,
            longTaskMs: longTotal,
            heapMB: st.heapMB,
            hidden: document.hidden,
            active: isActiveTab
          }
        }, '*');
      } catch (_) {}
    }
  }
  let lastTelemetryAt = -1e9;
  N.si.call(window, updateMetrics, 1000);

  // Cross-tab policy arrives from the optional browser extension. This is a cooperative
  // signal, not a trusted security boundary; the page can always inspect its own runtime.
  window.addEventListener('message', (event) => {
    if (event.source !== window || !event.data || event.data.source !== 'WAS_RESOURCE_GOVERNOR_EXTENSION') return;
    const data = event.data;
    if (data.type === 'WAS_GOV_POLICY') {
      globalPressure = clamp(data.globalPressure, 0, 1);
      isActiveTab = !!data.active && !document.hidden;
      st.globalPressure = globalPressure;
      st.activeTab = isActiveTab;
      if (chunkQueue.length) schedulePump(0);
    } else if (data.type === 'WAS_GOV_DISABLE') {
      cfg.enabled = false;
      chunkQueue = [];
      st.queuedChunks = 0;
      st.mode = 'off';
    } else if (data.type === 'WAS_GOV_ENABLE') {
      cfg.enabled = true;
      schedulePump(0);
    }
  });

  // Keep the legacy HUD/API surface while exposing the cooperative scheduler.
  window.WASResourceGovernor = Object.freeze({
    scheduleChunked,
    getStats: () => Object.assign({}, st),
    setEnabled: (enabled) => {
      cfg.enabled = !!enabled;
      if (cfg.enabled) schedulePump(0);
      else {
        chunkQueue = [];
        st.queuedChunks = 0;
        st.mode = 'off';
      }
    }
  });
  window.__gov = { cfg, stats: st, scheduleChunked, getStats: () => Object.assign({}, st) };

  // Retain the existing per-page WebGL context safeguard; this is a context-count
  // ceiling, not a GPU-utilisation meter.
  const glContexts = [];
  const originalGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...args) {
    const context = originalGetContext.call(this, type, ...args);
    if (cfg.enabled && Number(cfg.maxWebGL) > 0 && context && /webgl/i.test(type) && !glContexts.some(ref => ref.deref() === context)) {
      glContexts.push(new WeakRef(context));
      for (let i = glContexts.length - 1; i >= 0; i--) if (!glContexts[i].deref()) glContexts.splice(i, 1);
      while (glContexts.length > Number(cfg.maxWebGL)) {
        const oldest = glContexts.shift().deref();
        const extension = oldest && oldest.getExtension && oldest.getExtension('WEBGL_lose_context');
        if (extension) {
          try { extension.loseContext(); st.webglLost++; } catch (_) {}
        }
      }
    }
    return context;
  };

  if (cfg.hud !== false && window === window.top) {
    const mount = () => {
      const host = document.createElement('div');
      const root = host.attachShadow({ mode: 'closed' });
      root.innerHTML = '<style>div{position:fixed;left:8px;bottom:8px;z-index:2147483647;font:11px/1.35 system-ui,sans-serif;background:#111c;color:#fff;padding:5px 9px;border-radius:12px;cursor:pointer;backdrop-filter:blur(4px)}</style><div></div>';
      const el = root.querySelector('div');
      let collapsed = false;
      el.onclick = () => { collapsed = !collapsed; paint(); };
      const paint = () => {
        if (collapsed) { el.textContent = '⚡'; return; }
        el.textContent = '⚡ ' + st.mode + ' · pressure ' + Math.round(st.pressure * 100) +
          '% · chunks ' + st.queuedChunks + ' · budget ' + st.chunkBudgetMs.toFixed(1) + 'ms';
      };
      paint();
      N.si.call(window, paint, 2000);
      document.documentElement.appendChild(host);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
    else mount();
  }
})();