import { THREE, C, clamp, lerp, SMALL, REDUCED, glowSprite, dashed } from '../engine.js?v=842dc8ba';
import { calc, LEV, EC, log10, COL, COLH, INK, SOFT, FAINT, lab, dlab, segs, tubeGeo } from './common.js?v=842dc8ba';

// ================================================================ step 4: Moldauer and HRTW
// The chart, straight on: sigma with the correction / sigma without, against the neutron energy (1 keV .. 5 MeV, log), for
// compound elastic (blue), the first 2+ level (teal) and capture (yellow); Moldauer as solid glowing tubes, HRTW dashed.
// Dashed verticals mark where the 2+ level and the continuum open. The energy slider moves a glass sheet through the
// chart; where it cuts the curves, a ball marks Moldauer and a ring HRTW, and the three lines under the chart give both
// numbers. Small lights run along the Moldauer curves from low energy to high (as the 2D tracer does).
const LO = -3, HI = log10(5), XL = -11, XR = 12, YT = 12, RMIN = 0.5, RMAX = 2.5;
const X = (lg) => lerp(XL, XR, (lg - LO) / (HI - LO)), Y = (r) => YT * (log10(clamp(r, RMIN, RMAX)) - log10(RMIN)) / (log10(RMAX) - log10(RMIN));
const KEYS = [['ce', 0, 'compound elastic'], ['n1', 1, 'first 2⁺'], ['g', 3, 'capture']];
let CURVES = null;
function curves() {
  if (CURVES) return CURVES;
  const n = 64, hf = calc().hf, Cv = { lg: [], m: [], h: [] };
  for (let i = 0; i <= n; i++) {
    const lg = LO + (HI - LO) * i / n, E = Math.pow(10, lg), h0 = hf(E, 0), h1 = hf(E, 1), h2 = hf(E, 2);
    const rat = (h) => ({ ce: h.ce / h0.ce, g: h.g / h0.g, n1: h0.n1 > 1e-9 ? h.n1 / h0.n1 : NaN });
    Cv.lg.push(lg); Cv.m.push(rat(h1)); Cv.h.push(rat(h2));
  }
  return (CURVES = Cv);
}

const curvesScene = {
  cam: SMALL ? [[0.5, 5, 36], [0.5, 4.6, 0]] : [[3.5, 6.2, 31.5], [0.6, 4.8, 0]],
  build(g) {
    const Cv = curves();
    // axes: x1 solid, the other ratios dashed, decades of energy
    const grid = [], tk = [[[XL, 0, -0.2], [XR, 0, -0.2]], [[XL, 0, -0.2], [XL, YT, -0.2]]];
    [0.5, 0.75, 1, 1.5, 2, 2.5].forEach((r) => {
      if (r === 1) g.add(segs([[[XL, Y(1), -0.2], [XR, Y(1), -0.2]]], C.soft, 0.85)); else if (r !== 0.5) g.add(dashed([[XL, Y(r), -0.2], [XR, Y(r), -0.2]], C.line, 0.3, 0.22));
      tk.push([[XL - 0.25, Y(r), -0.2], [XL, Y(r), -0.2]]); lab(g, `×${r}`, XL - 0.4, Y(r), -0.2, { size: 0.7, anchor: 'right', color: r === 1 ? SOFT : FAINT });
    });
    [-3, -2, -1, 0].forEach((d) => { tk.push([[X(d), 0, -0.2], [X(d), -0.3, -0.2]]); grid.push([[X(d), 0, -0.6], [X(d), YT, -0.6]]); lab(g, ['1 keV', '10 keV', '100 keV', '1 MeV'][d + 3], X(d), -0.85, -0.2, { size: 0.7, anchor: 'center', color: SOFT }); });
    g.add(segs(tk, C.soft, 0.7), segs(grid, C.line, 0.5));
    lab(g, 'neutron energy (log scale) →', XR, -1.75, -0.2, { size: 0.64, anchor: 'right', color: FAINT });
    lab(g, 'σ with correction / σ without', XL - 1.2, YT + 1.0, -0.2, { size: 0.74, anchor: 'left', color: INK, weight: 600 });
    lab(g, 'solid: Moldauer · dashed: HRTW', XR, YT + 1.0, -0.2, { size: 0.66, anchor: 'right', color: SOFT });
    // thresholds
    const x2 = X(log10(LEV[1].e)), xc = X(log10(EC));
    g.add(dashed([[x2, 0, -0.1], [x2, YT, -0.1]], COL[1], 0.18, 0.28, 0.6), dashed([[xc, 0, -0.1], [xc, YT, -0.1]], COL[2], 0.18, 0.28, 0.6));
    lab(g, '2⁺ opens', x2 - 0.2, Y(0.56), 0, { size: 0.6, anchor: 'right', color: COLH[1] });
    lab(g, SMALL ? 'continuum' : 'continuum opens', xc - 0.2, YT - 0.4, 0, { size: 0.6, anchor: 'right', color: COLH[2] });
    // the curves: Moldauer solid, HRTW dashed (tubes, so they have body and glow)
    this.paths = {};
    KEYS.forEach(([k, c]) => {
      ['m', 'h'].forEach((meth) => {
        const pts = []; Cv.lg.forEach((lg, i) => { const v = Cv[meth][i][k]; if (isFinite(v) && v > 0) pts.push(new THREE.Vector3(X(lg), Y(v), meth === 'm' ? 0.12 : 0)); });
        if (pts.length < 2) return;
        const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(COL[c]).multiplyScalar(meth === 'm' ? 1 : 0.85) });
        g.add(new THREE.Mesh(tubeGeo(pts, meth === 'm' ? 0.085 : 0.055, meth === 'm' ? 0 : 3, meth === 'm' ? 200 : 150), mat));
        if (meth === 'm') this.paths[k] = { lg: Cv.lg, v: Cv.m.map((q) => q[k]) };
      });
    });
    // names beside the curves (where nothing else is drawn)
    const at = (k, lg) => { let i = 0; while (i < Cv.lg.length - 1 && Cv.lg[i + 1] < lg) i++; return Cv.m[i][k]; };
    lab(g, 'compound elastic', X(-2.9), Y(1) + 0.7, 0.3, { size: 0.7, anchor: 'left', color: COLH[0], weight: 600 });
    lab(g, 'first 2⁺ level', XR - 0.2, Y(0.58), 0.3, { size: 0.7, anchor: 'right', color: COLH[1], weight: 600 });
    lab(g, 'capture', X(-2.5), Y(at('g', -2.5)) + 0.6, 0.3, { size: 0.7, anchor: 'center', color: COLH[3], weight: 600 });
    // the energy sheet, the cut markers, the readouts
    this.sheet = new THREE.Mesh(new THREE.PlaneGeometry(2.8, YT), new THREE.MeshBasicMaterial({ color: 0xbfd2ff, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false }));
    this.sheet.rotation.y = Math.PI / 2; this.sheet.position.y = YT / 2; g.add(this.sheet);
    this.edge = segs([[[0, 0, 0], [0, YT, 0]]], C.ink, 0.55); g.add(this.edge);
    this.dotM = KEYS.map(([, c]) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.26, 18, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(COL[c]).multiplyScalar(1.3) })); g.add(m); return m; });
    this.ringH = KEYS.map(([, c]) => { const m = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.055, 8, 32), new THREE.MeshBasicMaterial({ color: COL[c] })); g.add(m); return m; });
    this.trace = KEYS.map(([, c]) => { const s = glowSprite(COL[c], 1.1, 0.55); g.add(s); return s; });
    this.read = KEYS.map(([, c], i) => dlab(g, 0.5, -2.85 - i * 0.95, 0.5, { size: SMALL ? 0.66 : 0.76, anchor: 'center', color: COLH[c], weight: 600 }));
    this.key = '';
  },
  frame(S) {
    S.Eshow = Math.pow(10, S.lgE);
    const lg = clamp(S.lgE, LO, HI), x = X(lg), E = Math.pow(10, lg), key = lg.toFixed(3);
    this.sheet.position.x = x; this.edge.position.x = x;
    if (key !== this.key) { this.key = key; const hf = calc().hf; this.cv = { r0: hf(E, 0), r1: hf(E, 1), r2: hf(E, 2) }; }
    const { r0, r1, r2 } = this.cv;
    KEYS.forEach(([k, c, nm], i) => {
      const open = r0[k] > 1e-9; this.dotM[i].visible = this.ringH[i].visible = open;
      if (open) { this.dotM[i].position.set(x, Y(r1[k] / r0[k]), 0.4); this.ringH[i].position.set(x, Y(r2[k] / r0[k]), 0.45); }
      const nm2 = k === 'ce' ? 'elastic' : nm;
      this.read[i].visible = open || k !== 'n1';
      if (open) this.read[i].set(`${nm2} ×${(r1[k] / r0[k]).toFixed(2)} (Moldauer) · ×${(r2[k] / r0[k]).toFixed(2)} (HRTW)`);
    });
    if (!this.read[1].visible) { this.read[2].position.y = -2.85 - 0.95; } else this.read[2].position.y = -2.85 - 1.9;
    // lights running along the Moldauer curves, low energy to high (not with reduced motion)
    const u = (((S.time * 0.12) % 1) + 1) % 1, n = this.paths.ce.lg.length, fi = u * (n - 1), i0 = Math.floor(fi), f = fi - i0, i1 = Math.min(i0 + 1, n - 1);
    KEYS.forEach(([k], j) => {
      const P = this.paths[k], s = this.trace[j]; if (REDUCED || !P) { s.visible = false; return; }
      const a = P.v[i0], b = P.v[i1]; s.visible = a > 0 && b > 0; if (!s.visible) return;
      s.position.set(X(lerp(P.lg[i0], P.lg[i1], f)), Y(lerp(a, b, f)), 0.3);
    });
  },
};

export default curvesScene;
