/* Chapter 10 in 3D: gamma-ray emission. One scene per step of js/ch/gamma.js, which supplies the text and controls
 * (sliders E0, A, beta, J0, lgE; buttons emit, drop); setup(S) mirrors that chapter's state and handlers, and the physics
 * (gamma/common.js) is that chapter's, so the numbers match the 2D page. */
import { rng } from './engine.js?v=842dc8ba';
import { walk, ETOP } from './gamma/common.js?v=842dc8ba';
import emit from './gamma/s1.js?v=842dc8ba';
import gdr from './gamma/s2.js?v=842dc8ba';
import m1 from './gamma/s3.js?v=842dc8ba';
import cascade from './gamma/s4.js?v=842dc8ba';
import isomer from './gamma/s5.js?v=842dc8ba';
import capture from './gamma/s6.js?v=842dc8ba';

export default {
  setup(S) {
    S.set('mode', 'emit'); S.to('E0', 8, true); S.to('A', 112, true); S.to('beta', 0.25, true); S.to('J0', 2, true); S.to('lgE', 0, true);
    S.dropN = 0; S.autoDrop = 0; S.emQueue = 0; S.paths = [];
    S.on('emit', () => { S.emQueue += 100; });
    S.on('drop', () => {
      S.dropN++; S.autoDrop = 0; const r = rng(S.dropN * 131 + 7); const j2 = 2 * Math.round(1 + r() * 3) + 1;
      S.paths.push({ p: walk(ETOP - r() * 1.5, j2, r), t0: S.time }); if (S.paths.length > 4) S.paths.shift();
    });
  },
  steps: [emit, gdr, m1, cascade, isomer, capture],
};
