import { THREE, C, clamp, SMALL, REDUCED, label, dynLabel, glowSprite, fresnelBall, dashed, setLine, arrow, packNucleons, protonSet, nucleonMesh } from '../engine.js?v=ad7d4343';
import { fE1, fSF, fSC, fUP, EM } from './phys.js?v=ad7d4343';
import { chart, hitE, Curve, samples, sci, put, INK, SOFT, WARM, YEL, PUR, COOL } from './common.js?v=ad7d4343';

// ================================================================ step 2: M1, spin-flip, scissors, upbend
// The same kind of chart (0 to 12 MeV, log strength). Purple: the total M1 strength, with its three parts dashed
// (spin-flip purple, scissors blue, upbend orange); the yellow line behind is E1 (T = 0.7 MeV), drawn faint. An orange
// marker line stands where M1 overtakes E1, with the energy written beside it. Above the chart float the two motions that
// make the M1 bumps, each over its own bump: the scissors (a stretched proton cloud and a stretched neutron cloud rocking
// against each other; the stretch and the rocking follow beta, nothing moves at beta = 0) and the spin-flip (a nucleon
// whose spin turns over).
const W = 24, H = 13, T1 = 0.7;
const s2 = {
  cam: SMALL ? [[2, 4, 44], [0, 2.6, 0]] : [[-1.5, 4.5, 35], [0.2, 2.7, 0]],
  build(g) {
    const ch = this.ch = chart(g, { w: W, h: H, e1: 12, log: [-10, -6], ticks: [0, 2, 4, 6, 8, 10, 12].map((e) => [e, `${e}`]),
      title: 'M1 strength f (MeV⁻³), A = 57', xTitle: 'photon energy Eγ (MeV)' });
    const G = ch.grp, X = ch.X, Y = ch.Y;
    this.e1 = new Curve(G, 200, { color: C.photon, w: 0.1, opacity: 0.45, box: ch, z: 0.03 });
    this.e1.set(samples(ch, (e) => fE1(e, T1, 1), 0.05, 12, 200));
    this.sf = new Curve(G, 200, { color: C.alpha, w: 0.08, dash: 0.35, gap: 0.25, opacity: 0.85, box: ch, z: 0.05 });
    this.sf.set(samples(ch, fSF, 0.05, 12, 200));
    this.sc = new Curve(G, 160, { color: C.cool, w: 0.08, dash: 0.25, gap: 0.22, box: ch, z: 0.05 });
    this.ub = new Curve(G, 160, { color: C.warm, w: 0.08, dash: 0.18, gap: 0.2, box: ch, z: 0.05 });
    this.tot = new Curve(G, 220, { color: C.alpha, w: 0.15, halo: 0.1, fill: 0.06, bright: 1.15, box: ch, z: 0.07 });
    // names on the curves (as on the 2D page)
    G.add(put(label('spin-flip', { size: 0.8, anchor: 'center', color: PUR, weight: 600 }), X(10.6), Y(fSF(10.6)) - 0.75, 0.5));
    G.add(put(label('faint: E1 at T = 0.7 MeV', { size: 0.8, anchor: 'center', color: YEL }), X(7.6), Y(fE1(7.6, T1, 1)) + 1.5, 0.5));
    this.lSc = put(dynLabel({ size: 0.8, anchor: 'left', color: COOL, weight: 600 }), X(4.3), Y(Math.pow(10, -9.72)), 0.5); G.add(this.lSc);
    this.lUb = put(label('upbend', { size: 0.8, anchor: 'left', color: WARM, weight: 600 }), X(0.25), Y(fUP(0.25, 1)) + 0.75, 0.5); G.add(this.lUb);
    // where M1 overtakes E1: a marker line, a glowing point and the words
    this.mk = dashed([[0, ch.y0, 0.12], [0, ch.y1, 0.12]], C.warm, 0.22, 0.16, 0.9); G.add(this.mk);
    this.mkDot = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(C.warm).multiplyScalar(1.2) })); this.mkDot.renderOrder = 7; G.add(this.mkDot);
    this.mkG = glowSprite(C.warm, 1.5, 0.55); this.mkG.renderOrder = 7; G.add(this.mkG);
    this.lMk = dynLabel({ size: 0.86, anchor: 'left', color: WARM, weight: 700 }); G.add(this.lMk);
    // ---- the scissors, over the scissors bump (3 MeV)
    const NA = 57, pk = this.pk = packNucleons(NA, 25), isP = this.isP = protonSet(pk, NA, 26);
    this.scg = put(new THREE.Group(), X(3), ch.y1 + 4.0, 1.2); this.scg.scale.setScalar(0.3); G.add(this.scg);
    this.nm = nucleonMesh(NA); const cc = new THREE.Color(); pk.P.forEach((_, i) => this.nm.setColorAt(i, cc.setHex(isP(i) ? C.proton : C.neutron))); this.scg.add(this.nm);
    this.shP = fresnelBall(pk.R + 0.9, C.proton, 2.2, 0.55); this.shN = fresnelBall(pk.R + 0.9, C.neutron, 2.2, 0.55); this.scg.add(this.shP, this.shN);
    this.lScis = dynLabel({ size: 0.8, anchor: 'center', color: SOFT }); put(this.lScis, X(3), ch.y1 + 7.0, 1.2); G.add(this.lScis);
    G.add(put(label('scissors mode', { size: 0.86, anchor: 'center', color: COOL, weight: 600 }), X(3), ch.y1 + 7.9, 1.2));
    // ---- the spin-flip, over its bump (41 A^-1/3 MeV)
    this.sfg = put(new THREE.Group(), X(EM), ch.y1 + 3.9, 1.2); G.add(this.sfg);
    const nb = new THREE.Mesh(new THREE.SphereGeometry(0.55, 28, 20), new THREE.MeshPhysicalMaterial({ color: C.neutron, roughness: 0.32, clearcoat: 0.7 })); this.sfg.add(nb);
    this.spin = arrow(C.ink, 0.1); this.sfg.add(this.spin); this.spinA = new THREE.Vector3(); this.spinB = new THREE.Vector3();
    this.spinRing = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.04, 6, 48), new THREE.MeshBasicMaterial({ color: C.alpha, transparent: true, opacity: 0.5 })); this.spinRing.rotation.y = Math.PI / 2; this.sfg.add(this.spinRing);
    G.add(put(label('spin-flip', { size: 0.86, anchor: 'center', color: PUR, weight: 600 }), X(EM), ch.y1 + 7.9, 1.2));
    G.add(put(label('a nucleon’s spin turns over', { size: 0.8, anchor: 'center', color: SOFT }), X(EM), ch.y1 + 7.0, 1.2));
    this.pickables = [ch.pick, this.nm, nb];
    this.nm.userData.scis = true; nb.userData.sf = true;
    this.key = ''; this._m = new THREE.Matrix4(); this._v = new THREE.Vector3(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); this._s = new THREE.Vector3(1, 1, 1);
  },
  enter(S) { S.set('mode', 'm1'); },
  mount(S) { S.press(S.target.up > 0.5); },
  frame(S, dt) {
    const ch = this.ch, X = ch.X, Y = ch.Y, beta = clamp(S.beta, 0, 0.35), up = clamp(S.up, 0, 1);
    const key = `${beta.toFixed(4)}|${up.toFixed(4)}`;
    if (key !== this.key) {
      this.key = key;
      // the upbend fades with the button (the eased switch scales it, so off really is off)
      const tot = (e) => fSF(e) + fSC(e, beta) + fUP(e, 1) * up;
      this.tot.set(samples(ch, tot, 0.05, 12, 220));
      this.sc.setOpacity(beta > 0.005 ? 1 : 0); if (beta > 0.005) this.sc.set(samples(ch, (e) => fSC(e, beta), 0.3, 8, 160));
      this.ub.setOpacity(0.9 * up); if (up > 0.01) this.ub.set(samples(ch, (e) => fUP(e, 1) * up, 0.05, 8, 160));
      this.lSc.visible = beta > 0.05; this.lSc.set(`scissors, β = ${beta.toFixed(2)}`);
      this.lUb.visible = up > 0.5;
      let cross = null; for (let e = 0.1; e < 6; e += 0.02) if (tot(e) < fE1(e, T1, 1)) { cross = e; break; }
      const on = cross && cross > 0.15; this.mk.visible = this.mkDot.visible = this.mkG.visible = !!on;
      if (on) {
        const x = X(cross), y = Y(fE1(cross, T1, 1)); setLine(this.mk, [[x, ch.y0, 0.12], [x, ch.y1, 0.12]]); this.mkDot.position.set(x, y, 0.2); this.mkG.position.set(x, y, 0.22);
        this.lMk.set(`M1 > E1 below ${cross.toFixed(1)} MeV`); this.lMk.center.set(0, 0.5); this.lMk.position.set(x + 0.3, ch.y1 - 0.8, 0.3);
      } else { this.lMk.set('E1 dominates at every energy here', SOFT); this.lMk.center.set(0, 0.5); this.lMk.position.set(X(1.2), ch.y1 - 0.8, 0.3); }
      this.lScis.set(beta > 0.01 ? 'protons rock against neutrons' : 'β = 0: round, nothing to rock');
    }
    // the scissors: two clouds stretched along their own axis, rocking in opposite directions
    const t = S.time, a = REDUCED || dt === 0 ? beta * 0.7 : Math.sin(t * 3) * beta * 0.9, sx = 1 + beta, sy = 1 - beta * 0.6;
    this.pk.P.forEach((p, i) => {
      const ang = this.isP(i) ? a : -a, c = Math.cos(ang), s = Math.sin(ang), x = p.x * sx, y = p.y * sy;
      this._v.set(x * c - y * s, x * s + y * c, p.z * sy); this.nm.setMatrixAt(i, this._m.compose(this._v, this._q, this._s));
    });
    this.nm.instanceMatrix.needsUpdate = true;
    for (const [sh, ang] of [[this.shP, a], [this.shN, -a]]) { sh.scale.set(sx, sy, sy); sh.rotation.z = ang; }
    // the spin: up for a while, turns over, down for a while, turns back (a still picture: up)
    const ph = REDUCED || dt === 0 ? 0 : (t / 3) % 2, ang = Math.PI * (ph < 1 ? clamp((ph - 0.6) / 0.4, 0, 1) : 1 - clamp((ph - 1.6) / 0.4, 0, 1));
    this.spinA.set(-1.5 * Math.sin(ang), -1.5 * Math.cos(ang), 0); this.spinB.set(2.0 * Math.sin(ang), 2.0 * Math.cos(ang), 0); this.spin.set(this.spinA, this.spinB, 0.085);
    if (!REDUCED) this.scg.rotation.y = 0.3 * Math.sin(t * 0.4);
  },
  tip(hit, S) {
    if (!hit) return '';
    const u = hit.object.userData;
    if (u.scis) return `<b>The scissors mode</b><br>In a stretched (deformed) nucleus the protons and the neutrons rock against each other like the blades of scissors. Its strength grows as β²; here β = ${S.beta.toFixed(2)}.`;
    if (u.sf) return `<b>The spin-flip</b><br>A nucleon's spin turns over: the M1 resonance near 41 A<sup>−1/3</sup> ≈ ${EM.toFixed(1)} MeV.`;
    const e = hitE(this.ch, hit); if (e == null || e < 0.05) return '';
    const up = clamp(S.up, 0, 1), tot = fSF(e) + fSC(e, S.beta) + fUP(e, 1) * up;
    return `<b>Eγ = ${e.toFixed(1)} MeV</b><br>M1 total: ${sci(tot)} MeV⁻³<br>E1 (T = 0.7 MeV): ${sci(fE1(e, T1, 1))} MeV⁻³`;
  },
};
export default s2;
