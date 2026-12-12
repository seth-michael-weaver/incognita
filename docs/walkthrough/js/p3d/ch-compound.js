/* Chapter 8 in 3D: the compound nucleus and its level density. One scene per step of js/ch/compound.js, which supplies
 * the text and controls (sliders E, Ex, U, U2, Emax; buttons hit, deform, rebin); setup(S) mirrors that chapter's state
 * and handlers, and the physics (compound/phys.js) is that chapter's, so the numbers match the 2D page. */
import { TAU, rng } from './engine.js?v=ad7d4343';
import bohr from './compound/s1.js?v=ad7d4343';
import ladder from './compound/s2.js?v=ad7d4343';
import join from './compound/s3.js?v=ad7d4343';
import shell from './compound/s4.js?v=ad7d4343';
import spin from './compound/s5.js?v=ad7d4343';
import bins, { newCascade } from './compound/s6.js?v=ad7d4343';

export default {
  setup(S) {
    S.set('mode', 'bohr'); S.to('E', 6.5, true); S.to('Ex', 6, true); S.to('U', 3, true); S.to('U2', 8, true); S.to('Emax', 14, true);
    S.to('beta', 0, true); S.hitT = 0; S.hitA = Math.PI; S.hitN = 0; S.sweep0 = -100; S.binT0 = -100; S.snap = 0; S.cascN = 0;
    S.on('hit', () => { S.hitN++; const r = rng(S.hitN * 97 + 3); S.hitA = r() * TAU; S.hitT = S.time; });
    S.on('deform', () => S.to('beta', S.target.beta > 0.1 ? 0 : 0.3));
    S.on('rebin', () => { S.binT0 = S.time; newCascade(S); });
  },
  steps: [bohr, ladder, join, shell, spin, bins],
};
