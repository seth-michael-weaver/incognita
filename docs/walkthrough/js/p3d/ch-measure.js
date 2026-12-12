/* Chapter 17 in 3D: Observables, what the engine finally reports. One scene per step of js/ch/measure.js, which supplies
 * the text and controls (E, Ein, Eout, kT sliders; the Total Monte Carlo buttons); setup(S) mirrors that chapter's state
 * and handlers, and the physics in measure/common.js is that chapter's, so the numbers match the 2D page. */
import { rng } from './engine.js?v=842dc8ba';
import { initState } from './measure/common.js?v=842dc8ba';
import area from './measure/s1.js?v=842dc8ba';
import doors from './measure/s2.js?v=842dc8ba';
import detect from './measure/s3.js?v=842dc8ba';
import angle from './measure/s4.js?v=842dc8ba';
import star from './measure/s5.js?v=842dc8ba';
import hot from './measure/s6.js?v=842dc8ba';
import tmc from './measure/s7.js?v=842dc8ba';

export default {
  setup(S) {
    S.to('E', 2, true); S.to('Ein', 30, true); S.to('Eout', 25, true); S.to('kT', 30, true);
    S.r = rng(17); S.rT = rng(99); initState(S);
    S.on('tmc1', () => { S.tmcS.queue += 1; S.tmcS.qT = 9; });
    S.on('tmc', () => { S.tmcS.queue += 10; });
    S.on('clear', () => { S.tmcS.variants.length = 0; });
  },
  steps: [area, doors, detect, angle, star, hot, tmc],
};
