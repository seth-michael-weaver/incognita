import { label, dynLabel, arrow } from '../engine.js?v=1c56e83d';
import { THREE, C, HEX, clamp, smooth, SMALL, NJ, spinLit, pick, follow, INK, SOFT, FAINT, WARM, BLUE, put, K, Inst, balls, Glows, Doors, hotNucleus, _v, _w } from './common.js?v=1c56e83d';

// ================================================================ step 5: angular-momentum and parity conservation
// The compound nucleus (top left) spins about its orange axis, faster for larger J. Below, one drawer per spin J' of the
// leftover nucleus (0..12, left to right), each a glass box: its faint beads are the states it holds (most at low spin).
// Over each drawer is the neutron door that reaches it: the smallest l that can bridge the spin difference, written under
// the door; larger l, narrower door. Neutrons leave the nucleus, pass a door and land in its drawer: a solid bead keeps the
// parity (even l), a hollow ring flips it (odd l). Dragging J moves the open doors toward the high-spin drawers.
const CW = 1.9, X = (i) => (i - (NJ - 1) / 2) * CW, XL = X(0) - CW / 2, XR = X(NJ - 1) + CW / 2;
const NUC = new THREE.Vector3(-8.6, 13.6, -2), SILL = 8.0, DH = 2.3, DW = Math.min(DH * 0.62, CW * 0.72), TILT = -0.6;
const BASE = -4.4, PITCH = 0.4, ROWS = 16, WIDE = 3, CAP = ROWS * WIDE, BOXW = 1.5, BOXH = ROWS * PITCH + 0.3;
const UPQ = new THREE.Quaternion();

export default {
  cam: SMALL ? [[0, 5, 44], [0, 5, 0]] : [[3, 6.5, 33.5], [0, 5.0, 0]],
  build(g) {
    this.key = null; this.fall = []; this.acc = 0; this.cnt = []; this.lit = []; this.hover = -1; this.jShown = -1;
    this.nuc = hotNucleus(g, 36, 16, 8, 0.65, 0.5); this.nuc.root.position.copy(NUC); this.nuc.glow.material.opacity = 0.4;
    this.axis = arrow(C.warm, 0.09); g.add(this.axis);
    this.lJ = put(dynLabel({ size: 1.0 * K, anchor: 'left', weight: 700, color: INK }), NUC.x + this.nuc.R + 1.0, NUC.y, NUC.z); g.add(this.lJ);
    this.head = put(dynLabel({ size: 1.0 * K, anchor: 'right', weight: 600, color: INK, serif: true }), XR, 15.6, -1); g.add(this.head);
    g.add(put(label('● parity kept (even l)    ○ flipped (odd l)', { size: 0.78 * K, anchor: 'right', color: SOFT }), XR, 14.5, -1));
    this.doors = new Doors(g, NJ, { thick: 0.1 });
    this.lL = [...Array(NJ)].map((_, i) => { const l = put(dynLabel({ size: 0.66 * K, anchor: 'center', weight: 600, color: BLUE }), X(i), SILL - 0.55, 0.4); g.add(l); return l; });
    // drawers: glass boxes with outlines, their spin numbers under them
    const ol = [], bw = BOXW / 2, d = 0.5;
    for (let i = 0; i < NJ; i++) {
      const x = X(i), y0 = BASE, y1 = BASE + BOXH, c = [[-bw, y0, -d], [bw, y0, -d], [bw, y0, d], [-bw, y0, d], [-bw, y1, -d], [bw, y1, -d], [bw, y1, d], [-bw, y1, d]];
      [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]].forEach(([a, b]) => ol.push(new THREE.Vector3(x + c[a][0], c[a][1], c[a][2]), new THREE.Vector3(x + c[b][0], c[b][1], c[b][2])));
      g.add(put(label(String(i), { size: 0.72 * K, anchor: 'center', color: SOFT }), x, BASE - 0.6, d));
    }
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(ol), new THREE.LineBasicMaterial({ color: 0x4a5d84, transparent: true, opacity: 0.8 })));
    this.boxes = new Inst(g, new THREE.BoxGeometry(BOXW, BOXH, 2 * d), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.07, depthWrite: false }), NJ);
    this.boxes.begin(); for (let i = 0; i < NJ; i++) { const k = this.boxes.add(X(i), BASE + BOXH / 2, 0, C.cool, 1, 1); this.boxes.m.setColorAt(k, new THREE.Color(C.cool)); } this.boxes.end();
    g.add(put(label(SMALL ? 'leftover states by spin J′ →' : 'drawers: states of the leftover nucleus by spin J′ (faint: states it holds) →', { size: 0.76 * K, anchor: 'right', color: FAINT }), XR, BASE - 1.6, d));
    this.slots = new Inst(g, new THREE.SphereGeometry(0.075, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 }), NJ * CAP);
    this.solid = balls(g, NJ * CAP, 0.16); this.hollow = new Inst(g, new THREE.TorusGeometry(0.13, 0.04, 8, 20), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }), NJ * CAP);
    this.fb = balls(g, 40, 0.2); this.fh = new Inst(g, new THREE.TorusGeometry(0.13, 0.04, 8, 20), new THREE.MeshBasicMaterial({ color: 0xffffff }), 40); this.glows = new Glows(g, 40);
    this.pickM = []; for (let i = 0; i < NJ; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(CW, BOXH + DH + 4, 1.4), new THREE.MeshBasicMaterial({ visible: false })); m.position.set(X(i), BASE + (BOXH + DH + 4) / 2, 0); m.userData.dr = i; g.add(m); this.pickM.push(m); }
    this.pickables = this.pickM;
  },
  mount() { this.jShown = -1; },
  setup(J) {
    this.lit = spinLit(J); const rows = ROWS, lit = this.lit, wm = Math.max(...lit.map((v) => v.w));
    this.cnt = lit.map((v) => Math.round(0.5 * rows * 3 * v.w / wm)); this.fall.length = 0;
    this.doors.begin(); lit.forEach((v, i) => this.doors.set(i, { x: X(i), y: SILL, z: 0, h: DH, w: DW, open: v.T < 0.02 ? 0 : v.T, color: C.neutron, rx: TILT })); this.doors.end();
    lit.forEach((v, i) => { this.lL[i].set(v.T >= 0.02 ? `l=${v.need}` : ''); });
    this.peak = Math.max(...lit.map((v) => v.nRooms));
    this.slots.begin(); lit.forEach((v, i) => { const n = Math.round(v.nRooms / this.peak * CAP); for (let k = 0; k < n; k++) this.slots.add(X(i) + ((k % 3) - 1) * PITCH, BASE + 0.35 + Math.floor(k / 3) * PITCH, -0.25, C.soft, 1, 0.55); }); this.slots.end();
    const reach = lit.reduce((s, v) => s + (v.T > 0.3 ? v.nRooms : 0), 0) / lit.reduce((s, v) => s + v.nRooms, 0);
    this.head.set(SMALL ? `open doors reach ${(reach * 100).toFixed(0)} %` : `open doors reach about ${(reach * 100).toFixed(0)} % of the states`);
    this.lJ.set(`J = ${2 * J + 1}/2, parity +`);
  },
  shown(i) { const maxC = Math.max(...this.cnt), sc = Math.max(maxC, CAP); return sc > CAP ? Math.round(this.cnt[i] * CAP / sc) : this.cnt[i]; },
  frame(S, dt) {
    const J = Math.round(clamp(S.target.J ?? 2, 0, 10)), t = S.time, still = dt === 0;
    if (J !== this.jShown) { this.jShown = J; const o = document.getElementById('dc-jout'); if (o) o.textContent = `${2 * J + 1}/2`; }
    if (this.key !== J) { this.key = J; this.setup(J); }
    const lit = this.lit;
    // the spinning nucleus and its axis (longer for larger J)
    this.nuc.update(t, 1.6, still); this.nuc.root.rotation.y = t * (0.4 + J * 0.35);
    const L = this.nuc.R + 0.8 + 0.22 * J; this.axis.set(_v.copy(NUC).setY(NUC.y - this.nuc.R - 0.3), _w.copy(NUC).setY(NUC.y + L), 0.08);   // the lower end stops short of the door row
    // neutrons out through the doors, landing as beads in the drawers
    if (!still) {
      this.acc += dt * 12;
      while (this.acc > 1) { this.acc -= 1; if (this.fall.length < 30) this.fall.push({ i: pick(lit.map((v) => v.w), Math.random()), t: 0, j: Math.random() - 0.5 }); }
    }
    const P = this.P || (this.P = [0, 1, 2, 3].map(() => new THREE.Vector3()));
    this.fb.begin(); this.fh.begin(); this.glows.begin();
    for (let k = this.fall.length - 1; k >= 0; k--) {
      const f = this.fall[k]; f.t += dt; const d = this.doors, i = f.i, n = this.shown(i);
      _w.copy(d.mid[i]).addScaledVector(d.ax[i], f.j * Math.max(0, d.gapW[i] - 0.2));
      P[0].copy(NUC); P[1].copy(_w).addScaledVector(d.nrm[i], 1.0); P[2].copy(_w).addScaledVector(d.nrm[i], -0.4); P[3].set(X(i) + f.j * 0.6, BASE + 0.35 + Math.ceil(n / 3) * PITCH, 0.1);
      const [seg] = follow(P, [0.6, 0.18, 0.5], f.t, _v);
      if (seg >= 3) { this.cnt[i]++; this.fall.splice(k, 1); continue; }
      if (seg < 2) { this.fb.add(_v.x, _v.y, _v.z, C.neutron, 1, 1.2); this.glows.add(_v.x, _v.y, _v.z, C.neutron, 0.8, 0.4); }
      else if (lit[i].need % 2) this.fh.add(_v.x, _v.y, _v.z, C.ink, 1.2, 1.2); else this.fb.add(_v.x, _v.y, _v.z, C.ink, 0.85, 1.1);
    }
    this.fb.end(); this.fh.end(); this.glows.end();
    // the landed beads
    this.solid.begin(); this.hollow.begin();
    lit.forEach((v, i) => {
      const n = this.shown(i), hollow = v.need % 2 === 1, hb = i === this.hover ? 1.4 : 1;
      for (let k = 0; k < n; k++) { const x = X(i) + ((k % 3) - 1) * PITCH, y = BASE + 0.35 + Math.floor(k / 3) * PITCH; if (hollow) this.hollow.add(x, y, 0.15, C.ink, 1, 0.9 * hb, UPQ); else this.solid.add(x, y, 0.15, C.ink, 1, 0.85 * hb); }
    });
    this.solid.end(); this.hollow.end();
    if (Math.max(...this.cnt) > CAP * 1.6) this.cnt = this.cnt.map((v) => Math.round(v * 0.7));
  },
  tip(hit) {
    this.hover = hit && hit.object.userData.dr != null ? hit.object.userData.dr : -1; if (this.hover < 0 || !this.lit.length) return '';
    const v = this.lit[this.hover], tot = this.lit.reduce((s, q) => s + q.nRooms, 0);
    return `<b>spin J′ = ${this.hover}</b> (${(100 * v.nRooms / tot).toFixed(0)} % of the states)<br>reached with l = ${v.need}: door T = ${v.T.toFixed(2)}; parity ${v.need % 2 ? 'flips' : 'kept'}`;
  },
};
