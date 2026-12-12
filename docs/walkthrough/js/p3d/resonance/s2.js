/* Step 2: level repulsion. Three rows of peaks on glass strips, all with the same average spacing: random positions
 * (top, grey), repelling random-matrix levels (middle, blue), two repelling sequences mixed (bottom, violet). A white bar
 * on a strip's front edge marks each near-coincidence (two levels closer than a fifth of the average spacing), so the
 * clumps of the top row and their rarity in the middle row are seen at a glance. "Draw again" grows a fresh sample. */
import { THREE, C, clamp, smooth, SMALL, REDUCED, label, dynLabel } from '../engine.js?v=3b095466';
import { INK, SOFT, draws, meanRatio, R, PeakSet, floorStrip, put } from './common.js?v=3b095466';

const X0 = -14, X1 = 14, L = X1 - X0, NSHOW = 26, PX = L / NSHOW, HT = 2.2, YS = [8.6, 3.1, -2.4], CLOSE = 0.2, ZE = 0.9;
const ROWS = [
  { name: 'random positions (Poisson)', col: C.faint, lab: SOFT, expect: 'clumps and gaps', lv: (d) => d.poi },
  { name: 'repelling levels (random-matrix)', col: C.cool, lab: '#3fb6ff', expect: 'evenly kept apart', lv: (d) => d.lvS },
  { name: 'two repelling sequences mixed', col: C.accent, lab: '#7c9cff', expect: 'repulsion half hidden', lv: (d) => d.lvP1.map((v) => 2 * v).concat(d.lvP2.map((v) => 2 * v + 0.37)).sort((a, b) => a - b) },
];
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

const s2 = {
  cam: SMALL ? [[1.5, 6, 33], [0.3, 1.6, 0]] : [[1.8, 7.2, 35], [0.7, 1.8, 0]],
  build(g) {
    this.pk = new PeakSet(g, 3 * 48, { n: 12, dz: 0.3, tipMin: 0.2 });
    this.res = []; this.cnt = [];
    YS.forEach((y, i) => {
      floorStrip(g, X0 - 0.4, X1 + 0.4, y, -ZE, ZE);
      g.add(put(label(ROWS[i].name, { size: 0.95, color: ROWS[i].lab, weight: 600 }), X0 - 0.4, y + HT + 0.85, 0));
      const r = put(dynLabel({ size: 0.85, anchor: 'right', color: SOFT }), X1 + 0.4, y + HT + (SMALL ? -0.35 : 0.85), 0); g.add(r); this.res.push(r);
      const c = put(dynLabel({ size: 0.82, anchor: 'left', color: '#e6ecfa' }), X0 - 0.4, y - 0.85, ZE); g.add(c); this.cnt.push(c);
    });
    this.bars = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.26, 0.26), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xe6ecfa).multiplyScalar(1.25) }), 90);
    this.bars.count = 0; this.bars.frustumCulled = false; g.add(this.bars);
    g.add(put(label(SMALL ? '⟨r̃⟩: 0.39 if random, 0.53 for random-matrix' : 'same average spacing in every row · ⟨r̃⟩: 0.39 if random, 0.53 for random-matrix', { size: 0.95, anchor: 'center', color: INK, serif: true, italic: true }), -0.3, -5.6, ZE));
    g.add(put(label(SMALL ? 'white bar: two levels very close' : 'white bar: two levels closer than a fifth of the average spacing', { size: 0.85, anchor: 'center', color: SOFT }), -0.3, -6.8, ZE));
    this.pickables = [this.pk.mesh]; this.dr = null;
  },
  enter(S) { S.set('mode', 'spacing'); },
  frame(S) {
    const d = draws();
    if (d !== this.dr) {
      // a new sample: the visible levels of each row, its spacing ratio, its near-coincidences; the peaks grow in afresh
      this.dr = d; this.t0 = S.time; this.rows = ROWS.map((row, i) => {
        const lv = row.lv(d), xs = []; for (const v of lv) { const x = X0 + (v - lv[0]) * PX; if (x > X1) break; xs.push(x); }
        const pairs = []; for (let k = 1; k < xs.length; k++) if ((xs[k] - xs[k - 1]) / PX < CLOSE) pairs.push([xs[k - 1], xs[k]]);
        this.res[i].set(`${row.expect} · ${SMALL ? '' : 'spacing ratio '}⟨r̃⟩ ≈ ${meanRatio(lv.slice(0, 300)).toFixed(2)}`);
        const np = pairs.length; this.cnt[i].set(np ? `${np} white bar${np === 1 ? '' : 's'}: ${np === 1 ? 'a pair' : 'pairs'} nearly touching` : 'no pair nearly touching');
        return { xs, pairs, gaps: xs.map((x, k) => (k + 1 < xs.length ? (xs[k + 1] - x) / PX : null)) };
      });
      this.done = false;
    }
    if (this.done) return;
    const age = REDUCED ? 99 : S.time - this.t0, pk = this.pk; pk.begin(); let all = true;
    this.rows.forEach((row, i) => row.xs.forEach((x, k) => {
      const f = smooth(0, 0.45, age - 0.9 * (x - X0) / L); if (f < 1) all = false;
      pk.add(x, YS[i], 0, HT * f, 0.13, ROWS[i].col, { meta: { i, gap: row.gaps[k] }, alpha: 0.35 + 0.65 * f });
    }));
    pk.end();
    // the near-coincidence bars appear once the row has grown
    let n = 0; const show = smooth(1.2, 1.6, age);
    this.rows.forEach((row, i) => row.pairs.forEach(([a, b]) => { if (n >= 90 || show <= 0) return; _p.set((a + b) / 2, YS[i] - 0.16, ZE); _s.set(Math.max(0.25, b - a + 0.3) * show, 1, 1); this.bars.setMatrixAt(n++, _m.compose(_p, _q, _s)); }));
    this.bars.count = n; this.bars.instanceMatrix.needsUpdate = true;
    if (all && show >= 1) this.done = true;
  },
  tip(hit) {
    const m = this.pk.metaOf(hit); if (!m) return '';
    return `<b>${ROWS[m.i].name}</b><br>` + (m.gap == null ? 'one level' : `gap to the next level: ${m.gap.toFixed(2)} × the average${m.gap < CLOSE ? ' (a near-coincidence)' : ''}`);
  },
};
export default s2;
