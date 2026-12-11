import { THREE, C, SMALL, REDUCED, lerp, smooth, glowSprite, dynLabel, Sparks } from '../engine.js?v=25825f42';
import { INK, SOFT, WARM, PRO, NEU, put, makeWells, nearestCell, seaTip, tag, Balls, Rings, kindCol, kindName, plural } from './common.js?v=25825f42';

// ================================================================ step 2: particle-hole excitations
// The same two tanks. Each press of Collide plays one bump in three beats, as in 2D: the fast (top) nucleon dives at the
// sea; a nucleon there jumps up in an arc to an empty rung (towards you), leaving an empty column with an open ring: the
// hole; everyone already lifted sinks a little (the energy is now shared by more). Counts sit above each tank; the
// running total of particles, holes and excitons n sits under them.
const _p0 = { x: 0, y: 0, z: 0 }, _p1 = { x: 0, y: 0, z: 0 }, _h = { x: 0, y: 0, z: 0 };
const pairs = {
  cam: SMALL ? [[5, 11.5, 34], [0.2, 9.2, 0]] : [[11, 15.5, 36], [2.6, 9.3, 0]],
  build(g) {
    const W = (this.W = makeWells(g));
    this.balls = new Balls(g, 8, 0.5); this.rings = new Rings(g, 8, 0.44, 0.08);
    this.glows = [0, 1].map(() => { const s = glowSprite(C.warm, 3.4, 0); g.add(s); return s; });
    this.sparks = new Sparks(g, 60, 0.09);
    this.lLift = tag({ size: 0.78, anchor: 'left' }); this.lHole = tag({ size: 0.78, anchor: 'left' }); this.lBump = tag({ size: 1.0, anchor: 'center', color: WARM, weight: 700 }).set('bump!');
    this.lCap = put(tag({ size: 0.95, anchor: 'center', color: INK, weight: 500, serif: true }), 0, W.yTop + 2.6, W.WD / 2);
    this.lP = put(tag({ size: 0.78, anchor: 'center', color: PRO }), W.px, W.yTop + 1.05, W.WD / 2);
    this.lN = put(tag({ size: 0.78, anchor: 'center', color: NEU }), W.nx, W.yTop + 1.05, W.WD / 2);
    this.lMain = put(dynLabel({ size: 1.15, anchor: 'center', color: INK, weight: 600, serif: true }), 0, -2.7, W.WD / 2);
    this.lEnd = put(dynLabel({ size: 0.85, anchor: 'center', color: SOFT }), 0, -3.95, W.WD / 2);
    g.add(this.lLift, this.lHole, this.lBump, this.lCap, this.lP, this.lN, this.lMain, this.lEnd);
    this.kinds = []; this.v = -1; this.burstAt = null;
    this.pickables = [...W.pickables, this.balls.m, this.rings.m];
  },
  enter(S) { if (S.chain.length === 1) S.handlers.collide(); },
  pos(it, i, y, o) { const W = this.W; o.x = W.at(it.kind, 0.22 + 0.56 * ((i * 0.37) % 1)); o.y = W.yF + (W.yFree - W.yF) * y * 2.2; o.z = 0.75 - 1.3 * ((i * 0.53) % 1); return o; },
  holePos(it, o) { const W = this.W; o.x = W.sx(it.kind, it.cell.j); o.y = W.sy(it.cell.i); o.z = W.ZS[0] + 0.05; return o; },
  frame(S, dt) {
    const W = this.W, ch = S.chain, t = S.time;
    const a = REDUCED ? 99 : t - (S.collideT ?? -10), anim = a < 1.6 && ch.length > 1, f1 = smooth(0, 0.55, a), f2 = smooth(0.55, 1.4, a);
    // each hole gets its cell once, the free sea cell nearest its depth
    if (this.v !== S.chainV) {
      this.v = S.chainV; const taken = new Set();
      ch.forEach((it) => { if (it.hole && it.cell) taken.add(W.key(it.kind, it.cell.i, it.cell.j)); });
      ch.forEach((it, i) => { if (it.hole && !it.cell) { it.cell = nearestCell(W, it.kind, W.yF + it.y * (W.yF - W.yFl), i % 3, taken); taken.add(W.key(it.kind, it.cell.i, it.cell.j)); } });
    }
    W.holes.clear(); ch.forEach((it) => { if (it.hole && !(it.born && a < 0.55)) W.holes.add(W.key(it.kind, it.cell.i, it.cell.j)); });
    W.tick(t);
    const bornHole = ch.length > 1 && ch[ch.length - 1].hole ? this.holePos(ch[ch.length - 1], _h) : null;
    this.balls.begin(); this.rings.begin(); let gi = 0; this.kinds.length = 0;
    const cnt = { p: [0, 0], n: [0, 0] };
    this.lLift.visible = this.lHole.visible = false;
    ch.forEach((it, i) => {
      cnt[it.kind][it.hole ? 1 : 0]++;
      if (it.hole) {
        if (anim && it.born && a < 0.55) return;
        const h = this.holePos(it, _p1); this.rings.add(h.x, h.y, h.z, kindCol(it.kind));
        if (anim && it.born) { this.lHole.visible = true; put(this.lHole, h.x + 0.7, h.y - 0.1, h.z + 0.3).set('hole', it.kind === 'p' ? PRO : NEU); this.lHole.material.opacity = Math.min(1, (a - 0.55) * 3); }
        return;
      }
      const p1 = this.pos(it, i, it.y, _p1), p0 = it.y0 !== undefined && !it.born ? this.pos(it, i, it.y0, _p0) : this.pos(it, i, it.y, _p0);
      let x = p1.x, y = p1.y, z = p1.z;
      if (anim && it.born && bornHole) {          // the bumped nucleon jumps from its old spot (now the hole) up to its rung
        if (a < 0.55) return;
        x = lerp(bornHole.x, p1.x, f2); y = lerp(bornHole.y, p1.y, f2) + Math.sin(Math.PI * f2) * 1.5; z = lerp(bornHole.z, p1.z, f2) + Math.sin(Math.PI * f2) * 1.8;
      } else if (anim && i === S.striker && bornHole) {   // the hitter dives at the sea, then settles a little lower
        const dx = lerp(p0.x, bornHole.x, 0.85), dy = bornHole.y + 1.25, dz = lerp(p0.z, bornHole.z, 0.85) + 0.4;
        if (a < 0.55) { x = lerp(p0.x, dx, f1); y = lerp(p0.y, dy, f1); z = lerp(p0.z, dz, f1); } else { x = lerp(dx, p1.x, f2); y = lerp(dy, p1.y, f2); z = lerp(dz, p1.z, f2); }
      } else if (anim) { x = lerp(p0.x, p1.x, f2); y = lerp(p0.y, p1.y, f2); z = lerp(p0.z, p1.z, f2); }
      this.balls.add(x, y, z, kindCol(it.kind), 1, 1.05); this.kinds.push(it.kind);
      if (anim && (it.born || i === S.striker) && gi < 2) { const gl = this.glows[gi++]; gl.position.set(x, y, z); gl.material.opacity = 0.55 * (1 - smooth(1.2, 1.6, a)); }
      if (anim && it.born && a > 1.0) { this.lLift.visible = true; put(this.lLift, x + 0.75, y + 0.1, z + 0.3).set('lifted', it.kind === 'p' ? PRO : NEU); }
    });
    for (; gi < 2; gi++) this.glows[gi].material.opacity = 0;
    this.balls.end(); this.rings.end();
    // a burst of sparks where the bump lands
    if (bornHole && !REDUCED && this.burstAt !== S.collideT && a >= 0.55 && a < 1) {
      this.burstAt = S.collideT;
      for (let k = 0; k < 18; k++) { const u = Math.random() * Math.PI * 2, w = Math.random() * 2 - 1, s = 2 + Math.random() * 1.5; this.sparks.spawn(_v3.set(bornHole.x, bornHole.y + 0.5, bornHole.z), _w3.set(Math.cos(u) * Math.sqrt(1 - w * w) * s, Math.abs(w) * s, Math.sin(u) * Math.sqrt(1 - w * w) * s), C.warm, 0.6, 0.9, 2); }
    }
    this.sparks.update(dt);
    this.lBump.visible = !!bornHole && anim && a > 0.45 && a < 0.9; if (this.lBump.visible) this.lBump.position.set(bornHole.x, bornHole.y + 2.0, bornHole.z + 0.6);
    // the words
    this.lCap.visible = (S.bumps || 0) > 0;
    if (this.lCap.visible) this.lCap.set(`bump ${S.bumps}: a ${kindName(S.bumpKind)} in the sea was hit, jumped up, and left a hole`);
    this.lP.set(`protons: ${cnt.p[0]} lifted, ${plural(cnt.p[1], 'hole')}`); this.lN.set(`neutrons: ${cnt.n[0]} lifted, ${plural(cnt.n[1], 'hole')}`);
    const P = cnt.p[0] + cnt.n[0], Hh = cnt.p[1] + cnt.n[1];
    this.lMain.set(`${plural(P, 'particle')}, ${plural(Hh, 'hole')}: n = ${ch.length}`);
    this.lEnd.visible = P >= 6; if (P >= 6) this.lEnd.set('chain ends: the rest becomes a compound nucleus');
  },
  tip(hit) {
    if (!hit) return '';
    if (hit.object === this.balls.m) { const k = this.kinds[hit.instanceId]; return k ? `<b>A lifted ${kindName(k)}</b><br>It sits on an empty rung above the Fermi surface, holding part of the energy.` : ''; }
    if (hit.object === this.rings.m) return '<b>A hole</b><br>The empty spot a nucleon left when it was knocked up. Holes count as excitons too.';
    return seaTip(this.W, hit);
  },
};
const _v3 = new THREE.Vector3(), _w3 = new THREE.Vector3();
export default pairs;
