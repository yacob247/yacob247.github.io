// Browser-wide coordinator for the WAS Resource Governor.
// Telemetry remains in this service worker's memory and is never uploaded.
const MAIN_ID = "was-resource-governor-main";
const BRIDGE_ID = "was-resource-governor-bridge";
const MATCHES = ["http://*/*", "https://*/*"];
const ORIGINS = ["http://*/*", "https://*/*"];
const reports = new Map();
let activeTabId = null;
let windowFocused = true;
let broadcastTimer = null;

function requestBroadcast() {
  if (broadcastTimer !== null) return;
  broadcastTimer = setTimeout(() => {
    broadcastTimer = null;
    broadcastPolicy().catch(() => {});
  }, 350);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, Number(value) || 0));
}

async function hasSiteAccess() {
  return chrome.permissions.contains({ origins: ORIGINS });
}

async function refreshActiveTab() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    activeTabId = tab && Number.isInteger(tab.id) ? tab.id : null;
  } catch (_) {
    activeTabId = null;
  }
}

async function registerGovernorScripts() {
  if (!(await hasSiteAccess())) throw new Error("Grant website access before enabling the Governor.");
  const current = await chrome.scripting.getRegisteredContentScripts({ ids: [MAIN_ID, BRIDGE_ID] });
  if (current.length) {
    await chrome.scripting.unregisterContentScripts({ ids: current.map(item => item.id) });
  }
  await chrome.scripting.registerContentScripts([
    {
      id: MAIN_ID,
      matches: MATCHES,
      js: ["governor.js"],
      runAt: "document_start",
      world: "MAIN",
      persistAcrossSessions: true
    },
    {
      id: BRIDGE_ID,
      matches: MATCHES,
      js: ["bridge.js"],
      runAt: "document_start",
      world: "ISOLATED",
      persistAcrossSessions: true
    }
  ]);
}

async function injectIntoAlreadyOpenTabs() {
  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    if (!Number.isInteger(tab.id)) continue;
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ["governor.js"],
        world: "MAIN"
      });
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ["bridge.js"],
        world: "ISOLATED"
      });
      await chrome.tabs.sendMessage(tab.id, { type: "WAS_GOV_ENABLE" }).catch(() => {});
    } catch (_) {
      // Browser-internal pages, extension pages and restricted URLs are intentionally skipped.
    }
  }
}

async function broadcastPolicy() {
  const now = Date.now();
  for (const [tabId, report] of reports) {
    if (now - report.updatedAt > 15000) reports.delete(tabId);
  }

  for (const [tabId, report] of reports) {
    if (now - report.updatedAt > 15000) reports.delete(tabId);
  }
  let weightedPressure = 0;
  for (const [tabId, report] of reports) {
    const isActive = windowFocused && tabId === activeTabId;
    weightedPressure += report.localPressure * (isActive ? 1.0 : 0.7);
  }
  const globalPressure = clamp(1 - Math.exp(-weightedPressure * 0.42), 0, 0.9);

  const tabs = await chrome.tabs.query({});
  await Promise.all(tabs.map(async tab => {
    if (!Number.isInteger(tab.id)) return;
    try {
      await chrome.tabs.sendMessage(tab.id, {
        type: "WAS_GOV_POLICY",
        globalPressure,
        active: windowFocused && tab.id === activeTabId
      });
    } catch (_) {
      // No bridge is installed in this tab yet.
    }
  }));
}

async function enableGovernor() {
  if (!(await hasSiteAccess())) return { ok: false, error: "Website permission has not been granted." };
  try {
    await registerGovernorScripts();
    await chrome.storage.local.set({ wasGovernorEnabled: true });
    await refreshActiveTab();
    await injectIntoAlreadyOpenTabs();
    await broadcastPolicy();
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error && error.message ? error.message : "Could not enable the Governor." };
  }
}

async function disableGovernor() {
  const tabs = await chrome.tabs.query({});
  await Promise.all(tabs.map(async tab => {
    if (!Number.isInteger(tab.id)) return;
    try { await chrome.tabs.sendMessage(tab.id, { type: "WAS_GOV_DISABLE" }); } catch (_) {}
  }));
  try {
    const current = await chrome.scripting.getRegisteredContentScripts({ ids: [MAIN_ID, BRIDGE_ID] });
    if (current.length) await chrome.scripting.unregisterContentScripts({ ids: current.map(item => item.id) });
  } catch (_) {}
  reports.clear();
  await chrome.storage.local.set({ wasGovernorEnabled: false });
  return { ok: true };
}

async function getStatus() {
  const stored = await chrome.storage.local.get(["wasGovernorEnabled"]);
  await refreshActiveTab();
  let weightedPressure = 0;
  for (const [tabId, report] of reports) {
    weightedPressure += report.localPressure * (windowFocused && tabId === activeTabId ? 1 : 0.7);
  }
  return {
    enabled: stored.wasGovernorEnabled === true && await hasSiteAccess(),
    permission: await hasSiteAccess(),
    tabsReporting: reports.size,
    globalPressure: clamp(1 - Math.exp(-weightedPressure * 0.42), 0, 0.9),
    activeTabReporting: activeTabId !== null && reports.has(activeTabId)
  };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message !== "object") return false;

  if (message.type === "WAS_GOV_TELEMETRY") {
    const tabId = sender && sender.tab && sender.tab.id;
    if (!Number.isInteger(tabId)) return false;
    const telemetry = message.telemetry || {};
    const now = Date.now();
    const previous = reports.get(tabId);
    if (previous && now - previous.updatedAt < 900) return false;
    reports.set(tabId, {
      localPressure: clamp(telemetry.localPressure, 0, 1),
      updatedAt: now
    });
    requestBroadcast();
    return false;
  }

  if (message.type === "WAS_GOV_GET_STATUS") {
    getStatus().then(sendResponse).catch(() => sendResponse({ error: "Status unavailable." }));
    return true;
  }

  if (message.type === "WAS_GOV_SET_ENABLED") {
    const operation = message.enabled ? enableGovernor() : disableGovernor();
    operation.then(sendResponse).catch(error => sendResponse({ ok: false, error: String(error) }));
    return true;
  }

  return false;
});

chrome.tabs.onActivated.addListener(({ tabId }) => {
  activeTabId = tabId;
  requestBroadcast();
});

chrome.windows.onFocusChanged.addListener(windowId => {
  windowFocused = windowId !== chrome.windows.WINDOW_ID_NONE;
  if (!windowFocused) {
    requestBroadcast();
    return;
  }
  refreshActiveTab().then(requestBroadcast).catch(() => {});
});

chrome.tabs.onRemoved.addListener(tabId => {
  reports.delete(tabId);
  requestBroadcast();
});

async function restoreIfEnabled() {
  const stored = await chrome.storage.local.get(["wasGovernorEnabled"]);
  if (stored.wasGovernorEnabled === true && await hasSiteAccess()) {
    try {
      await registerGovernorScripts();
      await refreshActiveTab();
    } catch (_) {}
  }
}
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(["wasGovernorEnabled"]).then(result => {
    if (typeof result.wasGovernorEnabled !== "boolean") {
      chrome.storage.local.set({ wasGovernorEnabled: false });
    }
  });
});
chrome.runtime.onStartup.addListener(() => { restoreIfEnabled().catch(() => {}); });
restoreIfEnabled().catch(() => {});
