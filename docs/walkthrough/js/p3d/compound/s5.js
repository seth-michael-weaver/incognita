import { THREE, C, HEX, clamp, lerp, smooth, rng, SMALL, REDUCED, label, dynLabel, glowSprite, packNucleons, protonSet, nucleonMesh } from '../engine.js?v=ad7d4343';
import { INK, SOFT, FAINT, WARM, ACC, NJ, spinTargets, put, Slabs, Insts, segs, _m, _q, _s, _v, _c } from './common.js?v=ad7d4343';

// ================================================================ step 5: spin and parity distributions
// A row of eleven glass drawers, one per spin J = 0..10. States at the chosen excitation pour out of a glowing hopper
// above and fly into the drawers: solid white tokens for + parity, hollow rings for − parity, about half and half. Each
// drawer fills to its share of the spin distribution (2J+1) exp(-(J+1/2)^2 / 2 sigma^2) of the 2D chapter, so the middle
// drawers fill most; raising the excitation widens sigma and tokens move outward. Deform: the small nucleus at the top
// right stretches into a football and spins end over end, and blue tokens (states added by rotating as a whole) pour into
// every drawer: the collective enhancement K_rot (only a few drawn; the factor is written in the legend).
const COLW = SMALL ? 1.95 : 2.2, X0 = -(NJ * COLW) / 2, DW = COLW * 0.82, TR = SMALL ? 0.2 : 0.22, PER = 3, ROWH = TR * 2.55, ROWS = 15;
const YB = 0, YT = ROWS * ROWH + 0.3, CAP = PER * ROWS, TOTAL = Math.min(200, (CAP * 0.85) / 0.285);
const HOP = [SMALL ? 0 : 1.2, YT + 4.0], NUC = [SMALL ? 6.5 : 8.6, YT + 3.6];
const xc = (J) => X0 + (J + 0.5) * COLW;

// the drawers' contents live here, so they persist between visits (as in 2D)
const drawers = Array.from({ length: NJ }, () => []); const rand = rng(77); let spawnAcc = 0, churnAcc = 0;
export function seedDrawers(S) {
  if (drawers.some((d) => d.length)) return;
  const { frac } = spinTargets(S.U2, S.beta);
  for (let J = 0; J < NJ; J++) for (let k = 0; k < Math.round(frac[J] * TOTAL); k++) drawers[J].push({ par: rand() < 0.5, rot: false, born: S.time - 2, die: 0, x: null, y: null });
}

const spin = {
  cam: SMALL ? [[0, 6.6, 34], [0, 5.6, 0]] : [[0, 7.6, 32], [0.4, 6.0, 0]],
  build(g) {
    // the drawers: a dark back, glass walls, a bright floor, the spin number under each
    const walls = [], fl = new Slabs(g, NJ, { additive: false }); fl.begin();
    for (let J = 0; J < NJ; J++) {
      const x = xc(J), l = x - DW / 2, r = x + DW / 2, zf = 0.55, zb = -0.55;
      walls.push([[l, YB, zf], [l, YT, zf]], [[r, YB, zf], [r, YT, zf]], [[l, YB, zb], [l, YT, zb]], [[r, YB, zb], [r, YT, zb]], [[l, YT, zf], [l, YT, zb]], [[r, YT, zf], [r, YT, zb]]);
      fl.add(x, YB - 0.06, 0, DW + 0.1, 0.12, 1.2, 0x3a4766, 1);
      g.add(put(label(String(J), { size: 0.78, anchor: 'center', color: INK, weight: 600 }), x, YB - 0.7, 0.6));
    }
    fl.end(); g.add(segs(walls, C.soft, 0.45));
    const back = new THREE.Mesh(new THREE.PlaneGeometry(NJ * COLW, YT), new THREE.MeshBasicMaterial({ color: 0x0b1326, transparent: true, opacity: 0.5, depthWrite: false }));
    back.position.set(0, YT / 2, -0.6); g.add(back);
    g.add(put(label('spin J', { size: 0.72, anchor: 'center', color: SOFT }), 0, YB - 1.6, 0.6));
    // the tokens: solid balls (+ parity) and rings (− parity), one draw call each
    this.solid = new Insts(g, new THREE.SphereGeometry(TR, 14, 10), NJ * CAP + 40);
    this.ring = new Insts(g, new THREE.TorusGeometry(TR * 0.8, TR * 0.22, 8, 24), NJ * CAP + 40);
    // the hopper
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 0.25, 1.4, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0x3a4766, emissive: C.warm, emissiveIntensity: 0.15, side: THREE.DoubleSide, transparent: true, opacity: 0.8, roughness: 0.5 }));
    cone.position.set(HOP[0], HOP[1] + 0.6, 0); g.add(cone);
    this.hglow = glowSprite(C.warm, 3.2, 0.35); this.hglow.position.set(HOP[0], HOP[1] + 0.5, 0); g.add(this.hglow);
    this.hLab = put(dynLabel({ size: 0.78, anchor: 'center', color: WARM, weight: 600 }), HOP[0], HOP[1] + 1.95, 0); g.add(this.hLab);
    // the legend, top left
    const LX = X0 + 0.2, LY = YT + 4.6, lg = SMALL ? 0.66 : 0.7;
    this.legend = new Insts(g, new THREE.SphereGeometry(0.22, 14, 10), 3);
    this.legRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.05, 8, 24), new THREE.MeshStandardMaterial({ color: C.ink, emissive: 0x222222 })); this.legRing.position.set(LX + 0.2, LY - 0.85, 0); g.add(this.legRing);
    g.add(put(label('+ parity', { size: lg, anchor: 'left', color: SOFT }), LX + 0.6, LY, 0), put(label('− parity', { size: lg, anchor: 'left', color: SOFT }), LX + 0.6, LY - 0.85, 0));
    this.legRot = put(dynLabel({ size: lg, anchor: 'left', color: ACC, weight: 600 }), LX + 0.6, LY - 1.7, 0); g.add(this.legRot);
    this.LX = LX; this.LY = LY;
    // the nucleus, top right: spherical, or a football that rotates as a whole
    const pk = packNucleons(56, 23), isP = protonSet(pk, 56, 26);
    this.nucG = put(new THREE.Group(), NUC[0], NUC[1], 0); this.nuc = new THREE.Group(); this.nucG.add(this.nuc); g.add(this.nucG); this.nucG.scale.setScalar(0.36);
    const nm = (this.nm = nucleonMesh(56)); this.pk = pk; pk.P.forEach((p, i) => nm.setColorAt(i, _c.setHex(isP(i) ? C.proton : C.neutron))); this.nuc.add(nm); this.lastB = -1;
    this.nglow = glowSprite(C.warm, 6, 0.2); this.nglow.position.set(NUC[0], NUC[1], -0.5); g.add(this.nglow);
    this.nLab = put(dynLabel({ size: 0.72, anchor: 'center', color: SOFT }), NUC[0], NUC[1] - 2.6, 0); g.add(this.nLab);
    this.title = put(dynLabel({ size: SMALL ? 0.84 : 0.95, anchor: 'center', color: INK, weight: 600, serif: true }), 0, YB - 2.85, 0.6); g.add(this.title);
    this.hit = new THREE.Mesh(new THREE.BoxGeometry(NJ * COLW, YT, 1.2), new THREE.MeshBasicMaterial({ visible: false })); this.hit.position.set(0, YT / 2, 0); g.add(this.hit);
    this.pickables = [this.hit]; this.ang = 0;
  },
  enter(S) { seedDrawers(S); },
  frame(S, dt) {
    const { s2, Krot, frac } = spinTargets(S.U2, S.beta), sigma = Math.sqrt(s2), now = S.time, still = dt === 0;
    this.Krot = Krot; this.frac = frac;
    // keep each drawer at its target: spawn into short drawers, retire tokens from full ones, churn a little at rest
    spawnAcc += dt; churnAcc += dt;
    for (let J = 0; J < NJ; J++) {
      const d = drawers[J], tI = Math.round(frac[J] * TOTAL), tR = Math.max(0, Math.min(CAP - tI, Math.round(frac[J] * TOTAL * (Krot - 1))));
      if (still) {   // no motion: put every drawer straight at its target
        for (let i = d.length - 1; i >= 0; i--) if (d[i].die) d.splice(i, 1);
        let nI = d.filter((t) => !t.rot).length, nR = d.length - nI;
        while (nI > tI) { d.splice(d.findLastIndex((t) => !t.rot), 1); nI--; } while (nR > tR) { d.splice(d.findLastIndex((t) => t.rot), 1); nR--; }
        while (nI < tI) { d.push({ par: rand() < 0.5, rot: false, born: -1e9, die: 0, x: null, y: null }); nI++; } while (nR < tR) { d.push({ par: rand() < 0.5, rot: true, born: -1e9, die: 0, x: null, y: null }); nR++; }
        continue;
      }
      const liveI = d.filter((t) => !t.die && !t.rot), liveR = d.filter((t) => !t.die && t.rot);
      if (liveI.length > tI) liveI[liveI.length - 1].die = now; if (liveR.length > tR) liveR[liveR.length - 1].die = now;
      if (spawnAcc > 0.02) { if (liveI.length < tI) { d.push({ par: rand() < 0.5, rot: false, born: now, die: 0, x: null, y: null }); spawnAcc -= 0.02; } else if (liveR.length < tR) { d.push({ par: rand() < 0.5, rot: true, born: now, die: 0, x: null, y: null }); spawnAcc -= 0.02; } }
      for (let i = d.length - 1; i >= 0; i--) if (d[i].die && now - d[i].die > 0.45) d.splice(i, 1);
    }
    spawnAcc = Math.min(spawnAcc, 0.1);
    if (!still && churnAcc > 0.35) { churnAcc = 0; const J = Math.floor(rand() * NJ), d = drawers[J], live = d.filter((t) => !t.die); if (live.length > 2) live[Math.floor(rand() * live.length)].die = now; }
    // draw the tokens
    this.solid.begin(); this.ring.begin(); const kk = still ? 1 : 1 - Math.exp(-10 * dt);
    for (let J = 0; J < NJ; J++) {
      const x0 = xc(J); let idx = 0;
      for (const t of drawers[J]) {
        const slot = idx; if (!t.die) idx++;
        const row = Math.floor(slot / PER), col = slot % PER;
        const tx = x0 - ((PER - 1) * ROWH) / 2 + col * ROWH, ty = YB + TR + 0.06 + row * ROWH;
        if (t.y === null) { t.y = ty; t.x = tx; } if (!t.die) { t.y += (ty - t.y) * kk; t.x = tx; }
        if (row >= ROWS) continue;
        const fly = smooth(0, 1, (now - t.born) / 0.6), arc = Math.sin(fly * Math.PI);
        const x = lerp(HOP[0], t.x, fly), y = lerp(HOP[1], t.y, fly) + arc * 1.2, z = arc * 1.8;
        const al = t.die ? Math.max(0, 1 - (now - t.die) / 0.45) : 1, col3 = t.rot ? C.accent : C.ink;
        if (t.par) this.solid.add(x, y, z, col3, al, t.rot ? 0.95 : 0.85);
        else this.ring.add(x, y, z, col3, al, 0.9);
      }
    }
    this.solid.end(); this.ring.end();
    // the hopper, the legend, the title
    this.hLab.set(`states at ${S.U2.toFixed(1)} MeV`); this.hglow.material.opacity = 0.3 + (still ? 0 : 0.06 * Math.sin(now * 3));
    const rotOn = Krot > 1.05; this.legRot.visible = rotOn;
    this.legend.begin(); this.legend.add(this.LX + 0.2, this.LY, 0, C.ink, 1, 0.85); if (rotOn) this.legend.add(this.LX + 0.2, this.LY - 1.7, 0, C.accent, 1, 0.95); this.legend.end();
    if (rotOn) this.legRot.set(SMALL ? `rotation ×${Krot.toFixed(0)}` : `added by rotation: ×${Krot.toFixed(0)} (a few drawn)`);
    this.title.set(`spread σ ≈ ${sigma.toFixed(1)}: most states near J ≈ ${Math.max(0, sigma - 0.5).toFixed(0)}`);
    // the nucleus: stretched along its long axis by the deformation, tumbling end over end; it glows warmer when hotter
    const b = clamp(S.beta, 0, 0.4), sl = 1 + 1.6 * b, ss = 1 / Math.sqrt(sl);
    if (Math.abs(b - this.lastB) > 1e-4) { this.lastB = b; this.pk.P.forEach((p, i) => this.nm.setMatrixAt(i, _m.compose(_v.set(p.x * sl, p.y * ss, p.z * ss), _q.identity(), _s.setScalar(1)))); this.nm.instanceMatrix.needsUpdate = true; this.nm.computeBoundingSphere(); } this.ang += dt * (0.3 + 0.1 * sigma); this.nucG.rotation.set(0.35, 0, this.ang * 0.0); this.nuc.rotation.y = this.ang; this.nuc.rotation.z = 0;
    this.nglow.material.opacity = 0.08 + S.U2 / 90;
    this.nLab.set(S.beta > 0.05 ? 'deformed: it can rotate' : 'spherical');
  },
  tip(hit) {
    if (!hit || !this.frac) return '';
    const J = clamp(Math.floor((hit.point.x - X0) / COLW), 0, NJ - 1);
    return `<b>Spin J = ${J}</b><br>${(this.frac[J] * 100).toFixed(0)}% of the states at this energy${this.Krot > 1.05 ? `; rotation multiplies them by about ${this.Krot.toFixed(0)}` : ''}.`;
  },
};
export default spin;
