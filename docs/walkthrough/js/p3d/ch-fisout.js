/* Chapter 13 in 3D: fission neutrons. One scene per step of js/ch/fisout.js, which supplies the text and the buttons
 * (f100, f1000, clear); the physics is that chapter's (the measured P(nu) for uranium-235, the Watt spectrum sampled as
 * OpenMC does, 0.0158 delayed neutrons per fission with the six Keepin groups' waits), in js/p3d/fisout/common.js. */
import { setupState } from './fisout/common.js?v=3b095466';
import s1 from './fisout/s1.js?v=3b095466';
import s2 from './fisout/s2.js?v=3b095466';
import s3 from './fisout/s3.js?v=3b095466';

export default { setup(S) { setupState(S); }, steps: [s1, s2, s3] };
