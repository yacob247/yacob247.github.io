// Served to visitors at https://<publisher-host>/__envizion/notice.js
// Free of backticks and dollar-brace sequences so it can live in a template literal.
// It never claims an ad was shown: "loaded" only means the script file arrived.

export const NOTICE_SCRIPT = `/* Envizion Ads visitor notice. Served from this site's own hostname. */
(function () {
  "use strict";
  if (window.EnvizionAds) { return; }

  var script = document.currentScript;
  function attr(name) { return (script && script.getAttribute(name)) || ""; }
  function httpsUrl(value) {
    if (!value) { return ""; }
    try { var u = new URL(value, location.href); return u.protocol === "https:" ? u.href : ""; } catch (e) { return ""; }
  }

  var publisher = attr("data-publisher") || "This website";
  var policyUrl = httpsUrl(attr("data-policy-url"));
  var altUrl = httpsUrl(attr("data-alt-url"));
  var adProvider = attr("data-ad-provider");
  var adSrc = httpsUrl(attr("data-ad-src"));
  var COOKIE = "envizion_consent";
  var serverSignal = attr("data-privacy-signal") === "true";
  var signal = serverSignal ? "server-opt-out" :
    ((navigator.globalPrivacyControl === true) ? "gpc" : ((navigator.doNotTrack === "1" || window.doNotTrack === "1") ? "dnt" : ""));
  var listeners = [];
  var adState = "not_requested";
  var consent = readCookie();
  var forceBanner = false;
  var errorMsg = "";
  var root = null;

  function readCookie() {
    var parts = document.cookie ? document.cookie.split("; ") : [];
    for (var i = 0; i < parts.length; i++) {
      if (parts[i].indexOf(COOKIE + "=") === 0) {
        var v = parts[i].slice(COOKIE.length + 1);
        if (v === "granted" || v === "denied") { return v; }
      }
    }
    return "";
  }

  function make(tag, text, styles) {
    var n = document.createElement(tag);
    if (text) { n.textContent = text; }
    if (styles) { Object.assign(n.style, styles); }
    return n;
  }

  function button(label, handler, small) {
    var b = make("button", label, {
      font: "inherit", padding: small ? "4px 10px" : "8px 16px", minHeight: small ? "32px" : "40px",
      cursor: "pointer", border: "1px solid #111", background: "#fff", color: "#111", borderRadius: "4px"
    });
    if (small) { b.style.fontSize = "12px"; }
    b.type = "button";
    b.addEventListener("click", handler);
    return b;
  }

  function notify() {
    for (var i = 0; i < listeners.length; i++) { try { listeners[i](consent); } catch (e) {} }
    try { document.dispatchEvent(new CustomEvent("envizion:consent", { detail: { consent: consent } })); } catch (e) {}
  }

  function beacon(eventName) {
    try {
      fetch("/__envizion/beacon", {
        method: "POST", credentials: "same-origin", keepalive: true,
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ event: eventName })
      }).catch(function () {});
    } catch (e) {}
  }

  function loadAds() {
    if (consent !== "granted" || signal || adProvider !== "script" || !adSrc || adState !== "not_requested") { return; }
    adState = "loading";
    var s = document.createElement("script");
    s.src = adSrc;
    s.async = true;
    s.onload = function () { adState = "loaded"; beacon("ad_script_loaded"); };
    s.onerror = function () { adState = "failed"; beacon("ad_script_failed"); };
    document.head.appendChild(s);
  }

  function choose(value) {
    fetch("/__envizion/consent", {
      method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ choice: value })
    }).then(function (r) {
      if (!r.ok) { throw new Error("save failed"); }
      consent = value; forceBanner = false; errorMsg = "";
      notify(); render(); loadAds();
    }).catch(function () {
      errorMsg = "Your choice could not be saved. Please try again.";
      render();
    });
  }

  function render() {
    if (root && root.parentNode) { root.parentNode.removeChild(root); }
    root = null;
    if (!document.body) { return; }
    var showBanner = forceBanner || consent === "" || (signal && consent === "granted");

    if (showBanner) {
      root = make("div", "", {
        position: "fixed", left: "0", right: "0", bottom: "0", zIndex: "2147483000", background: "#fff", color: "#111",
        borderTop: "2px solid #111", padding: "16px", boxShadow: "0 -2px 12px rgba(0,0,0,0.2)",
        font: "14px/1.5 system-ui, -apple-system, Segoe UI, Roboto, sans-serif"
      });
      root.setAttribute("role", "region");
      root.setAttribute("aria-label", "Advertising notice");
      var text = publisher + " uses Envizion Ads for its advertising integration. " +
        "If you accept, this site may request ads from its approved provider and store your choice in a cookie used only on this site. " +
        "If you decline, Envizion will not request ads.";
      if (signal) {
        text = "Your browser is sending a privacy opt-out signal. Envizion will not request optional advertising scripts for this visit.";
      }
      root.appendChild(make("p", text, { margin: "0 0 12px" }));
      if (errorMsg) { root.appendChild(make("p", errorMsg, { margin: "0 0 12px", fontWeight: "600" })); }
      var row = make("div", "", { display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center" });
      if (!signal) row.appendChild(button("Accept", function () { choose("granted"); }));
      row.appendChild(button("Decline", function () { choose("denied"); }));
      if (altUrl) {
        var alt = make("a", "Use the publisher's alternative", { color: "#111", marginLeft: "8px" });
        alt.href = altUrl; row.appendChild(alt);
      }
      if (policyUrl) {
        var link = make("a", "Privacy policy", { color: "#111", marginLeft: "8px" });
        link.href = policyUrl; link.target = "_blank"; link.rel = "noopener noreferrer"; row.appendChild(link);
      }
      root.appendChild(row);
    } else {
      root = make("div", "", { position: "fixed", left: "8px", bottom: "8px", zIndex: "2147483000" });
      root.appendChild(button("Ad preferences", function () { forceBanner = true; render(); }, true));
    }
    document.body.appendChild(root);
  }

  window.EnvizionAds = {
    version: "1.0.0",
    getConsent: function () { return consent || "unknown"; },
    getPrivacySignal: function () { return signal; },
    getAdScriptState: function () { return adState; },
    onConsentChange: function (cb) { if (typeof cb === "function") { listeners.push(cb); } },
    openPreferences: function () { forceBanner = true; render(); }
  };

  function start() { render(); loadAds(); }
  if (document.body) { start(); } else { document.addEventListener("DOMContentLoaded", start); }
})();
`;
