import { walkScene } from './walk.js?v=ad7d4343';
import { run, restart, press } from './common.js?v=ad7d4343';

// ================================================================ step 1: each bounce off hydrogen costs about half the energy
// (the scene is in walk.js; this step shows the free nuclei: no bonds, Hydrogen / Oxygen / Fire again)
const s1 = walkScene(0);
s1.enter = (S) => {
  S.set('mode', 'walk'); S.set('bind', 0); S.to('bindV', 0); S.to('looseV', 0); press('bind', false);
  press('tgtH', S.A === 1); press('tgtO', S.A !== 1);
  if (run.bind) restart(S);
};
export default s1;
