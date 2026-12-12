import { THREE, C, clamp, lerp, TAU, SMALL, REDUCED, label, dynLabel, glowSprite, ball } from '../engine.js?v=1c56e83d';
import { lineXY, BLUE, FAINT, INK, ORANGE, PURPLE, SOFT, solve, log10, put, Ribbon, rod, card, segs, sup } from './common.js?v=1c56e83d';

// ================================================================ step 6: the low-energy end
// The 2D page's log-log chart, straight on: T0 (s-wave, blue) and T1 (p-wave, purple) from 1 eV to 300 keV. The dashed
// orange line is 2 pi S0 sqrt(E): it rises one decade for every two decades of energy (the orange step drawn on it), a slope
// of one half. A dot climbs the s-wave line. At the right, S0 from this potential beside the measured value (RIPL) with its
// error bar: the gap the text explains.
const X0 = -9.5, X1 = 6.5, KY = 1.2, LG0 = -6, LG1 = -0.5;
const X = (lg) => lerp(X0, X1, (lg - LG0) / (LG1 - LG0)), Y = (lt) => (lt + 9) * KY;
const BX = 10.4, BK = 1.05, MEAS = 2.3, MERR = 0.6;   // the S0 columns: first column x, units per 1e-4

const s0 = {
  cam: SMALL ? [[1.85, 5.37, 29], [2.1, 4.3, 0]] : [[5, 6.6, 31.5], [2.9, 4.5, 0]],
  build(g, S) {
    this.g = g; this.pickables = [];
    // the 2D page's curves (51 energies)
    const P = []; for (let i = 0; i <= 50; i++) { const lg = -6 + (5.5 * i) / 50, E = Math.pow(10, lg); P.push({ lg, T: solve(0, 0.5, E).T, T1: solve(1, 1.5, E).T }); } this.P = P;
    const e1 = 1e-3, t1 = solve(0, 0.5, e1).T, S0 = t1 / (TAU * Math.sqrt(e1 * 1e6)); this.S0 = S0;
    const lt0 = (lg) => log10(TAU * S0 * Math.sqrt(Math.pow(10, lg + 6)));
    // ---- the chart
    g.add(card(X0 - 2.0, -1.5, X1 + 0.6, Y(0) + 1.3, -0.1, 0.6));
    const gl = [];
    [-8, -6, -4, -2, 0].forEach((d) => { gl.push([X0, Y(d), 0, X1, Y(d), 0]); g.add(put(label(d === 0 ? '1' : `10${sup(d)}`, { size: 0.74, anchor: 'right', color: FAINT }), X0 - 0.25, Y(d), 0)); });
    ['1 eV', '10 eV', '100 eV', '1 keV', '10 keV', '100 keV'].forEach((t, k) => { const x = X(-6 + k); gl.push([x, Y(-9), 0, x, Y(0), 0]); g.add(put(label(t, { size: 0.74, anchor: 'center', color: FAINT }), x, -0.55, 0)); });
    gl.push([X0, 0, 0, X1, 0, 0]);
    g.add(segs(gl, C.soft, 0.22));
    g.add(put(label('neutron energy', { size: 0.72, anchor: 'center', color: FAINT }), (X0 + X1) / 2, -1.15, 0));
    g.add(put(label('transmission T (log scale)', { size: 0.74, anchor: 'left', color: SOFT }), X0 - 1.0, Y(0) + 0.75, 0));
    const xy0 = new Float32Array(P.length * 2), xy1 = new Float32Array(P.length * 2);
    P.forEach((p, i) => { xy0[2 * i] = xy1[2 * i] = X(p.lg); xy0[2 * i + 1] = Y(log10(Math.max(p.T, 1e-12))); xy1[2 * i + 1] = Math.max(Y(log10(Math.max(p.T1, 1e-12))), 0); });
    // T1 starts below the chart (10^-9): draw only from where it enters
    let k1 = P.findIndex((p) => log10(p.T1) >= -9); k1 = Math.max(0, k1 - 1); const n1 = P.length - k1;
    const r1 = new Ribbon(n1, C.alpha, 0.11, { z: 0.02 }); r1.set(xy1.subarray(2 * k1), n1); g.add(r1.mesh);
    const r0 = new Ribbon(P.length, C.neutron, 0.15, { z: 0.04 }); r0.set(xy0, P.length); g.add(r0.mesh);
    const sl = new Ribbon(120, C.warm, 0.11, { z: 0.06, dash: 0.36, gap: 0.26, opacity: 1, order: 4 }); sl.set(lineXY(X(-6), Y(lt0(-6)), X(-1), Y(lt0(-1)), 120), 120); g.add(sl.mesh);   // on top of T0, where the two agree: wide enough to see
    // the slope, as a step under the dashed line: two decades across, one decade up
    const ax = X(-5), bx = X(-3), ay = Y(lt0(-5)), cy = Y(lt0(-3));
    g.add(rod(ax, ay - 0.05, bx, ay - 0.05, 0.06, C.warm, 0.75, 0.05), rod(bx, ay - 0.05, bx, cy, 0.06, C.warm, 0.75, 0.05));
    const tri = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(ax, ay, 0.03), new THREE.Vector3(bx, ay, 0.03), new THREE.Vector3(bx, cy, 0.03)]), new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }));
    g.add(tri);
    g.add(put(label('×100 in energy', { size: 0.72, anchor: 'center', color: ORANGE }), (ax + bx) / 2, ay - 0.6, 0.1));
    g.add(put(label('×10 in T₀', { size: 0.72, anchor: 'left', color: ORANGE }), bx + 0.25, (ay + cy) / 2, 0.1));
    // names
    g.add(put(label('T₀ (s-wave)', { size: 0.84, anchor: 'right', color: BLUE, weight: 600 }), X(-1.2) - 0.2, Y(log10(P[P.length - 6].T)) + 0.75, 0.1));
    g.add(put(label('T₁ (p-wave, j = 3/2): slope 3/2', { size: 0.8, anchor: 'left', color: PURPLE, weight: 600 }), X(-3.75), Y(log10(solve(1, 1.5, Math.pow(10, -3.75)).T)) - 1.1, 0.1));
    g.add(put(label('dashed: 2πS₀√E, slope ½', { size: 0.78, anchor: 'right', color: ORANGE, weight: 600 }), X1 - 0.3, 0.9, 0.1));
    // the climbing dot
    this.dot = ball(C.neutron, 0.24, 1); this.glow = glowSprite(C.neutron, 1.6, 0.55); g.add(this.dot, this.glow);
    this.cap = put(dynLabel({ size: SMALL ? 0.84 : 1.0, anchor: 'center', weight: 600, color: INK, serif: false }), (X0 + X1) / 2, -2.45, 0.1); g.add(this.cap);
    this.cap.set(`S₀ = ${(S0 * 1e4).toFixed(2)} × 10⁻⁴ from this potential`);
    this.chart = card(X0, 0, X1, Y(0), -0.08, 0.01); this.chart.userData.k = 'chart'; g.add(this.chart); this.pickables.push(this.chart);
    // ---- S0: this potential against the measured value
    const BY = 0, cols = [[BX, S0 * 1e4, C.neutron, 'this potential', BLUE], [BX + 3.6, MEAS, 0x76819a, 'measured (RIPL)', '#c9d2e3']];   // a darker grey column, so the white error bar shows on it
    const tk = [[BX - 1.25, BY, 0, BX - 1.25, BY + 6.5 * BK, 0], [BX - 1.25, BY, 0, BX + 4.9, BY, 0]];
    [0, 2, 4, 6].forEach((v) => { tk.push([BX - 1.4, BY + v * BK, 0, BX - 1.1, BY + v * BK, 0]); g.add(put(label(`${v}`, { size: 0.7, anchor: 'right', color: FAINT }), BX - 1.5, BY + v * BK, 0)); });
    g.add(segs(tk, C.soft, 0.55));
    g.add(put(label('S₀ (× 10⁻⁴)', { size: 0.8, anchor: 'left', color: SOFT, weight: 600 }), BX - 1.9, BY + 6.5 * BK + 0.75, 0));
    cols.forEach(([x, v, c, nm, hx], i) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.3, v * BK, 1.0), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i ? 0.12 : 0.35, roughness: 0.4 }));
      m.position.set(x, BY + (v * BK) / 2, 0); m.userData.k = i ? 'meas' : 'calc'; g.add(m); this.pickables.push(m);
      g.add(put(label(nm, { size: 0.66, anchor: 'center', color: hx }), x, BY - (SMALL && i ? 1.5 : 0.55), 0.6));   // on phones the two names would touch: stagger them
      g.add(put(label(i ? `${MEAS} ± ${MERR}` : (S0 * 1e4).toFixed(2), { size: 0.8, anchor: 'center', color: hx, weight: 700 }), x, BY + (i ? (MEAS + MERR) : v) * BK + 0.6, 0.6));
    });
    const ex = BX + 3.6, e0 = BY + (MEAS - MERR) * BK, e1b = BY + (MEAS + MERR) * BK;
    g.add(rod(ex, e0, ex, e1b, 0.07, 0xffffff, 0.95, 0.55), rod(ex - 0.3, e0, ex + 0.3, e0, 0.07, 0xffffff, 0.95, 0.55), rod(ex - 0.3, e1b, ex + 0.3, e1b, 0.07, 0xffffff, 0.95, 0.55));
  },
  frame(S, dt) {
    const P = this.P, u = REDUCED ? 0.7 : (((S.time * 0.1) % 1) + 1) % 1, fi = u * (P.length - 1), i0 = Math.floor(fi), q = P[i0], q1 = P[Math.min(i0 + 1, P.length - 1)], ff = fi - i0;
    const x = X(lerp(q.lg, q1.lg, ff)), y = Y(lerp(log10(q.T), log10(q1.T), ff)); this.dot.position.set(x, y, 0.2); this.glow.position.set(x, y, 0.2);
  },
  tip(hit) {
    if (!hit) return ''; const k = hit.object.userData.k;
    if (k === 'calc') return `<b>S₀ from this potential</b><br>${(this.S0 * 1e4).toFixed(2)} × 10⁻⁴, from T₀ at 1 keV: S₀ = T₀ / (2π√E), E in eV.`;
    if (k === 'meas') return '<b>Measured S₀ (RIPL)</b><br>2.3 ± 0.6 × 10⁻⁴, from resonance analyses: Σ Γₙ⁰ / ΔE.';
    if (k === 'chart') return '<b>Log-log</b><br>On this plot a power law is a straight line: √E rises one decade for every two of energy.';
    return '';
  },
};
export default s0;
