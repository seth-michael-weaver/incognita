/* Chapter 24 in 3D: level densities, matched. One scene per step of js/ch/densities.js, which supplies the text and the
 * controls (δW, Eₓ, the scale on ã, the "tangent" button); the physics is that chapter's, ported in densities/common.js
 * (Ignatyuk's a(U), the Fermi gas, the constant-temperature tangent, the matching root and its fallback, D₀), so the
 * numbers match the 2D page. */
import fg from './densities/s1.js?v=1c56e83d';
import ct from './densities/s2.js?v=1c56e83d';
import root from './densities/s3.js?v=1c56e83d';
import fail from './densities/s4.js?v=1c56e83d';
import d0 from './densities/s5.js?v=1c56e83d';

export default {
  setup(S) {
    // as the 2D chapter: one state for all five steps (the Eₓ slider of steps 2 and 3 is the same value)
    S.set('mode', 'fg'); S.to('dW', 1, true); S.to('Ex', 7, true); S.to('as', 1, true); S.to('tang', 0, true);
    S.Ex = 7; S.bis = 0; S.dot = 0;
    const press = (on) => document.querySelectorAll('#panel [data-act="tang"]').forEach((b) => b.setAttribute('aria-pressed', String(on)));
    S.pressTang = press;
    S.on('tang', () => { const on = S.target.tang < 0.5; S.to('tang', on ? 1 : 0); press(on); });
  },
  steps: [fg, ct, root, fail, d0],
};
