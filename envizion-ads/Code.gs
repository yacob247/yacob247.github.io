/*
 * Envizion Ads Google Apps Script data service.
 *
 * Deploy this project as a Web App:
 *   Execute as: Me
 *   Who has access: Anyone
 *
 * The publisher dashboard authenticates users with Firebase. This script checks
 * each Firebase ID token with Firebase Authentication, then stores only website
 * settings in a Google Sheet owned by the script owner. It never receives or
 * stores account passwords, Stripe passwords, bank details, or card details.
 */

const FIREBASE_API_KEY = "AIzaSyDLeM4MrsA1Q8zq7_QcQfTJKk049vOVOO4";
const DASHBOARD_ORIGIN = "https://yacob247.github.io";
const ADMIN_EMAIL = "yacob13579@gmail.com"; // the only admin; must sign in with Google
const DATA_PROPERTY = "ENVIZION_SPREADSHEET_ID";
const SITE_HEADERS = [
  "id", "ownerUid", "email", "hostname", "status", "verificationToken",
  "scopeType", "scopeValue", "accessPolicy", "publisherName", "policyUrl",
  "paymentUrl", "adProvider", "adScriptUrl", "graceVisits",
  "overlayDelaySeconds", "enabled", "createdAt", "updatedAt",
  "verifiedAt", "verificationMethod"
];
const SUB_HEADERS = ["uid", "email", "plan", "status", "stripeCustomerId", "stripeSubscriptionId", "sessionId", "amount", "currency", "currentPeriodEnd", "source", "createdAt", "updatedAt"];
const PLANS = { starter: { limit: 1, amount: 999 }, pro: { limit: 5, amount: 1999 }, enterprise: { limit: 1000, amount: 4999 } };
const AUDIT_HEADERS = ["time", "ownerUid", "siteId", "action", "detail"];

function doGet() {
  return ContentService.createTextOutput("Envizion Ads API is running.");
}

/** The dashboard, admin page and widget call this with a JSON body (sent as text/plain). */
function doPost(e) {
  var out;
  try {
    out = { ok: true, result: envizionApi(JSON.parse(e.postData.contents)) };
  } catch (err) {
    out = { ok: false, error: String(err && err.message ? err.message : err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/**
 * Called by doPost. Admin and billing actions require a verified Firebase ID token.
 * Public config reads are deliberately limited to non-sensitive display settings.
 */
function envizionApi(request) {
  if (!request || typeof request !== "object" || Array.isArray(request)) {
    throw new Error("Invalid request.");
  }
  var action = String(request.action || "");
  if (action === "publicConfig") {
    return publicConfig_(String(request.hostname || ""));
  }

  var user = verifyFirebaseToken_(String(request.idToken || ""));
  var payload = request.payload || {};
  var siteId = String(request.siteId || "");

  switch (action) {
    case "me":
      return { publisher: { id: user.uid, email: user.email, isAdmin: isAdmin_(user) } };
    case "getBilling":
      return getBilling_(user);
    case "confirmPayment":
      return confirmPayment_(user, String(request.sessionId || ""));
    case "admin":
      return admin_(user, request);
    case "listSites":
      return { sites: listSites_(user.uid) };
    case "createSite":
      return { site: createSite_(user, payload) };
    case "getSite":
      return { site: getOwnedSite_(user.uid, siteId) };
    case "verifySite":
      return verifySite_(user, siteId);
    case "updateSite":
      return { site: updateSite_(user, siteId, payload) };
    case "deleteSite":
      deleteSite_(user, siteId);
      return { ok: true };
    case "getAnalytics":
      getOwnedSite_(user.uid, siteId);
      return {
        days: Number(request.days || 30),
        totals: { pageviews: 0, gated_documents: 0, ad_script_loaded: 0, ad_script_failed: 0 },
        daily: {},
        notMeasured: ["ad_impressions", "ad_clicks"],
        note: "Central event collection is not enabled yet."
      };
    case "listAudit":
      getOwnedSite_(user.uid, siteId);
      return { events: listAudit_(user.uid, siteId) };
    default:
      throw new Error("Unknown Envizion operation.");
  }
}

function verifyFirebaseToken_(idToken) {
  if (!idToken || idToken.length > 12000) throw new Error("Please sign in again.");
  var endpoint = "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" +
    encodeURIComponent(FIREBASE_API_KEY);
  var response = UrlFetchApp.fetch(endpoint, {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify({ idToken: idToken }),
    headers: { "Referer": DASHBOARD_ORIGIN + "/", "Accept": "application/json" },
    muteHttpExceptions: true
  });
  var status = response.getResponseCode();
  var data = {};
  try { data = JSON.parse(response.getContentText()); } catch (e) {}
  if (status !== 200 || !data.users || !data.users.length) {
    throw new Error("Your sign-in has expired. Please sign in again.");
  }
  var account = data.users[0];
  return {
    uid: String(account.localId), email: String(account.email || ""),
    google: (account.providerUserInfo || []).some(function (p) { return p.providerId === "google.com"; }),
    verified: account.emailVerified === true
  };
}

function ensureDatabase_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty(DATA_PROPERTY);
  var book;
  if (id) {
    try { book = SpreadsheetApp.openById(id); } catch (e) { book = null; }
  }
  if (!book) {
    book = SpreadsheetApp.create("Envizion Ads Publisher Data");
    props.setProperty(DATA_PROPERTY, book.getId());
  }

  var sites = book.getSheetByName("Sites");
  if (!sites) {
    sites = book.getSheets()[0];
    sites.setName("Sites");
  }
  if (sites.getLastRow() === 0) {
    sites.getRange(1, 1, 1, SITE_HEADERS.length).setValues([SITE_HEADERS]);
    sites.setFrozenRows(1);
  } else {
    ensureHeaders_(sites, SITE_HEADERS);
  }

  var audit = book.getSheetByName("Audit");
  if (!audit) audit = book.insertSheet("Audit");
  if (audit.getLastRow() === 0) {
    audit.getRange(1, 1, 1, AUDIT_HEADERS.length).setValues([AUDIT_HEADERS]);
    audit.setFrozenRows(1);
  } else {
    ensureHeaders_(audit, AUDIT_HEADERS);
  }
  var subs = book.getSheetByName("Subscriptions");
  if (!subs) subs = book.insertSheet("Subscriptions");
  if (subs.getLastRow() === 0) {
    subs.getRange(1, 1, 1, SUB_HEADERS.length).setValues([SUB_HEADERS]);
    subs.setFrozenRows(1);
  }
  return book;
}

function ensureHeaders_(sheet, headers) {
  var actual = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
  if (actual.join("|") !== headers.join("|")) {
    throw new Error("The Envizion data sheet has unexpected columns. Do not edit its header row.");
  }
}

function sitesSheet_() {
  return ensureDatabase_().getSheetByName("Sites");
}

function auditSheet_() {
  return ensureDatabase_().getSheetByName("Audit");
}

function normaliseHostname_(input) {
  var value = String(input || "").trim();
  if (!value) throw new Error("Enter your website address.");
  if (!/^https:\/\//i.test(value)) value = "https://" + value;
  var match = value.match(/^https:\/\/([^/?#]+)(?:[/?#][\s\S]*)?$/i);
  if (!match || match[1].indexOf("@") >= 0 || match[1].indexOf(":") >= 0) {
    throw new Error("Use a public HTTPS website address without a port or login details.");
  }
  var host = match[1].toLowerCase();
  if (!/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(host)) {
    throw new Error("Enter a valid public website hostname.");
  }
  if (host === "envizion.work" || host.endsWith(".envizion.work") ||
      host === "envizionwork.firebaseapp.com") {
    throw new Error("That hostname is reserved.");
  }
  return host;
}
function token_() {
  return Utilities.getUuid().replace(/-/g, "") + Utilities.getUuid().replace(/-/g, "");
}

function rowObject_(row) {
  return {
    id: String(row[0]),
    ownerUid: String(row[1]),
    email: String(row[2]),
    hostname: String(row[3]),
    status: String(row[4]),
    verificationToken: String(row[5]),
    scopeType: String(row[6] || "hostname"),
    scopeValue: String(row[7] || ""),
    accessPolicy: String(row[8] || "alternative"),
    publisherName: String(row[9] || ""),
    policyUrl: String(row[10] || ""),
    paymentUrl: String(row[11] || ""),
    adProvider: String(row[12] || "none"),
    adScriptUrl: String(row[13] || ""),
    graceVisits: Number(row[14] === "" ? 3 : row[14]),
    overlayDelaySeconds: Number(row[15] === "" ? 60 : row[15]),
    enabled: row[16] === true || row[16] === "TRUE",
    createdAt: String(row[17] || ""),
    updatedAt: String(row[18] || ""),
    verifiedAt: String(row[19] || ""),
    verificationMethod: String(row[20] || "")
  };
}

function siteDto_(site) {
  return {
    id: site.id,
    hostname: site.hostname,
    status: site.status,
    scope: { type: site.scopeType, value: site.scopeValue || null },
    accessPolicy: site.accessPolicy,
    notice: { publisherName: site.publisherName || site.hostname, policyUrl: site.policyUrl },
    paymentUrl: site.paymentUrl,
    ads: { provider: site.adProvider, scriptUrl: site.adScriptUrl },
    graceVisits: site.graceVisits,
    overlayDelaySeconds: site.overlayDelaySeconds,
    enabled: site.enabled,
    verification: site.status === "verified"
      ? { verifiedAt: site.verifiedAt, method: site.verificationMethod }
      : {
          token: site.verificationToken,
          line: '<meta name="envizion-verification" content="envizion-site-verification=' +
            site.verificationToken + '">',
          page: "https://" + site.hostname + "/",
          location: "Paste this one line inside the <head> section of your homepage index.html, then publish the website."
        },
    createdAt: site.createdAt,
    updatedAt: site.updatedAt
  };
}

function allSiteRows_() {
  var sheet = sitesSheet_();
  if (sheet.getLastRow() < 2) return [];
  return sheet.getRange(2, 1, sheet.getLastRow() - 1, SITE_HEADERS.length).getValues();
}

function listSites_(uid) {
  return allSiteRows_().map(rowObject_)
    .filter(function (site) { return site.ownerUid === uid; })
    .sort(function (a, b) { return b.createdAt.localeCompare(a.createdAt); })
    .map(siteDto_);
}

function findSite_(uid, id) {
  var rows = allSiteRows_();
  for (var i = 0; i < rows.length; i++) {
    var site = rowObject_(rows[i]);
    if (site.id === id && site.ownerUid === uid) {
      return { site: site, rowNumber: i + 2 };
    }
  }
  throw new Error("Website not found in this account.");
}

function getOwnedSite_(uid, id) {
  return siteDto_(findSite_(uid, id).site);
}

function audit_(uid, siteId, action, detail) {
  auditSheet_().appendRow([new Date().toISOString(), uid, siteId, action, JSON.stringify(detail || {}).slice(0, 1000)]);
}

function createSite_(user, body) {
  var hostname = normaliseHostname_(body.url || body.hostname);
  var rows = allSiteRows_().map(rowObject_);
  if (rows.some(function (s) { return s.hostname === hostname; })) {
    throw new Error("That hostname is already registered.");
  }
  assertSiteLimit_(user, rows.filter(function (s) { return s.ownerUid === user.uid; }).length);
  if (rows.filter(function (s) { return s.ownerUid === user.uid; }).length >= 50) {
    throw new Error("This account has reached its 50 website limit.");
  }
  var now = new Date().toISOString();
  var site = {
    id: "site_" + token_().slice(0, 16),
    ownerUid: user.uid,
    email: user.email,
    hostname: hostname,
    status: "pending",
    verificationToken: token_(),
    scopeType: "hostname",
    scopeValue: "",
    accessPolicy: "alternative",
    publisherName: hostname,
    policyUrl: "",
    paymentUrl: "",
    adProvider: "none",
    adScriptUrl: "",
    graceVisits: 3,
    overlayDelaySeconds: 60,
    enabled: false,
    createdAt: now,
    updatedAt: now,
    verifiedAt: "",
    verificationMethod: ""
  };
  LockService.getScriptLock().waitLock(10000);
  try {
    sitesSheet_().appendRow([
      site.id, site.ownerUid, site.email, site.hostname, site.status, site.verificationToken,
      site.scopeType, site.scopeValue, site.accessPolicy, site.publisherName, site.policyUrl,
      site.paymentUrl, site.adProvider, site.adScriptUrl, site.graceVisits,
      site.overlayDelaySeconds, site.enabled, site.createdAt, site.updatedAt,
      site.verifiedAt, site.verificationMethod
    ]);
  } finally {
    LockService.getScriptLock().releaseLock();
  }
  audit_(user.uid, site.id, "site.create", { hostname: hostname });
  return siteDto_(site);
}

function httpsUrl_(value, field) {
  value = String(value || "").trim();
  if (!value) return "";
  var match = value.match(/^https:\/\/([^/?#]+)(?:[/?#][\s\S]*)?$/i);
  if (!match || match[1].indexOf("@") >= 0) throw new Error(field + " must be a valid HTTPS URL.");
  var host = match[1].replace(/:443$/, "");
  if (!/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(host)) {
    throw new Error(field + " must be a valid HTTPS URL.");
  }
  return value;
}
function updateSite_(user, id, body) {
  var found = findSite_(user.uid, id);
  var s = found.site;
  if (s.status === "suspended") throw new Error("This website is suspended.");
  var scope = body.scope || { type: s.scopeType, value: s.scopeValue };
  var scopeType = String(scope.type || "hostname");
  if (["hostname", "path_prefix", "exact_url"].indexOf(scopeType) < 0) {
    throw new Error("Choose a valid website scope.");
  }
  var accessPolicy = String(body.accessPolicy || s.accessPolicy);
  if (["open", "alternative", "restricted", "strict"].indexOf(accessPolicy) < 0) {
    throw new Error("Choose a valid visitor access policy.");
  }
  var notice = body.notice || {};
  var ads = body.ads || {};
  var paymentUrl = httpsUrl_(body.paymentUrl === undefined ? s.paymentUrl : body.paymentUrl, "Payment URL");
  var policyUrl = httpsUrl_(notice.policyUrl === undefined ? s.policyUrl : notice.policyUrl, "Privacy policy URL");
  var provider = String(ads.provider === undefined ? s.adProvider : ads.provider);
  if (["none", "script"].indexOf(provider) < 0) throw new Error("Choose a valid advertising provider.");
  var adScriptUrl = httpsUrl_(ads.scriptUrl === undefined ? s.adScriptUrl : ads.scriptUrl, "Ad script URL");
  if (provider === "script" && !adScriptUrl) throw new Error("Enter the approved advertising script URL.");
  var grace = Number(body.graceVisits === undefined ? s.graceVisits : body.graceVisits);
  var delay = Number(body.overlayDelaySeconds === undefined ? s.overlayDelaySeconds : body.overlayDelaySeconds);
  if (!Number.isInteger(grace) || grace < 0 || grace > 10) throw new Error("Grace visits must be from 0 to 10.");
  if (!Number.isInteger(delay) || delay < 0 || delay > 600) throw new Error("Warning delay must be from 0 to 600 seconds.");
  var enabled = body.enabled === undefined ? s.enabled : body.enabled === true;
  if (enabled && s.status !== "verified") throw new Error("Verify website ownership before enabling Envizion.");
  s.scopeType = scopeType;
  s.scopeValue = scopeType === "hostname" ? "" : String(scope.value || "/").trim();
  s.accessPolicy = accessPolicy;
  s.publisherName = String(notice.publisherName === undefined ? s.publisherName : notice.publisherName).trim().slice(0, 120) || s.hostname;
  s.policyUrl = policyUrl;
  s.paymentUrl = paymentUrl;
  s.adProvider = provider;
  s.adScriptUrl = adScriptUrl;
  s.graceVisits = grace;
  s.overlayDelaySeconds = delay;
  s.enabled = enabled;
  s.updatedAt = new Date().toISOString();

  LockService.getScriptLock().waitLock(10000);
  try {
    sitesSheet_().getRange(found.rowNumber, 1, 1, SITE_HEADERS.length).setValues([[
      s.id, s.ownerUid, s.email, s.hostname, s.status, s.verificationToken,
      s.scopeType, s.scopeValue, s.accessPolicy, s.publisherName, s.policyUrl,
      s.paymentUrl, s.adProvider, s.adScriptUrl, s.graceVisits,
      s.overlayDelaySeconds, s.enabled, s.createdAt, s.updatedAt,
      s.verifiedAt, s.verificationMethod
    ]]);
  } finally {
    LockService.getScriptLock().releaseLock();
  }
  audit_(user.uid, id, "site.update", { fields: Object.keys(body) });
  return siteDto_(s);
}

function extractVerificationValue_(html) {
  var tags = String(html || "").slice(0, 262144).match(/<meta\b[^>]*>/gi) || [];
  for (var i = 0; i < tags.length; i++) {
    var name = tags[i].match(/\bname\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    var content = tags[i].match(/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    var n = name && (name[1] || name[2] || name[3] || "");
    var c = content && (content[1] || content[2] || content[3] || "");
    if (String(n).toLowerCase() === "envizion-verification") return String(c);
  }
  return "";
}

function verifySite_(user, id) {
  var found = findSite_(user.uid, id);
  var s = found.site;
  var response;
  try {
    response = UrlFetchApp.fetch("https://" + s.hostname + "/", {
      method: "get", followRedirects: false, muteHttpExceptions: true,
      headers: { Accept: "text/html" }
    });
  } catch (e) {
    return { verified: false, message: "Envizion could not reach the published homepage. Check the address and try again." };
  }
  var html = response.getContentText().slice(0, 262144);
  var type = String(response.getHeaders()["Content-Type"] || response.getHeaders()["content-type"] || "").toLowerCase();
  if (response.getResponseCode() !== 200 || type.indexOf("text/html") < 0) {
    return { verified: false, message: "The homepage did not return a public HTML page. Check the canonical website address." };
  }
  if (extractVerificationValue_(html) !== "envizion-site-verification=" + s.verificationToken) {
    return { verified: false, message: "The exact Envizion verification line was not found in the published homepage." };
  }
  s.status = "verified";
  s.enabled = false;
  s.verifiedAt = new Date().toISOString();
  s.verificationMethod = "homepage_meta";
  s.updatedAt = s.verifiedAt;
  sitesSheet_().getRange(found.rowNumber, 1, 1, SITE_HEADERS.length).setValues([[
    s.id, s.ownerUid, s.email, s.hostname, s.status, s.verificationToken,
    s.scopeType, s.scopeValue, s.accessPolicy, s.publisherName, s.policyUrl,
    s.paymentUrl, s.adProvider, s.adScriptUrl, s.graceVisits,
    s.overlayDelaySeconds, s.enabled, s.createdAt, s.updatedAt,
    s.verifiedAt, s.verificationMethod
  ]]);
  audit_(user.uid, id, "site.verified", { method: s.verificationMethod });
  return { verified: true, method: s.verificationMethod, site: siteDto_(s) };
}

function deleteSite_(uid, id) {
  var found = findSite_(uid, id);
  audit_(uid, id, "site.delete", { hostname: found.site.hostname });
  sitesSheet_().deleteRow(found.rowNumber);
}

function listAudit_(uid, siteId) {
  var sheet = auditSheet_();
  if (sheet.getLastRow() < 2) return [];
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, AUDIT_HEADERS.length).getValues();
  return rows.filter(function (row) { return String(row[1]) === uid && String(row[2]) === siteId; })
    .slice(-50).reverse().map(function (row) {
      var detail = {};
      try { detail = JSON.parse(String(row[4] || "{}")); } catch (e) {}
      return { time: String(row[0]), actor: "publisher", action: String(row[3]), detail: detail };
    });
}

function publicConfig_(hostname) {
  hostname = String(hostname || "").trim().toLowerCase();
  if (!hostname || hostname.length > 253) return null;
  var site = allSiteRows_().map(rowObject_).filter(function (s) {
    return s.hostname === hostname && s.status === "verified" && s.enabled;
  })[0];
  if (!site) return null;
  if (requirePayment_() && !isAdminEmail_(site.email) && !isActive_(getSub_(site.ownerUid))) return null;
  return {
    enabled: true,
    scope: { type: site.scopeType, value: site.scopeValue || null },
    accessPolicy: site.accessPolicy,
    publisherName: site.publisherName || site.hostname,
    policyUrl: site.policyUrl,
    paymentUrl: site.paymentUrl,
    ads: { provider: site.adProvider, scriptUrl: site.adScriptUrl },
    graceVisits: site.graceVisits,
    overlayDelaySeconds: site.overlayDelaySeconds
  };
}


/* ================= Billing (Stripe) and admin =================
 * All Script Properties are OPTIONAL. With only a Stripe Payment Link, paid users show as "pending"
 * in admin.html and you approve them with "Grant plan". Optional properties:
 *   STRIPE_SECRET_KEY  restricted key (rk_...) with Checkout Sessions: read, Subscriptions: write
 *   PRICE_MAP          optional JSON {"price_123":"starter","price_456":"pro"}
 *   REQUIRE_PAYMENT    "false" to let unpaid publishers use the widget (default: payment required)
 * If you add STRIPE_SECRET_KEY, run installTriggers() once to start the hourly background sync.
 */
function prop_(k) { return PropertiesService.getScriptProperties().getProperty(k) || ""; }
function isAdminEmail_(email) { return String(email || "").toLowerCase() === ADMIN_EMAIL; }
function isAdmin_(user) { return String(user.email).toLowerCase() === ADMIN_EMAIL && user.google === true && user.verified === true; }
function requireAdmin_(user) { if (!isAdmin_(user)) throw new Error("Not authorised."); }
function requirePayment_() { return prop_("REQUIRE_PAYMENT") !== "false"; }
function cell_(v) { return v instanceof Date ? v.toISOString() : String(v === undefined || v === null ? "" : v); }

function stripe_(method, path) {
  var key = prop_("STRIPE_SECRET_KEY");
  if (!key) throw new Error("Stripe is not connected yet. Add STRIPE_SECRET_KEY in Script properties.");
  var r = UrlFetchApp.fetch("https://api.stripe.com/v1" + path, { method: method, headers: { Authorization: "Bearer " + key }, muteHttpExceptions: true });
  var d = {}; try { d = JSON.parse(r.getContentText()); } catch (e) {}
  if (r.getResponseCode() >= 300) throw new Error((d.error && d.error.message) || "Stripe request failed.");
  return d;
}

function allSubs_() {
  var sh = ensureDatabase_().getSheetByName("Subscriptions");
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, SUB_HEADERS.length).getValues().map(function (r, i) {
    var o = { row: i + 2 };
    SUB_HEADERS.forEach(function (h, n) { o[h] = cell_(r[n]); });
    return o;
  });
}
function getSub_(uid) { return allSubs_().filter(function (s) { return s.uid === uid; })[0] || null; }
function saveSub_(s) {
  s.updatedAt = new Date().toISOString();
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    var sh = ensureDatabase_().getSheetByName("Subscriptions");
    var cur = getSub_(s.uid);
    if (cur) s.createdAt = cur.createdAt || s.createdAt;
    else s.createdAt = s.createdAt || s.updatedAt;
    var arr = SUB_HEADERS.map(function (h) { return s[h] === undefined ? "" : s[h]; });
    if (cur) sh.getRange(cur.row, 1, 1, SUB_HEADERS.length).setValues([arr]); else sh.appendRow(arr);
  } finally { lock.releaseLock(); }
}
function isActive_(sub) {
  if (!sub || ["active", "trialing"].indexOf(sub.status) < 0) return false;
  if (sub.source === "manual" && sub.currentPeriodEnd && new Date(sub.currentPeriodEnd) < new Date()) return false;
  return true;
}
function subDto_(sub) {
  if (!sub) return null;
  return { plan: sub.plan, status: sub.status, active: isActive_(sub), source: sub.source, currentPeriodEnd: sub.currentPeriodEnd };
}
function planLimit_(user) {
  if (isAdmin_(user)) return 1000;
  var sub = getSub_(user.uid);
  return isActive_(sub) && PLANS[sub.plan] ? PLANS[sub.plan].limit : 1;
}
function assertSiteLimit_(user, count) {
  var limit = planLimit_(user);
  if (count >= limit) throw new Error("Your plan allows " + limit + " website" + (limit === 1 ? "" : "s") + ". Upgrade under Billing to add more.");
}
function getBilling_(user) {
  var count = allSiteRows_().map(rowObject_).filter(function (s) { return s.ownerUid === user.uid; }).length;
  return { subscription: subDto_(getSub_(user.uid)), siteCount: count, siteLimit: planLimit_(user), requirePayment: requirePayment_(), isAdmin: isAdmin_(user) };
}

function periodEnd_(sub) {
  var t = sub.current_period_end || (sub.items && sub.items.data && sub.items.data[0] && sub.items.data[0].current_period_end);
  return t ? new Date(t * 1000).toISOString() : "";
}
function planFromSession_(session) {
  var item = session.line_items && session.line_items.data && session.line_items.data[0];
  var price = item && item.price;
  var map = {}; try { map = JSON.parse(prop_("PRICE_MAP") || "{}"); } catch (e) {}
  if (price && map[price.id]) return map[price.id];
  var amt = price && price.unit_amount;
  for (var k in PLANS) if (PLANS[k].amount === amt) return k;
  return "starter";
}

/** Called from the success page after Stripe redirects the publisher back. */
function confirmPayment_(user, sessionId) {
  if (!/^cs_(test|live)_[A-Za-z0-9]{10,200}$/.test(sessionId)) throw new Error("Invalid payment session.");
  if (!prop_("STRIPE_SECRET_KEY")) {
    // Payment Link only (no secret key): payment cannot be verified here, so record it as pending for admin approval.
    var existing = getSub_(user.uid);
    if (existing && isActive_(existing)) return { subscription: subDto_(existing) };
    var pend = { uid: user.uid, email: user.email, plan: existing ? existing.plan : "", status: "pending", sessionId: sessionId, source: "payment-link" };
    saveSub_(pend);
    audit_(user.uid, "", "billing.pending", { session: sessionId });
    return { subscription: subDto_(pend), pending: true };
  }
  var ses = stripe_("get", "/checkout/sessions/" + sessionId + "?expand%5B%5D=subscription&expand%5B%5D=line_items");
  if (ses.client_reference_id !== user.uid) throw new Error("This payment belongs to a different account.");
  if (ses.status !== "complete" || ses.payment_status !== "paid") throw new Error("Stripe has not confirmed this payment yet. Wait a moment and refresh.");
  var sub = ses.subscription && typeof ses.subscription === "object" ? ses.subscription : null;
  var rec = {
    uid: user.uid, email: user.email, plan: planFromSession_(ses), status: sub ? sub.status : "active",
    stripeCustomerId: String(ses.customer || ""), stripeSubscriptionId: sub ? sub.id : "", sessionId: ses.id,
    amount: ses.amount_total, currency: ses.currency, currentPeriodEnd: sub ? periodEnd_(sub) : "", source: "stripe"
  };
  saveSub_(rec);
  audit_(user.uid, "", "billing.confirmed", { plan: rec.plan, session: ses.id });
  return { subscription: subDto_(rec) };
}

/** Background job: refresh every Stripe subscription (cancellations, failed renewals, renewals). */
function syncSubscriptions_() {
  var checked = 0, changed = 0;
  allSubs_().forEach(function (s) {
    if (s.source !== "stripe" || !s.stripeSubscriptionId) return;
    checked++;
    try {
      var sub = stripe_("get", "/subscriptions/" + s.stripeSubscriptionId);
      var end = periodEnd_(sub);
      if (sub.status !== s.status || end !== s.currentPeriodEnd) {
        audit_(s.uid, "", "billing.sync", { from: s.status, to: sub.status });
        s.status = sub.status; s.currentPeriodEnd = end; saveSub_(s); changed++;
      }
    } catch (e) { audit_(s.uid, "", "billing.sync_error", { error: String(e.message).slice(0, 200) }); }
  });
  return { checked: checked, changed: changed };
}
function syncSubscriptions() { return syncSubscriptions_(); }
function installTriggers() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === "syncSubscriptions") ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("syncSubscriptions").timeBased().everyHours(1).create();
}

function writeSite_(row, s) {
  sitesSheet_().getRange(row, 1, 1, SITE_HEADERS.length).setValues([[
    s.id, s.ownerUid, s.email, s.hostname, s.status, s.verificationToken, s.scopeType, s.scopeValue, s.accessPolicy,
    s.publisherName, s.policyUrl, s.paymentUrl, s.adProvider, s.adScriptUrl, s.graceVisits, s.overlayDelaySeconds,
    s.enabled, s.createdAt, s.updatedAt, s.verifiedAt, s.verificationMethod]]);
}

function admin_(user, req) {
  requireAdmin_(user);
  var op = String(req.op || ""), sites = allSiteRows_().map(rowObject_), subs = allSubs_();
  switch (op) {
    case "overview":
      var uids = {}; sites.forEach(function (s) { uids[s.ownerUid] = 1; }); subs.forEach(function (s) { uids[s.uid] = 1; });
      return {
        users: Object.keys(uids).length, sites: sites.length,
        verified: sites.filter(function (s) { return s.status === "verified"; }).length,
        enabled: sites.filter(function (s) { return s.enabled; }).length,
        suspended: sites.filter(function (s) { return s.status === "suspended"; }).length,
        activeSubs: subs.filter(isActive_).length, stripeConnected: !!prop_("STRIPE_SECRET_KEY"), requirePayment: requirePayment_()
      };
    case "users":
      var map = {};
      sites.forEach(function (s) { var u = map[s.ownerUid] = map[s.ownerUid] || { uid: s.ownerUid, email: s.email, sites: 0 }; u.sites++; });
      subs.forEach(function (s) { var u = map[s.uid] = map[s.uid] || { uid: s.uid, email: s.email, sites: 0 }; u.sub = Object.assign(subDto_(s), { stripeSubscriptionId: s.stripeSubscriptionId }); });
      return { users: Object.keys(map).map(function (k) { return map[k]; }) };
    case "sites":
      return { sites: sites.map(function (s) { var d = siteDto_(s); d.ownerEmail = s.email; d.ownerUid = s.ownerUid; return d; }) };
    case "siteOp":
      for (var i = 0; i < sites.length; i++) {
        var s = sites[i]; if (s.id !== String(req.siteId)) continue;
        var o = String(req.siteOp);
        if (o === "delete") { sitesSheet_().deleteRow(i + 2); }
        else {
          if (o === "suspend") { s.status = "suspended"; s.enabled = false; }
          else if (o === "unsuspend") s.status = s.verifiedAt ? "verified" : "pending";
          else if (o === "enable") { if (s.status !== "verified") throw new Error("Site is not verified."); s.enabled = true; }
          else if (o === "disable") s.enabled = false;
          else throw new Error("Unknown site operation.");
          s.updatedAt = new Date().toISOString(); writeSite_(i + 2, s);
        }
        audit_(s.ownerUid, s.id, "admin." + o, { by: user.email });
        return { ok: true };
      }
      throw new Error("Website not found.");
    case "setPlan":
      var plan = String(req.plan || ""), uid = String(req.uid || "");
      if (!uid) throw new Error("Missing user.");
      var cur = getSub_(uid) || { uid: uid, email: String(req.email || "") };
      if (plan === "none") cur.status = "canceled";
      else {
        if (!PLANS[plan]) throw new Error("Unknown plan.");
        var days = Number(req.days || 0);
        cur.plan = plan; cur.status = "active"; cur.source = "manual";
        cur.currentPeriodEnd = days > 0 ? new Date(Date.now() + days * 864e5).toISOString() : "";
      }
      saveSub_(cur); audit_(uid, "", "admin.setPlan", { plan: plan, by: user.email });
      return { ok: true };
    case "cancelSub":
      var sub = getSub_(String(req.uid)); if (!sub) throw new Error("No subscription found.");
      if (req.stripe && sub.stripeSubscriptionId) stripe_("delete", "/subscriptions/" + sub.stripeSubscriptionId);
      sub.status = "canceled"; saveSub_(sub); audit_(sub.uid, "", "admin.cancelSub", { stripe: !!req.stripe, by: user.email });
      return { ok: true };
    case "sync":
      return syncSubscriptions_();
    case "audit":
      var sh = auditSheet_(); if (sh.getLastRow() < 2) return { events: [] };
      var n = Math.min(200, sh.getLastRow() - 1);
      return { events: sh.getRange(sh.getLastRow() - n + 1, 1, n, AUDIT_HEADERS.length).getValues().reverse().map(function (r) { return { time: cell_(r[0]), uid: String(r[1]), siteId: String(r[2]), action: String(r[3]), detail: String(r[4]) }; }) };
    default:
      throw new Error("Unknown admin operation.");
  }
}
