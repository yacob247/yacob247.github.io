// Browser vocal separation. The ONNX weights are always fetched from this app's R2 bucket.
const R2_MODEL_URL = "https://pub-406a7f3fa4d44f41b5317520aa1aaf4a.r2.dev/Demucs2/UVR-MDX-NET-Voc_FT.onnx";
const MODEL_BYTES = 66762490;
let separator = null;
let separatorPromise = null;
let enabled = false;
let activeJobs = 0;
let releaseWhenIdle = false;
let progressListener = null;
let currentState = { status: "Off", progress: null, ready: false, loading: false };

function report(status, progress = null, extra = {}) {
  currentState = { ...currentState, ...extra, status, progress };
  const detail = { ...currentState };
  window.dispatchEvent(new CustomEvent("env-vocal-separator-progress", { detail }));
  try { progressListener?.(detail); } catch (_) {}
}

function releaseModel() {
  if (activeJobs) { releaseWhenIdle = true; return; }
  try { separator?.model?.release?.(); } catch (_) {}
  if (separator) {
    separator.model = undefined;
    separator.stft = undefined;
  }
  separator = null;
  separatorPromise = null;
  releaseWhenIdle = false;
}

async function loadModel() {
  if (separator?.model) return separator;
  if (separatorPromise) return separatorPromise;
  separatorPromise = (async () => {
    report("Loading the browser separator engine…", null, { loading: true, ready: false });
    const moduleUrl = "https://cdn.jsdelivr.net/npm/web-audio-separation@0.3.0/+esm";
    const { createSeparator } = await import(moduleUrl);
    if (!R2_MODEL_URL.startsWith("https://pub-406a7f3fa4d44f41b5317520aa1aaf4a.r2.dev/")) {
      throw new Error("The vocal-separation model URL must point to this app's R2 bucket.");
    }
    separator = createSeparator("UVR-MDX-NET-Voc_FT", {
      common: {
        modelName: "UVR-MDX-NET-Voc_FT",
        modelPath: R2_MODEL_URL,
        modelUrl: R2_MODEL_URL,
        logLevel: "error",
        onProgress: p => {
          if (p.stage === "loading-model") {
            report(p.fraction >= 1 ? "Vocal separator ready · 63.7 MiB cached" : "Loading the 63.7 MiB vocal model from your R2 bucket…", p.fraction >= 1 ? 100 : null, { ready: p.fraction >= 1, loading: p.fraction < 1 });
          }
        }
      },
      mdx: { executionProviders: ["webgpu", "wasm"], segmentSize: 256, overlap: 0.25, batchSize: 1, hopLength: 1024 }
    });
    report("Downloading the 63.7 MiB vocal model from your R2 bucket…", null, { loading: true, ready: false });
    await separator.loadModel();
    report("Vocal separator ready · 63.7 MiB cached", 100, { ready: true, loading: false });
    return separator;
  })();
  try { return await separatorPromise; }
  catch (error) {
    releaseModel();
    report(error?.message || "Could not load the vocal model from R2.", null, { ready: false, loading: false, error: true });
    throw error;
  } finally {
    if (!separator?.model) separatorPromise = null;
  }
}

async function enable() {
  enabled = true;
  releaseWhenIdle = false;
  return loadModel();
}

function disable() {
  enabled = false;
  releaseWhenIdle = true;
  releaseModel();
  report("Off · the model stays cached in this browser", null, { ready: false, loading: false });
}

async function separate(blob, filename = "audio", onProgress) {
  if (!enabled) throw new Error("Turn on Vocal separation in Workspace → Controls first.");
  if (!(blob instanceof Blob) || !blob.size) throw new Error("Attach an audio file first.");
  const model = await loadModel();
  activeJobs++;
  const sourceUrl = URL.createObjectURL(blob);
  const safe = String(filename || "audio").replace(/\.[^.]+$/, "").replace(/[\\/:*?"<>|]/g, "_");
  try {
    report("Separating vocals on this device…", 0, { ready: true, loading: false });
    model.onProgress = p => {
      if (p.stage === "demixing") {
        const percent = Math.round((p.fraction || 0) * 100);
        report(`Separating audio · ${percent}%`, percent, { ready: true, loading: false });
      } else if (p.stage === "writing-output") report("Finishing the vocal and instrumental tracks…", null, { ready: true, loading: false });
      try { onProgress?.(p); } catch (_) {}
    };
    // The MDX library returns the secondary stem first, then the configured primary stem.
    // Voc_FT's primary stem is vocals, so results are [instrumental, vocals].
    const outputUrls = await model.separate(sourceUrl, {
      instrumental: `${safe} - instrumental.wav`,
      vocals: `${safe} - vocals.wav`
    });
    if (!outputUrls || outputUrls.length < 2) throw new Error("The separator did not return both audio stems.");
    report("Vocals and instrumental are ready", 100, { ready: true, loading: false });
    return { instrumentalUrl: outputUrls[0], vocalsUrl: outputUrls[1] };
  } finally {
    URL.revokeObjectURL(sourceUrl);
    activeJobs--;
    if (!activeJobs && releaseWhenIdle) releaseModel();
  }
}

const api = {
  enable,
  disable,
  separate,
  getState: () => ({ ...currentState, enabled }),
  setProgressListener(fn) { progressListener = typeof fn === "function" ? fn : null; }
};
window.__envVocalSeparator = api;
if (window.__envizionPrefs?.vocalSeparation === true) enable().catch(() => {});
