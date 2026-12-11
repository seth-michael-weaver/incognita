import { THREE, C, HEX, clamp, lerp, smooth, TAU, rng, gauss, SMALL, label, dynLabel, glowSprite, hazeColumn, fresnelBall, ball, hoop, dashedRing, line, dashed, setLine, arrow, Sparks, Pool, Photons, packNucleons, protonSet, nucleonMesh, ui } from '../engine.js';
import { BR, ECONT, FAINT, FNB, FSWEEP, FT, INK, LV, SN_SHOW, SOFT, Sa, Sn, Sp, Z0, _c, _m, _q, _s, _v, bind, buildFT, fCatch, fE, fNear, fingerLoad, fmtMag, fmtTime, put, ringStack, sup, weisskopf } from './common.js';

// ================================================================ step 5: round, or not
// The surface itself stretches (β₂), ripples (a vibrator) or turns (a rotor); the nucleons follow it.
const P2 = (x) => (3 * x * x - 1) / 2, P3 = (x) => (5 * x * x * x - 3 * x) / 2;
const shape = {
  cam: [[5, 5, 48], [6, 0, 0]],
  build(g) {
    this.pack = packNucleons(150, 5); this.isP = protonSet(this.pack, 150, 62); this.core = put(new THREE.Group(), -9, 1, 0); g.add(this.core);
    this.mesh = nucleonMesh(150); this.pack.P.forEach((_, i) => this.mesh.setColorAt(i, _c.setHex(this.isP(i) ? C.proton : C.neutron))); this.core.add(this.mesh);
    this.R0 = this.pack.R + 1.0; this.shell = fresnelBall(this.R0, C.warm, 2.2, 0.55); this.shell.geometry = new THREE.SphereGeometry(this.R0, 72, 54); this.core.add(this.shell);
    const sp = this.shell.geometry.attributes.position; this.dirs = []; for (let i = 0; i < sp.count; i++) this.dirs.push(new THREE.Vector3(sp.getX(i), sp.getY(i), sp.getZ(i)).normalize());
    this.grid = new THREE.Mesh(this.shell.geometry, new THREE.MeshBasicMaterial({ color: C.warm, wireframe: true, transparent: true, opacity: 0.06 })); this.core.add(this.grid);
    g.add(put(glowSprite(C.warm, 26, 0.1), -9, 1));
    this.lWhat = put(dynLabel({ size: 1.3, weight: 600, anchor: 'center', serif: true, color: INK }), -9, -11); this.lBeta = put(dynLabel({ size: 1.05, anchor: 'center', color: SOFT }), -9, 12); g.add(this.lWhat, this.lBeta);
    // three small level ladders side by side: the one that matches the nucleus lights up
    this.yb = -8.5; this.yt = 10.5; const bg = new THREE.BoxGeometry(3.6, 0.34, 1.6);
    const bar = (x) => { const m = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ color: 0x6f85b0, emissive: C.cool, emissiveIntensity: 0.14, transparent: true, roughness: 0.45 })); m.position.x = x; g.add(m); return m; };
    const tag = (txt, x, y, o = {}) => { const l = put(label(txt, { size: 0.95, color: INK, ...o }), x, y); g.add(l); return l; };
    this.cols = [['sph', 7.5, 'sphere', 'no regular pattern'], ['vib', 14.5, 'vibrator', 'equal steps'], ['rot', 21.5, 'rotor', 'gaps grow like J(J+1)']].map(([key, x, name, sub]) => {
      const c = { key, x, bars: [], labs: [] }; c.bars.push(put(bar(x), x, this.yb)); c.labs.push(tag('0⁺', x + 1.95, this.yb));
      c.name = put(label(name, { size: 1.25, anchor: 'center', weight: 600, color: INK }), x, this.yb - 1.7); c.sub = put(label(sub, { size: 0.85, anchor: 'center', color: SOFT }), x, this.yb - 3.0); g.add(c.name, c.sub); return c;
    });
    const H = this.yt - this.yb, [sph, vib, rot] = this.cols;
    [0.43, 0.58, 0.66, 0.84].forEach((f, k) => { sph.bars.push(put(bar(sph.x), sph.x, this.yb + f * H)); sph.labs.push(tag(['2⁺', '4⁺', '3⁻', '0⁺'][k], sph.x + 1.95, this.yb + f * H)); });
    [[1, '2⁺'], [2, '0⁺ 2⁺ 4⁺'], [3, '3 phonons']].forEach(([n, t]) => { const y = this.yb + (H / 3.4) * n; for (let k = 0; k < (n === 2 ? 3 : 1); k++) vib.bars.push(put(bar(vib.x), vib.x, y + (k - (n === 2 ? 1 : 0)) * 0.5)); vib.labs.push(tag(t, vib.x + 1.95, y)); });
    this.rotJ = [2, 4, 6].map((J) => { const m = bar(rot.x), l = tag(`${J}⁺`, rot.x + 1.95, 0); rot.bars.push(m); rot.labs.push(l); return { J, m, l }; });
    this.colA = { sph: 1, vib: 0.3, rot: 0.3 };
  },
  enter(S) { if (S.shapeKind === 'rot') S.to('rotW', 1); else if (S.shapeKind === 'vib') S.to('vibA', 1); },
  frame(S) {
    const beta = S.beta, vibA = S.vibA, rotW = S.rotW, t = S.time, vib = vibA * 0.22 * Math.sin(t * 4.2), rip = vibA * 0.07 * Math.sin(t * 5.3 + 1);
    const dtr = S.rotT === null ? 0 : Math.min(0.1, Math.max(0, t - S.rotT)); S.rotT = t; S.rotAng += rotW * dtr * 1.1;
    const b = beta * (1 - vibA) + vib, rot = S.rotAng, ax = new THREE.Vector3(-Math.sin(rot), Math.cos(rot), 0), surf = (c) => 1 + 0.63 * b * P2(c) + rip * P3(c);
    const sp = this.shell.geometry.attributes.position;
    this.dirs.forEach((d, i) => { const r = this.R0 * surf(d.dot(ax)); sp.setXYZ(i, d.x * r, d.y * r, d.z * r); }); sp.needsUpdate = true; this.shell.geometry.computeVertexNormals();
    this.pack.P.forEach((p, i) => { const L = p.length() || 1, k = surf(p.dot(ax) / L), j = 0.06; _v.set(p.x * k + j * Math.sin(t * 3 + i), p.y * k + j * Math.sin(t * 2.6 + i * 1.3), p.z * k); this.mesh.setMatrixAt(i, _m.compose(_v, _q, _s.setScalar(1))); });
    this.mesh.instanceMatrix.needsUpdate = true; this.core.rotation.y = 0.35 * Math.sin(t * 0.25);
    this.lWhat.set(vibA > 0.5 ? 'ripples at the surface: a vibrator' : rotW > 0.5 ? 'stretched and rotating: a rotor' : Math.abs(beta) < 0.05 ? 'round: a sphere' : beta > 0 ? 'stretched (prolate): a football' : 'squashed: an oblate disc');
    this.lBeta.set(`β₂ = ${beta.toFixed(2)}`);
    const dom = vibA > 0.5 ? 'vib' : rotW > 0.5 || Math.abs(beta) >= 0.12 ? 'rot' : 'sph', H = this.yt - this.yb, kRot = (H / 42) * clamp(0.3 / Math.max(Math.abs(beta), 0.08), 0.5, 2.2) * 0.9;
    this.rotJ.forEach(({ J, m, l }) => { const y = this.yb + kRot * J * (J + 1), on = y <= this.yt + 0.5; m.visible = l.visible = on; m.position.y = y; l.position.y = y; });
    this.cols.forEach((c) => {
      const goal = c.key === dom ? 1 : 0.22; this.colA[c.key] += (goal - this.colA[c.key]) * 0.12; const a = this.colA[c.key];
      c.bars.forEach((m) => { m.material.opacity = 0.25 + 0.75 * a; m.material.emissive.setHex(c.key === dom ? C.warm : C.cool); m.material.emissiveIntensity = 0.06 + 0.35 * a * (c.key === dom ? 1 : 0.3); });
      c.labs.forEach((l) => { l.material.opacity = 0.3 + 0.7 * a; }); c.name.material.opacity = 0.35 + 0.65 * a; c.sub.material.opacity = 0.3 + 0.7 * a;
    });
  },
};

export default shape;
