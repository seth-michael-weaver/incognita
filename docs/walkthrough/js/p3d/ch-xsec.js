/* Chapter 2 in 3D: what a cross section is. One scene per step of js/ch/xsec.js, which supplies the text and the
 * energy slider (lgE = log10 of the neutron energy in eV); sigma(E) and the hit-or-miss tally are that chapter's
 * (see xsec/common.js), so the numbers match the 2D page. */
import hits from './xsec/s1.js?v=3b095466';
import slower from './xsec/s2.js?v=3b095466';
import resonance from './xsec/s3.js?v=3b095466';

export default {
  setup(S) { S.set('lgE', 2); S.Eshow = 100; },
  steps: [hits, slower, resonance],
};
