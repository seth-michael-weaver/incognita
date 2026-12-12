import { THREE, C, HEX, clamp, smooth, SMALL, REDUCED, label, dynLabel, glowSprite, dashed, setLine } from '../engine.js?v=842dc8ba';
import { R_FM, kOf, Tl, INK, SOFT, FAINT, WARM, BLUE, KL, put, dashCircle, annulus, glassNucleus, GlowPoints, Beads } from './common.js?v=842dc8ba';

// ================================================================ step 5: the centrifugal barrier, seen from above
// Every neutron here belongs to one partial wave l, so it flies past the nucleus at the same swing distance
// b = (l + 1/2)/k (the dashed blue circle; the dashed guide lines are the two straight paths, one each side).
// Each neutron is a wave packet: a bright core in a soft blue glow about one reduced wavelength (lambda-bar = 1/k) wide.
// With chance T_l (the 2D chapter's) a neutron is taken in: on reaching closest approach it falls to the surface and
// flashes orange. The view zooms as in 2D: it always shows out to b + 2.2 lambda-bar, so a large l at low energy makes
// the nucleus small. The faint blue band is this l's ring of aim from step 4.
const HALF = SMALL ? 8.2 : 8.5, XS = -18.5, XE = 19, SPEED = 11.5, GAPT = 0.7;
const CAM = SMALL ? [[0.5, 44, 24], [0.5, 0, 1.2]] : [[0.5, 33.5, 18.5], [0.5, 0, 1.0]];

const s5 = {
  cam: CAM,
  build(g) {
    this.s = 0;
    this.halo = glowSprite(C.warm, 1, 0.14); g.add(this.halo);
    this.nuc = glassNucleus(R_FM, { bead: 0.62, shell: 0.42, opacity: 0.95 }); g.add(this.nuc);
    this.aim = annulus(C.neutron, 0.1); this.aim.rotation.x = -Math.PI / 2; this.aim.position.y = -0.05; g.add(this.aim);
    this.cB = dashCircle(0x8fbcff, { plane: 'xz', dash: 0.55, gap: 0.35, opacity: 1 }); g.add(this.cB);
    this.cR = dashCircle(C.warm, { plane: 'xz', dash: 0.4, gap: 0.3, opacity: 0.8 }); g.add(this.cR);
    this.guides = [-1, 1].map(() => { const l = dashed([[XS, 0, 0], [XE, 0, 0]], C.neutron, 0.25, 0.6, 0.35); g.add(l); return l; });
    this.beads = new Beads(g, 40, 0.3); this.fuzz = new GlowPoints(g, 40); this.trail = new GlowPoints(g, 200); this.flash = new GlowPoints(g, 24);
    this.lB = dynLabel({ size: 0.95 * KL, anchor: 'left', color: BLUE, weight: 600 }); this.lB.set('swing distance b'); g.add(this.lB);
    this.lPath = label('neutron path →', { size: 0.85 * KL, anchor: 'left', color: SOFT, weight: 600 }); g.add(this.lPath);
    this.lNuc = dynLabel({ size: 0.95 * KL, anchor: 'right', color: WARM, weight: 600 }); this.lNuc.set('nucleus'); g.add(this.lNuc);
    // readouts: top and bottom of the view
    const ZT = SMALL ? -11.2 : -11.6, ZB = SMALL ? 11.2 : 11.0;
    this.l1 = put(dynLabel({ size: 1.2 * KL, anchor: 'center', color: BLUE, weight: 600 }), 0.5, 0.5, ZT); g.add(this.l1);
    this.l2 = put(dynLabel({ size: 0.95 * KL, anchor: 'center', color: SOFT }), 0.5, 0.5, ZT + 1.55); g.add(this.l2);
    this.l3 = put(dynLabel({ size: 1.2 * KL, anchor: 'center', color: INK, weight: 600, serif: true }), 0.5, 0.5, ZB); g.add(this.l3);
    this.l4 = put(dynLabel({ size: 0.95 * KL, anchor: 'center', color: SOFT }), 0.5, 0.5, ZB + 1.55); g.add(this.l4);
    this.pickables = [this.nuc.glass, this.aim];
  },
  enter(S) { S.to('W', 7, true); S.set('mode', 'hill'); S.to('ringMix', 0); S.to('hillMix', 1); },
  frame(S, dt) {
    const L = Math.round(S.L), E = S.E, k = kOf(E), lam = 1 / k, b = (L + 0.5) / k, T = Tl(L, E, S.W), now = S.time;
    const span = Math.max(b + 2.2 * lam, R_FM * 1.6) * 1.08, sT = HALF / span;
    this.s = this.s && dt > 0 ? this.s + (sT - this.s) * Math.min(1, dt * 6) : sT; const s = this.s;
    // the nucleus, its ring of aim, the swing distance
    this.nuc.scale.setScalar(s); if (dt > 0) this.nuc.jiggle(now);
    this.halo.scale.setScalar(R_FM * s * 3.2);
    this.aim.set((L / k) * s, ((L + 1) / k) * s); this.cB.setR(b * s); this.cR.setR(R_FM * s * 1.002);
    const bz = b * s;
    this.guides.forEach((l, i) => setLine(l, [[XS, 0, (i ? 1 : -1) * bz], [XE, 0, (i ? 1 : -1) * bz]]));
    this.lPath.position.set(SMALL ? -7.5 : -11.5, 0.4, -bz - 0.75);
    const a45 = -0.62; this.lB.position.set(bz * Math.cos(a45) + 0.35, 0.4, bz * Math.sin(a45) - 0.2); this.lB.visible = bz < HALF * 1.05;
    { const rr = R_FM * s + 0.45; this.lNuc.position.set(-rr * 0.8, 0.6, rr * 0.6); this.lNuc.visible = true; }
    // the stream (the 2D chapter's): one neutron every 0.7 s, alternating sides; T_l decides which are taken in
    const key = `${L}|${E.toFixed(1)}`;
    if (!S.swing || S.swing.key !== key) { S.swing = { key, list: [], next: now + GAPT, n: 0, hit: 0 }; for (let i = 6; i >= 1; i--) S.swing.list.push({ t0: now - i * GAPT, side: i % 2 ? 1 : -1, absorb: Math.random() < T, done: false }); }
    const sw = S.swing;
    if (now > sw.next) { sw.next = now + GAPT; const side = sw.list.length % 2 ? 1 : -1; sw.list.push({ t0: now, side, absorb: Math.random() < T, done: false }); if (sw.list.length > 14) sw.list.shift(); }
    const fz = Math.max(0.9, 2.3 * lam * s), surf = Math.min(b, R_FM) * s;
    this.beads.begin(); this.fuzz.begin(); this.trail.begin(); this.flash.begin();
    let glowNuc = 0;
    sw.list.forEach((nn) => {
      const x = XS + (now - nn.t0) * SPEED, z = nn.side * bz;
      const fin = clamp((x - XS) / 4, 0, 1), fout = clamp((XE - x) / 4, 0, 1);
      if (nn.absorb && x >= 0) {   // closest approach reached: it tunnels / falls in, and flashes on the surface
        if (!nn.done) { nn.done = true; sw.n++; sw.hit++; }
        const u = clamp(x / 6, 0, 1), a = Math.max(0, 1 - x / (XE * 0.55)), zz = z + (nn.side * surf - z) * smooth(0, 1, u);
        if (u < 1) { this.beads.add(0, 0, zz, u > 0.5 ? C.warm : 0x9ec4ff, 1, 0.9); this.fuzz.add(0, 0, zz, C.neutron, fz * (1 - u), 0.45); }
        this.flash.add(0, 0.2, nn.side * surf, C.warm, 3.2 * (0.6 + 0.4 * a), 1.4 * a * smooth(0.2, 0.7, u));
        glowNuc = Math.max(glowNuc, a * smooth(0.2, 0.7, u));
        return;
      }
      if (!nn.absorb && x >= 0 && !nn.done) { nn.done = true; sw.n++; }
      if (x > XE || x < XS) return;
      const o = fin * fout;
      this.fuzz.add(x, 0, z, C.neutron, fz, 0.45 * o); this.beads.add(x, 0, z, 0x9ec4ff, 1, 0.8 * o);
      for (let j = 1; j <= 6; j++) { const xt = x - j * 0.55; if (xt > XS) this.trail.add(xt, 0, z, C.neutron, 0.5, 0.35 * o * (1 - j / 7)); }
    });
    this.beads.end(); this.fuzz.end(); this.trail.end(); this.flash.end();
    this.halo.material.opacity = 0.12 + 0.3 * glowNuc;
    // readouts
    const inside = b < R_FM;
    this.l1.set(`swing distance b ≈ (l+½)/k = ${b.toFixed(1)} fm`);
    this.l2.set(`nuclear radius R = ${R_FM.toFixed(1)} fm · wave fuzz λ̄ = 1/k = ${lam.toFixed(1)} fm`);
    this.l3.set(inside ? 'path crosses the nucleus: most get in' : 'path misses the nucleus: only the fuzzy edge can tunnel in');
    this.l4.set(`absorbed ${sw.hit} of ${sw.n} · model Tₗ = ${T.toFixed(2)}`);
  },
  tip(hit, S) {
    if (!hit) return '';
    const L = Math.round(S.L), k = kOf(S.E);
    if (hit.object === this.nuc.glass) return '<b>The nucleus</b><br>radius 4.8 fm. A neutron gets in only if its path, or the fuzzy edge of its wave, touches it.';
    return `<b>Ring of aim for l = ${L}</b><br>neutrons aimed ${(L / k).toFixed(1)}–${((L + 1) / k).toFixed(1)} fm from the centre (as in the rings of step 4)`;
  },
};
export default s5;
