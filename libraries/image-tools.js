/* Browser-side image editor; all editing runs locally and adds no separate model. */
(() => {
  const style = document.createElement("style");
  style.textContent = `
    #env-image-editor{position:fixed;inset:0;z-index:900;background:#090909eF;display:none;place-items:center;padding:14px;font:14px/1.45 system-ui,sans-serif;color:#eee}
    #env-image-editor.open{display:grid}
    #env-image-editor .ie-window{width:min(1120px,100%);height:min(900px,100%);display:flex;flex-direction:column;overflow:hidden;border:1px solid #454545;border-radius:16px;background:#191919;box-shadow:0 24px 80px #000b}
    #env-image-editor header,#env-image-editor footer{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:10px 14px;border-bottom:1px solid #333}
    #env-image-editor footer{border-top:1px solid #333;border-bottom:0;color:#aaa;font-size:12px}
    #env-image-editor header strong{margin-right:auto}
    #env-image-editor .ie-tools{display:flex;gap:7px;flex-wrap:wrap;padding:9px 12px;border-bottom:1px solid #303030;background:#1d1d1d}
    #env-image-editor button{border:1px solid #484848;border-radius:8px;background:#292929;color:#eee;padding:6px 10px;cursor:pointer}
    #env-image-editor button:hover{border-color:#e49c06;background:#332b1d}
    #env-image-editor button:disabled{opacity:.45;cursor:not-allowed}
    #env-image-editor .ie-work{display:grid;grid-template-columns:minmax(0,1fr) 250px;gap:12px;flex:1;min-height:0;padding:12px}
    #env-image-editor .ie-stage{display:grid;place-items:center;min-width:0;min-height:0;overflow:auto;border:1px solid #333;border-radius:10px;background-color:#151515;background-image:linear-gradient(45deg,#202020 25%,transparent 25%),linear-gradient(-45deg,#202020 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#202020 75%),linear-gradient(-45deg,transparent 75%,#202020 75%);background-size:20px 20px;background-position:0 0,0 10px,10px -10px,-10px 0}
    #env-image-editor canvas{display:block;max-width:100%;max-height:100%;width:auto;height:auto;touch-action:none;cursor:crosshair}
    #env-image-editor .ie-side{overflow:auto;display:flex;flex-direction:column;gap:9px;padding:10px;border:1px solid #333;border-radius:10px;background:#1e1e1e}
    #env-image-editor .ie-side label{color:#bbb;font-size:12px}
    #env-image-editor .ie-side input[type=text]{width:100%;box-sizing:border-box;padding:8px;border:1px solid #484848;border-radius:8px;background:#111;color:#eee}
    #env-image-editor .ie-side input[type=range]{width:100%;accent-color:#e49c06}
    #env-image-editor .ie-hint{color:#999;font-size:11px}
    #env-image-editor .ie-status{min-height:34px;color:#f0c267;font-size:12px;overflow-wrap:anywhere}
    #env-image-editor .ie-sep{height:1px;background:#383838;margin:2px 0}
    @media(max-width:760px){#env-image-editor .ie-window{height:100%}#env-image-editor .ie-work{grid-template-columns:1fr;grid-template-rows:minmax(220px,1fr) auto;overflow:auto}#env-image-editor .ie-stage{min-height:260px}#env-image-editor .ie-side{max-height:34vh}}
    @media(prefers-reduced-motion:no-preference){#env-image-editor.open .ie-window{animation:ie-pop .18s ease-out both}@keyframes ie-pop{from{opacity:0;transform:translateY(8px) scale(.99)}}}
  `;
  document.head.append(style);

  const modal = document.createElement("div");
  modal.id = "env-image-editor";
  modal.innerHTML = `<section class="ie-window" role="dialog" aria-modal="true" aria-label="Image editor">
    <header><strong>Image editor</strong><span class="ie-name"></span><button type="button" data-ie="close">Close</button></header>
    <nav class="ie-tools" aria-label="Image editing tools">
      <button type="button" data-ie="crop">Crop selection</button><button type="button" data-ie="copy">Copy selection as layer</button><button type="button" data-ie="move">Move selection</button><button type="button" data-ie="sample">Pick background color</button><button type="button" data-ie="remove-bg" disabled>Make sampled background transparent</button><button type="button" data-ie="undo" disabled>Undo</button>
    </nav>
    <div class="ie-work"><div class="ie-stage"><canvas></canvas></div><aside class="ie-side">
      <label for="ie-element-prompt">Generate an object to add</label><input id="ie-element-prompt" type="text" maxlength="350" placeholder="e.g. three small cats">
      <button type="button" data-ie="generate">Generate object layer</button>
      <p class="ie-hint">The image model creates a separate square image. Remove a flat background, then drag the object into place. This model does not edit the original image directly.</p>
      <div class="ie-sep"></div>
      <label for="ie-tolerance">Background color tolerance <span class="ie-tolerance-value">38</span></label><input id="ie-tolerance" type="range" min="5" max="120" value="38">
      <p class="ie-hint">Transparency removes connected pixels similar to the sampled color. It works best on a plain background; detailed scenes need a dedicated segmentation model.</p>
      <div class="ie-sep"></div><div class="ie-status" role="status" aria-live="polite">Drag on the image to select an area. Drag a layer to place it.</div>
    </aside></div>
    <footer><span>Edits stay in this browser.</span><span style="flex:1"></span><button type="button" data-ie="attach">Add edited image to chat</button><button type="button" data-ie="save">Download PNG</button>
    </footer></section>`;
  document.body.append(modal);

  const canvas = modal.querySelector("canvas"), ctx = canvas.getContext("2d");
  const base = document.createElement("canvas"), baseCtx = base.getContext("2d", { willReadFrequently: true });
  const status = modal.querySelector(".ie-status"), removeBg = modal.querySelector('[data-ie="remove-bg"]'), undoBtn = modal.querySelector('[data-ie="undo"]');
  let sourceName = "edited-image.png", selection = null, drag = null, layer = null, sample = null, picking = false, undoStack = [];
  const maxSide = 2048;
  const say = text => { status.textContent = text; };
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const cloneLayer = value => {
    if (!value) return null;
    const copy = document.createElement("canvas"); copy.width = value.canvas.width; copy.height = value.canvas.height;
    copy.getContext("2d").drawImage(value.canvas, 0, 0);
    return { canvas: copy, x: value.x, y: value.y, w: value.w, h: value.h };
  };
  function remember() {
    undoStack.push({ image: baseCtx.getImageData(0, 0, base.width, base.height), layer: cloneLayer(layer) });
    if (undoStack.length > 5) undoStack.shift();
    undoBtn.disabled = false;
  }
  function paint() {
    ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(base, 0, 0);
    if (layer) ctx.drawImage(layer.canvas, layer.x, layer.y, layer.w, layer.h);
    if (selection) {
      ctx.save(); ctx.strokeStyle = "#ffd166"; ctx.lineWidth = Math.max(1, canvas.width / 700); ctx.setLineDash([8, 5]);
      ctx.strokeRect(selection.x, selection.y, selection.w, selection.h); ctx.restore();
    }
  }
  function commitLayer() {
    if (!layer) return;
    remember(); baseCtx.drawImage(layer.canvas, layer.x, layer.y, layer.w, layer.h); layer = null; paint();
  }
  function point(event) {
    const r = canvas.getBoundingClientRect();
    return { x: clamp((event.clientX - r.left) * canvas.width / r.width, 0, canvas.width - 1), y: clamp((event.clientY - r.top) * canvas.height / r.height, 0, canvas.height - 1) };
  }
  function rectFromSelection() {
    if (!selection || Math.abs(selection.w) < 2 || Math.abs(selection.h) < 2) return null;
    const x = clamp(Math.floor(Math.min(selection.x, selection.x + selection.w)), 0, canvas.width - 1);
    const y = clamp(Math.floor(Math.min(selection.y, selection.y + selection.h)), 0, canvas.height - 1);
    const right = clamp(Math.ceil(Math.max(selection.x, selection.x + selection.w)), x + 1, canvas.width);
    const bottom = clamp(Math.ceil(Math.max(selection.y, selection.y + selection.h)), y + 1, canvas.height);
    return { x, y, w: right - x, h: bottom - y };
  }
  function doCrop() {
    commitLayer(); const r = rectFromSelection(); if (!r) return say("Drag to select the area you want to crop first.");
    remember(); const image = baseCtx.getImageData(r.x, r.y, r.w, r.h); canvas.width = base.width = r.w; canvas.height = base.height = r.h; baseCtx.putImageData(image, 0, 0); selection = null; paint(); say("Cropped to the selected area.");
  }
  function createLayer(move) {
    commitLayer(); const r = rectFromSelection(); if (!r) return say("Drag to select the part you want first.");
    remember(); const cut = document.createElement("canvas"); cut.width = r.w; cut.height = r.h;
    cut.getContext("2d").drawImage(base, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
    if (move) baseCtx.clearRect(r.x, r.y, r.w, r.h);
    layer = { canvas: cut, x: r.x, y: r.y, w: r.w, h: r.h }; selection = null;
    say(move ? "Drag the selected piece to its new position." : "Drag the copied piece to where you want it."); paint();
  }
  async function removeSampledBackground() {
    if (!sample) return say("Pick a background color first.");
    const target = sample.layer && layer ? layer.canvas : base;
    if (sample.layer && !layer) return say("The sampled layer is no longer available. Pick its background again.");
    const image = target.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, target.width, target.height);
    const data = image.data, total = target.width * target.height, seen = new Uint8Array(total), queue = new Uint32Array(total);
    const seed = sample.layer ? { x: clamp(Math.round((sample.x - layer.x) * target.width / layer.w), 0, target.width - 1), y: clamp(Math.round((sample.y - layer.y) * target.height / layer.h), 0, target.height - 1) } : { x: clamp(Math.round(sample.x), 0, target.width - 1), y: clamp(Math.round(sample.y), 0, target.height - 1) };
    const seedIndex = seed.y * target.width + seed.x, si = seedIndex * 4, color = [data[si], data[si + 1], data[si + 2]];
    const tolerance = Number(modal.querySelector("#ie-tolerance").value), limit = tolerance * tolerance * 3;
    let head = 0, tail = 0; queue[tail++] = seedIndex; seen[seedIndex] = 1;
    say("Removing the connected background color…");
    while (head < tail) {
      const at = queue[head++], p = at * 4;
      const dr = data[p] - color[0], dg = data[p + 1] - color[1], db = data[p + 2] - color[2];
      if (dr * dr + dg * dg + db * db > limit) continue;
      data[p + 3] = 0;
      const x = at % target.width, y = (at / target.width) | 0;
      const add = n => { if (n >= 0 && n < total && !seen[n]) { seen[n] = 1; queue[tail++] = n; } };
      if (x) add(at - 1); if (x + 1 < target.width) add(at + 1); if (y) add(at - target.width); if (y + 1 < target.height) add(at + target.width);
      if (head % 60000 === 0) await new Promise(resolve => requestAnimationFrame(resolve));
    }
    remember(); target.getContext("2d").putImageData(image, 0, 0); sample = null; removeBg.disabled = true; paint(); say("Background pixels removed. Inspect the edges, then download or keep editing.");
  }
  async function generateLayer() {
    const prompt = modal.querySelector("#ie-element-prompt").value.trim();
    if (!prompt) return say("Describe the object you want to add first.");
    if (typeof window.__envGenerateImage !== "function") return say("Enable Image generation in Settings and wait for the model to load.");
    commitLayer(); const button = modal.querySelector('[data-ie="generate"]'); button.disabled = true;
    say("Generating an isolated object. A plain background is easiest to remove.");
    try {
      const result = await window.__envGenerateImage("Isolated subject: " + prompt + ". Centered, fully visible, on a perfectly flat pure green background (#00ff00), even lighting, no shadows on the background, no text or extra objects.", (stage, message, percent) => say((stage === "load" ? "Loading model · " : "Generating · ") + message + (Number.isFinite(percent) ? " · " + Math.round(percent) + "%" : "")));
      const objectCanvas = document.createElement("canvas"); objectCanvas.width = result.imageData.width; objectCanvas.height = result.imageData.height;
      objectCanvas.getContext("2d").putImageData(result.imageData, 0, 0);
      const scale = Math.min(1, canvas.width * 0.62 / objectCanvas.width, canvas.height * 0.62 / objectCanvas.height);
      layer = { canvas: objectCanvas, x: Math.round((canvas.width - objectCanvas.width * scale) / 2), y: Math.round((canvas.height - objectCanvas.height * scale) / 2), w: objectCanvas.width * scale, h: objectCanvas.height * scale };
      sample = { layer: true, x: layer.x + layer.w * 0.05, y: layer.y + layer.h * 0.05 }; removeBg.disabled = false; paint();
      say("Object generated. The green background is sampled; remove it, then drag the object into place. Inspect the edges before saving.");
    } catch (error) { say(error?.message || "Could not generate that object."); }
    finally { button.disabled = false; }
  }
  function download() {
    commitLayer(); base.toBlob(blob => { if (!blob) return; const a = document.createElement("a"), url = URL.createObjectURL(blob); a.href = url; a.download = sourceName.replace(/\.[^.]+$/, "") + "-edited.png"; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1500); }, "image/png");
  }
  async function attach() {
    commitLayer(); base.toBlob(async blob => {
      if (!blob) return;
      if (typeof window.__envAttachEditedImage !== "function") return say("Could not attach the edited image to chat.");
      try { await window.__envAttachEditedImage(blob, sourceName.replace(/\.[^.]+$/, "") + "-edited.png"); modal.classList.remove("open"); }
      catch (error) { say(error?.message || "Could not attach the edited image."); }
    }, "image/png");
  }
  async function open(source, name = "image.png") {
    try {
      let bitmap;
      if (typeof source === "string") { const response = await fetch(source); if (!response.ok) throw new Error("Could not read this image."); bitmap = await createImageBitmap(await response.blob()); }
      else bitmap = await createImageBitmap(source);
      const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
      canvas.width = base.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = base.height = Math.max(1, Math.round(bitmap.height * scale));
      baseCtx.clearRect(0, 0, base.width, base.height); baseCtx.drawImage(bitmap, 0, 0, base.width, base.height); bitmap.close?.();
      sourceName = String(name || "image.png"); selection = null; layer = null; sample = null; picking = false; undoStack = []; undoBtn.disabled = true; removeBg.disabled = true;
    modal.querySelector(".ie-name").textContent = sourceName; modal.querySelector("#ie-element-prompt").value = ""; paint();
      modal.classList.add("open"); say("Drag on the image to select an area. Generate a separate object if you want to layer it onto this scene.");
    } catch (error) { say(error?.message || "Could not open the image."); modal.classList.add("open"); }
  }

  canvas.addEventListener("pointerdown", event => {
    const p = point(event); canvas.setPointerCapture?.(event.pointerId);
    if (picking) {
      picking = false;
      if (layer && p.x >= layer.x && p.x <= layer.x + layer.w && p.y >= layer.y && p.y <= layer.y + layer.h) sample = { layer: true, x: p.x, y: p.y };
      else sample = { layer: false, x: p.x, y: p.y };
      removeBg.disabled = false; say("Background color sampled. Adjust tolerance, then remove the connected matching area."); return;
    }
    if (layer && p.x >= layer.x && p.x <= layer.x + layer.w && p.y >= layer.y && p.y <= layer.y + layer.h) { drag = { x: p.x, y: p.y, lx: layer.x, ly: layer.y }; return; }
    if (layer) commitLayer();
    selection = { x: p.x, y: p.y, w: 0, h: 0, startX: p.x, startY: p.y }; paint();
  });
  canvas.addEventListener("pointermove", event => {
    const p = point(event);
    if (drag && layer) {
      const x = clamp(drag.lx + p.x - drag.x, 0, canvas.width - layer.w), y = clamp(drag.ly + p.y - drag.y, 0, canvas.height - layer.h);
      if (sample?.layer) { sample.x += x - layer.x; sample.y += y - layer.y; }
      layer.x = x; layer.y = y; paint();
    }
    else if (selection) { selection.w = p.x - selection.startX; selection.h = p.y - selection.startY; paint(); }
  });
  const stopDrag = () => { if (drag) { drag = null; say("Layer placed. Continue editing or save the composite."); } };
  canvas.addEventListener("pointerup", stopDrag); canvas.addEventListener("pointercancel", stopDrag);
  modal.addEventListener("click", event => {
    const button = event.target.closest("[data-ie]"); if (!button) return;
    const action = button.dataset.ie;
    if (action === "close") { modal.classList.remove("open"); return; }
    if (action === "crop") doCrop();
    if (action === "copy") createLayer(false);
    if (action === "move") createLayer(true);
    if (action === "sample") { picking = true; say("Click the background color you want to make transparent."); }
    if (action === "remove-bg") removeSampledBackground().catch(error => say(error?.message || "Background removal failed."));
    if (action === "generate") generateLayer();
    if (action === "undo" && undoStack.length) { const previous = undoStack.pop(); canvas.width = base.width = previous.image.width; canvas.height = base.height = previous.image.height; baseCtx.putImageData(previous.image, 0, 0); layer = previous.layer; undoBtn.disabled = !undoStack.length; selection = null; paint(); say("Last image edit undone."); }
    if (action === "save") download();
    if (action === "attach") attach();
  });
  modal.querySelector("#ie-tolerance").addEventListener("input", event => { modal.querySelector(".ie-tolerance-value").textContent = event.target.value; });
  modal.addEventListener("click", event => { if (event.target === modal) modal.classList.remove("open"); });
  document.addEventListener("keydown", event => { if (event.key === "Escape") modal.classList.remove("open"); });
  window.EnvImageTools = { open };
})();
