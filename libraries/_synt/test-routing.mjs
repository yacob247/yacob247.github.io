// Loads the real routing module and runs the test plan's routing cases.
globalThis.__bigBrainModules = Object.create(null);
await import('./06-request-routing.functions.mjs');
// Load only the regex constants block (lines 1-47) from the initialiser; the rest touches DOM globals.
import { readFileSync, writeFileSync } from 'node:fs';
const here = new URL('.', import.meta.url);
const src = readFileSync(new URL('./06-request-routing.mjs', here), 'utf8').split('\n').slice(0, 47).join('\n');
writeFileSync(new URL('./_consts.mjs', here), src);
await import('./_consts.mjs');
await import('./03-attachments-media.functions.mjs');   // extractWebsite / fileMap helpers
await import('./05-python-calculator-web.functions.mjs');   // extractWebsite, normalizeSearchQuery
const M = globalThis.__bigBrainModules;
M.tempFiles = [];
M.canvases = [];
M.history = [];
M.historyFor = () => [];
M.fileMap = () => "";

const results = [];
const check = (name, cond, detail) => { results.push({ name, pass: !!cond, detail }); console.log((cond ? "PASS " : "FAIL ") + name + (detail ? "  -> " + detail : "")); };

// ---- helpers ----
M.tempFiles = [{ name: "Test_A1.docx", ext: "docx", selected: true }];
check("docx + change verb is a file edit", M.isFileEditTask(M.tempFiles, "In the attached Test_A1.docx, change the word 'IMPORTANT' to 'CRITICAL'. Keep it bold and red. Do not change the title or the last paragraph. Save as Test_A1_edited.docx and verify it worked."));
check("override: 'using Python'", M.pythonOverrideRequested("using Python, change IMPORTANT to CRITICAL"));
check("override: 'do not write HTML'", M.pythonOverrideRequested("change it. Do not write HTML."));
check("override: 'with python-docx'", M.pythonOverrideRequested("do it with python-docx"));
check("landing page is NOT a file edit", !M.isFileEditTask([], "build me a landing page"));
check("no verb, no edit task", !M.isFileEditTask(M.tempFiles, "what does this docx contain?"));
check("html attach + edit is not an office edit", !M.isFileEditTask([{ name: "site.html" }], "change the title"));

// ---- route() with explicit shortcuts (no model call) ----
M.tempFiles = [{ name: "Test_A1.docx", ext: "docx", selected: true }];
let it = await M.route("In the attached Test_A1.docx, change the word 'IMPORTANT' to 'CRITICAL'.");
check("route docx-edit -> PYODIDE", it && it.intent === "PYODIDE", JSON.stringify(it));

M.tempFiles = [{ name: "data.xlsx", ext: "xlsx", selected: true }];
it = await M.route("change cell A2 to 200");
check("route xlsx-edit -> PYODIDE", it && it.intent === "PYODIDE", JSON.stringify(it));

M.tempFiles = [];
it = await M.route("using Python, change IMPORTANT to CRITICAL. Do not write HTML.");
check("override route -> PYODIDE", it && it.intent === "PYODIDE", JSON.stringify(it));

// ---- parseIntent override: model says CODE, we must still get PYODIDE ----
M.tempFiles = [{ name: "Test_A1.docx", ext: "docx", selected: true }];
it = M.parseIntent("INTENT: CODE\nCANVAS: NONE", "change IMPORTANT to CRITICAL in the attached docx");
check("parseIntent CODE forced -> PYODIDE", it && it.intent === "PYODIDE", JSON.stringify(it));

M.tempFiles = [];
it = M.parseIntent("INTENT: CODE\nCANVAS: NONE", "using Python, change IMPORTANT to CRITICAL");
check("parseIntent + override -> PYODIDE", it && it.intent === "PYODIDE", JSON.stringify(it));

// ---- non-file task keeps CODE ----
it = M.parseIntent("INTENT: CODE\nCANVAS: NONE", "build me a landing page");
check("parseIntent landing page stays CODE", it && it.intent === "CODE", JSON.stringify(it));

// ---- verification prelude ----
check("verify prelude defined", typeof M.fileVerifyPrelude === "string" && /def _verify_file/.test(M.fileVerifyPrelude));
check("verifyOutputFiles defined", typeof M.verifyOutputFiles === "function");

const failed = results.filter(r => !r.pass);
console.log("\n" + (results.length - failed.length) + "/" + results.length + " passed");
process.exit(failed.length ? 1 : 0);
