import { C, HEX, smooth, REDUCED, dynLabel, glowSprite } from '../engine.js?v=842dc8ba';
import { CAM, CAPY, Chart, INK, XW, YW, engine, put, press, chartTip } from './common.js?v=842dc8ba';

// ================================================================ step 1: layer 1, one rule for every nucleus
// The engine's prediction is the glowing front edge of a blue landscape over neutron energy (a soft light runs along it).
// "Show the measurements" drops the hollow rings with their error bars in, one after another. The stack at the top right
// has only its bottom slab, the engine, lit.
const s1 = {
  cam: CAM,
  build(g) {
    this.ch = new Chart(g);
    this.name = put(dynLabel({ size: 0.9, anchor: 'left', weight: 600, color: HEX(0x66a6ff) }), XW(0.36), YW(engine(0.36)) + 1.9, 0.6); this.name.set("blue line: the engine's prediction"); g.add(this.name);
    this.cap = put(dynLabel({ size: 0.95, anchor: 'center', weight: 600, color: INK }), 0.5, CAPY, 0.6); g.add(this.cap);
    this.pulse = glowSprite(C.neutron, 2.0, 0); this.pulse.renderOrder = 3; g.add(this.pulse);
    this.pickables = [...this.ch.stack.pickables, this.ch.dots.ring, this.ch.ter.mesh];
  },
  enter(S) { S.set('layer', 1); S.to('anchor', 0); S.to('bandOn', 0); },
  mount(S) { press('reveal', S.target.reveal > 0.5); },
  frame(S, dt) {
    this.ch.frame(S, dt);
    // a soft light travels along the engine's line (not with reduced motion)
    if (!REDUCED && dt > 0) { const u = (S.time * 0.16) % 1, x = 0.02 + 0.96 * u; this.pulse.position.set(XW(x), YW(engine(x)), 0.3); this.pulse.material.opacity = 0.55 * Math.sin(Math.PI * u) * (1 - S.anchor); }
    else this.pulse.material.opacity = 0;
    this.name.material.opacity = 1 - smooth(0.2, 0.8, S.anchor);
    this.cap.set(S.reveal > 0.5 ? 'hollow rings: measurements the engine is compared with' : "one rule for every nucleus: nothing fitted to this one");
  },
  tip: (hit) => chartTip(hit),
};
export default s1;
