/* Chapter 22 in 3D (Hauser-Feshbach, channel by channel): helpers the five scenes share.
 * The physics is the 2D chapter's own: js/ch/hauser.js (loaded by 3d.html before this module) exports its functions as
 * WT.mods.hauser.calc = { hf, wfc, Tlj, limitW, blocks } (Moldauer's nu and 32-point Gauss-Laguerre, HRTW with 60
 * iterations, the illustrative iron-like target). The scenes call those very functions, so every number matches the 2D
 * page; the few constants below are copied from that file for the labels (levels, continuum start, kR). */
import { THREE, C, HEX, SMALL, label, dynLabel } from '../engine.js?v=ad7d4343';

export const calc = () => window.WT.mods.hauser.calc;
export const A = 56, MU = A / (A + 1), RF = 1.35 * Math.cbrt(A);
export const LEV = [{ e: 0, I: 0 }, { e: 0.847, I: 2 }, { e: 2.085, I: 4 }, { e: 2.658, I: 2 }, { e: 2.942, I: 0 }, { e: 3.123, I: 4 }, { e: 3.37, I: 2 }, { e: 3.445, I: 3 }];
export const EC = 3.6;
export const log10 = (x) => Math.log(x) / Math.LN10;
export const fmtMb = (v) => (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v >= 1 ? v.toFixed(2) : v.toFixed(3));
export const eTxt = (E) => (E < 0.1 ? `${(E * 1000).toFixed(0)} keV` : `${E.toFixed(2)} MeV`);
export const sup = (n) => String(n).replace(/[-0-9]/g, (ch) => '⁻⁰¹²³⁴⁵⁶⁷⁸⁹'['-0123456789'.indexOf(ch)]);
export const jName = (J2) => `${J2}/2`;
export const pct = (s) => (s >= 0.1 ? (100 * s).toFixed(0) : s >= 0.001 ? (100 * s).toFixed(1) : (100 * s).toFixed(3));

// colours of the four kinds of exit (the 2D chapter's four groups): elastic is the neutron coming back out (neutron blue),
// capture leaves as light (photon yellow); the two inelastic groups get a teal and a lavender of their own
export const COL = [C.neutron, 0x2fd4c4, 0xa98bff, C.photon];
export const COLH = COL.map(HEX);
export const INK = HEX(C.ink), SOFT = HEX(C.soft), FAINT = HEX(C.faint), WARM = HEX(C.warm);
export const EXIT = ['compound elastic', 'first 2⁺ level', 'higher levels', 'capture'];

export const put = (o, x, y, z = 0) => { o.position.set(x, y, z); return o; };
export const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _c = new THREE.Color();
export const UP = new THREE.Vector3(0, 1, 0);

/** fixed text, placed */
export const lab = (g, text, x, y, z, o) => { const l = put(label(text, o), x, y, z); g.add(l); return l; };
/** changing text, placed */
export const dlab = (g, x, y, z, o) => { const l = put(dynLabel(o), x, y, z); g.add(l); return l; };

/** many line segments in one draw call: [[x0,y0,z0],[x1,y1,z1]] pairs */
export function segs(pairs, color = C.soft, opacity = 1) {
  const p = []; pairs.forEach(([a, b]) => p.push(new THREE.Vector3(...a), new THREE.Vector3(...b)));
  return new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(p), new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity }));
}

/** a glowing tube through points; dash > 0 keeps every other run of `dash` segments (a dashed curve that still has body) */
export function tubeGeo(pts, r, dash = 0, n = 220) {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), rad = 8, g = new THREE.TubeGeometry(curve, n, r, rad, false);
  if (dash) { const idx = g.index.array, per = rad * 6, keep = []; for (let j = 0; j < n; j++) if (Math.floor(j / dash) % 2 === 0) for (let q = 0; q < per; q++) keep.push(idx[j * per + q]); g.setIndex(keep); }
  return g;
}

/** the 12 edges of a box written into a LineSegments position array at slot k (24 vertices) */
export function boxEdges(arr, k, x0, x1, y0, y1, z0, z1) {
  const P = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  const E = [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7]; let o = k * 72;
  for (const e of E) { arr[o++] = P[e][0]; arr[o++] = P[e][1]; arr[o++] = P[e][2]; }
}

/** particles flying along quadratic arcs (a -> control -> b), in one draw call and without allocation:
 *  spawn(...) as they start; each frame begin(time), optional add(...) for still ones, end() */
export class Flow {
  constructor(group, n = 300, r = 0.14) {
    this.n = n; this.k = 0; this.next = 0;
    this.P = Array.from({ length: n }, () => ({ on: false, a: [0, 0, 0], b: [0, 0, 0], c: [0, 0, 0], t0: 0, dur: 1, col: 0xffffff, size: 1, fadeIn: false }));
    this.m = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), n);
    this.m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.m.setColorAt(0, new THREE.Color()); this.m.count = 0; this.m.frustumCulled = false; group.add(this.m);
  }
  spawn(ax, ay, az, bx, by, bz, cx, cy, cz, t0, dur, col, size = 1, fadeIn = false) {
    const p = this.P[this.next]; this.next = (this.next + 1) % this.n;
    p.on = true; p.a[0] = ax; p.a[1] = ay; p.a[2] = az; p.b[0] = bx; p.b[1] = by; p.b[2] = bz; p.c[0] = cx; p.c[1] = cy; p.c[2] = cz;
    p.t0 = t0; p.dur = dur; p.col = col; p.size = size; p.fadeIn = fadeIn;
  }
  clear() { this.P.forEach((p) => (p.on = false)); this.m.count = 0; }
  begin(time) {
    this.k = 0;
    for (const p of this.P) {
      if (!p.on) continue; const u = (time - p.t0) / p.dur; if (u >= 1) { p.on = false; continue; } if (u < 0) continue;
      const e = u * u * (3 - 2 * u), f = 1 - e, w0 = f * f, w1 = 2 * f * e, w2 = e * e;
      const fade = (u > 0.85 ? 1 - (u - 0.85) / 0.15 : 1) * (p.fadeIn && u < 0.12 ? u / 0.12 : 1);
      this.add(w0 * p.a[0] + w1 * p.c[0] + w2 * p.b[0], w0 * p.a[1] + w1 * p.c[1] + w2 * p.b[1], w0 * p.a[2] + w1 * p.c[2] + w2 * p.b[2], p.col, p.size * Math.max(0.05, fade));
    }
  }
  add(x, y, z, col, size = 1, bright = 1.7) {
    if (this.k >= this.n) return; const k = this.k++;
    this.m.setMatrixAt(k, _m.compose(_v.set(x, y, z), _q.identity(), _s.setScalar(size))); this.m.setColorAt(k, _c.set(col).multiplyScalar(bright));
  }
  end() { this.m.count = this.k; this.m.instanceMatrix.needsUpdate = true; this.m.instanceColor.needsUpdate = true; }
}
/** where a quadratic arc is at fraction e (for still pictures under reduced motion) */
export function arcAt(out, ax, ay, az, bx, by, bz, cx, cy, cz, e) {
  const f = 1 - e, w0 = f * f, w1 = 2 * f * e, w2 = e * e;
  out[0] = w0 * ax + w1 * cx + w2 * bx; out[1] = w0 * ay + w1 * cy + w2 * by; out[2] = w0 * az + w1 * cz + w2 * bz; return out;
}
/** weighted pick: index i with probability w[i] / sum (w may hold zeros) */
export function pickW(w, n = w.length) { let s = 0; for (let i = 0; i < n; i++) s += w[i]; let u = Math.random() * s; for (let i = 0; i < n; i++) { u -= w[i]; if (u <= 0 && w[i] > 0) return i; } for (let i = n - 1; i >= 0; i--) if (w[i] > 0) return i; return 0; }

/** a rounded dark backing for numbers that must read over whatever is behind them */
let PILL = null;
export function pillTex() {
  if (PILL) return PILL; const cv = document.createElement('canvas'); cv.width = 256; cv.height = 96; const g = cv.getContext('2d'), r = 44;
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(r, 4); g.lineTo(256 - r, 4); g.arc(256 - r, 48, r, -Math.PI / 2, Math.PI / 2); g.lineTo(r, 92); g.arc(r, 48, r, Math.PI / 2, -Math.PI / 2); g.fill();
  PILL = new THREE.CanvasTexture(cv); PILL.userData.shared = true; return PILL;
}
export const LS = SMALL ? 1.35 : 1;   // the engine's phone enlargement of labels (to size backings and gaps)
