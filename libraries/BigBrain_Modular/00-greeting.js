/* Greeting and time-of-day display. */
/* ===== greeting ===== */
(function(){const h=document.getElementById("hello"),t=document.getElementById("hi");
function tick(){const H=new Date().getHours();
const g=H>=5&&H<12?["Good morning",0]:H<17&&H>=12?["Good afternoon",0]:H>=17&&H<21?["Good evening",0]:["Good night",1];
t.textContent=(g[1]?"\u{1F319} ":"")+g[0];h.classList.toggle("night",!!g[1]);}
tick();setInterval(tick,60000);})();
