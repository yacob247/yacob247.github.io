const ADMIN_EMAILS = [
  "yousefokour2018@gmail.com",
  "maryamnusir@gmail.com",
  "yacob13579@gmail.com",
  "envizionupdates@gmail.com"
];

const PRODUCT_GROUPS = [
  { key: "shirts", label: "Shirts & tops", items: ["T-shirt", "Polo shirt", "Sports jersey", "Tank top"] },
  { key: "shorts", label: "Shorts", items: ["Shorts"] },
  { key: "hoodies", label: "Hoodies & sweatshirts", items: ["Hoodie", "Sweatshirt"] },
  { key: "outerwear", label: "Jackets & coats", items: ["Jacket", "Coat"] },
  { key: "bottoms", label: "Pants & other bottoms", items: ["Pants / trousers", "Jeans", "Joggers / track pants", "Leggings", "Tracksuit"] },
  { key: "dresses", label: "Skirts & dresses", items: ["Skirt", "Dress"] },
  { key: "hats", label: "Hats & beanies", items: ["Cap / bucket hat", "Beanie"] },
  { key: "stickers", label: "Stickers & decals", items: ["Sticker", "Sticker sheet", "Standalone sticker / decal"] },
  { key: "paper", label: "Paper & promotional printing", items: ["Poster", "Canvas / wall art", "Flyer / brochure", "Business cards", "Invitations", "Notebook / stationery", "Product labels"] },
  { key: "accessories", label: "Accessories & other custom items", items: ["Apron", "Mug / drinkware", "Phone case", "Laptop skin", "Mouse pad / desk mat", "Gift packaging", "Fabric / banner", "3D printed accessory", "Keyring", "Other custom item", "Other clothing item"] }
];

let googleTokenCache = { token: "", expiresAt: 0, email: "" };

const json = (data, status, origin, extra) => new Response(JSON.stringify(data), {
  status: status || 200,
  headers: Object.assign({
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "access-control-allow-origin": origin || "https://envizion.work",
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "Authorization, Content-Type",
    "vary": "Origin"
  }, extra || {})
});

const fail = (message, status) => {
  const e = new Error(message);
  e.status = status || 400;
  return e;
};

const enc = value => btoa(unescape(encodeURIComponent(value)))
  .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");

function bytesToB64Url(bytes) {
  let binary = "";
  const a = new Uint8Array(bytes);
  for (let i = 0; i < a.length; i++) binary += String.fromCharCode(a[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function decodePem(pem) {
  const b64 = String(pem || "").replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "");
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

async function getGoogleAccessToken(env) {
  if (googleTokenCache.token && googleTokenCache.expiresAt > Date.now() + 60000) return googleTokenCache.token;
  let service;
  try { service = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON || "{}"); }
  catch (_) { throw fail("The Firebase service-account secret is not valid JSON.", 503); }
  if (!service.client_email || !service.private_key) throw fail("Firebase service-account credentials are not configured.", 503);

  const now = Math.floor(Date.now() / 1000);
  const header = enc(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = enc(JSON.stringify({
    iss: service.client_email,
    scope: "https://www.googleapis.com/auth/datastore",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600
  }));
  const unsigned = header + "." + claims;
  const key = await crypto.subtle.importKey(
    "pkcs8",
    decodePem(service.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));
  const assertion = unsigned + "." + bytesToB64Url(signature);
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: assertion
    })
  });
  const body = await response.json();
  if (!response.ok || !body.access_token) throw fail("Could not obtain the Firestore service token: " + (body.error_description || body.error || response.status), 503);
  googleTokenCache = { token: body.access_token, expiresAt: Date.now() + (Number(body.expires_in || 3600) * 1000), email: service.client_email };
  return body.access_token;
}

const firestoreBase = env => "https://firestore.googleapis.com/v1/projects/" + encodeURIComponent(env.FIREBASE_PROJECT_ID || "envizionwork") + "/databases/(default)/documents";

function decodeValue(v) {
  if (!v || typeof v !== "object") return null;
  if (Object.prototype.hasOwnProperty.call(v, "stringValue")) return v.stringValue;
  if (Object.prototype.hasOwnProperty.call(v, "integerValue")) return Number(v.integerValue);
  if (Object.prototype.hasOwnProperty.call(v, "doubleValue")) return Number(v.doubleValue);
  if (Object.prototype.hasOwnProperty.call(v, "booleanValue")) return v.booleanValue;
  if (Object.prototype.hasOwnProperty.call(v, "nullValue")) return null;
  if (v.timestampValue) return v.timestampValue;
  if (v.arrayValue) return (v.arrayValue.values || []).map(decodeValue);
  if (v.mapValue) return decodeFields(v.mapValue.fields || {});
  return null;
}

function decodeFields(fields) {
  const out = {};
  for (const key of Object.keys(fields || {})) out[key] = decodeValue(fields[key]);
  return out;
}

function encodeValue(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === "string") return { stringValue: v };
  if (typeof v === "boolean") return { booleanValue: v };
  if (typeof v === "number") return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(encodeValue) } };
  if (typeof v === "object") return { mapValue: { fields: encodeFields(v) } };
  return { stringValue: String(v) };
}

function encodeFields(data) {
  const fields = {};
  for (const key of Object.keys(data || {})) fields[key] = encodeValue(data[key]);
  return fields;
}

async function fsGet(env, path) {
  const token = await getGoogleAccessToken(env);
  const response = await fetch(firestoreBase(env) + "/" + path.split("/").map(encodeURIComponent).join("/"), {
    headers: { authorization: "Bearer " + token }
  });
  if (response.status === 404) return null;
  const body = await response.json();
  if (!response.ok) throw fail("Firestore read failed (" + response.status + "): " + (body.error && body.error.message || "Unknown error"), 502);
  return decodeFields(body.fields || {});
}

async function fsPatch(env, path, data) {
  const token = await getGoogleAccessToken(env);
  const url = new URL(firestoreBase(env) + "/" + path.split("/").map(encodeURIComponent).join("/"));
  for (const key of Object.keys(data)) url.searchParams.append("updateMask.fieldPaths", key);
  const response = await fetch(url.toString(), {
    method: "PATCH",
    headers: { authorization: "Bearer " + token, "content-type": "application/json" },
    body: JSON.stringify({ fields: encodeFields(data) })
  });
  const body = await response.json();
  if (!response.ok) throw fail("Firestore write failed (" + response.status + "): " + (body.error && body.error.message || "Unknown error"), 502);
  return decodeFields(body.fields || {});
}

async function fsCreate(env, collectionPath, id, data) {
  const token = await getGoogleAccessToken(env);
  const url = new URL(firestoreBase(env) + "/" + collectionPath.split("/").map(encodeURIComponent).join("/"));
  url.searchParams.set("documentId", id);
  const response = await fetch(url.toString(), {
    method: "POST",
    headers: { authorization: "Bearer " + token, "content-type": "application/json" },
    body: JSON.stringify({ fields: encodeFields(data) })
  });
  const body = await response.json();
  if (!response.ok) throw fail("Firestore record creation failed (" + response.status + "): " + (body.error && body.error.message || "Unknown error"), 502);
  return body;
}

async function verifyUser(request, env) {
  const auth = request.headers.get("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token || token.length > 12000) throw fail("Sign in with Google to continue.", 401);
  if (!env.FIREBASE_WEB_API_KEY) throw fail("Firebase Authentication is not configured on this Worker.", 503);
  const response = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + encodeURIComponent(env.FIREBASE_WEB_API_KEY), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ idToken: token })
  });
  const body = await response.json();
  const user = body.users && body.users[0];
  if (!response.ok || !user || !user.localId || user.emailVerified !== true) throw fail("Your sign-in has expired or your email is not verified. Sign in again.", 401);
  const email = String(user.email || "").toLowerCase();
  return { uid: user.localId, email: email, admin: ADMIN_EMAILS.includes(email), token: token };
}

function orderIdOf(value) {
  const id = String(value || "");
  if (!/^[A-Za-z0-9_-]{5,150}$/.test(id)) throw fail("Invalid order reference.");
  return id;
}

async function loadOrder(env, id) {
  const order = await fsGet(env, "orders/" + id);
  if (!order) throw fail("Order not found.", 404);
  return order;
}

async function requireOwner(env, id, user) {
  const order = await loadOrder(env, id);
  if (!user.admin && order.uid !== user.uid) throw fail("You do not have access to this order.", 403);
  return order;
}

async function loadOffer(env, id) {
  return await fsGet(env, "printflareOffers/" + id);
}

async function loadPriceSettings(env) {
  const doc = await fsGet(env, "settings/printflarePricing");
  return doc || { currency: "aud", prices: {} };
}

function groupForProduct(value) {
  const wanted = String(value || "").trim().toLowerCase();
  for (const group of PRODUCT_GROUPS) {
    if (group.items.some(item => item.toLowerCase() === wanted)) return group;
  }
  return null;
}

function pricingResponse(data) {
  const prices = data.prices || {};
  return {
    currency: "AUD",
    groups: PRODUCT_GROUPS.map(group => ({
      key: group.key,
      label: group.label,
      items: group.items,
      price: Number.isInteger(Number(prices[group.key])) && Number(prices[group.key]) > 0 ? Number(prices[group.key]) / 100 : null,
      configured: Number.isInteger(Number(prices[group.key])) && Number(prices[group.key]) > 0
    }))
  };
}

async function stripeRequest(env, path, options) {
  if (!env.STRIPE_SECRET_KEY) throw fail("Stripe is not configured yet. The shop owner must finish the Stripe setup.", 503);
  const response = await fetch("https://api.stripe.com/v1" + path, {
    method: (options && options.method) || "GET",
    headers: Object.assign({ authorization: "Bearer " + env.STRIPE_SECRET_KEY }, options && options.headers || {}),
    body: options && options.body
  });
  const body = await response.json();
  if (!response.ok) throw fail("Stripe request failed: " + (body.error && body.error.message || "HTTP " + response.status), 502);
  return body;
}

async function expireCheckout(env, sessionId) {
  if (!sessionId) return { paid: false };
  const session = await stripeRequest(env, "/checkout/sessions/" + encodeURIComponent(sessionId));
  if (session.payment_status === "paid") return { paid: true, session: session };
  if (session.status === "open") {
    try {
      await stripeRequest(env, "/checkout/sessions/" + encodeURIComponent(sessionId) + "/expire", { method: "POST" });
    } catch (_) {
      const latest = await stripeRequest(env, "/checkout/sessions/" + encodeURIComponent(sessionId));
      if (latest.payment_status === "paid") return { paid: true, session: latest };
      if (latest.status === "open") throw fail("The existing checkout could not be closed. Please try again.", 409);
    }
  }
  return { paid: false };
}

function isoNow() {
  return new Date().toISOString();
}

function viewOfOffer(offer) {
  if (!offer) return null;
  return {
    version: Number(offer.version || 0),
    status: offer.status || "offered",
    customerDecision: offer.customerDecision || "pending",
    productType: offer.productType || "",
    quantity: Number(offer.quantity || 1),
    groupLabel: offer.groupLabel || "",
    unitAmount: Number(offer.unitAmount || 0) / 100,
    shippingAmount: Number(offer.shippingAmount || 0) / 100,
    totalAmount: Number(offer.totalAmount || 0) / 100,
    currency: offer.currency || "aud",
    checkoutUrl: offer.checkoutUrl || "",
    createdAt: offer.createdAt || "",
    declinedAt: offer.declinedAt || "",
    paidAt: offer.paidAt || ""
  };
}

async function saveEvent(env, orderId, actor, decision, version, user, note) {
  const eventId = crypto.randomUUID();
  await fsCreate(env, "orders/" + orderId + "/paymentEvents", eventId, {
    actor: actor,
    decision: decision,
    version: version,
    uid: user.uid,
    email: user.email,
    note: String(note || "").slice(0, 1200),
    at: isoNow()
  });
}

async function approveDesign(request, env, user) {
  if (!user.admin) throw fail("Administrator access required.", 403);
  const body = await request.json();
  const id = orderIdOf(body.orderId);
  const order = await loadOrder(env, id);
  if (["Cancelled", "Refunded"].includes(order.status)) {
    throw fail("This order is cancelled or refunded and cannot receive another payment offer.", 409);
  }
  const preview = body.preview || {};
  if (!preview.driveFileId || !/^image\/(png|jpeg|webp)$/i.test(String(preview.mimeType || "")) || Number(preview.size || 0) > 20 * 1024 * 1024) {
    throw fail("Upload a valid PNG, JPG or WEBP design preview first.");
  }
  const previous = await loadOffer(env, id);
  const paymentRecord = await fsGet(env, "printflarePayments/" + id);
  if (paymentRecord || (previous && previous.status === "paid")) throw fail("This order has already been paid.", 409);
  if (previous && previous.sessionId) {
    const expired = await expireCheckout(env, previous.sessionId);
    if (expired.paid) throw fail("Payment has already completed. This order can no longer be revised.", 409);
  }

  const productType = String(order.printType || (order.lineItems && order.lineItems[0] && order.lineItems[0].name) || "Other custom item");
  const group = groupForProduct(productType);
  if (!group) throw fail("This product type has no configured pricing category. Please review the product category before approving it.", 409);
  const prices = await loadPriceSettings(env);
  const unitCents = Number(prices.prices && prices.prices[group.key]);
  if (!Number.isInteger(unitCents) || unitCents < 1 || unitCents > 100000000) {
    throw fail("No valid price has been set for " + group.label + ". Open Admin → Pricing and set it before approving this design.", 409);
  }
  const quantity = Math.max(1, Math.min(1000, Math.floor(Number(order.qty || (order.lineItems && order.lineItems[0] && order.lineItems[0].quantity) || 1))));
  const site = await fsGet(env, "settings/site");
  let shippingCents = Math.max(0, Math.round(Number(site && site.ship || 0) * 100));
  const itemText = String(order.items || "").toLowerCase();
  if (/\b(pickup|collect)\b/.test(itemText)) shippingCents = 0;
  const totalCents = unitCents * quantity + shippingCents;
  if (!Number.isSafeInteger(totalCents) || totalCents < 1 || totalCents > 99999999) throw fail("The calculated order total is outside Stripe's supported payment range.", 409);
  const version = Math.max(0, Number(previous && previous.version || order.designVersion || 0)) + 1;
  const now = isoNow();
  const design = {
    driveFileId: String(preview.driveFileId),
    name: String(preview.name || "Approved design preview").slice(0, 180),
    mimeType: String(preview.mimeType),
    size: Number(preview.size || 0),
    viewUrl: String(preview.viewUrl || ""),
    downloadUrl: String(preview.downloadUrl || ""),
    thumbnailUrl: String(preview.thumbnailUrl || ""),
    note: String(body.note || "Please review this latest design. You can accept it or request another revision.").slice(0, 1500),
    by: user.uid,
    at: now,
    version: version
  };
  const offer = {
    orderId: id,
    uid: order.uid,
    email: order.email || "",
    version: version,
    status: "offered",
    customerDecision: "pending",
    productType: productType,
    groupKey: group.key,
    groupLabel: group.label,
    quantity: quantity,
    unitAmount: unitCents,
    shippingAmount: shippingCents,
    totalAmount: totalCents,
    currency: "aud",
    design: design,
    approvedBy: { uid: user.uid, email: user.email, at: now },
    createdAt: now,
    updatedAt: now,
    sessionId: "",
    checkoutUrl: "",
    paidAt: "",
    paymentIntentId: ""
  };
  await fsPatch(env, "printflareOffers/" + id, offer);
  const log = Array.isArray(order.log) ? order.log.slice(-100) : [];
  log.push("Design version " + version + " approved by Printflare; awaiting customer decision");
  await fsPatch(env, "orders/" + id, {
    designReview: design,
    designVersion: version,
    designDecision: "",
    designFeedback: "",
    paymentOfferVersion: version,
    paymentOfferView: viewOfOffer(offer),
    total: totalCents / 100,
    totalCents: totalCents,
    currency: "aud",
    paid: false,
    paymentStatus: "available",
    status: "Awaiting Customer Decision",
    log: log,
    lastAt: Date.now(),
    lastFrom: "owner",
    lastText: "A new design version is ready for your decision."
  });
  await saveEvent(env, id, "admin", "design-approved-for-customer-choice", version, user, design.note);
  return { ok: true, offer: viewOfOffer(offer), design: design };
}

async function createCheckoutSession(env, id, order, offer) {
  const siteUrl = String(env.SITE_URL || "https://envizion.work").replace(/\/+$/, "");
  const form = new URLSearchParams();
  form.set("mode", "payment");
  form.set("payment_method_types[0]", "card");
  form.set("line_items[0][price_data][currency]", "aud");
  form.set("line_items[0][price_data][unit_amount]", String(offer.unitAmount));
  form.set("line_items[0][price_data][product_data][name]", String(offer.productType + " — approved custom design"));
  form.set("line_items[0][price_data][product_data][description]", "Printflare order " + id + ", design version " + offer.version);
  form.set("line_items[0][quantity]", String(offer.quantity));
  let line = 1;
  if (offer.shippingAmount > 0) {
    form.set("line_items[" + line + "][price_data][currency]", "aud");
    form.set("line_items[" + line + "][price_data][unit_amount]", String(offer.shippingAmount));
    form.set("line_items[" + line + "][price_data][product_data][name]", "Delivery");
    form.set("line_items[" + line + "][quantity]", "1");
  }
  form.set("client_reference_id", id);
  form.set("customer_email", String(order.email || offer.email || ""));
  form.set("success_url", siteUrl + "/shop/home.html?payment=success#order/" + encodeURIComponent(id));
  form.set("cancel_url", siteUrl + "/shop/home.html?payment=cancelled#order/" + encodeURIComponent(id));
  form.set("expires_at", String(Math.floor(Date.now() / 1000) + 3600));
  form.set("metadata[orderId]", id);
  form.set("metadata[uid]", String(order.uid));
  form.set("metadata[designVersion]", String(offer.version));
  form.set("payment_intent_data[metadata][orderId]", id);
  form.set("payment_intent_data[metadata][uid]", String(order.uid));
  form.set("payment_intent_data[metadata][designVersion]", String(offer.version));
  const attempt = Math.max(1, Number(offer.checkoutAttempt || 1));
  return await stripeRequest(env, "/checkout/sessions", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", "idempotency-key": "printflare-" + id + "-v" + offer.version + "-attempt-" + attempt },
    body: form.toString()
  });
}

async function customerAccept(request, env, user) {
  const body = await request.json();
  const id = orderIdOf(body.orderId);
  const version = Number(body.version);
  const order = await requireOwner(env, id, user);
  const offer = await loadOffer(env, id);
  if (!offer || Number(offer.version) !== version) throw fail("This design is no longer the latest version. Refresh your order.", 409);
  const paymentRecord = await fsGet(env, "printflarePayments/" + id);
  if (paymentRecord || offer.status === "paid") throw fail("This order has already been paid.", 409);
  if (["declined", "superseded"].includes(offer.status)) throw fail("This design has been declined or replaced. Wait for the next version.", 409);
  if (offer.sessionId) {
    const existing = await stripeRequest(env, "/checkout/sessions/" + encodeURIComponent(offer.sessionId));
    if (existing.status === "open" && offer.customerDecision === "accepted") {
      return { ok: true, url: existing.url, sessionId: existing.id, reused: true };
    }
    if (existing.payment_status === "paid") throw fail("Payment has already completed.", 409);
  }
  const nextAttempt = Math.max(1, Number(offer.checkoutAttempt || 0) + 1);
  const session = await createCheckoutSession(env, id, order, Object.assign({}, offer, { checkoutAttempt: nextAttempt }));
  const now = isoNow();
  const updated = Object.assign({}, offer, {
    status: "payment_pending",
    customerDecision: "accepted",
    acceptedAt: now,
    sessionId: session.id,
    checkoutUrl: session.url,
    checkoutAttempt: nextAttempt,
    updatedAt: now
  });
  await fsPatch(env, "printflareOffers/" + id, updated);
  const log = Array.isArray(order.log) ? order.log.slice(-100) : [];
  log.push("Customer chose to continue to payment for design version " + version);
  await fsPatch(env, "orders/" + id, {
    paymentOfferView: viewOfOffer(updated),
    paymentStatus: "pending",
    status: "Awaiting Payment",
    designDecision: "accepted",
    designDecisionAt: now,
    paymentOfferVersion: version,
    log: log,
    lastAt: Date.now(),
    lastFrom: "customer",
    lastText: "You chose to continue to secure payment. Payment is not complete until Stripe confirms it."
  });
  await saveEvent(env, id, "customer", "accepted-and-opened-checkout", version, user, "");
  return { ok: true, url: session.url, sessionId: session.id };
}

async function markPaid(env, id, offer, order, session, eventId) {
  const now = isoNow();
  const paymentIntentId = typeof session.payment_intent === "string" ? session.payment_intent : (session.payment_intent && session.payment_intent.id) || "";
  const updated = Object.assign({}, offer, {
    status: "paid",
    customerDecision: "accepted",
    paidAt: now,
    paymentIntentId: paymentIntentId,
    updatedAt: now
  });
  await fsPatch(env, "printflareOffers/" + id, updated);
  const log = Array.isArray(order.log) ? order.log.slice(-100) : [];
  log.push("Stripe payment confirmed for design version " + offer.version);
  await fsPatch(env, "orders/" + id, {
    paid: true,
    paymentStatus: "paid",
    paidAt: now,
    stripeSessionId: session.id,
    stripePaymentIntent: paymentIntentId,
    paymentOfferView: viewOfOffer(updated),
    status: "Paid",
    log: log,
    lastAt: Date.now(),
    lastFrom: "owner",
    lastText: "Stripe has confirmed payment. The order is ready for production."
  });
  await fsPatch(env, "printflarePayments/" + id, {
    orderId: id,
    uid: order.uid,
    version: offer.version,
    sessionId: session.id,
    paymentIntentId: paymentIntentId,
    amountTotal: Number(session.amount_total || offer.totalAmount),
    currency: session.currency || "aud",
    status: "paid",
    stripeEventId: eventId || "",
    paidAt: now
  });
}

async function customerDecline(request, env, user) {
  const body = await request.json();
  const id = orderIdOf(body.orderId);
  const version = Number(body.version);
  const note = String(body.note || "").trim().slice(0, 1200);
  const order = await requireOwner(env, id, user);
  const offer = await loadOffer(env, id);
  if (!offer || Number(offer.version) !== version) throw fail("This design is no longer the latest version. Refresh your order.", 409);
  const paymentRecord = await fsGet(env, "printflarePayments/" + id);
  if (paymentRecord || offer.status === "paid") throw fail("Payment is complete. Please use the shop's normal support process for changes.", 409);
  if (offer.status === "declined") return { ok: true, status: "declined" };
  if (offer.sessionId) {
    const expiry = await expireCheckout(env, offer.sessionId);
    if (expiry.paid) {
      await markPaid(env, id, offer, order, expiry.session, "reconciled-before-decline");
      throw fail("Stripe had already completed the payment, so this order is now marked as paid.", 409);
    }
  }
  const now = isoNow();
  const updated = Object.assign({}, offer, {
    status: "declined",
    customerDecision: "declined",
    declinedAt: now,
    declineNote: note,
    checkoutUrl: "",
    updatedAt: now
  });
  await fsPatch(env, "printflareOffers/" + id, updated);
  const log = Array.isArray(order.log) ? order.log.slice(-100) : [];
  log.push("Customer declined design version " + version + " and may request another version");
  await fsPatch(env, "orders/" + id, {
    paymentOfferView: viewOfOffer(updated),
    paymentStatus: "not_required",
    status: "Revision Requested",
    designDecision: "declined",
    designFeedback: note,
    log: log,
    lastAt: Date.now(),
    lastFrom: "customer",
    lastText: "You declined this design. You can receive another version without making a payment."
  });
  await saveEvent(env, id, "customer", "declined-and-requested-revision", version, user, note);
  return { ok: true, status: "declined" };
}

async function getOffer(request, env, user, url) {
  const id = orderIdOf(url.searchParams.get("orderId"));
  const order = await requireOwner(env, id, user);
  const offer = await loadOffer(env, id);
  if (!offer) return { ok: true, offer: null };
  return { ok: true, offer: Object.assign(viewOfOffer(offer), {
    design: offer.design || null,
    isLatest: true,
    canDecide: ["offered", "payment_pending"].includes(offer.status)
  }) };
}

async function savePrices(request, env, user) {
  if (!user.admin) throw fail("Administrator access required.", 403);
  const body = await request.json();
  const incoming = body.prices || {};
  const prices = {};
  for (const group of PRODUCT_GROUPS) {
    const raw = incoming[group.key];
    if (raw === "" || raw === null || raw === undefined) {
      prices[group.key] = 0;
      continue;
    }
    const amount = Number(raw);
    if (!Number.isFinite(amount) || amount < 0 || amount > 1000000) throw fail("Enter valid AUD prices for every category.");
    prices[group.key] = Math.round(amount * 100);
  }
  await fsPatch(env, "settings/printflarePricing", {
    currency: "aud",
    prices: prices,
    updatedAt: isoNow(),
    updatedBy: user.email
  });
  return { ok: true, pricing: pricingResponse({ prices: prices }) };
}

async function getAdminPrices(env, user) {
  if (!user.admin) throw fail("Administrator access required.", 403);
  const data = await loadPriceSettings(env);
  return { ok: true, pricing: pricingResponse(data) };
}

async function verifyStripeSignature(request, env, rawBody) {
  if (!env.STRIPE_WEBHOOK_SECRET) throw fail("Stripe webhook secret is not configured.", 503);
  const header = request.headers.get("stripe-signature") || "";
  const parts = header.split(",").map(x => x.trim());
  const timestamp = Number((parts.find(x => x.startsWith("t=")) || "").slice(2));
  const signatures = parts.filter(x => x.startsWith("v1=")).map(x => x.slice(3));
  if (!timestamp || Math.abs(Date.now() / 1000 - timestamp) > 300 || !signatures.length) throw fail("Invalid or expired Stripe signature.", 400);
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.STRIPE_WEBHOOK_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(String(timestamp) + "." + rawBody));
  const expected = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
  const valid = signatures.some(sig => {
    if (sig.length !== expected.length) return false;
    let diff = 0;
    for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ sig.charCodeAt(i);
    return diff === 0;
  });
  if (!valid) throw fail("Stripe signature verification failed.", 400);
}

async function handleWebhook(request, env) {
  const raw = await request.text();
  await verifyStripeSignature(request, env, raw);
  const event = JSON.parse(raw);
  const prior = await fsGet(env, "stripeWebhookEvents/" + String(event.id).replace(/[^A-Za-z0-9_-]/g, "_"));
  if (prior) return json({ received: true, duplicate: true }, 200, "https://envizion.work");

  const object = event.data && event.data.object || {};
  if (event.type === "checkout.session.completed" && object.payment_status === "paid") {
    const id = orderIdOf(object.metadata && object.metadata.orderId || object.client_reference_id);
    const version = Number(object.metadata && object.metadata.designVersion || 0);
    const offer = await loadOffer(env, id);
    const order = await loadOrder(env, id);
    const paymentRecord = await fsGet(env, "printflarePayments/" + id);
    if (offer && order && !paymentRecord && offer.sessionId === object.id && Number(offer.version) === version && offer.status === "payment_pending" && offer.customerDecision === "accepted" && Number(object.amount_total) === Number(offer.totalAmount) && String(object.currency || "").toLowerCase() === String(offer.currency || "aud").toLowerCase()) {
      await markPaid(env, id, offer, order, object, event.id);
    } else {
      const intent = typeof object.payment_intent === "string" ? object.payment_intent : "";
      if (intent) {
        const refundForm = new URLSearchParams({ payment_intent: intent, reason: "requested_by_customer" });
        await stripeRequest(env, "/refunds", {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded", "idempotency-key": "printflare-invalid-" + event.id },
          body: refundForm.toString()
        });
      }
      if (order) {
        await fsPatch(env, "orders/" + id, {
          paymentStatus: "refund_issued",
          paymentException: "A payment arrived for a stale or invalid design version and was automatically sent for refund.",
          lastAt: Date.now(),
          lastFrom: "owner",
          lastText: "A payment needed review because its design version was no longer current."
        });
      }
    }
  } else if (event.type === "checkout.session.expired") {
    const id = object.metadata && object.metadata.orderId;
    if (id && /^[A-Za-z0-9_-]{5,150}$/.test(id)) {
      const offer = await loadOffer(env, id);
      const order = await loadOrder(env, id);
      if (offer && order && offer.sessionId === object.id && offer.status === "payment_pending" && order.paid !== true) {
        const updated = Object.assign({}, offer, {
          status: "offered",
          customerDecision: "pending",
          sessionId: "",
          checkoutUrl: "",
          updatedAt: isoNow()
        });
        await fsPatch(env, "printflareOffers/" + id, updated);
        await fsPatch(env, "orders/" + id, {
          paymentOfferView: viewOfOffer(updated),
          paymentStatus: "available",
          status: "Awaiting Customer Decision",
          lastAt: Date.now(),
          lastFrom: "owner",
          lastText: "The checkout session expired. You can decide whether to pay or decline this design."
        });
      }
    }
  }

  await fsPatch(env, "stripeWebhookEvents/" + String(event.id).replace(/[^A-Za-z0-9_-]/g, "_"), {
    type: String(event.type || ""),
    receivedAt: isoNow(),
    processed: true
  });
  return json({ received: true }, 200, "https://envizion.work");
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";
    const allowed = (env.ALLOWED_ORIGINS || "https://envizion.work,https://www.envizion.work").split(",").map(x => x.trim());
    if (request.method !== "POST" && request.method !== "GET" && request.method !== "OPTIONS") {
      return json({ error: "Method not allowed." }, 405, allowed[0]);
    }
    if (url.pathname === "/webhooks/stripe") {
      if (request.method !== "POST") return json({ error: "Method not allowed." }, 405, allowed[0]);
      try { return await handleWebhook(request, env); }
      catch (error) { return json({ error: error.message || "Webhook processing failed." }, error.status || 500, allowed[0]); }
    }
    if (origin && !allowed.includes(origin)) return json({ error: "Origin not allowed." }, 403, allowed[0]);
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: {
        "access-control-allow-origin": origin || allowed[0],
        "access-control-allow-methods": "GET, POST, OPTIONS",
        "access-control-allow-headers": "Authorization, Content-Type",
        "access-control-max-age": "86400",
        "vary": "Origin"
      } });
    }
    if (url.pathname === "/health" && request.method === "GET") return json({ ok: true, service: "Printflare Payments" }, 200, origin || allowed[0]);

    try {
      if (url.pathname === "/prices" && request.method === "GET") {
        return json({ ok: true, pricing: pricingResponse(await loadPriceSettings(env)) }, 200, origin || allowed[0]);
      }
      const user = await verifyUser(request, env);
      if (url.pathname === "/offer" && request.method === "GET") {
        return json(await getOffer(request, env, user, url), 200, origin || allowed[0]);
      }
      if (url.pathname === "/admin/prices" && request.method === "GET") {
        return json(await getAdminPrices(env, user), 200, origin || allowed[0]);
      }
      if (url.pathname === "/admin/prices" && request.method === "POST") {
        return json(await savePrices(request, env, user), 200, origin || allowed[0]);
      }
      if (url.pathname === "/admin/approve-design" && request.method === "POST") {
        return json(await approveDesign(request, env, user), 200, origin || allowed[0]);
      }
      if (url.pathname === "/customer/accept" && request.method === "POST") {
        return json(await customerAccept(request, env, user), 200, origin || allowed[0]);
      }
      if (url.pathname === "/customer/decline" && request.method === "POST") {
        return json(await customerDecline(request, env, user), 200, origin || allowed[0]);
      }
      return json({ error: "Endpoint not found." }, 404, origin || allowed[0]);
    } catch (error) {
      return json({ error: error.message || "Request failed." }, error.status || 500, origin || allowed[0]);
    }
  }
};