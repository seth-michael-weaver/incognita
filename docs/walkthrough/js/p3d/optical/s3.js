import { THREE, camera, C, clamp, lerp, SMALL, REDUCED, label, dynLabel, glowSprite, ball, hoop } from '../engine.js?v=1c56e83d';
import { BLUE, FAINT, INK, ORANGE, RED, SOFT, log10, solve, put, segs } from './common.js?v=1c56e83d';

// ================================================================ step 3: from the wave to S and T
// The floor is the complex plane of S (Re S to the right, Im S away from you) with the unit circle |S| = 1 drawn on it.
// Height is the neutron energy, 0.1 to 40 MeV on a log scale (the ruler at the left), inside a glass tube of radius 1:
// the tube is |S| = 1 at every energy. The blue trail is S as the energy sweeps up; its shadow on the floor is the 2D
// page's path. The dot runs up the trail; the red bar is the gap between S and the glass, the shortfall that makes
// T = 1 - |S|^2. "Switch off absorption" puts the whole trail on the glass (|S| = 1, T = 0): only the phase turns.
// The orange ring marks the energy set on the earlier steps.
const RC = 5.2, HC = 10, LG0 = -1, LG1 = log10(40);
const EH = (E) => ((log10(E) - LG0) / (LG1 - LG0)) * HC;
const NPATH = 140, RS = SMALL ? 1.3 : 1;   // RS: read-out row spacing (phone labels are 1.35x larger)
const _a = new THREE.Vector3(), _d = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

const smat = {
  cam: SMALL ? [[3.2, 14.2, 26.6], [3, 4.6, 0]] : [[4, 17.5, 24.5], [2.4, 4.6, 0]],
  build(g, S) {
    this.g = g; this.key = ''; this.pickables = [];
    // ---- the complex plane
    const floor = new THREE.Mesh(new THREE.CircleGeometry(RC * 1.32, 72), new THREE.MeshBasicMaterial({ color: 0x0a1226, transparent: true, opacity: 0.75, depthWrite: false }));
    floor.rotation.x = -Math.PI / 2; floor.renderOrder = -1; g.add(floor);
    const circ = hoop(RC, 0.02, 0x9fb3d6, 0.045, 0.12); g.add(circ);
    g.add(segs([[-RC * 1.3, 0.02, 0, RC * 1.3, 0.02, 0], [0, 0.02, -RC * 1.3, 0, 0.02, RC * 1.3]], C.soft, 0.4));
    g.add(put(label('Re S', { size: 0.8, anchor: 'left', color: SOFT }), RC * 1.32 + 0.2, 0.05, 0));
    g.add(put(label('Im S', { size: 0.8, anchor: 'center', color: SOFT }), 0, 0.05, -RC * 1.32 - 0.6));
    g.add(put(label('|S| = 1: nothing absorbed', { size: 0.78, anchor: 'center', color: SOFT }), 0, -0.15, RC + 1.05));
    // ---- the glass tube |S| = 1, with faint rings at the ruler's energies
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(RC, RC, HC, 72, 1, true), new THREE.MeshBasicMaterial({ color: C.cool, transparent: true, opacity: 0.045, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    glass.position.y = HC / 2; glass.userData.k = 'glass'; g.add(glass); this.pickables.push(glass);
    const TK = [[0.1, '0.1 MeV'], [0.3, '0.3'], [1, '1 MeV'], [3, '3'], [10, '10 MeV'], [40, '40 MeV']], rs = [];
    TK.forEach(([E]) => { const y = EH(E); for (let i = 0; i < 72; i++) { const a0 = (i / 72) * Math.PI * 2, a1 = ((i + 1) / 72) * Math.PI * 2; rs.push([RC * Math.cos(a0), y, RC * Math.sin(a0), RC * Math.cos(a1), y, RC * Math.sin(a1)]); } });
    g.add(segs(rs, C.cool, 0.16));
    // the energy ruler, at the left of the tube
    const RX = -RC - 0.9, rl = [[RX, 0, 0, RX, HC, 0]];
    TK.forEach(([E, t]) => { const y = EH(E); rl.push([RX - 0.2, y, 0, RX + 0.2, y, 0], [RX + 0.2, y, 0, -RC, y, 0]); g.add(put(label(t, { size: 0.72, anchor: 'right', color: t.includes('MeV') ? SOFT : FAINT }), RX - 0.35, y, 0)); });
    g.add(segs(rl, C.soft, 0.5));
    g.add(put(label('neutron energy', { size: 0.74, anchor: 'center', color: SOFT }), RX, HC + 0.75, 0));
    // ---- the trail and its shadow
    this.trailMat = new THREE.MeshStandardMaterial({ color: C.neutron, emissive: C.neutron, emissiveIntensity: 0.7, roughness: 0.4 });
    this.trail = null;
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array((NPATH + 1) * 3), 3));
    this.shadow = new THREE.Line(sg, new THREE.LineBasicMaterial({ color: C.neutron, transparent: true, opacity: 0.55 })); this.shadow.frustumCulled = false; g.add(this.shadow);
    // ---- the dot, its drop line, its shadow, the red gap
    this.dot = ball(C.neutron, 0.27, 0.9); this.glow = glowSprite(C.neutron, 1.8, 0.55); this.dot.userData.k = 'dot'; this.pickables.push(this.dot);
    this.fdot = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 9), new THREE.MeshBasicMaterial({ color: C.neutron }));
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    this.drop = new THREE.LineSegments(dg, new THREE.LineDashedMaterial({ color: C.soft, dashSize: 0.25, gapSize: 0.2, transparent: true, opacity: 0.6 })); this.drop.frustumCulled = false;
    const gapMat = new THREE.MeshBasicMaterial({ color: C.proton });
    this.gap = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 10), gapMat); this.fgap = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8), new THREE.MeshBasicMaterial({ color: C.proton, transparent: true, opacity: 0.75 }));
    g.add(this.dot, this.glow, this.fdot, this.drop, this.gap, this.fgap);
    // ---- the energy set earlier
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 8, 40), new THREE.MeshBasicMaterial({ color: C.warm })); g.add(this.ring);
    this.lRing = dynLabel({ size: 0.74, anchor: 'left', weight: 600, color: ORANGE }); g.add(this.lRing);
    // ---- the read-out, at the right
    const IX = RC + 2.2, L = (o, y) => put(dynLabel(o), IX, y, 0);
    this.iL = L({ size: 0.95, anchor: 'left', weight: 600, color: INK, serif: true }, HC + 0.2);
    this.iE = L({ size: 0.82, anchor: 'left', weight: 600, color: BLUE }, HC + 0.2 - 1.15 * RS);
    this.iS = L({ size: 0.82, anchor: 'left', weight: 600, color: BLUE }, HC + 0.2 - 2.15 * RS);
    this.iT = L({ size: 0.86, anchor: 'left', weight: 700, color: RED }, HC + 0.2 - 3.15 * RS);
    [this.iL, this.iE, this.iS, this.iT].forEach((l) => g.add(l));
    g.add(put(label('trail: S as E runs 0.1 → 40 MeV', { size: 0.72, anchor: 'left', color: SOFT }), IX, HC + 0.2 - 4.3 * RS, 0));
    g.add(put(label('red: the gap inside the circle', { size: 0.72, anchor: 'left', color: RED }), IX, HC + 0.2 - 5.15 * RS, 0));
    this.off = put(dynLabel({ size: 0.9, anchor: 'center', weight: 700, color: RED }), 0, -1.5, RC + 1.2); g.add(this.off);
    if (REDUCED) S.sweep = 0.35;
  },
  path(S) {
    const l = Math.round(clamp(S.L, 0, 10)), noAbs = S.target.absOn < 0.5, key = `${l}|${noAbs}`;
    if (S.path && S.path.key === key && this.key === key) return S.path;
    if (!S.path || S.path.key !== key) { const pts = []; for (let i = 0; i <= NPATH; i++) { const lg = -1 + ((LG1 + 1) * i) / NPATH, E = Math.pow(10, lg), s = solve(l, l + 0.5, E, { noAbs }); pts.push({ E, Sr: s.Sr, Si: s.Si, T: s.T }); } S.path = { key, pts }; }
    this.key = key; const P = S.path.pts, v3 = P.map((p) => new THREE.Vector3(RC * p.Sr, EH(p.E), -RC * p.Si));
    if (this.trail) { this.g.remove(this.trail); this.trail.geometry.dispose(); }
    this.trail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(v3), NPATH * 3, 0.065, 6, false), this.trailMat); this.trail.userData.k = 'trail'; this.g.add(this.trail);
    this.pickables = this.pickables.filter((o) => o.userData.k !== 'trail'); this.pickables.push(this.trail);
    const a = this.shadow.geometry.attributes.position.array; v3.forEach((v, i) => a.set([v.x, 0.03, v.z], i * 3)); this.shadow.geometry.attributes.position.needsUpdate = true; this.shadow.geometry.computeBoundingSphere();
    return S.path;
  },
  orient(m, ax, ay, az, bx, by, bz, r) { _a.set(ax, ay, az); _d.set(bx - ax, by - ay, bz - az); const L = Math.max(1e-3, _d.length()); m.position.copy(_a).addScaledVector(_d, 0.5); m.scale.set(r, L, r); m.quaternion.setFromUnitVectors(UP, _d.normalize()); },
  frame(S, dt) {
    const l = Math.round(clamp(S.L, 0, 10)), noAbs = S.target.absOn < 0.5, P = this.path(S).pts;
    S.sweep = (((S.sweep + dt / 8) % 1) + 1) % 1;
    const fi = S.sweep * (P.length - 1), i0 = Math.floor(fi), f = fi - i0, p0 = P[i0], p1 = P[Math.min(i0 + 1, P.length - 1)];
    const p = { Sr: lerp(p0.Sr, p1.Sr, f), Si: lerp(p0.Si, p1.Si, f), T: lerp(p0.T, p1.T, f), E: Math.exp(lerp(Math.log(p0.E), Math.log(p1.E), f)) };
    const y = EH(p.E), x = RC * p.Sr, z = -RC * p.Si, m = Math.hypot(p.Sr, p.Si);
    this.dot.position.set(x, y, z); this.glow.position.set(x, y, z); this.fdot.position.set(x, 0.04, z);
    const da = this.drop.geometry.attributes.position.array; da[0] = x; da[1] = y; da[2] = z; da[3] = x; da[4] = 0.04; da[5] = z; this.drop.geometry.attributes.position.needsUpdate = true; this.drop.computeLineDistances();
    // the gap to |S| = 1, at the dot's height and on the floor
    const ang = Math.atan2(z, x), wx = RC * Math.cos(ang), wz = RC * Math.sin(ang), show = 1 - m > 0.004;
    this.gap.visible = this.fgap.visible = show;
    if (show) { this.orient(this.gap, x, y, z, wx, y, wz, 0.1); this.orient(this.fgap, x, 0.04, z, wx, 0.04, wz, 0.06); }
    // the energy set on the earlier steps
    const Ec = clamp(S.E, 0.1, 40), ck = `${l}|${noAbs}|${Ec.toFixed(2)}`; if (this.ck !== ck) { this.ck = ck; this.sc = solve(l, l + 0.5, Ec, { noAbs }); }
    const sc = this.sc; this.ring.position.set(RC * sc.Sr, EH(Ec), -RC * sc.Si); this.ring.lookAt(camera.position);
    this.lRing.set(`${Ec.toFixed(1)} MeV`).position.set(this.ring.position.x + 0.6, this.ring.position.y + 0.55, this.ring.position.z);
    this.iL.set(`l = ${l}, j = ${l}+½`); this.iE.set(`E = ${p.E.toFixed(2)} MeV`); this.iS.set(`|S| = ${m.toFixed(3)}`); this.iT.set(`T = 1 − |S|² = ${p.T.toFixed(3)}`);
    this.off.visible = noAbs; if (noAbs) this.off.set('no absorption: S stays on the circle');
  },
  tip(hit) {
    if (!hit) return ''; const k = hit.object.userData.k;
    if (k === 'glass') return '<b>The glass tube: |S| = 1</b><br>On it, nothing is absorbed: the outgoing wave is as strong as the incoming one, only shifted in phase.';
    if (k === 'trail') return '<b>The trail</b><br>S for this partial wave as the energy rises from 0.1 MeV (bottom) to 40 MeV (top). Its shadow on the floor is the path in the complex plane.';
    if (k === 'dot') return '<b>S now</b><br>Its distance inside the glass is the flux taken out of the elastic channel: T = 1 − |S|².';
    return '';
  },
};
export default smat;
