import { THREE, C, HEX, clamp, smooth, SMALL, REDUCED, label, dynLabel, fresnelBall, line } from '../engine.js?v=3b095466';
import { R_FM, kOf, Tl, sigmaR, shots, tally, resetTally, INK, SOFT, FAINT, WARM, KL, put, face, ringDisc, GlowPoints, Beads } from './common.js?v=3b095466';

// ================================================================ step 4: partial waves as rings of impact parameter
// The target stands facing the incoming neutrons, split into rings l = 0, 1, 2, ... (ring l: aimed l/k .. (l+1)/k fm from
// the centre). Each ring is shaded by its transmission coefficient T_l: deep blue = nearly all absorbed, pale = most pass.
// "Fire 200 neutrons" sends the 2D chapter's volley: each neutron flies in along the axis and lands at its aiming point;
// absorbed ones (chance T_l of its ring) flash orange on the target, the others fly on through. The bars on the right
// count each ring's absorbed share against the model's T_l (the white tick). The view keeps the 2D scale: the target
// shows out to max(1.7 R, 5.5/k) fm, so at low energy the rings are huge and the nucleus (dashed) small.
const MAXR = 8.2, ZS = 15, FLY = 0.32, LIFE = 1.6, NB = 7;
const CAM = SMALL ? [[6.9, 3.4, 33], [6.9, -1.0, 0]] : [[9.5, 4.6, 34], [6.4, -1.0, 0]];
const CX = SMALL ? 16.2 : 15.8, BW = 0.86, GAP = SMALL ? 0.76 : 0.5, BH = 5.0;

const s4 = {
  cam: CAM,
  build(g) {
    this.disc = ringDisc(MAXR); g.add(this.disc); this.disc.userData.disc = true;
    this.lR = put(label('nuclear radius', { size: 0.72 * KL, anchor: 'center', color: INK, weight: 600 }), 0, 0, 0.2); g.add(this.lR);
    this.lL = []; for (let l = 0; l < 6; l++) { const d = dynLabel({ size: 0.72 * KL, anchor: 'center', weight: 700 }); d.set(`l=${l}`); g.add(d); this.lL.push(d); }
    this.beads = new Beads(g, 230, 0.13); this.glow = new GlowPoints(g, 240);
    // the readout under the target
    this.lSig = put(dynLabel({ size: 1.1 * KL, anchor: 'center', color: INK, weight: 600, serif: true }), SMALL ? 2.5 : 0, -MAXR - 1.5, 0); g.add(this.lSig);
    this.lGeo = put(dynLabel({ size: 0.76 * KL, anchor: 'center', color: FAINT }), SMALL ? 2.5 : 0, -MAXR - 2.7, 0); g.add(this.lGeo);
    g.add(put(label(SMALL ? 'neutrons fly in ↓' : 'neutrons fly in, aimed all over the target', { size: 0.78 * KL, anchor: 'center', color: SOFT }), 0, MAXR + 1.2, 0));
    // the tally chart, facing the camera square on
    const ch = (this.chart = face(put(new THREE.Group(), CX, 0.4, 0), CAM)); g.add(ch);
    const W0 = NB * (BW + GAP) - GAP, x0 = -W0 / 2; this.bars = [];
    const pg = new THREE.PlaneGeometry(1, 1); pg.translate(0.5, 0.5, 0);
    ch.add(put(label('absorbed, ring by ring', { size: 0.82 * KL, anchor: 'center', color: INK, weight: 600 }), 0, BH / 2 + 1.55, 0));
    ch.add(put(label(SMALL ? 'bar: yours · tick: model Tₗ' : 'bar: your neutrons · tick: model Tₗ', { size: 0.74 * KL, anchor: 'center', color: FAINT }), 0, BH / 2 + 0.75, 0));
    ch.add(put(label('100%', { size: 0.66 * KL, anchor: 'right', color: FAINT }), x0 - 0.2, BH / 2, 0));
    ch.add(put(label('0', { size: 0.66 * KL, anchor: 'right', color: FAINT }), x0 - 0.2, -BH / 2, 0));
    for (let l = 0; l < NB; l++) {
      const xb = x0 + l * (BW + GAP);
      const bg = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ color: 0x232c3d })); bg.scale.set(BW, BH, 1); bg.position.set(xb, -BH / 2, 0); bg.userData.bar = l; ch.add(bg);
      const fill = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0.9 })); fill.scale.set(BW, 1e-3, 1); fill.position.set(xb, -BH / 2, 0.01); ch.add(fill);
      const tick = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ color: 0xffffff })); tick.scale.set(BW + 0.36, 0.09, 1); tick.position.set(xb - 0.18, 0, 0.02); ch.add(tick);
      const ll = put(label(`l=${l}`, { size: 0.72 * KL, anchor: 'center', color: SOFT }), xb + BW / 2, -BH / 2 - 0.55, 0); ch.add(ll);
      const cnt = put(dynLabel({ size: 0.64 * KL, anchor: 'center', color: SOFT }), xb + BW / 2, -BH / 2 - 1.3 - (l % 2 ? 0.7 : 0), 0); ch.add(cnt);
      this.bars.push({ bg, fill, tick, cnt });
    }
    this.pickables = [this.disc, ...this.bars.map((b) => b.bg)];
  },
  enter(S) {
    const w0 = S.target.W; S.to('W', 7, true); S.set('mode', 'rings'); S.to('ringMix', 1); S.to('hillMix', 0);
    if (w0 !== 7 || !tally.tot.some((x) => x)) S.handlers.fire();
  },
  frame(S, dt) {
    const E = S.E, W = S.W, k = kOf(E), now = S.time;
    const bMax = Math.max(R_FM * 1.7, Math.min(5.5 / k, 30)), px = MAXR / bMax, L = Math.min(Math.ceil(k * bMax), 40);
    this.disc.setRings(k, px, L + 1, (l) => Tl(l, E, W), R_FM * px);
    this.lR.position.y = R_FM * px + 0.55;
    // ring names where the ring is wide enough to hold one
    this.lL.forEach((d, l) => {
      const r0 = (l / k) * px, r1 = Math.min((l + 1) / k, bMax) * px, mid = ((l + 0.5) / k) * px, T = Tl(l, E, W);
      d.visible = r1 - r0 > 1.45 && mid < MAXR - 0.3;
      if (d.visible) { d.position.set(mid, l === 0 ? -0.9 : SMALL ? (l % 2 ? 0.75 : -0.75) : 0, 0.15); d.set(`l=${l}`, T > 0.45 ? '#ffffff' : '#0a1430'); }
    });
    // a new energy invalidates the old count: clear it and fire a fresh volley once the slider settles (as in 2D)
    if (tally.E === undefined) tally.E = S.target.E;
    if (S.target.E !== tally.E) { tally.E = S.target.E; resetTally(); shots.length = 0; tally.refireAt = now + 0.5; }
    if (tally.refireAt && now > tally.refireAt) { tally.refireAt = 0; S.handlers.fire(); }
    // the volley
    this.beads.begin(); this.glow.begin();
    for (let i = shots.length - 1; i >= 0; i--) {
      const sh = shots[i], age = REDUCED ? FLY + 0.4 : now - sh.t0; if (age < 0) continue;
      const bfm = sh.b * bMax, l = Math.floor(k * bfm), hit = sh.u < Tl(l, E, W);
      const x = Math.cos(sh.a) * sh.b * MAXR, y = Math.sin(sh.a) * sh.b * MAXR;
      if (age >= FLY && !sh.counted) { sh.counted = true; if (l < 9) { tally.tot[l]++; if (hit) tally.hit[l]++; } }
      if (age < FLY) { const z = ZS * (1 - age / FLY); this.beads.add(x, y, z, 0xcfe0ff, 0.85, 1.1); this.glow.add(x, y, z, C.neutron, 0.6, 0.35); }
      else if (hit) { const f = REDUCED ? 0.6 : Math.max(0, 1 - (age - FLY) / 1.4); this.glow.add(x, y, 0.12, C.warm, 1.4 * (0.5 + 0.5 * f), 1.1 * f + 0.12); this.beads.add(x, y, 0.1, C.warm, 0.9, 1.2 * Math.max(f, 0.35)); }
      else { const f = Math.max(0, 1 - (age - FLY) / 0.9); this.beads.add(x, y, -(age - FLY) * 22, 0xb8c4d8, 0.75, f); }
      if (!REDUCED && age > FLY + LIFE) shots.splice(i, 1);
    }
    this.beads.end(); this.glow.end();
    // the readout and the bars
    const sR = sigmaR(E, W), geo = (Math.PI * Math.pow(R_FM + 1 / k, 2)) / 100;
    this.lSig.set(`reaction cross section ≈ ${sR.toFixed(2)} b`);
    this.lGeo.set(SMALL ? `geometric size ≈ ${geo.toFixed(2)} b · orange = absorbed` : `geometric size π(R + 1/k)² ≈ ${geo.toFixed(2)} b · darker ring = more absorbed · orange flash = absorbed`);
    this.bars.forEach((b, l) => {
      const T = Tl(l, E, W), tot = tally.tot[l], f = tot ? tally.hit[l] / tot : 0;
      b.fill.scale.y = Math.max(1e-3, f * BH); b.fill.visible = tot > 0; b.tick.position.y = -BH / 2 + T * BH - 0.045;
      b.cnt.set(tot ? `${tally.hit[l]}/${tot}` : '–');
    });
  },
  tip(hit, S) {
    if (!hit) { this.disc.u.uHi.value = -1; return ''; }
    const E = S.E, W = S.W, k = kOf(E);
    if (hit.object === this.disc) {
      const bMax = Math.max(R_FM * 1.7, Math.min(5.5 / k, 30)), px = MAXR / bMax, p = this.disc.worldToLocal(hit.point.clone()), b = Math.hypot(p.x, p.y) / px, l = Math.floor(k * b), T = Tl(l, E, W);
      this.disc.u.uHi.value = l;
      return `<b>Ring l = ${l}</b><br>neutrons aimed ${(l / k).toFixed(1)}–${((l + 1) / k).toFixed(1)} fm from the centre<br>T<sub>${l}</sub> = ${T.toFixed(2)}: about ${Math.round(T * 100)}% of them are absorbed`;
    }
    this.disc.u.uHi.value = -1;
    const l = hit.object.userData.bar; if (l == null) return '';
    const tot = tally.tot[l];
    return `<b>Ring l = ${l}</b><br>${tot ? `${tally.hit[l]} of your ${tot} neutrons absorbed (${Math.round((100 * tally.hit[l]) / tot)}%)` : 'no neutrons landed here in this volley'}<br>model T<sub>${l}</sub> = ${Tl(l, E, W).toFixed(2)}`;
  },
};
export default s4;
