from __future__ import annotations

import json

DEFAULT_POLICY = {
    "restore_context_menu": True,
    "restore_copy": True,
    "restore_selection": True,
    "normalise_scroll": True,
    "guard_history": True,
    "history_limit_per_minute": 20,
    "block_popups": True,
    "block_external_protocols": True,
}

def build_init_script(policy: dict | None = None, allowed_popup_origins: list[str] | None = None) -> str:
    config = {**DEFAULT_POLICY, **(policy or {})}
    config["allowed_popup_origins"] = list(allowed_popup_origins or [])
    return r"""
(() => {
  if (window.__BAST_FIREWALL__) return;
  window.__BAST_FIREWALL__ = true;
  const policy = __BAST_CONFIG__;
  const emit = (kind, detail = {}) => {
    try { window.dispatchEvent(new CustomEvent("bast-firewall-event", {detail:{kind, ...detail}})); } catch {}
  };

  const protectedEvents = new Set();
  if (policy.restore_context_menu) protectedEvents.add("contextmenu");
  if (policy.restore_copy) { protectedEvents.add("copy"); protectedEvents.add("cut"); }
  if (policy.restore_selection) protectedEvents.add("selectstart");
  if (policy.normalise_scroll) { protectedEvents.add("wheel"); protectedEvents.add("touchmove"); }

  const nativePreventDefault = Event.prototype.preventDefault;
  Event.prototype.preventDefault = function(...args) {
    if (this.isTrusted && protectedEvents.has(this.type)) {
      emit("suppressed-page-cancellation-ignored", {event:this.type});
      return;
    }
    return Reflect.apply(nativePreventDefault, this, args);
  };

  if (policy.normalise_scroll || policy.restore_selection) {
    const installStyles = () => {
      if (!document.documentElement || document.getElementById("__bast_page_guard__")) return;
      const style = document.createElement("style");
      style.id = "__bast_page_guard__";
      const rules = [];
      if (policy.normalise_scroll) rules.push("html,body{scroll-behavior:auto!important;overscroll-behavior:auto!important}");
      if (policy.restore_selection) rules.push("body,body *:not(input):not(textarea):not(select):not(button){user-select:text!important;-webkit-user-select:text!important}");
      style.textContent = rules.join(" ");
      document.documentElement.appendChild(style);
    };
    if (document.documentElement) installStyles();
    else document.addEventListener("DOMContentLoaded", installStyles, {once:true});
  }

  if (policy.guard_history) {
    const nativePush = history.pushState.bind(history);
    const calls = [];
    history.pushState = function(...args) {
      const now = Date.now();
      while (calls.length && now - calls[0] > 60000) calls.shift();
      calls.push(now);
      const maximum = Math.max(2, Number(policy.history_limit_per_minute) || 20);
      if (calls.length > maximum) {
        emit("history-push-blocked", {count:calls.length, windowSeconds:60});
        return;
      }
      return nativePush(...args);
    };
  }

  if (policy.block_popups) {
    const allowed = new Set(policy.allowed_popup_origins || []);
    const nativeOpen = window.open.bind(window);
    window.open = function(url, target, features) {
      try {
        const parsed = new URL(String(url || ""), location.href);
        if (parsed.origin !== location.origin && !allowed.has(parsed.origin)) {
          emit("popup-blocked", {origin:parsed.origin});
          return null;
        }
      } catch {
        emit("popup-blocked", {reason:"invalid-popup-url"});
        return null;
      }
      return nativeOpen(url, target, features);
    };
  }

  if (policy.block_external_protocols) {
    document.addEventListener("click", event => {
      if (!event.isTrusted) return;
      const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!anchor) return;
      let parsed;
      try { parsed = new URL(anchor.href, location.href); } catch { return; }
      if (!["http:", "https:"].includes(parsed.protocol)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        emit("external-protocol-blocked", {protocol:parsed.protocol});
      }
    }, true);
  }
})();
""".replace("__BAST_CONFIG__", json.dumps(config, separators=(",", ":")))
