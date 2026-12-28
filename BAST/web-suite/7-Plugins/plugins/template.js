/*
 * Web Suite JavaScript plugin starter.
 *
 * 1. Copy this file to plugins/<plugin-id>.js.
 * 2. Change the plugin ID and implement the browser behaviour in init().
 * 3. Add the plugin metadata and exact file path to ../catalog.js.
 *
 * This file is not loaded until it is listed in the catalogue.
 */
(function (window, document) {
  "use strict";

  var pluginId = "replace-with-plugin-id";

  function init() {
    var site = window.WebAnnoyanceSuiteSite;
    if (!site || !site.id || !site.domain) return;

    // Add the plugin's browser-side behaviour here.
    // Do not put private API keys, server credentials or bearer tokens in this file.
    console.info("[Web Suite Plugin] " + pluginId + " initialised for " + site.domain);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})(window, document);
