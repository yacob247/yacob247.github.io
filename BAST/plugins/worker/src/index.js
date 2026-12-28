const CATALOG = [
  { id: "github", name: "GitHub", mode: "api", mode_label: "Free public API · scoped auth for private data", free_upstream: true, envizion_entitlement: true, actions: ["getPublicRepository"], official_url: "https://github.com" },
  { id: "adobe-pdf-embed", name: "Adobe PDF Embed", mode: "client-embed", mode_label: "Free viewer embed · customer Adobe client ID", free_upstream: true, envizion_entitlement: true, actions: ["renderPdf"], official_url: "https://developer.adobe.com/document-services/apis/pdf-embed/" },
  { id: "edge-addons", name: "Microsoft Edge Add-ons", mode: "store-link", mode_label: "Official store listing · install in Edge", free_upstream: true, envizion_entitlement: false, actions: [], official_url: "https://microsoftedge.microsoft.com/addons" },
  { id: "chatgpt", name: "ChatGPT", mode: "external-link", mode_label: "Official service hand-off · API billed separately", free_upstream: false, envizion_entitlement: false, actions: [], official_url: "https://chatgpt.com" },
  { id: "claude", name: "Claude", mode: "external-link", mode_label: "Official service hand-off · provider account required", free_upstream: false, envizion_entitlement: false, actions: [], official_url: "https://claude.ai" }
];
const PLUGIN_IDS = new Set(CATALOG.map(p => p.id));
const json = (data, status = 200, origin = "*") => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "access-control-allow-origin": origin, "access-control-allow-methods": "GET,POST,PUT,OPTIONS", "access-control-allow-headers": "Authorization,Content-Type", "vary": "Origin" } });
const text = (value, status = 200, type = "text/plain; charset=utf-8") => new Response(value, { status, headers: { "content-type": type, "cache-control": "no-store" } });
const now = () => new Date().toISOString();
const rand = () => crypto.randomUUID().replaceAll("-", "");

function originOf(request) {
  const value = request.headers.get("Origin") || "";
  try { const u = new URL(value); if (u.protocol !== "https:") return null; return u; } catch { return null; }
}
function safeOrigin(request, env) {
  const origin = request.headers.get("Origin") || "";
  return origin === env.PORTAL_ORIGIN || origin === "https://www.envizion.work" || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}
async function requireUser(request, env) {
  const header = request.headers.get("Authorization") || "";
  const idToken = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!idToken) throw new HttpError(401, "Sign in is required.");
  if (!env.FIREBASE_WEB_API_KEY) throw new HttpError(503, "Firebase validation is not configured.");
  const resp = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(env.FIREBASE_WEB_API_KEY)}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ idToken }) });
  if (!resp.ok) throw new HttpError(401, "Your sign-in session could not be verified. Sign in again.");
  const data = await resp.json(); const user = data.users && data.users[0];
  if (!user || !user.localId) throw new HttpError(401, "Your sign-in session is invalid.");
  return { uid: user.localId, email: String(user.email || "") };
}
class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
function normalizeDomain(input) {
  let value = String(input || "").trim(); if (!value) throw new HttpError(400, "Enter a domain.");
  if (!/^https?:\/\//i.test(value)) value = "https://" + value;
  let url; try { url = new URL(value); } catch { throw new HttpError(400, "Enter a valid website URL."); }
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new HttpError(400, "Only HTTP/HTTPS website domains are supported.");
  if (host.length > 253 || !/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host) || host === "localhost" || /^\d{1,3}(\.\d{1,3}){3}$/.test(host)) throw new HttpError(400, "Enter a public domain name, not an IP or local hostname.");
  if (host === "envizion.work" || host.endsWith(".envizion.work") || host.endsWith(".firebaseapp.com")) throw new HttpError(400, "This domain is reserved for Envizion services.");
  return host;
}
async function ownedSite(env, uid, siteId) {
  const row = await env.DB.prepare("SELECT * FROM sites WHERE site_id = ? AND owner_uid = ?").bind(siteId, uid).first();
  if (!row) throw new HttpError(404, "Website not found for this account.");
  return row;
}
async function checkSiteOrigin(request, site) {
  const origin = originOf(request);
  if (!origin || origin.hostname !== site.domain) throw new HttpError(403, "This installation is only valid from its registered website domain.");
}
async function hasEntitlement(env, uid, pluginId) {
  const row = await env.DB.prepare("SELECT status FROM entitlements WHERE owner_uid = ? AND plugin_id = ?").bind(uid, pluginId).first();
  return !!row && row.status === "active";
}
async function enabledOnSite(env, siteId, pluginId) {
  const row = await env.DB.prepare("SELECT enabled FROM site_plugins WHERE site_id = ? AND plugin_id = ?").bind(siteId, pluginId).first();
  return !!row && Number(row.enabled) === 1;
}
function paymentLink(env, pluginId) {
  const map = { github: env.STRIPE_LINK_GITHUB, "adobe-pdf-embed": env.STRIPE_LINK_ADOBE_PDF };
  const value = map[pluginId];
  if (!value || !/^https:\/\/buy\.stripe\.com\//i.test(value)) return "";
  return value;
}
async function dnsVerified(domain, token) {
  const name = `_envizion-plugins.${domain}`;
  const url = `https://dns.google/resolve?name=${encodeURIComponent(name)}&type=TXT`;
  const response = await fetch(url, { headers: { accept: "application/dns-json" } });
  if (!response.ok) return false;
  const data = await response.json(); const expected = `envizion-plugins=${token}`;
  return (data.Answer || []).some(a => String(a.data || "").replace(/^"|"$/g, "").replace(/\\"/g, '"').split('" "').join("") === expected);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url); const path = url.pathname; const origin = request.headers.get("Origin") || "*";
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { "access-control-allow-origin": origin, "access-control-allow-methods": "GET,POST,PUT,OPTIONS", "access-control-allow-headers": "Authorization,Content-Type", "access-control-max-age": "86400", "vary": "Origin" } });
    try {
      if (request.method === "GET" && path === "/v1/health") return json({ ok: true, service: "envizion-plugins-api", time: now() }, 200, origin);
      if (request.method === "GET" && path === "/v1/catalog") return json({ plugins: CATALOG }, 200, origin);
      if (request.method === "GET" && path === "/v1/embed.js") {
        const siteId = url.searchParams.get("site") || "";
        if (!/^[a-f0-9]{32}$/.test(siteId)) return text("console.error('Envizion Plugins: invalid site identifier');", 400, "application/javascript; charset=utf-8");
        const code = `(function(){'use strict';var siteId=${JSON.stringify(siteId)};var api=${JSON.stringify(env.PUBLIC_API_BASE || url.origin)};var links={chatgpt:'https://chatgpt.com',claude:'https://claude.ai','edge-addons':'https://microsoftedge.microsoft.com/addons'};function req(plugin,action,payload){return fetch(api+'/v1/run/'+encodeURIComponent(plugin)+'/'+encodeURIComponent(action),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.assign({siteId:siteId},payload||{}))}).then(async function(r){var d=await r.json().catch(function(){return {}});if(!r.ok)throw new Error(d.message||d.error||'Integration request failed');return d;});}window.EnvizionPlugins=Object.freeze({siteId:siteId,run:req,open:function(id){if(!links[id])throw new Error('No official hand-off is configured for '+id);window.open(links[id],'_blank','noopener,noreferrer');},adobe:{renderPdf:function(options){if(!options||!options.clientId||!options.url||!options.container)throw new Error('Provide Adobe clientId, PDF url and container element.');var load=function(){if(!window.AdobeDC||!window.AdobeDC.View)throw new Error('Adobe PDF Embed SDK did not load.');var view=new window.AdobeDC.View({clientId:options.clientId,divId:options.container});return view.previewFile({content:{location:{url:options.url}},metaData:{fileName:options.fileName||'document.pdf'}},{embedMode:options.embedMode||'SIZED_CONTAINER'});};if(window.AdobeDC&&window.AdobeDC.View)return Promise.resolve(load());return new Promise(function(resolve,reject){var s=document.createElement('script');s.src='https://documentcloud.adobe.com/view-sdk/main.js';s.onload=function(){try{if(!window.AdobeDC||!window.AdobeDC.View){reject(new Error('Adobe SDK unavailable'));return;}resolve(load());}catch(e){reject(e);}};s.onerror=function(){reject(new Error('Could not load Adobe PDF Embed SDK'));};document.head.appendChild(s);});}}});})();`;
        return text(code, 200, "application/javascript; charset=utf-8");
      }

      if (path === "/v1/sites" && request.method === "GET") {
        if (!safeOrigin(request, env)) throw new HttpError(403, "Dashboard origin is not allowed.");
        const user = await requireUser(request, env);
        const result = await env.DB.prepare("SELECT site_id,domain,status,created_at,verified_at FROM sites WHERE owner_uid = ? ORDER BY created_at DESC").bind(user.uid).all();
        return json({ sites: result.results || [] }, 200, origin);
      }
      if (path === "/v1/sites" && request.method === "POST") {
        if (!safeOrigin(request, env)) throw new HttpError(403, "Dashboard origin is not allowed.");
        const user = await requireUser(request, env); const body = await request.json(); const domain = normalizeDomain(body.domain);
        const siteId = rand(); const token = rand(); const stamp = now();
        try { await env.DB.prepare("INSERT INTO sites(site_id,owner_uid,owner_email,domain,status,verification_token,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)").bind(siteId,user.uid,user.email,domain,"pending",token,stamp,stamp).run(); }
        catch { throw new HttpError(409, "That domain is already registered. Remove the existing record or use its current account."); }
        return json({ site_id: siteId, domain, status: "pending", recordName: `_envizion-plugins.${domain}`, recordValue: `envizion-plugins=${token}` }, 201, origin);
      }

      const siteMatch = path.match(/^\/v1\/sites\/([a-f0-9]{32})(?:\/(verify|install|plugins))?$/);
      if (siteMatch && request.method !== "GET" || siteMatch && request.method === "GET") {
        if (!safeOrigin(request, env)) throw new HttpError(403, "Dashboard origin is not allowed.");
        const user = await requireUser(request, env); const siteId = siteMatch[1]; const operation = siteMatch[2] || "";
        const site = await ownedSite(env, user.uid, siteId);
        if (!operation && request.method === "GET") return json({ site }, 200, origin);
        if (operation === "verify" && request.method === "POST") {
          if (site.status === "verified") return json({ verified: true, domain: site.domain }, 200, origin);
          const ok = await dnsVerified(site.domain, site.verification_token);
          if (!ok) return json({ verified: false, recordName: `_envizion-plugins.${site.domain}`, recordValue: `envizion-plugins=${site.verification_token}`, message: "The DNS TXT record was not found yet." }, 200, origin);
          await env.DB.prepare("UPDATE sites SET status='verified',verified_at=?,updated_at=? WHERE site_id=?").bind(now(),now(),siteId).run();
          return json({ verified: true, domain: site.domain }, 200, origin);
        }
        if (operation === "plugins" && request.method === "GET") {
          const [enabledRows, entRows] = await Promise.all([
            env.DB.prepare("SELECT plugin_id FROM site_plugins WHERE site_id=? AND enabled=1").bind(siteId).all(),
            env.DB.prepare("SELECT plugin_id FROM entitlements WHERE owner_uid=? AND status='active'").bind(user.uid).all()
          ]);
          const entitled = new Set((entRows.results||[]).map(r=>r.plugin_id));
          for (const item of CATALOG) if (!item.envizion_entitlement) entitled.add(item.id);
          return json({ enabled:(enabledRows.results||[]).map(r=>r.plugin_id), entitled:[...entitled] },200,origin);
        }
        if (operation === "plugins" && request.method === "PUT") {
          if (site.status !== "verified") throw new HttpError(409, "Verify this domain before selecting integrations.");
          const body = await request.json(); const requested = Array.isArray(body.plugins) ? [...new Set(body.plugins.map(String))] : [];
          if (requested.some(id => !PLUGIN_IDS.has(id))) throw new HttpError(400, "The selection includes an unknown integration.");
          for (const id of requested) {
            const plugin = CATALOG.find(p=>p.id===id);
            if (!plugin.envizion_entitlement) continue;
            if (!await hasEntitlement(env,user.uid,id)) throw new HttpError(402, `Envizion access for ${plugin.name} is not active yet.`);
          }
          const batch = [];
          for (const plugin of CATALOG) batch.push(env.DB.prepare("INSERT INTO site_plugins(site_id,plugin_id,enabled,updated_at) VALUES(?,?,?,?) ON CONFLICT(site_id,plugin_id) DO UPDATE SET enabled=excluded.enabled,updated_at=excluded.updated_at").bind(siteId,plugin.id,requested.includes(plugin.id)?1:0,now()));
          await env.DB.batch(batch);
          return json({ saved:true, plugins:requested },200,origin);
        }
        if (operation === "install" && request.method === "GET") {
          if (site.status !== "verified") throw new HttpError(409, "Verify the domain before generating its installation code.");
          const code = `<script async src="${(env.PUBLIC_API_BASE || url.origin).replace(/\/$/,'')}/v1/embed.js?site=${site.site_id}"></script>`;
          return json({ domain:site.domain,siteId:site.site_id,code },200,origin);
        }
      }

      const runMatch = path.match(/^\/v1\/run\/([a-z0-9-]+)\/([A-Za-z0-9]+)$/);
      if (runMatch && request.method === "POST") {
        const pluginId = runMatch[1], action = runMatch[2]; const body = await request.json();
        if (!PLUGIN_IDS.has(pluginId)) throw new HttpError(404, "Unknown integration.");
        const site = await env.DB.prepare("SELECT * FROM sites WHERE site_id=?").bind(String(body.siteId||"")).first();
        if (!site || site.status !== "verified") throw new HttpError(403, "The website installation is not verified.");
        await checkSiteOrigin(request,site);
        if (!await enabledOnSite(env,site.site_id,pluginId)) throw new HttpError(403, "This integration is not enabled for this website.");
        const plugin = CATALOG.find(p=>p.id===pluginId);
        if (plugin.envizion_entitlement && !await hasEntitlement(env,site.owner_uid,pluginId)) throw new HttpError(402, "The Envizion integration entitlement is not active.");
        if (pluginId === "github" && action === "getPublicRepository") {
          const owner = String(body.owner||"").trim(), repo = String(body.repo||"").trim();
          if (!/^[A-Za-z0-9-]{1,39}$/.test(owner) || !/^[A-Za-z0-9_.-]{1,100}$/.test(repo)) throw new HttpError(400,"Enter a valid public repository owner and name.");
          const response = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,{headers:{"Accept":"application/vnd.github+json","User-Agent":"Envizion-Plugins"}});
          const data = await response.json().catch(()=>({}));
          if (!response.ok) throw new HttpError(response.status===404?404:502,data.message||"GitHub did not return repository information.");
          await env.DB.prepare("INSERT INTO usage_log(site_id,plugin_id,action,created_at) VALUES(?,?,?,?)").bind(site.site_id,pluginId,action,now()).run();
          return json({repository:{name:data.full_name,description:data.description,html_url:data.html_url,stars:data.stargazers_count,forks:data.forks,language:data.language,default_branch:data.default_branch,updated_at:data.updated_at}},200,origin);
        }
        throw new HttpError(501, "This connector action is not implemented in this starter. Use its official provider link or add an authorised adapter.");
      }

      if (path === "/v1/checkout" && request.method === "POST") {
        if (!safeOrigin(request, env)) throw new HttpError(403, "Dashboard origin is not allowed.");
        const user = await requireUser(request, env); const body = await request.json(); const pluginId=String(body.pluginId||"");
        if (!PLUGIN_IDS.has(pluginId)) throw new HttpError(400,"Unknown integration.");
        const plugin=CATALOG.find(p=>p.id===pluginId); if(!plugin.envizion_entitlement) throw new HttpError(400,"This item is a free official link, not a paid Envizion integration.");
        const link=paymentLink(env,pluginId); if(!link) throw new HttpError(503,"The Envizion payment link for this integration has not been configured.");
        const claimId=rand(); const stamp=now(); const siteId=String(body.siteId||"");
        if(siteId) await ownedSite(env,user.uid,siteId);
        await env.DB.prepare("INSERT INTO payment_claims(claim_id,owner_uid,owner_email,plugin_id,site_id,status,created_at) VALUES(?,?,?,?,?,'pending',?)").bind(claimId,user.uid,user.email,pluginId,siteId||null,stamp).run();
        const checkout=new URL(link); checkout.searchParams.set("client_reference_id",claimId);
        return json({checkoutUrl:checkout.toString(),claimId,status:"pending_manual_review",notice:"After checkout, access stays pending until an administrator confirms payment and grants the Envizion entitlement."},200,origin);
      }

      if (path === "/v1/admin/grant" && request.method === "POST") {
        if (!safeOrigin(request, env)) throw new HttpError(403, "Dashboard origin is not allowed.");
        const admin=await requireUser(request,env); if(!env.ADMIN_UID || admin.uid!==env.ADMIN_UID) throw new HttpError(403,"Administrator access required.");
        const body=await request.json(); const claimId=String(body.claimId||""); const claim=await env.DB.prepare("SELECT * FROM payment_claims WHERE claim_id=? AND status='pending'").bind(claimId).first();
        if(!claim) throw new HttpError(404,"Pending payment claim not found.");
        await env.DB.batch([
          env.DB.prepare("UPDATE payment_claims SET status='approved',reviewed_at=?,reviewed_by=? WHERE claim_id=?").bind(now(),admin.uid,claimId),
          env.DB.prepare("INSERT INTO entitlements(owner_uid,plugin_id,status,activated_at,updated_at) VALUES(?,?,'active',?,?) ON CONFLICT(owner_uid,plugin_id) DO UPDATE SET status='active',activated_at=excluded.activated_at,updated_at=excluded.updated_at").bind(claim.owner_uid,claim.plugin_id,now(),now())
        ]);
        return json({granted:true,ownerUid:claim.owner_uid,pluginId:claim.plugin_id},200,origin);
      }

      return json({error:"not_found",message:"Endpoint not found."},404,origin);
    } catch (error) {
      const status=error instanceof HttpError?error.status:500;
      return json({error:status===500?"server_error":"request_error",message:status===500?"The request could not be completed.":error.message},status,origin);
    }
  }
};
