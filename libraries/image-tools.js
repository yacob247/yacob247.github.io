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
    #env-image-editor .ie-swatch{width:18px;height:18px;border:1px solid #aaa;border-radius:50%;background:transparent;vertical-align:middle}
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
      <button type="button" data-ie="auto-bg">Remove flat background</button><button type="button" data-ie="auto-crop">Trim transparent edges</button><button type="button" data-ie="crop">Crop selection</button><button type="button" data-ie="blur">Blur selection</button><button type="button" data-ie="copy">Copy selection as layer</button><button type="button" data-ie="move">Move selection</button><button type="button" data-ie="sample">Pick background color</button><span class="ie-swatch" aria-label="No color sampled"></span><button type="button" data-ie="remove-bg" disabled>Remove picked color</button><button type="button" data-ie="undo" disabled>Undo</button>
    </nav>
    <div class="ie-work"><div class="ie-stage"><canvas></canvas></div><aside class="ie-side">
      <label for="ie-element-prompt">Generate an object to add</label><input id="ie-element-prompt" type="text" maxlength="350" placeholder="e.g. three small cats">
      <button type="button" data-ie="generate">Generate object layer</button>
      <p class="ie-hint">Generated objects are automatically background-cleaned and trimmed. You can move the transparent layer into place. This image model does not edit the original scene directly.</p>
      <div class="ie-sep"></div>
      <label for="ie-tolerance">Background color tolerance <span class="ie-tolerance-value">38</span></label><input id="ie-tolerance" type="range" min="5" max="120" value="38">
      <p class="ie-hint">Auto removal detects a mostly uniform color touching the image edges, then removes only connected matching pixels. It is designed for flat generated backdrops; detailed photo backgrounds need a segmentation model. Manual picking works on the active layer, or the base image if no layer is active.</p>
      <label for="ie-blur-radius">Blur strength <span class="ie-blur-value">12</span> px</label><input id="ie-blur-radius" type="range" min="2" max="48" value="12">
      <div class="ie-sep"></div>
      <label for="ie-width">Resize dimensions · pixels</label><div style="display:grid;grid-template-columns:1fr 1fr;gap:6px"><input id="ie-width" type="number" min="1" max="8192" step="1" style="width:100%;box-sizing:border-box;padding:7px;border:1px solid #484848;border-radius:8px;background:#111;color:#eee"><input id="ie-height" type="number" min="1" max="8192" step="1" style="width:100%;box-sizing:border-box;padding:7px;border:1px solid #484848;border-radius:8px;background:#111;color:#eee"></div>
      <label><input id="ie-lock-ratio" type="checkbox" checked> Keep aspect ratio</label><button type="button" data-ie="resize">Apply resize</button><button type="button" data-ie="enlarge">Enlarge 2× · standard resampling</button><p class="ie-hint">Standard enlargement adds pixels using browser resampling; it does not invent image detail. AI upscaling needs a separate model.</p>
      <label for="ie-format">Download format</label><select id="ie-format" style="width:100%;box-sizing:border-box;padding:7px;border:1px solid #484848;border-radius:8px;background:#111;color:#eee"><option value="image/png">PNG · lossless</option><option value="image/jpeg">JPEG · smaller files</option><option value="image/webp">WebP · smaller files</option></select>
      <label for="ie-quality">JPEG/WebP quality <span class="ie-quality-value">88</span>%</label><input id="ie-quality" type="range" min="40" max="100" value="88">
      <div class="ie-sep"></div><div class="ie-status" role="status" aria-live="polite">Drag on the image to select an area. Drag a layer to place it.</div>
    </aside></div>
    <footer><span>Edits stay in this browser.</span><span style="flex:1"></span><button type="button" data-ie="attach">Add edited image to chat</button><button type="button" data-ie="save">Download PNG</button>
    </footer></section>`;
  document.body.append(modal);

  const canvas = modal.querySelector("canvas"), ctx = canvas.getContext("2d");
  const base = document.createElement("canvas"), baseCtx = base.getContext("2d", { willReadFrequently: true });
  const status = modal.querySelector(".ie-status"), removeBg = modal.querySelector('[data-ie="remove-bg"]'), undoBtn = modal.querySelector('[data-ie="undo"]');
  let sourceName = "edited-image.png", selection = null, drag = null, layer = null, sample = null, picking = false, undoStack = [];
  const maxSide = 4096, maxPixels = 16777216;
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
  function blurSelection() {
    commitLayer(); const r = rectFromSelection(); if (!r) return say("Drag around the area you want blurred first.");
    const radius = clamp(Number(modal.querySelector("#ie-blur-radius")?.value || 12), 2, 48);
    remember(); const blurred = document.createElement("canvas"); blurred.width = base.width; blurred.height = base.height;
    const bctx = blurred.getContext("2d"); bctx.filter = `blur(${radius}px)`; bctx.drawImage(base, 0, 0); bctx.filter = "none";
    const patch = bctx.getImageData(r.x, r.y, r.w, r.h); baseCtx.putImageData(patch, r.x, r.y); selection = null; paint(); say("Blurred the selected area. You can undo this edit.");
  }
  function resizeTo(width, height, preserve = true) {
    commitLayer(); width = Math.round(Number(width)); height = Math.round(Number(height));
    if (!(width > 0 && height > 0) || width > 8192 || height > 8192 || width * height > 16777216) return say("Choose dimensions up to 8,192 pixels per side and 16 megapixels total.");
    if (preserve) { const ratio = Math.min(width / base.width, height / base.height); width = Math.max(1, Math.round(base.width * ratio)); height = Math.max(1, Math.round(base.height * ratio)); }
    remember(); const resized = document.createElement("canvas"); resized.width = width; resized.height = height;
    const rctx = resized.getContext("2d"); rctx.imageSmoothingEnabled = true; rctx.imageSmoothingQuality = "high"; rctx.drawImage(base, 0, 0, width, height);
    canvas.width = base.width = width; canvas.height = base.height = height; baseCtx.drawImage(resized, 0, 0); selection = null; paint();
    modal.querySelector("#ie-width").value = width; modal.querySelector("#ie-height").value = height; say(`Resized to ${width} × ${height} px using high-quality browser resampling.`);
  }
  function applyResize() {
    const width = Number(modal.querySelector("#ie-width").value), height = Number(modal.querySelector("#ie-height").value);
    if (!width || !height) return say("Enter both the output width and height first.");
    resizeTo(width, height, modal.querySelector("#ie-lock-ratio").checked);
  }
  function createLayer(move) {
    commitLayer(); const r = rectFromSelection(); if (!r) return say("Drag to select the part you want first.");
    remember(); const cut = document.createElement("canvas"); cut.width = r.w; cut.height = r.h;
    cut.getContext("2d").drawImage(base, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
    if (move) baseCtx.clearRect(r.x, r.y, r.w, r.h);
    layer = { canvas: cut, x: r.x, y: r.y, w: r.w, h: r.h }; selection = null;
    say(move ? "Drag the selected piece to its new position." : "Drag the copied piece to where you want it."); paint();
  }
  function edgeBackground(image, width, height) {
    const d = image.data, step = Math.max(1, Math.floor(Math.min(width, height) / 100)), bins = new Map();
    let samples = 0;
    const add = (x, y) => { const p = (y * width + x) * 4; if (d[p + 3] < 16) return; const key = [d[p] >> 4, d[p + 1] >> 4, d[p + 2] >> 4].join(":"); let b = bins.get(key); if (!b) bins.set(key, b = { n: 0, r: 0, g: 0, b: 0 }); b.n++; b.r += d[p]; b.g += d[p + 1]; b.b += d[p + 2]; samples++; };
    for (let x = 0; x < width; x += step) { add(x, 0); if (height > 1) add(x, height - 1); }
    for (let y = step; y < height - 1; y += step) { add(0, y); if (width > 1) add(width - 1, y); }
    let best = null; for (const value of bins.values()) if (!best || value.n > best.n) best = value;
    if (!best || best.n / Math.max(1, samples) < 0.12) return null;
    return { color: [best.r / best.n, best.g / best.n, best.b / best.n], coverage: best.n / Math.max(1, samples) };
  }
  async function removeConnectedColor(target, color, seedIndices, tolerance) {
    const image = target.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, target.width, target.height);
    const data = image.data, width = target.width, height = target.height, total = width * height;
    const seen = new Uint8Array(total), queue = new Uint32Array(total), limit = tolerance * tolerance * 3, featherStart = tolerance * 0.58;
    let head = 0, tail = 0;
    const add = n => { if (n < 0 || n >= total || seen[n]) return; seen[n] = 1; queue[tail++] = n; };
    for (const seed of seedIndices) add(seed);
    say("Removing the connected background color…");
    while (head < tail) {
      const at = queue[head++], p = at * 4;
      if (data[p + 3] < 8) continue;
      const dr = data[p] - color[0], dg = data[p + 1] - color[1], db = data[p + 2] - color[2], distance2 = dr * dr + dg * dg + db * db;
      if (distance2 > limit) continue;
      const distance = Math.sqrt(distance2);
      data[p + 3] = Math.round(data[p + 3] * clamp((distance - featherStart) / Math.max(1, tolerance - featherStart), 0, 1));
      const x = at % width, y = (at / width) | 0;
      if (x) add(at - 1); if (x + 1 < width) add(at + 1); if (y) add(at - width); if (y + 1 < height) add(at + width);
      if (head % 60000 === 0) await new Promise(resolve => requestAnimationFrame(resolve));
    }
    target.getContext("2d").putImageData(image, 0, 0);
    return tail;
  }
  function edgeSeeds(image, width, height, color, tolerance) {
    const d = image.data, seeds = [], limit = tolerance * tolerance * 3;
    const add = (x, y) => { const i = y * width + x, p = i * 4, dr = d[p] - color[0], dg = d[p + 1] - color[1], db = d[p + 2] - color[2]; if (d[p + 3] > 8 && dr * dr + dg * dg + db * db <= limit) seeds.push(i); };
    for (let x = 0; x < width; x++) { add(x, 0); if (height > 1) add(x, height - 1); }
    for (let y = 1; y < height - 1; y++) { add(0, y); if (width > 1) add(width - 1, y); }
    return seeds;
  }
  function activeCanvas() { return layer ? layer.canvas : base; }
  function cropCanvasToAlpha(target) {
    const w = target.width, h = target.height, data = target.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, w, h).data;
    let left = w, top = h, right = -1, bottom = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > 8) { if (x < left) left = x; if (x > right) right = x; if (y < top) top = y; if (y > bottom) bottom = y; }
    if (right < left || (left === 0 && top === 0 && right === w - 1 && bottom === h - 1)) return false;
    const image = target.getContext("2d").getImageData(left, top, right - left + 1, bottom - top + 1);
    target.width = image.width; target.height = image.height; target.getContext("2d").putImageData(image, 0, 0);
    return { left, top, width: image.width, height: image.height };
  }
  function autoCrop() {
    if (layer) {
      const oldW = layer.w, oldH = layer.h, oldPixelW = layer.canvas.width, oldPixelH = layer.canvas.height;
      remember(); const cut = cropCanvasToAlpha(layer.canvas);
      if (!cut) { undoStack.pop(); undoBtn.disabled = !undoStack.length; return say("No transparent outer border to trim yet. Remove the background first."); }
      layer.x += cut.left * oldW / oldPixelW; layer.y += cut.top * oldH / oldPixelH; layer.w = cut.width * oldW / oldPixelW; layer.h = cut.height * oldH / oldPixelH;
    } else {
      remember(); const cut = cropCanvasToAlpha(base);
      if (!cut) { undoStack.pop(); undoBtn.disabled = !undoStack.length; return say("No transparent outer border to trim yet. Remove the background first."); }
      canvas.width = base.width; canvas.height = base.height;
    }
    selection = null; paint(); say("Trimmed transparent borders to the visible image content.");
  }
  async function removeSampledBackground() {
    if (!sample) return say("Pick a background pixel first.");
    const target = sample.layer && layer ? layer.canvas : base;
    if (sample.layer && !layer) return say("That layer is no longer available. Pick its background again.");
    const image = target.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, target.width, target.height);
    const seed = sample.layer ? { x: clamp(Math.round((sample.x - layer.x) * target.width / layer.w), 0, target.width - 1), y: clamp(Math.round((sample.y - layer.y) * target.height / layer.h), 0, target.height - 1) } : { x: clamp(Math.round(sample.x), 0, target.width - 1), y: clamp(Math.round(sample.y), 0, target.height - 1) };
    const seedIndex = seed.y * target.width + seed.x, p = seedIndex * 4, color = [image.data[p], image.data[p + 1], image.data[p + 2]], tolerance = Number(modal.querySelector("#ie-tolerance").value);
    remember(); await removeConnectedColor(target, color, [seedIndex], tolerance); sample = null; removeBg.disabled = true; modal.querySelector(".ie-swatch").style.background = "transparent"; modal.querySelector(".ie-swatch").setAttribute("aria-label", "No color sampled"); paint(); say("Removed connected pixels matching the picked color. Auto-crop can trim the transparent border.");
  }
  async function removeAutoBackground(trim = false) {
    const target = activeCanvas(), image = target.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, target.width, target.height), detected = edgeBackground(image, target.width, target.height);
    if (!detected) { say("I couldn't find one flat color across the edges. Pick the background color manually, or use a subject-segmentation model for a detailed photo."); return false; }
    const tolerance = Number(modal.querySelector("#ie-tolerance").value), seeds = edgeSeeds(image, target.width, target.height, detected.color, tolerance);
    if (!seeds.length) { say("The edge color was detected, but no matching connected region was found. Increase tolerance or pick the background manually."); return false; }
    remember(); await removeConnectedColor(target, detected.color, seeds, tolerance);
    if (trim) {
      if (layer) { const oldW = layer.w, oldH = layer.h, oldPixelW = layer.canvas.width, oldPixelH = layer.canvas.height, cut = cropCanvasToAlpha(layer.canvas); if (cut) { layer.x += cut.left * oldW / oldPixelW; layer.y += cut.top * oldH / oldPixelH; layer.w = cut.width * oldW / oldPixelW; layer.h = cut.height * oldH / oldPixelH; } }
      else { const cut = cropCanvasToAlpha(base); if (cut) { canvas.width = base.width; canvas.height = base.height; } }
    }
    sample = null; removeBg.disabled = true; modal.querySelector(".ie-swatch").style.background = "transparent"; paint(); say("Detected and removed the flat edge background, then " + (trim ? "trimmed transparent edges. " : "") + "Review the result; complex scenes need semantic segmentation."); return true;
  }
  async function generateLayer() {
    const prompt = modal.querySelector("#ie-element-prompt").value.trim();
    if (!prompt) return say("Describe the object you want to add first.");
    if (typeof window.__envGenerateImage !== "function") return say("Enable Image generation in Settings and wait for the model to load.");
    commitLayer(); const button = modal.querySelector('[data-ie="generate"]'); button.disabled = true;
    say("Generating an isolated object, then automatically removing its flat background and trimming transparent edges.");
    try {
      const result = await window.__envGenerateImage("Isolated subject: " + prompt + ". Centered, fully visible, on a perfectly flat pure green background (#00ff00), even lighting, no shadows on the background, no text or extra objects.", (stage, message, percent) => say((stage === "load" ? "Loading model · " : "Generating · ") + message + (Number.isFinite(percent) ? " · " + Math.round(percent) + "%" : "")));
      const objectCanvas = document.createElement("canvas"); objectCanvas.width = result.imageData.width; objectCanvas.height = result.imageData.height;
      objectCanvas.getContext("2d").putImageData(result.imageData, 0, 0);
      const scale = Math.min(1, canvas.width * 0.62 / objectCanvas.width, canvas.height * 0.62 / objectCanvas.height);
      layer = { canvas: objectCanvas, x: Math.round((canvas.width - objectCanvas.width * scale) / 2), y: Math.round((canvas.height - objectCanvas.height * scale) / 2), w: objectCanvas.width * scale, h: objectCanvas.height * scale };
      paint(); const cleaned = await removeAutoBackground(true);
      if (layer) say(cleaned ? "Object generated, background cleaned, and transparent border trimmed. Drag it into place, then save." : "Object generated, but its background was not flat enough for automatic removal. Use Pick background color, then Auto-crop transparent edges.");
    } catch (error) { say(error?.message || "Could not generate that object."); }
    finally { button.disabled = false; }
  }
  function download() {
    commitLayer(); const format = modal.querySelector("#ie-format").value, quality = Number(modal.querySelector("#ie-quality").value) / 100;
    const extension = format === "image/jpeg" ? "jpg" : format === "image/webp" ? "webp" : "png";
    let output = base;
    if (format === "image/jpeg") { output = document.createElement("canvas"); output.width = base.width; output.height = base.height; const out = output.getContext("2d"); out.fillStyle = "#fff"; out.fillRect(0, 0, output.width, output.height); out.drawImage(base, 0, 0); }
    output.toBlob(blob => { if (!blob) return say("This browser could not export that format."); const a = document.createElement("a"), url = URL.createObjectURL(blob); a.href = url; a.download = sourceName.replace(/\.[^.]+$/, "") + "-edited." + extension; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1500); say(`Downloaded ${extension.toUpperCase()} image${format === "image/png" ? "" : " at " + Math.round(quality * 100) + "% quality"}.`); }, format, quality);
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
    modal.querySelector(".ie-name").textContent = sourceName; modal.querySelector("#ie-element-prompt").value = ""; modal.querySelector(".ie-swatch").style.background = "transparent"; paint();
      modal.classList.add("open"); say("Use Auto remove flat background for a plain backdrop, then Auto-crop transparent edges. Use Pick background color for a specific region.");
      modal.querySelector("#ie-width").value = base.width; modal.querySelector("#ie-height").value = base.height;
    } catch (error) { say(error?.message || "Could not open the image."); modal.classList.add("open"); }
  }
  async function autoProcess(source, name, options = {}) {
    const bitmap = typeof source === "string" ? await createImageBitmap(await (async () => { const r = await fetch(source); if (!r.ok) throw new Error("Could not read the attached image."); return r.blob(); })()) : await createImageBitmap(source);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height), Math.sqrt(maxPixels / (bitmap.width * bitmap.height))), target = document.createElement("canvas");
    target.width = Math.max(1, Math.round(bitmap.width * scale)); target.height = Math.max(1, Math.round(bitmap.height * scale));
    target.getContext("2d", { willReadFrequently: true }).drawImage(bitmap, 0, 0, target.width, target.height); bitmap.close?.();
    let removed = false, cropped = false, blurred = false, resized = false;
    if (options.removeBackground) {
      const image = target.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, target.width, target.height), detected = edgeBackground(image, target.width, target.height);
      if (!detected) return { ok: false, message: "I couldn't find a flat background touching the image edges. This photo needs a subject-segmentation model for a reliable automatic cutout." };
      const tolerance = Number(options.tolerance || modal.querySelector("#ie-tolerance").value), seeds = edgeSeeds(image, target.width, target.height, detected.color, tolerance);
      if (!seeds.length) return { ok: false, message: "The background color was not consistently connected at the edges. Nothing was changed." };
      await removeConnectedColor(target, detected.color, seeds, tolerance); removed = true;
    }
    let targetCropped = false;
    if (options.cropBox) {
      const b = options.cropBox, x = Math.round(clamp(Number(b.x), 0, 1000) * target.width / 1000), y = Math.round(clamp(Number(b.y), 0, 1000) * target.height / 1000), right = Math.round(clamp(Number(b.x) + Number(b.width), 0, 1000) * target.width / 1000), bottom = Math.round(clamp(Number(b.y) + Number(b.height), 0, 1000) * target.height / 1000), w = right - x, h = bottom - y;
      if (![b.x, b.y, b.width, b.height].every(value => Number.isFinite(Number(value))) || w < 2 || h < 2) return { ok: false, message: "The requested subject could not be located precisely enough to crop." };
      const cut = document.createElement("canvas"); cut.width = w; cut.height = h; cut.getContext("2d").drawImage(target, x, y, w, h, 0, 0, w, h);
      target.width = w; target.height = h; target.getContext("2d").drawImage(cut, 0, 0); cropped = true; targetCropped = true;
    } else if (options.crop) cropped = !!cropCanvasToAlpha(target);
    if (options.blur || options.blurBox) {
      const b = options.blurBox || { x: 0, y: 0, width: 1000, height: 1000 };
      const x = Math.round(clamp(Number(b.x), 0, 1000) * target.width / 1000), y = Math.round(clamp(Number(b.y), 0, 1000) * target.height / 1000), right = Math.round(clamp(Number(b.x) + Number(b.width), 0, 1000) * target.width / 1000), bottom = Math.round(clamp(Number(b.y) + Number(b.height), 0, 1000) * target.height / 1000), w = right - x, h = bottom - y;
      if (![b.x, b.y, b.width, b.height].every(value => Number.isFinite(Number(value))) || w < 2 || h < 2) return { ok: false, message: "I couldn't locate a reliable area to blur, so the original is unchanged." };
      const blurredCanvas = document.createElement("canvas"); blurredCanvas.width = target.width; blurredCanvas.height = target.height;
      const blurCtx = blurredCanvas.getContext("2d"); blurCtx.filter = `blur(${clamp(Number(options.blurRadius || 14), 2, 48)}px)`; blurCtx.drawImage(target, 0, 0); blurCtx.filter = "none";
      const patch = blurCtx.getImageData(x, y, w, h); target.getContext("2d").putImageData(patch, x, y); blurred = true;
    }
    if (options.resize || options.upscale || options.width || options.height) {
      let width = Number(options.width) || (options.upscale ? Math.round(target.width * clamp(Number(options.scale || 2), 2, 4)) : target.width);
      let height = Number(options.height) || (options.upscale ? Math.round(target.height * clamp(Number(options.scale || 2), 2, 4)) : target.height);
      if (!options.width && options.height) width = Math.round(target.width * height / target.height);
      if (!options.height && options.width) height = Math.round(target.height * width / target.width);
      if (options.preserveAspect !== false) { const fit = Math.min(width / target.width, height / target.height); width = Math.max(1, Math.round(target.width * fit)); height = Math.max(1, Math.round(target.height * fit)); }
      if (!(width > 0 && height > 0) || width > 8192 || height > 8192 || width * height > maxPixels) return { ok: false, message: "The requested size exceeds the browser's safe limit (8,192 px per side and 16 megapixels). Nothing was changed." };
      const scaled = document.createElement("canvas"); scaled.width = width; scaled.height = height;
      const scaledCtx = scaled.getContext("2d"); scaledCtx.imageSmoothingEnabled = true; scaledCtx.imageSmoothingQuality = "high"; scaledCtx.drawImage(target, 0, 0, width, height);
      target.width = width; target.height = height; target.getContext("2d").drawImage(scaled, 0, 0); resized = width !== bitmap.width || height !== bitmap.height;
    }
    if (!removed && !cropped && !blurred && !resized) return { ok: false, message: options.crop ? "There are no transparent outer edges to crop. Specify which part of the image you want cropped." : "No automatic image edit was requested." };
    const blob = await new Promise(resolve => target.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("The edited image could not be exported.");
    return { ok: true, blob, name: String(name || "image.png").replace(/\.[^.]+$/, "") + "-edited.png", removed, cropped, targetCropped, blurred, resized, width: target.width, height: target.height };
  }

  canvas.addEventListener("pointerdown", event => {
    const p = point(event); canvas.setPointerCapture?.(event.pointerId);
    if (picking) {
      picking = false;
      if (layer && p.x >= layer.x && p.x <= layer.x + layer.w && p.y >= layer.y && p.y <= layer.y + layer.h) sample = { layer: true, x: p.x, y: p.y };
      else sample = { layer: false, x: p.x, y: p.y };
      const target = sample.layer && layer ? layer.canvas : base, sx = sample.layer ? clamp(Math.round((sample.x - layer.x) * target.width / layer.w), 0, target.width - 1) : Math.round(sample.x), sy = sample.layer ? clamp(Math.round((sample.y - layer.y) * target.height / layer.h), 0, target.height - 1) : Math.round(sample.y), px = target.getContext("2d", { willReadFrequently: true }).getImageData(sx, sy, 1, 1).data;
      removeBg.disabled = false; modal.querySelector(".ie-swatch").style.background = `rgb(${px[0]},${px[1]},${px[2]})`; modal.querySelector(".ie-swatch").setAttribute("aria-label", `Sampled RGB ${px[0]}, ${px[1]}, ${px[2]}`); say(`Picked RGB ${px[0]}, ${px[1]}, ${px[2]} from the ${sample.layer ? "active layer" : "base image"}. Adjust tolerance, then remove the connected matching area.`); return;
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
    if (action === "blur") blurSelection();
    if (action === "resize") applyResize();
    if (action === "enlarge") resizeTo(base.width * 2, base.height * 2, false);
    if (action === "auto-crop") autoCrop();
    if (action === "auto-bg") removeAutoBackground().catch(error => say(error?.message || "Automatic background removal failed."));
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
  modal.querySelector("#ie-quality").addEventListener("input", event => { modal.querySelector(".ie-quality-value").textContent = event.target.value; });
  modal.querySelector("#ie-blur-radius")?.addEventListener("input", event => { modal.querySelector(".ie-blur-value").textContent = event.target.value; });
  modal.addEventListener("click", event => { if (event.target === modal) modal.classList.remove("open"); });
  document.addEventListener("keydown", event => { if (event.key === "Escape") modal.classList.remove("open"); });
  window.EnvImageTools = { open, autoProcess };
})();
