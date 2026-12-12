import { THREE, C, clamp, SMALL, label } from '../engine.js?v=1c56e83d';
import { INK, SOFT, FAINT, WARM, BLUE, Chart, Ribbon, Fill, Stairs, tag, marker, put, chain, chainOf, escShare } from './common.js?v=1c56e83d';

// ================================================================ step 5: the pre-equilibrium fraction
// Left: the share of the emission that is pre-equilibrium against the incident energy, read square on: dashed for
// C1 = 1 (the engine's default), solid (with a blue fill) for the slider's C1. A dot runs along the solid curve.
// Right: the staircase at the dot's energy and the slider's C1: nuclei step down; the blue ones leave early. A smaller
// C1 (a weaker interaction) slows every collision, so more of them leak out on the way.
const L = SMALL
  ? { cx: -8.4, cy: -13, w: 15.5, h: 9, sx: -6.2, sy: 7.6, sdx: 2.6, sdy: 1.25, pw: 2.2, bx: 7.0, by: 0.6, capY: 1.6, capX: -10.5 }
  : { cx: -14.6, cy: -5, w: 14, h: 12, sx: 3.6, sy: 6.0, sdx: 1.85, sdy: 1.6, pw: 1.65, bx: 12.6, by: -3.0, capY: -5.7 };
const E0 = 5, E1 = 60, NP = 45;
const s5 = {
  cam: SMALL ? [[-1.5, -1.6, 36.6], [-1.5, -2.85, 0]] : [[-1.2, 3.8, 37.5], [-1.2, 1.0, 0]],
  build(g) {
    const ch = (this.ch = new Chart(g, { x: L.cx, y: L.cy, w: L.w, h: L.h, xr: [E0, E1], yr: [0, 1], pad: [3.0, 0.8, 2.5, 1.9],
      yt: [[0, '0 %'], [0.25, '25 %'], [0.5, '50 %'], [0.75, '75 %'], [1, '100 %']], xt: [[5, '5'], [20, '20'], [40, '40'], [60, '60']],
      title: 'pre-equilibrium share of the emission', xlab: 'incident neutron energy (MeV)' }));
    this.ref = new Ribbon(ch.grp, NP, 0.08, C.soft, { dash: [0.45, 0.35], opacity: 0.9, z: 0.03 });
    this.fill = new Fill(ch.grp, NP, C.neutron, 0.08, 0.01);
    this.cur = new Ribbon(ch.grp, NP, 0.17, C.neutron, { z: 0.06, order: 6 });
    const ref = []; for (let i = 0; i < NP; i++) { const e = E0 + (i * (E1 - E0)) / (NP - 1); ref.push([ch.X(e), ch.Y(chain(e, 1).emitted)]); } this.ref.set(ref);
    this.dot = marker(ch.grp, C.neutron, 0.22);
    this.dl = tag({ size: 0.86, anchor: 'center', color: BLUE, weight: 700 }); ch.grp.add(this.dl);
    this.cl = put(tag({ size: 0.84, anchor: 'right', color: SOFT, weight: 500 }), L.w - 0.2, L.h - 0.6, 0.15); ch.grp.add(this.cl);
    // the staircase at the dot's energy
    this.st = new Stairs(g, { x0: L.sx, y0: L.sy, dx: L.sdx, dy: L.sdy, z: 0, pw: L.pw, pd: 1.9, cx: L.bx, cy: L.by, hop: 0.62, rate: 10, drop: 2.2, ball: 0.24, pp: false, ls: 0.78, br: 1.4, blY: L.by - 1.35 });
    // phones: the captions sit left-aligned in the empty corner under the stairs, clear of the chart below
    const cx = SMALL ? L.capX : (L.sx + L.bx) / 2 - 0.6, an = SMALL ? 'left' : 'center';
    this.c1 = put(tag({ size: 0.9, anchor: an, color: INK, weight: 600, bg: false }), cx, L.capY, 1.5);
    this.c2 = put(tag({ size: 0.86, anchor: an, color: BLUE, weight: 600, bg: false }), cx, L.capY - 1.1, 1.5);
    this.c3 = put(tag({ size: 0.86, anchor: an, color: WARM, weight: 600, bg: false }), cx, L.capY - 2.15, 1.5);
    g.add(this.c1, this.c2, this.c3);
    this.pickables = [ch.pick, this.st.box]; this.key = '';
  },
  frame(S, dt) {
    const c1 = S.c1, ch = this.ch, key = c1.toFixed(3);
    if (key !== this.key) {
      this.key = key; const a = []; for (let i = 0; i < NP; i++) { const e = E0 + (i * (E1 - E0)) / (NP - 1); a.push([ch.X(e), ch.Y(chain(e, c1).emitted)]); }
      this.cur.set(a); this.fill.set(a, 0); this.cl.set(`C₁ = ${c1.toFixed(2)} (dashed: 1)`);
    }
    const u = (((S.time * 0.08) % 1) + 1) % 1, e = E0 + (E1 - E0) * u, Cc = chainOf(S, e, c1, 'ch5'), f = Cc.emitted, x = ch.X(e), y = ch.Y(f);
    this.dot.position.set(x, y, 0.12);
    this.dl.set(`${e.toFixed(0)} MeV: ${(100 * f).toFixed(0)} %`).position.set(clamp(x, 1.8, L.w - 1.8), Math.min(y + 0.85, L.h + 0.1), 0.2);
    this.st.setEsc(Cc.st.map(escShare)); this.st.update(S, dt);
    this.c1.set(`at ${e.toFixed(0)} MeV, C₁ = ${c1.toFixed(2)}:`);
    this.c2.set(`${(100 * f).toFixed(0)} % leave early (blue)`); this.c3.set(`${(100 * (1 - f)).toFixed(0)} % reach the compound nucleus`);
  },
  tip(hit, S) {
    if (!hit) return '';
    const lp = this.ch.local(hit);
    if (lp) { const e = clamp(this.ch.xAt(lp.x), E0, E1), f = chain(e, S.c1).emitted, f1 = chain(e, 1).emitted; return `<b>${e.toFixed(1)} MeV</b><br>C₁ = ${S.c1.toFixed(2)}: ${(100 * f).toFixed(1)} % pre-equilibrium<br>C₁ = 1: ${(100 * f1).toFixed(1)} %`; }
    const i = hit.instanceId; if (i == null || i < 0 || i > 4) return '';
    const u = (((S.time * 0.08) % 1) + 1) % 1, e = E0 + (E1 - E0) * u, q = chainOf(S, e, S.c1, 'ch5').st[i];
    return `<b>n = ${q.n} at ${e.toFixed(0)} MeV</b><br>share that sends a neutron out here: W/(λ⁺ + W) = ${(100 * escShare(q)).toFixed(1)} %`;
  },
};
export default s5;
