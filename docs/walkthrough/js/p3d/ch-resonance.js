/* Chapter 15 in 3D: resonances. One scene per step of js/ch/resonance.js, which supplies the text and controls; setup(S)
 * mirrors that chapter's state and button handlers, and the physics in resonance/common.js is that chapter's (GOE level
 * spacings, Porter-Thomas widths, SLBW capture, thermal value and resonance integral), so the numbers match the 2D page.
 * Scenes: resonance/s1.js .. s6.js (steps 1 and 4 share resonance/forest.js). */
import { R, makeDraws, startRoll, sd, ens } from './resonance/common.js?v=842dc8ba';
import forest from './resonance/s1.js?v=842dc8ba';
import spacing from './resonance/s2.js?v=842dc8ba';
import widths from './resonance/s3.js?v=842dc8ba';
import params from './resonance/s4.js?v=842dc8ba';
import thermal from './resonance/s5.js?v=842dc8ba';
import ensemble from './resonance/s6.js?v=842dc8ba';

export default {
  setup(S) {
    S.set('mode', 'forest'); S.to('En', 30, true); S.to('D0', 20, true); S.to('S0', 1, true); S.to('Gg', 23, true); S.to('ptMix', 1, true);
    S.on('again', () => { R.seed += 1; R.draws = makeDraws(R.seed); });
    S.on('equal', () => S.to('ptMix', 0)); S.on('pt', () => S.to('ptMix', 1));
    S.on('roll', () => startRoll(S));
    S.on('slow', () => { sd.queue += 10; });
    S.on('draw1', () => { ens.queue += 1; ens.qT = 9; });
    S.on('more', () => { ens.queue += 20; });
  },
  steps: [forest, spacing, widths, params, thermal, ensemble],
};
