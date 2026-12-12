import { THREE, C, HEX, clamp, smooth, REDUCED, SMALL, label, dynLabel, Pool } from '../engine.js?v=ad7d4343';
import { CAM, CAPY, Chart, INK, SOFT, STACK, XW, YW, engine, put, press, pill, chartTip } from './common.js?v=ad7d4343';

// ================================================================ step 2: layer 2, each nucleus's own measurements
// Four purple cards hang beside the second slab of the stack: the nucleus's own measured values (D0, S0 and S1, <Gg>,
// its known levels). "Own measurements" lights them and a stream of purple specks carries them down into the engine's
// landscape; "Global rule" dims them. The line itself barely moves: the faint dashed line is the global rule, for
// comparison, and it lies almost on top of the new one.
const CARDS = [['D0', -8.4], ['S0, S1', -5.6], ['⟨Γγ⟩', -2.6], ['known levels', 0.9]];
const ROWY = STACK.y + (STACK.h + STACK.gap), PER = SMALL ? 5 : 8, Y0 = STACK.y - 1.0;   // the specks start under the axis words
const s2 = {
  cam: CAM,
  build(g) {
    this.ch = new Chart(g);
    this.cards = CARDS.map(([t, x]) => { const p = put(pill(t, { color: HEX(0xe2c4ff), border: HEX(C.alpha), size: 0.85 }), x, ROWY, 0.4); g.add(p); return p; });
    this.head = put(label("this nucleus's own measured values", { size: 0.8, anchor: 'left', color: SOFT }), -9.4, ROWY + 1.25, 0.4); g.add(this.head);
    // a thin purple lead from the cards to their slab
    this.lead = new THREE.Mesh(new THREE.BoxGeometry(1, 0.05, 0.05), new THREE.MeshBasicMaterial({ color: C.alpha, transparent: true, opacity: 0.6 }));
    const x0 = 3.2, x1 = STACK.x - STACK.w / 2; this.lead.scale.x = Math.max(0.01, x1 - x0); this.lead.position.set((x0 + x1) / 2, ROWY, 0.2); g.add(this.lead);
    this.specks = new Pool(g, CARDS.length * PER, 0.09);
    this.cap = put(dynLabel({ size: 0.95, anchor: 'center', weight: 600, color: INK }), 0.5, CAPY, 0.6); g.add(this.cap);
    this.pickables = [...this.ch.stack.pickables, this.ch.dots.ring, this.ch.ter.mesh, ...this.cards];
    this.cards.forEach((c) => (c.userData.card = true));
  },
  enter(S) { S.set('layer', 2); S.to('reveal', 1); S.to('anchor', 0); S.to('bandOn', 0); },
  mount(S) { press('reveal', true); press('ms0', S.target.ms < 0.5); press('ms1', S.target.ms >= 0.5); },
  frame(S, dt) {
    this.ch.frame(S, dt);
    const m = clamp(S.ms, 0, 1);
    this.cards.forEach((c) => (c.material.opacity = 0.3 + 0.7 * m)); this.head.material.opacity = 0.45 + 0.55 * m; this.lead.material.opacity = 0.15 + 0.5 * m;
    // the specks: each card's values sink into the landscape below it (only while the switch is on)
    this.specks.begin();
    if (m > 0.02 && !REDUCED && dt > 0) CARDS.forEach(([, x], j) => {
      const u0 = (x - XW(0)) / 24, yt = YW(engine(clamp(u0, 0, 1))) + 0.1;
      for (let k = 0; k < PER; k++) {
        const ph = (S.time * 0.42 + k / PER + j * 0.17) % 1, y = Y0 - (Y0 - yt) * ph * ph, wob = 0.25 * Math.sin(k * 2.3 + j + S.time * 1.3) * (1 - ph);
        this.specks.add(x + wob, y, 0.35, C.alpha, 1 - 0.5 * ph, 1.5 * m * smooth(0, 0.08, ph) * (1 - smooth(0.85, 1, ph)));
      }
    });
    this.specks.end();
    this.cap.set(S.ms > 0.5 ? 'own measured values: the line barely moves' : 'global rule', S.ms > 0.5 ? HEX(0xe2c4ff) : INK);
  },
  tip(hit) {
    if (hit && hit.object.userData.card) return "<b>This nucleus's own measured values</b><br>level spacing D0, strength functions S0 and S1, average gamma width ⟨Γγ⟩, known levels";
    return chartTip(hit);
  },
};
export default s2;
