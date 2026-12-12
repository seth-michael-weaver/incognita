import { THREE, C, clamp, lerp, SMALL, REDUCED, glowSprite, Pool } from '../engine.js?v=1c56e83d';
import { calc, log10, gnAt, grid, POT, fmtB, INK, SOFT, NEUT, PHOT, put, lab, dlab, segs, backed, Ribbon, Fill, chartFrame, _m, _q, _s, _v } from './common.js?v=1c56e83d';

// ================================================================ step 1: R-matrix, level by level
// A log-log chart read straight on, 1 to 300 eV, 0.1 b to 10^4 b and a little above (as in 2D): the sampled ladder's
// total (blue) and capture (yellow, area shaded) cross sections in the chosen form, the other form's total dashed behind
// it, the potential scattering 4 pi R'^2 as a dashed line. The 2D page's two forms, from its own functions: Reich-Moore
// (amplitudes of all levels added in one R-function, so they interfere) and single-level Breit-Wigner (each level's cross
// section added on its own). A faint red sheet fills the gap between the two totals: thin at the peaks, wide in the
// valleys, where the tails of many levels add up; red glass strips on the floor mark where the single-level total is below
// zero (the log axis cannot show it). One blue bead per level energy on the axis. A warm probe sweeps the energy as in 2D
// (12 s per sweep) and reads out the total and capture of the chosen form, and both forms' totals; with reduced motion it
// rests in the deepest Reich-Moore valley. Hover the chart for both forms at any energy and the nearest level's widths.
const E0 = 1, E1 = 300, X0 = -13, X1 = 13, Y0 = 0, Y1 = 10.5, DL = -1, DT = 4.62, NPT = 2400, NNEG = 40, NLEV = 60;
const X = (e) => X0 + ((X1 - X0) * log10(e / E0)) / log10(E1 / E0);
const Ev = (x) => E0 * Math.pow(E1 / E0, (x - X0) / (X1 - X0));
const Y = (s) => Y0 + ((Y1 - Y0) * (clamp(log10(Math.max(s, 1e-9)), DL, DT) - DL)) / (DT - DL);
const RED = 0xff3b4e, REDT = '#ff8a95';
const PL0 = 0.05, PL1 = log10(E1) - 0.05;   // the probe's sweep in log10(E), as in 2D

/** the area between two curves over the same x values, as a translucent sheet (one draw call) */
class Band {
  constructor(group, cap, color, opacity, z) {
    this.cap = cap; this.z = z; this.geo = new THREE.BufferGeometry(); this.pos = new Float32Array(cap * 18);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); this.geo.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false }));
    this.mesh.frustumCulled = false; group.add(this.mesh);
  }
  set(xs, ya, yb, n) {
    const p = this.pos, z = this.z; let k = 0;
    for (let i = 0; i < n - 1 && k < this.cap; i++, k++) {
      const o = k * 18, ax = xs[i], bx = xs[i + 1];
      p[o] = ax; p[o + 1] = yb[i]; p[o + 2] = z; p[o + 3] = bx; p[o + 4] = yb[i + 1]; p[o + 5] = z; p[o + 6] = bx; p[o + 7] = ya[i + 1]; p[o + 8] = z;
      p[o + 9] = ax; p[o + 10] = yb[i]; p[o + 11] = z; p[o + 12] = bx; p[o + 13] = ya[i + 1]; p[o + 14] = z; p[o + 15] = ax; p[o + 16] = ya[i]; p[o + 17] = z;
    }
    this.geo.setDrawRange(0, k * 6); this.geo.attributes.position.needsUpdate = true; return this;
  }
}

const scene1 = {
  cam: SMALL ? [[0.2, 4.0, 38.5], [-0.8, 3.0, 0]] : [[1.0, 4.6, 36.5], [-1.2, 3.2, 0]],
  build(g, S) {
    this.g = g; this.ladK = null; this.formK = -1; this.n = 0; this.park = 0.5;
    this.px = new Float64Array(NPT); this.rT = new Float64Array(NPT); this.rC = new Float64Array(NPT); this.bT = new Float64Array(NPT); this.bC = new Float64Array(NPT);
    const yt = []; for (let d = DL; d <= 4; d++) yt.push([Y(Math.pow(10, d)), d === -1 ? '0.1 b' : d === 0 ? '1 b' : d === 1 ? '10 b' : d === 2 ? '100 b' : d === 3 ? '1000 b' : '10 000 b']);
    chartFrame(g, { x0: X0, x1: X1, y0: Y0, y1: Y1, yt, xt: [[X(1), '1 eV'], [X(10), '10 eV'], [X(100), '100 eV']], xtitle: 'neutron energy (log scale) →', size: 0.72 });
    this.title = dlab(g, X0 - 0.3, Y1 + 0.95, -0.15, { size: 0.84, anchor: 'left', color: INK, weight: 600 });
    // potential scattering 4 pi R'^2
    new Ribbon(g, 200, 0.045, C.soft, { z: -0.08, dash: 0.4, gap: 0.3, opacity: 0.75 }).set([X0, X1], [Y(POT), Y(POT)]);
    backed(g, lab(g, `potential scattering 4πR′² ≈ ${POT.toFixed(1)} b`, X0 + 0.35, Y(POT) + 0.5, 0.5, { size: 0.68, anchor: 'left', color: SOFT, weight: 600 }), 0.85);
    // the curves: the gap between the two totals, capture shaded, the other form's total dashed, then the chosen form
    this.band = new Band(g, NPT, RED, 0.13, -0.1);
    this.fill = new Fill(g, NPT, C.photon, 0.12, -0.06);
    this.rOther = new Ribbon(g, 9000, 0.05, C.soft, { z: -0.04, dash: 0.3, gap: 0.2, opacity: 0.8 });
    this.rCap = new Ribbon(g, NPT, 0.075, C.photon, { z: 0.04 });
    this.rTot = new Ribbon(g, NPT, 0.09, C.neutron, { z: 0.07, bright: 1.15 });
    // where the single-level total is below zero: red glass strips on the floor
    const sg = new THREE.BoxGeometry(1, 1, 1); sg.translate(0, 0.5, 0);
    this.neg = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: 0.45, depthWrite: false }), NNEG); this.neg.count = 0; g.add(this.neg);
    // the level energies: one bead each on the energy axis
    this.lev = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 12, 9), new THREE.MeshBasicMaterial({ color: new THREE.Color(C.neutron).multiplyScalar(1.3) }), NLEV); this.lev.count = 0; g.add(this.lev);
    // the legend, in the empty corner above the lowest energies
    const dy = SMALL ? 1.2 : 0.92, lx = X0 + 0.45; let ly = Y1 - 0.6;
    [['— total', NEUT], ['— capture', PHOT], ['shaded: the two forms differ', REDT], ['● level energies Eλ', NEUT]].forEach(([t, c]) => { backed(g, lab(g, t, lx, ly, 0.5, { size: 0.7, anchor: 'left', color: c, weight: 600 }), 0.7); ly -= dy; });
    lab(g, 'red strips: single-level total below zero', X0, Y0 - 1.75, -0.15, { size: 0.68, anchor: 'left', color: REDT, weight: 600 });
    // the probe
    this.pr = new THREE.Group(); g.add(this.pr);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(0.14, Y1 - Y0, 1.4), new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0.14, depthWrite: false, blending: THREE.AdditiveBlending }));
    slab.position.set(0, (Y0 + Y1) / 2, 0.1); this.pr.add(slab, segs([[[0, Y0, 0.12], [0, Y1, 0.12]]], C.warm, 0.55));
    this.dots = new Pool(g, 3, 0.17); this.glow = glowSprite(C.neutron, 1.7, 0.5); g.add(this.glow);
    this.r1 = dlab(g, 0, Y0 - 2.95, 0.3, { size: SMALL ? 0.86 : 0.95, anchor: 'center', color: INK, weight: 600 });
    this.r2 = dlab(g, 0, Y0 - 4.05, 0.3, { size: SMALL ? 0.76 : 0.8, anchor: 'center', color: SOFT, weight: 600 });
    this.hit = put(new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0, Y1 - Y0), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false })), 0, (Y0 + Y1) / 2, 1.0); g.add(this.hit);
    this.pickables = [this.hit];
  },
  enter(S) { if (S.press) S.press(); },
  /** both forms on the 2D page's grid, once per ladder */
  ladder(S) {
    const { rm, slbw } = calc(), lad = S.lad, xs = grid(lad, E0, E1, 700, (q) => gnAt(q, q.e) + q.gg), n = Math.min(NPT, xs.length);
    this.ladK = lad; this.formK = -1; this.n = n;
    let k = 0, a = -1, best = 0, bx = 0, vmin = Infinity, ev = 1;
    const strip = (i0, i1) => {
      const xa = this.px[i0], xb = this.px[i1], w = xb - xa; if (w <= 0) return;
      if (k < NNEG) this.neg.setMatrixAt(k++, _m.compose(_v.set((xa + xb) / 2, Y0, 0.05), _q.identity(), _s.set(w, 0.3, 1.3)));
      if (w > best) { best = w; bx = (xa + xb) / 2; }
    };
    for (let i = 0; i < n; i++) {
      const e = xs[i], r = rm(lad, e), b = slbw(lad, e, 0);
      this.px[i] = X(e); this.rT[i] = Y(r.tot); this.rC[i] = Y(r.cap); this.bT[i] = Y(b.tot); this.bC[i] = Y(b.cap);
      if (b.tot < 0 && a < 0) a = i; if (b.tot >= 0 && a >= 0) { strip(a, i); a = -1; }
      if (r.tot < vmin) { vmin = r.tot; ev = e; }
    }
    if (a >= 0) strip(a, n - 1);
    this.neg.count = k; this.neg.instanceMatrix.needsUpdate = true; this.neg.boundingSphere = null;
    this.band.set(this.px, this.rT, this.bT, n);
    let j = 0; for (const q of lad) { if (q.e <= E0 || q.e >= E1 || j >= NLEV) continue; this.lev.setMatrixAt(j++, _m.compose(_v.set(X(q.e), Y0, 0.3), _q.identity(), _s.setScalar(1))); }
    this.lev.count = j; this.lev.instanceMatrix.needsUpdate = true; this.lev.boundingSphere = null;
    this.park = clamp((log10(ev) - PL0) / (PL1 - PL0), 0, 1);   // reduced motion: the probe rests in the deepest valley
  },
  form(S) {
    const f = (this.formK = S.form), n = this.n, T = f ? this.rT : this.bT, Cp = f ? this.rC : this.bC;
    this.rTot.set(this.px, T, n); this.rCap.set(this.px, Cp, n); this.fill.set(this.px, Cp, n, Y0); this.rOther.set(this.px, f ? this.bT : this.rT, n);
    this.title.set(f ? 'Reich–Moore (dashed: single-level)' : 'single-level Breit–Wigner (dashed: Reich–Moore)');
  },
  frame(S, dt) {
    if (S.lad !== this.ladK) this.ladder(S);
    if (S.form !== this.formK) this.form(S);
    const { rm, slbw } = calc();
    if (REDUCED) S.probe = this.park; else S.probe = (((S.probe + dt / 12) % 1) + 1) % 1;
    const e = Math.pow(10, lerp(PL0, PL1, S.probe)), r = rm(S.lad, e), b = slbw(S.lad, e, 0), a = S.form ? r : b, o = S.form ? b : r, x = X(e);
    this.pr.position.x = x;
    this.dots.begin(); this.dots.add(x, Y(o.tot), 0.0, C.soft, 0.75, 1); this.dots.add(x, Y(a.cap), 0.2, C.photon, 1, 1.4); this.dots.add(x, Y(a.tot), 0.25, C.neutron, 1, 1.5); this.dots.end();
    this.glow.position.set(x, Y(a.tot), 0.25);
    this.r1.set(`${e.toFixed(1)} eV · total ${fmtB(a.tot)} · capture ${fmtB(a.cap)}`);
    this.r2.set(`Reich–Moore total ${fmtB(r.tot)} · single-level ${fmtB(b.tot)}`);
  },
  tip(hit, S) {
    if (!hit || hit.object !== this.hit) return '';
    const { rm, slbw } = calc(), p = this.g.worldToLocal(hit.point.clone()), e = Ev(clamp(p.x, X0, X1)), r = rm(S.lad, e), b = slbw(S.lad, e, 0);
    let q = null; for (const l of S.lad) if (l.e > E0 && l.e < E1 && (!q || Math.abs(log10(l.e / e)) < Math.abs(log10(q.e / e)))) q = l;
    const lv = q ? `<br>nearest level E<sub>λ</sub> = ${q.e.toFixed(2)} eV: Γ<sub>n</sub> = ${(gnAt(q, q.e) * 1000).toFixed(1)} meV, Γ<sub>γ</sub> = ${(q.gg * 1000).toFixed(0)} meV` : '';
    return `<b>${e.toFixed(e < 10 ? 2 : 1)} eV</b><br>Reich–Moore: total ${fmtB(r.tot)}, capture ${fmtB(r.cap)}<br>single-level: total ${fmtB(b.tot)}, capture ${fmtB(b.cap)}${lv}`;
  },
};
export default scene1;
