import { THREE, C, SMALL, REDUCED, clamp, smooth, glowSprite, ball, dynLabel } from '../engine.js?v=842dc8ba';
import { INK, SOFT, WARM, NEU, SEP, put, makeWells, nearestCell, seaTip, tag, Balls, Rings, kindCol, curveArrow, plural } from './common.js?v=842dc8ba';

// ================================================================ step 3: escape or collide again
// The tanks at stage n (the slider). The top neutron (orange glow) sits at its typical share of the energy, about
// 2E/(n+1) above the surface, as in 2D. Two curved arrows leave it: up and out of the tank (escape, orange) and down
// into the sea (collide again, blue); their thickness is the odds, and a stream of small balls flows along each, as
// many on each path as the odds give. Below the free line the escape arrow is gone: it cannot leave.
const E0 = 20 + SEP;   // MeV above the Fermi surface carried in (the 2D scene's fixed 20 MeV neutron)
const NT = SMALL ? 16 : 24;
const fork = {
  cam: SMALL ? [[5, 11.5, 35], [1.2, 9.3, 0]] : [[11, 15, 36], [3.4, 9.3, 0]],
  build(g) {
    const W = (this.W = makeWells(g));
    this.others = new Balls(g, 8, 0.5); this.rings = new Rings(g, 8, 0.44, 0.08);
    this.top = ball(C.neutron, 0.58, 0.45); this.top.userData.top = true; g.add(this.top);
    this.glow = glowSprite(C.warm, 4, 0.45); g.add(this.glow);
    this.aE = curveArrow(C.warm, 0.85); this.aC = curveArrow(C.neutron, 0.8); g.add(this.aE, this.aC);
    this.aE.children.forEach((m) => (m.userData.esc = true)); this.aC.children.forEach((m) => (m.userData.col = true));
    this.flow = new Balls(g, NT, 0.2, { lit: false }); this.flow.mat.depthTest = false; this.flow.m.renderOrder = 4;   // beads drawn over the arrows
    this.lTop = tag({ size: 0.75, anchor: 'right', color: SOFT, weight: 500 }); this.lE = tag({ size: 0.9, anchor: 'left', color: WARM, weight: 700 }); this.lC = tag({ size: 0.9, anchor: 'left', color: NEU, weight: 700 });
    this.lNo = tag({ size: 0.8, anchor: 'center', color: SOFT, weight: 500 }).set('below the free line: it cannot leave');
    this.lMain = put(dynLabel({ size: 1.1, anchor: 'center', color: INK, weight: 600, serif: true }), 0, -2.7, W.WD / 2);
    g.add(this.lTop, this.lE, this.lC, this.lNo, this.lMain);
    this.nKey = -1; this.cE = null; this.cC = null;
    this.pickables = [...W.pickables, this.top, ...this.aE.children, ...this.aC.children];
  },
  enter(S) { S.set('n', 3); },
  layout(n) {
    const W = this.W, Etop = (2 * E0) / (n + 1), emit = clamp(0.55 * Math.pow(3 / n, 1.6) * (Etop > SEP ? 1 : 0.15), 0.02, 0.6);
    const p = (n + 1) / 2, h = (n - 1) / 2, x = W.at('n', 0.5), y = clamp(W.Y(Etop), W.yF + 0.6, W.yTop - 0.8);
    this.st = { n, Etop, emit, p, h, x, y, can: Etop > SEP };
    // the other particles, at shared heights, and the holes, in both seas
    this.oth = []; for (let i = 1; i < p; i++) { const k = i % 2 ? 'p' : 'n'; this.oth.push({ k, x: W.at(k, 0.25 + 0.5 * ((i * 0.37) % 1)), y: W.yF + (W.yTop - W.yF) * (0.08 + 0.25 * Math.pow(0.8, i)), z: 0.7 - 1.2 * ((i * 0.53) % 1) }); }
    const taken = new Set(); this.hol = [];
    for (let i = 0; i < h; i++) { const k = i % 2 ? 'n' : 'p', fx = 0.25 + 0.5 * ((i * 0.61 + 0.2) % 1), c = nearestCell(W, k, W.yF - (W.yF - W.yFl) * (0.15 + 0.12 * i), clamp(Math.round((fx - 0.3) / 0.2), 0, 2), taken); taken.add(W.key(k, c.i, c.j)); this.hol.push({ k, ...c }); }
    W.holes.clear(); taken.forEach((q) => W.holes.add(q));
    // the two paths: up and out of the tank towards you, or down into the sea
    const V = (a, b, c) => new THREE.Vector3(a, b, c);
    this.cE = new THREE.QuadraticBezierCurve3(V(x + 0.45, y + 0.4, 0.6), V(x + 2.4, y + 4.2, 2.4), V(W.nx + W.WW / 2 + 2.4, W.yTop + 1.6, 2.2));
    // the collide path curls down the right side of the neutron tank into the sea: a fork with the escape path, and its
    // label sits just outside the tank, clear of the proton tank
    this.cC = new THREE.QuadraticBezierCurve3(V(x + 0.3, y - 0.5, 0.7), V(x + 3.4, y - 1.0, 2.4), V(W.at('n', 0.8), W.yF - (W.yF - W.yFl) * 0.38, 1.7));
    this.aE.visible = this.st.can; if (this.st.can) this.aE.set(this.cE, 0.05 + 0.42 * emit);
    this.aC.set(this.cC, 0.05 + 0.42 * (1 - emit));
    const eE = this.cE.getPointAt(1), eC = this.cC.getPointAt(1);
    put(this.lE, eE.x + 0.5, eE.y + 0.2, eE.z).set(`escapes  ${(emit * 100).toFixed(0)}%`); this.lE.visible = this.st.can;
    put(this.lC, W.nx + W.WW / 2 + 0.8, eC.y, W.WD / 2).set(`collides again  ${((1 - emit) * 100).toFixed(0)}%`);
    put(this.lNo, x - 0.6, W.yFree + 1.7, W.WD / 2); this.lNo.visible = !this.st.can;
    put(this.lTop, x - 0.9, y + 0.75, 0.6).set(`about ${Etop.toFixed(0)} MeV above surface`);
    this.lMain.set(`stage n = ${n}: ${plural(p, 'particle')} and ${plural(h, 'hole')} share ${E0} MeV`);
  },
  frame(S, dt) {
    const W = this.W, t = S.time, n = clamp(Math.round((S.n - 1) / 2) * 2 + 1, 3, 11);
    if (n !== this.nKey) { this.nKey = n; this.layout(n); }
    const st = this.st; W.tick(t);
    this.others.begin(); this.oth.forEach((o) => this.others.add(o.x, o.y + (REDUCED ? 0 : 0.08 * Math.sin(t * 2 + o.x)), o.z, kindCol(o.k))); this.others.end();
    this.rings.begin(); this.hol.forEach((q) => this.rings.add(W.sx(q.k, q.j), W.sy(q.i), W.ZS[0] + 0.05, kindCol(q.k))); this.rings.end();
    const bob = REDUCED ? 0 : 0.1 * Math.sin(t * 2.2);
    this.top.position.set(st.x, st.y + bob, 0.6); this.glow.position.copy(this.top.position); this.glow.material.opacity = 0.4 + 0.08 * Math.sin(t * 3);
    // the flow: NT small balls share the two paths in proportion to the odds
    const nE = st.can ? Math.round(NT * st.emit) : 0, nC = NT - nE; this.flow.begin();
    for (let q = 0; q < NT; q++) {
      const esc = q < nE, m = esc ? nE : nC, j = esc ? q : q - nE, u = (((REDUCED ? 0 : t * 0.42) + j / m) % 1 + 1) % 1;
      const c = esc ? this.cE : this.cC, P = c.getPointAt(u, _p), s = smooth(0, 0.08, u) * (1 - smooth(0.85, 1, u));
      this.flow.add(P.x, P.y, P.z, esc ? 0xffe0b0 : 0xcfe6ff, s, 1.0);
    }
    this.flow.end();
  },
  tip(hit) {
    if (!hit) return ''; const u = hit.object.userData, st = this.st;
    if (u.top) return `<b>The top neutron</b><br>About ${st.Etop.toFixed(0)} MeV above the Fermi surface: ${E0} MeV shared by ${st.n} excitons.`;
    if (u.esc) return `<b>Escape: ${(st.emit * 100).toFixed(0)}%</b><br>It is above the free line, so it can leave the nucleus now.`;
    if (u.col) return `<b>Collide again: ${((1 - st.emit) * 100).toFixed(0)}%</b><br>It hits another nucleon and makes one more particle-hole pair.`;
    return seaTip(this.W, hit);
  },
};
const _p = new THREE.Vector3();
export default fork;
