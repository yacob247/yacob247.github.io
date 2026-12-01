// Lazy-load the browser RoFormer stack only when vocal separation is enabled.
let runtimePromise = null;
let runtime = null;
let progressListener = null;
let state = { status: "Off", progress: null, ready: false, loading: false, enabled: false };
function publish(detail) {
  state = { ...state, ...detail };
  window.dispatchEvent(new CustomEvent("env-vocal-separator-progress", { detail: { ...state } }));
  try { progressListener?.({ ...state }); } catch (_) {}
}
async function getRuntime() {
  if (runtime) return runtime;
  if (!runtimePromise) runtimePromise = import("./vocal-roformer-runtime.js?v=2").then(m => {
    runtime = m.default;
    runtime.setProgressListener(publish);
    return runtime;
  }).catch(error => { runtimePromise = null; throw error; });
  return runtimePromise;
}
const api = {
  async enable() {
    publish({ status: "Loading BS-RoFormer from your R2 bucket…", progress: null, ready: false, loading: true, enabled: true });
    try { const model = await getRuntime(); return await model.enable(); }
    catch (error) { publish({ status: error?.message || "Could not load BS-RoFormer.", ready: false, loading: false, enabled: true, error: true }); throw error; }
  },
  disable() { state.enabled = false; runtime?.disable(); publish({ status: "Off · model cached in this browser", progress: null, ready: false, loading: false, enabled: false }); },
  async separate(blob, filename, onProgress) { return (await getRuntime()).separate(blob, filename, onProgress); },
  getState() { return { ...state, ...(runtime?.getState?.() || {}) }; },
  setProgressListener(fn) { progressListener = typeof fn === "function" ? fn : null; }
};
window.__envVocalSeparator = api;
if (window.__envizionPrefs?.vocalSeparation === true) api.enable().catch(() => {});
