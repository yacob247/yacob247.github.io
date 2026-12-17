// Isolated-world bridge between the page runtime and the extension service worker.
(() => {
  "use strict";
  if (window.__WAS_GOV_BRIDGE_INSTALLED) return;
  Object.defineProperty(window, "__WAS_GOV_BRIDGE_INSTALLED", { value: true });

  window.addEventListener("message", event => {
    if (event.source !== window || !event.data || event.data.source !== "WAS_RESOURCE_GOVERNOR") return;
    if (event.data.type !== "WAS_GOV_TELEMETRY") return;
    const telemetry = event.data.telemetry || {};
    chrome.runtime.sendMessage({
      type: "WAS_GOV_TELEMETRY",
      telemetry: {
        localPressure: Math.max(0, Math.min(1, Number(telemetry.localPressure) || 0))
      }
    }).catch(() => {});
  });

  chrome.runtime.onMessage.addListener(message => {
    if (!message) return;
    if (message.type === "WAS_GOV_POLICY") {
      window.postMessage({
        source: "WAS_RESOURCE_GOVERNOR_EXTENSION",
        type: "WAS_GOV_POLICY",
        globalPressure: message.globalPressure,
        active: !!message.active
      }, "*");
    } else if (message.type === "WAS_GOV_DISABLE") {
      window.postMessage({ source: "WAS_RESOURCE_GOVERNOR_EXTENSION", type: "WAS_GOV_DISABLE" }, "*");
    } else if (message.type === "WAS_GOV_ENABLE") {
      window.postMessage({ source: "WAS_RESOURCE_GOVERNOR_EXTENSION", type: "WAS_GOV_ENABLE" }, "*");
    }
  });
})();