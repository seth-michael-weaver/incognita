import { HEX, C, dynLabel } from '../engine.js?v=842dc8ba';
import { CAM, CAPY, Chart, INK, put, chartTip } from './common.js?v=842dc8ba';

// ================================================================ step 3: layer 3, following good data (TERRA)
// A column of pale light stands over the measured part of the energy range (the slider widens it); only the
// measurements inside it exist. TERRA's line (bright, solid) bends through them there and falls back onto the engine's
// line (now dashed) outside it.
const s3 = {
  cam: CAM,
  build(g) {
    this.ch = new Chart(g);
    this.cap = put(dynLabel({ size: 0.95, anchor: 'center', weight: 600, color: INK }), 0.5, CAPY, 0.6); g.add(this.cap);
    this.pickables = [...this.ch.stack.pickables, this.ch.dots.ring, this.ch.ter.mesh];
  },
  enter(S) { S.set('layer', 3); S.to('reveal', 1); S.to('anchor', 1); S.to('bandOn', 0); },
  frame(S, dt) {
    this.ch.frame(S, dt);
    this.cap.set(S.cov < 0.03 ? 'no measurements: TERRA falls back to the engine' : 'solid: follows the data · dashed: the engine alone', S.cov < 0.03 ? INK : HEX(0xa9bcff));
  },
  tip: (hit) => chartTip(hit),
};
export default s3;
