/* Chapter 5 in 3D: the optical model. One scene per step of js/ch/omp.js, which supplies the text and controls; the
 * physics (k = 0.2197 sqrt(E), the eikonal wave through a complex well, the schematic T_l and sigma_R) is that chapter's,
 * in omp/common.js. Steps 1-3 share one wave-sheet scene (omp/wave.js); 4 the rings and the volley; 5 the swing distance;
 * 6 the sum. */
import { TAU, rng } from './engine.js?v=842dc8ba';
import { shots, resetTally } from './omp/common.js?v=842dc8ba';
import wave1 from './omp/s1.js?v=842dc8ba';
import wave2 from './omp/s2.js?v=842dc8ba';
import wave3 from './omp/s3.js?v=842dc8ba';
import rings from './omp/s4.js?v=842dc8ba';
import swing from './omp/s5.js?v=842dc8ba';
import sum from './omp/s6.js?v=842dc8ba';

export default {
  setup(S) {
    S.set('mode', 'wave'); S.to('Wshow', 0, true); S.to('V', 0, true); S.to('W', 7, true); S.to('E', 8, true); S.to('L', 3, true);
    S.to('nucAlpha', 0.35, true); S.to('ringMix', 0, true); S.to('hillMix', 0, true);
    S.on('sum', () => { S.sumT0 = S.time; });
    S.on('fire', () => {
      resetTally(); shots.length = 0; const r = rng((performance.now() | 0) + 1);
      for (let i = 0; i < 200; i++) shots.push({ b: Math.sqrt(r()) * 1.0, a: r() * TAU, u: r(), t0: S.time + i * 0.012 });
    });
  },
  steps: [wave1, wave2, wave3, rings, swing, sum],
};
