(function () {
  "use strict";
  var script = document.currentScript;
  if (!script || script.dataset.envizionLoaded === "true") return;
  script.dataset.envizionLoaded = "true";

  var workerBase = new URL(script.src).origin;
  var host = (script.dataset.envizionHost || window.location.hostname).trim().toLowerCase();
  var visitKey = "envizion:visits:" + host;
  var consentKey = "envizion:ad-consent:" + host;

  function hasPrivacyOptOut() {
    try {
      return navigator.globalPrivacyControl === true || window.doNotTrack === "1" ||
        navigator.doNotTrack === "1" || navigator.msDoNotTrack === "1";
    } catch (_) { return false; }
  }
  function get(key) { try { return localStorage.getItem(key); } catch (_) { return null; } }
  function set(key, value) { try { localStorage.setItem(key, value); } catch (_) {} }
  function remove(key) { try { localStorage.removeItem(key); } catch (_) {} }

  function inScope(config) {
    var current = new URL(window.location.href);
    var path = current.pathname.replace(/\/+$/, "") || "/";
    var scope = config.scope || { type: "hostname" };
    if (scope.type === "hostname") return true;
    var target = new URL(String(scope.value || "/"), current.origin);
    var wanted = target.pathname.replace(/\/+$/, "") || "/";
    if (scope.type === "path_prefix") return path === wanted || path.indexOf(wanted + "/") === 0;
    if (scope.type === "exact_url") {
      if (path !== wanted) return false;
      for (var pair of target.searchParams.entries()) {
        if (!current.searchParams.getAll(pair[0]).includes(pair[1])) return false;
      }
      return true;
    }
    return false;
  }

  // A cosmetic-filter test only; this is heuristic and can produce false positives.
  function detectAdBlocking() {
    return new Promise(function (resolve) {
      var bait = document.createElement("div");
      bait.className = "adsbox ad-placement ad-unit ad-banner";
      bait.setAttribute("aria-hidden", "true");
      bait.style.cssText = "position:absolute!important;left:-10000px!important;top:-10000px!important;width:10px!important;height:10px!important;overflow:hidden!important;";
      (document.body || document.documentElement).appendChild(bait);
      requestAnimationFrame(function () {
        var style = getComputedStyle(bait);
        var blocked = !bait.isConnected || bait.offsetHeight === 0 || bait.offsetWidth === 0 ||
          style.display === "none" || style.visibility === "hidden";
        bait.remove();
        resolve(blocked);
      });
    });
  }

  function node(tag, text, className) {
    var el = document.createElement(tag);
    if (text) el.textContent = text;
    if (className) el.className = className;
    return el;
  }
  function close(element) {
    if (element && element.parentNode) element.parentNode.removeChild(element);
    document.documentElement.classList.remove("envizion-lock-scroll");
    document.body.classList.remove("envizion-lock-scroll");
  }
  function action(label, callback, secondary) {
    var button = node("button", label, secondary ? "envizion-secondary" : "envizion-primary");
    button.type = "button";
    button.addEventListener("click", callback);
    return button;
  }

  function showPanel(config, mode) {
    var old = document.getElementById("envizion-ads-panel");
    if (old) old.remove();
    var shade = node("div", "", "envizion-backdrop");
    shade.id = "envizion-ads-panel";
    var panel = node("section", "", "envizion-panel");
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-labelledby", "envizion-title");
    var title = node("h2", config.publisherName || host);
    title.id = "envizion-title";
    panel.appendChild(title);
    panel.appendChild(node("p", mode === "warning"
      ? "It looks like an ad blocker may be preventing this website's advertising from loading. Ads help support the people who maintain this site. You can continue browsing for now."
      : "Please forgive the interruption. This website relies on advertising to help cover the cost of staying online. Please allow advertising on this website, then select Check again."));

    var row = node("div", "", "envizion-actions");
    row.appendChild(action("Check again", function (event) {
      event.currentTarget.disabled = true;
      detectAdBlocking().then(function (stillBlocked) {
        if (!stillBlocked) {
          remove(visitKey);
          close(shade);
          window.location.reload();
        } else {
          event.currentTarget.disabled = false;
          if (mode !== "warning") showPanel(config, "blocked");
        }
      });
    }));

    if (mode === "warning") {
      row.appendChild(action("Continue to website", function () { close(shade); }, true));
    } else if (config.paymentUrl) {
      var payment = node("a", "Ad-free access / subscription", "envizion-secondary");
      payment.href = config.paymentUrl;
      payment.target = "_blank";
      payment.rel = "noopener noreferrer";
      row.appendChild(payment);
    }
    panel.appendChild(row);
    if (mode === "blocked" && config.paymentUrl) {
      panel.appendChild(node("small", "Checkout opens separately. A payment is not treated as confirmed unless the publisher has connected a payment verification service."));
    }
    panel.appendChild(node("small", "Detection is a best-effort estimate and can be mistaken. Envizion does not disable, evade or alter your browser's privacy tools."));
    shade.appendChild(panel);
    document.body.appendChild(shade);
    if (mode === "blocked") {
      document.documentElement.classList.add("envizion-lock-scroll");
      document.body.classList.add("envizion-lock-scroll");
    }
    var first = panel.querySelector("button");
    if (first) first.focus();
  }

  function loadAds(config) {
    if (hasPrivacyOptOut() || get(consentKey) !== "granted") return;
    if (!config.ads || config.ads.provider !== "script" || !config.ads.scriptUrl) return;
    if (document.querySelector("script[data-envizion-provider]")) return;
    var provider = document.createElement("script");
    provider.src = config.ads.scriptUrl;
    provider.async = true;
    provider.dataset.envizionProvider = "true";
    provider.referrerPolicy = "strict-origin-when-cross-origin";
    document.head.appendChild(provider);
  }

  function showAdChoice(config) {
    if (!config.ads || config.ads.provider !== "script" || !config.ads.scriptUrl) return;
    var saved = get(consentKey);
    if (saved === "granted") { loadAds(config); return; }
    if (saved === "denied" || document.getElementById("envizion-ad-choice")) return;
    var banner = node("div", "", "envizion-choice");
    banner.id = "envizion-ad-choice";
    banner.appendChild(node("p", "Advertising helps support " + (config.publisherName || host) + ". Allow the site's approved advertising provider to load?"));
    var row = node("div", "", "envizion-actions");
    row.appendChild(action("Allow advertising", function () {
      set(consentKey, "granted"); close(banner); loadAds(config);
    }));
    row.appendChild(action("Not now", function () {
      set(consentKey, "denied"); close(banner);
    }, true));
    banner.appendChild(row);
    document.body.appendChild(banner);
  }

  function apply(config) {
    if (!config || !config.enabled || !inScope(config) || hasPrivacyOptOut()) return;
    detectAdBlocking().then(function (blocked) {
      if (!blocked) {
        remove(visitKey);
        loadAds(config);
        showAdChoice(config);
        return;
      }
      var visits = Number(get(visitKey) || "0");
      visits = Number.isSafeInteger(visits) && visits >= 0 ? visits + 1 : 1;
      set(visitKey, String(visits));
      var grace = Number.isInteger(config.graceVisits) ? config.graceVisits : 3;
      var delay = Number.isInteger(config.overlayDelaySeconds) ? config.overlayDelaySeconds : 60;
      if (visits <= grace || config.accessPolicy === "open") {
        window.setTimeout(function () {
          if (!document.hidden && !hasPrivacyOptOut()) showPanel(config, "warning");
        }, delay * 1000);
      } else {
        showPanel(config, "blocked");
      }
    }).catch(function () {});
  }

  function boot() {
    if (!host || hasPrivacyOptOut()) return;
    var url = new URL(workerBase + "/api/embed/config");
    url.searchParams.set("host", host);
    fetch(url.toString(), { method: "GET", mode: "cors", credentials: "omit", cache: "no-store" })
      .then(function (response) { return response.ok ? response.json() : null; })
      .then(apply).catch(function () {});
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot, { once: true });
  else boot();
})();
