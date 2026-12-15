(function () {
  "use strict";

  var BASE = "/BAST/web-annoyance-suite/";
  var runtimeDefaults = {
    governor: { enabled: true, suspendAfterSec: 30, minBgInterval: 1000, longTaskBudgetMs: 2000, throttleFps: 30, focusLostFps: 15, maxWebGL: 6, memWarnMB: 1500, hud: true },
    firewall: { history: true, scroll: true, clipboard: true, popups: true, protocols: true, shortcuts: true, dialogs: true, hud: true }
  };
  var pc = { id: "", domain: "", site: null, config: {} };

  function key(domain, id) { return "was:publisher:" + domain + ":" + id; }
  function read(domain, id, fallback) {
    try { return Object.assign({}, fallback, JSON.parse(localStorage.getItem(key(domain, id)) || "{}")); }
    catch (_) { return Object.assign({}, fallback); }
  }
  function save(domain, id, value) {
    localStorage.setItem(key(domain, id), JSON.stringify(value));
  }
  function pageShell(title, intro, content) {
    return '<div class="pc-page"><div class="pc-top"><a href="#dash-tools">← Back to Services</a><span id="pcStatus" class="badge">Loading service status…</span></div>' +
      '<div class="pc-head"><div><p class="pc-kicker">PUBLISHER CONTROL CENTRE</p><h1>' + esc(title) + '</h1><p class="sub">' + esc(intro) + '</p><div class="pc-domain">Website: <b id="pcDomain">Loading…</b></div></div></div>' +
      '<div id="pcPanel">' + (content || '<div class="card"><div class="sk"></div></div>') + '</div>' +
      '<div class="pc-foot"><a href="#dash-tools">← Return to your services</a></div></div>';
  }

  window.publisherControlPage = function (id) {
    var t = T.find(function (x) { return x.id === id; });
    if (!t) return pageShell("Service not found", "Return to your services.", '<div class="alert">This service page does not exist.</div>');
    return pageShell(t.n, "Configure and manage " + t.n + " for the selected publisher website.", "");
  };

  function field(label, name, value, hint, min, max, step) {
    return '<div class="pc-field"><label for="pc-' + name + '">' + esc(label) + '</label><input id="pc-' + name + '" type="number" data-pc-field="' + name + '" value="' + esc(value) + '"' +
      (min === undefined ? "" : ' min="' + min + '"') + (max === undefined ? "" : ' max="' + max + '"') + (step === undefined ? "" : ' step="' + step + '"') + '>' +
      (hint ? '<small>' + esc(hint) + '</small>' : '') + '</div>';
  }
  function toggle(label, name, checked, hint) {
    return '<label class="pc-toggle"><input type="checkbox" data-pc-field="' + name + '"' + (checked ? " checked" : "") + '><span><b>' + esc(label) + '</b>' +
      (hint ? '<small>' + esc(hint) + '</small>' : '') + '</span></label>';
  }
  function runtimeSaveArea() {
    return '<div class="pc-actions"><button class="btn" onclick="wasPCSaveRuntime()">Save settings &amp; generate update code</button><button class="btn sec" onclick="wasPCDownloadSettings()">Download settings JSON</button></div>' +
      '<div class="pc-note"><b>How changes reach your visitors</b><p>Settings are saved in this browser and included in an updated publisher service-worker registration snippet. Copy the generated code into your website’s existing publisher installation block. Your website must also have the current <a href="' + BASE + 'was-domain-governor-sw.js" download>shared publisher service worker</a> uploaded at its root.</p><p>This portal does not silently change files on your website. The update takes effect after the updated registration code is installed there.</p></div>' +
      '<label class="pc-label" for="pcUpdateCode">Publisher update code</label><textarea id="pcUpdateCode" class="pc-code" readonly placeholder="Save your settings to generate the update code."></textarea>' +
      '<div class="pc-actions"><button class="btn sec" onclick="wasPCCopyUpdate()">Copy update code</button><button class="btn sec" onclick="wasPCDownloadUpdate()">Download update code</button></div>';
  }
  function governorPanel(cfg) {
    return '<div class="pc-card"><h2>Runtime configuration</h2><p class="sub">Tune background activity, animation scheduling, long-task response and WebGL resource limits.</p>' +
      '<div class="pc-grid">' +
      toggle("Enable Resource Governor", "enabled", cfg.enabled, "Turn the visitor-side governor on or off.") +
      toggle("Show visitor HUD", "hud", cfg.hud, "Show the small performance indicator on visitor pages.") +
      field("Suspend after (seconds)", "suspendAfterSec", cfg.suspendAfterSec, "Delay and coalesce eligible background callbacks after this period.", 5, 600, 1) +
      field("Minimum background timer (ms)", "minBgInterval", cfg.minBgInterval, "Minimum interval while the page is hidden.", 100, 10000, 50) +
      field("Long-task budget (ms)", "longTaskBudgetMs", cfg.longTaskBudgetMs, "Recent long-task threshold that triggers throttled mode.", 100, 10000, 50) +
      field("Throttled animation rate (FPS)", "throttleFps", cfg.throttleFps, "Animation-frame cap during throttled mode.", 5, 60, 1) +
      field("Unfocused animation rate (FPS)", "focusLostFps", cfg.focusLostFps, "Animation-frame cap when the browser window is unfocused.", 1, 60, 1) +
      field("Maximum WebGL contexts", "maxWebGL", cfg.maxWebGL, "Older contexts beyond this limit may be reclaimed.", 1, 32, 1) +
      field("Memory warning level (MB)", "memWarnMB", cfg.memWarnMB, "Reserved threshold for the HUD/configuration.", 128, 16384, 64) +
      '</div></div>' + runtimeSaveArea() +
      '<div class="pc-card"><h2>Visitor measurements</h2><p>The runtime currently reports its live mode, suspended callbacks, skipped animation frames and available heap estimate in the visitor HUD. There is no central telemetry collection in the current backend, so this portal does not display invented website-wide totals.</p><p>For a live check, open the publisher website in a separate tab after installing the update and inspect the Resource Governor HUD.</p></div>';
  }
  function firewallPanel(cfg) {
    var descriptions = {
      history: "Reduce unwanted history pushState trapping and bursts.",
      scroll: "Protect native wheel and touch scrolling from scrolljacking.",
      clipboard: "Restore copy, paste, selection, drag and right-click behaviour.",
      popups: "Reduce scripted popup and click-hijack behaviour.",
      protocols: "Guard custom-protocol app launches; the visitor can allow an action once.",
      shortcuts: "Protect common browser shortcuts and developer-tool shortcuts.",
      dialogs: "Reduce repeated alert, confirm and prompt dialogs.",
      hud: "Show the visitor-side blocked-event counter."
    };
    var toggles = Object.keys(descriptions).map(function (name) {
      return toggle(name.charAt(0).toUpperCase() + name.slice(1), name, cfg[name] !== false, descriptions[name]);
    }).join("");
    return '<div class="pc-card"><h2>Protection categories</h2><p class="sub">Enable only the protections appropriate for your website. Test specialist editors, maps, media controls, forms and embedded applications before enabling every category.</p><div class="pc-grid">' + toggles + '</div></div>' +
      runtimeSaveArea() +
      '<div class="pc-card"><h2>Visitor measurements</h2><p>The visitor HUD reports the number of blocked actions and category counters for history, scrolling, clipboard, popups and protocols. These counts are local to each visitor page; the current backend does not collect or aggregate them centrally.</p></div>';
  }
  function humanPanel() {
    var issuer = localStorage.getItem(key(pc.domain, "attestation-issuer")) || "";
    return '<div class="pc-card"><h2>Issuer connection</h2><p class="sub">Connect the Google Apps Script issuer used by this website.</p><div class="pc-field"><label for="pcIssuer">Apps Script Web App URL</label><input id="pcIssuer" type="url" placeholder="https://script.google.com/macros/s/…/exec" value="' + esc(issuer) + '"><small>Use the deployed /exec URL. The issuer’s private signing key must remain in Apps Script Script Properties.</small></div><div class="pc-actions"><button class="btn" onclick="wasPCSaveIssuer()">Save issuer</button><button class="btn sec" onclick="wasPCTestIssuer()">Test issuer connection</button><a class="btn sec" href="' + BASE + '3-human-attestation/generate-key.html" target="_blank" rel="noopener">Generate issuer key ↗</a><a class="btn sec" href="' + BASE + '3-human-attestation/demo.html" target="_blank" rel="noopener">Open demo ↗</a></div><div id="pcIssuerResult" class="pc-result">No connection test has been run.</div></div>' +
      '<div class="pc-card"><h2>Token pool on this browser</h2><p>Tokens are issued in batches and held in this browser’s local storage until used. A token is one-time: use it for a protected server action, then redeem it on your server. This page does not expose the private redemption key.</p><div class="pc-metric"><span>Available local tokens</span><b id="pcTokenCount">—</b></div><div class="pc-actions"><button class="btn" onclick="wasPCRefillTokens()">Refill token batch</button><button class="btn sec" onclick="wasPCGetToken()">Get one-time test token</button><button class="btn sec" onclick="wasPCClearTokens()">Clear unused local tokens</button></div><textarea id="pcIssuedToken" class="pc-code" readonly placeholder="A test token will appear here after you request one."></textarea><div class="pc-note">A test token consumes one token from this browser’s pool. Do not use a test token for a real customer action. The Google Sheet bound to the issuer stores the spent-token ledger; it does not provide an identity or a guarantee that a visitor is human.</div></div>' +
      '<div class="pc-card"><h2>Publisher integration</h2><ul class="pc-list"><li>Generate the RSA key locally and store its private JSON as the Apps Script property <code>KEY_JWK</code>.</li><li>Set a private <code>REDEEM_KEY</code> Script Property and deploy the issuer as a Web App.</li><li>Load <code>client.js</code> on the relevant page and configure its issuer URL.</li><li>Your server must redeem submitted tokens with the private key. Never put <code>REDEEM_KEY</code> in browser code.</li></ul></div>';
  }
  function linkPanel() {
    var worker = localStorage.getItem(key(pc.domain, "resilience-worker")) || "";
    return '<div class="pc-card"><h2>Cloudflare Worker connection</h2><p class="sub">Link Resilience stores archived versions in the D1 database bound to your deployed Worker.</p><div class="pc-field"><label for="pcWorker">Your Link Resilience Worker URL</label><input id="pcWorker" type="url" placeholder="https://your-worker.your-account.workers.dev" value="' + esc(worker) + '"><small>Enter the deployed Worker’s root URL, not the Envizion website URL.</small></div><div class="pc-actions"><button class="btn" onclick="wasPCSaveWorker()">Save Worker URL</button><a id="pcOpenWorker" class="btn sec" href="#" target="_blank" rel="noopener">Open Archive Console ↗</a><a id="pcResolveSite" class="btn sec" href="#" target="_blank" rel="noopener">Resolve this website ↗</a></div><div id="pcWorkerResult" class="pc-result">Save your Worker URL to enable its console and resolver links.</div></div>' +
      '<div class="pc-card"><h2>Archive collections</h2><div class="pc-grid"><div class="pc-stat"><b>Pages</b><span>Distinct archived page records.</span></div><div class="pc-stat"><b>Versions</b><span>Timestamped, content-addressed snapshots.</span></div><div class="pc-stat"><b>Integrity</b><span>SHA-256 verification when a snapshot is viewed.</span></div><div class="pc-stat"><b>Exports</b><span>NDJSON export of archived versions.</span></div></div><p>The live list, version selector, archive deletion and NDJSON export are managed in the Worker’s own Archive Console. Unlock it there with the Worker access key. The key is not stored in this portal.</p><div class="pc-note">The resolver checks the live page first, then an archived snapshot, then the Wayback Machine. Only pages you are permitted to archive should be stored.</div></div>';
  }
  function pricePanel() {
    var sheet = localStorage.getItem(key(pc.domain, "auditor-sheet")) || "";
    return '<div class="pc-card"><h2>Google Sheets connection</h2><p class="sub">Price Auditor runs from the Google Sheet to which its Apps Script project is bound.</p><div class="pc-field"><label for="pcSheet">Price Auditor spreadsheet URL</label><input id="pcSheet" type="url" placeholder="https://docs.google.com/spreadsheets/d/…" value="' + esc(sheet) + '"></div><div class="pc-actions"><button class="btn" onclick="wasPCSaveSheet()">Save spreadsheet</button><a id="pcOpenSheet" class="btn sec" href="#" target="_blank" rel="noopener">Open spreadsheet ↗</a></div><div id="pcSheetResult" class="pc-result">Save the spreadsheet URL to enable the direct link.</div></div>' +
      '<div class="pc-card"><h2>Watchlist builder</h2><p>Prepare product URLs here, then export the rows and add them to the spreadsheet’s <b>Watchlist</b> sheet. Draft rows are saved in this browser until exported.</p><div class="pc-grid pc-watch-inputs"><div class="pc-field"><label for="pcProductUrl">Product URL</label><input id="pcProductUrl" type="url" placeholder="https://store.example/product"></div><div class="pc-field"><label for="pcProductLabel">Product label</label><input id="pcProductLabel" type="text" placeholder="Product name"></div><div class="pc-field"><label for="pcAlert">Alert threshold (%)</label><input id="pcAlert" type="number" min="1" max="100" step="0.5" value="5"></div></div><div class="pc-actions"><button class="btn" onclick="wasPCAddWatch()">Add to draft watchlist</button><button class="btn sec" onclick="wasPCExportWatchlist()">Export Watchlist CSV</button></div><div id="pcWatchRows"></div></div>' +
      '<div class="pc-card"><h2>Data collections in the spreadsheet</h2><div class="pc-collections"><div><b>Watchlist</b><span>Product URL, label, alert threshold and last-check time.</span></div><div><b>History</b><span>Price, currency, previous price, stock, urgency, countdown and status observations for each visitor persona.</span></div><div><b>Flags</b><span>Detected context-pricing differences, repeat-visit escalation, price changes, unverified previous prices, static scarcity and countdown resets.</span></div><div><b>Summary</b><span>Last observed price, minimum, maximum, observation count and most recent flag for each product.</span></div></div><div class="pc-note">In the spreadsheet, use the <b>Price Auditor</b> menu: <b>1. Set up sheets</b>, <b>2. Check now</b>, <b>3. Install schedule (every 6 h)</b>, <b>Remove schedule</b> or <b>Rebuild summary</b>. Scheduled checks and alert emails run from Apps Script, not from this portal.</div></div>';
  }

  window.loadPublisherControl = async function (id) {
    pc.id = id;
    pc.domain = new URLSearchParams(location.search).get("domain") || "";
    var panel = document.getElementById("pcPanel");
    var status = document.getElementById("pcStatus");
    var domainLabel = document.getElementById("pcDomain");
    if (!pc.domain) {
      panel.innerHTML = '<div class="alert">A website domain was not supplied. Return to Services and open Publisher Control from the selected website row.</div>';
      return;
    }
    domainLabel.textContent = pc.domain;
    try {
      pc.site = await api("getInstall", { domain: pc.domain });
      if (!pc.site || String(pc.site.domain || "").toLowerCase() !== pc.domain.toLowerCase()) throw new Error("The selected website could not be confirmed for this account.");
      var names = (pc.site.services || []).map(function (sid) { var t = T.find(function (x) { return x.id === sid; }); return t ? t.n : sid; });
      var active = (pc.site.services || []).indexOf(id) >= 0;
      status.textContent = active ? "Selected for this website" : "Not selected for this website";
      status.className = active ? "badge ok" : "badge wn";
      if (id === "governor") {
        pc.config.governor = read(pc.domain, "governor", runtimeDefaults.governor);
        panel.innerHTML = governorPanel(pc.config.governor);
        fillConfigFields(pc.config.governor);
      } else if (id === "firewall") {
        pc.config.firewall = read(pc.domain, "firewall", runtimeDefaults.firewall);
        panel.innerHTML = firewallPanel(pc.config.firewall);
        fillConfigFields(pc.config.firewall);
      } else if (id === "attestation") {
        panel.innerHTML = humanPanel();
        updateTokenCount();
        ensureHumanLibrary().catch(function () {});
      } else if (id === "resilience") {
        panel.innerHTML = linkPanel();
        refreshWorkerLinks();
      } else if (id === "auditor") {
        panel.innerHTML = pricePanel();
        refreshSheetLink();
        renderWatchlist();
      }
      var siteNote = document.createElement("p");
      siteNote.className = "pc-site-services";
      siteNote.textContent = "Services currently selected for " + pc.domain + ": " + (names.join(", ") || "none") + ".";
      panel.insertBefore(siteNote, panel.firstChild);
    } catch (e) {
      status.textContent = "Could not load service";
      status.className = "badge er";
      panel.innerHTML = '<div class="alert"><b>Could not load publisher settings.</b><p>' + esc(e.message) + '</p></div>';
    }
  };

  function fillConfigFields(cfg) {
    document.querySelectorAll("[data-pc-field]").forEach(function (input) {
      var name = input.getAttribute("data-pc-field");
      if (typeof cfg[name] === "boolean") input.checked = cfg[name];
      else if (cfg[name] !== undefined) input.value = cfg[name];
    });
  }
  function readConfigFields() {
    var cfg = {};
    document.querySelectorAll("[data-pc-field]").forEach(function (input) {
      var name = input.getAttribute("data-pc-field");
      cfg[name] = input.type === "checkbox" ? input.checked : Number(input.value);
    });
    return cfg;
  }
  function runtimeUpdateCode() {
    var services = (pc.site.services || []).filter(function (id) { return id === "governor" || id === "firewall"; });
    var configs = {};
    if (services.indexOf("governor") >= 0) configs.governor = read(pc.domain, "governor", runtimeDefaults.governor);
    if (services.indexOf("firewall") >= 0) configs.firewall = read(pc.domain, "firewall", runtimeDefaults.firewall);
    var expectedDomain = JSON.stringify(String(pc.site.domain || pc.domain).toLowerCase());
    var serviceText = JSON.stringify(services.join(","));
    var configText = JSON.stringify(JSON.stringify(configs));
    return '<!-- Replace the publisher runtime registration block with this update. -->\n' +
      '<script>\n(function(){\n' +
      '  if (!("serviceWorker" in navigator)) { console.warn("Service workers are unavailable."); return; }\n' +
      '  if (location.hostname.toLowerCase() !== ' + expectedDomain + ') { console.warn("Install this only on the registered hostname."); return; }\n' +
      '  var workerUrl = new URL("/was-domain-governor-sw.js", location.origin);\n' +
      '  workerUrl.searchParams.set("services", ' + serviceText + ');\n' +
      '  workerUrl.searchParams.set("config", ' + configText + ');\n' +
      '  navigator.serviceWorker.getRegistration("/").then(function(reg){\n' +
      '    var active = reg && (reg.active || reg.waiting || reg.installing);\n' +
      '    if (active && new URL(active.scriptURL).pathname !== workerUrl.pathname) { console.error("A different root service worker is installed. Integrate the WAS transform instead of replacing it."); return; }\n' +
      '    return navigator.serviceWorker.register(workerUrl.href, {scope:"/", updateViaCache:"none"});\n' +
      '  }).catch(function(error){ console.error("Publisher runtime update failed:", error); });\n' +
      '})();\n</script>';
  }
  window.wasPCSaveRuntime = function () {
    var cfg = readConfigFields();
    document.querySelectorAll("[data-pc-field]").forEach(function (input) {
      if (input.type !== "checkbox") {
        var n = Number(input.value), min = input.min === "" ? -Infinity : Number(input.min), max = input.max === "" ? Infinity : Number(input.max);
        if (!Number.isFinite(n) || n < min || n > max) input.setCustomValidity("Enter a value within the allowed range.");
        else input.setCustomValidity("");
      }
    });
    var invalid = document.querySelector("[data-pc-field]:invalid");
    if (invalid) { invalid.reportValidity(); return; }
    save(pc.domain, pc.id, cfg);
    pc.config[pc.id] = cfg;
    var code = document.getElementById("pcUpdateCode");
    if (code) code.value = runtimeUpdateCode();
    var status = document.getElementById("pcStatus");
    status.textContent = "Settings saved in this browser";
    status.className = "badge ok";
  };
  window.wasPCCopyUpdate = async function () {
    var code = document.getElementById("pcUpdateCode");
    if (!code || !code.value) { alert("Save your settings first to generate the update code."); return; }
    try { await navigator.clipboard.writeText(code.value); alert("Publisher update code copied."); }
    catch (_) { code.focus(); code.select(); alert("Select and copy the highlighted code."); }
  };
  window.wasPCDownloadSettings = function () {
    var id = pc.id, cfg = read(pc.domain, id, runtimeDefaults[id]);
    downloadText("was-" + id + "-" + pc.domain + "-settings.json", JSON.stringify(cfg, null, 2), "application/json");
  };
  window.wasPCDownloadUpdate = function () {
    var code = document.getElementById("pcUpdateCode");
    if (!code || !code.value) { alert("Save your settings first to generate the update code."); return; }
    downloadText("was-publisher-update-" + pc.domain + ".html", code.value, "text/html");
  };
  function downloadText(name, text, type) {
    var blob = new Blob([text], { type: type + ";charset=utf-8" }), a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  function issuerUrl() {
    var input = document.getElementById("pcIssuer");
    var value = input ? input.value.trim() : "";
    return value || localStorage.getItem(key(pc.domain, "attestation-issuer")) || "";
  }
  function ensureHumanLibrary() {
    return new Promise(function (resolve, reject) {
      if (window.HumanAttest) { resolve(); return; }
      var script = document.createElement("script");
      script.src = BASE + "3-human-attestation/client.js";
      script.onload = resolve;
      script.onerror = function () { reject(new Error("Could not load the Human Attestation client library.")); };
      document.head.appendChild(script);
    });
  }
  window.wasPCSaveIssuer = function () {
    var url = issuerUrl();
    try { var u = new URL(url); if (u.protocol !== "https:" || !/\/exec\/?$/.test(u.pathname)) throw new Error(); }
    catch (_) { alert("Enter a valid HTTPS Google Apps Script Web App /exec URL."); return; }
    localStorage.setItem(key(pc.domain, "attestation-issuer"), url);
    alert("Issuer URL saved in this browser.");
  };
  window.wasPCTestIssuer = async function () {
    var out = document.getElementById("pcIssuerResult"), url = issuerUrl();
    if (!url) { out.textContent = "Enter the issuer URL first."; return; }
    out.textContent = "Testing the public issuer key…";
    try {
      var r = await fetch(url + (url.indexOf("?") >= 0 ? "&" : "?") + "a=key", { cache: "no-store" });
      var d = await r.json();
      if (!r.ok || !d.n || !d.e || !d.kid) throw new Error(d.error || "The issuer did not return its public key.");
      out.textContent = "Connected. Public key ID: " + d.kid + ". Batch size: " + (d.batch || "not reported") + ".";
      localStorage.setItem(key(pc.domain, "attestation-issuer"), url);
      updateTokenCount();
    } catch (e) { out.textContent = "Connection test failed: " + e.message + ". Check the /exec deployment and browser cross-origin access."; }
  };
  function updateTokenCount() {
    var el = document.getElementById("pcTokenCount");
    if (!el) return;
    var url = issuerUrl();
    try {
      if (!window.HumanAttest || !url) { el.textContent = "—"; return; }
      HumanAttest.configure({ issuer: url });
      el.textContent = String(HumanAttest.count());
    } catch (_) { el.textContent = "—"; }
  }
  window.wasPCRefillTokens = async function () {
    var out = document.getElementById("pcIssuerResult");
    try {
      var url = issuerUrl();
      if (!url) throw new Error("Enter and save the issuer URL first.");
      await ensureHumanLibrary();
      HumanAttest.configure({ issuer: url });
      out.textContent = "Requesting and verifying a token batch…";
      var count = await HumanAttest.refill();
      document.getElementById("pcTokenCount").textContent = String(count);
      out.textContent = "Token batch refreshed successfully.";
    } catch (e) { out.textContent = "Token refill failed: " + e.message; }
  };
  window.wasPCGetToken = async function () {
    var out = document.getElementById("pcIssuerResult"), tokenBox = document.getElementById("pcIssuedToken");
    try {
      var url = issuerUrl();
      if (!url) throw new Error("Enter and save the issuer URL first.");
      await ensureHumanLibrary();
      HumanAttest.configure({ issuer: url });
      tokenBox.value = await HumanAttest.getToken();
      updateTokenCount();
      out.textContent = "A one-time test token was issued. It has been removed from this browser’s unused token pool.";
    } catch (e) { out.textContent = "Token request failed: " + e.message; }
  };
  window.wasPCClearTokens = function () {
    var url = issuerUrl();
    if (!url) return;
    if (!confirm("Clear all unused Human Attestation tokens stored for this issuer in this browser?")) return;
    localStorage.removeItem("ha1:" + url);
    updateTokenCount();
    document.getElementById("pcIssuerResult").textContent = "Unused local tokens cleared. The issuer’s spent-token ledger was not changed.";
  };

  function workerUrl() {
    var input = document.getElementById("pcWorker");
    return input ? input.value.trim() : localStorage.getItem(key(pc.domain, "resilience-worker")) || "";
  }
  window.wasPCSaveWorker = function () {
    var raw = workerUrl(), url;
    try {
      url = new URL(raw);
      if (url.protocol !== "https:" || url.username || url.password) throw new Error();
      url.search = ""; url.hash = "";
      url.pathname = url.pathname.replace(/\/+$/, "");
    } catch (_) { alert("Enter a valid HTTPS Cloudflare Worker URL."); return; }
    localStorage.setItem(key(pc.domain, "resilience-worker"), url.href.replace(/\/+$/, ""));
    refreshWorkerLinks();
    document.getElementById("pcWorkerResult").textContent = "Worker URL saved in this browser. Open its console to unlock the archive using the Worker access key.";
  };
  function refreshWorkerLinks() {
    var root = localStorage.getItem(key(pc.domain, "resilience-worker")) || workerUrl();
    var open = document.getElementById("pcOpenWorker"), resolve = document.getElementById("pcResolveSite");
    if (open) open.href = root ? root + "/" : "#";
    if (resolve) resolve.href = root ? root + "/r?u=" + encodeURIComponent("https://" + pc.domain + "/") : "#";
  }

  function readWatchlist() {
    try { return JSON.parse(localStorage.getItem(key(pc.domain, "auditor-watchlist")) || "[]"); } catch (_) { return []; }
  }
  function writeWatchlist(rows) { localStorage.setItem(key(pc.domain, "auditor-watchlist"), JSON.stringify(rows)); }
  window.wasPCAddWatch = function () {
    var url = document.getElementById("pcProductUrl").value.trim();
    var label = document.getElementById("pcProductLabel").value.trim();
    var alertPct = Number(document.getElementById("pcAlert").value || 5);
    try { var u = new URL(url); if (!/^https?:$/.test(u.protocol)) throw new Error(); }
    catch (_) { alert("Enter a valid product URL beginning with https:// or http://."); return; }
    if (!Number.isFinite(alertPct) || alertPct < 1 || alertPct > 100) { alert("The alert threshold must be between 1% and 100%."); return; }
    var rows = readWatchlist();
    if (rows.some(function (r) { return r.url === url; })) { alert("That product URL is already in this draft watchlist."); return; }
    rows.push({ url: url, label: label || url, alert: alertPct });
    writeWatchlist(rows);
    document.getElementById("pcProductUrl").value = "";
    document.getElementById("pcProductLabel").value = "";
    renderWatchlist();
  };
  window.wasPCRemoveWatch = function (index) {
    var rows = readWatchlist();
    rows.splice(index, 1);
    writeWatchlist(rows);
    renderWatchlist();
  };
  function renderWatchlist() {
    var el = document.getElementById("pcWatchRows");
    if (!el) return;
    var rows = readWatchlist();
    el.innerHTML = rows.length ? '<div class="tablew"><table><thead><tr><th>Product</th><th>Alert threshold</th><th></th></tr></thead><tbody>' +
      rows.map(function (r, i) { return '<tr><td><b>' + esc(r.label) + '</b><br><small>' + esc(r.url) + '</small></td><td>' + esc(r.alert) + '%</td><td><button class="btn sec" onclick="wasPCRemoveWatch(' + i + ')">Remove</button></td></tr>'; }).join("") +
      '</tbody></table></div>' : '<p class="pc-result">No products in this browser’s draft watchlist yet.</p>';
  }
  window.wasPCExportWatchlist = function () {
    var rows = readWatchlist();
    if (!rows.length) { alert("Add at least one product before exporting."); return; }
    var lines = [["URL", "Label", "Alert % (default 5)", "Last checked"]].concat(rows.map(function (r) { return [r.url, r.label, r.alert, ""]; }));
    var csv = lines.map(function (line) { return line.map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(","); }).join("\r\n");
    downloadText("price-auditor-watchlist.csv", csv, "text/csv");
  };
  window.wasPCSaveSheet = function () {
    var input = document.getElementById("pcSheet"), raw = input.value.trim(), url;
    try { url = new URL(raw); if (url.protocol !== "https:" || url.hostname !== "docs.google.com" || !url.pathname.startsWith("/spreadsheets/")) throw new Error(); }
    catch (_) { alert("Enter a valid Google Sheets spreadsheet URL."); return; }
    localStorage.setItem(key(pc.domain, "auditor-sheet"), url.href);
    refreshSheetLink();
    document.getElementById("pcSheetResult").textContent = "Spreadsheet link saved in this browser.";
  };
  function refreshSheetLink() {
    var value = localStorage.getItem(key(pc.domain, "auditor-sheet")) || "";
    var a = document.getElementById("pcOpenSheet");
    if (a) a.href = value || "#";
  }
})();