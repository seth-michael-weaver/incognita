/* Chapter 18 in 3D: neutron moderation. One scene per step of js/ch/slowing.js, which supplies the text and controls
 * (Hydrogen / Oxygen / Fire again, Chemical binding, the energy slider lgE). The collisions (free gas at kT, bound
 * hydrogen trading quanta) and the scattering law are that chapter's (slowing/common.js, slowing/s3.js), so the numbers
 * match the 2D page. setup(S) mirrors its state and button handlers. */
import { restart, press } from './slowing/common.js?v=1c56e83d';
import walk from './slowing/s1.js?v=1c56e83d';
import bonds from './slowing/s2.js?v=1c56e83d';
import map from './slowing/s3.js?v=1c56e83d';

export default {
  setup(S) {
    S.set('mode', 'walk'); S.set('A', 1); S.set('bind', 0); S.to('bindV', 0, true); S.to('looseV', 0, true); S.set('lgE', -1); S.Eshow = 0.1;
    S.press = press;
    S.on('tgtH', () => { S.set('A', 1); press('tgtH', true); press('tgtO', false); restart(S); });
    S.on('tgtO', () => { S.set('A', 16); S.set('bind', 0); S.to('bindV', 0); press('tgtH', false); press('tgtO', true); restart(S); });
    S.on('again', () => restart(S));
    S.on('bind', () => {
      const on = !S.bind; S.set('bind', on ? 1 : 0); S.to('bindV', on ? 1 : 0); S.to('looseV', on || S.mode !== 'bound' ? 0 : 1); press('bind', on);
      if (S.mode !== 'map') { if (S.A !== 1) { S.set('A', 1); press('tgtH', true); press('tgtO', false); } restart(S); }
    });
    restart(S);
  },
  steps: [walk, bonds, map],
};
