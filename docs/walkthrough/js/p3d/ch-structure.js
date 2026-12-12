/* Chapter 1 in 3D: what a nucleus is made of. One scene per step of js/ch/structure.js, which supplies the text and
 * controls; the physics below is that chapter's (liquid-drop masses, iron-56 levels and branchings, Weisskopf rates,
 * resonance ladders with Wigner spacings and Porter-Thomas widths), so the numbers match the 2D page. */
import { THREE, C, HEX, clamp, lerp, smooth, TAU, rng, gauss, SMALL, label, dynLabel, glowSprite, hazeColumn, fresnelBall, ball, hoop, dashedRing, line, dashed, setLine, arrow, Sparks, Pool, Photons, packNucleons, protonSet, nucleonMesh, ui } from './engine.js?v=842dc8ba';
import { BR, ECONT, FAINT, FNB, FSWEEP, FT, INK, LV, SN_SHOW, SOFT, Sa, Sn, Sp, Z0, _c, _m, _q, _s, _v, bind, buildFT, fCatch, fE, fNear, fingerLoad, fmtMag, fmtTime, put, ringStack, sup, weisskopf } from './ch1/common.js?v=842dc8ba';
import build1 from './ch1/s1.js?v=842dc8ba';
import pulling from './ch1/s2.js?v=842dc8ba';
import levels from './ch1/s3.js?v=842dc8ba';
import isomer from './ch1/s4.js?v=842dc8ba';
import shape from './ch1/s5.js?v=842dc8ba';
import finger from './ch1/s6.js?v=842dc8ba';

export default {
  setup(S) {
    S.to('N', 30, true); S.to('dJ', 2, true); S.to('Eg', 0.3, true); S.to('beta', 0.28, true); S.to('vibA', 0, true); S.to('rotW', 0, true);
    S.set('shapeKind', 'still'); S.rotAng = 0; S.rotT = null; S.pullK = 0; S.pullT0 = -100; S.marks = [null, null, null]; S.popReq = false; S.drops = []; S.seed = 3; S.slot = 0;
    S.on('pn', () => { S.pullK = 0; S.pullT0 = S.time; }); S.on('pp', () => { S.pullK = 1; S.pullT0 = S.time; }); S.on('pa', () => { S.pullK = 2; S.pullT0 = S.time; });
    S.on('excite', () => { S.popReq = true; });
    S.on('drop', () => {
      const r = rng(++S.seed * 977), path = [LV.length - 1];
      while (path[path.length - 1] !== 0 && path.length < 12) { const from = path[path.length - 1], br = BR[from] || [[0, 1]]; let u = r(), to = br[br.length - 1][0]; for (const [k, p] of br) { if (u < p) { to = k; break; } u -= p; } path.push(to); }
      S.drops.push({ t0: S.time, r, path, emitted: 0, slot: S.slot++ % 3 }); if (S.drops.length > 3) S.drops.shift();
    });
    S.on('still', () => { S.set('shapeKind', 'still'); S.to('vibA', 0); S.to('rotW', 0); });
    S.on('vib', () => { S.set('shapeKind', 'vib'); S.to('vibA', 1); S.to('rotW', 0); });
    S.on('rot', () => { S.set('shapeKind', 'rot'); S.to('vibA', 0); S.to('rotW', 1); });
    // the resonance sweep
    S.ft = 'U'; S.fplay = true; S.fpass = 0; S.fbins = []; S.fprev = -1; S.fbeam = []; S.flast = []; S.fnext = 0; S.fT0 = -100; S.fhalo = 0; S.fr = rng(77);
    S.fSetPlay = (v) => { S.fplay = v; if (S.fBtn && S.fBtn.isConnected) S.fBtn.textContent = v ? ui('pause_sweep', 'Pause the sweep') : ui('play_sweep', 'Play the sweep'); };
    S.on('fplay', () => S.fSetPlay(!S.fplay));
    const pick = (k) => () => { fingerLoad(S, k, 0.3); S.fT0 = S.time; S.fSetPlay(true); };
    S.on('fFe', pick('Fe')); S.on('fAu', pick('Au')); S.on('fU', pick('U'));
  },
  steps: [build1, pulling, levels, isomer, shape, finger],
};

