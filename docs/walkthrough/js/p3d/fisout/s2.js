import { THREE, SMALL, dynLabel } from '../engine.js?v=842dc8ba';
import { Show, MultChart, EnergyChart, Rain, tick, kick, binNeutron, put, INK } from './common.js?v=842dc8ba';
import { nucleusTip } from './s1.js?v=842dc8ba';

// ================================================================ step 2: how fast they are born
// The same fission at the top; now each prompt neutron, tagged with its energy, flies straight into the bin of that
// energy on the right chart, faster ones sooner, and the bin grows as it lands. The light line is the measured shape
// (the Watt spectrum), scaled to the neutrons in the chart; notes point at its hump near 1 MeV and its long tail.
// The buttons send a shower of neutrons from the nucleus into the bins. The left chart (step 1) waits dimmed.
const EV = new THREE.Vector3(SMALL ? 0 : -1.5, SMALL ? 4.6 : 8.4, 0);

const s2 = {
  cam: SMALL ? [[0, 0.7, 26], [0, -0.9, 0]] : [[1.5, 2.2, 41], [0.5, -0.3, 0]],
  build(g, S) {
    this.en = new EnergyChart(g, SMALL ? { x0: -8.5, x1: 8.5, y0: -5.4, H: 4.6, notes: true } : { x0: 1.5, x1: 17, y0: -9.6, H: 8, notes: true });
    this.mult = SMALL ? null : new MultChart(g, { x0: -17, x1: -3.5, y0: -9.6, H: 8, focus: 0.35 });
    this.show = new Show(g, EV, 'sort', { target: (E, out) => this.en.top(E, out), onLand: (e, k) => binNeutron(S, e, k) });
    this.rain = new Rain(g, EV, this.mult, this.en);
    this.nf = put(dynLabel({ size: 1.1, anchor: 'center', color: INK, weight: 600, serif: true }), SMALL ? 0 : -1, SMALL ? -9.2 : -13.3, 0.5); g.add(this.nf);
    this.pickables = [this.show.mesh, ...this.en.pickables, ...(this.mult ? this.mult.pickables : [])];
  },
  enter(S) { kick(S); },
  frame(S, dt) {
    tick(S, dt, true);
    this.show.update(S, dt); this.en.update(S, dt); if (this.mult) this.mult.update(S, dt); this.rain.update(S);
    this.nf.set(`${S.fo.n} fissions`);
  },
  tip(hit, S) {
    if (!hit) return ''; const u = hit.object.userData;
    if (hit.object === this.show.mesh) return nucleusTip(this.show, S);
    if (u.bin !== undefined) return this.en.tip(u.bin, S);
    if (u.nu !== undefined) return this.mult.tip(u.nu, S);
    return '';
  },
};
export default s2;
