/* Model loading, inference runtime, and related memory management. */
/* ---------- fast parallel loader (R2 only, no fallback) ---------- */
globalThis.__bigBrainModules.CHUNK = (globalThis.__bigBrainModules.PHONE ? 1 : 8) * 1048576; // smaller phone ranges reduce transient buffering while large weights stream
globalThis.__bigBrainModules.STREAMS = 16;                      // parallel range requests for the desktop buffer loader
globalThis.__bigBrainModules.R2_CACHE = "r2-model-v1";  // bump this name if you ever replace the files in the bucket
globalThis.__bigBrainModules.BIGRE = /\.(onnx|onnx_data(?:_\d+)?)$|(?:tokenizer|tokenizer_config|config|generation_config|preprocessor_config|processor_config)\.json$|chat_template\.jinja$/;
globalThis.__bigBrainModules.nativeFetch = window.fetch.bind(window);
globalThis.__bigBrainModules.T0 = performance.now();
globalThis.__bigBrainModules.lap = m => console.log("[load] " + ((performance.now() - globalThis.__bigBrainModules.T0) / 1000).toFixed(1) + "s  " + m);
globalThis.__bigBrainModules.prog = { total: 0, got: 0 }; globalThis.__bigBrainModules.lastDraw = 0;

globalThis.__bigBrainModules.slots = globalThis.__bigBrainModules.STREAMS; globalThis.__bigBrainModules.waiters = [];
globalThis.__bigBrainModules.acquire = () => globalThis.__bigBrainModules.slots > 0 ? (globalThis.__bigBrainModules.slots--, Promise.resolve()) : new Promise(r => globalThis.__bigBrainModules.waiters.push(r));
globalThis.__bigBrainModules.release = () => { const w = globalThis.__bigBrainModules.waiters.shift(); if (w) w(); else globalThis.__bigBrainModules.slots++; };




// A Response that streams views of ONE shared buffer: no extra copy of the file is ever made.



globalThis.__bigBrainModules.putChain = Promise.resolve();   // cache saves run one at a time, in the background
globalThis.__bigBrainModules.openModelDB = function openModelDB() {
  if (globalThis.__bigBrainModules.modelDBPromise) return globalThis.__bigBrainModules.modelDBPromise;
  globalThis.__bigBrainModules.modelDBPromise = new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) return reject(new Error("IndexedDB is unavailable"));
    const request = indexedDB.open("bigbrain-model-cache-v1", 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("assets")) db.createObjectStore("assets", { keyPath: "url" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not open model database"));
  });
  return globalThis.__bigBrainModules.modelDBPromise;
};
globalThis.__bigBrainModules.readModelIDB = async function readModelIDB(url) {
  const db = await globalThis.__bigBrainModules.openModelDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("assets", "readonly"), request = tx.objectStore("assets").get(url);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error || new Error("IndexedDB read failed"));
  });
};
globalThis.__bigBrainModules.writeModelIDB = function writeModelIDB(url, blob) {
  globalThis.__bigBrainModules.idbChain = globalThis.__bigBrainModules.idbChain.then(async () => {
    const db = await globalThis.__bigBrainModules.openModelDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction("assets", "readwrite");
      tx.objectStore("assets").put({ url, blob, size: blob.size, contentType: blob.type || "application/octet-stream", savedAt: Date.now() });
      tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error || new Error("IndexedDB write aborted"));
    });
    (0, globalThis.__bigBrainModules.lap)("saved in IndexedDB " + url.split("/").pop());
  }).catch(e => (0, globalThis.__bigBrainModules.lap)("INDEXEDDB SAVE FAILED " + url.split("/").pop() + ": " + (e && e.message || e)));
  return globalThis.__bigBrainModules.idbChain;
};
globalThis.__bigBrainModules.saveLater = (c, url, buf) => {
  const blob = new Blob([buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)], { type: "application/octet-stream" });
  globalThis.__bigBrainModules.writeModelIDB(url, blob);
};
globalThis.__bigBrainModules.saveResponseLater = (c, url, response) => {
  // Start consuming the clone immediately, including on phones, so a streamed
  // response is not left unread while the model loader continues.
  const task = response.clone().blob().then(blob => globalThis.__bigBrainModules.writeModelIDB(url, blob))
    .catch(e => (0, globalThis.__bigBrainModules.lap)("INDEXEDDB SAVE FAILED " + url.split("/").pop() + ": " + (e && e.message || e)));
  globalThis.__bigBrainModules.idbTasks.add(task);
  task.finally(() => globalThis.__bigBrainModules.idbTasks.delete(task));
};
globalThis.__bigBrainModules.pending = new Map();
globalThis.__bigBrainModules.idbChain = Promise.resolve();
globalThis.__bigBrainModules.idbTasks = new Set();
globalThis.__bigBrainModules.flushModelCache = async function flushModelCache() {
  while (globalThis.__bigBrainModules.idbTasks.size) await Promise.allSettled(Array.from(globalThis.__bigBrainModules.idbTasks));
  await globalThis.__bigBrainModules.idbChain;
};

window.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : (input && input.url) || String(input);
  const method = ((init && init.method) || (input && input.method) || "GET").toUpperCase();
  if ((url.startsWith(globalThis.__bigBrainModules.R2_BASE) || url.startsWith(globalThis.__bigBrainModules.MODEL_BASE)) && method === "GET" && globalThis.__bigBrainModules.BIGRE.test(url.split("?")[0])) {
    const r = await (0, globalThis.__bigBrainModules.fastGet)(url); globalThis.__bigBrainModules.pending.delete(url);
    return r.hit ? r.hit : (0, globalThis.__bigBrainModules.respFor)(r.buf);
  }
  return (0, globalThis.__bigBrainModules.nativeFetch)(input, init);
};


/* ---------- model ---------- */

if (!globalThis.__bigBrainModules.PHONE) (0, globalThis.__bigBrainModules.loadLocalModel)().then(() => { (0, globalThis.__bigBrainModules.status)("✔ model loaded – ready"); (0, globalThis.__bigBrainModules.setBusy)(false); window.CHATS?.restoreLast?.(); (0, globalThis.__bigBrainModules.$)("in").focus(); }).catch(e => {
  (0, globalThis.__bigBrainModules.status)("✘ failed");
  const d = (0, globalThis.__bigBrainModules.addAssistant)("Error: " + e.message); d.querySelector(".t").className = "t e";
});
else { (0, globalThis.__bigBrainModules.preload)(); (0, globalThis.__bigBrainModules.status)("✔ ready · Qwen3.5 loads when you send your first message"); window.CHATS?.restoreLast?.(); }


(0, globalThis.__bigBrainModules.setBusy)(false);






// Every call is a brand-new generation window. Long user-facing replies can pause here
// so the user chooses whether to spend tokens on another window.


globalThis.__bigBrainModules.wantsInlineCode = v => /\b(?:in|here in) (?:the )?chat\b|\bshow (?:the )?code (?:in|here)\b/i.test(v);





























// The intent model chooses whether outside research is useful and supplies its focused query.
