/* Chapter 23 in 3D: the optical model, solved. One scene per step of js/ch/optical.js, which supplies the text and the
 * controls (E, L, "Switch off absorption", "Switch off spin-orbit"); setup and the per-step entries mirror that chapter's,
 * and the physics (KD03 for n + iron-56, Numerov, matching to S) is its own, in optical/common.js, so the numbers match. */
import { clamp } from './engine.js?v=ad7d4343';
import { press } from './optical/common.js?v=ad7d4343';
import pot from './optical/s1.js?v=ad7d4343';
import wave from './optical/s2.js?v=ad7d4343';
import smat from './optical/s3.js?v=ad7d4343';
import so from './optical/s4.js?v=ad7d4343';
import sums from './optical/s5.js?v=ad7d4343';
import s0 from './optical/s6.js?v=ad7d4343';

// the 2D page's step entries, then the scene's own
const on = (sc, f) => Object.assign({}, sc, { enter(S) { f(S); sc.enter && sc.enter.call(this, S); }, mount(S, el) { press('abs', S.target.absOn < 0.5); press('so', S.target.soOn < 0.5); sc.mount && sc.mount.call(this, S, el); } });

export default {
  setup(S) {
    S.set('mode', 'pot'); S.to('E', 5, true); S.to('L', 1, true); S.to('absOn', 1, true); S.to('soOn', 1, true);
    S.probes = []; S.spawn = 0; S.sweep = 0;
    S.on('abs', () => { const off = S.target.absOn > 0.5; S.to('absOn', off ? 0 : 1); press('abs', off); S.path = null; });
    S.on('so', () => { const off = S.target.soOn > 0.5; S.to('soOn', off ? 0 : 1); press('so', off); });
  },
  steps: [
    on(pot, (S) => { S.set('mode', 'pot'); }),
    on(wave, (S) => { S.set('mode', 'wave'); S.to('absOn', 1); }),          // step 3's switch must not carry back here
    on(smat, (S) => { S.set('mode', 'smat'); S.set('L', 1); }),              // its own wave: l = 1, not whatever step 2 left
    on(so, (S) => { S.set('mode', 'so'); }),
    on(sums, (S) => { S.set('mode', 'sums'); if (S.target.E > 50 || S.target.E < 0.2) S.to('E', clamp(S.target.E, 0.2, 50)); }),   // this step's slider runs 0.2 to 50 MeV
    on(s0, (S) => { S.set('mode', 's0'); }),
  ],
};
