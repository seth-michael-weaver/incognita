import { SMALL, dynLabel } from '../engine.js?v=1c56e83d';
import { Sheet, sigChart, chartE, camFrame, zoomCam, at, readout, coverLine, sheetTip, fmtE, fmtS, sig, sigBg, INK, SOFT } from './common.js?v=1c56e83d';

// ================================================================ step 3: the resonance
// At 7 eV the discs swell to about 400 b; a dashed ring inside each disc keeps the size it would have without the
// resonance (8 b), so the fifty-fold growth in area is there to see. The full curve, and beside it a close-up of the
// narrow peak on linear scales, with the orange dot on both.
const LAY = SMALL ? [[0, 33, 26], [0, -6, 6]] : [[0, 31, 35], [0, -5, 5]], CAM = SMALL ? zoomCam(LAY, 0.93, 1.5) : zoomCam(LAY, 0.9, -0.8);   // phones: framed tight on sheet + readout + one chart, which must fit the strip above the text sheet   // LAY: the frame the layout is written in
const s3 = {
  cam: CAM,
  build(g) {
    const F = camFrame(LAY), KL = SMALL ? 1.15 : 1;
    this.sheet = new Sheet(g, { ghost: true, seed: 2 });
    this.cap = dynLabel({ size: SMALL ? 1.1 : 1.15, anchor: 'center', color: INK, weight: 600, serif: true }); this.cap.position.copy(at(F, 0, -2.3));
    this.cap2 = dynLabel({ size: SMALL ? 0.85 : 0.85, anchor: 'center', color: SOFT }); this.cap2.position.copy(at(F, 0, SMALL ? -3.85 : -3.75));
    g.add(this.cap, this.cap2);
    const h = SMALL ? 9 : 10;
    if (SMALL) {
      // phones: one chart only (a second one would sit behind the text sheet); the log curve shows how narrow the peak is
      this.chart = sigChart(g, F, 0, -8.4, { w: 27, h: 7.4, title: 'σ at each energy (log scales)' });
      this.zoom = null;
    } else {
      this.chart = sigChart(g, F, -7.2, -10.6, { w: 17.6, h, title: 'σ at each energy' });
      this.zoom = sigChart(g, F, 9.0, -10.6, { w: 13.6, h, kind: 'lin', title: 'close-up around 7 eV' });
    }
    this.charts = this.zoom ? [this.chart, this.zoom] : [this.chart];
    this.pickables = [this.sheet.discs, this.sheet.nuc, ...this.charts.map((c) => c.pick)];
  },
  enter(S) { S.set('lgE', Math.log10(7)); this.sheet.reset(); },
  frame(S, dt) {
    const st = this.sheet.frame(S, dt), bg = sigBg(st.E); this.cap.set(readout(st));
    const k = Math.round(st.s / bg);
    this.cap2.set(st.s / bg > 1.3 ? (SMALL ? `dashed: without the resonance, ${fmtS(bg)} · now ${k}×` : `dashed rings: the size without the resonance, ${fmtS(bg)} · now ${k}× that area`) : SMALL ? 'no resonance at this energy' : `${coverLine(st)} · no resonance at this energy`);
    for (const c of this.charts) c.set(st.E, st.s);
  },
  tip(hit, S) {
    for (const c of this.charts) { const l = chartE(c, hit, 0.005); if (l != null) { const E = Math.pow(10, l); return `<b>${fmtE(E)}: σ ≈ ${fmtS(sig(E))}</b><br>Click to send neutrons of this energy.`; } }
    return sheetTip(hit, S);
  },
  pick(hit, S) { for (const c of this.charts) { const l = chartE(c, hit, 0.005); if (l != null) S.set('lgE', l); } },
};
export default s3;
