/* Chapter "The landscape of nuclei" in 3D. One scene per step of js/ch/landscape.js, which supplies the text and the
 * sliders; the data are that chapter's (js/data/chart3d.js: AME2020 binding per nucleon, NUBASE2020 half-lives,
 * INCOGNITA tier), drawn as a chart of nuclides lying on the floor, one block per nucleus (files in js/p3d/landscape/). */
import chart from './landscape/s1.js?v=25825f42';
import valley from './landscape/s2.js?v=25825f42';
import roll from './landscape/s3.js?v=25825f42';
import tiers from './landscape/s4.js?v=25825f42';

export default {
  // the 2D chapter's state: the element row picked (zSel), the mass chain followed (aSel), when the roll started
  setup(S) { S.to('zSel', 26, true); S.to('aSel', 137, true); S.rollT = 0; },
  steps: [chart, valley, roll, tiers],
};
