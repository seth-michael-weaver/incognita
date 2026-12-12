import { THREE, C, clamp, SMALL, REDUCED, label, dynLabel, glowSprite, packNucleons, protonSet, nucleonMesh } from '../engine.js?v=1c56e83d';
import { INK, SOFT, FAINT, PHOT_TXT, RED, BLUE, gdr, fE1, ZofA, put, _m, _q, _s, _v, _c, Waves, hatchMat, fillMat } from './common.js?v=1c56e83d';

// ================================================================ step 2: the giant dipole resonance
// Left: the nucleus, A nucleons. All its protons (red, inside a hatched red cloud) slosh to and fro against all its
// neutrons (blue, inside a filled blue cloud), at a pace set by the resonance energy (the 2D page's ω = 0.5·E_r per second),
// so a light nucleus visibly rings faster than a heavy one; now and then the sloshing sends out a photon (it radiates
// sideways, across the sloshing). Right, read straight on: the photon strength f(E) on a log scale (each grid line up is
// ten times more), with the peak, its width, and the low-energy tail that decays use shaded brighter.
const NX = -8.0, NY = 5.4, SCL = 0.4;   // at A = 240 the nucleus still clears the panel and the chart                           // the nucleus
const X0 = -2.4, X1 = 14.6, YB = 0, YT = 11, EMAX = 25;          // the chart
const LMIN = -9.6, LMAX = -5.2, NP = 161, ETAIL = 7;
const X = (E) => X0 + ((X1 - X0) * E) / EMAX;
const Yv = (v) => YB + ((YT - YB) * (clamp(Math.log10(Math.max(v, 1e-12)), LMIN, LMAX) - LMIN)) / (LMAX - LMIN);
const AMAXN = 240;

/** a flat strip of NP points (a thick line) or a filled area down to the axis, updated in place */
function strip(n, mat) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage)); const idx = []; for (let i = 0; i < n - 1; i++) { const a = 2 * i; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } g.setIndex(idx); const m = new THREE.Mesh(g, mat); m.frustumCulled = false; return m; }

const gdrScene = {
  cam: [[3.2, 8.2, 31.5], [2.6, 5.2, 0]],
  build(g, S) {
    this.pickables = [];
    // ---- the nucleus: protons and neutrons, each inside its own cloud
    this.pack = packNucleons(AMAXN, 7);
    this.core = put(new THREE.Group(), NX, NY, 0); this.core.scale.setScalar(SCL); g.add(this.core);
    this.mesh = nucleonMesh(AMAXN, 0.72); this.mesh.count = 0; this.core.add(this.mesh);
    const sg = new THREE.SphereGeometry(1, SMALL ? 40 : 64, SMALL ? 28 : 44);
    this.nCloud = new THREE.Mesh(sg, fillMat(C.neutron)); this.pCloud = new THREE.Mesh(sg, hatchMat(C.proton, 0.16));
    this.nCloud.renderOrder = 3; this.pCloud.renderOrder = 4; this.nCloud.userData.n = true; this.pCloud.userData.p = true;
    this.core.add(this.nCloud, this.pCloud); this.pickables.push(this.pCloud, this.nCloud);
    this.glow = put(glowSprite(C.warm, 10, 0.08), NX, NY); g.add(this.glow);
    this.lP = dynLabel({ size: 0.85, anchor: 'left', weight: 600, color: RED }); this.lP.set('protons');
    this.lN = dynLabel({ size: 0.85, anchor: 'right', weight: 600, color: BLUE }); this.lN.set('neutrons');
    this.lA = dynLabel({ size: 0.85, anchor: 'center', weight: 600, color: INK }); g.add(this.lP, this.lN, this.lA);
    // the slosh: a faint double arrow under the nucleus
    this.slosh = new THREE.Group(); const am = new THREE.MeshBasicMaterial({ color: C.soft, transparent: true, opacity: 0.55 });
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 8), am); sh.rotation.z = Math.PI / 2; this.slosh.add(sh);
    for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.4, 12), am); c.rotation.z = -s * Math.PI / 2; c.position.x = s * 1.35; this.slosh.add(c); }
    g.add(this.slosh);
    this.waves = new Waves(g, 12);
    // ---- the chart: grid lines one decade apart, axes, ticks
    const grid = []; for (let L = -9; L <= -6; L++) { const y = Yv(10 ** L); grid.push(new THREE.Vector3(X0, y, 0.03), new THREE.Vector3(X1, y, 0.03)); }
    for (let E = 5; E <= EMAX; E += 5) grid.push(new THREE.Vector3(X(E), YB, 0.03), new THREE.Vector3(X(E), YT, 0.03));
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(grid), new THREE.LineBasicMaterial({ color: 0x5a6a8c, transparent: true, opacity: 0.45, depthWrite: false })));
    const ax = [new THREE.Vector3(X0, YB, 0), new THREE.Vector3(X1 + 0.3, YB, 0), new THREE.Vector3(X0, YB, 0), new THREE.Vector3(X0, YT + 0.4, 0)];
    for (let E = 0; E <= EMAX; E += 5) { ax.push(new THREE.Vector3(X(E), YB, 0), new THREE.Vector3(X(E), YB - 0.25, 0)); g.add(put(label(`${E}`, { size: 0.62, anchor: 'center', color: SOFT }), X(E), YB - 0.65, 0)); }
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(ax), new THREE.LineBasicMaterial({ color: C.soft })));
    g.add(put(label('photon energy (MeV)', { size: 0.72, anchor: 'right', color: SOFT }), X1 + 0.3, YB - 1.5, 0));
    g.add(put(label('photon strength f (log scale)', { size: 0.75, anchor: 'left', color: SOFT, weight: 600 }), X0 - 0.2, YT + 1.75, 0));
    // "each step up is ten times more": a bracket between two grid lines, beside the axis
    const y7 = Yv(1e-7), y8 = Yv(1e-8), bx = X0 - 0.35;
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(bx, y8, 0), new THREE.Vector3(bx, y7, 0), new THREE.Vector3(bx, y8, 0), new THREE.Vector3(bx + 0.2, y8, 0), new THREE.Vector3(bx, y7, 0), new THREE.Vector3(bx + 0.2, y7, 0)]), new THREE.LineBasicMaterial({ color: C.soft })));
    g.add(put(label('×10', { size: 0.66, anchor: 'right', color: SOFT, weight: 600 }), bx - 0.15, (y7 + y8) / 2, 0));
    // the curve (a thick line), the faint fill under it, and the brighter tail under 7 MeV
    this.fill = strip(NP, new THREE.MeshBasicMaterial({ color: C.photon, transparent: true, opacity: 0.045, depthWrite: false, side: THREE.DoubleSide })); this.fill.position.z = -0.02;
    this.tail = strip(48, new THREE.MeshBasicMaterial({ color: C.photon, transparent: true, opacity: 0.17, depthWrite: false, side: THREE.DoubleSide })); this.tail.position.z = -0.01;
    this.curve = strip(NP, new THREE.MeshBasicMaterial({ color: new THREE.Color(C.ink), side: THREE.DoubleSide }));
    g.add(this.fill, this.tail, this.curve);
    // an invisible board in front of the chart for hovering
    this.board = put(new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0, YT - YB), new THREE.MeshBasicMaterial({ visible: false })), (X0 + X1) / 2, (YB + YT) / 2, 0.05); this.board.userData.board = true; g.add(this.board); this.pickables.push(this.board);
    // the peak: a dot, its energy, and its width as a bar at half height
    this.pk = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(C.ink).multiplyScalar(1.1) })); g.add(this.pk);
    this.wbar = new THREE.Mesh(new THREE.BoxGeometry(1, 0.07, 0.07), new THREE.MeshBasicMaterial({ color: C.soft })); this.wcap = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.45, 0.07), this.wbar.material); g.add(m); return m; }); g.add(this.wbar);
    this.lPk = dynLabel({ size: 0.85, anchor: 'center', weight: 600, color: INK }); this.lW = dynLabel({ size: 0.7, anchor: 'center', color: SOFT }); g.add(this.lPk, this.lW);
    this.lTail = put(label(SMALL ? 'decays use this' : 'shaded: the tail decays use', { size: 0.62, anchor: 'left', color: PHOT_TXT, weight: 600 }), X(0.25), YB + 0.5, 0.05); g.add(this.lTail);
    this.Ak = -1; this.ph = 0; this.acc = 0.6;
  },
  setA(A) {
    this.Ak = A; const Z = ZofA(A), p = gdr(A, Z); this.p = p; this.Z = Z;
    // nucleons: the first A of the pack (the pack is sorted from the centre out, so these form a smaller ball)
    const isP = protonSet(this.pack, A, Z); _q.identity();
    for (let i = 0; i < A; i++) this.mesh.setColorAt(i, _c.setHex(isP(i) ? C.proton : C.neutron));
    this.isP = isP; this.mesh.count = A; this.mesh.instanceColor.needsUpdate = true;
    this.R = 1.16 * Math.cbrt(A) + 0.55; this.nCloud.scale.setScalar(this.R); this.pCloud.scale.setScalar(this.R);
    // the curve
    const cp = this.curve.geometry.attributes.position.array, fp = this.fill.geometry.attributes.position.array, tp = this.tail.geometry.attributes.position.array;
    const pts = []; for (let i = 0; i < NP; i++) { const E = 0.1 + ((EMAX - 0.1) * i) / (NP - 1); pts.push([X(E), Yv(fE1(E, A, Z))]); }
    for (let i = 0; i < NP; i++) {
      const [x, y] = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(NP - 1, i + 1)]; let nx = -(b[1] - a[1]), ny = b[0] - a[0]; const L = Math.hypot(nx, ny) || 1; nx = (nx / L) * 0.06; ny = (ny / L) * 0.06;
      cp.set([x + nx, y + ny, 0.02, x - nx, y - ny, 0.02], i * 6); fp.set([x, y, 0, x, YB, 0], i * 6);
    }
    for (let i = 0; i < 48; i++) { const E = 0.1 + ((ETAIL - 0.1) * i) / 47, x = X(E), y = Yv(fE1(E, A, Z)); tp.set([x, y, 0, x, YB, 0], i * 6); }
    [this.curve, this.fill, this.tail].forEach((m) => { m.geometry.attributes.position.needsUpdate = true; m.geometry.computeBoundingSphere(); });
    // the peak and its width (a bar at half the peak's height, Γ wide)
    const fpk = fE1(p.Er, A, Z), yPk = Yv(fpk), yHalf = Yv(fpk / 2), xa = X(p.Er - p.G / 2), xb = X(Math.min(EMAX, p.Er + p.G / 2));
    this.pk.position.set(X(p.Er), yPk, 0.05);
    this.wbar.position.set((xa + xb) / 2, yHalf, 0.05); this.wbar.scale.x = xb - xa; this.wcap[0].position.set(xa, yHalf, 0.05); this.wcap[1].position.set(xb, yHalf, 0.05);
    this.lPk.set(SMALL ? `peak ${p.Er.toFixed(1)} MeV` : `giant resonance at ${p.Er.toFixed(1)} MeV`).position.set(clamp(X(p.Er), X0 + 4.5, X1 - 3.5), yPk + 0.75, 0.1);
    this.lW.set(`width ≈ ${p.G.toFixed(1)} MeV`).position.set((xa + xb) / 2, yHalf - 0.95, 0.1);   // under the bar, inside the peak, clear of the curve
    this.lA.set(`A = ${A}: rings at ${p.Er.toFixed(1)} MeV`);
  },
  frame(S, dt) {
    const A = Math.round(clamp(S.A, 40, 240));
    if (A !== this.Ak) this.setA(A);
    const p = this.p, R = this.R, Rd = R * SCL;
    // the slosh: protons one way, neutrons the other (with reduced motion: held at the moment of greatest pull-apart)
    this.ph += dt * p.Er * 0.5;
    const s = REDUCED ? 1 : Math.sin(this.ph), d = R * 0.2 * s;
    _q.identity(); const P = this.pack.P;
    for (let i = 0; i < A; i++) { const q = P[i]; this.mesh.setMatrixAt(i, _m.compose(_v.set(q.x + (this.isP(i) ? d : -d), q.y, q.z), _q, _s.setScalar(1))); }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.pCloud.position.x = d; this.nCloud.position.x = -d;
    this.lP.position.set(NX + 0.5, NY + Rd + 0.75, 0); this.lN.position.set(NX - 0.5, NY + Rd + 0.75, 0);
    this.lA.position.set(NX, NY - Rd - 1.55, 0);
    this.slosh.position.set(NX, NY - Rd - 0.6, 0);
    this.glow.material.opacity = 0.07 + 0.05 * Math.abs(s); this.glow.scale.setScalar(Rd * 3.2);
    // now and then a photon leaves, across the direction of the sloshing
    if (dt > 0) { this.acc += dt * 1.1; while (this.acc > 1) { this.acc -= 1; const a = Math.random() * Math.PI * 2, dir = _v.set(0.25 * (Math.random() - 0.5), Math.cos(a), Math.sin(a) * 0.45).normalize(); this.waves.spawn(new THREE.Vector3(NX, NY, 0).addScaledVector(dir, Rd * 1.05), dir, { speed: 7, life: 1.3, len: 1.8, width: 0.11, bright: 0.9, amp: 0.24 }); } }
    this.waves.update(dt);
  },
  tip(hit, S) {
    if (!hit) return ''; const o = hit.object;
    if (o.userData.p) return `<b>The protons</b> (${this.Z} of them): they move together, as one cloud.`;
    if (o.userData.n) return `<b>The neutrons</b> (${this.Ak - this.Z} of them): they move together, against the protons.`;
    if (o.userData.board && hit.point) {
      const loc = o.parent.worldToLocal(hit.point.clone()), E = clamp(((loc.x - X0) / (X1 - X0)) * EMAX, 0.2, EMAX), A = this.Ak, r = fE1(E, A, this.Z) / fE1(this.p.Er, A, this.Z);
      const rel = r > 0.5 ? 'about as strong as the peak' : r > 0.01 ? `about 1/${Math.round(1 / r)} of the peak` : `about 1/${Math.round(1 / r).toLocaleString('en-US')} of the peak`;
      return `<b>${E.toFixed(1)} MeV</b><br>photon strength here: ${rel}` + (E < ETAIL ? '<br>(the tail that decays use)' : '');
    }
    return '';
  },
};
export default gdrScene;
