(function () {
  "use strict";
  const root = document.getElementById("catalog");
  const count = document.getElementById("result-count");
  const search = document.getElementById("search");
  const family = document.getElementById("family");
  const group = document.getElementById("group");
  const sort = document.getElementById("sort");
  const icons = {
    "Strings":"⌁","Woodwinds and reeds":"◉","Brass and lip-blown":"◌",
    "Drums":"▤","Other percussion":"✳","Keyboards":"▥","Electronic":"⌬",
    "Voice":"◍","Music band lineups":"♫"
  };
  const esc = s => String(s || "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  const slugHash = s => Array.from(String(s || "")).reduce((n,c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
  function miniArt(x) {
    const n = (x.name || "").toLowerCase(), f = x.family || "";
    const wood = f === "Strings" || /guitar|violin|viola|cello|lute|harp|banjo|mandolin|oud|zither|sitar|koto|biwa|shamisen|dulcimer|bass/.test(n);
    const wind = f === "Woodwinds and reeds" || /flute|clarinet|oboe|bassoon|sax|recorder|pipe|harmonica|bagpipe|whistle/.test(n);
    const brass = f === "Brass and lip-blown";
    const drum = f === "Drums" || /drum|tabla|bongo|conga|cymbal|tambourine|gong|cowbell|maraca|shaker|xylophone|marimba|vibraphone|steelpan|kalimba/.test(n);
    const key = f === "Keyboards" || /piano|organ|harpsichord|clavichord|celesta/.test(n);
    let shape = "";
    if (wood) shape = '<path d="M24 53 C6 48 9 22 29 20 C38 8 56 14 59 27 C76 31 76 50 60 55 L36 57Z" fill="url(#g)"/><path d="M55 35 L104 30 L110 37 L57 43Z" fill="#d8b58b"/><path d="M55 32 L105 29 M55 36 L105 34 M55 40 L105 39" stroke="#f8e6c8" stroke-width="1.2"/>';
    else if (wind) shape = '<path d="M14 27 Q60 16 104 27 L104 40 Q60 50 14 40Z" fill="url(#g)"/><path d="M29 26 L29 42 M42 23 L42 44 M55 22 L55 45 M68 22 L68 44 M81 24 L81 43" stroke="#f7e5bb" stroke-width="2"/><circle cx="94" cy="33" r="4" fill="#283b51"/>';
    else if (brass) shape = '<path d="M15 34 L72 34 L99 18 L107 24 L107 46 L99 52 L72 38 L15 38Z" fill="url(#g)"/><path d="M40 34 L40 18 M52 34 L52 14 M64 34 L64 18" stroke="#e4d0a4" stroke-width="4"/>';
    else if (drum) shape = '<ellipse cx="57" cy="23" rx="36" ry="12" fill="#e5d5b9"/><path d="M21 23 L24 51 Q57 67 90 51 L93 23" fill="url(#g)" stroke="#c6a77a" stroke-width="2"/><ellipse cx="57" cy="23" rx="36" ry="12" fill="#f0e7d7" stroke="#b9a17c" stroke-width="2"/>';
    else if (key) shape = '<path d="M12 18 L105 18 L99 55 L18 55Z" fill="url(#g)"/><path d="M20 29 L98 29 L94 52 L23 52Z" fill="#f7f4eb"/><path d="M31 29 V45 M43 29 V45 M55 29 V45 M67 29 V45 M79 29 V45 M91 29 V45" stroke="#1d2631" stroke-width="2"/>';
    else if (/voice/.test(f.toLowerCase())) shape = '<path d="M43 14 Q57 6 70 17 L72 40 Q69 52 57 54 Q43 52 41 40Z" fill="url(#g)"/><path d="M42 55 L72 55 L83 62 L31 62Z" fill="#b9c5d3"/>';
    else shape = '<rect x="17" y="22" width="78" height="34" rx="8" fill="url(#g)"/><circle cx="37" cy="39" r="9" fill="#101b2a" stroke="#d6e1ee" stroke-width="2"/><circle cx="74" cy="39" r="9" fill="#101b2a" stroke="#d6e1ee" stroke-width="2"/>';
    const hue = slugHash(x.slug) % 360;
    return '<svg viewBox="0 0 120 76" role="img" aria-label="'+esc(x.name)+' illustration"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="hsl('+hue+' 45% 72%)"/><stop offset="1" stop-color="hsl('+((hue+38)%360)+' 42% 34%)"/></linearGradient></defs><ellipse cx="60" cy="66" rx="46" ry="5" fill="#000" opacity=".28"/>'+shape+'</svg>';
  }
  try {
    fetch("./catalog.json").then(r => { if (!r.ok) throw new Error("The instrument catalogue could not be loaded."); return r.json(); }).then(payload => {
      const data = payload.instruments || [];
      const families = [...new Set(data.map(x => x.family))].sort();
      const groups = [...new Set(data.map(x => x.group))].sort();
      families.forEach(x => family.add(new Option(x, x)));
      groups.forEach(x => group.add(new Option(x, x)));
      document.getElementById("total-count").textContent = data.length;
      document.getElementById("family-count").textContent = families.length;
      document.getElementById("group-count").textContent = groups.length;
      function draw() {
        const q = search.value.trim().toLowerCase(), f = family.value, g = group.value;
        let filtered = data.filter(x =>
          (!q || (x.name+" "+x.family+" "+x.group+" "+(x.bands || []).join(" ")).toLowerCase().includes(q)) &&
          (!f || x.family === f) && (!g || x.group === g)
        );
        const sortBy = sort.value;
        filtered.sort((a,b) => sortBy === "za" ? b.name.localeCompare(a.name) : sortBy === "family" ? a.family.localeCompare(b.family) || a.name.localeCompare(b.name) : a.name.localeCompare(b.name));
        count.textContent = filtered.length.toLocaleString() + " instruments";
        if (!filtered.length) {
          root.innerHTML = '<div class="empty-state"><b>No instruments found</b><span>Try a different search or clear the filters.</span></div>';
          return;
        }
        root.innerHTML = filtered.map(x => {
          const mapped = !!x.exactSample;
          return '<a class="instrument-card" href="./'+encodeURIComponent(x.slug)+'.html" aria-label="Open '+esc(x.name)+' player">'+
            '<div class="card-art">'+miniArt(x)+'<span class="card-family">'+esc(x.family)+'</span></div>'+
            '<div class="card-copy"><div class="card-title">'+esc(x.name)+'</div><div class="card-sub">'+esc(x.group)+'</div>'+
            '<div class="card-foot"><span class="source-dot '+(mapped?'mapped':'model')+'"></span><span>'+(mapped?'Mapped sample':'Sample / synthesis model')+'</span><span class="open-arrow">↗</span></div></div></a>';
        }).join("");
      }
      [search,family,group,sort].forEach(el => el.addEventListener(el===search ? "input":"change", draw));
      document.getElementById("clear").addEventListener("click", () => { search.value=""; family.value=""; group.value=""; sort.value="az"; draw(); search.focus(); });
      document.getElementById("random").href = "./"+data[Math.floor(Math.random()*data.length)].slug+".html";
      draw();
    }).catch(e => { root.innerHTML = '<div class="empty-state">'+esc(e.message)+'</div>'; });
  } catch (e) { root.innerHTML = '<div class="empty-state">'+esc(e.message)+'</div>'; }
})();