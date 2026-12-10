/* Core chat, response rendering, canvases, and code verification: function declarations. Loaded before feature initialisation. */
globalThis.__bigBrainModules.animateWrittenText = function animateWrittenText(root) {
  if (!root || matchMedia("(prefers-reduced-motion: reduce)").matches || (root.textContent || "").length > 1400) return;   // long answers skip the per-word fade (it made them lag)
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode(node) {
    if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
    return node.parentElement?.closest("pre,code,script,style,.writing-word") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
  }});
  const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
  let order = 0;
  for (const node of nodes) {
    const fragment = document.createDocumentFragment();
    for (const part of node.nodeValue.split(/(\s+)/)) {
      if (!part) continue;
      if (/^\s+$/.test(part)) fragment.append(document.createTextNode(part));
      else {
        const word = document.createElement("span"); word.className = "writing-word"; word.textContent = part;
        word.style.setProperty("--word-delay", Math.min(order++ * 6, 420) + "ms"); fragment.append(word);
      }
    }
    node.replaceWith(fragment);
  }
};

globalThis.__bigBrainModules.writeAnswer = function writeAnswer(t, value) { (0, globalThis.__bigBrainModules.plain)(t, value); (0, globalThis.__bigBrainModules.animateWrittenText)(t); };

globalThis.__bigBrainModules.addUser = function addUser(t, attachments = []) { const d = document.createElement("div"); d.className = "u"; const text=document.createElement("div");text.textContent=t;d.append(text); for(const f of attachments){if(f.kind!="audio"||!f.blob)continue;const card=(0, globalThis.__bigBrainModules.buildAudioCard)(f);d.append(card);} (0, globalThis.__bigBrainModules.$)("log").append(d); (0, globalThis.__bigBrainModules.scrollDown)(); return d; };

globalThis.__bigBrainModules.addAssistant = function addAssistant(text) {
  const d = document.createElement("div"); d.className = "a";
  d.innerHTML = '<div class="refs"></div><details class="progress th" hidden><summary><span class="th-pulse"></span><span class="th-label">Working<span class="dots"></span></span><span class="th-peek"></span><span class="th-more" title="Show progress steps" aria-label="Show progress steps"><i></i><i></i><i></i></span></summary><div class="th-body"><div class="th-sec"><h5>Progress</h5><ol></ol></div></div></details><div class="t"></div><div class="card"><div class="ic">' + globalThis.__bigBrainModules.ICO.globe + '</div><div class="tx"><b></b><small></small></div></div><div class="acts"><button class="c" title="Copy reply">' + globalThis.__bigBrainModules.ICO.copy + "</button></div>";
  if (text) d.querySelector(".t").textContent = text; else d.querySelector(".t").innerHTML = (0, globalThis.__bigBrainModules.SPIN)("");
  (0, globalThis.__bigBrainModules.$)("log").append(d); (0, globalThis.__bigBrainModules.scrollDown)(); return d;
};

globalThis.__bigBrainModules.privateText = function privateText(s) {
  return String(s || "")
    .replace(/<(think|analysis|reasoning)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi, "")
    .replace(/<\|(?:analysis|think|reasoning)\|>[\s\S]*?(?=<\|(?:final|assistant)\|>|$)/gi, "")
    .replace(/<\|[^|]{1,80}\|>/g, "");
};

globalThis.__bigBrainModules.escapeHtml = function escapeHtml(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); };

globalThis.__bigBrainModules.renderTex = function renderTex(source, display) {
  let x = (0, globalThis.__bigBrainModules.escapeHtml)(source).trim();
  x = x.replace(/\\(?:begin|end)\{(?:aligned|align\*?|array|gathered|cases)\}/g, "")
    .replace(/\\text\{([^{}]*)\}|\\mathrm\{([^{}]*)\}|\\mathbf\{([^{}]*)\}/g, (_, a, b, c) => a || b || c || "")
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '<span class="fraction"><span>$1</span><span>$2</span></span>')
    .replace(/\^\{([^{}]+)\}/g, "<sup>$1</sup>").replace(/_\{([^{}]+)\}/g, "<sub>$1</sub>")
    .replace(/\^([A-Za-z0-9+\-])/g, "<sup>$1</sup>").replace(/_([A-Za-z0-9])/g, "<sub>$1</sub>")
    .replace(/\\sqrt\{([^{}]+)\}/g, "√<span>($1)</span>")
    .replace(/\\times\b/g, "×").replace(/\\cdot\b/g, "·").replace(/\\div\b/g, "÷")
    .replace(/\\leq?\b/g, "≤").replace(/\\geq?\b/g, "≥").replace(/\\neq\b/g, "≠")
    .replace(/\\pm\b/g, "±").replace(/\\approx\b/g, "≈").replace(/\\pi\b/g, "π")
    .replace(/\\infty\b/g, "∞").replace(/\\(left|right|displaystyle)\b/g, "")
    .replace(/\\begin\{[^{}]+\}(?:\{[^{}]*\})?|\\end\{[^{}]+\}/g, "")
    .replace(/\\,/g, " ").replace(/\\;/g, " ").replace(/\\quad\b/g, "　")
    .replace(/\\\\/g, "<br>");
  return '<span class="math' + (display ? ' math-display' : '') + '" role="math">' + x + "</span>";
};

globalThis.__bigBrainModules.renderRichText = function renderRichText(value) {
  let source = (0, globalThis.__bigBrainModules.privateText)(value), saved = [];
  const hold = html => "\u0000" + (saved.push(html) - 1) + "\u0000";
  source = source.replace(/```([\w+#-]*)\s*\n?([\s\S]*?)```/g, (_, lang, code) => hold('<pre><code' + (lang ? ' data-lang="' + (0, globalThis.__bigBrainModules.escapeHtml)(lang) + '"' : '') + '>' + (0, globalThis.__bigBrainModules.escapeHtml)(code) + '</code></pre>'));
  source = source.replace(/\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$([^$\n]+)\$/g, (m, a, b, c, d) => hold((0, globalThis.__bigBrainModules.renderTex)(a || b || c || d, !!(a || b))));
  source = (0, globalThis.__bigBrainModules.escapeHtml)(source)
    .replace(/`([^`\n]+)`/g, "<code>$1</code>")
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label, url) => '<a href="' + url + '" target="_blank" rel="noopener">' + label + "</a>")
    .replace(/\*\*([^*\n]+)\*\*|__([^_\n]+)__/g, (_, a, b) => "<strong>" + (a || b) + "</strong>")
    .replace(/~~([^~\n]+)~~/g, "<del>$1</del>").replace(/==([^=\n]+)==/g, "<mark>$1</mark>")
    .replace(/\*([^*\n]+)\*|_([^_\n]+)_/g, (_, a, b) => "<em>" + (a || b) + "</em>")
    .replace(/\^\{([^{}\n]+)\}|\^([A-Za-z0-9+\-]+)/g, (_, a, b) => "<sup>" + (a || b) + "</sup>")
    .replace(/_\{([^{}\n]+)\}|_(\d+)/g, (_, a, b) => "<sub>" + (a || b) + "</sub>")
    .replace(/\^([A-Za-z0-9]+)\^/g, "<sup>$1</sup>");
  const lines = source.split("\n"), blocks = [];
  for (let i = 0; i < lines.length;) {
    if (!lines[i].trim()) { i++; continue; }
    let m = /^(#{1,4})\s+(.+)$/.exec(lines[i]);
    if (m) { const level = Math.min(4, m[1].length); blocks.push("<h" + level + ">" + m[2] + "</h" + level + ">"); i++; continue; }
    if (/^\s*[-*+]\s+/.test(lines[i])) {
      const items = []; while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) items.push("<li>" + lines[i++].replace(/^\s*[-*+]\s+/, "") + "</li>");
      blocks.push("<ul>" + items.join("") + "</ul>"); continue;
    }
    if (/^\s*\d+[.)]\s+/.test(lines[i])) {
      const items = []; while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) items.push("<li>" + lines[i++].replace(/^\s*\d+[.)]\s+/, "") + "</li>");
      blocks.push("<ol>" + items.join("") + "</ol>"); continue;
    }
    const para = []; while (i < lines.length && lines[i].trim() && !/^(#{1,4})\s+/.test(lines[i]) && !/^\s*[-*+]\s+/.test(lines[i]) && !/^\s*\d+[.)]\s+/.test(lines[i])) para.push(lines[i++]);
    blocks.push("<p>" + para.join("<br>") + "</p>");
  }
  return blocks.join("").replace(/\u0000(\d+)\u0000/g, (_, n) => saved[+n] || "");
};

globalThis.__bigBrainModules.thStart = function thStart(box) { const d = box?.querySelector(".progress"); if (!d) return; d.hidden = false; d.dataset.t0 = String(Date.now()); (0, globalThis.__bigBrainModules.thSet)(box, "think", "Reading your request"); };

globalThis.__bigBrainModules.thSet = function thSet(box, kind, peek) {
  const d = box?.querySelector(".progress"); if (!d) return;
  d.hidden = false; if (!d.dataset.t0) d.dataset.t0 = String(Date.now());
  const lab = d.querySelector(".th-label");
  if (lab && d.dataset.kind !== kind) { lab.innerHTML = (globalThis.__bigBrainModules.TH_LABEL[kind] || "Working") + '<span class="dots"></span>'; d.dataset.kind = kind; d.classList.remove("done"); }
  if (peek != null) { const pk = d.querySelector(".th-peek"); if (pk) pk.textContent = String(peek).replace(/\s+/g, " ").trim().slice(-120); }
};

globalThis.__bigBrainModules.progressAction = function progressAction(box, label, url = "", detail = "") {
  const details = box?.querySelector(".progress"), list = details?.querySelector("ol");
  if (!details || !list) return null;
  const kind = (0, globalThis.__bigBrainModules.thKind)(String(label || ""));
  // Keep web activity readable: many providers and opened pages may run in
  // parallel, but the user only needs one concise indication that lookup is underway.
  if (kind === "search") {
    const prior = [...list.children].reverse().find(item => item.dataset.kind === "search");
    const item = prior || document.createElement("li");
    if (!prior) { item.className = "active"; item.dataset.kind = "search"; list.append(item); }
    item.textContent = "Searching relevant sources…"; item.classList.add("active");
    for (const sibling of list.children) if (sibling !== item && sibling.classList.contains("active")) sibling.classList.add("done");
    details.hidden = false; (0, globalThis.__bigBrainModules.thSet)(box, "search", "Searching relevant sources"); (0, globalThis.__bigBrainModules.scrollDown)(); return item;
  }
  const firstStep = list.children.length === 0;
  if (list.lastElementChild) list.lastElementChild.classList.add("done");
  const item = document.createElement("li"); item.className = "active";
  if (/^https?:\/\//i.test(url)) {
    item.append(document.createTextNode(label + " "));
    const link = document.createElement("a"); link.href = url; link.target = "_blank"; link.rel = "noopener"; link.textContent = url; item.append(link);
    if (detail) item.append(document.createTextNode("\n" + detail));
  } else item.textContent = detail ? label + "\n" + detail : label;
  item.dataset.activity = String(label || "Working");
  list.append(item); details.hidden = false;
  (0, globalThis.__bigBrainModules.thSet)(box, kind, detail || label);
  (0, globalThis.__bigBrainModules.scrollDown)(); return item;
};

globalThis.__bigBrainModules.progressUpdate = function progressUpdate(box, label, detail = "") {
  const details = box?.querySelector(".progress"), list = details?.querySelector("ol"), last = list?.lastElementChild;
  if (!details || !list) return null;
  if (!last || !last.classList.contains("active") || last.dataset.activity !== label) return (0, globalThis.__bigBrainModules.progressAction)(box, label);
  last.textContent = detail ? label + "\n" + detail : label;
  details.hidden = false;
  (0, globalThis.__bigBrainModules.thSet)(box, (0, globalThis.__bigBrainModules.thKind)(String(label || "")), detail || label);
  return last;
};

globalThis.__bigBrainModules.progressSpinLabel = function progressSpinLabel(label) {
  if (/searching|looking up/i.test(label)) return "Searching for relevant information…";
  if (/reading/i.test(label)) return "Reading the relevant material…";
  if (/verif|check|confirm/i.test(label)) return "Verifying the result…";
  if (/trac|follow|map/i.test(label)) return "Tracing the relevant details…";
  if (/analyz|reviewing/i.test(label)) return "Analyzing the result…";
  if (/writing|planning|editing|compos/i.test(label)) return "Preparing the requested response…";
  return String(label || "Working").slice(0, 72) + "…";
};

globalThis.__bigBrainModules.pyActionLabel = function pyActionLabel(code) {
  if (/\b(?:from|import)\s+(?:docx|pypdf|reportlab|pdfplumber)\b/.test(code)) return "Preparing Word and PDF tools in Python";
  const reads = /\b(view|outline|find|office_read)\s*\(/i.test(code) || /\bopen\s*\(|read_text\s*\(|read_bytes\s*\(|zipfile\./i.test(code);
  const edits = /\b(edit_lines|insert_lines|delete_lines|replace_text|edit_section|office_edit)\s*\(/i.test(code);
  const data = /\b(pandas|numpy|scipy|statistics|sympy|DataFrame|read_csv|read_excel|groupby|describe|regress|corr)\b/i.test(code);
  if (reads && edits) return "Reading files and preparing edits in Pyodide";
  if (edits) return "Editing the requested file in Pyodide";
  if (reads) return "Reading or searching files in Pyodide";
  if (data) return "Reading and analyzing data in Python";
  return "Calculating in Pyodide";
};

globalThis.__bigBrainModules.pyActivity = function pyActivity(task, code) {
  const s = String(code || ""), low = s.toLowerCase();
  const word = /\b(?:from\s+docx|import\s+docx|document\s*\()/.test(low);
  const pdf = /\b(?:from\s+pypdf|import\s+pypdf|pdfreader|pdfwriter|reportlab|pdfplumber)\b/.test(low);
  const draftMatch = /\b(?:story|content|body|text|paragraphs?)\s*=\s*(?:[rubf]*)?("""|''')([\s\S]*)/i.exec(s);
  const draft = draftMatch ? draftMatch[2].replace(/(?:"""|''')[\s\S]*$/, "").trim().slice(0, 2600) : "";
  if (word) {
    if (/\.save\s*\(/i.test(s)) return { label: "Saving the Word document", detail: draft ? "Story draft:\n" + draft : "" };
    if (/\b(?:word_count|count_words|split\s*\(\s*\)|len\s*\([^\n]*split)/i.test(s)) return { label: "Checking the requested word count", detail: draft ? "Story draft:\n" + draft : "" };
    if (/\.(?:bold|italic|underline|font|paragraph_format|alignment|style|left_indent|right_indent|space_after|line_spacing)|\.sections\b/i.test(s)) return { label: "Applying the requested Word formatting", detail: draft ? "Story draft:\n" + draft : "" };
    if (/\.add_(?:paragraph|heading|table|picture)|\.insert_paragraph/i.test(s) || draft) return { label: draft ? "Writing the requested content" : "Writing the requested content in the Word document", detail: draft ? "Draft so far:\n" + draft : "" };
    if (/\bDocument\s*\(/i.test(s)) return { label: "Starting the Word document", detail: "Preparing the document structure" };
    return { label: "Writing Python for the Word document", detail: "Preparing the requested document and formatting" };
  }
  if (pdf) {
    if (/\b(?:word_count|count_words|split\s*\(\s*\)|len\s*\([^\n]*split)/i.test(s)) return { label: "Checking the requested word count", detail: draft ? "Draft so far:\n" + draft : "" };
    if (/\.encrypt\s*\(|\.decrypt\s*\(/i.test(s)) return { label: "Applying the requested PDF password operation", detail: "" };
    if (/\.write\s*\(/i.test(s)) return { label: "Saving the PDF document", detail: draft ? "Content so far:\n" + draft : "" };
    if (/merge|append\s*\(|add_page|rotate\s*\(|watermark|overlay|acroform|update_page_form_field_values/i.test(s)) return { label: "Building or editing the requested PDF pages", detail: draft ? "Content so far:\n" + draft : "" };
    if (/reportlab|drawstring|drawcentredstring|paragraph\s*\(/i.test(s) || draft) return { label: draft ? "Writing the requested PDF content" : "Starting the PDF document", detail: draft ? "Draft so far:\n" + draft : "Preparing the page layout" };
    if (/PdfReader|pdfplumber|extract_text|extract_tables/i.test(s)) return { label: "Reading the PDF content", detail: "" };
    return { label: "Writing Python for the PDF task", detail: "Preparing the requested PDF operation" };
  }
  if (/\b(?:view|outline|find|office_read)\s*\(|\bopen\s*\(|read_text\s*\(|read_bytes\s*\(/i.test(s)) return { label: "Reading the selected file in Python", detail: "" };
  if (/\b(?:edit_lines|insert_lines|delete_lines|replace_text|edit_section|office_edit)\s*\(/i.test(s)) return { label: "Editing the selected file in Python", detail: "" };
  return { label: (0, globalThis.__bigBrainModules.pyActionLabel)(s), detail: "" };
};

globalThis.__bigBrainModules.canvasActivity = function canvasActivity(lang, code) {
  const s = String(code || ""), kind = String(lang || "").toLowerCase();
  if (["html", "htm"].includes(kind)) {
    if (/<\/html\s*>/i.test(s)) return "Finishing the complete HTML page";
    if (/<form\b/i.test(s)) return "Building the requested form";
    if (/<script\b/i.test(s)) return "Adding page interactions";
    if (/<style\b/i.test(s)) return "Styling the page layout";
    if (/<body\b/i.test(s)) return "Writing the page content";
    if (/<head\b/i.test(s)) return "Setting up the HTML document";
    return "Writing the HTML file";
  }
  if (kind === "svg") return /<\/svg\s*>/i.test(s) ? "Finishing the SVG artwork" : /<(?:path|circle|rect|line|polygon|ellipse)\b/i.test(s) ? "Drawing the requested SVG artwork" : "Setting up the SVG canvas";
  if (kind === "css") return /@media|@keyframes/i.test(s) ? "Adding responsive layout and animation styles" : "Writing the requested page styles";
  if (["js", "javascript"].includes(kind)) return /addEventListener|\.onclick\s*=|function\s|=>/i.test(s) ? "Building the requested interactions" : "Writing the JavaScript file";
  return "Writing the " + (kind || "requested") + " file";
};

globalThis.__bigBrainModules.addProgress = async function addProgress(box, request, phase) { return (0, globalThis.__bigBrainModules.progressAction)(box, phase); };

globalThis.__bigBrainModules.tlPanel = function tlPanel(box) {
  const d = box?.querySelector(".progress"), list = d?.querySelector("ol"); if (!d || !list) return null;
  if (!d.dataset.wired) {
    d.dataset.wired = "1"; d.classList.add("tlmode");
    d.querySelector("summary").addEventListener("click", () => { d.dataset.manual = "1"; });
    const h5 = d.querySelector(".th-sec h5"); if (h5) h5.remove();
  }
  d.hidden = false; if (!d.dataset.t0) d.dataset.t0 = String(Date.now());
  if (!d.dataset.manual) d.open = true;
  return { d, list };
};

globalThis.__bigBrainModules.tlRow = function tlRow(box, kind, title, bodyHtml) {
  const p = (0, globalThis.__bigBrainModules.tlPanel)(box); if (!p) return null;
  const li = document.createElement("li"); li.className = "tl active"; li.dataset.kind = kind; li.dataset.t0 = String(Date.now());
  const det = document.createElement("details"); det.open = true;
  const sum = document.createElement("summary"); sum.innerHTML = '<span class="tl-title"></span>' + globalThis.__bigBrainModules.TL_CHEV;
  sum.querySelector(".tl-title").textContent = title;
  const body = document.createElement("div"); body.className = "tl-body"; if (bodyHtml) body.innerHTML = bodyHtml;
  det.append(sum, body); li.append(det);
  const prev = p.list.lastElementChild; if (prev) { prev.classList.remove("active"); prev.classList.add("done"); }
  for (const x of p.list.children) { const dd = x.querySelector(":scope > details"); if (dd && !x.classList.contains("err")) dd.open = false; }
  p.list.append(li); (0, globalThis.__bigBrainModules.scrollDown)();
  return { li, det, title: sum.querySelector(".tl-title"), body };
};

globalThis.__bigBrainModules.extractThought = function extractThought(s) {
  const out = []; String(s || "").replace(/<(think|analysis|reasoning)\b[^>]*>([\s\S]*?)(?:<\/\1\s*>|$)/gi, (_, __, b) => { if (b.trim()) out.push(b.trim()); return ""; });
  return out.join("\n\n").trim();
};

globalThis.__bigBrainModules.tlThinkStart = function tlThinkStart(box) {
  const row = (0, globalThis.__bigBrainModules.tlRow)(box, "think", "Thinking…", '<div class="tl-meta">Thinking…</div><div class="tl-text"></div>');
  if (row) { row.txt = row.body.querySelector(".tl-text"); row.meta = row.body.querySelector(".tl-meta"); row.text = ""; row.li.hidden = true; }
  return row;
};

globalThis.__bigBrainModules.tlThinkSet = function tlThinkSet(box, row, text) {
  text = String(text || "").trim(); if (!row || !text || text === row.text) return;
  row.text = text; row.li.hidden = false; row.txt.textContent = text;
  const first = text.replace(/\s+/g, " ").match(/^.{8,80}?(?:[.!?:](?=\s|$)|$)/);
  row.title.textContent = (first ? first[0] : text.slice(0, 80)).replace(/[.:]$/, "") || "Thinking";
  (0, globalThis.__bigBrainModules.thSet)(box, "think", text.replace(/\s+/g, " ").slice(-120)); (0, globalThis.__bigBrainModules.scrollDown)();
};

globalThis.__bigBrainModules.tlThinkDone = function tlThinkDone(row) {
  if (!row || row.done) return; row.done = true;
  if (!row.text) { row.li.remove(); return; }
  const secs = Math.max(1, Math.round((Date.now() - +row.li.dataset.t0) / 1000));
  row.meta.textContent = "Thought for " + secs + "s"; row.li.classList.remove("active"); row.li.classList.add("done"); row.det.open = false;
};

globalThis.__bigBrainModules.tlCmdStart = function tlCmdStart(box, lang = "python") {
  const row = (0, globalThis.__bigBrainModules.tlRow)(box, "cmd", "Running a command…",
    '<div class="tl-lang">' + lang + '</div><pre class="pc"></pre><div class="tl-lang out">Output</div><pre class="po"></pre><div class="pf"></div>');
  if (row) { row.det.classList.add("pyrun", "tlcmd"); row.pc = row.body.querySelector(".pc"); row.po = row.body.querySelector(".po"); row.outLabel = row.body.querySelector(".tl-lang.out"); row.outLabel.hidden = true;
    const i = document.createElement("i"); i.hidden = true; row.det.querySelector("summary").append(i); }
  return row;
};

globalThis.__bigBrainModules.tlHL = function tlHL(code) {
  const esc = x => x.replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  const re = /(#[^\n]*)|("""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)|\b(import|from|as|def|class|return|if|elif|else|for|while|in|not|and|or|is|with|try|except|finally|raise|lambda|None|True|False|pass|break|continue|yield|global|assert|del)\b|\b(print|open|len|range|str|int|float|list|dict|set|enumerate|zip|sorted|sum|min|max|round|isinstance)(?=\()|\b(\d+(?:\.\d+)?)\b/g;
  let out = "", last = 0, m;
  while ((m = re.exec(code))) {
    out += esc(code.slice(last, m.index));
    const cls = m[1] ? "c" : m[2] ? "s" : m[3] ? "k" : m[4] ? "f" : "n";
    out += '<span class="hl-' + cls + '">' + esc(m[0]) + "</span>";
    last = re.lastIndex; if (m[0] === "") re.lastIndex++;
  }
  return out + esc(code.slice(last));
};

globalThis.__bigBrainModules.tlCmdCode = function tlCmdCode(box, row, code, hint) {
  if (!row) return; row.pc.innerHTML = (0, globalThis.__bigBrainModules.tlHL)(code); row.pc.scrollTop = 1e9;
  (0, globalThis.__bigBrainModules.thSet)(box, "work", hint || "Running Python"); (0, globalThis.__bigBrainModules.scrollDown)();
};

globalThis.__bigBrainModules.tlCmdDone = function tlCmdDone(box, row, r, errMsg) {
  if (!row) return;
  (0, globalThis.__bigBrainModules.pyRender)(row.det, r, errMsg);
  const err = errMsg || (r && r.err) || "";
  row.outLabel.hidden = !row.po.textContent.trim(); row.li.classList.remove("active"); row.li.classList.add("done");
  row.title.textContent = err ? "Command failed" : "Ran a command"; if (err) row.li.classList.add("err");
  const changed = (r && r.changed) || []; if (changed.length) row.li.dataset.files = String(changed.length);
};

// Append an out-of-band verification line to a finished Python command row's output.
globalThis.__bigBrainModules.tlCmdLog = function tlCmdLog(box, row, line) {
  if (!row || !line) return;
  (0, globalThis.__bigBrainModules.devAdd)("info", "File verification: " + line);
  row.po.textContent += (row.po.textContent.trim() ? "\n" : "") + line;
  row.outLabel.hidden = false;
};

globalThis.__bigBrainModules.tlSummary = function tlSummary(d) {
  const rows = [...d.querySelectorAll("ol > li")], n = k => rows.filter(x => x.dataset.kind === k).length;
  const cmds = n("cmd"), files = rows.reduce((a, x) => a + (+x.dataset.files || 0), 0), parts = [];
  if (cmds) parts.push("ran " + (cmds === 1 ? "a command" : cmds + " commands"));
  if (files) parts.push("shared " + (files === 1 ? "a file" : files + " files"));
  if (!parts.length) return null;
  const t = parts.join(", "); return t.charAt(0).toUpperCase() + t.slice(1);
};

globalThis.__bigBrainModules.finishProgress = function finishProgress(box) {
  const d = box?.querySelector(".progress"); if (!d || d.hidden) return;
  const list = d.querySelector("ol");
  list.querySelectorAll("li").forEach(item => { item.classList.remove("active"); item.classList.add("done"); });
  const secs = Math.max(1, Math.round((Date.now() - (+d.dataset.t0 || Date.now())) / 1000));
  const sum = d.classList.contains("tlmode") ? (0, globalThis.__bigBrainModules.tlSummary)(d) : null;
  d.querySelector(".th-label").textContent = d.dataset.planMode === "true" ? "Plan & checks complete" : sum || "Thought for " + secs + "s";
  d.dataset.kind = "done"; d.classList.add("done");
  const n = list.children.length; d.querySelector(".th-peek").textContent = sum ? secs + "s" : n + " step" + (n === 1 ? "" : "s");
  if (d.classList.contains("tlmode") && !d.dataset.manual) d.open = false;
};

globalThis.__bigBrainModules.linkCard = function linkCard(box, cv) { box.querySelector(".card").dataset.cid = cv.id; box.querySelector(".card").style.display = "flex"; (0, globalThis.__bigBrainModules.updateCard)(cv); };

globalThis.__bigBrainModules.updateCard = function updateCard(cv) {
  document.querySelectorAll('.card[data-cid="' + cv.id + '"]').forEach(c => {
    c.querySelector("b").textContent = "#" + cv.id + " " + cv.name;
    c.querySelector("small").textContent = "Code · " + (globalThis.__bigBrainModules.LABEL[cv.lang] || (cv.lang || "text").toUpperCase()) + (cv.complete ? "" : " · incomplete") + (cv.verifyStatus === "verified" ? " · ✓ verified" : cv.verifyStatus === "issues" ? " · ⚠ issues" : cv.verifyStatus === "testing" ? " · testing" : "");
    c.classList.toggle("inc", !cv.complete);
  });
};

globalThis.__bigBrainModules.parse = function parse(text) {
  text = (0, globalThis.__bigBrainModules.privateText)(text);
  const re = /```([\w+#-]*)[^\S\n]*\n?([\s\S]*?)(```|$)/g;
  let m, idx = 0, chat = "", last = null;
  while ((m = re.exec(text))) {
    chat += text.slice(idx, m.index);
    const code = m[2].replace(/\n$/, "");
    last = { lang: (m[1] || (/^\s*</.test(code) ? "html" : "text")).toLowerCase(), code, closed: m[3] === "```" };
    idx = re.lastIndex;
    if (m[3] === "") break;
  }
  chat += text.slice(idx);
  return { chat: chat.trim(), code: last };
};

globalThis.__bigBrainModules.newCanvas = function newCanvas(lang) {
  const cv = { id: globalThis.__bigBrainModules.nextId++, lang, name: (0, globalThis.__bigBrainModules.fileName)(lang), code: "", complete: false, verifyStatus: "" };
  globalThis.__bigBrainModules.canvases.push(cv); return cv;
};

globalThis.__bigBrainModules.canvasLineCount = function canvasLineCount(source) { return source ? (source.endsWith("\n") ? source.slice(0, -1).split("\n").length : source.split("\n").length) : 0; };

globalThis.__bigBrainModules.limitCanvas = function limitCanvas(source) {
  if ((0, globalThis.__bigBrainModules.canvasLineCount)(source) <= globalThis.__bigBrainModules.MAX_CANVAS_LINES) return { code: source, capped: false };
  return { code: source.split("\n").slice(0, globalThis.__bigBrainModules.MAX_CANVAS_LINES).join("\n"), capped: true };
};

globalThis.__bigBrainModules.activate = function activate(id) {
  (0, globalThis.__bigBrainModules.$)("right").style.display = ""; globalThis.__bigBrainModules.activeId = id; (0, globalThis.__bigBrainModules.renderTabs)(); (0, globalThis.__bigBrainModules.renderCode)();
  const cv = (0, globalThis.__bigBrainModules.getC)(id); globalThis.__bigBrainModules.lastDevDiagnostics = cv && cv.lastDiagnostics ? cv.lastDiagnostics : null;
  (0, globalThis.__bigBrainModules.$)("devrun").disabled = globalThis.__bigBrainModules.busy || globalThis.__bigBrainModules.verificationInProgress || !(0, globalThis.__bigBrainModules.isVerifiableCode)(cv);
  (0, globalThis.__bigBrainModules.$)("devfix").disabled = globalThis.__bigBrainModules.busy || globalThis.__bigBrainModules.verificationInProgress || !globalThis.__bigBrainModules.lastDevDiagnostics || globalThis.__bigBrainModules.lastDevDiagnostics.timedOut || !globalThis.__bigBrainModules.lastDevDiagnostics.errors.length;
  if (globalThis.__bigBrainModules.showPrev) (0, globalThis.__bigBrainModules.showTab)(true);
};

globalThis.__bigBrainModules.renderTabs = function renderTabs() {
  const T = (0, globalThis.__bigBrainModules.$)("tabs");
  T.style.display = globalThis.__bigBrainModules.canvases.length ? "flex" : "none";
  T.innerHTML = globalThis.__bigBrainModules.canvases.map(c => '<div class="tab' + (c.id === globalThis.__bigBrainModules.activeId ? " on" : "") + '" data-id="' + c.id + '">#' + c.id + " " + c.name + (c.complete ? "" : " <i>incomplete</i>") + ' <span class="x" data-x="' + c.id + '">×</span></div>').join("");
  const a = (0, globalThis.__bigBrainModules.getC)(globalThis.__bigBrainModules.activeId);
  (0, globalThis.__bigBrainModules.$)("fname").textContent = a ? a.name : "index.html";
  (0, globalThis.__bigBrainModules.$)("editbtn").classList.toggle("on", globalThis.__bigBrainModules.target != null && globalThis.__bigBrainModules.target === globalThis.__bigBrainModules.activeId);
};

globalThis.__bigBrainModules.closeCanvas = function closeCanvas(id) {
  if (globalThis.__bigBrainModules.busy) return;
  globalThis.__bigBrainModules.canvases = globalThis.__bigBrainModules.canvases.filter(c => c.id !== id);
  if (globalThis.__bigBrainModules.target === id) { globalThis.__bigBrainModules.target = null; (0, globalThis.__bigBrainModules.updateChip)(); }
  if (globalThis.__bigBrainModules.activeId === id) globalThis.__bigBrainModules.activeId = globalThis.__bigBrainModules.canvases.length ? globalThis.__bigBrainModules.canvases[globalThis.__bigBrainModules.canvases.length - 1].id : null;
  const active = (0, globalThis.__bigBrainModules.getC)(globalThis.__bigBrainModules.activeId);
  globalThis.__bigBrainModules.lastDevDiagnostics = active && active.lastDiagnostics ? active.lastDiagnostics : null;
  (0, globalThis.__bigBrainModules.$)("devrun").disabled = globalThis.__bigBrainModules.busy || globalThis.__bigBrainModules.verificationInProgress || !(0, globalThis.__bigBrainModules.isVerifiableCode)(active);
  (0, globalThis.__bigBrainModules.$)("devfix").disabled = globalThis.__bigBrainModules.busy || globalThis.__bigBrainModules.verificationInProgress || !globalThis.__bigBrainModules.lastDevDiagnostics || globalThis.__bigBrainModules.lastDevDiagnostics.timedOut || !globalThis.__bigBrainModules.lastDevDiagnostics.errors.length;
  (0, globalThis.__bigBrainModules.renderTabs)(); (0, globalThis.__bigBrainModules.renderCode)();
};

globalThis.__bigBrainModules.hl = function hl(line, lang) {
  let out = "", i = 0, m;
  const re = /(<!DOCTYPE[^>]*>?)|(<\/?[a-zA-Z][\w-]*)|("[^"]*"?|'[^']*'?)|(\/?>)/gi;
  const markup = lang === "html" || lang === "svg" || lang === "xml";
  while ((m = re.exec(line))) {
    out += (0, globalThis.__bigBrainModules.esc)(line.slice(i, m.index)); i = re.lastIndex;
    if (m[1] && markup) out += '<span class="k-d">' + (0, globalThis.__bigBrainModules.esc)(m[1]) + "</span>";
    else if (m[2] && markup) out += (0, globalThis.__bigBrainModules.esc)(m[2].match(/^<\/?/)[0]) + '<span class="k-t">' + (0, globalThis.__bigBrainModules.esc)(m[2].replace(/^<\/?/, "")) + "</span>";
    else if (m[3]) out += '<span class="k-s">' + (0, globalThis.__bigBrainModules.esc)(m[3]) + "</span>";
    else out += (0, globalThis.__bigBrainModules.esc)(m[0]);
  }
  return out + (0, globalThis.__bigBrainModules.esc)(line.slice(i));
};

globalThis.__bigBrainModules.renderCode = function renderCode() {
  cancelAnimationFrame(globalThis.__bigBrainModules.raf);
  globalThis.__bigBrainModules.raf = requestAnimationFrame(() => {
    const cv = (0, globalThis.__bigBrainModules.$)("codeview"), c = (0, globalThis.__bigBrainModules.getC)(globalThis.__bigBrainModules.activeId);
    if (c && c.attach) { (0, globalThis.__bigBrainModules.renderAttach)(c); return; }
    if (!c || !c.code) { cv.innerHTML = '<div id="empty">Generated code appears here. Every new request opens its own canvas.</div>'; return; }
    const lines = c.code.split("\n"), last = lines.length - 1;
    cv.innerHTML = lines.map((l, n) => '<div class="row' + (n === last ? " hl" : "") + '"><span class="ln">' + (n + 1) + '</span><span class="cd">' + ((0, globalThis.__bigBrainModules.hl)(l, c.lang) || " ") + "</span></div>").join("");
    if (globalThis.__bigBrainModules.busy && globalThis.__bigBrainModules.stick.code) cv.scrollTop = 1e9;
  });
};

globalThis.__bigBrainModules.showTab = function showTab(prev) {
  { const ac = (0, globalThis.__bigBrainModules.getC)(globalThis.__bigBrainModules.activeId); if (ac && ac.attach) prev = false; }
  globalThis.__bigBrainModules.showPrev = prev;
  (0, globalThis.__bigBrainModules.$)("codeview").style.display = prev ? "none" : "block";
  (0, globalThis.__bigBrainModules.$)("prev").style.display = prev ? "block" : "none";
  (0, globalThis.__bigBrainModules.$)("tcode").classList.toggle("on", !prev); (0, globalThis.__bigBrainModules.$)("tprev").classList.toggle("on", prev);
  const c = (0, globalThis.__bigBrainModules.getC)(globalThis.__bigBrainModules.activeId);
  if (!prev || !c) return;
  (0, globalThis.__bigBrainModules.setDevPanel)(globalThis.__bigBrainModules.devPanelOpen);
  // Never execute a streaming/partial canvas. During the final verification run,
  // leave its test frame alone rather than replacing it with a placeholder.
  if (!c.complete || globalThis.__bigBrainModules.busy) {
    const diagnosticFrameRunning = globalThis.__bigBrainModules.devActiveRun && !globalThis.__bigBrainModules.devActiveRun.finished;
    if (!globalThis.__bigBrainModules.verificationInProgress && !diagnosticFrameRunning) {
      (0, globalThis.__bigBrainModules.$)("prev").srcdoc = '<!doctype html><meta charset="utf-8"><body style="margin:0;background:#191919;color:#aaa;font:14px system-ui;display:grid;place-items:center;height:100vh"><div>Preview will run after code generation finishes.</div></body>';
      (0, globalThis.__bigBrainModules.devSetStatus)(c.complete ? "Waiting for current operation…" : "Waiting for generation to finish…");
    }
    return;
  }
  (0, globalThis.__bigBrainModules.runPreviewFrame)(c).then(r => {
    const errors = r.events.filter(x => x.level === "error").length;
    (0, globalThis.__bigBrainModules.devSetStatus)(errors ? "Preview has errors" : r.timedOut ? "Preview timed out" : "Preview loaded");
  });
};

globalThis.__bigBrainModules.setDevPanel = function setDevPanel(open) {
  globalThis.__bigBrainModules.devPanelOpen = !!open;
  (0, globalThis.__bigBrainModules.$)("devpanel").classList.toggle("open", globalThis.__bigBrainModules.devPanelOpen);
  (0, globalThis.__bigBrainModules.$)("devtoggle").classList.toggle("on", globalThis.__bigBrainModules.devPanelOpen);
  (0, globalThis.__bigBrainModules.$)("devtoggle").setAttribute("aria-expanded", String(globalThis.__bigBrainModules.devPanelOpen));
};

globalThis.__bigBrainModules.devSetStatus = function devSetStatus(value) { (0, globalThis.__bigBrainModules.$)("devstatus").textContent = value; };

globalThis.__bigBrainModules.devAdd = function devAdd(level, message, detail = "") {
  const log = (0, globalThis.__bigBrainModules.$)("devlog");
  const empty = log.querySelector(".dev-empty"); if (empty) empty.remove();
  const row = document.createElement("div"); row.className = "dev-entry " + (level || "info");
  const tag = document.createElement("span"); tag.className = "tag";
  tag.textContent = level === "error" ? "Error" : level === "warn" ? "Warning" : level === "success" ? "Pass" : "Info";
  const msg = document.createElement("span"); msg.className = "msg";
  msg.textContent = String(message || "").slice(0, 1800) + (detail ? " — " + String(detail).slice(0, 500) : "");
  row.append(tag, msg); log.append(row);
  while (log.children.length > 300) log.firstElementChild.remove();
  log.scrollTop = log.scrollHeight;
};

globalThis.__bigBrainModules.devClear = function devClear() {
  (0, globalThis.__bigBrainModules.$)("devlog").innerHTML = '<div class="dev-empty">Console cleared.</div>';
  (0, globalThis.__bigBrainModules.$)("devsummary").textContent = "No checks run.";
  (0, globalThis.__bigBrainModules.$)("devfix").disabled = true; globalThis.__bigBrainModules.lastDevDiagnostics = null;
};

globalThis.__bigBrainModules.previewBridge = function previewBridge(token) {
  // Keep the injected bridge on ONE source line so browser error line numbers still
  // correspond to the user's generated HTML/CSS/JS rather than our instrumentation.
  const boot = "(function(){const TOKEN=" + JSON.stringify(token) + ";const send=(type,entry)=>{try{parent.postMessage({__envizionDev:true,token:TOKEN,type,entry},'*')}catch(_){}};const stringify=v=>{try{if(v instanceof Error)return v.name+': '+v.message+(v.stack?String.fromCharCode(10)+v.stack:'');if(typeof v==='string')return v;if(v===undefined)return 'undefined';return JSON.stringify(v)}catch(_){return String(v)}};['error','warn','info','log','debug'].forEach(level=>{const original=console[level]&&console[level].bind(console);console[level]=(...args)=>{send('entry',{level,message:args.map(stringify).join(' ')});if(original)original(...args)}});addEventListener('error',e=>{if(e.target&&e.target!==window){const el=e.target;send('entry',{level:'error',message:'Resource failed to load: '+(el.src||el.href||el.tagName||'unknown resource')})}else send('entry',{level:'error',message:(e.message||'Script error')+(e.filename?' · '+e.filename:'')+(e.lineno?':'+e.lineno:''),line:e.lineno||null,column:e.colno||null,filename:e.filename||''})},true);addEventListener('unhandledrejection',e=>send('entry',{level:'error',message:'Unhandled promise rejection: '+stringify(e.reason)}));addEventListener('securitypolicyviolation',e=>send('entry',{level:'warn',message:'Browser security restriction blocked '+e.violatedDirective+' · '+(e.blockedURI||'unknown resource')}));send('entry',{level:'info',message:'Preview sandbox started'});addEventListener('load',()=>setTimeout(()=>send('done',{level:'info',message:'Preview load cycle finished'}),900),{once:true});setTimeout(()=>send('ready',{level:'info',message:'Preview document initialised'}),0)})();";
  return "<script>" + boot + "<" + "/script>";
};

globalThis.__bigBrainModules.instrumentPreviewDocument = function instrumentPreviewDocument(cv, token) {
  const bridge = (0, globalThis.__bigBrainModules.previewBridge)(token);
  const lang = (cv.lang || "").toLowerCase();
  let source = cv.code || "";
  if (lang === "svg" || /^\s*<svg\b/i.test(source)) {
    source = "<!doctype html><html><head><meta charset=\"utf-8\">" + bridge + "</head><body style=\"margin:0\">" + source + "</body></html>";
  } else if (lang === "css") {
    source = "<!doctype html><html><head><meta charset=\"utf-8\">" + bridge + "<style>" + source + "</style></head><body><main id=\"envizion-preview-root\">CSS preview</main></body></html>";
  } else if (lang === "js" || lang === "javascript") {
    const safeScript = source.replace(/<\/script/gi, "<\\/script");
    const moduleMode = /^\s*(?:import\s|export\s)/m.test(source);
    const scriptOpen = moduleMode ? '<script type="module">' : '<script>';
    source = "<!doctype html><html><head><meta charset=\"utf-8\">" + bridge + "</head><body><main id=\"app\"></main>" + scriptOpen + safeScript + "<" + "/script></body></html>";
  } else if (lang === "html" || lang === "htm" || /<!doctype|<html\b/i.test(source)) {
    source = (0, globalThis.__bigBrainModules.inlineLibs)(source);
    if (/<head\b[^>]*>/i.test(source)) source = source.replace(/<head\b[^>]*>/i, m => m + bridge);
    else if (/<html\b[^>]*>/i.test(source)) source = source.replace(/<html\b[^>]*>/i, m => m + "<head><meta charset=\"utf-8\">" + bridge + "</head>");
    else source = "<!doctype html><html><head><meta charset=\"utf-8\">" + bridge + "</head><body>" + source + "</body></html>";
  } else {
    source = "<!doctype html><html><head><meta charset=\"utf-8\">" + bridge + "</head><body><pre>Preview is not available for this file type.</pre></body></html>";
  }
  return source;
};

globalThis.__bigBrainModules.finishPreviewRun = function finishPreviewRun(run, timedOut = false) {
  if (!run || run.finished) return;
  run.finished = true; clearTimeout(run.timer);
  if (timedOut) (0, globalThis.__bigBrainModules.devAdd)("warn", "Preview did not send its completion signal before the timeout.");
  if (run.resolve) run.resolve({ events: run.events.slice(), timedOut });
};

globalThis.__bigBrainModules.runPreviewFrame = function runPreviewFrame(cv) {
  return new Promise(resolve => {
    const token = "envizion-" + (++globalThis.__bigBrainModules.devRunNumber) + "-" + Date.now();
    const run = { token, events: [], resolve, finished: false, timer: null };
    if (globalThis.__bigBrainModules.devActiveRun) (0, globalThis.__bigBrainModules.finishPreviewRun)(globalThis.__bigBrainModules.devActiveRun, true);
    globalThis.__bigBrainModules.devActiveRun = run;
    (0, globalThis.__bigBrainModules.devSetStatus)("Starting preview…");
    (0, globalThis.__bigBrainModules.$)("prev").srcdoc = (0, globalThis.__bigBrainModules.instrumentPreviewDocument)(cv, token);
    run.timer = setTimeout(() => (0, globalThis.__bigBrainModules.finishPreviewRun)(run, true), 6500);
  });
};

globalThis.__bigBrainModules.sourceLineAt = function sourceLineAt(source, offset) {
  return String(source || "").slice(0, Math.max(0, offset)).split("\n").length;
};

globalThis.__bigBrainModules.cssFindings = function cssFindings(css, sourceName, findings, baseLine = 1) {
  // Preserve newlines while blanking comments so diagnostic line numbers remain useful.
  const original = String(css || "");
  const clean = original.replace(/\/\*[\s\S]*?\*\//g, block => block.replace(/[^\n]/g, " "));
  let depth = 0, quote = "", escaped = false, badBraceAt = -1;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (quote) { if (escaped) escaped = false; else if (ch === "\\") escaped = true; else if (ch === quote) quote = ""; continue; }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "{") depth++;
    else if (ch === "}") { depth--; if (depth < 0) { badBraceAt = i; break; } }
  }
  if (depth !== 0) {
    const at = badBraceAt >= 0 ? badBraceAt : clean.length;
    findings.push({ level:"error", source:sourceName, section:"CSS", line:baseLine + (0, globalThis.__bigBrainModules.sourceLineAt)(clean, at) - 1,
      message:"Unbalanced CSS braces.", detail:"Check for a missing or extra { or } on this line." });
  }
  const block = /([^{}]+)\{([^{}]*)\}/g; let match;
  while ((match = block.exec(clean))) {
    const selector = match[1].trim();
    if (!selector || selector.startsWith("@")) continue;
    const bodyStart = match.index + match[0].indexOf("{") + 1;
    let cursor = 0;
    for (const raw of match[2].split(";")) {
      const local = match[2].indexOf(raw, cursor); cursor = local + raw.length + 1;
      // CSS does not support JavaScript-style // comments. Detect them before
      // splitting the declaration into a property/value pair, so we can report
      // the actual cause and retain an exact source snippet for a local repair.
      const jsLineComment = /^(\s*)(\/\/[^\r\n]*)(?:\r?\n|$)/.exec(raw);
      if (jsLineComment) {
        const comment = jsLineComment[2].trimEnd();
        const pos = bodyStart + Math.max(0, local) + jsLineComment[1].length;
        findings.push({
          level:"error", source:sourceName, section:"CSS",
          line:baseLine + (0, globalThis.__bigBrainModules.sourceLineAt)(clean, pos) - 1,
          message:"CSS contains a JavaScript-style // comment; CSS comments must use /* ... */.",
          detail:"Replace this comment marker. A declaration immediately after it may currently be ignored.",
          cssLineComment:comment
        });
        continue;
      }
      const colon = raw.indexOf(":"); if (colon < 1) continue;
      const property = raw.slice(0, colon).trim(), value = raw.slice(colon + 1).trim().replace(/\s*!important\s*$/i, "");
      if (!property || !value || property.startsWith("--") || property.startsWith("-webkit-") || property.startsWith("-moz-")) continue;
      try {
        if (window.CSS && CSS.supports && !CSS.supports(property, value)) {
          const firstCodeChar = raw.search(/\S/);
          const pos = bodyStart + Math.max(0, local) + Math.max(0, firstCodeChar);
          findings.push({ level:"error", source:sourceName, section:"CSS", line:baseLine + (0, globalThis.__bigBrainModules.sourceLineAt)(clean, pos) - 1,
            message:"Invalid CSS declaration: " + property + ": " + value,
            detail:"selector " + selector.slice(0, 100) + " · correct this declaration only" });
        }
      } catch (_) {}
    }
  }
};

globalThis.__bigBrainModules.staticFindings = function staticFindings(cv) {
  const findings = [], lang = (cv.lang || "").toLowerCase(), code = cv.code || "";
  const add = (level, message, detail = "", line = null, section = "HTML") => findings.push({ level, source:section, section, line, message, detail });
  if (lang === "html" || lang === "htm" || /<!doctype|<html\b/i.test(code)) {
    const doc = new DOMParser().parseFromString(code, "text/html");
    const lineForText = needle => { const i = needle ? code.indexOf(needle) : -1; return i >= 0 ? (0, globalThis.__bigBrainModules.sourceLineAt)(code, i) : null; };
    const ids = new Map();
    doc.querySelectorAll("[id]").forEach(el => { const id = el.id; const a = ids.get(id) || []; a.push(el); ids.set(id, a); });
    for (const [id, els] of ids) if (els.length > 1) {
      const el = els[1]; add("error", "Duplicate HTML id: #" + id, els.length + " elements use this id", lineForText(el.outerHTML.slice(0, 120)));
    }
    doc.querySelectorAll('a[href^="#"]').forEach(a => {
      let id = a.getAttribute("href").slice(1); try { id = decodeURIComponent(id); } catch (_) {}
      if (id && !doc.getElementById(id)) add("warn", "Anchor target not found: #" + id, "Check this link or add its target element.", lineForText(a.outerHTML.slice(0, 120)));
    });
    doc.querySelectorAll("img:not([alt])").forEach(el => add("warn", "Image is missing alternative text (alt attribute).", "Add an appropriate alt attribute.", lineForText(el.outerHTML.slice(0, 120))));
    const styleSources = [...code.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi)];
    doc.querySelectorAll("style").forEach((el, i) => {
      const original = styleSources[i];
      const startAt = original ? original.index + original[0].indexOf(original[1]) : 0;
      const baseLine = original ? (0, globalThis.__bigBrainModules.sourceLineAt)(code, startAt) : 1;
      (0, globalThis.__bigBrainModules.cssFindings)(el.textContent, "CSS style block " + (i + 1), findings, baseLine);
    });
    doc.querySelectorAll("[style]").forEach((el, i) => {
      const value = el.getAttribute("style") || "";
      const at = value ? code.indexOf(value) : -1;
      const baseLine = at >= 0 ? Math.max(1, (0, globalThis.__bigBrainModules.sourceLineAt)(code, at) - 1) : 1;
      (0, globalThis.__bigBrainModules.cssFindings)("x{\n" + value + "\n}", "HTML inline style " + (i + 1), findings, baseLine);
    });
    doc.querySelectorAll("script:not([src])").forEach((el, i) => {
      const type = (el.getAttribute("type") || "").toLowerCase();
      if (type && !["text/javascript", "application/javascript", "module"].includes(type)) return;
      if (type === "module") { add("warn", "Module script syntax is checked by browser execution, not the classic-script parser.", "Inline JavaScript module " + (i + 1)); return; }
      try { new Function(el.textContent); }
      catch (e) { add("error", "JavaScript syntax error in inline script " + (i + 1) + ": " + e.message, "Fix the smallest affected expression or line.", null, "JavaScript inline script " + (i + 1)); }
    });
    const scripts = [...doc.querySelectorAll("script:not([src])")].map(x => x.textContent).join("\n");
    const checkStyleAssignments = (text, label) => {
      const styleAssignmentRe = /\b(?:this|[A-Za-z_$][\w$]*)\s*\.style\.([A-Za-z_$][\w$]*)\s*=\s*(['"])(.*?)\2/g; let assignment;
      while ((assignment = styleAssignmentRe.exec(text))) {
        const property = assignment[1], value = assignment[3];
        // cssText accepts a declaration block, and vendor-prefixed JS style
        // properties do not map cleanly through CSS.supports(). Leave those to
        // the browser runtime instead of reporting false positives.
        if (!value.trim() || property === "cssText" || /^(?:webkit|moz|ms|o)[A-Z]/.test(property) || !window.CSS || !CSS.supports) continue;
        const cssProperty = property === "cssFloat" ? "float" : property.replace(/[A-Z]/g, c => "-" + c.toLowerCase());
        try {
          if (!CSS.supports(cssProperty, value)) add("error", "Invalid JavaScript style assignment: " + property + " = '" + value + "'.", "Use a valid CSS value or the corresponding CSS property.", lineForText(assignment[0]), label);
        } catch (_) {}
      }
    };
    checkStyleAssignments(scripts, "JavaScript / CSS style");
    doc.querySelectorAll("*").forEach(el => {
      for (const attr of [...el.attributes]) if (/^on/i.test(attr.name)) checkStyleAssignments(attr.value, "HTML inline event handler");
    });
    const missingIds = new Set();
    const idLookupRe = /document\.getElementById\(\s*(['"])([^'"]+)\1\s*\)/g; let idMatch;
    while ((idMatch = idLookupRe.exec(scripts))) {
      const id = idMatch[2];
      if (!doc.getElementById(id) && !missingIds.has(id)) {
        missingIds.add(id);
        add("warn", "JavaScript looks up missing HTML id: #" + id, "The element may be created dynamically; check the runtime path before adding it.", lineForText(idMatch[0]), "JavaScript / HTML integration");
      }
    }
    const missingSelectors = new Set(), invalidSelectors = new Set();
    const selectorRe = /document\.querySelector\(\s*(['"])(.*?)\1\s*\)/g; let sm;
    while ((sm = selectorRe.exec(scripts))) {
      try {
        if (!doc.querySelector(sm[2]) && !missingSelectors.has(sm[2])) {
          missingSelectors.add(sm[2]);
          add("warn", "JavaScript uses document.querySelector(" + sm[1] + sm[2] + sm[1] + ") but no matching initial HTML element exists.", "It may be created dynamically; browser execution will determine whether this is a real error.", lineForText(sm[0]), "JavaScript / HTML integration");
        }
      } catch (_) {
        if (!invalidSelectors.has(sm[2])) { invalidSelectors.add(sm[2]); add("error", "Invalid selector passed to document.querySelector(): " + sm[2], "Correct only the selector string.", lineForText(sm[0]), "JavaScript"); }
      }
    }
  } else if (lang === "css") {
    (0, globalThis.__bigBrainModules.cssFindings)(code, "CSS file", findings);
  } else if (lang === "js" || lang === "javascript") {
    if (/^\s*(?:import\s|export\s)/m.test(code)) {
      add("warn", "JavaScript module detected; syntax and runtime are checked in the isolated browser preview.", "Module imports may require their original project paths.", null, "JavaScript module");
    } else {
      try { new Function(code); }
      catch (e) { add("error", "JavaScript syntax error: " + e.message, "Use the browser line/column report to make a local correction.", null, "JavaScript"); }
    }
  } else if (lang === "svg" || /^\s*<svg\b/i.test(code)) {
    try { const doc = new DOMParser().parseFromString(code, "image/svg+xml"); if (doc.querySelector("parsererror")) add("error", "Invalid SVG/XML structure.", doc.querySelector("parsererror").textContent.slice(0, 300), null, "SVG"); }
    catch (e) { add("error", "SVG parsing failed: " + e.message, "Correct the malformed element or attribute.", null, "SVG"); }
  }
  return findings;
};

globalThis.__bigBrainModules.diagnoseCanvas = async function diagnoseCanvas(cv) {
  if (!cv || !cv.complete) return { findings:[], errors:[], warnings:[{level:"warn",message:"Generation is not complete; checks were not run."}], timedOut:false, pending:true };
  let findings = [];
  try { findings = (0, globalThis.__bigBrainModules.staticFindings)(cv); }
  catch (e) { findings.push({ level:"error", source:"validator", section:"Validator", message:"Static validator failed safely: " + e.message }); }
  findings.forEach(f => (0, globalThis.__bigBrainModules.devAdd)(f.level, f.message, [f.source, f.line ? "line " + f.line : "", f.detail].filter(Boolean).join(" · ") || ""));
  let runtime = { events:[], timedOut:false };
  const lang = (cv.lang || "").toLowerCase();
  if (["html", "htm", "css", "js", "javascript", "svg"].includes(lang) || /<!doctype|<html\b/i.test(cv.code || "")) {
    try { runtime = await (0, globalThis.__bigBrainModules.runPreviewFrame)(cv); }
    catch (e) { runtime = { events:[{level:"error",message:"Preview execution failed: " + e.message}], timedOut:false }; }
  } else {
    (0, globalThis.__bigBrainModules.devAdd)("info", "No browser preview is available for this file type; static checks were used where supported.");
  }
  const htmlUsesInjectedLibraries = (lang === "html" || lang === "htm") && /<link\b[^>]+href=["'][^"']*(classic|transitions)\.css["']/i.test(cv.code || "");
  const runtimeFindings = runtime.events.filter(e => e.level === "error" || e.level === "warn").map(e => ({
    level:e.level, source:"browser", section:e.filename && e.filename !== "about:srcdoc" ? "External script " + e.filename : "Browser runtime",
    line:e.filename && e.filename !== "about:srcdoc" || htmlUsesInjectedLibraries ? null : (e.line || null),
    message:e.message,
    detail:[e.column ? "column " + e.column : "", htmlUsesInjectedLibraries && e.line ? "rendered preview line " + e.line + " (inlined CSS libraries can shift source lines)" : ""].filter(Boolean).join(" · ")
  }));
  const all = findings.concat(runtimeFindings);
  return { findings:all, errors:all.filter(x => x.level === "error"), warnings:all.filter(x => x.level === "warn"), timedOut:runtime.timedOut };
};

globalThis.__bigBrainModules.showDiagnosticSummary = function showDiagnosticSummary(result) {
  globalThis.__bigBrainModules.lastDevDiagnostics = result;
  const errors = result.errors.length, warnings = result.warnings.length;
  (0, globalThis.__bigBrainModules.$)("devsummary").textContent = errors
    ? errors + " error(s), " + warnings + " warning(s) · targeted fixes available"
    : result.timedOut ? "0 reported errors · browser test timed out · not verified"
    : "0 errors · " + warnings + " warning(s) · checks passed";
  (0, globalThis.__bigBrainModules.$)("devfix").disabled = errors === 0 || result.timedOut || globalThis.__bigBrainModules.busy;
};

globalThis.__bigBrainModules.isVerifiableCode = function isVerifiableCode(cv) {
  return !!cv && cv.complete && ["html", "htm", "css", "js", "javascript", "svg"].includes((cv.lang || "").toLowerCase());
};

globalThis.__bigBrainModules.numberedCode = function numberedCode(code) {
  return String(code || "").split("\n").map((line, i) => String(i + 1).padStart(4, " ") + " | " + line).join("\n");
};

globalThis.__bigBrainModules.parsePatchPlan = function parsePatchPlan(raw) {
  let text = String(raw || "").trim();
  // Qwen can prepend analysis/channel markers or wrap the object in a fence.
  text = text.replace(/<\/?(?:think|analysis|final)>/gi, "").replace(/<\|[^|]{1,80}\|>/g, "").trim();
  const fenced = text.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced) text = fenced[1].trim();

  const candidates = [];
  if (text.startsWith("{")) candidates.push(text);
  // Extract balanced JSON objects even when the model adds a preamble/postscript.
  for (let start = text.indexOf("{"); start >= 0; start = text.indexOf("{", start + 1)) {
    let depth = 0, quoted = false, escaped = false;
    for (let i = start; i < text.length; i++) {
      const ch = text[i];
      if (quoted) {
        if (escaped) escaped = false;
        else if (ch === "\\") escaped = true;
        else if (ch === '"') quoted = false;
      } else if (ch === '"') quoted = true;
      else if (ch === "{") depth++;
      else if (ch === "}" && --depth === 0) { candidates.push(text.slice(start, i + 1)); break; }
    }
  }
  let lastError = null;
  for (const candidate of [...new Set(candidates)]) {
    for (const variant of [candidate, candidate.replace(/,\s*([}\]])/g, "$1")]) {
      try {
        const plan = JSON.parse(variant);
        if (plan && Array.isArray(plan.patches)) {
          if (plan.patches.length > 6) throw new Error("The model proposed too many edits; maximum is six precise patches.");
          return plan.patches;
        }
      } catch (e) { lastError = e; }
    }
  }

  // Small local models occasionally emit an almost-JSON one-patch response
  // with unescaped quotes/newlines inside the copied source snippet. Recover
  // only the explicit find/replace fields; applyMinimalPatches still enforces
  // exact uniqueness, small patch size, and non-overlap before editing.
  const fieldStart = key => {
    const re = new RegExp('(?:"' + key + '"|' + key + ')\\s*:\\s*"');
    const m = re.exec(text);
    return m ? m.index + m[0].length : -1;
  };
  const readLooseField = (key, followingKeys) => {
    const at = fieldStart(key); if (at < 0) return null;
    let end = -1;
    for (const next of followingKeys) {
      const re = new RegExp(',\\s*(?:"' + next + '"|' + next + ')\\s*:', 'g');
      re.lastIndex = at;
      const m = re.exec(text); if (m && (end < 0 || m.index < end)) end = m.index;
    }
    if (end < 0) {
      const close = text.indexOf('}', at); if (close >= 0) end = close;
    }
    if (end < 0) return null;
    let value = text.slice(at, end).trim();
    if (value.endsWith('"')) value = value.slice(0, -1);
    // Decode JSON escapes without treating unescaped quotation marks in code as terminators.
    return value.replace(/\\(\\|"|n|r|t|b|f|u[0-9a-fA-F]{4})/g, (all, esc) => {
      if (esc === "\\") return "\\";
      if (esc === '"') return '"';
      if (esc === "n") return "\n";
      if (esc === "r") return "\r";
      if (esc === "t") return "\t";
      if (esc === "b") return "\b";
      if (esc === "f") return "\f";
      if (esc.startsWith("u")) return String.fromCharCode(parseInt(esc.slice(1), 16));
      return all;
    });
  };
  const find = readLooseField("find", ["replace"]);
  const replace = readLooseField("replace", ["reason", "line"]);
  if (find && replace !== null) {
    const reason = readLooseField("reason", ["line"]) || "Recovered minimal patch from the model response";
    const lineMatch = /(?:"line"|line)\s*:\s*(\d+)/.exec(text);
    return [{ find, replace, reason, ...(lineMatch ? { line:Number(lineMatch[1]) } : {}) }];
  }
  throw new Error("The model response was not valid patch JSON" + (lastError && lastError.message ? ": " + lastError.message : "."));
};

globalThis.__bigBrainModules.applyMinimalPatches = function applyMinimalPatches(source, patches) {
  const original = String(source || ""), applied = [], resolved = [];
  if (!Array.isArray(patches) || !patches.length) throw new Error("The model did not propose any applicable corrections.");
  if (patches.length > 6) throw new Error("Too many edits were proposed; maximum is six precise patches.");
  for (const patch of patches) {
    if (!patch || typeof patch.find !== "string" || typeof patch.replace !== "string" || !patch.find.length) throw new Error("Every patch needs exact non-empty find and replace strings.");
    if (patch.find.length > 5000 || patch.replace.length > 5000 || patch.find.split("\n").length > 12 || patch.replace.split("\n").length > 12) throw new Error("A proposed edit is too large for a targeted correction.");
    let at = -1;
    if (Number.isInteger(patch.line) && patch.line > 0) {
      const lines = original.split("\n"), index = patch.line - 1;
      const line = index < lines.length ? lines[index] : "";
      const first = line.indexOf(patch.find);
      if (index < lines.length && first >= 0 && line.indexOf(patch.find, first + patch.find.length) < 0) {
        at = lines.slice(0, index).reduce((n, x) => n + x.length + 1, 0) + first;
      } else {
        // Line numbers supplied by a model can drift when it counts a CSS block
        // separately or copies an excerpt. A globally unique exact snippet is
        // still safe to apply; ambiguous snippets remain rejected.
        const globalFirst = original.indexOf(patch.find);
        if (globalFirst < 0 || original.indexOf(patch.find, globalFirst + patch.find.length) >= 0) {
          throw new Error("The exact text was not unique on the suggested line or in the full file.");
        }
        at = globalFirst;
      }
    } else {
      const first = original.indexOf(patch.find);
      if (first < 0 || original.indexOf(patch.find, first + patch.find.length) >= 0) throw new Error("The exact text must occur exactly once, or the model must supply a line number.");
      at = first;
    }
    if (original.slice(at, at + patch.find.length) !== patch.find) throw new Error("The source changed before the proposed patch could be applied.");
    resolved.push({ at, end:at + patch.find.length, patch });
  }
  // Resolve every edit against the untouched source, reject overlaps, then apply
  // from the end of the file backwards so offsets and line numbers stay stable.
  resolved.sort((a,b) => b.at - a.at);
  for (let i = 1; i < resolved.length; i++) {
    if (resolved[i - 1].at < resolved[i].end) throw new Error("The proposed patches overlap; no edits were applied.");
  }
  let output = original;
  for (const item of resolved) {
    const patch = item.patch;
    output = output.slice(0,item.at) + patch.replace + output.slice(item.end);
    applied.push({ reason:String(patch.reason || "Targeted correction"), find:patch.find, replace:patch.replace, line:patch.line || null });
  }
  if (output === original) throw new Error("The proposed patch did not change the file.");
  const changed = Math.abs(output.length - original.length) + applied.reduce((n,p) => n + p.find.length + p.replace.length,0);
  if (changed > Math.max(12000, original.length * 0.35)) throw new Error("The proposed correction was too broad; no changes were applied.");
  return { code:output, applied };
};

globalThis.__bigBrainModules.diagnosticFingerprint = function diagnosticFingerprint(item) {
  const message = String(item && item.message || "").toLowerCase()
    .replace(/\s*[·-]\s*(?:about:srcdoc|https?:\/\/\S+|file:\/\/\S+):\d+(?::\d+)?/g, "")
    .replace(/\bline\s+\d+\b/g, "line")
    .replace(/\bcolumn\s+\d+\b/g, "column")
    .replace(/\s+/g, " ").trim();
  return String(item && (item.section || item.source) || "") + "|" + message;
};

globalThis.__bigBrainModules.diagnosticsImproved = function diagnosticsImproved(before, after) {
  // A repair can make the first blocked code path executable and reveal the
  // next defect (for example, adding a missing mount node reveals a bad .map).
  // Accept the patch when it removes an existing error, does not worsen any
  // existing error, and exposes at most one follow-on error. The next pass then
  // diagnoses that new error against the now-corrected source.
  if (!after || after.timedOut || !Array.isArray(after.errors)) return false;
  const count = list => {
    const map = new Map();
    (list || []).forEach(item => { const key = (0, globalThis.__bigBrainModules.diagnosticFingerprint)(item); map.set(key, (map.get(key) || 0) + 1); });
    return map;
  };
  const oldErrors = count(before && before.errors), newErrors = count(after.errors);
  let resolved = 0, introduced = 0;
  for (const [key, oldCount] of oldErrors) {
    const current = newErrors.get(key) || 0;
    if (current > oldCount) return false;
    resolved += Math.max(0, oldCount - current);
  }
  for (const [key, current] of newErrors) if (!oldErrors.has(key)) introduced += current;
  if (!resolved) return false;
  return introduced <= 1 && after.errors.length <= (before.errors.length + 1);
};

globalThis.__bigBrainModules.missingDomTargetPatch = function missingDomTargetPatch(source, error) {
  const code = String(source || ""), message = String(error && error.message || "");
  const nullProperty = /cannot (?:read properties of null|set properties of null)\s*\((?:reading|setting)\s*['"]([^'"]+)['"]\)/i.exec(message);
  if (!nullProperty || typeof DOMParser === "undefined") return null;
  const property = nullProperty[1];
  // Restrict this fallback to operations where a missing DOM node is a likely
  // root cause, rather than suppressing arbitrary null references.
  if (!["innerHTML", "textContent", "value", "addEventListener", "classList", "style"].includes(property)) return null;
  const lines = code.split("\n"), lineNo = Number(error && error.line) || 0;
  const from = Math.max(0, lineNo ? lineNo - 5 : 0), to = Math.min(lines.length, lineNo ? lineNo + 4 : lines.length);
  const context = lines.slice(from, to).join("\n");
  const accessRe = new RegExp("\\b([A-Za-z_$][\\w$]*)\\s*\\.\\s*" + property.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\$&") + "\\b");
  const access = accessRe.exec(context);
  if (!access) return null;
  const variable = access[1];
  const declRe = new RegExp("\\b(?:const|let|var)\\s+" + variable + "\\s*=\\s*document\\.(querySelector|getElementById)\\(\\s*(['\"])(.*?)\\2\\s*\\)", "g");
  const decls = [...code.matchAll(declRe)];
  if (decls.length !== 1) return null;
  const decl = decls[0], lookup = decl[1], selector = decl[3];
  let doc;
  try { doc = new DOMParser().parseFromString(code, "text/html"); } catch (_) { return null; }
  let exists = false;
  try { exists = lookup === "getElementById" ? !!doc.getElementById(selector) : !!doc.querySelector(selector); } catch (_) { return null; }
  if (exists) return null;

  let tag = "div", attr = "", attrValue = "";
  if (lookup === "getElementById") { attr = "id"; attrValue = selector; }
  else {
    const simpleClass = /^\.([A-Za-z_][\w-]*)$/.exec(selector);
    const simpleId = /^#([A-Za-z_][\w-]*)$/.exec(selector);
    if (simpleClass) { attr = "class"; attrValue = simpleClass[1]; }
    else if (simpleId) { attr = "id"; attrValue = simpleId[1]; }
    else {
      const dataSelector = /^(div|section|main|form|button|input|textarea|select)\[data-([\w-]+)=['"]?([\w-]+)['"]?\]$/i.exec(selector);
      if (!dataSelector) return null;
      tag = dataSelector[1].toLowerCase(); attr = "data-" + dataSelector[2]; attrValue = dataSelector[3];
    }
  }
  if (attr === "id" && !/^[A-Za-z][\w:.-]*$/.test(attrValue)) return null;
  if (attr === "class" && !/^[A-Za-z_][\w-]*$/.test(attrValue)) return null;
  const markup = `<${tag} ${attr}="${attrValue}"></${tag}>`;

  // Choose a parent that is clearly associated with the missing feature.
  // A named injection comment is best; otherwise use a unique form/main/section.
  const commentRe = /<!-{2}[\s\S]*?(?:inject|render|insert|question|result|output|container)[\s\S]*?-{2}>/gi;
  const comments = [...code.matchAll(commentRe)].filter(m => {
    const before = code.slice(0, m.index);
    const formOpen = before.lastIndexOf("<form"), formClose = before.lastIndexOf("</form>");
    return formOpen > formClose;
  });
  if (comments.length === 1) {
    const anchor = comments[0][0];
    return { line:(0, globalThis.__bigBrainModules.sourceLineAt)(code, comments[0].index), find:anchor, replace:anchor + "\n    " + markup,
      reason:`Add the missing ${selector} element at its explicit HTML injection point` };
  }

  const prefersForm = /question|quiz|form|answer|option/i.test(selector + " " + variable) || /<form\b[^>]*id=['"](?:quiz|question|form)/i.test(code);
  const choices = prefersForm ? ["form", "main", "section", "body"] : ["main", "section", "form", "body"];
  for (const parent of choices) {
    const closingRe = new RegExp("</" + parent + "\\s*>", "gi");
    const closing = [...code.matchAll(closingRe)];
    if (closing.length === 1) {
      const at = closing[0].index;
      const anchor = closing[0][0];
      return { line:(0, globalThis.__bigBrainModules.sourceLineAt)(code, at), find:anchor, replace:markup + "\n" + anchor,
        reason:`Add the missing ${selector} element inside the existing ${parent} container` };
    }
  }
  return null;
};

globalThis.__bigBrainModules.deterministicRepairPatches = function deterministicRepairPatches(source, errors) {
  const code = String(source || "");
  for (const error of errors || []) {
    const message = String(error.message || "");

    // Repair a missing DOM target by adding the intended node at a clear
    // injection point. Do not hide the error with optional chaining or guards.
    const missingNodePatch = (0, globalThis.__bigBrainModules.missingDomTargetPatch)(code, error);
    if (missingNodePatch) return [missingNodePatch];

    // Deterministic CSS repair: convert a standalone // comment line to a
    // standards-compliant block comment. The diagnostic carries the exact
    // comment text, and the patch still must match uniquely on the source line.
    if (/CSS contains a JavaScript-style \/\/ comment/i.test(message) || /^Invalid CSS declaration:\s*\/\//i.test(message)) {
      const lines = code.split("\n"), lineNo = Number(error.line) || 0;
      if (lineNo > 0 && lineNo <= lines.length) {
        const line = lines[lineNo - 1];
        const trimmed = line.trim();
        const comment = String(error.cssLineComment || (trimmed.startsWith("//") ? trimmed : "")).trim();
        if (comment.startsWith("//") && trimmed.startsWith("//") && trimmed.indexOf(comment) === 0) {
          const replacement = "/* " + comment.slice(2).trim() + " */";
          if (comment !== replacement) {
            return [{ line:lineNo, find:comment, replace:replacement, reason:"Convert the JavaScript-style line comment to valid CSS comment syntax" }];
          }
        }
      }
    }

    const styleIssue = /Invalid JavaScript style assignment:\s*([A-Za-z_$][\w$]*)\s*=\s*(['"])(.*?)\2\./i.exec(message);
    if (styleIssue && styleIssue[1] === "backgroundImage" && window.CSS && CSS.supports && CSS.supports("background-color", styleIssue[3])) {
      const lineNo = Number(error.line) || 0, lines = code.split("\n");
      if (lineNo > 0 && lineNo <= lines.length) {
        const line = lines[lineNo-1], at = line.indexOf("backgroundImage");
        if (at >= 0 && line.indexOf("backgroundImage", at+1) < 0) return [{ line:lineNo, find:"backgroundImage", replace:"backgroundColor", reason:"Use backgroundColor for a color value instead of backgroundImage" }];
      }
      const first = code.indexOf("backgroundImage");
      if (first >= 0 && code.indexOf("backgroundImage", first+1) < 0) return [{ find:"backgroundImage", replace:"backgroundColor", reason:"Use backgroundColor for a color value instead of backgroundImage" }];
    }
    // Deterministic TDZ repair for a template literal that interpolates the
    // variable being declared (for example: const descHtml = `<p>${descHtml}</p>`).
    // Only repair when a nearby array-item binding and matching object property
    // make the intended expression unambiguous.
    const tdz = /cannot access ['"]?([A-Za-z_$][\w$]*)['"]? before initialization/i.exec(message);
    if (tdz) {
      const variable = tdz[1];
      const declRe = new RegExp('\\b(?:const|let|var)\\s+' + variable + '\\s*=\\s*(`(?:\\\\[\\s\\S]|[^`])*`)\\s*;', 'g');
      const declarations = [...code.matchAll(declRe)];
      if (declarations.length === 1) {
        const declaration = declarations[0], template = declaration[1];
        if (new RegExp('\\$\\{\\s*' + variable + '\\s*\\}').test(template)) {
          const property = variable.replace(/Html$/i, "");
          const before = code.slice(Math.max(0, declaration.index - 1200), declaration.index);
          const bindingRe = /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*([A-Za-z_$][\w$]*)\s*\[[^\]]+\]\s*;?/g;
          const bindings = [...before.matchAll(bindingRe)];
          if (property && bindings.length) {
            const binding = bindings[bindings.length - 1], itemName = binding[1], dataName = binding[2];
            const dataDecl = new RegExp('\\b(?:const|let|var)\\s+' + dataName + '\\s*=\\s*\\[');
            const dm = dataDecl.exec(code);
            if (dm) {
              const tail = code.slice(dm.index + dm[0].length);
              const close = tail.indexOf('];');
              const dataText = close >= 0 ? tail.slice(0, close) : tail.slice(0, 12000);
              const propRe = new RegExp('(?:^|[,\\s{])' + property + '\\s*:');
              if (propRe.test(dataText)) {
                const correctedTemplate = template.replace(new RegExp('\\$\\{\\s*' + variable + '\\s*\\}', 'g'), '${' + itemName + '.' + property + '}');
                const find = declaration[0];
                const replace = find.replace(template, correctedTemplate);
                if (replace !== find) {
                  return [{ line:(0, globalThis.__bigBrainModules.sourceLineAt)(code, declaration.index), find, replace, reason:'Replace a self-referencing template expression with the matching field from the current data item' }];
                }
              }
            }
          }
        }
      }
    }

    if (!/cannot read properties of null\\s*\\(reading\\s*['"]style['"]\\)/i.test(message)) continue;
    const lineNo = Number(error.line) || 0, lines = code.split("\\n"), variableNames = new Set();
    if (lineNo > 0) {
      for (let i = Math.max(0,lineNo-3); i < Math.min(lines.length,lineNo+2); i++) {
        for (const m of lines[i].matchAll(/\b([A-Za-z_$][\w$]*)\s*\.\s*style\b/g)) variableNames.add(m[1]);
      }
    }
    if (!variableNames.size) for (const m of code.matchAll(/\b([A-Za-z_$][\w$]*)\s*\.\s*style\b/g)) variableNames.add(m[1]);
    if (!/<html\b|<!doctype|<button\b/i.test(code) || typeof DOMParser === "undefined") continue;
    try {
      const doc = new DOMParser().parseFromString(code, "text/html");
      for (const variable of variableNames) {
        const declarations = [...code.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*document\.querySelector\(\s*(['"])(.*?)\2\s*\)/g)];
        const declaration = declarations.find(item => item[1] === variable);
        if (!declaration) continue;
        const selector = declaration[3];
        const attr = /^(button|input|textarea|select)\[data-([\w-]+)\s*=\s*(['"])([\w-]+)\3\]$/i.exec(selector);
        if (!attr || doc.querySelector(selector)) continue;
        const tagName = attr[1].toLowerCase(), attrName = "data-" + attr[2], attrValue = attr[4];
        const hints = attrValue.toLowerCase().split(/[^a-z0-9]+/).filter(x => x && !["btn","button","input"].includes(x));
        if (!hints.length) continue;
        const nodes = [...doc.querySelectorAll(tagName)];
        const candidates = nodes.filter(node => {
          if (node.hasAttribute(attrName)) return false;
          const combined = ((node.textContent || "") + " " + (node.getAttribute("onclick") || "")).toLowerCase();
          return hints.every(hint => combined.includes(hint));
        });
        if (candidates.length !== 1) continue;
        const index = nodes.indexOf(candidates[0]);
        const rawTags = [...code.matchAll(new RegExp("<" + tagName + "\\b[^>]*>", "gi"))];
        const match = rawTags[index];
        if (!match || new RegExp("\\b" + attrName + "\\s*=", "i").test(match[0])) continue;
        const openTag = match[0], closeAt = openTag.lastIndexOf(">");
        if (closeAt < 0 || /\/\s*>$/.test(openTag)) continue;
        const replacement = openTag.slice(0,closeAt) + " " + attrName + "=\"" + attrValue + "\"" + openTag.slice(closeAt);
        const line = (0, globalThis.__bigBrainModules.sourceLineAt)(code,match.index);
        return [{ line, find:openTag, replace:replacement, reason:"Restore the missing data attribute expected by the JavaScript selector" }];
      }
    } catch (_) {}
  }
  return [];
};

globalThis.__bigBrainModules.repairContext = function repairContext(code, diagnostics) {
  const lines = String(code || "").split("\n"), ranges = [], labels = [];
  const addRange = (start, end, label) => {
    start = Math.max(0, start); end = Math.min(lines.length - 1, end);
    if (end < start) return;
    ranges.push([start, end, label || "Relevant source"]);
  };
  const lineOf = offset => (0, globalThis.__bigBrainModules.sourceLineAt)(code, offset) - 1;

  // Always show the failing line and its neighbouring logic first.
  for (const item of diagnostics || []) {
    const n = Number(item && item.line);
    if (n > 0 && n <= lines.length) addRange(n - 1 - 18, n - 1 + 22, "Error line and surrounding code");
  }

  // Follow identifiers from the failing property access back to their DOM
  // lookup declarations, selectors, HTML insertion points, and CSS rules.
  for (const item of diagnostics || []) {
    const n = Number(item && item.line) || 0;
    const around = n ? lines.slice(Math.max(0,n-4), Math.min(lines.length,n+3)).join("\n") : "";
    const propertyMatch = /\b([A-Za-z_$][\w$]*)\s*\.\s*(?:innerHTML|textContent|value|addEventListener|classList|style)\b/.exec(around);
    const variable = propertyMatch && propertyMatch[1];
    if (variable) {
      const declRe = new RegExp("\\b(?:const|let|var)\\s+" + variable + "\\s*=\\s*(?:document\\.(?:querySelector|getElementById)|document\\.querySelectorAll)[^;\\n]*", "g");
      for (const match of code.matchAll(declRe)) {
        addRange(lineOf(match.index)-5, lineOf(match.index)+8, "Related DOM lookup for " + variable);
        const selectorInfo = /document\.(?:querySelector|getElementById)\(\s*(['\"])(.*?)\1\s*\)/.exec(match[0]);
        if (selectorInfo) {
          const selector = selectorInfo[2];
          // Include relevant HTML mount points and comments where a missing
          // node is expected to be inserted, not just the JavaScript lookup.
          const anchorRe = /<!-{2}[\s\S]*?-{2}>|<\/?(?:form|main|section|article|body)\b[^>]*>/gi;
          for (const anchor of code.matchAll(anchorRe)) {
            if (/inject|render|insert|question|result|output|container/i.test(anchor[0]) || /^<(?:form|main|section|article|body)\b/i.test(anchor[0])) {
              addRange(lineOf(anchor.index)-3, lineOf(anchor.index)+5, "HTML parent / insertion context for " + selector);
            }
          }
          // Include a CSS rule for the missing class/id when one exists.
          const cssNeedle = selector.startsWith(".") ? selector.slice(1) : selector.startsWith("#") ? selector.slice(1) : "";
          if (cssNeedle) {
            const cssRule = new RegExp("(?:\\.|#)" + cssNeedle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*\\{", "g");
            for (const rule of code.matchAll(cssRule)) addRange(lineOf(rule.index)-3, lineOf(rule.index)+8, "CSS expectations for " + selector);
          }
        }
      }
      // Include the nearest function block around the error; this helps the
      // model reason about creation order and how the node is later used.
      if (n) {
        let functionStart = -1;
        for (let i=n-1; i>=0; i--) if (/\bfunction\s+[\w$]+\s*\(|\b(?:const|let|var)\s+[\w$]+\s*=\s*(?:async\s*)?\([^)]*\)\s*=>|\b(?:const|let|var)\s+[\w$]+\s*=\s*\([^)]*\)\s*=>/.test(lines[i])) { functionStart=i; break; }
        if (functionStart >= 0) addRange(functionStart, Math.min(lines.length-1, Math.max(n+24, functionStart+42)), "Containing function");
      }
    }

    // Missing selector diagnostics identify the intended node. Include the
    // selector's CSS rule and likely parent/insertion location in the markup.
    const selectorMatch = /querySelector\(\s*['"]([^'"]+)['"]\s*\)|missing HTML id:\s*#([\w-]+)/i.exec(String(item && item.message || ""));
    const selector = selectorMatch && (selectorMatch[1] || (selectorMatch[2] ? "#" + selectorMatch[2] : ""));
    if (selector) {
      const simple = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const selectorRe = new RegExp("(?:class|id)\\s*=\\s*['\"][^'\"]*(?:" + simple + ")[^'\"]*['\"]|\\b" + simple + "\\b", "gi");
      for (const match of code.matchAll(selectorRe)) addRange(lineOf(match.index)-5, lineOf(match.index)+8, "Related selector / markup");
      for (const match of code.matchAll(/<!-{2}[\s\S]*?-{2}>|<(?:form|main|section|article|body)\b[^>]*>|<\/(?:form|main|section|article|body)\s*>/gi)) {
        if (/inject|render|insert|question|result|output|container/i.test(match[0]) || /^<(?:form|main|section|article|body)\b/i.test(match[0])) addRange(lineOf(match.index)-2, lineOf(match.index)+5, "Possible parent or insertion point");
      }
    }
  }

  // If an error involves a data item or a missing .map/.forEach source,
  // include the relevant array declaration so the repair can compare shapes.
  const joined = (diagnostics || []).map(x => String(x && x.message || "")).join(" ");
  if (/undefined|map|forEach|cannot read properties|cannot set properties/i.test(joined)) {
    const runtimeLines = (diagnostics || []).map(x => Number(x && x.line) || 0).filter(Boolean);
    const localText = runtimeLines.flatMap(n => lines.slice(Math.max(0,n-24), Math.min(lines.length,n+10))).join("\n");
    const collectionNames = new Set([...localText.matchAll(/\b([A-Za-z_$][\w$]*)\s*\.\s*(?:map|forEach|filter|reduce)\s*\(/g)].map(m => m[1]));
    for (const match of code.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*\[/g)) {
      const name = match[1];
      if (collectionNames.has(name)) addRange(lineOf(match.index)-2, lineOf(match.index)+34, "Related data structure: " + name);
    }
  }

  if (!ranges.length) addRange(0, Math.min(lines.length-1, 55), "File entry point");
  ranges.sort((a,b) => a[0]-b[0]);
  const merged = [];
  for (const range of ranges) {
    const last = merged[merged.length-1];
    if (last && range[0] <= last[1]+3) { last[1] = Math.max(last[1], range[1]); last[2] += "; " + range[2]; }
    else merged.push(range.slice());
  }
  const output = []; let used = 0;
  for (const [a,b,label] of merged) {
    const end = Math.min(b, a + Math.max(0, 260-used));
    if (end < a) break;
    if (output.length) output.push("\n... unrelated source omitted ...\n");
    output.push("--- " + label + " ---\n" + lines.slice(a,end+1).map((line,i) => String(a+i+1).padStart(4," ") + " | " + line).join("\n"));
    used += end-a+1; if (used >= 260) break;
  }
  return output.join("\n");
};

globalThis.__bigBrainModules.verifyAndRepair = async function verifyAndRepair(cv, request, box, maxAttempts = 4) {
  if (!(0, globalThis.__bigBrainModules.isVerifiableCode)(cv) || globalThis.__bigBrainModules.verificationInProgress) return null;
  globalThis.__bigBrainModules.verificationInProgress = true;
  (0, globalThis.__bigBrainModules.setDevPanel)(true); (0, globalThis.__bigBrainModules.devClear)(); (0, globalThis.__bigBrainModules.devSetStatus)("Checking completed code…");
  cv.verifyStatus = "testing"; (0, globalThis.__bigBrainModules.updateCard)(cv);
  (0, globalThis.__bigBrainModules.devAdd)("info", "Generation is finished. No checks run on streaming or partial output.");
  (0, globalThis.__bigBrainModules.progressAction)(box, "Checking the completed file", "", "Running the available static and isolated-preview checks on the finished output.");
  let bestCode = cv.code, best = null, changed = false, previewNeedsRefresh = false, deterministicDisabled = false;
  try { best = await (0, globalThis.__bigBrainModules.diagnoseCanvas)(cv); }
  catch (e) {
    best = { findings:[], errors:[{level:"error",source:"validator",section:"Validator",message:"The verification process failed: " + e.message}], warnings:[], timedOut:true };
    (0, globalThis.__bigBrainModules.devAdd)("error", "Verification could not complete: " + e.message);
  }
  (0, globalThis.__bigBrainModules.showDiagnosticSummary)(best);
  const initialCheckDetail = best.timedOut ? "The isolated preview timed out; verification is incomplete." : (best.errors.length ? best.errors.length + " issue(s) found." : "No errors found by the available code checks.") + ((best.warnings || []).length ? " " + best.warnings.length + " warning(s) to review." : "");
  (0, globalThis.__bigBrainModules.progressAction)(box, "Initial code check results", "", initialCheckDetail);
  const fenceLang = (cv.lang || "text").toLowerCase() === "javascript" ? "js" : (cv.lang || "text").toLowerCase();
  try {
    for (let attempt = 1; attempt <= maxAttempts && best.errors.length && !best.timedOut && !globalThis.__bigBrainModules.stopFlag; attempt++) {
      (0, globalThis.__bigBrainModules.devSetStatus)("Preparing targeted fix " + attempt + "/" + maxAttempts);
      (0, globalThis.__bigBrainModules.progressAction)(box, "Correcting a reported code issue", "", "Attempt " + attempt + " of " + maxAttempts + ": tracing the reported failure before applying a focused repair.");
      const diagnostics = best.errors.map((f, i) => {
        const location = [f.section || f.source || "Code", f.line ? "line " + f.line : "location not resolved", f.detail || ""].filter(Boolean).join(" · ");
        return (i + 1) + ". " + location + ": " + f.message;
      }).join("\n");
      (0, globalThis.__bigBrainModules.progressUpdate)(box, "Correcting a reported code issue", diagnostics.slice(0, 1400));
      const repairPrompt = `Act as a careful debugging engineer for this completed ${fenceLang.toUpperCase()} file. Do not rewrite it.

ORIGINAL USER REQUEST:
${String(request || "Generate the requested file")}

ACTUAL CHECK FINDINGS:
${diagnostics}

RELEVANT SOURCE CONTEXT (absolute 1-based line numbers; includes the failing line, surrounding function, related lookups, and nearby HTML/CSS where available):
${(0, globalThis.__bigBrainModules.repairContext)(bestCode, best.errors)}

Your job is to inspect the reported line AND its surrounding code before changing anything. Trace the failing variable to where it is declared, inspect the selector and the HTML structure, check the order in which elements are created, and compare the data shape with how it is used. Identify the ROOT CAUSE, not just the line where the exception surfaced.

When a required HTML element, container, form control, output region, or mount point is missing but the code clearly expects it, ADD the missing element at the correct parent/injection point. Do not silence the problem with optional chaining, empty fallbacks, or try/catch when the feature needs that element to work. If the selector is wrong but an intended existing element is clear, correct the selector instead. If a data object is wrapped or transformed incorrectly, repair the data mapping and any directly dependent lines. Fix closely related defects in the same feature flow when the context proves they will immediately break it.

Return ONLY a compact JSON object in this shape (up to 6 small, non-overlapping patches):
{"patches":[{"find":"exact existing text","replace":"corrected text or original anchor plus inserted content","reason":"brief root-cause explanation","line":42}]}

Insertion is allowed: use a unique existing anchor such as an HTML comment or closing parent tag as find, and put that exact anchor plus the new required markup in replace. Use the absolute 1-based line number when known. Keep snippets concise. Escape every quotation mark as \" and every newline as \n. Do not put raw unescaped quotes or literal newlines inside JSON string values.

Rules: every find string must be copied exactly from CURRENT SOURCE CONTEXT and must occur exactly once in the full file; include adjacent text to make it unique. Never make up source text. Prefer a minimal set of patches that restores the intended feature, including missing elements when required. Never return the complete file, redesign the page, or edit unrelated working code. If the root cause cannot be established from the supplied context, return {"patches":[]}.`;
      let patches = deterministicDisabled ? [] : (0, globalThis.__bigBrainModules.deterministicRepairPatches)(bestCode, best.errors);
      let repairMethod = "built-in targeted repair";
      if (!patches.length) {
        (0, globalThis.__bigBrainModules.devAdd)("info", "Inspecting the failing line, surrounding function, related selectors/data, and HTML structure before preparing a targeted correction…");
        try {
          const repair = await (0, globalThis.__bigBrainModules.stream)(repairPrompt, () => {}, { system:"You are a precise debugging and code-patch agent. Inspect the error line and supplied surrounding context, trace related DOM/data references, and return only compact valid JSON with up to six exact, non-overlapping local patches. You may add missing HTML markup at a unique existing anchor when necessary. Do not suppress required functionality or rewrite the file.", maxTok:2600, noImg:true, temperature:0.1 });
          patches = (0, globalThis.__bigBrainModules.parsePatchPlan)(repair.out);
        } catch (modelError) {
          (0, globalThis.__bigBrainModules.devAdd)("warn", "The model's patch response was malformed and no source changes were made: " + modelError.message);
          (0, globalThis.__bigBrainModules.devAdd)("info", "The original generated code has been preserved; you can retry Fix with AI after reviewing the reported error.");
          break;
        }
        repairMethod = "AI-generated targeted patch";
      } else {
        (0, globalThis.__bigBrainModules.devAdd)("info", "A known-safe local repair matched the reported null-reference pattern; testing that minimal change first.");
      }
      try {
        const patched = (0, globalThis.__bigBrainModules.applyMinimalPatches)(bestCode, patches);
        (0, globalThis.__bigBrainModules.devAdd)("info", "Applying " + patched.applied.length + " localized edit(s) using " + repairMethod + ": " + patched.applied.map(x => x.reason).join("; "));
        cv.code = patched.code; (0, globalThis.__bigBrainModules.renderCode)(); (0, globalThis.__bigBrainModules.updateCard)(cv);
        (0, globalThis.__bigBrainModules.devSetStatus)("Rechecking targeted correction…");
        (0, globalThis.__bigBrainModules.progressAction)(box, "Rechecking the corrected file", "", "Running the checks again to see whether the correction fixed the reported issue.");
        const tested = await (0, globalThis.__bigBrainModules.diagnoseCanvas)(cv);
        (0, globalThis.__bigBrainModules.showDiagnosticSummary)(tested);
        if ((0, globalThis.__bigBrainModules.diagnosticsImproved)(best, tested)) {
          bestCode = patched.code; best = tested; changed = true;
          (0, globalThis.__bigBrainModules.devAdd)("success", best.errors.length ? "The correction removed the reported error; another issue was exposed by the newly working code path, so the next repair pass will inspect it." : "Targeted correction passed the available checks; unrelated code was preserved.");
          if (!best.errors.length) break;
        } else {
          cv.code = bestCode; (0, globalThis.__bigBrainModules.renderCode)(); (0, globalThis.__bigBrainModules.updateCard)(cv); previewNeedsRefresh = true;
          (0, globalThis.__bigBrainModules.devAdd)("warn", "The proposed patch did not reduce errors without introducing new ones. It was rolled back.");
          if (repairMethod === "built-in targeted repair" && attempt < maxAttempts) {
            deterministicDisabled = true;
            (0, globalThis.__bigBrainModules.devAdd)("info", "The local repair was not sufficient; trying one model-generated patch instead.");
            continue;
          }
          break;
        }
      } catch (e) {
        cv.code = bestCode; (0, globalThis.__bigBrainModules.renderCode)(); (0, globalThis.__bigBrainModules.updateCard)(cv);
        (0, globalThis.__bigBrainModules.devAdd)("warn", "No safe targeted patch was applied: " + e.message);
        if (repairMethod === "built-in targeted repair" && attempt < maxAttempts) {
          deterministicDisabled = true;
          (0, globalThis.__bigBrainModules.devAdd)("info", "The local patch could not be applied exactly; trying one model-generated patch instead.");
          continue;
        }
        break;
      }
    }
  } finally {
    cv.code = bestCode; cv.lastPrompt = request || cv.lastPrompt || ""; cv.lastDiagnostics = best;
    cv.verifyStatus = best.errors.length || best.timedOut ? "issues" : "verified";
    (0, globalThis.__bigBrainModules.updateCard)(cv); (0, globalThis.__bigBrainModules.renderCode)(); (0, globalThis.__bigBrainModules.showDiagnosticSummary)(best);
    if (previewNeedsRefresh && cv.complete) {
      try { (0, globalThis.__bigBrainModules.devAdd)("info", "Restoring the preview to the last verified source version…"); await (0, globalThis.__bigBrainModules.runPreviewFrame)(cv); }
      catch (_) {}
    }
    (0, globalThis.__bigBrainModules.devSetStatus)(cv.verifyStatus === "issues" ? "Needs review" : "Verified");
    if (best.errors.length) (0, globalThis.__bigBrainModules.devAdd)("warn", "Verification finished with errors remaining. The code is not marked verified.");
    else if (best.timedOut) (0, globalThis.__bigBrainModules.devAdd)("warn", "The browser preview timed out. The code is not marked verified.");
    else (0, globalThis.__bigBrainModules.devAdd)("success", changed ? "Localized corrections passed the available checks." : "Code passed the available checks.");
    if (box) {
      const t = box.querySelector(".t");
      const existing = t.querySelector(".orb") ? "" : t.textContent.trim();
      const note = best.errors.length ? "Developer checks found " + best.errors.length + " error(s). See the console; this version is not verified." : best.timedOut ? "The browser check timed out; this version is not verified." : changed ? "Code generated, locally corrected and verified." : "Code generated and passed the available checks.";
      (0, globalThis.__bigBrainModules.plain)(t, [existing, note].filter(Boolean).join("\n\n"));
      (0, globalThis.__bigBrainModules.progressAction)(box, "Console and code checks finished", "", note);
    }
    globalThis.__bigBrainModules.verificationInProgress = false;
  }
  return best;
};

globalThis.__bigBrainModules.rerunActiveChecks = async function rerunActiveChecks() {
  const cv = (0, globalThis.__bigBrainModules.getC)(globalThis.__bigBrainModules.activeId); if (!(0, globalThis.__bigBrainModules.isVerifiableCode)(cv) || globalThis.__bigBrainModules.busy || globalThis.__bigBrainModules.verificationInProgress) return;
  (0, globalThis.__bigBrainModules.setBusy)(true); (0, globalThis.__bigBrainModules.setDevPanel)(true); (0, globalThis.__bigBrainModules.devClear)(); (0, globalThis.__bigBrainModules.devSetStatus)("Checking completed code…");
  try {
    const result = await (0, globalThis.__bigBrainModules.diagnoseCanvas)(cv); cv.lastDiagnostics = result;
    const bh = (0, globalThis.__bigBrainModules.isHtmlCanvas)(cv) && cv.complete ? await (0, globalThis.__bigBrainModules.behaviourCheck)(cv) : null;
    cv.verifyStatus = result.errors.length || result.timedOut || (bh && bh.errors.some(x => !x.fromStatic)) ? "issues" : "verified";
    (0, globalThis.__bigBrainModules.updateCard)(cv); (0, globalThis.__bigBrainModules.showDiagnosticSummary)(result); (0, globalThis.__bigBrainModules.devSetStatus)(cv.verifyStatus === "issues" ? "Needs review" : "Verified");
  } catch (e) { (0, globalThis.__bigBrainModules.devAdd)("error", "Checks could not finish: " + e.message); (0, globalThis.__bigBrainModules.devSetStatus)("Check failed"); }
  finally { (0, globalThis.__bigBrainModules.setBusy)(false); }
};

globalThis.__bigBrainModules.manualFixActive = async function manualFixActive() {
  const cv = (0, globalThis.__bigBrainModules.getC)(globalThis.__bigBrainModules.activeId); if (!(0, globalThis.__bigBrainModules.isVerifiableCode)(cv) || !cv.lastDiagnostics || cv.lastDiagnostics.timedOut || !cv.lastDiagnostics.errors.length || globalThis.__bigBrainModules.busy || globalThis.__bigBrainModules.verificationInProgress) return;
  const request = cv.lastPrompt || "Review and correct this generated file.";
  globalThis.__bigBrainModules.stopFlag = false; (0, globalThis.__bigBrainModules.setBusy)(true);
  try { await (0, globalThis.__bigBrainModules.verifyAndRepair)(cv, request, null, 4); }
  finally { (0, globalThis.__bigBrainModules.setBusy)(false); }
};

globalThis.__bigBrainModules.updateChip = function updateChip() {
  const c = (0, globalThis.__bigBrainModules.getC)(globalThis.__bigBrainModules.target);
  (0, globalThis.__bigBrainModules.$)("chip").style.display = c ? "flex" : "none";
  if (c) (0, globalThis.__bigBrainModules.$)("chip").querySelector("span").textContent = "Editing #" + c.id + " " + c.name + " — your next message changes only this canvas";
  (0, globalThis.__bigBrainModules.$)("in").placeholder = c ? "Describe the change to make…" : "Write a message…";
  (0, globalThis.__bigBrainModules.$)("editbtn").classList.toggle("on", globalThis.__bigBrainModules.target != null && globalThis.__bigBrainModules.target === globalThis.__bigBrainModules.activeId);
};
