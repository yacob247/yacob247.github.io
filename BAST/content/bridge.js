(() => {
  if (window.__BAST_CONTENT_BRIDGE__) return;
  window.__BAST_CONTENT_BRIDGE__ = true;
  let settings={enabled:false,firewall:{}}, longTaskMs=0, thirdParty=new Set();
  let historyPressureCount=0, pricePickerActive=false, activeBanner=null, lastReport=0;

  const send=(type,payload={})=>chrome.runtime.sendMessage({type,...payload}).catch(()=>undefined);
  function installPageBridge() {
    try {
      const script=document.createElement("script");
      script.src=chrome.runtime.getURL("content/page-bridge.js");script.async=false;
      const parent=document.documentElement||document.head;
      if(parent){script.onload=()=>script.remove();script.onerror=()=>script.remove();parent.appendChild(script);}
    } catch { /* Page CSP or browser policy may reject the optional observer. */ }
  }
  function applySettings(next) {
    settings=next||{enabled:false,firewall:{}};
    document.getElementById("__bast_protection_style__")?.remove();
    if(!settings.enabled)return;
    if(settings.firewall?.normalizeScroll || settings.firewall?.restoreSelection) {
      const style=document.createElement("style");
      style.id="__bast_protection_style__";
      const rules=[];
      if(settings.firewall?.normalizeScroll)rules.push("html,body{scroll-behavior:auto!important;overscroll-behavior-y:auto!important}");
      if(settings.firewall?.restoreSelection)rules.push("body,body *:not(input):not(textarea):not(select):not(button){user-select:text!important;-webkit-user-select:text!important}");
      style.textContent=rules.join(" ");
      (document.documentElement||document.head)?.appendChild(style);
    }
  }
  function restorePageControl(event) {
    if(!settings.enabled)return;
    const p=settings.firewall||{};
    const active=(event.type==="contextmenu"&&p.restoreContextMenu)||
      ((event.type==="copy"||event.type==="cut")&&p.restoreCopy)||
      (event.type==="selectstart"&&p.restoreSelection);
    if(active)event.stopImmediatePropagation();
  }
  for(const name of ["contextmenu","copy","cut","selectstart"])document.addEventListener(name,restorePageControl,true);

  document.addEventListener("click",event=>{
    if(pricePickerActive)return;
    const link=event.target?.closest?.("a[href]");
    if(link?.href&&/^https?:/.test(link.href))send("BAST_NAVIGATION_INTENT",{url:link.href});
  },true);

  window.addEventListener("bast:history-pressure",event=>{
    historyPressureCount=Number(event.detail?.count)||historyPressureCount+1;
    send("BAST_HISTORY_PRESSURE",{count:historyPressureCount});
    window.dispatchEvent(new CustomEvent("bast:status",{detail:{historyPressureCount,origin:location.origin}}));
  });

  function clearPicker() { activeBanner?.remove();activeBanner=null;pricePickerActive=false; }
  function startPicker() {
    clearPicker();pricePickerActive=true;
    const banner=document.createElement("div");
    banner.textContent="BAST: click the visible price or item text · Esc cancels";
    banner.style.cssText="position:fixed;z-index:2147483647;top:12px;left:50%;transform:translateX(-50%);background:#172033;color:#fff;padding:10px 14px;border-radius:9px;font:13px system-ui;box-shadow:0 4px 20px #0005;pointer-events:none";
    document.documentElement.appendChild(banner);activeBanner=banner;
  }
  document.addEventListener("keydown",event=>{if(pricePickerActive&&event.key==="Escape")clearPicker();},true);
  document.addEventListener("click",event=>{
    if(!pricePickerActive)return;
    const target=event.target instanceof Element?event.target:null;
    if(!target||activeBanner?.contains(target))return;
    event.preventDefault();event.stopImmediatePropagation();
    const text=String(target.innerText||target.textContent||"").trim().replace(/\s+/g," ").slice(0,180);
    clearPicker();
    if(text)send("BAST_PRICE_CANDIDATE",{text,tag:target.tagName.toLowerCase()});
    window.dispatchEvent(new CustomEvent("bast:price-candidate",{detail:{text}}));
  },true);

  function reportMetrics() {
    if(Date.now()-lastReport<12000)return;
    lastReport=Date.now();
    const metrics={
      longTaskMs:Math.round(longTaskMs),
      heapBytes:performance.memory?.usedJSHeapSize||0,
      domNodes:document.getElementsByTagName("*").length,
      thirdPartyOrigins:thirdParty.size
    };
    send("BAST_RUNTIME_METRICS",{metrics});
    window.dispatchEvent(new CustomEvent("bast:runtime",{detail:{origin:location.origin,metrics}}));
    longTaskMs=0;
  }
  try {
    if("PerformanceObserver"in window) {
      new PerformanceObserver(list=>{for(const e of list.getEntries())longTaskMs+=Math.max(0,e.duration||0);})
        .observe({type:"longtask",buffered:true});
      new PerformanceObserver(list=>{
        for(const e of list.getEntries())try{
          const origin=new URL(e.name).origin;if(origin!==location.origin)thirdParty.add(origin);
        }catch{}
      }).observe({type:"resource",buffered:true});
    }
  } catch { /* Performance entry types vary by browser. */ }

  chrome.runtime.onMessage.addListener((message,_sender,sendResponse)=>{
    if(message?.type==="BAST_APPLY_SETTINGS"){applySettings(message.settings);sendResponse({ok:true});return;}
    if(message?.type==="BAST_START_PRICE_PICKER"){startPicker();sendResponse({ok:true});return;}
    if(message?.type==="BAST_CAPTURE_PAGE") {
      try {
        const clone=document.documentElement.cloneNode(true);
        clone.querySelectorAll("script,style,link,iframe,frame,object,embed,form,input,textarea,select,button,meta[http-equiv],base,noscript").forEach(n=>n.remove());
        clone.querySelectorAll("[hidden],[aria-hidden='true']").forEach(n=>n.remove());
        clone.querySelectorAll("*").forEach(node=>{
          for(const attr of [...node.attributes]) {
            const name=attr.name.toLowerCase();
            if(name.startsWith("on")||name==="style"||name==="srcdoc"||name==="srcset"||name==="value"||name.startsWith("data-"))node.removeAttribute(attr.name);
          }
          if(node.hasAttribute("src"))node.removeAttribute("src");
          if(["IMAGE","USE","VIDEO","AUDIO","SOURCE","IMG"].includes(node.tagName))node.removeAttribute("href");
          if(node.hasAttribute("href")) {
            const value=node.getAttribute("href")||"";
            if(/^\s*(javascript|data|vbscript):/i.test(value))node.removeAttribute("href");
            else if(value&&!value.startsWith("#"))try{
              const safe=new URL(value,location.href);
              if(!["http:","https:"].includes(safe.protocol))throw new Error("unsafe link");
              safe.username="";safe.password="";safe.search="";safe.hash="";
              node.setAttribute("href",safe.href);
            }catch{node.removeAttribute("href")}
          }
        });
        const links=[...document.querySelectorAll("a[href]")].map(a=>{
          try{const u=new URL(a.href);if(!["http:","https:"].includes(u.protocol))return "";
            u.username="";u.password="";u.search="";u.hash="";return u.href;}catch{return "";}
        }).filter(Boolean).slice(0,400);
        sendResponse({title:document.title,url:location.href,html:("<!doctype html>\n"+clone.outerHTML).slice(0,360000),links});
      } catch(error) { sendResponse({error:error?.message||"Could not prepare the page snapshot."}); }
      return true;
    }
  });

  installPageBridge();
  chrome.runtime.sendMessage({type:"BAST_GET_SITE_CONFIG",origin:location.origin})
    .then(response=>{if(response?.ok)applySettings(response.result.settings);}).catch(()=>{});
  send("BAST_PAGE_READY",{origin:location.origin});
  setInterval(reportMetrics,15000);
  setTimeout(reportMetrics,5000);
})();
