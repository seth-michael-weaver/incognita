/* Chapter 22 in 3D: Hauser-Feshbach, channel by channel. One scene per step of js/ch/hauser.js, which supplies the text
 * and controls (sliders lgE, jb, nch; buttons w0 / w1); setup(S) mirrors that chapter's state and handlers. The numbers
 * come from the 2D chapter's own functions (WT.mods.hauser.calc: transmissions, J^pi blocks, Moldauer, HRTW), so they
 * match the 2D page exactly. Scenes are in js/p3d/hauser/. */
import tlj from './hauser/s1.js?v=ad7d4343';
import group from './hauser/s2.js?v=ad7d4343';
import wfc from './hauser/s3.js?v=ad7d4343';
import curves from './hauser/s4.js?v=ad7d4343';
import limit from './hauser/s5.js?v=ad7d4343';

export default {
  setup(S) {
    S.set('mode', 'tlj'); S.to('lgE', -0.3, true); S.to('jb', 2, true); S.to('nch', 30, true); S.to('withW', 1, true);
    S.Eshow = 0.5; S.jbShow = ''; S.lim = 0;
    // the two buttons of step 3 show which calculation is on (as in 2D, where they live under #hauser)
    const press = (on) => document.querySelectorAll('#panel [data-act="w0"], #panel [data-act="w1"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.act === on)));
    S.on('w0', () => { S.to('withW', 0); press('w0'); });
    S.on('w1', () => { S.to('withW', 1); press('w1'); });
  },
  steps: [tlj, group, wfc, curves, limit],
};
