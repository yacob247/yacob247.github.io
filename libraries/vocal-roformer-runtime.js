import * as e from "https://pub-406a7f3fa4d44f41b5317520aa1aaf4a.r2.dev/Demucs2/runtime/ort.webgpu.bundle.min.mjs";
// src/engine/net.ts
var t = !1;
function n(n) {
	if (t) return;
	t = !0;
	let r = self.WorkerGlobalScope !== void 0;
	e.env.wasm.numThreads = r || n === "webgpu" || !self.crossOriginIsolated ? 1 : Math.min(navigator.hardwareConcurrency || 4, 16);
}
async function r() {
	let e = navigator.gpu;
	if (!e) return !1;
	try {
		return !!await e.requestAdapter({ powerPreference: "high-performance" });
	} catch {
		return !1;
	}
}
async function i(t, r, i) {
	n(r);
	let a = await e.InferenceSession.create(t, {
		executionProviders: [r],
		graphOptimizationLevel: "all"
	}), o = a.inputNames[0];
	return {
		backend: r,
		async run(t, n) {
			let r = { [o]: new e.Tensor("float32", t, n) }, s = await a.run(r), c = (s[i] ?? s[a.outputNames[0]]).data.slice();
			for (let e of Object.values(s)) e.dispose?.();
			return c;
		},
		async release() {
			await a.release();
		}
	};
}
// src/dsp/fft.ts
var a = class {
	n;
	factors = [];
	twRe;
	twIm;
	scrRe;
	scrIm;
	constructor(e) {
		this.n = e;
		let t = e, n = 4, r = Math.floor(Math.sqrt(e));
		for (; t > 1;) {
			for (; t % n;) n = n === 4 ? 2 : n === 2 ? 3 : n + 2, n > r && (n = t);
			t /= n, this.factors.push(n, t);
		}
		this.twRe = new Float64Array(e), this.twIm = new Float64Array(e);
		for (let t = 0; t < e; t++) {
			let n = -2 * Math.PI * t / e;
			this.twRe[t] = Math.cos(n), this.twIm[t] = Math.sin(n);
		}
		let i = Math.max(...this.factors.filter((e, t) => t % 2 == 0));
		this.scrRe = new Float64Array(i), this.scrIm = new Float64Array(i);
	}
	forward(e, t, n, r) {
		this.work(n, r, 0, e, t, 0, 1, 0);
	}
	work(e, t, n, r, i, a, o, s) {
		let c = this.factors[s], l = this.factors[s + 1], u = n + c * l;
		if (l === 1) for (let s = n, c = a; s < u; s++, c += o) e[s] = r[c], t[s] = i[c];
		else for (let d = n, f = a; d < u; d += l, f += o) this.work(e, t, d, r, i, f, o * c, s + 2);
		switch (c) {
			case 2:
				this.bfly2(e, t, n, o, l);
				break;
			case 3:
				this.bfly3(e, t, n, o, l);
				break;
			case 4:
				this.bfly4(e, t, n, o, l);
				break;
			case 5:
				this.bfly5(e, t, n, o, l);
				break;
			default: this.bflyGeneric(e, t, n, o, l, c);
		}
	}
	bfly2(e, t, n, r, i) {
		let a = this.twRe, o = this.twIm;
		for (let s = 0; s < i; s++) {
			let c = n + s, l = c + i, u = s * r, d = e[l] * a[u] - t[l] * o[u], f = e[l] * o[u] + t[l] * a[u];
			e[l] = e[c] - d, t[l] = t[c] - f, e[c] += d, t[c] += f;
		}
	}
	bfly4(e, t, n, r, i) {
		let a = this.twRe, o = this.twIm;
		for (let s = 0; s < i; s++) {
			let c = n + s, l = c + i, u = l + i, d = u + i, f = s * r, p = 2 * s * r, m = 3 * s * r, h = e[l] * a[f] - t[l] * o[f], g = e[l] * o[f] + t[l] * a[f], _ = e[u] * a[p] - t[u] * o[p], v = e[u] * o[p] + t[u] * a[p], y = e[d] * a[m] - t[d] * o[m], b = e[d] * o[m] + t[d] * a[m], x = e[c] - _, S = t[c] - v, C = e[c] + _, w = t[c] + v, T = h + y, E = g + b, D = h - y, O = g - b;
			e[u] = C - T, t[u] = w - E, e[c] = C + T, t[c] = w + E, e[l] = x + O, t[l] = S - D, e[d] = x - O, t[d] = S + D;
		}
	}
	bfly3(e, t, n, r, i) {
		let a = this.twRe, o = this.twIm, s = o[r * i];
		for (let c = 0; c < i; c++) {
			let l = n + c, u = l + i, d = u + i, f = c * r, p = 2 * c * r, m = e[u] * a[f] - t[u] * o[f], h = e[u] * o[f] + t[u] * a[f], g = e[d] * a[p] - t[d] * o[p], _ = e[d] * o[p] + t[d] * a[p], v = m + g, y = h + _, b = m - g, x = h - _, S = e[l] - v * .5, C = t[l] - y * .5, w = b * s, T = x * s;
			e[l] += v, t[l] += y, e[d] = S + T, t[d] = C - w, e[u] = S - T, t[u] = C + w;
		}
	}
	bfly5(e, t, n, r, i) {
		let a = this.twRe, o = this.twIm, s = a[r * i], c = o[r * i], l = a[2 * r * i], u = o[2 * r * i];
		for (let d = 0; d < i; d++) {
			let f = n + d, p = f + i, m = p + i, h = m + i, g = h + i, _ = e[f], v = t[f], y = d * r, b = 2 * d * r, x = 3 * d * r, S = 4 * d * r, C = e[p] * a[y] - t[p] * o[y], w = e[p] * o[y] + t[p] * a[y], T = e[m] * a[b] - t[m] * o[b], E = e[m] * o[b] + t[m] * a[b], D = e[h] * a[x] - t[h] * o[x], O = e[h] * o[x] + t[h] * a[x], k = e[g] * a[S] - t[g] * o[S], A = e[g] * o[S] + t[g] * a[S], j = C + k, M = w + A, N = C - k, P = w - A, F = T + D, I = E + O, L = T - D, R = E - O;
			e[f] = _ + j + F, t[f] = v + M + I;
			let z = _ + j * s + F * l, B = v + M * s + I * l, V = P * c + R * u, H = -(N * c) - L * u;
			e[p] = z - V, t[p] = B - H, e[g] = z + V, t[g] = B + H;
			let U = _ + j * l + F * s, W = v + M * l + I * s, G = -(P * u) + R * c, K = N * u - L * c;
			e[m] = U + G, t[m] = W + K, e[h] = U - G, t[h] = W - K;
		}
	}
	bflyGeneric(e, t, n, r, i, a) {
		let o = this.twRe, s = this.twIm, c = this.n, l = this.scrRe, u = this.scrIm;
		for (let d = 0; d < i; d++) {
			for (let r = 0, o = d; r < a; r++, o += i) l[r] = e[n + o], u[r] = t[n + o];
			for (let f = 0, p = d; f < a; f++, p += i) {
				let i = 0, d = l[0], f = u[0];
				for (let e = 1; e < a; e++) i += r * p, i >= c && (i -= c), d += l[e] * o[i] - u[e] * s[i], f += l[e] * s[i] + u[e] * o[i];
				e[n + p] = d, t[n + p] = f;
			}
		}
	}
};
// src/dsp/stft.ts
function o(e) {
	let t = new Float64Array(e);
	for (let n = 0; n < e; n++) t[n] = .5 - .5 * Math.cos(2 * Math.PI * n / e);
	return t;
}
var s = class {
	nFft;
	hop;
	bins;
	window;
	fft;
	aRe;
	aIm;
	bRe;
	bIm;
	constructor(e, t) {
		this.nFft = e, this.hop = t, this.bins = e / 2 + 1, this.window = o(e), this.fft = new a(e), this.aRe = new Float64Array(e), this.aIm = new Float64Array(e), this.bRe = new Float64Array(e), this.bIm = new Float64Array(e);
	}
	frames(e) {
		return Math.floor(e / this.hop) + 1;
	}
	forward(e, t, n = this.bins) {
		let r = this.nFft, i = r / 2, a = e.length, o = this.frames(a), s = this.window, { aRe: c, aIm: l, bRe: u, bIm: d } = this;
		for (let f = 0; f < o; f++) {
			let o = f * this.hop - i;
			for (let t = 0; t < r; t++) {
				let n = o + t;
				n < 0 ? n = -n : n >= a && (n = 2 * (a - 1) - n), c[t] = e[n] * s[t], l[t] = 0;
			}
			this.fft.forward(c, l, u, d);
			for (let e = 0; e < n; e++) t(f, e, u[e], d[e]);
		}
		return o;
	}
	inverse(e, t, n) {
		let r = this.nFft, i = this.hop, a = this.window, o = this.bins, s = r + i * (e - 1), c = new Float64Array(s), l = new Float64Array(s), { aRe: u, aIm: d, bRe: f, bIm: p } = this;
		for (let n = 0; n < e; n++) {
			for (let e = 0; e < o; e++) {
				let [i, a] = t(n, e);
				(e === 0 || e === o - 1) && (a = 0), u[e] = i, d[e] = -a, e > 0 && e < o - 1 && (u[r - e] = i, d[r - e] = a);
			}
			this.fft.forward(u, d, f, p);
			let e = n * i;
			for (let t = 0; t < r; t++) c[e + t] += f[t] / r * a[t], l[e + t] += a[t] * a[t];
		}
		let m = r / 2, h = n ?? s - r, g = new Float32Array(h);
		for (let e = 0; e < h; e++) {
			let t = m + e;
			g[e] = t < s && l[t] > 1e-11 ? c[t] / l[t] : 0;
		}
		return g;
	}
};
// src/separate/roformer.ts
function c(e) {
	let t = new Float32Array(e);
	for (let n = 0; n < e; n++) t[n] = .54 - .46 * Math.cos(2 * Math.PI * n / (e - 1));
	return t;
}
function l(e, t, n) {
	let r = [];
	for (let i = 0; i < e; i += n) {
		if (i + t >= e) {
			let n = Math.max(e - t, 0);
			r.length && r[r.length - 1] === n || r.push(n);
			break;
		}
		r.push(i);
	}
	return r;
}
async function u(e, t, n = {}, r) {
	let i = n.nFft ?? 2048, a = n.hop ?? 441, o = n.frames ?? 801, u = n.overlap ?? 2, d = a * (o - 1), f = Math.floor(d / u), p = e[0].length, m = c(d), h = [new Float32Array(p), new Float32Array(p)], g = new Float32Array(p), _ = new s(i, a), v = _.bins, y = new Float32Array(d), b = l(p, d, f), x = (t) => {
		let n = Math.min(d, p - t), r = new Float32Array(2 * v * o * 2);
		for (let i = 0; i < 2; i++) y.fill(0), y.set(e[i].subarray(t, t + n)), _.forward(y, (e, t, n, a) => {
			let s = ((t * 2 + i) * o + e) * 2;
			r[s] = n, r[s + 1] = a;
		});
		return r;
	}, S = (e, t, n) => {
		let r = Math.min(d, p - e);
		for (let i = 0; i < 2; i++) {
			let a = _.inverse(o, (e, r) => {
				let a = ((r * 2 + i) * o + e) * 2, s = t[a], c = t[a + 1], l = n[a], u = n[a + 1];
				return [s * l - c * u, s * u + c * l];
			}, d), s = h[i];
			for (let t = 0; t < r; t++) s[e + t] += a[t] * m[t];
		}
		for (let t = 0; t < r; t++) g[e + t] += m[t];
	}, C = Math.max(1, t.parallel ?? 1), w = 0;
	for (let e = 0; e < b.length; e += C) {
		let n = b.slice(e, e + C), i = n.map(x), a = await Promise.all(i.map((e) => t.run(e, [
			1,
			2 * v,
			o,
			2
		])));
		n.forEach((e, t) => S(e, i[t], a[t])), w += n.length, r?.(w, b.length), await new Promise((z) => setTimeout(z, 0));
	}
	for (let e = 0; e < 2; e++) {
		let t = h[e];
		for (let e = 0; e < p; e++) t[e] /= Math.max(g[e], 1e-10);
	}
	return h;
}
// src/vocal-api.ts
var d = "https://pub-80856abfe2884b58b8235610d95b5f97.r2.dev/images4-ai/BS-PolarFormer/bs_polarformer_fp16.onnx", f = "https://pub-406a7f3fa4d44f41b5317520aa1aaf4a.r2.dev/Demucs2/runtime/", p = 44100;
e.env.wasm.wasmPaths = {
	"ort-wasm-simd-threaded.asyncify.mjs": f + "ort-wasm-simd-threaded.asyncify.mjs",
	"ort-wasm-simd-threaded.asyncify.wasm": f + "ort-wasm-simd-threaded.asyncify.wasm"
};
var fw = !1, m = null, h = null, g = null, _ = null, v = !1, y = 0, b = 0, x = null, S = {
	status: "Off",
	progress: null,
	ready: !1,
	loading: !1,
	enabled: !1
};
function C(e, t = null, n = {}) {
	S = {
		...S,
		...n,
		status: e,
		progress: t,
		enabled: v
	};
	let r = { ...S };
	window.dispatchEvent(new CustomEvent("env-vocal-separator-progress", { detail: r }));
	try {
		x?.(r);
	} catch {}
}
async function w() {
	if (m) return m;
	if (h) return h;
	h = (async () => {
		C("Loading BS-RoFormer from your R2 bucket…", null, {
			loading: !0,
			ready: !1
		});
		let e = await caches.open("bigbrain-bs-polarformer-v1").catch(() => null), t = await e?.match(d).catch(() => null);
		if (t) {
			let n = await t.arrayBuffer();
			if (n.byteLength > 2e7) return m = new Uint8Array(n), C("BS-RoFormer loaded from browser cache", 100, { loading: !1 }), m;
			await e.delete(d).catch(() => {});
		}
		let n = await fetch(d, {
			mode: "cors",
			credentials: "omit",
			cache: "no-cache"
		});
		if (!n.ok || !n.body) throw Error(`Could not fetch BS-RoFormer from R2 (${n.status}). Check the object key and bucket CORS settings.`);
		let r = Number(n.headers.get("content-length")) || 0, i = n.body.getReader(), a = [], o = 0, pre = r > 0 ? new Uint8Array(r) : null, pf = 0;
		for (;;) {
			let { value: e, done: t } = await i.read();
			if (t) break;
			pre && pf === o && o + e.length <= pre.length ? (pre.set(e, o), pf += e.length) : a.push(e), o += e.length, C(r ? `Loading BS-RoFormer · ${Math.round(o / r * 100)}%` : `Loading BS-RoFormer · ${Math.round(o / 1048576)} MiB`, r ? Math.round(o / r * 100) : null, { loading: !0 });
		}
		let s, c = 0;
		if (pre && !a.length) s = pf === pre.length ? pre : pre.slice(0, pf);
		else {
			s = new Uint8Array(o), pre && (s.set(pre.subarray(0, pf), 0), c = pf);
			for (let e of a) s.set(e, c), c += e.length;
		}
		a.length = 0, pre = null;
		if (s.byteLength < 2e7) throw Error("The BS-PolarFormer model download looks incomplete or invalid. Check the URL and try again.");
		m = s;
		try {
			await e?.put(d, new Response(s, { headers: { "Content-Type": "application/octet-stream" } }));
		} catch {}
		return s;
	})();
	try {
		return await h;
	} finally {
		h = null;
	}
}
async function T() {
	if (g) return g;
	if (_) return _;
	let t = b;
	_ = (async () => {
		let n = await w();
		C("Preparing BS-RoFormer on this device…", null, {
			loading: !0,
			ready: !1
		});
		let a = !fw && await r() ? "webgpu" : "wasm";
		a === "wasm" && (e.env.wasm.numThreads = 1);
		let o;
		try {
			o = await i(n, a, "mask");
		} catch (t) {
			if (a !== "webgpu") throw t;
			a = "wasm", e.env.wasm.numThreads = 1, C("WebGPU could not run this model; switching to the slower WASM CPU backend…", null, { loading: !0 }), o = await i(n, a, "mask");
		}
		if (t !== b || !v) throw await o.release(), Error("Model loading was cancelled.");
		m = null;
		return g = o, C(`BS-RoFormer ready · ${a === "webgpu" ? "WebGPU" : "WASM CPU"}`, 100, {
			loading: !1,
			ready: !0
		}), o;
	})();
	try {
		return await _;
	} finally {
		_ = null;
	}
}
async function E(e) {
	let t = window.AudioContext || window.webkitAudioContext;
	if (!t) throw Error("This browser cannot decode audio files.");
	let n = new t();
	try {
		let t = await n.decodeAudioData(await e.arrayBuffer()), r = t;
		if (t.sampleRate !== p) {
			let e = new OfflineAudioContext(Math.max(2, t.numberOfChannels), Math.ceil(t.duration * p), p), n = e.createBufferSource();
			n.buffer = t, n.connect(e.destination), n.start(), r = await e.startRendering();
		}
		return [r.getChannelData(0).slice(), r.numberOfChannels > 1 ? r.getChannelData(1).slice() : r.getChannelData(0).slice()];
	} finally {
		await n.close().catch(() => {});
	}
}
function D(e) {
	let t = e[0].length, n = /* @__PURE__ */ new ArrayBuffer(44 + t * 4), r = new DataView(n), i = (e, t) => {
		for (let n = 0; n < t.length; n++) r.setUint8(e + n, t.charCodeAt(n));
	};
	i(0, "RIFF"), r.setUint32(4, 36 + t * 4, !0), i(8, "WAVE"), i(12, "fmt "), r.setUint32(16, 16, !0), r.setUint16(20, 1, !0), r.setUint16(22, 2, !0), r.setUint32(24, p, !0), r.setUint32(28, p * 4, !0), r.setUint16(32, 4, !0), r.setUint16(34, 16, !0), i(36, "data"), r.setUint32(40, t * 4, !0);
	let a = 44;
	for (let n = 0; n < t; n++) for (let t = 0; t < 2; t++) {
		let i = Math.max(-1, Math.min(1, e[t][n]));
		r.setInt16(a, i < 0 ? i * 32768 : i * 32767, !0), a += 2;
	}
	return new Blob([n], { type: "audio/wav" });
}
async function O(e, t = "audio", n) {
	if (!v) throw Error("Turn on Vocal separation in Workspace → Controls first.");
	if (!(e instanceof Blob) || !e.size) throw Error("Attach an audio file first.");
	let r = await T();
	y++;
	try {
		let i = await E(e);
		C("Separating vocals with BS-RoFormer…", 0, {
			loading: !1,
			ready: !0
		});
		let [a, o] = await (async () => {
			let e = i, t = Math.max(...e.map((e) => {
				let t = 0;
				for (let n = 0; n < e.length; n++) t = Math.max(t, Math.abs(e[n]));
				return t;
			}));
			if (t > .98) for (let n of e) for (let e = 0; e < n.length; e++) n[e] *= .98 / t;
			let prog = (e, t) => {
				let r = Math.round(e / Math.max(t, 1) * 100);
				C(`Separating audio · ${r}%`, r, {
					ready: !0,
					loading: !1
				});
				try {
					n?.({
						stage: "demixing",
						fraction: e / Math.max(t, 1),
						done: e,
						total: t
					});
				} catch {}
			}, a;
			try {
				a = await u(e, r, {}, prog);
			} catch (err) {
				if (r.backend !== "webgpu") throw err;
				// The GPU was reset or ran out of memory: rebuild the session on the CPU and run again.
				fw = !0, g = null;
				await Promise.race([r.release().catch(() => {}), new Promise((z) => setTimeout(z, 3e3))]);
				C("The GPU stopped responding · continuing on the CPU (slower)…", null, {
					loading: !0,
					ready: !1
				});
				try {
					r = await T(), C("Separating audio · 0%", 0, {
						ready: !0,
						loading: !1
					}), a = await u(e, r, {}, prog);
				} catch (e2) {
					throw Error("Vocal separation could not continue after the GPU stopped responding. Reload the page and try again. (" + (e2?.message || e2) + ")");
				}
			}
			// instrumental = mix - vocals, computed in place so no third full-length copy of the audio is needed
			for (let t = 0; t < e.length; t++) {
				let n = e[t], r = a[t];
				for (let i = 0; i < n.length; i++) n[i] -= r[i];
			}
			let s = (e) => {
				let t = 0;
				for (let n of e) for (let e = 0; e < n.length; e++) t = Math.max(t, Math.abs(n[e]));
				if (t > .9) for (let n of e) for (let e = 0; e < n.length; e++) n[e] *= .9 / t;
				return e;
			};
			return [s(a), s(e)];
		})();
		C("Vocals and instrumental are ready", 100, {
			ready: !0,
			loading: !1
		});
		let s = String(t).replace(/\.[^.]+$/, "").replace(/[\\/:*?"<>|]/g, "_");
		return {
			vocalsUrl: URL.createObjectURL(D(a)),
			instrumentalUrl: URL.createObjectURL(D(o)),
			backend: r.backend,
			filename: s
		};
	} finally {
		y--;
	}
}
async function k() {
	return v = !0, b++, S.enabled = !0, T();
}
function A() {
	v = !1, b++, !y && g && (g.release().catch(() => {}), g = null), C("Off · model cached in this browser", null, {
		ready: !1,
		loading: !1
	});
}
async function R(e = !0) {
	v = !!e, b++;
	while (y) await new Promise(e => setTimeout(e, 80));
	let t = g;
	g = null;
	if (t) await t.release();
	m = null;
	C(v ? "BS-RoFormer memory released · reloads from browser cache when needed" : "Off · BS-RoFormer memory released", null, {
		ready: !1,
		loading: !1,
		enabled: v
	});
}
var j = {
	enable: k,
	disable: A,
	releaseMemory: R,
	separate: O,
	getState: () => ({
		...S,
		enabled: v
	}),
	setProgressListener(e) {
		x = typeof e == "function" ? e : null;
	}
};
export { j as default };
