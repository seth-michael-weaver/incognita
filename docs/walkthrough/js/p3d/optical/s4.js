import { THREE, C, clamp, lerp, SMALL, REDUCED, label, dynLabel, arrow, hoop } from '../engine.js?v=ad7d4343';
import { lineXY, BLUE, FAINT, INK, ORANGE, PURPLE, SOFT, KD, allWaves, kOf, put, Ribbon, rod, segs, _v, _c } from './common.js?v=ad7d4343';

// ================================================================ step 4: spin-orbit splits j
// Every partial wave l gets two columns: solid blue for j = l + 1/2 (spin along the orbit), purple glass for j = l - 1/2
// (spin against it); the height is the transmission T (0 to 1, ruler at the left). The white tick on each column is where
// it would stand with spin-orbit switched off: then both columns of an l are the same. The button eases the columns to
// their ticks and back. The orange sheet marks the grazing partial wave, l ~ kR, where the two split most. Above, two
// little orbits show what j = l + 1/2 and j = l - 1/2 mean. Under the floor, the reaction cross section with and without.
const NL = 14, SW = 1.45, HB = 8, BW = 0.5, BD = 0.7, X0 = -(NL * SW) / 2;
const xc = (l) => X0 + (l + 0.5) * SW, xm = (l) => xc(l) - BW / 2 - 0.04, xp = (l) => xc(l) + BW / 2 + 0.04;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), XAX = new THREE.Vector3(1, 0, 0);
// a box from 0 to h, as 12 edges (24 points) into a, at offset o
function boxEdges(a, o, x, h, w, d) {
  const x0 = x - w / 2, x1 = x + w / 2, z0 = -d / 2, z1 = d / 2, y0 = 0, y1 = Math.max(h, 0.001);
  const E = [[x0, y0, z0, x1, y0, z0], [x1, y0, z0, x1, y0, z1], [x1, y0, z1, x0, y0, z1], [x0, y0, z1, x0, y0, z0], [x0, y1, z0, x1, y1, z0], [x1, y1, z0, x1, y1, z1], [x1, y1, z1, x0, y1, z1], [x0, y1, z1, x0, y1, z0], [x0, y0, z0, x0, y1, z0], [x1, y0, z0, x1, y1, z0], [x1, y0, z1, x1, y1, z1], [x0, y0, z1, x0, y1, z1]];
  E.forEach((e, i) => a.set(e, o + i * 6));
}

const so = {
  cam: SMALL ? [[1.86, 6.3, 24.8], [0, 3.6, 0]] : [[6.5, 9.5, 27.5], [0.4, 3.7, 0]],
  build(g, S) {
    this.g = g; this.pickables = [];
    // ---- floor, ruler, the T = 1 line
    const fl = new THREE.Mesh(new THREE.BoxGeometry(NL * SW + 0.6, 0.12, 2.2), new THREE.MeshStandardMaterial({ color: 0x141c2e, emissive: C.cool, emissiveIntensity: 0.05, roughness: 0.4, metalness: 0.3 }));
    fl.position.set(0, -0.07, 0); g.add(fl);
    const AX = X0 - 0.45, tk = [[AX, 0, 0, AX, HB, 0]];
    [[0, '0'], [0.5, '0.5'], [1, '1']].forEach(([t, s]) => { tk.push([AX - 0.18, t * HB, 0, AX + 0.18, t * HB, 0]); g.add(put(label(s, { size: 0.74, anchor: 'right', color: SOFT }), AX - 0.3, t * HB, 0)); });
    [0.25, 0.75].forEach((t) => tk.push([AX - 0.1, t * HB, 0, AX + 0.1, t * HB, 0]));
    g.add(segs(tk, C.soft, 0.6));
    g.add(put(label('transmission T', { size: 0.76, anchor: 'left', color: SOFT }), AX - 0.6, HB + 0.75, 0));
    const one = new Ribbon(120, C.faint, 0.05, { dash: 0.35, gap: 0.3, opacity: 0.8, z: -BD / 2 - 0.05 }); one.set(lineXY(X0, HB, -X0, HB, 120), 120); g.add(one.mesh);
    for (let l = 0; l < NL; l++) g.add(put(label(`${l}`, { size: 0.78, anchor: 'center', color: INK, weight: 600 }), xc(l), -0.65, 1.2));
    g.add(put(label('l =', { size: 0.78, anchor: 'right', color: FAINT }), X0 - 0.2, -0.65, 1.2));
    // ---- the columns
    this.blue = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: C.neutron, emissive: C.neutron, emissiveIntensity: 0.35, roughness: 0.35, metalness: 0.1 }), NL);
    this.purp = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: C.alpha, emissive: C.alpha, emissiveIntensity: 0.3, transparent: true, opacity: 0.28, depthWrite: false, roughness: 0.2 }), NL);
    [this.blue, this.purp].forEach((m) => { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; g.add(m); this.pickables.push(m); });
    this.blue.userData.j = 'p'; this.purp.userData.j = 'm';
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NL * 12 * 6), 3).setUsage(THREE.DynamicDrawUsage));
    this.edges = new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: 0xd9a8ff })); this.edges.frustumCulled = false; g.add(this.edges);
    this.ticks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xc9d3e6 }), NL * 2); this.ticks.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.ticks.frustumCulled = false; g.add(this.ticks);
    // ---- the grazing partial wave
    this.graze = new THREE.Group();
    const gl = new Ribbon(60, C.warm, 0.07, { dash: 0.3, gap: 0.22, opacity: 0.9, z: BD / 2 + 0.25 }); gl.set(lineXY(0, 0, 0, HB + 0.5, 60), 60); this.graze.add(gl.mesh);
    this.lGraze = put(dynLabel({ size: 0.8, anchor: 'left', weight: 600, color: ORANGE }), 0.15, HB + 0.95, 0); this.rGraze = put(dynLabel({ size: 0.8, anchor: 'right', weight: 600, color: ORANGE }), -0.15, HB + 0.95, 0); this.graze.add(this.lGraze, this.rGraze);
    g.add(this.graze);
    // ---- what j = l +- 1/2 means: two little orbits with the orbital arrow up and the spin along or against it
    const IY = HB + 3.0;
    this.orb = [[-9.0, C.neutron, 1, SMALL ? 'spin along: j = l + ½' : 'spin along the orbit: j = l + ½', BLUE], [1.6, C.alpha, -1, SMALL ? 'spin against: j = l − ½' : 'spin against it: j = l − ½', PURPLE]].map(([x, col, sg, txt, hx]) => {
      const o = new THREE.Group(); o.position.set(x, IY, 0); g.add(o);
      const ring = hoop(0.75, 0, C.soft, 0.03, 0.4); ring.rotation.x = Math.PI / 2 - 0.42; o.add(ring);
      const Larr = arrow(C.soft, 0.05); Larr.set(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1.25, 0)); o.add(Larr);
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.7 })); o.add(b);
      const sp = arrow(col, 0.045); o.add(sp);
      g.add(put(label(txt, { size: 0.78, anchor: 'left', color: hx, weight: 600 }), x + 1.1, IY + 0.1, 0));
      return { o, ring, b, sp, sg };
    });
    g.add(put(label('orbit l', { size: 0.62, anchor: 'left', color: FAINT }), -9.0 + 0.15, IY + 1.3, 0));
    // ---- under the floor
    this.cap = put(dynLabel({ size: SMALL ? 0.8 : 0.95, anchor: 'center', weight: 600, color: INK, serif: true }), 0, -1.9, 1.2); g.add(this.cap);
    g.add(put(label('white tick: the same column with spin–orbit switched off', { size: 0.72, anchor: 'center', color: SOFT }), 0, -2.95, 1.2));
    this.key = ''; this.Tp = new Float32Array(NL); this.Tm = new Float32Array(NL); this.T0 = new Float32Array(NL);
  },
  frame(S, dt) {
    const E = clamp(S.E, 0.1, 80), so = clamp(S.soOn, 0, 1), key = E.toFixed(2);
    if (this.key !== key) {
      this.key = key; const on = allWaves(E), off = allWaves(E, { noSO: true }); this.on = on; this.off = off;
      for (let l = 0; l < NL; l++) { const a = on.L[l] || { Tp: 0, Tm: 0 }, b = off.L[l] || { Tp: 0, Tm: 0 }; this.Tp[l] = a.Tp; this.Tm[l] = a.Tm; this.T0[l] = b.Tp; }
    }
    const ea = this.edges.geometry.attributes.position.array; let tk = 0;
    for (let l = 0; l < NL; l++) {
      const tp = lerp(this.T0[l], this.Tp[l], so), tm = lerp(this.T0[l], this.Tm[l], so), hp = tp * HB, hm = l > 0 ? tm * HB : 0;
      this.blue.setMatrixAt(l, _m.compose(_v.set(xp(l), 0, 0), _q.identity(), _s.set(BW, Math.max(hp, 0.001), BD)));
      this.purp.setMatrixAt(l, _m.compose(_v.set(xm(l), 0, 0), _q.identity(), _s.set(BW, Math.max(hm, 0.001), BD)));
      boxEdges(ea, l * 72, xm(l), hm, BW, BD);
      const t0 = this.T0[l] * HB;
      this.ticks.setMatrixAt(tk++, _m.compose(_v.set(xp(l), t0, BD / 2 + 0.02), _q.identity(), _s.set(BW + 0.16, 0.05, 0.05)));
      this.ticks.setMatrixAt(tk++, _m.compose(_v.set(xm(l), l > 0 ? t0 : -5, BD / 2 + 0.02), _q.identity(), _s.set(l > 0 ? BW + 0.16 : 0.001, 0.05, 0.05)));
    }
    this.blue.instanceMatrix.needsUpdate = this.purp.instanceMatrix.needsUpdate = this.ticks.instanceMatrix.needsUpdate = true; this.edges.geometry.attributes.position.needsUpdate = true;
    // the grazing partial wave, l ~ kR
    const lg = kOf(E) * KD.RV; this.graze.visible = lg < NL - 0.5;
    if (this.graze.visible) { this.graze.position.x = X0 + lg * SW + SW * 0.5; const r = lg > NL - 4, t = `grazing l ≈ kR = ${lg.toFixed(1)}`; this.lGraze.visible = !r; this.rGraze.visible = r; (r ? this.rGraze : this.lGraze).set(t); }
    const rOn = this.on.sR, rOff = this.off.sR, rr = lerp(rOff, rOn, so);
    this.cap.set(`reaction cross section ${rr.toFixed(3)} b ` + (so > 0.5 ? `(without spin–orbit ${rOff.toFixed(3)} b)` : '(spin–orbit off)'));
    // the little orbits: the ball goes round; its spin arrow points along (blue) or against (purple) the orbit's arrow
    const t = S.time * 1.6;
    this.orb.forEach((q, i) => {
      const a = t + i * 1.7, x = 0.75 * Math.cos(a), z = 0.75 * Math.sin(a); _v.set(x, 0, z).applyAxisAngle(XAX, q.ring.rotation.x - Math.PI / 2);
      q.b.position.copy(_v); const s = q.sg;
      _a.copy(_v); _a.y -= 0.32 * s; _b.copy(_v); _b.y += 0.62 * s; q.sp.set(_a, _b, 0.045);
    });
  },
  tip(hit) {
    if (!hit || hit.instanceId == null || !this.on) return ''; const l = hit.instanceId, p = hit.object.userData.j === 'p';
    if (!p && l === 0) return '';
    const j = p ? `${2 * l + 1}/2` : `${2 * l - 1}/2`, T = p ? this.Tp[l] : this.Tm[l];
    return `<b>l = ${l}, j = ${j}</b><br>T = ${T.toFixed(3)} with spin–orbit<br>${this.T0[l].toFixed(3)} without`;
  },
};
export default so;
