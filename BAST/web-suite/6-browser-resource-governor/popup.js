const statusEl = document.getElementById("status");
const tabsEl = document.getElementById("tabs");
const pressureEl = document.getElementById("pressure");
const toggle = document.getElementById("toggle");
const errorEl = document.getElementById("error");
const allSites = ["http://*/*", "https://*/*"];
let currentlyEnabled = false;

async function readStatus() {
  const status = await chrome.runtime.sendMessage({ type: "WAS_GOV_GET_STATUS" });
  currentlyEnabled = !!status.enabled;
  statusEl.textContent = status.enabled ? "Enabled" : "Disabled";
  tabsEl.textContent = String(status.tabsReporting || 0);
  pressureEl.textContent = Math.round((status.globalPressure || 0) * 100) + "%";
  toggle.textContent = status.enabled ? "Disable Governor" : "Enable Governor";
  toggle.classList.toggle("off", !!status.enabled);
  toggle.disabled = false;
  if (!status.permission && !status.enabled) {
    errorEl.textContent = "Enable requests permission to run on HTTP/HTTPS websites.";
  } else {
    errorEl.textContent = "";
  }
}

toggle.addEventListener("click", async () => {
  toggle.disabled = true;
  errorEl.textContent = "";
  try {
    const nextEnabled = !currentlyEnabled;
    if (nextEnabled) {
      // Request optional host access directly from the click gesture, before awaiting anything.
      const granted = await chrome.permissions.request({ origins: allSites });
      if (!granted) {
        errorEl.textContent = "Website access was not granted. The Governor remains disabled.";
        toggle.disabled = false;
        return;
      }
    }
    const result = await chrome.runtime.sendMessage({
      type: "WAS_GOV_SET_ENABLED",
      enabled: nextEnabled
    });
    if (!result || !result.ok) throw new Error((result && result.error) || "Could not update the setting.");
    await readStatus();
  } catch (error) {
    errorEl.textContent = error && error.message ? error.message : "Something went wrong.";
    toggle.disabled = false;
  }
});

readStatus().catch(error => {
  statusEl.textContent = "Unavailable";
  errorEl.textContent = error.message || "Could not read extension status.";
});
setInterval(() => readStatus().catch(() => {}), 2500);