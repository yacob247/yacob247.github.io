import { assessRuntime } from "../modules/resource-governor.js";
import { mergeFirewallPolicy } from "../modules/behavior-firewall.js";
import { validateSnapshot, MAX_SNAPSHOTS, safePageUrl, linkMatchesPage } from "../modules/archive-engine.js";
import { normalizePrice, comparePrice, priceKey } from "../modules/price-integrity.js";
import { attestationReadiness } from "../modules/attestation.js";

const CONFIG_KEY = "bastConfig", SNAPSHOTS_KEY = "bastSnapshots";
const PRICES_KEY = "bastPrices", FAILURES_KEY = "bastFailures";
const runtimeByTab = new Map(), priceCandidates = new Map(), pendingNavigation = new Map();
const defaults = { enabled: true, sites: {} };

async function getConfig() {
  const data = await chrome.storage.local.get(CONFIG_KEY);
  return data[CONFIG_KEY] || structuredClone(defaults);
}
async function getSiteSettings(origin) {
  const config = await getConfig(), site = config.sites?.[origin] || {};
  return { enabled: site.enabled === true, firewall: mergeFirewallPolicy(site.firewall || {}) };
}
async function saveSiteSettings(origin, settings) {
  const config = await getConfig(); config.sites ||= {};
  config.sites[origin] = { enabled: settings.enabled === true, firewall: mergeFirewallPolicy(settings.firewall || {}) };
  await chrome.storage.local.set({ [CONFIG_KEY]: config });
  return config.sites[origin];
}
function cleanUrl(value) { return safePageUrl(value) || ""; }
async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return tab || null;
}
async function listSnapshots() {
  const data = await chrome.storage.local.get(SNAPSHOTS_KEY);
  return (data[SNAPSHOTS_KEY] || []).map(({id,title,url,createdAt,bytes,links}) =>
    ({id,title,url,createdAt,bytes,links:Array.isArray(links)?links.length:0}));
}
async function listPrices() {
  const data = await chrome.storage.local.get(PRICES_KEY);
  return (data[PRICES_KEY] || []).slice(-40).reverse();
}
async function getDashboard() {
  const tab = await activeTab();
  const origin = (() => { try { return new URL(tab?.url || "").origin; } catch { return ""; } })();
  const settings = origin ? await getSiteSettings(origin) : {enabled:false,firewall:{}};
  const failureData = await chrome.storage.local.get(FAILURES_KEY);
  return {
    tab: tab ? {id:tab.id,title:tab.title||"",url:tab.url||"",origin} : null,
    settings, metrics:tab?.id!=null?runtimeByTab.get(tab.id)||null:null,
    candidate:tab?.id!=null?priceCandidates.get(tab.id)||null:null,
    snapshots:await listSnapshots(), prices:await listPrices(),
    failures:(failureData[FAILURES_KEY]||[]).slice(-12).reverse(),
    attestation:attestationReadiness()
  };
}
async function captureActivePage() {
  const tab = await activeTab();
  if (!tab?.id || !/^https?:/.test(tab.url||"")) throw new Error("Open a normal HTTP/HTTPS website first.");
  const result = await chrome.tabs.sendMessage(tab.id,{type:"BAST_CAPTURE_PAGE"});
  if (!result?.html) throw new Error(result?.error||"The page could not be captured.");
  const check = validateSnapshot(result);
  if (!check.ok) throw new Error(check.reason);
  const data = await chrome.storage.local.get(SNAPSHOTS_KEY), snapshots = data[SNAPSHOTS_KEY]||[];
  const record = {
    id:crypto.randomUUID(), title:String(result.title||"Saved page").slice(0,180),
    url:check.url, createdAt:Date.now(), html:result.html,
    links:Array.isArray(result.links)?result.links.slice(0,400):[],
    bytes:new Blob([result.html]).size
  };
  snapshots.push(record);
  while(snapshots.length>MAX_SNAPSHOTS) snapshots.shift();
  await chrome.storage.local.set({[SNAPSHOTS_KEY]:snapshots});
  return {id:record.id,title:record.title,bytes:record.bytes,url:record.url};
}
async function savePrice(payload) {
  const tab=await activeTab(), origin=(()=>{try{return new URL(tab?.url||"").origin}catch{return ""}})();
  if(!origin) throw new Error("Open a normal website before recording a price.");
  const amount=normalizePrice(payload?.amount), label=String(payload?.label||"").trim().slice(0,120);
  const currency=String(payload?.currency||"AUD").toUpperCase().slice(0,3);
  if(amount===null||!label) throw new Error("Enter an item name and a valid non-negative price.");
  const candidate=tab?.id!=null?priceCandidates.get(tab.id):null;
  const key=priceKey(origin,label,currency);
  const data=await chrome.storage.local.get(PRICES_KEY), prices=data[PRICES_KEY]||[];
  const previous=[...prices].reverse().find(item=>item.key===key);
  const record={
    id:crypto.randomUUID(),key,origin,page:cleanUrl(tab.url),pageTitle:String(tab.title||"").slice(0,180),
    label,amount,currency,capturedText:String(candidate?.text||"").slice(0,180),
    createdAt:Date.now(),comparison:previous?comparePrice(previous.amount,amount):null
  };
  prices.push(record); await chrome.storage.local.set({[PRICES_KEY]:prices.slice(-500)});
  return record;
}
async function openSnapshot(id) {
  const data=await chrome.storage.local.get(SNAPSHOTS_KEY);
  if(!(data[SNAPSHOTS_KEY]||[]).some(item=>item.id===id)) throw new Error("That local snapshot is no longer available.");
  await chrome.tabs.create({url:chrome.runtime.getURL("ui/archive-viewer.html")+"?id="+encodeURIComponent(id)});
  return {opened:true};
}

async function handleMessage(message,sender) {
  switch(message?.type) {
    case "BAST_GET_SITE_CONFIG": return {settings:await getSiteSettings(String(message.origin||""))};
    case "BAST_PAGE_READY": return {ok:true};
    case "BAST_RUNTIME_METRICS": {
      const tabId=sender?.tab?.id; if(tabId==null)return {ok:false};
      const assessment=assessRuntime(message.metrics||{});
      runtimeByTab.set(tabId,{...assessment,updatedAt:Date.now(),url:cleanUrl(sender.tab.url||"")});
      return {ok:true,assessment};
    }
    case "BAST_NAVIGATION_INTENT": {
      const tabId=sender?.tab?.id;
      if(tabId!=null)pendingNavigation.set(tabId,cleanUrl(message.url));
      return {ok:true};
    }
    case "BAST_HISTORY_PRESSURE": return {ok:true};
    case "BAST_PRICE_CANDIDATE": {
      const tabId=sender?.tab?.id;
      if(tabId!=null)priceCandidates.set(tabId,{text:String(message.text||"").slice(0,180),tag:String(message.tag||"").slice(0,50),capturedAt:Date.now()});
      return {ok:true};
    }
    case "BAST_GET_DASHBOARD": return await getDashboard();
    case "BAST_TOGGLE_SITE": {
      const tab=await activeTab(), origin=(()=>{try{return new URL(tab?.url||"").origin}catch{return ""}})();
      if(!origin)throw new Error("This page cannot be controlled by BAST.");
      const old=await getSiteSettings(origin);
      const next={enabled:!old.enabled,firewall:old.enabled?mergeFirewallPolicy({}):{
        normalizeScroll:true,restoreContextMenu:true,restoreCopy:true,restoreSelection:true}};
      const settings=await saveSiteSettings(origin,next);
      if(tab.id!=null)await chrome.tabs.sendMessage(tab.id,{type:"BAST_APPLY_SETTINGS",settings}).catch(()=>{});
      return {settings};
    }
    case "BAST_SET_FIREWALL": {
      const tab=await activeTab(), origin=(()=>{try{return new URL(tab?.url||"").origin}catch{return ""}})();
      if(!origin)throw new Error("This page cannot be controlled by BAST.");
      const old=await getSiteSettings(origin);
      const settings=await saveSiteSettings(origin,{enabled:old.enabled,firewall:mergeFirewallPolicy(message.firewall||{})});
      if(tab.id!=null)await chrome.tabs.sendMessage(tab.id,{type:"BAST_APPLY_SETTINGS",settings}).catch(()=>{});
      return {settings};
    }
    case "BAST_CAPTURE_ACTIVE": return await captureActivePage();
    case "BAST_OPEN_SNAPSHOT": return await openSnapshot(String(message.id||""));
    case "BAST_GET_SNAPSHOT": {
      const data=await chrome.storage.local.get(SNAPSHOTS_KEY);
      const item=(data[SNAPSHOTS_KEY]||[]).find(snapshot=>snapshot.id===String(message.id||""));
      if(!item)throw new Error("Snapshot not found.");
      return {id:item.id,title:item.title,url:item.url,createdAt:item.createdAt,html:item.html};
    }
    case "BAST_PICK_PRICE": {
      const tab=await activeTab();
      if(!tab?.id||!/^https?:/.test(tab.url||""))throw new Error("Open a normal website first.");
      priceCandidates.delete(tab.id);
      await chrome.tabs.sendMessage(tab.id,{type:"BAST_START_PRICE_PICKER"});
      return {started:true};
    }
    case "BAST_SAVE_PRICE": return await savePrice(message.payload||{});
    case "BAST_DISCARD_ACTIVE_TAB": {
      const tab=await activeTab(); if(!tab?.id)throw new Error("No active tab.");
      const replacement=await chrome.tabs.create({url:"about:blank",active:true});
      try {
        const discarded=await chrome.tabs.discard(tab.id);
        if(!discarded)throw new Error("The browser declined the discard request.");
      } catch(error) {
        await chrome.tabs.remove(replacement.id).catch(()=>{});
        throw new Error(error?.message||"The browser could not discard this tab.");
      }
      return {discarded:true,replacementTabId:replacement.id};
    }
    default: return {ok:false,reason:"Unknown BAST message."};
  }
}
chrome.runtime.onMessage.addListener((message,sender,sendResponse)=>{
  handleMessage(message,sender)
    .then(result=>sendResponse({ok:true,result}))
    .catch(error=>sendResponse({ok:false,error:error?.message||"BAST operation failed."}));
  return true;
});

chrome.webNavigation.onErrorOccurred.addListener(async details=>{
  if(details.frameId!==0)return;
  const failedUrl=cleanUrl(details.url), intendedUrl=pendingNavigation.get(details.tabId)||failedUrl;
  pendingNavigation.delete(details.tabId);
  const [snapshotData,failureData]=await Promise.all([
    chrome.storage.local.get(SNAPSHOTS_KEY),chrome.storage.local.get(FAILURES_KEY)
  ]);
  const snapshots=snapshotData[SNAPSHOTS_KEY]||[];
  const match=snapshots.find(snapshot=>(snapshot.links||[]).some(link=>linkMatchesPage(link,intendedUrl)));
  const failures=failureData[FAILURES_KEY]||[];
  failures.push({url:intendedUrl,error:String(details.error||"Navigation failed").slice(0,100),
    createdAt:Date.now(),snapshotId:match?.id||null,snapshotTitle:match?.title||null});
  await chrome.storage.local.set({[FAILURES_KEY]:failures.slice(-50)});
});
chrome.tabs.onRemoved.addListener(tabId=>{
  runtimeByTab.delete(tabId);priceCandidates.delete(tabId);pendingNavigation.delete(tabId);
});
chrome.runtime.onInstalled.addListener(async()=>{
  const data=await chrome.storage.local.get(CONFIG_KEY);
  if(!data[CONFIG_KEY])await chrome.storage.local.set({[CONFIG_KEY]:defaults});
});
