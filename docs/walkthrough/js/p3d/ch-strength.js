/* Chapter 25 in 3D: photon strength, in detail. One scene per step of js/ch/strength.js, which supplies the text and
 * controls; the physics (strength/phys.js) is that chapter's closed forms for an iron-57-like nucleus, unchanged, so the
 * numbers match the 2D page. setup(S) mirrors the 2D chapter's state and button handlers. */
import { panelEl } from './engine.js?v=1c56e83d';
import e1 from './strength/s1.js?v=1c56e83d';
import m1 from './strength/s2.js?v=1c56e83d';
import ba from './strength/s3.js?v=1c56e83d';
import gg from './strength/s4.js?v=1c56e83d';
import casc from './strength/s5.js?v=1c56e83d';

export default {
  setup(S) {
    S.set('mode', 'e1'); S.to('T', 0.7, true); S.to('beta', 0.2, true); S.to('up', 1, true); S.to('Ex', 7.6, true); S.to('scale', 1, true);
    S.sweep = 0; S.casc = null; S.hist = new Float64Array(40); S.nC = 0; S.mult = 0;
    // the two Upbend buttons (steps 2 and 5) show the same state
    S.press = (on) => panelEl.querySelectorAll('[data-act="up"], [data-act="up2"]').forEach((b) => b.setAttribute('aria-pressed', String(on)));
    const tog = () => { const on = S.target.up < 0.5; S.to('up', on ? 1 : 0); S.press(on); S.hist.fill(0); S.nC = 0; S.mult = 0; };
    S.on('up', tog); S.on('up2', tog);
    S.on('clear', () => { S.hist.fill(0); S.nC = 0; S.mult = 0; });
  },
  steps: [e1, m1, ba, gg, casc],
};
