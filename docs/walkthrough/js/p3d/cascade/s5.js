import { THREE, C, lerp, smooth, rng, SMALL, REDUCED, label, dynLabel, Photons } from '../engine.js?v=414fe9c9';
import { pill, NUC, KEYS, model, samplePath, keyOf, exitOf, ST, INK, SOFT, GREEN, buildBoard, hopPt, XN, ZZ, TOP, KIDX, dzdn, balls, put, caption, _v } from './common.js?v=414fe9c9';

// ================================================================ step 5: residual production
// The board, flat, each square with shelves: a light pad for the ground state and, on the two squares that have one, a
// green pad for the isomer. "Fire 200 reactions" (or a new energy on the slider) sends a batch from the compound
// square: each reaction hops along its path (orange, with the particle it emits), then drops onto the pad where it
// ends, with a last photon. Balls stack 4 x 4 per layer, the same everywhere, so pile height is the residual
// production: how much of each nucleus the batch made. The count of each pile floats above it. Old piles fade.
const PER = 4, PITCH = 0.4, BR_ = 0.185, LAYER = 0.34, HOPT = 0.42, FALL = 0.35;
const padPos = (key, iso, out) => { const [dz, dn] = dzdn(key); return out.set(XN(dn) + (iso ? 0.98 : -0.92), TOP, ZZ(dz) + 0.3); };

/** a batch of n reactions at energy E (the 2D chapter's fireBatch): earlier batches start to fade */
export function fireBatch(S, E, n, prefill) {
  const m = model(E), r = rng(Math.round(E * 13) + ST.batches.length * 7 + 5);
  ST.batches.forEach((b) => { if (b.fade == null) b.fade = S.time; });
  const B = { E, fade: null, slots: {} }; ST.batches.push(B);
  for (let i = 0; i < n; i++) {
    const h = samplePath(m, r, S.time + (prefill || REDUCED ? -10 : 0.1 + i * 0.025));
    const end = h.path[h.path.length - 1], nuc = NUC[keyOf(end)];
    h.iso = !!(nuc && nuc.iso && r() < nuc.iso); h.B = B; ST.drops.push(h);
  }
}

export default {
  cam: SMALL ? [[-1, 23.5, 22.5], [-1, 1.0, 1.4]] : [[1.4, 24.5, 22], [0.4, 1.4, 1.4]],
  build(g) {
    this.B = buildBoard(g); this.pickables = [];
    // pads: ground (light) on every square, isomer (green) on two
    const padG = new THREE.BoxGeometry(PER * PITCH + 0.22, 0.06, PER * PITCH + 0.22);
    this.pads = [];
    for (const key of KEYS) for (const iso of [false, true]) {
      if (iso && !NUC[key].iso) continue;
      const m = new THREE.Mesh(padG, new THREE.MeshStandardMaterial({ color: iso ? 0x137a4e : 0x535b6c, emissive: iso ? C.fission : C.ink, emissiveIntensity: iso ? 0.12 : 0.02, roughness: 0.7 }));
      padPos(key, iso, m.position); m.position.y += 0.03; m.userData = { key, iso }; g.add(m); this.pads.push(m); this.pickables.push(m);
    }
    this.cnt = this.pads.map((p) => { const l = pill({ size: 0.72, anchor: 'center', weight: 700, color: p.userData.iso ? GREEN : INK }); l.renderOrder = 9; l.position.set(p.position.x, TOP + 0.2, p.position.z + PER * PITCH / 2 + 0.5); l.visible = false; g.add(l); return l; });
    this.pool = balls(g, 520, SMALL ? 8 : 10); this.fly = balls(g, 160, 10); this.ph = new Photons(g, 24);
    this.top = put(caption(SMALL ? 1.0 : 1.15, INK, true), XN(-1.5), 7.4, ZZ(0) - 3.4); g.add(this.top);
    this.bot = put(caption(0.8, SOFT), XN(-1.5), 6.1, ZZ(0) - 3.4); g.add(this.bot);
    this.bot.set(SMALL ? 'grey pad: ground state · green: isomer' : 'grey pad: ground state · green pad: isomer · pile height and number = how many of the 200 made that nucleus');
    this.counts = {};
  },
  enter(S) { S.set('mode', 'ends'); S.to('E', 14); ST.drops.length = 0; ST.batches.length = 0; fireBatch(S, 14, 200, true); S.lastBatchE = 14; S.lastTE = 14; S.lastTEt = S.time; },
  frame(S, dt) {
    const now = S.time, tE = S.target.E;
    // a new batch when the slider settles at a new energy
    if (tE !== S.lastTE) { S.lastTE = tE; S.lastTEt = now; }
    if (Math.abs(tE - S.lastBatchE) > 0.01 && (REDUCED || now - S.lastTEt > 0.45)) { fireBatch(S, tE, 200); S.lastBatchE = tE; }
    for (let bi = ST.batches.length - 1; bi >= 0; bi--) { const b = ST.batches[bi]; b.alpha = b.fade == null ? 1 : 1 - smooth(b.fade, b.fade + 1.6, REDUCED ? b.fade + 2 : now); if (b.alpha <= 0) ST.batches.splice(bi, 1); }
    const P = this.pool, F = this.fly; P.begin(); F.begin();
    const cur = ST.batches[ST.batches.length - 1], counts = this.counts; for (const k in counts) counts[k] = 0;
    for (let i = ST.drops.length - 1; i >= 0; i--) {
      const h = ST.drops[i], B = h.B; if (!ST.batches.includes(B)) { ST.drops.splice(i, 1); continue; }
      const age = now - h.t0; if (age < 0) continue;
      const n = h.path.length - 1, end = h.path[n], key = keyOf(end), tLand = n * HOPT + FALL;
      if (h.slot == null && age >= tLand) { const sk = key + (h.iso ? 'm' : 'g'); h.slot = (B.slots[sk] = (B.slots[sk] || 0) + 1) - 1; h.landT = h.t0 + tLand; }
      if (h.slot != null) {
        const layer = Math.floor(h.slot / (PER * PER)), q = h.slot % (PER * PER), ix = q % PER, iz = Math.floor(q / PER);
        padPos(key, h.iso, _v); const x = _v.x + (ix - 1.5) * PITCH, z = _v.z + (iz - 1.5) * PITCH, y = TOP + 0.06 + BR_ + layer * LAYER;
        P.add(x, y, z, h.iso ? C.fission : 0xb9c2d2, BR_, (h.iso ? 1.1 : 0.95) * B.alpha);
        if (B === cur) { const sk = key + (h.iso ? 'm' : 'g'); counts[sk] = (counts[sk] || 0) + 1; }
        const pa = now - h.landT; if (pa < 0.05 && B.alpha > 0.5 && !REDUCED && !h.ph) { h.ph = true; if (Math.random() < 0.25) this.ph.spawn(_v.set(x, y, z), _v.clone().set(0.3, 1, 0.4), { speed: 7, life: 0.9, len: 1.2, amp: 0.15 }); }
        continue;
      }
      if (age < n * HOPT) {
        const seg = Math.floor(age / HOPT), u = age / HOPT - seg, a = h.path[seg], b = h.path[seg + 1], ex = exitOf(a, b);
        hopPt(a, b, smooth(0, 1, u), _v, TOP, TOP, 1.0); F.add(_v.x, _v.y + 0.3, _v.z, C.warm, 0.2, 1.3); F.add(_v.x + 0.25, _v.y + 0.55, _v.z, ex ? C[ex.col] : C.neutron, 0.11, 1.4);
      } else {
        const u = (age - n * HOPT) / FALL; padPos(key, h.iso, _v);
        const x0 = XN(end[1]) + (h.u - 0.5) * 1.2, z0 = ZZ(end[0]);
        F.add(lerp(x0, _v.x, u), lerp(TOP + 1.0, TOP + 0.2, u * u), lerp(z0, _v.z, u), C.warm, 0.2, 1.3);
      }
    }
    P.end(); F.end(); this.ph.update(dt);
    // pile counts (this batch)
    this.pads.forEach((p, i) => {
      const iso = p.userData.iso, k = p.userData.key + (iso ? 'm' : 'g'), c = counts[k] || 0, l = this.cnt[i]; l.visible = c > 0;
      if (c) l.set(String(c));
    });
    this.top.set(`batch of 200 at ${(cur ? cur.E : tE).toFixed(1)} MeV`);
  },
  tip(hit) {
    if (!hit || !hit.object.userData.key) return ''; const { key, iso } = hit.object.userData, c = this.counts[key + (iso ? 'm' : 'g')] || 0;
    return `<b>${NUC[key].ch}${iso ? ', isomer' : ', ground state'}</b><br>this batch made ${c} of 200`;
  },
};
