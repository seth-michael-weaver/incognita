import { THREE, C, clamp, smooth, rng, SMALL, REDUCED, label, dynLabel, glowSprite, Pool } from '../engine.js?v=842dc8ba';
import { INK, SOFT, WARM_TXT, ACC_TXT, LV, ETOP, walk, isomerCount, put, LY, HW, DEP, pathX, pathZ, buildLadder, ladderTip, Waves, _v } from './common.js?v=842dc8ba';

// ================================================================ step 5: isomer production
// The same ladder. Balls (one per cascade) leave the entrance at the top with the chosen spin and drop down it, a small
// photon at every drop. Each one ends on the ground state or on the 11/2− isomer (blue-violet), and joins the pile on that
// level's shelf at the left: two blocks of balls that grow like bars, so their lengths compare directly. The piles start
// from the 2D page's 300 seeded cascades for this spin and grow as balls land; moving the spin restarts them.
const HOP = 0.32, RB = 0.22, BR = 0.19, BSTEP = 0.42, PL = 10.2, PX = -HW - 0.55, ROWS = 3, DEEP = 3, PER = ROWS * DEEP;
const COLS = Math.floor(PL / BSTEP), CAP = COLS * PER;
const seat = (pt, i, off) => new THREE.Vector3(pathX(i) + off, LY(pt.E) + (pt.lv !== undefined ? RB + 0.07 : 0), pathZ(i));

const isomer = {
  cam: [[0.4, 12.4, 33.5], [-3.6, 6.8, 0]],
  build(g, S) {
    this.L = buildLadder(g); this.pickables = [...this.L.pick];
    // shelves for the two piles: the isomer's (blue-violet) and the ground state's
    const shelf = (y, col) => { const m = new THREE.Mesh(new THREE.BoxGeometry(PL + 0.4, 0.1, DEEP * BSTEP + 0.4), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.25, roughness: 0.5, transparent: true, opacity: 0.75 })); m.position.set(PX - PL / 2 + 0.1, y - 0.05, 0); g.add(m); return m; };
    this.sIso = shelf(LY(0.4) + 0.1, C.accent); this.sGs = shelf(LY(0) + 0.1, 0x8a96ad); this.sIso.userData.iso = true; this.sGs.userData.gs = true; this.pickables.push(this.sIso, this.sGs);
    this.pile = new Pool(g, 2 * CAP, BR, true); this.pile.m.userData.pile = true;
    this.fly = new Pool(g, 16, RB, true);
    this.waves = new Waves(g, 28);
    // the entrance
    this.ent = glowSprite(C.warm, 1.7, 0.6); this.ent.position.set(pathX(0), LY(ETOP), pathZ(0)); g.add(this.ent);
    this.lEnt = put(dynLabel({ size: 0.82, anchor: 'right', weight: 600, color: WARM_TXT }), -HW - 0.55, LY(ETOP), DEP / 2); g.add(this.lEnt);
    this.lIso = put(dynLabel({ size: 0.85, anchor: 'left', weight: 700, color: ACC_TXT }), PX - PL, LY(0.4) + ROWS * BSTEP + 0.75, 0); this.lGs = put(dynLabel({ size: 0.85, anchor: 'left', weight: 600, color: INK }), PX - PL, LY(0) - 0.85, 0);
    this.lTop = put(dynLabel({ size: 0.92, anchor: 'center', weight: 600, color: INK, serif: true }), -3.6, LY(ETOP) + 1.9, 0); g.add(this.lIso, this.lGs, this.lTop);
    this.key = null; this.iso = 0; this.gs = 0; this.balls = []; this.acc = 0; this.out = null;
  },
  mount(S, el) { this.out = el.querySelector('#gm-jout'); this.jShown = null; },
  frame(S, dt) {
    const J = Math.round(clamp(S.target.J0 ?? 2, 0, 8)), j2 = 2 * J + 1;
    if (this.out && this.jShown !== J) { this.jShown = J; this.out.textContent = `${j2}/2`; }
    if (this.key !== j2) {
      this.key = j2; this.iso = isomerCount(j2); this.gs = 300 - this.iso; this.balls.length = 0; this.waves.clear();
      if (REDUCED) { const r = rng(40 + j2); for (let k = 0; k < 7; k++) { const p = walk(ETOP, j2, r); this.balls.push({ p, t: r() * (p.length - 1) * HOP, off: (r() - 0.5) * 0.8 }); } }
    }
    // new cascades, about two a second
    if (dt > 0) { this.acc += dt * 2.2; while (this.acc > 1) { this.acc -= 1; if (this.balls.length < 14) this.balls.push({ p: walk(ETOP, j2, Math.random), t: 0, off: (Math.random() - 0.5) * 0.8, em: 0 }); } }
    this.fly.begin();
    for (let k = this.balls.length - 1; k >= 0; k--) {
      const b = this.balls[k]; b.t += dt; const n = b.p.length - 1, i = Math.floor(b.t / HOP), u = (b.t % HOP) / HOP;
      if (i >= n) { if (LV[b.p[n].lv].iso) this.iso++; else this.gs++; this.balls.splice(k, 1); continue; }
      const a = b.p[i], z = b.p[i + 1], uu = smooth(0, 1, u), A = seat(a, i, b.off * 0.3), B = seat(z, i + 1, b.off * 0.3);
      _v.lerpVectors(A, B, uu); _v.z += Math.sin(Math.PI * uu) * 0.5;
      const toIso = i + 1 === n && LV[z.lv] && LV[z.lv].iso;
      this.fly.add(_v.x, _v.y, _v.z, toIso ? C.accent : C.warm, 1, 1.25);
      if (dt > 0 && b.em <= i) {   // a photon as each drop begins
        b.em = i + 1; const Eg = a.E - z.E, w = Math.min(1, (Eg / 4) ** 3);
        this.waves.spawn(A, new THREE.Vector3(1, 0.1, 0.7), { speed: 7, life: 0.6, len: 0.8 + 0.8 * w, width: 0.035 + 0.1 * w, bright: 0.35 + 0.8 * w, amp: 0.1 + 0.1 * w, head: 0.4 + 0.5 * w });
      }
    }
    this.fly.end(); this.waves.update(dt);
    if (this.iso + this.gs > 900) { this.iso = Math.round(this.iso / 2); this.gs = Math.round(this.gs / 2); }
    // the piles: blocks of balls on the two shelves, growing to the left; scaled together if one outgrows its shelf
    const mx = Math.max(this.iso, this.gs, CAP * 0.6), sc = mx > CAP ? CAP / mx : 1;
    this.pile.begin();
    const heap = (cnt, y0, col) => { const m = Math.round(cnt * sc); for (let q = 0; q < m; q++) { const c = Math.floor(q / PER), r = q % PER, row = Math.floor(r / DEEP), d = r % DEEP; this.pile.add(PX - BR - 0.05 - c * BSTEP, y0 + BR + row * BSTEP * 0.92, (d - 1) * BSTEP, col, 1, 1); } };
    heap(this.iso, LY(0.4) + 0.1, C.accent); heap(this.gs, LY(0) + 0.1, 0xc9d2e3);
    this.pile.end();
    const tot = Math.max(1, this.iso + this.gs), share = this.iso / tot;
    this.lIso.set(`isomer: ${this.iso} (${Math.round((100 * this.iso) / tot)} %)`); this.lGs.set(`ground state: ${this.gs} (${Math.round((100 * this.gs) / tot)} %)`);
    this.lEnt.set(`entrance: J = ${j2}/2`);
    this.lTop.set(SMALL ? `${tot} cascades: ≈ ${Math.round(share * 100)} % isomer` : `${tot} cascades from J = ${j2}/2: ≈ ${Math.round(share * 100)} % end on the isomer`);
    this.ent.material.opacity = 0.45 + 0.1 * Math.sin(S.time * 3);
  },
  tip(hit, S) {
    if (!hit) return ''; const o = hit.object;
    if (o.userData.iso) return `<b>The isomer's pile</b><br>${this.iso} cascades ended on the 11/2− isomer and stay there.`;
    if (o.userData.gs) return `<b>The ground state's pile</b><br>${this.gs} cascades slid past the isomer to the ground state.`;
    return ladderTip(hit);
  },
};
export default isomer;
