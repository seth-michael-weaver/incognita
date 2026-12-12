import { label, dynLabel } from '../engine.js?v=842dc8ba';
import { THREE, C, HEX, clamp, smooth, SMALL, rhoRes, Tsum, pick, follow, INK, SOFT, FAINT, WARM, BLUE, put, K, Inst, balls, Glows, Doors, hotNucleus, heapPos, _v, _w } from './common.js?v=842dc8ba';

// ================================================================ step 2: evaporation spectra
// Three tiers, read top to bottom, as in the 2D picture. At the top the hot nucleus. Under it a row of 14 neutron doors,
// one per outgoing energy (slow left, fast right), leaning back so the falling neutrons pass through their lit gaps; each
// gap is T(eps). Under each door hangs the crowd of states the leftover nucleus can be in (grey beads: many under the
// slow doors, few under the fast ones). At the bottom the neutrons land in heaps, one per energy: door x crowd makes the
// heaps a hump, the evaporation spectrum, read against the energy axis under it. The slider (energy to spare) restarts it.
const NC = 14, CW = 1.9, X = (i) => (i - (NC - 1) / 2) * CW, XL = X(0) - CW / 2, XR = X(NC - 1) + CW / 2;
const NUC = new THREE.Vector3(0, 14.8, -2.5), SILL = 8.9, DH = 2.6, DW = Math.min(DH * 0.62, CW * 0.72), TILT = -0.6;
const CROWD_Y = 7.55, SQ = 0.3, BASE = -4.6, PITCH = 0.36, WIDE = 3, DEEP = 2, ROWS = 14, CAP = ROWS * WIDE * DEEP;

export default {
  cam: SMALL ? [[0, 4.5, 44], [0, 4.4, 0]] : [[3, 5.5, 35], [0, 3.9, 0]],
  build(g) {
    this.key = null; this.fall = []; this.acc = 0; this.cnt = []; this.w = [];
    this.nuc = hotNucleus(g, 30, 13, 5, 0.6, 0.5); this.nuc.root.position.copy(NUC); this.nuc.glow.material.opacity = 0.45;
    this.lSpare = put(dynLabel({ size: 0.95 * K, anchor: 'left', weight: 700, color: WARM }), NUC.x + this.nuc.R + 0.8, NUC.y, NUC.z); g.add(this.lSpare);
    this.doors = new Doors(g, NC, { thick: 0.1 });
    this.crowd = new Inst(g, new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }), NC * 36);
    this.pile = balls(g, NC * CAP, 0.165); this.fb = balls(g, 48, 0.17); this.glows = new Glows(g, 48);
    // tier captions, left-aligned over each tier
    g.add(put(label(SMALL ? 'doors: gap = T(ε)' : 'doors: one per neutron energy ε, gap = T(ε)', { size: 0.8 * K, anchor: 'left', weight: 600, color: BLUE }), XL, SILL + DH + 0.5, -1.3));
    g.add(put(label(SMALL ? '× states left behind' : '× states the leftover nucleus can be in: many after a slow neutron', { size: 0.78 * K, anchor: 'left', color: SOFT }), XL, CROWD_Y + 0.55, 0));
    g.add(put(label(SMALL ? '= the pile' : '= where the neutrons land: the evaporation spectrum', { size: 0.82 * K, anchor: 'right', weight: 600, color: INK }), XR, BASE + ROWS * PITCH + 0.9, 0));
    // the energy axis
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(XL, BASE - 0.05, 0.6), new THREE.Vector3(XR, BASE - 0.05, 0.6)]), new THREE.LineBasicMaterial({ color: C.soft })));
    this.tickL = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(12 * 6), 3)), new THREE.LineBasicMaterial({ color: C.soft })); g.add(this.tickL);
    this.tLab = [...Array(12)].map(() => { const l = dynLabel({ size: 0.66 * K, anchor: 'center', color: FAINT }); g.add(l); return l; });
    g.add(put(label('slow', { size: 0.72 * K, anchor: 'left', color: FAINT }), XL, BASE - 1.55, 0.6));
    g.add(put(label('fast', { size: 0.72 * K, anchor: 'right', color: FAINT }), XR, BASE - 1.55, 0.6));
    g.add(put(label('neutron energy ε (MeV)', { size: 0.76 * K, anchor: 'center', color: SOFT }), 0, BASE - 1.55, 0.6));
    this.lFast = put(dynLabel({ size: 0.68 * K, anchor: 'right', color: FAINT }), XR, BASE - 2.45, 0.6); g.add(this.lFast);
    this.lPeak = dynLabel({ size: 0.85 * K, anchor: 'left', weight: 700, color: BLUE }); g.add(this.lPeak);
    // hover targets: one per energy column
    this.cols = []; for (let i = 0; i < NC; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(CW, 15, 1.5), new THREE.MeshBasicMaterial({ visible: false })); m.position.set(X(i), 3, 0); m.userData.col = i; g.add(m); this.cols.push(m); }
    this.pickables = this.cols;
  },
  setup(spare) {
    const range = Math.min(spare, 5); this.range = range; this.eps = (i) => (i + 0.5) / NC * range;
    this.w = []; for (let i = 0; i < NC; i++) this.w.push(Tsum(this.eps(i)) * rhoRes(spare - this.eps(i)));
    const wm = Math.max(...this.w); this.cnt = this.w.map((v) => Math.round(0.55 * ROWS * WIDE * DEEP * 0.5 * v / wm)); this.fall.length = 0;
    this.rho0 = rhoRes(spare - this.eps(0)); this.iPk = 0; this.w.forEach((v, i) => { if (v > this.w[this.iPk]) this.iPk = i; });
    // doors and crowds depend only on the energy to spare
    this.doors.begin(); for (let i = 0; i < NC; i++) this.doors.set(i, { x: X(i), y: SILL, z: 0, h: DH, w: DW, open: Tsum(this.eps(i)), color: C.neutron, rx: TILT }); this.doors.end();
    this.crowd.begin();
    for (let i = 0; i < NC; i++) { const n = Math.max(1, Math.round(36 * rhoRes(spare - this.eps(i)) / this.rho0)); for (let k = 0; k < n; k++) { const row = Math.floor(k / 3), col = k % 3; this.crowd.add(X(i) + (col - 1) * SQ * 1.5, CROWD_Y - row * SQ, 0, C.soft, 1, 0.75); } }
    this.crowd.end();
    // axis ticks every 1 MeV (every 0.5 below 2 MeV)
    const st = range <= 2 ? 0.5 : 1, pos = this.tickL.geometry.attributes.position; let n = 0;
    for (let e = 0; e <= range + 1e-6 && n < 12; e += st, n++) { const x = XL + (e / range) * (XR - XL); pos.setXYZ(2 * n, x, BASE - 0.05, 0.6); pos.setXYZ(2 * n + 1, x, BASE - 0.35, 0.6); this.tLab[n].set(st < 1 ? e.toFixed(1) : e.toFixed(0)).position.set(x, BASE - 0.75, 0.6); this.tLab[n].visible = true; }
    for (let k = n; k < 12; k++) { this.tLab[k].visible = false; pos.setXYZ(2 * k, 0, 0, 0); pos.setXYZ(2 * k + 1, 0, 0, 0); }
    pos.needsUpdate = true; this.tickL.geometry.computeBoundingSphere();
    this.lSpare.set(`${spare.toFixed(1)} MeV to spare`);
    this.lFast.set(spare > 5 ? `axis ends at 5 MeV: beyond, up to ${spare.toFixed(1)}, almost none` : `fastest: ${spare.toFixed(1)} MeV, the neutron takes it all`);
  },
  heapTop(i, out) {
    const maxC = Math.max(...this.cnt), n = maxC > CAP ? Math.round(this.cnt[i] * CAP / maxC) : this.cnt[i];
    return out.set(X(i), BASE + Math.ceil(n / (WIDE * DEEP)) * PITCH * 0.97 + 0.2, 0);
  },
  frame(S, dt) {
    const spare = clamp(S.target.spare ?? 5, 1, 12), t = S.time, still = dt === 0;
    if (this.key !== spare) { this.key = spare; this.setup(spare); }
    this.nuc.update(t, 2, still);
    // neutrons fall from the nucleus, through a door's gap, past the crowd, onto the heap
    if (!still) {
      this.acc += dt * 14;
      while (this.acc > 1) { this.acc -= 1; if (this.fall.length < 40) this.fall.push({ i: pick(this.w, Math.random()), t: 0, j: Math.random() - 0.5, z: Math.random() - 0.5 }); }
    }
    this.fb.begin(); this.glows.begin(); const P = this.P || (this.P = [0, 1, 2, 3].map(() => new THREE.Vector3()));
    for (let k = this.fall.length - 1; k >= 0; k--) {
      const f = this.fall[k]; f.t += dt; const d = this.doors, i = f.i;
      P[0].copy(NUC); _w.copy(d.mid[i]).addScaledVector(d.ax[i], f.j * Math.max(0, d.gapW[i] - 0.2));
      P[1].copy(_w).addScaledVector(d.nrm[i], 1.1); P[2].copy(_w).addScaledVector(d.nrm[i], -0.5); this.heapTop(i, P[3]); P[3].x += f.j * 0.8; P[3].z += f.z * 0.5;
      const [seg] = follow(P, [0.55, 0.18, 0.6], f.t, _v);
      if (seg >= 3) { this.cnt[i]++; this.fall.splice(k, 1); continue; }
      this.fb.add(_v.x, _v.y, _v.z, C.neutron, 1, 1.2); this.glows.add(_v.x, _v.y, _v.z, C.neutron, 0.8, 0.4);
    }
    this.fb.end(); this.glows.end();
    // the heaps
    const maxC = Math.max(...this.cnt); this.pile.begin();
    for (let i = 0; i < NC; i++) {
      const n = maxC > CAP ? Math.round(this.cnt[i] * CAP / maxC) : this.cnt[i];
      for (let k = 0; k < n; k++) { heapPos(k, WIDE, DEEP, PITCH, _v); this.pile.add(X(i) + _v.x * 1.18, BASE + _v.y, _v.z, C.neutron, 1, i === this.hover ? 1.5 : 1); }
    }
    this.pile.end();
    this.heapTop(this.iPk, _v); this.lPeak.set(`most ≈ ${this.eps(this.iPk).toFixed(1)} MeV`).position.set(X(this.iPk) + CW * 0.75, _v.y + 0.55, 0.5);
  },
  tip(hit) {
    this.hover = hit && hit.object.userData.col != null ? hit.object.userData.col : -1; if (this.hover < 0) return '';
    const i = this.hover, e = this.eps(i), n = Math.max(1, Math.round(36 * rhoRes(this.key - e) / this.rho0));
    return `<b>neutrons near ${e.toFixed(2)} MeV</b><br>door T = ${Tsum(e).toFixed(2)} × ${n} bead${n > 1 ? 's' : ''} of states left behind (relative)`;
  },
};
