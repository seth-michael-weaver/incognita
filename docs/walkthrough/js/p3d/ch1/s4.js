import { THREE, C, HEX, clamp, lerp, smooth, TAU, rng, gauss, SMALL, label, dynLabel, glowSprite, hazeColumn, fresnelBall, ball, hoop, dashedRing, line, dashed, setLine, arrow, Sparks, Pool, Photons, packNucleons, protonSet, nucleonMesh, ui } from '../engine.js';
import { BR, ECONT, FAINT, FNB, FSWEEP, FT, INK, LV, SN_SHOW, SOFT, Sa, Sn, Sp, Z0, _c, _m, _q, _s, _v, bind, buildFT, fCatch, fE, fNear, fingerLoad, fmtMag, fmtTime, put, ringStack, sup, weisskopf } from './common.js';

// ================================================================ step 4: a level with no easy way down
// On the right, 64 excited nuclei spin on a glass shelf: the isomeric level, as high above the floor (the ground state) as
// the photon energy. Each waits a random time, then drops to the floor and a photon flies out.
const POP = 64, visHalf = (half) => clamp(0.35 * Math.pow(1.9, Math.log10(Math.max(half, 1e-16)) + 13), 0.25, 1e5);
const isomer = {
  cam: [[3, 17, 37], [4, 4.6, 0]],
  build(g) {
    this.cx = 5; const W = 17.5;
    this.floor = put(new THREE.Mesh(new THREE.BoxGeometry(W, 0.2, W), new THREE.MeshStandardMaterial({ color: 0x2a3448, roughness: 0.6, emissive: 0x111827 })), this.cx, -0.1, 0); g.add(this.floor);
    this.shelf = new THREE.Mesh(new THREE.BoxGeometry(W, 0.16, W), new THREE.MeshPhysicalMaterial({ color: C.warm, transparent: true, opacity: 0.16, roughness: 0.1, transmission: 0, depthWrite: false })); g.add(this.shelf);
    this.edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(W, 0.16, W)), new THREE.LineBasicMaterial({ color: C.warm })); g.add(this.edge);
    const lx = this.cx - W / 2 - 1.2; this.lx = lx;
    g.add(put(label('ground', { size: 0.95, anchor: 'right', color: INK, weight: 600 }), lx, 0.6), put(label('J = 1/2', { size: 0.85, anchor: 'right', color: SOFT }), lx, -0.5));
    this.lJ = dynLabel({ size: 0.95, anchor: 'right', color: HEX(C.warm), weight: 600 }); this.ar = arrow(C.photon, 0.12); this.lDJ = dynLabel({ size: 0.9, anchor: 'right', color: HEX(C.photon), weight: 600 }); g.add(this.lJ, this.ar, this.lDJ);
    this.nuc = new Pool(g, POP, 0.55, true);
    this.rings = new THREE.InstancedMesh(new THREE.TorusGeometry(0.95, 0.06, 8, 40), new THREE.MeshBasicMaterial({ color: 0xffffff }), POP); this.rings.setColorAt(0, _c); this.rings.frustumCulled = false; g.add(this.rings);
    this.tilt = Array.from({ length: POP }, (_, i) => new THREE.Euler(0.5 + 0.4 * Math.sin(i * 2.1), i * 0.7, 0.3 * Math.cos(i * 1.3)));
    this.ph = new Photons(g, 64);
    this.lAlive = dynLabel({ size: 1.1, weight: 600, anchor: 'center', color: INK }); this.lHalf = put(dynLabel({ size: 1.45, weight: 600, anchor: 'center', serif: true, color: INK }), this.cx, -1.6, 9.5); this.lNote = put(dynLabel({ size: 0.9, anchor: 'center', serif: true, italic: true }), this.cx, -3.0, 9.5);
    g.add(this.lAlive, this.lHalf, this.lNote); this.pop = []; this.half = -1; this.refill = 0; this.r = rng(91);
  },
  excite(S) { this.pop.length = 0; const vh = visHalf(this.half); for (let i = 0; i < POP; i++) this.pop.push({ at: S.time + 0.3 - (Math.log(1 - this.r()) * vh) / Math.LN2, t: null }); },
  enter(S) { S.popReq = true; },
  frame(S, dt) {
    const dJ = Math.round(S.dJ), Eg = S.Eg, half = Math.LN2 / weisskopf(dJ, Eg, 56), now = S.time, J = 2 * dJ + 1;
    if (this.half < 0 || Math.abs(Math.log10(half) - Math.log10(this.half)) > 0.2 || S.popReq) {
      const vh = visHalf(half); this.half = half;
      if (!this.pop.length || S.popReq) this.excite(S); else this.pop.forEach((p) => { if (p.t === null) p.at = now + 0.1 - (Math.log(1 - this.r()) * vh) / Math.LN2; }); S.popReq = false;
    }
    const yI = 2.5 + 10 * clamp(Eg / 1.5, 0.12, 1); this.shelf.position.set(this.cx, yI, 0); this.edge.position.copy(this.shelf.position);
    this.lJ.set(`J = ${J}/2`).position.set(this.lx, yI + 0.6, 0);
    this.ar.set(new THREE.Vector3(this.lx + 0.6, yI - 0.3, 0), new THREE.Vector3(this.lx + 0.6, 0.4, 0), 0.05 * clamp(6 - dJ, 1, 5)); this.lDJ.set(`ΔJ = ${dJ}`).position.set(this.lx, yI / 2, 0);
    let alive = 0; this.nuc.begin();
    this.pop.forEach((p, i) => {
      const x = this.cx + ((i % 8) - 3.5) * 2.05, z = (Math.floor(i / 8) - 3.5) * 2.05;
      if (p.t === null && now >= p.at) { p.t = now; const a = this.r() * TAU; this.ph.spawn(new THREE.Vector3(x, yI + 0.7, z), new THREE.Vector3(Math.cos(a) * 0.7, 1, Math.sin(a) * 0.7), { speed: 9, life: 1.3, len: 2.2 }); }
      let y, col, br, sp, rs;
      if (p.t === null) { alive++; y = yI + 0.72; col = C.warm; br = 1.25 + 0.2 * Math.sin(now * 3 + i); sp = 1.2 + 0.7 * J; rs = 1; }
      else { const a = now - p.t, f = clamp(a / 0.5, 0, 1); y = lerp(yI + 0.72, 0.72, f * f); col = a < 0.6 ? C.photon : 0x8a94a8; br = a < 0.6 ? 1.6 : 0.8; sp = 2.2; rs = 0.62; }
      this.nuc.add(x, y, z, col, 1, br);
      const e = this.tilt[i]; _q.setFromEuler(new THREE.Euler(e.x, e.y + now * sp, e.z)); this.rings.setMatrixAt(i, _m.compose(_v.set(x, y, z), _q, _s.setScalar(rs)));
      this.rings.setColorAt(i, _c.setHex(p.t === null ? C.warm : 0x6c7690).multiplyScalar(p.t === null ? 1.3 : 0.8));
    });
    _q.identity(); this.nuc.end(); this.rings.count = this.pop.length; this.rings.instanceMatrix.needsUpdate = true; this.rings.instanceColor.needsUpdate = true; this.ph.update(dt);
    if (alive <= POP * 0.05 && !this.refill) this.refill = now + 1.5;
    if (this.refill && now > this.refill) { this.refill = 0; this.excite(S); }
    this.lAlive.set(`still excited: ${alive} of ${POP}`).position.set(this.cx, yI + 3.2, -9);
    this.lHalf.set(`half-life about ${fmtTime(half)}`);
    this.lNote.set(half > 1 ? 'longer than a second: an isomer, a stop in its own right' : SMALL ? 'shown slowed down (log scale)' : 'shown slowed down: the slower they pop, the longer the real wait (log scale)', half > 1 ? HEX(C.warm) : SOFT);
  },
};

export default isomer;
