/* Attachments, document reading, image OCR, PDF, audio, and video handling. */
/* ----- attachments: text files, images (OCR) and PDFs. Session only, nothing is saved ----- */
globalThis.__bigBrainModules.TESS_JS = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
globalThis.__bigBrainModules.PDFJS = "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js";
globalThis.__bigBrainModules.PDFJS_WORKER = "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";
globalThis.__bigBrainModules.OCR_LANG = "eng";            // e.g. "eng+deu" for several languages
globalThis.__bigBrainModules.IMG_EXT = new Set(["png", "jpg", "jpeg", "webp", "bmp", "gif"]);
globalThis.__bigBrainModules.VIDEO_EXT = new Set(["mp4", "webm", "mov", "m4v", "mkv", "avi", "mpeg", "mpg", "3gp", "ogv", "ts", "mts", "m2ts", "wmv"]);
globalThis.__bigBrainModules.AUDIO_EXT = new Set(["mp3", "wav", "m4a", "ogg", "opus", "webm", "flac", "aac"]);
globalThis.__bigBrainModules.MAX_PDF_PAGES = 30;
globalThis.__bigBrainModules.attaching = false;
globalThis.__bigBrainModules.ocrWorker = null;
globalThis.__bigBrainModules.ocrLabel = "";
globalThis.__bigBrainModules.scriptP = {};
globalThis.__bigBrainModules.loadScript = src => globalThis.__bigBrainModules.scriptP[src] || (globalThis.__bigBrainModules.scriptP[src] = new Promise((res, rej) => {
  const el = document.createElement("script"); el.src = src; el.onload = res;
  el.onerror = () => { delete globalThis.__bigBrainModules.scriptP[src]; rej(new Error("could not load " + src.split("/")[4] + " (offline?)")); };
  document.head.append(el);
}));
globalThis.__bigBrainModules.tprogTimer = 0;

globalThis.__bigBrainModules.pendingPaste = null;

(0, globalThis.__bigBrainModules.$)("tchip").addEventListener("click", e => {
  const pb = e.target.closest("[data-paste]");
  if (pb && globalThis.__bigBrainModules.pendingPaste) { const tx = globalThis.__bigBrainModules.pendingPaste.text; globalThis.__bigBrainModules.pendingPaste = null; if (pb.dataset.paste === "chat") { (0, globalThis.__bigBrainModules.insertIntoInput)(tx); (0, globalThis.__bigBrainModules.updateTemp)(); } else { (0, globalThis.__bigBrainModules.updateTemp)(); (0, globalThis.__bigBrainModules.addFiles)([(0, globalThis.__bigBrainModules.mkPasteFile)(tx)]); } return; }
  const xb = e.target.closest("[data-exp]");
  if (xb) { const f = globalThis.__bigBrainModules.tempFiles[+xb.dataset.exp]; if (f) { globalThis.__bigBrainModules.tempFiles = globalThis.__bigBrainModules.tempFiles.filter(x => x !== f); (0, globalThis.__bigBrainModules.insertIntoInput)(f.text); (0, globalThis.__bigBrainModules.updateTemp)(); } return; }
  const sa = e.target.closest("[data-selall]");
  if (sa) { for (const f of globalThis.__bigBrainModules.tempFiles) f.selected = sa.dataset.selall === "all"; (0, globalThis.__bigBrainModules.updateTemp)(); return; }
  const a = e.target.closest("[data-f]"); if (a) { e.preventDefault(); (0, globalThis.__bigBrainModules.openFile)(globalThis.__bigBrainModules.tempFiles[+a.dataset.f]); } });
(0, globalThis.__bigBrainModules.$)("tchip").addEventListener("change", e => {
  const cb = e.target.closest("[data-sel]"); if (!cb) return;
  const f = globalThis.__bigBrainModules.tempFiles[+cb.dataset.sel]; if (!f) return;
  f.selected = cb.checked;
  if (f.kind === "video") for (const x of globalThis.__bigBrainModules.tempFiles) if (x.videoSheet && x.videoSourcePath === f.name) x.selected = cb.checked;   // a video and its contact sheets go together
  (0, globalThis.__bigBrainModules.updateTemp)();
});
(0, globalThis.__bigBrainModules.$)("video-sheet-controls").addEventListener("change",e=>{const cb=e.target.closest("[data-vsheet]");if(!cb)return;const f=globalThis.__bigBrainModules.tempFiles[+cb.dataset.vsheet];if(f){f.selected=cb.checked;(0, globalThis.__bigBrainModules.updateTemp)();}});
(0, globalThis.__bigBrainModules.$)("video-sheet-controls").addEventListener("click",e=>{const b=e.target.closest("[data-vselect]");if(!b)return;for(const f of globalThis.__bigBrainModules.tempFiles)if(f.videoSheet)f.selected=b.dataset.vselect==="all";(0, globalThis.__bigBrainModules.updateTemp)();});
globalThis.__bigBrainModules.ZIP_EXT = new Set(["zip", "docx", "xlsx", "pptx", "jar", "epub", "odt", "apk"]);
globalThis.__bigBrainModules.TEXT_EXT = new Set(["txt","md","xml","json","html","htm","css","js","ts","py","csv","tsv","svg","yml","yaml","ini","rels","log","sh","c","cpp","java","sql","rtf","tex"]);
globalThis.__bigBrainModules.JSZIP = "https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js";





globalThis.__bigBrainModules.audioShownText = f=>f.transcriptionLoading?(f.liveTranscript||""):(f.extractedText||f.liveTranscript||"");
















globalThis.__bigBrainModules.audioWorkTail = Promise.resolve();
globalThis.__bigBrainModules.audioWorkPending = 0;




// ---- Whisper device + GPU-loss recovery ---------------------------------
// Whisper starts on WebGPU. If the GPU is reset (Windows TDR, driver crash, VRAM
// pressure) or the pipeline stalls, we drop the dead sessions and continue on CPU
// (wasm) from the segment where we stopped instead of hanging forever.
globalThis.__bigBrainModules.whisperDevice = navigator.gpu ? "webgpu" : "wasm";
globalThis.__bigBrainModules.whisperPipelineDevice = "";
globalThis.__bigBrainModules.gpuLostNotified = false;
globalThis.__bigBrainModules.GPU_ERR = /webgpu|ortrun|instance reference|context.?lost|device.?(is )?lost|\bgpu\b|buffer_manager|compute pipeline|out of memory|stalled/i;


globalThis.__bigBrainModules.whisperLoadKey = "";
globalThis.__bigBrainModules.whisperIdleTimer = 0;
// Free the speech model's RAM/VRAM once it has been idle for a while; it reloads from cache in a few seconds.

// Quantising whisper-small's encoder to 4-bit wrecks its accuracy (it can output a single word for a whole song),
// so bigger models try a higher-precision encoder first and fall back step by step if a file is missing.








globalThis.__bigBrainModules.wordCount = t => (String(t || "").trim().match(/\S+/g) || []).length;
// Singing over a music bed is far easier for Whisper once the instruments are gone, so after separation the
// isolated vocal track is transcribed too; callers keep whichever transcript has more words.

globalThis.__bigBrainModules.PCM_CACHE = new WeakMap();



// Cut the audio into <=30 s windows (Whisper's native window), preferring the quietest
// moment near the end of each window so words are not split in half.









// Run one segment with live token streaming and a stall watchdog (no tokens for a while = dead GPU).



window.__envTranscribePendingAudio = async () => {
  if (globalThis.__bigBrainModules.attaching) return;
  const pending = globalThis.__bigBrainModules.tempFiles.filter(f => f.kind === "audio" && !f.extractedText);
  await Promise.all(pending.map(globalThis.__bigBrainModules.transcribeAudioInBackground));
  (0, globalThis.__bigBrainModules.updateTemp)();
};



window.__envAttachEditedImage = async (blob, name) => (0, globalThis.__bigBrainModules.addFiles)([new File([blob], name || "edited-image.png", { type: "image/png" })]);
(0, globalThis.__bigBrainModules.$)("attach").onclick = () => (0, globalThis.__bigBrainModules.$)("tf").click();
(0, globalThis.__bigBrainModules.$)("tf").onchange = e => { const l = [...e.target.files]; e.target.value = ""; (0, globalThis.__bigBrainModules.addFiles)(l); };
(0, globalThis.__bigBrainModules.$)("tchipx").onclick = () => { globalThis.__bigBrainModules.tempFiles = []; globalThis.__bigBrainModules.pendingPaste = null; (0, globalThis.__bigBrainModules.updateTemp)(); };
(0, globalThis.__bigBrainModules.$)("tview").onclick = () => {                      // check what OCR actually read
  if (!globalThis.__bigBrainModules.tempFiles.length) return;
  const cv = (0, globalThis.__bigBrainModules.newCanvas)("text"); cv.name = "attachments.txt"; cv.complete = true;
  cv.code = globalThis.__bigBrainModules.tempFiles.map(f => "===== " + f.name + (f.ocr ? " (OCR)" : "") + " =====\n" + f.text).join("\n\n");
  (0, globalThis.__bigBrainModules.$)("right").style.display = ""; (0, globalThis.__bigBrainModules.activate)(cv.id);
};
globalThis.__bigBrainModules.pasteN = 0;
(0, globalThis.__bigBrainModules.$)("in").addEventListener("paste", e => {
  const fs = [...(e.clipboardData?.files || [])]; if (fs.length) { e.preventDefault(); (0, globalThis.__bigBrainModules.addFiles)(fs); return; }
  const tx = e.clipboardData?.getData("text") || "";                       // long pasted text becomes a .txt attachment, like the Claude app
  if (tx.length > 1500 || tx.split("\n").length > 25) {
    e.preventDefault(); const words = (tx.match(/\S+/g) || []).length;
    if (words > 2000) { globalThis.__bigBrainModules.pendingPaste = { text: tx, words }; (0, globalThis.__bigBrainModules.updateTemp)(); } else (0, globalThis.__bigBrainModules.addFiles)([(0, globalThis.__bigBrainModules.mkPasteFile)(tx)]);
  }
});


(0, globalThis.__bigBrainModules.$)("left").addEventListener("dragover", e => { if (e.dataTransfer?.types?.includes("Files")) e.preventDefault(); });
(0, globalThis.__bigBrainModules.$)("left").addEventListener("drop", e => { if (e.dataTransfer?.files?.length) { e.preventDefault(); (0, globalThis.__bigBrainModules.addFiles)(e.dataTransfer.files); } });
// attachments for a normal chat answer (the code path gets them through pickFiles)

(0, globalThis.__bigBrainModules.rebuildSources)().catch(e => console.warn("sources:", e));
