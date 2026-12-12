import { THREE, C, clamp, lerp, SMALL, REDUCED, label, dynLabel, glowSprite, Pool, packNucleons, protonSet, nucleonMesh } from '../engine.js?v=1c56e83d';
import { BLUE, FAINT, INK, ORANGE, PURPLE, RED, SOFT, KD, Z, SUMS, sumsStep, allWaves, kOf, log10, put, Ribbon, Fill, rod, card, segs, _m, _c } from './common.js?v=1c56e83d';

// ================================================================ step 5: the cross sections
// Left: the 2D page's chart, straight on: total (blue, shaded), reaction (red), shape elastic (purple, dashed) against
// energy, 0.2 to 50 MeV on a log scale, computed here by summing the partial waves (the curves fill in as the sums are
// done). The orange line is the energy you set, with the three values.
// Right: the same three numbers as areas, the way a cross section is an area: the red disc is the reaction cross section,
// the purple ring around it shape elastic, and the blue edge the total (= the two together). In the middle, the iron-56
// nucleus to the same scale, and under it the neutron's wavelength, also to scale: the broad maxima of the total are the
// nucleus's size seen against this wavelength.
const X0 = -9.5, X1 = 7.5, KY = 1.25, LO = -0.7, HI = -2 + 3.7;
const X = (lg) => lerp(X0, X1, (lg - LO) / (HI - LO)), Y = (b) => b * KY, YMAX = 8;
const AX = 11.9, AY = 6.6, KS = 0.17, DN = 6;   // DN: drawing points per computed point (straight lines between them)              // the areas: centre, and units per fm
const rOf = (b) => Math.sqrt((Math.max(b, 0) * 100) / Math.PI) * KS;
const WAVE_W = 4.6, NW = 120;

const sums = {
  cam: SMALL ? [[1.85, 6.1, 31.4], [2.4, 4.6, 0]] : [[4.3, 6.6, 30], [2.9, 4.5, 0]],
  build(g, S) {
    this.g = g; this.key = ''; this.drawn = -1; this.pickables = [];
    // ---- the chart
    g.add(card(X0 - 2.2, -1.9, X1 + 0.7, Y(YMAX) + (SMALL ? 2.3 : 2.0), -0.1, 0.6));
    const gl = [];
    [0, 2, 4, 6, 8].forEach((b) => { gl.push([X0, Y(b), 0, X1, Y(b), 0]); g.add(put(label(`${b} b`, { size: 0.74, anchor: 'right', color: FAINT }), X0 - 0.25, Y(b), 0)); });
    [[log10(0.3), '300 keV'], [0, '1 MeV'], [1, '10 MeV']].forEach(([d, t]) => { gl.push([X(d), -0.2, 0, X(d), 0, 0]); g.add(put(label(t, { size: 0.74, anchor: 'center', color: FAINT }), X(d), -0.65, 0)); });
    [0.5, 2, 3, 5, 20, 30, 50].forEach((e) => gl.push([X(log10(e)), -0.12, 0, X(log10(e)), 0, 0]));
    g.add(segs(gl, C.soft, 0.3));
    g.add(put(label('neutron energy', { size: 0.72, anchor: 'center', color: FAINT }), (X0 + X1) / 2, -1.35, 0));
    g.add(put(label('n + ⁵⁶Fe, KD03, computed here', { size: 0.74, anchor: 'left', color: SOFT }), X0, Y(YMAX) + (SMALL ? 1.6 : 1.3), 0));   // above the energy read-out, which can run under it
    const NN = SUMS.n * DN; this.xy = { sT: new Float32Array(NN * 2), sR: new Float32Array(NN * 2), sE: new Float32Array(NN * 2) };
    this.tFill = new Fill(NN, C.neutron, 0.07, 0.0); this.tLine = new Ribbon(NN, C.neutron, 0.14, { z: 0.02 });
    this.rLine = new Ribbon(NN, C.proton, 0.13, { z: 0.03 }); this.eLine = new Ribbon(NN, C.alpha, 0.11, { z: 0.04, dash: 0.3, gap: 0.2 });
    [this.tFill, this.tLine, this.rLine, this.eLine].forEach((r) => g.add(r.mesh));
    this.mark = rod(0, 0, 0, Y(YMAX), 0.06, C.warm, 0.85, 0.05); g.add(this.mark);
    this.dots = new Pool(g, 3, 0.2); this.glows = [C.neutron, C.proton, C.alpha].map((c) => { const s = glowSprite(c, 1.5, 0.5); g.add(s); return s; });
    this.lab = [['total', BLUE], ['reaction', RED], ['shape elastic', PURPLE]].map(([nm, hx]) => ['left', 'right'].map((an) => { const l = dynLabel({ size: 0.84, anchor: an, weight: 700, color: hx }); l.userData.nm = nm; g.add(l); return l; }));
    this.lE = put(dynLabel({ size: 0.78, anchor: 'center', weight: 700, color: ORANGE }), 0, Y(YMAX) + 0.45, 0.1); g.add(this.lE);
    this.chart = card(X0, 0, X1, Y(YMAX), -0.08, 0.01); this.chart.userData.k = 'chart'; g.add(this.chart); this.pickables.push(this.chart);
    // ---- the areas
    const ag = (this.ag = new THREE.Group()); ag.position.set(AX, AY, 0); g.add(ag);
    this.dTot = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 96), new THREE.MeshBasicMaterial({ color: C.neutron, side: THREE.DoubleSide }));
    this.dEl = new THREE.Mesh(new THREE.CircleGeometry(1, 96), new THREE.MeshBasicMaterial({ color: C.alpha, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }));
    this.dR = new THREE.Mesh(new THREE.CircleGeometry(1, 96), new THREE.MeshBasicMaterial({ color: C.proton, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false }));
    this.dEl.position.z = 0; this.dR.position.z = 0.02; this.dTot.position.z = 0.04; this.dEl.renderOrder = 1; this.dR.renderOrder = 2; this.dTot.renderOrder = 3;
    this.dEl.userData.k = 'area'; this.dR.userData.k = 'area'; ag.add(this.dEl, this.dR, this.dTot); this.pickables.push(this.dR, this.dEl);
    // the nucleus, to scale (56 nucleons packed in R = 1.16 A^1/3 units, shrunk to its radius in fm times KS)
    const pk = packNucleons(56, 23), isP = protonSet(pk, 56, Z), nm = nucleonMesh(56, 0.78);
    pk.P.forEach((p, i) => { nm.setMatrixAt(i, _m.makeTranslation(p.x, p.y, p.z)); nm.setColorAt(i, _c.set(isP(i) ? C.proton : C.neutron)); });
    nm.instanceColor.needsUpdate = true; nm.scale.setScalar((KD.RV * KS) / (pk.R + 0.4)); nm.position.z = 0.9; nm.userData.k = 'nuc'; ag.add(nm); this.nuc = nm; this.pickables.push(nm);
    ag.add(put(glowSprite(C.warm, 1.6, 0.25), 0, 0, 0.6));
    this.wave = new Ribbon(NW, C.neutron, 0.08, { z: 0.05 }); this.wave.mesh.position.set(0, -5.75, 0); ag.add(this.wave.mesh); this.wxy = new Float32Array(NW * 2);
    ag.add(put(rod(-WAVE_W / 2, 0, WAVE_W / 2, 0, 0.025, C.faint, 0.6), 0, -5.75, 0));
    g.add(put(label('the same three, as areas', { size: 0.74, anchor: 'center', color: SOFT, weight: 600 }), AX, AY + 3.0, 0));
    this.aL = [[BLUE, 3.15], [PURPLE, 3.95], [RED, 4.75]].map(([hx, dy]) => { const l = put(dynLabel({ size: 0.72, anchor: 'center', weight: 600, color: hx }), AX, AY - dy, 0); g.add(l); return l; });
    this.lWave = put(dynLabel({ size: 0.7, anchor: 'center', weight: 600, color: BLUE }), AX, AY - 6.55, 0); g.add(this.lWave);
    g.add(put(label('middle: iron-56, same scale', { size: 0.66, anchor: 'center', color: FAINT }), AX, AY - 7.3, 0));
  },
  frame(S, dt) {
    // the sums, a few energies a frame (the first visit), then the curves
    const done = sumsStep(dt > 0 ? 2 : 57), n = SUMS.pts.length;
    if (n !== this.drawn) {
      this.drawn = n; let m = 0; const P = SUMS.pts, xy = this.xy;
      const put1 = (lg, a, b, c) => { xy.sT[2 * m] = xy.sR[2 * m] = xy.sE[2 * m] = X(lg); xy.sT[2 * m + 1] = Y(Math.min(a, YMAX)); xy.sR[2 * m + 1] = Y(Math.min(b, YMAX)); xy.sE[2 * m + 1] = Y(Math.min(c, YMAX)); m++; };
      for (let i = 0; i < n; i++) {
        const p = P[i]; if (p.lg < LO - 1e-9) continue; const q = P[i + 1];
        if (!q || i + 1 >= n) { put1(p.lg, p.sT, p.sR, p.sE); continue; }
        for (let k = 0; k < DN; k++) { const f = k / DN; put1(lerp(p.lg, q.lg, f), lerp(p.sT, q.sT, f), lerp(p.sR, q.sR, f), lerp(p.sE, q.sE, f)); }   // the same straight segments, finer, so the dashes are even
      }
      this.tFill.set(xy.sT, m, 0); this.tLine.set(xy.sT, m); this.rLine.set(xy.sR, m); this.eLine.set(xy.sE, m);
    }
    // the energy you set
    const E = clamp(S.E, 0.2, 50), key = E.toFixed(2); if (this.key !== key) { this.key = key; this.a = allWaves(E); }
    const a = this.a, x = X(log10(E)); this.mark.position.x = x;
    const v = [a.sT, a.sR, a.sE], col = [C.neutron, C.proton, C.alpha]; this.dots.begin();
    v.forEach((b, i) => { const y = Y(Math.min(b, YMAX)); this.dots.add(x, y, 0.1, col[i], 1, 1.5); this.glows[i].position.set(x, y, 0.1); this.glows[i].material.opacity = 0.45 + (REDUCED ? 0 : 0.12 * Math.sin(S.time * 3)); });
    this.dots.end();
    // the three values on one side of the line, pushed apart so they never overlap
    const left = x > 0, ys = v.map((b, i) => ({ i, y: Y(Math.min(b, YMAX)) + (i === 0 ? 0.55 : i === 1 ? -0.55 : 0) }));
    ys.sort((p, q) => p.y - q.y); for (let k = 1; k < 3; k++) ys[k].y = Math.max(ys[k].y, ys[k - 1].y + 0.95);
    if (ys[2].y > Y(YMAX) - 0.2) { const sh = ys[2].y - (Y(YMAX) - 0.2); ys.forEach((p) => (p.y -= sh)); }
    ys.forEach((p) => { const [lL, lR] = this.lab[p.i], l = left ? lR : lL; lL.visible = !left; lR.visible = left; l.set(`${l.userData.nm} ${v[p.i].toFixed(2)} b`); l.position.set(x + (left ? -0.35 : 0.35), p.y, 0.15); });
    this.lE.set(`${E.toFixed(1)} MeV`); this.lE.position.x = x;
    // the areas
    const rT = rOf(a.sT), rR = rOf(a.sR); this.dTot.scale.setScalar(rT); this.dEl.scale.setScalar(rT); this.dR.scale.setScalar(Math.max(rR, 0.001));
    this.aL[0].set(`blue edge: total ${a.sT.toFixed(2)} b`); this.aL[1].set(`purple ring: shape elastic`); this.aL[2].set(`red disc: reaction`);
    if (!REDUCED) this.nuc.rotation.y = S.time * 0.4;
    const lam = (2 * Math.PI) / kOf(E), kw = (2 * Math.PI) / (lam * KS), ph = REDUCED ? 0 : S.time * 3;
    for (let i = 0; i < NW; i++) { const xx = -WAVE_W / 2 + (WAVE_W * i) / (NW - 1); this.wxy[2 * i] = xx; this.wxy[2 * i + 1] = 0.42 * Math.sin(kw * xx - ph); }
    this.wave.set(this.wxy, NW); this.lWave.set(`neutron wavelength ${lam < 10 ? lam.toFixed(1) : lam.toFixed(0)} fm`);
  },
  tip(hit) {
    if (!hit) return ''; const k = hit.object.userData.k;
    if (k === 'area') return '<b>Cross sections are areas</b><br>1 barn = 100 fm². The red disc is the reaction cross section, the purple ring shape elastic; together they make the total.';
    if (k === 'nuc') return '<b>The iron-56 nucleus</b><br>Drawn at the same scale as the areas: radius about 4.6 fm.';
    if (k === 'chart') return '<b>Summing the partial waves</b><br>Each point is a sum over all l and j at that energy, as in the formulas on the left.';
    return '';
  },
};
export default sums;
