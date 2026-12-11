/* Chapter 4 in 3D: why reactors run on neutrons. One scene per step of js/ch/neutrons.js, which supplies the text and
 * controls (the proton energy Ep, the neutron energy lgEn = log10 of eV); the physics is that chapter's (lead-208:
 * a 50 MeV square well, the Coulomb push 1.44 Z / r outside the touching radius, WKB tunnelling, the Rutherford path),
 * in js/p3d/neutrons/common.js. */
import hill from './neutrons/s1.js?v=c1b389e9';
import flat from './neutrons/s2.js?v=c1b389e9';
import fission from './neutrons/s3.js?v=c1b389e9';

export default {
  setup(S) { S.set('Ep', 6); S.set('lgEn', -1.6); S.set('mode', 'p'); },
  steps: [hill, flat, fission],
};
