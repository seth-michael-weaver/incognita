import { THREE, C, clamp, lerp, SMALL, REDUCED, Pool, clear } from '../engine.js?v=1c56e83d';
import { calc, AW, KB, gnAt, wideAreas, dopplerLevel, fmtB, INK, SOFT, FAINT, WARM, PHOT, NEUT, put, lab, dlab, segs, Ribbon, Fill, chartFrame, Flight, _m, _q, _s, _v, _c } from './common.js?v=1c56e83d';

// ================================================================ step 3: heat smears the peaks
// Top: one resonance magnified, read straight on (linear axes, a fixed window of +-1.4 eV around it so the widening is
// seen, not hidden by a rescaled axis): capture at the slider's temperature (yellow, area shaded) and at 0 K (dashed),
// with the natural width Gamma marked on the cold peak; the peak, and the areas under both curves, read out at the right.
// Below: what heat does. A row of uranium-238 nuclei (orange) jiggles, more the hotter it is; each meeting with a neutron of
// the resonance's energy gives one relative energy (a blue bead) that drops into the strip above them, which builds the
// spread of energies the neutrons meet: a Gaussian of width Delta = sqrt(4 E kT / A), on the same energy axis as the
// peak. When Delta grows past Gamma the peak is seen through that spread: lower and wider, same area.
const X0 = -12, X1 = 12, Y0 = 0, Y1 = 10.4, SPAN = 1.4, NP = 600;
const KY = -6.7, KH = 3.0, NK = 80, GY = -8.7, NG = 13;
const erf = (x) => { const t = 1 / (1 + 0.3275911 * Math.abs(x)), y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; };

const scene3 = {
  cam: SMALL ? [[-0.4, 1.8, 38], [-1.2, 0.6, 0]] : [[0.0, 2.6, 36], [-1.7, 0.7, 0]],
  build(g) {
    this.qk = null; this.Tk = -1; this.xs = new Float64Array(NP + 1); this.yc = new Float64Array(NP + 1); this.yh = new Float64Array(NP + 1); this.kh = new Float32Array(NK); this.acc = 0; this.r = 12345;
    this.ax = new THREE.Group(); g.add(this.ax);
    // fixed: the energy ticks sit every 0.5 eV from the resonance; their numbers change with the resonance
    const xt = []; for (let k = -2; k <= 2; k++) xt.push(X0 + ((k * 0.5 + SPAN) / (2 * SPAN)) * (X1 - X0));
    this.xtl = xt.map((x) => dlab(g, x, Y0 - 0.75, -0.15, { size: 0.7, anchor: 'center', color: SOFT }));
    g.add(segs(xt.map((x) => [[x, Y0 - 0.22, -0.15], [x, Y0, -0.15]]), C.soft, 0.75));
    this.title = dlab(g, X0 - 0.3, Y1 + 1.0, -0.15, { size: 0.84, anchor: 'left', color: INK, weight: 600 });
    lab(g, 'neutron energy →', X1, Y0 - 1.7, -0.15, { size: 0.74, anchor: 'right', color: SOFT });
    this.rCold = new Ribbon(g, 3000, 0.06, C.soft, { opacity: 0.8, z: 0.02, dash: 0.32, gap: 0.22 });
    this.fill = new Fill(g, NP, C.photon, 0.1, -0.05);
    this.rHot = new Ribbon(g, NP, 0.11, C.photon, { z: 0.05 });
    this.lCold = dlab(g, 0, 0, 0.1, { size: 0.74, anchor: 'left', color: SOFT, weight: 600 }).set('0 K');
    this.lHot = dlab(g, 0, 0, 0.1, { size: 0.82, anchor: 'left', color: PHOT, weight: 700 });
    this.gam = segs([[[0, 0, 0.1], [1, 0, 0.1]], [[0, -0.2, 0.1], [0, 0.2, 0.1]], [[1, -0.2, 0.1], [1, 0.2, 0.1]]], C.ink, 0.9); g.add(this.gam);
    this.lGam = dlab(g, 0, 0, 0.1, { size: 0.74, anchor: 'right', color: INK, weight: 600 });
    this.lPeak = dlab(g, X1 - 0.2, Y1 - 0.6, 0.1, { size: 0.82, anchor: 'right', color: PHOT, weight: 700 });
    this.lArea = dlab(g, X1 - 0.2, Y1 - 1.6, 0.1, { size: 0.74, anchor: 'right', color: SOFT, weight: 600 });
    this.lW = dlab(g, X1 - 0.2, Y1 - 2.55, 0.1, { size: 0.74, anchor: 'right', color: SOFT });
    // the spread of energies the neutrons meet
    g.add(segs([[[X0, KY, 0], [X1, KY, 0]]], C.soft, 0.7));
    const bg = new THREE.BoxGeometry(1, 1, 0.4); bg.translate(0, 0.5, 0);
    this.kb = new THREE.InstancedMesh(bg, new THREE.MeshStandardMaterial({ color: C.neutron, emissive: C.neutron, emissiveIntensity: 0.35, roughness: 0.4, transparent: true, opacity: 0.9 }), NK);
    this.kb.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.add(this.kb);
    this.lK = dlab(g, X0, KY + KH + 0.75, 0, { size: 0.74, anchor: 'left', color: NEUT, weight: 600 });
    this.del = segs([[[0, 0, 0.3], [1, 0, 0.3]], [[0, -0.2, 0.3], [0, 0.2, 0.3]], [[1, -0.2, 0.3], [1, 0.2, 0.3]]], C.ink, 0.9); g.add(this.del);
    this.lDel = dlab(g, 0, 0, 0.3, { size: 0.76, anchor: 'left', color: INK, weight: 600 });
    // the moving nuclei
    this.nuc = new Pool(g, NG, 0.42, true); this.nb = Array.from({ length: NG }, (_, i) => [lerp(-10.5, 10.5, i / (NG - 1)), 1.7 + i * 0.83, 2.3 + i * 0.61, i * 1.3]);
    this.lGas = dlab(g, X0, GY - 1.2, 0, { size: 0.74, anchor: 'left', color: WARM, weight: 600 });
    this.fl = new Flight(g, 60, 0.1);
  },
  rebuild(S) {
    const q = (this.q = dopplerLevel(S.lad)), slbw = calc().slbw; this.qk = S.lad; this.Tk = -1;
    this.Gt = gnAt(q, q.e) + q.gg; this.cold = slbw([q], q.e, 0).cap; this.e0 = q.e - SPAN;
    clear(this.ax);
    const ys = [], step = this.cold > 8000 ? 2000 : this.cold > 4000 ? 1000 : 500;
    for (let s = 0; s <= this.cold * 1.08; s += step) ys.push([this.Y(s), s === 0 ? '0 b' : `${s} b`]);
    chartFrame(this.ax, { x0: X0, x1: X1, y0: Y0, y1: Y1, yt: ys, ytitle: '', size: 0.7 });
    this.xtl.forEach((l, k) => l.set(`${(q.e + (k - 2) * 0.5).toFixed(2)} eV`));
    this.title.set(`capture near the ${q.e.toFixed(2)} eV resonance (cross section, barns)`);
    for (let i = 0; i <= NP; i++) { const e = this.e0 + (i * 2 * SPAN) / NP; this.xs[i] = this.X(e); this.yc[i] = this.Y(slbw([q], e, 0).cap); }
    this.rCold.set(this.xs, this.yc, NP + 1);
    this.lCold.position.set(this.X(q.e) + 0.3, this.Y(this.cold) + 0.15, 0.1);
    const xa = this.X(q.e - this.Gt / 2), xb = this.X(q.e + this.Gt / 2), yh = this.Y(this.cold / 2); this.gam.position.set(xa, yh, 0); this.gam.scale.set(xb - xa, 1, 1);
    this.lGam.set(`Γ = ${(this.Gt * 1000).toFixed(0)} meV`).position.set(xa - 0.3, yh, 0.1);
  },
  X(e) { return X0 + ((e - this.e0) / (2 * SPAN)) * (X1 - X0); },
  Y(s) { return Y0 + ((Y1 - Y0) * s) / (this.cold * 1.08); },
  frame(S, dt) {
    if (S.lad !== this.qk) this.rebuild(S);
    const q = this.q, slbw = calc().slbw, T = Math.max(0, S.TK), Delta = Math.sqrt((4 * q.e * KB * T) / AW);
    if (Math.abs(T - this.Tk) > 0.5) {
      this.Tk = T;
      for (let i = 0; i <= NP; i++) { const e = this.e0 + (i * 2 * SPAN) / NP; this.yh[i] = this.Y(T > 0 ? slbw([q], e, Delta).cap : slbw([q], e, 0).cap); }
      this.rHot.set(this.xs, this.yh, NP + 1); this.fill.set(this.xs, this.yh, NP + 1, Y0);
      const peak = T > 0 ? slbw([q], q.e, Delta).cap : this.cold, A = wideAreas(q, Delta);
      this.lHot.set(`${T.toFixed(0)} K`).position.set(this.X(q.e) + 0.35 + (T > 0 ? this.X(q.e + Delta * 0.8) - this.X(q.e) : 0), this.Y(peak) + 0.25, 0.1); this.lCold.visible = T >= 5;
      this.lPeak.set(`peak ${fmtB(peak)}  (0 K: ${fmtB(this.cold)})`); this.lArea.set(`area ${A.a1.toFixed(0)} b·eV  (0 K: ${A.a0.toFixed(0)})`);
      this.lW.set(`Γ = ${(this.Gt * 1000).toFixed(1)} meV · Δ = ${(Delta * 1000).toFixed(1)} meV`);
      // the spread: a Gaussian of width Delta, binned on the chart's energy axis (all in one bin at 0 K)
      const bw = (2 * SPAN) / NK; let mx = 0;
      for (let i = 0; i < NK; i++) { const lo = this.e0 + i * bw - q.e, hi = lo + bw; this.kh[i] = Delta > 1e-6 ? 0.5 * (erf(hi / Delta) - erf(lo / Delta)) : lo <= 0 && hi > 0 ? 1 : 0; mx = Math.max(mx, this.kh[i]); }
      this.kmx = Math.max(mx, 1e-9);
      const w = (X1 - X0) / NK;
      for (let i = 0; i < NK; i++) this.kb.setMatrixAt(i, _m.compose(_v.set(X0 + (i + 0.5) * w, KY, 0), _q.identity(), _s.set(w * 0.82, Math.max(0.001, (KH * this.kh[i]) / mx), 1)));
      this.kb.instanceMatrix.needsUpdate = true; this.kb.boundingSphere = null;
      const da = this.X(q.e - Delta), db = this.X(q.e + Delta), yd = KY + KH * Math.exp(-1); this.del.position.set(da, yd, 0); this.del.scale.set(Math.max(0.001, db - da), 1, 1); this.del.visible = Delta > 1e-6;
      this.lDel.set(Delta > 1e-6 ? `Δ = ${(Delta * 1000).toFixed(0)} meV` : 'Δ = 0: nuclei at rest').position.set(Delta > 1e-6 ? db + 0.35 : this.X(q.e) + 0.5, Delta > 1e-6 ? yd : KY + KH * 0.6, 0.3);
      this.lK.set(`energies a ${q.e.toFixed(2)} eV neutron meets, relative to the moving nuclei`);
      this.lGas.set(T > 0 ? `uranium-238 nuclei at ${T.toFixed(0)} K` : 'uranium-238 nuclei at rest (0 K)');
    }
    // the nuclei jiggle: amplitude, and so speed, grows as the square root of the temperature
    const amp = 0.06 + 0.62 * Math.sqrt(T / 3000), t = S.time; this.nuc.begin();
    for (const [bx, f1, f2, ph] of this.nb) this.nuc.add(bx + amp * Math.sin(t * f1 + ph), GY + amp * 0.6 * Math.cos(t * f2 + ph * 1.7), amp * 0.8 * Math.sin(t * (f1 + f2) * 0.5 + ph), C.warm, 1, 1.15);
    this.nuc.end();
    // each meeting drops one relative energy into the spread
    if (dt > 0 && !REDUCED) {
      this.acc += dt;
      while (this.acc > 0.09) {
        this.acc -= 0.09; const i = Math.floor(this.rand() * NG), z = Math.sqrt(-2 * Math.log(1 - this.rand() * 0.9999)) * Math.cos(2 * Math.PI * this.rand());
        const e = clamp(q.e + (Delta * z) / Math.SQRT2, this.e0 + 0.01, this.e0 + 2 * SPAN - 0.01), b = Math.min(NK - 1, Math.floor(((e - this.e0) / (2 * SPAN)) * NK)), x = this.X(e);
        this.fl.spawn([this.nb[i][0], GY + 0.5, 0.2], [x, KY + 0.15 + (KH * this.kh[b]) / this.kmx, 0.3], 0.6, t, 0.75, C.neutron, 1.9);
      }
    }
    this.fl.update(t);
  },
  rand() { this.r = (this.r * 16807) % 2147483647; return this.r / 2147483647; },
};
export default scene3;
