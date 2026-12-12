/* Chapter 12 in 3D: fission. One scene per step of js/ch/fission.js, which supplies the text and the controls; the
 * physics is that chapter's (the liquid-drop and shell-carved deformation landscape, WKB and Hill-Wheeler transmission,
 * transition-state gates and the continuum, humps in series, and the multi-chance chain), in js/p3d/fission/. */
import { rng } from './engine.js?v=842dc8ba';
import { B_OUT } from './fission/common.js?v=842dc8ba';
import drop from './fission/s1.js?v=842dc8ba';
import path from './fission/s2.js?v=842dc8ba';
import tunnel from './fission/s3.js?v=842dc8ba';
import gates from './fission/s4.js?v=842dc8ba';
import series from './fission/s5.js?v=842dc8ba';
import chance from './fission/s6.js?v=842dc8ba';

export default {
  // the 2D chapter's state and buttons, unchanged
  setup(S) {
    S.set('mode', 'drop'); S.to('def', 0, true); S.to('E', 5, true); S.to('Bb', B_OUT, true); S.to('En', 7, true); S.to('shellMix', 0, true);
    S.set('jp', 'all'); S.rngS = rng(5);
    S.on('jpAll', () => S.set('jp', 'all')); S.on('jp0', () => S.set('jp', '0⁺')); S.on('jp1', () => S.set('jp', '1⁻'));
  },
  steps: [drop, path, tunnel, gates, series, chance],
};
