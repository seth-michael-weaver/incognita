import { THREE, C, clamp, smooth, rng, SMALL, label, dynLabel, glowSprite, line } from '../engine.js?v=1c56e83d';
import { SOFT, PURP, YEL, E0, NAT, sigAny, sync, count, put } from './common.js?v=1c56e83d';
import { rig, CAM, BY } from './rig.js?v=1c56e83d';

// ================================================================ step 3: a thick sample, and the dip saturates
// The same beamline and chart (the chart moved right), plus, on the left, the sample magnified: a purple block, the beam
// entering at its front face (left) and leaving at its back (right). Each neutron the real sample catches flashes in
// the block at the depth where it was caught; the yellow bars are, for neutrons at the peak energy (6.7 eV), the share
// of those caught that stop in each tenth of the thickness, from the same law the chart uses (a layer at depth x sees
// exp(-n sigma x) of them). Thin: the bars are even. Thick: the front tenth catches nearly all of them, which
// is self-shielding, while the chart's dip goes black in the centre and widens.
const MX0 = -13, MX1 = -7, MY0 = -5.6, MY1 = 2.2, MZ = 2.4, NBIN = 10, NFX = 10;
const MW = MX1 - MX0, MH = MY1 - MY0;
// neutrons at the peak energy: the share of those caught that stop in each tenth of the thickness
function shares(thk) {
  const tau = thk * NAT * sigAny(E0), w = new Float64Array(NBIN), tot = 1 - Math.exp(-tau); let prev = 1;
  for (let b = 0; b < NBIN; b++) { const e = Math.exp((-tau * (b + 1)) / NBIN); w[b] = tot > 1e-12 ? (prev - e) / tot : 1 / NBIN; prev = e; }
  return w;
}

export default {
  cam: CAM,
  build(g) {
    this.R = rig(g, { chart: { x0: -3.6, x1: 15, legend: [['dash', C.alpha, 'cross-section shape'], ['line', C.accent, SMALL ? 'detector, on average' : 'what the detector records'], ['dot', C.ink, 'simulated counts']] }, seed: 1 });
    this.R.lRead.position.x = (-3.6 + 15) / 2;
    const bg = new THREE.BoxGeometry(MW, MH, MZ);
    this.blk = put(new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ color: C.alpha, emissive: C.alpha, emissiveIntensity: 0.08, transparent: true, opacity: 0.13, depthWrite: false, roughness: 0.3 })), (MX0 + MX1) / 2, (MY0 + MY1) / 2, 0);
    this.blk.userData.kind = 'blk'; g.add(this.blk);
    g.add(put(new THREE.LineSegments(new THREE.EdgesGeometry(bg), new THREE.LineBasicMaterial({ color: 0xd9b3ff, transparent: true, opacity: 0.75 })), (MX0 + MX1) / 2, (MY0 + MY1) / 2, 0));
    // thin lines between the tenths
    const sl = []; for (let b = 1; b < NBIN; b++) { const x = MX0 + (MW * b) / NBIN; sl.push(new THREE.Vector3(x, MY0, MZ / 2), new THREE.Vector3(x, MY1, MZ / 2)); }
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(sl), new THREE.LineBasicMaterial({ color: 0xb98cf0, transparent: true, opacity: 0.25 })));
    // the zoom: from the real sample to the block
    this.zoom = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 4 }, () => new THREE.Vector3())), new THREE.LineDashedMaterial({ color: C.alpha, dashSize: 0.3, gapSize: 0.25, transparent: true, opacity: 0.6 })); this.zoom.frustumCulled = false; g.add(this.zoom);
    // the bars: the share of the caught neutrons stopped in each tenth
    this.bars = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(C.photon).multiplyScalar(0.8), toneMapped: false }), NBIN); this.bars.frustumCulled = false; this.bars.userData.kind = 'blk'; g.add(this.bars);   // just proud of the block's front face, so its purple glass does not tint them
    // words
    g.add(put(label('inside the sample', { size: 0.8, anchor: 'center', color: PURP, weight: 600 }), (MX0 + MX1) / 2, MY1 + 0.75, MZ / 2));
    g.add(put(label('front', { size: 0.8, anchor: 'left', color: SOFT }), MX0, MY0 - 0.6, MZ / 2), put(label('back', { size: 0.8, anchor: 'right', color: SOFT }), MX1, MY0 - 0.6, MZ / 2));
    g.add(put(label('beam →', { size: 0.8, anchor: 'right', color: SOFT }), MX0 - 0.2, MY1 - 0.6, MZ / 2));
    this.lBars = put(dynLabel({ size: 0.82, anchor: 'center', color: YEL, weight: 600 }), (MX0 + MX1) / 2, MY0 - 1.65, MZ / 2); g.add(this.lBars);
    this.lBars2 = put(dynLabel({ size: 0.8, anchor: 'center', color: SOFT }), (MX0 + MX1) / 2, MY0 - 2.6, MZ / 2); g.add(this.lBars2);
    // catches inside the block
    this.fx = Array.from({ length: NFX }, () => { const s = glowSprite(C.photon, 1.4, 0); s.visible = false; g.add(s); return s; });
    this.catches = []; this.rr = rng(7);
    this.R.beam.onCatch = (f) => { this.catches.push({ fr: f.frac, at: f.at, y: MY0 + 0.5 + (MH - 1) * this.rr(), z: (this.rr() - 0.5) * (MZ - 0.6) }); while (this.catches.length > NFX) this.catches.shift(); };
    this.pickables = [...this.R.pickables, this.blk]; this.key = ''; this.sh = null; this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.s = new THREE.Vector3();
  },
  enter(S) { S.set('mode', 2); S.set('lgT', 3); S.set('lgDt', -1); S.set('Lv', 50); sync(S); this.R.beam.reset(); this.catches.length = 0; },
  frame(S, dt) {
    sync(S); count(S, dt); this.R.update(S, dt); this.R.thickRead(S);
    const k = S.thk.toFixed(1);
    if (k !== this.key) {
      this.key = k; this.sh = shares(S.thk);
      for (let b = 0; b < NBIN; b++) { const h = Math.max(0.04, this.sh[b] * (MH - 0.3)), w = (MW / NBIN) * 0.7; this.bars.setMatrixAt(b, this.m4.compose(this.v.set(MX0 + (MW * (b + 0.5)) / NBIN, MY0 + h / 2 + 0.02, MZ / 2 + 0.17), this.q, this.s.set(w, h, 0.3))); }
      this.bars.instanceMatrix.needsUpdate = true;
      const f = Math.round(100 * this.sh[0]);
      this.lBars.set(SMALL ? `${E0} eV: front tenth catches ${f} %` : `${E0} eV neutrons: the front tenth catches ${f} %`);
      this.lBars2.set(SMALL ? 'bars: where they are caught' : 'bars: where those caught are stopped');
    }
    // the zoom lines follow the real sample
    const P = this.R.beam.P, zp = this.zoom.geometry.attributes.position, yb = BY - 1.15;
    zp.setXYZ(0, P.xsm - P.sw / 2, yb, 0); zp.setXYZ(1, MX0, MY1, MZ / 2); zp.setXYZ(2, P.xsm + P.sw / 2, yb, 0); zp.setXYZ(3, MX1, MY1, MZ / 2); zp.needsUpdate = true; this.zoom.computeLineDistances();
    // flashes at the depth each caught neutron stopped
    const still = !(dt > 0); let n = 0;
    for (const c of this.catches) { const q = S.time - c.at; if (!still && (q > 0.9 || q < 0)) continue; const s = this.fx[n++]; s.visible = true; put(s, MX0 + c.fr * MW, c.y, c.z); s.scale.setScalar(0.7 + 1.6 * q); s.material.opacity = still ? 0.6 : 0.9 * (1 - q / 0.9); }
    for (let i = n; i < NFX; i++) this.fx[i].visible = false;
  },
  tip(hit, S) {
    if (!hit) return '';
    if (hit.object === this.blk) return `<b>Inside the sample, ${S.thk.toFixed(0)} µm</b><br>The beam enters on the left. Each yellow bar: of the ${E0} eV neutrons caught, the share stopped in that tenth of the thickness (the front tenth: ${Math.round(100 * this.sh[0])} %). The flashes are single neutrons of any energy, where they were caught.`;
    return this.R.tip(hit, S);
  },
};
