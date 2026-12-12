/* Chapter 27 in 3D (from resonances to averages): helpers the five scenes share.
 * The physics is the 2D chapter's own: js/ch/averages.js (loaded by 3d.html before this module) exports
 * WT.mods.averages.calc = { makeLadder, rm, slbw, psichi, hfCap, areaCap, wofz } (Reich-Moore, SLBW with the psi/chi
 * Doppler functions, Hauser-Feshbach with and without the width-fluctuation correction, GOE ladders). The scenes call
 * those very functions; the few small helpers below (s-wave widths, the energy grid, the wide-area integral, the
 * time-of-flight resolution) are copied line for line from that file, with its constants. */
import { THREE, C, HEX, SMALL, label, dynLabel } from '../engine.js?v=1c56e83d';

export const calc = () => window.WT.mods.averages.calc;
export const AW = 238, D0 = 20.9, GG = 0.023, S0 = 1.1e-4, RSC = 0.94, KB = 8.617e-5;
export const log10 = (x) => Math.log(x) / Math.LN10;
export const gnAt = (q, E) => q.gn0 * Math.sqrt(E);                       // s-wave: Gamma_n = Gamma_n^0 sqrt(E)
export const resW = (E, s) => s * 2.5e-4 * Math.pow(E, 1.5);              // eV, illustrative time-of-flight resolution
export const POT = 4 * Math.PI * RSC * RSC;                                 // potential scattering 4 pi R'^2, barns
export const sup = (n) => String(n).replace(/[-0-9]/g, (ch) => '⁻⁰¹²³⁴⁵⁶⁷⁸⁹'['-0123456789'.indexOf(ch)]);
export const fmtB = (v) => (v >= 1000 ? `${(v / 1000).toFixed(v >= 1e4 ? 0 : 1)}k b` : v >= 10 ? `${v.toFixed(0)} b` : `${v.toFixed(2)} b`);
export const fmtE = (e) => (e >= 1000 ? `${(e / 1000).toFixed(e >= 1e4 ? 0 : 1)} keV` : `${e.toFixed(e < 10 ? 2 : e < 100 ? 1 : 0)} eV`);
export const INK = HEX(C.ink), SOFT = HEX(C.soft), FAINT = HEX(C.faint), WARM = HEX(C.warm), PHOT = HEX(C.photon), NEUT = HEX(C.neutron);
// HF averages: the corrected value in a lavender-blue of its own, the uncorrected product of averages in plain grey
export const HFW = 0x8fa8ff, HFN = 0xb3bccc;

/** sampled grid around each level (log spaced) for drawing the ladder (as in the 2D chapter) */
export function grid(lad, lo, hi, n, widthOf) {
  const xs = []; for (let i = 0; i <= n; i++) xs.push(lo * Math.pow(hi / lo, i / n));
  for (const q of lad) { if (q.e <= lo || q.e >= hi) continue; const G = widthOf(q); for (const f of [-6, -3, -1.5, -0.8, -0.4, 0, 0.4, 0.8, 1.5, 3, 6]) { const e = q.e + f * G; if (e > lo && e < hi) xs.push(e); } }
  return xs.sort((a, b) => a - b);
}
/** capture areas of one level, cold and broadened, over +-400 widths (or to 0.9 E): a sinh grid, dense at the peak (2D chapter) */
export function wideAreas(q, Delta) {
  const slbw = calc().slbw, Gt = gnAt(q, q.e) + q.gg, w = Math.max(1e-4, Math.min(Gt, Delta > 0 ? Delta : Gt) / 2), reach = Math.min(400 * Math.max(Gt, Delta), 0.9 * q.e), umax = Math.asinh(reach / w), n = 1200, du = 2 * umax / n;
  let a0 = 0, a1 = 0;
  for (let i = 0; i <= n; i++) { const u = -umax + i * du, e = q.e + w * Math.sinh(u), jac = w * Math.cosh(u) * du * (i === 0 || i === n ? 0.5 : 1); const c0 = slbw([q], e, 0).cap; a0 += c0 * jac; a1 += (Delta > 0 ? slbw([q], e, Delta).cap : c0) * jac; }
  return { a0, a1 };
}
/** the resonance the Doppler step magnifies: the strongest capture peak of the lowest six (2D chapter) */
export const dopplerLevel = (lad) => { const A = calc().areaCap; return lad.slice(0, 6).reduce((b, x) => (A(x) > A(b) ? x : b), lad[0]); };

// ---------------------------------------------------------------- small scene helpers
export const put = (o, x, y, z = 0) => { o.position.set(x, y, z); return o; };
export const lab = (g, text, x, y, z, o) => { const l = put(label(text, o), x, y, z); g.add(l); return l; };
export const dlab = (g, x, y, z, o) => { const l = put(dynLabel(o), x, y, z); g.add(l); return l; };
export const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Color();
/** many line segments in one draw call: [[x0,y0,z0],[x1,y1,z1]] pairs */
export function segs(pairs, color = C.soft, opacity = 1) {
  const p = []; pairs.forEach(([a, b]) => p.push(new THREE.Vector3(...a), new THREE.Vector3(...b)));
  return new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(p), new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity }));
}

/** a curve drawn as a flat band of constant width in the xy plane at depth z (one draw call), optionally dashed.
 *  set(xs, ys, n) takes two plain arrays of world coordinates; nothing is allocated per call. */
export class Ribbon {
  constructor(group, cap, width, color, { opacity = 1, z = 0, dash = 0, gap = 0, bright = 1 } = {}) {
    this.cap = cap; this.w = width; this.z = z; this.dash = dash; this.gap = gap;
    this.geo = new THREE.BufferGeometry(); this.pos = new Float32Array(cap * 18);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); this.geo.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(bright), transparent: opacity < 1, opacity, side: THREE.DoubleSide, depthWrite: opacity >= 1 }));
    this.mesh.frustumCulled = false; group.add(this.mesh);
  }
  _quad(k, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1, nx = (-dy / L) * this.w / 2, ny = (dx / L) * this.w / 2, z = this.z, p = this.pos, o = k * 18;
    // extend each piece by half a width along its direction so neighbouring pieces close their joints
    const ex = (dx / L) * this.w * 0.5, ey = (dy / L) * this.w * 0.5; ax -= ex; ay -= ey; bx += ex; by += ey;
    p[o] = ax + nx; p[o + 1] = ay + ny; p[o + 2] = z; p[o + 3] = ax - nx; p[o + 4] = ay - ny; p[o + 5] = z; p[o + 6] = bx + nx; p[o + 7] = by + ny; p[o + 8] = z;
    p[o + 9] = ax - nx; p[o + 10] = ay - ny; p[o + 11] = z; p[o + 12] = bx - nx; p[o + 13] = by - ny; p[o + 14] = z; p[o + 15] = bx + nx; p[o + 16] = by + ny; p[o + 17] = z;
  }
  set(xs, ys, n = xs.length) {
    let k = 0, on = true, rem = this.dash;
    for (let i = 0; i < n - 1 && k < this.cap; i++) {
      const ax = xs[i], ay = ys[i], bx = xs[i + 1], by = ys[i + 1];
      if (!this.dash) { if (ax !== bx || ay !== by) this._quad(k++, ax, ay, bx, by); continue; }
      // dashed: walk the piece, toggling between dash and gap; each step ends a stretch or the piece, so it always advances
      const L = Math.hypot(bx - ax, by - ay); let t = 0;
      while (L - t > 1e-9 && k < this.cap) {
        const step = Math.min(rem, L - t);
        if (on) this._quad(k++, ax + (bx - ax) * (t / L), ay + (by - ay) * (t / L), ax + (bx - ax) * ((t + step) / L), ay + (by - ay) * ((t + step) / L));
        t += step; rem -= step; if (rem <= 1e-9) { on = !on; rem = on ? this.dash : this.gap; }
      }
    }
    this.geo.setDrawRange(0, k * 6); this.geo.attributes.position.needsUpdate = true; return this;
  }
}
/** the area under a curve down to a base line, as a translucent sheet (one draw call) */
export class Fill {
  constructor(group, cap, color, opacity = 0.15, z = -0.02) {
    this.cap = cap; this.z = z; this.geo = new THREE.BufferGeometry(); this.pos = new Float32Array(cap * 18);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); this.geo.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false }));
    this.mesh.frustumCulled = false; group.add(this.mesh);
  }
  set(xs, ys, n, base) {
    const p = this.pos, z = this.z; let k = 0;
    for (let i = 0; i < n - 1 && k < this.cap; i++, k++) {
      const o = k * 18, ax = xs[i], ay = ys[i], bx = xs[i + 1], by = ys[i + 1];
      p[o] = ax; p[o + 1] = base; p[o + 2] = z; p[o + 3] = bx; p[o + 4] = base; p[o + 5] = z; p[o + 6] = bx; p[o + 7] = by; p[o + 8] = z;
      p[o + 9] = ax; p[o + 10] = base; p[o + 11] = z; p[o + 12] = bx; p[o + 13] = by; p[o + 14] = z; p[o + 15] = ax; p[o + 16] = ay; p[o + 17] = z;
    }
    this.geo.setDrawRange(0, k * 6); this.geo.attributes.position.needsUpdate = true; return this;
  }
}

/** a chart's backdrop: a dark glass panel, grid lines and tick labels, read straight on.
 *  yt / xt: [[world, text], ...]; titles optional. Returns the labels it made (for later changes). */
export function chartFrame(g, { x0, x1, y0, y1, z = -0.15, yt = [], xt = [], ytitle = '', xtitle = '', pad = 0.8, size = 0.7 }) {
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0 + 2 * pad, y1 - y0 + 2 * pad), new THREE.MeshBasicMaterial({ color: 0x0b1328, transparent: true, opacity: 0.62, depthWrite: false }));
  panel.position.set((x0 + x1) / 2, (y0 + y1) / 2, z - 0.4); panel.renderOrder = -2; g.add(panel);
  const gl = [], ax = [[[x0, y0, z], [x1, y0, z]], [[x0, y0, z], [x0, y1, z]]];
  yt.forEach(([y]) => gl.push([[x0, y, z - 0.05], [x1, y, z - 0.05]]));
  xt.forEach(([x]) => { gl.push([[x, y0, z - 0.05], [x, y1, z - 0.05]]); ax.push([[x, y0 - 0.22, z], [x, y0, z]]); });
  g.add(segs(gl, 0x26304a, 1), segs(ax, C.soft, 0.75));
  const out = { y: [], x: [] };
  yt.forEach(([y, t]) => out.y.push(lab(g, t, x0 - 0.3, y, z, { size, anchor: 'right', color: SOFT })));
  xt.forEach(([x, t]) => out.x.push(lab(g, t, x, y0 - 0.75, z, { size, anchor: 'center', color: SOFT })));
  if (ytitle) out.yt = lab(g, ytitle, x0 - 0.3, y1 + 0.95, z, { size: size * 1.08, anchor: 'left', color: SOFT });
  if (xtitle) out.xt = lab(g, xtitle, x1, y0 - 1.75, z, { size: size * 1.08, anchor: 'right', color: SOFT });
  return out;
}

/** small particles flying along straight or arched paths, in one draw call and without allocation */
export class Flight {
  constructor(group, n = 120, r = 0.12) {
    this.n = n; this.next = 0; this.P = Array.from({ length: n }, () => ({ on: false, a: [0, 0, 0], b: [0, 0, 0], h: 0, t0: 0, dur: 1, col: new THREE.Color() }));
    this.m = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), n);
    this.m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.m.setColorAt(0, new THREE.Color()); this.m.count = 0; this.m.frustumCulled = false; group.add(this.m);
  }
  spawn(a, b, h, t0, dur, col, bright = 1.6) { const p = this.P[this.next]; this.next = (this.next + 1) % this.n; p.on = true; p.a[0] = a[0]; p.a[1] = a[1]; p.a[2] = a[2]; p.b[0] = b[0]; p.b[1] = b[1]; p.b[2] = b[2]; p.h = h; p.t0 = t0; p.dur = dur; p.col.set(col).multiplyScalar(bright); }
  clear() { this.P.forEach((p) => (p.on = false)); this.m.count = 0; }
  update(time) {
    let k = 0;
    for (const p of this.P) {
      if (!p.on) continue; const u = (time - p.t0) / p.dur; if (u >= 1 || u < -5) { p.on = false; continue; } if (u < 0) continue;
      const e = u * u * (3 - 2 * u), s = u > 0.85 ? 1 - (u - 0.85) / 0.15 : 1;
      _v.set(p.a[0] + (p.b[0] - p.a[0]) * e, p.a[1] + (p.b[1] - p.a[1]) * e + p.h * 4 * u * (1 - u), p.a[2] + (p.b[2] - p.a[2]) * e);
      this.m.setMatrixAt(k, _m.compose(_v, _q.identity(), _s.setScalar(Math.max(0.05, s)))); this.m.setColorAt(k, p.col); k++;
    }
    this.m.count = k; this.m.instanceMatrix.needsUpdate = true; if (this.m.instanceColor) this.m.instanceColor.needsUpdate = true;
  }
}
/** a dark rounded backing behind a fixed label, so it stays readable over curves and dots */
let PILL = null;
function pillTex() {
  if (PILL) return PILL; const cv = document.createElement('canvas'); cv.width = 256; cv.height = 96; const x = cv.getContext('2d'), r = 40;
  x.fillStyle = '#fff'; x.beginPath(); x.moveTo(r, 8); x.lineTo(256 - r, 8); x.arc(256 - r, 48, r, -Math.PI / 2, Math.PI / 2); x.lineTo(r, 88); x.arc(r, 48, r, Math.PI / 2, -Math.PI / 2); x.fill();
  PILL = new THREE.CanvasTexture(cv); PILL.userData.shared = true; return PILL;
}
export function backed(g, l, opacity = 0.78) {
  const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: pillTex(), color: 0x0a1122, transparent: true, opacity, depthWrite: false, fog: false }));
  p.center.copy(l.center); p.position.copy(l.position); p.scale.set(l.scale.x * 0.98, l.scale.y * 0.92, 1); p.renderOrder = 4; g.add(p); return l;
}
export { SMALL };
