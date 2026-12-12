(function () {
  "use strict";

  var script = document.currentScript;
  if (!script || script.dataset.envizionLoaded === "true") return;
  script.dataset.envizionLoaded = "true";

  var workerBase = new URL(script.src).origin;
  var explicitHost = (script.dataset.envizionHost || "").trim().toLowerCase();
  var host = explicitHost || window.location.hostname.toLowerCase();
  var localKey = "envizion:visits:" + host;
  var privacyOptOut = false;

  function hasPrivacyOptOut() {
    try {
      return navigator.globalPrivacyControl === true ||
        window.doNotTrack === "1" ||
        navigator.doNotTrack === "1" ||
        navigator.msDoNotTrack === "1";
    } catch (_) { return false; }
  }

  function inScope(config) {
    var path = window.location.pathname.replace(/\/+$/, "") || "/";
    var scope = config.scope || { type: "hostname" };
    if (scope.type === "hostname") return true;
    var wanted = String(scope.value || "/").replace(/\/+$/, "") || "/";
    if (scope.type === "path_prefix") return path === wanted || path.indexOf(wanted + "/") === 0;
    if (scope.type === "exact_url") return path === wanted.split("?")[0];
    return false;
  }

  function detectAdBlocking() {
    return new Promise(function (resolve) {
      var bait = document.createElement("div");
      bait.className = "adsbox ad-placement ad-unit ad-banner";
      bait.setAttribute("aria-hidden", "true");
      bait.style.cssText = "position:absolute!important;left:-10000px!important;top:-10000px!important;width:10px!important;height:10px!important;overflow:hidden!important;";
      (document.body || document.documentElement).appendChild(bait);
      requestAnimationFrame(function () {
        var blocked = !bait.isConnected || bait.offsetHeight === 0 || bait.offsetWidth === 0 ||
          getComputedStyle(bait).display === "none" || getComputedStyle(bait).visibility === "hidden";
        bait.remove();
        resolve(blocked);
      });
    });
  }

  function visitsRead() {
    try {
      var n = Number(localStorage.getItem(localKey) || "0");
      return Number.isSafeInteger(n) && n >= 0 ? n : 0;
    } catch (_) { return 0; }
  }

  function visitsWrite(n) {
    try { localStorage.setItem(localKey, String(n)); } catch (_) {}
  }

  function make(tag, text, className) {
    var node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function actionButton(label, handler, secondary) {
    var b = make("button", label, secondary ? "envizion-secondary" : "envizion-primary");
    b.type = "button";
    b.addEventListener("click", handler);
    return b;
  }

  function showPanel(config, mode, blocked) {
    var old = document.getElementById("envizion-ads-panel");
    if (old) old.remove();

    var shade = make("div", "", "envizion-backdrop");
    shade.id = "envizion-ads-panel";
    var panel = make("section", "", "envizion-panel");
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-labelledby", "envizion-title");

    var title = make("h2", config.publisherName || host);
    title.id = "envizion-title";
    panel.appendChild(title);

    var p = make("p", "", "");
    if (mode === "warning") {
      p.textContent = "It looks like an ad blocker may be preventing this website's advertising from loading. Ads help support the people who maintain this site. You can continue browsing for now.";
    } else if (mode === "grace-ended") {
      p.textContent = "It looks like an ad blocker may still be active. Please consider allowing this site's advertising, or use the publisher's alternative access option below.";
    } else {
      p.textContent = "We are sorry for interrupting your visit. Advertising helps support this website. Please allow ads to continue, or choose the publisher's alternative access option.";
    }
    panel.appendChild(p);

    var row = make("div", "", "envizion-actions");
    row.appendChild(actionButton("Check again", function () {
      shade.remove();
      detectAdBlocking().then(function (stillBlocked) {
        if (!stillBlocked) {
          try { localStorage.removeItem(localKey); } catch (_) {}
          window.location.reload();
        } else {
          showPanel(config, "blocked", true);
        }
      });
    }));

    if (config.paymentUrl) {
      var pay = make("a", "Ad-free access / subscription", "envizion-secondary");
      pay.href = config.paymentUrl;
      pay.target = "_blank";
      pay.rel = "noopener noreferrer";
      row.appendChild(pay);
    }

    var dismiss = actionButton(mode === "warning" ? "Continue to website" : "Close notice", function () {
      shade.remove();
    }, true);
    if (mode === "blocked") {
      dismiss.textContent = "Continue with limited access";
      dismiss.addEventListener("click", function () {
        var n = visitsRead();
        if (n <= Number(config.graceVisits || 3)) shade.remove();
      }, { once: true });
    }
    row.appendChild(dismiss);
    panel.appendChild(row);

    var note = make("small", "Envizion Ads does not disable or bypass your browser's privacy tools. Detection can be mistaken; you can always recheck.");
    panel.appendChild(note);
    shade.appendChild(panel);
    document.body.appendChild(shade);
    if (panel.querySelector("button")) panel.querySelector("button").focus();
  }

  function apply(config) {
    if (!config || !config.enabled || !inScope(config)) return;
    if (privacyOptOut || hasPrivacyOptOut()) return;

    detectAdBlocking().then(function (blocked) {
      if (!blocked) {
        try { localStorage.removeItem(localKey); } catch (_) {}
        return;
      }

      var visits = visitsRead() + 1;
      visitsWrite(visits);
      var grace = Number.isInteger(config.graceVisits) ? config.graceVisits : 3;
      var delay = Number.isInteger(config.overlayDelaySeconds) ? config.overlayDelaySeconds : 60;

      if (visits <= grace) {
        if (delay > 0) {
          window.setTimeout(function () {
            if (!document.hidden && !hasPrivacyOptOut()) showPanel(config, "warning", true);
          }, delay * 1000);
        } else {
          showPanel(config, "warning", true);
        }
        return;
      }

      // Restricting content is a publisher decision. Envizion never rewrites the page
      // or circumvents browser settings; it presents a transparent publisher notice.
      showPanel(config, "blocked", true);
    });
  }

  function boot() {
    if (!host || hasPrivacyOptOut()) return;
    privacyOptOut = false;

    var url = new URL(workerBase + "/api/embed/config");
    url.searchParams.set("host", host);
    fetch(url.toString(), { method: "GET", mode: "cors", credentials: "omit", cache: "no-store" })
      .then(function (response) { return response.ok ? response.json() : null; })
      .then(apply)
      .catch(function () {});
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
