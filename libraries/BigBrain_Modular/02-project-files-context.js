/* Project files, GitHub sources, history retrieval, and reference libraries. */
/* ---------- project files + GitHub sources: the CODE decides which files are needed ---------- */
/* settings: more repos to search ("owner/repo", or "owner/*" for all of someone's repos) */
globalThis.__bigBrainModules.REPOS = [];
globalThis.__bigBrainModules.GH_TOKEN = ""; try { globalThis.__bigBrainModules.GH_TOKEN = localStorage.getItem("ghtoken") || ""; } catch (_) {}   // set it by typing  /token YOUR_TOKEN  in the chat
globalThis.__bigBrainModules.GH_SEARCH_ALL = false;       // when none of your own files match, search ALL of GitHub
globalThis.__bigBrainModules.SITE_REPO = "yacob247/yacob247.github.io";                 // the repo this page is published from
globalThis.__bigBrainModules.SITE_SAME_ORIGIN = /(^|\.)envizion\.work$|\.github\.io$/i.test(location.hostname);   // on your site: read files from the same origin
globalThis.__bigBrainModules.REF_BUDGET = 16000;
globalThis.__bigBrainModules.MAX_REFS = 3;
globalThis.__bigBrainModules.TREE_TTL = 3600e3;
globalThis.__bigBrainModules.SKIP_DIRS = new Set([".git", "node_modules", "__pycache__", ".vscode", ".github", ".cache", ".next", ".nuxt", ".output", ".turbo", "coverage", "vendor", "target", "photos", "fonts", "covers", "bios", "battleimages", "dist", "build"]);
globalThis.__bigBrainModules.CODE_EXT = new Set(["html", "htm", "js", "mjs", "cjs", "css", "json", "md", "txt", "py", "ts", "tsx", "jsx", "ps1", "glsl", "vert", "frag", "yml", "yaml", "toml", "xml", "sql", "graphql", "sh", "cs", "java", "go", "rs", "rb", "php", "vue", "svelte", "c", "cpp", "h", "kt", "swift"]);
globalThis.__bigBrainModules.STOP = new Set("the and for with that this from into make create build write generate using use want need please like some any all can you your then have has not but are was its just also more less new get got let give show add how what when where which who why our out too very much many using able will would should could about over under again".split(" "));
globalThis.__bigBrainModules.STOPW = new Set("the and for with that this from into have has not but are was its just also more less what show give tell find make read file lines line please about then them they your".split(" "));
globalThis.__bigBrainModules.tempFiles = [];
globalThis.__bigBrainModules.projFiles = [];
globalThis.__bigBrainModules.localFiles = [];
globalThis.__bigBrainModules.dfMap = new Map();
globalThis.__bigBrainModules.pathDf = new Map();
globalThis.__bigBrainModules.projReady = false;
globalThis.__bigBrainModules.useFiles = true;
globalThis.__bigBrainModules.projHandle = null;
// Audio is intentionally hidden from chat context until its transcript is complete.
// The audio file stays available in tempFiles for playback and local separation.
globalThis.__bigBrainModules.contextTempFiles = () => globalThis.__bigBrainModules.tempFiles.filter(f => f.selected !== false && (f.kind !== "audio" || !!f.extractedText));   // untick a file and the assistant never sees it
globalThis.__bigBrainModules.cfg = { repos: globalThis.__bigBrainModules.REPOS, token: globalThis.__bigBrainModules.GH_TOKEN, global: globalThis.__bigBrainModules.GH_SEARCH_ALL };
globalThis.__bigBrainModules.textCache = new Map();

globalThis.__bigBrainModules.idb = () => new Promise((res, rej) => { const r = indexedDB.open("projfiles", 1); r.onupgradeneeded = () => r.result.createObjectStore("kv"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });



globalThis.__bigBrainModules.cleanText = t => t.replace(/data:[^"')\s]{100,}/g, "").replace(/[A-Za-z0-9+\/=]{80,}/g, " ");
globalThis.__bigBrainModules.tokenize = t => (t.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().match(/[a-z][a-z0-9]{2,23}/g) || []);
globalThis.__bigBrainModules.flat = p => p.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
globalThis.__bigBrainModules.langOf = e => ({ js: "js", mjs: "js", cjs: "js", html: "html", htm: "html", css: "css", py: "python", json: "json", md: "md", ts: "ts", tsx: "tsx", jsx: "jsx" }[e] || "");

/* ----- GitHub ----- */
globalThis.__bigBrainModules.ghHeaders = () => { const h = { Accept: "application/vnd.github+json" }; if (globalThis.__bigBrainModules.cfg.token) h.Authorization = "Bearer " + globalThis.__bigBrainModules.cfg.token; return h; };






// which files are worth searching automatically (any file can still be forced with @name)

/* ----- put every source together ----- */


/* ----- search ALL of GitHub ----- */


/* ----- picking files for one request ----- */

// Retrieve only context that the current message needs. A complete new request
// starts with a clean context so old conversations cannot hijack it.





// files with an indexed body are scored on body + name; remote files are scored on their name first



/* ----- reference libraries (same folder as this page). Only for webpages / websites ----- */
globalThis.__bigBrainModules.LIB_CSS = ["classic.css", "transitions.css"];
globalThis.__bigBrainModules.LIB_NOTES = ["file-structure-and-linking.txt", "site-pages-reference.txt", "special-files-reference.txt"];
/* LIB_EMBED now lives in lib-embed.js (loaded by the <script src> tag above). */
globalThis.__bigBrainModules.libCache = {};
globalThis.__bigBrainModules.LIB_ALL = [...globalThis.__bigBrainModules.LIB_CSS, ...globalThis.__bigBrainModules.LIB_NOTES];



// the preview cannot reach files next to this page, so the CSS links are inlined there


// returns [{path, lang, text}]  — empty when nothing is relevant (then nothing is fetched or sent)
