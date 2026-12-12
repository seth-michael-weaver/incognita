/* Chapter 27 in 3D: from resonances to averages. One scene per step of js/ch/averages.js, which supplies the text and
 * controls; setup(S) mirrors that chapter's state and button handlers (one shared sampled ladder S.lad, the statistics
 * histograms, the Reich-Moore / single-level switch), and every number comes from its own functions
 * (WT.mods.averages.calc, see averages/common.js), so the 3D page shows what the 2D page computes. */
import { calc } from './averages/common.js?v=1c56e83d';
import levels from './averages/s1.js?v=1c56e83d';
import stats from './averages/s2.js?v=1c56e83d';
import doppler from './averages/s3.js?v=1c56e83d';
import average from './averages/s4.js?v=1c56e83d';
import regions from './averages/s5.js?v=1c56e83d';

export default {
  setup(S) {
    S.set('mode', 'rmat'); S.to('TK', 300, true); S.to('win', 12, true); S.to('res', 1, true); S.set('form', 1);
    S.seed = 21; S.lad = calc().makeLadder(S.seed); S.hs = new Float64Array(30); S.hw = new Float64Array(30); S.nL = 0; S.glide = 0; S.trace = []; S.probe = 0; S.queue = 0;
    S.addStats = (lad) => {
      const D0 = 20.9;
      for (let i = 1; i < lad.length; i++) { const s = (lad[i].e - lad[i - 1].e) / D0, b = Math.floor(s / 0.12); if (b < 30) S.hs[b]++; }
      for (const q of lad) { const y = q.z * q.z, b = Math.floor(y / 0.15); if (b < 30) S.hw[b]++; }
      S.nL++; S.newest = lad;
    };
    S.addStats(S.lad);
    S.press = () => document.querySelectorAll('#panel [data-act="rm"], #panel [data-act="bw"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.act === (S.form ? 'rm' : 'bw'))));
    S.on('rm', () => { S.set('form', 1); S.press(); S.cache = null; });
    S.on('bw', () => { S.set('form', 0); S.press(); S.cache = null; });
    S.on('more', () => { S.queue = (S.queue || 0) + 10; });
    S.on('ladder', () => { S.seed++; S.lad = calc().makeLadder(S.seed); S.cache = null; S.trace = []; S.glide = 0; S.addStats(S.lad); });
  },
  steps: [levels, stats, doppler, average, regions],
};
