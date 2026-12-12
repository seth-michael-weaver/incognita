/* Chapter 15 in 3D, shared parts: the 2D chapter's physics (js/ch/resonance.js, after physics/resonance/ladder.py),
 * ported line for line so every number matches the 2D page, the chapter's running state (the neutron walk, the rolled
 * widths, the slowing-down neutrons, the ensemble of ladders), and the drawing helpers the scenes share: PeakSet draws
 * many Breit-Wigner peaks as glowing translucent blades in a handful of draw calls. */
import { THREE, C, HEX, clamp, lerp, TAU, rng, Pool } from '../engine.js?v=3b095466';

export const INK = HEX(C.ink), SOFT = HEX(C.soft), FAINT = HEX(C.faint), COOL = HEX(C.cool), PHOT = HEX(C.photon), NEU = HEX(C.neutron), WARM = HEX(C.warm), ACC = HEX(C.accent);

// ---------------------------------------------------------------- physics (as in js/ch/resonance.js; illustrative target A = 238, I = 0)
export const KC = 2.196807e-3 * 238 / 239, RAD = 0.123 * Math.cbrt(238) + 0.08, S1 = 1.6e-4, EMAX = 300, ETH = 0.0253, ECUT = 0.5;
const fJ = (j) => (2 * j + 1) * Math.exp(-((j + 0.5) ** 2) / 20);
export const D_P32 = fJ(0.5) / fJ(1.5);
export const log10 = (x) => Math.log(x) / Math.LN10;
export const WX = 110;   // peak widths are drawn this many times wider than the true resonance width

/** eigenvalues of a symmetric tridiagonal matrix (diagonal d, off-diagonal e) by Sturm-sequence bisection */
function tridiagEig(d, e) {
  const n = d.length, e2 = Array.from(e, (v) => v * v); let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) { const rad = (i > 0 ? Math.abs(e[i - 1]) : 0) + (i < n - 1 ? Math.abs(e[i]) : 0); lo = Math.min(lo, d[i] - rad); hi = Math.max(hi, d[i] + rad); }
  const count = (x) => { let c = 0, q = 1; for (let i = 0; i < n; i++) { q = d[i] - x - (i > 0 ? e2[i - 1] / (q === 0 ? 1e-300 : q) : 0); if (q < 0) c++; } return c; };
  const out = []; let a0 = lo;
  for (let k = 0; k < n; k++) { let a = a0, b = hi; for (let it = 0; it < 60; it++) { const mid = 0.5 * (a + b); if (count(mid) > k) b = mid; else a = mid; if (b - a < 1e-9 * (Math.abs(hi) + 1)) break; } out.push(0.5 * (a + b)); a0 = a; }
  return out;
}
/** n GOE levels with unit mean spacing, starting at 0 (ladder.py goe_unit_levels, one block) */
function goeUnit(n, r) {
  const m = Math.max(40, Math.ceil(n / 0.6) + 6), nrm = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(TAU * r());
  const chi = (k) => { if (k < 30) { let s = 0; for (let i = 0; i < k; i++) { const z = nrm(); s += z * z; } return s; } const z = nrm(); return k * Math.pow(1 - 2 / (9 * k) + z * Math.sqrt(2 / (9 * k)), 3); };
  const d = [], e = []; for (let i = 0; i < m; i++) d.push(nrm()); for (let i = 0; i < m - 1; i++) e.push(Math.sqrt(chi(m - 1 - i) / 2));
  const R = Math.sqrt(2 * m), out = [];
  for (const v of tridiagEig(d, e)) { const x = clamp(v / R, -1, 1), cdf = m * (0.5 + (x * Math.sqrt(1 - x * x) + Math.asin(x)) / Math.PI); if (cdf > 0.2 * m && cdf < 0.8 * m) out.push(cdf); }
  const u0 = out[0]; return out.map((v) => v - u0).slice(0, n);
}
export function makeDraws(sd, nS = 300, nP = 160) {
  const r = rng(sd);
  const poi = (n) => { const a = []; let s = 0; for (let i = 0; i < n; i++) { s += -Math.log(1 - r()); a.push(s); } return a; };
  const nrm = (n) => { const a = []; for (let i = 0; i < n; i++) a.push(Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(TAU * r())); return a; };
  return { lvS: goeUnit(nS, r), lvP1: goeUnit(nP, r), lvP2: goeUnit(nP, r), poi: poi(nS), z: nrm(nS), zp: nrm(2 * nP), zg: nrm(nS + 2 * nP), u0: r() };
}
/** one ladder: {l, g, er, gnr (reduced width at 1 eV), gg} sorted by energy */
export function ladder(dr, D0, S0, Gg, ptMix) {
  const res = [], emin = -Math.min(150, 50 * D0), nS = dr.lvS.length, nP = dr.lvP1.length;
  for (let i = 0; i < nS; i++) { const e = emin + (dr.lvS[i] - dr.u0) * D0; if (e < emin) continue; if (e > EMAX) break; const z = dr.z[i]; res.push({ id: 's' + i, l: 0, g: 1, er: e, gnr: S0 * D0 * lerp(1, z * z, ptMix), gg: Gg * (1 + 0.14 * dr.zg[i]) }); }
  [[dr.lvP1, 1, 1], [dr.lvP2, 2, D_P32]].forEach(([lv, gJ, dJ], q) => {
    for (let i = 0; i < nP; i++) { const e = (lv[i] - 0.3 - q * 0.41) * D0 * dJ; if (e < 0) continue; if (e > EMAX) break; const z = dr.zp[q * nP + i]; res.push({ id: 'p' + q + '_' + i, l: 1, g: gJ, er: e, gnr: S1 * D0 * dJ * lerp(1, z * z, ptMix), gg: Gg * (1 + 0.14 * dr.zg[nS + q * nP + i]) }); }
  });
  return res.sort((a, b) => a.er - b.er);
}
/** SLBW capture cross section in barns at energy E (eV) */
export function sigma(lad, E, onlyL) {
  const k = KC * Math.sqrt(E), pk = Math.PI / (k * k), rho = k * RAD, v1 = rho * rho / (1 + rho * rho), sq = Math.sqrt(E); let s = 0;
  for (const r of lad) { if (onlyL !== undefined && r.l !== onlyL) continue; const gn = r.gnr * sq * (r.l ? v1 : 1), G = gn + r.gg, d = E - r.er; s += pk * r.g * gn * r.gg / (d * d + 0.25 * G * G); }
  return s;
}
export const widthAt = (r) => { const e = Math.abs(r.er), rho = KC * Math.sqrt(e) * RAD; return r.gnr * Math.sqrt(e) * (r.l ? rho * rho / (1 + rho * rho) : 1) + r.gg; };
function grid(lad, lo, hi, n, logx) {
  const xs = []; for (let i = 0; i <= n; i++) xs.push(logx ? lo * Math.pow(hi / lo, i / n) : lo + (hi - lo) * i / n);
  for (const r of lad) { if (r.er <= lo || r.er >= hi) continue; const G = widthAt(r); for (const f of [-5, -2, -1, -0.5, 0, 0.5, 1, 2, 5]) { const e = r.er + f * G; if (e > lo && e < hi) xs.push(e); } }
  return xs.sort((a, b) => a - b);
}
/** the resonance integral: capture above 0.5 eV, each energy weighted by 1/E */
export function resInt(lad) { const xs = grid(lad, ECUT, EMAX, 300, true); let s = 0, prev = null; for (const e of xs) { const v = sigma(lad, e); if (prev) s += 0.5 * (v + prev[1]) * Math.log(e / prev[0]); prev = [e, v]; } return s; }
/** the mean ratio of neighbouring spacings, the smaller over the larger */
export function meanRatio(lv) { const s = []; for (let i = 1; i < lv.length; i++) s.push(lv[i] - lv[i - 1]); let t = 0, n = 0; for (let i = 1; i < s.length; i++) { t += Math.min(s[i], s[i - 1]) / Math.max(s[i], s[i - 1]); n++; } return t / n; }
function erf(x) { const t = 1 / (1 + 0.3275911 * Math.abs(x)), y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; }
export const chi1cdf = (x) => erf(Math.sqrt(Math.max(x, 0) / 2));
export const nrmOf = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(TAU * r());
export const fmtB = (v) => (v >= 1e4 ? `${(v / 1000).toFixed(0)}k b` : v >= 1000 ? `${(v / 1000).toFixed(1)}k b` : v >= 10 ? `${v.toFixed(0)} b` : v >= 1 ? `${v.toFixed(1)} b` : `${v.toFixed(2)} b`);

// ---------------------------------------------------------------- the chapter's state (the 2D chapter's, shared by the scenes)
export const R = { seed: 3, draws: null, fc: null };
export const draws = () => (R.draws ??= makeDraws(R.seed));
/** the current ladder as peaks: peak cross section on top of each level, total width (cached on the sliders' values) */
export function forestOf(S) {
  const key = [S.D0.toFixed(2), S.S0.toFixed(3), S.Gg.toFixed(1), S.ptMix.toFixed(3), R.seed].join('|');
  if (R.fc && R.fc.key === key) return R.fc;
  const lad = ladder(draws(), S.D0, S.S0 * 1e-4, S.Gg * 1e-3, S.ptMix);
  const trees = lad.filter((r) => r.er > 0.3 && r.er < EMAX).map((r) => ({ r, peak: sigma(lad, r.er), G: widthAt(r) }));
  trees.sort((a, b) => b.peak - a.peak);
  R.fc = { key, lad, trees, th: null, ri: null }; return R.fc;
}
export const thOf = (F) => (F.th ??= sigma(F.lad, ETH));
export const riOf = (F) => (F.ri ??= resInt(F.lad));
/** cross section as the drawing shows it: each peak spread over its (exaggerated) drawn width, plus the true background */
export function sigVis(F, E, x, xs, ws) {
  let s = sigma(F.lad, E);
  for (let i = 0; i < F.trees.length; i++) { if (xs[i] === undefined) continue; const d = 2 * (x - xs[i]) / ws[i]; if (Math.abs(d) < 6) s = Math.max(s, F.trees[i].peak / (1 + d * d)); }
  return s;
}

export const walk = { hop: 0, catchT: -9, nC: 0, nH: 0, auto: true, last: 0, r: rng(11) };
export const pt = { trees: [], pile: [], roll: null, auto: 0, r: rng(41), last: null };
export const sd = { ns: [], down: 0, reached: 0, spawn: 2, queue: 0, r: rng(77) };
export const ens = { rows: [], pile: [], ri: [], queue: 0, qT: 0, auto: 0, k: 0 };

// Porter-Thomas rolls
export function seedPT() { for (let i = 0; i < 16; i++) { const z = nrmOf(pt.r); pt.trees.push({ z2: z * z, gg: 1 + 0.07 * nrmOf(pt.r), pos: i + 2 }); pt.pile.push(z * z); } }
export function commitTree() { const rl = pt.roll; if (!rl || rl.done) return; pt.trees.push({ z2: rl.z * rl.z, gg: 1 + 0.07 * nrmOf(pt.r), pos: 99, born: true }); rl.done = true; }
export function startRoll(S) { if (pt.roll) { commitTree(); pt.pile.push(pt.roll.z * pt.roll.z); pt.last = pt.roll.z; } pt.roll = { z: nrmOf(pt.r), t0: S.time, done: false }; pt.auto = 0; }
// slowing down
export function spawnSlow(S, E0) { const E = E0 || 300; sd.ns.push({ E0: E, E1: E * (0.62 + 0.38 * sd.r()), u: 0, st: 'hop', t: S.time, j: sd.r() * TAU }); }
export function seedSlow(S) { for (let i = 0; i < 3; i++) spawnSlow(S, 300 * Math.pow(0.12, i)); sd.ns.push({ st: 'thermal', t: S.time - 1, dx: 0.2, j: 1 }); sd.reached++; sd.spawn = 0; }
// one ladder of the ensemble
export function addRow(S, instant) {
  const D0 = S.target.D0 ?? S.D0, S0 = (S.target.S0 ?? S.S0) * 1e-4, Gg = (S.target.Gg ?? S.Gg) * 1e-3, k = ens.k++;
  const lad = ladder(makeDraws(1000 + k * 7, Math.ceil(450 / D0) + 4, Math.ceil(300 / (D0 * D_P32)) + 4), D0, S0, Gg, 1);
  let best = null, bc = -1; for (const r of lad) { const v = sigma([r], ETH); if (v > bc) { bc = v; best = r; } }
  const th = sigma(lad, ETH), trees = lad.filter((r) => r.er > -25 && r.er < 70).map((r) => ({ er: r.er, l: r.l, pk: r.er > 0 ? sigma([r], r.er) : 0, w: r.gnr / (S0 * D0) }));
  ens.rows.unshift({ trees, th, best: best.er, t0: instant ? -99 : S.time, done: !!instant, y: null, id: k });
  if (instant) ens.pile.push(th);
  ens.ri.push(resInt(lad));
  if (ens.rows.length > 24) ens.rows.pop();
  if (ens.pile.length > 200) { ens.pile.shift(); ens.ri.shift(); }
}

// ---------------------------------------------------------------- drawing helpers
export const put = (o, x, y, z = 0) => { o.position.set(x, y, z); return o; };
const _c = new THREE.Color();
/** Many resonance peaks in three draw calls. Each peak is the Breit-Wigner (Lorentzian) shape h / (1 + (2d/w)^2), full
 *  width w at half height, made a thin translucent blade: a front and a back face that fade towards the ground, a lit
 *  top between them, a bright outline along the front, and a glowing dot at the tip. hollow = outline only (p-wave);
 *  down = hanging below the ground (a bound level). begin(), add(...) for each peak, end(). */
export class PeakSet {
  constructor(g, max, o = {}) {
    const n = (this.n = o.n || 16); this.max = max; this.dz = o.dz ?? 0.35; this.minHW = o.minHW ?? 0.04; this.tipMin = o.tipMin ?? 0.4; this.tipS = o.tipS ?? 1;
    const VP = (this.VP = 6 * (n + 1)), IP = (this.IP = 18 * n), LP = (this.LP = 2 * n);
    this.pos = new Float32Array(max * VP * 3); this.col = new Float32Array(max * VP * 4);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    const idx = new (max * VP > 65535 ? Uint32Array : Uint16Array)(max * IP); let j = 0;
    for (let k = 0; k < max; k++) for (let f = 0; f < 3; f++) { const o0 = k * VP + f * 2 * (n + 1); for (let i = 0; i < n; i++) { const a = o0 + 2 * i, c = a + 2; idx[j++] = a; idx[j++] = c; idx[j++] = a + 1; idx[j++] = a + 1; idx[j++] = c; idx[j++] = c + 1; } }
    geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.setDrawRange(0, 0); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false; g.add(this.mesh);
    this.lpos = new Float32Array(max * LP * 3); this.lcol = new Float32Array(max * LP * 4);
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(this.lpos, 3).setUsage(THREE.DynamicDrawUsage));
    lg.setAttribute('color', new THREE.BufferAttribute(this.lcol, 4).setUsage(THREE.DynamicDrawUsage)); lg.setDrawRange(0, 0); lg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    this.lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })); this.lines.frustumCulled = false; g.add(this.lines);
    this.tips = o.tips === false ? null : new Pool(g, max, o.tipR ?? 0.08);
    this.meta = []; this.k = 0; this.v = 0; this.l = 0;
  }
  begin() { this.k = 0; this.v = 0; this.l = 0; this.meta.length = 0; if (this.tips) this.tips.begin(); }
  _p(x, y, z, al) { const v = this.v++, P = this.pos, Cc = this.col; P[v * 3] = x; P[v * 3 + 1] = y; P[v * 3 + 2] = z; Cc[v * 4] = _c.r; Cc[v * 4 + 1] = _c.g; Cc[v * 4 + 2] = _c.b; Cc[v * 4 + 3] = al; }
  _l(x, y, z, al, b) { const v = this.l++, P = this.lpos, Cc = this.lcol; P[v * 3] = x; P[v * 3 + 1] = y; P[v * 3 + 2] = z; Cc[v * 4] = _c.r * b; Cc[v * 4 + 1] = _c.g * b; Cc[v * 4 + 2] = _c.b * b; Cc[v * 4 + 3] = al; }
  /** one peak: centre x on ground y0 at depth z, height h, drawn full width w; o: { hollow, down, alpha, dz, meta, line } */
  add(x, y0, z, h, w, color, o = {}) {
    if (this.k >= this.max) return -1;
    const n = this.n, k = this.k++, s = o.down ? -1 : 1, hw = Math.max(this.minHW, w / 2), span = hw * 4, dz = o.dz ?? this.dz, a = o.alpha ?? 1, hol = !!o.hollow;
    _c.set(color);
    const f1 = (hol ? 0.12 : 0.55) * a, f0 = (hol ? 0.02 : 0.1) * a, ft = (hol ? 0.08 : 0.5) * a, zf = z + dz, zb = z - dz;
    for (let f = 0; f < 3; f++) for (let i = 0; i <= n; i++) {
      const t = (i / n) * 2 - 1, d = span * t * Math.abs(t), q = 1 / (1 + (d / hw) * (d / hw)), yy = y0 + s * h * q, X = x + d;
      if (f === 0) { this._p(X, y0, zf, f0); this._p(X, yy, zf, f0 + (f1 - f0) * q); }
      else if (f === 1) { this._p(X, y0, zb, f0 * 0.45); this._p(X, yy, zb, (f0 + (f1 - f0) * q) * 0.45); }
      else { const al = ft * (0.3 + 0.7 * q); this._p(X, yy, zf, al); this._p(X, yy, zb, al * 0.6); }
    }
    const la = (o.line ?? (hol ? 0.95 : 0.85)) * a, lb = hol ? 1.15 : 1.3;
    for (let i = 0; i < n; i++) for (const ii of [i, i + 1]) { const t = (ii / n) * 2 - 1, d = span * t * Math.abs(t), q = 1 / (1 + (d / hw) * (d / hw)); this._l(x + d, y0 + s * h * q, zf + 0.002, la, lb); }
    if (this.tips && !hol && h > this.tipMin) this.tips.add(x, y0 + s * h, z + dz * 0.5, color, this.tipS, 1.5 * a);
    this.meta[k] = o.meta; return k;
  }
  end() {
    const g = this.mesh.geometry, lg = this.lines.geometry, nv = this.k * this.VP, nl = this.k * this.LP;
    g.setDrawRange(0, this.k * this.IP); lg.setDrawRange(0, nl);
    for (const [at, cnt] of [[g.attributes.position, nv * 3], [g.attributes.color, nv * 4], [lg.attributes.position, nl * 3], [lg.attributes.color, nl * 4]]) { at.clearUpdateRanges(); if (cnt) at.addUpdateRange(0, cnt); at.needsUpdate = true; }
    if (this.tips) this.tips.end();
  }
  /** the meta of the peak a raycast hit landed on */
  metaOf(hit) { if (!hit || hit.object !== this.mesh || hit.faceIndex == null) return null; return this.meta[Math.floor(hit.faceIndex / (6 * this.n))] ?? null; }
}

/** a dark glass floor strip from x0 to x1 at height y, depth z0..z1, with a soft front edge */
export function floorStrip(g, x0, x1, y, z0, z1, o = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), new THREE.MeshBasicMaterial({ color: o.color ?? 0x101a36, transparent: true, opacity: o.opacity ?? 0.55, depthWrite: false, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, y - 0.01, (z0 + z1) / 2); m.renderOrder = -1; g.add(m);
  const e = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x0, y, z1), new THREE.Vector3(x1, y, z1)]), new THREE.LineBasicMaterial({ color: o.edge ?? C.soft, transparent: true, opacity: o.edgeO ?? 0.55 }));
  g.add(e); return m;
}
/** RGBA line segments whose points are rewritten every frame: begin(), seg(a, b, color, alpha) ..., end() */
export class Segs {
  constructor(g, max) {
    this.max = max; this.pos = new Float32Array(max * 6); this.col = new Float32Array(max * 8); const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); lg.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    lg.setDrawRange(0, 0); lg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    this.m = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })); this.m.frustumCulled = false; g.add(this.m); this.k = 0;
  }
  begin() { this.k = 0; }
  seg(x0, y0, z0, x1, y1, z1, color, al = 1) {
    if (this.k >= this.max) return; const k = this.k++, P = this.pos, Cc = this.col; _c.set(color);
    const o = k * 6; P[o] = x0; P[o + 1] = y0; P[o + 2] = z0; P[o + 3] = x1; P[o + 4] = y1; P[o + 5] = z1; Cc[k * 8] = Cc[k * 8 + 4] = _c.r; Cc[k * 8 + 1] = Cc[k * 8 + 5] = _c.g; Cc[k * 8 + 2] = Cc[k * 8 + 6] = _c.b; Cc[k * 8 + 3] = Cc[k * 8 + 7] = al;
  }
  end() { const lg = this.m.geometry; lg.setDrawRange(0, this.k * 2); for (const a of [lg.attributes.position, lg.attributes.color]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.k * 2 * a.itemSize); a.needsUpdate = true; } }
}
