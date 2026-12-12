import { THREE, C, HEX, SMALL, REDUCED, clamp, lerp, label, dynLabel, line, dashed, setLine } from '../engine.js?v=ad7d4343';
import { INK, SOFT, FAINT, WARM, NEU, SEP, put, makeWells, tag, Balls, Rings, kindCol, STAGES, ESPAN, NCOL, colOf, land, startRun } from './common.js?v=ad7d4343';

// ================================================================ step 4: the pre-equilibrium spectrum
// Small tanks stand back in the upper right and run one reaction every 35 ms (the 2D sampler, 300 reactions). Each
// escaping neutron leaves the neutron tank and arcs forward through the air onto the pile in front, in the column of its
// energy: slow on the left, fast on the right. Its colour says when it left: deep orange at stage 3, paler later, blue for evaporation.
// The pile faces you square on, with an energy axis in MeV and a dashed line at the maximum energy.
const SC = 0.42, WX = 12.4, WY = 6.4, WZ = -5, CX0 = -3, CX1 = 20, YB = 0, YT = 11.5;
const COLW = (CX1 - CX0) / NCOL, RB = Math.min(COLW * 0.42, 0.3);
const X = (e) => CX0 + ((CX1 - CX0) * e) / ESPAN;
const PALE = new THREE.Color(0xf2dcc4), STC = {}, YMAX = 5.8;   // the max-energy line stops below the tanks
STC[0] = C.neutron; STAGES.forEach((s, i) => { STC[s] = new THREE.Color(C.warm).lerp(PALE, [0, 0.42, 0.68, 0.88][i]).multiplyScalar([1, 0.92, 0.85, 0.78][i]).getHex(); });
const tail = {
  cam: SMALL ? [[8.5, 8, 38], [8.3, 5, 0]] : [[9.5, 8.5, 31.5], [8.4, 5.1, 0]],
  build(g) {
    const W = (this.W = makeWells(g, { ls: 1 / SC, sideLabels: false }));
    W.root.scale.setScalar(SC); W.root.position.set(WX, WY, WZ);
    this.wb = new Balls(W.root, 8, 0.5); this.wr = new Rings(W.root, 6, 0.44, 0.09);
    g.add(put(tag({ size: 0.66, anchor: 'left', color: INK, weight: 500 }), WX + W.x0('p') * SC + 0.1, WY + W.yF * SC - 0.4, WZ + W.WD * SC).set('Fermi surface'));
    g.add(put(tag({ size: 0.66, anchor: 'left', color: SOFT, weight: 500 }), WX + W.x0('p') * SC + 0.1, WY + W.yFree * SC + 0.4, WZ + W.WD * SC).set('free'));
    this.lStage = put(tag({ size: 0.82, anchor: 'center', weight: 600 }), WX, WY + W.yTop * SC + 0.9, WZ); g.add(this.lStage);
    // the pile, the flying neutrons and the fading previous batch
    this.pile = new Balls(g, 300, RB); this.old = new Balls(g, 300, RB, { transparent: true }); this.fly = new Balls(g, 64, RB * 1.25, { lit: false });
    // the energy axis
    g.add(line([[CX0 - 0.3, YB - 0.02, 0], [CX1 + 0.2, YB - 0.02, 0]], C.soft, 0.8));
    const tk = [];
    for (let e = 0; e <= 60; e += 10) { tk.push(X(e), YB, 0, X(e), YB - 0.3, 0); g.add(put(label(String(e), { size: 0.7, anchor: 'center', color: SOFT }), X(e), YB - 0.8, 0)); }
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(tk, 3)); g.add(new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ color: C.soft })));
    g.add(put(label('← slow', { size: 0.74, anchor: 'left', color: FAINT }), CX0, YB - 3.0, 0));
    g.add(put(label('fast →', { size: 0.74, anchor: 'right', color: FAINT }), CX1, YB - 3.0, 0));
    g.add(put(label('energy of the neutron that comes out (MeV)', { size: 0.78, anchor: 'center', color: SOFT }), (CX0 + CX1) / 2, YB - 3.0, 0));
    // the height of a column: how many neutrons came out at that energy (read sideways, up the left edge; the arrow turns to point up)
    const yl = put(label('how many neutrons →', { size: 0.74, anchor: 'center', color: SOFT }), CX0 - 1.0, YB + 3.6, 0); yl.material.rotation = Math.PI / 2; g.add(yl);
    // the maximum energy: a dashed line up through the chart, its value under the axis
    this.maxL = dashed([[0, YB, -0.1], [0, YMAX, -0.1]], C.ink, 0.3, 0.25, 0.55); g.add(this.maxL);
    this.lMax = tag({ size: 0.74, anchor: 'center', color: INK, weight: 600 }); g.add(this.lMax);
    // legend chips in exactly the pile's colours
    let lx = CX0; const ly = YB - 4.2, l0 = put(label('neutron left at:', { size: 0.74, anchor: 'left', color: SOFT }), lx, ly, 0); g.add(l0); lx += l0.scale.x + 0.3;
    const chipG = new THREE.SphereGeometry(RB * 1.1, 16, 12);
    [[3, 'stage 3'], [5, '5'], [7, '7'], [9, '9'], [0, 'evaporation']].forEach(([st, nm]) => {
      const m = new THREE.Mesh(chipG, new THREE.MeshStandardMaterial({ color: STC[st], roughness: 0.35 })); m.position.set(lx + RB, ly, 0); g.add(m); lx += RB * 2 + 0.15;
      const l = put(label(nm, { size: 0.74, anchor: 'left', color: SOFT }), lx, ly, 0); g.add(l); lx += l.scale.x + 0.35;
    });
    this.lSum = put(dynLabel({ size: 0.95, anchor: 'center', color: INK, weight: 600, serif: true }), (CX0 + CX1) / 2, YB - 5.45, 0); g.add(this.lSum);
    this.lastE = null; this.lastT = 0; this.maxE = -1;
    this.pickables = [this.pile.m];
  },
  enter(S) { S.to('E', 20); startRun(S, 20, 150); S.runE = 20; this.lastE = 20; this.lastT = S.time; },
  frame(S, dt) {
    const W = this.W, t = S.time;
    if (!S.run) startRun(S, 20, 150);
    const tE = S.target.E; if (tE !== this.lastE) { this.lastE = tE; this.lastT = t; }
    if (Math.abs(tE - S.run.E) > 0.01 && (REDUCED || t - this.lastT > 0.45)) startRun(S, tE, 0);
    const run = S.run;
    // launches: one reaction every 35 ms (all at once with reduced motion)
    if (REDUCED) { while (run.next < run.evs.length) { const ev = run.evs[run.next++]; land(run, ev); run.last = ev; } run.fly.length = 0; }
    while (run.next < run.evs.length && t >= run.tNext) {
      const ev = run.evs[run.next++]; run.tNext += 0.035; run.last = ev;
      const sx = W.at('n', 0.3 + 0.4 * Math.random()), sy = clamp(W.Y(SEP + ev.e), W.yFree + 0.4, W.yTop - 0.5);
      run.fly.push({ ev, t0: t, sx: WX + sx * SC, sy: WY + sy * SC, sz: WZ + 0.5 * SC });
    }
    let mx = 1; for (let k = 0; k < NCOL; k++) mx = Math.max(mx, run.counts[k]);
    const unit = Math.min(2 * RB * 0.95, (YT - YB) / mx), cx = (k) => CX0 + (k + 0.5) * COLW;
    // the pile
    this.pile.begin();
    for (let k = 0; k < NCOL; k++) { const col = run.cols[k]; for (let i = 0; i < col.length; i++) this.pile.add(cx(k), YB + RB + i * unit, 0, STC[col[i]]); }
    this.pile.end();
    // the previous batch fades out where it stood
    const ff = run.fadeFrom; let fa = 0;
    if (ff) { fa = REDUCED ? 0 : 1 - clamp((t - ff.t) / 1.5, 0, 1); if (fa <= 0) run.fadeFrom = null; }
    this.old.begin();
    if (fa > 0) { let m2 = 1; ff.counts.forEach((v) => (m2 = Math.max(m2, v))); const u2 = Math.min(2 * RB * 0.95, (YT - YB) / m2); ff.cols.forEach((col, k) => col.forEach((st, i) => this.old.add(cx(k), YB + RB + i * u2, -0.35, STC[st]))); }
    this.old.end(); this.old.mat.opacity = 0.45 * fa;
    // the flights: an arc up and towards you, landing on top of its column
    this.fly.begin();
    for (let i = run.fly.length - 1; i >= 0; i--) {
      const f = run.fly[i], u = clamp((t - f.t0) / 0.9, 0, 1), k = colOf(f.ev.e), tx = cx(k), ty = YB + RB + run.counts[k] * unit, s = Math.sin(u * Math.PI);
      this.fly.add(lerp(f.sx, tx, u), lerp(f.sy, ty, u) + s * 2.4, lerp(f.sz, 0, u) + s * 3.2, STC[f.ev.stage], 1, 1.1);
      if (u >= 1) { land(run, f.ev); run.fly.splice(i, 1); }
    }
    this.fly.end();
    // the tanks show the latest chain: its particles above the surface and its holes
    W.tick(t); W.holes.clear(); this.wb.begin(); this.wr.begin();
    if (run.last) {
      const n = run.last.stage || 9, p = (n + 1) / 2, h = (n - 1) / 2;
      for (let i = 1; i < p; i++) { const k = i % 2 ? 'p' : 'n'; this.wb.add(W.at(k, 0.25 + 0.5 * ((i * 0.37) % 1)), W.yF + (W.yFree - W.yF) * (0.15 + 0.5 * Math.pow(0.75, i)), 0.5, kindCol(k)); }
      for (let i = 0; i < h; i++) { const k = i % 2 ? 'n' : 'p', j = (i * 2 + 1) % 3, r = W.NR - 1 - Math.floor(i / 2); W.holes.add(W.key(k, r, j)); this.wr.add(W.sx(k, j), W.sy(r), W.ZS[0] + 0.05, kindCol(k)); }
      this.lStage.visible = true; this.lStage.set(run.last.stage ? `stage ${run.last.stage}` : 'chain over: compound', run.last.stage ? WARM : NEU);
    } else this.lStage.visible = false;
    this.wb.end(); this.wr.end();
    // the maximum energy and the tally
    if (run.E !== this.maxE) {
      this.maxE = run.E; const xm = X(run.E); setLine(this.maxL, [[xm, YB, -0.1], [xm, YMAX, -0.1]]);
      this.lMax.set(`max ${run.E.toFixed(0)} MeV`); this.lMax.position.set(clamp(xm, CX0 + 1.6, CX1 - 1.6), YB - 1.85, 0);
    }
    let fast = 0, tot = 0; for (let k = 0; k < NCOL; k++) { const col = run.cols[k]; tot += col.length; for (let i = 0; i < col.length; i++) if (col[i] > 0) fast++; }
    this.lSum.set(`${tot} of 300 landed (one ball each) · ${fast} left during the chain`);
  },
  tip(hit, S) {
    if (!hit || hit.object !== this.pile.m || !S.run) return '';
    // which column was hit: its energy range and count
    const p = hit.point.clone(); hit.object.parent.worldToLocal(p); const k = clamp(Math.floor((p.x - CX0) / COLW), 0, NCOL - 1);
    const lo = (k * ESPAN) / NCOL, hi = ((k + 1) * ESPAN) / NCOL, n = S.run.counts[k];
    return `<b>${lo.toFixed(1)}–${hi.toFixed(1)} MeV</b><br>${n} neutron${n === 1 ? '' : 's'} came out with this energy.`;
  },
};
export default tail;
