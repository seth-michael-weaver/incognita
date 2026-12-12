import { THREE, C, HEX, clamp, smooth, SMALL, REDUCED, label, glowSprite, line, dashed } from '../engine.js?v=842dc8ba';
import { CELLS, Chart, DARK, INK, MAGIC, SOFT, U, _m, bindCol, bindU, face, floor, hoverMark, paled, put, tipOf, wx, wz } from './common.js?v=842dc8ba';

// ================================================================ step 2: binding energy across the chart
// The same blocks, now as tall as each nucleus is tightly bound (binding energy per nucleon) and coloured by it with the
// 2D chapter's scale (orange held least, blue, green held most tightly). The map grows into a mountain ridge; the stable
// nuclei (small dark studs) run along its crest, and the ground falls away on both sides. The peak is nickel-62, ringed
// in green. The magic numbers are thin dashed lines across the floor. At the right, one bar is the key for both the
// colour and the height, with its scale in MeV.
const cam = SMALL ? [[-3, 44, 36], [0.5, 0.5, 2.5]] : [[-3.5, 35, 36.5], [1, 0.5, 3.2]];
export const BH = (ba) => CELLS(0.35 + 20 * bindU(ba));     // block height for a binding per nucleon (MeV)

const s2 = {
  cam,
  build(g) {
    const ch = (this.chart = new Chart(g)); floor(g, { ticks: false }); this.t0 = -100;
    this.base = new Float32Array(ch.n); this.del = new Float32Array(ch.n);
    ch.D.forEach((d, i) => { this.base[i] = BH(d[2]); this.del[i] = ((d[0] + d[1]) / 300) * 1.1; ch.setC(i, paled(bindCol(d[2]), d)); });
    // stable nuclei: small dark studs on top of their blocks, along the crest
    this.stab = ch.D.map((d, i) => (d[4] === 99 ? i : -1)).filter((i) => i >= 0);
    this.studs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.3 * U, 0.3 * U, 0.06, 10), new THREE.MeshStandardMaterial({ color: DARK, roughness: 0.4 }), Math.max(1, this.stab.length));
    this.studs.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.studs.frustumCulled = false; g.add(this.studs);
    // the magic numbers: dashed lines on the floor (as long as in the 2D chart), numbers at the edges
    const mg = new THREE.Group(); g.add(mg);
    MAGIC.forEach((m) => {
      mg.add(dashed([[wx(m), 0.015, wz(-0.5)], [wx(m), 0.015, wz(Math.min(118, m * 0.9 + 10))]], C.soft, 0.3, 0.22, 0.55));
      if (m < 118) mg.add(dashed([[wx(-0.5), 0.015, wz(m)], [wx(Math.min(180, m * 1.6 + 10)), 0.015, wz(m)]], C.soft, 0.3, 0.22, 0.55));
      mg.add(put(label(String(m), { size: 1.0, anchor: 'center', color: SOFT }), wx(m), 0.5, wz(-4.2)));
      if (m < 118 && (!SMALL || m >= 20)) mg.add(put(label(String(m), { size: 1.0, anchor: 'right', color: SOFT }), wx(-2.5), 0.5, wz(m)));
    });
    g.add(put(label('dashed lines: the magic numbers', { size: 1.2, anchor: 'left', color: SOFT }), wx(30), 0.6, wz(128)));
    // nickel-62, the most tightly bound of all: a green ring floating over its block, and its name
    const ni = ch.find(28, 34); this.ni = ni;
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.06, 10, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(C.fission).multiplyScalar(1.25) }));
    this.ring.rotation.x = -Math.PI / 2; this.glow = glowSprite(C.fission, 2.6, 0.35); g.add(this.ring, this.glow);
    this.niLab = label('nickel-62: most tightly bound', { size: 1.25, anchor: 'left', weight: 700, color: HEX(C.fission) }); g.add(this.niLab);
    this.lead = line([[0, 0, 0], [0, 1, 0]], C.fission, 0.8); g.add(this.lead);
    // the key: one bar for colour and height, with the height scale in MeV, standing in the empty lower right
    const kg = new THREE.Group(); kg.position.set(wx(136), 1.6, wz(24)); g.add(kg);
    const kb = new THREE.Group(); face(kb, cam); kb.rotation.x = 0; kg.add(kb);   // upright, turned to the camera
    const seg = 24, top = BH(8.8);
    for (let k = 0; k < seg; k++) {
      const b0 = 7.0 + (1.8 * k) / seg, b1 = 7.0 + (1.8 * (k + 1)) / seg, h0 = BH(b0), h1 = BH(b1);
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.7, h1 - h0, 0.7), new THREE.MeshBasicMaterial({ color: new THREE.Color(bindCol((b0 + b1) / 2)).multiplyScalar(0.85) }));
      m.position.set(0, (h0 + h1) / 2, 0); kb.add(m);
    }
    kb.add(line([[-0.6, 0, 0], [-0.6, top, 0]], C.soft, 0.7));
    [7.0, 7.5, 8.0, 8.5].forEach((b) => { const y = BH(b); kb.add(line([[-0.85, y, 0], [-0.6, y, 0]], C.soft, 0.9)); kb.add(put(label(b === 8.5 ? '8.5 MeV' : b.toFixed(1), { size: 0.9, anchor: 'right', color: SOFT }), -1.0, y, 0)); });
    kb.add(put(label('held most tightly', { size: 1.0, anchor: 'left', color: HEX(C.fission), weight: 600 }), 0.7, top - 0.1, 0));
    kb.add(put(label('held least', { size: 1.0, anchor: 'left', color: HEX(C.warm), weight: 600 }), 0.7, 0.45, 0));
    kb.add(put(label('binding energy per nucleon', { size: 1.05, anchor: 'center', color: INK, weight: 600 }), 0.2, top + 1.0, 0));
    kb.add(put(label('▪ dark studs: the stable nuclei', { size: 0.95, anchor: 'center', color: SOFT }), 0.2, -1.2, 0));
    this.hov = hoverMark(g); this.hovI = -1;
    this.pickables = [ch.mesh];
  },
  enter(S) { this.t0 = S.time; },
  frame(S, dt) {
    const ch = this.chart; if (!ch.n) return;
    const gr = REDUCED ? 1 : clamp((S.time - this.t0) / 2.2, 0, 1);
    for (let i = 0; i < ch.n; i++) ch.setH(i, this.base[i] * (gr >= 1 ? 1 : smooth(0, 1, (gr * 1.8 - this.del[i]) / 0.7)));
    ch.flush();
    if (gr < 1 || !this.studsSet) { this.studsSet = gr >= 1; this.stab.forEach((i, k) => { _m.makeTranslation(ch.x[i], ch.h[i] + 0.03, ch.z[i]); this.studs.setMatrixAt(k, _m); }); this.studs.instanceMatrix.needsUpdate = true; }
    if (this.ni >= 0) {
      const x = ch.x[this.ni], z = ch.z[this.ni], y = ch.h[this.ni] + 0.35 + (REDUCED ? 0 : 0.08 * Math.sin(S.time * 2));
      this.ring.position.set(x, y, z); this.glow.position.set(x, y, z); this.glow.material.opacity = 0.3 + (REDUCED ? 0 : 0.08 * Math.sin(S.time * 3));
      // the name floats over the empty floor in front of and right of the peak, joined to the ring by a thin line
      const lx = wx(47), ly = 0.9, lz = wz(10); this.niLab.position.set(lx, ly, lz);
      const a = this.lead.geometry.attributes.position; a.setXYZ(0, x + 0.45, y, z + 0.2); a.setXYZ(1, lx - 0.15, ly, lz); a.needsUpdate = true; this.lead.geometry.computeBoundingSphere();
      this.ring.visible = this.glow.visible = this.niLab.visible = this.lead.visible = gr > 0.6;
    }
    if (this.hovI >= 0) this.hov.position.set(ch.x[this.hovI], ch.h[this.hovI] + 0.01, ch.z[this.hovI]);
  },
  tip(hit) {
    const ch = this.chart; this.hovI = hit && hit.object === ch.mesh && hit.instanceId != null ? hit.instanceId : -1; this.hov.visible = this.hovI >= 0;
    return this.hovI < 0 ? '' : tipOf(ch.D[this.hovI]);
  },
};
export default s2;
