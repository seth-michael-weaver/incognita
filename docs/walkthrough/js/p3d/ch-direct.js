/* Chapter 6 in 3D: direct reactions. One scene per step of js/ch/direct.js, which supplies the text and controls; setup(S)
 * mirrors that chapter's state, initial values and button handlers, and the scenes (js/p3d/direct/) port its shapes and
 * numbers: the impact-parameter fates, the rotor band and its couplings, the phonon ladder, the beta^2 push at the rim,
 * the giant-resonance systematics, the direct-capture drop and the flux shares. */
import graze from './direct/s1.js?v=842dc8ba';
import rotor from './direct/s2.js?v=842dc8ba';
import vib from './direct/s3.js?v=842dc8ba';
import dwba from './direct/s4.js?v=842dc8ba';
import giant from './direct/s5.js?v=842dc8ba';
import capture from './direct/s6.js?v=842dc8ba';
import ledger from './direct/s7.js?v=842dc8ba';

export default {
  setup(S) {
    S.set('mode', 'graze'); S.to('b', 1.0, true); S.to('beta2', 0.25, true); S.set('J', 0); S.to('lam', 2, true); S.to('nph', 1, true);
    S.to('bd', 0.2, true); S.set('gr', 'quad'); S.to('E', 14, true);
    S.kickT = -10; S.capT = -10; S.rotPaused = false;
    S.on('rpause', () => { S.rotPaused = !S.rotPaused; });
    S.on('kick', () => { S.set('J', S.J >= 8 ? 0 : S.J + 2); S.kickT = S.time; });
    S.on('ph1', () => S.to('nph', 1)); S.on('ph2', () => S.to('nph', 2));
    S.on('mono', () => S.set('gr', 'mono')); S.on('quad', () => S.set('gr', 'quad')); S.on('oct', () => S.set('gr', 'oct'));
    S.on('drop', () => { S.capT = S.time; });
  },
  steps: [graze, rotor, vib, dwba, giant, capture, ledger],
};
