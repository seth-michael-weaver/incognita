import { THREE, C, HEX, clamp, lerp, smooth, rng, SMALL, REDUCED, glowSprite, Pool } from '../engine.js?v=414fe9c9';
import { INK, SOFT, FAINT, GREEN, WARM_TXT, B_IN, B_OUT, X_IN, X_OUT, X_W2, Vof, thill, fmtT, put, tag, stat, Terrain, Ribbon, energyAxis } from './common.js?v=414fe9c9';
import { LAND } from './s2.js?v=414fe9c9';

// ================================================================ step 5: double-humped barriers
// Both hills, with a round gate standing on each at the nuclei's energy (5.8 MeV): its green disc fills the share of the
// circle that is open (area = T). A river of nuclei (orange) flows in from the left at that energy across the width of
// the landscape. At each gate a nucleus passes with chance T, else turns round; the ones past the first gate are trapped
// in the well, bouncing between the gates until they leave one way or the other. Inside a hill they show faintly
// (tunnelling). Through the second gate they turn green and slide down to the split. The outer hill follows the slider.
const E5 = 5.8, NMAX = SMALL ? 110 : 150, SPAWN = SMALL ? 0.075 : 0.055, RG = 1.15;

const series = {
  cam: [[3, 10, 39], [0.6, -1.0, -1]],
  build(g, S) {
    this.g = g; const T = (this.T = new Terrain(g, LAND)); this.bbShow = -1;
    energyAxis(g, T, { x: LAND.xL - 1.4, z: LAND.zF, vFrom: -6, vTo: 8, step: 1, labStep: 2 });
    const ey = T.Y(E5);
    // the energy the nuclei carry: a faint sheet across the whole width, dashed along the front
    this.sheet = new THREE.Mesh(new THREE.PlaneGeometry(T.X(X_OUT) - T.X(0), LAND.zF - LAND.zB), new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false }));
    this.sheet.rotation.x = -Math.PI / 2; this.sheet.position.set((T.X(X_OUT) + T.X(0)) / 2, ey, (LAND.zF + LAND.zB) / 2); g.add(this.sheet);
    const ep = []; for (let i = 0; i < 60; i++) ep.push(lerp(T.X(0), T.X(X_OUT), i / 59), ey, LAND.zF + 0.08);
    const el = new Ribbon(60, 0.1, C.warm, { dash: 0.55, gap: 0.35, opacity: 0.7, order: 4 }); el.set(ep); g.add(el.mesh);
    // the gates: a ring and a green disc whose area is the chance to pass
    this.gates = [X_IN, X_OUT].map((x, k) => {
      const grp = new THREE.Group(); g.add(grp);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(RG, 0.09, 10, 64), new THREE.MeshStandardMaterial({ color: 0xdfe6f2, emissive: C.cool, emissiveIntensity: 0.25, roughness: 0.4 }));
      const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ color: C.fission, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
      const back = new THREE.Mesh(new THREE.CircleGeometry(RG, 48), new THREE.MeshBasicMaterial({ color: 0x0a1020, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }));
      back.position.z = -0.02; ring.userData.gate = disc.userData.gate = back.userData.gate = k; grp.add(back, disc, ring);
      const glow = glowSprite(C.fission, 3.2, 0); grp.add(glow);
      const lab = tag({ size: 0.9, color: INK, bg: true }); g.add(lab);
      return { x, grp, ring, disc, glow, lab, name: k ? 'outer gate T' : 'inner gate T' };
    });
    this.pickables = this.gates.flatMap((q) => [q.ring, q.disc]);
    g.add(put(stat('nuclei arriving →', { size: 0.9, color: WARM_TXT, bg: true, anchor: 'left' }), T.X(0.01), ey - 0.95, LAND.zF + 0.3));   // under the dashed line, clear of the river
    g.add(put(stat('trapped in the well', { size: 0.9, color: WARM_TXT, bg: true }), T.X(X_W2), T.Y(2.6) - 1.0, LAND.zF + 0.3));
    g.add(put(stat('fission', { size: 1.0, color: GREEN, bg: true, weight: 600 }), T.X(0.9), T.Y(-3) - 1.2, LAND.zF + 0.3));
    this.lCap = put(tag({ size: 1.1, weight: 600, serif: true, color: INK }), 0, -10.0, LAND.zF); this.lTally = put(tag({ size: 0.85, color: SOFT }), 0, -11.3, LAND.zF); g.add(this.lCap, this.lTally);
    // the river of nuclei: drawn normally above ground, faintly through the hills while tunnelling
    this.out = new Pool(g, NMAX, 0.26); this.inn = new Pool(g, NMAX, 0.26); this.inn.m.material.transparent = true; this.inn.m.material.opacity = 0.55; this.inn.m.material.depthTest = false; this.inn.m.renderOrder = 6;
    this.dots = []; this.acc = 0; this.r = rng(5); this.tally = { through: 0, back: 0 }; this.tBb = null;
  },
  enter(S) {
    S.set('mode', 'series'); S.to('shellMix', 1); this.tally.through = 0; this.tally.back = 0; this.tBb = S.target.Bb;
    // reduced motion: no flow, so show the river as it stands after a few seconds
    if (REDUCED) { this.dots.length = 0; for (let k = 0; k < 160; k++) this.sim(S, 0.05); }
  },
  sim(S, dt) {
    const Bb = S.Bb ?? B_OUT, Ta = thill(E5, B_IN), Tb = thill(E5, Bb), r = this.r;
    this.acc += dt; while (this.acc > SPAWN) { this.acc -= SPAWN; if (this.dots.length < NMAX) this.dots.push({ x: 0, v: 0.3, z: 0, w: LAND.zB + 0.7 + r() * (LAND.zF - LAND.zB - 1.2) }); }
    for (const d of this.dots) {
      d.x += d.v * dt;
      if (d.z === 0 && d.v > 0 && d.x >= X_IN) { if (r() < Ta) d.z = 1; else d.v = -d.v; }
      else if (d.z === 1 && d.v > 0 && d.x >= X_OUT) { if (r() < Tb) { d.z = 2; this.tally.through++; } else d.v = -d.v; }
      else if (d.z === 1 && d.v < 0 && d.x <= X_IN) { if (r() < Ta) { d.z = 0; this.tally.back++; } else d.v = -d.v; }
      if (d.z === 2) d.v = Math.min(0.7, d.v + dt * 0.5);
    }
    for (let i = this.dots.length - 1; i >= 0; i--) if (this.dots[i].x < -0.02 || this.dots[i].x > 1.04) this.dots.splice(i, 1);
  },
  frame(S, dt) {
    const T = this.T, Bb = S.Bb ?? B_OUT, ey = T.Y(E5);
    if (Math.abs(Bb - this.bbShow) > 1e-4) { this.bbShow = Bb; T.update((b) => Vof(b, 1, Bb)); }
    if (this.tBb === null || Math.abs(S.target.Bb - this.tBb) > 1e-6) { this.tBb = S.target.Bb; this.tally.through = 0; this.tally.back = 0; }   // a new hill: count afresh
    if (dt > 0) this.sim(S, dt);
    const Ta = thill(E5, B_IN), Tb = thill(E5, Bb), Tt = (Ta * Tb) / (Ta + Tb);
    // gates sit on the hilltop or at the nuclei's energy, whichever is higher
    this.gates.forEach((q, k) => {
      const Tg = k ? Tb : Ta, y = Math.max(ey, T.Y(Vof(q.x, 1, Bb))) + RG + 0.35; q.grp.position.set(T.X(q.x), y, LAND.zF + 0.4);
      q.disc.scale.setScalar(Math.max(0.001, RG * 0.92 * Math.sqrt(Tg))); q.glow.material.opacity = 0.35 * Tg; q.T = Tg;
      q.lab.set(`${q.name} ≈ ${fmtT(Tg)}`).position.set(T.X(q.x), y + RG + 0.85, LAND.zF + 0.4);
    });
    this.lCap.set(`both hills: T ≈ ${fmtT(Tt)}, ${(100 * Tt).toFixed(Tt < 0.01 ? 2 : 0)} % of what arrives gets through`);
    this.lTally.set(`so far: ${this.tally.through} through, ${this.tally.back} turned back`);
    // the river
    this.out.begin(); this.inn.begin();
    for (const d of this.dots) {
      const v = Vof(clamp(d.x, 0, 1), 1, Bb), inside = v > E5;
      const y = d.z === 2 && v < E5 ? T.Y(v) + 0.25 : ey + 0.22, col = d.z === 2 ? C.fission : C.warm;
      (inside ? this.inn : this.out).add(T.X(d.x), y, d.w, col, 1, d.z === 2 ? 1.6 : 1.3);
    }
    this.out.end(); this.inn.end();
  },
  tip(hit) {
    if (!hit || hit.object.userData.gate == null) return ''; const q = this.gates[hit.object.userData.gate];
    return `<b>${hit.object.userData.gate ? 'Outer' : 'Inner'} gate</b><br>chance to pass at ${E5} MeV: T ≈ ${fmtT(q.T ?? 0)}<br>the filled part of the circle is how open it is`;
  },
};
export default series;
