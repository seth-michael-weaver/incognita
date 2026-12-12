import { THREE, C, clamp, lerp, SMALL, REDUCED, label, dynLabel, glowSprite, ball, dashed, setLine, Photons } from '../engine.js?v=ad7d4343';
import { SN, spec } from './phys.js?v=ad7d4343';
import { Curve, put, INK, SOFT, FAINT, WARM, YEL } from './common.js?v=ad7d4343';

// ================================================================ step 3: Brink-Axel
// A ridge of primary spectra standing on a glass floor. Across: photon energy (0 to 8 MeV, read on the floor's MeV lines,
// which run from front to back so any slice can be read against them). Into the depth: the start energy E_x, from 2 MeV at
// the front to S_n at the back (its scale on the left edge of the floor). Each slice is T(E_gamma) rho(E_x - E_gamma) from
// one start energy, scaled to its own peak, as on the 2D page: the faint ones are fixed starts, the bright yellow one is the
// slider's E_x and slides along the depth with it. An orange dashed line on the floor is E_gamma = E_x, where every slice
// ends. The orange ball on the left edge is the nucleus at its start energy; photons leave the bright slice at energies drawn
// from it, and a dashed line marks its peak.
const XW = 22, X = (e) => -XW / 2 + (XW * e) / 8, HT = 8.2, Z = (ex) => lerp(6.4, -7.6, (ex - 2) / (SN - 2)), ZF = 7.8, ZB = -8.6;
const FIX = [2, 3, 4, 5, 6, 7, SN], BOX = { x0: -XW / 2 - 1, x1: XW / 2 + 1, y0: 0, y1: 100 };
const s3 = {
  cam: SMALL ? [[4, 24, 36], [0, 2.4, -1.2]] : [[6, 20, 29], [0.6, 2.6, -1.4]],
  build(g) {
    // the floor and its MeV lines
    const fl = new THREE.Mesh(new THREE.BoxGeometry(XW + 1.4, 0.12, ZF - ZB), new THREE.MeshBasicMaterial({ color: 0x0d1530, transparent: true, opacity: 0.88, depthWrite: false }));
    fl.position.set(0, -0.08, (ZF + ZB) / 2); fl.renderOrder = 1; g.add(fl);
    const gp = []; for (let e = 0; e <= 8; e++) gp.push(X(e), 0.01, ZF, X(e), 0.01, ZB);
    for (const ex of FIX) gp.push(-XW / 2 - 0.7, 0.01, Z(ex), X(ex), 0.01, Z(ex));
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3));
    g.add(new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: 0x51648f, transparent: true, opacity: 0.9, depthWrite: false })));
    for (let e = 0; e <= 8; e++) g.add(put(label(`${e}`, { size: 0.85, anchor: 'center', color: SOFT }), X(e), 0, ZF + 0.9));
    g.add(put(label('photon energy Eγ (MeV)', { size: 0.85, anchor: 'center', color: SOFT }), 0, -0.4, ZF + 2.3));
    // the start-energy scale on the left edge
    FIX.forEach((ex) => g.add(put(label(ex === SN ? 'Sₙ 7.65' : `${ex}`, { size: 0.8, anchor: 'right', color: ex === SN ? INK : SOFT, weight: ex === SN ? 600 : 500 }), -XW / 2 - 1.0, 0, Z(ex))));
    g.add(put(label('start energy Eₓ (MeV)', { size: 0.85, anchor: 'right', color: SOFT }), -XW / 2 - 0.6, 0.1, ZB - 0.6));
    // E_gamma = E_x: where every spectrum ends
    g.add(dashed([[X(2), 0.04, Z(2)], [X(SN), 0.04, Z(SN)]], C.warm, 0.3, 0.22, 0.8));
    g.add(put(label('Eγ = Eₓ: the end of each spectrum', { size: 0.8, anchor: 'left', color: WARM }), X(3.05), 0.1, Z(2.6)));
    // the fixed starts, faint
    this.fix = FIX.map((ex) => {
      const grp = put(new THREE.Group(), 0, 0, Z(ex)); g.add(grp); const s = spec(ex, 1);
      const c = new Curve(grp, 160, { color: C.soft, w: 0.07, fill: 0.018, opacity: 0.55, z: 0, box: BOX });
      c.set([[X(0), 0]].concat(s.p.map(([e, v]) => [X(e), (0.85 * v * HT) / s.mx])));
      return { grp, c, ex };
    });
    // the bright slice: the slider's start energy
    this.sg = new THREE.Group(); g.add(this.sg);
    this.cur = new Curve(this.sg, 170, { color: C.photon, w: 0.16, halo: 0.16, fill: 0.07, bright: 1.1, z: 0.02, box: BOX });
    this.cut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1, 0.08), new THREE.MeshBasicMaterial({ color: C.photon })); this.sg.add(this.cut);
    this.pkL = dashed([[0, 0, 0.05], [0, 1, 0.05]], C.warm, 0.2, 0.15, 0.9); this.sg.add(this.pkL);
    this.lPk = dynLabel({ size: 0.95, anchor: 'center', color: WARM, weight: 700 }); this.sg.add(this.lPk);
    // the nucleus at its start energy, on the left edge
    this.ball = ball(C.warm, 0.42, 0.8); this.glow = glowSprite(C.warm, 2.2, 0.45); g.add(this.ball, this.glow);
    
    // title over the ridge
    g.add(put(label('primary spectrum T(Eγ) ρ(Eₓ − Eγ), each scaled to its peak', { size: 0.92, anchor: 'center', color: INK, weight: 600 }), 0, HT + 2.2, ZB + 1));
    this.sub = put(dynLabel({ size: 0.82, anchor: 'center', color: SOFT }), 0, HT + 1.3, ZB + 1); g.add(this.sub);
    this.ph = new Photons(g, 24); this.acc = 0; this.ex = -1; this.cum = null;
    this.pickables = [...this.fix.map((f) => f.c.line)]; this.fix.forEach((f) => (f.c.line.userData.ex = f.ex));
  },
  enter(S) { S.set('mode', 'ba'); },
  frame(S, dt) {
    const ex = clamp(S.Ex, 2, SN), up = S.up > 0.5 ? 1 : 0, key = ex.toFixed(4) + up;
    if (key !== this.key) {
      this.key = key; const s = spec(ex, up), z = Z(ex);
      this.sg.position.z = z; this.cur.set([[X(0), 0]].concat(s.p.map(([e, v]) => [X(e), (0.85 * v * HT) / s.mx])));
      let pk = 0, mx = 0; s.p.forEach(([e, v]) => { if (v > mx) { mx = v; pk = e; } });
      const yE = (0.85 * s.p[s.p.length - 1][1] * HT) / s.mx; this.cut.scale.y = Math.max(0.01, yE); this.cut.position.set(X(ex), yE / 2, 0.02);
      setLine(this.pkL, [[X(pk), 0, 0.05], [X(pk), 0.85 * HT + 0.4, 0.05]]);
      this.lPk.set(`peak at Eγ ≈ ${pk.toFixed(1)} MeV`); this.lPk.position.set(clamp(X(pk), -XW / 2 + 4, XW / 2 - 4), 0.85 * HT + 1.5, 0.1);
      this.ball.position.set(-XW / 2 - 0.4, 0.45, z); this.glow.position.copy(this.ball.position);
      this.sub.set(`faint: from fixed start energies · yellow: from Eₓ = ${ex.toFixed(2)} MeV`);
      // the cumulative spectrum, for drawing photon energies
      let c = 0; this.cum = s.p.map(([e, v]) => [e, (c += v)]); this.ex = ex;
      this.fix.forEach((f) => { const near = Math.abs(f.ex - ex) < 0.08; f.grp.visible = !near; });
    }
    // photons leave the bright slice, their energies drawn from it (none with reduced motion)
    this.ph.update(dt);
    if (dt > 0 && !REDUCED) {
      this.acc += dt * 5;
      while (this.acc >= 1) {
        this.acc--; const tot = this.cum[this.cum.length - 1][1]; let u = Math.random() * tot, e = this.cum[0][0];
        for (const [ee, cc] of this.cum) { if (cc >= u) { e = ee; break; } }
        this.ph.spawn(new THREE.Vector3(X(e), 0.3, Z(this.ex) + 0.1), new THREE.Vector3(0, 1, 0.12), { speed: 9, life: 1.3, len: 2.2, amp: 0.25 });
      }
    }
  },
  tip(hit) {
    if (!hit || hit.object.userData.ex == null) return '';
    const ex = hit.object.userData.ex; return `<b>Start at ${ex === SN ? 'Sₙ = 7.65' : ex} MeV</b><br>The spectrum of the first photon from there, scaled to its own peak. It ends at Eγ = ${ex === SN ? '7.65' : ex} MeV: a photon cannot carry more than the start energy.`;
  },
};
export default s3;
