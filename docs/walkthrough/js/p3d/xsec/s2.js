import { SMALL, dynLabel } from '../engine.js?v=ad7d4343';
import { Sheet, sigChart, chartE, camFrame, zoomCam, at, readout, coverLine, sheetTip, fmtE, fmtS, fmtV, sig, INK, SOFT, FAINT, WARM } from './common.js?v=ad7d4343';

// ================================================================ step 2: slower neutrons see bigger targets
// The same sheet; under it, the curve of sigma across all energies (both scales logarithmic) on a flat chart that faces
// you square on, with an orange dot at the chosen energy. The falling neutrons slow down with the energy (squeezed:
// the real speed changes 140-fold across the slider), and the readout gives the real speed.
const LAY = SMALL ? [[0, 33, 26], [0, -6, 6]] : [[0, 31, 35], [0, -5, 5]], CAM = SMALL ? zoomCam(LAY, 0.93, 1.5) : zoomCam(LAY, 0.9, -0.8);   // phones: framed tight on sheet + readout + one chart, which must fit the strip above the text sheet   // LAY: the frame the layout is written in
const s2 = {
  cam: CAM,
  build(g) {
    const F = camFrame(LAY), KL = SMALL ? 1.15 : 1;
    this.sheet = new Sheet(g, { seed: 1 });
    this.cap = dynLabel({ size: SMALL ? 1.1 : 1.15, anchor: 'center', color: INK, weight: 600, serif: true }); this.cap.position.copy(at(F, 0, -2.3));
    this.cap2 = dynLabel({ size: SMALL ? 0.85 : 0.85, anchor: 'center', color: SOFT }); this.cap2.position.copy(at(F, 0, SMALL ? -3.85 : -3.75));
    g.add(this.cap, this.cap2);
    const w = SMALL ? 27 : 30, h = SMALL ? 7.4 : 10;
    this.chart = sigChart(g, F, 0, SMALL ? -8.4 : -10.6, { w, h, title: SMALL ? 'σ at each energy (log scales)' : 'σ: the target area at each energy', ends: SMALL ? ['← slower', 'faster →'] : ['← slower neutrons', 'faster neutrons →'] });
    this.pickables = [this.sheet.discs, this.sheet.nuc, this.chart.pick];
  },
  enter(S) { S.set('lgE', -1.6); this.sheet.reset(); },
  frame(S, dt) {
    const st = this.sheet.frame(S, dt); this.cap.set(readout(st));
    this.cap2.set(SMALL ? `a ${fmtE(st.E)} neutron: about ${fmtV(st.E)}` : `a ${fmtE(st.E)} neutron moves at about ${fmtV(st.E)} · ${coverLine(st)}`);
    this.chart.set(st.E, st.s);
  },
  tip(hit, S) { const l = chartE(this.chart, hit, 0.01); if (l != null) { const E = Math.pow(10, l); return `<b>${fmtE(E)}: σ ≈ ${fmtS(sig(E))}</b><br>Click to send neutrons of this energy.`; } return sheetTip(hit, S); },
  pick(hit, S) { const l = chartE(this.chart, hit, 0.01); if (l != null) S.set('lgE', l); },
};
export default s2;
