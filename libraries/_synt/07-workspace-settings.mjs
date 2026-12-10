/* Workspace, preferences, settings, image generation, and tools. */
/* ===== workspace ===== */
(() => {
  const KEY = "envizion.workspace.v1";
  const blank = () => ({ tasks: [], projects: [{ id: "home", name: "My workspace", notes: "" }], activeProject: "home", skills: [], prefs: { learning: false, useFiles: true, allowWeb: true, autoSearch: true, fastSearch: true, useMemory: false, imageGeneration: false, imageStrictFilter: false, vocalSeparation: false, audioModel: "whisper-small", audioModelManuallySelected: false, audioAutoTranscribe: true, audioLanguage: "auto", audioLanguageManuallySelected: false, speechLanguage: "", speechRate: 1, largeType: false } });
  const read = () => { try { return { ...blank(), ...(JSON.parse(localStorage.getItem(KEY) || "{}")), prefs: { ...blank().prefs, ...(JSON.parse(localStorage.getItem(KEY) || "{}").prefs || {}) } }; } catch (_) { return blank(); } };
  let data = read(), currentTask = null, lastUndo = null;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (_) {} syncContext(); };
  const esc = s => String(s || "").replace(/[&<>\"]/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", "\"":"&quot;" }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const btn = (label, action, cls="") => `<button type="button" class="env-action ${cls}" data-do="${action}">${label}</button>`;
  const openBtn = document.getElementById("env-workspace-btn");
  const imageGenModal = document.createElement("div"); imageGenModal.id = "env-imagegen-modal"; imageGenModal.setAttribute("role", "dialog"); imageGenModal.setAttribute("aria-modal", "true"); imageGenModal.setAttribute("aria-label", "Image generator"); imageGenModal.style.cssText = "display:none;position:fixed;z-index:500;inset:0;background:#000b;padding:clamp(8px,2vw,24px);place-items:center";
  imageGenModal.innerHTML = `<section style="display:flex;flex-direction:column;width:min(1050px,100%);height:min(900px,100%);background:#202020;border:1px solid #444;border-radius:14px;overflow:hidden;box-shadow:0 20px 70px #000c"><header style="height:48px;flex:none;display:flex;align-items:center;gap:12px;padding:0 14px;border-bottom:1px solid #333;font:13px system-ui,sans-serif"><strong style="font-weight:550">Image generator</strong><span style="color:#aaa">NanoDiffuser · local WebGPU</span><span style="flex:1"></span><button type="button" data-imagegen-close style="border:1px solid #484848;border-radius:8px;background:#292929;padding:5px 10px">Close</button></header><main id="env-imagegen-content" style="display:grid;grid-template-columns:minmax(240px,340px) minmax(0,1fr);gap:18px;flex:1;min-height:0;padding:18px;overflow:auto;font:14px/1.5 system-ui,sans-serif"><section style="min-width:0"><label for="env-image-prompt" style="display:block;margin-bottom:6px">Describe the image</label><textarea id="env-image-prompt" maxlength="1200" placeholder="Describe what you want to see…" style="width:100%;min-height:150px;resize:vertical;padding:10px;border:1px solid #484848;border-radius:9px;background:#151515;color:#f2f2f2;font:14px/1.5 system-ui,sans-serif"></textarea><button type="button" id="env-image-generate" style="margin-top:9px;padding:8px 12px;border:1px solid #e49c06;border-radius:9px;background:#e49c06;color:#191919;font-weight:600">Generate image</button><div id="env-image-status" role="status" aria-live="polite" style="margin-top:10px;color:#ccc;overflow-wrap:anywhere">Clicking Images loads the model from your R2 bucket (about 382 MiB). It is cached by the browser when possible.</div><progress id="env-image-progress" max="100" value="0" style="display:none;width:100%;height:8px;margin-top:8px;accent-color:#e49c06"></progress><p style="color:#999;font-size:12px;margin-top:12px">Creates a 512 × 512 image on this device. WebGPU is required. Model files are served from this app’s Cloudflare R2 bucket.</p></section><section id="env-image-preview" style="display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:0;min-height:280px;border:1px solid #383838;border-radius:12px;background:#171717;padding:14px"><canvas id="env-image-canvas" width="512" height="512" aria-label="Generated image" style="display:none;max-width:100%;max-height:100%;object-fit:contain;border-radius:8px"></canvas><div id="env-image-empty" style="color:#888;text-align:center">Your generated image will appear here.</div><button type="button" id="env-image-download" style="display:none;margin-top:12px;padding:6px 11px;border:1px solid #555;border-radius:8px;background:#292929">Download PNG</button></section></main><footer style="flex:none;padding:7px 14px;border-top:1px solid #333;color:#999;font:11px system-ui,sans-serif">NanoDiffuser model · <a href="https://huggingface.co/utkucoban/NanoDiffuser" target="_blank" rel="noopener" style="color:#f3bd50">model card and license</a></footer></section>`;
  document.body.append(imageGenModal);
  const imagePrompt = imageGenModal.querySelector("#env-image-prompt"), imageStatus = imageGenModal.querySelector("#env-image-status"), imageProgress = imageGenModal.querySelector("#env-image-progress"), imageCanvas = imageGenModal.querySelector("#env-image-canvas"), imageEmpty = imageGenModal.querySelector("#env-image-empty"), imageGenerateBtn = imageGenModal.querySelector("#env-image-generate"), imageDownloadBtn = imageGenModal.querySelector("#env-image-download");
  let imageEnginePromise = null, imageModelPromise = null, imageModel = null;
  let imageLoadMessage = "Image generation is off. Enable it here to load the model from R2.", imageLoadPercent = 0;
  const setImageLoadState = (message, percent = null) => {
    imageLoadMessage = String(message || "");
    if (Number.isFinite(percent)) imageLoadPercent = Math.max(0, Math.min(100, Number(percent)));
    imageStatus.textContent = imageLoadMessage;
    if (imageProgress) { imageProgress.style.display = Number.isFinite(percent) ? "block" : "none"; if (Number.isFinite(percent)) imageProgress.value = imageLoadPercent; }
    const status = document.getElementById("env-image-model-status"); if (status) status.textContent = imageLoadMessage;
    const progress = document.getElementById("env-image-model-progress"); if (progress && Number.isFinite(percent)) { progress.hidden = false; progress.value = imageLoadPercent; }
  };
  window.__envImageGenerationState = () => ({ enabled: data.prefs.imageGeneration === true, ready: !!imageModel, loading: !!imageModelPromise, status: imageLoadMessage });
  const imageModelProgress = new Set();
  const loadImageModel = (onProgress = null) => {
    if (imageModel) { setImageLoadState("Image model ready; it is cached in this browser.", 100); onProgress?.("Image model ready", 100); return Promise.resolve(imageModel); }
    if (onProgress) imageModelProgress.add(onProgress);
    if (imageModelPromise) return imageModelPromise;
    if (!navigator.gpu) { const error = new Error("WebGPU is unavailable. Open this app in a current Chrome or Edge browser with hardware acceleration enabled."); setImageLoadState(error.message); return Promise.reject(error); }
    setImageLoadState("Loading the image model from your R2 bucket…", 0);
    imageModelPromise = (imageEnginePromise || (imageEnginePromise = import("https://pub-406a7f3fa4d44f41b5317520aa1aaf4a.r2.dev/NanoDiffuser/runtime/nanodiffuser-engine.js?v=parallel3"))).then(async engine => {
      const sourceFetch = window.fetch, modelBase = "https://pub-406a7f3fa4d44f41b5317520aa1aaf4a.r2.dev/NanoDiffuser/";
      // Keep the existing R2 assets.json untouched; its older inventory is normalized here to the exact R2 object sizes.
      const currentModelFiles = [
        ["manifest.json",708],["text_encoder_q4.onnx",165192],["text_encoder_q4.onnx.data",66276792],
        ["unet_mixed_q4q8.onnx",58597136],["unet_mixed_q4q8.onnx.data",269300480],
        ["vae_decoder_fp16.onnx",29879],["vae_decoder_fp16.onnx.data",2441088],
        ["tokenizer/tokenizer.json",3887151],["tokenizer/tokenizer_config.json",406]
      ].map(([path,bytes]) => ({path,bytes}));
      // Let the R2-backed model loader fetch each complete model file directly.
      // In particular, do not split the large U-Net weights into custom ranges.
      const patchedFetch = async (resource, options) => {
        const requested = resource instanceof Request ? resource.url : String(resource);
        const path = requested.split("?")[0];
        const response = await sourceFetch.call(window, resource, options);
        if (!response.ok || path !== modelBase + "assets.json") return response;
        return new Response(JSON.stringify({revision:"1ddd730293a25d47a4393a372c21c18f00c16dfa",files:currentModelFiles}), {status:200,headers:{"Content-Type":"application/json"}});
      };
      window.fetch = patchedFetch;
      try { return await engine.loadModel((message, percent) => { setImageLoadState(message, percent); for (const report of imageModelProgress) report("load", message, percent); }); }
      finally { if (window.fetch === patchedFetch) window.fetch = sourceFetch; }
    }).then(model => { imageModel = model; setImageLoadState("Image model ready; it is cached in this browser.", 100); for (const report of imageModelProgress) report("load", "Image model ready", 100); return model; }).catch(error => { imageModelPromise = null; setImageLoadState(error?.message || "Could not load the image model from R2."); throw error; }).finally(() => imageModelProgress.clear());
    return imageModelPromise;
  };
  imageGenModal.querySelector("[data-imagegen-close]").onclick = () => { imageGenModal.style.display = "none"; };
  imageGenModal.addEventListener("click", e => { if (e.target === imageGenModal) imageGenModal.style.display = "none"; });
  imageGenerateBtn.onclick = async () => {
    const promptText = imagePrompt.value.trim(); if (!promptText) { imageStatus.textContent = "Describe the image first."; imagePrompt.focus(); return; }
    imageGenerateBtn.disabled = true; imageDownloadBtn.style.display = "none"; imageProgress.style.display = "block";
    try {
      const [engine, model] = await Promise.all([imageEnginePromise || (imageEnginePromise = import("https://pub-406a7f3fa4d44f41b5317520aa1aaf4a.r2.dev/NanoDiffuser/runtime/nanodiffuser-engine.js?v=parallel3")), loadImageModel()]);
      const seed = crypto.getRandomValues(new Uint32Array(1))[0];
      const result = await engine.generateImage({ prompt: promptText, seed, modelFolder: model, onProgress: (message, percent) => { imageStatus.textContent = message; imageProgress.value = Number(percent) || 0; } });
      imageCanvas.getContext("2d").putImageData(result.imageData, 0, 0); imageCanvas.style.display = "block"; imageEmpty.style.display = "none"; imageDownloadBtn.style.display = "inline-block";
      imageStatus.textContent = `Generated in ${(result.elapsedMs / 1000).toFixed(1)} seconds · seed ${seed}. Try another prompt to check its results.`; imageProgress.value = 100;
    } catch (error) { imageStatus.textContent = error?.message || "Image generation failed."; }
    finally { imageGenerateBtn.disabled = false; }
  };
  imageDownloadBtn.onclick = () => { imageCanvas.toBlob(blob => { if (!blob) return; const url = URL.createObjectURL(blob), link = document.createElement("a"); link.href = url; link.download = "generated-image.png"; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }, "image/png"); };
  window.__envGenerateImage = async (promptText, onProgress = null) => {
    const engine = await (imageEnginePromise || (imageEnginePromise = import("https://pub-406a7f3fa4d44f41b5317520aa1aaf4a.r2.dev/NanoDiffuser/runtime/nanodiffuser-engine.js?v=parallel3")));
    const model = await loadImageModel((message, percent) => onProgress?.("load", message, percent));
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    const result = await engine.generateImage({prompt:promptText,seed,modelFolder:model,onProgress:(message,percent)=>onProgress?.("generate",message,percent)});
    return {...result,seed};
  };
  document.addEventListener("keydown", e => { if (e.key === "Escape" && imageGenModal.style.display !== "none") imageGenModal.style.display = "none"; });
  const mic = document.createElement("button"); mic.id = "env-voice-btn"; mic.type = "button"; mic.title = "Dictate with your browser's speech recognition"; mic.setAttribute("aria-label", "Start voice dictation"); mic.textContent = "🎙"; document.getElementById("attach").after(mic);
  const panel = document.createElement("aside"); panel.id = "env-workspace"; panel.setAttribute("role", "dialog"); panel.setAttribute("aria-modal", "true"); panel.setAttribute("aria-label", "AI workspace"); document.body.append(panel);
  const backdrop=document.createElement("div");backdrop.id="env-workspace-backdrop";backdrop.hidden=true;document.body.append(backdrop);backdrop.onclick=()=>panel.classList.remove("open");new MutationObserver(()=>{backdrop.hidden=!panel.classList.contains("open");}).observe(panel,{attributes:true,attributeFilter:["class"]});
  const prompt = document.getElementById("in");
  function syncContext() {
    window.__envizionPrefs = data.prefs;
    data.prefs.audioModel = data.prefs.audioModelManuallySelected && data.prefs.audioModel === "whisper-tiny" ? "whisper-tiny" : "whisper-small";
    if (!data.prefs.audioLanguageManuallySelected) data.prefs.audioLanguage = "auto";
    else data.prefs.audioLanguage = String(data.prefs.audioLanguage || "auto").trim() || "auto";
    window.__envAudioModel = data.prefs.audioModel;
    window.__envAudioAutoTranscribe = data.prefs.audioAutoTranscribe !== false;
    window.__envAudioLanguage = data.prefs.audioLanguage || "auto";
    const p = data.projects.find(x => x.id === data.activeProject);
    window.__envPromptContext = p && p.notes ? `Project: ${p.name}\n${p.notes}` : ""; { const pn=(data.prefs.profile||{}).nick; if(pn) window.__envPromptContext="The user's name is "+pn+".\n"+window.__envPromptContext; }
    document.body.classList.toggle("env-large-type", !!data.prefs.largeType);
    const web = document.getElementById("searchmode"); if (web) { web.disabled = data.prefs.allowWeb === false; web.title = web.disabled ? "Web search is disabled in Workspace controls" : "Allow web lookup for this message when it would help"; }
  }
  function render() {
    syncContext();
    const tab = panel.dataset.tab || "tasks";
    const tasks = data.tasks.slice().reverse();
    const projects = data.projects.map(p => `<option value="${esc(p.id)}" ${p.id === data.activeProject ? "selected" : ""}>${esc(p.name)}</option>`).join("");
    panel.innerHTML = `<button class="env-action env-close" data-do="close" aria-label="Close workspace">Close</button><h2>AI workspace</h2><p>Fast local chat, supported tools, saved project context and task history.</p>
      <nav aria-label="Workspace sections">${[["tasks","Tasks"],["projects","Projects"],["knowledge","Knowledge"],["skills","Skills"],["explore","Scenario lab"],["controls","Controls"]].map(([id,n])=>`<button data-tab="${id}" class="${tab===id?"on":""}">${n}</button>`).join("")}</nav>
      <section class="env-section ${tab==="tasks"?"on":""}" data-section="tasks"><h3>Task inbox</h3><p class="env-muted">Requests run through the current local model and available tools. Search is parallel across providers where supported; answer speed still depends on the browser, network and model.</p>${btn("🔊 Read latest answer","speak")}${btn("↶ Undo last canvas edit","undo")}${tasks.length ? tasks.map(t=>`<article class="env-item"><strong>${esc(t.text)}</strong><div class="env-muted"><span class="env-task-status ${t.error?"failed":""}">${esc(t.status)}</span> · ${esc(new Date(t.at).toLocaleString())} · ${t.sources.length} source links</div>${t.answer?`<div class="env-muted">${esc(t.answer.slice(0,240))}</div>`:""}${t.sources.length?`<div class="env-links">${t.sources.map(s=>`<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a>`).join("")}</div>`:""}${btn("Review this answer","review","")}</article>`).join(""):`<div class="env-item env-muted">Your completed requests will appear here.</div>`}</section>
      <section class="env-section ${tab==="projects"?"on":""}" data-section="projects"><h3>Project dashboard</h3><label for="env-project-select">Active project</label><select id="env-project-select">${projects}</select><label for="env-project-name">Project name</label><input id="env-project-name" type="text" placeholder="e.g. Science fair project"><label for="env-project-notes">Project notes and decisions</label><textarea id="env-project-notes" placeholder="Context to remember for this project"></textarea>${btn("Save project notes","save-project","env-primary")}${btn("＋ New project","new-project")}${btn("Delete active project","delete-project")}</section>
      <section class="env-section ${tab==="knowledge"?"on":""}" data-section="knowledge"><h3>Personal knowledge library</h3><p class="env-muted">Search saved chats and extracted text from their uploaded files on this device.</p><label for="env-memory-query">Search your saved conversations</label><input id="env-memory-query" type="text" placeholder="A topic, question or phrase">${btn("Search my library","search-memory","env-primary")}<div id="env-memory-results" aria-live="polite"></div></section>
      <section class="env-section ${tab==="skills"?"on":""}" data-section="skills"><h3>Reusable skills</h3><label for="env-skill-name">Skill name</label><input id="env-skill-name" type="text" placeholder="e.g. Turn notes into a revision guide"><label for="env-skill-prompt">Instructions to reuse</label><textarea id="env-skill-prompt" placeholder="Describe the steps or format you want repeated"></textarea>${btn("Save skill","save-skill","env-primary")}${data.skills.length?data.skills.map(s=>`<article class="env-item"><strong>${esc(s.name)}</strong><div class="env-muted">${esc(s.prompt)}</div>${btn("Run skill","run-skill")}${btn("Delete","delete-skill")}</article>`).join(""):`<div class="env-muted">Skills stay in this browser.</div>`}</section>
      <section class="env-section ${tab==="explore"?"on":""}" data-section="explore"><h3>Scenario lab</h3><p class="env-muted">Build a clear what-if question with assumptions and outcomes to examine. The local model gives a reasoned exploration, not a guaranteed forecast.</p><label for="env-scenario">Scenario and assumptions</label><textarea id="env-scenario" placeholder="What situation should be explored? What assumptions should stay fixed?"></textarea><label for="env-outcomes">Compare these outcomes</label><input id="env-outcomes" type="text" placeholder="e.g. cost, time, risks, likely trade-offs">${btn("Explore scenario in chat","run-scenario","env-primary")}</section>
      <section class="env-section ${tab==="controls"?"on":""}" data-section="controls"><h3>Speed, access and accessibility</h3><label id="env-fast-setting" hidden aria-hidden="true" data-availability="not-available-yet"><input id="env-fast" type="checkbox" ${data.prefs.fastSearch?"checked":""}> Fast search: parallel multi-source lookup; expand only if evidence is weak <span>Not available yet</span></label><label><input id="env-auto-search" type="checkbox" ${data.prefs.autoSearch?"checked":""}> Let AI search when it needs fresh or broader sources</label><label><input id="env-memory" type="checkbox" ${data.prefs.useMemory?"checked":""}> Let answers use relevant saved chats (local scan may take longer)</label><label><input id="env-learning" type="checkbox" ${data.prefs.learning?"checked":""}> Learning mode: explain ideas and add practice when useful</label><label><input id="env-files" type="checkbox" ${data.prefs.useFiles?"checked":""}> Allow uploaded and project files in answers</label><label><input id="env-web" type="checkbox" ${data.prefs.allowWeb?"checked":""}> Allow internet search at all</label><h4>Image generation</h4><div class="env-toggle-setting"><div><strong>Image generation in chat</strong><span class="env-toggle-state" id="env-image-generation-state">${data.prefs.imageGeneration?"On":"Off"}</span></div><button type="button" class="env-switch" id="env-image-generation" role="switch" aria-label="Image generation in chat" aria-checked="${data.prefs.imageGeneration?"true":"false"}"><span></span></button></div><label><input id="env-image-strict-filter" type="checkbox" ${data.prefs.imageStrictFilter?"checked":""}> Extra image content filter</label><p class="env-muted">When on, applies stricter checks to suggestive requests; it uses no extra AI call. Explicit sexual or nude requests remain unavailable.</p><p class="env-muted" id="env-image-model-status">${esc(imageLoadMessage)}</p><progress id="env-image-model-progress" max="100" value="${imageLoadPercent}" ${imageLoadPercent>0?"":"hidden"} style="width:100%;height:8px;accent-color:#e49c06"></progress><p class="env-muted">When enabled, the model loads from your R2 bucket here. Then ask for an image in chat; the AI refines the prompt and shows the result in the conversation.</p><h4>Vocal separation</h4><div class="env-toggle-setting"><div><strong>Vocal separation in chat</strong><span class="env-toggle-state" id="env-vocal-separation-state">${data.prefs.vocalSeparation?"On":"Off"}</span></div><button type="button" class="env-switch" id="env-vocal-separation" role="switch" aria-label="Vocal separation in chat" aria-checked="${data.prefs.vocalSeparation?"true":"false"}"><span></span></button></div><p class="env-muted" id="env-vocal-separator-status">${esc(window.__envVocalSeparator?.getState().status || (data.prefs.vocalSeparation?"Loading the vocal model from your R2 bucket…":"Off"))}</p><progress id="env-vocal-separator-progress" max="100" value="0" hidden style="width:100%;height:8px;accent-color:#e49c06"></progress><p class="env-muted">BS-RoFormer · about 325 MB. It loads from R2 key Demucs2/bs_roformer_fp16.onnx when enabled. Audio stays in this tab. During separation, Qwen and Whisper are unloaded to free GPU memory; the full track is processed in one pass. They load again only when needed.</p><h4>Transcription model</h4><label for="env-audio-model">Speech model</label><select id="env-audio-model"><option value="whisper-tiny" ${data.prefs.audioModel==="whisper-tiny"?"selected":""}>Whisper tiny · fast · 95.5 MiB</option><option value="whisper-small" ${data.prefs.audioModel==="whisper-small"?"selected":""}>Whisper small · higher accuracy · about 300 MB</option></select><p class="env-muted">Whisper Small is the default multilingual model for better recognition. Tiny is available as a faster, lighter option. Small files must be in your R2 bucket under whisper-small; this app does not fall back to another host.</p><h4>Audio</h4><label><input id="env-audio-auto" type="checkbox" ${data.prefs.audioAutoTranscribe!==false?"checked":""}> Automatically transcribe audio when attached</label><label for="env-audio-language">Audio language · auto-detected by default</label><input id="env-audio-language" list="env-audio-language-options" value="${esc(data.prefs.audioLanguage||"auto")}" placeholder="Auto-detect or type a language" autocomplete="off"><datalist id="env-audio-language-options"><option value="auto"></option><option value="arabic"></option><option value="english"></option><option value="french"></option><option value="spanish"></option><option value="german"></option><option value="urdu"></option><option value="turkish"></option><option value="russian"></option><option value="japanese"></option><option value="korean"></option><option value="chinese"></option><option value="mandarin"></option><option value="cantonese"></option><option value="indonesian"></option><option value="hindi"></option><option value="persian"></option><option value="bengali"></option><option value="portuguese"></option><option value="italian"></option><option value="dutch"></option><option value="vietnamese"></option><option value="thai"></option><option value="hebrew"></option><option value="somali"></option><option value="swahili"></option><option value="tamil"></option><option value="telugu"></option><option value="punjabi"></option><option value="greek"></option><option value="polish"></option><option value="ukrainian"></option><option value="malay"></option><option value="filipino"></option><option value="danish"></option><option value="finnish"></option><option value="norwegian"></option><option value="swedish"></option><option value="czech"></option><option value="romanian"></option><option value="hungarian"></option><option value="serbian"></option><option value="croatian"></option><option value="bulgarian"></option><option value="amharic"></option><option value="hausa"></option><option value="yoruba"></option><option value="zulu"></option></datalist><p class="env-muted">Audio stays on this device. Whisper tiny is fast; Whisper small is the stronger multilingual option after its model files are placed in your R2 bucket. Language is detected automatically by default; a language can be pinned here if needed. Speech stays in its original language.</p><h4>Spoken answers</h4><label for="env-speech-language">Voice language override</label><select id="env-speech-language"><option value="" selected>Use browser default</option><option value="en-US" >English (US)</option><option value="en-GB" >English (UK)</option><option value="ar" >Arabic</option><option value="fr-FR" >French</option><option value="es-ES" >Spanish</option></select><label for="env-speech-rate">Speaking speed</label><select id="env-speech-rate"><option value="0.8" >Slower</option><option value="1" selected>Normal</option><option value="1.2" >Faster</option></select><p class="env-muted">Read latest answer uses voices available in your browser/device. This works immediately; it is not a separate downloadable voice model.</p><label><input id="env-large" type="checkbox" ${data.prefs.largeType?"checked":""}> Larger chat text</label><p class="env-muted">Workspace notes, tasks and skills are saved in this browser. If internet search is enabled, the search query is sent to search providers. The built-in 2B model has limited stored knowledge; files and search add evidence, but cannot make it know everything.</p>${btn("Download active canvas","export-canvas")}${btn("Export workspace data","export-data")}${btn("Clear workspace data","clear-data")}</section>`;
    window.__sxBuild(panel,data,save); panel.scrollTop=0;
    panel.querySelector("#env-speech-language").value = data.prefs.speechLanguage || "";
    panel.querySelector("#env-speech-rate").value = String(data.prefs.speechRate || 1);
    const project = data.projects.find(p => p.id === data.activeProject);
    if (project) { panel.querySelector("#env-project-name").value = project.name; panel.querySelector("#env-project-notes").value = project.notes || ""; }
    if (lastUndo) panel.querySelector('[data-do="undo"]').disabled = false; else panel.querySelector('[data-do="undo"]').disabled = true;
  }
  openBtn.onclick = () => { const opening=!panel.classList.contains("open"); panel.dataset.tab = panel.dataset.tab||"account"; panel.classList.toggle("open",opening); if(opening)render(); };
  panel.addEventListener("click", e => {
    if (e.target.closest("#env-image-generation")) {
      data.prefs.imageGeneration = !data.prefs.imageGeneration; save();
      const enabled = data.prefs.imageGeneration, toggle = panel.querySelector("#env-image-generation"), state = panel.querySelector("#env-image-generation-state");
      toggle?.setAttribute("aria-checked", String(enabled)); if (state) state.textContent = enabled ? "On" : "Off";
      if (enabled) { setImageLoadState("Loading the image model from your R2 bucket…", 0); loadImageModel().catch(() => {}); }
      else { const status = document.getElementById("env-image-model-status"); if (status) status.textContent = imageModel ? "Image generation is off. The model remains cached in this browser." : "Image generation is off."; const progress = document.getElementById("env-image-model-progress"); if (progress) progress.hidden = true; }
      return;
    }
    if (e.target.closest("#env-vocal-separation")) {
      data.prefs.vocalSeparation = !data.prefs.vocalSeparation; save();
      const enabled = data.prefs.vocalSeparation, toggle = panel.querySelector("#env-vocal-separation"), state = panel.querySelector("#env-vocal-separation-state");
      toggle?.setAttribute("aria-checked", String(enabled)); if (state) state.textContent = enabled ? "On" : "Off";
      if (enabled) {
        const statusEl = panel.querySelector("#env-vocal-separator-status"); if (statusEl) statusEl.textContent = "Loading the vocal model from your R2 bucket…";
        const separator = window.__envVocalSeparator;
        if (!separator) { if (statusEl) statusEl.textContent = "Vocal separator code did not load. Confirm vocal-separator.js is deployed beside index.html, then reload the page."; }
        else (0, globalThis.__bigBrainModules.runAudioWork)("separation", async () => {
          while (globalThis.__bigBrainModules.busy) await new Promise(resolve => setTimeout(resolve, 120));
          (0, globalThis.__bigBrainModules.setBusy)(true);
          try {
            (0, globalThis.__bigBrainModules.status)("Releasing Qwen and Whisper memory before loading vocal separation…");
            await (0, globalThis.__bigBrainModules.releaseModelsForAudioSeparation)();
            await separator.enable();
          } catch (error) {
            const out = panel.querySelector("#env-vocal-separator-status");
            if (out) out.textContent = "Could not load the separator engine or R2 model: " + (error?.message || error);
          } finally { (0, globalThis.__bigBrainModules.setBusy)(false); (0, globalThis.__bigBrainModules.status)("✔ ready"); }
        });
      } else if (window.__envVocalSeparator) window.__envVocalSeparator.disable();
      return;
    }
    const tab = e.target.closest("button[data-tab]"); if (tab) { panel.dataset.tab = tab.dataset.tab; render(); return; }
    const b = e.target.closest("[data-do]"); if (!b) return; const action = b.dataset.do;
    if (action === "close") panel.classList.remove("open");
    if (action === "speak") { const a = [...document.querySelectorAll("#log .a .t")].reverse().find(x=>x.textContent.trim()); if (!a || !window.speechSynthesis) return; speechSynthesis.cancel(); const u=new SpeechSynthesisUtterance(a.textContent.slice(0,6000)), p=data.prefs||{}; if(p.speechLanguage)u.lang=p.speechLanguage;u.rate=Math.max(.7,Math.min(1.3,Number(p.speechRate)||1));speechSynthesis.speak(u); }
    if (action === "search-memory") {
      const q=panel.querySelector("#env-memory-query").value.trim(), box=panel.querySelector("#env-memory-results");
      if(!q){box.textContent="Enter a topic or question to search.";return;}
      box.textContent="Searching saved chats and their file text on this device…";
      window.CHATS?.findRelated(q,8).then(rows=>{if(!panel.isConnected||!panel.classList.contains("open"))return;const out=panel.querySelector("#env-memory-results");if(!out)return;out.innerHTML=rows.length?rows.map(r=>'<article class="env-item" data-chat-id="'+esc(r.chat_id)+'"><strong>'+esc(r.title)+'</strong><div class="env-muted">Earlier question: '+esc(r.question)+'</div>'+(r.file?'<div class="env-muted">File: '+esc(r.file)+'</div><div>'+esc(r.excerpt)+'</div>':'<div>'+esc(r.answer.slice(0,400))+'</div>')+btn("Open chat","open-memory")+'</article>').join(""):"No related saved conversations found.";}).catch(()=>{const out=panel.querySelector("#env-memory-results");if(out)out.textContent="Could not search saved chats.";});
    }
    if (action === "open-memory") { const id=b.closest("[data-chat-id]")?.dataset.chatId;if(id)window.CHATS?.open(id);panel.classList.remove("open"); }
    if (action === "undo" && lastUndo && window.__envizionUndoCanvas?.(lastUndo)) { lastUndo = null; render(); }
    if (action === "save-project") { const p=data.projects.find(x=>x.id===data.activeProject); if(p){p.name=panel.querySelector("#env-project-name").value.trim()||"My workspace";p.notes=panel.querySelector("#env-project-notes").value.trim();save();render();} }
    if (action === "new-project") { const p={id:uid(),name:"New project",notes:""};data.projects.push(p);data.activeProject=p.id;save();render(); }
    if (action === "delete-project") { if(data.projects.length<2){alert("Keep at least one project in your workspace.");return;}data.projects=data.projects.filter(p=>p.id!==data.activeProject);data.activeProject=data.projects[0].id;save();render(); }
    if (action === "save-skill") { const name=panel.querySelector("#env-skill-name").value.trim(), text=panel.querySelector("#env-skill-prompt").value.trim();if(!name||!text){alert("Add a name and instructions first.");return;}data.skills.push({id:uid(),name,prompt:text});save();render(); }
    if (action === "run-skill" || action === "delete-skill") { const item=b.closest(".env-item"), name=item?.querySelector("strong")?.textContent, skill=data.skills.find(s=>s.name===name);if(!skill)return;if(action==="delete-skill"){data.skills=data.skills.filter(s=>s.id!==skill.id);save();render();}else{prompt.value=`Use this saved workflow: ${skill.prompt}\n\nMy task: `;prompt.focus();panel.classList.remove("open");} }
    if (action === "run-scenario") { const scenario=panel.querySelector("#env-scenario").value.trim(), outcomes=panel.querySelector("#env-outcomes").value.trim();if(!scenario){alert("Describe the scenario first.");return;}prompt.value=`Explore this hypothetical scenario. State assumptions, compare possible outcomes and trade-offs, identify uncertainties, and do not present estimates as facts.\n\nScenario: ${scenario}\n\nCompare: ${outcomes||"benefits, risks, cost and time"}`;prompt.focus();panel.classList.remove("open"); }
    if (action === "review") { const task=data.tasks.find(t=>t.text===b.closest(".env-item")?.querySelector("strong")?.textContent);if(task){prompt.value=`Review your previous answer for factual gaps, unsupported claims, calculation errors, and missing caveats. Explain any corrections clearly. Previous request: ${task.text}\nPrevious answer: ${task.answer}`;prompt.focus();panel.classList.remove("open");} }
    if (action === "export-canvas") { const c=window.__envizionExportCanvas?.();if(!c){alert("Create or open a canvas first.");return;}download(c.name||"canvas.txt",c.code,"text/plain"); }
    if (action === "export-data") download("envizion-workspace.json",JSON.stringify(data,null,2),"application/json");
    if (action === "clear-data") { if(confirm("Delete saved projects, skills, and task history from this browser? Saved chats are managed separately in Chats.")){data=blank();lastUndo=null;save();render();} }
  });
  panel.addEventListener("change", e => {
    if(e.target.id==="env-image-strict-filter"){data.prefs.imageStrictFilter=e.target.checked;save();}
    if(e.target.id==="env-project-select"){data.activeProject=e.target.value;save();render();}
    if(e.target.id==="env-learning"){data.prefs.learning=e.target.checked;save();}
    if(e.target.id==="env-auto-search"){data.prefs.autoSearch=e.target.checked;save();}
    if(e.target.id==="env-memory"){data.prefs.useMemory=e.target.checked;save();}
    if(e.target.id==="env-audio-model"){data.prefs.audioModel=e.target.value;data.prefs.audioModelManuallySelected=true;save();}
    if(e.target.id==="env-audio-auto"){data.prefs.audioAutoTranscribe=e.target.checked;save();if(e.target.checked)window.__envTranscribePendingAudio?.().catch(()=>{});}
    if(e.target.id==="env-audio-language"){data.prefs.audioLanguage=e.target.value;data.prefs.audioLanguageManuallySelected=true;save();}
    if(e.target.id==="env-speech-language"){data.prefs.speechLanguage=e.target.value;save();}
    if(e.target.id==="env-speech-rate"){data.prefs.speechRate=Number(e.target.value)||1;save();}
    if(e.target.id==="env-fast"){data.prefs.fastSearch=e.target.checked;save();}
    if(e.target.id==="env-files"){data.prefs.useFiles=e.target.checked;save();}
    if(e.target.id==="env-web"){data.prefs.allowWeb=e.target.checked;save();}
    if(e.target.id==="env-large"){data.prefs.largeType=e.target.checked;save();}
  });
  window.addEventListener("env-vocal-separator-progress", e => {
    const status = panel.querySelector("#env-vocal-separator-status"), progress = panel.querySelector("#env-vocal-separator-progress");
    if (status) status.textContent = e.detail?.status || "Vocal separator status unavailable.";
    if (progress) { const value = Number(e.detail?.progress); progress.hidden = !Number.isFinite(value); if (Number.isFinite(value)) progress.value = value; }
  });
  document.addEventListener("keydown",e=>{if(e.key==="Escape")panel.classList.remove("open");});
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  mic.disabled=!SR;mic.title=SR?"Dictate into the chat using your browser's speech recognition":"Voice dictation is not supported in this browser";
  mic.onclick=()=>{if(!SR)return;const rec=new SR(),base=prompt.value;rec.lang=navigator.language||"en-US";rec.interimResults=true;rec.onresult=e=>{let t="";for(let i=0;i<e.results.length;i++)t+=e.results[i][0].transcript;prompt.value=(base?base+" ":"")+t;prompt.dispatchEvent(new Event("input"));};rec.onerror=e=>{mic.textContent="🎙";mic.title="Dictation failed: "+e.error;};rec.onend=()=>mic.textContent="🎙";mic.textContent="Listening…";rec.start();};
  function download(name,text,type){const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);}
  window.addEventListener("env-task-start",e=>{window.__envTaskError="";currentTask={id:uid(),text:e.detail.text,at:Date.now(),status:"Working",answer:"",sources:[],error:""};data.tasks.push(currentTask);data.tasks=data.tasks.slice(-100);lastUndo=null;save();if(panel.classList.contains("open"))render();});
  window.addEventListener("env-task-end",e=>{if(!currentTask)return;Object.assign(currentTask,{status:e.detail.error?"Needs attention":/^Stopped\b/i.test(e.detail.answer||"")?"Stopped":"Completed",answer:e.detail.answer||"",sources:e.detail.sources||[],error:e.detail.error||""});if(e.detail.undo)lastUndo=e.detail.undo;save();currentTask=null;if(panel.classList.contains("open"))render();});
  syncContext();
  if(data.prefs.imageGeneration) loadImageModel().catch(()=>{});
  window.addEventListener("DOMContentLoaded", () => {
    if (data.prefs.vocalSeparation && !window.__envVocalSeparator) {
      const status = panel.querySelector("#env-vocal-separator-status");
      if (status) status.textContent = "Vocal separator code did not load. Confirm vocal-separator.js is deployed beside index.html, then reload the page.";
    }
  }, { once: true });
})();
