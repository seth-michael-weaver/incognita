/* Chapter 26 in 3D (the exciton model, in numbers): the parts the six scenes share.
 * The physics is the 2D chapter's (js/ch/exciton.js), ported unchanged: Williams particle-hole densities with TALYS's Pauli
 * term, g = A/15; the Koning-Duijvestijn matrix element; lambda+ from the golden rule; the neutron emission rate W from
 * detailed balance with a schematic inverse cross section; the never-come-back chain from (1,0) to six particles; the
 * evaporation tail; the toy second-escape estimate. Illustrative: n + an iron-56-like target (compound A = 57).
 * Also here: flat charts that face the camera (axes, ticks, ribbon curves, fills), labels with a dark backing, and the
 * exciton staircase (stage platforms, a stream of nuclei stepping down it, neutrons leaking out). Colour meanings, as in
 * chapter 1: orange = the nucleus on its way down the chain (and the compound nucleus it ends as), blue = an escaping
 * neutron; the five stages n = 3 ... 11 keep one colour each on every chart (a light-to-deep blue-grey ramp). */
import { THREE, C, HEX, clamp, lerp, smooth, TAU, SMALL, REDUCED, label, dynLabel, glowSprite, Pool, tr } from '../engine.js?v=1c56e83d';

export const INK = HEX(C.ink), SOFT = HEX(C.soft), FAINT = HEX(C.faint), WARM = HEX(C.warm), BLUE = HEX(C.neutron);
export const log10 = (x) => Math.log(x) / Math.LN10;
export const put = (o, x, y, z = 0) => { o.position.set(x, y, z); return o; };
export const sup = (n) => String(n).replace(/[-0-9]/g, (ch) => '⁻⁰¹²³⁴⁵⁶⁷⁸⁹'['-0123456789'.indexOf(ch)]);
/** 3.5 × 10⁵ */
export const sci = (v, d = 1) => { if (!(v > 0)) return '0'; const e = Math.floor(log10(v)), m = v / Math.pow(10, e); if (e >= -1 && e <= 2) return v.toFixed(e >= 2 ? 0 : d); return `${m.toFixed(d)} × 10${sup(e)}`; };

// ---------------------------------------------------------------- the 2D chapter's physics (unchanged)
export const A = 57, G = A / 15, SN = 7.646, HBAR = 6.582e-22, HC2 = 38938, MU = 939.565 * 56 / 57, R = 1.25 * Math.cbrt(56), SIGCN = 1300, BN = 0.85;
const fact = (n) => { let f = 1; for (let i = 2; i <= n; i++) f *= i; return f; };
export const pauli = (p, h, on) => (on ? Math.max(p, h) ** 2 / G - (p * p + h * h + p + h) / (4 * G) : 0);
export function omega(p, h, E, on = true) { const n = p + h, a = pauli(p, h, on); if (n === 0) return 0; if (E <= a) return 0; return Math.pow(G, n) * Math.pow(E - a, n - 1) / (fact(p) * fact(h) * fact(n - 1)); }
export const M2 = (E, n, c1) => c1 / (A * A * A) * (7.48 + 4.62e5 / Math.pow(E / n + 10.7, 3));
export function lamPlus(p, h, E, c1, on = true) { const n = p + h, a0 = pauli(p, h, on), a1 = pauli(p + 1, h + 1, on); if (E <= a1) return 0; return TAU / HBAR * M2(E, n, c1) * G ** 3 * Math.pow(E - a1, n + 1) / (2 * (n + 1) * Math.pow(E - a0, n - 1)); }
export const sigInv = (e) => Math.PI * (R + 4.55 / Math.sqrt(Math.max(e, 1e-3))) ** 2 * (1 - Math.exp(-2 * Math.sqrt(Math.max(e, 0))));   // fm^2
const PRE = 2 * MU / (Math.PI * Math.PI * HC2 * HBAR);
/** neutron emission rate (s^-1 MeV^-1) from (p, h) at total energy E into channel energy e */
export function Wn(p, h, E, e, on = true) { const U = E - SN - e; if (U <= 0 || p < 1) return 0; const w0 = omega(p, h, E, on); if (!w0) return 0; return PRE * e * sigInv(e) * omega(p - 1, h, U, on) / w0; }
export const NE = 90;
/** the never-come-back chain from (1,0) at incident energy Ein: per stage n = 3, 5, ... (p <= 6): P, tau, lambda+, W, spectrum */
export function chain(Ein, c1 = 1, on = true) {
  const E = Ein + SN, emax = E - SN, de = emax / NE, st = []; let P = 1;
  for (let p = 2; p <= 6; p++) {
    const h = p - 1, n = p + h, lp = lamPlus(p, h, E, c1, on); let Wt = 0; const sp = new Float64Array(NE);
    for (let i = 0; i < NE; i++) { const e = (i + 0.5) * de, w = Wn(p, h, E, e, on); sp[i] = w; Wt += w * de; }
    const tau = 1 / (lp + Wt); st.push({ p, h, n, P, tau, lp, W: Wt, sp, emit: P * Wt * tau });
    P = P * lp * tau;
  }
  const emitted = st.reduce((s, q) => s + q.emit, 0);
  const ev = new Float64Array(NE); let evs = 0; for (let i = 0; i < NE; i++) { const e = (i + 0.5) * de, U = Math.max(emax - e - 1.5, 0); ev[i] = e * sigInv(e) * Math.exp(2 * Math.sqrt(7.5 * U)); evs += ev[i] * de; }
  const left = 1 - emitted; for (let i = 0; i < NE; i++) ev[i] *= SIGCN * left * BN / evs;
  return { E, emax, de, st, emitted, left, ev };
}
/** toy multiple pre-equilibrium: after a primary emission from (2,1) the residual keeps (1,1) at U; chance it emits again first */
export function secondChance(Ein, c1 = 1) {
  const C = chain(Ein, c1), s = C.st[0]; let num = 0, den = 0;
  for (let i = 0; i < NE; i++) { const e = (i + 0.5) * C.de, w = s.sp[i]; if (!w) continue; const U = C.E - SN - e; let W2 = 0; for (let k = 0; k < 40; k++) { const e2 = (k + 0.5) * Math.max(U - SN, 0) / 40; W2 += Wn(1, 1, U, e2) * Math.max(U - SN, 0) / 40; } const l2 = lamPlus(1, 1, U, c1); den += w; num += w * (W2 / (W2 + l2 + 1e-30)); }
  return den ? num / den : 0;
}
/** the chain for (Ein, c1), cached on S under a slot name (as the 2D chapter caches by the rounded values) */
export function chainOf(S, Ein, c1 = 1, slot = 'ch') { const k = `${Ein.toFixed(2)}|${c1.toFixed(3)}`, c = S[slot]; if (c && c.k === k) return c.C; const C = chain(Ein, c1); S[slot] = { k, C }; return C; }
/** the share of stage i's nuclei that send out a neutron instead of colliding again: W / (lambda+ + W) */
export const escShare = (q) => q.W / (q.lp + q.W);

// ---------------------------------------------------------------- colours of the five stages (p = 2 ... 6, n = 3 ... 11)
export const SCOL = [0xbdeeff, 0x7fd0ff, 0x4aa2ff, 0x5f86e6, 0x8b9cc8];
export const SHEX = SCOL.map(HEX);
export const tagOf = (p) => `${p}p${p - 1}h`;

// ---------------------------------------------------------------- a label with a dark rounded backing (readable over curves)
const FAM = '"IBM Plex Sans", "Segoe UI", system-ui, sans-serif';
export function tag({ color = SOFT, size = 0.8, weight = 600, anchor = 'left', serif = false, bg = true } = {}) {
  if (SMALL) size *= 1.35;
  const cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = 512; cv.height = 128;
  let tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false })); s.renderOrder = 9;
  s.center.set(anchor === 'left' ? 0 : anchor === 'right' ? 1 : 0.5, 0.5);
  const font = `${weight} 80px ${serif ? '"Source Serif 4", Georgia, serif' : FAM}`;
  let last = null;
  s.set = (text, col = color) => {
    text = tr(text); const key = text + '|' + col; if (key === last) return s; last = key;
    g.font = font; const tw = Math.ceil(g.measureText(text).width), bw = tw + (bg ? 48 : 16), w = bw + 8;
    if (w > cv.width || w < cv.width / 3) { cv.width = Math.max(256, Math.ceil(w / 256) * 256); tex.dispose(); tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; s.material.map = tex; s.material.needsUpdate = true; }
    g.clearRect(0, 0, cv.width, cv.height);
    const x0 = anchor === 'left' ? 4 : anchor === 'right' ? cv.width - 4 - bw : (cv.width - bw) / 2;
    if (bg) { g.fillStyle = 'rgba(7,11,23,0.84)'; g.beginPath(); if (g.roundRect) g.roundRect(x0, 14, bw, 100, 30); else g.rect(x0, 14, bw, 100); g.fill(); }
    g.font = font; g.fillStyle = col; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(text, x0 + (bg ? 24 : 8), 66);
    tex.needsUpdate = true; s.scale.set((size * cv.width) / 128, size, 1); return s;
  };
  s.width = () => s.scale.x;
  return s;
}

// ---------------------------------------------------------------- curves: flat ribbons, solid or dashed, updated in place
export class Ribbon {
  constructor(parent, max, w, color, { dash = null, opacity = 1, z = 0.03, order = 5 } = {}) {
    if (dash) max = max * 12;   // dashed curves are resampled finely, so every dash has its true length
    this.max = max; this.w = w; this.dash = dash; this.z = z;
    const geo = new THREE.BufferGeometry(); this.pos = new Float32Array(max * 6); this.idx = new Uint16Array(Math.max(1, max - 1) * 6);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setIndex(new THREE.BufferAttribute(this.idx, 1).setUsage(THREE.DynamicDrawUsage)); geo.setDrawRange(0, 0);
    this.mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false });
    this.mesh = new THREE.Mesh(geo, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = order; parent.add(this.mesh);
  }
  /** P: [[x, y] | null, ...] in the parent's plane; a null breaks the line */
  set(P) {
    if (this.dash) P = densify(P, Math.min(this.dash[0], this.dash[1]) / 2, this.max);
    const n = Math.min(P.length, this.max), pos = this.pos, idx = this.idx, w = this.w / 2, d = this.dash; let k = 0, s = 0;
    for (let i = 0; i < n; i++) {
      const p = P[i]; if (!p) { pos.fill(0, i * 6, i * 6 + 6); continue; }
      const a = P[i - 1] || p, b = (i + 1 < n && P[i + 1]) || p; let tx = b[0] - a[0], ty = b[1] - a[1]; const L = Math.hypot(tx, ty) || 1; tx /= L; ty /= L;
      pos[i * 6] = p[0] - ty * w; pos[i * 6 + 1] = p[1] + tx * w; pos[i * 6 + 2] = this.z; pos[i * 6 + 3] = p[0] + ty * w; pos[i * 6 + 4] = p[1] - tx * w; pos[i * 6 + 5] = this.z;
      if (i && P[i - 1]) {
        const q = P[i - 1], sl = Math.hypot(p[0] - q[0], p[1] - q[1]); const mid = s + sl / 2; s += sl;
        if (d && (mid % (d[0] + d[1])) > d[0]) continue;
        const j = 2 * i - 2; idx[k++] = j; idx[k++] = j + 1; idx[k++] = j + 2; idx[k++] = j + 1; idx[k++] = j + 3; idx[k++] = j + 2;
      }
    }
    const geo = this.mesh.geometry; geo.setDrawRange(0, k); geo.attributes.position.needsUpdate = true; geo.index.needsUpdate = true;
  }
}
/** a polyline with no segment longer than step (nulls kept as breaks) */
function densify(P, step, max) {
  const out = [];
  for (let i = 0; i < P.length; i++) {
    const p = P[i], q = P[i - 1];
    if (p && q) { const L = Math.hypot(p[0] - q[0], p[1] - q[1]), k = Math.min(40, Math.ceil(L / step)); for (let j = 1; j < k; j++) out.push([q[0] + ((p[0] - q[0]) * j) / k, q[1] + ((p[1] - q[1]) * j) / k]); }
    out.push(p); if (out.length >= max) break;
  }
  return out;
}
/** the area under a curve down to y = y0 (null points leave gaps) */
export class Fill {
  constructor(parent, max, color, opacity = 0.16, z = 0.01) {
    this.max = max; this.z = z; this.pos = new Float32Array(max * 6); this.idx = new Uint16Array(Math.max(1, max - 1) * 6);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setIndex(new THREE.BufferAttribute(this.idx, 1).setUsage(THREE.DynamicDrawUsage)); geo.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; parent.add(this.mesh);
  }
  set(P, y0 = 0) {
    const n = Math.min(P.length, this.max), pos = this.pos, idx = this.idx; let k = 0;
    for (let i = 0; i < n; i++) { const p = P[i]; if (!p) continue; pos.set([p[0], p[1], this.z, p[0], y0, this.z], i * 6); if (i && P[i - 1]) { const j = 2 * i - 2; idx[k++] = j; idx[k++] = j + 1; idx[k++] = j + 2; idx[k++] = j + 1; idx[k++] = j + 3; idx[k++] = j + 2; } }
    const geo = this.mesh.geometry; geo.setDrawRange(0, k); geo.attributes.position.needsUpdate = true; geo.index.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- a flat chart, square to the camera (+z), plot area (0,0)-(w,h)
/** o: { x, y, z, w, h, xr, yr, xlog, ylog, yt: [[v, text]], xt: [[v, text]] (or none: set later with xTicks), title, xlab,
 *       titleCol, ls (tick label size), pad: [left, right, bottom, top] (backing) } */
export class Chart {
  constructor(g, o) {
    this.o = o; this.w = o.w; this.h = o.h; this.xr = o.xr.slice(); this.yr = o.yr.slice(); const LS = (this.ls = o.ls || 0.8);
    const grp = (this.grp = new THREE.Group()); grp.position.set(o.x, o.y, o.z || 0); g.add(grp);
    const [pl, pr, pb, pt] = o.pad || [2.6, 0.8, 2.4, 1.8];
    const back = new THREE.Mesh(new THREE.PlaneGeometry(o.w + pl + pr, o.h + pb + pt), new THREE.MeshBasicMaterial({ color: 0x0a1226, transparent: true, opacity: 0.8, depthWrite: false }));
    back.position.set((o.w + pr - pl) / 2, (o.h + pt - pb) / 2, -0.06); back.renderOrder = 2; grp.add(back);
    const bw = o.w + pl + pr, bh = o.h + pb + pt, bx = -pl, by = -pb;
    const fr = new THREE.BufferGeometry().setFromPoints([[bx, by], [bx + bw, by], [bx + bw, by + bh], [bx, by + bh], [bx, by]].map(([x, y]) => new THREE.Vector3(x, y, -0.05)));
    grp.add(new THREE.Line(fr, new THREE.LineBasicMaterial({ color: C.line })));
    // axes
    const ax = [0, 0, 0.01, o.w, 0, 0.01, 0, 0, 0.01, 0, o.h, 0.01];
    const ag = new THREE.BufferGeometry(); ag.setAttribute('position', new THREE.Float32BufferAttribute(ax, 3));
    grp.add(new THREE.LineSegments(ag, new THREE.LineBasicMaterial({ color: C.soft, transparent: true, opacity: 0.85 })));
    // y ticks, labels and grid (fixed)
    const gp = [];
    (o.yt || []).forEach(([v, t]) => { const y = this.Y(v); gp.push(-0.25, y, 0.01, 0, y, 0.01); if (y > 0.01) gp.push(0, y, 0, o.w, y, 0); grp.add(put(label(t, { size: LS, anchor: 'right', color: SOFT }), -0.4, y, 0.02)); });
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gp.length ? gp : [0, 0, 0, 0, 0, 0], 3));
    grp.add(new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: 0x3a4560, transparent: true, opacity: 0.55, depthWrite: false })));
    // x ticks: a pool, so a changing range can move them
    this.xtl = []; this.xtg = new THREE.BufferGeometry(); this.xtp = new Float32Array(16 * 6);
    this.xtg.setAttribute('position', new THREE.BufferAttribute(this.xtp, 3).setUsage(THREE.DynamicDrawUsage)); this.xtg.setDrawRange(0, 0);
    const xs = new THREE.LineSegments(this.xtg, new THREE.LineBasicMaterial({ color: C.soft, transparent: true, opacity: 0.85 })); xs.frustumCulled = false; grp.add(xs);
    if (o.xt) this.xTicks(o.xt);
    if (o.title) grp.add(put(label(o.title, { size: o.ts || 0.9, anchor: 'left', color: o.titleCol || INK, weight: 600 }), -0.3, o.h + 0.95, 0.02));
    if (o.xlab) grp.add(put(label(o.xlab, { size: LS, anchor: 'right', color: FAINT }), o.w, -1.75, 0.02));
    // an invisible plate over the plot area, for hover and click
    this.pick = new THREE.Mesh(new THREE.PlaneGeometry(o.w, o.h), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    put(this.pick, o.w / 2, o.h / 2, 0.08); this.pick.userData.chart = this; grp.add(this.pick);
  }
  tx(v) { return this.o.xlog ? log10(v) : v; }
  ty(v) { return this.o.ylog ? log10(Math.max(v, 1e-300)) : v; }
  X(v) { return ((this.tx(v) - this.tx(this.xr[0])) / (this.tx(this.xr[1]) - this.tx(this.xr[0]))) * this.w; }
  Y(v) { return ((this.ty(v) - this.ty(this.yr[0])) / (this.ty(this.yr[1]) - this.ty(this.yr[0]))) * this.h; }
  /** x value under a local x (inverse of X) */
  xAt(lx) { const u = lx / this.w, a = this.tx(this.xr[0]), b = this.tx(this.xr[1]), t = a + u * (b - a); return this.o.xlog ? Math.pow(10, t) : t; }
  xTicks(list) {
    const key = list.map((q) => q.join(':')).join('|') + '|' + this.xr.join(':'); if (key === this.xtKey) return; this.xtKey = key;
    while (this.xtl.length < list.length) { const l = dynLabel({ size: this.ls, anchor: 'center', color: SOFT }); this.grp.add(l); this.xtl.push(l); }
    this.xtl.forEach((l, i) => { const q = list[i]; l.visible = !!q; if (!q) return; const x = this.X(q[0]); l.set(q[1]).position.set(x, -0.75, 0.02); if (i < 16) this.xtp.set([x, 0, 0.01, x, -0.25, 0.01], i * 6); });
    this.xtg.setDrawRange(0, Math.min(16, list.length) * 2); this.xtg.attributes.position.needsUpdate = true;
  }
  /** a hit on this chart's plate -> local point, or null */
  local(hit) { if (!hit || hit.object !== this.pick) return null; return this.grp.worldToLocal(hit.point.clone()); }
}

/** a dot with a halo, for "you are here" marks on a chart */
export function marker(parent, color, r = 0.2) {
  const grp = new THREE.Group();
  const d = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.25) })); d.renderOrder = 7;
  const h = glowSprite(color, r * 7, 0.5); h.renderOrder = 7; grp.add(d, h); parent.add(grp); grp.dot = d; grp.halo = h; return grp;
}

// ---------------------------------------------------------------- a ring texture (an open circle: a hole) for sprites
let RING = null;
export function ringTex() {
  if (RING) return RING; const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
  g.strokeStyle = '#fff'; g.lineWidth = 14; g.beginPath(); g.arc(64, 64, 46, 0, TAU); g.stroke();
  RING = new THREE.CanvasTexture(cv); RING.userData.shared = true; return RING;
}

// ---------------------------------------------------------------- the exciton staircase
/** Stage platforms stepping down to the right, and an orange basin at the bottom (the compound nucleus). A stream of
 *  nuclei (small orange balls) comes in at the top and steps down; at each stage a share esc[i] = W/(lambda+ + W) of
 *  them send out a neutron instead: the ball turns blue and flies off towards you. Each ball carries a number from an
 *  evenly spread sequence (not a random draw), so the shares you see match the computed ones closely.
 *  o: { x0, y0, dx, dy, z, pw, pd, cx, cy (basin), rate (balls per second), hop (seconds per stage), ball, labels, ls } */
export class Stairs {
  constructor(g, o) {
    this.o = o; this.g = g; const n = 5, pw = o.pw || 2.6, pd = o.pd || 2.2;
    this.P = []; for (let i = 0; i < n; i++) this.P.push(new THREE.Vector3(o.x0 + i * o.dx, o.y0 - i * o.dy, o.z || 0));
    this.B = new THREE.Vector3(o.cx, o.cy, o.z || 0);
    const box = new THREE.InstancedMesh(new THREE.BoxGeometry(pw, 0.32, pd), new THREE.MeshStandardMaterial({ color: 0x22304c, emissive: C.cool, emissiveIntensity: 0.16, roughness: 0.3, metalness: 0.25, transparent: true, opacity: 0.9 }), n);
    const edge = new THREE.InstancedMesh(new THREE.BoxGeometry(pw, 0.06, 0.06), new THREE.MeshBasicMaterial({ color: 0xffffff }), n);
    const m = new THREE.Matrix4(), cc = new THREE.Color();
    this.P.forEach((p, i) => { box.setMatrixAt(i, m.makeTranslation(p.x, p.y - 0.16, p.z)); edge.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z + pd / 2)); edge.setColorAt(i, cc.set(SCOL[i]).multiplyScalar(0.9)); });
    box.userData.stage = true; this.box = box; g.add(box, edge);
    // the basin: a shallow glowing dish
    const bas = new THREE.Mesh(new THREE.CylinderGeometry(o.br || 1.9, (o.br || 1.9) * 0.8, 0.6, 40, 1, true), new THREE.MeshStandardMaterial({ color: 0x3a2412, emissive: C.warm, emissiveIntensity: 0.35, roughness: 0.4, side: THREE.DoubleSide, transparent: true, opacity: 0.85 }));
    bas.position.copy(this.B).y -= 0.3; bas.userData.basin = true; g.add(bas); this.basin = bas;
    const floor = new THREE.Mesh(new THREE.CircleGeometry((o.br || 1.9) * 0.8, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(C.warm).multiplyScalar(0.35) })); floor.rotation.x = -Math.PI / 2; floor.position.copy(this.B).y -= 0.58; g.add(floor);
    this.bglow = glowSprite(C.warm, (o.br || 1.9) * 2.6, 0.25); this.bglow.position.copy(this.B); g.add(this.bglow);
    if (o.labels !== false) {
      const LS = o.ls || 0.8;
      this.P.forEach((p, i) => {
        g.add(put(label(`n = ${2 * i + 3}`, { size: LS, anchor: 'center', color: SHEX[i], weight: 600 }), p.x, p.y - 0.85, p.z + pd / 2 + 0.2));
        if (o.pp !== false) g.add(put(label(tagOf(i + 2), { size: LS * 0.9, anchor: 'center', color: FAINT }), p.x, p.y - 1.65, p.z + pd / 2 + 0.2));
      });
      g.add(put(label(o.basinText || 'compound nucleus', { size: LS, anchor: 'center', color: WARM, weight: 600 }), this.B.x, o.blY ?? this.B.y + 1.5, this.B.z + (o.blY != null ? 1.4 : 0)));
    }
    this.pool = new Pool(g, 220, o.ball || 0.2); this.list = []; this.k = 0; this.acc = 0; this.esc = [0, 0, 0, 0, 0]; this.pulse = 0;
    this.v = new THREE.Vector3(); this.cO = new THREE.Color(C.warm); this.cB = new THREE.Color(C.neutron);
    this.out = []; this.tally = { n: 0, e: 0 };
  }
  setEsc(arr) { for (let i = 0; i < 5; i++) this.esc[i] = clamp(arr[i] || 0, 0, 1); }
  // where a ball is, given its age a (seconds): it drops onto platform 0, crosses it, hops to the next ... into the basin
  at(a, out) {
    const H = this.o.hop || 0.7, P = this.P, B = this.B, pw = this.o.pw || 2.6, f = Math.max(0, a) / H, st = Math.floor(f), u = f - st;
    if (st >= 5) { const s = clamp(f - 5, 0, 1); return out.set(B.x, B.y - 0.1 - 0.5 * s, B.z); }   // in the basin: it settles and sinks in
    const p = P[st], xa = p.x - pw * 0.4, xb = p.x + pw * 0.38;
    if (u < 0.6) {
      if (st === 0 && u < 0.3) { const w = u / 0.3; return out.set(xa, p.y + (this.o.drop ?? 3.2) * (1 - w * w), p.z); }   // dropping in from above
      const w = st === 0 ? (u - 0.3) / 0.3 : u / 0.6; return out.set(lerp(st === 0 ? xa : p.x - pw * 0.25, xb, w), p.y, p.z);
    }
    const w = (u - 0.6) / 0.4, x1 = st < 4 ? P[st + 1].x - pw * 0.25 : B.x, y1 = st < 4 ? P[st + 1].y : B.y - 0.1;
    return out.set(lerp(xb, x1, w), lerp(p.y, y1, w) + 0.9 * Math.sin(Math.PI * w), p.z);
  }
  /** dt = 0 (reduced motion): a still picture of balls spread down the stairs */
  update(S, dt) {
    const H = this.o.hop || 0.7, rate = this.o.rate || 9, pool = this.pool, v = this.v;
    pool.begin();
    if (dt <= 0) {
      // the still picture: 44 nuclei spread evenly in time along the stairs; those that escaped are drawn on their way out
      for (let j = 0; j < 44; j++) {
        const a = (j / 44) * 6 * H, u0 = (0.5 + (j + 7) * 0.6180339887) % 1; let u = u0, gone = -1;
        for (let i = 0; i < 5 && (i + 0.6) * H <= a; i++) { const e = this.esc[i]; if (u < e) { gone = i; break; } u = (u - e) / Math.max(1e-9, 1 - e); }
        if (gone < 0) { this.at(a, v); if (a < 6 * H) pool.add(v.x, v.y + (this.o.ball || 0.17), v.z, C.warm, 1, 1.5); }
        else { const ae = a - (gone + 0.6) * H; this.at((gone + 0.6) * H, v); const s = Math.min(ae, 0.9); pool.add(v.x + 1.2 * s, v.y + 0.2 + 0.6 * s, v.z + 4 * s, C.neutron, 1.45, 1.7); }
      }
      pool.end(); this.bglow.material.opacity = 0.28; return;
    }
    this.acc += dt * rate;
    while (this.acc >= 1) { this.acc -= 1; this.list.push({ t0: S.time - this.acc / rate, u: (0.5 + this.k++ * 0.6180339887) % 1, st: 0, gone: -1, ge: 0 }); if (this.list.length > 160) this.list.shift(); }
    this.pulse = Math.max(0, this.pulse - dt * 1.5);
    for (let k = this.list.length - 1; k >= 0; k--) {
      const b = this.list[k], a = S.time - b.t0;
      if (b.gone < 0) {
        // decide at the end of each platform: send out a neutron with the stage's share, or step on down
        while (b.st < 5 && a >= (b.st + 0.6) * H) {
          const e = this.esc[b.st];
          if (b.u < e) { b.gone = b.st; b.ge = S.time; b.vx = 0.9 + 0.6 * ((b.u * 7.3) % 1); b.vy = 0.6 + 0.8 * ((b.u * 13.1) % 1); this.tally.n++; this.tally.e++; this.out.push(b.st); if (this.out.length > 400) this.out.shift(); break; }
          b.u = (b.u - e) / Math.max(1e-9, 1 - e); b.st++;
        }
        if (b.gone < 0 && b.st >= 5 && a >= 6 * H) { this.tally.n++; this.pulse = 1; this.list.splice(k, 1); continue; }
        if (b.gone < 0) { this.at(a, v); pool.add(v.x, v.y + (this.o.ball || 0.17), v.z, C.warm, 1, 1.5); continue; }
      }
      // escaped: a neutron flying off towards you, fading
      const ae = S.time - b.ge; if (ae > 1.6) { this.list.splice(k, 1); continue; }
      this.at((b.gone + 0.6) * H, v); const f = 1 - smooth(1.0, 1.6, ae);
      pool.add(v.x + b.vx * ae * 1.6, v.y + 0.2 + b.vy * ae * 1.4, v.z + 5 * ae, C.neutron, 1.45 * Math.max(f, 0.2), 1.7 * f + 0.2);
    }
    pool.end();
    this.bglow.material.opacity = 0.22 + 0.12 * this.pulse;
  }
  clear() { this.list.length = 0; this.acc = 0; }
}
