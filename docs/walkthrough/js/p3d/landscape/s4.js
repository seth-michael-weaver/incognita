import { THREE, C, HEX, clamp, smooth, SMALL, REDUCED, label, dynLabel } from '../engine.js?v=c1b389e9';
import { CELLS, Chart, DARK, GREY, INK, SOFT, FAINT, floor, hoverMark, legend, put, sym, name, tipOf, wx, wz , topCaption } from './common.js?v=c1b389e9';

// ================================================================ step 4: INCOGNITA coverage
// The map coloured by what the library holds for each nucleus (the 2D chapter's tiers): green evaluated from measured
// resonances, dark tier A, blue tier B, orange tier C, grey not in the library. Everything in the library stands as a
// block; what is not in it lies flat. Left alone, the scene lifts one colour at a time (its line in the key lights up,
// with how many nuclei it holds), so each group is easy to find; pointing at a line of the key lifts that group.
const cam = SMALL ? [[0.5, 50, 24], [0.5, 0, 1]] : [[0.5, 47.5, 23.6], [0.5, 0, 1]];
// tier code -> colour, key text, order in the key
const TIERS = [
  { t: 4, col: C.fission, txt: 'green: from measured resonances' },
  { t: 1, col: DARK, txt: 'dark: tier A, stable or long-lived' },
  { t: 2, col: C.accent, txt: 'blue: tier B, lives more than a day' },
  { t: 3, col: C.warm, txt: 'orange: tier C, shorter-lived' },
  { t: 0, col: GREY, txt: 'grey: not in the library' },
];
const colOf = (t) => (TIERS.find((x) => x.t === t) || TIERS[4]).col;
const HIN = CELLS(1.6), HOUT = CELLS(0.3), HUP = CELLS(3.2), PER = 3.2;
const fmtN = (n) => n.toLocaleString('en-US');

const s4 = {
  cam,
  build(g) {
    const ch = (this.chart = new Chart(g)); floor(g); this.t0 = -100;
    this.tier = new Int8Array(ch.n); this.up = new Float32Array(5); this.br = new Float32Array(5).fill(1); this.brShown = new Float32Array(5).fill(-1);
    this.count = TIERS.map((x) => ch.D.filter((d) => (d[5] || 0) === x.t).length);
    ch.D.forEach((d, i) => { this.tier[i] = TIERS.findIndex((x) => x.t === (d[5] || 0)); if (this.tier[i] < 0) this.tier[i] = 4; ch.setC(i, colOf(d[5] || 0)); });
    const gap = 1.5;
    this.key = legend(g, TIERS.map((x, k) => [x.col, `${x.txt} (${fmtN(this.count[k])})`]), new THREE.Vector3(wx(112), SMALL ? 6.6 : 5.9, wz(40)), cam, { size: 1.0, gap });
    this.key[1].s.material.color.setHex(0x3a4356);
    this.key.forEach((r, k) => { r.hit.userData.tierK = k; });
    const inLib = ch.D.filter((d) => d[5]).length;
    this.key.group.add(put(label(`in the library: ${fmtN(inLib)} of the ${fmtN(ch.n)} nuclei seen`, { size: 1.0, anchor: 'left', color: INK, weight: 600 }), -0.31, -5 * gap * (SMALL ? 1.35 : 1) - 0.15, 0));
    this.cap = put(dynLabel({ size: 1.2, anchor: 'center', weight: 600, color: INK }), wx(90), 0.7, wz(-17)); g.add(this.cap);
    this.hov = hoverMark(g); this.hovI = -1; this.hoverK = -1;
    this.pickables = [ch.mesh, ...this.key.map((r) => r.hit)];
  },
  enter(S) { this.t0 = S.time; this.hoverK = -1; },
  frame(S, dt) {
    const ch = this.chart; if (!ch.n) return;
    // which group is lifted: the one pointed at, else each in turn (after a moment to take in the whole map)
    const age = S.time - this.t0, cyc = REDUCED ? -1 : age < 2.5 ? -1 : Math.floor((age - 2.5) / PER) % 5;
    const spot = this.hoverK >= 0 ? this.hoverK : cyc, k = dt > 0 ? Math.min(1, dt * 5) : 1;
    for (let j = 0; j < 5; j++) {
      const t = j === spot ? 1 : 0; this.up[j] += (t - this.up[j]) * (REDUCED ? 1 : k); if (Math.abs(t - this.up[j]) < 1e-3) this.up[j] = t;
      const b = spot < 0 ? 1 : j === spot ? 1.2 : 0.62; this.br[j] += (b - this.br[j]) * (REDUCED ? 1 : k); if (Math.abs(b - this.br[j]) < 2e-3) this.br[j] = b;
    }
    // the lifted group a little brighter, the others dimmed, so it stands out from straight above too
    let rec = false; for (let j = 0; j < 5; j++) if (Math.abs(this.br[j] - this.brShown[j]) > 1e-3) { rec = true; this.brShown[j] = this.br[j]; }
    if (rec) for (let i = 0; i < ch.n; i++) { const j = this.tier[i]; ch.setC(i, TIERS[j].col, this.br[j]); }
    const gr = REDUCED ? 1 : clamp(age / 1.2, 0, 1);
    for (let i = 0; i < ch.n; i++) { const j = this.tier[i], h = (j === 4 ? HOUT : HIN) * (gr >= 1 ? 1 : smooth(0, 1, gr * 1.5 - (ch.z[i] + 14) / 60)); ch.setH(i, h + HUP * this.up[j]); }
    ch.flush();
    this.key.forEach((r, j) => { const on = spot < 0 || j === spot; r.l.material.opacity = on ? 1 : 0.45; r.s.material.opacity = on ? 1 : 0.45; r.l.set(r.l.userData.txt || (r.l.userData.txt = `${TIERS[j].txt} (${fmtN(this.count[j])})`), j === spot ? INK : SOFT); });
    if (spot >= 0) { const x = TIERS[spot]; this.cap.set(`lifted: ${x.txt.split(':')[0]}, ${fmtN(this.count[spot])} nuclei`, spot === 1 ? SOFT : HEX(x.col === GREY ? C.soft : x.col)); }
    else this.cap.set('each block: one nucleus, coloured by what the library holds for it', SOFT);
    if (this.hovI >= 0) this.hov.position.set(ch.x[this.hovI], ch.h[this.hovI] + 0.01, ch.z[this.hovI]);
  },
  tip(hit) {
    const ch = this.chart; this.hovI = -1; this.hoverK = -1;
    if (hit && hit.object.userData.tierK != null) { this.hov.visible = false; this.hoverK = hit.object.userData.tierK; const x = TIERS[this.hoverK]; return `<b>${x.txt}</b><br>${fmtN(this.count[this.hoverK])} nuclei`; }
    this.hovI = hit && hit.object === ch.mesh && hit.instanceId != null ? hit.instanceId : -1; this.hov.visible = this.hovI >= 0;
    if (this.hovI < 0) return ''; const d = ch.D[this.hovI], x = TIERS[this.tier[this.hovI]];
    return tipOf(d, `<br><b>in INCOGNITA:</b> ${x.txt.split(': ')[1]}`);
  },
};
export default s4;
