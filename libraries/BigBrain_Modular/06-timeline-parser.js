/* ═══════════════════════════════════════════════════════════════════════════
   06-timeline-parser.js — Complete Claude-style timeline renderer
   Handles [STEP:...], [SEARCH:...], [FETCH:...], [BASH]...[/BASH],
   [THOUGHT]...[/THOUGHT], [DONE]. Injects its own CSS. Monkey-patches
   renderRichText so no other file needs to change.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";

  /* ── 1. Inject missing CSS (search, fetch, bash blocks) ─────────────── */
  var STYLE_ID = "bb-timeline-styles";
  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    var s = document.createElement("style");
    s.id = STYLE_ID;
    s.textContent = [
      ".tl-search{margin:6px 0 8px 4px}",
      ".tl-search-title{display:inline-flex;align-items:center;gap:6px;color:#a8a8a8;cursor:pointer;font:12.5px/1.5 system-ui,sans-serif;padding:2px 0;user-select:none}",
      ".tl-search-title:hover{color:#d0d0d0}",
      ".tl-search-list{max-height:0;overflow:hidden;transition:max-height .28s ease;margin:2px 0 4px 16px}",
      ".tl-search-list.open{max-height:3000px}",
      ".tl-result{display:grid;grid-template-columns:16px 1fr auto;gap:8px;align-items:center;padding:3px 0;font:12px/1.5 system-ui,sans-serif}",
      ".tl-fav{width:16px;height:16px;border-radius:3px;background:#2a2a2a;color:#888;display:inline-flex;align-items:center;justify-content:center;font-size:8.5px;font-weight:700;text-transform:uppercase;flex:none}",
      ".tl-result-title{color:#cfcfcf;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-decoration:none}",
      ".tl-result-title:hover{color:#fff;text-decoration:underline}",
      ".tl-result-domain{color:#6a6a6a;font-size:11px;white-space:nowrap}",
      ".tl-fetch{display:inline-flex;align-items:center;gap:6px;padding:3px 0 3px 4px;font:12px/1.5 system-ui,sans-serif;color:#7ba7d4;text-decoration:none}",
      ".tl-fetch:hover{text-decoration:underline}",
      ".tl-bash{margin:4px 0 8px 4px;padding:8px 10px;background:#0f1012;border:1px solid #23252a;border-radius:8px;font:12px/1.5 'SF Mono',Menlo,Consolas,monospace;color:#c8c8c8;white-space:pre-wrap;overflow-x:auto;max-height:240px;overflow-y:auto}"
    ].join("\n");
    document.head.appendChild(s);
  }

  /* ── 2. Helpers ─────────────────────────────────────────────────────── */
  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  function domain(url) {
    try { return new URL(url).hostname.replace(/^www\./, ""); }
    catch (e) { return url || ""; }
  }
  function favicon(url) {
    try {
      var host = new URL(url).hostname.replace(/^www\./, "");
      return '<span class="tl-fav">' + esc(host.charAt(0).toUpperCase()) + "</span>";
    } catch (e) { return '<span class="tl-fav">·</span>'; }
  }

  /* ── 3. Parser: split raw text into steps ───────────────────────────── */
  function parseSteps(rawText) {
    var hasMarkers = /\[(STEP:[a-z]+|SEARCH:|FETCH:|BASH|DONE|THOUGHT)/i.test(rawText);
    if (!hasMarkers) return { html: null, finalText: rawText };

    var lines = rawText.split(/\r?\n/);
    var steps = [];
    var current = null;
    var mode = null;   // "bash" | "thought" | "search"
    var buf = "";
    var searchQuery = "";
    var searchResults = [];

    function flushStep() { if (current) { steps.push(current); current = null; } }
    function closeMode() {
      if (mode === "bash" && current) current.body.push({ type: "bash", code: buf.replace(/\s+$/, "") });
      else if (mode === "thought" && current) current.body.push({ type: "thought", text: buf.trim() });
      else if (mode === "search" && current) current.body.push({ type: "search", query: searchQuery, results: searchResults.slice() });
      mode = null; buf = ""; searchQuery = ""; searchResults = [];
    }

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      var trimmed = line.trim();

      if (mode === "bash") {
        if (/^\[\/BASH\]$/i.test(trimmed)) closeMode();
        else buf += line + "\n";
        continue;
      }
      if (mode === "thought") {
        if (/^\[\/THOUGHT\]$/i.test(trimmed)) closeMode();
        else buf += line + "\n";
        continue;
      }
      if (mode === "search") {
        var sm = trimmed.match(/^[-·*]\s*(.+?)\s*\|\s*(https?:\S+)\s*$/i);
        if (sm) { searchResults.push({ title: sm[1], url: sm[2] }); continue; }
        closeMode();
        /* fall through so this line is processed normally */
      }

      if (/^\[DONE\]$/i.test(trimmed)) { flushStep(); continue; }

      var m = trimmed.match(/^\[STEP:([a-z]+)\]\s*(.*)$/i);
      if (m) { flushStep(); current = { kind: m[1].toLowerCase(), text: m[2], body: [] }; continue; }

      m = trimmed.match(/^\[SEARCH:(.+)\]$/i);
      if (m) {
        flushStep();
        current = { kind: "search", text: "Searched the web", body: [] };
        mode = "search"; searchQuery = m[1]; searchResults = [];
        continue;
      }

      m = trimmed.match(/^\[FETCH:(.+)\]$/i);
      if (m) {
        if (!current) current = { kind: "check", text: "Fetched", body: [] };
        current.body.push({ type: "fetch", url: m[1] });
        continue;
      }

      if (/^\[BASH\]$/i.test(trimmed)) { mode = "bash"; buf = ""; continue; }

      m = trimmed.match(/^\[THOUGHT\]([\s\S]*?)\[\/THOUGHT\]$/i);
      if (m) {
        if (!current) current = { kind: "think", text: "Thought", body: [] };
        current.body.push({ type: "thought", text: m[1].trim() });
        continue;
      }
      if (/^\[THOUGHT\]/i.test(trimmed)) {
        mode = "thought";
        buf = trimmed.replace(/^\[THOUGHT\]/i, "") + "\n";
        continue;
      }

      if (current && trimmed) current.body.push({ type: "text", text: line });
    }
    closeMode();
    flushStep();

    if (!steps.length) return { html: null, finalText: rawText };

    /* ── 4. Build HTML ───────────────────────────────────────────────── */
    var itemsHtml = steps.map(function (s) {
      var title = s.text || s.kind;
      var bodyHtml = s.body.map(function (b) {
        if (b.type === "text")    return '<div class="tl-text">' + esc(b.text) + "</div>";
        if (b.type === "thought") return '<div class="tl-text">' + esc(b.text) + "</div>";
        if (b.type === "bash")    return '<pre class="tl-bash">' + esc(b.code) + "</pre>";
        if (b.type === "fetch")   return '<a class="tl-fetch" href="' + esc(b.url) + '" target="_blank" rel="noopener">🔗 ' + esc(domain(b.url)) + "</a>";
        if (b.type === "search") {
          var rows = b.results.map(function (r) {
            return '<div class="tl-result">' + favicon(r.url) +
              '<a class="tl-result-title" href="' + esc(r.url) + '" target="_blank" rel="noopener">' + esc(r.title) + "</a>" +
              '<span class="tl-result-domain">' + esc(domain(r.url)) + "</span></div>";
          }).join("");
          return '<div class="tl-search">' +
            '<div class="tl-search-title">Results · ' + esc(b.query) + "</div>" +
            '<div class="tl-search-list open">' + rows + "</div>" +
            "</div>";
        }
        return "";
      }).join("");
      return '<li class="tl done"><details open><summary>' +
        '<span class="tl-title">' + esc(title) + "</span>" +
        '<span class="tl-chev"></span>' +
        "</summary><div class=\"tl-body\">" + bodyHtml + "</div></details></li>";
    }).join("");

    var elapsed = Math.max(1, steps.length);
    var html = '<details class="progress th tlmode done"><summary>' +
      '<span class="th-label">Thought for ' + elapsed + "s</span>" +
      "</summary><div class=\"th-body\"><ol>" + itemsHtml + "</ol></div></details>";

    /* ── 5. Strip markers from final answer ──────────────────────────── */
    var finalText = rawText
      .replace(/^\[STEP:[a-z]+\][^\n]*\n?/gim, "")
      .replace(/^\[SEARCH:[^\]]*\]\s*$/gm, "")
      .replace(/^[-·*]\s*.+?\s*\|\s*https?:\S+\s*$/gm, "")
      .replace(/^\[FETCH:[^\]]*\]\s*$/gm, "")
      .replace(/\[BASH\][\s\S]*?\[\/BASH\]/g, "")
      .replace(/\[THOUGHT\][\s\S]*?\[\/THOUGHT\]/g, "")
      .replace(/\[DONE\]/g, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

    return { html: html, finalText: finalText };
  }

  /* ── 6. Preserve markers through privateText() ───────────────────────── */
  function patchPrivateText() {
    var orig = globalThis.__bigBrainModules.privateText;
    if (typeof orig !== "function") return;
    globalThis.__bigBrainModules.privateText = function (str) {
      try {
        var markers = [];
        var cleaned = String(str || "").replace(
          /\[(STEP:[a-z]+|SEARCH:[^\]]*|FETCH:[^\]]*|BASH|\/BASH|DONE|THOUGHT|\/THOUGHT)\]/gi,
          function (m) { markers.push(m); return "\u0000MARK" + (markers.length - 1) + "\u0000"; }
        );
        var result = orig.call(this, cleaned);
        return String(result || "").replace(/\u0000MARK(\d+)\u0000/g, function (_, idx) {
          return markers[+idx] || "";
        });
      } catch (e) { return orig.call(this, str); }
    };
  }

  /* ── 7. Patch renderRichText ─────────────────────────────────────────── */
  function patchRenderRichText() {
    var orig = globalThis.__bigBrainModules.renderRichText;
    if (typeof orig !== "function") return;
    globalThis.__bigBrainModules.renderRichText = function (text) {
      try {
        var parsed = parseSteps(text);
        if (!parsed.html) return orig.call(this, text);
        return parsed.html + orig.call(this, parsed.finalText);
      } catch (e) {
        console.warn("[timeline-parser] render failed, falling back:", e);
        return orig.call(this, text);
      }
    };
    globalThis.__bigBrainModules.parseSteps = parseSteps;
    console.log("[timeline-parser] installed");
  }

  /* ── 8. Wait for the app globals to exist, then patch ────────────────── */
  function boot() {
    if (
      globalThis.__bigBrainModules &&
      typeof globalThis.__bigBrainModules.renderRichText === "function" &&
      typeof globalThis.__bigBrainModules.privateText === "function"
    ) {
      patchPrivateText();
      patchRenderRichText();
      return;
    }
    setTimeout(boot, 50);
  }

  injectStyles();
  boot();
})();