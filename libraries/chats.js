/* chats.js — saves every chat (messages, uploaded files, images, code, your follow-up comments)
   in this browser and exports them as organised JSON / JSONL. No learning, just saving. */
(() => {
  const ST = "chats";
  const open = () => new Promise((res, rej) => { const r = indexedDB.open("chatstore", 2); r.onupgradeneeded = () => { const db = r.result; if (!db.objectStoreNames.contains(ST)) db.createObjectStore(ST, { keyPath: "id" }); if (!db.objectStoreNames.contains("media")) db.createObjectStore("media"); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const tx = async (mode, f) => { const d = await open(); return new Promise((res, rej) => { const t = d.transaction(ST, mode); const q = f(t.objectStore(ST)); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }); };
  const put = c => tx("readwrite", s => s.put(c)).catch(e => console.warn("save:", e));
  const all = () => tx("readonly", s => s.getAll()).then(a => a || []).catch(() => []);
  const mediaTx = async (mode, key, value) => { const d = await open(); return new Promise((res, rej) => { const t = d.transaction("media", mode), s = t.objectStore("media"), q = mode === "readwrite" ? s.put(value, key) : s.get(key); t.oncomplete = () => res(q?.result); t.onerror = () => rej(t.error); }); };
  const saveMedia = (key, blob) => mediaTx("readwrite", key, blob).catch(e => console.warn("media save:", e));
  const getMedia = key => mediaTx("readonly", key).catch(() => null);
  const mediaWrites = [];
  const del = async id => { const d=await open(); return new Promise(resolve=>{const t=d.transaction([ST,"media"],"readwrite");t.objectStore(ST).delete(id);const m=t.objectStore("media"),q=m.getAllKeys();q.onsuccess=()=>q.result.filter(k=>String(k).startsWith(id+":")).forEach(k=>m.delete(k));t.oncomplete=resolve;t.onerror=resolve;}); };
  const clearAll = async () => { const d=await open(); return new Promise(resolve=>{const t=d.transaction([ST,"media"],"readwrite");t.objectStore(ST).clear();t.objectStore("media").clear();t.oncomplete=resolve;t.onerror=resolve;}); };
  async function findRelated(query, limit = 5) {
    const terms = [...new Set((String(query || "").toLowerCase().match(/[a-z0-9]{3,}/g) || []).filter(x => !/^(the|and|for|with|that|this|from|what|when|where|which|have|your|about|into|need|want|tell|show|make|more|than)$/.test(x)))];
    if (!terms.length) return [];
    const chats = (await all()).filter(c => c.id !== cur.id), hits = [];
    for (const c of chats) for (let i = 0; i < c.messages.length; i++) {
      const u = c.messages[i]; if (u.role !== "user") continue;
      const a = c.messages[i + 1]?.role === "assistant" ? c.messages[i + 1] : null;
      const files = (u.file_ids || []).map(id => c.files.find(f => f.id === id)).filter(Boolean);
      const corpus = [u.text || "", a?.text || "", ...files.map(f => f.extracted_text || f.text || "")].join(" ").toLowerCase();
      const score = terms.reduce((n, term) => n + (corpus.includes(term) ? (String(u.text || "").toLowerCase().includes(term) ? 3 : 1) : 0), 0);
      if (score < 2) continue;
      const file = files.find(f => terms.some(term => String(f.extracted_text || f.text || "").toLowerCase().includes(term)));
      let excerpt = "";
      if (file) { const body=String(file.extracted_text||file.text||""), at=terms.map(t=>body.toLowerCase().indexOf(t)).filter(n=>n>=0).sort((x,y)=>x-y)[0]||0; excerpt=body.slice(Math.max(0,at-220),at+700); }
      hits.push({ chat_id:c.id, title:c.title, score, date:u.time||c.updated, question:String(u.text||"").slice(0,700), answer:String(a?.text||"").slice(0,900), file:file?.name||"", excerpt });
    }
    return hits.sort((a,b)=>b.score-a.score||String(b.date).localeCompare(String(a.date))).slice(0,Math.max(1,limit));
  }

  const uid = () => "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const now = () => new Date().toISOString();
  const blank = () => ({ id: uid(), title: "New chat", created: now(), updated: now(), files: [], messages: [] });
  let cur = blank(), pending = null;

  /* ---------- turning attachments into saveable records ---------- */
  const IMG = /^(png|jpe?g|gif|webp|bmp|svg|avif)$/i;
  const kindOf = f => f.kind || (f.img ? "image" : f.ext === "pdf" ? "pdf" : "text");
  async function shrink(url) {                          // images are stored as ≤1600px JPEG/PNG data URLs
    const blob = await (await fetch(url)).blob();
    try {
      const bmp = await createImageBitmap(blob), k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
      return { data_url: c.toDataURL(blob.type === "image/png" ? "image/png" : "image/jpeg", 0.88), width: c.width, height: c.height };
    } catch (_) { return { data_url: await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); }) }; }
  }
  async function snapshot(list) {
    const out = [];
    for (const f of list) {
      const rec = { source: "user_upload", source_role: "user_attachment", name: f.name, ext: f.ext || "", kind: kindOf(f), language: f.ext || "", mime_type: f.blob?.type || "", size: f.blob?.size || f.size || 0,
        video_sample_times: f.videoSampleTimes || undefined,
        extraction: { method: f.extractionMethod || (f.ocr ? "ocr" : "file_text"), confidence: Number.isFinite(f.extractionConfidence) ? f.extractionConfidence : null, complete: f.extractionComplete !== false } };
      if (f.img) { try { Object.assign(rec, await shrink(f.img)); } catch (_) {} }
      if (f.blob) rec._media_blob = f.blob;
      const extracted = f.extractedText ?? f.text ?? "";
      if (extracted) rec.extracted_text = extracted;
      if (f.ocr) rec.ocr = true;
      out.push(rec);
    }
    return out;
  }
  const fileKey = r => r.name + "|" + (r.extracted_text ? r.extracted_text.length + r.extracted_text.slice(0, 60) : (r.data_url || "").length);
  function registerFiles(chat, recs) {                  // each distinct file is stored once per chat
    return recs.map(r => {
      const k = fileKey(r); let hit = chat.files.find(x => x._k === k);
      if (!hit) { const { _media_blob, ...safe } = r; hit = { id: "f" + (chat.files.length + 1), _k: k, ...safe, first_seen_message: chat.messages.length + 1 }; chat.files.push(hit); if (_media_blob) mediaWrites.push(saveMedia(chat.id + ":" + hit.id, _media_blob)); }
      return hit.id;
    });
  }

  /* ---------- hooks called by index.html ---------- */
  function begin(text, files, before) {
    const last = cur.messages[cur.messages.length - 1];
    if (last && last.role === "assistant" && last.user_feedback == null) last.user_feedback = text;   // your next message = your comment on the previous reply
    pending = { text, before: before || "", time: now(), fileRefs: files };
  }
  async function end(box, code) {
    if (!pending) return;
    const p = pending; pending = null;
    const files = await snapshot(p.fileRefs || []), ids = registerFiles(cur, files);
    const t = box.querySelector(".t"), isErr = !!(t && t.classList.contains("e"));
    let image_data_url = "";
    let image_prompt = "";
    const generatedCanvas = box.querySelector(".generated-image-result canvas");
    if (generatedCanvas) { try { image_data_url = generatedCanvas.toDataURL("image/png"); image_prompt = box.querySelector(".generated-image-result details p")?.textContent || ""; } catch (e) { console.warn("generated image save:", e); } }
    else { const generatedImage=box.querySelector(".generated-image-result img"); if(generatedImage?.src){try{const blob=await(await fetch(generatedImage.src)).blob();image_data_url=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob);});image_prompt=box.querySelector(".generated-image-result details p")?.textContent||"";}catch(e){console.warn("edited image save:",e);}} }
    let formatted_html = "";
    const audio_outputs=[];
    if (t) { const copy = t.cloneNode(true); copy.querySelectorAll(".generated-image-result").forEach(x => x.remove()); copy.querySelectorAll("audio").forEach(x => { let n=x.parentElement, group=null; while(n&&n!==copy){if(n.querySelector?.("a[download]")){group=n;break;}n=n.parentElement;} (group||x.closest("section")||x).remove(); }); formatted_html = copy.innerHTML;
      for(const [i,a] of [...t.querySelectorAll("audio")].entries()){try{const url=a.currentSrc||a.src;if(!url)continue;const blob=await(await fetch(url)).blob(),key=cur.id+":generated:"+(cur.messages.length+1)+":"+i;let n=a.parentElement,link=null;while(n&&n!==t&&!link){link=n.querySelector?.("a[download]");n=n.parentElement;}const name=link?.download||a.closest(".audio-master-card")?.querySelector(".audio-master-head strong")?.textContent||("audio-output-"+(i+1)+".wav");mediaWrites.push(saveMedia(key,blob));audio_outputs.push({media_key:key,name,mime_type:blob.type});}catch(e){console.warn("generated audio save:",e);}}
    }
    const reply = generatedCanvas ? "Generated image based on your request." : t ? t.textContent : "";
    const hasImg = files.some(f => f.kind === "image");
    const category = hasImg ? "image" : code ? "code" : files.length ? "file" : "chat";
    const language = (code && code.lang) || (files.find(f => f.ext) || {}).ext || "";
    const n = cur.messages.length + 1;
    cur.messages.push({ n, role: "user", time: p.time, category, language, text: p.text, file_ids: ids, edited_code_before: p.before || undefined });
    cur.messages.push({ n: n + 1, role: "assistant", time: now(), category, language, text: reply, error: isErr || undefined,
      code: code ? { language: code.lang, filename: code.name, content: code.code } : undefined,
      image_data_url: image_data_url || undefined, image_prompt: image_prompt || undefined, formatted_html: formatted_html || undefined, audio_outputs: audio_outputs.length?audio_outputs:undefined, user_feedback: null });
    if (cur.title === "New chat") cur.title = p.text.replace(/\s+/g, " ").slice(0, 60);
    cur.updated = now();
    await Promise.all(mediaWrites.splice(0)); await put(strip(cur)); try{localStorage.setItem("active_chat",cur.id);}catch(_){} refresh();
  }
  const strip = c => JSON.parse(JSON.stringify(c));
  function exportFile(f, chat_id) {
    const { _k, text, extractedText, extracted_text: storedText, extractionMethod, extractionConfidence, extractionComplete, extraction: storedExtraction, ...rest } = f;
    return { chat_id, source: "user_upload", source_role: "user_attachment", ...rest,
      kind: kindOf(f), extracted_text: extractedText ?? storedText ?? text ?? "",
      extraction: storedExtraction || { method: extractionMethod || (f.ocr ? "ocr" : "file_text"), confidence: Number.isFinite(extractionConfidence) ? extractionConfidence : null, complete: extractionComplete !== false } };
  }

  /* ---------- organised export ---------- */
  function build(chats) {
    const cat = { code: {}, image: [], file: [], chat: [] }, langs = {}, files = [];
    let msgs = 0;
    for (const c of chats) {
      c.messages.forEach(m => {
        msgs++;
        if (m.role !== "user") return;
        const ref = { chat_id: c.id, chat_title: c.title, message: m.n, language: m.language || undefined };
        if (m.category === "code") (cat.code[m.language || "other"] = cat.code[m.language || "other"] || []).push(ref);
        else cat[m.category].push(ref);
        if (m.language) langs[m.language] = (langs[m.language] || 0) + 1;
      });
      c.files.forEach(f => files.push(exportFile(f, c.id)));
    }
    const filesBy = k => files.filter(f => f.kind === k).length;
    return {
      format: "ai-chat-export", version: 1, exported_at: now(),
      summary: { chats: chats.length, messages: msgs, files: files.length, images: filesBy("image"), text_files: filesBy("text"), pdfs: filesBy("pdf"), archives: filesBy("zip"),
        messages_by_category: { code: Object.values(cat.code).reduce((a, b) => a + b.length, 0), image: cat.image.length, file: cat.file.length, chat: cat.chat.length }, languages: langs },
      categories: cat,
      files,
      chats: chats.map(c => { const { files: _f, ...rest } = c; return { ...rest, file_ids: c.files.map(f => f.id) }; })
    };
  }
  function lines(chats) {                               // one training example per line: user → assistant
    const out = [];
    for (const c of chats) for (let i = 0; i < c.messages.length - 1; i++) {
      const u = c.messages[i], a = c.messages[i + 1];
      if (u.role !== "user" || a.role !== "assistant" || a.error) continue;
      out.push(JSON.stringify({ chat_id: c.id, exchange: (i / 2 | 0) + 1, category: u.category, language: u.language || null,
        messages: [{ role: "user", content: u.text }, { role: "assistant", content: a.text }],
        files: (u.file_ids || []).map(id => { const f = c.files.find(x => x.id === id); return f ? exportFile(f, c.id) : null; }).filter(Boolean),
        code: a.code || null, user_feedback: a.user_feedback }));
    }
    return out.join("\n") + (out.length ? "\n" : "");
  }
  const download = (name, text, mime) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: mime })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  const stamp = () => new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
  async function everything() { const s = await all(); if (cur.messages.length && !s.find(x => x.id === cur.id)) s.push(strip(cur)); return s.sort((a, b) => a.created < b.created ? -1 : 1); }
  const exportJson = async ids => { const l = (await everything()).filter(c => !ids || ids.includes(c.id)); download("ai-chats-" + stamp() + ".json", JSON.stringify(build(l), null, 2), "application/json"); };
  const exportJsonl = async ids => { const l = (await everything()).filter(c => !ids || ids.includes(c.id)); download("ai-chats-" + stamp() + ".jsonl", lines(l), "application/x-ndjson"); };

  /* ---------- persistent left sidebar ---------- */
  function ui() {
    const list = document.getElementById("chat-list"), newButton = document.getElementById("ch-new"), search = document.getElementById("ch-search");
    if (!list || !newButton || !search) return;
    newButton.onclick = () => newChat();
    search.addEventListener("input", refresh);
    list.addEventListener("click", async e => {
      const trigger = e.target.closest(".chat-menu-trigger");
      if (trigger) {
        const entry = trigger.closest(".chat-entry"), menu = entry.querySelector(".chat-actions"), opening = menu.hidden;
        list.querySelectorAll(".chat-actions").forEach(x => x.hidden = true);
        list.querySelectorAll(".chat-menu-trigger").forEach(x => x.setAttribute("aria-expanded", "false"));
        menu.hidden = !opening; trigger.setAttribute("aria-expanded", String(opening)); return;
      }
      const actionButton = e.target.closest("[data-a]"); if (!actionButton) return;
      const action = actionButton.dataset.a, id = actionButton.dataset.id;
      list.querySelectorAll(".chat-actions").forEach(x => x.hidden = true);
      list.querySelectorAll(".chat-menu-trigger").forEach(x => x.setAttribute("aria-expanded", "false"));
      if (action === "open") { await openChat(id); return; }
      if (action === "one-json") { exportJson([id]); return; }
      if (action === "rename") {
        const chat = (await all()).find(x => x.id === id) || (cur.id === id ? cur : null); if (!chat) return;
        const title = prompt("Rename this chat", chat.title || "New chat");
        if (title && title.trim()) { chat.title = title.trim().slice(0, 80); if (cur.id === id) cur.title = chat.title; await put(strip(chat)); refresh(); }
        return;
      }
      if (action === "del" && confirm("Delete this chat from this browser?")) {
        await del(id); if (cur.id === id) newChat(true); else refresh();
      }
    });
    document.addEventListener("click", e => {
      if (!e.target.closest("#chat-list")) {
        list.querySelectorAll(".chat-actions").forEach(x => x.hidden = true);
        list.querySelectorAll(".chat-menu-trigger").forEach(x => x.setAttribute("aria-expanded", "false"));
      }
    });
    refresh();
  }
  async function refresh() {
    const list = document.getElementById("chat-list"); if (!list) return;
    const esc = s => String(s || "").replace(/[&<>\"]/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", "\"":"&quot;" }[c]));
    const chats = await all();
    if ((cur.messages.length || cur.title === "New chat") && !chats.some(c => c.id === cur.id)) chats.push(strip(cur));
    const query = document.getElementById("ch-search")?.value.trim().toLowerCase() || "";
    const rows = chats.sort((a,b) => String(b.updated).localeCompare(String(a.updated))).filter(c => !query || String(c.title).toLowerCase().includes(query));
    list.innerHTML = rows.length ? rows.map(c => `<div class="chat-entry ${c.id === cur.id ? "active" : ""}" data-id="${esc(c.id)}">
      <button type="button" class="chat-row-main" data-a="open" data-id="${esc(c.id)}" title="Open ${esc(c.title)}"><span class="chat-row-title">${esc(c.title || "New chat")}</span><span class="chat-row-date">${new Date(c.updated).toLocaleDateString()} · ${c.messages.length} messages</span></button>
      <button type="button" class="chat-menu-trigger" data-a="menu" data-id="${esc(c.id)}" aria-label="Actions for ${esc(c.title)}" aria-expanded="false">⋯</button>
      <div class="chat-actions" hidden><button type="button" data-a="rename" data-id="${esc(c.id)}">Rename</button><button type="button" data-a="one-json" data-id="${esc(c.id)}">Export chat</button><button type="button" class="danger" data-a="del" data-id="${esc(c.id)}">Delete chat</button></div>
    </div>`).join("") : `<div class="chat-empty">${query ? "No chats match your search." : "Your saved chats will appear here."}</div>`;
  }
  function busy() { return document.body.classList.contains("busy"); }
  function newChat(force) { if (busy() && !force) return; cur = blank(); pending = null; try{localStorage.removeItem("active_chat");}catch(_){} window.__chat && window.__chat.reset(); refresh(); }
  async function openChat(id) {
    if (busy()) return; const c = (await all()).find(x => x.id === id); if (!c) return;
    cur = c; pending = null; try{localStorage.setItem("active_chat",c.id);}catch(_){} window.__chat.reset();
    for (const m of c.messages) {
      if (m.role === "user") {
        const attachments = [];
        for (const fid of m.file_ids || []) { const f = c.files.find(x => x.id === fid); if (!f) continue; const blob = await getMedia(c.id + ":" + fid); if (blob) attachments.push({ ...f, blob, extractedText: f.extracted_text || "", kind: f.kind }); }
        window.__chat.show("user", m.text, null, "", "", attachments);
      } else { const outputs=[];for(const item of m.audio_outputs||[]){const blob=await getMedia(item.media_key);if(blob)outputs.push({...item,blob});}window.__chat.show("assistant", m.text, m.code && { lang: m.code.language, name: m.code.filename, code: m.code.content }, m.image_data_url || "", m.image_prompt || "", [], m.formatted_html || "", outputs); }
    }
    refresh();
  }

  async function restoreLast(){let id="";try{id=localStorage.getItem("active_chat")||"";}catch(_){}if(id&&!busy())await openChat(id);}
  window.CHATS = { begin, end, newChat, current: () => ({ id: cur.id, title: cur.title }), exportJson, exportJsonl, clearAll, findRelated, open: openChat, restoreLast, _build: build, _lines: lines };
  if (typeof document !== "undefined") (document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", ui) : ui());
})();
