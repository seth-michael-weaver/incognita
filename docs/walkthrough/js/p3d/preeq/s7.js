import { THREE, C, SMALL, REDUCED, lerp, smooth, rng, glowSprite, ball, dynLabel, Sparks } from '../engine.js?v=842dc8ba';
import { INK, SOFT, WARM, PRO, NEU, SEP, put, makeWells, nearestCell, seaTip, tag, Rings, kindCol, kindName } from './common.js?v=842dc8ba';

// ================================================================ step 7: multiple pre-equilibrium emission
// The tanks again, with the height scale chosen so the incoming energy fits; the free line (8 MeV above the surface)
// moves with it. One reaction per 6.4 s, in beats with a caption, as in 2D: the fast neutron comes in; it bumps a
// nucleon in the sea, which jumps up and leaves a hole; each ball shows its energy; the top neutron flies out of the
// tank; the second nucleon follows only if it still has more than 8 MeV; what is left settles (a warm glow).
const PER = 6.4;
const second = {
  cam: SMALL ? [[5, 11.5, 34], [0.2, 9.2, 0]] : [[11, 15.5, 36], [2.8, 9.3, 0]],
  build(g) {
    const W = (this.W = makeWells(g, { freeText: SMALL ? `free: over ${SEP} MeV` : `free line: needs more than ${SEP} MeV` }));
    this.A = ball(C.neutron, 0.55, 0.4); this.B = ball(C.neutron, 0.5, 0.35); this.B.material.transparent = true; g.add(this.A, this.B);
    this.gA = glowSprite(C.warm, 3.6, 0); this.gB = glowSprite(C.warm, 3, 0); g.add(this.gA, this.gB);
    this.calm = glowSprite(C.warm, W.WW * 3.2, 0); this.calm.position.set(0, W.yF, 0); g.add(this.calm);
    this.rings = new Rings(g, 1, 0.44, 0.08);
    this.sparks = new Sparks(g, 80, 0.08);
    this.lCap = put(tag({ size: 0.9, anchor: 'center', color: INK, weight: 600, serif: true }), 0, W.yTop + 2.5, W.WD / 2);
    this.lA = tag({ size: 0.8, anchor: 'left', color: NEU }); this.lB = tag({ size: 0.8, anchor: 'right' }); this.lH = tag({ size: 0.76, anchor: 'left' });
    this.lBump = tag({ size: 1.0, anchor: 'center', color: WARM, weight: 700 }).set('bump!');
    this.lOutA = tag({ size: 0.8, anchor: 'left', color: INK }).set('first fast neutron'); this.lOutB = tag({ size: 0.8, anchor: 'left', color: WARM });
    this.lTally = put(dynLabel({ size: 1.05, anchor: 'center', weight: 600, serif: true }), 0, -2.7, W.WD / 2);
    g.add(this.lCap, this.lA, this.lB, this.lH, this.lBump, this.lOutA, this.lOutB, this.lTally);
    this.cyc = null; this.burst = -1;
    this.pickables = [...W.pickables, this.A, this.B];
  },
  enter(S) { S.to('E', 40); S.secT = S.time; S.tally = null; },
  frame(S, dt) {
    const W = this.W, E = S.target.E, E0 = E + SEP, el = S.time - (S.secT || 0);
    // the height scale: the incoming energy fits under the top of the tank; the free line sits at 8 MeV on it
    const k = (W.yTop - W.yF - 1.0) / Math.max(E0, 30), Ym = (e) => W.yF + e * k; W.setFree(Ym(SEP));
    const cyc = Math.floor(el / PER), t = REDUCED ? 2.3 : ((el % PER) + PER) % PER;
    // one reaction per cycle: the top neutron keeps ~55 %, the bumped nucleon a random part of the rest, the hole the remainder
    const r = rng(cyc * 7919 + 13); r();
    const eA = 0.55 * E0, uB = r(), eB = 0.45 * E0 * (0.1 + 0.55 * uB), eH = 0.45 * E0 - eB, kindB = r() < 0.5 ? 'p' : 'n';
    const sec = eB > SEP, nmB = kindName(kindB), colB = kindCol(kindB);
    let n2 = 0; for (let q = cyc - 11; q <= cyc; q++) { const rq = rng(q * 7919 + 13); rq(); const e = 0.45 * E0 * (0.1 + 0.55 * rq()); if (e > SEP) n2++; }
    // where things are: the hole snaps to a sea cell at its depth
    const yH0 = W.yF - Math.min(W.yF - W.yFl - 0.4, eH * k * 0.6);
    const cKey = cyc + ':' + kindB + ':' + yH0.toFixed(2);
    if (this.cyc !== cKey) { this.cyc = cKey; this.cell = nearestCell(W, kindB, yH0, 2); }
    const xH = W.sx(kindB, this.cell.j), yH = W.sy(this.cell.i), zH = W.ZS[0] + 0.05;
    const xA = W.at('n', 0.55), xB = W.at(kindB, kindB === 'p' ? 0.5 : 0.3), yA = Ym(eA), yB = Ym(eB);
    const dive = smooth(0, 0.9, t), bump = smooth(0.9, 1.7, t), outA = smooth(2.6, 3.5, t), outB = sec ? smooth(3.7, 4.6, t) : 0;
    const calm = smooth(4.8, 5.6, t), fade = 1 - smooth(6.0, 6.4, t);
    // the sea: the hole opens at the bump
    W.holes.clear(); if (t > 0.9) W.holes.add(W.key(kindB, this.cell.i, this.cell.j)); W.tick(S.time);
    this.rings.begin(); if (t > 0.9) this.rings.add(xH, yH, zH, colB, fade); this.rings.end();
    // the free line's label, and the caption for this beat
    if (!SMALL) W.lFree.position.y = Math.max(0, W.yF + 1.0 - W.yFree);   // never on top of the Fermi surface's label
    let cap = t < 0.9 ? `a fast neutron comes in with ${E0.toFixed(0)} MeV` : t < 2.6 ? `bump: it hits a ${nmB} in the sea, which jumps up and leaves a hole`
      : t < 3.7 ? 'the top neutron has the most energy: it escapes first' : t < 4.8 ? (sec ? `the ${nmB} still has more than ${SEP} MeV: it escapes too!` : `the ${nmB} has less than ${SEP} MeV: it stays`)
      : 'whatever is left settles into the compound nucleus';
    if (REDUCED) cap = sec ? `the neutron escapes first; the ${nmB} has more than ${SEP} MeV: it escapes too` : `the neutron escapes; the ${nmB} has less than ${SEP} MeV: it stays`;
    this.lCap.set(cap);
    // the incoming (top) neutron: dives at the sea, then sits at its share after the bump, then flies out
    const dx = lerp(xA, xH, 0.7), dy = yH + 1.3, far = 14;
    let ax, ay, az;
    if (t < 0.9) { ax = lerp(xA, dx, dive); ay = lerp(W.yTop + 1.5, dy, dive); az = lerp(0.4, zH + 0.3, dive); }
    else { ax = lerp(dx, xA, bump); ay = lerp(dy, yA, bump); az = lerp(zH + 0.3, 0.4, bump); }
    ax += outA * far * 0.6; ay += outA * far * 0.55; az += outA * far * 0.45;
    this.A.visible = outA < 0.98; this.A.position.set(ax, ay, az); this.gA.position.copy(this.A.position); this.gA.material.opacity = 0.45 * (1 - outA);
    // the bumped nucleon jumps from the hole to its rung (an arc towards you), then escapes or stays
    const showB = t > 0.9 && outB < 0.98;
    this.B.visible = showB;
    let bx = lerp(xH, xB, bump), by = lerp(yH, yB, bump) + Math.sin(Math.PI * bump) * 1.4, bz = lerp(zH, 0.5, bump) + Math.sin(Math.PI * bump) * 1.5;
    bx += outB * far * 0.55; by += outB * far * 0.5; bz += outB * far * 0.5;
    if (!sec && !REDUCED) by += Math.sin(S.time * 3) * 0.06 * smooth(3.7, 4.0, t);
    this.B.position.set(bx, by, bz); this.B.material.color.setHex(colB); this.B.material.emissive.setHex(colB); this.B.material.opacity = sec ? 1 : fade;
    this.gB.position.copy(this.B.position); this.gB.material.opacity = showB ? (sec ? 0.4 : 0.22) * (1 - outB) * fade : 0;
    // sparks at the bump
    if (!REDUCED && t > 0.9 && t < 1.2 && this.burst !== this.cyc) {
      this.burst = this.cyc;
      for (let q = 0; q < 16; q++) { const u = Math.random() * Math.PI * 2, w = Math.random(), s = 2 + Math.random() * 1.5; this.sparks.spawn(_a.set(xH, yH + 0.5, zH), _b.set(Math.cos(u) * s * 0.8, w * s, Math.sin(u) * s * 0.8), C.warm, 0.6, 0.9, 2); }
    }
    this.sparks.update(dt);
    // the words by the balls
    this.lBump.visible = t > 1.0 && t < 1.6; if (this.lBump.visible) this.lBump.position.set(xH, yH + 2.0, zH + 0.6);
    this.lH.visible = t > 1.2 && t < 4.8; if (this.lH.visible) { put(this.lH, xH + 0.7, yH - 0.1, zH + 0.3).set('hole', kindB === 'p' ? PRO : NEU); this.lH.material.opacity = fade; }
    this.lB.visible = t > 1.7 && outB < 0.1; if (this.lB.visible) { put(this.lB, bx - 0.8, by, bz).set(`${nmB}: ${eB.toFixed(0)} MeV`, kindB === 'p' ? PRO : NEU); this.lB.material.opacity = fade; }
    this.lA.visible = t > 1.7 && outA <= 0; if (this.lA.visible) put(this.lA, ax + 0.8, ay, az).set(`neutron: ${eA.toFixed(0)} MeV`);
    this.lOutA.visible = outA > 0 && outA < 0.9; if (this.lOutA.visible) this.lOutA.position.set(ax + 0.9, ay + 0.6, az);
    this.lOutB.visible = sec && outB > 0.1 && outB < 0.9; if (this.lOutB.visible) put(this.lOutB, bx + 0.9, by + 0.6, bz).set(`second fast ${nmB}`);
    // what is left settles
    this.calm.material.opacity = REDUCED ? 0 : 0.2 * calm * fade;
    this.lTally.set(`second fast particle in ${n2} of the last 12 reactions`, n2 ? WARM : INK);
  },
  tip(hit) {
    if (!hit) return '';
    if (hit.object === this.A) return '<b>The fast neutron</b><br>It keeps the biggest share of the energy and escapes first.';
    if (hit.object === this.B) return '<b>The bumped nucleon</b><br>It gets out too only if it has more than 8 MeV (above the free line).';
    return seaTip(this.W, hit);
  },
};
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
export default second;
