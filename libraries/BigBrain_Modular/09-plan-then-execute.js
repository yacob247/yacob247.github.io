/* ═══════════════════════════════════════════════════════════════════════════
   09-plan-then-execute.js
   Wraps __bigBrainModules.stream so the main chat does:
     1. PLAN   — model outputs structured JSON (understanding, needs_*, plan)
     2. EXECUTE — model answers, guided by the plan
     3. VALIDATE — JS strips hallucinated content before the user sees it
   Internal calls (searching, file reading, planning UI) pass through untouched.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  "use strict";

  function boot() {
    if (!globalThis.__bigBrainModules || typeof globalThis.__bigBrainModules.stream !== "function") {
      setTimeout(boot, 100);
      return;
    }
    install();
  }

  function install() {
    var origStream = globalThis.__bigBrainModules.stream;
    if (origStream.__bbPlanPatched) return;
    origStream.__bbPlanPatched = true;

    var CHAT_SYS = String(globalThis.__bigBrainModules.CHAT_SYSTEM || "").slice(0, 80);
    var SYS = String(globalThis.__bigBrainModules.SYSTEM || "").slice(0, 80);

    function isMainChat(opts) {
      var s = String((opts && opts.system) || "");
      if (!s) return false;
      if (CHAT_SYS && s.indexOf(CHAT_SYS) === 0) return true;
      if (SYS && s.indexOf(SYS) === 0) return true;
      return false;
    }

    globalThis.__bigBrainModules.stream = async function patchedStream(userContent, onText, opts) {
      opts = opts || {};

      // Pass-through for internal helper calls
      if (!isMainChat(opts)) {
        return origStream.call(globalThis.__bigBrainModules, userContent, onText, opts);
      }

      // ─── PLAN PASS ──────────────────────────────────────────────────────
      var historyStr = (opts.history || []).slice(-6).map(function (m) {
        return (m.role === "assistant" ? "Assistant" : "User") + ": " +
          String(m.content || "").slice(0, 400);
      }).join("\n") || "(no previous turns)";

      var planPrompt = [
        "Read the conversation and the new user message, then output ONLY a JSON object describing what you will do.",
        "",
        "Fields:",
        '  "understanding": one sentence — what the user actually wants',
        '  "needs_search": true if you need current/live info from the web, else false',
        '  "needs_file": true if user asked to create/edit/save a file, else false',
        '  "needs_code": true if user asked for code, else false',
        '  "plan": one or two sentences describing how you will answer',
        "",
        "Rules:",
        "- If user just said hi/thanks/ok, understanding is \"casual greeting\", all needs_* false.",
        "- If user asked to search or look up current info, needs_search is true.",
        "- If user asked to make a document/spreadsheet/pdf, needs_file is true.",
        "- Do not include the word Progress or Checklist.",
        "",
        "--- CONVERSATION ---",
        historyStr,
        "--- NEW MESSAGE ---",
        userContent,
        "--- JSON ---"
      ].join("\n");

      var plan = {
        understanding: "answer the user's question",
        needs_search: false,
        needs_file: false,
        needs_code: false,
        plan: "answer directly"
      };

      try {
        var planOpts = Object.assign({}, opts, {
          system: "You are a planning assistant. Output ONLY the JSON object requested. No other text, no markdown fences, no explanation.",
          history: [],
          images: [],
          maxTok: 200,
          temperature: 0.1,
          singlePass: true,
          think: false
        });
        var planResult = await origStream.call(globalThis.__bigBrainModules, planPrompt, function () {}, planOpts);
        var raw = String((planResult && planResult.out) || "");
        var jsonMatch = raw.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          try {
            var parsed = JSON.parse(jsonMatch[0]);
            plan = {
              understanding: String(parsed.understanding || plan.understanding).slice(0, 300),
              needs_search: !!parsed.needs_search,
              needs_file: !!parsed.needs_file,
              needs_code: !!parsed.needs_code,
              plan: String(parsed.plan || plan.plan).slice(0, 300)
            };
          } catch (e) {}
        }
      } catch (e) {
        console.warn("[plan-then-execute] plan pass failed:", e);
      }

      // ─── EXECUTE PASS ───────────────────────────────────────────────────
      var planLines = [
        "",
        "",
        "[INTERNAL PLAN — follow this, but do NOT mention it in your answer]",
        "Understanding: " + plan.understanding,
        "Approach: " + plan.plan
      ];
      if (plan.needs_search) {
        planLines.push("Note: this may need current information. If you cannot actually search or get real results, say so plainly. Do NOT invent sources, dates, URLs, or citations.");
      } else {
        planLines.push("No search is running this turn. Do NOT include source names, citation brackets, or future dates you cannot verify.");
      }
      if (plan.needs_file) {
        planLines.push("The user wants a file. Write Python that saves and verifies the file before claiming success.");
      }
      planLines.push("Do NOT write the words Progress, Thinking, Searching, Checklist, or Planning.");
      planLines.push("[ANSWER]");

      var executeMessage = userContent + planLines.join("\n");
      var res = await origStream.call(globalThis.__bigBrainModules, executeMessage, onText, opts);

      // ─── VALIDATE ───────────────────────────────────────────────────────
      if (res && typeof res.out === "string") {
        res.out = validate(res.out, userContent, plan);
      }
      res.plan = plan;
      return res;
    };

    function validate(text, userMsg, plan) {
      var out = String(text || "");

      // Strip leading Progress/Checklist/Understanding blocks that leak through
      out = out.replace(/^\s*(Progress|Checklist|Planning|Understanding the|Reading the)\s*[\s\S]*?\n\n/i, "");
      // Strip "Progress" alone on a line
      out = out.replace(/^\s*Progress\s*$/gim, "");
      // Strip "No readable results came back for:" debug lines
      out = out.replace(/^\s*No readable results came back for:[^\n]*$/gim, "");

      // Strip IP addresses the user didn't type
      var userIPs = String(userMsg).match(/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/g) || [];
      out = out.replace(/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/g, function (ip) {
        return userIPs.indexOf(ip) >= 0 ? ip : "";
      });

      // Strip future dates the model invented (it's not 2026 yet)
      var userDates = String(userMsg).match(/\b(202[6-9]|20[3-9]\d)\b/g) || [];
      out = out.replace(/\b(202[6-9]|20[3-9]\d)\b/g, function (y) {
        return userDates.indexOf(y) >= 0 ? y : "";
      });

      // Strip fake Gemini-style citation chips if search didn't run
      if (!plan.needs_search) {
        out = out.replace(/\n\s*[A-Z][A-Za-z0-9\.\-\s]*\s+\/\s+[A-Z][A-Za-z0-9\.\-\s]*\s+\+?\d*\s*$/gm, "");
        out = out.replace(/\[[A-Z][A-Za-z0-9]{1,20}\]/g, "");
        out = out.replace(/^\s*Sources?:\s*[\s\S]*$/gim, "");
      }

      out = out.replace(/\n{3,}/g, "\n\n").trim();

      if (!out) {
        out = plan.needs_search
          ? "I couldn't get usable search results for that, so I don't want to guess. Could you rephrase or try again?"
          : "I'm not sure how to answer that. Could you rephrase?";
      }
      return out;
    }

    console.log("[plan-then-execute] installed");
  }

  boot();
})();