/* Python execution, calculator, and web search integrations. */
/* ---------- Python in the browser (Pyodide) ---------- */
// The model is small and has no native tool calling, so the tool is a text protocol:
// it writes ONE python code block -> the page runs it in a Pyodide worker -> the output goes back to the model -> it answers.
// Temp files live in Pyodide's in-memory filesystem at /mnt/data (they vanish when the page reloads or Python is restarted).
globalThis.__bigBrainModules.PY_STEPS = 5;
globalThis.__bigBrainModules.PY_IMG = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml" };
globalThis.__bigBrainModules.pyOn = true;                 // always available: route() decides per request whether Python is needed
globalThis.__bigBrainModules.PY_SYSTEM = "You can RUN Python in the user's browser (Pyodide). First understand the complete request and relevant conversation, including whether the user means an attachment, a prior assistant answer, or a new topic. Use Python when execution is needed for exact calculation, counting, analysis, or file work; otherwise answer directly. Keep the operation focused on the user's requested result. For ordinary and very large arithmetic, calculate exactly and return the result; do not claim the number is too large to handle. Show derivation only if requested or useful. Use the minimum context needed: search a relevant file for surrounding passages when a question concerns a topic, and let Python read the full selected source for exact counts or whole-file operations instead of feeding all file text into the model. Attached originals are copied into /mnt/data; extracted text companions for images, PDFs, and Office documents are named <filename>.extracted.txt. Use the appropriate original or companion and print the requested result. For calculations, data analysis, file inspection, or file creation, first write one or two short plain sentences saying what you are about to do and why (the user sees this as your thinking), then reply with exactly ONE " + globalThis.__bigBrainModules.FENCE + "python code block and nothing after it. If asked to show file contents, actually read and print the requested contents; never claim you cannot see an attached file when it is listed. If asked to diagnose or fix a file, inspect it first, make only requested corrections, save the corrected copy under a new filename, and report what changed. Do not imply the original was overwritten. Save files in /mnt/data. Use print() to show results. Python has no general internet access. When you get 'Output:', compare it with the request; if complete, answer plainly using the actual output; if more work is needed, send one distinct new Python block. Never invent results or claim Python could not handle ordinary arithmetic. The standard library and supported packages such as numpy, pandas, scipy and matplotlib are available when supported by this Pyodide build; do not claim arbitrary packages work. For Word and PDF requests, the companion notes below describe available document libraries and constraints; use them when appropriate rather than refusing supported tasks. For attached file work, use built-in helpers (view, outline, find, edit_lines, replace_text, edit_section); do not write custom parsers to locate code edits. Keep code focused and complete, and ask only when the source or requested operation is genuinely unclear.";
globalThis.__bigBrainModules.PY_PDF_CREATE_RULES = "For this task, first understand and preserve the complete PDF request, then create the file. For a new PDF, use the built-in pdf_make(path, content, title=..., page_size=..., reserve_after_heading=..., blank_after=..., expected_pages=...) helper; do not improvise ReportLab APIs or read a nonexistent input file. Put the actual requested content in content as Markdown-style text (headings use #, paragraphs are separated by blank lines, bullets use -). Set expected_pages when the user specifies a page count, and use reserve_after_heading/blank_after when they request writing space. pdf_make saves the PDF, reopens it with pypdf, checks page count, and prints PDF_CREATED with the exact filename, byte size, and actual page count. Do not switch to DOCX or give a DOCX file a .pdf extension. On every retry, continue this same request and fix the reported issue without changing the content or layout requirements.";

globalThis.__bigBrainModules.PY_PRELUDE = String.raw`import os, re, zipfile
from xml.sax.saxutils import escape as _x
_D = "/mnt/data"
def _p(f): return f if f.startswith("/") else os.path.join(_D, f)
def _rd(f): return open(_p(f), encoding="utf-8", errors="replace").read()
def _lines(f): return _rd(f).split("\n")
def _save(f, L, out=None):
    t = _p(out or f); os.makedirs(os.path.dirname(t), exist_ok=True)
    open(t, "w", encoding="utf-8", newline="\n").write("\n".join(L)); return t

# ---------- text / code files: view, find, edit by line or section ----------
def view(path, start=1, end=None):
    L = _lines(path); end = min(end or len(L), len(L))
    for i in range(max(1, start), end + 1): print("%4d| %s" % (i, L[i - 1]))
    print("(%d lines in %s)" % (len(L), path))
_SEC = re.compile(r"^\s*(#{1,6}\s.+|<h[1-6][^>]*>|<(section|header|footer|nav|main|article|style|script)\b|(async\s+)?def\s+\w+|class\s+\w+|(async\s+)?function\s+\w+|[.#a-zA-Z][^{;()]*\{\s*$)", re.I)
def outline(path):
    for i, l in enumerate(_lines(path), 1):
        if _SEC.match(l): print("%4d| %s" % (i, l.strip()[:90]))
def find(path, text, regex=False):
    r = re.compile(text if regex else re.escape(text), re.I); n = 0
    for i, l in enumerate(_lines(path), 1):
        if r.search(l): print("%4d| %s" % (i, l.strip()[:120])); n += 1
    print("%d match(es)" % n)
def edit_lines(path, start, end, new_text, out=None):
    L = _lines(path); L[start - 1:end] = new_text.split("\n") if new_text != "" else []
    t = _save(path, L, out); print("replaced lines %d-%d, saved %s" % (start, end, t)); view(out or path, max(1, start - 1), start + new_text.count("\n") + 1)
def insert_lines(path, after, new_text, out=None):
    L = _lines(path); L[after:after] = new_text.split("\n"); print("inserted after line %d, saved %s" % (after, _save(path, L, out)))
def delete_lines(path, start, end=None, out=None): edit_lines(path, start, end or start, "", out)
def replace_text(path, old, new, out=None, count=0):
    s = _rd(path); n = s.count(old)
    if not n: print("NOT FOUND:", old[:80]); return 0
    _save(path, [s.replace(old, new, count or -1)], out); print("replaced %d of %d occurrence(s)" % (count or n, n)); return n
def section_range(path, name):
    L = _lines(path); name = name.lower(); st = None
    for i, l in enumerate(L):
        if _SEC.match(l) and name in l.lower(): st = i; break
    if st is None: print("section not found:", name); return None
    ind = lambda s: len(s) - len(s.lstrip()); h = lambda s: len(s) - len(s.lstrip("#")) if s.startswith("#") else 0
    lv = len(L[st]) - len(L[st].lstrip("#")) if L[st].startswith("#") else 0; en = len(L)
    for j in range(st + 1, len(L)):
        if _SEC.match(L[j]) and ((lv and L[j].startswith("#") and (len(L[j]) - len(L[j].lstrip("#"))) <= lv) or (not lv and ind(L[j]) <= ind(L[st]))): en = j; break
    return st + 1, en
def edit_section(path, name, new_text, out=None):
    r = section_range(path, name)
    if r: print("section '%s' = lines %d-%d" % (name, r[0], r[1])); edit_lines(path, r[0], r[1], new_text, out)

# ---------- Word (.docx): make, read, edit  (no libraries needed) ----------
_W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
def _runs(t):
    o = "".join('<w:r>%s<w:t xml:space="preserve">%s</w:t></w:r>' % ("<w:rPr><w:b/></w:rPr>" if i % 2 else "", _x(s)) for i, s in enumerate(re.split(r"\*\*", str(t))) if s)
    return o or "<w:r><w:t/></w:r>"
def _para(t, style=None, num=None):
    pp = ('<w:pStyle w:val="%s"/>' % style if style else "") + ('<w:numPr><w:ilvl w:val="0"/><w:numId w:val="%d"/></w:numPr>' % num if num else "")
    return "<w:p>%s%s</w:p>" % ("<w:pPr>%s</w:pPr>" % pp if pp else "", _runs(t))
def _md_blocks(s):
    B, tb = [], []
    for l in s.split("\n"):
        l = l.rstrip()
        if l.startswith("|"):
            if not re.match(r"^\|[\s:|-]+\|?$", l): tb.append([c.strip() for c in l.strip("|").split("|")])
            continue
        if tb: B.append(("table", tb)); tb = []
        m = re.match(r"^(#{1,3})\s+(.*)", l)
        if m: B.append(("h%d" % len(m.group(1)), m.group(2)))
        elif re.match(r"^[-*]\s+", l): B.append(("bullets", [re.sub(r"^[-*]\s+", "", l)]))
        elif re.match(r"^\d+[.)]\s+", l): B.append(("numbered", [re.sub(r"^\d+[.)]\s+", "", l)]))
        elif l == "---": B.append(("pagebreak",))
        elif l.strip(): B.append(("p", l))
    if tb: B.append(("table", tb))
    M = []
    for b in B:
        if M and b[0] in ("bullets", "numbered") and M[-1][0] == b[0]: M[-1] = (b[0], M[-1][1] + b[1])
        else: M.append(b)
    return M
def docx_make(path, content, title=None):
    """content = markdown-style text (# H1, ## H2, - bullet, 1. item, | table |, **bold**, --- page break) OR a list of blocks."""
    B = _md_blocks(content) if isinstance(content, str) else [("p", b) if isinstance(b, str) else b for b in content]
    if title: B.insert(0, ("title", title))
    body, nums = [], [0]
    for b in B:
        k = b[0]
        if k in ("title", "h1", "h2", "h3"): body.append(_para(b[1], {"title": "Title", "h1": "Heading1", "h2": "Heading2", "h3": "Heading3"}[k]))
        elif k == "p": body.append(_para(b[1]))
        elif k == "bullets": body += [_para(i, "ListParagraph", 1) for i in b[1]]
        elif k == "numbered": nums.append(len(nums) + 1); body += [_para(i, "ListParagraph", nums[-1] + 1) for i in b[1]]
        elif k == "pagebreak": body.append('<w:p><w:r><w:br w:type="page"/></w:r></w:p>')
        elif k == "table":
            rows = "".join("<w:tr>%s</w:tr>" % "".join('<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/></w:tcPr>%s</w:tc>' % _para(("**%s**" % c) if ri == 0 else c) for c in r) for ri, r in enumerate(b[1]))
            body.append('<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>%s</w:tblBorders></w:tblPr>%s</w:tbl><w:p/>' % ("".join('<w:%s w:val="single" w:sz="4" w:color="808080"/>' % s for s in ("top", "left", "bottom", "right", "insideH", "insideV")), rows))
    st = "".join('<w:style w:type="paragraph" w:styleId="%s"><w:name w:val="%s"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/></w:pPr><w:rPr><w:b/><w:sz w:val="%d"/></w:rPr></w:style>' % (i, n, z) for i, n, z in (("Title", "Title", 52), ("Heading1", "heading 1", 36), ("Heading2", "heading 2", 30), ("Heading3", "heading 3", 26)))
    st = '<w:styles %s><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>%s<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:pPr><w:ind w:left="720"/></w:pPr></w:style></w:styles>' % (_W, st)
    lv = lambda f, t: '<w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="%s"/><w:lvlText w:val="%s"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl>' % (f, t)
    nm = '<w:numbering %s><w:abstractNum w:abstractNumId="0">%s</w:abstractNum><w:abstractNum w:abstractNumId="1">%s</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>%s</w:numbering>' % (_W, lv("bullet", "&#8226;"), lv("decimal", "%1."), "".join('<w:num w:numId="%d"><w:abstractNumId w:val="1"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>' % (n + 1) for n in nums[1:]))
    ct = '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/></Types>'
    R = lambda t, n, f: '<Relationship Id="%s" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/%s" Target="%s"/>' % (t, n, f)
    RS = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">%s</Relationships>'
    doc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document %s><w:body>%s<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>' % (_W, "".join(body))
    t = _p(path); os.makedirs(os.path.dirname(t), exist_ok=True)
    with zipfile.ZipFile(t, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", ct); z.writestr("_rels/.rels", RS % R("rId1", "officeDocument", "word/document.xml"))
        z.writestr("word/_rels/document.xml.rels", RS % (R("rId1", "styles", "styles.xml") + R("rId2", "numbering", "numbering.xml")))
        z.writestr("word/document.xml", doc); z.writestr("word/styles.xml", st); z.writestr("word/numbering.xml", nm)
    print("created", t)
def pdf_make(path, content, title=None, page_size="letter", reserve_after_heading=None, blank_after=0, expected_pages=None):
    """Create and verify a real PDF. content accepts Markdown-style headings, paragraphs, bullets, numbered items, tables, and --- page breaks."""
    from reportlab.lib.pagesizes import letter, A4, legal
    from reportlab.lib import colors
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, PageBreak, Table, TableStyle, ListFlowable, ListItem
    from pypdf import PdfReader
    if isinstance(content, str): blocks = _md_blocks(content)
    else: blocks = [("p", str(b)) if isinstance(b, str) else b for b in content]
    if title:
        if blocks and blocks[0][0] in ("h1", "h2", "h3") and str(blocks[0][1]).strip().casefold() == str(title).strip().casefold(): blocks.pop(0)
        blocks.insert(0, ("title", str(title)))
    if not blocks: raise ValueError("PDF content is empty")
    sizes = {"letter": letter, "a4": A4, "legal": legal}
    ps = sizes.get(str(page_size).lower())
    if not ps: raise ValueError("page_size must be letter, A4, or legal")
    t = _p(path); os.makedirs(os.path.dirname(t), exist_ok=True)
    styles = getSampleStyleSheet()
    styles.add(ParagraphStyle(name="PDFTitle", parent=styles["Title"], fontName="Helvetica-Bold", fontSize=22, leading=27, spaceAfter=22, textColor=colors.HexColor("#1F2937")))
    styles.add(ParagraphStyle(name="PDFH1", parent=styles["Heading1"], fontName="Helvetica-Bold", fontSize=16, leading=20, spaceBefore=12, spaceAfter=8, textColor=colors.HexColor("#1F2937"), keepWithNext=True))
    styles.add(ParagraphStyle(name="PDFH2", parent=styles["Heading2"], fontName="Helvetica-Bold", fontSize=13, leading=17, spaceBefore=10, spaceAfter=6, textColor=colors.HexColor("#1F2937"), keepWithNext=True))
    styles.add(ParagraphStyle(name="PDFBody", parent=styles["BodyText"], fontName="Helvetica", fontSize=11, leading=16, spaceAfter=10, textColor=colors.HexColor("#222222")))
    def markup(value):
        s = _x(str(value)).replace("\n", "<br/>")
        return re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", s)
    story = []
    for block in blocks:
        kind = block[0]; value = block[1] if len(block) > 1 else ""
        if kind == "title": story.append(Paragraph(markup(value), styles["PDFTitle"]))
        elif kind in ("h1", "h2", "h3"): story.append(Paragraph(markup(value), styles["PDFH1" if kind == "h1" else "PDFH2"]))
        elif kind == "p": story.append(Paragraph(markup(value), styles["PDFBody"]))
        elif kind in ("bullets", "numbered"):
            items = [ListItem(Paragraph(markup(item), styles["PDFBody"])) for item in value]
            story.append(ListFlowable(items, bulletType="bullet" if kind == "bullets" else "1", leftIndent=22, bulletFontName="Helvetica", bulletFontSize=9))
            story.append(Spacer(1, 6))
        elif kind == "table":
            cells = [[Paragraph(markup(cell), styles["PDFBody"]) for cell in row] for row in value]
            table = Table(cells, repeatRows=1, hAlign="LEFT")
            table.setStyle(TableStyle([("GRID", (0,0), (-1,-1), .5, colors.HexColor("#CBD5E1")), ("BACKGROUND", (0,0), (-1,0), colors.HexColor("#E2E8F0")), ("VALIGN", (0,0), (-1,-1), "TOP"), ("LEFTPADDING", (0,0), (-1,-1), 7), ("RIGHTPADDING", (0,0), (-1,-1), 7)]))
            story.append(table); story.append(Spacer(1, 10))
        elif kind == "pagebreak": story.append(PageBreak())
        elif kind == "spacer": story.append(Spacer(1, max(0, float(value))))
        if reserve_after_heading and kind in ("title", "h1", "h2", "h3") and str(value).strip().casefold() == str(reserve_after_heading).strip().casefold():
            story.append(Spacer(1, max(0, float(blank_after))))
    doc = SimpleDocTemplate(t, pagesize=ps, rightMargin=54, leftMargin=54, topMargin=54, bottomMargin=54, title=str(title or ""))
    doc.build(story)
    if not os.path.isfile(t) or os.path.getsize(t) <= 8: raise IOError("PDF output was not saved correctly")
    reader = PdfReader(t); pages = len(reader.pages); size = os.path.getsize(t)
    if expected_pages is not None and pages != int(expected_pages): raise ValueError("Expected %s page(s), but the saved PDF has %s. Adjust the content or layout and rebuild." % (expected_pages, pages))
    print("PDF_CREATED: %s | bytes=%d | pages=%d" % (t, size, pages))
    return t
def _office_paras(path):
    z = zipfile.ZipFile(_p(path)); is_p = path.lower().endswith(".pptx")
    names = sorted([n for n in z.namelist() if re.match(r"ppt/slides/slide\d+\.xml$", n)], key=lambda n: int(re.findall(r"\d+", n)[0])) if is_p else ["word/document.xml"]
    return z, names, is_p
def office_read(path):
    """Print a .docx (one numbered line per paragraph) or .pptx (numbered lines per slide)."""
    z, names, is_p = _office_paras(path); n = 0
    for nm in names:
        if is_p: print("--- slide %s ---" % re.findall(r"\d+", nm)[0])
        for p in re.findall(r"<(?:w|a):p[ >].*?</(?:w|a):p>", z.read(nm).decode("utf8"), re.S):
            n += 1; print("%4d| %s" % (n, "".join(re.findall(r"<(?:w|a):t[^>]*>([^<]*)<", p)).replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">")))
def office_edit(path, edits, out=None):
    """edits = {line_number: new text} (numbers from office_read) or [(old, new), ...] text replacements. Saves to out (default: overwrite)."""
    z, names, is_p = _office_paras(path); store = {n: z.read(n) for n in z.namelist()}; n = 0; done = 0
    for nm in names:
        def fix(m):
            nonlocal n, done
            n += 1; p = m.group(0); old = "".join(re.findall(r"<(?:w|a):t[^>]*>([^<]*)<", p)); new = None
            if isinstance(edits, dict) and n in edits: new = _x(str(edits[n]))
            elif not isinstance(edits, dict):
                cur = old
                for a, b in edits: cur = cur.replace(_x(a), _x(b))
                if cur != old: new = cur
            if new is None: return p
            done += 1; first = [True]
            def t(mm):
                if first[0]: first[0] = False; return mm.group(1) + new + mm.group(3)
                return mm.group(1) + mm.group(3)
            return re.sub(r"(<(?:w|a):t[^>]*>)([^<]*)(<)", t, p)
        store[nm] = re.sub(r"<(?:w|a):p[ >].*?</(?:w|a):p>", fix, store[nm].decode("utf8"), flags=re.S).encode("utf8")
    t = _p(out or path)
    with zipfile.ZipFile(t, "w", zipfile.ZIP_DEFLATED) as zo:
        for k, v in store.items(): zo.writestr(k, v)
    print("edited %d paragraph(s), saved %s" % (done, t))

# ---------- PowerPoint (.pptx): make (no libraries needed) ----------
def pptx_make(path, slides):
    """slides = markdown text ('# Slide title' starts a slide, '- point' bullets) OR a list of {'title':..., 'bullets':[...]}."""
    if isinstance(slides, str):
        S = []
        for l in slides.split("\n"):
            l = l.rstrip()
            if re.match(r"^#{1,2}\s", l): S.append({"title": re.sub(r"^#+\s*", "", l), "bullets": [], "notes": ""})
            elif S and l.startswith(">"): S[-1]["notes"] += l.lstrip("> ") + " "
            elif S and l.strip(): S[-1]["bullets"].append(re.sub(r"^[-*]\s+", "", l.strip()))
        slides = S
    NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"'
    H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    RS = H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">%s</Relationships>'
    R = lambda i, t, f: '<Relationship Id="rId%d" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/%s" Target="%s"/>' % (i, t, f)
    xf = lambda x, y, w, h: '<a:xfrm><a:off x="%d" y="%d"/><a:ext cx="%d" cy="%d"/></a:xfrm>' % (x, y, w, h)
    grp = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>'
    ph = lambda i, nm, typ, geo, body: '<p:sp><p:nvSpPr><p:cNvPr id="%d" name="%s"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph %s/></p:nvPr></p:nvSpPr><p:spPr>%s</p:spPr><p:txBody><a:bodyPr/><a:lstStyle/>%s</p:txBody></p:sp>' % (i, nm, typ, geo, body)
    T, B = xf(609600, 365760, 10972800, 1143000), xf(609600, 1600200, 10972800, 4525963)
    para = lambda t, e="": "<a:p>%s<a:r><a:rPr lang=\"en-US\"/><a:t>%s</a:t></a:r></a:p>" % (e, _x(t))
    ths = "".join('<a:%s><a:srgbClr val="%s"/></a:%s>' % (n, c, n) for n, c in (("dk2", "1F2937"), ("lt2", "F3F4F6"), ("accent1", "2563EB"), ("accent2", "16A34A"), ("accent3", "F59E0B"), ("accent4", "DC2626"), ("accent5", "7C3AED"), ("accent6", "0891B2"), ("hlink", "2563EB"), ("folHlink", "7C3AED")))
    fl = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'; ln = '<a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>'
    theme = H + '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Office"><a:themeElements><a:clrScheme name="Office"><a:dk1><a:srgbClr val="111827"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>%s</a:clrScheme><a:fontScheme name="Office"><a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="Office"><a:fillStyleLst>%s%s%s</a:fillStyleLst><a:lnStyleLst>%s%s%s</a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst>%s%s%s</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>' % (ths, fl, fl, fl, ln, ln, ln, fl, fl, fl)
    lst = lambda sz, b="": '<a:lvl1pPr marL="%d" indent="%d">%s<a:defRPr sz="%d" b="%d"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill></a:defRPr></a:lvl1pPr>' % ((342900, -342900, '<a:buChar char="&#8226;"/>', sz, 0) if b else (0, 0, "<a:buNone/>", sz, 1))
    master = H + '<p:sldMaster %s><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>%s%s%s</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle>%s</p:titleStyle><p:bodyStyle>%s</p:bodyStyle><p:otherStyle><a:lvl1pPr><a:defRPr sz="1800"/></a:lvl1pPr></p:otherStyle></p:txStyles></p:sldMaster>' % (NS, grp, ph(2, "Title", 'type="title"', xf(609600, 365760, 10972800, 1143000), "<a:p><a:endParaRPr lang=\"en-US\"/></a:p>"), ph(3, "Body", 'type="body" idx="1"', xf(609600, 1600200, 10972800, 4525963), "<a:p><a:endParaRPr lang=\"en-US\"/></a:p>"), lst(4000), lst(2400, 1))
    layout = H + '<p:sldLayout %s type="obj"><p:cSld name="Title and Content"><p:spTree>%s%s%s</p:spTree></p:cSld></p:sldLayout>' % (NS, grp, ph(2, "Title", 'type="title"', "", "<a:p><a:endParaRPr lang=\"en-US\"/></a:p>"), ph(3, "Body", 'idx="1"', "", "<a:p><a:endParaRPr lang=\"en-US\"/></a:p>"))
    n = len(slides); ct = H + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>%s</Types>' % "".join('<Override PartName="/ppt/slides/slide%d.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>' % (i + 1) for i in range(n))
    pres = H + '<p:presentation %s><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>%s</p:sldIdLst><p:sldSz cx="12192000" cy="6858000"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>' % (NS, "".join('<p:sldId id="%d" r:id="rId%d"/>' % (256 + i, i + 2) for i in range(n)))
    t = _p(path); os.makedirs(os.path.dirname(t), exist_ok=True)
    with zipfile.ZipFile(t, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", ct); z.writestr("_rels/.rels", RS % R(1, "officeDocument", "ppt/presentation.xml"))
        z.writestr("ppt/presentation.xml", pres); z.writestr("ppt/_rels/presentation.xml.rels", RS % (R(1, "slideMaster", "slideMasters/slideMaster1.xml") + "".join(R(i + 2, "slide", "slides/slide%d.xml" % (i + 1)) for i in range(n)) + R(n + 2, "theme", "theme/theme1.xml")))
        z.writestr("ppt/slideMasters/slideMaster1.xml", master); z.writestr("ppt/slideMasters/_rels/slideMaster1.xml.rels", RS % (R(1, "slideLayout", "../slideLayouts/slideLayout1.xml") + R(2, "theme", "../theme/theme1.xml")))
        z.writestr("ppt/slideLayouts/slideLayout1.xml", layout); z.writestr("ppt/slideLayouts/_rels/slideLayout1.xml.rels", RS % R(1, "slideMaster", "../slideMasters/slideMaster1.xml")); z.writestr("ppt/theme/theme1.xml", theme)
        for i, s in enumerate(slides):
            bl = s.get("bullets") or []; body = "".join(para(b) for b in bl) or "<a:p><a:endParaRPr lang=\"en-US\"/></a:p>"
            sh = ph(2, "Title", 'type="title"', T, para(s.get("title", ""))) + (ph(3, "Content", 'idx="1"', B, body) if bl else "")
            z.writestr("ppt/slides/slide%d.xml" % (i + 1), H + '<p:sld %s><p:cSld><p:spTree>%s%s</p:spTree></p:cSld></p:sld>' % (NS, grp, sh))
            z.writestr("ppt/slides/_rels/slide%d.xml.rels" % (i + 1), RS % R(1, "slideLayout", "../slideLayouts/slideLayout1.xml"))
    print("created %s (%d slides)" % (t, n))
`;
globalThis.__bigBrainModules.PY_HELP_DOC = `Python document and PDF capabilities (paths are in /mnt/data; packages install on first use and need an internet connection):

WORD (.docx): use python-docx (from docx import Document) as the normal creation and editing path. For a create request, write the actual requested content into the document; do not merely describe a plan, invent a generate_text() API, or return only a .txt file. Do not search the web unless outside facts are needed for the requested content. Use a complete, readable document structure: title, useful headings, paragraphs, and lists or tables only when they suit the material. Apply requested styling to actual Word runs/paragraphs: bold with run.bold=True, italics with run.italic=True, font name/size/color via run.font, alignment via paragraph.alignment, paragraph spacing/indents/line spacing via paragraph_format. Set page size, orientation, and margins on section properties. Use named styles for consistent headings and body text; add headers/footers and page numbers when requested or useful. Use sensible professional defaults when optional choices are omitted. For exact word-count constraints, draft the text first, count its words in Python, revise until it meets the count, then put that exact text in the document and verify the saved DOCX by reopening it. Save the requested .docx and print the exact filename so it appears as a download.

Quick formatting pattern:
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
doc = Document()
section = doc.sections[0]
section.top_margin = section.bottom_margin = Inches(0.75)
normal = doc.styles['Normal']
normal.font.name = 'Aptos'
normal.font.size = Pt(11)
normal.paragraph_format.line_spacing = 1.15
normal.paragraph_format.space_after = Pt(6)
title = doc.add_heading('Document title', 0)
title.alignment = WD_ALIGN_PARAGRAPH.CENTER
p = doc.add_paragraph()
r = p.add_run('Emphasized words')
r.bold = True
r.italic = True
r.font.color.rgb = RGBColor(31, 78, 121)
doc.save('/mnt/data/document.docx')

python-docx supports paragraphs, headings, styles, tables, images, sections, page setup, headers, footers, and comments. To create .dotx, update the package content type as well as the extension. Footnotes, table of contents, page-number fields, and tracked changes need OOXML; tracked changes have no high-level python-docx API. Inspect existing documents first and preserve unrelated content; save edited copies under a new name unless overwrite is requested. DOCX layout and comments may be lost in conversions to formats that do not represent them.

PDF: For new PDFs, prefer the built-in pdf_make(path, content, title=None, page_size="letter", reserve_after_heading=None, blank_after=0, expected_pages=None) helper. It lays out Markdown-style content, writes a real PDF, reopens it with pypdf, checks requested page counts, and prints the saved filename, byte size, and page count. Do not invent ReportLab APIs or merely print PDF bytes. For edits to an existing PDF, use pypdf to read the explicitly selected source, preserve its existing pages/content, add requested overlays with ReportLab only when needed, write to a new output path, then reopen and verify the saved copy. Never try to crack or bypass a password. Use pdfplumber for layout-aware text and table extraction where it works. Uploaded PDF scans are OCRed by the browser PDF.js/Tesseract attachment reader (up to 30 pages); Python can read the extracted-text companion. A native Word layout engine is not installed, so DOCX-to-PDF and PDF-to-DOCX require reconstruction and may lose layout or features; do not claim pixel-perfect conversion. Complex forms, scanned pages, unusual encryption, and malformed PDFs may need manual review.

Common imports: from pypdf import PdfReader, PdfWriter; from reportlab.pdfgen import canvas; from reportlab.platypus import SimpleDocTemplate, Paragraph, Table; import pdfplumber; from docx import Document. The worker installs supported packages when imports or built-in document helpers require them. Save every requested output under /mnt/data and print its exact filename so it appears as a download. Package download is a first-use cost, so reuse loaded packages during the session. Never claim a feature worked unless the code ran successfully. Built-in helpers remain available: view, outline, find, edit_lines, insert_lines, delete_lines, replace_text, edit_section, docx_make, pdf_make, office_read, office_edit, and pptx_make.`;

globalThis.__bigBrainModules.PY = {
  w: null, seq: 0, ready: false, pending: new Map(), uploads: new Map(), sent: new Set(), known: new Map(),
  start() {
    if (this.w) return;
    const url = URL.createObjectURL(new Blob(["(" + globalThis.__bigBrainModules.pyWorkerMain.toString() + ")()"], { type: "text/javascript" }));
    this.w = new Worker(url);
    this.w.onmessage = e => { const m = e.data, p = this.pending.get(m.id); if (!p) return; this.pending.delete(m.id); m.type === "error" ? p.rej(new Error(m.message)) : p.res(m); };
    this.w.onerror = e => this.cancel(e.message || "The Python worker crashed (could not load Pyodide?)");
  },
  call(msg, transfer) { this.start(); return new Promise((res, rej) => { const id = ++this.seq; this.pending.set(id, { res, rej }); this.w.postMessage({ ...msg, id }, transfer || []); }); },
  mount(name, file) { this.uploads.set(name, file); this.sent.delete(name); },     // files you attach are copied into /mnt/data on the next run
  async ensure() { if (this.ready) return; (0, globalThis.__bigBrainModules.status)("loading Python (first time takes a few seconds)…"); await this.call({ type: "init", prelude: this.prelude || globalThis.__bigBrainModules.PY_PRELUDE }); this.ready = true; },
  async run(code, timeoutMs = 120000) {
    await this.ensure();
    const uploads = [];
    for (const [name, file] of this.uploads) if (!this.sent.has(name)) { uploads.push({ name: name.replace(/[\\/]/g, "_"), buf: await file.arrayBuffer() }); this.sent.add(name); }
    const timer = setTimeout(() => this.cancel("Timed out after " + Math.round(timeoutMs / 1000) + " s, so Python was restarted and its temporary files were cleared."), timeoutMs);
    try {
      const r = await this.call({ type: "run", code, uploads }, uploads.map(u => u.buf));
      const before = this.known, up = new Set(uploads.map(u => u.name)), sig = f => f.size + ":" + f.mtime;
      this.known = new Map(r.files.map(f => [f.path, sig(f)]));
      r.changed = r.files.filter(f => !up.has(f.path) && before.get(f.path) !== sig(f));
      return r;
    } finally { clearTimeout(timer); }
  },
  async read(path) { return (await this.call({ type: "read", path })).buf; },
  cancel(reason) {
    if (this.w) this.w.terminate();
    this.w = null; this.ready = false; this.sent = new Set(); this.known = new Map();
    for (const p of this.pending.values()) p.rej(new Error(reason || "Stopped"));
    this.pending.clear();
  }
};

globalThis.__bigBrainModules.fmtSize = n => n < 1024 ? n + " B" : n < 1048576 ? (n / 1024).toFixed(1) + " KB" : (n / 1048576).toFixed(1) + " MB";
globalThis.__bigBrainModules.clip = (s, n = 3000) => s.length > n ? s.slice(0, n) + "\n…(" + (s.length - n) + " more characters cut)" : s;




globalThis.__bigBrainModules.TEXTF = f => f.kind === "text" || f.kind === "pdf" || f.kind === "audio" && !!f.extractedText || !!(f.extractedText || f.text) && ["image", "zip"].includes(f.kind) || (!f.kind && /^(txt|md|html?|css|js|json|py|csv|xml|svg|ts|tsx|jsx|ya?ml)$/.test(f.ext || ""));
globalThis.__bigBrainModules.DATA_ANALYST_RULES = "For spreadsheet and delimited-data tasks, inspect the complete selected CSV/TSV/XLSX file in Python where possible instead of relying on excerpts. State row/column counts, missing values, duplicates, and numeric summaries only when relevant. Validate cleaned transformations and save output as a new downloadable file without altering the original. Use pandas/matplotlib only when installed. If XLSX reading libraries are unavailable, use the provided extracted-text companion and disclose that workbook formatting/formulas may not be preserved.";
globalThis.__bigBrainModules.TOOL_INTENT_RULES = "Tool routing details: when an attached CSV/TSV/XLSX is being analyzed, cleaned, calculated, charted, or compared, choose PYODIDE and FILES: YES so Python reads the actual file. For an explicit web research task that also asks about relevant uploaded material, choose SEARCH and FILES: YES; keep web and file evidence distinct. When research is a prerequisite to a requested PDF, Word file, presentation, or code artifact, choose that artifact's builder as INTENT and set RESEARCH: YES with a focused QUERY, so the app researches first and then builds the requested deliverable. Use the available tools in sequence when the user requested a combined outcome; do not stop after only the first part. Ordinary translation, proofreading, rewriting, summarizing, and tone adaptation are writing tasks; preserve the requested language and meaning, and use a selected file only when the request refers to it. Never search for a writing task unless the user also asks for facts or current research.";
globalThis.__bigBrainModules.FILE_WEB_RESEARCH_RULES = "When relevant uploaded files accompany web research, answer the combined question from both evidence sets. Cite web claims with their numbered source citations and file claims with the exact uploaded filename. Keep these evidence types distinct, compare matching claims directly, state conflicts and unsupported details, and never use a file to assert an external fact it does not establish. If web pages are unavailable, say so and answer only what the uploaded files support.";
globalThis.__bigBrainModules.WRITING_TOOL_SYSTEM = "You are a careful writing and language assistant. Understand the whole request and its context before writing. Return only the finished requested text, except for a concise clarification when essential information is missing. Preserve the user's meaning, facts, names, language, and requested tone. Translation must use the requested target language and retain tone; proofreading corrects mechanics without rewriting meaning; rewriting adapts only the requested style or audience; summaries keep key claims and uncertainty. Do not invent details or expose hidden reasoning.";
globalThis.__bigBrainModules.SEC_JS = /^\s*(#{1,6}\s.+|<h[1-6][^>]*>|<(section|header|footer|nav|main|article|style|script)\b|(async\s+)?def\s+\w+|class\s+\w+|(async\s+)?function\s+\w+|[.#a-zA-Z][^{;()]*\{\s*$)/i;
globalThis.__bigBrainModules.pyName = f => f.name.replace(/[\\/]/g, "_");











/* ---------- Calculator: a separate Python interface (own worker) ---------- */
globalThis.__bigBrainModules.CALC_PRELUDE = "import math, statistics\nfrom fractions import Fraction\nfrom decimal import Decimal, ROUND_HALF_UP\ndef rnd(x, dp=0):\n    return float(Decimal(str(x)).quantize(Decimal(1).scaleb(-dp), rounding=ROUND_HALF_UP))\n";
globalThis.__bigBrainModules.CALC = Object.assign(Object.create(globalThis.__bigBrainModules.PY), { w: null, seq: 0, ready: false, pending: new Map(), uploads: new Map(), sent: new Set(), known: new Map(), prelude: globalThis.__bigBrainModules.CALC_PRELUDE });
globalThis.__bigBrainModules.CALC_SYSTEM = "You are the browser Python calculator. Read the whole request and compute exactly what it asks. Plain arithmetic should use one short Python block, run once, and print the result. Python integers have arbitrary precision; number size alone is never a reason to refuse. Do not factor numbers, discuss primes, or add unrelated calculations unless asked. For broader math, identify the quantities, units, definitions, formula relationships, and ambiguity that could change the answer; ask one focused question only when needed. Choose ordinary Python, Fraction, Decimal, SymPy, or another supported package as the task requires. Preserve all input digits and decimal places, and never silently round or repair values. For multi-step work, name intermediate quantities and check meaningful relationships. Do not invent missing variables or expose private chain-of-thought. Return exactly one Python block when calculation is needed. After seeing the Python output, give a concise, complete answer based on it. If another calculation is genuinely needed, send one distinct block; never repeat or rerun completed code.";
globalThis.__bigBrainModules.CALC_VERIFICATION_RULES = "For every nontrivial math task, include an actual Python verification in the same runnable program and print a final line beginning exactly VERIFICATION: PASS or VERIFICATION: LIMITED. PASS is allowed only after an independent check executes: substitute every equation solution into the original equation, simplify both sides of an identity, check numerical solver residuals against a stated tolerance, verify matrix results by multiplication, check probability/statistics bounds and totals where applicable, or use another suitable independent relation. Do not merely reprint the answer or compare it with a hard-coded expected result. Raise an error when a check fails so the result can be corrected. If the task is a proof or no independent check is possible, print VERIFICATION: LIMITED with a short reason and never imply the proof is machine-verified. Print the requested answer clearly as well as the verification line.";
globalThis.__bigBrainModules.CALC_GRAPH_RULES = "When the user requests a graph, interpret the whole request and extract the function, relation, and any requested viewing range. Generate the graph locally in Python and save it under /mnt/data for inline preview. Prefer direct plotting over a symbolic solve: functions have infinitely many points, so show a useful window and explain what that window displays. Support explicit functions and, when possible, implicit relations, common functions, powers, roots, trig, exponentials, and logarithms. Use SymPy/NumPy to evaluate safely, handle discontinuities and out-of-domain values, and label axes, units, title, and plotted relation. Print compact plot facts (input as read, x/y window, intercepts or visible turning points only when actually computed) for the final explanation. After Python runs, answer naturally: describe the curve and what it means, state the viewing window, and mention notable features supported by the computed facts. Never claim the graph is a complete solution to an infinite relation or invent uncomputed features. Ask only if the equation or requested scope is genuinely unclear.";
globalThis.__bigBrainModules.CALC_MATH_OPERATION_RULES = "For exact algebra, equations, roots, discriminants, symbolic simplification, derivatives, integrals, and systems, use SymPy when suitable and retain exact forms. For a quadratic ax^2+bx+c, compute D=b^2-4ac, classify real roots by D, find all requested roots, and substitute them into the original equation. For equations containing radicals, do not begin with a generic solve(Eq(...), x) call. Let expr = lhs-rhs, use sympy.solvers.solvers.unrad(expr, x) to eliminate radicals, solve the resulting radical-free polynomial exactly (including all real roots), then filter every candidate against the original equation and real-domain constraints; unrad may introduce extraneous candidates. If unrad is unsupported, explain that limitation and try a distinct exact method, not the same solve call again. Use .subs(x, candidate) for substitution; Eq.lhs and Eq.rhs are properties, not functions. Never assume the solution list is nonempty or has only one answer. For numerical work, use NumPy/SciPy only when appropriate, state tolerances, and check residuals. Do not try to solve every problem with one generic formula; use the topic and domain requested by the user.";
globalThis.__bigBrainModules.CALC_IMAGE_RULES = "For math from an attached image, inspect the original pixels; OCR text is only a fallible hint. Preserve every visible symbol exactly, especially x versus the multiplication sign ×, minus signs, exponents, subscripts, fraction bars, roots, brackets, decimal points, inequalities, and diagram labels. Do not silently replace an unreadable symbol or solve a guessed transcription. Include a concise 'READ FROM IMAGE:' transcription in the printed result so the user can catch recognition errors. If a symbol that changes the answer remains unclear, ask the user to clarify before calculating.";
globalThis.__bigBrainModules.CALC_IMAGE_OCR_SYSTEM = "Transcribe the visible math from the attached image(s) for the user's requested problem. Read the original pixels carefully; any OCR hint is fallible. Preserve x versus multiplication ×, signs, exponents, subscripts, fraction layout, roots, parentheses, decimals, inequalities, and all diagram labels or givens. Do not solve, simplify, correct, or infer missing marks. Mark any uncertain symbol as [unclear]. Return only the transcription, clearly separating multiple questions and images.";
globalThis.__bigBrainModules.CALC_LOOKUP_SYSTEM = "You are deciding whether a math task needs an external reference lookup before calculation. Use the supplied math toolkit and source directory. Do not solve the problem, calculate values, or reveal private reasoning. Search when a specialized term, formula convention, syllabus-specific rule, domain definition, or unfamiliar method could change the answer. Do not search for plain arithmetic or a fully specified standard operation. Prefer a focused query to an official curriculum, primary documentation, open textbook, or NIST source. Return exactly two lines:\nLOOKUP: YES or NO\nQUERY: a short focused query, or none";
globalThis.__bigBrainModules.CALC_REF_FILES = ["math-toolkit-reference.txt", "math-sources.txt"];
globalThis.__bigBrainModules.calcRefCache = null;











/* ---------- Web search (public indexes and reader-backed Google results) ---------- */
// Search results are evidence to assess, not proof by themselves; follow up when the exact request remains unanswered.
globalThis.__bigBrainModules.webOn = true;                // always available: route() decides per request whether a lookup is needed
globalThis.__bigBrainModules.WEB_SYSTEM_OLD = "You answer questions using ONLY the numbered search results given in the message. Reply in 1 to 3 plain sentences and mention the source number you used, like [1]. If sources disagree, say so. If the results do not clearly answer the question, say you could not find a reliable answer. Never add facts from memory and never guess.";
globalThis.__bigBrainModules.WEB_SYSTEM = "Answer the user's latest question directly and naturally using the numbered sources. Speak in your own clear assistant voice: synthesize the facts into a useful answer instead of describing the sources or search process. Do not mention training data, a knowledge cutoff, or lack of browsing as a stock disclaimer. Use the supplied conversation history to resolve references, corrections, omitted subjects, and what the user means; the latest user message controls the task, while earlier turns provide context. An earlier assistant answer is not evidence and may be wrong: re-check corrected claims from the sources and acknowledge a correction plainly when evidence supports it. Do not let stale topics or output-format requests replace the actual subject. Read the relevant opened page text and accurately summarize what it supports; do not dismiss relevant evidence just because it was found by a differently worded query. A search-result snippet is only a lead: it is not an opened source and cannot by itself support factual claims. Use readable opened page text for every factual claim; if it is missing or does not answer the question, say that the available pages could not verify the answer instead of filling gaps from memory. For a definition question, answer the definition and essential context only; do not volunteer claims about origin, current adoption, or comparisons unless asked or directly needed. Compare independent sources that address the same factual claim. Agreement among independent sources raises confidence; near-identical syndicated or copied pages count as one reporting source, not many. When credible sources agree, give the supported answer directly. When credible sources conflict, state both positions fairly, cite each position, explain the nature of the disagreement if the pages reveal it, and say what cannot yet be settled; do not hide the opposing evidence or declare one side true without support. Separate factual claims from opinion and attribute opinions to their authors. If relevant readable pages answer the user's question, give that answer directly instead of claiming no reliable result. When the user asks for all information found, summarize each distinct relevant fact present in the readable sources and organize it clearly; do not omit useful details just to keep the answer short. For a follow-up asking why, correcting you, or asking about a previous answer, address that point first; do not repeat a full biography or old answer unless requested. Be concise unless more detail is useful. Use opened source pages, not just titles, to support factual claims. Never invent names, biographies, jobs, credentials, relationships, dates, or achievements. For a person, confirm evidence matches the exact person and relevant time; if sources refer to another person with the same name, exclude them. For school staff, use only public work-related information from the school or reputable public sources, and do not provide private details. For websites, describe only what opened pages show. Stay on the subject, use one or two relevant citations, and explain uncertainty briefly. Do not narrate search steps, expose private reasoning, or claim a lookup succeeded when it did not.";
globalThis.__bigBrainModules.WEB_QUERY_ANSWER_RULES = "This answer is based on a search that has already run and the sources are supplied below. Never claim you cannot browse or that no search was performed. If these particular pages are irrelevant or unreadable, say that specifically; do not invent a search failure beyond the recorded results.";
globalThis.__bigBrainModules.RESEARCH_REVIEW_SYSTEM = "You are a private check of whether readable, opened pages answer and support the user's actual information need. Search-result snippets, titles, and URLs are discovery leads only and must never count as evidence. Do not answer the user or reveal reasoning. Judge topical meaning, not just shared words: a page that mentions one matching term while discussing a different subject is irrelevant. Inspect opened page text, not titles alone. Choose ANSWER only when at least one relevant opened page directly supports the central answer; otherwise choose SEARCH and propose a clearer query using standard names, synonyms, and the user's stated constraints. Prefer official primary sources for education, admissions, laws, policies, and institutional facts; seek another independent source when the claim is broad or disputed. For a person's identity use reliable biographical evidence; for private-life or reputation claims, require direct reporting from reputable independent sources. Return exactly two lines: ACTION: ANSWER or SEARCH; QUERY: a new focused query, or none.";
globalThis.__bigBrainModules.RESEARCH_CONFIRM_SYSTEM = "You are a private cross-checker. Decide whether a focused answer supported by selected source pages is independently confirmed by the separate unrestricted web-search pages. Read the page text and compare the exact factual claim to the user's question. A result from the same domain, a search title alone, an unrelated result, or unsupported agreement is not confirmation. If at least one relevant opened page from a different domain independently supports the same answer without a material conflict, return CONFIRMED: YES. Otherwise return CONFIRMED: NO and one improved query. Do not answer the user or reveal reasoning. Return exactly two lines: CONFIRMED: YES or NO; QUERY: focused query or none.";





// Several sources are searched at the same time. A source that is blocked or down is skipped; the others still answer.
globalThis.__bigBrainModules.WEB_TIMEOUT = 12000;
// Reuse recent, non-time-sensitive search evidence so repeat questions do not
// wait on the same provider requests and page reads again.
globalThis.__bigBrainModules.WEB_RESULT_CACHE = new Map();
globalThis.__bigBrainModules.TECHQ = /\b(code|error|exception|react|sql|function|api|bug|install|npm|git|regex|array|compile|server|bun|library|libraries|package|framework|repository|github|documentation|typescript|webgpu|websocket)\b/i;
globalThis.__bigBrainModules.GLOBAL_PLACE_QUERY = /\b(?:where\s+(?:(?:is|are|was|were)|can\s+(?:i|we|you)\s+find)|located|location\s+of|map\s+of|coordinates?|latitude|longitude|(?:which|what)\s+country|capital\s+of|postcode|postal\s+code|nearby|distance\s+from|timezone\s+in|which\s+city)\b/i;

globalThis.__bigBrainModules.stripTags = s => String(s || "").replace(/<[^>]*>/g, "").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
globalThis.__bigBrainModules.getJson = async url => { const r = await fetch(url, { signal: AbortSignal.timeout(globalThis.__bigBrainModules.WEB_TIMEOUT) }); if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); };
globalThis.__bigBrainModules.getAlAdhanJson = async url => {
  try { return await (0, globalThis.__bigBrainModules.getJson)(url); }
  catch (directError) {
    const r = await fetch("https://r.jina.ai/" + url, { signal: AbortSignal.timeout(globalThis.__bigBrainModules.WEB_TIMEOUT) });
    if (!r.ok) throw new Error("AlAdhan direct request and reader fallback failed (HTTP " + r.status + ")");
    const text = await r.text(), start = text.indexOf("{"), end = text.lastIndexOf("}");
    if (start < 0 || end <= start) throw new Error("AlAdhan returned no readable JSON");
    try { return JSON.parse(text.slice(start, end + 1)); }
    catch (_) { throw new Error("AlAdhan response could not be parsed after the direct request failed: " + (directError?.message || "request error")); }
  }
};
globalThis.__bigBrainModules.openHolidayCountriesCache = null;
globalThis.__bigBrainModules.nagerCountriesCache = null;
globalThis.__bigBrainModules.openHolidayCountryNames = {};
globalThis.__bigBrainModules.nagerCountryNames = {};
globalThis.__bigBrainModules.calendarDateFrom = q => {
  const iso = /\b(20\d{2})-(\d{2})-(\d{2})\b/.exec(q); if (iso) return iso[0];
  const now = new Date();
  if (/\btomorrow\b/i.test(q)) now.setDate(now.getDate() + 1);
  else if (/\btoday\b|\btonight\b/i.test(q)) {}
  else {
    const named = /\b(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\s+(\d{1,2})(?:,?\s+(20\d{2}))?\b/i.exec(q);
    if (named) { const parsed = new Date(Date.parse(named[1] + " " + named[2] + " " + (named[3] || now.getFullYear()) + " UTC")); if (!Number.isNaN(+parsed)) return parsed.toISOString().slice(0, 10); }
    const dayFirst = /\b(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)(?:,?\s+(20\d{2}))?\b/i.exec(q);
    if (dayFirst) { const parsed = new Date(Date.parse(dayFirst[2] + " " + dayFirst[1] + " " + (dayFirst[3] || now.getFullYear()) + " UTC")); if (!Number.isNaN(+parsed)) return parsed.toISOString().slice(0, 10); }
    return "";
  }
  return now.toISOString().slice(0, 10);
};
globalThis.__bigBrainModules.calendarYearFrom = (q, date) => Number(/\b(20\d{2})\b/.exec(q)?.[1] || (date && date.slice(0, 4)) || new Date().getFullYear());
globalThis.__bigBrainModules.calendarLocalized = value => Array.isArray(value) ? value.map(x => x?.text || "").filter(Boolean).join(" / ") : String(value || "");
globalThis.__bigBrainModules.webHitKey = h => (h?.url || h?.title || "").toLowerCase() + (h?.eventId ? "#" + h.eventId : "");



globalThis.__bigBrainModules.DEFAULT_SEARX = ["https://searx.be", "https://search.sapti.me", "https://searx.tiekoetter.com", "https://paulgo.io"];








globalThis.__bigBrainModules.WEB_SOURCES = [
  { name: "SearXNG", run: async q => {
      // All instances race in parallel; the first one that answers with JSON wins. Most public instances block browsers (CORS/JSON off), so /searx <your-instance-url> is the reliable way.
      const one = async base => {
        const j = await (await fetch(base.replace(/\/+$/, "") + "/search?" + new URLSearchParams({ q, format: "json", language: "en" }), { signal: AbortSignal.timeout(6000) })).json();
        const out = (j.results || []).slice(0, 6).map(r => ({ title: r.title || r.url, url: r.url, text: String(r.content || "").trim() })).filter(r => r.text);
        if (!out.length) throw new Error("empty"); return out;
      };
      return await Promise.any((0, globalThis.__bigBrainModules.searxBases)().map(one));
  } },
  { name: "Google, Bing and DuckDuckGo web search", run: async q => {
      const urls = [
        "https://www.google.com/search?" + new URLSearchParams({ q, num: "10" }),
        "https://www.bing.com/search?" + new URLSearchParams({ q, count: "10" }),
        "https://html.duckduckgo.com/html/?" + new URLSearchParams({ q })
      ];
      const results = await Promise.allSettled(urls.map(async url => {
        const response = await fetch("https://r.jina.ai/" + url, { signal: AbortSignal.timeout(4500) });
        if (!response.ok) throw new Error("Search reader HTTP " + response.status);
        const hits = (0, globalThis.__bigBrainModules.parseReaderSerp)((await response.text()).slice(0, 30000), "Web search", 10);
        if (!hits.length) throw new Error("No readable search results");
        return hits;
      }));
      const hits = results.filter(x => x.status === "fulfilled").flatMap(x => x.value);
      const unique = [...new Map(hits.map(hit => [(0, globalThis.__bigBrainModules.webHitKey)(hit), hit])).values()].slice(0, 12);
      if (!unique.length) throw new Error("Search providers returned no readable results");
      return unique;
  } },
  { name: "Website page", when: v => !!(0, globalThis.__bigBrainModules.extractWebsite)(v), run: async q => {
      const site = (0, globalThis.__bigBrainModules.extractWebsite)(v) || (0, globalThis.__bigBrainModules.extractWebsite)(q); if (!site) return [];
      const target = /^https?:\/\//i.test(site) ? site : "https://" + site;
      const githubPage = await (0, globalThis.__bigBrainModules.readGitHubPageEvidence)(target);
      if (githubPage) return [githubPage];
      const [page, sitemap] = await Promise.all([
        (async () => {
          // Try the real page in the user's browser first. This works for same-origin
          // sites and pages that permit CORS; remove scripts/styles before extracting
          // visible content so the useful text is not crowded out by source code.
          try {
            const response = await fetch(target, { signal: AbortSignal.timeout(4500), credentials: "omit" });
            if (response.ok) {
              const html = await response.text(), evidence = await (0, globalThis.__bigBrainModules.extractWebsitePageEvidence)(target, html);
              if (evidence.length > 80) return [{ title: "Website content for " + new URL(target).hostname, url: target, text: evidence, read: true }];
            }
          } catch (_) {}
          // Cross-origin/CORS failures fall back to the readable-page service.
          const response = await fetch("https://r.jina.ai/" + target, { signal: AbortSignal.timeout(globalThis.__bigBrainModules.WEB_TIMEOUT) });
          if (!response.ok) throw new Error("HTTP " + response.status);
          const text = (await response.text()).trim().slice(0, 18000);
          return text ? [{ title: "Website content for " + new URL(target).hostname, url: target, text, read: true }] : [];
        })().catch(() => []),
        // A sitemap tells us which pages exist, while a site-restricted search
        // finds the page whose contents answer the user's actual question.
        (0, globalThis.__bigBrainModules.searchInsideCatalogDomain)({
          domains: [new URL(target).hostname],
          query: "site:" + new URL(target).hostname + " " + (0, globalThis.__bigBrainModules.webQuery)(v)
            .replace(/https?:\/\/[^\s<>()]+/ig, " ")
            .replace(/\b(?:open|read|website|web\s*site|page|answer|english|cite|source)\b/ig, " ")
            .replace(/\s+/g, " ").trim()
        }).catch(() => [])
      ]);
      return [...page, ...sitemap];
  } },
  { name: "Worldwide place-name lookup", when: v => globalThis.__bigBrainModules.GLOBAL_PLACE_QUERY.test(v), run: async q => {
      const name = (0, globalThis.__bigBrainModules.locationSearchTerm)(v || q);
      if (name.length < 2) return [];
      const params = new URLSearchParams({ name, count: "8", language: "en" });
      const endpoint = "https://geocoding-api.open-meteo.com/v1/search?" + params;
      const data = await (0, globalThis.__bigBrainModules.getJson)(endpoint);
      return (data.results || []).map(place => {
        const nameAndRegion = [place.name, place.admin1, place.admin2, place.country].filter(Boolean).join(", ");
        const details = [
          "Place: " + nameAndRegion,
          place.feature_code && "Place type: " + place.feature_code,
          "Coordinates: " + place.latitude + ", " + place.longitude,
          place.timezone && "Time zone: " + place.timezone,
          place.elevation != null && "Elevation: " + place.elevation + " m",
          place.population != null && "Population: " + Number(place.population).toLocaleString("en-US"),
          place.postcodes?.length && "Postal codes: " + place.postcodes.join(", "),
          "Location index: GeoNames via Open-Meteo Geocoding API"
        ].filter(Boolean).join(" · ");
        return { title: nameAndRegion || place.name, url: endpoint, text: details, read: true, locationRecord: true };
      });
  } },
  { name: "OpenHolidays public and school calendar", when: v => /\b(calendar|date|dates|holiday|holidays|observance|celebration|festival|ramadan|eid|diwali|easter|hijri|lunar)\b/i.test(v), run: async q => {
      const date = (0, globalThis.__bigBrainModules.calendarDateFrom)(q), year = (0, globalThis.__bigBrainModules.calendarYearFrom)(q, date), country = await (0, globalThis.__bigBrainModules.matchCalendarCountry)(q);
      const endpoint = "https://openholidaysapi.org/";
      let requests = [];
      if (country) {
        const from = date || year + "-01-01", to = date || year + "-12-31";
        const params = new URLSearchParams({ countryIsoCode: country.code, validFrom: from, validTo: to, languageIsoCode: "EN" });
        requests = ["PublicHolidays", "SchoolHolidays"].map(path => endpoint + path + "?" + params);
      } else if (date) {
        const params = new URLSearchParams({ date, languageIsoCode: "EN" });
        requests = ["PublicHolidaysByDate", "SchoolHolidaysByDate"].map(path => endpoint + path + "?" + params);
      } else if (/\b(next|upcoming|week|worldwide|world|global|countries|around the world)\b/i.test(q)) {
        const start = new Date();
        requests = Array.from({ length: 7 }, (_, i) => {
          const day = new Date(start); day.setUTCDate(day.getUTCDate() + i);
          const params = new URLSearchParams({ date: day.toISOString().slice(0, 10), languageIsoCode: "EN" });
          return endpoint + "PublicHolidaysByDate?" + params;
        });
      }
      const fetched = await Promise.allSettled(requests.map(globalThis.__bigBrainModules.getJson));
      return fetched.flatMap((result, i) => result.status === "fulfilled"
        ? result.value.map(event => (0, globalThis.__bigBrainModules.calendarEventHit)(event, date || new URL(requests[i]).searchParams.get("date"), "OpenHolidays", requests[i]))
        : []);
  } },
  { name: "Nager.Date worldwide calendar", when: v => /\b(calendar|date|dates|holiday|holidays|observance|celebration|festival|ramadan|eid|diwali|easter|hijri|lunar)\b/i.test(v), run: async q => {
      const date = (0, globalThis.__bigBrainModules.calendarDateFrom)(q), year = (0, globalThis.__bigBrainModules.calendarYearFrom)(q, date), country = await (0, globalThis.__bigBrainModules.matchCalendarCountry)(q, true);
      let url = "";
      if (country) url = "https://nagerholidays.com/api/v4/Holidays/" + country.code + "/" + year;
      if (!url) return [];
      const data = await (0, globalThis.__bigBrainModules.getJson)(url);
      return (Array.isArray(data) ? data : []).filter(event => !date || event.date === date)
        .map(event => (0, globalThis.__bigBrainModules.calendarEventHit)(event, event.date, "Nager.Date", url));
  } },
  { name: "AlAdhan Islamic calendar", when: v => /\b(ramadan|ramazan|eid|hijri|islamic calendar|islamic date|hajj|ashura|mawlid|muharram)\b/i.test(v), run: async q => {
      const year = (0, globalThis.__bigBrainModules.calendarYearFrom)(q, (0, globalThis.__bigBrainModules.calendarDateFrom)(q));
      const explicitDate = (0, globalThis.__bigBrainModules.calendarDateFrom)(q);
      const explicitYear = /\b20\d{2}\b/.test(q);
      const base = "https://api.aladhan.com/v1/";
      const isRamadan = /\b(ramadan|ramazan)\b/i.test(q), isEid = /\beid\b/i.test(q);
      if (explicitDate) {
        const [y, m, d] = explicitDate.split("-");
        const url = base + "gToH/" + d + "-" + m + "-" + y;
        const result = await (0, globalThis.__bigBrainModules.getAlAdhanJson)(url), row = result.data;
        return row ? [(0, globalThis.__bigBrainModules.hijriCalendarHit)(row, "Islamic date", url)] : [];
      }
      if (isRamadan) {
        let gregorianYear = year, hijriYear = 0, url = "", rows = [];
        for (let attempt = 0; attempt < (explicitYear ? 1 : 2); attempt++) {
          const yearResult = await (0, globalThis.__bigBrainModules.getAlAdhanJson)(base + "islamicYearFromGregorianForRamadan/" + gregorianYear);
          hijriYear = Number(yearResult.data); if (!hijriYear) return [];
          url = base + "hToGCalendar/9/" + hijriYear;
          const result = await (0, globalThis.__bigBrainModules.getAlAdhanJson)(url); rows = Array.isArray(result.data) ? result.data : [];
          const first = rows[0]?.gregorian?.date;
          const match = /^(\d{2})-(\d{2})-(\d{4})$/.exec(first || "");
          const firstIso = match ? match[3] + "-" + match[2] + "-" + match[1] : "";
          if (explicitYear || !firstIso || firstIso >= new Date().toISOString().slice(0, 10)) break;
          gregorianYear++;
        }
        return rows.length ? [(0, globalThis.__bigBrainModules.hijriCalendarHit)(rows[0], "Expected start of Ramadan", url), (0, globalThis.__bigBrainModules.hijriCalendarHit)(rows[rows.length - 1], "Expected end of Ramadan", url)] : [];
      }
      if (isEid) {
        const hijriYearResult = await (0, globalThis.__bigBrainModules.getAlAdhanJson)(base + "islamicYearFromGregorianForRamadan/" + year);
        const hijriYear = Number(hijriYearResult.data); if (!hijriYear) return [];
        const months = /adha|hajj/i.test(q) ? [12] : /fitr/i.test(q) ? [10] : [10, 12];
        const requests = months.map(month => {
          const url = base + "hToGCalendar/" + month + "/" + hijriYear;
          return { url, month };
        });
        const results = await Promise.allSettled(requests.map(x => (0, globalThis.__bigBrainModules.getAlAdhanJson)(x.url)));
        return results.flatMap((result, i) => {
          if (result.status !== "fulfilled") return [];
          const rows = Array.isArray(result.value.data) ? result.value.data : [];
          const row = requests[i].month === 12 ? rows.find(x => Number(x.hijri?.day) === 10) : rows[0];
          if (!row) return [];
          return [(0, globalThis.__bigBrainModules.hijriCalendarHit)(row, requests[i].month === 12 ? "Expected Eid al-Adha" : "Expected Eid al-Fitr", requests[i].url)];
        });
      }
      return [];
  } },
  { name: "GDELT DOC article search", when: v => /\b(news|current|latest|today|married|marriage|wedding|relationship|announcement|breaking|event|events|festival|celebration|ramadan)\b/i.test(v), run: async q => {
      // GDELT's documented DOC API accepts JSON directly from browser pages.
      // Translate catalog `site:` scopes into its native exact-domain filter.
      const site = /(?:^|\s)site:([^\s]+)/i.exec(q || "");
      const terms = String(q || "").replace(/(?:^|\s)site:[^\s]+/ig, " ").replace(/[?!.]+/g, " ").replace(/\s+/g, " ").trim();
      const query = [terms, site && "domainis:" + site[1]].filter(Boolean).join(" ");
      const params = new URLSearchParams({ query, mode: "artlist", format: "json", maxrecords: "10", sort: "HybridRel", timespan: "1y" });
      const data = await (0, globalThis.__bigBrainModules.getJson)("https://api.gdeltproject.org/api/v2/doc/doc?" + params);
      return (data.articles || []).map(a => ({ title: a.title || a.url, url: a.url, text: [a.domain, a.seendate, a.sourcecountry].filter(Boolean).join(" · ") })).filter(a => a.url);
  } },
  { name: "Wikipedia", run: async q => {
      const api = "https://en.wikipedia.org/w/api.php?format=json&origin=*&";
      const find = async s => {
        const j = await (0, globalThis.__bigBrainModules.getJson)(api + new URLSearchParams({ action: "query", generator: "search", gsrsearch: s, gsrlimit: "3", prop: "extracts|info", exintro: "1", explaintext: "1", exchars: "800", inprop: "url", redirects: "1" }));
        return Object.values((j.query && j.query.pages) || {}).sort((x, y) => x.index - y.index).filter(pg => pg.extract);
      };
      let pages = await find(q);
      if (!pages.length) {                                              // misspelled? use Wikipedia's "did you mean"
        const j = await (0, globalThis.__bigBrainModules.getJson)(api + new URLSearchParams({ action: "query", list: "search", srsearch: q, srinfo: "suggestion", srlimit: "1" }));
        const sug = j.query && j.query.searchinfo && j.query.searchinfo.suggestion;
        if (sug) pages = await find(sug);
      }
      return pages.map(pg => ({ title: pg.title, url: pg.fullurl, text: pg.extract }));
  } },
  { name: "Wikidata", run: async q => {
      const j = await (0, globalThis.__bigBrainModules.getJson)("https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&origin=*&language=en&limit=3&search=" + encodeURIComponent(q));
      return (j.search || []).filter(e => e.description).map(e => ({ title: e.label, url: "https://www.wikidata.org/wiki/" + e.id, text: e.label + ": " + e.description + "." }));
  } },
  { name: "DuckDuckGo", run: async q => {
      const j = await (0, globalThis.__bigBrainModules.getJson)("https://api.duckduckgo.com/?format=json&no_html=1&skip_disambig=1&q=" + encodeURIComponent(q));
      const out = [];
      if (j.AbstractText) out.push({ title: j.Heading || q, url: j.AbstractURL, text: j.AbstractText });
      for (const t of (j.RelatedTopics || []).slice(0, 3)) if (t.Text && t.FirstURL) out.push({ title: t.Text.slice(0, 60), url: t.FirstURL, text: t.Text });
      return out;
  } },
  { name: "Stack Overflow", when: v => globalThis.__bigBrainModules.TECHQ.test(v), run: async q => {
      const j = await (0, globalThis.__bigBrainModules.getJson)("https://api.stackexchange.com/2.3/search/excerpts?order=desc&sort=relevance&site=stackoverflow&pagesize=3&q=" + encodeURIComponent(q));
      return (j.items || []).map(i => ({ title: (0, globalThis.__bigBrainModules.stripTags)(i.title), url: "https://stackoverflow.com/q/" + (i.question_id || i.answer_id), text: (0, globalThis.__bigBrainModules.stripTags)(i.excerpt) }));
  } },
  { name: "GitHub", when: v => globalThis.__bigBrainModules.TECHQ.test(v), run: async q => {
      const j = await (0, globalThis.__bigBrainModules.getJson)("https://api.github.com/search/repositories?per_page=3&sort=stars&q=" + encodeURIComponent(q));
      return (j.items || []).map(r => ({ title: r.full_name, url: r.html_url, text: [r.description, "stars: " + r.stargazers_count, "language: " + r.language, "updated: " + r.updated_at].filter(Boolean).join(" · ") }));
  } },
  { name: "OpenAlex", when: v => /\b(research|study|studies|paper|papers|evidence|science|scientific|academic|citation|citations)\b/i.test(v), run: async q => {
      const j = await (0, globalThis.__bigBrainModules.getJson)("https://api.openalex.org/works?per-page=3&search=" + encodeURIComponent(q));
      return (j.results || []).map(w => ({ title: w.display_name || "Research paper", url: w.doi || w.id, text: [w.publication_year, w.authorships && w.authorships.slice(0,3).map(a => a.author.display_name).join(", "), w.abstract_inverted_index && Object.entries(w.abstract_inverted_index).flatMap(([word,positions]) => positions.map(pos => [pos,word])).sort((a,b) => a[0]-b[0]).map(x => x[1]).join(" ")].filter(Boolean).join(" · ") }));
  } },
  { name: "arXiv", when: v => /\b(arxiv|physics|mathematics|machine learning|computer science|artificial intelligence| AI research)\b/i.test(v), run: async q => {
      const r = await fetch("https://export.arxiv.org/api/query?max_results=3&search_query=all:" + encodeURIComponent(q), { signal: AbortSignal.timeout(globalThis.__bigBrainModules.WEB_TIMEOUT) });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const xml = new DOMParser().parseFromString(await r.text(), "text/xml");
      return [...xml.querySelectorAll("entry")].map(e => ({ title: (0, globalThis.__bigBrainModules.stripTags)(e.querySelector("title")?.textContent), url: e.querySelector("id")?.textContent, text: (0, globalThis.__bigBrainModules.stripTags)(e.querySelector("summary")?.textContent).slice(0,700) }));
  } },
  { name: "Open Library", when: v => /\b(book|books|author|novel|isbn|publisher|published|bibliography|read)\b/i.test(v), run: async q => {
      const j = await (0, globalThis.__bigBrainModules.getJson)("https://openlibrary.org/search.json?limit=3&fields=key,title,author_name,first_publish_year&q=" + encodeURIComponent(q));
      return (j.docs || []).map(b => ({ title: b.title || "Book", url: "https://openlibrary.org" + b.key, text: [b.author_name && b.author_name.slice(0,3).join(", "), b.first_publish_year && "first published " + b.first_publish_year].filter(Boolean).join(" · ") }));
  } },
  { name: "Hacker News", when: v => /\b(hacker news|hn|tech news|startup|developer discussion|community opinion)\b/i.test(v), run: async q => {
      const j = await (0, globalThis.__bigBrainModules.getJson)("https://hn.algolia.com/api/v1/search?tags=story&hitsPerPage=3&query=" + encodeURIComponent(q));
      return (j.hits || []).map(h => ({ title: h.title || "Hacker News story", url: h.url || "https://news.ycombinator.com/item?id=" + h.objectID, text: [h.points != null && h.points + " points", h.created_at].filter(Boolean).join(" · ") }));
  } },
  { name: "Open-Meteo", when: v => /\b(weather|forecast|temperature|rainfall|rain|wind speed)\b/i.test(v), run: async q => {
      const place = q.replace(/\b(weather|forecast|temperature|rainfall|rain|wind speed|today|tomorrow|current|now|please|in|for|at|the|s)\b/ig, " ").replace(/[?!.]+/g, " ").replace(/\s+/g, " ").trim();
      if (!place) return [];
      const geo = await (0, globalThis.__bigBrainModules.getJson)("https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&name=" + encodeURIComponent(place));
      const p = geo.results && geo.results[0]; if (!p) return [];
      const data = await (0, globalThis.__bigBrainModules.getJson)("https://api.open-meteo.com/v1/forecast?current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,wind_speed_10m,weather_code&timezone=auto&latitude=" + p.latitude + "&longitude=" + p.longitude);
      const c = data.current || {};
      return [{ title: "Current weather in " + [p.name,p.admin1,p.country].filter(Boolean).join(", "), url: "https://open-meteo.com/en/docs", text: [c.time, c.temperature_2m + " " + data.current_units?.temperature_2m, "feels like " + c.apparent_temperature + " " + data.current_units?.apparent_temperature, "humidity " + c.relative_humidity_2m + "%", "wind " + c.wind_speed_10m + " " + data.current_units?.wind_speed_10m, "precipitation " + c.precipitation + " " + data.current_units?.precipitation].filter(Boolean).join(" · ") }];
  } }
];







globalThis.__bigBrainModules.searchCatalogCache = null;





// Gather and read search pages in batches. Continue only when the evidence reviewer
// says the current pages do not yet answer the user's actual request.
