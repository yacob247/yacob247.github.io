const CATALOG_URL = new URL("./catalog.json", import.meta.url);
const STORAGE_KEY = "was.plugins.connected.v1";
const ID_PATTERN = /^[a-z0-9][a-z0-9-]{1,47}$/;
const CONNECTOR_PREFIX = "./connectors/";

const listElement = document.querySelector("#plugin-list");
const emptyElement = document.querySelector("#empty");
const statusElement = document.querySelector("#status");
const searchElement = document.querySelector("#search");
const categoryElement = document.querySelector("#category");
const refreshElement = document.querySelector("#refresh");

let catalogue = [];
let connectedState = readConnectedState();

function readConnectedState() {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

function saveConnectedState() {
  // Only a local status marker is saved here. Provider credentials and tokens must never be stored.
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(connectedState));
  } catch {
    setStatus("Could not save connection status in this browser.", true);
  }
}

function setStatus(message, isError = false) {
  statusElement.textContent = message;
  statusElement.classList.toggle("status-error", isError);
}

function validatePlugin(plugin) {
  if (!plugin || typeof plugin !== "object") return false;
  if (!ID_PATTERN.test(String(plugin.id || ""))) return false;
  if (!String(plugin.name || "").trim()) return false;
  if (!String(plugin.description || "").trim()) return false;
  if (!String(plugin.category || "").trim()) return false;
  if (!/^\d+\.\d+\.\d+$/.test(String(plugin.version || ""))) return false;
  // Connector modules must be local files in this folder, named after their plugin id.
  return plugin.module === CONNECTOR_PREFIX + plugin.id + ".js";
}

async function loadCatalogue() {
  setStatus("Loading plugin catalogue…");
  const response = await fetch(CATALOG_URL, { cache: "no-store" });
  if (!response.ok) throw new Error("Could not load catalog.json (" + response.status + ").");
  const data = await response.json();
  if (!data || data.schemaVersion !== 1 || !Array.isArray(data.plugins)) {
    throw new Error("catalog.json has an unsupported format.");
  }

  const seen = new Set();
  catalogue = data.plugins.filter(plugin => {
    if (!validatePlugin(plugin) || seen.has(plugin.id)) return false;
    seen.add(plugin.id);
    return true;
  });

  renderCategories();
  if (catalogue.length !== data.plugins.length) {
    setStatus("Some catalogue entries were skipped because their fields or connector paths are invalid.", true);
  } else {
    setStatus(catalogue.length + " plugin" + (catalogue.length === 1 ? "" : "s") + " in the catalogue.");
  }
  render();
}

function loadConnector(plugin) {
  if (!validatePlugin(plugin)) throw new Error("This plugin entry is not valid.");
  const url = new URL(plugin.module, import.meta.url);
  if (url.origin !== import.meta.url.split("/").slice(0, 3).join("/") || !url.pathname.includes("/connectors/")) {
    throw new Error("Connector modules must be local files in the connectors folder.");
  }
  return import(url.href);
}

async function connectPlugin(plugin, button, stateLabel) {
  button.disabled = true;
  stateLabel.textContent = "Connecting…";
  try {
    const connector = await loadConnector(plugin);
    if (typeof connector.connect !== "function") {
      throw new Error("The connector must export an async connect() function.");
    }
    const controller = new AbortController();
    const result = await connector.connect({
      plugin: Object.freeze({ ...plugin }),
      config: Object.freeze({ ...(plugin.publicConfig || {}) }),
      signal: controller.signal
    });
    if (!result || result.connected !== true) {
      throw new Error(result && result.message ? result.message : "The connector did not confirm a successful connection.");
    }
    connectedState[plugin.id] = { connected: true, connectedAt: new Date().toISOString() };
    saveConnectedState();
    stateLabel.textContent = "Connected in this browser";
    button.textContent = "Disconnect";
    button.classList.remove("button-primary");
    button.classList.add("button-secondary");
    setStatus(plugin.name + " connected.");
  } catch (error) {
    stateLabel.textContent = "Not connected";
    setStatus(error && error.message ? error.message : "Could not connect this plugin.", true);
  } finally {
    button.disabled = false;
  }
}

async function disconnectPlugin(plugin, button, stateLabel) {
  button.disabled = true;
  stateLabel.textContent = "Disconnecting…";
  try {
    const connector = await loadConnector(plugin);
    if (typeof connector.disconnect === "function") {
      await connector.disconnect({ plugin: Object.freeze({ ...plugin }) });
    }
    delete connectedState[plugin.id];
    saveConnectedState();
    stateLabel.textContent = "Not connected";
    button.textContent = "Connect";
    button.classList.add("button-primary");
    button.classList.remove("button-secondary");
    setStatus(plugin.name + " disconnected.");
  } catch (error) {
    stateLabel.textContent = "Connection status unchanged";
    setStatus(error && error.message ? error.message : "Could not disconnect this plugin.", true);
  } finally {
    button.disabled = false;
  }
}

function createCard(plugin) {
  const card = document.createElement("article");
  card.className = "plugin-card";

  const top = document.createElement("div");
  top.className = "card-top";

  const category = document.createElement("span");
  category.className = "plugin-category";
  category.textContent = plugin.category;

  const version = document.createElement("span");
  version.className = "plugin-version";
  version.textContent = "v" + plugin.version;
  top.append(category, version);

  const title = document.createElement("h2");
  title.textContent = plugin.name;

  const description = document.createElement("p");
  description.textContent = plugin.description;

  const actions = document.createElement("div");
  actions.className = "card-actions";

  const button = document.createElement("button");
  button.type = "button";
  const connected = !!connectedState[plugin.id]?.connected;
  button.className = connected ? "button button-secondary" : "button button-primary";
  button.textContent = connected ? "Disconnect" : "Connect";

  const stateLabel = document.createElement("span");
  stateLabel.className = "card-state";
  stateLabel.textContent = connected ? "Connected in this browser" : "Not connected";

  button.addEventListener("click", () => {
    if (connectedState[plugin.id]?.connected) {
      disconnectPlugin(plugin, button, stateLabel);
    } else {
      connectPlugin(plugin, button, stateLabel);
    }
  });

  actions.append(button, stateLabel);
  card.append(top, title, description);

  if (plugin.docsUrl) {
    try {
      const url = new URL(plugin.docsUrl);
      if (url.protocol === "https:") {
        const docs = document.createElement("a");
        docs.href = url.href;
        docs.target = "_blank";
        docs.rel = "noopener noreferrer";
        docs.textContent = "Provider documentation";
        docs.style.marginTop = "12px";
        docs.style.fontSize = "12px";
        card.append(docs);
      }
    } catch {
      // Invalid optional documentation URLs are ignored.
    }
  }

  card.append(actions);
  return card;
}

function render() {
  const query = searchElement.value.trim().toLowerCase();
  const category = categoryElement.value;
  const filtered = catalogue.filter(plugin => {
    const matchesQuery = !query || [plugin.name, plugin.description, plugin.category]
      .some(value => String(value).toLowerCase().includes(query));
    const matchesCategory = !category || plugin.category === category;
    return matchesQuery && matchesCategory;
  });

  listElement.replaceChildren(...filtered.map(createCard));
  emptyElement.hidden = catalogue.length > 0;
  if (catalogue.length > 0 && filtered.length === 0) {
    setStatus("No plugins match the current search.");
  } else if (catalogue.length > 0) {
    setStatus(catalogue.length + " plugin" + (catalogue.length === 1 ? "" : "s") + " in the catalogue.");
  }
}

function renderCategories() {
  const selected = categoryElement.value;
  const categories = [...new Set(catalogue.map(plugin => plugin.category))].sort();
  categoryElement.replaceChildren(new Option("All categories", ""));
  for (const category of categories) categoryElement.add(new Option(category, category));
  categoryElement.value = categories.includes(selected) ? selected : "";
}

searchElement.addEventListener("input", render);
categoryElement.addEventListener("change", render);
refreshElement.addEventListener("click", async () => {
  refreshElement.disabled = true;
  try {
    await loadCatalogue();
  } catch (error) {
    setStatus(error && error.message ? error.message : "Could not refresh the catalogue.", true);
  } finally {
    refreshElement.disabled = false;
  }
});

window.WASPluginManager = Object.freeze({
  reload: loadCatalogue,
  getCatalogue: () => catalogue.map(plugin => ({ ...plugin }))
});

loadCatalogue().catch(error => {
  setStatus(error && error.message ? error.message : "Could not load plugin catalogue.", true);
  emptyElement.hidden = false;
});
