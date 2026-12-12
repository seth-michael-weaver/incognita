import { THREE, C, clamp, SMALL, REDUCED, glowSprite, ball } from '../engine.js?v=1c56e83d';
import { calc, log10, INK, SOFT, FAINT, WARM, PHOT, HFW, HFN, put, lab, dlab, segs, backed, Ribbon, chartFrame, _m, _q, _s, _v, _c } from './common.js?v=1c56e83d';

// ================================================================ step 4: the average is Hauser-Feshbach
// A log-log chart read straight on: average capture against energy, with the two Hauser-Feshbach lines (grey dashed: the
// product of averages, no correction; lavender: with the width-fluctuation correction). Under it, the ladder: one yellow
// spike per level, its height the area of its capture peak. A warm glass window, "win" levels wide, glides along the
// ladder; the average of the peaks inside it (their areas over the window's energy span, as in 2D) is the warm ball on
// the chart, and the beads it leaves behind are its trace. Earlier sweeps (and earlier ladders) stay as fainter beads,
// so the sweeps pile up into a band around the lower line: a narrow window scatters, a wide one settles on it.
const X0 = -13, X1 = 13, Y0 = 0, Y1 = 10, SL = 0.3, SH = 300, E0 = 5, LY = -4.3, NL = 4, CAP = 2400;
const Y = (s) => Y0 + ((Y1 - Y0) * (log10(clamp(s, SL, SH)) - log10(SL))) / log10(SH / SL);

const scene4 = {
  cam: SMALL ? [[0.6, 3.4, 37], [-0.8, 1.3, 0]] : [[1.4, 3.8, 35.5], [-1.0, 1.4, 0]],
  build(g, S) {
    const lad = S.lad; this.EM = lad[lad.length - 1].e; this.ladK = null; this.N = -1; this.cur = []; this.hist = []; this.lastI0 = -1; this.lastX = -1e9;
    const yt = [0.3, 1, 3, 10, 30, 100, 300].map((s) => [Y(s), `${s} b`]), xt = [10, 100, 1000].filter((e) => e < this.EM).map((e) => [this.X(e), e === 10 ? '10 eV' : e === 100 ? '100 eV' : '1 keV']);
    chartFrame(g, { x0: X0, x1: X1, y0: Y0, y1: Y1, yt, xt, ytitle: 'average capture cross section, barns (log scale)', xtitle: 'neutron energy (log scale) →', size: 0.72 });
    // the Hauser-Feshbach lines
    const n = 80, hx = [], hn = [], hw = []; for (let i = 0; i <= n; i++) { const e = E0 * Math.pow(this.EM / E0, i / n), h = calc().hfCap(e); hx.push(this.X(e)); hn.push(Y(h.noW)); hw.push(Y(h.W)); }
    new Ribbon(g, 3000, 0.07, HFN, { z: 0.3, dash: 0.4, gap: 0.28, opacity: 0.9 }).set(hx, hn);
    new Ribbon(g, n + 2, 0.12, HFW, { z: 0.32, bright: 1.05 }).set(hx, hw);
    const eL = 9, hL = calc().hfCap(eL);
    backed(g, lab(g, 'Hauser–Feshbach, no correction', this.X(eL), Y(hL.noW) + 0.75, 0.5, { size: 0.72, anchor: 'left', color: SOFT, weight: 600 }));
    backed(g, lab(g, 'with width fluctuations', this.X(eL) - 1.0, Y(hL.W) - 2.3, 0.5, { size: 0.72, anchor: 'left', color: '#a9bbff', weight: 600 }));
    this.lBack = lab(g, 'fainter beads: earlier sweeps', X1 - 0.2, Y1 + 0.95, 0.5, { size: 0.68, anchor: 'right', color: FAINT });
    // the ladder strip
    g.add(segs([[[X0, LY, 0.3], [X1, LY, 0.3]]], C.soft, 0.7));
    const sg = new THREE.BoxGeometry(0.07, 1, 0.3); sg.translate(0, 0.5, 0);
    this.spk = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ color: new THREE.Color(C.photon).multiplyScalar(1.05) }), 320); this.spk.count = 0; g.add(this.spk);
    lab(g, 'the ladder: one spike per level, its height the area of its capture peak', X0, LY - 0.75, 0.3, { size: 0.68, anchor: 'left', color: PHOT });
    // the window
    this.win = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0.06, depthWrite: false })); g.add(this.win);
    this.winE = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: C.warm, transparent: true, opacity: 0.3 })); g.add(this.winE);
    // the traces and the moving average
    this.beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.085, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), CAP); this.beads.count = 0; this.beads.setColorAt(0, _c.set(0xffffff)); this.beads.frustumCulled = false; g.add(this.beads);
    this.dot = ball(C.warm, 0.3, 0.9); this.glow = glowSprite(C.warm, 2.2, 0.55); g.add(this.dot, this.glow);
    this.r1 = dlab(g, 0, LY - 2.0, 0.3, { size: SMALL ? 0.8 : 0.86, anchor: 'center', color: WARM, weight: 700 });
    this.r2 = dlab(g, 0, LY - 3.05, 0.3, { size: SMALL ? 0.76 : 0.8, anchor: 'center', color: INK, weight: 600 });
  },
  X(e) { return X0 + ((X1 - X0) * log10(e / E0)) / log10(this.EM / E0); },
  enter(S) { S.trace = []; S.glide = 0; this.cur = []; this.hist = []; this.lastI0 = -1; this.lastX = -1e9; },
  showLadder(S) {
    const A = calc().areaCap; let k = 0; this.ladK = S.lad;
    for (const q of S.lad) { if (q.e < E0 || q.e > this.EM || k >= 320) continue; this.spk.setMatrixAt(k++, _m.compose(_v.set(this.X(q.e), LY, 0.3), _q.identity(), _s.set(1, 0.2 + 1.9 * Math.min(1, A(q) / 4000), 1))); }
    this.spk.count = k; this.spk.instanceMatrix.needsUpdate = true; this.spk.boundingSphere = null;
  },
  push() { if (this.cur.length > 8) { this.hist.unshift(this.cur); if (this.hist.length > NL) this.hist.length = NL; } this.cur = []; this.lastX = -1e9; },
  frame(S, dt) {
    const { areaCap, hfCap } = calc(), lad = S.lad, N = Math.round(S.win);
    if (lad !== this.ladK) { if (this.ladK) this.push(); this.showLadder(S); this.lastI0 = -1; }
    if (N !== this.N) { this.N = N; this.cur = []; this.hist = []; this.lastX = -1e9; }
    const idx0 = Math.max(0, lad.findIndex((q) => q.e >= E0)), nmax = lad.length - idx0 - N;
    S.glide = (((S.glide + dt / 14) % 1) + 1) % 1;
    const i0 = Math.min(lad.length - 2, idx0 + Math.floor(S.glide * Math.max(1, nmax))), A0 = lad[i0], A1 = lad[Math.min(lad.length - 1, i0 + N)];
    if (i0 < this.lastI0) this.push(); this.lastI0 = i0;
    let ar = 0; for (let i = i0; i < Math.min(lad.length, i0 + N); i++) ar += areaCap(lad[i]);
    const span = Math.max(1e-6, A1.e - A0.e), avg = ar / span, ec = Math.sqrt(A0.e * A1.e), x = clamp(this.X(ec), X0, X1), y = Y(avg);
    if (Math.abs(x - this.lastX) > 0.07) { this.cur.push(x, y); this.lastX = x; if (this.cur.length > 1400) this.cur.splice(0, 2); }
    // the window: from the ladder up through the chart
    const xa = clamp(this.X(A0.e), X0, X1), xb = clamp(this.X(A1.e), X0, X1), w = Math.max(0.05, xb - xa), yb = LY - 0.15, h = Y1 - yb;
    this.win.position.set((xa + xb) / 2, yb + h / 2, 0.3); this.win.scale.set(w, h, 0.5); this.winE.position.copy(this.win.position); this.winE.scale.copy(this.win.scale);
    this.dot.position.set(x, y, 0.4); this.glow.position.copy(this.dot.position);
    // beads: this sweep bright, earlier ones dimmer (drawn first, so the current sweep sits on top)
    let k = 0; const warm = _c.set(C.warm);
    const put1 = (arr, z, b) => { for (let i = 0; i < arr.length && k < CAP; i += 2) { this.beads.setMatrixAt(k, _m.compose(_v.set(arr[i], arr[i + 1], z), _q.identity(), _s.setScalar(1))); this.beads.setColorAt(k, _c2.copy(warm).multiplyScalar(b)); k++; } };
    for (let j = this.hist.length - 1; j >= 0; j--) put1(this.hist[j], 0.36, 0.5 - 0.08 * j); put1(this.cur, 0.4, 1.25);
    this.beads.count = k; this.beads.instanceMatrix.needsUpdate = true; if (this.beads.instanceColor) this.beads.instanceColor.needsUpdate = true;
    this.lBack.visible = this.hist.length > 0;
    const hf = hfCap(ec);
    this.r1.set(`the window: ${N} levels around ${ec.toFixed(0)} eV, average ${avg.toFixed(2)} b`);
    this.r2.set(`Hauser–Feshbach here: ${hf.noW.toFixed(2)} b without, ${hf.W.toFixed(2)} b with the correction`);
  },
};
const _c2 = new THREE.Color();
export default scene4;
