(function(){
"use strict";
const C=window.PYTHON_COURSE;if(!C)return;
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>Array.from(r.querySelectorAll(s));
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const key="cl-python-progress-v1";
const getDone=()=>{try{return new Set(JSON.parse(localStorage.getItem(key)||"[]"))}catch{return new Set()}};
const saveDone=set=>localStorage.setItem(key,JSON.stringify(Array.from(set)));
const done=getDone();
const pct=Math.round(done.size/C.chapters.length*100);
const levelOrder=["Beginner","Intermediate","Advanced","Professional"];
function progressUI(){const count=$("#progress-count"),fill=$("#progress-fill"),percent=$("#progress-percent");if(count)count.textContent=done.size+" / "+C.chapters.length;if(fill)fill.style.width=pct+"%";if(percent)percent.textContent=pct+"% complete";}
function chapterLink(ch){return "lesson.html?id="+ch.id}
function renderCourse(){
 progressUI();const list=$("#curriculum-list");if(!list)return;
 let level="All",query="";
 const draw=()=>{const filtered=C.chapters.filter(ch=>(level==="All"||ch.level===level)&&((ch.title+" "+ch.goal+" "+ch.topics.join(" ")).toLowerCase().includes(query)));
 list.innerHTML=C.parts.map(part=>{const items=filtered.filter(ch=>ch.part===part.id);if(!items.length)return "";
 return '<section class="part-block"><div class="part-head"><span class="part-no">P'+String(part.id).padStart(2,"0")+'</span><div><h3>'+esc(part.title)+'</h3><p>Chapters '+part.first+'–'+part.last+' · '+esc(part.level)+'</p></div></div><div class="chapter-grid">'+items.map(ch=>'<a class="chapter-card '+(done.has(ch.id)?"done":"")+'" href="'+chapterLink(ch)+'"><div class="card-top"><span class="chapter-num">CHAPTER '+String(ch.id).padStart(2,"0")+'</span><span class="level">'+esc(ch.level)+'</span></div><h4>'+esc(ch.title)+'</h4><p>'+esc(ch.goal)+'</p><div class="card-bottom"><span>Open lesson →</span><span class="'+(done.has(ch.id)?"done-mark":"")+'">'+(done.has(ch.id)?"✓ Complete":"")+'</span></div></a>').join("")+'</div></section>';}).join("");
 const empty=$("#empty-state");if(empty)empty.style.display=filtered.length?"none":"block";
 };
 const search=$("#course-search");search?.addEventListener("input",()=>{query=search.value.trim().toLowerCase();draw()});
 $$(".filter[data-level]").forEach(b=>b.addEventListener("click",()=>{$$(".filter[data-level]").forEach(x=>x.classList.toggle("active",x===b));level=b.dataset.level;draw()}));
 draw();
}
function renderSidebar(current){const nav=$("#lesson-sidebar");if(!nav)return;nav.innerHTML=C.chapters.map(ch=>'<a class="'+(ch.id===current?"current":"")+'" href="'+chapterLink(ch)+'">Ch. '+String(ch.id).padStart(2,"0")+' · '+esc(ch.title)+(done.has(ch.id)?" ✓":"")+'</a>').join("");}
function renderLesson(){
 const target=$("#lesson-content");if(!target)return;
 const id=Math.min(62,Math.max(1,Number(new URLSearchParams(location.search).get("id"))||1));
 const ch=C.chapters.find(x=>x.id===id)||C.chapters[0],part=C.parts.find(x=>x.id===ch.part);
 const prev=C.chapters.find(x=>x.id===id-1),next=C.chapters.find(x=>x.id===id+1);
 renderSidebar(id);
 document.title="Chapter "+id+": "+ch.title+" — Python | Code Languages";
 const topicCards=ch.topics.map((t,i)=>'<article class="topic"><b>'+String(i+1).padStart(2,"0")+' · '+esc(t)+'</b><span>Study this idea, connect it to the chapter objective, and test your understanding with a small example.</span></article>').join("");
 target.innerHTML='<div class="breadcrumbs"><a href="./">Python course</a><span>/</span><span>'+esc(part.title)+'</span><span>/</span><span>Chapter '+id+'</span></div>'+
 '<header class="lesson-head"><p class="eyebrow">PART '+String(ch.part).padStart(2,"0")+' · CHAPTER '+String(id).padStart(2,"0")+'</p><h1>'+esc(ch.title)+'</h1><p class="hero-copy">'+esc(ch.goal)+'</p><div class="lesson-meta"><span class="tag">'+esc(ch.level)+'</span><span class="tag">'+ch.topics.length+' topics</span><span class="tag">'+esc(part.title)+'</span></div></header>'+
 '<section class="lesson-section"><p class="section-label">01 · Learning objectives</p><h2>What you should understand.</h2><p>'+esc(ch.goal)+' Work through the topic map in order. Write notes in your own words, run the example, and change one part of it to see what happens.</p><div class="callout">A useful habit: before running any code, predict its output. Then compare your prediction with the result and explain any difference.</div></section>'+
 '<section class="lesson-section"><p class="section-label">02 · Chapter map</p><h2>Topics covered in this chapter.</h2><div class="topic-grid">'+topicCards+'</div></section>'+
 '<section class="lesson-section"><p class="section-label">03 · Worked example</p><h2>See the idea in code.</h2><p>This example is a short companion exercise for the chapter. Read each line, predict the result, then copy it into the playground and experiment.</p><div class="codebox"><div class="codebox-head"><span>Python example · chapter '+id+'</span><button class="btn small" id="copy-example">Copy code</button></div><pre><code id="example-code">'+esc(ch.code)+'</code></pre><div class="output"><div class="output-label">Expected output</div>'+esc(ch.output)+'</div></div><div class="callout"><b>Read the example:</b> Identify the input values, the operation or decision being demonstrated, and the value that reaches the output. Change a value and run the code again.</div><a class="btn small" href="practice.html?chapter='+id+'">Open in Python playground ↗</a></section>'+
 '<section class="lesson-section"><p class="section-label">04 · Apply the concept</p><h2>Your practice task.</h2><div class="task"><h3>Try it yourself</h3><p>'+esc(ch.challenge)+'</p></div><div class="quiz"><h3>Knowledge check</h3><p>'+esc(ch.question)+'</p><button class="btn small primary" id="show-answer">Reveal explanation</button><div class="answer" id="quiz-answer">'+esc(ch.answer)+'</div></div></section>'+
 '<section class="lesson-section"><p class="section-label">05 · Course progress</p><h2>Record your progress.</h2><p>Completion is stored in this browser on this device. It is not sent to an account or server.</p><label class="checkline"><input type="checkbox" id="complete-chapter" '+(done.has(id)?"checked":"")+'> Mark Chapter '+id+' as complete</label></section>'+
 '<div class="lesson-actions"><div class="lesson-nav">'+(prev?'<a class="btn" href="'+chapterLink(prev)+'">← Previous</a>':'<a class="btn" href="./">← Course home</a>')+(next?'<a class="btn primary" href="'+chapterLink(next)+'">Next chapter →</a>':'<a class="btn primary" href="projects.html">Explore projects →</a>')+'</div><a class="back" href="./#curriculum">All chapters ↑</a></div>';
 $("#copy-example")?.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(ch.code);$("#copy-example").textContent="Copied"}catch{$("#copy-example").textContent="Select code to copy"}});
 $("#show-answer")?.addEventListener("click",()=>{$("#quiz-answer").classList.toggle("visible");$("#show-answer").textContent=$("#quiz-answer").classList.contains("visible")?"Hide explanation":"Reveal explanation"});
 $("#complete-chapter")?.addEventListener("change",e=>{if(e.target.checked)done.add(id);else done.delete(id);saveDone(done);renderSidebar(id);});
}
async function loadRuntime(){
 if(window.pyodide)return window.pyodide;
 const status=$("#runtime-status");if(status)status.textContent="Loading Python…";
 if(!window.loadPyodide){await new Promise((resolve,reject)=>{const s=document.createElement("script");s.src="https://cdn.jsdelivr.net/pyodide/v0.29.5/full/pyodide.js";s.onload=resolve;s.onerror=()=>reject(new Error("Could not load the Python runtime. Check your connection and try again."));document.head.appendChild(s)});}
 window.pyodide=await window.loadPyodide({indexURL:"https://cdn.jsdelivr.net/pyodide/v0.29.5/full/"});
 if(status)status.textContent="Python runtime ready";return window.pyodide;
}
function renderPractice(){
 const editor=$("#python-editor");if(!editor)return;
 const starter=editor.value;
 const params=new URLSearchParams(location.search);const chapter=C.chapters.find(x=>x.id===Number(params.get("chapter")));
 if(chapter)editor.value=chapter.code;
 const output=$("#python-output"),run=$("#run-python"),status=$("#runtime-status");
 $("#reset-code")?.addEventListener("click",()=>{editor.value=chapter?chapter.code:starter;output.textContent="Editor reset.";output.classList.add("placeholder")});
 $("#clear-output")?.addEventListener("click",()=>{output.textContent="Output cleared.";output.classList.add("placeholder")});
 run?.addEventListener("click",async()=>{run.disabled=true;run.textContent="Loading…";output.classList.remove("placeholder");output.textContent="Starting Python…";
 try{const pyodide=await loadRuntime();status.textContent="Python runtime ready";
 const source=editor.value;
 const wrapped="import io, sys\n_buffer = io.StringIO()\n_old_stdout = sys.stdout\nsys.stdout = _buffer\ntry:\n    exec("+JSON.stringify(source)+", {})\nexcept Exception as _error:\n    print(type(_error).__name__ + ': ' + str(_error))\nfinally:\n    sys.stdout = _old_stdout\n_buffer.getvalue()";
 const result=await pyodide.runPythonAsync(wrapped);output.textContent=String(result||"(Program finished with no printed output.)");
 }catch(error){output.textContent="Runtime error: "+error.message;status.textContent="Runtime unavailable";}
 finally{run.disabled=false;run.textContent="▶ Run Python";}});
}
const projects=[
["01","Personal greeting and calculator","Create a console program that asks for two values, validates them and presents useful calculations.","Beginner","Chapters 4–12"],
["02","Study planner and task tracker","Store tasks, mark them complete, filter them and save the list as JSON.","Beginner","Chapters 14–19, 27, 30"],
["03","Command-line inventory manager","Use dictionaries, functions, validation and file storage to manage a small product catalogue.","Intermediate","Chapters 17–21, 26–30"],
["04","Automated Word report","Generate a formatted Word report from structured records, add headings and tables, then save it.","Intermediate","Chapter 31"],
["05","Excel analysis workbook","Read tabular data, calculate summaries and create a formatted workbook with charts.","Intermediate","Chapters 31, 40–43"],
["06","Desktop productivity tool","Build a small window with form fields, buttons, status messages and persistent settings.","Advanced","Chapters 32–33, 57"],
["07","Database-backed web API","Create routes for records, validate requests and store information with parameterised database queries.","Advanced","Chapters 36–39"],
["08","Data analysis dashboard","Load a dataset, clean it, calculate group summaries and present clear visualisations.","Advanced","Chapters 40–44"],
["09","Text classifier experiment","Prepare text examples, build a baseline classifier and evaluate it on held-out data.","Advanced","Chapters 45–49"],
["10","Source-grounded AI assistant","Build a small retrieval workflow that cites its source snippets, validates structured output and records evaluation results.","Professional","Chapters 45–56"],
["11","Maintainable multi-module application","Separate the interface, domain logic, data access and configuration; test each layer and document the release.","Professional","Chapters 19–28, 51–56"],
["12","Computer vision explorer","Load a set of images, inspect image dimensions and channels, then compare a simple classification workflow.","Professional","Chapters 35, 45–48, 62"]
];
function renderProjects(){
 const host=$("#project-list");if(!host)return;let level="All",query="";
 const draw=()=>{const rows=projects.filter(p=>(level==="All"||p[3]===level)&&(p.join(" ").toLowerCase().includes(query)));host.innerHTML=rows.map(p=>'<article class="project-card"><p class="section-label">PROJECT '+p[0]+'</p><h3>'+esc(p[1])+'</h3><p>'+esc(p[2])+'</p><span class="level">'+esc(p[3])+'</span><p style="margin-top:12px;color:#a99aff;font-size:10px;font-weight:800">Related learning: '+esc(p[4])+'</p></article>').join("");};
 $("#project-search")?.addEventListener("input",e=>{query=e.target.value.toLowerCase();draw()});
 $$("[data-project-level]").forEach(b=>b.addEventListener("click",()=>{$$("[data-project-level]").forEach(x=>x.classList.toggle("active",x===b));level=b.dataset.projectLevel;draw()}));draw();
}
const terms=[
["Algorithm","A finite, clearly defined sequence of steps for solving a problem.","1"],
["Argument","A value supplied to a function when it is called.","4, 19"],
["API","A defined interface through which software components communicate.","38–39"],
["Boolean","A value that is either True or False.","6, 10"],
["Class","A definition used to create objects with related data and behaviour.","22–25"],
["Compiler","A program that translates source code into another representation.","1–2"],
["Dictionary","A mutable mapping that associates keys with values.","17"],
["Exception","An object representing an error or unusual condition during execution.","26–27"],
["Function","A reusable block of code that can accept inputs and return a result.","19–20"],
["Generator","A function or expression that produces values lazily during iteration.","18"],
["HTTP","A protocol used by clients and servers to exchange web requests and responses.","38–39"],
["Immutable","An object whose value or contents cannot be changed after creation.","6, 15"],
["Iterator","An object that supplies values one at a time through the iteration protocol.","18"],
["List","An ordered, mutable collection of Python objects.","14"],
["Machine learning","A field in which systems learn patterns from data to make predictions or decisions.","45–47"],
["Module","A Python file that can define and expose reusable names.","21"],
["Object","A value with an identity, a type and associated data or behaviour.","5–6, 22"],
["OOP","Object-oriented programming: organising software around objects and their relationships.","22–25"],
["Package","A way to organise related Python modules for reuse.","21"],
["Parameter","A name in a function definition that receives an argument.","19"],
["Pseudocode","A plain-language sketch of an algorithm that is not intended to run.","1"],
["Recursion","A technique where a function calls itself to solve a smaller version of a problem.","19"],
["SQL","A language for querying and changing relational database data.","36–37"],
["Variable","A name bound to a value or object so a program can refer to it.","5"],
["Virtual environment","An isolated Python environment for a project's installed packages.","3"],
["WebAssembly","A portable binary instruction format that allows code to run in compatible environments such as browsers.","Practice"]
];
function renderGlossary(){
 const host=$("#glossary-list");if(!host)return;const input=$("#glossary-search");
 const draw=()=>{const q=(input?.value||"").trim().toLowerCase();const rows=terms.filter(t=>t.join(" ").toLowerCase().includes(q));host.innerHTML=rows.map(t=>'<article class="term"><b>'+esc(t[0])+'</b><p>'+esc(t[1])+'</p><p style="color:#a99aff">Related: '+esc(t[2])+'</p></article>').join("")};input?.addEventListener("input",draw);draw();
}
const page=document.body.dataset.page;
if(page==="course")renderCourse();if(page==="lesson")renderLesson();if(page==="practice")renderPractice();if(page==="projects")renderProjects();if(page==="glossary")renderGlossary();
})();