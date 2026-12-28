/**
 * Web-Annoyance Suite — Google Apps Script backend (Code.gs)
 *
 * Firebase Authentication identifies the customer (Google sign-in); Google Sheets stores
 * accounts, websites, payments and entitlements; Stripe Payment Links take the payments.
 *
 * ONE-TIME SETUP
 *  1. Paste this whole file into Code.gs of your Apps Script project and save.
 *  2. Select setup_ in the function dropdown and press Run once. Approve the permissions.
 *  3. Project Settings -> Script Properties, add:
 *       WAS_STRIPE_SECRET_KEY   your Stripe secret key (sk_live_... or sk_test_...)   REQUIRED
 *       WAS_ALLOWED_ORIGINS     comma-separated https origins of the live site, e.g.
 *                               https://envizion.work,https://yourname.github.io   (optional extra)
 *       WAS_STRIPE_LINK_ALL / _GOVERNOR / _FIREWALL / _ATTESTATION / _RESILIENCE / _AUDITOR
 *                               only if you want to override the built-in Payment Links below.
 *  4. Deploy -> New deployment -> Web app:  Execute as: Me   |   Who has access: Anyone
 *     ("Anyone", NOT "Anyone with a Google Account": the tool Workers call doPost without a
 *     Google login and the browser bridge can fail for visitors who block third-party cookies.
 *     Security does not depend on this setting: every customer action requires a valid
 *     Firebase ID token that is verified here.)
 *  5. Every time you change this file: Deploy -> Manage deployments -> Edit -> New version.
 *  6. In each Stripe Payment Link set the after-payment redirect to:
 *       https://YOUR-SITE/index.html?was_payment=success&session_id={CHECKOUT_SESSION_ID}
 *     and make every link a MONTHLY RECURRING price. Do not add a Stripe trial period: the
 *     portal already gives every account 11 free days without a card.
 *
 * RULES IMPLEMENTED
 *  - 11-day free trial for every account from first sign-in; it can never restart.
 *  - After the trial a service only works if it is paid (or All Services is paid).
 *  - Paid services belong to the ACCOUNT. A website picks which of them are "in use";
 *    stopping a service pauses it on that website only, and it can be switched back.
 *  - Transferring a website to another account clears that website's services in the old
 *    account. The old account's other websites and all of its payments are untouched.
 *
 * CHANGES IN THIS VERSION
 *  - Bridge: messages from the portal page are now accepted from window.top (the portal page).
 *    Apps Script runs your HTML in a nested sandbox iframe, so window.parent is Google's
 *    wrapper frame, not your site. The old check dropped every request, which showed up in
 *    the portal as "The Apps Script request timed out".
 *  - Speed: the Accounts row is no longer rewritten on every request. It is written only when
 *    something actually changed, and the script lock is taken only for that write.
 */

var WAS_FIREBASE_API_KEY = "AIzaSyDLeM4MrsA1Q8zq7_QcQfTJKk049vOVOO4";
var WAS_DATA_PROPERTY = "WAS_SPREADSHEET_ID";
var WAS_RESERVED_HOSTS = ["envizionwork.firebaseapp.com"];
var WAS_BLOCKED_SUFFIXES = ["localhost", "local", "internal", "lan", "home", "test", "invalid", "example", "onion", "corp", "intranet"];
var WAS_ACCOUNT_HEADERS = ["uid", "accountId", "email", "displayName", "photoURL", "createdAt", "updatedAt", "trialStartedAt", "trialEndsAt"];
var WAS_SITE_HEADERS = ["domainId", "domain", "ownerUid", "ownerAccountId", "status", "verifyToken", "verifiedAt", "servicesJson", "createdAt", "updatedAt", "transferToken", "transferExpiresAt", "transferStartedBy"];
// Personal domains are user-managed browsing targets, not publisher registrations.
var WAS_USER_DOMAIN_HEADERS = ["userDomainId", "uid", "accountId", "domain", "servicesJson", "createdAt", "updatedAt"];
var WAS_ACTIVITY_HEADERS = ["time", "uid", "domainId", "domain", "action", "detail"];
var WAS_MESSAGE_HEADERS = ["time", "uid", "email", "topic", "message"];
var WAS_PAYMENT_HEADERS = ["createdAt", "paidAt", "uid", "accountId", "email", "serviceId", "serviceName", "invoiceId", "checkoutSessionId", "paymentIntentId", "subscriptionId", "paymentLinkId", "amountPaid", "currency", "paymentStatus", "subscriptionStatus"];
var WAS_ENTITLEMENT_HEADERS = ["uid", "accountId", "serviceId", "status", "subscriptionId", "checkoutSessionId", "paymentLinkId", "activatedAt", "updatedAt"];
var WAS_TRIAL_DAYS = 11;
var WAS_SERVICE_IDS = ["governor", "firewall", "attestation", "resilience", "auditor", "plugins"];
// Human Attestation intentionally remains publisher-only.
var WAS_USER_SERVICE_IDS = ["governor", "firewall", "resilience", "auditor"];
var WAS_BUNDLE_ID = "all";
var WAS_DEFAULT_ORIGINS = ["https://envizion.work", "https://www.envizion.work"];
// Public Stripe Payment Link URLs (not secret). A Script Property WAS_STRIPE_LINK_<ID> overrides these.
var WAS_DEFAULT_STRIPE_LINKS = {
  all: "https://buy.stripe.com/5kQ9AL8aw49t3751FEgUM0c",
  governor: "https://buy.stripe.com/14A3cn1M8bBVgXV6ZYgUM07",
  firewall: "https://buy.stripe.com/fZu8wH62o0XhazxacagUM08",
  attestation: "https://buy.stripe.com/7sYaEP1M89tN4b9acagUM09",
  auditor: "https://buy.stripe.com/9B600b0I4dK3dLJ842gUM0a",
  resilience: "https://buy.stripe.com/dRm14f4Yk7lF8rp0BAgUM0b"
};
var WAS_BOOK_CACHE = null;
var WAS_SHEETS_READY = {};

/* ---------- Web app bridge ---------- */

function doGet(e) {
  var params = e && e.parameter || {};
  // Public JSONP validator for the JavaScript plugin loader. It returns only an allow/deny boolean.
  if (String(params.was_validate || "") === "1") {
    var callback = String(params.callback || "");
    if (!/^[A-Za-z_$][A-Za-z0-9_$]{0,63}$/.test(callback)) {
      return ContentService.createTextOutput("void 0;").setMimeType(ContentService.MimeType.JAVASCRIPT);
    }
    var validation = { allowed: false };
    try {
      validation = validateInstallation_({
        siteId: String(params.siteId || ""),
        domain: String(params.domain || ""),
        service: String(params.service || "")
      });
    } catch (validationError) {}
    return ContentService.createTextOutput(callback + "(" + JSON.stringify(validation) + ");")
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  var nonce = String(params.was_nonce || "");
  if (!/^[a-f0-9]{48}$/.test(nonce)) nonce = "invalid";
  var origins = allowedOrigins_();
  var bridge = WAS_BRIDGE_HTML
    .replace("__WAS_CHANNEL__", function () { return JSON.stringify(nonce); })
    .replace("__WAS_ORIGINS__", function () { return JSON.stringify(origins); });
  return HtmlService.createHtmlOutput(bridge)
    .setTitle("Web-Annoyance Suite data bridge")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * Public read-only validator for the deployed Workers/integrations.
 * It does not reveal ownership, email, account IDs, or other customer data.
 * A Worker must pass the hostname it is actually handling, the site ID read from
 * the installation snippet, and the service key it is about to run.
 */
function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (body.action !== "validateInstallation") {
      return jsonOutput_({ allowed: false, error: "unsupported_public_action" });
    }
    return jsonOutput_(validateInstallation_(body));
  } catch (err) {
    return jsonOutput_({ allowed: false, error: "validation_error" });
  }
}

/** Only this public Apps Script function is invoked by the iframe bridge. */
function wasApi(request) {
  try {
    if (!request || typeof request !== "object" || Array.isArray(request)) fail_("bad_request", "Invalid request.");
    var user = verifyFirebaseToken_(String(request.idToken || ""));
    rateLimit_("u:" + user.uid, 120, 60);
    var account = getAccount_(user);
    var result = privateAction_(String(request.action || ""), user, account, request.data || {});
    return { ok: true, result: result };
  } catch (err) {
    var known = !!(err && err.wasCode);
    if (!known) console.error(String(err && err.stack || err));
    return {
      ok: false,
      error: {
        code: known ? err.wasCode : "server_error",
        message: known ? err.message : "The request could not be completed. Please try again."
      }
    };
  }
}

/** Origins allowed to talk to the bridge: defaults plus the WAS_ALLOWED_ORIGINS Script Property. */
function allowedOrigins_() {
  var extra = String(PropertiesService.getScriptProperties().getProperty("WAS_ALLOWED_ORIGINS") || "")
    .split(",").map(function (x) { return x.trim().replace(/\/$/, ""); })
    .filter(function (x) { return /^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(x); });
  return WAS_DEFAULT_ORIGINS.concat(extra);
}

var WAS_BRIDGE_HTML = `<!doctype html>
<html><head><base target="_top"><meta charset="utf-8"></head><body>
<script>
(function () {
  "use strict";
  var CHANNEL = __WAS_CHANNEL__;
  var ORIGINS = __WAS_ORIGINS__;
  function allowedOrigin(origin) {
    if (ORIGINS.indexOf(origin) >= 0) return true;
    try {
      var localUrl = new URL(origin);
      return localUrl.protocol === "http:" &&
        (localUrl.hostname === "localhost" || localUrl.hostname === "127.0.0.1");
    } catch (e) {
      return false;
    }
  }
  // Apps Script runs this page inside nested iframes, so the portal page is window.top,
  // not window.parent (which is Google's wrapper frame). Accept either; the origin allow-list
  // and the secret channel nonce below are what actually authenticate the sender.
  function fromPortal(source) {
    return source === window.top || source === window.parent;
  }
  function reply(origin, id, payload) {
    payload.type = "was:bridge-response";
    payload.id = id;
    payload.channel = CHANNEL;
    window.top.postMessage(payload, origin);
  }
  window.addEventListener("message", function (event) {
    if (!fromPortal(event.source) || !event.data || typeof event.data !== "object") return;
    var data = event.data;
    if (data.type !== "was:bridge-request" || data.channel !== CHANNEL) return;
    var origin = event.origin;
    if (!allowedOrigin(origin)) {
      reply(origin, data.id, { ok: false, error: { message: "This request origin is not allowed." } });
      return;
    }
    google.script.run
      .withSuccessHandler(function (envelope) {
        if (envelope && envelope.ok) reply(origin, data.id, { ok: true, result: envelope.result });
        else reply(origin, data.id, { ok: false, error: envelope && envelope.error ? envelope.error : { message: "The Apps Script operation failed." } });
      })
      .withFailureHandler(function (error) {
        reply(origin, data.id, { ok: false, error: { message: error && error.message ? error.message : "The Apps Script operation failed." } });
      })
      .wasApi(data.request || {});
  });
  function ready() {
    ORIGINS.forEach(function (o) {
      try { window.top.postMessage({ type: "was:bridge-ready", protocol: 1, channel: CHANNEL }, o); } catch (e) {}
    });
  }
  ready();
  window.addEventListener("load", ready);
})();
</script></body></html>`;

/* ---------- Setup and storage ---------- */

/** Run once in the Apps Script editor. Creates a private Google Sheet in your Drive. */
function setup_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty(WAS_DATA_PROPERTY);
  var book;
  if (id) {
    try { book = SpreadsheetApp.openById(id); } catch (e) { book = null; }
  }
  if (!book) {
    book = SpreadsheetApp.create("Web-Annoyance Suite Customer Data");
    props.setProperty(WAS_DATA_PROPERTY, book.getId());
  }
  ensureSheet_(book, "Accounts", WAS_ACCOUNT_HEADERS);
  ensureSheet_(book, "Sites", WAS_SITE_HEADERS);
  ensureSheet_(book, "UserDomains", WAS_USER_DOMAIN_HEADERS);
  ensureSheet_(book, "Activity", WAS_ACTIVITY_HEADERS);
  ensureSheet_(book, "Messages", WAS_MESSAGE_HEADERS);
  ensureSheet_(book, "Payments", WAS_PAYMENT_HEADERS);
  ensureSheet_(book, "Entitlements", WAS_ENTITLEMENT_HEADERS);
  // Request the external-request permission during setup rather than on a customer call.
  UrlFetchApp.fetch("https://dns.google/resolve?name=example.com&type=TXT", { muteHttpExceptions: true });
  Logger.log("Web-Annoyance Suite data sheet: " + book.getUrl());
  return book.getUrl();
}

function database_() {
  if (WAS_BOOK_CACHE) return WAS_BOOK_CACHE;
  var id = PropertiesService.getScriptProperties().getProperty(WAS_DATA_PROPERTY);
  if (!id) fail_("setup_required", "Run setup_() once in the Apps Script editor before using the portal.");
  WAS_BOOK_CACHE = SpreadsheetApp.openById(id);
  return WAS_BOOK_CACHE;
}

function ensureSheet_(book, name, headers) {
  var sh = book.getSheetByName(name);
  var changed = false;
  if (!sh) { sh = book.insertSheet(name); changed = true; }
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    sh.setFrozenRows(1);
    changed = true;
  } else {
    var current = sh.getRange(1, 1, 1, Math.max(sh.getLastColumn(), headers.length)).getDisplayValues()[0];
    headers.forEach(function (h) {
      if (current.indexOf(h) < 0) {
        sh.getRange(1, sh.getLastColumn() + 1).setValue(h);
        changed = true;
      }
    });
  }
  // Plain-text format is applied only when a sheet is created or gains a column (it is slow).
  if (changed) sh.getRange(1, 1, sh.getMaxRows(), Math.max(sh.getLastColumn(), headers.length)).setNumberFormat("@");
  return sh;
}

function sheet_(name, headers) {
  var book = database_();
  if (WAS_SHEETS_READY[name]) {
    var existing = book.getSheetByName(name);
    if (existing) return existing;
  }
  var sh = ensureSheet_(book, name, headers);
  WAS_SHEETS_READY[name] = true;
  return sh;
}

function records_(name, headers) {
  var sh = sheet_(name, headers);
  var values = sh.getDataRange().getValues();
  if (values.length < 2) return [];
  var keys = values[0].map(String);
  return values.slice(1).map(function (row, index) {
    var out = { _row: index + 2 };
    keys.forEach(function (key, i) { out[key] = row[i] instanceof Date ? row[i].toISOString() : String(row[i] == null ? "" : row[i]); });
    return out;
  }).filter(function (row) { return Object.keys(row).some(function (k) { return k !== "_row" && row[k] !== ""; }); });
}

function appendRecord_(name, headers, record) {
  var sh = sheet_(name, headers);
  var keys = sh.getRange(1, 1, 1, sh.getLastColumn()).getDisplayValues()[0];
  var row = keys.map(function (key) { return safeCell_(record[key] == null ? "" : record[key]); });
  sh.appendRow(row);
  return sh.getLastRow();
}

function writeRecord_(name, headers, rowNumber, record) {
  var sh = sheet_(name, headers);
  var keys = sh.getRange(1, 1, 1, sh.getLastColumn()).getDisplayValues()[0];
  var row = keys.map(function (key) { return safeCell_(record[key] == null ? "" : record[key]); });
  sh.getRange(rowNumber, 1, 1, row.length).setValues([row]);
}

function safeCell_(value) {
  var s = String(value == null ? "" : value);
  return /^[=+@-]/.test(s) ? "'" + s : s;
}

function now_() { return new Date().toISOString(); }
function fail_(code, message) { var e = new Error(message); e.wasCode = code; throw e; }
function withLock_(callback) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return callback(); } finally { lock.releaseLock(); }
}
function jsonOutput_(object) { return ContentService.createTextOutput(JSON.stringify(object)).setMimeType(ContentService.MimeType.JSON); }

/* ---------- Firebase identity ---------- */

function verifyFirebaseToken_(idToken) {
  if (!idToken || idToken.length > 12000) fail_("auth", "Please sign in with Google again.");
  var cache = CacheService.getScriptCache();
  var cacheKey = "was:token:" + sha256_(idToken);
  var cached = cache.get(cacheKey);
  if (cached) return JSON.parse(cached);
  var endpoint = "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + encodeURIComponent(WAS_FIREBASE_API_KEY);
  var response = UrlFetchApp.fetch(endpoint, {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify({ idToken: idToken }),
    headers: { Accept: "application/json", Referer: "https://envizion.work/" },
    muteHttpExceptions: true
  });
  var data = {};
  try { data = JSON.parse(response.getContentText()); } catch (e) {}
  if (response.getResponseCode() !== 200 || !data.users || !data.users.length || data.users[0].disabled) {
    fail_("auth", "Your Google sign-in has expired. Sign out and sign in again.");
  }
  var account = data.users[0];
  var user = {
    uid: String(account.localId || ""),
    email: String(account.email || ""),
    displayName: String(account.displayName || ""),
    photoURL: String(account.photoUrl || "")
  };
  if (!user.uid) fail_("auth", "Firebase did not return a valid account identifier.");
  cache.put(cacheKey, JSON.stringify(user), 240);
  return user;
}

/**
 * Fast path used by every request. Reads the account without the script lock and returns it
 * untouched when nothing changed. Only a new account, a changed profile, or a missing trial
 * stamp takes the lock and writes to the sheet.
 */
function getAccount_(user) {
  var rows = records_("Accounts", WAS_ACCOUNT_HEADERS);
  var found = rows.find(function (r) { return r.uid === user.uid; });
  if (found &&
      found.trialStartedAt && found.trialEndsAt &&
      found.email === user.email &&
      found.displayName === user.displayName &&
      found.photoURL === user.photoURL) {
    return found;
  }
  return withLock_(function () { return ensureAccount_(user); });
}

function ensureAccount_(user) {
  var rows = records_("Accounts", WAS_ACCOUNT_HEADERS);
  var found = rows.find(function (r) { return r.uid === user.uid; });
  var stamp = now_();
  if (found) {
    var changed = false;
    ["email", "displayName", "photoURL"].forEach(function (k) {
      if (found[k] !== user[k]) { found[k] = user[k]; changed = true; }
    });
    // Existing accounts receive one initial fixed trial on the first upgraded login.
    // Once these timestamps exist, later sign-ins never restart or extend the trial.
    if (!found.trialStartedAt || !found.trialEndsAt) {
      found.trialStartedAt = stamp;
      found.trialEndsAt = new Date(Date.now() + WAS_TRIAL_DAYS * 86400000).toISOString();
      changed = true;
    }
    if (changed) {
      found.updatedAt = stamp;
      writeRecord_("Accounts", WAS_ACCOUNT_HEADERS, found._row, found);
    }
    return found;
  }
  var record = {
    uid: user.uid,
    accountId: randomId_(),
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
    createdAt: stamp,
    updatedAt: stamp,
    trialStartedAt: stamp,
    trialEndsAt: new Date(Date.now() + WAS_TRIAL_DAYS * 86400000).toISOString()
  };
  record._row = appendRecord_("Accounts", WAS_ACCOUNT_HEADERS, record);
  return record;
}

/* ---------- Private actions ---------- */

function privateAction_(action, user, account, data) {
  switch (action) {
    case "ping": return { ok: true, service: "web-suite", accountId: account.accountId };
    case "overview": return overview_(user);
    case "billingStatus": return billingStatus_(user, account);
    case "getPaymentLink": return getPaymentLink_(user, account, String(data.serviceId || ""), String(data.domain || ""));
    case "restorePayments": return withLock_(function () { return restorePayments_(user, account); });
    case "confirmStripePayment": return withLock_(function () { return confirmStripePayment_(user, account, String(data.sessionId || "")); });
    case "listSites": return { sites: listSites_(user.uid) };
    // Ordinary-user domains are separate from publisher Sites and never require DNS ownership.
    case "listUserDomains": return { domains: listUserDomains_(user.uid) };
    case "addUserDomain": return withLock_(function () { return addUserDomain_(user, account, data); });
    case "removeUserDomain": return withLock_(function () { removeUserDomain_(user, String(data.domain || "")); return { removed: true }; });
    case "saveUserDomainServices": return withLock_(function () { return saveUserDomainServices_(user, account, String(data.domain || ""), data.services || []); });
    case "addSite": return withLock_(function () { return addSite_(user, account, data); });
    case "verifySite": return withLock_(function () { return verifySite_(user, String(data.domain || "")); });
    case "removeSite": withLock_(function () { removeSite_(user, String(data.domain || "")); }); return { removed: true };
    case "startTransfer": return withLock_(function () { return startTransfer_(user, String(data.domain || "")); });
    case "claimTransfer": return withLock_(function () { return claimTransfer_(user, account, String(data.domain || ""), String(data.transferCode || "")); });
    case "saveServices": return withLock_(function () { return saveServices_(user, account, String(data.domain || ""), data.services || []); });
    case "getInstall": return getInstall_(user, String(data.domain || ""));
    case "account": return { accountId: account.accountId, email: user.email, displayName: user.displayName, createdAt: account.createdAt };
    case "contact": return contact_(user, data);
    default: fail_("unknown_action", "Unknown Web-Annoyance Suite operation: " + action);
  }
}

function overview_(user) {
  var sites = listSites_(user.uid);
  var verified = sites.filter(function (s) { return s.status === "verified"; }).length;
  var services = sites.reduce(function (total, s) { return total + (s.services || []).length; }, 0);
  var activity = records_("Activity", WAS_ACTIVITY_HEADERS).filter(function (r) { return r.uid === user.uid; })
    .sort(function (a, b) { return String(b.time).localeCompare(String(a.time)); }).slice(0, 8)
    .map(function (r) { return { time: r.time, action: r.action, domain: r.domain, detail: r.detail }; });
  var personalDomains = listUserDomains_(user.uid);
  var personalServices = personalDomains.reduce(function (total, d) { return total + d.services.length; }, 0);
  return { sites: sites.length, verified: verified, services: services, personalDomains: personalDomains.length, personalServices: personalServices, activity: activity };
}

function listSites_(uid) {
  return records_("Sites", WAS_SITE_HEADERS).filter(function (r) { return r.ownerUid === uid; })
    .map(siteForClient_).sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); });
}


/* ---------- Personal domains (ordinary users; no publisher verification) ---------- */

function listUserDomains_(uid) {
  return records_("UserDomains", WAS_USER_DOMAIN_HEADERS)
    .filter(function (r) { return r.uid === uid; })
    .map(function (r) {
      var services = [];
      try { services = JSON.parse(r.servicesJson || "[]"); } catch (e) {}
      return {
        userDomainId: r.userDomainId,
        domain: r.domain,
        services: Array.isArray(services) ? services.filter(function (id) { return WAS_USER_SERVICE_IDS.indexOf(id) >= 0; }) : [],
        createdAt: r.createdAt,
        updatedAt: r.updatedAt
      };
    })
    .sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); });
}

function ownedUserDomain_(uid, domain) {
  var row = records_("UserDomains", WAS_USER_DOMAIN_HEADERS).find(function (r) {
    return r.uid === uid && r.domain === domain;
  });
  if (!row) fail_("user_domain_not_found", "That domain is not in your personal domain list.");
  return row;
}

function addUserDomain_(user, account, data) {
  var domain = normalizeDomain_(data.domain);
  var rows = records_("UserDomains", WAS_USER_DOMAIN_HEADERS).filter(function (r) { return r.uid === user.uid; });
  var existing = rows.find(function (r) { return r.domain === domain; });
  if (existing) return { added: false, alreadyAdded: true, domain: domain, userDomainId: existing.userDomainId };
  if (rows.length >= 100) fail_("user_domain_limit", "You can add up to 100 personal domains to one account.");
  var stamp = now_();
  var record = {
    userDomainId: randomId_(),
    uid: user.uid,
    accountId: account.accountId,
    domain: domain,
    servicesJson: "[]",
    createdAt: stamp,
    updatedAt: stamp
  };
  appendRecord_("UserDomains", WAS_USER_DOMAIN_HEADERS, record);
  logActivity_(user.uid, "user:" + record.userDomainId, domain, "Personal domain added", "Added to the personal domain list. No DNS ownership check was performed.");
  return { added: true, domain: domain, userDomainId: record.userDomainId, services: [] };
}

function removeUserDomain_(user, rawDomain) {
  var domain = normalizeDomain_(rawDomain);
  var row = ownedUserDomain_(user.uid, domain);
  sheet_("UserDomains", WAS_USER_DOMAIN_HEADERS).deleteRow(row._row);
  logActivity_(user.uid, "user:" + row.userDomainId, domain, "Personal domain removed", "Removed from this account's personal domain list.");
  return true;
}

function saveUserDomainServices_(user, account, rawDomain, services) {
  var domain = normalizeDomain_(rawDomain);
  var row = ownedUserDomain_(user.uid, domain);
  if (!Array.isArray(services)) fail_("bad_services", "Services must be a list.");
  var clean = Array.from(new Set(services.map(String))).filter(function (id) {
    return WAS_USER_SERVICE_IDS.indexOf(id) >= 0;
  });
  var current = [];
  try { current = JSON.parse(row.servicesJson || "[]"); } catch (e) {}
  var billing = billingStatus_(user, account);
  if (!billing.trialActive) {
    var paid = billing.paidServices || [];
    var unpaid = clean.filter(function (id) { return paid.indexOf(id) < 0 && current.indexOf(id) < 0; });
    if (unpaid.length) fail_("payment_required", "Your free trial has ended. Pay for " + serviceName_(unpaid[0]) + " before enabling it.");
  }
  row.servicesJson = JSON.stringify(clean);
  row.updatedAt = now_();
  writeRecord_("UserDomains", WAS_USER_DOMAIN_HEADERS, row._row, row);
  logActivity_(user.uid, "user:" + row.userDomainId, domain, "Personal services updated", clean.length + " service(s) selected.");
  return { saved: true, domain: domain, services: clean };
}

function siteForClient_(r) {
  var services = [];
  try { services = JSON.parse(r.servicesJson || "[]"); } catch (e) {}
  return {
    domainId: r.domainId,
    domain: r.domain,
    status: r.status,
    services: Array.isArray(services) ? services : [],
    createdAt: r.createdAt,
    verifiedAt: r.verifiedAt
  };
}

function addSite_(user, account, data) {
  var domain = normalizeDomain_(data.domain);
  var sites = records_("Sites", WAS_SITE_HEADERS);
  var existing = sites.find(function (r) { return r.domain === domain; });
  if (existing) {
    if (existing.ownerUid !== user.uid) fail_("domain_owned", "This domain is already registered to another account. Its current owner must start a transfer first.");
    logActivity_(user.uid, existing.domainId, domain, "Opened website", "Existing website record retrieved.");
    return {
      domain: domain,
      domainId: existing.domainId,
      status: existing.status,
      verified: existing.status === "verified",
      alreadyRegistered: true,
      recordName: existing.status === "pending" ? "_was-verify." + domain : "",
      recordValue: existing.status === "pending" ? "was-verification=" + existing.verifyToken : ""
    };
  }
  var stamp = now_();
  var token = randomId_();
  var record = {
    domainId: randomId_(),
    domain: domain,
    ownerUid: user.uid,
    ownerAccountId: account.accountId,
    status: "pending",
    verifyToken: token,
    verifiedAt: "",
    servicesJson: "[]",
    createdAt: stamp,
    updatedAt: stamp,
    transferToken: "",
    transferExpiresAt: "",
    transferStartedBy: ""
  };
  appendRecord_("Sites", WAS_SITE_HEADERS, record);
  logActivity_(user.uid, record.domainId, domain, "Website added", "Waiting for DNS TXT verification.");
  return {
    domain: domain,
    domainId: record.domainId,
    status: "pending",
    verified: false,
    recordName: "_was-verify." + domain,
    recordValue: "was-verification=" + token
  };
}

function verifySite_(user, rawDomain) {
  var domain = normalizeDomain_(rawDomain);
  var site = ownedSite_(user.uid, domain);
  if (site.status === "verified") return { verified: true, domain: domain, domainId: site.domainId };
  if (!site.verifyToken) fail_("verify_state", "No active verification challenge exists. Re-add the website or contact support.");
  var recordName = "_was-verify." + domain;
  var expected = "was-verification=" + site.verifyToken;
  if (!dnsTxtContains_(recordName, expected)) {
    return { verified: false, message: "The required TXT record was not found. Add the exact host and value shown, wait for DNS to update, then try again." };
  }
  site.status = "verified";
  site.verifiedAt = now_();
  site.verifyToken = "";
  site.updatedAt = now_();
  writeRecord_("Sites", WAS_SITE_HEADERS, site._row, site);
  logActivity_(user.uid, site.domainId, domain, "Domain verified", "DNS TXT ownership check passed.");
  return { verified: true, domain: domain, domainId: site.domainId };
}

function removeSite_(user, rawDomain) {
  var domain = normalizeDomain_(rawDomain);
  var site = ownedSite_(user.uid, domain);
  var siteSheet = sheet_("Sites", WAS_SITE_HEADERS);
  siteSheet.deleteRow(site._row);
  deleteActivityForSite_(site.domainId);
  logActivity_(user.uid, "", domain, "Website removed", "Website record and domain-specific activity were deleted.");
}

function startTransfer_(user, rawDomain) {
  var domain = normalizeDomain_(rawDomain);
  var site = ownedSite_(user.uid, domain);
  if (site.status !== "verified") fail_("transfer_unverified", "Verify this website before transferring it.");
  var expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  var token = randomId_();
  site.transferToken = token;
  site.transferExpiresAt = expires;
  site.transferStartedBy = user.uid;
  site.updatedAt = now_();
  writeRecord_("Sites", WAS_SITE_HEADERS, site._row, site);
  logActivity_(user.uid, site.domainId, domain, "Transfer initiated", "Waiting for the new account to prove DNS control and claim the website.");
  return {
    domain: domain,
    domainId: site.domainId,
    transferCode: token,
    recordName: "_was-transfer." + domain,
    recordValue: "was-transfer=" + token,
    expiresAt: expires
  };
}

function claimTransfer_(user, account, rawDomain, transferCode) {
  var domain = normalizeDomain_(rawDomain);
  if (!transferCode || transferCode.length > 200) fail_("transfer_code", "Enter the transfer code supplied by the current owner.");
  var site = records_("Sites", WAS_SITE_HEADERS).find(function (r) { return r.domain === domain; });
  if (!site || site.status !== "verified") fail_("transfer_missing", "No verified website transfer is available for this domain.");
  if (site.ownerUid === user.uid) fail_("transfer_same_owner", "This website is already on your account.");
  if (!site.transferToken || site.transferToken !== transferCode) fail_("transfer_code", "The transfer code is invalid or has expired.");
  if (!site.transferExpiresAt || new Date(site.transferExpiresAt).getTime() < Date.now()) fail_("transfer_expired", "The transfer has expired. Ask the current owner to start a new transfer.");
  var recordName = "_was-transfer." + domain;
  var expected = "was-transfer=" + transferCode;
  if (!dnsTxtContains_(recordName, expected)) fail_("transfer_dns", "The transfer TXT record was not found. Add the exact DNS record supplied by the current owner.");

  var oldUid = site.ownerUid;
  site.ownerUid = user.uid;
  site.ownerAccountId = account.accountId;
  site.servicesJson = "[]"; // Old owner's selected tools/configuration are erased.
  site.transferToken = "";
  site.transferExpiresAt = "";
  site.transferStartedBy = "";
  site.updatedAt = now_();
  site.verifiedAt = now_();
  writeRecord_("Sites", WAS_SITE_HEADERS, site._row, site);
  deleteActivityForSite_(site.domainId); // Erase prior owner's domain activity.
  logActivity_(user.uid, site.domainId, domain, "Domain transferred", "Domain identifier preserved; previous owner's domain configuration cleared.");
  // The old account keeps its payments and its other websites; only this website's services stop for it.
  if (oldUid) logActivity_(oldUid, "", domain, "Website transferred away", "Services on this website stopped for this account. Your other websites and payments are unchanged.");
  return { transferred: true, domain: domain, domainId: site.domainId, previousOwnerRemoved: !!oldUid };
}

function saveServices_(user, account, rawDomain, services) {
  var domain = normalizeDomain_(rawDomain);
  var site = ownedSite_(user.uid, domain);
  if (site.status !== "verified") fail_("site_unverified", "Verify this website before selecting services.");
  if (!Array.isArray(services)) fail_("bad_services", "Services must be a list.");
  var allowed = WAS_SERVICE_IDS;
  var clean = Array.from(new Set(services.map(String))).filter(function (id) { return allowed.indexOf(id) >= 0; });
  var billing = billingStatus_(user, account);
  var current = [];
  try { current = JSON.parse(site.servicesJson || "[]"); } catch (e) {}
  if (!billing.trialActive) {
    var paid = billing.paidServices || [];
    // Only newly added services need payment; removing or pausing is always allowed.
    var unpaid = clean.filter(function (id) { return paid.indexOf(id) < 0 && current.indexOf(id) < 0; });
    if (unpaid.length) fail_("payment_required", "Your free trial has ended. Pay for " + serviceName_(unpaid[0]) + " before enabling it.");
  }
  site.servicesJson = JSON.stringify(clean);
  site.updatedAt = now_();
  writeRecord_("Sites", WAS_SITE_HEADERS, site._row, site);
  logActivity_(user.uid, site.domainId, domain, "Services updated", clean.length + " service(s) selected.");
  return { saved: true, domain: domain, services: clean };
}


/* ---------- 11-day trial and Stripe Payment Links ---------- */

function stripeLinkUrl_(serviceId) {
  var url = String(PropertiesService.getScriptProperties().getProperty("WAS_STRIPE_LINK_" + String(serviceId).toUpperCase()) || "").trim();
  return url || WAS_DEFAULT_STRIPE_LINKS[serviceId] || "";
}

/** Which services this account has paid for. An active All Services entitlement covers all five. */
function paidServiceIds_(uid) {
  var rows = records_("Entitlements", WAS_ENTITLEMENT_HEADERS).filter(function (r) { return r.uid === uid && r.status === "active"; });
  var all = rows.some(function (r) { return r.serviceId === WAS_BUNDLE_ID; });
  if (all) return { allActive: true, services: WAS_SERVICE_IDS.slice() };
  return { allActive: false, services: WAS_SERVICE_IDS.filter(function (id) { return rows.some(function (r) { return r.serviceId === id; }); }) };
}

function billingStatus_(user, account) {
  account = account || getAccount_(user);
  var ends = account.trialEndsAt ? new Date(account.trialEndsAt).getTime() : 0;
  var active = ends > Date.now();
  records_("Entitlements", WAS_ENTITLEMENT_HEADERS).filter(function (r) { return r.uid === user.uid && r.status === "active" && r.subscriptionId; })
    .forEach(function (row) {
      try {
        syncSubscriptionEntitlement_(row);
        if (row.status === "active") syncStripeInvoices_(row, user, account);
      } catch (e) {
        // A temporary Stripe problem must never remove access the customer has paid for.
        console.warn("Stripe sync skipped: " + String(e && e.message || e));
      }
    });
  var paid = paidServiceIds_(user.uid);
  return {
    trialStartedAt: account.trialStartedAt,
    trialEndsAt: account.trialEndsAt,
    trialActive: active,
    daysRemaining: active ? Math.max(0, Math.ceil((ends - Date.now()) / 86400000)) : 0,
    paidServices: paid.services,
    allActive: paid.allActive
  };
}

function getPaymentLink_(user, account, serviceId, rawDomain) {
  if (WAS_SERVICE_IDS.indexOf(serviceId) < 0 && serviceId !== WAS_BUNDLE_ID) fail_("service", "Choose a valid Web-Annoyance Suite service.");
  var paid = paidServiceIds_(user.uid);
  if (paid.allActive) fail_("already_paid", "All Services is already active on your account.");
  if (serviceId !== WAS_BUNDLE_ID && paid.services.indexOf(serviceId) >= 0) fail_("already_paid", serviceName_(serviceId) + " is already paid and active. Switch it on from the Services page.");
  if (serviceId === "plugins") return createPluginCheckout_(user, account, rawDomain);
  var url = stripeLinkUrl_(serviceId);
  if (!/^https:\/\/buy\.stripe\.com\//i.test(url)) fail_("payment_link_missing", "The Stripe Payment Link for " + serviceName_(serviceId) + " has not been added yet.");
  // Stripe only accepts letters, digits, dash and underscore in client_reference_id.
  var ref = account.accountId + "_" + serviceId;
  if (rawDomain) {
    var site = ownedSite_(user.uid, normalizeDomain_(rawDomain));
    if (site.status === "verified") ref += "_" + site.domainId;
  }
  var link = url.replace(/\?.*$/, "") + "?client_reference_id=" + encodeURIComponent(ref);
  if (user.email) link += "&prefilled_email=" + encodeURIComponent(user.email);
  return { url: link, serviceId: serviceId, serviceName: serviceName_(serviceId) };
}

function createPluginCheckout_(user, account, rawDomain) {
  var appUrl = String(PropertiesService.getScriptProperties().getProperty("WAS_PUBLIC_APP_URL") || "https://envizion.work/BAST/web-suite/index.html").trim();
  if (!/^https:\/\/[a-z0-9.-]+(?::\d+)?\/[^\s]*$/i.test(appUrl)) {
    fail_("app_url", "WAS_PUBLIC_APP_URL must be a valid HTTPS URL to the Web Suite portal.");
  }
  var clientReference = account.accountId + "_plugins";
  if (rawDomain) {
    var site = ownedSite_(user.uid, normalizeDomain_(rawDomain));
    if (site.status !== "verified") fail_("site_unverified", "Verify this website before purchasing or enabling Plugins.");
    clientReference += "_" + site.domainId;
  }
  var form = {
    mode: "subscription",
    client_reference_id: clientReference,
    success_url: appUrl + "?was_payment=success&session_id={CHECKOUT_SESSION_ID}#dash-tools",
    cancel_url: appUrl + "#dash-tools",
    "line_items[0][price_data][currency]": "aud",
    "line_items[0][price_data][unit_amount]": "50",
    "line_items[0][price_data][recurring][interval]": "month",
    "line_items[0][price_data][product_data][name]": "Web Suite Plugins",
    "line_items[0][price_data][product_data][description]": "Monthly access to JavaScript plugins for verified publisher websites.",
    "subscription_data[metadata][service_id]": "plugins",
    "subscription_data[metadata][account_id]": String(account.accountId),
    "metadata[service_id]": "plugins",
    "metadata[account_id]": String(account.accountId)
  };
  if (user.email) form.customer_email = user.email;
  var session = stripeApiPost_("checkout/sessions", form);
  if (!session || !session.url || !session.id) fail_("stripe_checkout", "Stripe did not return a Checkout URL for Plugins.");
  return { url: session.url, sessionId: session.id, serviceId: "plugins", serviceName: serviceName_("plugins"), amount: 50, currency: "aud" };
}

function confirmStripePayment_(user, account, sessionId) {
  if (!/^cs_(?:test|live)_[A-Za-z0-9]+$/.test(sessionId)) fail_("stripe_session", "The Stripe checkout session identifier is invalid.");
  var session = stripeApiGet_("checkout/sessions/" + encodeURIComponent(sessionId));
  return recordCheckoutSession_(user, account, session, true);
}

/**
 * Verifies a Stripe Checkout Session against this account and records the payment and entitlement.
 * Payment is trusted only from Stripe's own API response, never from the browser.
 */
function recordCheckoutSession_(user, account, session, applyToSite) {
  var sessionId = String(session.id || "");
  var parts = String(session.client_reference_id || "").split(/[_|]/);
  var serviceId = parts[1];
  if ((parts.length !== 2 && parts.length !== 3) || parts[0] !== account.accountId || (WAS_SERVICE_IDS.indexOf(serviceId) < 0 && serviceId !== WAS_BUNDLE_ID)) {
    fail_("stripe_account_mismatch", "This payment does not match the signed-in Google account and service.");
  }
  if (session.status !== "complete" || ["paid", "no_payment_required"].indexOf(session.payment_status) < 0) {
    fail_("stripe_unpaid", "Stripe has not confirmed a completed payment for this checkout.");
  }
  var paymentLinkId = typeof session.payment_link === "string" ? session.payment_link : (session.payment_link && session.payment_link.id) || "";
  if (serviceId === "plugins") {
    if (session.mode !== "subscription" || Number(session.amount_total) !== 50 || String(session.currency || "").toLowerCase() !== "aud") {
      fail_("plugin_price_mismatch", "The Plugins subscription must be exactly AUD $0.50 per month.");
    }
  } else {
    var expectedLinkId = stripePaymentLinkId_(serviceId);
    if (!paymentLinkId || paymentLinkId !== expectedLinkId) fail_("stripe_link_mismatch", "The Stripe payment was not made through the link assigned to this service.");
  }

  var subscriptionId = typeof session.subscription === "string" ? session.subscription : (session.subscription && session.subscription.id) || "";
  if (!subscriptionId) fail_("stripe_subscription_required", "This service uses monthly access. Its Stripe Payment Link must be configured as a recurring monthly subscription.");
  var sub = stripeApiGet_("subscriptions/" + encodeURIComponent(subscriptionId));
  var subscriptionStatus = String(sub.status || "unknown");
  if (["active", "trialing"].indexOf(subscriptionStatus) < 0) fail_("stripe_subscription", "The Stripe subscription is not active.");
  if (serviceId === "plugins") {
    var pluginItems = sub.items && sub.items.data || [];
    var pluginPriceIsCorrect = pluginItems.some(function (item) {
      var price = item.price || {};
      return Number(price.unit_amount) === 50 &&
        String(price.currency || "").toLowerCase() === "aud" &&
        price.recurring && price.recurring.interval === "month";
    });
    var pluginMetadata = sub.metadata || {};
    if (!pluginPriceIsCorrect || String(pluginMetadata.service_id || "") !== "plugins" ||
        String(pluginMetadata.account_id || "") !== String(account.accountId)) {
      fail_("plugin_subscription_mismatch", "Stripe did not confirm the expected Plugins subscription for this account.");
    }
  }
  var invoiceId = typeof session.invoice === "string" ? session.invoice : (session.invoice && session.invoice.id) || (typeof sub.latest_invoice === "string" ? sub.latest_invoice : (sub.latest_invoice && sub.latest_invoice.id) || "");

  var existing = records_("Payments", WAS_PAYMENT_HEADERS).find(function (r) { return r.checkoutSessionId === sessionId; });
  var payment = {
    createdAt: existing ? existing.createdAt : now_(),
    paidAt: existing ? existing.paidAt : now_(),
    uid: user.uid,
    accountId: account.accountId,
    email: user.email,
    serviceId: serviceId,
    serviceName: serviceName_(serviceId),
    invoiceId: invoiceId,
    checkoutSessionId: sessionId,
    paymentIntentId: typeof session.payment_intent === "string" ? session.payment_intent : (session.payment_intent && session.payment_intent.id) || "",
    subscriptionId: subscriptionId,
    paymentLinkId: paymentLinkId,
    amountPaid: String(session.amount_total == null ? "" : session.amount_total),
    currency: String(session.currency || "").toUpperCase(),
    paymentStatus: String(session.payment_status || "paid"),
    subscriptionStatus: subscriptionStatus
  };
  if (existing) writeRecord_("Payments", WAS_PAYMENT_HEADERS, existing._row, payment);
  else appendRecord_("Payments", WAS_PAYMENT_HEADERS, payment);

  var entitlement = records_("Entitlements", WAS_ENTITLEMENT_HEADERS).find(function (r) { return r.uid === user.uid && r.serviceId === serviceId; });
  var entitlementRecord = {
    uid: user.uid,
    accountId: account.accountId,
    serviceId: serviceId,
    status: "active",
    subscriptionId: subscriptionId,
    checkoutSessionId: sessionId,
    paymentLinkId: paymentLinkId,
    activatedAt: entitlement && entitlement.status === "active" ? entitlement.activatedAt : now_(),
    updatedAt: now_()
  };
  if (entitlement) writeRecord_("Entitlements", WAS_ENTITLEMENT_HEADERS, entitlement._row, entitlementRecord);
  else appendRecord_("Entitlements", WAS_ENTITLEMENT_HEADERS, entitlementRecord);

  if (applyToSite && parts.length === 3) {
    var targetSite = records_("Sites", WAS_SITE_HEADERS).find(function (r) { return r.domainId === parts[2] && r.ownerUid === user.uid && r.status === "verified"; });
    if (targetSite) {
      var selected = [];
      try { selected = JSON.parse(targetSite.servicesJson || "[]"); } catch (e) {}
      (serviceId === WAS_BUNDLE_ID ? WAS_SERVICE_IDS : [serviceId]).forEach(function (id) { if (selected.indexOf(id) < 0) selected.push(id); });
      targetSite.servicesJson = JSON.stringify(selected);
      targetSite.updatedAt = now_();
      writeRecord_("Sites", WAS_SITE_HEADERS, targetSite._row, targetSite);
    }
  }
  if (!existing) logActivity_(user.uid, "", "", "Payment verified", serviceName_(serviceId) + " payment confirmed by Stripe.");
  return { confirmed: true, serviceId: serviceId, serviceName: serviceName_(serviceId), paymentStatus: payment.paymentStatus, subscriptionStatus: subscriptionStatus };
}

/**
 * Safety net for a customer who paid but closed the tab before returning to the portal:
 * finds this account's completed Checkout Sessions on each Payment Link and records them.
 */
function restorePayments_(user, account) {
  var restored = 0;
  WAS_SERVICE_IDS.concat([WAS_BUNDLE_ID]).forEach(function (id) {
    var linkId;
    try { linkId = stripePaymentLinkId_(id); } catch (e) { if (e.wasCode === "stripe_not_configured") throw e; return; }
    var after = "";
    for (var page = 0; page < 3; page++) {
      var data = stripeApiGet_("checkout/sessions?limit=100&payment_link=" + encodeURIComponent(linkId) + (after ? "&starting_after=" + encodeURIComponent(after) : ""));
      var list = data.data || [];
      list.forEach(function (session) {
        if (session.status !== "complete") return;
        if (String(session.client_reference_id || "").split(/[_|]/)[0] !== account.accountId) return;
        try { recordCheckoutSession_(user, account, session, false); restored++; }
        catch (e) { if (!e.wasCode) throw e; }
      });
      if (!data.has_more || !list.length) break;
      after = list[list.length - 1].id;
    }
  });
  // Plugins use a $0.50/month Checkout Session created by the existing Stripe API key,
  // rather than a separate Payment Link. Restore a recent completed session for this account.
  var pluginAfter = "";
  for (var pluginPage = 0; pluginPage < 3; pluginPage++) {
    var pluginSessions = stripeApiGet_("checkout/sessions?limit=100" + (pluginAfter ? "&starting_after=" + encodeURIComponent(pluginAfter) : ""));
    var sessions = pluginSessions.data || [];
    sessions.forEach(function (session) {
      var reference = String(session.client_reference_id || "");
      if (session.status !== "complete" || reference.indexOf(account.accountId + "_plugins") !== 0) return;
      try { recordCheckoutSession_(user, account, session, false); restored++; }
      catch (pluginRestoreError) { if (!pluginRestoreError.wasCode) throw pluginRestoreError; }
    });
    if (!pluginSessions.has_more || !sessions.length) break;
    pluginAfter = sessions[sessions.length - 1].id;
  }
  return { restored: restored };
}

function stripePaymentLinkId_(serviceId) {
  var cache = CacheService.getScriptCache();
  var cacheKey = "was:stripe-link:" + serviceId;
  var cached = cache.get(cacheKey);
  if (cached) return cached;
  var expectedUrl = stripeLinkUrl_(serviceId).replace(/\?.*$/, "").replace(/\/$/, "");
  if (!expectedUrl) fail_("payment_link_missing", "The Stripe link for " + serviceName_(serviceId) + " is not configured.");
  var startingAfter = "";
  for (var page = 0; page < 5; page++) {
    var data = stripeApiGet_("payment_links?limit=100" + (startingAfter ? "&starting_after=" + encodeURIComponent(startingAfter) : ""));
    var links = data.data || [];
    var match = links.find(function (link) { return String(link.url || "").replace(/\/$/, "") === expectedUrl; });
    if (match) { cache.put(cacheKey, match.id, 300); return match.id; }
    if (!data.has_more || !links.length) break;
    startingAfter = links[links.length - 1].id;
  }
  fail_("stripe_link_unmatched", "The saved Stripe Payment Link for " + serviceName_(serviceId) + " could not be matched to a Payment Link in this Stripe account (check test/live mode of the secret key).");
}

function stripeApiPost_(path, formData) {
  var key = String(PropertiesService.getScriptProperties().getProperty("WAS_STRIPE_SECRET_KEY") || "").trim();
  if (!/^sk_(?:test|live)_/.test(key)) fail_("stripe_not_configured", "Add WAS_STRIPE_SECRET_KEY to the Apps Script Script Properties before accepting payments.");
  var response = UrlFetchApp.fetch("https://api.stripe.com/v1/" + path, {
    method: "post",
    contentType: "application/x-www-form-urlencoded",
    payload: formData || {},
    headers: { Authorization: "Bearer " + key, Accept: "application/json" },
    muteHttpExceptions: true
  });
  var body = {};
  try { body = JSON.parse(response.getContentText()); } catch (e) {}
  if (response.getResponseCode() < 200 || response.getResponseCode() >= 300) {
    var message = body && body.error && body.error.message ? body.error.message : "Stripe could not create the Checkout Session.";
    fail_("stripe_api", message);
  }
  return body;
}

function stripeApiGet_(path) {
  var key = String(PropertiesService.getScriptProperties().getProperty("WAS_STRIPE_SECRET_KEY") || "").trim();
  if (!/^sk_(?:test|live)_/.test(key)) fail_("stripe_not_configured", "Add WAS_STRIPE_SECRET_KEY to the Apps Script Script Properties before accepting payments.");
  var response = UrlFetchApp.fetch("https://api.stripe.com/v1/" + path, {
    method: "get",
    headers: { Authorization: "Bearer " + key, Accept: "application/json" },
    muteHttpExceptions: true
  });
  var body = {};
  try { body = JSON.parse(response.getContentText()); } catch (e) {}
  if (response.getResponseCode() < 200 || response.getResponseCode() >= 300) {
    var message = body && body.error && body.error.message ? body.error.message : "Stripe could not verify the payment.";
    fail_("stripe_api", message);
  }
  return body;
}

function syncStripeInvoices_(entitlement, user, account) {
  var cache = CacheService.getScriptCache();
  var cacheKey = "was:invoice-sync:" + entitlement.subscriptionId;
  if (cache.get(cacheKey)) return;
  var existing = records_("Payments", WAS_PAYMENT_HEADERS);
  var startingAfter = "";
  for (var page = 0; page < 5; page++) {
    var path = "invoices?subscription=" + encodeURIComponent(entitlement.subscriptionId) + "&limit=100" + (startingAfter ? "&starting_after=" + encodeURIComponent(startingAfter) : "");
    var response = stripeApiGet_(path);
    var invoices = response.data || [];
    invoices.forEach(function (invoice) {
      if (!invoice.paid || invoice.status !== "paid") return;
      if (existing.some(function (r) { return r.invoiceId === invoice.id; })) return;
      appendRecord_("Payments", WAS_PAYMENT_HEADERS, {
        createdAt: new Date(Number(invoice.created || 0) * 1000).toISOString(),
        paidAt: new Date(Number(invoice.status_transitions && invoice.status_transitions.paid_at || invoice.created || 0) * 1000).toISOString(),
        uid: user.uid,
        accountId: account.accountId,
        email: user.email,
        serviceId: entitlement.serviceId,
        serviceName: serviceName_(entitlement.serviceId),
        invoiceId: invoice.id,
        checkoutSessionId: "",
        paymentIntentId: typeof invoice.payment_intent === "string" ? invoice.payment_intent : (invoice.payment_intent && invoice.payment_intent.id) || "",
        subscriptionId: entitlement.subscriptionId,
        paymentLinkId: entitlement.paymentLinkId || "",
        amountPaid: String(invoice.amount_paid == null ? "" : invoice.amount_paid),
        currency: String(invoice.currency || "").toUpperCase(),
        paymentStatus: "paid",
        subscriptionStatus: "active"
      });
      existing.push({ invoiceId: invoice.id });
    });
    if (!response.has_more || !invoices.length) break;
    startingAfter = invoices[invoices.length - 1].id;
  }
  cache.put(cacheKey, "1", 300);
}

function syncSubscriptionEntitlement_(row) {
  var cache = CacheService.getScriptCache();
  var key = "was:sub-status:" + row.subscriptionId;
  var cached = cache.get(key);
  var status = cached || "";
  if (!status) {
    var sub = stripeApiGet_("subscriptions/" + encodeURIComponent(row.subscriptionId));
    status = String(sub.status || "unknown");
    cache.put(key, status, 180);
  }
  if (["active", "trialing"].indexOf(status) < 0 && row.status === "active") {
    row.status = "inactive";
    row.updatedAt = now_();
    writeRecord_("Entitlements", WAS_ENTITLEMENT_HEADERS, row._row, row);
    logActivity_(row.uid, "", "", "Service access paused", serviceName_(row.serviceId) + " subscription is " + status + ".");
  }
  return status;
}

function serviceName_(id) {
  var names = { all: "All Services", governor: "Resource Governor", firewall: "Behavior Firewall", attestation: "Human Attestation", resilience: "Link Resilience", auditor: "Price Auditor", plugins: "Plugins" };
  return names[id] || String(id);
}

function getInstall_(user, rawDomain) {
  var domain = normalizeDomain_(rawDomain);
  var site = ownedSite_(user.uid, domain);
  if (site.status !== "verified") fail_("site_unverified", "Verify this website before requesting its code.");
  var services = [];
  try { services = JSON.parse(site.servicesJson || "[]"); } catch (e) {}
  var identity = { id: site.domainId, domain: domain };
  var encoded = JSON.stringify(identity, null, 2);
  // The identifier is intentionally public. Do not put passwords, REDEEM_KEY,
  // ACCESS_KEY, Firebase tokens, or other private credentials in this snippet.
  var code = "<!-- Web-Annoyance Suite domain identity. Keep this same ID on this domain. -->\n" +
    "<script>\nwindow.WebAnnoyanceSuiteSite = Object.freeze(" + encoded + ");\n<" + "/script>";
  var integrations = [
    { id: "governor", name: "Resource Governor", method: "Use the deployed Resource Governor Worker proxy/bookmarklet. The Worker must validate this site's ID against the actual target hostname before serving protection." },
    { id: "firewall", name: "Behavior Firewall", method: "Use the deployed Behavior Firewall Worker proxy/bookmarklet. The Worker must validate this site's ID against the actual target hostname before serving protection." },
    { id: "attestation", name: "Human Attestation", method: "Load the Human Attestation client library and configure its issuer URL. The protected site's backend must redeem tokens with its private REDEEM_KEY." },
    { id: "resilience", name: "Link Resilience", method: "Use the deployed archive/resolver API. Public resolver access is controlled by the Link Resilience Worker configuration." },
    { id: "auditor", name: "Price Auditor", method: "Add product URLs to the Price Auditor Watchlist in its Google Sheet. Scheduled Apps Script checks run independently of the website embed." },
    { id: "plugins", name: "Plugins", method: "JavaScript extensions. The generated shared loader validates this verified website and its Plugins entitlement, then loads the plugin scripts listed in the suite catalogue. It uses the existing account, DNS and Stripe infrastructure." }
  ].filter(function (x) { return services.indexOf(x.id) >= 0; });
  logActivity_(user.uid, site.domainId, domain, "Installation code viewed", "Stable domain identity snippet retrieved.");
  return { domain: domain, domainId: site.domainId, services: services, code: code, integration: integrations };
}

function contact_(user, data) {
  var topic = String(data.topic || "General question").slice(0, 120);
  var message = String(data.message || "").trim();
  if (!message || message.length > 5000) fail_("message", "Enter a message under 5,000 characters.");
  appendRecord_("Messages", WAS_MESSAGE_HEADERS, { time: now_(), uid: user.uid, email: user.email, topic: topic, message: message });
  return { sent: true };
}

/* ---------- Public site-ID check for tool Workers ---------- */

function validateInstallation_(body) {
  var siteId = String(body.siteId || "").trim();
  var domain;
  try { domain = normalizeDomain_(body.domain || ""); } catch (e) { return { allowed: false }; }
  var service = String(body.service || "").trim();
  if (!/^[a-f0-9]{64}$/.test(siteId) || WAS_SERVICE_IDS.indexOf(service) < 0) return { allowed: false };
  var cache = CacheService.getScriptCache();
  var key = "was:valid:" + sha256_(siteId + "|" + domain + "|" + service);
  var cached = cache.get(key);
  if (cached !== null) return { allowed: cached === "1" };
  rateLimit_("v:" + siteId, 600, 60);
  var site = records_("Sites", WAS_SITE_HEADERS).find(function (r) { return r.domainId === siteId; });
  var services = [];
  try { services = JSON.parse((site && site.servicesJson) || "[]"); } catch (e) {}
  var account = site ? records_("Accounts", WAS_ACCOUNT_HEADERS).find(function (r) { return r.uid === site.ownerUid; }) : null;
  var trialActive = !!account && account.trialEndsAt && new Date(account.trialEndsAt).getTime() > Date.now();
  var paidRow = records_("Entitlements", WAS_ENTITLEMENT_HEADERS).find(function (r) { return !!site && r.uid === site.ownerUid && (r.serviceId === service || r.serviceId === WAS_BUNDLE_ID) && r.status === "active"; });
  var paid = !!paidRow;
  if (paidRow && paidRow.subscriptionId) paid = ["active", "trialing"].indexOf(syncSubscriptionEntitlement_(paidRow)) >= 0;
  var allowed = !!site && site.status === "verified" && site.domain === domain && Array.isArray(services) && services.indexOf(service) >= 0 && (trialActive || paid);
  cache.put(key, allowed ? "1" : "0", 15);
  return { allowed: allowed };
}

/* ---------- Helpers ---------- */

function ownedSite_(uid, domain) {
  var site = records_("Sites", WAS_SITE_HEADERS).find(function (r) { return r.domain === domain && r.ownerUid === uid; });
  if (!site) fail_("not_found", "That website is not registered to this Google account.");
  return site;
}

function normalizeDomain_(raw) {
  var input = String(raw || "").trim();
  if (!input || input.length > 2048) fail_("domain", "Enter a valid website URL or hostname.");
  if (!/^https?:\/\//i.test(input)) input = "https://" + input;
  var match = /^https?:\/\/([^\/?#:@]+)(?::\d+)?(?:[\/?#].*)?$/i.exec(input);
  if (!match) fail_("domain", "Enter a valid HTTP or HTTPS website URL.");
  var domain = match[1].toLowerCase().replace(/\.$/, "");
  if (domain.length > 253 || domain.indexOf("..") >= 0) fail_("domain", "That hostname is invalid.");
  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(domain) || domain.indexOf(":") >= 0) fail_("domain", "Register a public domain hostname, not an IP address.");
  if (!/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)) fail_("domain", "Enter a valid public domain, such as example.com.");
  if (WAS_RESERVED_HOSTS.indexOf(domain) >= 0 || domain.endsWith(".envizionwork.firebaseapp.com")) fail_("domain_reserved", "This domain is reserved and cannot be registered here.");
  var tld = domain.split(".").pop();
  if (WAS_BLOCKED_SUFFIXES.indexOf(tld) >= 0) fail_("domain", "This hostname cannot be registered.");
  return domain;
}

function dnsTxtContains_(recordName, expected) {
  rateLimit_("dns:" + recordName, 30, 60);
  var url = "https://dns.google/resolve?name=" + encodeURIComponent(recordName) + "&type=TXT";
  var response = UrlFetchApp.fetch(url, { muteHttpExceptions: true, headers: { Accept: "application/dns-json" } });
  if (response.getResponseCode() !== 200) return false;
  var data = {};
  try { data = JSON.parse(response.getContentText()); } catch (e) { return false; }
  var answers = data.Answer || [];
  return answers.some(function (answer) {
    var value = String(answer.data || "").replace(/^"|"$/g, "").replace(/\\"/g, '"').replace(/\\\\/g, "\\");
    return value === expected;
  });
}

function logActivity_(uid, domainId, domain, action, detail) {
  appendRecord_("Activity", WAS_ACTIVITY_HEADERS, { time: now_(), uid: uid, domainId: domainId, domain: domain, action: action, detail: detail });
}

function deleteActivityForSite_(domainId) {
  if (!domainId) return;
  var sh = sheet_("Activity", WAS_ACTIVITY_HEADERS);
  var rows = records_("Activity", WAS_ACTIVITY_HEADERS).filter(function (r) { return r.domainId === domainId; }).map(function (r) { return r._row; });
  rows.sort(function (a, b) { return b - a; }).forEach(function (row) { sh.deleteRow(row); });
}

function randomId_() {
  // Several independent Apps Script UUID values are mixed and SHA-256 encoded.
  // This is a public identifier, not a password or bearer credential.
  var seed = [Utilities.getUuid(), Utilities.getUuid(), Utilities.getUuid(), Utilities.getUuid(), String(Date.now())].join("|");
  return sha256_(seed);
}

function sha256_(text) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(text), Utilities.Charset.UTF_8)
    .map(function (b) { return ("0" + (b < 0 ? b + 256 : b).toString(16)).slice(-2); }).join("");
}

function rateLimit_(key, max, seconds) {
  var cache = CacheService.getScriptCache();
  var cacheKey = "was:rl:" + sha256_(key).slice(0, 40);
  var current = Number(cache.get(cacheKey) || 0) + 1;
  cache.put(cacheKey, String(current), seconds);
  if (current > max) fail_("rate_limited", "Too many requests. Wait a moment and try again.");
}