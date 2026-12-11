/* Chapter 3 in 3D: why nuclei hold together. One scene per step of js/ch/binding.js, which supplies the text and controls;
 * the data are that chapter's (binding energy per nucleon from AME2020 masses, the most tightly bound isobar for each A)
 * and so are the formulas (energy released by a split Q = A1 b(A1) + A2 b(A2) - 236 b(236)). Scenes in js/p3d/binding/. */
import curve from './binding/s1.js?v=25825f42';
import split from './binding/s2.js?v=25825f42';

export default {
  // as the 2D chapter: mode (0 curve, 1 split), the chosen A, the lighter fragment, and the Fusion chapter's 'fuse'
  setup(S) { S.set('mode', 0); S.set('pick', 56); S.set('frag', 95); S.set('fuse', 2); },
  steps: [curve, split],
};
