import { THREE, C, clamp, lerp, smooth, SMALL, REDUCED, label, glowSprite, ball } from '../engine.js?v=1c56e83d';
import { INK, SOFT, FAINT, WARM, GREEN, COOL, LOG10E, MID, ctAt, ctCount, want, Fmatch, rootOf, board, Ribbon, Columns, bar, tagLabel, put, LS } from './common.js?v=1c56e83d';

// ================================================================ step 3: finding the joint from the counted levels
// Top: the counted levels as a real staircase (one block per level, as high as the number of levels below that energy,
// on a log scale); the stretch believed complete (level 2 to level 20) is green. The trial line (the constant-temperature
// count for the trial Eₓ of the slider) runs over the stairs: orange while it misses the count, green once it lies on
// the staircase. Bottom: F(Eₓ), predicted minus counted. The engine's search plays out on it, again and again: a marker
// scans the interval in 100 steps until F changes sign, then the bracket (orange) halves around the root.
const n = MID, LV = n.levels, NLV = LV.length, NCT = 110, NF = 120;
const X0 = -14, X1 = 14, Y0 = 1.4, Y1 = 10.4, GY0 = -11.6, GY1 = -4.6;
const SCAN = 0.05, BSTEP = 0.3, NBIS = 20, HOLD = 2.6;
const fmt4 = (v) => v.toFixed(4), _M = new THREE.Matrix4();

export default {
  cam: SMALL ? [[2, 2, 40], [0.6, -0.4, 0]] : [[3, 2.4, 37.5], [0.6, -0.4, 0]],
  build(g, S) {
    // ---- the staircase
    const B = (this.B = board(g, { x0: X0, x1: X1, y0: Y0, y1: Y1, xr: [0, 6], yr: [0, 2], depth: 2.2, xt: [0, 1, 2, 3, 4, 5, 6], yt: [0, 1, 2], yf: (v) => ['1', '10', '100'][v], xTitle: 'E (MeV)', title: 'number of known levels below E (log scale)', ls: 0.8 * LS }));
    this.st = new Columns(g, NLV, { depth: 2.2, y0: Y0, y1: Y1 - 3 }); this.st.begin();
    for (let i = 1; i < NLV; i++) {
      const e0 = LV[i], e1 = i < NLV - 1 ? LV[i + 1] : LV[i] + 0.4, inW = i >= n.Nlow && i < n.Ntop;
      this.st.add((B.X(e0) + B.X(e1)) / 2, B.X(e1) - B.X(e0) + 0.002, Y0, B.Y(Math.log10(i + 1)), inW ? C.fission : C.cool, inW ? 0.62 : 0.5, { i, e0, e1, inW });
    }
    this.st.end();
    // its edge as a crisp line (the 2D staircase)
    const sx = [], sy = []; for (let i = 0; i < NLV; i++) { sx.push(B.X(LV[i]), B.X(LV[i])); sy.push(i ? B.Y(Math.log10(i)) : Y0, B.Y(Math.log10(i + 1))); }
    sx.push(B.X(LV[NLV - 1] + 0.4)); sy.push(B.Y(Math.log10(NLV)));
    new Ribbon(g, 2 * NLV + 2, { color: 0xe8ecf3, width: 0.09, z: 0.06 }).set(sx, sy, sx.length);
    // the stretch taken as complete
    const xa = B.X(LV[n.Nlow]), xb = B.X(LV[n.Ntop]), yb = Y1 - 0.9;
    const br = [bar(C.fission, 0.9), bar(C.fission, 0.9), bar(C.fission, 0.9)]; br[0].setAB(xa, yb, xb, yb, 0.08); br[1].setAB(xa, yb - 0.45, xa, yb + 0.05, 0.08); br[2].setAB(xb, yb - 0.45, xb, yb + 0.05, 0.08); g.add(...br);
    g.add(put(label(SMALL ? `levels ${n.Nlow}–${n.Ntop}: complete` : `levels ${n.Nlow} to ${n.Ntop}: taken as complete`, { size: 0.8 * LS, anchor: 'center', color: GREEN, weight: 600 }), (xa + xb) / 2, yb + 0.7, 0.4));
    // the trial line and its verdict
    this.line = new Ribbon(g, NCT, { color: C.warm, width: 0.22, z: 0.2, outline: true }); this.lx = new Float32Array(NCT); this.ly = new Float32Array(NCT);
    this.cap = put(tagLabel({ size: 0.9 * LS, color: WARM }), (X0 + X1) / 2, Y0 - 2.05, 0.6); g.add(this.cap);
    if (SMALL) { this.cap2 = put(tagLabel({ size: 0.9 * LS, color: WARM }), (X0 + X1) / 2, Y0 - 3.2, 0.6); g.add(this.cap2); }
    // ---- F(Ex)
    const r = (this.r = rootOf(n, n.dW)), x1 = (this.x1 = r ? r.x1 : 3.6), x2 = 14;
    const F = (this.F = board(g, { x0: X0, x1: X1, y0: GY0, y1: GY1, xr: [x1, x2], yr: [0, 1], depth: 0.3, xt: [4, 6, 8, 10, 12, 14], yt: [], xTitle: 'Eₓ (MeV)', title: 'F(Eₓ): predicted minus counted (signed log scale)', ls: 0.8 * LS }));
    let mn = 0, mx = 0; const pts = []; for (let i = 0; i <= NF; i++) { const e = lerp(x1, x2, i / NF), f = Fmatch(n, e, n.dW); if (isFinite(f)) { pts.push([e, f]); mn = Math.min(mn, f); mx = Math.max(mx, f); } }
    const span = Math.max(Math.abs(mn), Math.abs(mx), 1); this.Yf = (f) => lerp(GY0, GY1, 0.5 + 0.5 * clamp((Math.sign(f) * Math.log1p(Math.abs(f))) / Math.log1p(span), -1, 1));
    const z0 = this.Yf(0); g.add(bar(C.soft, 0.7).setAB(X0, z0, X1, z0, 0.05, 0.05));
    g.add(put(label('F = 0', { size: 0.8 * LS, anchor: 'right', color: SOFT }), X0 - 0.45, z0, 0.3));
    // which half means what, in the two corners the curve keeps clear of (it is below zero on the left, above on the right)
    g.add(put(label('above 0: the line gives too many', { size: 0.74 * LS, anchor: 'left', color: SOFT }), X0 + 0.3, GY1 - 0.55, 0.3), put(label('below 0: too few', { size: 0.74 * LS, anchor: 'right', color: SOFT }), X1 - 0.3, GY0 + 0.55, 0.3));
    new Ribbon(g, NF + 1, { color: C.cool, width: 0.17, z: 0.1 }).set(pts.map((p) => F.X(p[0])), pts.map((p) => this.Yf(p[1])), pts.length);
    this.dot = ball(C.warm, 0.3, 0.8); g.add(this.dot);
    // names the orange ball: up and to the left of it (the curve rises, so that corner is clear); near the left edge, up and to the right
    this.dotLabR = tagLabel({ size: 0.78 * LS, color: WARM, anchor: 'right' }); this.dotLabL = tagLabel({ size: 0.78 * LS, color: WARM, anchor: 'left' }); g.add(this.dotLabR, this.dotLabL);
    // the search: scan marker and samples, the bracket, the root
    this.samp = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 10, 8), new THREE.MeshBasicMaterial({ color: 0xdfe6f2 }), 101); this.samp.count = 0; this.samp.frustumCulled = false; g.add(this.samp);
    this.scan = bar(0xdfe6f2, 0.8); g.add(this.scan);
    this.band = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0.22, depthWrite: false })); this.band.renderOrder = 2; g.add(this.band);
    this.ba = bar(C.warm, 0.95); this.bb = bar(C.warm, 0.95); g.add(this.ba, this.bb);
    this.rootB = ball(C.fission, 0.26, 0.9); this.rootG = glowSprite(C.fission, 1.9, 0.55); g.add(this.rootB, this.rootG);
    this.sLab = tagLabel({ size: 0.82 * LS, color: WARM, anchor: 'left' }); this.rLab = tagLabel({ size: 0.86 * LS, color: GREEN, anchor: 'left' }); g.add(this.sLab, this.rLab);
    if (r) { this.rootB.position.set(F.X(r.x), z0, 0.3); this.rootG.position.set(F.X(r.x), z0, 0.3); }
    this.pickables = [this.st.m, this.dot, this.rootB]; this.key = ''; this.tsamp = -1;
  },
  enter(S) { S.set('mode', 'root'); S.bis = 0; },
  frame(S, dt) {
    const B = this.B, F = this.F, Ex = clamp(S.Ex, 4.6, 14), r = this.r, key = Ex.toFixed(3);
    if (key !== this.key) {
      this.key = key; const ct = ctAt(n, Ex, n.dW), fv = Fmatch(n, Ex, n.dW), ok = Math.abs(fv) < 0.6, col = ok ? C.fission : C.warm;
      // the constant-temperature count, anchored at level N_L: N(E) = N_L + 1 + e^((E-E0)/T) - e^((E_L-E0)/T)
      const EL = LV[n.Nlow], base = n.Nlow + 1 - ctCount(ct, EL); let m = 0;
      for (let i = 0; i < NCT; i++) { const e = lerp(EL - 0.6, Math.min(6, LV[n.Ntop] + 1.5), i / (NCT - 1)), N = base + ctCount(ct, e); if (N > 0.5) { this.lx[m] = B.X(e); this.ly[m] = B.Y(Math.log10(N)); m++; } }
      this.line.mat.color.setHex(col); this.line.set(this.lx, this.ly, m, B.y0, B.y1);
      const c = ok ? GREEN : WARM, pred = (fv + want(n)).toFixed(1);
      if (SMALL) { this.cap.set(`trial Eₓ = ${Ex.toFixed(2)} MeV:`, c); this.cap2.set(`the line gives ${pred} levels for ${want(n)} counted`, c); }
      else this.cap.set(`trial Eₓ = ${Ex.toFixed(2)} MeV: the line gives ${pred} levels for ${want(n)} counted`, c);
      this.dot.material.color.setHex(col); this.dot.material.emissive.setHex(col); this.dot.position.set(F.X(Ex), this.Yf(fv), 0.35);
      const dx = F.X(Ex), dy = this.Yf(fv) + 0.75, left = dx < X0 + 4.5;
      this.dotLabR.visible = !left; this.dotLabL.visible = left;
      (left ? this.dotLabL : this.dotLabR).set('your trial Eₓ', c).position.set(dx + (left ? 0.35 : -0.35), dy, 0.7);
    }
    if (!r) return;
    // the search, on a loop: scan (one sample per 0.05 s), bisect (one halving per 0.3 s), hold
    const TS = r.i * SCAN, TB = NBIS * BSTEP, TT = TS + TB + HOLD;
    if (S.bis == null) S.bis = 0;
    S.bis = (((S.bis + dt) % TT) + TT) % TT; const t = REDUCED ? TT - 0.01 : S.bis;
    const z0 = this.Yf(0), xa0 = F.X(r.hist[0][0]);
    if (t < TS) {
      const k = Math.min(r.i, Math.floor(t / SCAN) + 1);
      if (k !== this.tsamp) { this.tsamp = k; for (let j = 0; j < k && j <= r.i; j++) { const [e, f] = r.scan[j]; this.samp.setMatrixAt(j, _M.makeTranslation(F.X(e), this.Yf(f), 0.25)); } this.samp.count = Math.min(k, r.i + 1); this.samp.instanceMatrix.needsUpdate = true; }
      const xs = F.X(r.scan[k][0]); this.scan.visible = true; this.scan.setAB(xs, GY0, xs, GY1, 0.07, 0.2);
      this.band.visible = this.ba.visible = this.bb.visible = false; this.rootB.visible = this.rootG.visible = this.rLab.visible = false;
      this.sLab.set(`scanning in 100 steps: step ${k}`, '#dfe6f2').position.set(xs + 0.5, z0 - 1.0, 0.7);
    } else {
      const k = t < TS + TB ? Math.min(NBIS, Math.floor((t - TS) / BSTEP)) : 40, [a, b] = r.hist[k];
      if (this.tsamp !== r.i + 1) { this.tsamp = r.i + 1; for (let j = 0; j <= r.i; j++) { const [e, f] = r.scan[j]; this.samp.setMatrixAt(j, _M.makeTranslation(F.X(e), this.Yf(f), 0.25)); } this.samp.count = r.i + 1; this.samp.instanceMatrix.needsUpdate = true; }
      this.scan.visible = false; this.band.visible = this.ba.visible = this.bb.visible = true;
      const A = F.X(a), Bx = F.X(b), w = Math.max(0.04, Bx - A);
      this.band.position.set((A + Bx) / 2, (GY0 + GY1) / 2, 0.15); this.band.scale.set(w, GY1 - GY0, 1);
      this.ba.setAB(A, GY0, A, GY1, 0.06, 0.2); this.bb.setAB(Bx, GY0, Bx, GY1, 0.06, 0.2);
      this.sLab.set(k >= 40 ? `after 40 halvings: [${fmt4(a)}, ${fmt4(b)}] MeV` : `bisection step ${k}: [${fmt4(a)}, ${fmt4(b)}] MeV`, WARM).position.set(Math.max(Bx, xa0) + 0.7, z0 - 1.0, 0.7);
      const done = t >= TS + TB; this.rootB.visible = this.rootG.visible = this.rLab.visible = done;
      this.rLab.set(`root Eₓ = ${r.x.toFixed(3)} MeV`).position.set(Math.max(Bx, xa0) + 0.7, z0 - 2.15, 0.7);
      this.rootG.material.opacity = REDUCED ? 0.55 : 0.45 + 0.15 * Math.sin(S.time * 4);
    }
  },
  tip(hit) {
    if (!hit) return ''; const o = hit.object;
    if (o === this.dot) return '<b>Your trial Eₓ</b><br>on the curve F: how many more (above zero) or fewer (below) levels the line predicts between level 2 and level 20 than were counted.';
    if (o === this.rootB && this.r) return `<b>The root, Eₓ = ${this.r.x.toFixed(3)} MeV</b><br>Here F = 0: the trial line lies on the staircase. Set the slider near it and the line turns green.`;
    if (o === this.st.m && hit.instanceId != null) { const q = this.st.info[hit.instanceId]; if (!q) return ''; return `<b>${q.e0.toFixed(2)} to ${q.e1.toFixed(2)} MeV</b><br>${q.i + 1} known levels below (level ${q.i} is at ${q.e0.toFixed(2)} MeV)${q.inW ? '<br>inside the stretch taken as complete' : ''}`; }
    return '';
  },
};
