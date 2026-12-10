/* Firebase synchronisation and API tool settings. */
/* ===== firebase sync ===== */
(()=>{
const FB={apiKey:"AIzaSyDLeM4MrsA1Q8zq7_QcQfTJKk049vOVOO4",authDomain:"envizionwork.firebaseapp.com",databaseURL:"https://envizionwork-default-rtdb.firebaseio.com",projectId:"envizionwork",storageBucket:"envizionwork.firebasestorage.app",messagingSenderId:"706251024837",appId:"1:706251024837:web:4c931733d3a9f430a703ac",measurementId:"G-9CL929H67Z"};
const E=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const enc=s=>btoa(unescape(encodeURIComponent(s))),dec=s=>decodeURIComponent(escape(atob(s)));
const tm=p=>Promise.race([p,new Promise((_,j)=>setTimeout(()=>j(new Error("Firebase took too long")),8000))]);
const copy=t=>navigator.clipboard.writeText(t);
const save=(name,text)=>{const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([text],{type:"text/javascript"}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);};
let dbP=null;
const loadFB=()=>dbP||(dbP=new Promise((ok,no)=>{
  const add=u=>new Promise((r,j)=>{const e=document.createElement("script");e.src=u;e.onload=r;e.onerror=()=>j(new Error("Could not load Firebase"));document.head.append(e);});
  const B="https://www.gstatic.com/firebasejs/10.12.2/";
  add(B+"firebase-app-compat.js").then(()=>add(B+"firebase-database-compat.js")).then(()=>{if(!firebase.apps.length)firebase.initializeApp(FB);ok(firebase.database());}).catch(e=>{dbP=null;no(e);});
}));
const TOOLS=[
 {id:"vocal",name:"Vocal separator",file:"vocal-separator.js"},
 {id:"image",name:"Image generator",file:"image-tools.js",extra:'export const engineUrl="https://pub-406a7f3fa4d44f41b5317520aa1aaf4a.r2.dev/NanoDiffuser/runtime/nanodiffuser-engine.js?v=parallel3";\n'},
 {id:"search",name:"Web search endpoints",file:"search-endpoints-reference.js"},
 {id:"python",name:"Python (Pyodide)",code:'export async function loadPython(){const m=await import("https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.mjs");return m.loadPyodide();}\n'}
];
const LK="sx.keys",getMine=()=>{try{return JSON.parse(localStorage.getItem(LK)||"[]")}catch(_){return[]}};
const setMine=l=>{try{localStorage.setItem(LK,JSON.stringify(l))}catch(_){try{localStorage.setItem(LK,JSON.stringify(l.map(r=>({...r,bundle:""}))))}catch(__){}}};
const SCRIPT='function doPost(e){\n  var d = JSON.parse(e.postData.contents);\n  SpreadsheetApp.getActiveSheet().appendRow([new Date(), d.name, d.message]);\n  return ContentService.createTextOutput("ok");\n}';
const NAV=[["account","Account"],["general","General"],["image","Image generator"],["audio","Audio and voice"],0,["projects","Projects"],["knowledge","Knowledge"],["skills","Skills"],["tasks","Tasks"],["explore","Scenario lab"],0,["api","API keys"],["load","Load API"],["messages","Messages"],["data","Data and privacy"]];
window.__sxBuild=(panel,data,saveData)=>{
  panel.classList.add("sx");
  let tab=panel.dataset.tab;if(!NAV.some(n=>n&&n[0]===tab))tab=panel.dataset.tab="account";
  const old={};panel.querySelectorAll(":scope>.env-section").forEach(s=>old[s.dataset.section]=s);
  const closeBtn=panel.querySelector(".env-close");
  const B={general:[],image:[],audio:[],data:[]};let cur="general";
  [...old.controls.children].forEach(n=>{
    if(n.tagName==="H3")return;
    if(n.tagName==="H4"){cur=/Image/.test(n.textContent)?"image":"audio";if(cur==="image")return;}
    else if(n.querySelector&&n.querySelector("#env-large")){B.general.push(n);cur="data";return;}
    B[cur].push(n);
  });
  const mk=(id,html,title,nodes)=>{const s=document.createElement("section");s.className="env-section";s.dataset.section=id;if(html)s.innerHTML=html;else{const h=document.createElement("h3");h.textContent=title;s.append(h,...nodes);}return s;};
  const pr=data.prefs.profile||(data.prefs.profile={});
  const ini=()=>E((pr.nick||pr.name||"?")[0].toUpperCase());
  const WORK=["Select","Student","Developer","Designer","Writer","Researcher","Business","Other"];
  const account=mk("account",`<h3>Profile</h3>
<div class="sx-row"><div>Profile photo<small>Shows your first initial</small></div><div class="sx-av" id="sx-av">${ini()}</div></div>
<div class="sx-row"><label for="sx-name">Full name</label><input id="sx-name" type="text" value="${E(pr.name)}"></div>
<div class="sx-row"><label for="sx-nick">What should the AI call you?</label><input id="sx-nick" type="text" value="${E(pr.nick)}"></div>
<div class="sx-row"><label for="sx-work">What best describes your work?</label><select id="sx-work">${WORK.map(w=>`<option ${pr.work===w?"selected":""}>${w}</option>`).join("")}</select></div>
<h4>This device</h4><div class="sx-row"><div>Saved on this browser<small>Profile and settings stay on this device</small></div></div>`);
  const api=mk("api",`<h3>API keys</h3><p class="env-muted">An API key works like a password: it lets someone else’s app use your tools without ever seeing your code. Pick the tools, generate a key, and you get one bundle string holding all of them. Paste it into Load API to split it back into separate tools.</p>
<h4>Tools to include</h4>${TOOLS.map(t=>`<label><input type="checkbox" class="sx-pick" value="${t.id}" checked> ${t.name}</label>`).join("")}
<div class="sx-row"><label for="sx-kname">Key name</label><input id="sx-kname" type="text" placeholder="e.g. Friends pack"></div>
<p><button class="env-action env-primary" id="sx-gen" type="button">Generate API key</button></p><p class="env-muted" id="sx-gstat"></p>
<h4>Your keys</h4><div id="sx-klist"></div>`);
  const load=mk("load",`<h3>Load API</h3><p class="env-muted">Paste a bundle (starts with EVZ1.) or an API key (starts with evz_). Each tool is split into its own file.</p>
<textarea id="sx-paste" class="sx-code" placeholder="Paste your bundle or key here"></textarea>
<p><button class="env-action env-primary" id="sx-split" type="button">Split into tools</button><button class="env-action" id="sx-dlall" type="button" hidden>Download all</button></p><p class="env-muted" id="sx-lstat"></p><div id="sx-lout"></div>`);
  const msg=mk("messages",`<h3>Messages</h3><p class="env-muted">Send messages from this app into a Google Sheet using a free Google Apps Script. Five steps, about two minutes.</p>
<div class="env-item"><strong>1. Make a sheet.</strong> Go to sheets.new.<br><strong>2. Open the editor.</strong> In the sheet, choose Extensions, then Apps Script.<br><strong>3. Paste this code</strong> over what’s there and press Save.<br><strong>4. Deploy.</strong> Press Deploy, New deployment, type Web app. Set “Execute as” to Me and “Who has access” to Anyone.<br><strong>5. Copy the Web app URL</strong> it gives you and paste it below.</div>
<textarea class="sx-code" readonly>${E(SCRIPT)}</textarea><p><button class="env-action" id="sx-cpscript" type="button">Copy code</button></p>
<div class="sx-row"><label for="sx-url">Web app URL</label><input id="sx-url" type="text" placeholder="https://script.google.com/macros/s/…/exec" value="${E(data.prefs.appsScriptUrl)}"></div>
<p><button class="env-action env-primary" id="sx-test" type="button">Send test message</button></p><p class="env-muted" id="sx-mstat"></p>`);
  const main=document.createElement("div");main.className="sx-main";
  main.append(account,mk("general",0,"General",B.general),mk("image",0,"Image generator",B.image),mk("audio",0,"Audio and voice",B.audio),old.projects,old.knowledge,old.skills,old.tasks,old.explore,api,load,msg,mk("data",0,"Data and privacy",B.data));
  main.querySelectorAll(".env-section").forEach(s=>s.classList.toggle("on",s.dataset.section===tab));
  const side=document.createElement("div");side.className="sx-side";
  side.innerHTML=`<input type="search" placeholder="Search settings" aria-label="Search settings"><nav aria-label="Settings sections">${NAV.map(n=>n?`<button type="button" data-tab="${n[0]}" class="${n[0]===tab?"on":""}">${n[1]}</button>`:"<hr>").join("")}</nav>`;
  side.querySelector("input").oninput=e=>{const q=e.target.value.toLowerCase();side.querySelectorAll("nav button").forEach(b=>b.hidden=!b.textContent.toLowerCase().includes(q));};
  const head=document.createElement("header");head.className="sx-head";head.innerHTML="<h2>Settings</h2>";head.append(closeBtn);
  panel.replaceChildren(head,side,main);
  const $=s=>panel.querySelector(s);
  const upd=()=>{pr.name=$("#sx-name").value;pr.nick=$("#sx-nick").value;pr.work=$("#sx-work").value;saveData();$("#sx-av").textContent=ini();};
  ["#sx-name","#sx-nick","#sx-work"].forEach(s=>$(s).addEventListener("input",upd));
  // API keys
  const list=$("#sx-klist");
  const drawKeys=()=>{const m=getMine();list.innerHTML=m.length?m.map((r,i)=>`<div class="env-item"><strong>${E(r.name)}</strong><div class="env-muted">${E(r.key)}<br>${r.tools.length} tools · ${new Date(r.made).toLocaleString()}</div><button class="env-action" data-k="key" data-i="${i}">Copy key</button><button class="env-action" data-k="bundle" data-i="${i}">Copy bundle</button><button class="env-action" data-k="del" data-i="${i}">Delete</button></div>`).join(""):'<p class="env-muted">No keys yet. Generate one above.</p>';};
  drawKeys();
  list.onclick=async e=>{const b=e.target.closest("[data-k]");if(!b)return;const m=getMine(),r=m[+b.dataset.i],st=$("#sx-gstat");
    if(b.dataset.k==="key"){copy(r.key);st.textContent="Key copied.";}
    if(b.dataset.k==="bundle"){try{const t=r.bundle||(await tm((await loadFB()).ref("apis/"+r.key+"/bundle").get())).val();copy(t);st.textContent="Bundle copied.";}catch(x){st.textContent="Could not get the bundle: "+x.message;}}
    if(b.dataset.k==="del"&&confirm("Delete this key?")){m.splice(+b.dataset.i,1);setMine(m);loadFB().then(d=>d.ref("apis/"+r.key).remove()).catch(()=>{});drawKeys();}};
  $("#sx-gen").onclick=async()=>{
    const ids=[...panel.querySelectorAll(".sx-pick:checked")].map(x=>x.value),st=$("#sx-gstat");
    if(!ids.length){st.textContent="Pick at least one tool.";return;}
    st.textContent="Collecting tool code…";const tools={};
    for(const t of TOOLS.filter(t=>ids.includes(t.id))){let c=t.code||"";if(t.file){try{const r=await fetch(t.file);if(!r.ok)throw 0;c=(t.extra||"")+await r.text();}catch(_){c=`// ${t.file} was not found beside index.html when this key was made.\n`+(t.extra||"");}}tools[t.id]={name:t.name,code:c};}
    const key="evz_"+[...crypto.getRandomValues(new Uint8Array(16))].map(b=>b.toString(16).padStart(2,"0")).join("");
    const name=$("#sx-kname").value.trim()||"Untitled key",made=Date.now(),bundle="EVZ1."+enc(JSON.stringify({key,name,made,tools}));
    let where="Saved on this device only. Firebase couldn’t be reached.";
    try{await tm((await loadFB()).ref("apis/"+key).set({name,made,tools:ids,bundle}));where="Saved to Firebase and on this device.";}catch(x){where+=" ("+x.message+")";}
    const m=getMine();m.unshift({key,name,made,tools:ids,bundle});setMine(m);drawKeys();st.textContent="Key created. "+where;};
  // Load API
  let loaded=[];const lout=$("#sx-lout"),lst=$("#sx-lstat"),dlall=$("#sx-dlall");
  $("#sx-split").onclick=async()=>{let v=$("#sx-paste").value.trim();
    try{if(/^evz_/.test(v)){lst.textContent="Looking up key…";const s=await tm((await loadFB()).ref("apis/"+v+"/bundle").get());if(!s.exists())throw new Error("That key wasn’t found.");v=s.val();}
      if(!v.startsWith("EVZ1."))throw new Error("That isn’t a bundle or key. Bundles start with EVZ1.");
      const o=JSON.parse(dec(v.slice(5)));loaded=Object.entries(o.tools);
      lout.innerHTML=loaded.map(([id,t],i)=>`<div class="env-item"><strong>${E(t.name)}</strong><div class="env-muted">${E(id)}.js · ${(t.code.length/1024).toFixed(1)} KB</div><button class="env-action" data-c="${i}">Copy</button><button class="env-action" data-d="${i}">Download</button></div>`).join("");
      lst.textContent=`Split into ${loaded.length} tools from “${o.name}”.`;dlall.hidden=false;
    }catch(x){lst.textContent=x.message||"Couldn’t read that.";}};
  lout.onclick=e=>{const c=e.target.closest("[data-c]"),d=e.target.closest("[data-d]");if(c)copy(loaded[+c.dataset.c][1].code);if(d){const[id,t]=loaded[+d.dataset.d];save(id+".js",t.code);}};
  dlall.onclick=()=>loaded.forEach(([id,t])=>save(id+".js",t.code));
  // Messages
  $("#sx-cpscript").onclick=()=>copy(SCRIPT);
  $("#sx-url").oninput=e=>{data.prefs.appsScriptUrl=e.target.value.trim();saveData();};
  $("#sx-test").onclick=async()=>{const u=data.prefs.appsScriptUrl,st=$("#sx-mstat");if(!/^https:\/\/script\.google\.com\//.test(u||"")){st.textContent="Paste your Web app URL first. It starts with https://script.google.com/";return;}
    try{await fetch(u,{method:"POST",mode:"no-cors",body:JSON.stringify({name:pr.nick||pr.name||"Test",message:"Hello from my app"})});st.textContent="Sent. Check your sheet for a new row.";}catch(x){st.textContent="Couldn’t send: "+x.message;}};
};
})();
