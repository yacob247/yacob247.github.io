/* News AI local-model runtime.
   Uses the site's Qwen3.5 WebGPU models and a shared IndexedDB asset cache. */
const R2_BASE = "https://pub-80856abfe2884b58b8235610d95b5f97.r2.dev/";
const R2_08B_BASE = "https://pub-406a7f3fa4d44f41b5317520aa1aaf4a.r2.dev/";
const TJS_URL = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/+esm";
const DB_NAME = "bigbrain-model-cache-v1";
const STORE_NAME = "assets";

export const NEWS_MODELS = {
  "qwen35-2b-r2": {
    label: "Qwen3.5 2B · Cloudflare R2 (default)",
    id: "images4-ai/Qwen3.5-2B-ONNX-OPT",
    source: "r2",
    dtype: { embed_tokens: "q4f16", vision_encoder: "q4f16", decoder_model_merged: "q4f16" }
  },
  "qwen35-0.8b": {
    label: "Qwen3.5 0.8B · Cloudflare R2 (text-only)",
    id: "Qwen3.5-0.8B-ONNX-OPT",
    source: "r2",
    baseUrl: R2_08B_BASE,
    dtype: { embed_tokens: "q4f16", decoder_model_merged: "q4f16" },
    textOnly: true
  },
  "qwen35-4b": {
    label: "Qwen3.5 4B · install from Hugging Face (large)",
    id: "onnx-community/Qwen3.5-4B-ONNX-OPT",
    source: "hf",
    dtype: { embed_tokens: "q4f16", vision_encoder: "q4f16", decoder_model_merged: "q4f16" }
  }
};

let dbPromise;
function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!("indexedDB" in globalThis)) return reject(new Error("This browser does not support IndexedDB."));
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME, { keyPath: "url" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not open the model cache."));
  });
  return dbPromise;
}
async function dbGet(key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const request = tx.objectStore(STORE_NAME).get(key);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error || new Error("IndexedDB read failed."));
  });
}
async function dbPut(record) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error || new Error("IndexedDB save failed."));
    tx.onabort = () => reject(tx.error || new Error("IndexedDB save was aborted."));
  });
}
function responseHeaders(response) {
  const out = {};
  response.headers.forEach((value, key) => {
    if (key.toLowerCase() !== "content-length" && key.toLowerCase() !== "set-cookie") out[key] = value;
  });
  return out;
}
function makeResponse(record) {
  return new Response(record.blob, {
    status: record.status || 200,
    statusText: record.statusText || "",
    headers: record.headers || { "content-type": record.contentType || "application/octet-stream" }
  });
}

let fetchWrapped = false;
const pendingFetches = new Map();
const pendingWrites = new Set();
function installIndexedDBFetch() {
  if (fetchWrapped) return;
  const nativeFetch = globalThis.fetch.bind(globalThis);
  globalThis.fetch = async function indexedDBModelFetch(input, init) {
    const url = typeof input === "string" ? input : (input && input.url) || String(input);
    const method = ((init && init.method) || (input && input.method) || "GET").toUpperCase();
    const headers = new Headers((init && init.headers) || (input instanceof Request ? input.headers : undefined));
    const range = headers.get("range") || "";
    const cacheKey = range ? url + "\nrange:" + range : url;
    const selected = activeModel;
    const isSelectedModelAsset = selected && (
      (selected.source === "r2" && url.startsWith((selected.baseUrl || R2_BASE) + selected.id + "/")) ||
      (selected.source === "hf" && url.includes("/" + selected.id + "/resolve/"))
    );
    const looksLikeAsset = /\.(?:onnx|onnx_data(?:_\d+)?|json|jinja)(?:\?|$)/i.test(url);
    if (method !== "GET" || !isSelectedModelAsset || !looksLikeAsset) return nativeFetch(input, init);

    try {
      const cached = await dbGet(cacheKey);
      if (cached && cached.blob) {
        setStatus("Loading model files from IndexedDB…");
        return makeResponse(cached);
      }
    } catch (error) {
      setStatus("Local cache unavailable; downloading model files.");
    }
    // Promote model assets stored by the older Cache Storage loader.
    try {
      if (!range && "caches" in globalThis) {
        const legacy = await caches.open("r2-model-v1");
        const oldHit = await legacy.match(url);
        if (oldHit) {
          oldHit.clone().blob().then(blob => dbPut({ url: cacheKey, blob, size: blob.size, status: oldHit.status, statusText: oldHit.statusText, headers: responseHeaders(oldHit), contentType: blob.type || "application/octet-stream", savedAt: Date.now() })).catch(() => {});
          setStatus("Restoring model files from the earlier browser cache…");
          return oldHit;
        }
      }
    } catch (_) {}

    if (pendingFetches.has(cacheKey)) {
      const shared = await pendingFetches.get(cacheKey);
      const blob = await shared.blobPromise;
      if (!blob) return nativeFetch(input, init);
      return new Response(blob, { status: shared.status, statusText: shared.statusText, headers: shared.headers });
    }
    const job = (async () => {
      const response = await nativeFetch(input, init);
      if (!response.ok) throw new Error("Model download failed (" + response.status + "): " + url);
      const headersForCache = responseHeaders(response);
      const blobPromise = response.clone().blob().then(blob => {
        const write = dbPut({
          url: cacheKey,
          blob,
          size: blob.size,
          status: response.status,
          statusText: response.statusText,
          headers: headersForCache,
          contentType: blob.type || "application/octet-stream",
          savedAt: Date.now()
        }).then(() => setStatus("Model asset saved to IndexedDB: " + (url.split("/").pop() || "file")))
          .catch(error => setStatus("Model is running; one cache write failed: " + (error.message || error)));
        pendingWrites.add(write);
        write.finally(() => pendingWrites.delete(write));
        return blob;
      }).catch(error => {
        setStatus("Could not cache one model file: " + (error.message || error));
        return null;
      });
      return { response, blobPromise, status: response.status, statusText: response.statusText, headers: headersForCache };
    })();
    pendingFetches.set(cacheKey, job);
    try {
      const shared = await job;
      shared.blobPromise.finally(() => {
        if (pendingFetches.get(cacheKey) === job) pendingFetches.delete(cacheKey);
      });
      return shared.response;
    } catch (error) {
      if (pendingFetches.get(cacheKey) === job) pendingFetches.delete(cacheKey);
      throw error;
    }
  };
  fetchWrapped = true;
}

function setStatus(message) {
  try {
    const node = document.getElementById("modelStatus");
    if (node) node.textContent = message;
  } catch (_) {}
}

async function waitForCacheWrites() {
  while (pendingWrites.size) await Promise.allSettled(Array.from(pendingWrites));
}

let activeModel = null;
export function createNewsModel(options = {}) {
  let selectedKey = "qwen35-0.8b";
  try {
    const stored = localStorage.getItem("newsai_model");
    if (stored && NEWS_MODELS[stored]) {
      selectedKey = stored === "qwen35-2b-r2" ? "qwen35-0.8b" : stored;
    }
    if (selectedKey === "qwen35-0.8b") localStorage.setItem("newsai_model", selectedKey);
  } catch (_) {}
  let engine = null;
  let loading = null;

  async function disposeCurrent() {
    if (!engine) return;
    try { await engine.model.dispose?.(); } catch (_) {}
    engine = null;
  }

  async function load() {
    if (engine && engine.key === selectedKey) return engine;
    if (loading) {
      try { await loading.promise; } catch (_) {}
      if (engine && engine.key === selectedKey) return engine;
      if (loading) return load();
    }
    const key = selectedKey;
    const config = NEWS_MODELS[key];
    if (!config) throw new Error("The selected model is not in the model catalogue.");
    const promise = (async () => {
      await disposeCurrent();
      if (!navigator.gpu) throw new Error("WebGPU is required for the local Qwen model. Open this page in a WebGPU-capable browser.");
      setStatus("Preparing IndexedDB model cache…");
      try { await navigator.storage?.persist?.(); } catch (_) {}
      installIndexedDBFetch();
      activeModel = config;
      setStatus(config.source === "r2" ? "Loading " + config.label + " from Cloudflare R2…" : "Installing " + config.label + "…");
      const T = await import(TJS_URL);
      T.env.useBrowserCache = false;
      T.env.allowLocalModels = false;
      T.env.allowRemoteModels = true;
      if (config.source === "r2") {
        T.env.remoteHost = config.baseUrl || R2_BASE;
        T.env.remotePathTemplate = "{model}/";
      } else {
        T.env.remoteHost = "https://huggingface.co/";
        T.env.remotePathTemplate = "{model}/resolve/{revision}/";
      }
      const textOnly = !!config.textOnly;
      const processor = textOnly
        ? await T.AutoTokenizer.from_pretrained(config.id)
        : await T.AutoProcessor.from_pretrained(config.id);
      setStatus(textOnly
        ? "Loading text-only model into WebGPU · vision encoder skipped…"
        : "Loading " + config.label + " into WebGPU…");
      const ModelClass = textOnly ? T.AutoModelForCausalLM : T.AutoModelForImageTextToText;
      if (typeof ModelClass !== "function") throw new Error(textOnly ? "This Transformers.js build does not expose AutoModelForCausalLM." : "Image-text model loader is unavailable.");
      const model = await ModelClass.from_pretrained(config.id, {
        device: "webgpu",
        dtype: config.dtype,
        progress_callback: p => {
          if (p.status === "progress") {
            const pct = Number.isFinite(p.progress) ? Math.round(p.progress) : null;
            setStatus("Downloading " + config.label + (pct === null ? "…" : " · " + pct + "%"));
          } else if (p.status) {
            setStatus(p.status === "ready" ? "Preparing model…" : "Loading model into WebGPU…");
          }
        }
      });
      setStatus("Finishing IndexedDB save…");
      await waitForCacheWrites();
      const current = { key, config, processor, tokenizer: textOnly ? processor : null, textOnly, model, T };
      engine = current;
      setStatus(config.label + " ready · model files stored in IndexedDB");
      if (typeof options.onReady === "function") options.onReady({ key, label: config.label });
      return current;
    })();
    loading = { key, promise };
    try { return await promise; }
    catch (error) {
      if (loading && loading.promise === promise) loading = null;
      setStatus("Model load failed: " + (error.message || error));
      throw error;
    }
    finally { if (loading && loading.promise === promise) loading = null; }
  }

  return {
    models: NEWS_MODELS,
    get selectedModel() { return selectedKey; },
    selectModel(key) {
      if (!NEWS_MODELS[key]) throw new Error("Unknown model selection.");
      selectedKey = key;
      try { localStorage.setItem("newsai_model", key); } catch (_) {}
      return key;
    },
    load,
    async generate(system, user, options = {}) {
      const current = await load();
      const messages = [
        { role: "system", content: String(system || "") },
        { role: "user", content: String(user || "") }
      ];
      const inputs = current.textOnly
        ? current.tokenizer.apply_chat_template(messages, { add_generation_prompt: true, return_dict: true })
        : await (async () => {
            const prompt = current.processor.apply_chat_template(messages, { add_generation_prompt: true });
            return current.processor(prompt);
          })();
      const chunks = [];
      const startedAt = Date.now();
      const maxTokens = Math.max(96, Math.min(800, Number(options.maxNewTokens) || 640));
      const maxTimeSeconds = Math.max(15, Math.min(240, Number(options.maxTimeSeconds) || 120));
      let outputTokens = 0;
      let stopReason = "";
      let lastProgressAt = 0;
      const stopCheck = () => {
        if (typeof options.shouldStop === "function" && options.shouldStop()) {
          stopReason = "cancelled";
          throw new Error("__NEWS_AI_STOP__");
        }
        if ((Date.now() - startedAt) >= maxTimeSeconds * 1000) {
          stopReason = "time_limit";
          throw new Error("__NEWS_AI_STOP__");
        }
      };
      const reportProgress = () => {
        const now = Date.now();
        if (typeof options.onProgress === "function" && now - lastProgressAt >= 400) {
          lastProgressAt = now;
          options.onProgress({
            tokens: outputTokens,
            elapsedSeconds: (now - startedAt) / 1000,
            tokensPerSecond: outputTokens / Math.max(0.1, (now - startedAt) / 1000),
            maxTokens,
            maxTimeSeconds
          });
        }
      };
      const streamerTokenizer = current.textOnly ? current.tokenizer : current.processor.tokenizer;
      const streamer = new current.T.TextStreamer(streamerTokenizer, {
        skip_prompt: true,
        skip_special_tokens: true,
        callback_function: text => {
          stopCheck();
          if (text) chunks.push(text);
          reportProgress();
        },
        token_callback_function: tokenIds => {
          outputTokens += tokenIds && typeof tokenIds.length === "number" ? tokenIds.length : 1;
          stopCheck();
          reportProgress();
        }
      });
      try {
        await current.model.generate({
          ...inputs,
          max_new_tokens: maxTokens,
          max_time: maxTimeSeconds,
          no_repeat_ngram_size: 4,
          repetition_penalty: 1.14,
          use_cache: true,
          streamer,
          do_sample: false
        });
      } catch (error) {
        if (!error || error.message !== "__NEWS_AI_STOP__") throw error;
      }
      const elapsedSeconds = (Date.now() - startedAt) / 1000;
      const timeLimitReached = stopReason === "time_limit" || (!stopReason && elapsedSeconds >= maxTimeSeconds);
      if (typeof options.onComplete === "function") {
        options.onComplete({
          tokens: outputTokens,
          elapsedSeconds,
          tokensPerSecond: outputTokens / Math.max(0.1, elapsedSeconds),
          maxTokens,
          maxTimeSeconds,
          cancelled: stopReason === "cancelled",
          timeLimitReached,
          stopReason
        });
      }
      return chunks.join("").replace(/<\|[^|]*\|>/g, "").trim();
    },
    async clearInstalledCache() {
      const db = await openDB();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = () => { setStatus("Model cache cleared. The next load will download again."); resolve(); };
        tx.onerror = () => reject(tx.error || new Error("Could not clear model cache."));
      });
    }
  };
}
