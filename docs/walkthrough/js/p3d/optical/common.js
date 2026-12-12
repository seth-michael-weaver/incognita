/* Chapter 23 in 3D (the optical model, solved): shared physics and drawing helpers.
 * The physics below is js/ch/optical.js's, line for line: KD03 global neutron parameters for A = 56, Z = 26, the complex
 * potential, Numerov integration on h = 0.04 fm to 15 fm, and S from matching to Riccati-Bessel functions (non-relativistic,
 * as the 2D page says), so every number in the 3D scenes is the 2D page's number. */
import { THREE, C, HEX, clamp, panelEl } from '../engine.js?v=1c56e83d';

export const INK = HEX(C.ink), SOFT = HEX(C.soft), FAINT = HEX(C.faint);
export const BLUE = HEX(C.neutron), RED = HEX(C.proton), PURPLE = HEX(C.alpha), ORANGE = HEX(C.warm);

// ---------------------------------------------------------------- physics (js/ch/optical.js)
export const A = 56, Z = 26, N = A - Z, ASYM = (N - Z) / A, A3 = Math.cbrt(A), HB2M = 20.7355, CM = A / (A + 1);
export const KD = {
  v1: 59.30 - 21.0 * ASYM - 0.024 * A, v2: 0.007228 - 1.48e-6 * A, v3: 1.994e-5 - 2.0e-8 * A, v4: 7e-9,
  w1: 12.195 + 0.0167 * A, w2: 73.55 + 0.0795 * A, d1: 16.0 - 16.0 * ASYM, d2: 0.0180 + 0.003802 / (1 + Math.exp((A - 156) / 8)), d3: 11.5,
  vso1: 5.922 + 0.0030 * A, vso2: 0.0040, wso1: -3.1, wso2: 160, ef: -11.2814 + 0.02646 * A,
  RV: (1.3039 - 0.4054 / A3) * A3, aV: 0.6778 - 1.487e-4 * A, RD: (1.3424 - 0.01585 * A3) * A3, aD: 0.5446 - 1.656e-4 * A,
  RS: (1.1854 - 0.647 / A3) * A3, aS: 0.59,
};
export function depths(E) {
  const f = E - KD.ef;
  return {
    VV: KD.v1 * (1 - KD.v2 * f + KD.v3 * f * f - KD.v4 * f * f * f), WV: KD.w1 * f * f / (f * f + KD.w2 * KD.w2),
    WD: KD.d1 * f * f * Math.exp(-KD.d2 * f) / (f * f + KD.d3 * KD.d3), VS: KD.vso1 * Math.exp(-KD.vso2 * f), WS: KD.wso1 * f * f / (f * f + KD.wso2 * KD.wso2),
  };
}
export const ws = (r, R, a) => 1 / (1 + Math.exp((r - R) / a));
export const gsurf = (r, R, a) => { const e = Math.exp((r - R) / a); return e / ((1 + e) * (1 + e)); };
/** complex potential pieces at r (MeV): real, imaginary (volume, surface), and spin-orbit (real, imaginary) for <l.sigma> = so */
export function potAt(r, d, so) {
  const fv = ws(r, KD.RV, KD.aV), gd = gsurf(r, KD.RD, KD.aD), dso = -gsurf(r, KD.RS, KD.aS) / KD.aS / Math.max(r, 1e-3) * 2.0;
  return { re: -d.VV * fv, imV: -d.WV * fv, imD: -4 * d.WD * gd, soR: d.VS * dso * so, soI: d.WS * dso * so };
}
export const kOf = (E) => Math.sqrt(E) * CM / Math.sqrt(HB2M);
export const HS = 0.04, RMAX = 15, NR = Math.round(RMAX / HS);
export function riccati(l, rho) {
  let G0 = Math.cos(rho), G1 = Math.cos(rho) / rho + Math.sin(rho), G = l === 0 ? G0 : G1;
  for (let k = 1; k < l; k++) { const g2 = (2 * k + 1) / rho * G1 - G0; G0 = G1; G1 = g2; G = g2; }
  const Ls = l + 30 + Math.ceil(rho); let fp = 0, fc = 1e-30, Fl = 0, F0 = 0, F1 = 0;
  for (let k = Ls; k >= 1; k--) { const fm = (2 * k + 1) / rho * fc - fp; fp = fc; fc = fm; if (k - 1 === l) Fl = fc; if (k - 1 === 1) F1 = fc; if (k - 1 === 0) F0 = fc; if (Math.abs(fc) > 1e200) { fp *= 1e-200; fc *= 1e-200; Fl *= 1e-200; F1 *= 1e-200; F0 *= 1e-200; } }
  if (l === 0) Fl = F0;
  const s0 = Math.sin(rho), s1 = Math.sin(rho) / rho - Math.cos(rho);
  const sc = Math.abs(s0) > Math.abs(s1) ? s0 / F0 : s1 / F1;
  return { F: Fl * sc, G };
}
/** one (l, j) at lab energy E: S (complex), T, and with keep the scaled wave u(r) (wr, wi) and the free wave F_l(kr) (fr) */
export function solve(l, j, E, opts = {}) {
  const d = depths(E), k = kOf(E), k2 = k * k, c2 = CM / HB2M, ls = l === 0 ? 0 : j > l ? l : -(l + 1);
  const ur = new Float64Array(NR + 1), ui = new Float64Array(NR + 1), qr = new Float64Array(NR + 1), qi = new Float64Array(NR + 1);
  for (let n = 1; n <= NR; n++) {
    const r = n * HS, p = potAt(r, d, opts.noSO ? 0 : ls), im = opts.noAbs ? 0 : p.imV + p.imD + p.soI;
    qr[n] = l * (l + 1) / (r * r) + c2 * (p.re + p.soR) - k2; qi[n] = c2 * im;
  }
  if (l === 0) { const p = potAt(0, d, 0); qr[0] = c2 * p.re - k2; qi[0] = opts.noAbs ? 0 : c2 * (p.imV + p.imD); }
  ur[1] = Math.pow(HS, l + 1); const h12 = HS * HS / 12;
  for (let n = 1; n < NR; n++) {
    const ar = 1 + 5 * h12 * qr[n], ai = 5 * h12 * qi[n];
    let br = 2 * (ar * ur[n] - ai * ui[n]), bi = 2 * (ar * ui[n] + ai * ur[n]);
    if (n > 1 || l === 0) { const cr = 1 - h12 * qr[n - 1], ci = -h12 * qi[n - 1]; br -= cr * ur[n - 1] - ci * ui[n - 1]; bi -= cr * ui[n - 1] + ci * ur[n - 1]; }
    const dr = 1 - h12 * qr[n + 1], di = -h12 * qi[n + 1], dd = dr * dr + di * di;
    ur[n + 1] = (br * dr + bi * di) / dd; ui[n + 1] = (bi * dr - br * di) / dd;
    if (Math.abs(ur[n + 1]) + Math.abs(ui[n + 1]) > 1e150) for (let m = 0; m <= n + 1; m++) { ur[m] *= 1e-150; ui[m] *= 1e-150; }
  }
  const na = NR - 12, nb = NR, A1 = riccati(l, k * na * HS), B1 = riccati(l, k * nb * HS);
  const ubr = ur[nb], ubi = ui[nb], ubb = ubr * ubr + ubi * ubi, Rr = (ur[na] * ubr + ui[na] * ubi) / ubb, Ri = (ui[na] * ubr - ur[na] * ubi) / ubb;
  const numr = A1.G - (Rr * B1.G + Ri * B1.F), numi = -A1.F - (Ri * B1.G - Rr * B1.F);
  const denr = A1.G - (Rr * B1.G - Ri * B1.F), deni = A1.F - (Ri * B1.G + Rr * B1.F);
  const dn = denr * denr + deni * deni, Sr = (numr * denr + numi * deni) / dn, Si = (numi * denr - numr * deni) / dn;
  const out = { Sr, Si, T: clamp(1 - (Sr * Sr + Si * Si), 0, 1), k };
  if (opts.keep) {
    const hr = B1.G - (Sr * B1.G - Si * B1.F), hi = -B1.F - (Sr * B1.F + Si * B1.G), tr = -hi / 2, ti = hr / 2;
    const Cr = (tr * ubr + ti * ubi) / ubb, Ci = (ti * ubr - tr * ubi) / ubb;
    const wr = new Float64Array(NR + 1), wi = new Float64Array(NR + 1), fr = new Float64Array(NR + 1);
    for (let n = 0; n <= NR; n++) { wr[n] = Cr * ur[n] - Ci * ui[n]; wi[n] = Cr * ui[n] + Ci * ur[n]; fr[n] = n ? riccati(l, k * n * HS).F : 0; }
    Object.assign(out, { wr, wi, fr });
  }
  return out;
}
/** all partial waves at E: T per (l, j), and the cross sections in barns */
export function allWaves(E, opts = {}) {
  const k = kOf(E), pk = Math.PI / (k * k) / 100, L = [];
  let sR = 0, sT = 0;
  for (let l = 0; l <= 24; l++) {
    const p = solve(l, l + 0.5, E, opts), m = l ? solve(l, l - 0.5, E, opts) : null;
    L.push({ l, Tp: p.T, Tm: m ? m.T : 0 });
    sR += (l + 1) * p.T + (m ? l * m.T : 0); sT += (l + 1) * (1 - p.Sr) + (m ? l * (1 - m.Sr) : 0);
    if (l > 3 && p.T < 1e-7) break;
  }
  return { L, sR: pk * sR, sT: 2 * pk * sT, sE: 2 * pk * sT - pk * sR };
}
/** the cross sections on the 2D page's energy grid (57 energies, lg E = -2 .. 1.7), computed a few per frame */
export const SUMS = { pts: [], n: 57 };
export function sumsStep(count) {
  while (count-- > 0 && SUMS.pts.length < SUMS.n) { const i = SUMS.pts.length, lg = -2 + 3.7 * i / 56, a = allWaves(Math.pow(10, lg)); SUMS.pts.push({ lg, sR: a.sR, sT: a.sT, sE: a.sE }); }
  return SUMS.pts.length >= SUMS.n;
}
export const log10 = (x) => Math.log(x) / Math.LN10;
/** the chapter's toggles show their state on the buttons (the 2D page's press()) */
export const press = (act, on) => panelEl.querySelectorAll(`[data-act="${act}"]`).forEach((b) => b.setAttribute('aria-pressed', String(on)));

// ---------------------------------------------------------------- drawing helpers
export const put = (o, x, y, z = 0) => { o.position.set(x, y, z); return o; };
/** a flat, thick line in a plane z = const (readable straight on, unlike 1-px GL lines): set(xy, count) with xy = [x0, y0, x1, y1, ...].
 *  dash > 0 makes it dashed (lengths in world units). */
export class Ribbon {
  constructor(n, color, w = 0.12, { dash = 0, gap = 0, opacity = 1, z = 0, add = false, order = 2 } = {}) {
    this.n = n; this.w = w; this.dash = dash; this.gap = gap; this.z = z;
    const g = new THREE.BufferGeometry(), idx = new Uint32Array((n - 1) * 6);
    for (let i = 0; i < n - 1; i++) { const b = i * 4; idx.set([b, b + 1, b + 2, b + 1, b + 3, b + 2], i * 6); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((n - 1) * 12), 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; g.setDrawRange(0, 0);
  }
  set(xy, count) {
    const p = this.mesh.geometry.attributes.position.array, m = Math.min(count, this.n), h = this.w / 2, per = this.dash + this.gap, z = this.z; let s = 0;
    for (let i = 0; i < m - 1; i++) {
      const x0 = xy[2 * i], y0 = xy[2 * i + 1], x1 = xy[2 * i + 2], y1 = xy[2 * i + 3], dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1e-9;
      const on = !(this.dash > 0) || (s + L / 2) % per < this.dash; s += L;
      const nx = on ? (-dy / L) * h : 0, ny = on ? (dx / L) * h : 0, ex = on ? x1 : x0, ey = on ? y1 : y0, o = i * 12;
      p[o] = x0 + nx; p[o + 1] = y0 + ny; p[o + 2] = z; p[o + 3] = x0 - nx; p[o + 4] = y0 - ny; p[o + 5] = z;
      p[o + 6] = ex + nx; p[o + 7] = ey + ny; p[o + 8] = z; p[o + 9] = ex - nx; p[o + 10] = ey - ny; p[o + 11] = z;
    }
    this.mesh.geometry.attributes.position.needsUpdate = true; this.mesh.geometry.setDrawRange(0, Math.max(0, m - 1) * 6); return this;
  }
}
/** a translucent area between a curve and a base line (or a second curve), in a plane z = const: set(top, count, base | bot) */
export class Fill {
  constructor(n, color, opacity = 0.18, z = 0, add = false) {
    this.n = n; this.z = z;
    const g = new THREE.BufferGeometry(), idx = new Uint32Array((n - 1) * 6);
    for (let i = 0; i < n - 1; i++) { const b = i * 2; idx.set([b, b + 1, b + 2, b + 1, b + 3, b + 2], i * 6); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; g.setDrawRange(0, 0);
  }
  set(xy, count, base = 0, bot = null) {
    const p = this.mesh.geometry.attributes.position.array, m = Math.min(count, this.n), z = this.z;
    for (let i = 0; i < m; i++) { const o = i * 6; p[o] = xy[2 * i]; p[o + 1] = xy[2 * i + 1]; p[o + 2] = z; p[o + 3] = bot ? bot[2 * i] : xy[2 * i]; p[o + 4] = bot ? bot[2 * i + 1] : base; p[o + 5] = z; }
    this.mesh.geometry.attributes.position.needsUpdate = true; this.mesh.geometry.setDrawRange(0, Math.max(0, m - 1) * 6); return this;
  }
}
/** straight segments in one draw call: [[x0, y0, z0, x1, y1, z1], ...] */
export function segs(list, color = C.soft, opacity = 1) {
  const a = new Float32Array(list.length * 6); list.forEach((s, i) => a.set(s, i * 6));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 }));
}
/** a thin bar (box) between two points in the xy plane: for axes and ticks that must read at a distance */
export function rod(x0, y0, x1, y1, w, color, opacity = 1, z = 0) {
  const L = Math.hypot(x1 - x0, y1 - y0), m = new THREE.Mesh(new THREE.PlaneGeometry(L, w), new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, side: THREE.DoubleSide, depthWrite: false }));
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, z); m.rotation.z = Math.atan2(y1 - y0, x1 - x0); return m;
}
/** a dark backing card for a chart, so its lines read against the starfield */
export function card(x0, y0, x1, y1, z = -0.05, opacity = 0.55) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0), new THREE.MeshBasicMaterial({ color: 0x0a1122, transparent: true, opacity, depthWrite: false }));
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, z); m.renderOrder = -1; return m;
}
/** n points evenly along a straight line (dashed ribbons need short segments): into out, or a new array */
export function lineXY(x0, y0, x1, y1, n, out = new Float32Array(n * 2)) { for (let i = 0; i < n; i++) { const f = i / (n - 1); out[2 * i] = x0 + (x1 - x0) * f; out[2 * i + 1] = y0 + (y1 - y0) * f; } return out; }
export const sup = (n) => String(n).replace(/[-0-9]/g, (ch) => '⁻⁰¹²³⁴⁵⁶⁷⁸⁹'['-0123456789'.indexOf(ch)]);
export const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _c = new THREE.Color(), _m = new THREE.Matrix4();
