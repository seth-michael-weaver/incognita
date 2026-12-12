/* Chapter 14 in 3D: fission products and decay heat. One scene per step of js/ch/products.js, which supplies the text and
 * controls; the physics (two-hump mass yield, Z ~ 92 A / 236, Way-Wigner decay heat after a year at 3000 MW) is that
 * chapter's, in products/common.js. Step 1: the yield as glowing columns with the chosen pair of pieces under them;
 * step 2: a fuel bundle fading as its decays die away, over the decay-heat curve. */
import yieldScene from './products/s1.js?v=ad7d4343';
import heatScene from './products/s2.js?v=ad7d4343';

export default {
  // the 2D chapter's state, unchanged: which picture, the chosen light mass, the time after shutdown (log10 of seconds)
  setup(S) { S.set('mode', 'yield'); S.set('pick', 95); S.set('lgt', 0); S.tShow = 1; S.tOut = ''; },
  steps: [yieldScene, heatScene],
};
