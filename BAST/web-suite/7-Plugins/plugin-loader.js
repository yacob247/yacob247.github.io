(function (window, document) {
  "use strict";

  var loader = document.currentScript;
  if (!loader || loader.dataset.wasPluginsStarted === "1") return;
  loader.dataset.wasPluginsStarted = "1";

  var siteId = String(loader.dataset.wasSiteId || "");
  var domain = String(loader.dataset.wasDomain || "").toLowerCase();
  var apiValue = String(loader.dataset.wasApi || "");
  var baseUrl = new URL("./", loader.src);
  var idPattern = /^[a-z0-9][a-z0-9-]{1,47}$/;
  var versionPattern = /^\d+\.\d+\.\d+$/;

  function warn(message) {
    console.warn("[Web Suite Plugins] " + message);
  }

  if (!/^[a-f0-9]{64}$/.test(siteId) || !/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)) {
    warn("The generated site identity is missing or invalid.");
    return;
  }
  if (window.location.hostname.toLowerCase() !== domain) {
    warn("This loader belongs to a different registered hostname.");
    return;
  }
  var identity = window.WebAnnoyanceSuiteSite;
  if (!identity || identity.id !== siteId || String(identity.domain || "").toLowerCase() !== domain) {
    warn("The website identity tag is missing or does not match this installation.");
    return;
  }

  function checkEntitlement() {
    return new Promise(function (resolve, reject) {
      var endpoint;
      try {
        endpoint = new URL(apiValue);
        if (endpoint.protocol !== "https:" ||
            !/^script\.google\.com$/.test(endpoint.hostname) ||
            !/^\/macros\/s\/[^/]+\/exec\/?$/.test(endpoint.pathname)) {
          throw new Error("The Apps Script API URL is invalid.");
        }
      } catch (error) {
        reject(error);
        return;
      }

      var callbackName = "__wasPluginAccess_" + Date.now() + "_" + Math.floor(Math.random() * 1000000);
      var requestScript = document.createElement("script");
      var finished = false;
      var timer = window.setTimeout(function () {
        finish(new Error("The website entitlement check timed out."));
      }, 15000);

      function finish(error, result) {
        if (finished) return;
        finished = true;
        window.clearTimeout(timer);
        try { delete window[callbackName]; } catch (_) { window[callbackName] = undefined; }
        if (requestScript.parentNode) requestScript.parentNode.removeChild(requestScript);
        if (error) reject(error);
        else resolve(!!(result && result.allowed === true));
      }

      window[callbackName] = function (result) {
        finish(null, result);
      };
      endpoint.searchParams.set("was_validate", "1");
      endpoint.searchParams.set("callback", callbackName);
      endpoint.searchParams.set("siteId", siteId);
      endpoint.searchParams.set("domain", domain);
      endpoint.searchParams.set("service", "plugins");
      endpoint.searchParams.set("_", String(Date.now()));
      requestScript.async = true;
      requestScript.src = endpoint.toString();
      requestScript.onerror = function () {
        finish(new Error("The Apps Script entitlement endpoint could not be reached."));
      };
      (document.head || document.documentElement).appendChild(requestScript);
    });
  }

  function loadScript(url, pluginId) {
    return new Promise(function (resolve, reject) {
      if (pluginId && window.__WASLoadedPluginIds && window.__WASLoadedPluginIds[pluginId]) {
        resolve();
        return;
      }
      var script = document.createElement("script");
      script.async = false;
      script.src = url.href;
      if (pluginId) script.dataset.wasPluginId = pluginId;
      script.onload = function () {
        if (pluginId) {
          window.__WASLoadedPluginIds = window.__WASLoadedPluginIds || Object.create(null);
          window.__WASLoadedPluginIds[pluginId] = true;
        }
        resolve();
      };
      script.onerror = function () {
        reject(new Error(pluginId ? "Could not load plugin " + pluginId + "." : "Could not load the plugin catalogue."));
      };
      (document.head || document.documentElement).appendChild(script);
    });
  }

  async function start() {
    var allowed = await checkEntitlement();
    if (!allowed) {
      warn("Plugins are not enabled for this verified website or the account entitlement is inactive.");
      return;
    }

    await loadScript(new URL("catalog.js", baseUrl));
    var catalogue = window.WASPluginCatalog;
    if (!catalogue || catalogue.schemaVersion !== 1 || !Array.isArray(catalogue.plugins)) {
      throw new Error("The plugin catalogue has an unsupported format.");
    }

    var seen = Object.create(null);
    for (var i = 0; i < catalogue.plugins.length; i++) {
      var plugin = catalogue.plugins[i];
      if (!plugin || typeof plugin !== "object") continue;
      var id = String(plugin.id || "");
      if (!idPattern.test(id) || seen[id]) continue;
      if (!String(plugin.name || "").trim() ||
          !versionPattern.test(String(plugin.version || "")) ||
          plugin.file !== "./plugins/" + id + ".js") continue;
      seen[id] = true;
      await loadScript(new URL(plugin.file, baseUrl), id);
    }
  }

  start().catch(function (error) {
    warn(error && error.message ? error.message : "Plugin loading failed.");
  });
})(window, document);
