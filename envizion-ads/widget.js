(function () {
  "use strict";
  var script = document.currentScript;
  if (!script || script.dataset.envizionLoaded === "true") return;
  script.dataset.envizionLoaded = "true";

  var widgetBaseUrl = new URL(script.src);
  var host = (script.dataset.envizionHost || window.location.hostname).trim().toLowerCase();
  var visitKey = "envizion:visits:" + host;
  var visitTimeKey = "envizion:last-visit:" + host;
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

  function injectStyles() {
    if (document.getElementById("envizion-ads-styles")) return;
    var style = document.createElement("style");
    style.id = "envizion-ads-styles";
    style.textContent =
      ".envizion-lock-scroll{overflow:hidden!important}" +
      ".envizion-backdrop{position:fixed;inset:0;z-index:2147483646;display:grid;place-items:center;padding:22px;background:rgba(8,16,30,.86);font:15px/1.6 system-ui,-apple-system,Segoe UI,sans-serif;color:#152238}" +
      ".envizion-panel{width:min(100%,560px);max-height:90vh;overflow:auto;padding:clamp(22px,5vw,34px);border-radius:18px;background:#fff;box-shadow:0 24px 90px rgba(0,0,0,.34)}" +
      ".envizion-panel h2{margin:0 0 12px;font-size:25px;line-height:1.2;letter-spacing:-.03em}" +
      ".envizion-panel p{margin:0 0 16px}" +
      ".envizion-panel small{display:block;margin-top:15px;color:#64748b;font-size:12px}" +
      ".envizion-privacy-link{display:inline-block;margin-top:10px;color:#165dca;font-size:12px}" +
      ".envizion-actions{display:flex;flex-wrap:wrap;gap:10px;margin:16px 0 4px}" +
      ".envizion-primary,.envizion-secondary{display:inline-flex;align-items:center;justify-content:center;min-height:42px;padding:9px 15px;border:1px solid #165dca;border-radius:9px;background:#165dca;color:#fff;font:700 13px system-ui,sans-serif;text-decoration:none;cursor:pointer}" +
      ".envizion-secondary{border-color:#cbd5e1;background:#fff;color:#152238}" +
      ".envizion-primary:disabled{opacity:.55;cursor:wait}" +
      ".envizion-choice{position:fixed;z-index:2147483000;left:16px;right:16px;bottom:16px;max-width:620px;margin:auto;padding:17px 19px;border:1px solid #dbe2ea;border-radius:13px;background:#fff;box-shadow:0 10px 34px rgba(0,0,0,.2);font:14px/1.5 system-ui,-apple-system,Segoe UI,sans-serif;color:#152238}" +
      ".envizion-choice p{margin:0 0 10px}" +
      ".envizion-strict-gate{position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;padding:24px;background:#fff;color:#111;font:16px/1.55 system-ui,-apple-system,Segoe UI,sans-serif;text-align:center}" +
      ".envizion-strict-gate__content{width:min(100%,560px)}" +
      ".envizion-strict-gate h1{margin:0 0 12px;font-size:clamp(24px,4vw,34px);line-height:1.15}" +
      ".envizion-strict-gate p{margin:0 0 12px}" +
      ".envizion-strict-gate button{margin-top:12px;min-height:42px;padding:9px 16px;border:1px solid #222;border-radius:8px;background:#222;color:#fff;font:700 14px system-ui,sans-serif;cursor:pointer}" +
      "@media(max-width:480px){.envizion-actions>*{flex:1 1 100%}.envizion-panel{padding:22px}}";
    document.head.appendChild(style);
  }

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

  // Cosmetic-filter test only; this heuristic can produce false positives and cannot detect every blocker.
  function detectAdBlocking() {
    return new Promise(function (resolve) {
      var bait = document.createElement("div");
      bait.className = "adsbox ad-placement ad-unit ad-banner";
      bait.setAttribute("aria-hidden", "true");
      bait.style.cssText = "position:absolute!important;left:-10000px!important;top:-10000px!important;width:10px!important;height:10px!important;overflow:hidden!important;";
      (document.body || document.documentElement).appendChild(bait);
      requestAnimationFrame(function () {
        var computed = getComputedStyle(bait);
        var blocked = !bait.isConnected || bait.offsetHeight === 0 || bait.offsetWidth === 0 ||
          computed.display === "none" || computed.visibility === "hidden";
        bait.remove();
        resolve(blocked);
      });
    });
  }

  function node(tag, text, className) {
    var element = document.createElement(tag);
    if (text) element.textContent = text;
    if (className) element.className = className;
    return element;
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
    if (config.policyUrl) {
      var privacy = node("a", "Read the publisher's privacy policy", "envizion-privacy-link");
      privacy.href = config.policyUrl;
      privacy.target = "_blank";
      privacy.rel = "noopener noreferrer";
      panel.appendChild(privacy);
    }

    var row = node("div", "", "envizion-actions");
    row.appendChild(action("Check again", function (event) {
      var checkButton = event.currentTarget;
      checkButton.disabled = true;
      detectAdBlocking().then(function (stillBlocked) {
        if (!stillBlocked) {
          remove(visitKey);
          remove(visitTimeKey);
          close(shade);
          window.location.reload();
        } else {
          checkButton.disabled = false;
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

  var strictGatePoll = null;
  function showStrictGate() {
    if (document.getElementById("envizion-strict-gate")) return;

    var gate = node("main", "", "envizion-strict-gate");
    gate.id = "envizion-strict-gate";
    var content = node("div", "", "envizion-strict-gate__content");
    content.appendChild(node("h1", "Ad blocker is on and it has corrupted the page."));
    content.appendChild(node("p", "Turn off your ad blocker to continue. This page will reload automatically when the blocker is no longer detected."));
    var checkButton = action("Check again", checkNow);
    content.appendChild(checkButton);
    gate.appendChild(content);
    document.body.appendChild(gate);
    document.documentElement.classList.add("envizion-lock-scroll");
    document.body.classList.add("envizion-lock-scroll");

    function releaseGate() {
      if (strictGatePoll !== null) {
        window.clearInterval(strictGatePoll);
        strictGatePoll = null;
      }
      close(gate);
      window.location.reload();
    }

    function checkNow() {
      checkButton.disabled = true;
      detectAdBlocking().then(function (stillBlocked) {
        if (!stillBlocked) releaseGate();
        else checkButton.disabled = false;
      }).catch(function () { checkButton.disabled = false; });
    }

    strictGatePoll = window.setInterval(function () {
      if (document.hidden) return;
      detectAdBlocking().then(function (stillBlocked) {
        if (!stillBlocked) releaseGate();
      }).catch(function () {});
    }, 3000);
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
      set(consentKey, "granted");
      close(banner);
      loadAds(config);
    }));
    row.appendChild(action("Not now", function () {
      set(consentKey, "denied");
      close(banner);
    }, true));
    banner.appendChild(row);
    document.body.appendChild(banner);
  }

  function apply(config) {
    if (!config || !config.enabled || !inScope(config) || hasPrivacyOptOut()) return;
    injectStyles();
    detectAdBlocking().then(function (blocked) {
      if (!blocked) {
        remove(visitKey);
        remove(visitTimeKey);
        loadAds(config);
        showAdChoice(config);
        return;
      }
      if (config.accessPolicy === "strict") {
        showStrictGate();
        return;
      }
      var visits = Number(get(visitKey) || "0");
      var lastVisitAt = Number(get(visitTimeKey) || "0");
      var now = Date.now();
      visits = Number.isSafeInteger(visits) && visits >= 0 ? visits : 0;
      // Count a new use after 30 minutes away, not every page view or refresh.
      if (!lastVisitAt || now - lastVisitAt >= 30 * 60 * 1000) {
        visits += 1;
        set(visitKey, String(visits));
        set(visitTimeKey, String(now));
      }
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
    var appsScriptUrl = script.dataset.envizionAppsScript || "";
    if (!appsScriptUrl) return;

    fetch(appsScriptUrl, { method: "POST", body: JSON.stringify({ action: "publicConfig", hostname: host }) })
      .then(function (r) { return r.json(); })
      .then(function (d) { if (d && d.ok) apply(d.result); })
      .catch(function () {});
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot, { once: true });
  else boot();
})();
