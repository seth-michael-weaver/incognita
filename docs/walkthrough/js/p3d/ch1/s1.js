import { THREE, C, HEX, clamp, lerp, smooth, TAU, rng, gauss, SMALL, label, dynLabel, glowSprite, hazeColumn, fresnelBall, ball, hoop, dashedRing, line, dashed, setLine, arrow, Sparks, Pool, Photons, packNucleons, protonSet, nucleonMesh, ui } from '../engine.js';
import { BR, ECONT, FAINT, FNB, FSWEEP, FT, INK, LV, SN_SHOW, SOFT, Sa, Sn, Sp, Z0, _c, _m, _q, _s, _v, bind, buildFT, fCatch, fE, fNear, fingerLoad, fmtMag, fmtTime, put, ringStack, sup, weisskopf } from './common.js';

// ================================================================ step 1: a packed ball of protons and neutrons
// Dragging the slider sends neutrons flying in (or out); the bars stand in an arc in front, one per isotope.
const build1 = {
  cam: [[0, 7, 47], [0, -2.5, 0]],
  build(g, S) {
    this.pack = packNucleons(64, 11); this.core = put(new THREE.Group(), 0, 3.5, 0); g.add(this.core);
    this.dir = this.pack.P.map((p, i) => (p.length() > 0.3 ? p.clone().normalize() : new THREE.Vector3(Math.cos(i), 0.4, Math.sin(i)).normalize()));
    this.mesh = nucleonMesh(64); this.core.add(this.mesh); this.sc = new Float32Array(64);
    this.glow = glowSprite(C.warm, 18, 0.16); this.core.add(this.glow);
    this.bonds = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: C.warm, transparent: true, opacity: 0.28, depthWrite: false })); this.core.add(this.bonds);
    this.hi = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffe2c4 })); this.core.add(this.hi);
    this.trail = new Sparks(this.core, 160, 0.16);
    this.lA = put(dynLabel({ size: 2.2, weight: 600, anchor: 'center', color: INK, serif: true }), 0, 12.4); this.lNZ = put(dynLabel({ size: 0.95, anchor: 'center', color: SOFT }), 0, 10.4);
    this.lB = put(dynLabel({ size: 1.25, weight: 600, anchor: 'center', color: INK, serif: true }), 0, -3.4); g.add(this.lA, this.lNZ, this.lB);
    // one bar per isotope (binding per nucleon), standing in an arc in front of the nucleus
    const geo = new THREE.BoxGeometry(1.2, 1, 1.2); geo.translate(0, 0.5, 0); this.bars = [];
    for (let n = 24; n <= 38; n++) {
      const p = bind(Z0, n) / (Z0 + n), h = 6 * clamp((p - 8.25) / (8.85 - 8.25), 0.05, 1), x = lerp(-13, 13, (n - 24) / 14);
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: C.faint, emissive: C.warm, emissiveIntensity: 0, roughness: 0.45, transparent: true, opacity: 0.6 }));
      m.position.set(x, -13, 2); m.scale.y = h; m.userData = { n, p }; g.add(m); this.bars.push(m);
      const ml = put(dynLabel({ size: 0.72, anchor: 'center', color: FAINT }), x, -14.1, 2.7); ml.set(String(Z0 + n)); m.userData.ml = ml; g.add(ml);
    }
    this.lBar = dynLabel({ size: 0.95, anchor: 'center', color: HEX(C.warm), weight: 600 }); g.add(this.lBar);
    g.add(put(label('binding energy per nucleon, one bar per iron isotope (mass number below)', { size: 0.85, anchor: 'center', color: FAINT }), 0, -15.6, 2.7));
    this.pickables = [this.mesh, ...this.bars]; this.A = -1; this.hover = -1; this.hoverShown = -2;
  },
  setA(A) {
    this.A = A; this.isP = protonSet(this.pack, A, Z0); const P = this.pack.P; this.nb = Array.from({ length: 64 }, () => []);
    for (let i = 0; i < 64; i++) this.mesh.setColorAt(i, _c.setHex(i < A && this.isP(i) ? C.proton : C.neutron)); this.mesh.instanceColor.needsUpdate = true;
    const pts = []; for (let i = 0; i < A; i++) for (let j = i + 1; j < A; j++) if (P[i].distanceTo(P[j]) < 2.1) { pts.push(P[i], P[j]); this.nb[i].push(j); this.nb[j].push(i); }
    this.bonds.geometry.dispose(); this.bonds.geometry = new THREE.BufferGeometry().setFromPoints(pts); this.hoverShown = -2;
  },
  frame(S, dt) {
    const N = Math.round(S.N), A = Z0 + N, t = S.time, P = this.pack.P;
    if (A !== this.A) {
      this.setA(A); const per = bind(Z0, N) / A;
      this.lA.set(`${sup(A)}Fe`); this.lNZ.set(`${Z0} protons · ${N} neutrons`); this.lB.set(`binding energy per nucleon: about ${per.toFixed(2)} MeV`);
      this.bars.forEach((m) => { const on = m.userData.n === N; m.material.color.setHex(on ? C.warm : C.faint); m.material.emissiveIntensity = on ? 0.6 : 0; m.material.opacity = on ? 1 : 0.55; m.userData.ml.set(String(Z0 + m.userData.n), on ? HEX(C.warm) : FAINT); if (on) this.lBar.set(`${(m.userData.p).toFixed(2)} MeV`).position.set(m.position.x, m.position.y + m.scale.y + 1.0, m.position.z); });
    }
    for (let i = 0; i < 64; i++) {
      const was = this.sc[i]; this.sc[i] += ((i < A ? 1 : 0) - this.sc[i]) * (dt ? Math.min(1, dt * 2.6) : 1); if (Math.abs(this.sc[i] - (i < A ? 1 : 0)) < 0.004) this.sc[i] = i < A ? 1 : 0;
      const away = (1 - this.sc[i]) ** 2 * 26, j = 0.09, p = P[i], d = this.dir[i];
      _v.set(p.x + d.x * away + j * Math.sin(t * 3.1 + i * 1.7), p.y + d.y * away + j * Math.sin(t * 2.7 + i * 2.3), p.z + d.z * away + j * Math.sin(t * 3.4 + i * 0.9));
      if (this.sc[i] > 0.02 && this.sc[i] < 0.98 && Math.abs(this.sc[i] - was) > 1e-4) this.trail.spawn(_v, new THREE.Vector3(), C.neutron, 0.5, 1, 2.2);
      _s.setScalar(this.sc[i] > 0.02 ? (i === this.hover ? 1.18 : 1) : 1e-3); this.mesh.setMatrixAt(i, _m.compose(_v, _q, _s));
    }
    this.mesh.instanceMatrix.needsUpdate = true; this.core.rotation.y += dt * 0.12; this.trail.update(dt);
    if (this.hover !== this.hoverShown) {
      this.hoverShown = this.hover; const pts = []; if (this.hover >= 0) this.nb[this.hover].forEach((j) => pts.push(P[this.hover], P[j]));
      this.hi.geometry.dispose(); this.hi.geometry = new THREE.BufferGeometry().setFromPoints(pts); this.bonds.material.opacity = this.hover >= 0 ? 0.1 : 0.28;
    }
  },
  tip(hit) {
    this.hover = hit && hit.object === this.mesh && hit.instanceId < this.A ? hit.instanceId : -1;
    if (!hit) return '';
    if (hit.object === this.mesh) return this.hover < 0 ? '' : `${this.isP(this.hover) ? ui('p3d_proton', 'Proton') : ui('p3d_neutron', 'Neutron')}: ${this.nb[this.hover].length} ${ui('p3d_nb', 'nearest neighbours hold it')}`;
    const { n, p } = hit.object.userData; return `<b>${Z0 + n}Fe</b> · ${p.toFixed(2)} MeV ${ui('p3d_pernuc', 'per nucleon')}`;
  },
  pick(hit, S) { if (hit && hit.object.userData.n) S.to('N', hit.object.userData.n, true); },
};

export default build1;
