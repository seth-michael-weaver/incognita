import { THREE, C, HEX, clamp, lerp, SMALL, REDUCED, glowSprite, Pool } from '../engine.js?v=1c56e83d';
import { calc, log10, D0, gnAt, grid, resW, INK, SOFT, FAINT, PHOT, HFW, put, lab, dlab, segs, backed, Ribbon, Fill, chartFrame, _m, _q, _s, _v, _c } from './common.js?v=1c56e83d';

// ================================================================ step 5: resolved, unresolved, smooth
// A log-log chart read straight on, 2 eV to 6 keV: capture as an instrument sees it (yellow), the ladder broadened by a
// resolution width that grows as E^(3/2) (the slider scales it), and the Hauser-Feshbach average with fluctuations
// (dashed). Three tinted glass zones stand in the chart: resolved (each peak stands alone), unresolved (the peaks merge into
// a fluctuating band), averaged (smooth). The first border is where the resolution width reaches a third of the level
// spacing D0, as in 2D; the second is four times that energy. Below, the reason the resolution worsens with energy: a
// pulse of neutrons races down a time-of-flight path, fast ones arriving first.
const E0 = 2, E1 = 6000, X0 = -13, X1 = 13, Y0 = -1.2, Y1 = 10.8, DL = -1, DH = 4, TY = Y0 - 5.4, NPT = 4200;
const X = (e) => X0 + ((X1 - X0) * log10(e / E0)) / log10(E1 / E0);
const Ev = (x) => E0 * Math.pow(E1 / E0, (x - X0) / (X1 - X0));
const Y = (s) => Y0 + ((Y1 - Y0) * (clamp(log10(Math.max(s, 1e-9)), DL, DH + 0.2) - DL)) / (DH - DL);
const ZC = [0x3fb6ff, 0xa98bff, HFW], ZN = ['resolved', 'unresolved', 'averaged'];
const endRes = (s) => { let er = E1; for (let e = E0; e < E1; e *= 1.02) if (resW(e, s) > D0 / 3) { er = e; break; } return er; };
const fE = (e) => (e < 1000 ? `${e.toFixed(0)} eV` : `${(e / 1000).toFixed(1)} keV`);

const scene5 = {
  cam: SMALL ? [[0.2, 2.4, 38.5], [-0.8, 1.4, 0]] : [[1.0, 3.4, 36.5], [-1.2, 1.5, 0]],
  build(g) {
    this.g = g; this.key = ''; this.tLast = -9; this.xs = new Float64Array(NPT); this.ys = new Float64Array(NPT);
    const yt = []; for (let d = DL; d <= DH; d++) yt.push([Y(Math.pow(10, d)), d === -1 ? '0.1 b' : d === 0 ? '1 b' : d === 1 ? '10 b' : d === 2 ? '100 b' : d === 3 ? '1000 b' : '10 000 b']);
    chartFrame(g, { x0: X0, x1: X1, y0: Y0, y1: Y1, yt, xt: [[X(10), '10 eV'], [X(100), '100 eV'], [X(1000), '1 keV']], ytitle: 'capture as measured, barns (log scale)', xtitle: 'neutron energy (log scale) →', size: 0.72 });
    // the three zones: tinted glass volumes, their names at the top
    this.zone = ZC.map((c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, Y1 - Y0, 1.6), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.045, depthWrite: false })); m.position.set(0, (Y0 + Y1) / 2, 0.1); m.renderOrder = -1; g.add(m); return m; });
    this.wall = [0, 1].map((i) => { const l = segs([[[0, Y0, 0.9], [0, Y1, 0.9]], [[0, Y0, -0.7], [0, Y1, -0.7]], [[0, Y1, -0.7], [0, Y1, 0.9]]], ZC[i + 1], 0.7); g.add(l); return l; });
    this.zl = ZC.map((c, i) => dlab(g, 0, Y1 - 0.55, 0.9, { size: 0.86, anchor: 'center', color: HEX(c), weight: 700 }).set(ZN[i]));
    // the curves
    this.fill = new Fill(g, NPT, C.photon, 0.1, -0.05);
    this.rCap = new Ribbon(g, NPT, 0.07, C.photon, { z: 0.02 });
    const hx = [], hy = []; for (let i = 0; i <= 60; i++) { const e = E0 * Math.pow(E1 / E0, i / 60); hx.push(X(e)); hy.push(Y(calc().hfCap(e).W)); }
    new Ribbon(g, 3000, 0.09, HFW, { z: 0.06, dash: 0.45, gap: 0.3 }).set(hx, hy);
    backed(g, lab(g, 'dashed: Hauser–Feshbach with fluctuations', X0 + 0.4, Y(calc().hfCap(2.2).W) + 0.75, 1.0, { size: 0.68, anchor: 'left', color: '#a9bbff', weight: 600 }), 0.9);
    this.lEnd = dlab(g, 0, Y0 - 2.75, 0.3, { size: SMALL ? 0.86 : 0.95, anchor: 'center', color: INK, weight: 600, serif: true });
    // the time-of-flight path
    const fx0 = -11.5, fx1 = 11.5; this.fx = [fx0, fx1];
    g.add(segs([[[fx0, TY, 0.5], [fx1, TY, 0.5]]], C.soft, 0.45));
    this.src = put(glowSprite(C.warm, 2.6, 0.6), fx0 - 0.5, TY, 0.5); g.add(this.src);
    const det = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.6, 1.2), new THREE.MeshStandardMaterial({ color: 0x33415f, emissive: C.cool, emissiveIntensity: 0.3, roughness: 0.4 })); det.position.set(fx1 + 0.5, TY, 0.5); g.add(det);
    lab(g, 'pulsed source', fx0 - 0.5, TY + 1.15, 0.5, { size: 0.66, anchor: 'center', color: SOFT });
    lab(g, 'detector', fx1 + 0.5, TY + 1.35, 0.5, { size: 0.66, anchor: 'center', color: SOFT });
    lab(g, 'time of flight: the arrival time measures the energy', 0, TY - 1.15, 0.5, { size: 0.74, anchor: 'center', color: SOFT });
    this.nn = new Pool(g, 14, 0.2);
    this.hit = put(new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0, Y1 - Y0), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false })), 0, (Y0 + Y1) / 2, 1.0); g.add(this.hit);
    this.pickables = [this.hit];
  },
  compute(S, force) {
    const res = S.target.res != null ? S.target.res : S.res, key = `${res.toFixed(2)}|${S.seed}`; if (key === this.key) return;
    if (!force && S.time - this.tLast < 0.25) return;   // a ladder of 300 levels on ~3700 points: not every frame while a slider moves
    this.key = key; this.tLast = S.time; this.rv = res;
    const { slbw } = calc(), lad = S.lad, xs = grid(lad, E0, E1, 600, (q) => Math.max(gnAt(q, q.e) + q.gg, resW(q.e, res))), n = Math.min(NPT, xs.length);
    for (let i = 0; i < n; i++) { const e = xs[i]; this.xs[i] = X(e); this.ys[i] = Y(slbw(lad, e, resW(e, res)).cap); }
    this.rCap.set(this.xs, this.ys, n); this.fill.set(this.xs, this.ys, n, Y0);
    const er = endRes(res), eu = Math.min(E1, er * 4), xr = X(er), xu = X(eu), b = [[X0, xr], [xr, xu], [xu, X1]];
    b.forEach(([a, c], i) => { const w = c - a; this.zone[i].visible = w > 0.02; this.zone[i].scale.x = Math.max(0.01, w); this.zone[i].position.x = (a + c) / 2; const wide = w > (i === 1 ? 4.2 : 3.4); this.zl[i].visible = wide || (i === 2 && w > 0.3);
      // a narrow last zone gets its name just above the chart's top right corner
      if (i === 2 && !wide) { this.zl[i].center.set(1, 0.5); this.zl[i].position.set(X1, Y1 + 0.45, 0.9); } else { this.zl[i].center.set(0.5, 0.5); this.zl[i].position.set((a + c) / 2, Y1 - 0.55, 0.9); } });
    this.wall[0].position.x = xr; this.wall[1].position.x = xu; this.wall[0].visible = er < E1; this.wall[1].visible = eu < E1;
    this.lEnd.set(`resolution reaches D₀/3 at ${fE(er)}`); this.er = er;
  },
  frame(S, dt) {
    this.compute(S, dt <= 0 || !this.key);
    // a pulse of neutrons: the fast ones (high energy) arrive first
    const [fx0, fx1] = this.fx, per = 2.4, t = REDUCED ? 0.55 : (((S.time % per) + per) % per) / per; this.nn.begin();
    for (let i = 0; i < 12; i++) { const v = 0.35 + 0.65 * ((i * 0.6180339) % 1), u = Math.min(1, t * v * 1.6), x = fx0 + (fx1 - fx0) * u; this.nn.add(x, TY + 0.05 + ((i % 3) - 1) * 0.28, 0.5, C.neutron, 1, u >= 1 ? 0.45 : 1.4); }
    this.nn.end(); this.src.material.opacity = 0.25 + 0.6 * Math.max(0, 1 - t * 6);
  },
  tip(hit, S) {
    if (!hit || hit.object !== this.hit) return '';
    const p = this.g.worldToLocal(hit.point.clone()), e = Ev(clamp(p.x, X0, X1)), w = resW(e, this.rv || 1), er = this.er || E1;
    const z = e < er ? 'resolved: each peak stands alone' : e < er * 4 ? 'unresolved: the peaks merge into a band' : 'averaged: smooth';
    return `<b>${e < 1000 ? e.toFixed(1) + ' eV' : (e / 1000).toFixed(2) + ' keV'}</b><br>resolution width ${w < 1 ? (w * 1000).toFixed(0) + ' meV' : w.toFixed(1) + ' eV'}; level spacing D₀ = ${D0} eV<br>${z}`;
  },
};
export default scene5;
