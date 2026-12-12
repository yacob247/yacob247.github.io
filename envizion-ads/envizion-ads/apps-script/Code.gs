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
const DATA_PROPERTY = "ENVIZION_SPREADSHEET_ID";
const SITE_HEADERS = [
  "id", "ownerUid", "email", "hostname", "status", "verificationToken",
  "scopeType", "scopeValue", "accessPolicy", "publisherName", "policyUrl",
  "paymentUrl", "adProvider", "adScriptUrl", "graceVisits",
  "overlayDelaySeconds", "enabled", "createdAt", "updatedAt",
  "verifiedAt", "verificationMethod"
];
const AUDIT_HEADERS = ["time", "ownerUid", "siteId", "action", "detail"];

function doGet() {
  return HtmlService.createHtmlOutputFromFile("Bridge")
    .setTitle("Envizion Ads data bridge")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * Called only by the hidden HtmlService bridge through google.script.run.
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
      return { publisher: { id: user.uid, email: user.email } };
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
  return { uid: String(account.localId), email: String(account.email || "") };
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
  if (["open", "alternative", "restricted"].indexOf(accessPolicy) < 0) {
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
