import { THREE, C, clamp, smooth, TAU, SMALL, rng, label, dynLabel, glowSprite, dashed, arrow, Pool } from '../engine.js?v=842dc8ba';
import { INK, SOFT, FAINT, BLUE, kalbachA, kal, put, nucleusCluster } from './common.js?v=842dc8ba';

// ================================================================ step 4: angular distributions
// The petal is a solid of revolution round the beam (which comes from the left): its distance from the nucleus in each
// direction is how many neutrons leave that way (scaled to the forward peak), so the same shape is seen from every side.
// Its outline in the plane facing you is drawn bright; the dashed circle is what "every direction alike" would look like.
// The shape is the 2D page's: a share f of pre-equilibrium neutrons with Kalbach's e^{a cos(theta)}, the rest isotropic
// (f and a both grow with the outgoing energy; the incident energy is 50 MeV). Neutrons fly out in 3D, drawn from it.
const EIN = 50, RN = 1.1, R0 = RN + 0.4, RP = SMALL ? 8 : 8.6, NT = 64, NPH = 48, NS = 26, SPD = 5;
const _v = new THREE.Vector3();

const angle = {
  cam: SMALL ? [[3.5, 7.5, 34], [1.2, -1.6, 0]] : [[4.5, 7.2, 29.5], [1.6, -1.5, 0]],
  build(g) {
    // the petal: a surface of revolution about the x axis (the beam), rebuilt in place when the energy changes
    const pos = new Float32Array((NT + 1) * (NPH + 1) * 3), idx = [];
    for (let i = 0; i < NT; i++) for (let j = 0; j < NPH; j++) { const a = i * (NPH + 1) + j, b = a + NPH + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); geo.setIndex(idx);
    this.petal = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: C.neutron, emissive: C.neutron, emissiveIntensity: 0.16, roughness: 0.35, metalness: 0.1, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false }));
    this.petal.userData.petal = true; g.add(this.petal);
    // its wires: meridians and parallels (faint), and the outline in the plane facing you (bright)
    this.wire = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array((6 * NT + 5 * NPH) * 6), 3).setUsage(THREE.DynamicDrawUsage)), new THREE.LineBasicMaterial({ color: C.neutron, transparent: true, opacity: 0.32, depthWrite: false }));
    this.outl = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array((2 * NT + 1) * 3), 3).setUsage(THREE.DynamicDrawUsage)), new THREE.LineBasicMaterial({ color: 0x9cc2ff }));
    [this.wire, this.outl].forEach((m) => { m.frustumCulled = false; g.add(m); });
    // every direction alike: a dashed circle
    const cp = []; for (let i = 0; i <= 96; i++) { const a = (i / 96) * TAU; cp.push([Math.cos(a) * RP, Math.sin(a) * RP, 0]); }
    g.add(dashed(cp, C.faint, 0.35, 0.3, 0.6));
    g.add(put(label('dashed: every direction alike', { size: 0.78, anchor: 'right', color: FAINT }), -RP * 0.6, RP * 0.86, 0));
    // the nucleus, the beam, the forward axis
    this.nuc = nucleusCluster([[0, 0, 0]], { A: 58, Z: 18, radius: RN, seed: 7 }); g.add(this.nuc, put(glowSprite(C.warm, 5, 0.3), 0, 0, 0));
    const ar = arrow(C.neutron, 0.12); ar.set(new THREE.Vector3(-RP - 7, 0, 0), new THREE.Vector3(-RN - 0.5, 0, 0)); ar.mat.opacity = 0.85; g.add(ar);
    g.add(put(label('beam →', { size: 0.95, anchor: 'right', color: BLUE, weight: 600 }), -RP - 0.6, 0.85, 0));
    g.add(dashed([[RN + 0.3, 0, 0], [RP + 2.2, 0, 0]], C.faint, 0.3, 0.3, 0.5));
    g.add(put(label('forward →', { size: 0.85, anchor: 'left', color: SOFT }), RP + 0.6, 0.75, 0));
    g.add(put(label('← backward', { size: 0.78, anchor: 'center', color: FAINT }), -RP + 1.6, -0.9, 0));
    // the neutrons flying out
    this.balls = new Pool(g, NS + 4, 0.22); this.r = rng(31); this.cyc = new Float64Array(NS).fill(-1); this.dir = Array.from({ length: NS }, () => new THREE.Vector3(1, 0, 0));
    // words
    const K = SMALL ? 1.1 : 1;
    this.lA = put(dynLabel({ size: 1.05 * K, anchor: 'center', color: INK, weight: 600, serif: true }), 0, -RP - 1.6, 0);
    this.lB = put(dynLabel({ size: 0.85 * K, anchor: 'center', color: SOFT }), 0, -RP - 3.0, 0);
    g.add(this.lA, this.lB);
    this.pickables = [this.petal]; this.last = -1;
  },
  shape(Eout) { const a = kalbachA(EIN, Eout), f = 0.97 * smooth(2, 28, Eout), W = (th) => (1 - f) / (4 * Math.PI) + f * kal(a, th); return { a, f, W, wMax: W(0) }; },
  rebuild(sh) {
    const { W, wMax } = sh, rr = (th) => R0 + (RP - R0) * W(th) / wMax, P = this.petal.geometry.attributes.position.array;
    for (let i = 0; i <= NT; i++) { const th = (i / NT) * Math.PI, r = rr(th), cx = r * Math.cos(th), s = r * Math.sin(th);
      for (let j = 0; j <= NPH; j++) { const ph = (j / NPH) * TAU, k = (i * (NPH + 1) + j) * 3; P[k] = cx; P[k + 1] = s * Math.cos(ph); P[k + 2] = s * Math.sin(ph); } }
    this.petal.geometry.attributes.position.needsUpdate = true; this.petal.geometry.computeVertexNormals(); this.petal.geometry.computeBoundingSphere();
    const w = this.wire.geometry.attributes.position.array; let n = 0; const pt = (th, ph) => { const r = rr(th); return [r * Math.cos(th), r * Math.sin(th) * Math.cos(ph), r * Math.sin(th) * Math.sin(ph)]; };
    for (let m = 0; m < 6; m++) { const ph = (m / 6) * TAU + Math.PI / 6; for (let i = 0; i < NT; i++) { w.set(pt((i / NT) * Math.PI, ph), n); w.set(pt(((i + 1) / NT) * Math.PI, ph), n + 3); n += 6; } }
    for (let q = 1; q <= 5; q++) { const th = (q / 6) * Math.PI; for (let j = 0; j < NPH; j++) { w.set(pt(th, (j / NPH) * TAU), n); w.set(pt(th, ((j + 1) / NPH) * TAU), n + 3); n += 6; } }
    this.wire.geometry.attributes.position.needsUpdate = true;
    const o = this.outl.geometry.attributes.position.array;
    for (let i = 0; i <= 2 * NT; i++) { const a = (i / (2 * NT)) * TAU, th = a <= Math.PI ? a : TAU - a, r = rr(th); o.set([r * Math.cos(a), r * Math.sin(a), 0.02], i * 3); }
    this.outl.geometry.attributes.position.needsUpdate = true;
  },
  frame(S, dt) {
    const Eout = clamp(S.Eout, 1, 45), sh = this.shape(Eout), t = S.time;
    if (Math.abs(Eout - this.last) > 1e-3) { this.last = Eout; this.rebuild(sh); }
    // neutrons: each slot sends one at a time, its direction drawn from the petal (rejection, as in 2D) and turned round the beam
    this.balls.begin(); const P = 0.08 * NS;
    for (let j = 0; j < NS; j++) {
      const u = t / P + j / NS, c = Math.floor(u), age = (u - c) * P;
      if (this.cyc[j] !== c) { this.cyc[j] = c; let th = 0; for (let k = 0; k < 40; k++) { th = Math.acos(2 * this.r() - 1); if (this.r() * sh.wMax < sh.W(th)) break; } /* per solid angle in 3D: cos uniform */ const ph = this.r() * TAU; this.dir[j].set(Math.cos(th), Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph)); }
      const d = RN + 0.3 + age * SPD, fade = 1 - smooth(1.2, 1.75, age); _v.copy(this.dir[j]).multiplyScalar(d);
      this.balls.add(_v.x, _v.y, _v.z, C.neutron, fade, 1.35);
    }
    this.balls.end();
    this.lA.set(`forward-to-backward ratio ≈ ${(sh.W(0) / sh.W(Math.PI)).toFixed(1)}  ·  slope a ≈ ${sh.a.toFixed(2)}`);
    this.lB.set(sh.f < 0.3 ? 'mostly evaporated: every direction alike' : sh.f < 0.7 ? 'a mix: the fast share leans forward' : 'mostly pre-equilibrium: strongly forward');
  },
  tip(hit, S) {
    if (!hit) return ''; const p = hit.point.clone(); this.petal.parent.worldToLocal(p);
    const th = Math.atan2(Math.hypot(p.y, p.z), p.x), sh = this.shape(clamp(S.Eout, 1, 45)), rel = sh.W(th) / sh.wMax;
    return `<b>${Math.round((th * 180) / Math.PI)}° from the beam</b><br>${(100 * rel).toFixed(0)} % as many neutrons per direction as straight forward.`;
  },
};
export default angle;
