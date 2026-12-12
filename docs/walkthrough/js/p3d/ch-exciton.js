/* Chapter 26 in 3D: the exciton model, in numbers. One scene per step of js/ch/exciton.js, which supplies the text and
 * controls; the physics (particle-hole densities with the Pauli term, lambda+ and W, the never-come-back chain, the
 * spectrum by stage, the pre-equilibrium share, the toy second escape) is that chapter's, ported in exciton/common.js.
 * The recurring picture: the exciton ladder n = 3, 5, ... 11 as a staircase that nuclei step down, leaking neutrons. */
import omega from './exciton/s1.js?v=1c56e83d';
import rates from './exciton/s2.js?v=1c56e83d';
import master from './exciton/s3.js?v=1c56e83d';
import spec from './exciton/s4.js?v=1c56e83d';
import frac from './exciton/s5.js?v=1c56e83d';
import multi from './exciton/s6.js?v=1c56e83d';

// step 6 forces its own 30 MeV and gives the visitor's energy back on leaving (as the 2D chapter does)
const einBack = (S) => { if (S.einKeep != null) { S.to('Ein', S.einKeep); S.einKeep = null; } };
const withBack = (sc) => { const e = sc.enter; sc.enter = function (S) { einBack(S); if (e) e.call(this, S); }; return sc; };

export default {
  setup(S) {
    S.set('mode', 'omega'); S.to('pp', 3, true); S.to('Ein', 20, true); S.to('c1', 1, true); S.to('pauliOn', 1, true);
    S.einKeep = null;
    const press = (on) => document.querySelectorAll('#panel [data-act="pauli"]').forEach((b) => b.setAttribute('aria-pressed', String(on)));
    S.on('pauli', () => { const on = S.target.pauliOn < 0.5; S.to('pauliOn', on ? 1 : 0); press(on); });
    S.pressPauli = press;
  },
  steps: [
    Object.assign(withBack(omega), { mount(S) { S.pressPauli(S.target.pauliOn > 0.5); } }),
    withBack(rates), withBack(master), withBack(spec), withBack(frac), multi,
  ],
};
