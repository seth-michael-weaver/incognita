import { SMALL } from '../engine.js?v=1c56e83d';
import { sync, count } from './common.js?v=1c56e83d';
import { rig, CAM } from './rig.js?v=1c56e83d';

// ================================================================ step 2: a thin sample, and the dip traces the cross section
// A purple sample now sits across the beam. Neutrons near 6.7 eV are caught in it (yellow flashes and two photons), so
// fewer reach the detector at the matching time. Under the beamline, the chart the experiment records: transmission
// (sample-in counts over open-beam counts) against energy, with the dots (simulated counts and their scatter), the solid
// line (what the detector records on average) and the dashed line (the cross section's shape). A faint blue line flashes
// at the energy of each neutron that reaches the detector inside the chart's window: the clock sorting them into bins.
export default {
  cam: CAM,
  build(g) { this.R = rig(g); this.pickables = this.R.pickables; },
  enter(S) { S.set('mode', 1); S.set('lgT', 0.5); S.set('lgDt', -1); S.set('Lv', 50); sync(S); this.R.beam.reset(); },
  frame(S, dt) { sync(S); count(S, dt); this.R.update(S, dt); this.R.thickRead(S); },
  tip(hit, S) { return this.R.tip(hit, S); },
};
