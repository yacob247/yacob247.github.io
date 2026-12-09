/* Browser behaviour checks, request understanding, task routing, and conversation execution. */
/* ---------- Browser behavior checks and focused repair ---------- */



// A closed HTML document is a complete file even if the model hit its token limit.
// If the model started echoing a second full document after the first, keep the first.



globalThis.__bigBrainModules.REQUEST_REVIEW_SYSTEM = "You are a strict request-compliance reviewer. Compare the original user request, recent context, and generated file. Verify the exact subject, deliverable, format, explicit exclusions, required assets, and whether a requested standalone file is actually self-contained and complete. A working but unrelated result or a violated explicit constraint is a failure. Report only clear mismatches; do not invent optional requirements. Do not reveal chain-of-thought. Reply in exactly this format:\nRESULT: PASS or FAIL\nMISMATCH: one concise concrete mismatch, or NONE.";




/* ---------- Understand the request first, then act ---------- */
// Read the whole request and relevant nearby context before selecting or sequencing tools.
// For lookups it also pulls out ONLY the subject, so role-play and filler ("you are a donkey, tell me who is X") never end up in the search.
globalThis.__bigBrainModules.INTENT_SYSTEM = "You are Big Brains intent router. Before choosing a tool, understand the complete latest user message and the relevant nearby turns. Identify the users goal, intended subject, and whether the user is asking for information, conversation, or an action.\nMath requests: First interpret the latest message and nearby conversation to determine whether the user asks for an exact calculation, a math explanation, a correction, or something else. Use PYTHON for numeric evaluation when requested, even for simple arithmetic. Use CHAT for conceptual questions that do not ask for evaluation. Do not let an arithmetic expression override a broader contextual request.\nAvailable actions: CHAT for conversation and ordinary answers; SEARCH for explicit web lookups or facts that need current, obscure, or verifiable external evidence; CODE for creating or editing code and canvas artifacts; PYTHON for calculations and data analysis; PYODIDE for attached-file operations and creating or editing PDF, Word, and PowerPoint files. If research is a prerequisite to an artifact, keep the artifact builder as INTENT and set RESEARCH: YES with a focused QUERY so the app performs research and then creates the requested file. Local interface actions should be handled locally and must not be searched.\nExamples of local actions: open or create an empty canvas, open an uploaded audio or image, inspect an attachment, or run an enabled on-device media tool. The phrase open the canvas please empty means open a blank canvas; it is not a web query. Mentioning a topic, person, place, model, audio, or the word search as a complaint does not by itself request web search.\nUse SEARCH only when the user explicitly asks to search or when a current, obscure, or evidence-sensitive factual answer benefits from research. An enabled Search control allows a useful lookup but does not force one. For search, identify the actual entity and requested fact from context, correct obvious typos, then form a natural focused query using standard names and synonyms. Do not copy all filler, search for isolated dictionary terms, or assume the exact wording must exist online.\nUse CHAT for greetings, opinions, explanations from stable common knowledge, capability questions, short follow-ups, and reactions to the previous reply. Treat the latest user message as authoritative; use prior turns to understand it, not replace it. Treat assistant claims and ASR transcripts as fallible.\nFor a supplied URL that the user asks you to inspect or summarize, open that URL and read its page. For broader site research, search relevant categories and read matching pages. Preserve the requested language, format, constraints, and scope. Never claim a tool ran or a source was checked when it did not.\nReturn exactly six lines:\\nINTENT: SEARCH or CHAT or CODE or PYTHON or PYODIDE\\nQUERY: focused query or none\\nRESEARCH: YES or NO\\nCHECK: YES or NO\\nFILES: YES or NO\\nCANVAS: existing canvas number or NONE";
globalThis.__bigBrainModules.ROUTE_RECHECK_SYSTEM = "You are Big Brains intent router reassessing the users original request after a search attempt. Read the original request, relevant conversation, and evidence together. Decide whether the search answered the real question, whether a better focused search is needed, or whether the request was actually a local action or chat.\nDo not keep searching just because the first results were weak. Correct the search subject using context, common names, synonyms, and the requested fact. Never treat an unrelated result or earlier assistant guess as evidence. If the user asked to open an empty canvas or perform another local action, choose CHAT or CODE as appropriate and do not search.\nReturn exactly five lines:\\nINTENT: SEARCH or CHAT or CODE or PYTHON or PYODIDE\\nQUERY: focused query or none\\nRESEARCH: YES or NO\\nCHECK: YES or NO\\nFILES: YES or NO";
globalThis.__bigBrainModules.FILLER = /\b(sir|please|pls|plz|bro|dude|mate|man|thanks|thx|haha+h*|lol)\b/gi;
globalThis.__bigBrainModules.cleanQuery = s => String(s || "").replace(globalThis.__bigBrainModules.FILLER, " ").replace(/["“”`]/g, "").replace(/[?!.,]+$/, "").replace(/\s+/g, " ").trim().slice(0, 80);










// ---- search policy: code-level guard so a small model's guess can never force (or ignore) a search ----
globalThis.__bigBrainModules.NO_SEARCH = /\b(?:do\s*n[o']?t|dont|don'?t|do\s+nto|never|stop|without|avoid)\s+(?:\w+\s+){0,2}(?:search\w*|research\w*|google|look\s*(?:it\s*)?up|browse|the\s+web|internet)\b|\bno\s+(?:web\s+)?(?:search\w*|research\w*|googling|lookups?)\b/i;
globalThis.__bigBrainModules.ASKS_SEARCH = /\b(?:search|searx\w*|google|look\s*up|lookup|look\s+into|check\s+online|find\s+(?:it\s+)?online)\b|\/web\b/i;
globalThis.__bigBrainModules.RETRY_SEARCH = /\bno[,\s]+(?:research|search)\s+again\b|^\s*(?:no[, ]+)?(?:(?:please|just)\s+)?(?:research|search)(?:\s+(?:it|that|him|her|them))?(?:\s+(?:up|again))?(?:\s+(?:man|bro|mate|dude))?[!. ]*$/i;
// Engine/search commands are controls for the current lookup, not its subject.
globalThis.__bigBrainModules.SEARCH_DIRECTIVE = /^\s*(?:(?:ok(?:ay)?|yes|yeah|please|man|bro|mate)\s+)*(?:(?:use|try|do)\s+)?(?:(?:the\s+)?(?:web\s+)?search(?:es)?|(?:duckduckgo|google|gogole|bing)(?:\s+or\s+(?:duckduckgo|google|gogole|bing))*\s+search(?:es)?)(?:\s+(?:again|for\s+me))?(?:\s+(?:man|bro|mate|dude))?[!. ]*$/i;
// Short corrections qualify the previous subject; search both together.
globalThis.__bigBrainModules.SUBJECT_CORRECTION = /^\s*(?:no[, ]+)?(?:it(?:'s|\s+is)|that(?:'s|\s+is)|actually|i\s+mean)\s+(?:a\s+|an\s+)?(?:restaurant|cafe|café|shop|store|business|person|place|website|app)\b/i;
globalThis.__bigBrainModules.READS_URL = /\b(?:what|tell\s+me\s+about|describe|explain|summari[sz]e|open|read|review|inspect|visit|check)\b/i;
globalThis.__bigBrainModules.NEEDS_FRESH = /\b(?:latest|newest|current(?:ly)?|today|tonight|right now|breaking|news|event(?:s)?|calendar|date|dates|holiday(?:s)?|festival(?:s)?|celebration(?:s)?|observance|ramadan|eid|diwali|easter|lunar|price of|weather|forecast|live score|stock price|exchange rate|who won|release date|just (?:released|announced)|this (?:week|month|year)|subscriber count|subscribers?|follower count|followers?|following count|social media stats|audience size)\b/i;
globalThis.__bigBrainModules.FACT_Q = /^\s*(?:(?:ok|and|so|now|then)\s+)*(?:who\s+(?:is|was|are|were)|when\s+(?:was|did|is)|where\s+(?:is|was)|how\s+(?:old|tall|rich)\s+is|what\s+happened\s+(?:to|with))\s+(?!you\b|i\b|we\b|me\b|your\b)\S+|\bis\s+.{2,60}?\s+(?:married|dating|alive|dead|real|still\s+\w+)\b|\btell\s+me\s+about\s+(?!you\b|yourself\b)\S+/i;
globalThis.__bigBrainModules.SPECIFIC_DEFINITION_Q = /^\s*(?:ok\s+)?what\s+(?:is|are)\s+(?!a\s|an\s|the\s).{0,70}\b(?:ai|website|school|university|company|organization|organisation|app|software|service|brand|platform)\b/i;
globalThis.__bigBrainModules.NAMED_DEFINITION_Q = /^\s*(?:(?:ok|and|so|now)\s+)*what\s+(?:is|are)\s+(?!(?:a|an|the)\s)[\p{L}\d][\p{L}\d'.-]*(?:\s+[\p{L}\d][\p{L}\d'.-]*){0,5}\s*[?.!]*$/iu;
globalThis.__bigBrainModules.ABOUT_ASSISTANT = /\bhow\s+(?:fast|quick|good|smart|big|old)\s+are\s+you\b|\bare\s+you\s+(?:able|fast|smart|an?\s+ai)\b|\bwho\s+(?:made|created|built|trained)\s+you\b|\bwhat\s+(?:model|are)\s+you\b|\bwho\s+are\s+you\b|\byour\s+(?:speed|name|model|abilities|limits)\b/i;
globalThis.__bigBrainModules.ANSWER_FORMAT_ONLY = /^(?:(?:and|so|then|but|also|ok|okay|please)\s+)*(?:tell me\s+)?(?:yes or no|answer yes or no|just yes or no|what is the answer)[?.! ]*$/i;



globalThis.__bigBrainModules.LANGUAGE_CODES = new Map(Object.entries({
  english:"en", en:"en", arabic:"ar", ar:"ar", french:"fr", fr:"fr", spanish:"es", es:"es", german:"de", de:"de", urdu:"ur", ur:"ur", turkish:"tr", tr:"tr", russian:"ru", ru:"ru", hindi:"hi", hi:"hi", japanese:"ja", ja:"ja", korean:"ko", ko:"ko", chinese:"zh-CN", mandarin:"zh-CN", "simplified chinese":"zh-CN", "traditional chinese":"zh-TW", cantonese:"zh-TW", portuguese:"pt", pt:"pt", "brazilian portuguese":"pt-BR", italian:"it", it:"it", dutch:"nl", nl:"nl", indonesian:"id", id:"id", malay:"ms", ms:"ms", persian:"fa", farsi:"fa", hebrew:"he", bengali:"bn", swahili:"sw", somali:"so", tamil:"ta", telugu:"te", punjabi:"pa", greek:"el", polish:"pl", ukrainian:"uk", filipino:"tl", tagalog:"tl", danish:"da", finnish:"fi", norwegian:"no", swedish:"sv", czech:"cs", romanian:"ro", hungarian:"hu", serbian:"sr", croatian:"hr", bulgarian:"bg", amharic:"am", hausa:"ha", yoruba:"yo", zulu:"zu", thai:"th", vietnamese:"vi", nepali:"ne", burmese:"my", khmer:"km", lao:"lo", afrikaans:"af", albanian:"sq", armenian:"hy", azerbaijani:"az", basque:"eu", belarusian:"be", bosnian:"bs", catalan:"ca", estonian:"et", georgian:"ka", gujarati:"gu", icelandic:"is", irish:"ga", kazakh:"kk", kannada:"kn", lithuanian:"lt", macedonian:"mk", malayalam:"ml", maltese:"mt", marathi:"mr", mongolian:"mn", pashto:"ps", slovak:"sk", slovenian:"sl", uzbek:"uz", welsh:"cy", luxembourgish:"lb", "haitian creole":"ht", esperanto:"eo", frisian:"fy", galician:"gl", hawaiian:"haw", hmong:"hmn", igbo:"ig", javanese:"jv", kinyarwanda:"rw", kurdish:"ku", kyrgyz:"ky", latvian:"lv", malagasy:"mg", maori:"mi", odia:"or", samoan:"sm", "scots gaelic":"gd", sesotho:"st", shona:"sn", sindhi:"sd", sinhala:"si", sundanese:"su", tajik:"tg", tatar:"tt", turkmen:"tk", uyghur:"ug", xhosa:"xh", yiddish:"yi", cebuano:"ceb", ceb:"ceb", "haitian":"ht", haw:"haw", hmn:"hmn"
}).map(([name, code]) => [name.toLowerCase(), code]));








// Subject for a lookup: the user's wording minus filler; "search him up" borrows the subject from the last real question.















// hooks used by chats.js (new chat / open a saved chat)
window.__chat = {
  reset() { window.__envLiveInterpreterStop?.("Interpreter stopped because this chat was cleared."); globalThis.__bigBrainModules.history = []; globalThis.__bigBrainModules.canvases.length = 0; globalThis.__bigBrainModules.activeId = null; globalThis.__bigBrainModules.lastId = null; globalThis.__bigBrainModules.nextId = 1; globalThis.__bigBrainModules.target = null; globalThis.__bigBrainModules.tempFiles = []; globalThis.__bigBrainModules.pendingSearch = globalThis.__bigBrainModules.pendingThink = globalThis.__bigBrainModules.activeThinkMode = false; globalThis.__bigBrainModules.activeTaskRequest = globalThis.__bigBrainModules.activeTaskPlan = ""; (0, globalThis.__bigBrainModules.updateRequestModes)(); (0, globalThis.__bigBrainModules.$)("log").innerHTML = ""; (0, globalThis.__bigBrainModules.renderTabs)(); (0, globalThis.__bigBrainModules.renderCode)(); (0, globalThis.__bigBrainModules.updateTemp)(); (0, globalThis.__bigBrainModules.updateChip)(); (0, globalThis.__bigBrainModules.$)("right").style.display = "none"; },
  show(role, text, cv, imageData = "", imagePrompt = "", attachments = [], formattedHtml = "", audioOutputs = []) {
    if (role === "user") { globalThis.__bigBrainModules.history.push({ role: "user", content: text }); return (0, globalThis.__bigBrainModules.addUser)(text,attachments); }
    const b = (0, globalThis.__bigBrainModules.addAssistant)(text);
    if(formattedHtml)b.querySelector(".t").innerHTML=formattedHtml;else (0, globalThis.__bigBrainModules.plain)(b.querySelector(".t"),text||"");
    b.querySelectorAll("a[data-chat-ref]").forEach(link=>link.onclick=event=>{event.preventDefault();window.CHATS?.open(link.dataset.chatRef);});
    for(const f of audioOutputs){const card=(0, globalThis.__bigBrainModules.buildAudioCard)({name:f.name,blob:f.blob,extractedText:"Saved generated audio output."});b.querySelector(".t").append(card);}
    if (imageData) {
      const figure = document.createElement("figure"); figure.className = "generated-image-result saved-generated-image";
      const image = document.createElement("img"); image.src = imageData; image.alt = "Generated image saved with this chat"; image.loading = "lazy"; figure.append(image);
      const caption = document.createElement("figcaption"); caption.textContent = "Generated image saved with this chat"; figure.append(caption);
      if (imagePrompt) { const details = document.createElement("details"), summary = document.createElement("summary"), promptText = document.createElement("p"); summary.textContent = "Image prompt used"; promptText.textContent = imagePrompt; details.append(summary, promptText); figure.append(details); }
      b.querySelector(".t").append(figure);
    }
    if (cv && cv.code) { const c = (0, globalThis.__bigBrainModules.newCanvas)(cv.lang); c.name = cv.name; c.code = cv.code; c.complete = true; c.originalPrompt = [...globalThis.__bigBrainModules.history].reverse().find(m => m.role === "user")?.content || ""; c.lastPrompt = c.originalPrompt; globalThis.__bigBrainModules.lastId = c.id; (0, globalThis.__bigBrainModules.linkCard)(b, c); }
    globalThis.__bigBrainModules.history.push({ role: "assistant", content: text || (cv ? "AI-generated canvas artifact " + cv.name + " (" + cv.lang + ")." : "") });
    b.querySelector(".acts").style.display = "flex"; return b;
  }
};
window.__envizionUndoCanvas = snap => {
  if (snap && snap.removeId) {
    const c = (0, globalThis.__bigBrainModules.getC)(snap.removeId); if (!c) return false;
    document.querySelectorAll('.card[data-cid="' + c.id + '"]').forEach(x => x.remove());
    const at = globalThis.__bigBrainModules.canvases.findIndex(x => x.id === c.id); if (at >= 0) globalThis.__bigBrainModules.canvases.splice(at, 1);
    if (globalThis.__bigBrainModules.activeId === c.id) globalThis.__bigBrainModules.activeId = globalThis.__bigBrainModules.canvases.at(-1)?.id ?? null;
    if (globalThis.__bigBrainModules.target === c.id) globalThis.__bigBrainModules.target = null;
    (0, globalThis.__bigBrainModules.renderTabs)(); (0, globalThis.__bigBrainModules.renderCode)(); (0, globalThis.__bigBrainModules.updateChip)(); if (!globalThis.__bigBrainModules.canvases.length) (0, globalThis.__bigBrainModules.$)("right").style.display = "none"; else (0, globalThis.__bigBrainModules.activate)(globalThis.__bigBrainModules.activeId);
    return true;
  }
  const c = snap && (0, globalThis.__bigBrainModules.getC)(snap.id); if (!c) return false;
  c.code = snap.code; c.complete = snap.complete; (0, globalThis.__bigBrainModules.renderCode)(); (0, globalThis.__bigBrainModules.updateCard)(c); (0, globalThis.__bigBrainModules.renderTabs)(); (0, globalThis.__bigBrainModules.activate)(c.id); return true;
};
window.__envizionExportCanvas = () => {
  const c = (0, globalThis.__bigBrainModules.getC)(globalThis.__bigBrainModules.activeId); if (!c) return null;
  return { name: c.name || (0, globalThis.__bigBrainModules.fileName)(c.lang), language: c.lang || "text", code: c.code || "" };
};

(0, globalThis.__bigBrainModules.$)("searchmode").onclick = () => { globalThis.__bigBrainModules.pendingSearch = !globalThis.__bigBrainModules.pendingSearch; (0, globalThis.__bigBrainModules.updateRequestModes)(); (0, globalThis.__bigBrainModules.$)("in").focus(); };
(0, globalThis.__bigBrainModules.$)("thinkmode").onclick = () => { globalThis.__bigBrainModules.pendingThink = !globalThis.__bigBrainModules.pendingThink; (0, globalThis.__bigBrainModules.updateRequestModes)(); (0, globalThis.__bigBrainModules.$)("in").focus(); };
(0, globalThis.__bigBrainModules.$)("go").onclick = () => { if (globalThis.__bigBrainModules.busy) { globalThis.__bigBrainModules.stopFlag = true; globalThis.__bigBrainModules.engine?.interruptGenerate(); if (globalThis.__bigBrainModules.PY.pending.size) globalThis.__bigBrainModules.PY.cancel("Stopped"); if (globalThis.__bigBrainModules.CALC.pending.size) globalThis.__bigBrainModules.CALC.cancel("Stopped"); } else (0, globalThis.__bigBrainModules.send)(); };
(0, globalThis.__bigBrainModules.$)("in").oninput = () => { const i = (0, globalThis.__bigBrainModules.$)("in"); i.style.height = "26px"; i.style.height = Math.min(i.scrollHeight, 160) + "px"; };
(0, globalThis.__bigBrainModules.$)("in").onkeydown = e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); (0, globalThis.__bigBrainModules.send)(); } };
