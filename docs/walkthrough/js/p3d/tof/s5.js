import { C, SMALL, REDUCED } from '../engine.js?v=1c56e83d';
import { GN, fit, fitTick, mc, sync, count } from './common.js?v=1c56e83d';
import { rig, CAM, LEGEND } from './rig.js?v=1c56e83d';

// ================================================================ step 5: working backwards, the fit
// The same experiment; now the fit's current guess is a blue curve on the chart. It starts from a neutron width nearly
// four times too large and changes it step by step (the 2D chapter's search, a step every 0.35 s); each accepted change
// leaves a faint copy that sinks back into the chart and fades, so you see the guesses walk onto the dots. The readout is
// the 2D one: the guess, the width put into the simulation, and the misfit. Change the experiment and it starts again.
export default {
  cam: CAM,
  build(g) { this.R = rig(g, { chart: { legend: [...LEGEND, ['fit', C.cool, SMALL ? 'the fit' : 'the fit’s current guess']], fit: true }, seed: 2 }); this.pickables = this.R.pickables; this.R.chart.exp.mesh.material.opacity = 0.5; },
  enter(S) { S.set('mode', 4); S.set('lgT', 1.5); S.set('lgDt', -1); S.set('Lv', 50); sync(S); fit.key = ''; fit.T = 0; this.R.chart.clearGhosts(); this.R.beam.reset(); },
  frame(S, dt) {
    sync(S); count(S, dt);
    if (!(dt > 0)) { for (let k = 0; k < 80 && (fit.key !== mc.key || !fit.done); k++) fitTick(S); }   // reduced motion: show where the fit lands
    else { fit.T -= dt; if (fit.T <= 0 || fit.key !== mc.key) { fitTick(S); fit.T = 0.35; } }
    this.R.update(S, dt); this.R.chart.setFit(fit.cur, fit.n, dt);
    const g = (1000 * Math.exp(fit.x)).toFixed(2);
    this.R.lRead.set(SMALL ? `guess Γn ${g} meV (true ${1000 * GN}) · misfit ${fit.chi.toFixed(1)}` : `fit: Γn = ${g} meV (put into the simulation: ${1000 * GN}) · misfit ${fit.chi.toFixed(1)}${fit.done ? ' · done' : ''}`);
  },
  tip(hit, S) { return this.R.tip(hit, S); },
};
