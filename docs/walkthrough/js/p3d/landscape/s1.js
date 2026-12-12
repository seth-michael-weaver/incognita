import { THREE, C, HEX, clamp, smooth, SMALL, REDUCED, label, dynLabel } from '../engine.js?v=1c56e83d';
import { CELLS, Chart, DARK, FAINT, PALE, SOFT, U, floor, hoverMark, legend, lifeCol, lifeU, paled, put, sym, tipOf, wx, wz, zReadout } from './common.js?v=1c56e83d';

// ================================================================ step 1: the chart of nuclides
// Every nucleus ever seen is a block on the floor: neutrons N to the right, protons Z away from you. Its colour is how
// long it lives (the 2D chapter's scale: orange gone in a blink, blue lives for years, dark never decays) and so is its
// height (taller = lives longer), so the 252 stable nuclei stand up as a dark ridge through the middle. Estimated masses
// are paler. The element picked with the slider rises out of the map as a red row, named at its end.
const cam = SMALL ? [[0.5, 50, 24], [0.5, 0, 1]] : [[0.5, 47.5, 23.6], [0.5, 0, 1]];
const hOf = (d) => CELLS(d[4] === 99 ? 3.2 : d[4] == null ? 0.5 : 0.6 + 2.0 * lifeU(d[4]));
const ROWLIFT = CELLS(2.4);

const s1 = {
  cam,
  build(g, S) {
    this.chart = new Chart(g); floor(g); this.t0 = -100; this.zCol = -1; this.zShown = null;
    const ch = this.chart, n = ch.n; this.base = new Float32Array(n); this.del = new Float32Array(n); this.col = new Uint32Array(n);
    ch.D.forEach((d, i) => { this.base[i] = hOf(d); this.del[i] = ((d[0] + d[1]) / 300) * 0.9; this.col[i] = paled(lifeCol(d[4]), d); ch.setC(i, this.col[i]); });
    this.lift = new Float32Array(120);
    // the element row's name, at its right end (or its left end, where the right is near the edge of the map)
    this.rowL = dynLabel({ size: 1.3, anchor: 'left', weight: 700, color: HEX(C.proton) }); this.rowR = dynLabel({ size: 1.3, anchor: 'right', weight: 700, color: HEX(C.proton) });
    [this.rowL, this.rowR].forEach((l) => { l.material.depthTest = false; l.renderOrder = 8; }); g.add(this.rowL, this.rowR);
    // the key, in the empty lower right of the map
    this.key = legend(g, [[DARK, 'dark: stable, never decays'], [C.accent, 'blue: lives for years'], [C.warm, 'orange: gone in a blink'], [PALE, 'pale: mass only estimated'], [C.proton, 'red: your pick']],
      new THREE.Vector3(wx(116), SMALL ? 6.4 : 5.6, wz(39)), cam, { size: 1.05, title: 'each block: one nucleus seen' });
    this.key[0].s.material.color.setHex(0x3a4356);   // a flat swatch looks darker than a lit block: lift it to match
    this.key.group.add(put(label('taller block = lives longer', { size: 0.95, anchor: 'left', color: FAINT, italic: true }), 0.06, -5 * (SMALL ? 1.96 : 1.45) - 0.1, 0));
    this.hov = hoverMark(g); this.hovI = -1;
    this.pickables = [ch.mesh];
  },
  enter(S) { this.t0 = S.time; this.zShown = null; },
  mount(S, el) { this.out = el.querySelector('#ls-z-out'); this.zShown = null; },
  frame(S, dt) {
    const ch = this.chart, D = ch.D; if (!ch.n) return;
    const z = clamp(Math.round(S.zSel || 26), 1, 118), gr = REDUCED ? 1 : clamp((S.time - this.t0) / 1.6, 0, 1), k = dt > 0 ? Math.min(1, dt * 7) : 1;
    for (let r = 0; r < this.lift.length; r++) { const t = r === z ? 1 : 0; this.lift[r] += (t - this.lift[r]) * (REDUCED ? 1 : k); if (Math.abs(t - this.lift[r]) < 1e-3) this.lift[r] = t; }
    // colours: the picked row red (gently breathing), the rest by half-life
    if (z !== this.zCol) {
      if (this.zCol > 0) D.forEach((d, i) => { if (d[0] === this.zCol) ch.setC(i, this.col[i]); });
      this.zCol = z;
    }
    const br = REDUCED ? 1.2 : 1.15 + 0.12 * Math.sin(S.time * 2.4);
    let first = -1, last = -1;
    for (let i = 0; i < ch.n; i++) {
      const d = D[i], f = gr >= 1 ? 1 : smooth(0, 1, (gr * 1.6 - this.del[i]) / 0.7), lf = this.lift[d[0]] || 0;
      ch.setH(i, this.base[i] * f + ROWLIFT * lf);
      if (d[0] === z) { ch.setC(i, C.proton, br); if (first < 0) first = i; last = i; }
    }
    ch.flush();
    // the row's name
    this.rowL.visible = this.rowR.visible = first >= 0;
    if (first >= 0) {
      const right = D[last][1] <= 128, i = right ? last : first, l = right ? this.rowL : this.rowR, o = right ? this.rowR : this.rowL;
      l.set(`${sym(z)}: all its isotopes`); o.visible = false;
      l.position.set(ch.x[i] + (right ? 1.0 : -1.0), ch.h[i] + 0.3, ch.z[i]);
    }
    this.key[4].l.set(`red: ${sym(z)} (your pick)`, HEX(C.proton));
    if (z !== this.zShown && this.out) { this.zShown = z; this.out.textContent = zReadout(z); }
    if (this.hovI >= 0) this.hov.position.set(ch.x[this.hovI], ch.h[this.hovI] + 0.01, ch.z[this.hovI]);
  },
  tip(hit) {
    const ch = this.chart; this.hovI = hit && hit.object === ch.mesh && hit.instanceId != null ? hit.instanceId : -1; this.hov.visible = this.hovI >= 0;
    if (this.hovI < 0) return ''; const d = ch.D[this.hovI];
    return tipOf(d, d[0] <= 110 ? `<br><i>click: show all of ${sym(d[0])}</i>` : '');
  },
  pick(hit, S) { const ch = this.chart; if (hit && hit.object === ch.mesh && hit.instanceId != null) { const d = ch.D[hit.instanceId]; if (d[0] <= 110) S.to('zSel', d[0], true); } },
};
export default s1;
