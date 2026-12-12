/* Chapter 9 in 3D: compound-nucleus decay. One scene per step of js/ch/decay.js, which supplies the text and controls;
 * setup(S) mirrors that chapter's state, initial values and button handlers. The physics (Hauser-Feshbach shares
 * T x rho, evaporation, the Coulomb hill with WKB tunnelling, spin drawers, width fluctuations, the three fates of an
 * absorbed neutron) is the 2D chapter's, ported unchanged in decay/common.js. */
import { wfNew } from './decay/common.js?v=3b095466';
import s1 from './decay/s1.js?v=3b095466';
import s2 from './decay/s2.js?v=3b095466';
import s3 from './decay/s3.js?v=3b095466';
import s4 from './decay/s4.js?v=3b095466';
import s5 from './decay/s5.js?v=3b095466';
import s6 from './decay/s6.js?v=3b095466';
import s7 from './decay/s7.js?v=3b095466';

export default {
  setup(S) {
    S.set('mode', 'doors'); S.to('E', 10, true); S.to('spare', 5, true); S.to('eps', 3, true); S.to('J', 2, true); S.to('Nch', 2, true); S.to('Einc', 8, true);
    S.to('alpha', 0, true); S.cb = null;
    S.wf = { seed: 1, x: [], y: [], el: 0, tot: 0, queue: 0, key: '1:2' }; wfNew(S.wf, S.wf.seed);   // key = seed:Nch, so a Fire before the scene's first frame is kept
    S.on('toggleAlpha', () => { S.to('alpha', S.target.alpha > 0.5 ? 0 : 1); S.cb = null; });
    S.on('fire', () => { S.wf.queue += 40; });
    S.on('reroll', () => { S.wf.seed++; S.wf.key = null; });
  },
  steps: [s1, s2, s3, s4, s5, s6, s7],
};
