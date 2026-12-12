/* Chapter 21 in 3D: how the model is layered. One scene per step of js/ch/layers.js, which supplies the text and the
 * controls; setup(S) mirrors that chapter's state and button handlers, and the picture uses its very formulas
 * (layers/common.js): one illustrative reaction, the engine's line, the own-measurement nudge, TERRA's anchoring inside
 * the measured window and the band whose width the slider scales. Scenes are in js/p3d/layers/. */
import { press } from './layers/common.js?v=1c56e83d';
import s1 from './layers/s1.js?v=1c56e83d';
import s2 from './layers/s2.js?v=1c56e83d';
import s3 from './layers/s3.js?v=1c56e83d';
import s4 from './layers/s4.js?v=1c56e83d';
import s5 from './layers/s5.js?v=1c56e83d';

export default {
  setup(S) {
    S.to('layer', 1, true); S.to('reveal', 0, true); S.to('ms', 0, true); S.to('anchor', 0, true); S.to('bandOn', 0, true);
    S.set('cov', 0.45); S.set('band', 1); S.covPct = 45; S.inside = 0;
    S.on('reveal', () => { const on = S.target.reveal < 0.5; S.to('reveal', on ? 1 : 0); press('reveal', on); });
    S.on('ms0', () => { S.to('ms', 0); press('ms0', true); press('ms1', false); });
    S.on('ms1', () => { S.to('ms', 1); press('ms0', false); press('ms1', true); });
  },
  steps: [s1, s2, s3, s4, s5],
};
