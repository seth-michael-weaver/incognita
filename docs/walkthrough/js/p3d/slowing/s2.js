import { walkScene } from './walk.js?v=842dc8ba';
import { restart, press } from './common.js?v=842dc8ba';

// ================================================================ step 2: below about 1 eV the molecule's bonds shape each bounce
// (the scene is in walk.js; this step lights the bonds, flashes the fixed amounts, shades the chart below 1 eV)
const s2 = walkScene(1);
s2.enter = (S) => {
  S.set('mode', 'bound'); S.to('looseV', 0);
  if (S.A !== 1 || !S.bind) { S.set('A', 1); S.set('bind', 1); S.to('bindV', 1); press('tgtH', true); press('tgtO', false); restart(S); }
  press('bind', !!S.bind);
};
export default s2;
