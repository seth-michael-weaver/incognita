/* Chapter 16 in 3D: time-of-flight measurements. One scene per step of js/ch/tof.js, which supplies the text and the
 * sliders (Lv: flight path in m; lgT: log10 of the sample thickness in um; lgDt: log10 of the pulse width in us). The
 * physics, the Monte Carlo counts and the fit are that chapter's (see tof/common.js), so the numbers match the 2D page. */
import { sync } from './tof/common.js?v=1c56e83d';
import flight from './tof/s1.js?v=1c56e83d';
import thin from './tof/s2.js?v=1c56e83d';
import thick from './tof/s3.js?v=1c56e83d';
import blur from './tof/s4.js?v=1c56e83d';
import fitting from './tof/s5.js?v=1c56e83d';

export default {
  setup(S) { S.set('Lv', 50); S.set('lgT', 1.5); S.set('lgDt', -1); S.set('mode', 0); sync(S); },
  steps: [flight, thin, thick, blur, fitting],
};
