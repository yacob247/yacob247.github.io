const $=id=>document.getElementById(id);
async function call(type,extra={}){const r=await chrome.runtime.sendMessage({type,...extra});if(!r?.ok)throw new Error(r?.error||"BAST request failed.");return r.result;}
function bytes(n){if(!n)return "Unavailable";return n>=1048576?(n/1048576).toFixed(1)+" MB":Math.round(n/1024)+" KB";}
function date(n){try{return new Date(n).toLocaleString()}catch{return ""}}
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function error(e){$("status").textContent=e?.message||"Error";$("status").style.color="#ff9898";}
function records(container,items,html){container.innerHTML="";for(const item of items){const el=document.createElement("div");el.className="record";el.innerHTML=html(item);container.appendChild(el);}}
async function refresh(){
 try{
  const d=await call("BAST_GET_DASHBOARD");$("status").textContent="Connected";$("status").style.color="#86d6b1";
  $("site-title").textContent=d.tab?.title||"No ordinary website selected";$("site-origin").textContent=d.tab?.origin||"Browser-internal pages are not supported.";
  $("toggle-site").disabled=!d.tab?.origin;$("toggle-site").textContent=d.settings.enabled?"Disable protection on this site":"Enable protection on this site";
  $("site-state").textContent=d.settings.enabled?"Protections enabled for this origin.":"Protections are currently off for this origin.";
  const m=d.metrics;$("long-tasks").textContent=m?Math.round(m.signals.longTaskMs)+" ms":"—";$("heap").textContent=m?bytes(m.signals.heapBytes):"—";$("dom").textContent=m?m.signals.domNodes.toLocaleString():"—";$("third-party").textContent=m?m.signals.thirdPartyOrigins:"—";
  $("pressure").textContent=m?m.level:"Waiting";$("pressure").className="pill "+(m?.level||"");$("resource-note").textContent=m?.limitations||"Metrics appear after the page bridge reports its first sample.";
  const f=d.settings.firewall||{};$("scroll").checked=f.normalizeScroll===true;$("context").checked=f.restoreContextMenu===true;$("copy").checked=f.restoreCopy===true;$("selection").checked=f.restoreSelection===true;
  records($("snapshots"),d.snapshots,x=>"<strong>"+esc(x.title)+"</strong><small>"+esc(x.url)+" · "+bytes(x.bytes)+" · "+date(x.createdAt)+"</small><button data-open='"+esc(x.id)+"'>Open saved copy</button>");
  records($("failures"),d.failures.filter(x=>x.snapshotId),x=>"<strong>Failed link has a matching local copy</strong><small>"+esc(x.url)+" · "+esc(x.error)+"</small><button data-open='"+esc(x.snapshotId)+"'>Open recovery snapshot</button>");
  records($("prices"),d.prices.slice(0,8),x=>{const c=x.comparison?" · "+esc(x.comparison.direction)+" "+Math.abs(x.comparison.delta).toFixed(2)+" "+esc(x.currency):" · first observation";return "<strong>"+esc(x.label)+" — "+esc(x.currency)+" "+Number(x.amount).toFixed(2)+"</strong><small>"+esc(x.origin)+c+" · "+date(x.createdAt)+"</small>";});
  if(d.candidate?.text){$("candidate").textContent="Selected page text: "+d.candidate.text;if(!$("item-label").value)$("item-label").value=d.candidate.text.slice(0,120);}
  $("attestation-title").textContent="Integration required";$("attestation-note").textContent=d.attestation.reason+" No CAPTCHA or anti-abuse checks are bypassed.";
 }catch(e){error(e);}
}
$("toggle-site").addEventListener("click",async()=>{try{await call("BAST_TOGGLE_SITE");await refresh()}catch(e){error(e)}});
$("save-firewall").addEventListener("click",async()=>{try{await call("BAST_SET_FIREWALL",{firewall:{normalizeScroll:$("scroll").checked,restoreContextMenu:$("context").checked,restoreCopy:$("copy").checked,restoreSelection:$("selection").checked}});await refresh()}catch(e){error(e)}});
$("capture").addEventListener("click",async()=>{try{const r=await call("BAST_CAPTURE_ACTIVE");$("site-state").textContent=r.title+" saved locally ("+bytes(r.bytes)+").";await refresh()}catch(e){error(e)}});
$("pick-price").addEventListener("click",async()=>{try{await call("BAST_PICK_PRICE");$("candidate").textContent="Picker active. Return to the page and click a visible price or item label.";$("status").textContent="Select a page element"}catch(e){error(e)}});
$("price-form").addEventListener("submit",async e=>{e.preventDefault();try{await call("BAST_SAVE_PRICE",{payload:{label:$("item-label").value,amount:$("amount").value,currency:$("currency").value}});$("amount").value="";await refresh()}catch(err){error(err)}});
$("discard-tab").addEventListener("click",async()=>{try{await call("BAST_DISCARD_ACTIVE_TAB");$("site-state").textContent="This page was discarded. Reopening its tab reloads the website."}catch(e){error(e)}});
document.addEventListener("click",async e=>{const b=e.target.closest("[data-open]");if(!b)return;try{await call("BAST_OPEN_SNAPSHOT",{id:b.dataset.open})}catch(err){error(err)}});
refresh();
