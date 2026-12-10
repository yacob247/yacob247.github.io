/* Python execution, calculator, and web search integrations: function declarations. Loaded before feature initialisation. */
globalThis.__bigBrainModules.pyWorkerMain = function pyWorkerMain() {            // runs inside a Web Worker (self-contained)
  const BASE = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/", DIR = "/mnt/data";
  importScripts(BASE + "pyodide.js");
  let py = null, ready = null, buf = [];
  async function init(prelude) {
    py = await loadPyodide({ indexURL: BASE });
    py.setStdout({ batched: s => buf.push(s) });
    py.setStderr({ batched: s => buf.push(s) });
    py.FS.mkdirTree(DIR); py.FS.chdir(DIR);
    py.runPython("import os\nos.environ['MPLBACKEND'] = 'Agg'");
    if (prelude) py.runPython(prelude);
  }
  function walk(dir, res) {
    for (const n of py.FS.readdir(dir)) {
      if (n === "." || n === ".." || res.length >= 300) continue;
      const p = dir + "/" + n, st = py.FS.stat(p);
      if (py.FS.isDir(st.mode)) walk(p, res);
      else res.push({ path: p.slice(DIR.length + 1), size: st.size, mtime: +st.mtime });
    }
    return res;
  }
  self.onmessage = async e => {
    const m = e.data;
    try {
      if (!ready) ready = init(m.prelude);
      try { await ready; } catch (x) { ready = null; throw x; }
      if (m.type === "init") return self.postMessage({ id: m.id, type: "ok" });
      if (m.type === "read") {
        const c = new Uint8Array(py.FS.readFile(DIR + "/" + m.path));
        return self.postMessage({ id: m.id, type: "file", buf: c.buffer }, [c.buffer]);
      }
      for (const u of m.uploads || []) py.FS.writeFile(DIR + "/" + u.name, new Uint8Array(u.buf));
      buf = []; let err = "", value = "";
      try {
        const installs = [], noDeps = [];
        if (/\b(?:from|import)\s+docx\b/.test(m.code)) { await py.loadPackage(["lxml", "typing-extensions"]); installs.push("python-docx>=1.2.0"); }
        if (/\b(?:from|import)\s+openpyxl\b/.test(m.code)) { await py.loadPackage("et-xmlfile"); installs.push("openpyxl>=3.1.2"); }
        if (/\b(?:from|import)\s+pptx\b/.test(m.code)) { await py.loadPackage(["lxml", "pillow"]); installs.push("python-pptx>=0.6.23"); }
        const pdfHelper = /\bpdf_make\s*\(/.test(m.code);
        if (/\b(?:from|import)\s+pypdf\b/.test(m.code) || pdfHelper) installs.push("pypdf>=5.4.0");
        if (/\b(?:from|import)\s+reportlab\b/.test(m.code) || pdfHelper) { await py.loadPackage("pillow"); installs.push("reportlab==4.4.10"); }
        if (/\b(?:from|import)\s+pdfplumber\b/.test(m.code)) { await py.loadPackage("pillow"); installs.push("pdfminer.six"); noDeps.push("pdfplumber"); }
        if (installs.length || noDeps.length) {
          await py.loadPackage("micropip");
          let packageCode = "import micropip\n";
          if (installs.length) packageCode += "await micropip.install(" + JSON.stringify(installs) + ")\n";
          if (noDeps.length) packageCode += "await micropip.install(" + JSON.stringify(noDeps) + ", deps=False)\n";
          await py.runPythonAsync(packageCode);
        }
        await py.loadPackagesFromImports(m.code);
        const r = await py.runPythonAsync(m.code);
        if (r !== undefined && r !== null) { value = String(r); if (r.destroy) r.destroy(); }
      } catch (x) { err = String(x.message || x); }
      self.postMessage({ id: m.id, type: "done", out: buf.join("\n") + (value ? (buf.length ? "\n" : "") + value : ""), err, files: walk(DIR, []) });
    } catch (x) { self.postMessage({ id: m.id, type: "error", message: String(x.message || x) }); }
  };
};

globalThis.__bigBrainModules.pyCard = function pyCard(host, n, code, label) {
  const isCalc = label === "Calculator", d = document.createElement("details"); d.className = "pyrun" + (isCalc ? " calc" : ""); d.open = true;
  d.innerHTML = (isCalc ? '<summary>Running command…</summary>' : '<summary>' + (label || 'Python') + ' ' + n + ' <i>running…</i></summary>') + '<pre class="pc"></pre><pre class="po"></pre><div class="pf"></div>';
  d.querySelector(".pc").textContent = code; host.append(d); (0, globalThis.__bigBrainModules.scrollDown)(); return d;
};

globalThis.__bigBrainModules.pyDownload = async function pyDownload(path, eng = globalThis.__bigBrainModules.PY) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([await eng.read(path)])); a.download = path.split("/").pop();
  document.body.append(a); a.click(); a.remove();
};

globalThis.__bigBrainModules.pyRender = function pyRender(d, r, errMsg, eng = globalThis.__bigBrainModules.PY) {
  const err = errMsg || (r && r.err) || "", out = (r && r.out) || "", po = d.querySelector(".po"), pf = d.querySelector(".pf");
  if (d.classList.contains("calc")) d.querySelector("summary").textContent = err ? "Command failed" : "Ran command";
  else d.querySelector("summary i").textContent = err ? "failed" : "done";
  po.className = "po" + (err ? " err" : ""); po.textContent = out + (err ? (out ? "\n" : "") + err : "");
  for (const f of (r && r.changed) || []) {
    const ext = f.path.split(".").pop().toLowerCase();
    if (globalThis.__bigBrainModules.PY_IMG[ext]) {
      const im = document.createElement("img"); im.alt = f.path; pf.append(im);
      eng.read(f.path).then(b => { im.src = URL.createObjectURL(new Blob([b], { type: globalThis.__bigBrainModules.PY_IMG[ext] })); (0, globalThis.__bigBrainModules.scrollDown)(); }).catch(() => im.remove());
    }
    const b = document.createElement("button"); b.className = "pbtn"; b.textContent = "⬇ " + f.path + " (" + (0, globalThis.__bigBrainModules.fmtSize)(f.size) + ")";
    b.onclick = () => (0, globalThis.__bigBrainModules.pyDownload)(f.path, eng).catch(e => { b.textContent = "⚠ " + e.message; });
    pf.append(b);
  }
  (0, globalThis.__bigBrainModules.scrollDown)();
};

globalThis.__bigBrainModules.fileMap = function fileMap(task, limit = 3) {                 // search attachments and pass only short, relevant context to the model
  const attached=(0, globalThis.__bigBrainModules.contextTempFiles)(),kws = [...new Set((task.toLowerCase().match(/[\p{L}\p{N}_.-]{3,}/gu) || []).filter(w => !globalThis.__bigBrainModules.STOPW.has(w)))].slice(0, 10), out = [];
  const ranked = attached.filter(globalThis.__bigBrainModules.TEXTF).map(f => {
    const body = String(f.extractedText || f.text || ""), low = (f.name + "\n" + body).toLowerCase();
    return { f, body, score: kws.reduce((n, k) => n + (low.includes(k) ? 1 : 0), 0) + (f.kind === "audio" && f.extractedText ? 10000 : 0) };
  }).sort((a, b) => b.score - a.score || attached.indexOf(b.f) - attached.indexOf(a.f));
  const chosen = ranked.filter(x => x.score > 0).slice(0, limit);
  if (!chosen.length && ranked.length && !kws.length) chosen.push(ranked[ranked.length - 1]);
  for (const { f, body } of chosen) {
    const L = body.split("\n"), sec = [], hit = [], hitLines = new Set();
    L.forEach((l, i) => { if (sec.length < 12 && globalThis.__bigBrainModules.SEC_JS.test(l)) sec.push((i + 1) + "| " + l.trim().slice(0, 90)); });
    if (kws.length) L.forEach((l, i) => { if (kws.some(k => l.toLowerCase().includes(k))) for (let j = Math.max(0, i - 1); j <= Math.min(L.length - 1, i + 1); j++) hitLines.add(j); });
    [...hitLines].sort((a, b) => a - b).slice(0, 15).forEach(i => hit.push((i + 1) + "| " + L[i].trim().slice(0, 140)));
    const extracted = f.kind !== "text" && f.kind !== "bin" && body ? " · extracted text: " + (0, globalThis.__bigBrainModules.pyName)(f) + ".extracted.txt" : "";
    out.push("ATTACHED USER FILE " + (0, globalThis.__bigBrainModules.pyName)(f) + extracted + " (" + L.length + " text lines)" + (sec.length ? "\nSections:\n" + sec.join("\n") : "") + (hit.length ? "\nRelevant passages:\n" + hit.join("\n") : ""));
  }
  return out.length ? "Relevant attachment search results (short excerpts only):\n" + out.join("\n\n") + "\n\n" : "";
};

globalThis.__bigBrainModules.pyDirect = function pyDirect(task) {                          // simple read/find/outline requests run straight away, no model guessing
  const fs = (0, globalThis.__bigBrainModules.contextTempFiles)().filter(globalThis.__bigBrainModules.TEXTF); if (!fs.length) return null;
  const f = fs.find(x => task.toLowerCase().includes(x.name.toLowerCase())) || (fs.length === 1 ? fs[0] : fs[fs.length - 1]), n = JSON.stringify((0, globalThis.__bigBrainModules.pyName)(f)); let m;
  if (/\b(edit|change|replace|fix|rewrite|delete|remove|add|insert|update)\b/i.test(task)) return null;
  if ((m = /\blines?\s+(\d+)\s*(?:-|–|to|through|and|until)\s*(\d+)/i.exec(task)) && /\b(show|view|read|display|print|see|give|what)\b/i.test(task)) return "view(" + n + ", " + m[1] + ", " + m[2] + ")";
  if ((m = /\bline\s+(\d+)\b/i.exec(task)) && /\b(show|view|read|display|print|see|what)\b/i.test(task)) return "view(" + n + ", " + Math.max(1, +m[1] - 3) + ", " + (+m[1] + 3) + ")";
  if (/\b(outline|structure|sections?|table of contents|list (?:the )?(?:functions|headings|tags))\b/i.test(task)) return "outline(" + n + ")";
  if ((m = /\b(?:find|search for|where is|locate|grep|look for)\s+["'`“‘]([^"'`”’]+)["'`”’]/i.exec(task))) return "find(" + n + ", " + JSON.stringify(m[1]) + ")";
  return null;
};

globalThis.__bigBrainModules.pyFirst = function pyFirst(task) {
  if ((0, globalThis.__bigBrainModules.isNewPdfCreationTask)(task) && !/\b(?:attached|uploaded|provided|existing|source)\s+(?:pdf|document|file|text|story|content)\b|\bfrom\s+(?:the\s+)?(?:attached|uploaded|provided|existing|source)\b/i.test(task)) {
    return "Task type: CREATE A NEW PDF FROM THE USER'S PROMPT. No source PDF is needed. Ignore unrelated attachment excerpts unless the user explicitly refers to them. Use the built-in pdf_make(path, content, ...) helper to create the requested content and layout, save a real .pdf in /mnt/data, verify it, and print PDF_CREATED with the exact filename, byte size, and page count. Never use python-docx or invent low-level PDF APIs.\nUser request: " + task;
  }
  const names = [...new Set([...globalThis.__bigBrainModules.PY.uploads.keys(), ...globalThis.__bigBrainModules.PY.known.keys()])];
  const att = (0, globalThis.__bigBrainModules.attachBlock)((0, globalThis.__bigBrainModules.queryTokens)(task), 1800, false);
  return (names.length ? "Files in /mnt/data: " + names.join(", ") + "\nUse a listed .extracted.txt companion for searchable text from an image, PDF, or Office file. For exact counts, let Python read the full selected source instead of counting this short context excerpt.\n" : "") + (0, globalThis.__bigBrainModules.fileMap)(task) + att + "Task: " + task;
};

globalThis.__bigBrainModules.isNewPdfCreationTask = function isNewPdfCreationTask(task) {
  const text = String(task || "");
  const createsPdf = /\b(?:create|make|generate|write|draft|build)\b[\s\S]{0,100}\b(?:new\s+)?pdf\b/i.test(text) || /\b(?:create|make|generate|write|draft|build)\s+(?:me\s+)?(?:a|an|the)\s+(?:new\s+)?pdf\b/i.test(text);
  if (!createsPdf) return false;
  return !/\b(?:edit|modify|update|append|merge|split|rotate|reorder|watermark|overlay|fill|convert|extract|read|summari[sz]e|analy[sz]e|inspect|attached\s+pdf|uploaded\s+pdf|existing\s+pdf|from\s+(?:the\s+)?(?:attached|uploaded|existing|source))\b/i.test(text);
};

globalThis.__bigBrainModules.syncTemp = async function syncTemp(changed) {
  for (const f of changed || []) {
    const ext = f.path.split(".").pop().toLowerCase();
    if (!/^(txt|md|html?|css|js|json|py|csv|xml|svg|ts|tsx|jsx|ya?ml)$/.test(ext) || f.size > 400000) continue;
    try { const text = new TextDecoder().decode(await globalThis.__bigBrainModules.PY.read(f.path)); globalThis.__bigBrainModules.tempFiles = globalThis.__bigBrainModules.tempFiles.filter(x => x.path !== f.path); globalThis.__bigBrainModules.tempFiles.push({ path: f.path, name: f.path, ext, size: text.length, text, pathLow: (0, globalThis.__bigBrainModules.flat)(f.path), ocr: false, always: false, img: null }); } catch (_) {}
  }
  (0, globalThis.__bigBrainModules.updateTemp)();
};

// Output-file verification: reuse the same library to reopen a produced file and read it back.
// Fails silently to false; the caller decides how to report it.
globalThis.__bigBrainModules.fileVerifyPrelude = String.raw`import os, json
def _verify_file(path):
    p = path if path.startswith("/") else os.path.join("/mnt/data", path)
    r = {"path": p, "exists": os.path.exists(p), "size": os.path.getsize(p) if os.path.exists(p) else 0, "readable": False, "summary": "", "error": ""}
    if not r["exists"]: r["error"] = "output file does not exist"; return r
    if r["size"] <= 0: r["error"] = "output file is empty"; return r
    ext = os.path.splitext(p)[1].lower()
    try:
        if ext == ".docx":
            from docx import Document; d = Document(p); ps = [x for x in d.paragraphs if x.text.strip()]
            r["summary"] = "paragraphs=%d" % len(d.paragraphs); r["readable"] = len(d.paragraphs) > 0
        elif ext == ".xlsx":
            from openpyxl import load_workbook; wb = load_workbook(p); ws = wb.active
            cells = sum(1 for row in ws.iter_rows() for c in row if c.value is not None)
            r["summary"] = "cells=%d active=%s" % (cells, ws.title); r["readable"] = cells > 0
        elif ext == ".pptx":
            from pptx import Presentation; pr = Presentation(p)
            r["summary"] = "slides=%d" % len(pr.slides); r["readable"] = len(pr.slides) > 0
        elif ext == ".pdf":
            from pypdf import PdfReader; rd = PdfReader(p)
            r["summary"] = "pages=%d" % len(rd.pages); r["readable"] = len(rd.pages) >= 1
        elif ext in (".txt", ".md", ".csv"):
            with open(p, encoding="utf-8", errors="replace") as f: t = f.read()
            rows = t.count("\n") + 1 if ext == ".csv" else 0
            r["summary"] = ("chars=%d" % len(t)) + (" rows=%d" % rows if ext == ".csv" else ""); r["readable"] = len(t) > 0
        else:
            r["readable"] = r["size"] > 0
    except Exception as e:
        r["error"] = "%s: %s" % (type(e).__name__, e)
    if not r["error"] and not r["readable"]: r["error"] = "file opened but contains no content"
    return r
`;

// Returns { ok, failed:[{path,error}], verified:[{path,size,summary}] } for every newly produced file.
globalThis.__bigBrainModules.verifyOutputFiles = async function verifyOutputFiles(changed) {
  const files = (changed || []).filter(f => f && f.path && !/^[^/]+\.extracted\.txt$/i.test(f.path));
  const verified = [], failed = [];
  for (const f of files) {
    let r = null;
    try {
      const run = await globalThis.__bigBrainModules.PY.run(globalThis.__bigBrainModules.fileVerifyPrelude + "print('VERIFY:' + json.dumps(_verify_file(" + JSON.stringify(f.path) + ")))");
      const line = (run.out || "").split("\n").find(x => /^VERIFY:/.test(x));
      r = line ? JSON.parse(line.slice(7)) : null;
      if (!r) r = { exists: false, size: 0, error: run.err || "verification produced no result" };
    } catch (e) { r = { exists: false, size: 0, error: e.message }; }
    if (r.exists && r.readable && !r.error) verified.push({ path: f.path, size: r.size, summary: r.summary });
    else failed.push({ path: f.path, error: r.error || (r.size ? "file could not be read back" : "file is empty or missing") });
  }
  return { ok: !failed.length, failed, verified };
};

globalThis.__bigBrainModules.pyAgent = async function pyAgent(v, box, researchQuery = "") {
  const t = box.querySelector(".t"), task = v.replace(/^\/py\b\s*/i, "").trim() || v;
  const dm = /```(?:python|py)\s*\n([\s\S]*?)```/i.exec(v), direct = dm && /\b(run|execute)\b/i.test(v) ? dm[1] : (0, globalThis.__bigBrainModules.pyDirect)(task);   // "run this: ```python ...```" runs your code as written
  const wordTask = /\b(?:word\s+(?:document|docuemnt|doc)|docx|dotx|\.docx|\.dotx)\b/i.test(task);
  const pdfTask = /\bpdf\b|\.pdf\b/i.test(task);
  const pdfCreationTask = (0, globalThis.__bigBrainModules.isNewPdfCreationTask)(task);
  const fileEditTask = (0, globalThis.__bigBrainModules.isFileEditTask)(globalThis.__bigBrainModules.tempFiles, task);
  const refersToPriorContext = /\b(?:as\s+(?:above|before|discussed)|from\s+(?:our\s+)?(?:earlier|previous)|previously|same\s+(?:story|document|content|layout)|that\s+(?:story|document|content|outline))\b/i.test(task);
  let hist = pdfCreationTask && !refersToPriorContext ? [] : (0, globalThis.__bigBrainModules.historyFor)(task), msg = (0, globalThis.__bigBrainModules.pyFirst)(task);
  const initialAction = wordTask ? "Preparing Python for the Word document" : pdfTask ? "Preparing Python for the PDF task" : globalThis.__bigBrainModules.tempFiles.length ? "Reading attached files in the Pyodide workspace" : "Planning the requested Python operation";
  (0, globalThis.__bigBrainModules.spin)(t, initialAction + "…");
  (0, globalThis.__bigBrainModules.tlPanel)(box);
  if (researchQuery) {
    try {
      const research = await (0, globalThis.__bigBrainModules.collectReviewedWebResults)(v, researchQuery, (label, url, detail) => { (0, globalThis.__bigBrainModules.progressAction)(box, label, url, detail); (0, globalThis.__bigBrainModules.spin)(t, (0, globalThis.__bigBrainModules.progressSpinLabel)(label)); });
      if (research.hits.length) msg = (0, globalThis.__bigBrainModules.webContext)(research).text + "\n\n" + msg;
      const rb = box.querySelector(".refs"); rb.style.display = "block";
      rb.textContent = "🔎 Python research: " + research.active.map(s => s.name).join(", ") + (research.failed.length ? " (unavailable: " + research.failed.join(", ") + ")" : "");
    } catch (e) { console.warn("Python web research:", e); }
  }
  let verification = null;
  for (let step = 0; step < globalThis.__bigBrainModules.PY_STEPS && !globalThis.__bigBrainModules.stopFlag; step++) {
    let reply, code = null, think = null, cmd = null;
    if (step === 0 && direct) { code = direct; reply = globalThis.__bigBrainModules.FENCE + "python\n" + direct + "\n" + globalThis.__bigBrainModules.FENCE; }
    else {
      (0, globalThis.__bigBrainModules.status)(step ? "reading the output…" : "preparing Python…");
      (0, globalThis.__bigBrainModules.spin)(t, step ? "Analyzing the previous output…" : "Planning the Python operation…");
      think = (0, globalThis.__bigBrainModules.tlThinkStart)(box);
      let reasoned = "";
      const showThought = narration => (0, globalThis.__bigBrainModules.tlThinkSet)(box, think, [reasoned, narration].filter(Boolean).join("\n\n"));
      const res = await (0, globalThis.__bigBrainModules.stream)(msg, text => {
        const p = (0, globalThis.__bigBrainModules.parse)(text);
        reasoned = (0, globalThis.__bigBrainModules.extractThought)(text) || reasoned;
        if (p.code) {
          const action = (0, globalThis.__bigBrainModules.pyActivity)(task, p.code.code);
          showThought(p.chat);
          if (!cmd) { (0, globalThis.__bigBrainModules.tlThinkDone)(think); cmd = (0, globalThis.__bigBrainModules.tlCmdStart)(box, p.code.lang === "text" ? "python" : p.code.lang); }
          (0, globalThis.__bigBrainModules.tlCmdCode)(box, cmd, p.code.code, action.label);
          (0, globalThis.__bigBrainModules.spin)(t, action.label + "…");
        } else { showThought(""); (0, globalThis.__bigBrainModules.spin)(t, step ? "Analyzing the previous output…" : "Planning the Python operation…"); }
        (0, globalThis.__bigBrainModules.scrollDown)();
      }, { onThought: x => { reasoned = x; showThought(""); },  system: globalThis.__bigBrainModules.PY_SYSTEM + ((0, globalThis.__bigBrainModules.isSpreadsheetAnalysisRequest)(task) ? "\n\n" + globalThis.__bigBrainModules.DATA_ANALYST_RULES : "") + (pdfCreationTask ? "\n\n" + globalThis.__bigBrainModules.PY_PDF_CREATE_RULES : "") + globalThis.__bigBrainModules.PY_HELP_DOC, history: hist, noImg: true, maxTok: (0, globalThis.__bigBrainModules.explicitDocumentTask)(task) ? 4500 : 2400, temperature: 0.15 });
      if (globalThis.__bigBrainModules.stopFlag) { (0, globalThis.__bigBrainModules.plain)(t, ""); globalThis.__bigBrainModules.history.push({ role: "user", content: v }, { role: "assistant", content: "Stopped." }); return; }
      reply = res.out;
      reasoned = res.thought || (0, globalThis.__bigBrainModules.extractThought)(reply) || reasoned;
      const p = (0, globalThis.__bigBrainModules.parse)(reply);
      if (!p.code) { showThought(""); (0, globalThis.__bigBrainModules.tlThinkDone)(think); }
      if (p.code && /^(python|py|python3|text)$/.test(p.code.lang)) code = p.code.code;
      else if (pdfCreationTask) {
        msg = "Your previous response did not create the requested file or provide runnable Python. Continue the current PDF creation task now. Return exactly one complete Python block calling the built-in pdf_make helper to create the requested story PDF in /mnt/data, verify the saved PDF, and print PDF_CREATED with the filename, byte size, and page count. Do not read an input PDF, switch to DOCX, or ask for a file. Original request: " + task;
        (0, globalThis.__bigBrainModules.tlThinkDone)(think);
        continue;
      } else { (0, globalThis.__bigBrainModules.writeAnswer)(t, reply.trim() || "No response."); globalThis.__bigBrainModules.history.push({ role: "user", content: v }, { role: "assistant", content: t.textContent }); return; }
      (0, globalThis.__bigBrainModules.spin)(t, "Preparing the Python operation…");
    }
    hist.push({ role: "user", content: msg }, { role: "assistant", content: reply });
    if (think) (0, globalThis.__bigBrainModules.tlThinkDone)(think);
    if (!cmd) cmd = (0, globalThis.__bigBrainModules.tlCmdStart)(box, "python");
    (0, globalThis.__bigBrainModules.tlCmdCode)(box, cmd, code);
    (0, globalThis.__bigBrainModules.status)("running Python…");
    const pyAction = (0, globalThis.__bigBrainModules.pyActivity)(task, code);
    const runAction = wordTask ? "Running Python to build the Word document" : pdfTask ? "Running Python to build or process the PDF" : pyAction.label;
    (0, globalThis.__bigBrainModules.spin)(t, runAction + "…"); (0, globalThis.__bigBrainModules.thSet)(box, "work", runAction);
    let r = null, errMsg = "";
    try { r = await globalThis.__bigBrainModules.PY.run(code); } catch (e) { errMsg = e.message; }
    if (globalThis.__bigBrainModules.stopFlag) { (0, globalThis.__bigBrainModules.tlCmdDone)(box, cmd, r, errMsg || "Stopped."); (0, globalThis.__bigBrainModules.plain)(t, "Stopped."); globalThis.__bigBrainModules.history.push({ role: "user", content: v }, { role: "assistant", content: "Stopped." }); return; }
    let err = errMsg || (r && r.err) || "";
    verification = null;
    if (!err && fileEditTask && (r && (r.changed || []).length)) {
      verification = await (0, globalThis.__bigBrainModules.verifyOutputFiles)(r.changed);
      verification.verified.forEach(x => (0, globalThis.__bigBrainModules.tlCmdLog)(box, cmd, "verified " + x.path + " — " + x.size + " bytes — " + x.summary));
      if (!verification.ok) err = "The output file was not verified: " + verification.failed.map(x => x.path + " — " + x.error).join("; ") + ". Reopen the saved file with the same library, check its content, then report only what is actually there.";
    } else if (!err && fileEditTask && r && !(r.changed || []).length) {
      err = "No new output file was produced for this file-edit request. Create the requested file under /mnt/data, reopen it, and verify its content.";
    }
    if (!err && pdfCreationTask) {
      const pdf = (r && (r.changed || [])).find(f => /\.pdf$/i.test(f.path) && Number(f.size) > 8);
      let validPdf = false;
      if (pdf) {
        try { validPdf = new TextDecoder().decode(new Uint8Array(await globalThis.__bigBrainModules.PY.read(pdf.path)).slice(0, 5)) === "%PDF-"; } catch (_) {}
      }
      if (!pdf || !validPdf || !/\bPDF_CREATED\s*:/i.test((r && r.out) || "")) {
        err = "This attempt did not produce a verified PDF artifact: a non-empty newly changed .pdf file, a %PDF- file signature, and a printed PDF_CREATED line are all required. Preserve the original request, use the built-in pdf_make helper to create a real PDF in /mnt/data, verify the saved output, and print its exact filename, byte size, and page count.";
      }
    }
    (0, globalThis.__bigBrainModules.tlCmdDone)(box, cmd, r, err); (0, globalThis.__bigBrainModules.syncTemp)(r && r.changed);
    msg = "Output:\n" + (0, globalThis.__bigBrainModules.clip)((r && r.out) || "(nothing was printed)") + (err ? "\nError:\n" + err.slice(-1500) : "") + (verification && verification.ok ? "\nApp-side verification (independent reopen of the saved file): " + verification.verified.map(x => x.path + " — " + x.size + " bytes — " + x.summary).join("; ") : "") + "\n\n" +
      (err ? (pdfCreationTask ? "Continue the same PDF creation request. Fix the exact error, call the built-in pdf_make helper with the requested content and layout, save the PDF under /mnt/data, verify it, and print PDF_CREATED with its filename, size, and page count. Do not read a nonexistent input PDF, switch to DOCX, or change the requested story/layout. Return ONE complete Python block." : "Fix the code and send ONE new python block. Keep it short and use the built-in helpers (view, outline, find, edit_lines, replace_text) with the exact file name; do not write regex or parsers.") : "Compare this output with the original request. If the requested result is complete, answer in plain text using only the actual output. If another calculation, read, or file action is still required, send ONE new python block for that next step.");
  }
  const endMsg = globalThis.__bigBrainModules.stopFlag ? "Stopped." : verification && !verification.ok ? "Python finished, but the saved file could not be verified: " + verification.failed.map(x => x.path + " — " + x.error).join("; ") + ". This run is reported as failed." : "I ran the code but could not finish in " + globalThis.__bigBrainModules.PY_STEPS + " tries. The output is shown above.";
  (0, globalThis.__bigBrainModules.writeAnswer)(t, endMsg);
  globalThis.__bigBrainModules.history.push({ role: "user", content: v }, { role: "assistant", content: endMsg });
};

globalThis.__bigBrainModules.isSpreadsheetAnalysisRequest = function isSpreadsheetAnalysisRequest(task) {
  const hasDataFile = globalThis.__bigBrainModules.tempFiles.some(f => f.selected !== false && /^(?:csv|tsv|xlsx|xls)$/.test(f.ext || ""));
  return hasDataFile && /\b(?:analy[sz]e|clean|summari[sz]e|chart|graph|plot|calculate|count|compare|sort|filter|missing values?|duplicates?|average|median|statistics|trend|pivot|columns?|rows?|dataset|spreadsheet|data)\b/i.test(task);
};

globalThis.__bigBrainModules.isWritingToolRequest = function isWritingToolRequest(task) {
  return /\b(?:translate|proofread|copyedit|rewrite|rephrase|paraphrase|summari[sz]e|polish|make\s+(?:this|it|the\s+(?:text|writing|paragraph))\s+(?:more\s+)?(?:professional|clear|concise|formal|friendly)|adapt\s+(?:this|it|the\s+text)\s+(?:for|to)\s+(?:an?\s+)?(?:audience|reader)|turn\s+(?:these\s+)?notes\s+into)\b/i.test(task) && !/\b(?:code|script|program|website|web\s+page)\b/i.test(task);
};

globalThis.__bigBrainModules.writingToolReply = async function writingToolReply(v, box, includeFiles = false) {
  const t = box.querySelector(".t"), files = includeFiles ? (0, globalThis.__bigBrainModules.contextTempFiles)().filter(f => !f.img || f.extractedText) : [];
  const fileContext = includeFiles ? (0, globalThis.__bigBrainModules.attachBlock)((0, globalThis.__bigBrainModules.queryTokens)(v), 16000, false) : "";
  const names = files.map(f => f.name);
  (0, globalThis.__bigBrainModules.progressAction)(box, "Preparing the writing task", names.join(", "), "Using only the selected uploaded material when the task refers to it.");
  (0, globalThis.__bigBrainModules.spin)(t, "Working on your text…");
  const prompt = (fileContext ? fileContext + "\n\n" : "") + "Writing request: " + v + "\nProduce the requested finished text directly. Preserve meaning, facts, names, and requested tone. For translation, translate into the specifically requested language while preserving tone and without adding commentary. For proofreading, correct grammar, spelling, and punctuation without rewriting the meaning. For summaries, keep key claims and uncertainty. Do not invent details; if the request depends on unavailable source text or a missing target language, ask one concise question instead of fabricating it.";
  const res = await (0, globalThis.__bigBrainModules.stream)(prompt, () => { (0, globalThis.__bigBrainModules.progressAction)(box, "Writing and refining the requested text"); (0, globalThis.__bigBrainModules.spin)(t, "Writing…"); }, { system: globalThis.__bigBrainModules.WRITING_TOOL_SYSTEM, history: (0, globalThis.__bigBrainModules.historyFor)(v), noImg: true, useFiles: includeFiles, maxTok: 5000, temperature: 0.25, manualContinue: true });
  const answer = String((0, globalThis.__bigBrainModules.privateText)(res.out) || "").trim() || "I couldn't produce the requested text.";
  (0, globalThis.__bigBrainModules.writeAnswer)(t, answer);
  if (names.length) { const note = document.createElement("p"); note.className = "srcs"; note.textContent = "Based on uploaded file" + (names.length === 1 ? ": " : "s: ") + names.join(", "); t.append(note); }
  if (answer !== "I couldn't produce the requested text.") {
    const link = document.createElement("a"), blob = new Blob([answer], { type: "text/plain;charset=utf-8" });
    link.href = URL.createObjectURL(blob); link.download = "writing-result.txt"; link.textContent = "Download text"; link.className = "srcs"; link.style.display = "inline-block"; t.append(link);
  }
  globalThis.__bigBrainModules.history.push({ role: "user", content: v }, { role: "assistant", content: answer });
  if (res.continuation) (0, globalThis.__bigBrainModules.showContinuationChoices)(box, res.continuation);
};

globalThis.__bigBrainModules.loadCalcReferences = async function loadCalcReferences() {
  if (globalThis.__bigBrainModules.calcRefCache) return globalThis.__bigBrainModules.calcRefCache;
  globalThis.__bigBrainModules.calcRefCache = Promise.all(globalThis.__bigBrainModules.CALC_REF_FILES.map(async name => {
    try { const r = await fetch(new URL(name, location.href), { cache: "no-cache" }); return r.ok ? { name, text: (await r.text()).slice(0, 14000), url: new URL(name, location.href).href } : { name, text: "", url: new URL(name, location.href).href }; }
    catch (_) { return { name, text: "", url: new URL(name, location.href).href }; }
  })).then(rows => rows);
  return globalThis.__bigBrainModules.calcRefCache;
};

globalThis.__bigBrainModules.showCalcReferences = function showCalcReferences(box, refs, research) {
  const rb = box.querySelector(".refs"); if (!rb) return;
  rb.replaceChildren(document.createTextNode("🧮 Calculator · "));
  const addLink = (label, href) => { const a = document.createElement("a"); a.href = href; a.target = "_blank"; a.rel = "noopener"; a.textContent = label; rb.append(a); };
  refs.forEach((ref, i) => { if (i) rb.append(document.createTextNode(" · ")); addLink(ref.name, ref.url); });
  if (research && research.hits.length) {
    rb.append(document.createTextNode(" · Sources: "));
    research.hits.filter(hit => /^https?:\/\//i.test(hit.url || "")).slice(0, 4).forEach((hit, i) => { if (i) rb.append(document.createTextNode(", ")); addLink(hit.title || hit.src, hit.url); });
  } else if (research) rb.append(document.createTextNode(" · No relevant external source was retrieved"));
};

globalThis.__bigBrainModules.calcResearchText = function calcResearchText(research) {
  if (!research) return "";
  const hits = (research.hits || []).slice(0, 4);
  return hits.length ? "\n\nRetrieved external math sources (read these before choosing the method; cite only claims they support):\n" + hits.map((h, i) => "[" + (i + 1) + "] " + h.src + " — " + h.title + "\nURL: " + h.url + "\n" + String(h.text || "").replace(/\s+/g, " ").slice(0, 650)).join("\n\n") : "\n\nExternal lookup was attempted, but no relevant source text was retrieved. Do not claim a formula was verified online.";
};

globalThis.__bigBrainModules.readableCalcOutput = function readableCalcOutput(output) {
  return String(output || "").replace(/(^|[^\w.,])(-?\d[\d,]{6,})(?![\w.,])/g, (match, prefix, value) => {
    const digits = value.replace(/,/g, "");
    return /^-?\d{7,}$/.test(digits) ? prefix + BigInt(digits).toLocaleString("en-US") : match;
  });
};

globalThis.__bigBrainModules.graphCodeForTask = function graphCodeForTask(task) {
  let text = String(task || "").replace(/[²³]/g, c => c === "²" ? "^2" : "^3").replace(/[×·]/g, "*").replace(/÷/g, "/").replace(/π/g, "pi").replace(/√\s*\(/g, "sqrt(");
  const eq = /\b(?:y|f\s*\(\s*x\s*\))\s*=\s*([^\n;,]+)/i.exec(text);
  let relation = "", mode = "explicit";
  if (eq) relation = eq[1];
  else {
    const implicit = /([0-9xyπ()+\-*/^().\s]+=[0-9xyπ()+\-*/^().\s]+)/i.exec(text);
    if (implicit) { relation = implicit[1]; mode = "implicit"; }
    else {
      const bare = /\b(?:graph|plot|sketch|draw|generate)\b\s+(?:the\s+)?(?:graph\s+of\s+|plot\s+of\s+|function\s+)?([^\n;,]+)/i.exec(text);
      if (bare) relation = bare[1];
    }
  }
  relation = relation.split(/\b(?:generate|graph|plot|sketch|draw|please|for\s+me)\b/i)[0].trim().replace(/^[:=\s]+|[?.!\s]+$/g, "");
  if (!relation || !/^[\w\dπ+\-*/^().,\s=]+$/i.test(relation) || /__|[;{}\[\]`'"\\]/.test(relation)) return "";
  const names = relation.match(/[A-Za-z_]+/g) || [];
  const allowed = new Set(["x", "y", "pi", "e", "sin", "cos", "tan", "asin", "acos", "atan", "sinh", "cosh", "tanh", "exp", "log", "ln", "sqrt", "abs"]);
  if (names.some(name => !allowed.has(name.toLowerCase()))) return "";
  const payload = JSON.stringify(relation);
  return `import numpy as np
import matplotlib.pyplot as plt
import sympy as sp
from sympy.parsing.sympy_parser import parse_expr, standard_transformations, implicit_multiplication_application, convert_xor

source = ${payload}
x, y = sp.symbols('x y', real=True)
allowed = {'x': x, 'y': y, 'pi': sp.pi, 'e': sp.E, 'sin': sp.sin, 'cos': sp.cos, 'tan': sp.tan, 'asin': sp.asin, 'acos': sp.acos, 'atan': sp.atan, 'sinh': sp.sinh, 'cosh': sp.cosh, 'tanh': sp.tanh, 'exp': sp.exp, 'log': sp.log, 'ln': sp.log, 'sqrt': sp.sqrt, 'abs': sp.Abs}
transforms = standard_transformations + (implicit_multiplication_application, convert_xor)
if '=' in source:
    left, right = source.split('=', 1)
else:
    left, right = 'y', source
lhs = parse_expr(left, local_dict=allowed, transformations=transforms, evaluate=True)
rhs = parse_expr(right, local_dict=allowed, transformations=transforms, evaluate=True)
if '=' in source and (lhs.has(y) or rhs.has(y)) and lhs != y:
    mode = 'implicit'
    relation = sp.simplify(lhs - rhs)
    xx = np.linspace(-10, 10, 501); yy = np.linspace(-10, 10, 501)
    X, Y = np.meshgrid(xx, yy)
    fn = sp.lambdify((x, y), relation, modules=['numpy'])
    Z = np.asarray(fn(X, Y), dtype=float)
    if Z.ndim == 0: Z = np.full_like(X, float(Z))
    Z = np.where(np.isfinite(Z) & (np.abs(Z) < 1e8), Z, np.nan)
    fig, ax = plt.subplots(figsize=(8, 5), dpi=150)
    ax.contour(X, Y, Z, levels=[0], colors=['#4f8cff'], linewidths=2.5)
    ax.set(xlim=(-10, 10), ylim=(-10, 10), xlabel='x', ylabel='y', title=str(sp.Eq(lhs, rhs)))
    print('PLOT_FACTS: Implicit relation ' + str(sp.Eq(lhs, rhs)) + '; displayed x and y from -10 to 10; the curve is where both sides are equal.')
else:
    mode = 'explicit'
    expr = sp.simplify(rhs if lhs == y or not lhs.has(y) else lhs)
    variable = x if expr.has(x) else y
    fn = sp.lambdify(variable, expr, modules=['numpy'])
    values = np.linspace(-10, 10, 1601)
    with np.errstate(all='ignore'):
        plotted = np.asarray(fn(values), dtype=float)
    if plotted.ndim == 0: plotted = np.full_like(values, float(plotted))
    plotted = np.broadcast_to(plotted, values.shape).copy()
    plotted[~np.isfinite(plotted) | (np.abs(plotted) > 1e5)] = np.nan
    finite = np.isfinite(plotted)
    fig, ax = plt.subplots(figsize=(8, 5), dpi=150)
    ax.plot(values, plotted, color='#4f8cff', linewidth=2.5, label=str(sp.Eq(y, expr)))
    ax.axhline(0, color='#777', linewidth=0.9); ax.axvline(0, color='#777', linewidth=0.9)
    ax.grid(True, alpha=0.24); ax.set_xlabel(str(variable)); ax.set_ylabel('y'); ax.set_title('Graph of ' + str(sp.Eq(y, expr))); ax.legend(loc='best')
    intercept = 'not visible in this window'
    crossings = np.where(np.diff(np.signbit(plotted[finite])))[0] if finite.any() else []
    if len(crossings): intercept = ', '.join(f'{values[np.where(finite)[0][i]]:.4g}' for i in crossings[:8])
    y0 = 'undefined'
    if variable == x:
        try:
            y0v = complex(sp.N(expr.subs(x, 0)))
            if abs(y0v.imag) < 1e-10: y0 = f'{y0v.real:.6g}'
        except Exception: pass
    yrange = f'{np.nanmin(plotted):.5g} to {np.nanmax(plotted):.5g}' if finite.any() else 'no real-valued points visible'
    print(f'PLOT_FACTS: Function {sp.Eq(y, expr)}; x from -10 to 10; visible y values {yrange}; approximate x-intercepts {intercept}; y-intercept {y0}.')
fig.tight_layout(); fig.savefig('/mnt/data/function-graph.png', facecolor='white'); plt.close(fig)
print('GRAPH_FILE: function-graph.png')`;
};

globalThis.__bigBrainModules.explicitArithmetic = function explicitArithmetic(v) {
  // Recognize a complete numeric expression in a calculation request. This is
  // a narrow structural fallback so a canvas or a weak intent guess cannot
  // turn arithmetic into a code-generation task.
  const s = String(v || "");
  const m = /(?<![\w.])(?:\d[\d,]*(?:\.\d+)?\s*(?:[+\-*\/×÷^]|\*\*)\s*)+\d[\d,]*(?:\.\d+)?(?![\w.])/.exec(s);
  if (!m || !/(?:\b(?:what\s+is|calculate|compute|evaluate|work\s+out|multiply|product|sum|difference|divide|times|plus|minus|use\s+(?:the\s+)?(?:calculator|python))\b|^\s*[\d\s,.()+\-*\/×÷^]+\s*$)/i.test(s)) return "";
  const expr = m[0].replace(/,/g, "").replace(/[×]/g, "*").replace(/[÷]/g, "/").replace(/\^/g, "**").replace(/\s+/g, "");
  return /^[\d.()+\-*\/]+$/.test(expr) && (expr.match(/\d+(?:\.\d+)?/g) || []).length >= 2 ? expr : "";
};

globalThis.__bigBrainModules.readMathFromImages = async function readMathFromImages(files, request) {
  const hints = files.map(file => file.extractedText ? file.name + " OCR hint (may be wrong):\n" + String(file.extractedText).slice(0, 1800) : "").filter(Boolean).join("\n\n");
  const prompt = "User's math request: " + request + (hints ? "\n\nExisting OCR hints to verify against the pixels, never trust blindly:\n" + hints : "") + "\n\nTranscribe the math needed for this request from the attached original image(s). Return the exact visible symbols and wording only.";
  const result = await (0, globalThis.__bigBrainModules.stream)(prompt, () => {}, { system: globalThis.__bigBrainModules.CALC_IMAGE_OCR_SYSTEM, history: [], images: files.map(file => file.img), maxTok: 600, temperature: 0, singlePass: true });
  return String(result.out || "").trim();
};

globalThis.__bigBrainModules.calcAgent = async function calcAgent(v, box, researchQuery = "", mathMode = {}) {
  const t = box.querySelector(".t"), originalTask = v.replace(/^\/calc\b\s*/i, "").trim() || v;
  const task = mathMode.imageText ? originalTask + "\n\nVision transcription to check against the original image (do not trust blindly):\n" + mathMode.imageText : originalTask;
  const thinking = box.querySelector(".progress"), host = document.createElement("div"); host.className = "pyruns";
  if (thinking) { thinking.open = true; (thinking.querySelector(".th-body") || thinking).append(host); }
  else box.insertBefore(host, box.querySelector(".card"));
  const expression = mathMode.graph || mathMode.images?.length ? "" : (0, globalThis.__bigBrainModules.explicitArithmetic)(task);
  const requiresVerification = !!mathMode.verify && !expression;
  if (expression) {
    const code = "result = " + expression + "\nprint(result)";
    (0, globalThis.__bigBrainModules.spin)(t, "running the Python calculation");
    (0, globalThis.__bigBrainModules.progressAction)(box, "Calculating the requested expression in Python");
    const card = (0, globalThis.__bigBrainModules.pyCard)(host, 1, code, "Calculator");
    (0, globalThis.__bigBrainModules.status)("calculating…");
    let r = null, err = "";
    try { r = await globalThis.__bigBrainModules.CALC.run(code, 60000); } catch (e) { err = e.message; }
    if (globalThis.__bigBrainModules.stopFlag) { (0, globalThis.__bigBrainModules.pyRender)(card, r, err || "Stopped.", globalThis.__bigBrainModules.CALC); (0, globalThis.__bigBrainModules.plain)(t, "Stopped."); return; }
    (0, globalThis.__bigBrainModules.pyRender)(card, r, err, globalThis.__bigBrainModules.CALC);
    if (err || r?.err) (0, globalThis.__bigBrainModules.writeAnswer)(t, "Python error: " + (err || r.err));
    else (0, globalThis.__bigBrainModules.writeAnswer)(t, "Result: " + (0, globalThis.__bigBrainModules.readableCalcOutput)((r?.out || "").trim()));
    globalThis.__bigBrainModules.history.push({ role: "user", content: v }, { role: "assistant", content: t.textContent });
    return;
  }
  const directGraphCode = mathMode.graph && (0, globalThis.__bigBrainModules.graphCodeForTask)(task);
  if (directGraphCode) {
    (0, globalThis.__bigBrainModules.spin)(t, "generating the graph in Python");
    (0, globalThis.__bigBrainModules.progressAction)(box, "Generating the requested graph in Python", "", "Plotting the stated function directly and attaching the graph preview.");
    const card = (0, globalThis.__bigBrainModules.pyCard)(host, 1, directGraphCode, "Calculator");
    (0, globalThis.__bigBrainModules.status)("generating graph…");
    let r = null, err = "";
    try { r = await globalThis.__bigBrainModules.CALC.run(directGraphCode, 120000); } catch (e) { err = e.message; }
    if (globalThis.__bigBrainModules.stopFlag) { (0, globalThis.__bigBrainModules.pyRender)(card, r, err || "Stopped.", globalThis.__bigBrainModules.CALC); (0, globalThis.__bigBrainModules.plain)(t, "Stopped."); return; }
    (0, globalThis.__bigBrainModules.pyRender)(card, r, err, globalThis.__bigBrainModules.CALC);
    if (err || r?.err) (0, globalThis.__bigBrainModules.writeAnswer)(t, "I couldn't generate the graph in Python: " + (err || r.err));
    else {
      const facts = (r?.out || "").trim();
      (0, globalThis.__bigBrainModules.spin)(t, "explaining the plotted function");
      const explanation = await (0, globalThis.__bigBrainModules.stream)("The user asked: " + originalTask + "\n\nThe graph has been generated and is displayed above. These are the calculated plotting facts from Python:\n" + facts + "\n\nExplain in a natural, concise math-tutor voice what this graph represents and how to read it. Use only the supplied facts plus elementary interpretation directly supported by the equation. Mention that the displayed range is a viewing window, and do not describe this as solving for a finite list of points. Do not include code or claim features that are not in the facts.", () => {}, { system: "You are a clear, friendly math tutor. Answer the user's request directly in ordinary language, as a helpful chat assistant. No private reasoning or tool narration.", history: [], noImg: true, maxTok: 300, temperature: 0.2, manualContinue: true });
      (0, globalThis.__bigBrainModules.writeAnswer)(t, explanation.out.trim() || ("Here is the graph. " + facts));
      if (explanation.continuation) (0, globalThis.__bigBrainModules.showContinuationChoices)(box, explanation.continuation);
    }
    globalThis.__bigBrainModules.history.push({ role: "user", content: v }, { role: "assistant", content: t.textContent });
    return;
  }
  const att = globalThis.__bigBrainModules.tempFiles.length ? (0, globalThis.__bigBrainModules.attachBlock)((0, globalThis.__bigBrainModules.queryTokens)(task), 3000) + "\n\n" : "";
  const rb = box.querySelector(".refs"); rb.style.display = "block";
  const mathRefs = await (0, globalThis.__bigBrainModules.loadCalcReferences)();
  const refContext = mathRefs.map(ref => ref.text ? "\n\n" + ref.name + ":\n" + ref.text : "").join("");
  const lookupInput = "Math toolkit and source directory:" + refContext + "\n\n" + att + "Task: " + task;
  let lookup = researchQuery || "";
  (0, globalThis.__bigBrainModules.spin)(t, "reading the math reference");
  await (0, globalThis.__bigBrainModules.addProgress)(box, task, "reading the math toolkit and source directory");
  if (!lookup && !globalThis.__bigBrainModules.stopFlag) {
    (0, globalThis.__bigBrainModules.status)("checking which math sources may help…");
    (0, globalThis.__bigBrainModules.spin)(t, "analyzing the problem");
    await (0, globalThis.__bigBrainModules.addProgress)(box, task, "analyzing the wording to decide whether an outside formula or definition is needed");
    try {
      const gate = await (0, globalThis.__bigBrainModules.stream)(lookupInput, () => {}, { system: globalThis.__bigBrainModules.CALC_LOOKUP_SYSTEM, history: (0, globalThis.__bigBrainModules.historyFor)(task), noImg: true, maxTok: 180, temperature: 0 });
      const wantsLookup = /LOOKUP\s*:\s*YES/i.test(gate.out || "");
      const gateQuery = /QUERY\s*:\s*([^\n]+)/i.exec(gate.out || "")?.[1]?.trim() || "";
      if (wantsLookup) lookup = !/^(none|n\/a|-)?$/i.test(gateQuery) ? gateQuery : (0, globalThis.__bigBrainModules.cleanQuery)(task).slice(0, 80);
    } catch (e) { console.warn("Math lookup decision:", e); }
  }
  let mathResearch = null;
  if (lookup && !globalThis.__bigBrainModules.stopFlag) {
    (0, globalThis.__bigBrainModules.status)("searching the relevant math references…");
    (0, globalThis.__bigBrainModules.spin)(t, "searching math sources");
    await (0, globalThis.__bigBrainModules.addProgress)(box, task, "searching for the definitions or methods needed for this calculation");
    try { mathResearch = await (0, globalThis.__bigBrainModules.collectReviewedWebResults)(task, lookup, (label, url, detail) => { (0, globalThis.__bigBrainModules.progressAction)(box, label, url, detail); (0, globalThis.__bigBrainModules.spin)(t, (0, globalThis.__bigBrainModules.progressSpinLabel)(label)); }); }
    catch (e) { console.warn("Math source lookup:", e); mathResearch = { hits: [], active: [], failed: ["web search"], queries: [lookup] }; }
  }
  (0, globalThis.__bigBrainModules.showCalcReferences)(box, mathRefs, mathResearch);
  let msg = "Math toolkit and source directory:" + refContext + (0, globalThis.__bigBrainModules.calcResearchText)(mathResearch) + "\n\n" + att + "Task: " + task;
  if (!globalThis.__bigBrainModules.stopFlag) {
    (0, globalThis.__bigBrainModules.status)(mathResearch ? "reading sources and planning the method…" : "planning the method…");
    (0, globalThis.__bigBrainModules.spin)(t, mathResearch ? "reading sources and planning" : "planning the calculation");
    await (0, globalThis.__bigBrainModules.addProgress)(box, task, mathResearch ? "reading the retrieved source material and planning the calculation method" : "planning the calculation method from the given information");
  }
  let hist = (0, globalThis.__bigBrainModules.historyFor)(task), retried = false;
  const completed = new Map();
  let lastOutput = "", lastError = "", lastFailedCode = "", timeoutCount = 0;
  const radicalTask = mathMode.verify && /sqrt|radical|root|√/i.test(task);
  const extraMathRules = [mathMode.verify && globalThis.__bigBrainModules.CALC_VERIFICATION_RULES, mathMode.verify && globalThis.__bigBrainModules.CALC_MATH_OPERATION_RULES, mathMode.graph && globalThis.__bigBrainModules.CALC_GRAPH_RULES, mathMode.images?.length && globalThis.__bigBrainModules.CALC_IMAGE_RULES].filter(Boolean).join("\n\n");
  for (let step = 0; step < globalThis.__bigBrainModules.PY_STEPS && !globalThis.__bigBrainModules.stopFlag; step++) {
    (0, globalThis.__bigBrainModules.status)(step ? "reading the result…" : "preparing calculation…");
    const streamOptions = { system: globalThis.__bigBrainModules.CALC_SYSTEM + (extraMathRules ? "\n\n" + extraMathRules : ""), history: hist, noImg: !mathMode.images?.length, images: mathMode.images, maxTok: 2400, temperature: 0.1, manualContinue: true };
    const res = await (0, globalThis.__bigBrainModules.stream)(msg, text => { const p = (0, globalThis.__bigBrainModules.parse)(text); if (p.code) { streamOptions.manualContinue = false; (0, globalThis.__bigBrainModules.spin)(t, lastError ? "Repairing Python…" : "Writing Python…"); } else (0, globalThis.__bigBrainModules.spin)(t, lastError ? "Reviewing the error…" : mathResearch ? "Reading sources and planning…" : step ? "Reading the result…" : "Planning the calculation…"); (0, globalThis.__bigBrainModules.scrollDown)(); }, streamOptions);
    if (globalThis.__bigBrainModules.stopFlag) { (0, globalThis.__bigBrainModules.plain)(t, ""); return; }
    const p = (0, globalThis.__bigBrainModules.parse)(res.out);
    const code = p.code && /^(python|py|python3|text)$/.test(p.code.lang) ? p.code.code : null;
    if (!code) {
      if (res.continuation) {
        (0, globalThis.__bigBrainModules.writeAnswer)(t, res.out.trim() || "The answer reached the current output limit.");
        (0, globalThis.__bigBrainModules.showContinuationChoices)(box, res.continuation);
        globalThis.__bigBrainModules.history.push({ role: "user", content: v }, { role: "assistant", content: t.textContent });
        return;
      }
      if (lastError && step < globalThis.__bigBrainModules.PY_STEPS - 1) {
        hist.push({ role: "assistant", content: res.out });
        msg = timeoutCount && radicalTask
          ? "The prior generic SymPy solve timed out. Do not call solve() on the original radical equation again, and do not repeat that approach with cosmetic edits. Restart with a different exact algorithm: define expr=lhs-rhs, call sympy.solvers.solvers.unrad(expr, x), solve the returned radical-free polynomial for every candidate, and verify/filter all candidates by substitution into the original equation. Handle unrad's documented superset/covariates correctly; if it is unsupported or still too slow, print VERIFICATION: LIMITED and state the precise computational limit instead of retrying. Return one complete Python block with a real verification.\nPrevious code:\n" + lastFailedCode + "\nTimeout:\n" + lastError
          : "The previous Python attempt failed. Do not answer yet. Return a corrected Python code block that fixes this traceback, using only variables defined in the code or supplied by the task.\nFailed code:\n" + lastFailedCode + "\nTraceback:\n" + lastError;
        continue;
      }
      if (step === 0 && !retried) {                       // the calculator was chosen: make sure the numbers really go through it
        retried = true; step--; hist.push({ role: "user", content: msg }, { role: "assistant", content: res.out });
        msg = "Use the calculator for this. Reply with exactly one python code block that computes it and prints the result."; continue;
      }
      (0, globalThis.__bigBrainModules.writeAnswer)(t, lastError ? "Python error after correction attempts:\n" + lastError : res.out.trim() || "No response.");
      globalThis.__bigBrainModules.history.push({ role: "user", content: v }, { role: "assistant", content: t.textContent }); return;
    }
    const prior = completed.get(code.trim());
    if (prior) {
      if (!prior.err) {
        const priorChecked = /(?:^|\n)\s*VERIFICATION:\s*(?:PASS|LIMITED)\b/im.test(prior.out);
        const priorPassIsSubstantiated = /\bassert\b|\bchecksol\s*\(|\ballclose\s*\(|\bisclose\s*\(|\bresidual\b/i.test(code);
        if (requiresVerification && (!priorChecked || (/VERIFICATION:\s*PASS\b/i.test(prior.out) && !priorPassIsSubstantiated)) && step < globalThis.__bigBrainModules.PY_STEPS - 1) {
          hist.push({ role: "assistant", content: res.out });
          msg = "The previous code ran, but it did not provide a substantiated verification. Revise it as one complete Python block: independently check the result against the original problem using an assertion, substitution, residual, or suitable second relation; print the answer and a final VERIFICATION: PASS or VERIFICATION: LIMITED line. Do not claim PASS without an executed check. Previous output:\n" + prior.out;
          continue;
        }
        const priorVerified = !requiresVerification || (priorChecked && (!/VERIFICATION:\s*PASS\b/i.test(prior.out) || priorPassIsSubstantiated));
        (0, globalThis.__bigBrainModules.writeAnswer)(t, prior.out.trim() ? "Result:\n" + (0, globalThis.__bigBrainModules.readableCalcOutput)(prior.out.trim()) + (priorVerified ? "" : "\n\nVerification was not completed; treat this result as unchecked.") : "Python ran but printed no result, so I could not confirm an answer.");
        globalThis.__bigBrainModules.history.push({ role: "user", content: v }, { role: "assistant", content: t.textContent }); return;
      }
      lastError = prior.err; lastFailedCode = code;
      if (step < globalThis.__bigBrainModules.PY_STEPS - 1) {
        hist.push({ role: "assistant", content: res.out });
        msg = "That code is unchanged and already failed. Do not repeat or execute it. Fix the exact error below and return a corrected Python code block using only defined variables.\nFailed code:\n" + lastFailedCode + "\nTraceback:\n" + lastError;
        continue;
      }
      (0, globalThis.__bigBrainModules.writeAnswer)(t, "Python error after correction attempts:\n" + lastError);
      globalThis.__bigBrainModules.history.push({ role: "user", content: v }, { role: "assistant", content: t.textContent }); return;
    }
    hist.push({ role: "user", content: msg }, { role: "assistant", content: res.out });
    const card = (0, globalThis.__bigBrainModules.pyCard)(host, step + 1, code, "Calculator");
    (0, globalThis.__bigBrainModules.status)("calculating…");
    (0, globalThis.__bigBrainModules.spin)(t, "running the Python calculation");
    (0, globalThis.__bigBrainModules.progressAction)(box, "Running the calculation in Pyodide");
    let r = null, errMsg = "";
    try { r = await globalThis.__bigBrainModules.CALC.run(code, timeoutCount && radicalTask ? 90000 : 60000); } catch (e) { errMsg = e.message; }
    if (globalThis.__bigBrainModules.stopFlag) { (0, globalThis.__bigBrainModules.pyRender)(card, r, errMsg || "Stopped.", globalThis.__bigBrainModules.CALC); (0, globalThis.__bigBrainModules.plain)(t, "Stopped."); return; }
    (0, globalThis.__bigBrainModules.pyRender)(card, r, errMsg, globalThis.__bigBrainModules.CALC);
    const err = errMsg || (r && r.err) || "";
    lastOutput = (r && r.out) || "";
    completed.set(code.trim(), { out: lastOutput, err });
    (0, globalThis.__bigBrainModules.spin)(t, "reading and checking the result");
    await (0, globalThis.__bigBrainModules.addProgress)(box, task, "reading the Python output and checking for errors and requested results");
    if (!err && lastOutput.trim()) {
      const checkMarker = /(?:^|\n)\s*VERIFICATION:\s*(?:PASS|LIMITED)\b/im.test(lastOutput);
      const passIsSubstantiated = /\bassert\b|\bchecksol\s*\(|\ballclose\s*\(|\bisclose\s*\(|\bresidual\b/i.test(code);
      const verified = !requiresVerification || (checkMarker && (!/VERIFICATION:\s*PASS\b/i.test(lastOutput) || passIsSubstantiated));
      if (!verified && step < globalThis.__bigBrainModules.PY_STEPS - 1) {
        hist.push({ role: "assistant", content: res.out });
        msg = "The calculation ran, but its output did not include a valid verification. Revise the complete Python block to independently check the result against the original problem using an assertion, substitution, residual, or another suitable relation. Print the answer and a final VERIFICATION: PASS or VERIFICATION: LIMITED line. Do not claim PASS without an executed check. Previous output:\n" + lastOutput;
        continue;
      }
      (0, globalThis.__bigBrainModules.writeAnswer)(t, "Result:\n" + (0, globalThis.__bigBrainModules.readableCalcOutput)(lastOutput.trim()) + (verified ? "" : "\n\nVerification was not completed; treat this result as unchecked."));
      globalThis.__bigBrainModules.history.push({ role: "user", content: v }, { role: "assistant", content: t.textContent }); return;
    }
    if (err) {
      lastError = err; lastFailedCode = code;
      if (/timed?\s*out|timeout/i.test(err)) {
        timeoutCount++;
        if (radicalTask && timeoutCount >= 2) {
          (0, globalThis.__bigBrainModules.writeAnswer)(t, "The exact radical-solving attempt timed out twice, including after switching to a different method. I can't verify all real solutions within the available Python runtime. The calculation attempts are shown above; no answer is being presented as proven.");
          globalThis.__bigBrainModules.history.push({ role: "user", content: v }, { role: "assistant", content: t.textContent }); return;
        }
      }
    }
    msg = "Output:\n" + (0, globalThis.__bigBrainModules.clip)((r && r.out) || "(nothing was printed)") + (err ? "\nError:\n" + err.slice(-1500) : "") + "\n\n" +
      (err ? "Fix the code and send ONE new python block." : "Compare this output with the original request. If it fully answers it, reply in plain text using only the actual output. If another calculation is still needed, send ONE new python block.");
  }
  (0, globalThis.__bigBrainModules.writeAnswer)(t, globalThis.__bigBrainModules.stopFlag ? "Stopped." : "The calculator could not finish in " + globalThis.__bigBrainModules.PY_STEPS + " tries. The output is shown above.");
};

globalThis.__bigBrainModules.runMathEngineBenchmark = async function runMathEngineBenchmark(request, box) {
  const host = document.createElement("div"); host.className = "pyruns";
  const thinking = box.querySelector(".progress");
  if (thinking) { thinking.open = true; (thinking.querySelector(".th-body") || thinking).append(host); }
  else box.insertBefore(host, box.querySelector(".card"));
  const code = "import math\nfrom fractions import Fraction\nimport sympy as sp\nimport numpy as np\nfrom scipy.optimize import brentq\n\nchecks = []\ndef check(name, condition):\n    assert condition, name + ' failed'\n    checks.append(name)\n\ncheck('exact integer arithmetic', 3289382 * 329382 == 1083463221924)\ncheck('exact fractions', Fraction(7, 12) + Fraction(5, 18) == Fraction(31, 36))\nx = sp.symbols('x')\nroots = sp.solve(3*x**2 - 12*x + 9, x)\ncheck('symbolic roots and substitution', set(roots) == {1, 3} and all(sp.simplify(3*r**2 - 12*r + 9) == 0 for r in roots))\ncheck('symbolic differentiation', sp.simplify(sp.diff(x**3 + 2*x, x) - (3*x**2 + 2)) == 0)\nA = np.array([[3.0, 1.0], [1.0, 2.0]])\nb = np.array([9.0, 8.0])\nsolution = np.linalg.solve(A, b)\ncheck('NumPy linear algebra residual', np.allclose(A @ solution, b, rtol=1e-10, atol=1e-10))\nroot = brentq(lambda value: value**2 - 2, 1, 2)\ncheck('SciPy numerical root residual', abs(root**2 - 2) < 1e-10)\ncheck('real-domain no-solution case', sp.solveset(x**2 + 1, x, domain=sp.S.Reals) == sp.EmptySet)\nfor name in checks:\n    print('PASS · ' + name)\nprint('MATH_ENGINE_BENCHMARK: ' + str(len(checks)) + '/7 passed')";
  const card = (0, globalThis.__bigBrainModules.pyCard)(host, 1, code, "Calculator");
  (0, globalThis.__bigBrainModules.progressAction)(box, "Checking the local math engines", "", "Testing exact arithmetic, SymPy, NumPy, SciPy, and solution checks in Python.");
  (0, globalThis.__bigBrainModules.status)("running math engine benchmark…");
  let result = null, error = "";
  try { result = await globalThis.__bigBrainModules.CALC.run(code, 120000); } catch (e) { error = e?.message || String(e); }
  (0, globalThis.__bigBrainModules.pyRender)(card, result, error, globalThis.__bigBrainModules.CALC);
  const output = result?.out || "";
  if (error || result?.err) (0, globalThis.__bigBrainModules.writeAnswer)(box.querySelector(".t"), "Math engine benchmark failed: " + (error || result.err));
  else (0, globalThis.__bigBrainModules.writeAnswer)(box.querySelector(".t"), output.trim() + "\nThis checks the local Python math engines and their verification operations; it is not a score for the language model's word-problem reasoning.");
  globalThis.__bigBrainModules.history.push({ role: "user", content: request }, { role: "assistant", content: box.querySelector(".t").textContent });
};

globalThis.__bigBrainModules.webQuery = function webQuery(v) {
  const websiteUrlIntent = /\b(?:exact|official|main)\s+(?:website|site|url|homepage)\b|\b(?:website|site|url|homepage)\b.{0,20}\b(?:for|of)\b/i.test(String(v || ""));
  let query = String(v || "").replace(/^\s*\/web\b/i, "");
  query = query.replace(/^\s*(?:wow\s*[:,!-]?\s*)?(?:search|look)\s+(?:it\s+)?up\s*[:,!-]?\s*/i, "");
  query = query.replace(/^\s*it\s+up\s*[:,!-]?\s*/i, "");
  query = query.replace(/\bhe(?=\s+(?:exact|official|main)\s+(?:url|website|site|homepage))\b/ig, "the")
    .replace(/\bhte(?=\s+(?:exact|official|main)\b)/ig, "the")
    .replace(/\byou\s+ot\s+give\s+me\b/ig, " ")
    .replace(/\bmai\s+nwebsite\b/ig, "main website");
  query = query
    .replace(/\b(please|can you|could you|search( the web| online| up| for)?|look up|google|wikipedia|tell me about|tell me|give me|show me|explain|define|meaning of|i want|i need|you to|the exact (?:url|website|site)(?: link)? for|exact (?:url|website|site)(?: link)? for|the official (?:url|website|site)(?: link)? for|official (?:url|website|site)(?: link)? for|main website(?: for)?|official website(?: for)?)\b/ig, " ")
    .replace(/^\s*(who|whom|what|when|where|which|whose|how (many|much|old|tall|long|far|big))(\s+(is|are|was|were|does|do|did|has|have|the|a|an)\b)*\s*/i, "")
    .replace(/[?!.:]+$/, "").replace(/\s+/g, " ").trim()
    .replace(/\b(?:official|main|exact)\s*$/i, "").trim();
  return websiteUrlIntent && query && !/\b(?:website|homepage)\b/i.test(query) ? query + " official website" : query;
};

globalThis.__bigBrainModules.extractWebsite = function extractWebsite(value) {
  const match = String(value || "").match(/(?:https?:\/\/)?(?:www\.)?[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)+(?:\/[^\s<>"']*)?/i);
  if (!match) return "";
  try {
    const url = new URL(/^https?:\/\//i.test(match[0]) ? match[0] : "https://" + match[0].replace(/^www\./i, "www."));
    if (!url.hostname.includes(".")) return "";
    return url.origin + (url.pathname === "/" ? "" : url.pathname);
  } catch (_) { return ""; }
};

globalThis.__bigBrainModules.readGitHubPageEvidence = async function readGitHubPageEvidence(target) {
  let url;
  try { url = new URL(target); } catch (_) { return null; }
  if (!/^github\.com$/i.test(url.hostname)) return null;
  const parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  if (parts.length < 2 || !/^[\w.-]+$/.test(parts[0]) || !/^[\w.-]+$/.test(parts[1])) return null;
  const owner = parts[0], repo = parts[1].replace(/\.git$/i, ""), api = "https://api.github.com/repos/" + encodeURIComponent(owner) + "/" + encodeURIComponent(repo);
  const json = async endpoint => {
    const response = await fetch(endpoint, { headers: (0, globalThis.__bigBrainModules.ghHeaders)(), signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error("GitHub API " + response.status);
    return response.json();
  };
  const rawText = async (branch, path) => {
    const encodedPath = path.split("/").map(encodeURIComponent).join("/");
    const response = await fetch("https://raw.githubusercontent.com/" + encodeURIComponent(owner) + "/" + encodeURIComponent(repo) + "/" + encodeURIComponent(branch) + "/" + encodedPath, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error("GitHub file " + response.status + ": " + path);
    return response.text();
  };
  try {
    const info = await json(api);
    const branch = info.default_branch || "main", lines = [
      "Repository: " + info.full_name,
      info.description && "Description: " + info.description,
      "URL: " + info.html_url,
      "Default branch: " + branch,
      "Primary language: " + (info.language || "not reported"),
      "Stars: " + info.stargazers_count + " · Forks: " + info.forks_count,
      info.license?.name && "License: " + info.license.name,
      info.topics?.length && "Topics: " + info.topics.join(", "),
      info.created_at && "Created: " + info.created_at.slice(0, 10),
      info.updated_at && "Updated: " + info.updated_at.slice(0, 10)
    ].filter(Boolean);
    const subpath = parts.slice(4).join("/");
    if (parts[2] === "issues" && /^\d+$/.test(parts[3] || "")) {
      const issue = await json(api + "/issues/" + parts[3]);
      lines.push("Issue: " + issue.title, "State: " + issue.state, "Author: " + issue.user?.login, "Opened: " + issue.created_at, issue.body && "Details:\n" + issue.body.slice(0, 9000));
    } else if (parts[2] === "pull" && /^\d+$/.test(parts[3] || "")) {
      const pull = await json(api + "/pulls/" + parts[3]);
      lines.push("Pull request: " + pull.title, "State: " + pull.state, "Author: " + pull.user?.login, "Merged: " + Boolean(pull.merged), "Details:\n" + String(pull.body || "").slice(0, 9000));
    } else if (parts[2] === "blob" && parts[3] && parts.slice(4).length) {
      const path = parts.slice(4).join("/"), body = await rawText(parts[3], path);
      const text = /\.html?$/i.test(path) ? await (0, globalThis.__bigBrainModules.extractWebsitePageEvidence)(target, body) : body;
      lines.push("File: " + path + "\n" + String(text || body).slice(0, 16000));
    } else if (parts[2] === "tree" && parts[3]) {
      const tree = await json(api + "/git/trees/" + encodeURIComponent(parts[3]) + "?recursive=1");
      const prefix = subpath ? subpath.replace(/\/$/, "") + "/" : "";
      const files = (tree.tree || []).filter(item => item.type === "blob" && item.path.startsWith(prefix)).map(item => item.path).slice(0, 180);
      lines.push("Files in " + (prefix || "repository root") + ":\n" + files.join("\n"));
    } else {
      const [readme, tree] = await Promise.allSettled([
        json(api + "/readme").then(data => {
          const binary = atob(String(data.content || "").replace(/\s/g, ""));
          const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
          return new TextDecoder().decode(bytes).slice(0, 14000);
        }),
        json(api + "/git/trees/" + encodeURIComponent(branch) + "?recursive=1")
      ]);
      if (readme.status === "fulfilled") lines.push("README:\n" + readme.value);
      if (tree.status === "fulfilled") {
        const files = tree.value.tree || [];
        lines.push("Repository files (first 100):\n" + files.filter(item => item.type === "blob").slice(0, 100).map(item => item.path).join("\n"));
        const entry = files.find(item => item.type === "blob" && /^(?:index|home)\.html?$/i.test(item.path) && (item.size || 0) < 300000);
        if (entry) {
          try {
            const html = await rawText(branch, entry.path);
            const page = await (0, globalThis.__bigBrainModules.extractWebsitePageEvidence)("https://github.com/" + owner + "/" + repo + "/blob/" + branch + "/" + entry.path, html);
            if (page) lines.push("Website entry page (" + entry.path + ") visible text:\n" + page.slice(0, 9000));
          } catch (_) {}
        }
      }
    }
    return { title: info.full_name + " GitHub repository", url: info.html_url, text: lines.join("\n\n").slice(0, 26000), read: true };
  } catch (error) {
    console.warn("GitHub page read failed:", error);
    return null;
  }
};

globalThis.__bigBrainModules.normalizeSearchQuery = function normalizeSearchQuery(raw, userText = "") {
  const site = (0, globalThis.__bigBrainModules.extractWebsite)(userText) || (0, globalThis.__bigBrainModules.extractWebsite)(raw);
  if (site) return site.replace(/^https?:\/\//i, "").replace(/^www\./i, "");
  let q = String(raw || (0, globalThis.__bigBrainModules.webQuery)(userText) || userText || "").trim();
  q = q.replace(/^\s*(?:hello|hi|hey|hiya|please|bro|mate|dude)[,!.:\s-]*/i, "");
  q = (0, globalThis.__bigBrainModules.webQuery)(q).replace(/\b(?:website|web site)(?:\s+is)?\s*$/i, "").trim();
  return (0, globalThis.__bigBrainModules.cleanQuery)(q);
};

globalThis.__bigBrainModules.rewriteSearchQuery = async function rewriteSearchQuery(userText, proposedQuery, retryHint = "") {
  const fallback = (0, globalThis.__bigBrainModules.normalizeSearchQuery)(proposedQuery || (0, globalThis.__bigBrainModules.webQuery)(userText) || userText, userText);
  if (!globalThis.__bigBrainModules.engine?.chat?.completions || (0, globalThis.__bigBrainModules.extractWebsite)(userText) || /(?:^|\s)site:\S+/i.test(fallback)) return fallback;
  try {
    const context = (0, globalThis.__bigBrainModules.historyFor)(userText, 8);
    const response = await globalThis.__bigBrainModules.engine.chat.completions.create({ messages: [
      { role: "system", content: "Rewrite the user's request into one effective web search query. Infer what information they actually want from the latest message and relevant earlier user context; latest request controls, and carry forward older constraints only when this is clearly a continuation. Correct obvious spelling errors, turn informal descriptions into standard searchable terms, and search for the described concept even when the user does not know its exact name. Preserve meaningful limits, quantities, places, dates, and comparisons. Keep location names in their original spelling/script when supplied; never silently narrow a place search to the user's presumed country or region. Add a country or region only when the user supplied it or the request clearly identifies it. Do not copy filler or the whole sentence. Do not answer. Return only QUERY: followed by 4 to 12 useful search terms." },
      ...context,
      { role: "user", content: "Latest request: " + String(userText || "") + "\nDraft query: " + fallback + (retryHint ? "\n" + retryHint : "") + "\nRewrite the query to match the request." }
    ], temperature: 0.1, max_tokens: 72, think: false });
    const raw = String(response.choices[0]?.message?.content || "").trim();
    const match = /(?:^|\n)\s*QUERY\s*:\s*(.+)/i.exec(raw);
    const candidate = (0, globalThis.__bigBrainModules.normalizeSearchQuery)((match?.[1] || "").split(/\n/)[0].replace(/^['"“”]|['"“”]$/g, ""), userText);
    const stop = new Set(["what", "when", "where", "who", "how", "about", "tell", "search", "please", "the", "and", "for", "with", "from", "that", "this", "film", "movie", "school", "high", "university", "college", "company", "official"]);
    const sourceTerms = fallback.toLowerCase().match(/[\p{L}\d]{4,}/gu) || [];
    const candidateTerms = new Set((candidate.toLowerCase().match(/[\p{L}\d]{4,}/gu) || []).filter(x => !stop.has(x)));
    const preservesSubject = sourceTerms.some(x => !stop.has(x) && candidateTerms.has(x));
    return candidate && candidate.split(/\s+/).length >= 2 && candidate.length <= 180 && preservesSubject && !/^(?:i cannot|i can't|unable to|no search query)/i.test(candidate) ? candidate : fallback;
  } catch (_) { return fallback; }
};

globalThis.__bigBrainModules.locationSearchTerm = function locationSearchTerm(value) {
  return (0, globalThis.__bigBrainModules.cleanQuery)(String(value || "")
    .replace(/https?:\/\/\S+/ig, " ")
    .replace(/\b(?:where|what|which|is|are|was|were|does|do|can|i|we|you|find|locate|located|location|map|coordinates?|latitude|longitude|country|capital|postcode|postal|code|nearby|distance|from|timezone|exist|please|tell\s+me|search|look\s+up|in\s+the\s+world|around\s+the\s+world|on\s+earth)\b/ig, " ")
    .replace(/[?!.]+/g, " ").replace(/\s+/g, " ").trim()).slice(0, 100);
};

globalThis.__bigBrainModules.matchCalendarCountry = async function matchCalendarCountry(q, nager = false) {
  try {
    const base = nager ? "https://nagerholidays.com/api/v4/Countries/Available" : "https://openholidaysapi.org/Countries?languageIsoCode=EN";
    const countries = nager
      ? await (globalThis.__bigBrainModules.nagerCountriesCache ||= (0, globalThis.__bigBrainModules.getJson)(base))
      : await (globalThis.__bigBrainModules.openHolidayCountriesCache ||= (0, globalThis.__bigBrainModules.getJson)(base));
    (countries || []).forEach(c => {
      const code = nager ? c.countryCode : c.isoCode, name = nager ? c.name : (0, globalThis.__bigBrainModules.calendarLocalized)(c.name);
      if (code && name) (nager ? globalThis.__bigBrainModules.nagerCountryNames : globalThis.__bigBrainModules.openHolidayCountryNames)[code] = name;
    });
    const low = String(q || "").toLocaleLowerCase();
    return (countries || []).map(c => ({ c, name: nager ? c.name : (0, globalThis.__bigBrainModules.calendarLocalized)(c.name), code: nager ? c.countryCode : c.isoCode }))
      .filter(x => x.name && x.name.length > 2 && low.includes(x.name.toLocaleLowerCase()))
      .sort((a, b) => b.name.length - a.name.length)[0] || null;
  } catch (_) { return null; }
};

globalThis.__bigBrainModules.calendarEventHit = function calendarEventHit(event, date, source, url) {
  const name = (0, globalThis.__bigBrainModules.calendarLocalized)(event.name || event.localName) || "Holiday or observance";
  const country = event.country?.isoCode || event.countryCode || "";
  const countryName = globalThis.__bigBrainModules.openHolidayCountryNames[country] || globalThis.__bigBrainModules.nagerCountryNames[country] || country;
  const dates = [event.date, event.startDate, event.endDate, date].filter(Boolean);
  const displayDate = dates[0] || "date not specified";
  const longDate = /^\d{4}-\d{2}-\d{2}$/.test(displayDate) ? new Intl.DateTimeFormat(undefined, { dateStyle: "long", timeZone: "UTC" }).format(new Date(displayDate + "T00:00:00Z")) : "";
  const title = [name, countryName].filter(Boolean).join(" — ");
  const details = [event.startDate && event.endDate && event.startDate !== event.endDate ? event.startDate + " to " + event.endDate : displayDate, longDate, countryName, country, event.type || event.holidayTypes?.join(", ") || event.types?.join(", "), event.nationwide === false || event.nationalHoliday === false || event.global === false ? "regional or local" : "", event.subdivisions?.map(x => x.shortName || x.code).join(", "), event.subdivisionCodes?.join(", "), event.counties?.join(", ")].filter(Boolean).join(" · ");
  const eventId = String(event.id || [displayDate, country, name].join("-")).replace(/[^a-z0-9-]+/ig, "-");
  return { title, url: url + "#" + encodeURIComponent(eventId), text: details, src: source, eventId, read: true };
};

globalThis.__bigBrainModules.hijriCalendarHit = function hijriCalendarHit(row, label, url) {
  const hijri = row?.hijri || {}, gregorian = row?.gregorian || {};
  const name = label || (hijri.holidays || []).join(", ") || (hijri.month?.number === 9 ? "Ramadan" : "Islamic calendar date");
  const method = hijri.method || "HJCoSA";
  const parts = /^(\d{2})-(\d{2})-(\d{4})$/.exec(gregorian.date || "");
  const gregorianIso = parts ? parts[3] + "-" + parts[2] + "-" + parts[1] : "";
  const readableDate = gregorianIso ? new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" }).format(new Date(gregorianIso + "T00:00:00Z")) : (gregorian.date || "date unavailable");
  const id = [name, gregorian.date, hijri.date].join("-").replace(/[^a-z0-9-]+/ig, "-");
  return { title: name + (gregorianIso ? " — " + readableDate : ""), url: url + "#" + encodeURIComponent(id),
    text: ["Gregorian date " + (gregorianIso || readableDate), readableDate, "Hijri date " + (hijri.date || "date unavailable"), hijri.weekday?.en, hijri.month?.en, (hijri.holidays || []).join(", "), "AlAdhan calendar method: " + method + "; calculated estimate; local moon-sighting announcements may differ by a day"].filter(Boolean).join(" · "),
    src: "AlAdhan Islamic calendar", eventId: id, read: true };
};

globalThis.__bigBrainModules.searxBases = function searxBases() {
  let own = ""; try { own = localStorage.getItem("searx") || ""; } catch (_) {}
  return [...(own ? own.split(/[\s,]+/).filter(Boolean) : []), ...globalThis.__bigBrainModules.DEFAULT_SEARX];   // your own instance first
};

globalThis.__bigBrainModules.parseReaderSerp = function parseReaderSerp(text, source, limit = 10) {
  const out = [], seen = new Set();
  const add = (title, rawUrl, snippet = "") => {
    let url = String(rawUrl || "").replace(/&amp;/g, "&").replace(/\\u003d/g, "=");
    try {
      let parsed = new URL(url);
      if (/google\./i.test(parsed.hostname) && /\/url$/.test(parsed.pathname)) url = parsed.searchParams.get("q") || parsed.searchParams.get("url") || "";
      else if (/bing\.com$/i.test(parsed.hostname) && /\/ck\/a$/.test(parsed.pathname)) {
        const token = parsed.searchParams.get("u") || "";
        if (token.startsWith("a1")) { const b64 = token.slice(2).replace(/-/g, "+").replace(/_/g, "/"); url = decodeURIComponent(escape(atob(b64))); }
      } else if (/duckduckgo\.com$/i.test(parsed.hostname) && /^\/l\/?$/i.test(parsed.pathname)) url = parsed.searchParams.get("uddg") || parsed.searchParams.get("url") || "";
      parsed = new URL(url);
      if (!/^https?:$/.test(parsed.protocol) || /(?:^|\.)(?:google|bing)\./i.test(parsed.hostname)
        || /^(?:external-content\.duckduckgo\.com)$/i.test(parsed.hostname)
        || /(?:^|\/)(?:favicon|apple-touch-icon)(?:[-_.]|\/|$)/i.test(parsed.pathname)
        || /\.(?:ico|woff2?|ttf|css|js)(?:$|\?)/i.test(parsed.pathname)) return;
    } catch (_) { return; }
    const key = url.toLowerCase();
    if (seen.has(key) || out.length >= limit) return;
    seen.add(key);
    out.push({ title: (0, globalThis.__bigBrainModules.stripTags)(title).trim().slice(0, 180) || url, url, text: (0, globalThis.__bigBrainModules.stripTags)(snippet).trim().slice(0, 900) || (0, globalThis.__bigBrainModules.stripTags)(title).trim() || url, src: source });
  };
  const md = /\[([^\]]{3,180})\]\((https?:\/\/[^)\s]+)\)/g;
  let m;
  while ((m = md.exec(text)) && out.length < limit) {
    const rest = text.slice(md.lastIndex, Math.min(text.length, md.lastIndex + 1000));
    const snippet = rest.split(/\n\s*\n|\[[^\]]{3,180}\]\(https?:\/\//)[0];
    add(m[1], m[2], snippet);
  }
  // Reader output formats vary. Also accept HTML anchors and bare destination
  // URLs, which avoids silently treating a successfully fetched SERP as empty.
  const anchor = /<a\b[^>]*href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  while ((m = anchor.exec(text)) && out.length < limit) add(m[2], m[1]);
  const bare = /https?:\/\/[^\s<>\])"']+/g;
  while ((m = bare.exec(text)) && out.length < limit) {
    const before = text.slice(Math.max(0, m.index - 220), m.index).split("\n").filter(Boolean).pop() || "";
    const after = text.slice(bare.lastIndex, Math.min(text.length, bare.lastIndex + 500)).split("\n\n")[0];
    add((0, globalThis.__bigBrainModules.stripTags)(before).replace(/^.*(?:\]|\))\s*/, ""), m[0], after);
  }
  return out;
};

globalThis.__bigBrainModules.sitemapHost = function sitemapHost(value) {
  try { return new URL(/^https?:\/\//i.test(value) ? value : "https://" + value).hostname.toLowerCase().replace(/^www\./, ""); }
  catch (_) { return String(value || "").toLowerCase().replace(/^www\./, "").split("/")[0]; }
};

globalThis.__bigBrainModules.sitemapLocations = function sitemapLocations(text) {
  const xml = String(text || ""), out = [], seen = new Set();
  const loc = /<loc\b[^>]*>([\s\S]*?)<\/loc\s*>/gi;
  let m;
  while ((m = loc.exec(xml))) {
    const raw = m[1].replace(/<!\[CDATA\[|\]\]>/g, "").replace(/&amp;/g, "&").trim();
    try {
      const url = new URL(raw);
      if (!/^https?:$/.test(url.protocol) || seen.has(url.href)) continue;
      seen.add(url.href); out.push(url.href);
    } catch (_) {}
  }
  // Some readable proxies turn sitemap XML into plain text. Recover its URLs.
  if (!out.length) {
    const bare = /https?:\/\/[^\s<>"']+/g;
    while ((m = bare.exec(xml))) {
      const raw = m[0].replace(/&amp;|[),.;]+$/g, "");
      try { const url = new URL(raw); if (!seen.has(url.href)) { seen.add(url.href); out.push(url.href); } } catch (_) {}
    }
  }
  return out;
};

globalThis.__bigBrainModules.summarizeStructuredPageData = function summarizeStructuredPageData(value, depth = 0) {
  if (depth > 7 || value == null) return "";
  if (Array.isArray(value)) return value.slice(0, 250).map(item => (0, globalThis.__bigBrainModules.summarizeStructuredPageData)(item, depth + 1)).filter(Boolean).join("\n");
  if (typeof value !== "object") return "";
  const useful = /^(title|name|description|summary|category|categories|tag|tags|date|startdate|enddate|label|provider|type|headline|event|location|country|status)$/i;
  const privateKey = /token|secret|password|credential|authorization|cookie|session|apikey/i;
  const fields = Object.entries(value).filter(([key, item]) => useful.test(key) && !privateKey.test(key) && (typeof item === "string" || typeof item === "number" || Array.isArray(item)))
    .map(([key, item]) => key + ": " + (Array.isArray(item) ? item.filter(x => typeof x === "string" || typeof x === "number").join(", ") : String(item)).slice(0, 500));
  const children = Object.entries(value).filter(([key, item]) => !privateKey.test(key) && item && typeof item === "object").map(([, item]) => (0, globalThis.__bigBrainModules.summarizeStructuredPageData)(item, depth + 1));
  return [...(fields.length ? [fields.join(" | ")] : []), ...children.filter(Boolean)].join("\n");
};

globalThis.__bigBrainModules.extractWebsitePageEvidence = async function extractWebsitePageEvidence(target, html) {
  const doc = new DOMParser().parseFromString(html, "text/html"), pageUrl = new URL(target), scriptText = [];
  for (const script of doc.querySelectorAll("script")) if (script.textContent) scriptText.push(script.textContent);
  const scriptUrls = [...new Set([...doc.querySelectorAll("script[src]")].map(node => {
    try { const url = new URL(node.getAttribute("src"), pageUrl); return url.origin === pageUrl.origin ? url.href : ""; } catch (_) { return ""; }
  }).filter(Boolean))].slice(0, 5);
  const scriptBodies = await Promise.allSettled(scriptUrls.map(async url => {
    const response = await fetch(url, { signal: AbortSignal.timeout(2800), credentials: "omit" });
    if (!response.ok) throw new Error("HTTP " + response.status);
    return (await response.text()).slice(0, 350000);
  }));
  scriptText.push(...scriptBodies.filter(x => x.status === "fulfilled").map(x => x.value));
  const refs = new Set();
  for (const source of scriptText) {
    const matches = source.matchAll(/["'`]([^"'`]{1,240}\.(?:json|xml|csv)(?:\?[^"'`]*)?)["'`]/gi);
    for (const match of matches) {
      try {
        const url = new URL(match[1], pageUrl);
        if (url.origin === pageUrl.origin && /\.(?:json|xml|csv)$/i.test(url.pathname)) refs.add(url.href);
      } catch (_) {}
    }
  }
  const dataFiles = await Promise.allSettled([...refs].slice(0, 8).map(async url => {
    const response = await fetch(url, { signal: AbortSignal.timeout(3500), credentials: "omit" });
    if (!response.ok) throw new Error("HTTP " + response.status);
    const raw = (await response.text()).slice(0, 800000);
    let contents = "";
    try { contents = (0, globalThis.__bigBrainModules.summarizeStructuredPageData)(JSON.parse(raw)); } catch (_) { contents = (0, globalThis.__bigBrainModules.stripTags)(raw); }
    return "Page data file " + new URL(url).pathname + ":\n" + contents.slice(0, 9000);
  }));
  doc.querySelectorAll("script,style,noscript,template,svg,iframe").forEach(node => node.remove());
  const visible = String(doc.body?.innerText || doc.body?.textContent || "").replace(/\s+/g, " ").trim();
  const sections = [...visible.matchAll(/\b(?:popular games|most played|trending now|featured games|top games|new games|about this (?:page|site|website))\b/ig)]
    .map(match => visible.slice(Math.max(0, match.index - 180), Math.min(visible.length, match.index + 2200)));
  const relevantSections = [...new Set(sections)].slice(0, 5);
  const datasets = dataFiles.filter(x => x.status === "fulfilled").map(x => x.value);
  return [
    "Page title: " + (doc.title || pageUrl.hostname),
    relevantSections.length ? "Relevant page sections:\n" + relevantSections.join("\n---\n") : "",
    datasets.length ? "Same-origin data files referenced by this page:\n" + datasets.join("\n\n") : "",
    "Page text:\n" + visible.slice(0, 9000)
  ].filter(Boolean).join("\n\n").slice(0, 18000);
};

globalThis.__bigBrainModules.fetchSitemapDocument = async function fetchSitemapDocument(url) {
  let directError;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(3500) });
    if (response.ok) return { url, text: (await response.text()).slice(0, 1200000) };
    if (response.status !== 403 && response.status !== 429 && response.status < 500) throw new Error("HTTP " + response.status);
    directError = new Error("HTTP " + response.status);
  } catch (error) { directError = error; }
  const response = await fetch("https://r.jina.ai/" + url, { signal: AbortSignal.timeout(5500) });
  if (!response.ok) throw new Error("Sitemap unavailable directly and through reader (" + (directError?.message || "request failed") + "; HTTP " + response.status + ")");
  const text = (await response.text()).slice(0, 1200000);
  if (!(0, globalThis.__bigBrainModules.sitemapLocations)(text).length) throw new Error("No sitemap URLs were readable");
  return { url, text };
};

globalThis.__bigBrainModules.searchDomainSitemap = async function searchDomainSitemap(domain, query) {
  const root = "https://" + String(domain || "").replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  const host = (0, globalThis.__bigBrainModules.sitemapHost)(root);
  if (!host || !host.includes(".")) return [];
  let documents = await Promise.allSettled(["/sitemap.xml", "/sitemap_index.xml", "/sitemap-index.xml"].map(path => (0, globalThis.__bigBrainModules.fetchSitemapDocument)(root + path)));
  let maps = documents.filter(x => x.status === "fulfilled").map(x => x.value);
  if (!maps.length) {
    // Robots files often point to a sitemap stored at a nonstandard path.
    try {
      const robots = await (0, globalThis.__bigBrainModules.fetchSitemapDocument)(root + "/robots.txt");
      const custom = [...robots.text.matchAll(/^\s*Sitemap:\s*(https?:\/\/\S+)/gim)].map(x => x[1]);
      maps = (await Promise.allSettled(custom.slice(0, 4).map(globalThis.__bigBrainModules.fetchSitemapDocument))).filter(x => x.status === "fulfilled").map(x => x.value);
    } catch (_) {}
  }
  if (!maps.length) return [];
  // Follow nested sitemap indexes (common on large sites) across a few bounded
  // parallel waves. Keep this host-scoped so one site's sitemap cannot send the
  // reader to unrelated domains.
  let pageUrls = [], pending = maps, visitedMaps = new Set(maps.map(map => map.url)), mapCount = maps.length;
  for (let depth = 0; pending.length && depth < 3; depth++) {
    const next = [];
    for (const map of pending) {
      const locations = (0, globalThis.__bigBrainModules.sitemapLocations)(map.text);
      const isIndex = /sitemapindex|<sitemap\b/i.test(map.text.slice(0, 12000)) || locations.some(url => /sitemap[^/]*\.xml(?:$|\?)/i.test(url));
      if (!isIndex) { pageUrls.push(...locations); continue; }
      for (const url of locations) {
        const childHost = (0, globalThis.__bigBrainModules.sitemapHost)(url);
        if ((childHost === host || childHost.endsWith("." + host)) && !visitedMaps.has(url) && mapCount < 12) {
          visitedMaps.add(url); next.push(url); mapCount++;
        }
      }
    }
    pending = (await Promise.allSettled(next.map(globalThis.__bigBrainModules.fetchSitemapDocument))).filter(x => x.status === "fulfilled").map(x => x.value);
  }
  const queryText = String(query || "").replace(/https?:\/\/\S+/ig, " ").replace(/\b(?:www\.)?[a-z0-9.-]+\.[a-z]{2,}\b/ig, " ").replace(/site:[^\s]+/ig, " ");
  const terms = [...new Set((0, globalThis.__bigBrainModules.queryTokens)(queryText).filter(w => w.length > 2))];
  const seen = new Set();
  const ranked = pageUrls.filter(url => {
    try { const itemHost = (0, globalThis.__bigBrainModules.sitemapHost)(url); return (itemHost === host || itemHost.endsWith("." + host)) && !seen.has(url) && (seen.add(url), true); }
    catch (_) { return false; }
  }).map(url => {
    let path = ""; try { const parsed = new URL(url); path = decodeURIComponent(parsed.pathname + parsed.search); } catch (_) {}
    const matched = terms.filter(term => path.toLowerCase().includes(term));
    const title = path.split(/[\/?#=_-]+/).filter(Boolean).slice(-5).join(" ") || url;
    return { url, path, matched, score: matched.length, title };
  }).filter(x => !terms.length || x.score > 0).sort((a, b) => b.score - a.score);
  return ranked.slice(0, 8).map(item => ({ title: item.title, url: item.url, text: "Discovered in " + host + " sitemap.xml" + (item.matched.length ? "; URL path matches: " + item.matched.join(", ") : ""), src: "Sitemap.xml " + host }));
};

globalThis.__bigBrainModules.collectWebResults = async function collectWebResults(v, qo, onActivity = () => {}, page = 0) {
  const q = (0, globalThis.__bigBrainModules.normalizeSearchQuery)(qo || (0, globalThis.__bigBrainModules.webQuery)(v) || v, v);
  const requestContext = String(v || "") + " " + q;
  const scopedSearch = /(?:^|\s)site:\S+/i.test(q);
  const website = scopedSearch ? "" : (0, globalThis.__bigBrainModules.extractWebsite)(v) || (0, globalThis.__bigBrainModules.extractWebsite)(q);
  const officialWebsiteLookup = /\b(?:exact|official|main)\s+(?:website|site|url|homepage)\b|\b(?:website|site|url|homepage)\b.{0,25}\b(?:for|of)\b/i.test(requestContext);
  // A supplied domain is a direct page-reading task; broad knowledge indexes
  // tend to return noisy matches for URL fragments, so keep the lookup focused.
  const searchProviders = new Set(["SearXNG", "Google, Bing and DuckDuckGo web search"]);
  const active = globalThis.__bigBrainModules.WEB_SOURCES.filter(s => website ? s.name === "Website page" : officialWebsiteLookup ? searchProviders.has(s.name) : (!s.when || s.when(requestContext)));
  if (website) onActivity("Opening the requested URL", /^https?:\/\//i.test(website) ? website : "https://" + website);
  else onActivity("Searching " + active.map(s => s.name).join(", ") + " for: " + q);
  const settled = await Promise.allSettled(active.map(s => s.run(q, page * 10)));
  const hits = [], seen = new Set(), failed = [];
  settled.forEach((r, i) => {
    if (r.status !== "fulfilled") { failed.push(active[i].name); return; }
    for (const h of r.value) { const key = (0, globalThis.__bigBrainModules.webHitKey)(h); if (!h.text || seen.has(key)) continue; seen.add(key); hits.push({ ...h, src: active[i].name }); }
  });
  const nz = s => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, ""), nq = nz(q);
  const rank = h => { const t = nz(h.title); return nq && t === nq ? 2 : nq && t && (t.includes(nq) || (t.length > 3 && nq.includes(t))) ? 1 : 0; };
  hits.sort((a, b) => rank(b) - rank(a));                                    // the page named like the subject comes first
  hits.slice(0, 4).forEach(h => onActivity(website ? "Reading webpage result: " + h.title : "Reading search result: " + h.title, h.url));
  return { q, active, failed, hits };
};

globalThis.__bigBrainModules.readWebResultPages = async function readWebResultPages(hits, onActivity = () => {}, limit = 10, timeout = 8000) {
  const candidates = hits.slice(0, limit);
  const settled = await Promise.allSettled(candidates.map(async (h, i) => {
    if (h.read) { onActivity("Using calendar API record " + (i + 1) + " of " + candidates.length, h.url); return h; }
    if (!/^https?:\/\//i.test(h.url || "")) throw new Error("invalid URL");
    onActivity("Opening and reading matched page " + (i + 1) + " of " + candidates.length, h.url);
    // For pages on this app's own origin, read the page through the browser
    // first so its normal same-origin JSON/XML/CSV discovery can expose dynamic
    // listings. Use the text reader for other origins or when local extraction
    // is blocked or empty.
    try {
      if (new URL(h.url).origin === location.origin) {
        const local = await fetch(h.url, { signal: AbortSignal.timeout(timeout), credentials: "omit" });
        if (local.ok) {
          const html = await local.text();
          const evidence = await (0, globalThis.__bigBrainModules.extractWebsitePageEvidence)(h.url, html);
          if (evidence.length >= 80) return { ...h, text: evidence.slice(0, 9000), read: true };
        }
      }
    } catch (_) {}
    const response = await fetch("https://r.jina.ai/" + h.url, { signal: AbortSignal.timeout(timeout) });
    if (!response.ok) throw new Error("HTTP " + response.status);
    const text = (0, globalThis.__bigBrainModules.stripTags)(await response.text()).trim().slice(0, 9000);
    if (!text || text.length < 80) throw new Error("page has no readable text");
    return { ...h, text, read: true };
  }));
  const read = settled.filter(r => r.status === "fulfilled").map(r => r.value);
  const failed = settled.filter(r => r.status === "rejected").length;
  return { read, failed };
};

globalThis.__bigBrainModules.collectWikimediaImages = async function collectWikimediaImages(q) {
  const params = new URLSearchParams({ action:"query", format:"json", origin:"*", generator:"search", gsrsearch:q, gsrnamespace:"6", gsrlimit:"4", prop:"imageinfo|info", iiprop:"url|extmetadata", iiurlwidth:"1000", inprop:"url" });
  const response = await fetch("https://commons.wikimedia.org/w/api.php?" + params, { signal: AbortSignal.timeout(3000) });
  if (!response.ok) throw new Error("HTTP " + response.status);
  const data = await response.json();
  return Object.values(data.query?.pages || {}).map(page => {
    const info = page.imageinfo?.[0], meta = info?.extmetadata || {};
    const credit = (0, globalThis.__bigBrainModules.stripTags)(meta.Artist?.value || meta.Credit?.value || "");
    return { title: page.title.replace(/^File:/, ""), url: page.fullurl || info?.descriptionurl || "", image: info?.thumburl || info?.url || "", credit, license: (0, globalThis.__bigBrainModules.stripTags)(meta.LicenseShortName?.value || "") };
  }).filter(image => /^https:\/\//.test(image.url) && /^https:\/\//.test(image.image)).slice(0, 2);
};

globalThis.__bigBrainModules.searchedAnswerContent = function searchedAnswerContent(host, text, images) {
  text = (0, globalThis.__bigBrainModules.privateText)(text);
  const existing = new Map([...host.querySelectorAll("figure[data-image-index]")].map(figure => [Number(figure.dataset.imageIndex), figure]));
  host.replaceChildren();
  const appendRich = value => { if (!value) return; const part = document.createElement("div"); part.innerHTML = (0, globalThis.__bigBrainModules.renderRichText)(value); host.append(part); };
  const marker = /\[\[IMAGE:(\d+)\]\]/g;
  let last = 0, match;
  while ((match = marker.exec(text))) {
    appendRich(text.slice(last, match.index));
    const image = images[Number(match[1]) - 1];
    if (image) {
      const index = Number(match[1]);
      let figure = existing.get(index);
      if (!figure) {
        figure = document.createElement("figure"); figure.className = "answer-image"; figure.dataset.imageIndex = String(index);
        const img = document.createElement("img"); img.src = image.image; img.alt = image.title; img.loading = "lazy"; img.referrerPolicy = "no-referrer";
        const caption = document.createElement("figcaption");
        const link = document.createElement("a"); link.href = image.url; link.target = "_blank"; link.rel = "noopener"; link.textContent = image.title;
        caption.append(link, document.createTextNode(" · Wikimedia Commons" + (image.credit ? " · " + image.credit : "") + (image.license ? " · " + image.license : "")));
        figure.append(img, caption);
      }
      host.append(figure);
    }
    last = marker.lastIndex;
  }
  appendRich(text.slice(last));
  host.style.display = text ? "" : "none";
};

globalThis.__bigBrainModules.guardExactUrlAnswer = function guardExactUrlAnswer(answer, hits, request) {
  if (!/\b(?:exact|official|main)\b.{0,35}\b(?:url|website|site|homepage|home page)\b|\b(?:url|website|homepage)\b.{0,25}\b(?:for|of)\b/i.test(request || "")) return answer;
  const clean = value => { try { const u = new URL(value); u.hash = ""; return u.href.replace(/\/$/, "").toLowerCase(); } catch (_) { return ""; } };
  const allowed = new Set((hits || []).filter(hit => hit.read && /^https?:\/\//i.test(hit.url || "")).map(hit => clean(hit.url)).filter(Boolean));
  const mentioned = String(answer || "").match(/https?:\/\/[^\s)\]>`]+/g) || [];
  if (!mentioned.some(url => !allowed.has(clean(url)))) return answer;
  const verified = (hits || []).find(hit => hit.read && /^https?:\/\//i.test(hit.url || ""));
  return verified
    ? "I could verify this page: " + verified.url + ". The opened results did not verify that it is the school's main homepage."
    : "I couldn't verify the exact homepage URL from the pages I could open.";
};

globalThis.__bigBrainModules.webContext = function webContext(result) {
  const top = result.hits.slice(0, 10);
  const text = "Live web research. Cite the numbered sources when appropriate. For code, prefer official documentation and established libraries; check versions and APIs against evidence. Search snippets are leads only; only opened page text is evidence.\n" + top.map((h,i) => "["+(i+1)+"] "+h.src+(h.read ? " — opened page" : " — search snippet only; page not opened")+" — "+h.title+"\nURL: "+h.url+"\n"+h.text.replace(/\s+/g," ").slice(0, h.src === "Website page" ? 4000 : 1600)).join("\n\n");
  return { top, text };
};

globalThis.__bigBrainModules.relevantWebHits = function relevantWebHits(hits, q, site = false) {
  if (site) return hits.filter(h => h.src === "Website page" && h.text);
  const stop = new Set("the a an of in on at to for and or is are was were who what when where which how do does did tell me about land".split(" "));
  const words = String(q || "").toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2 && !stop.has(w));
  return hits.filter(h => {
    if (h.catalogSource && !h.read) return true;
    const hay = (h.title + " " + h.text).toLowerCase();
    const matched = words.filter(w => hay.includes(w)).length;
    return words.length ? matched >= (words.length >= 4 ? 2 : 1) : true;
  });
};

globalThis.__bigBrainModules.searchCatalogFor = async function searchCatalogFor(v, focusedQuery = v) {
  if (!globalThis.__bigBrainModules.searchCatalogCache) globalThis.__bigBrainModules.searchCatalogCache = Promise.resolve(window.SEARCH_ENDPOINT_CATALOG || null).then(async embedded => {
    if (embedded?.categories?.length) return embedded;
    try { const r = await fetch(new URL("search-endpoints-reference.json", location.href), { cache: "no-cache" }); return r.ok ? await r.json() : { categories: [] }; }
    catch (_) { return { categories: [] }; }
  });
  const catalog = await globalThis.__bigBrainModules.searchCatalogCache, requestContext = String(v || "") + " " + String(focusedQuery || ""), requestText = requestContext.toLowerCase(), words = requestText.split(/[^a-z0-9]+/).filter(w => w.length > 2);
  const categories = catalog.categories || [];
  const categoryScores = categories.map(c => ({ c, score: (c.keywords || []).reduce((n, k) => { const key = String(k).toLowerCase(); return n + (requestText.includes(key) || words.some(w => w === key || w.includes(key) || key.includes(w)) ? 1 : 0); }, 0) }));
  const hasKeywordMatch = categoryScores.some(x => x.score > 0);
  const isCalendarLookup = /\b(calendar|holiday|holidays|observance|celebration|festival|ramadan|eid|diwali|hijri|school term|school holiday|term dates|ATSO|ASTP|bank closure|bank holiday|settlement date|currency holiday|CHAPS|Fedwire)\b/i.test(requestContext) || /\bwhen\b.{0,55}\b(start|end|happen|occur|held|celebrated)\b/i.test(requestContext);
  const isIslamicCalendar = /\b(ramadan|eid|hijri|islamic calendar|islamic new year)\b/i.test(requestContext);
  const isSchoolCalendar = /\b(school|term dates|school holiday|ATSO|ASTP)\b/i.test(requestContext);
  const isBankCalendar = /\b(bank|payment|settlement|currency|CHAPS|Fedwire|ACH|SWIFT)\b/i.test(requestContext);
  const isSocialMetricLookup = /\b(subscriber(?:s| count)?|follower(?:s| count)?|following count|how many (?:followers|subscribers)|social media (?:followers|following|counts?)|audience size|socialblade|noxinfluencer|viewstats)\b/i.test(requestContext);
  const officialWebsiteLookup = /\b(?:exact|official|main)\s+(?:website|site|url|homepage)\b|\b(?:website|site|url|homepage)\b.{0,25}\b(?:for|of)\b/i.test(requestContext);
  if (officialWebsiteLookup) return { text: "General web search for the named organization's official website.", scopes: [], initialScopes: [], fallbackScopes: [] };
  const calendarCategory = categories.find(c => /world calendars, holidays/i.test(c.name));
  const schoolCategory = categories.find(c => /school terms, ASTP/i.test(c.name));
  const bankCategory = categories.find(c => /bank holidays, payment closures/i.test(c.name));
  const socialMetricsCategory = categories.find(c => /social media and creator audience counts/i.test(c.name));
  let ranked = [];
  if (isCalendarLookup) {
    const chosen = isSchoolCalendar && schoolCategory ? schoolCategory : isBankCalendar && bankCategory ? bankCategory : calendarCategory;
    if (chosen) ranked = [{ c: chosen, score: 1 }];
  }
  if (!isCalendarLookup && !isSocialMetricLookup && globalThis.__bigBrainModules.engine && categories.length) {
      const choices = categories.map((c, i) => i + ". " + c.name + " — request clues: " + (c.keywords || []).join(", ") + (c.searchExamples?.length ? " — example requests: " + c.searchExamples.join("; ") : "") + (c.searchGuidance ? " — search guidance: " + c.searchGuidance : "") + " — websites: " + c.sources.map(s => s.name + " (" + s.domain + ")" + (s.url ? " [" + s.url + "]" : "")).join(", ")).join("\n");
    try {
      const response = await globalThis.__bigBrainModules.engine.chat.completions.create({ messages: [
        { role: "system", content: "First understand the complete request and the evidence needed to answer it. Inspect the source directory and select two or three relevant categories. Do not route only by whether the subject is a person, place, or product. Catalog website entries are domains to SEARCH INSIDE, never pages to open as search results. For each selected domain, issue a web-search query restricted to that domain (for example, site:bbc.com Georgina Rodriguez marriage), inspect the returned result links, open the actual matching article pages, and read their contents. Opening a domain homepage is not searching that domain. If the request concerns a changeable status or recent event, include a news/current-events category. Use zero-based category indexes. Return JSON only: {\"categories\":[integer indexes]}" },
        { role: "user", content: "Complete request: " + v + "\n\nAvailable source categories:\n" + choices }
      ], temperature: 0, max_tokens: 120 });
      const raw = response.choices[0]?.message?.content || "", match = /\{[\s\S]*\}/.exec(raw);
      const selected = match ? JSON.parse(match[0]).categories : [];
      ranked = [...new Set((Array.isArray(selected) ? selected : []).filter(i => Number.isInteger(i) && i >= 0 && i < categories.length))].slice(0, 3).map(i => ({ c: categories[i], score: 1 }));
      // Small local models can confidently return unrelated categories. When
      // the request matches catalog clues, only accept model choices supported
      // by those clues; then fill from the best matching catalog categories.
      if (hasKeywordMatch) ranked = ranked.filter(item => categoryScores.find(x => x.c === item.c)?.score > 0)
        .sort((a, b) => (categoryScores.find(x => x.c === b.c)?.score || 0) - (categoryScores.find(x => x.c === a.c)?.score || 0));
    } catch (_) {}
  }
  const peopleCategory = categories.find(c => /people, biographies, relationships/i.test(c.name));
  const educationCategory = categories.find(c => /jobs, careers and education/i.test(c.name));
  const ownWebsiteCategory = categories.find(c => /my website pages and tools/i.test(c.name));
  const personQuestion = /\b(who|married|marriage|spouse|wife|husband|partner|dating|relationship|child|children|son|daughter|family|age|name)\b/i.test(v || "");
  const schoolStaffLookup = /\b(teacher|teachers|school staff|staff directory|school employee|principal|faculty|head teacher)\b/i.test(v || "");
  const schoolWebsiteLookup = /\b(?:school|schools|high school|primary school|secondary school)\b/i.test(v || "")
    && /\b(?:website|web site|url|homepage|home page|official site|main site|address)\b/i.test(v || "");
  const isOwnSiteQuestion = /\b(?:gamehub|envizion\.work|my website|my site)\b/i.test(v || "");
  if (!isCalendarLookup && isOwnSiteQuestion && ownWebsiteCategory) {
    ranked = [{ c: ownWebsiteCategory, score: 2 }, ...ranked.filter(item => item.c !== ownWebsiteCategory)].slice(0, 3);
  }
  // Person questions stay in the people category; search its expanded source
  // list without pulling in unrelated categories.
  if (!isCalendarLookup && personQuestion && peopleCategory && !isOwnSiteQuestion) ranked = [{ c: peopleCategory, score: 1 }];
  if (!isCalendarLookup && schoolStaffLookup && educationCategory && !isOwnSiteQuestion) {
    ranked = [{ c: educationCategory, score: 2 }, ...(peopleCategory ? [{ c: peopleCategory, score: 1 }] : [])];
  }
  if (!isCalendarLookup && schoolWebsiteLookup && educationCategory && !isOwnSiteQuestion) ranked = [{ c: educationCategory, score: 2 }];
  if (!isCalendarLookup && isSocialMetricLookup && socialMetricsCategory) ranked = [{ c: socialMetricsCategory, score: 1 }];
  if (!ranked.length) ranked = categoryScores.filter(x => x.score).sort((a, b) => b.score - a.score).slice(0, 3);
  const text = ranked.map(({ c }) => c.name + ": " + c.sources.map(s => s.name + " (" + s.domain + ")" + (s.url ? " [" + s.url + "]" : "")).join(", ") + (c.searchExamples?.length ? "\nExample requests: " + c.searchExamples.join("; ") : "") + (c.searchGuidance ? "\nSearch guidance: " + c.searchGuidance : "")).join("\n");
  // Keep every exact destination while querying each domain only once. Select
  // a small, varied first wave; retain the rest for later only if needed.
  const grouped = new Map();
  const allSources = categories.flatMap(c => c.sources || []);
  const desiredYear = Number(/\b(20\d{2})\b/.exec(v || "")?.[1]) || (new Date().getUTCMonth() >= 8 ? new Date().getUTCFullYear() + 1 : new Date().getUTCFullYear());
  const sourcesForDomains = domains => domains.flatMap(domain => {
    const sources = allSources.filter(s => s.domain === domain);
    if (domain === "qppstudio.net" && isIslamicCalendar) {
      const yearly = sources.find(s => String(s.url || "").includes("/global-holidays-observances/" + desiredYear + ".htm"));
      return [yearly || { name: "QppStudio global observances " + desiredYear, domain, url: "https://www.qppstudio.net/global-holidays-observances/" + desiredYear + ".htm", type: "HTML", coverage: "Worldwide calendar year " + desiredYear, description: "Global holidays, Ramadan and Eid dates" }];
    }
    return sources;
  });
  let selectedSources = ranked.flatMap(({ c }) => c.sources || []);
  if (!isCalendarLookup && isSocialMetricLookup && socialMetricsCategory) selectedSources = socialMetricsCategory.sources || [];
  if (isIslamicCalendar && calendarCategory) {
    selectedSources = sourcesForDomains(["api.aladhan.com", "islamicfinder.org", "qppstudio.net"]);
  } else if (isSchoolCalendar && schoolCategory) {
    const domains = /\b(astp|atso|nsw|australia)\b/i.test(v || "")
      ? ["openholidaysapi.org", "education.nsw.gov.au", "education.gov.au"]
      : ["openholidaysapi.org"];
    selectedSources = sourcesForDomains(domains);
  } else if (isBankCalendar && bankCategory) {
    const country = /\b(uk|britain|united kingdom|england|wales|scotland)\b/i.test(v || "") ? ["gov.uk", "bankofengland.co.uk"]
      : /\b(usa|united states|us bank|federal reserve|fedwire|ach)\b/i.test(v || "") ? ["federalreserve.gov", "frbservices.org"]
      : /\b(australia|australian|aud)\b/i.test(v || "") ? ["ausbanking.org.au", "timeanddate.com"]
      : ["federalreserve.gov", "gov.uk", "timeanddate.com"];
    selectedSources = sourcesForDomains(country);
  } else if (isCalendarLookup && calendarCategory) {
    const domains = /\b(festival|celebration|carnival)\b/i.test(v || "") ? ["timeanddate.com", "wikivoyage.org"]
      : ["openholidaysapi.org", "nagerholidays.com", "timeanddate.com"];
    selectedSources = sourcesForDomains(domains);
  }
  if ((schoolStaffLookup || schoolWebsiteLookup) && !isOwnSiteQuestion) {
    const australianSchool = /\b(australia|australian|nsw|new south wales|arthur phillip)\b/i.test(v || "");
    const schoolDomains = schoolWebsiteLookup && australianSchool
      ? ["education.nsw.gov.au", "education.gov.au", "nsw.gov.au"]
      : australianSchool ? ["education.nsw.gov.au", "education.gov.au", "linkedin.com"]
      : ["linkedin.com", "indeed.com", "education.gov.au"];
    selectedSources = [
      ...sourcesForDomains(schoolDomains),
      ...selectedSources.filter(source => !schoolDomains.includes(source.domain))
    ];
  }
  for (const source of selectedSources.filter(s => s.domain)) {
    const domain = source.domain.toLowerCase();
    if (!grouped.has(domain)) grouped.set(domain, { category: ranked[0]?.c?.name || "Calendar source", domain, kind: source.kind, directSources: [] });
    if (source.url && !grouped.get(domain).directSources.some(x => x.url === source.url)) grouped.get(domain).directSources.push(source);
  }
  const allDomains = [...grouped.values()], initialDomains = [], usedDomains = new Set();
  const addInitial = source => {
    if (!source?.domain || usedDomains.has(source.domain) || initialDomains.length >= 3) return;
    const match = allDomains.find(item => item.domain === source.domain);
    if (match) { initialDomains.push(match); usedDomains.add(source.domain); }
  };
  if (isIslamicCalendar || isSchoolCalendar || isBankCalendar || isCalendarLookup || isSocialMetricLookup || schoolStaffLookup) {
    selectedSources.forEach(addInitial);
  } else {
    const sourceBuckets = ranked.map(({ c }) => {
      const sources = (c.sources || []).filter(source => selectedSources.some(item => item.domain === source.domain));
      if (/people, biographies, relationships/i.test(c.name)) {
        const news = sources.filter(source => source.kind === "news");
        const reference = sources.filter(source => source.kind !== "news");
        const statusQuestion = /\b(?:married|marriage|dating|current|latest|recent|now|announced|202[5-9])\b/i.test(v || "");
        return statusQuestion ? [...news.slice(0, 2), ...reference, ...news.slice(2)] : [...reference, ...news];
      }
      return sources;
    });
    for (let column = 0; column < Math.max(0, ...sourceBuckets.map(bucket => bucket.length)) && initialDomains.length < 3; column++)
      sourceBuckets.forEach(bucket => addInitial(bucket[column]));
  }
  // If explicit source routing produced fewer than three domains, fill only
  // from the already selected categories, not the whole global catalog.
  for (const { c } of ranked) for (const source of c.sources || []) addInitial(source);
  const orderedDomains = [...initialDomains, ...allDomains.filter(item => !usedDomains.has(item.domain))];
  const scopes = orderedDomains.map(x => ({
    category: x.category, domains: [x.domain], kind: x.kind, directSources: x.directSources,
    isIslamicCalendar, year: desiredYear,
    query: "site:" + x.domain + " " + String(focusedQuery || v || "").replace(/[?!.]+$/, "").trim(),
    label: "Searching inside " + x.domain
  }));
  return { text, scopes, initialScopes: scopes.slice(0, 3), fallbackScopes: scopes.slice(3) };
};

globalThis.__bigBrainModules.searchInsideCatalogDomain = async function searchInsideCatalogDomain(scope) {
  const domain = String(scope.domains?.[0] || "").toLowerCase();
  if (!/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/i.test(domain)) return [];
  const terms = String(scope.query || "").replace(/(?:^|\s)site:[^\s]+/ig, " ").replace(/\s+/g, " ").trim();
  if (scope.kind === "calendar") {
    const name = domain === "nagerholidays.com" ? "Nager.Date worldwide calendar" : domain === "api.aladhan.com" ? "AlAdhan Islamic calendar" : "OpenHolidays public and school calendar";
    const source = globalThis.__bigBrainModules.WEB_SOURCES.find(s => s.name === name);
    const records = source ? await source.run(terms).catch(() => []) : [];
    if (records.length) return records;
  }
  const isNews = domain === "gdeltproject.org";
  if (isNews) {
    const index = globalThis.__bigBrainModules.WEB_SOURCES.find(s => s.name === "GDELT DOC article search");
    return index ? await index.run(domain === "gdeltproject.org" ? terms : scope.query).catch(() => []) : [];
  }
  const siteQuery = "site:" + domain + " " + terms;
  const exactDomain = hit => {
    try { const host = new URL(hit.url).hostname.toLowerCase(); return host === domain || host.endsWith("." + domain); }
    catch (_) { return false; }
  };
  // Search the domain through search services. Do not guess that every site
  // has a /search or ?s= route; those routes often return homepages or 404s.
  const searxBase = (0, globalThis.__bigBrainModules.searxBases)()[0];
  const searxAttempt = (async () => {
    const base = searxBase;
    const response = await fetch(base.replace(/\/+$/, "") + "/search?" + new URLSearchParams({ q: siteQuery, format: "json", language: "en" }), { signal: AbortSignal.timeout(3000) });
    if (!response.ok) throw new Error("SearXNG HTTP " + response.status);
    const data = await response.json();
    const hits = (data.results || []).map(r => ({ title: r.title || r.url, url: r.url, text: String(r.content || "").trim(), src: "SearXNG " + domain })).filter(h => h.text && exactDomain(h)).slice(0, 10);
    if (!hits.length) throw new Error("no matching domain results");
    return hits;
  })();
  const readerSearchUrls = [
    "https://www.google.com/search?" + new URLSearchParams({ q: siteQuery, num: "10" }),
    "https://www.bing.com/search?" + new URLSearchParams({ q: siteQuery, count: "10" }),
    "https://html.duckduckgo.com/html/?" + new URLSearchParams({ q: siteQuery })
  ];
  const readerAttempts = readerSearchUrls.map(async target => {
    try {
      const response = await fetch("https://r.jina.ai/" + target, { signal: AbortSignal.timeout(3500) });
      if (!response.ok) throw new Error("Reader search HTTP " + response.status);
      const hits = (0, globalThis.__bigBrainModules.parseReaderSerp)((await response.text()).slice(0, 30000), "Web search " + domain, 10).filter(exactDomain);
      if (!hits.length) throw new Error("no matching domain results");
      return hits;
    } catch (error) { throw error; }
  });
  const searchHits = await Promise.any([searxAttempt, ...readerAttempts]).catch(() => []);
  // Sitemap crawling is a fallback for missing/ambiguous search results, not
  // work to repeat for every ordinary query.
  const sitemapHits = scope.useSitemap ? await (0, globalThis.__bigBrainModules.searchDomainSitemap)(domain, terms).catch(() => []) : [];
  let hits = [...new Map([...searchHits, ...sitemapHits].map(hit => [hit.url.toLowerCase(), hit])).values()];
  const wordSet = [...new Set(terms.toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2))];
  const directHits = (scope.directSources || []).map(source => ({
    title: source.name || scope.category + " source page", url: source.url,
    text: [source.description, source.coverage && "Coverage: " + source.coverage, source.access && "Access: " + source.access, source.notes, scope.isIslamicCalendar && domain === "qppstudio.net" && ("Ramadan expected start and end dates for " + scope.year)].filter(Boolean).join(". ") || terms,
    src: source.name || "Catalog source", catalogSource: true
  })).filter(h => /^https?:\/\//i.test(h.url || ""));
  const score = h => wordSet.reduce((n, word) => n + ((h.title + " " + h.text).toLowerCase().includes(word) ? 1 : 0), 0);
  hits = [...new Map([...hits, ...directHits].map(hit => [hit.url.toLowerCase(), hit])).values()];
  hits.sort((a, b) => score(b) - score(a));
  return hits.slice(0, 10);
};

globalThis.__bigBrainModules.reviewSearchEvidence = async function reviewSearchEvidence(v, result, directory = "") {
  try {
    const context = (0, globalThis.__bigBrainModules.webContext)(result).text;
    const response = await globalThis.__bigBrainModules.engine.chat.completions.create({
      messages: [
        { role: "system", content: globalThis.__bigBrainModules.RESEARCH_REVIEW_SYSTEM },
        { role: "user", content: "User request: " + v + (directory ? "\n\nRelevant source domains from the local search directory. Prefer a focused site:domain query for the next batch when current results do not answer the question:\n" + directory : "") + "\n\n" + context }
      ], temperature: 0, max_tokens: 100
    });
    const text = response.choices[0]?.message?.content || "";
    const action = /ACTION\s*:\s*(ANSWER|SEARCH)/i.exec(text)?.[1]?.toUpperCase();
    const query = /QUERY\s*:\s*([^\n]+)/i.exec(text)?.[1]?.trim() || "";
    return { action, query: (0, globalThis.__bigBrainModules.normalizeSearchQuery)(query, v) };
  } catch (_) { return { action: "SEARCH", query: "" }; }
};

globalThis.__bigBrainModules.confirmSearchEvidence = async function confirmSearchEvidence(v, scopedHits, broadHits) {
  const openedBroad = (broadHits || []).filter(h => h.read && h.text);
  const scopedDomains = new Set((scopedHits || []).map(h => { try { return new URL(h.url).hostname.toLowerCase().replace(/^www\./, ""); } catch (_) { return ""; } }).filter(Boolean));
  const independent = openedBroad.some(h => {
    try {
      const host = new URL(h.url).hostname.toLowerCase().replace(/^www\./, "");
      return host && ![...scopedDomains].some(domain => host === domain || host.endsWith("." + domain) || domain.endsWith("." + host));
    }
    catch (_) { return false; }
  });
  if (!openedBroad.length || !independent) return { confirmed: false, query: "" };
  try {
    const evidence = "Focused category pages:\n" + (0, globalThis.__bigBrainModules.webContext)({ q: v, hits: (scopedHits || []).slice(0, 5) }).text
      + "\n\nSeparate unrestricted web results:\n" + (0, globalThis.__bigBrainModules.webContext)({ q: v, hits: openedBroad.slice(0, 5) }).text;
    const response = await globalThis.__bigBrainModules.engine.chat.completions.create({ messages: [
      { role: "system", content: globalThis.__bigBrainModules.RESEARCH_CONFIRM_SYSTEM },
      { role: "user", content: "User's exact question: " + v + "\n\n" + evidence }
    ], temperature: 0, max_tokens: 80 });
    const text = response.choices[0]?.message?.content || "";
    return { confirmed: /CONFIRMED\s*:\s*YES/i.test(text), query: /QUERY\s*:\s*([^\n]+)/i.exec(text)?.[1]?.trim() || "" };
  } catch (_) { return { confirmed: false, query: "" }; }
};

globalThis.__bigBrainModules.diverseReadCandidates = function diverseReadCandidates(hits, limit) {
  const firstByDomain = [], rest = [], seen = new Set();
  for (const hit of hits || []) {
    let domain = ""; try { domain = new URL(hit.url).hostname.toLowerCase().replace(/^www\./, ""); } catch (_) {}
    if (domain && !seen.has(domain)) { seen.add(domain); firstByDomain.push(hit); }
    else rest.push(hit);
  }
  return [...firstByDomain, ...rest].slice(0, limit);
};

globalThis.__bigBrainModules.collectReviewedWebResults = async function collectReviewedWebResults(v, query, onActivity = () => {}) {
  const scopedSearch = /(?:^|\s)site:\S+/i.test(query || "");
  const site = scopedSearch ? "" : (0, globalThis.__bigBrainModules.extractWebsite)(v) || (0, globalThis.__bigBrainModules.extractWebsite)(query);
  let q = (0, globalThis.__bigBrainModules.normalizeSearchQuery)(query || (0, globalThis.__bigBrainModules.webQuery)(v) || v, v), active = [], failed = [], queries = [], allHits = [], seen = new Set(), adequate = false, page = 0, refined = false;
  const cacheable = !site && !(0, globalThis.__bigBrainModules.isContextDependentFollowup)(v) && !/\b(today|current|latest|live|now|right now|this week|this month|forecast|weather|price|stock|score|schedule|breaking)\b/i.test(v + " " + q);
  const cacheKey = q.toLowerCase().replace(/\s+/g, " ").trim();
  const cached = cacheable && globalThis.__bigBrainModules.WEB_RESULT_CACHE.get(cacheKey);
  if (cached && Date.now() - cached.at < 180000) { onActivity("Using recent search results", ""); return { ...cached.result, cached: true }; }
  const requestText = v + " " + q;
  const globalPlaceLookup = !site && globalThis.__bigBrainModules.GLOBAL_PLACE_QUERY.test(requestText);
  const quickListingLookup = !site && /\b(?:restaurant|cafe|café|takeaway|takeout|food delivery|uber eats|ubereats|doordash|deliveroo)\b/i.test(requestText);
  const quickEntityLookup = !site && /^\s*(?:(?:what|who|where)\s+is|tell\s+me\s+(?:about|what)|search\s+for|find\s+(?:information|details)\s+(?:about|on))\s+.{3,}/i.test(v || "");
  const schoolStaffLookup = !site && /\b(?:teacher|teachers|school staff|staff directory|school employee|principal|faculty|head teacher)\b/i.test(requestText)
    && /\b(?:school|high school|primary school|secondary school)\b/i.test(requestText);
  const fastCrossEngineLookup = globalPlaceLookup || quickListingLookup || quickEntityLookup || schoolStaffLookup;
  // The cross-engine provider runs Google, Bing and DuckDuckGo concurrently.
  // For direct entity/listing questions, skip extra catalog and confirmation
  // passes, then read only the strongest matching result pages in parallel.
  const fastSearch = window.__envizionPrefs?.fastSearch !== false;
  const directory = fastCrossEngineLookup || fastSearch
    ? { text: "Fast multi-source search; expand only if the retrieved evidence is insufficient.", scopes: [], initialScopes: [], fallbackScopes: [] }
    : await (0, globalThis.__bigBrainModules.searchCatalogFor)(globalThis.__bigBrainModules.SUBJECT_CORRECTION.test(v) ? q : v, q);
  // Search every domain in the selected relevant category together, then read
  // multiple result pages before using a separate unrestricted search to verify.
  const SCOPE_BATCH_SIZE = (directory.initialScopes || directory.scopes).length;
  const calendarContext = String(v || "") + " " + q;
  const calendarLookup = /\b(calendar|holiday|holidays|observance|celebration|festival|ramadan|eid|diwali|hijri|school term|school holiday|term dates|ATSO|ASTP|bank closure|bank holiday|settlement date|currency holiday|CHAPS|Fedwire)\b/i.test(calendarContext) || /\bwhen\b.{0,55}\b(start|end|happen|occur|held|celebrated)\b/i.test(calendarContext);
  const socialMetricLookup = /\b(subscriber(?:s| count)?|follower(?:s| count)?|following count|how many (?:followers|subscribers)|social media (?:followers|following|counts?)|audience size|socialblade|noxinfluencer|viewstats)\b/i.test(v || "");
  const MAX_BATCHES = site || calendarLookup || fastCrossEngineLookup ? 1 : 2;
  let unrestrictedSearched = false, confirmed = false, finalReviewApproved = false;
  for (let batch = 0; batch < MAX_BATCHES && !globalThis.__bigBrainModules.stopFlag && !adequate; batch++) {
    onActivity("Search pass " + (batch + 1) + " for: " + q);
    let current;
    if (page === 0 && !active.length) {
      const index = globalThis.__bigBrainModules.WEB_SOURCES.find(s => s.name === "GDELT DOC article search");
      const firstScopes = site ? [] : (directory.initialScopes || directory.scopes).slice(0, SCOPE_BATCH_SIZE);
      if (!firstScopes.length && !(index && !calendarLookup && index.when(calendarContext))) {
        current = await (0, globalThis.__bigBrainModules.collectWebResults)(v, q, onActivity, 0);
      } else {
      const [general, ...scoped] = await Promise.all([
        index && !calendarLookup && index.when(calendarContext) ? index.run(q, 0).catch(() => []) : [],
        ...firstScopes.map(async scope => { onActivity(scope.label); return (0, globalThis.__bigBrainModules.searchInsideCatalogDomain)(scope); })
      ]);
      const usedGdelt = !!(index && !calendarLookup && (index.when(calendarContext) || firstScopes.some(s => s.kind === "news" || s.domains.includes("gdeltproject.org"))));
      current = { q, hits: [...scoped.flat(), ...(general || [])], active: [...(firstScopes.length ? [{ name: "Catalog domain search" }] : []), ...(usedGdelt ? [index] : [])], failed: [] };
      }
    }
    else {
      current = await (0, globalThis.__bigBrainModules.collectWebResults)(v, q, onActivity, page);
      unrestrictedSearched = true;
    }
    page++;
    active = [...new Map([...active, ...current.active].map(s => [s.name, s])).values()];
    failed = [...new Set([...failed, ...current.failed])];
    queries.push(current.q);
    if (!site && batch === 0) queries.push(...directory.scopes.slice(0, SCOPE_BATCH_SIZE).map(s => s.query));
    let found = current.hits.filter(h => !seen.has((0, globalThis.__bigBrainModules.webHitKey)(h)));
    found.forEach(h => seen.add((0, globalThis.__bigBrainModules.webHitKey)(h)));
    found = (0, globalThis.__bigBrainModules.relevantWebHits)(found, current.q, site);
    const readLimit = site ? 5 : quickEntityLookup ? 6 : fastCrossEngineLookup ? 2 : calendarLookup ? 6 : socialMetricLookup ? 16 : 10;
    const pageRead = await (0, globalThis.__bigBrainModules.readWebResultPages)((0, globalThis.__bigBrainModules.diverseReadCandidates)(found, readLimit), onActivity, readLimit, 6000);
    if (pageRead.failed) failed.push(pageRead.failed + " result page(s) could not be read");
    // Recheck against the full page after opening it. A SERP parser can attach
    // navigation or cookie links to a result; do not treat those as evidence.
    allHits.push(...(0, globalThis.__bigBrainModules.relevantWebHits)(pageRead.read, current.q, site));
    // Retain useful index excerpts when a page blocks the reader; never let a
    // failed page prevent trying the other results or a later batch.
    allHits.push(...found.filter(h => !pageRead.read.some(r => r.url === h.url) && !(calendarLookup && h.catalogSource)).slice(0, Math.max(0, (calendarLookup ? 4 : 10) - pageRead.read.length)));
    allHits = [...new Map(allHits.map(h => [(0, globalThis.__bigBrainModules.webHitKey)(h), h])).values()];
    if (site && !globalThis.__bigBrainModules.stopFlag) {
      const websiteHits = allHits.filter(h => h.src === "Website page");
      const review = websiteHits.length ? await (0, globalThis.__bigBrainModules.reviewSearchEvidence)(v, { q, hits: websiteHits.slice(0, 8) }, "Exact website URL and its indexed pages") : { action: "SEARCH" };
      // If the requested URL itself was opened and produced readable content,
      // keep that evidence even when the small reviewer asks for another pass.
      finalReviewApproved = websiteHits.some(hit => hit.read && String(hit.text || "").trim().length > 80)
        || (review.action === "ANSWER" && websiteHits.length > 0);
      if (review.action !== "ANSWER") {
        let host = ""; try { host = new URL(site).hostname; } catch (_) { try { host = new URL("https://" + site).hostname; } catch (_) {} }
        if (host) {
          onActivity("Checking " + host + " sitemap.xml to find relevant pages");
          const sitemapHits = await (0, globalThis.__bigBrainModules.searchDomainSitemap)(host, q).catch(() => []);
          const sitemapRead = await (0, globalThis.__bigBrainModules.readWebResultPages)(sitemapHits, onActivity, 8, 6000);
          const opened = sitemapRead.read.map(h => ({ ...h, src: "Website page" }));
          allHits.push(...opened);
          allHits = [...new Map(allHits.map(h => [(0, globalThis.__bigBrainModules.webHitKey)(h), h])).values()];
        }
      }
      adequate = true; break;
    }
    if (calendarLookup || globalThis.__bigBrainModules.stopFlag) { finalReviewApproved = calendarLookup && allHits.length > 0; adequate = true; break; }
    if (allHits.length) {
      // Search snippets and titles may guide a retry, but only opened page text
      // is passed to the reviewer for approval.
      const openedEvidence = allHits.filter(h => h.read && String(h.text || "").trim().length >= 80);
      const review = openedEvidence.length
        ? await (0, globalThis.__bigBrainModules.reviewSearchEvidence)(v, { q, hits: openedEvidence.slice(-10) }, directory.text)
        : { action: "SEARCH", query: "" };
      finalReviewApproved = review.action === "ANSWER";
      adequate = review.action === "ANSWER";
      if (!adequate && batch === 0 && directory.fallbackScopes?.length && !globalThis.__bigBrainModules.stopFlag) {
        const sitemapScopes = directory.fallbackScopes.slice(0, 2);
        onActivity("Checking relevant source sitemaps because the first pages did not answer");
        const sitemapResults = await Promise.all(sitemapScopes.map(scope => (0, globalThis.__bigBrainModules.searchDomainSitemap)(scope.domains[0], q).catch(() => [])));
        const sitemapFound = sitemapResults.flat().filter(h => !seen.has((0, globalThis.__bigBrainModules.webHitKey)(h)));
        sitemapFound.forEach(h => seen.add((0, globalThis.__bigBrainModules.webHitKey)(h)));
        const sitemapRead = await (0, globalThis.__bigBrainModules.readWebResultPages)(sitemapFound, onActivity, 8, 6000);
        allHits.push(...sitemapRead.read);
        allHits = [...new Map(allHits.map(h => [(0, globalThis.__bigBrainModules.webHitKey)(h), h])).values()];
        if (sitemapRead.read.length) {
          const sitemapReview = await (0, globalThis.__bigBrainModules.reviewSearchEvidence)(v, { q, hits: sitemapRead.read.slice(0, 8) }, directory.text);
          adequate = sitemapReview.action === "ANSWER";
          finalReviewApproved = adequate;
          if (!adequate && sitemapReview.query) q = sitemapReview.query;
        }
      }
      let confirmationRefinement = false;
      if (adequate && !unrestrictedSearched && directory.scopes.length) {
        onActivity("Running an unrestricted web search to confirm the answer");
        const broad = await (0, globalThis.__bigBrainModules.collectWebResults)(v, q, onActivity, page++);
        unrestrictedSearched = true;
        active = [...new Map([...active, ...broad.active].map(s => [s.name, s])).values()];
        failed = [...new Set([...failed, ...broad.failed])];
        queries.push(broad.q);
        const broadFound = (0, globalThis.__bigBrainModules.relevantWebHits)(broad.hits, broad.q).filter(h => !seen.has((0, globalThis.__bigBrainModules.webHitKey)(h)));
        broadFound.forEach(h => seen.add((0, globalThis.__bigBrainModules.webHitKey)(h)));
        const broadRead = await (0, globalThis.__bigBrainModules.readWebResultPages)(broadFound, onActivity, 6, 6000);
        if (broadRead.failed) failed.push(broadRead.failed + " confirmation page(s) could not be read");
        const confirmedHits = (0, globalThis.__bigBrainModules.relevantWebHits)(broadRead.read, broad.q);
        allHits.push(...confirmedHits);
        allHits = [...new Map(allHits.map(h => [(0, globalThis.__bigBrainModules.webHitKey)(h), h])).values()];
        const confirmation = await (0, globalThis.__bigBrainModules.confirmSearchEvidence)(v, allHits.filter(h => !confirmedHits.includes(h)), confirmedHits);
        confirmed = confirmation.confirmed;
        adequate = confirmed;
        if (!confirmed && confirmation.query && !refined) {
          q = (0, globalThis.__bigBrainModules.normalizeSearchQuery)(confirmation.query, v);
          refined = true; page = 0; allHits = []; seen.clear(); queries = []; adequate = false; finalReviewApproved = false; confirmationRefinement = true;
        }
      } else if (adequate && unrestrictedSearched && directory.scopes.length) {
        const nonCatalog = allHits.filter(h => !directory.scopes.some(s => s.domains.some(d => { try { const host = new URL(h.url).hostname.toLowerCase(); return host === d || host.endsWith("." + d); } catch (_) { return false; } })));
        confirmed = (await (0, globalThis.__bigBrainModules.confirmSearchEvidence)(v, allHits.filter(h => !nonCatalog.includes(h)), nonCatalog)).confirmed;
        adequate = confirmed;
      }
      if (adequate) break;
      // A failed review call must not declare an empty/weak search complete.
      if (!adequate && !confirmationRefinement && review.action !== "SEARCH" && !review.query) q = (0, globalThis.__bigBrainModules.normalizeSearchQuery)((0, globalThis.__bigBrainModules.webQuery)(v) || v, v);
      if (confirmationRefinement) continue;
      if (!adequate && !refined && review.query && review.query.toLowerCase() !== q.toLowerCase()) {
        q = review.query; finalReviewApproved = false;
        refined = true; page = 0; allHits = []; seen.clear(); queries = [];
      } else if (!adequate && batch === 0 && !unrestrictedSearched) {
        // The selected category did not settle the claim; the next pass is an
        // unrestricted web search, not another copy of the same domain batch.
        continue;
      } else if (!adequate) {
        adequate = true;
        break;
      }
    } else {
      if (batch === 0 && !refined && !globalThis.__bigBrainModules.stopFlag) {
        const alternate = await (0, globalThis.__bigBrainModules.rewriteSearchQuery)(v, q, "The first query found no relevant readable pages. Try standard synonyms or another common phrase for the same subject. Keep the user's requested constraints and do not change the topic.");
        if (alternate && alternate.toLowerCase() !== q.toLowerCase()) {
          q = alternate; refined = true;
          onActivity("Trying a clearer search phrase: " + q);
          continue;
        }
      }
      if (batch === 0 && !unrestrictedSearched && directory.scopes.length) continue;
      adequate = true; break;
    }
  }
  const hits = (0, globalThis.__bigBrainModules.relevantWebHits)(allHits, q, site);
  const result = { q, active, failed, confirmed, verificationRequired: !site && !calendarLookup && directory.scopes.length > 0, socialMetricLookup, hits: finalReviewApproved ? hits : [], queries: [...new Set(queries)] };
  if (cacheable && result.hits.length) { globalThis.__bigBrainModules.WEB_RESULT_CACHE.set(cacheKey, { at: Date.now(), result }); if (globalThis.__bigBrainModules.WEB_RESULT_CACHE.size > 40) globalThis.__bigBrainModules.WEB_RESULT_CACHE.delete(globalThis.__bigBrainModules.WEB_RESULT_CACHE.keys().next().value); }
  return result;
};

globalThis.__bigBrainModules.searchReply = async function searchReply(v, box, qo, priorAnswer = "", allowRecheck = true, includeFiles = false) {
  const t = box.querySelector(".t");
  const localFileContext = includeFiles ? (0, globalThis.__bigBrainModules.attachBlock)((0, globalThis.__bigBrainModules.queryTokens)(v), 12000, false) : "";
  const localFileNames = includeFiles ? (0, globalThis.__bigBrainModules.contextTempFiles)().map(f => f.name) : [];
  (0, globalThis.__bigBrainModules.status)("searching…"); (0, globalThis.__bigBrainModules.spin)(t, "searching");
  (0, globalThis.__bigBrainModules.progressAction)(box, "Understanding what you want to find");
  const searchQuery = await (0, globalThis.__bigBrainModules.rewriteSearchQuery)(v, qo || (0, globalThis.__bigBrainModules.webQuery)(v) || v);
  (0, globalThis.__bigBrainModules.progressAction)(box, "Searching the web for: " + searchQuery);
const imageWorthy = /\b(?:show|find|search for|get me|display)\b.{0,35}\b(?:picture|image|photo|map|visuals?)\b|\b(?:picture|image|photo|map)\b.{0,25}\b(?:of|for)\b/i.test(v);
  let [result, images] = await Promise.all([(0, globalThis.__bigBrainModules.collectReviewedWebResults)(v, searchQuery, (label, url, detail) => { (0, globalThis.__bigBrainModules.progressAction)(box, label, url, detail); (0, globalThis.__bigBrainModules.spin)(t, (0, globalThis.__bigBrainModules.progressSpinLabel)(label)); }), imageWorthy ? (0, globalThis.__bigBrainModules.collectWikimediaImages)(searchQuery || v).catch(() => []) : Promise.resolve([])]);
  if (globalThis.__bigBrainModules.stopFlag) { (0, globalThis.__bigBrainModules.plain)(t, ""); return; }
  (0, globalThis.__bigBrainModules.spin)(t, "Reading search results…");
  (0, globalThis.__bigBrainModules.progressAction)(box, "Analyzing the retrieved results for relevance to the question");
  const { q, active, failed, hits, queries = [result.q] } = result;
  const rb = box.querySelector(".refs"); rb.style.display = "block";
  rb.textContent = "🔎 Searched " + active.map(s => s.name).join(", ") + " for: " + queries.join(" · ") + (result.verificationRequired ? (result.confirmed ? " · independently confirmed" : " · not independently confirmed") : "") + (failed.length ? "  (unavailable: " + failed.join(", ") + ")" : "");
  const relevant = hits;
  if (!relevant.length) {
    box.querySelector(".refs").textContent = "No readable results came back for: " + (queries.filter(Boolean).join(" · ") || searchQuery) + (failed.length ? " (some search sources were unavailable: " + failed.join(", ") + ")" : "");
    let message, fallbackContinuation = null;
    if (localFileContext && !(0, globalThis.__bigBrainModules.extractWebsite)(v)) {
      const fallback = await (0, globalThis.__bigBrainModules.stream)("Uploaded-file evidence:\n" + localFileContext + "\n\nThe web search returned no usable readable pages. Answer the user's question using the uploaded-file evidence only. Clearly separate file-supported facts from anything that cannot be confirmed online, and cite the file by its exact filename. Do not claim the file proves a web fact.\n\nQuestion: " + v, () => { (0, globalThis.__bigBrainModules.spin)(t, "Reading the uploaded files…"); }, { system: "Answer naturally from the provided uploaded source excerpts. Cite statements from files with their exact filename in parentheses. Do not fabricate missing details. Briefly state that no usable web pages were retrieved for external confirmation.\n\n" + globalThis.__bigBrainModules.FILE_WEB_RESEARCH_RULES, noImg: true, temperature: 0.2, history: (0, globalThis.__bigBrainModules.historyFor)(v, 8), manualContinue: true });
      fallbackContinuation = fallback.continuation;
      message = String(fallback.out || "").trim() || "I couldn't answer from the uploaded files, and the web search returned no usable readable pages.";
    } else if ((0, globalThis.__bigBrainModules.extractWebsite)(v)) {
      message = "I couldn't open that website, so I can't describe its contents.";
    } else {
      const fallback = await (0, globalThis.__bigBrainModules.stream)("The live search returned no usable readable pages. Answer the user's actual question directly from general knowledge when you can do so reliably. Do not claim the answer came from search, do not invent facts, and do not mention training data, a cutoff, or inability to browse. If you genuinely do not know, say briefly what specific detail you are unsure about.\n\nUser's question: " + v,
        () => { (0, globalThis.__bigBrainModules.spin)(t, "Writing the answer…"); (0, globalThis.__bigBrainModules.scrollDown)(); },
        { system: "Respond like a helpful, direct ChatGPT assistant. Answer in a natural voice without narrating tools, search attempts, or sources you did not receive. Use reliable general knowledge if you know the answer; be specific and useful. Never use training-data or knowledge-cutoff boilerplate. Do not make up facts. If you are uncertain, state the specific uncertainty briefly.", noImg: true, temperature: 0.2, history: (0, globalThis.__bigBrainModules.historyFor)(v, 8), manualContinue: true });
      fallbackContinuation = fallback.continuation;
      message = String(fallback.out || "").trim() || "I’m not sure about that detail.";
    }
    (0, globalThis.__bigBrainModules.writeAnswer)(t, message);
    globalThis.__bigBrainModules.history.push({ role: "user", content: v }, { role: "assistant", content: message });
    if (fallbackContinuation) (0, globalThis.__bigBrainModules.showContinuationChoices)(box, fallbackContinuation);
    return;
  }
  result.hits = relevant;                                                    // only relevant results reach the model and the source list
  const { top, text: ctx } = (0, globalThis.__bigBrainModules.webContext)(result);
  (0, globalThis.__bigBrainModules.status)("reading the results…");
  (0, globalThis.__bigBrainModules.progressAction)(box, "Reading the source summaries and preparing the answer");
  (0, globalThis.__bigBrainModules.spin)(t, "Writing the answer…");
  const imageContext = images.length ? "\n\nOptional relevant image results (use a marker only where useful):\n" + images.map((image, i) => "[[IMAGE:" + (i + 1) + "]] " + image.title + " · " + image.url + (image.credit ? " · " + image.credit : "") + (image.license ? " · " + image.license : "")).join("\n") : "";
  const verificationContext = result.verificationRequired ? (result.confirmed
    ? "\n\nIndependent verification: A separate unrestricted search found an opened page from a different domain that confirms the same answer. State the supported answer directly and cite the confirming source."
    : "\n\nIndependent verification: The unrestricted follow-up did not confirm the claim from an independent readable source. Do not present it as verified. Give only details directly supported by the opened pages and clearly say that independent confirmation was unavailable.") : "";
  const socialMetricsContext = result.socialMetricLookup ? "\n\nSocial count lookup. Accessed at " + new Intl.DateTimeFormat("en-AU", { dateStyle: "medium", timeStyle: "short" }).format(new Date()) + " (local time). List only accounts that the opened evidence matches to the requested person; give each platform, displayed followers/subscribers count, profile link, and this access date/time. Preserve displayed rounding. Say unavailable for hidden or unreadable counts, and do not imply that absent search results mean the person has no account." : "";
  const exactUrlContext = /\b(?:exact|official|main)\b.{0,35}\b(?:url|website|site|homepage|home page)\b|\b(?:url|website|homepage)\b.{0,25}\b(?:for|of)\b/i.test(v || "")
    ? "\n\nExact-URL request: use only URLs from pages that were actually opened and read. Never make up a page path. If the main homepage was not among the verified pages, say so instead of guessing. Verified opened page URLs: " + top.filter(h => h.read).map(h => h.url).join(" | ")
    : "";
  const fileEvidence = localFileContext ? "\n\nUPLOADED FILE EVIDENCE (cite these by exact filename, and keep file claims distinct from web claims):\n" + localFileContext + "\nUploaded filenames: " + localFileNames.join("; ") : "";
  const answer = await (0, globalThis.__bigBrainModules.stream)("Search results:\n" + ctx + imageContext + verificationContext + socialMetricsContext + exactUrlContext + fileEvidence + "\n\nFOCUSED SUBJECT/DETAIL: " + q + (priorAnswer ? "\nPrevious answer to check (unverified; use only to understand what is being corrected): " + priorAnswer.slice(0, 1200) : "") + "\nLatest user message: " + v, text => { (0, globalThis.__bigBrainModules.spin)(t, "Writing the answer…"); (0, globalThis.__bigBrainModules.scrollDown)(); },
    { system: globalThis.__bigBrainModules.WEB_SYSTEM + "\n\n" + globalThis.__bigBrainModules.WEB_QUERY_ANSWER_RULES + (localFileContext ? "\n\n" + globalThis.__bigBrainModules.FILE_WEB_RESEARCH_RULES : ""), noImg: true, temperature: 0.2, history: (0, globalThis.__bigBrainModules.historyFor)(v, 8), manualContinue: true });
  const finalAnswer = (0, globalThis.__bigBrainModules.guardExactUrlAnswer)(answer.out, top, v);
  if (finalAnswer.trim()) { (0, globalThis.__bigBrainModules.searchedAnswerContent)(t, finalAnswer, images); (0, globalThis.__bigBrainModules.animateWrittenText)(t); } else (0, globalThis.__bigBrainModules.writeAnswer)(t, "No response.");
  const s = document.createElement("div"); s.className = "srcs"; s.append("Sources: ");
  top.forEach((h, i) => {
    if (!/^https?:\/\//.test(h.url || "")) return;
    const a = document.createElement("a"); a.href = h.url; a.target = "_blank"; a.rel = "noopener"; a.textContent = "[" + (i + 1) + "] " + h.src + ": " + h.title.slice(0, 40); s.append(a);
  });
  box.insertBefore(s, box.querySelector(".card"));
  globalThis.__bigBrainModules.history.push({ role: "user", content: v }, { role: "assistant", content: t.textContent });
  if (answer.continuation) (0, globalThis.__bigBrainModules.showContinuationChoices)(box, answer.continuation);
};
