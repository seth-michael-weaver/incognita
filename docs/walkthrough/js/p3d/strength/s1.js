import { THREE, C, clamp, lerp, TAU, SMALL, REDUCED, label, dynLabel, glowSprite, fresnelBall, dashed, setLine, packNucleons, protonSet, nucleonMesh } from '../engine.js?v=1c56e83d';
import { fE1, E0, G0, S0, log10 } from './phys.js?v=1c56e83d';
import { chart, hitE, Curve, samples, sci, sup, put, INK, SOFT, FAINT, WARM, YEL, RED, BLUE } from './common.js?v=1c56e83d';

// ================================================================ step 1: E1, the tail of the giant dipole resonance
// A chart of the E1 strength against photon energy (0 to 25 MeV, strength on a log scale), read straight on. The solid
// glowing curve is SMLO at the slider's temperature T, the dashed one the standard Lorentzian (SLO). A warm glass slab
// stands on the stretch decay uses (1 to 7.6 MeV); a bead runs along SMLO inside it with a dashed tie down to SLO, and the
// caption gives the ratio there. Above the peak floats the nucleus itself (57 nucleons) with its protons swinging
// against its neutrons: that motion is the giant dipole resonance. To the right, a little in front, the zoom box (0 to
// 2 MeV, tied by a dashed lead to that stretch of the main axis), where SMLO keeps a floor above zero while T > 0 (the
// orange dashed line) and loses it at T = 0.
const W = 19, H = 12.5, CX = -4.2;
const ZW = 7.8, ZH = 7.6, ZCX = 10.1, ZCY = -1.9, ZZ = 1.6;   // the zoom box (world), in front of the chart's plane
const s1 = {
  cam: SMALL ? [[2, 4, 44], [0, 2.6, 0]] : [[3, 4.5, 36], [0.4, 2.6, 0]],
  build(g) {
    this.pickables = [];
    const ch = this.ch = chart(g, { x: CX, y: 0, w: W, h: H, e1: 25, log: [-10, -6], ticks: [[0, '0'], [5, '5'], [10, '10'], [15, '15'], [20, '20'], [25, '25']],
      title: 'E1 strength f (MeV⁻³), A = 57', xTitle: 'photon energy Eγ (MeV)' });
    const G = ch.grp, X = ch.X, Y = ch.Y;
    // the window decay uses: a warm glass slab, 1 to 7.6 MeV
    const wx0 = X(1), wx1 = X(7.6);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(wx1 - wx0, H, 1.2), new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0.025, depthWrite: false }));
    slab.position.set((wx0 + wx1) / 2, 0, 0.3); slab.renderOrder = 2; G.add(slab);
    const se = new THREE.LineSegments(new THREE.EdgesGeometry(slab.geometry), new THREE.LineBasicMaterial({ color: C.warm, transparent: true, opacity: 0.4, depthWrite: false })); se.position.copy(slab.position); G.add(se);
    G.add(put(label('photons that', { size: 0.8, anchor: 'center', color: WARM, weight: 600 }), (wx0 + wx1) / 2, ch.y1 - 0.7, 0.95));
    G.add(put(label('decay uses', { size: 0.8, anchor: 'center', color: WARM, weight: 600 }), (wx0 + wx1) / 2, ch.y1 - 1.6, 0.95));
    // the two curves
    this.slo = new Curve(G, 220, { color: C.soft, w: 0.1, dash: 0.42, gap: 0.3, box: ch, z: 0.05 });
    this.sml = new Curve(G, 220, { color: C.photon, w: 0.15, halo: 0.16, fill: 0.035, bright: 1.1, box: ch, z: 0.07 });
    this.slo.set(samples(ch, (e) => fE1(e, 0, 0), 0.05, 25, 220));
    this.lSlo = put(label('dashed: SLO', { size: 0.8, anchor: 'right', color: SOFT, weight: 600 }), X(7.3), Y(fE1(7.3, 0, 0)) + 1.5, 0.6); G.add(this.lSlo);
    this.lSml = put(dynLabel({ size: 0.8, anchor: 'center', color: YEL, weight: 600 }), X(20.0), 0.9, 0.6); G.add(this.lSml);
    // the probe: a bead on SMLO, a dashed tie down to SLO
    this.bead = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(C.photon).multiplyScalar(1.25) })); this.bead.renderOrder = 7; G.add(this.bead);
    this.beadG = glowSprite(C.photon, 1.6, 0.55); this.beadG.renderOrder = 7; G.add(this.beadG);
    this.sloDot = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), new THREE.MeshBasicMaterial({ color: C.soft })); this.sloDot.renderOrder = 7; G.add(this.sloDot);
    this.tie = dashed([[0, 0, 0.1], [0, 1, 0.1]], C.warm, 0.18, 0.13, 0.9); G.add(this.tie);
    this.cap = put(dynLabel({ size: 1.05, anchor: 'center', color: INK, weight: 600, serif: true }), 0, ch.y0 - 2.75, 0.3); G.add(this.cap);

    // ---- the zoom box, to the right and in front: 0 to 2 MeV, strength 10^-12 to 10^-8
    const Zg = this.zg = put(new THREE.Group(), ZCX, ZCY, ZZ); Zg.rotation.y = -0.18; g.add(Zg);
    const zb = new THREE.Mesh(new THREE.PlaneGeometry(ZW, ZH), new THREE.MeshBasicMaterial({ color: 0x0c1630, transparent: true, opacity: 0.92, depthWrite: false }));
    zb.position.z = -0.04; zb.renderOrder = 1; Zg.add(zb);
    const zr = [[-ZW / 2, -ZH / 2], [ZW / 2, -ZH / 2], [ZW / 2, ZH / 2], [-ZW / 2, ZH / 2], [-ZW / 2, -ZH / 2]];
    Zg.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(zr.map(([a, b]) => new THREE.Vector3(a, b, -0.03))), new THREE.LineBasicMaterial({ color: C.warm, transparent: true, opacity: 0.6 })));
    const ix0 = -ZW / 2 + 1.75, ix1 = ZW / 2 - 0.45, iy0 = -ZH / 2 + 1.3, iy1 = ZH / 2 - 1.25;
    this.zc = { x0: ix0, x1: ix1, y0: iy0, y1: iy1, X: (e) => lerp(ix0, ix1, e / 2), Y: (f) => lerp(iy0, iy1, (log10(Math.max(f, 1e-30)) + 12) / 4) };
    const zx = this.zc, zl = [ix0, iy0, 0, ix1, iy0, 0, ix0, iy0, 0, ix0, iy1, 0], zgl = [];
    [0, 0.5, 1, 1.5, 2].forEach((e) => { zl.push(zx.X(e), iy0 - 0.18, 0, zx.X(e), iy0, 0); if (e % 1 === 0) Zg.add(put(label(`${e}`, { size: 0.78, anchor: 'center', color: SOFT }), zx.X(e), iy0 - 0.6, 0.02)); });
    [-12, -11, -10, -9, -8].forEach((d) => { const y = zx.Y(Math.pow(10, d)); zl.push(ix0 - 0.18, y, 0, ix0, y, 0); if (d > -12) zgl.push(ix0, y, -0.01, ix1, y, -0.01); if (d % 2 === 0) Zg.add(put(label(`10${sup(d)}`, { size: 0.74, anchor: 'right', color: SOFT }), ix0 - 0.28, y, 0.02)); });
    const zg = new THREE.BufferGeometry(); zg.setAttribute('position', new THREE.Float32BufferAttribute(zl, 3)); Zg.add(new THREE.LineSegments(zg, new THREE.LineBasicMaterial({ color: C.soft, transparent: true, opacity: 0.75 })));
    const zg2 = new THREE.BufferGeometry(); zg2.setAttribute('position', new THREE.Float32BufferAttribute(zgl, 3)); Zg.add(new THREE.LineSegments(zg2, new THREE.LineBasicMaterial({ color: 0x24304a })));
    Zg.add(put(label('zoom: Eγ from 0 to 2 MeV', { size: 0.84, anchor: 'center', color: INK, weight: 600 }), 0, ZH / 2 - 0.6, 0.02));
    Zg.add(put(label('Eγ (MeV)', { size: 0.72, anchor: 'right', color: FAINT }), ix1, iy0 - 1.15, 0.02));
    this.zSlo = new Curve(Zg, 120, { color: C.soft, w: 0.08, dash: 0.3, gap: 0.22, box: zx, z: 0.02 });
    this.zSml = new Curve(Zg, 120, { color: C.photon, w: 0.13, halo: 0.14, bright: 1.1, box: zx, z: 0.03 });
    this.zSlo.set(samples(zx, (e) => fE1(e, 0, 0), 0.01, 2, 120));
    this.floor = dashed([[ix0, 0, 0.05], [ix1, 0, 0.05]], C.warm, 0.18, 0.13, 0.9); Zg.add(this.floor);
    this.floorG = glowSprite(C.warm, 1.0, 0.7); Zg.add(this.floorG);
    this.lFloor = dynLabel({ size: 0.8, anchor: 'right', color: WARM, weight: 700 }); Zg.add(this.lFloor);
    // which stretch of the main chart the box enlarges: an orange bar on the axis and a dashed lead to the box
    const bar = new THREE.Mesh(new THREE.BoxGeometry(X(2) - X(0), 0.16, 0.16), new THREE.MeshBasicMaterial({ color: C.warm })); bar.position.set((X(0) + X(2)) / 2, ch.y0, 0.1); G.add(bar);
    Zg.updateMatrix(); const pz = new THREE.Vector3(-ZW / 2, -ZH / 2 + 0.6, 0).applyMatrix4(Zg.matrix);
    g.add(dashed([[CX + X(2), ch.y0 + 0.05, 0.1], [CX + X(2) + 2.2, ch.y0 - 1.0, 0.6], [pz.x, pz.y, pz.z]], C.warm, 0.22, 0.16, 0.55));

    // ---- the giant dipole resonance itself: the nucleus above the peak, protons swinging against neutrons
    const NA = 57, NZ = 26, pk = packNucleons(NA, 25), isP = protonSet(pk, NA, NZ), sc = 0.33;
    this.nuc = put(new THREE.Group(), X(E0), ch.y1 + 3.95, 1.2); this.nuc.scale.setScalar(sc); G.add(this.nuc);
    this.nm = nucleonMesh(NA); this.pk = pk; this.isP = isP; const cc = new THREE.Color();
    pk.P.forEach((_, i) => this.nm.setColorAt(i, cc.setHex(isP(i) ? C.proton : C.neutron))); this.nuc.add(this.nm);
    this.shell = fresnelBall(pk.R + 1.6, C.warm, 2.4, 0.35); this.nuc.add(this.shell);
    this.amp = pk.R * 0.24; this._m = new THREE.Matrix4(); this._v = new THREE.Vector3(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3(1, 1, 1);
    G.add(put(label('the giant dipole resonance (GDR)', { size: 0.86, anchor: 'center', color: YEL, weight: 600 }), X(E0), ch.y1 + 8.45, 1.2));
    G.add(put(label(SMALL ? `E₀ = ${E0.toFixed(1)} MeV, Γ₀ = ${G0.toFixed(1)} MeV` : `E₀ = ${E0.toFixed(1)} MeV, Γ₀ = ${G0.toFixed(1)} MeV, σ₀ = ${S0.toFixed(0)} mb`, { size: 0.8, anchor: 'center', color: YEL }), X(E0), ch.y1 + 7.55, 1.2));
    G.add(put(label('protons (red) swing against neutrons (blue)', { size: 0.8, anchor: 'center', color: SOFT }), X(E0), ch.y1 + 6.65, 1.2));
    this.nuc.children.forEach((m) => (m.userData.gdr = true)); this.nm.userData.gdr = true;
    this.pickables = [ch.pick, this.nm, this.shell];
    this.lastT = -1;
  },
  enter(S) { S.set('mode', 'e1'); },
  frame(S, dt) {
    const ch = this.ch, X = ch.X, Y = ch.Y, T = S.T;
    if (Math.abs(T - this.lastT) > 1e-4) {
      this.lastT = T; this.sml.set(samples(ch, (e) => fE1(e, T, 1), 0.05, 25, 220));
      this.zSml.set(samples(this.zc, (e) => fE1(e, T, 1), 0.01, 2, 120));
      this.lSml.set(`solid: SMLO, T = ${T.toFixed(2)} MeV`);
      // the floor at the lowest photon energies (T > 0) and its words
      const zc = this.zc, fl = fE1(0.01, T, 1), on = T > 0.05, yf = zc.Y(fl), inBox = yf > zc.y0 && yf < zc.y1;
      this.floor.visible = this.floorG.visible = on && inBox;
      if (on && inBox) { setLine(this.floor, [[zc.x0, yf, 0.04], [zc.x1, yf, 0.04]]); this.floorG.position.set(zc.X(0.01), yf, 0.05); }
      this.lFloor.set(on ? (inBox ? 'floor: stays above zero' : 'floor: below this box') : 'T = 0: no floor');
      this.lFloor.position.set(zc.x1 - 0.1, on && inBox ? clamp(yf - 0.6, zc.y0 + 0.4, zc.y1 - 0.3) : zc.y0 + 0.5, 0.06);
    }
    // the probe sweeps the window (a still picture holds it at 4.3 MeV)
    S.sweep = REDUCED || dt === 0 && !S.sweep ? 0.25 : (((S.sweep + dt / 6) % 1) + 1) % 1;
    const e = 1 + 6.6 * (0.5 - 0.5 * Math.cos(TAU * S.sweep)), fs = fE1(e, T, 1), fl = fE1(e, 0, 0), xe = X(e);
    this.bead.position.set(xe, Y(fs), 0.2); this.beadG.position.set(xe, Y(fs), 0.22); this.sloDot.position.set(xe, Y(fl), 0.18);
    setLine(this.tie, [[xe, Y(fl), 0.12], [xe, Y(fs), 0.12]]);
    this.cap.set(`at ${e.toFixed(1)} MeV: SMLO / SLO = ${(fs / fl).toFixed(2)}`);
    // the dipole swing
    const s = REDUCED || dt === 0 ? this.amp * 0.8 : Math.sin(S.time * 5) * this.amp;
    this.pk.P.forEach((p, i) => { this._v.copy(p); this._v.x += this.isP(i) ? s : -s; this.nm.setMatrixAt(i, this._m.compose(this._v, this._q, this._s)); });
    this.nm.instanceMatrix.needsUpdate = true;
    if (!REDUCED) this.nuc.rotation.y = 0.35 * Math.sin(S.time * 0.4);
  },
  tip(hit, S) {
    if (!hit) return '';
    if (hit.object.userData.gdr || hit.object === this.shell) return `<b>The giant dipole resonance</b><br>All the protons swing against all the neutrons, near E₀ = ${E0.toFixed(1)} MeV. Decay at Sₙ uses photons far down its tail.`;
    const e = hitE(this.ch, hit); if (e == null || e < 0.05) return '';
    return `<b>Eγ = ${e.toFixed(1)} MeV</b><br>SMLO (T = ${S.T.toFixed(2)} MeV): ${sci(fE1(e, S.T, 1))} MeV⁻³<br>SLO: ${sci(fE1(e, 0, 0))} MeV⁻³`;
  },
};
export default s1;
