import { THREE, C, HEX, clamp, smooth, TAU, SMALL, label, dynLabel, glowSprite, dashed, Pool, Photons } from '../engine.js?v=ad7d4343';
import { INK, SOFT, FAINT, WARM, put, camFrame, nucleusCluster, sigStar, gam15, sampleCap, seedStar, macs, Pile, bar } from './common.js?v=ad7d4343';

// ================================================================ step 5: Maxwellian-averaged cross sections
// A box of a star's hot gas (a faint orange glow, brighter when hotter) with nine target nuclei floating in it and 64
// neutrons darting about in 3D, bouncing off the walls; each trail's length is its speed, and the energies follow the
// Maxwell distribution at kT (as on the 2D page: E/kT drawn from Gamma(3/2)). Each time a neutron passes close by a
// nucleus it may be captured, with the 2D page's chance (set by sigma(E)): an orange flash, two photons fly off, and
// the captured neutron drops out of the box onto the pile below, in the column of its energy. The pile faces you square
// on, with a keV axis and the kT marker; the MACS is folded from the same capture curve (2/sqrt(pi) int E sigma e^-E/kT).
const GX = SMALL ? 9 : 11, Y0 = 2.4, Y1 = 9.4, GZ = 3.4, ENC = 1.5, RN = 0.55, EM = 300, NB = SMALL ? 24 : 36, PW = 2 * GX, PH = 3.6, DROP = 0.9;
const CAM = SMALL ? [[0, 6, 40], [0, 1.2, 0]] : [[0, 5.5, 34], [0, 1.4, 0]];
const _v = new THREE.Vector3(), _a = new THREE.Vector3();

const star = {
  cam: CAM,
  build(g, S) {
    // the hot gas
    const box = new THREE.BoxGeometry(2 * GX, Y1 - Y0, 2 * GZ);
    this.gasM = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide }));
    this.gasM.position.set(0, (Y0 + Y1) / 2, 0); this.gasM.userData.gas = true; g.add(this.gasM);
    const ed = new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineBasicMaterial({ color: C.warm, transparent: true, opacity: 0.3 })); ed.position.copy(this.gasM.position); g.add(ed);
    this.heat = put(glowSprite(C.warm, 30, 0.12), 0, (Y0 + Y1) / 2, -1); this.heat.scale.set(2 * GX + 10, Y1 - Y0 + 6, 1); g.add(this.heat);
    g.add(put(label("a star's hot gas", { size: 0.85, anchor: 'left', color: WARM, weight: 600 }), -GX, Y1 + 0.7, GZ));
    // the nuclei, placed from the same seeded generator as the 2D page
    if (!S.star.gas.length) seedStar(S);
    this.np = S.star.nuc.map((n) => [-GX + n.x * 2 * GX, Y0 + n.y * (Y1 - Y0), -GZ + n.z * 2 * GZ]);
    this.nuc = nucleusCluster(this.np, { A: 39, Z: 11, radius: RN, seed: 13 }); this.nuc.userData.nuc = true; g.add(this.nuc);
    this.fl = this.np.map((p) => { const s = put(glowSprite(C.warm, 3.4, 0), p[0], p[1], p[2]); g.add(s); return s; }); this.flT = this.np.map(() => -9);
    // neutrons and their trails
    this.balls = new Pool(g, 64 + 40, 0.17);
    this.trail = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(64 * 6), 3).setUsage(THREE.DynamicDrawUsage)), new THREE.LineBasicMaterial({ color: C.neutron, transparent: true, opacity: 0.4, depthWrite: false }));
    this.trail.frustumCulled = false; g.add(this.trail);
    this.ph = new Photons(g, 24); this.drops = [];
    this.eL = [0, 1, 2].map(() => { const l = dynLabel({ size: 0.78, anchor: 'center', color: INK, weight: 600 }); l.visible = false; g.add(l); return l; }); this.eQ = [];
    // the pile, on a board facing you
    const F = camFrame(CAM), board = new THREE.Group(); board.quaternion.copy(F.q); board.position.set(-GX, -4.9, 3.5); g.add(board); this.board = board;
    this.pile = new Pile(board, { w: PW, h: PH, nb: NB, n: 260 });
    board.add(bar([0, -0.06, 0], [PW, -0.06, 0], 0x55607a, 0.06));
    [0, 100, 200, 300].forEach((e) => { board.add(bar([PW * e / EM, -0.06, 0], [PW * e / EM, -0.3, 0], 0x55607a, 0.05)); board.add(put(label(`${e} keV`, { size: 0.72, anchor: 'center', color: FAINT }), PW * e / EM, -0.75, 0)); });
    board.add(put(label(SMALL ? 'energies of captured neutrons' : "each capture drops here, by the neutron's energy: the window that counts", { size: 0.82, anchor: 'center', color: SOFT }), PW / 2, PH + 1.15, 0));
    this.kLine = dashed([[0, -0.05, 0.02], [0, PH + 0.3, 0.02]], C.warm, 0.22, 0.18, 0.85); board.add(this.kLine);
    this.kLab = dynLabel({ size: 0.8, anchor: 'left', color: WARM, weight: 600 }); board.add(this.kLab);
    this.lCap = put(dynLabel({ size: 1.0, anchor: 'center', color: INK, weight: 600, serif: true }), PW / 2, -2.1, 0); board.add(this.lCap);
    this.pickables = [this.nuc, this.pile.pool.m, this.gasM]; this.lastK = -1; this.mc = 0;
    this.dirs = [];
  },
  enter(S) { if (!S.star.gas.length) seedStar(S); },
  /** a neutron's direction in 3D (the shared state keeps two angles, so the 2D page's gas stays usable) */
  dir(p) { const s = Math.sin(p.b); return _a.set(s * Math.cos(p.a), Math.cos(p.b), s * Math.sin(p.a)); },
  frame(S, dt) {
    const st = S.star, kT = clamp(S.kT, 5, 100), r = st.r, t = S.time;
    if (Math.abs(kT - st.kT) > 3) { st.caps.length = 0; for (let i = 0; i < 40; i++) st.caps.push(sampleCap(kT, r)); st.kT = kT; this.drops.length = 0; }
    if (Math.abs(kT - this.lastK) > 1e-3) { this.lastK = kT; this.mc = macs(kT); }
    this.gasM.material.opacity = 0.035 + 0.05 * kT / 100; this.heat.material.opacity = 0.06 + 0.12 * kT / 100;
    const sRef = sigStar(10), tp = this.trail.geometry.attributes.position.array; let nt = 0; this.balls.begin();
    for (const p of st.gas) {
      const E = p.e * kT, v = 0.1 * PW * Math.sqrt(E / 10), d = this.dir(p);
      // position in the box (shared state keeps 0..1 coordinates)
      p.x += (d.x * v * dt) / (2 * GX); p.y += (d.y * v * dt) / (Y1 - Y0); p.z = (p.z ?? 0.5) + (d.z * v * dt) / (2 * GZ);
      if (p.x < 0 || p.x > 1) { p.a = Math.PI - p.a; p.x = clamp(p.x, 0, 1); }
      if (p.y < 0 || p.y > 1) { p.b = Math.PI - p.b; p.y = clamp(p.y, 0, 1); }
      if (p.z < 0 || p.z > 1) { p.a = -p.a; p.z = clamp(p.z, 0, 1); }
      const x = -GX + p.x * 2 * GX, y = Y0 + p.y * (Y1 - Y0), z = -GZ + p.z * 2 * GZ;
      // passing a nucleus: capture with a chance set by sigma(E); faster neutrons pass nuclei more often
      let near = -1; for (let k = 0; k < this.np.length; k++) { const q = this.np[k], dx = x - q[0], dy = y - q[1], dz = z - q[2]; if (dx * dx + dy * dy + dz * dz < ENC * ENC) { near = k; break; } }
      if (dt > 0 && near >= 0 && p.near !== near && r() < 0.9 * sigStar(E) / sRef) {
        this.capture(S, near, E);
        p.e = gam15(r); p.x = r() < 0.5 ? 0 : 1; p.y = r(); p.z = r(); p.a = r() * TAU; p.b = Math.acos(2 * r() - 1); p.near = -1; continue;   // a fresh neutron enters the gas
      }
      p.near = near;
      this.balls.add(x, y, z, C.neutron, 1, 1.3);
      const dd = this.dir(p), tl = Math.min(2.4, v * 0.28); tp.set([x - dd.x * tl, y - dd.y * tl, z - dd.z * tl, x, y, z], nt * 6); nt++;
    }
    this.trail.geometry.setDrawRange(0, nt * 2); this.trail.geometry.attributes.position.needsUpdate = true;
    // captured neutrons dropping onto the pile
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const q = this.drops[i], u = (t - q.t0) / DROP;
      if (u >= 1) { st.caps.push(q.E); if (st.caps.length > 220) st.caps.shift(); this.drops.splice(i, 1); continue; }
      const e = u * u; _v.lerpVectors(q.a, q.b, e); _v.y += Math.sin(Math.PI * u) * 0.8; this.balls.add(_v.x, _v.y, _v.z, C.neutron, 1.15, 1.6);
    }
    this.balls.end(); this.ph.update(dt);
    this.np.forEach((p, k) => { const a = t - this.flT[k]; this.fl[k].material.opacity = a >= 0 && a < 1.2 ? 0.8 * (1 - a / 1.2) : 0; });
    this.eQ = this.eQ.filter((q) => t - q.t0 < 0.9 && t >= q.t0);
    this.eL.forEach((l, i) => { const q = this.eQ[this.eQ.length - 1 - i]; l.visible = !!q && !SMALL; if (!l.visible) return; const a = t - q.t0; l.set(`${q.E.toFixed(0)} keV`); l.position.set(q.p[0], q.p[1] + 1.0 + a * 0.8, q.p[2]); l.material.opacity = 1 - a / 0.9; });
    // the pile
    this.pile.set(st.caps, EM);
    const kx = PW * kT / EM; this.kLine.position.x = kx; this.kLab.set(`kT = ${kT.toFixed(0)} keV`).position.set(kx + 0.25, PH + 0.1, 0.03);
    this.lCap.set(`MACS ≈ ${this.mc.toFixed(0)} mb at kT = ${kT.toFixed(0)} keV · captures watched: ${st.n}`);
  },
  capture(S, k, E) {
    const st = S.star, t = S.time, p = this.np[k]; st.n++; this.flT[k] = t;
    for (let j = 0; j < 2; j++) { const a = t * 7 + j * Math.PI; this.ph.spawn(new THREE.Vector3(p[0], p[1], p[2]), new THREE.Vector3(Math.cos(a), 0.35 * Math.sin(a * 1.3), Math.sin(a)), { speed: 9, life: 0.9, len: 1.6, amp: 0.22 }); }
    this.eQ.push({ t0: t, E, p }); if (this.eQ.length > 6) this.eQ.shift();
    // the drop: from the nucleus down to the top of its energy column on the pile
    const b = Math.min(NB - 1, Math.floor(E / EM * NB)), bw = PW / NB, top = this.pile.top(b) + 0.2;
    const to = new THREE.Vector3((b + 0.5) * bw, top, 0); this.board.updateMatrixWorld(); this.board.localToWorld(to); this.board.parent.worldToLocal(to);
    if (this.drops.length < 30) this.drops.push({ t0: t, E, a: new THREE.Vector3(p[0], p[1], p[2]), b: to });
    else st.caps.push(E);
  },
  tip(hit, S) {
    if (!hit) return ''; const o = hit.object, kT = clamp(S.kT, 5, 100);
    if (o === this.nuc) return '<b>A target nucleus</b><br>A neutron passing close by may be captured; slow neutrons more easily, as the capture area σ(E) shrinks with energy.';
    if (o === this.pile.pool.m) return `<b>Captured energies</b><br>${S.star.caps.length} recent captures, by the neutron's energy. Most come from a window a few kT wide (kT = ${kT.toFixed(0)} keV).`;
    if (o === this.gasM) return `<b>The gas at kT = ${kT.toFixed(0)} keV</b><br>About ${(kT * 11.6).toFixed(0)} million degrees. The neutrons' speeds follow a Maxwell distribution.`;
    return '';
  },
};
export default star;
