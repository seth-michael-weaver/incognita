import { THREE, C, HEX, clamp, smooth, SMALL, REDUCED, glowSprite, Pool, dashed, setLine } from '../engine.js?v=414fe9c9';
import { INK, SOFT, FAINT, GREEN, B_IN, B_OUT, X_GS, X_IN, X_W2, X_OUT, Vof, put, tag, _v, stat, Terrain, Drop, energyAxis } from './common.js?v=414fe9c9';

// ================================================================ step 2: the potential-energy surface
// The energy for every shape, as a landscape: the profile seen on the front face is the curve, from round (left) to
// split (right). It starts as the smooth liquid drop's single hill and the shells then carve it (an animation that
// replays on a click) into the double hump with its second well. A small drop rides along the road showing the shape at
// each point; beads along the curve are the points the engine reads it at.
export const LAND = { xL: -15, xR: 15, y0: 0, KY: 0.9, zB: -6, zF: 2, floorV: -8.5, vLo: -7, vHi: 7 };
const NBEAD = 24;

const path = {
  cam: [[3, 10, 39.5], [0.6, -1.2, -1]],
  build(g, S) {
    this.g = g; this.T = new Terrain(g, LAND); this.mixShow = -1; this.bbShow = -1; this.clk = 0;
    energyAxis(g, this.T, { x: LAND.xL - 1.4, z: LAND.zF, vFrom: -6, vTo: 8, step: 1, labStep: 2 });
    this.beads = new Pool(g, NBEAD, 0.17);
    const lab = (s, col = SOFT, anchor = 'center') => { const l = stat(s, { size: 0.9, color: col, bg: true, anchor }); g.add(l); return l; };
    // the hilltop names stand high enough that the rolling drop passes under them; a faint tick points down to each top
    this.lm = [[X_GS, 'ground state', -1.1], [X_IN, 'inner barrier', 3.4], [X_W2, 'second well', -1.1], [X_OUT, 'outer barrier', 3.4], [0.93, 'split (scission)', 0]].map(([x, s, dy], k) => {
      const o = { x, dy, l: lab(s, SOFT, k === 4 ? 'right' : 'center'), fix: k === 4 };
      if (dy > 2) { o.tick = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 1), new THREE.MeshBasicMaterial({ color: C.soft, transparent: true, opacity: 0.5, depthWrite: false })); g.add(o.tick); }
      return o;
    });
    this.lOne = lab('one smooth hill');
    this.lShell = put(stat('shell effects carving the second well', { size: 0.95, color: GREEN, bg: true, weight: 600 }), 0, 9.6, LAND.zF); g.add(this.lShell);
    g.add(put(stat('● = a point read from the calculation', { size: 0.85, anchor: 'left', color: HEX(C.cool) }), LAND.xL, -12.3, LAND.zF));
    g.add(put(stat('round → stretched → necked → split', { size: 1.15, serif: true, italic: true, color: INK }), 0, -10.2, LAND.zF));
    g.add(put(stat('stretch (deformation) →', { size: 0.85, anchor: 'right', color: FAINT }), LAND.xR, -11.6, LAND.zF));
    // the rolling marker: a small drop showing the shape at that point of the road
    this.mk = new Drop(g, { A: 70, Z: 28, seed: 9, scale: 0.23, k: 0.7 }); this.mkGlow = glowSprite(C.warm, 3.4, 0.35); g.add(this.mkGlow);
    this.mkLine = dashed([[0, 0, 0], [0, 1, 0]], C.faint, 0.25, 0.2, 0.7); g.add(this.mkLine);
    this.pickables = [this.T.top, this.T.front];
  },
  enter(S) { S.set('mode', 'path'); S.to('shellMix', 1); S.to('Bb', B_OUT); this.clk = 0; },
  frame(S, dt) {
    this.clk += dt;
    // the shells carve the second well: a slow morph a moment after arriving (static and finished with reduced motion)
    const mix = REDUCED ? 1 : smooth(1.4, 4.4, this.clk);
    const Bb = S.Bb ?? B_OUT, T = this.T;
    if (Math.abs(mix - this.mixShow) > 1e-4 || Math.abs(Bb - this.bbShow) > 1e-4) { this.mixShow = mix; this.bbShow = Bb; T.update((b) => Vof(b, mix, Bb)); }
    // beads: the points the engine reads the curve at
    this.beads.begin(); for (let i = 0; i < NBEAD; i++) { const b = (i + 0.5) / NBEAD; this.beads.add(T.X(b), T.yAt(b) + 0.05, LAND.zF + 0.12, C.cool, 1, 1.4); } this.beads.end();
    // landmarks fade in once the well is carved; the smooth hill's label fades out
    const a = smooth(0.6, 0.9, mix);
    this.lm.forEach(({ x, dy, l, fix, tick }) => {
      const v = Vof(x, mix, Bb); if (fix) l.position.set(T.X(0.88), T.Y(-4.2), LAND.zF + 0.3); else l.position.set(T.X(x), T.Y(v) + dy, LAND.zF + 0.3); l.material.opacity = a; l.visible = a > 0.01;
      if (tick) { const y0 = T.Y(v) + 0.35, y1 = T.Y(v) + dy - 0.5; tick.scale.y = y1 - y0; tick.position.set(T.X(x), (y0 + y1) / 2, LAND.zF + 0.25); tick.material.opacity = 0.45 * a; tick.visible = l.visible; }
    });
    this.lOne.position.set(T.X(0.55), T.Y(Vof(0.55, mix, Bb)) + 1.3, LAND.zF + 0.3); this.lOne.material.opacity = 1 - smooth(0.1, 0.4, mix); this.lOne.visible = mix < 0.4;
    const sh = mix > 0.02 && mix < 0.995 ? Math.sin(mix * Math.PI) : 0; this.lShell.material.opacity = clamp(sh * 1.6, 0, 1); this.lShell.visible = sh > 0.01;
    this.lShell.position.set(T.X(X_W2), T.Y(B_IN) + 5.4, LAND.zF + 0.3);
    // the marker rolls along the road itself, just behind the front edge: round at the left, split at the right
    const u = REDUCED ? 0.42 : (S.time * 0.07) % 1; this.mk.set(u, S.time, 0.6);
    const [hx, hy] = this.mk.ext(), db = hx / (LAND.xR - LAND.xL), mx = T.X(u), mz = LAND.zF - 1.6;
    const ground = Math.max(T.yAt(u - db), T.yAt(u - db / 2), T.yAt(u), T.yAt(u + db / 2), T.yAt(u + db)), my = ground + hy + 0.1;
    this.mk.g.position.set(mx, my, mz); this.mkGlow.position.set(mx, my, mz); this.mkGlow.material.opacity = 0.3 * (1 - smooth(0.9, 1, u));
    this.mkLine.visible = false;
  },
  pick(hit) { if (hit) this.clk = 0.6; },
  tip(hit) {
    if (!hit) return '';
    const b = this.T.B(this.g.worldToLocal(_v.copy(hit.point)).x), v = Vof(clamp(b, 0, 1), 1, B_OUT);
    return `<b>Deformation ${clamp(b, 0, 1).toFixed(2)}</b><br>energy ${v.toFixed(1)} MeV above the round ground state<br><i>click to watch the shells carve it again</i>`;
  },
};
export default path;
