import { THREE, C, clamp, SMALL, REDUCED, label, glowSprite, ball } from '../engine.js?v=1c56e83d';
import { INK, SOFT, WARM, COOL, LOG10E, MID, lnRhoF, ctAt, board, Ribbon, Columns, bar, tagLabel, decLab, put, LS, _m, _q, _s, _v } from './common.js?v=1c56e83d';
import { fmtRho } from './s1.js?v=1c56e83d';

// ================================================================ step 2: a tangent line below
// One chart facing you: the level density of the A = 56 nucleus on a log scale, as a skyline of columns. Below the
// joint Eₓ (the slider) the columns are orange: the constant-temperature law, a straight line on this scale (the plank);
// above it they are blue: the Fermi gas (the hillside). The orange line is the tangent to the Fermi gas at the joint
// (dashed where it would continue); the slope triangle at the joint shows T (over T MeV the line rises by a factor e).
// Slide Eₓ and the plank swings about the joint. The counted levels of the nucleus stand as small ticks along the bottom.
const n = MID, EMAX = 16, NB = 64, NP = 140;
const X0 = -14, X1 = 14, Y0 = -9.6, Y1 = 8.6;

export default {
  cam: SMALL ? [[2, 2, 39], [0.4, -0.2, 0]] : [[3, 2.6, 37], [0.4, -0.2, 0]],
  build(g, S) {
    const B = (this.B = board(g, { x0: X0, x1: X1, y0: Y0, y1: Y1, xr: [0, EMAX], yr: [-1, 6], depth: 2, xt: [0, 2, 4, 6, 8, 10, 12, 14, 16], yt: [-1, 0, 1, 2, 3, 4, 5, 6], yf: decLab, xTitle: 'E (MeV)', title: 'level density ρ (states per MeV), A = 56', ls: 0.8 * LS }));
    this.cols = new Columns(g, NB, { depth: 2, y0: Y0, y1: Y1 });
    this.fgLo = new Ribbon(g, NP, { color: 0x3f6f96, width: 0.12, z: 0.1 });
    this.fgHi = new Ribbon(g, NP, { color: 0x9fe2ff, width: 0.22, z: 0.12, outline: true });
    this.ct = new Ribbon(g, 4, { color: C.warm, width: 0.28, z: 0.16, outline: true });
    this.ghost = new Ribbon(g, 80, { color: 0xb8743a, width: 0.11, z: 0.14 });
    this.px = new Float32Array(NP); this.py = new Float32Array(NP); this.lx = new Float32Array(80); this.ly = new Float32Array(80);
    // the slope triangle
    this.legH = bar(C.ink, 0.95); this.legV = bar(C.ink, 0.95); g.add(this.legH, this.legV);
    this.tLab = tagLabel({ size: 0.8 * LS, color: INK }); this.eLab = tagLabel({ size: 0.8 * LS, color: INK, anchor: 'left' }); g.add(this.tLab, this.eLab);
    // the joint
    this.joint = ball(0xffd9b0, 0.3, 0.9); this.jGlow = glowSprite(C.warm, 2.4, 0.5); g.add(this.joint, this.jGlow);
    this.jLab = tagLabel({ size: 0.9 * LS, color: WARM, anchor: 'right' }); this.fgLab = tagLabel({ size: 0.85 * LS, color: COOL }).set('Fermi gas, above Eₓ');
    // the line's two parameters, read out in the empty upper left of the chart
    this.ctLab = put(tagLabel({ size: 0.86 * LS, color: WARM, anchor: 'left' }).set('constant temperature, below Eₓ:'), X0 + 0.5, Y1 - 0.9, 0.7);
    this.e0Lab = put(tagLabel({ size: 0.86 * LS, color: WARM, anchor: 'left' }), X0 + 0.5, Y1 - 2.05, 0.7);
    g.add(this.jLab, this.e0Lab, this.fgLab, this.ctLab);
    // the counted levels: small ticks along the bottom
    const lv = n.levels, tk = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.75, 0.07), new THREE.MeshBasicMaterial({ color: 0xdfe6f2, transparent: true, opacity: 0.85, depthWrite: false }), lv.length);
    lv.forEach((E, i) => tk.setMatrixAt(i, _m.compose(_v.set(B.X(E), Y0 + 0.375, 0.35), _q.identity(), _s.set(1, 1, 1)))); tk.renderOrder = 4; g.add(tk);
    g.add(put(tagLabel({ size: 0.74 * LS, color: SOFT, weight: 500, anchor: 'left' }).set('← counted levels'), B.X(4.9), Y0 + 0.45, 0.6));
    this.pickables = [this.cols.m, this.joint]; this.key = '';
  },
  enter(S) { S.set('mode', 'ct'); },
  frame(S, dt) {
    const B = this.B, Ex = clamp(S.Ex, 4.6, 14), key = Ex.toFixed(3), lo = B.y0, hi = B.y1;
    if (key !== this.key) {
      this.key = key; const c = ctAt(n, Ex, n.dW), lnct = (e) => (e - c.E0) / c.T - Math.log(c.T), Yd = (ln) => B.Y(ln * LOG10E);
      this.c = c;
      // the Fermi gas: faint below the joint (replaced), bright above
      let m = 0; for (let i = 0; i < NP; i++) { const e = n.D + 0.4 + ((Ex - n.D - 0.4) * i) / (NP - 1); this.px[m] = B.X(e); this.py[m] = Yd(lnRhoF(n, e, n.dW)); m++; }
      this.fgLo.set(this.px, this.py, m, lo, hi);
      m = 0; for (let i = 0; i < NP; i++) { const e = Ex + ((EMAX - Ex) * i) / (NP - 1); this.px[m] = B.X(e); this.py[m] = Yd(lnRhoF(n, e, n.dW)); m++; }
      this.fgHi.set(this.px, this.py, m, lo, hi);
      // the constant-temperature line, and where it would go on (dashed)
      this.ct.set([B.X(0), B.X(Ex)], [Yd(lnct(0)), Yd(lnct(Ex))], 2, lo, hi);
      for (let i = 0; i < 80; i++) { const e = Ex + ((EMAX - Ex) * i) / 79; this.lx[i] = B.X(e); this.ly[i] = Yd(lnct(e)); }
      this.ghost.set(this.lx, this.ly, 80, lo, hi, [0.4, 0.3]);
      // columns: the plank (orange) below the joint, the hillside (blue) above
      const cl = this.cols, w = (B.x1 - B.x0) / NB; cl.begin();
      for (let b = 0; b < NB; b++) {
        const e = (b + 0.5) * (EMAX / NB), below = e < Ex, l = below ? lnct(e) : lnRhoF(n, e, n.dW); if (!isFinite(l)) continue;
        const top = Math.min(hi, Yd(l)); if (top <= lo + 0.02) continue;
        cl.add(B.X(e), w * 0.82, lo, top, below ? C.warm : C.cool, below ? 0.55 : 0.6, { e, l: l * LOG10E, ct: below });
      }
      cl.end();
      // the slope triangle: back T MeV from the joint, the line is lower by a factor e
      const jx = B.X(Ex), jy = Yd(lnRhoF(n, Ex, n.dW)), tx = B.X(Ex - c.T), ty = Yd(lnct(Ex - c.T));
      this.legH.setAB(tx, ty, jx, ty, 0.08, 0.3); this.legV.setAB(jx, ty, jx, jy, 0.08, 0.3);
      this.tLab.set(`T = ${c.T.toFixed(2)} MeV`).position.set((tx + jx) / 2, ty - 0.75, 0.7);
      this.eLab.set('× e').position.set(jx + 0.35, (ty + jy) / 2 - 0.05, 0.7);
      this.joint.position.set(jx, jy, 0.35); this.jGlow.position.set(jx, jy, 0.35);
      this.jLab.set(`joint Eₓ = ${Ex.toFixed(2)} MeV`).position.set(jx - 0.6, jy + 0.95, 0.8);
      this.e0Lab.set(`T = ${c.T.toFixed(2)} MeV,  E₀ = ${c.E0.toFixed(2)} MeV`);
      // "Fermi gas, above Eₓ" up and to the left of the curve's far end, so the rising curve never runs through it
      const ef = 15.6; this.fgLab.position.set(B.X(ef) - 3.0, Math.min(hi - 0.4, Yd(lnRhoF(n, ef, n.dW)) + 0.8), 0.7);
    }
    this.jGlow.material.opacity = REDUCED ? 0.5 : 0.42 + 0.14 * Math.sin(S.time * 3);
  },
  tip(hit) {
    if (!hit) return ''; const o = hit.object;
    if (o === this.joint) return `<b>The joint</b><br>At Eₓ the line and the Fermi gas have the same value and the same slope: the line is the tangent there. T = ${this.c.T.toFixed(2)} MeV, E₀ = ${this.c.E0.toFixed(2)} MeV.`;
    if (o === this.cols.m && hit.instanceId != null) { const q = this.cols.info[hit.instanceId]; if (!q) return ''; return `<b>E = ${q.e.toFixed(2)} MeV</b><br>${q.ct ? 'constant temperature' : 'Fermi gas'}: about ${fmtRho(Math.pow(10, q.l))} states per MeV`; }
    return '';
  },
};
