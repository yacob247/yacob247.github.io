(async function () {
"use strict";
const root=document.getElementById("player");
const slug=document.body.dataset.instrument||location.pathname.split("/").pop().replace(/\.html$/,"");
const $=id=>document.getElementById(id);
const esc=s=>String(s||"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const noteName=n=>["C","C♯","D","D♯","E","F","F♯","G","G♯","A","A♯","B"][n%12]+(Math.floor(n/12)-1);
const payload=await fetch("./catalog.json").then(r=>{if(!r.ok)throw new Error("Instrument catalogue could not be loaded.");return r.json();});
const info=(payload.instruments||[]).find(x=>x.slug===slug);
if(!info){root.innerHTML='<div class="player-wrap"><div class="empty-state"><b>Instrument not found</b><a href="./">Return to the collection ↗</a></div></div>';return;}
const name=(info.name||"").toLowerCase(),family=info.family||"Other";
const isKeyboard=family==="Keyboards"||/keyboard|piano|harpsichord|clavichord|organ|celesta|virginal|clavinet|mellotron/.test(name);
const isVoice=family==="Voice";
const isString=(family==="Strings"||/guitar|banjo|mandolin|oud|lute|harp|zither|sitar|koto|shamisen|biwa|dulcimer|autoharp|charango|balalaika|bouzouki/.test(name))&&!/vibraphone|kalimba|steelpan/.test(name);
const isDrum=(family==="Drums"||/drum|tabla|bongo|conga|timbale|taiko|djembe|cajon|bodhran|tambourine|gong|cymbal|cowbell|maraca|shaker|castanet|claves|woodblock|ratchet|udu|ghatam/.test(name));
const isMetal=info.kind==="metal"||/xylophone|marimba|vibraphone|glockenspiel|steelpan|kalimba|handpan|bell|chime|crotale/.test(name);
const isBrass=family==="Brass and lip-blown",isWind=family==="Woodwinds and reeds";
root.innerHTML=
'<div class="player-wrap">'+
'<a class="back" href="./">← Back to the instrument collection</a>'+
'<header class="player-head"><div><div class="eyebrow"><span class="eyebrow-line"></span> ENVIZION AUDIO LIBRARY · '+esc(family.toUpperCase())+'</div><h1>'+esc(info.name)+'</h1><p>'+esc(info.group||"Instrument")+' · dedicated playable instrument workspace</p><div class="pills"><span class="pill">'+esc(family)+'</span><span class="pill">'+esc(info.group||"Instrument")+'</span><span class="pill">Instrument-specific controls</span></div></div><div class="head-actions"><a class="toplink" href="../music/">AI Music Studio ↗</a><a class="toplink" href="./">All instruments</a></div></header>'+
'<main class="studio-grid"><div><section class="visual-stage"><div class="stage-heading"><h2>Instrument study</h2><div class="stage-switch"><button class="active" id="view2d" type="button">2D study</button><button id="viewPhoto" type="button" hidden>Reference photo</button></div></div><div class="instrument-art-wrap"><canvas class="instrument-art" id="instrumentArt" width="1200" height="650" role="img" aria-label="Illustration of '+esc(info.name)+'"></canvas><img class="instrument-photo hidden" id="instrumentPhoto" alt="Reference photograph of '+esc(info.name)+'" loading="lazy"></div><div class="art-caption"><span id="artCaption">FORM · MATERIAL · PLAYING MECHANISM</span><span id="photoCredit">LIVE CANVAS RENDER</span></div><div class="visualizer"><canvas id="scope" width="1100" height="150"></canvas></div></section>'+
'<section class="performance-card"><div class="performance-head"><div><h2>Play '+esc(info.name)+'</h2><p id="surfaceHelp">Touch, click, use your computer keyboard or connect MIDI.</p></div><span id="status" class="ready"><i></i><span>Audio not loaded</span></span></div><div id="performance" class="play-surface"></div><div class="performance-controls"><button class="btn" id="demo">▶ Play demonstration</button><button class="btn secondary" id="stop">■ Stop all</button><button class="btn ghost" id="midi">Connect MIDI</button><span class="midi-status" id="midiStatus">MIDI not connected</span></div><div id="notice" class="notice" role="status"></div></section></div>'+
'<aside class="control-card"><h2>Audio & performance</h2><div class="source-box"><strong id="source">Audio engine: ready on demand</strong><small id="sourceDetail">Recorded samples load when available. Fallback synthesis is matched to the instrument family; a guitar is never silently replaced with a piano.</small></div>'+
'<div class="control"><label for="volume">Master volume <output id="volumeV">78%</output></label><input id="volume" type="range" min="0" max="100" value="78"></div>'+
'<div class="control"><label for="reverb">Room / reverb <output id="reverbV">22%</output></label><input id="reverb" type="range" min="0" max="70" value="22"></div>'+
'<div class="control"><label for="tone">Brightness <output id="toneV">68%</output></label><input id="tone" type="range" min="10" max="100" value="68"></div>'+
'<div class="control"><label for="transpose">Transpose <output id="transposeV">0 semitones</output></label><input id="transpose" type="range" min="-12" max="12" value="0"></div>'+
'<div class="control"><label for="release">Note release <output id="releaseV">42%</output></label><input id="release" type="range" min="5" max="100" value="42"></div>'+
'<div class="control-note">The instrument illustration is an original responsive 2D study. Audio labels distinguish a mapped sample, a related reference timbre and generated synthesis.</div>'+
'<div class="sample-credits">Audio libraries: <a href="https://github.com/gleitz/midi-js-soundfonts" target="_blank" rel="noopener">FluidR3 General MIDI</a> (CC BY 3.0), <a href="https://versilian-studios.com/vcsl/" target="_blank" rel="noopener">VCSL</a> (CC0), and <a href="https://github.com/danigb/smplr" target="_blank" rel="noopener">smplr</a> (MIT).</div></aside></main>'+
'<section class="about-card"><h2>About this instrument</h2><p><b>'+esc(info.name)+'</b> is catalogued in <b>'+esc(family)+'</b> → <b>'+esc(info.group||"Instrument")+'</b>. Its playing surface is selected for its instrument family, rather than forcing every instrument into a piano keyboard.</p><p>Sound availability is shown honestly: a mapped sample is used when the catalogue has one; otherwise the player tries a matching VCSL recording, a clearly labelled reference timbre, or its own browser synthesis model.</p></section></div>';

const status=$("status"),notice=$("notice"),source=$("source"),sourceDetail=$("sourceDetail");
function say(s){notice.textContent=s;notice.classList.add("show");}
function setStatus(s,yes){status.classList.toggle("loaded",!!yes);status.querySelector("span").textContent=s;}

function drawInstrument(){
 const c=$("instrumentArt"),g=c.getContext("2d"),W=c.width,H=c.height,n=name;
 const wood=g.createLinearGradient(180,80,930,570);wood.addColorStop(0,"#edcf9d");wood.addColorStop(.35,"#b77b48");wood.addColorStop(.72,"#73452b");wood.addColorStop(1,"#261a16");
 const brass=g.createLinearGradient(120,100,1080,550);brass.addColorStop(0,"#fff0bd");brass.addColorStop(.25,"#d8ad62");brass.addColorStop(.55,"#8b6537");brass.addColorStop(.8,"#edcf8c");brass.addColorStop(1,"#624625");
 const steel=g.createLinearGradient(160,100,900,570);steel.addColorStop(0,"#eff4ef");steel.addColorStop(.25,"#889ba6");steel.addColorStop(.5,"#e1e9e4");steel.addColorStop(.75,"#4c606d");steel.addColorStop(1,"#1b2b37");
 const ell=(x,y,rx,ry,fill,stroke,sw)=>{g.beginPath();g.ellipse(x,y,rx,ry,0,0,Math.PI*2);g.fillStyle=fill;g.fill();if(stroke){g.lineWidth=sw||3;g.strokeStyle=stroke;g.stroke();}};
 const ln=(x,y,X,Y,col,w)=>{g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.strokeStyle=col||"#e8dfcc";g.lineWidth=w||2;g.stroke();};
 const round=(x,y,w,h,r,fill,stroke)=>{g.beginPath();g.roundRect(x,y,w,h,r);g.fillStyle=fill;g.fill();if(stroke){g.strokeStyle=stroke;g.lineWidth=4;g.stroke();}};
 g.clearRect(0,0,W,H);const bg=g.createLinearGradient(0,0,W,H);bg.addColorStop(0,"#12232e");bg.addColorStop(.55,"#0c1924");bg.addColorStop(1,"#09121b");g.fillStyle=bg;g.fillRect(0,0,W,H);
 const halo=g.createRadialGradient(600,320,10,600,320,520);halo.addColorStop(0,"#517e7830");halo.addColorStop(1,"#0a141d00");g.fillStyle=halo;g.fillRect(0,0,W,H);
 g.strokeStyle="#d5e5e80c";g.lineWidth=1;for(let x=0;x<W;x+=60){ln(x,0,x,H,"#d5e5e80c",1);}for(let y=0;y<H;y+=60){ln(0,y,W,y,"#d5e5e80c",1);}ell(600,555,450,30,"#0005",null,0);
 g.save();g.shadowColor="#0009";g.shadowBlur=22;g.shadowOffsetY=17;
 if(isString){
   if(/harp/.test(n)){
     g.beginPath();g.moveTo(300,535);g.quadraticCurveTo(360,330,420,145);g.quadraticCurveTo(555,50,790,115);g.quadraticCurveTo(880,140,937,240);g.lineTo(880,280);g.quadraticCurveTo(770,155,670,174);g.quadraticCurveTo(545,193,472,350);g.lineTo(408,550);g.closePath();g.fillStyle=wood;g.fill();g.strokeStyle="#281d19";g.lineWidth=10;g.stroke();
     for(let i=0;i<25;i++)ln(430+i*18,170+i*2.7,415+i*17,520-i*3.2,i%3===0?"#d8c9a5":"#eee4cd",1.5);
     round(275,525,180,24,5,"#9b7045","#34251b");
   }else if(/violin|fiddle|viola|cello|violoncello|double bass|contrabass/.test(n)){
     const cello=/cello|double bass|contrabass/.test(n),s=cello?1.2:1;g.save();g.translate(590,325);g.scale(s,s);
     round(-23,-255,46,195,15,"#5b3826","#251914");ell(0,-270,30,31,wood,"#2b1c14",5);
     g.beginPath();g.moveTo(-18,-88);g.bezierCurveTo(-120,-150,-168,-38,-119,58);g.bezierCurveTo(-174,166,-91,218,0,212);g.bezierCurveTo(91,218,174,166,119,58);g.bezierCurveTo(168,-38,120,-150,18,-88);g.bezierCurveTo(10,-55,10,-38,0,-30);g.bezierCurveTo(-10,-38,-10,-55,-18,-88);g.closePath();const q=g.createRadialGradient(-42,-80,10,0,42,245);q.addColorStop(0,"#efce91");q.addColorStop(.4,"#aa6f3f");q.addColorStop(.85,"#6c3e26");q.addColorStop(1,"#281b17");g.fillStyle=q;g.fill();g.strokeStyle="#2a1b15";g.lineWidth=8;g.stroke();g.strokeStyle="#e5c28b";g.lineWidth=2;g.stroke();
     for(const x of [-58,58]){g.beginPath();g.moveTo(x,5);g.bezierCurveTo(x-18,22,x-16,62,x,77);g.strokeStyle="#241911";g.lineWidth=8;g.stroke();}
     round(-8,35,16,111,3,"#dfc28c",null);round(-53,137,106,12,3,"#38271e",null);for(let i=0;i<4;i++)ln(-10+i*7,-263,-10+i*7,148,"#e7e1d1",1.5);g.restore();
   }else if(/koto|zither|dulcimer|autoharp/.test(n)){
     g.beginPath();g.moveTo(235,220);g.lineTo(1010,250);g.lineTo(950,485);g.lineTo(285,515);g.closePath();g.fillStyle=wood;g.fill();g.strokeStyle="#36251b";g.lineWidth=10;g.stroke();
     for(let i=0;i<15;i++){const x=310+i*43;ln(x,235,x-35,496,i%3===0?"#f4e6c8":"#ded3bd",1.7);g.beginPath();g.moveTo(x-25,340+i*3);g.lineTo(x+3,350+i*3);g.lineTo(x-12,370+i*3);g.closePath();g.fillStyle="#d3b47d";g.fill();}
     round(270,488,690,18,4,"#513624","#cba16b");
   }else if(/banjo/.test(n)){
     ell(385,355,172,172,"#b6a58b","#47372a",14);ell(385,355,153,153,"#e9e1cf","#8b795e",5);ell(385,355,124,124,"#d7c8a9","#b5a17b",2);
     for(let i=0;i<18;i++){const a=i*Math.PI/9;ln(385+Math.cos(a)*158,355+Math.sin(a)*158,385+Math.cos(a)*176,355+Math.sin(a)*176,"#d8dfe0",3);}
     round(530,325,520,66,8,"#7b5638","#2b211c");for(let i=0;i<5;i++)ln(490,337+i*12,1090,331+i*12,"#eee5d0",1.6);round(1030,305,90,105,16,wood,"#302219");
   }else if(/oud|lute|mandolin|bouzouki|balalaika|charango|cuatro|tiple|tres|vihuela|sitar|shamisen|biwa/.test(n)){
     g.beginPath();g.moveTo(370,190);g.bezierCurveTo(210,220,165,390,290,492);g.bezierCurveTo(370,560,520,500,560,400);g.bezierCurveTo(610,290,520,165,370,190);g.closePath();g.fillStyle=wood;g.fill();g.strokeStyle="#36251b";g.lineWidth=9;g.stroke();
     if(/sitar/.test(n)){ell(405,366,100,115,"#b47b47","#40271c",7);ell(405,366,47,55,"#171b1b","#d7b77f",5);ell(485,450,52,42,wood,"#3f2b20",5);}else{ell(405,365,65,65,"#523a28","#e1bd84",7);ell(405,365,55,55,"#101719","#9d7749",4);}
     round(520,320,520,66,7,"#765337","#2b211c");for(let i=0;i<6;i++)ln(470,331+i*10,1080,326+i*10,"#f0e6d1",1.7);round(1025,298,90,110,15,wood,"#302219");
   }else{
     const electric=/electric|lead|rhythm/.test(n),bass=/bass/.test(n),twelve=/twelve|string/.test(n);
     g.beginPath();if(electric){g.moveTo(292,246);g.bezierCurveTo(250,175,167,178,155,263);g.bezierCurveTo(106,287,119,399,191,414);g.bezierCurveTo(207,477,306,490,351,427);g.bezierCurveTo(393,451,457,411,439,358);g.bezierCurveTo(464,302,405,244,354,273);g.closePath();}else{g.moveTo(311,219);g.bezierCurveTo(239,154,148,207,158,296);g.bezierCurveTo(106,373,167,505,280,498);g.bezierCurveTo(328,496,343,451,366,437);g.bezierCurveTo(394,463,421,500,481,488);g.bezierCurveTo(594,464,614,334,542,277);g.bezierCurveTo(536,195,433,159,366,219);g.closePath();}
     const body=g.createRadialGradient(270,265,15,350,355,245);body.addColorStop(0,electric?"#c9d2d6":"#f5d9a7");body.addColorStop(.35,electric?"#567b8b":"#c18c55");body.addColorStop(.75,electric?"#294c5d":"#87532f");body.addColorStop(1,"#211b1a");g.fillStyle=body;g.fill();g.strokeStyle=electric?"#172a38":"#513525";g.lineWidth=8;g.stroke();g.lineWidth=2;g.strokeStyle=electric?"#a7c1c5":"#e4c695";g.stroke();
     if(!electric){ell(344,341,70,70,"#513a28","#e1bd84",8);ell(344,341,61,61,"#0c1012","#9d7749",4);for(let r=0;r<3;r++)ell(344,341,75+r*8,75+r*8,"transparent","#edcf99",1.5);}else{round(255,280,115,135,16,"#e2ddd0","#667985");for(let i=0;i<3;i++)ell(270+i*37,348,10,13,"#d0d3cf","#586a73",2);}
     round(270,437,155,14,3,"#2a2019","#b89a69");
     g.restore();
     const top=bass?300:298,bottom=bass?388:381;g.save();g.beginPath();g.moveTo(420,top);g.lineTo(1022,top-14);g.lineTo(1034,bottom-10);g.lineTo(420,bottom);g.closePath();g.fillStyle="#815b3d";g.fill();g.strokeStyle="#1d2b33";g.lineWidth=7;g.stroke();round(430,top+9,590,bottom-top-20,3,"#2f2420",null);
     const courses=twelve?12:bass?4:6;for(let i=0;i<courses;i++){const y=top+16+i*(bottom-top-29)/Math.max(1,courses-1);ln(351,y,1053,y-10,i%2?"#dfd5c0":"#fbf5de",twelve?1:1.6);}
     for(let i=0;i<(bass?15:12);i++){const x=470+i*37;ln(x,top+3-i*.7,x+1,bottom-6-i*.7,"#bdc8c5",i===0?4:2);}
     g.beginPath();g.moveTo(1030,top-18);g.lineTo(1115,top-38);g.quadraticCurveTo(1140,top-26,1120,bottom-22);g.lineTo(1030,bottom-6);g.closePath();g.fillStyle=wood;g.fill();g.strokeStyle="#1c2930";g.lineWidth=5;g.stroke();for(let i=0;i<courses;i++)ell(1090+(i%2?8:-7),top+2+i*(bottom-top-29)/Math.max(1,courses-1),7,4,steel,"#27333a",1);g.restore();
   }
 }else if(isWind){
   const sax=/sax/.test(n),horizontal=/flute|piccolo|recorder|whistle|bansuri|venu|xiao|harmonica/.test(n);
   if(sax){
     g.beginPath();g.moveTo(550,115);g.bezierCurveTo(650,160,720,310,690,435);g.bezierCurveTo(675,505,590,525,555,465);g.bezierCurveTo(536,430,565,395,600,404);g.bezierCurveTo(632,410,637,450,620,462);g.strokeStyle=brass;g.lineWidth=62;g.lineCap="round";g.stroke();g.strokeStyle="#44351e";g.lineWidth=5;g.stroke();
     g.beginPath();g.moveTo(610,450);g.quadraticCurveTo(705,500,810,470);g.lineTo(843,515);g.lineTo(775,556);g.quadraticCurveTo(686,565,628,503);g.closePath();g.fillStyle=brass;g.fill();g.strokeStyle="#382c1e";g.lineWidth=6;g.stroke();
     for(let i=0;i<9;i++){ell(555+(i%2)*34,175+i*34,15,12,steel,"#47391f",3);ell(555+(i%2)*34,175+i*34,5,5,"#1d252a",null,0);}
   }else{
     const x1=horizontal?135:495,y1=horizontal?285:100,x2=horizontal?1055:665,y2=horizontal?350:550;
     g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.lineWidth=horizontal?56:68;g.lineCap="round";g.strokeStyle=steel;g.stroke();ln(x1,y1-13,x2,y2-13,"#f1e6ca",9);
     for(let i=0;i<12;i++){const t=(i+1)/13,x=x1+(x2-x1)*t,y=y1+(y2-y1)*t;ell(x,y,horizontal?10:13,horizontal?15:10,"#17242e","#c5b18a",3);ell(x,y,horizontal?4:5,horizontal?7:5,"#080f16",null,0);}
     if(/clarinet|oboe|bassoon/.test(n))ell(x2+10,y2+7,55,32,steel,"#33424a",4);
     if(/harmonica/.test(n)){round(360,235,400,78,13,steel,"#42545e");for(let i=0;i<12;i++)round(376+i*31,245,22,14,3,"#273844",null);}
   }
 }else if(isBrass){
   const trom=/trombone/.test(n),tuba=/tuba|sousaphone|euphonium|helicon/.test(n);
   g.strokeStyle=brass;g.lineCap="round";g.lineJoin="round";g.lineWidth=tuba?52:34;g.beginPath();
   if(trom){g.moveTo(240,300);g.lineTo(770,300);g.lineTo(770,390);g.lineTo(320,390);g.lineTo(320,255);g.lineTo(690,255);}
   else if(tuba){g.moveTo(430,460);g.bezierCurveTo(250,540,205,350,320,260);g.bezierCurveTo(410,190,620,245,630,370);g.bezierCurveTo(635,445,545,467,505,414);g.lineTo(505,214);}
   else{g.moveTo(220,350);g.lineTo(450,350);g.lineTo(450,250);g.bezierCurveTo(450,160,620,150,650,250);g.lineTo(720,350);}g.stroke();g.strokeStyle="#4a391f";g.lineWidth=5;g.stroke();
   if(!trom)for(let i=0;i<(tuba?4:3);i++){const x=470+i*55,y=tuba?300:235;round(x-13,y-72,27,93,5,steel,"#5f5b4a");ell(x,y-72,14,6,brass,"#624c2a",2);ln(x,y-55,x,y-94,"#f5e1ac",5);}
   g.beginPath();g.moveTo(trom?690:695,trom?255:330);g.quadraticCurveTo(trom?860:845,210,925,180);g.lineTo(1070,120);g.lineTo(1070,238);g.lineTo(920,200);g.quadraticCurveTo(830,235,720,340);g.closePath();g.fillStyle=brass;g.fill();g.strokeStyle="#46351e";g.lineWidth=6;g.stroke();ell(1070,179,13,58,"#a37c43","#e6cf99",4);
 }else if(isKeyboard){
   const organ=/organ/.test(n);
   g.beginPath();g.moveTo(180,245);g.lineTo(960,170);g.lineTo(1040,220);g.lineTo(260,300);g.closePath();g.fillStyle="#222b33";g.fill();g.strokeStyle="#090f14";g.lineWidth=9;g.stroke();round(250,300,780,65,4,"#161f28","#090f14");
   const kw=780/36;for(let i=0;i<36;i++){g.fillStyle="#faf7ee";g.fillRect(250+i*kw,300,kw-2,64);g.strokeStyle="#68737b";g.lineWidth=1;g.strokeRect(250+i*kw,300,kw-2,64);if([0,1,3,4,5].includes(i%7)){g.fillStyle="#141c24";g.fillRect(250+i*kw+kw*.62,300,kw*.44,39);}}
   if(organ){round(290,135,685,80,6,"#bcc9c7","#26323b");for(let i=0;i<20;i++){g.fillStyle=i%3?"#202b33":"#d0b982";g.fillRect(315+i*31,145,17,56);}}
   else{round(300,387,24,160,4,"#202b35",null);round(940,387,24,160,4,"#202b35",null);}
 }else if(isVoice){
   g.save();g.translate(590,300);g.rotate(-.22);round(-65,-190,130,260,58,steel,"#263947");round(-51,-170,102,180,48,"#17242d",null);for(let i=0;i<10;i++)ln(-42,-146+i*17,42,-146+i*17,"#9baeb2",3);round(-8,65,16,220,3,"#657e8a",null);round(-78,280,156,13,3,"#9aabb0",null);g.restore();
   for(let i=0;i<5;i++){g.beginPath();g.ellipse(230+i*170,310,55+i*8,95+i*8,0,0,Math.PI*2);g.strokeStyle="rgba(129,202,202,"+(.3-i*.035)+")";g.lineWidth=3;g.stroke();}
 }else if(isMetal){
   if(/bell|carillon|chime|tubular/.test(n)){for(let i=0;i<7;i++){const x=290+i*105,h=180+(i%4)*65;round(x,145,35,h,15,brass,"#4d3f2e");ell(x+17,145,17,9,"#f0d99f","#6f5734",3);}ln(210,130,1020,130,wood,16);ln(210,120,210,580,steel,9);ln(1020,120,1020,580,steel,9);}
   else{for(let row=0;row<2;row++)for(let i=0;i<(row?7:6);i++){const x=215+i*125+(row?55:0),y=255+row*145-(i%3)*8;round(x-44,y-18,88,37,8,brass,"#513e28");round(x-32,y-13,64,4,2,"#fff0c8",null);}round(190,425,830,20,4,"#5e4731",null);round(230,450,28,105,4,"#5e4731",null);round(950,450,28,105,4,"#5e4731",null);}
 }else if(isDrum){
   const small=/bongo|tabla|darbuka|tombak/.test(n),kit=/drum kit|electronic drum/.test(n),cym=/cymbal|gong|tam-tam/.test(n);
   if(cym){ell(600,290,260,72,brass,"#403a2d",7);ell(600,290,250,64,"#c49c5b","#f0d49b",2);ell(600,290,28,10,"#493b2a","#e8d4aa",3);ln(600,300,600,565,steel,14);ln(600,565,480,590,"#85939a",12);ln(600,565,720,590,"#85939a",12);for(let i=0;i<8;i++){g.beginPath();g.ellipse(600,290,70+i*20,17+i*5,0,0,Math.PI*2);g.strokeStyle="#f3d8a0";g.lineWidth=1;g.stroke();}}
   else{const shell=(x,y,rx,ry,h,col)=>{g.fillStyle=col;g.fillRect(x-rx,y,rx*2,h);g.strokeStyle="#26313a";g.lineWidth=5;g.strokeRect(x-rx,y,rx*2,h);ell(x,y,rx,ry,"#e9dfc9","#3b3025",6);ell(x,y+h,rx,ry,col,"#28313a",5);for(let i=0;i<8;i++){const a=i*Math.PI/4;ell(x+Math.cos(a)*(rx-8),y+Math.sin(a)*ry,5,5,steel,"#3c4b55",1);}};
    if(kit){shell(390,290,140,58,190,wood);shell(690,340,100,44,145,"#65452e");shell(530,420,72,33,110,"#916744");shell(840,420,80,35,110,"#735032");ell(610,210,125,39,brass,"#423d31",7);ln(610,247,610,567,steel,12);ell(300,175,118,24,brass,"#4c4638",5);ell(880,175,118,24,brass,"#4c4638",5);}
    else for(let i=0;i<(small?2:1);i++){const x=small?460+i*250:600,rx=small?100:210,ry=small?40:65,h=small?210:190;shell(x,245,rx,ry,h,i?"#6a442c":wood);if(/tabla/.test(n)){ell(x,245,rx*.6,ry*.65,"#d6ccbb","#443a31",3);ell(x,245,rx*.2,ry*.23,"#171a1b","#a48c6a",2);}}}
 }else if(family==="Electronic"){
   if(/turntable/.test(n)){round(230,130,740,420,24,"#202a32","#687983");ell(560,340,190,190,"#111820","#798991",8);for(let r=0;r<8;r++)ell(560,340,40+r*20,40+r*20,"transparent","#64727a",1.5);ell(560,340,24,24,steel,"#18242d",4);g.beginPath();g.moveTo(775,185);g.lineTo(820,210);g.lineTo(735,390);g.lineTo(718,380);g.closePath();g.fillStyle=steel;g.fill();}else{round(160,190,880,330,22,"#1b2a35","#71838b");for(let i=0;i<12;i++){const x=220+(i%6)*135,y=260+Math.floor(i/6)*112;ell(x,y,25,25,i%3===0?brass:steel,"#3b4a52",4);ell(x,y,7,7,"#1b2832",null,0);}for(let i=0;i<18;i++)round(205+i*45,450,27,24,5,i%4===0?"#d2b27a":"#6f8998",null);}
 }else{
   // Fallback artwork is a neutral abstract instrument object, not a piano graphic.
   round(260,220,680,250,24,"#263b49","#718994");for(let i=0;i<9;i++){ell(340+i*65,345,17,17,brass,"#3d4a50",3);}round(330,260,540,17,8,steel,null);
 }
 g.restore();
 g.fillStyle="#d6e2e4b0";g.font="700 17px 'DM Sans',sans-serif";g.textAlign="left";g.fillText(info.name.toUpperCase(),52,58);
 g.fillStyle="#7993a3";g.font="11px 'DM Sans',sans-serif";g.fillText((family+" · "+(info.group||"")).toUpperCase(),54,82);
 g.fillStyle="#7894a4";g.font="10px monospace";g.textAlign="right";g.fillText("ENVIZION / INSTRUMENT STUDY",W-48,H-30);
}
drawInstrument();
const photoImage=$("instrumentPhoto"),photoButton=$("viewPhoto"),illustrationButton=$("view2d"),artCaption=$("artCaption"),photoCredit=$("photoCredit");
function cleanMeta(value){return String(value||"").replace(/<[^>]*>/g," ").replace(/&nbsp;/g," ").replace(/&#160;/g," ").replace(/&amp;/g,"&").replace(/\s+/g," ").trim();}
async function loadReferencePhoto(){
 try{
  const params=new URLSearchParams({action:"query",format:"json",formatversion:"2",generator:"search",gsrsearch:'"' + info.name + '" instrument',gsrnamespace:"6",gsrlimit:"10",prop:"imageinfo",iiprop:"url|mime|size|extmetadata",iiurlwidth:"1400",iiextmetadatafilter:"LicenseShortName|LicenseUrl|Artist|Credit|AttributionRequired",origin:"*"});
  const response=await fetch("https://commons.wikimedia.org/w/api.php?"+params.toString(),{credentials:"omit"});
  if(!response.ok)return;
  const result=await response.json(),pages=(result.query&&result.query.pages)||[];
  const tokens=norm(info.name).split(" ").filter(x=>x.length>2);
  const candidates=pages.map(p=>{
   const title=norm((p.title||"").replace(/^file /,"")),score=tokens.length?tokens.filter(t=>title.includes(t)).length/tokens.length:0;
   return {page:p,score:score};
  }).filter(x=>x.score>=0.5&&x.page.imageinfo&&x.page.imageinfo[0]&&/^image\/(jpeg|png|webp)/i.test(x.page.imageinfo[0].mime||""));
  candidates.sort((a,b)=>b.score-a.score);
  if(!candidates.length)return;
  const page=candidates[0].page,ii=page.imageinfo[0],meta=ii.extmetadata||{};
  const license=cleanMeta(meta.LicenseShortName&&meta.LicenseShortName.value);
  const licenseUrl=cleanMeta(meta.LicenseUrl&&meta.LicenseUrl.value);
  const artist=cleanMeta((meta.Artist&&meta.Artist.value)||(meta.Credit&&meta.Credit.value)||ii.user||"Wikimedia Commons contributor");
  if(!ii.thumburl||!license)return;
  photoImage.alt=info.name+" reference photograph · "+(page.title||"");
  photoImage.dataset.credit=artist;photoImage.dataset.license=license;
  photoImage.dataset.licenseUrl=licenseUrl;photoImage.dataset.fileUrl=page.fullurl||("https://commons.wikimedia.org/wiki/"+encodeURIComponent(page.title||""));
  photoImage.onload=()=>{
   photoButton.hidden=false;
   photoButton.addEventListener("click",showPhoto);
   illustrationButton.addEventListener("click",showIllustration);
  };
  photoImage.onerror=()=>{photoButton.hidden=true;};
  photoImage.src=ii.thumburl;
 }catch(e){/* Keep the original 2D study available when Commons is offline. */}
}
function showPhoto(){
 $("instrumentArt").classList.add("hidden");photoImage.classList.remove("hidden");
 photoButton.classList.add("active");illustrationButton.classList.remove("active");
 artCaption.textContent="REFERENCE PHOTOGRAPH · WIKIMEDIA COMMONS";
 photoCredit.replaceChildren();
 const link=document.createElement("a");link.href=photoImage.dataset.fileUrl;link.target="_blank";link.rel="noopener";link.textContent="Source ↗";
 const licenseText=document.createElement("span");licenseText.textContent=(photoImage.dataset.credit||"Contributor")+" · "+photoImage.dataset.license;
 if(photoImage.dataset.licenseUrl){const a=document.createElement("a");a.href=photoImage.dataset.licenseUrl;a.target="_blank";a.rel="noopener";a.textContent=photoImage.dataset.license;licenseText.textContent=(photoImage.dataset.credit||"Contributor")+" · ";licenseText.appendChild(a);}
 photoCredit.append(licenseText,document.createTextNode(" · "),link);
}
function showIllustration(){
 photoImage.classList.add("hidden");$("instrumentArt").classList.remove("hidden");
 illustrationButton.classList.add("active");photoButton.classList.remove("active");
 artCaption.textContent="FORM · MATERIAL · PLAYING MECHANISM";photoCredit.textContent="LIVE CANVAS RENDER";
}
loadReferencePhoto();

function tuning(){
 if(/bass guitar/.test(name))return [28,33,38,43,48,53].slice(0,/six|string/.test(name)?6:4);
 if(/violin|fiddle/.test(name))return [55,62,69,76];if(/viola/.test(name))return [48,55,62,69];
 if(/cello|violoncello/.test(name))return [36,43,50,57];if(/double bass|contrabass/.test(name))return [28,33,38,43];
 if(/ukulele/.test(name))return [67,60,64,69];if(/banjo/.test(name))return [43,50,55,59,67];
 if(/twelve|string/.test(name))return [40,40,45,45,50,50,55,55,59,59,64,64];
 if(/harp|zither|koto|dulcimer|autoharp/.test(name))return Array.from({length:15},(_,i)=>48+i);
 return [40,45,50,55,59,64];
}
function bindPressNotes(){
 document.querySelectorAll(".press-note").forEach(el=>{
  const note=Number(el.dataset.note),id=el.dataset.id||("n-"+note);
  const down=e=>{e.preventDefault();el.classList.add("active");if(el.setPointerCapture)try{el.setPointerCapture(e.pointerId);}catch(err){}startNote(note,el.dataset.shot?115:96,id,el.dataset.shot?0.55:undefined);};
  const up=()=>{el.classList.remove("active");stopNote(id);};
  el.addEventListener("pointerdown",down);el.addEventListener("pointerup",up);el.addEventListener("pointercancel",up);el.addEventListener("lostpointercapture",up);el.addEventListener("contextmenu",e=>e.preventDefault());
 });
}
function buildPerformance(){
 const box=$("performance");let html="";
 if(isKeyboard){
  const all=Array.from({length:24},(_,i)=>48+i),white=all.filter(v=>![1,3,6,8,10].includes(v%12)),black=all.filter(v=>[1,3,6,8,10].includes(v%12));
  html+='<div class="piano"><div class="white-keys">'+white.map(v=>'<button class="key press-note" data-note="'+v+'" data-id="key-'+v+'">'+esc(noteName(v))+'</button>').join("")+'</div><div class="black-keys">'+black.map(v=>{const p={1:1,3:2,6:4,8:5,10:6}[v%12];return '<button class="key black press-note" data-note="'+v+'" data-id="key-'+v+'" style="left:'+(((Math.floor((v-48)/12)*7+p)/14)*100)+'%">'+esc(noteName(v))+'</button>';}).join("")+'</div></div><div class="piano-foot"><span>Two octaves · C3–B4</span><span>Touch the keys or use computer keys.</span></div>';
 }else if(isString){
  const tune=tuning(),unfretted=/harp|zither|koto|dulcimer|autoharp/.test(name),frets=12;
  if(unfretted){
   html+='<div class="note-bank">'+tune.map((base,i)=>'<button class="note-pad press-note" data-note="'+base+'" data-id="course-'+i+'">'+esc(noteName(base))+'<small>string '+(i+1)+'</small></button>').join("")+'</div><div class="surface-help">Open string courses · pluck a course directly; no fret grid.</div>';
  }else{
   html+='<div class="fretboard"><div class="fret-head"><span>STRING</span>'+Array.from({length:frets+1},(_,i)=>'<span>'+i+'</span>').join("")+'</div>';
   tune.slice().reverse().forEach((base,row)=>{const origin=tune.length-1-row;html+='<div class="string-row"><span class="string-label">'+esc(noteName(base))+'</span>'+Array.from({length:frets+1},(_,f)=>'<button class="string-cell press-note '+(f===0?'open':'')+'" data-note="'+(base+f)+'" data-id="str-'+origin+'-'+f+'" aria-label="String '+(origin+1)+', position '+f+'"></button>').join("")+'</div>';});
   html+='</div><div class="fretboard-note"><span>String courses / fingerboard positions</span><span>Touch a position to sound its pitch</span></div>';
  }
  if(/guitar|ukulele|banjo/.test(name))html+='<div class="chord-row"><button class="chord" data-chord="C">C major</button><button class="chord" data-chord="G">G major</button><button class="chord" data-chord="D">D major</button><button class="chord" data-chord="Am">A minor</button><button class="chord" data-chord="Em">E minor</button></div>';
 }else if(isDrum&&!isMetal){
  let pads;if(/drum kit|electronic drum/.test(name))pads=[["Kick","Low drum",36],["Snare","Snare",38],["Closed hi-hat","Closed cymbal",42],["Open hi-hat","Open cymbal",46],["High tom","Tom",50],["Crash","Crash cymbal",49]];
  else if(/tabla/.test(name))pads=[["Na","Dayan",60],["Tin","Dayan",62],["Ge","Bayan",45],["Ke","Bayan",43],["Dha","Both drums",48],["Dhin","Both drums",50]];
  else if(/bongo/.test(name))pads=[["Hembra","Low drum",60],["Macho","High drum",64],["Open low","Open tone",67],["Slap","Sharp accent",72]];
  else if(/cymbal|gong|tam-tam/.test(name))pads=[["Bow","Main surface",53],["Bell","Centre",55],["Edge","Outer rim",57],["Choke","Muted hit",59]];
  else if(/tambourine|riq|pandeiro/.test(name))pads=[["Head","Centre strike",60],["Rim","Frame hit",62],["Jingle","Metal jingles",67],["Shake","Short rattle",72]];
  else pads=[["Low","Low strike",48],["Centre","Centre strike",55],["Rim","Rim strike",60],["Accent","Hard strike",64],["Muted","Muted strike",67],["Roll","Repeated hit",72]];
  html+='<div class="play-pad-grid">'+pads.map((p,i)=>'<button class="play-pad press-note" data-note="'+p[2]+'" data-id="pad-'+i+'" data-shot="1"><span>'+(i%2?"◌":"◉")+'</span>'+esc(p[0])+'<small>'+esc(p[1])+'</small></button>').join("")+'</div>';
 }else if(isMetal){
  html+='<div class="bar-bank">'+Array.from({length:12},(_,i)=>'<button class="bar-pad press-note" data-note="'+(60+i)+'" data-id="bar-'+i+'">'+esc(noteName(60+i))+'</button>').join("")+'</div><div class="surface-help">Tuned bars / pitched surfaces · select a bar to play.</div>';
 }else if(isVoice){
  const vowels=[["AH",60],["EH",62],["EE",64],["OH",67],["OO",69],["AY",72],["MM",57],["UH",65],["HA",74],["HU",76]];
  html+='<div class="voice-bank">'+vowels.map((v,i)=>'<button class="voice-pad press-note" data-note="'+v[1]+'" data-id="vowel-'+i+'">'+v[0]+'<small>'+esc(noteName(v[1]))+'</small></button>').join("")+'</div><div class="surface-help">Vowel and vocal articulation guide.</div>';
 }else{
  html+='<div class="note-bank">'+Array.from({length:12},(_,i)=>'<button class="note-pad press-note" data-note="'+(60+i)+'" data-id="note-'+i+'">'+esc(noteName(60+i))+'<small>pitch</small></button>').join("")+'</div><div class="surface-help">Chromatic pitch pads · touch or click to select a pitch.</div>';
 }
 box.innerHTML=html;bindPressNotes();
}
buildPerformance();
$("surfaceHelp").textContent=isKeyboard?"Piano keys · use touch, mouse or computer keys.":isString?"String courses and fingerboard positions — not a piano keyboard.":isDrum&&!isMetal?"Instrument-specific hit zones, not a piano keyboard.":isMetal?"Tuned bars and pitched percussion controls.":isVoice?"Vowel and vocal articulation pads.":"Instrument-family performance pads. Connect MIDI for an external controller.";

let ctx=null,graph=null,audioLib=null,voice=null,loading=null,frame=0;
const active=new Map(),released=new Set();
function initGraph(){
 if(graph)return graph;const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw new Error("Web Audio is not supported in this browser.");
 ctx=new AC({latencyHint:"interactive"});const input=ctx.createGain(),filter=ctx.createBiquadFilter(),conv=ctx.createConvolver(),dry=ctx.createGain(),wet=ctx.createGain(),master=ctx.createGain(),comp=ctx.createDynamicsCompressor(),an=ctx.createAnalyser();
 filter.type="lowpass";filter.frequency.value=7800;dry.gain.value=1;wet.gain.value=.22;master.gain.value=.78;comp.threshold.value=-17;comp.knee.value=22;comp.ratio.value=3;an.fftSize=2048;
 const ir=ctx.createBuffer(2,Math.floor(ctx.sampleRate*1.65),ctx.sampleRate);for(let ch=0;ch<2;ch++){const a=ir.getChannelData(ch);for(let i=0;i<a.length;i++)a[i]=(Math.random()*2-1)*Math.pow(1-i/a.length,3.2)*.35;}
 conv.buffer=ir;input.connect(filter);filter.connect(dry);dry.connect(master);filter.connect(conv);conv.connect(wet);wet.connect(master);master.connect(comp);comp.connect(an);an.connect(ctx.destination);
 graph={input,filter,conv,dry,wet,master,comp,an};drawScope();return graph;
}
function drawScope(){
 if(!graph)return;const c=$("scope"),g=c.getContext("2d"),w=c.width,h=c.height,b=new Uint8Array(graph.an.frequencyBinCount);graph.an.getByteTimeDomainData(b);g.clearRect(0,0,w,h);
 const grad=g.createLinearGradient(0,0,w,0);grad.addColorStop(0,"#6fa6ac");grad.addColorStop(.55,"#a5d3c5");grad.addColorStop(1,"#d5b67c");
 g.beginPath();for(let i=0;i<b.length;i++){const x=i*w/(b.length-1),y=b[i]/255*h;if(i===0)g.moveTo(x,y);else g.lineTo(x,y);}g.strokeStyle=grad;g.lineWidth=2;g.shadowColor="#8ac6bf";g.shadowBlur=8;g.stroke();g.shadowBlur=0;frame=requestAnimationFrame(drawScope);
}
function norm(s){return String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();}
function exactMatch(s,list){const q=norm(s);for(const v of list||[])if(norm(v)===q)return v;return null;}
function candidates(){
 if(isKeyboard)return ["acoustic_grand_piano","electric_piano_1","church_organ","harpsichord"];
 if(isVoice)return ["voice_oohs","choir_aahs"];
 if(isBrass)return /tuba|sousaphone|euphonium/.test(name)?["tuba","brass_section","french_horn"]:["trumpet","brass_section","trombone"];
 if(isWind){if(/sax/.test(name))return ["alto_sax","tenor_sax","soprano_sax","baritone_sax"];if(/oboe|english horn/.test(name))return ["oboe","english_horn","clarinet"];if(/bassoon/.test(name))return ["bassoon","clarinet"];if(/harmonica/.test(name))return ["harmonica","ocarina"];if(/bagpipe/.test(name))return ["bagpipe","recorder"];return ["flute","recorder","clarinet","pan_flute"];}
 if(isString){if(/violin|fiddle/.test(name))return ["violin","fiddle","pizzicato_strings"];if(/viola/.test(name))return ["viola","violin","pizzicato_strings"];if(/cello|violoncello/.test(name))return ["cello","viola","pizzicato_strings"];if(/double bass|contrabass/.test(name))return ["contrabass","cello","pizzicato_strings"];if(/electric/.test(name))return ["electric_guitar_clean","overdriven_guitar","electric_guitar_muted"];if(/bass/.test(name))return ["electric_bass_finger","electric_bass_pick","fretless_bass"];if(/banjo/.test(name))return ["banjo","acoustic_guitar_steel"];if(/sitar/.test(name))return ["sitar","acoustic_guitar_nylon"];if(/koto|shamisen|biwa/.test(name))return ["koto","shamisen","acoustic_guitar_nylon"];if(/harp/.test(name))return ["orchestral_harp","acoustic_guitar_nylon"];return ["acoustic_guitar_steel","acoustic_guitar_nylon","banjo"];}
 if(isDrum)return /taiko/.test(name)?["taiko_drum","synth_drum"]:["melodic_tom","taiko_drum","synth_drum"];
 if(isMetal)return ["vibraphone","marimba","xylophone","glockenspiel"];
 if(family==="Electronic")return /turntable/.test(name)?["electric_guitar_muted","synth_drum"]:["lead_2_sawtooth","electric_piano_1","synth_strings_1"];
 return ["flute","acoustic_guitar_steel","trumpet"];
}
async function loadVoice(){
 if(voice)return voice;if(loading)return loading;
 loading=(async()=>{
  initGraph();await ctx.resume();setStatus("Loading instrument sound…",false);source.textContent="Checking available recordings…";
  try{
   audioLib=audioLib||await import("https://cdn.jsdelivr.net/npm/smplr@1.3.0/dist/index.mjs");
   const names=audioLib.getSoundfontNames?audioLib.getSoundfontNames():[];
   if(info.exactSample&&info.patch&&names.includes(info.patch)){voice=audioLib.Soundfont(ctx,{destination:graph.input,instrument:info.patch,kit:"FluidR3_GM",maxVoices:48});source.textContent="Mapped sample · "+info.patch.replace(/_/g," ");}
   if(!voice&&audioLib.Versilian&&audioLib.getVersilianInstruments){try{const available=await audioLib.getVersilianInstruments(),m=exactMatch(info.name,available);if(m){voice=audioLib.Versilian(ctx,{destination:graph.input,instrument:m});source.textContent="VCSL recording · "+m;}}catch(e){}}
   if(!voice&&audioLib.Mallet&&audioLib.getMalletNames){try{const available=audioLib.getMalletNames(),m=exactMatch(info.name,available);if(m){voice=audioLib.Mallet(ctx,{destination:graph.input,instrument:m});source.textContent="Mallet recording · "+m;}}catch(e){}}
   if(!voice){
    const opts=(info.exactSample&&info.patch?[info.patch]:[]).concat(candidates());
    const safe=opts.filter((p,i)=>opts.indexOf(p)===i&&(isKeyboard||!["acoustic_grand_piano","electric_piano_1","harpsichord","clavinet","celesta"].includes(p)));
    const patch=safe.find(p=>names.includes(p));
    if(patch){voice=audioLib.Soundfont(ctx,{destination:graph.input,instrument:patch,kit:"FluidR3_GM",maxVoices:48});source.textContent="Reference timbre · "+patch.replace(/_/g," ");sourceDetail.textContent="No exact recording was found for this entry. A related instrument-family sample is used as a reference timbre, not claimed as an authentic recording.";}
   }
   if(voice){if(voice.ready)await voice.ready;if(info.exactSample)sourceDetail.textContent="A mapped General MIDI sample is loaded for this instrument entry.";else if(source.textContent.indexOf("Reference timbre")!==0)sourceDetail.textContent="A matching library recording is loaded for this instrument.";setStatus("Sample ready",true);}
   else{source.textContent="Instrument-family synthesis";sourceDetail.textContent="No suitable recording was available. The browser is using a synthesis model shaped for this family — no piano substitution.";setStatus("Synthesis ready",true);}
  }catch(e){voice=null;source.textContent="Instrument-family synthesis";sourceDetail.textContent="The sample library is unavailable. A browser synthesis model matched to this instrument family is active.";setStatus("Synthesis ready",true);}
  return voice;
 })().finally(()=>loading=null);return loading;
}
function synthesize(note,velocity){
 const now=ctx.currentTime,base=440*Math.pow(2,(note-69)/12),gain=ctx.createGain(),filter=ctx.createBiquadFilter(),osc=[];
 const plucked=isString&&/guitar|banjo|mandolin|oud|lute|zither|sitar|koto|shamisen|dulcimer/.test(name),bowed=isString&&!plucked,percussive=(isDrum||isMetal);
 const attack=percussive?.002:bowed?.12:isBrass?.035:isWind?.035:.006,decay=percussive?.22:plucked?.72:bowed?.35:.24,release=Math.max(.04,Number($("release").value)/100*(bowed?.6:plucked?.3:.24));
 filter.type="lowpass";filter.frequency.value=Number($("tone").value)*95+450;const peak=velocity/127*.18;
 gain.gain.setValueAtTime(.0001,now);gain.gain.linearRampToValueAtTime(peak,now+attack);gain.gain.exponentialRampToValueAtTime(Math.max(.0009,peak*(percussive?.02:plucked?.16:.58)),now+attack+decay);
 const wave=percussive?"sine":bowed||isBrass?"sawtooth":isWind?"triangle":family==="Electronic"?"sawtooth":"triangle";
 const parts=percussive?[1,2.01,3.9]:isBrass?[1,2,3,4.2,5.8]:isWind?[1,2,3]:[1,2,3,4.01];
 parts.forEach((r,i)=>{const o=ctx.createOscillator(),v=ctx.createGain();o.type=wave;o.frequency.value=base*r;if(bowed)o.detune.value=(Math.random()-.5)*5;v.gain.value=1/(i+1.25);o.connect(v);v.connect(filter);o.start();osc.push(o);});
 filter.connect(gain);gain.connect(graph.input);
 if(percussive){const len=Math.floor(ctx.sampleRate*.18),b=ctx.createBuffer(1,len,ctx.sampleRate),d=b.getChannelData(0);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,2);const s=ctx.createBufferSource(),v=ctx.createGain(),f=ctx.createBiquadFilter();s.buffer=b;f.type="bandpass";f.frequency.value=isMetal?4200:1100;v.gain.value=velocity/127*.09;s.connect(f);f.connect(v);v.connect(graph.input);s.start();}
 let done=false;return()=>{if(done)return;done=true;const t=ctx.currentTime;gain.gain.cancelScheduledValues(t);gain.gain.setTargetAtTime(.0001,t,release/3);osc.forEach(o=>{try{o.stop(t+release*4);}catch(e){}});};
}
async function startNote(note,velocity,id,duration){
 released.delete(id);await loadVoice();if(released.has(id))return;const pitch=Number(note)+Number($("transpose").value);
 if(voice){try{voice.start({note:pitch,velocity:velocity,stopId:id,duration:duration});active.set(id,()=>{try{voice&&voice.stop(id);}catch(e){}});}catch(e){active.set(id,synthesize(pitch,velocity));}}
 else active.set(id,synthesize(pitch,velocity));
 if(duration)window.setTimeout(()=>stopNote(id),duration*1000);
}
function stopNote(id){released.add(id);const f=active.get(id);if(f){f();active.delete(id);}}
function stopAll(){active.forEach(f=>f());active.clear();if(voice)try{voice.stop();}catch(e){}document.querySelectorAll(".active").forEach(x=>x.classList.remove("active"));}
$("stop").addEventListener("click",()=>{if(demoTimer)clearTimeout(demoTimer);stopAll();});
const chords={C:[60,64,67],G:[55,59,62],D:[50,54,57],Am:[57,60,64],Em:[52,55,59]};
document.querySelectorAll("[data-chord]").forEach(b=>b.addEventListener("click",()=>{(chords[b.dataset.chord]||chords.C).forEach((n,i)=>setTimeout(()=>startNote(n,88,"chord-"+i,1.1),i*28));}));
let demoTimer=null;
$("demo").addEventListener("click",async()=>{
 await loadVoice();if(demoTimer)clearTimeout(demoTimer);stopAll();
 const seq=isDrum&&!isMetal?[36,38,42,38,36,46,38,42]:isBrass?[60,64,67,72,67,64,62,60]:isWind?[67,69,72,74,72,69,67,64]:isString?[52,55,59,64,59,55,52,48]:isVoice?[60,62,64,67,69,67,64,60]:[60,64,67,72,71,67,64,62];
 let i=0;function step(){if(i>=seq.length)return;const j=i++;startNote(seq[j],91,"demo-"+j,.22);demoTimer=setTimeout(step,290);}step();
});
[["volume","volumeV","%"],["reverb","reverbV","%"],["tone","toneV","%"],["transpose","transposeV"," semitones"],["release","releaseV","%"]].forEach(([id,out,suffix])=>$(id).addEventListener("input",e=>{const v=Number(e.target.value);$(out).textContent=v+suffix;if(!graph)return;if(id==="volume")graph.master.gain.setTargetAtTime(v/100,ctx.currentTime,.04);if(id==="reverb")graph.wet.gain.setTargetAtTime(v/100*.72,ctx.currentTime,.04);if(id==="tone")graph.filter.frequency.setTargetAtTime(400+v*105,ctx.currentTime,.04);}));
const computerKeys={a:60,w:61,s:62,e:63,d:64,f:65,t:66,g:67,y:68,h:69,u:70,j:71,k:72,o:73,l:74,p:75,";":76},held=new Set();
window.addEventListener("keydown",e=>{if(e.repeat||e.target.closest("input,select,textarea")||e.ctrlKey||e.metaKey||e.altKey)return;const n=computerKeys[e.key.toLowerCase()];if(n===undefined||held.has(e.key.toLowerCase()))return;held.add(e.key.toLowerCase());startNote(n,92,"pc-"+e.key.toLowerCase());});
window.addEventListener("keyup",e=>{const k=e.key.toLowerCase();if(held.has(k)){held.delete(k);stopNote("pc-"+k);}});
window.addEventListener("blur",()=>{held.forEach(k=>stopNote("pc-"+k));held.clear();});
$("midi").addEventListener("click",async()=>{if(!navigator.requestMIDIAccess){say("Web MIDI is not supported in this browser. Touch, mouse and computer keys still work.");return;}try{const m=await navigator.requestMIDIAccess();let count=0;m.inputs.forEach(input=>{count++;input.onmidimessage=e=>{const cmd=e.data[0]&240,n=e.data[1],v=e.data[2],id="midi-"+n;if(cmd===144&&v>0)startNote(n,v,id);else if(cmd===128||(cmd===144&&v===0))stopNote(id);};});$("midiStatus").textContent=count?count+" MIDI input(s) connected":"No MIDI inputs found";say(count?"MIDI controller connected.":"MIDI access is ready, but no input device was detected.");}catch(e){say("MIDI access was not granted: "+e.message);}});
setStatus("Ready to play",false);
})();