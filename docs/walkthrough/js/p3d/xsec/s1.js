import { SMALL, label, dynLabel } from '../engine.js?v=c1b389e9';
import { Sheet, barnCard, camFrame, zoomCam, at, put, readout, coverLine, sheetTip, INK, SOFT, FAINT, COOL, SW, SD } from './common.js?v=c1b389e9';

// ================================================================ step 1: hit or miss
// The sheet of nuclei lies flat; neutrons rain straight down onto it. Inside a disc: an orange flash (it reacted). Between
// the discs: the neutron falls on through the glass and fades. Under the sheet, the running tally (the 2D page's readout)
// and the share of the sheet the discs cover: the two numbers agree. In front, the 1-barn black square for scale.
const CAM = SMALL ? zoomCam([[0, 31, 17], [0, -2.5, 3.2]], 0.88, 0) : [[0, 29, 26], [0, -2.6, 2.6]];   // phones: a little closer, to fill the strip above the text sheet
const s1 = {
  cam: CAM,
  build(g) {
    const F = camFrame(CAM), KL = SMALL ? 1.15 : 1;
    this.sheet = new Sheet(g);
    const card = barnCard(g, -SW / 2 + 1.1, SD / 2 + 1.7);
    g.add(put(label(SMALL ? '← 1 barn = 10⁻²⁴ cm²' : '← this small black square: 1 barn = 10⁻²⁴ cm²', { size: 0.78 * KL, anchor: 'left', color: SOFT }), -SW / 2 + 2.45, 0.1, SD / 2 + 1.7));
    // what the discs are: over the far edge of the sheet (phones: under it, as the step bar covers the top)
    const top = label(SMALL ? 'each disc: one nucleus\'s target area σ' : 'a thin sheet of nuclei, seen from above · each disc is one nucleus\'s target area σ', { size: 0.85 * KL, anchor: 'center', color: COOL, weight: 600 });
    if (SMALL) top.position.copy(at(F, 0, -6.6)); else top.position.set(0, 0.2, -SD / 2 - 1.3); g.add(top);
    this.cap = put(dynLabel({ size: SMALL ? 1.08 : 1.1, anchor: 'center', color: INK, weight: 600, serif: true }), 0, 0, 0); this.cap.position.copy(at(F, 0, SMALL ? -8.2 : -10.0));
    this.cap2 = put(dynLabel({ size: 0.8 * KL, anchor: 'center', color: SOFT }), 0, 0, 0); this.cap2.position.copy(at(F, 0, SMALL ? -9.65 : -11.4));
    const leg = label(SMALL ? 'orange flash = reacted · falls through = passed' : 'each falling dot is a neutron: an orange flash means it hit a disc and reacted; one that falls on through the sheet passed through', { size: 0.72 * KL, anchor: 'center', color: FAINT, italic: true });
    leg.position.copy(at(F, 0, -12.7)); leg.visible = !SMALL; g.add(this.cap, this.cap2, leg);
    this.pickables = [this.sheet.discs, this.sheet.nuc, card.card];
  },
  enter(S) { S.set('lgE', 2); this.sheet.reset(); },
  frame(S, dt) { const st = this.sheet.frame(S, dt); this.cap.set(readout(st)); this.cap2.set(coverLine(st)); },
  tip(hit, S) { return sheetTip(hit, S); },
};
export default s1;
