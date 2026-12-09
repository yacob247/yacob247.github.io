/* Model loading, inference runtime, and related memory management. */
/* ---------- fast parallel loader (R2 only, no fallback) ---------- */
globalThis.__bigBrainModules.CHUNK = (globalThis.__bigBrainModules.PHONE ? 1 : 8) * 1048576; // smaller phone ranges reduce transient buffering while large weights stream
globalThis.__bigBrainModules.STREAMS = 16;                      // parallel range requests for the desktop buffer loader
globalThis.__bigBrainModules.R2_CACHE = "r2-model-v1";  // bump this name if you ever replace the files in the bucket
globalThis.__bigBrainModules.BIGRE = /\.(onnx|onnx_data)$|tokenizer\.json$/;
globalThis.__bigBrainModules.nativeFetch = window.fetch.bind(window);
globalThis.__bigBrainModules.T0 = performance.now();
globalThis.__bigBrainModules.lap = m => console.log("[load] " + ((performance.now() - globalThis.__bigBrainModules.T0) / 1000).toFixed(1) + "s  " + m);
globalThis.__bigBrainModules.prog = { total: 0, got: 0 }; globalThis.__bigBrainModules.lastDraw = 0;

globalThis.__bigBrainModules.slots = globalThis.__bigBrainModules.STREAMS; globalThis.__bigBrainModules.waiters = [];
globalThis.__bigBrainModules.acquire = () => globalThis.__bigBrainModules.slots > 0 ? (globalThis.__bigBrainModules.slots--, Promise.resolve()) : new Promise(r => globalThis.__bigBrainModules.waiters.push(r));
globalThis.__bigBrainModules.release = () => { const w = globalThis.__bigBrainModules.waiters.shift(); if (w) w(); else globalThis.__bigBrainModules.slots++; };




// A Response that streams views of ONE shared buffer: no extra copy of the file is ever made.



globalThis.__bigBrainModules.putChain = Promise.resolve();   // cache saves run one at a time, in the background
globalThis.__bigBrainModules.saveLater = (c, url, buf) => { globalThis.__bigBrainModules.putChain = globalThis.__bigBrainModules.putChain.then(() => c.put(url, (0, globalThis.__bigBrainModules.respFor)(buf))).then(() => (0, globalThis.__bigBrainModules.lap)("cached " + url.split("/").pop())).catch(e => (0, globalThis.__bigBrainModules.lap)("CACHE SAVE FAILED " + url.split("/").pop() + ": " + (e && e.message || e))); };
globalThis.__bigBrainModules.saveResponseLater = (c, url, response) => {
  // On phones, consume each streamed clone immediately. Queuing Cache.put calls
  // can leave tee branches unread, buffering whole ONNX responses in RAM.
  if (globalThis.__bigBrainModules.PHONE) { c.put(url, response).then(() => (0, globalThis.__bigBrainModules.lap)("cached " + url.split("/").pop())).catch(e => (0, globalThis.__bigBrainModules.lap)("CACHE SAVE FAILED " + url.split("/").pop() + ": " + (e && e.message || e))); return; }
  globalThis.__bigBrainModules.putChain = globalThis.__bigBrainModules.putChain.then(() => c.put(url, response)).then(() => (0, globalThis.__bigBrainModules.lap)("cached " + url.split("/").pop())).catch(e => (0, globalThis.__bigBrainModules.lap)("CACHE SAVE FAILED " + url.split("/").pop() + ": " + (e && e.message || e)));
};
globalThis.__bigBrainModules.pending = new Map();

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
