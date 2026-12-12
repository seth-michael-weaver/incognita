/* Chapter 11 in 3D: the emission cascade. One scene per step of js/ch/cascade.js, which supplies the text and controls;
 * the physics (the small flux-propagation model, first-emission spectrum, exclusive histories) is that chapter's, ported
 * in cascade/phys.js, so the numbers match the 2D page. setup(S) mirrors the 2D chapter's state and buttons; each
 * scene's enter(S) does what the 2D chapter's step function does (initial slider values, fresh starts). */
import { rng } from './engine.js?v=842dc8ba';
import { CHANNELS, model, samplePath, ST } from './cascade/common.js?v=842dc8ba';
import second from './cascade/s1.js?v=842dc8ba';
import chart from './cascade/s2.js?v=842dc8ba';
import topdown from './cascade/s3.js?v=842dc8ba';
import channels from './cascade/s4.js?v=842dc8ba';
import ends, { fireBatch } from './cascade/s5.js?v=842dc8ba';

export default {
  setup(S) {
    S.set('mode', 'second'); S.to('E', 15, true); S.chan = 0; S.fireN = 0; S.chanT = 0; S.tdRestart = 0;
    S.on('fire', () => {
      S.fireN++; const E = S.target.E, m = model(E), r = rng(S.fireN * 53 + 1);
      if (S.mode === 'ends') fireBatch(S, E, 200);
      else { for (let i = 0; i < 200; i++) ST.hops.push(samplePath(m, r, S.time + i * 0.02)); if (ST.hops.length > 800) ST.hops.splice(0, ST.hops.length - 800); }
    });
    S.on('next', () => { S.chan = (S.chan + 1) % CHANNELS.length; S.chanT = S.time; });
    S.on('restart', () => { S.tdRestart++; });
  },
  steps: [second, chart, topdown, channels, ends],
};
