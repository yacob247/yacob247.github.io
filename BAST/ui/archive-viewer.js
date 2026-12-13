async function loadSnapshot(){
 const id=new URLSearchParams(location.search).get("id");if(!id)throw new Error("Missing snapshot identifier.");
 const r=await chrome.runtime.sendMessage({type:"BAST_GET_SNAPSHOT",id});if(!r?.ok)throw new Error(r?.error||"Snapshot unavailable.");
 const item=r.result;document.title="BAST Archive — "+item.title;document.getElementById("title").textContent=item.title;
 document.getElementById("source").textContent=item.url+" · saved "+new Date(item.createdAt).toLocaleString()+" · scripts and forms removed";
 document.getElementById("page").srcdoc=item.html;
}
loadSnapshot().catch(e=>{document.getElementById("source").textContent=e.message;});
