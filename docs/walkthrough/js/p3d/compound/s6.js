import { THREE, C, HEX, clamp, lerp, smooth, TAU, rng, SMALL, REDUCED, label, dynLabel, glowSprite, ball, Photons } from '../engine.js?v=414fe9c9';
import { INK, SOFT, FAINT, ACC, LEVELS, ELAST, DELTA, NBD, rhoGC, aOfU, sig2, fmtRho, fmtShort, put, Slabs, Bars, Insts } from './common.js?v=414fe9c9';

// ================================================================ step 6: energy bins in the continuum
// One tall shelf: energy upward from the ground state to the top of the ladder (ruler at the left). The counted levels
// are bright rungs at the bottom; above the last one the continuum is a haze of drifting dots (more dots where there are
// more states, as in 2D: their number follows rho to the power 0.36). Then, as in the 2D chapter's timeline: glass shelves
// slide in and cut the continuum into ten bins of equal width (0.2-1 s); each bin's dots collapse into one block, its
// count rho x dE written at the right (1.3-2.3 s); the block splits into spin columns J = 0..7, solid for + parity and
// outlined for − parity (2.5-3.3 s). Then the orange ball drops from bin to bin, a photon (yellow) leaving at each drop,
// down to the counted levels and the ground. "Sort again" replays it; the top of the ladder stretches every bin.
const Y0 = -0.4, HT = 17, CXS = SMALL ? -0.6 : -1.2, HW = SMALL ? 3.6 : 4.2, NJM = 8, HOPT = 0.7, NDOT = 720;

export function newCascade(S) {
  const r = rng(((S.time * 1000) | 0) + 5 + 7919 * ++S.cascN), p = [NBD - 1];
  while (p[p.length - 1] >= 0) p.push(p[p.length - 1] - 1 - Math.floor(r() * 3));
  if (p[p.length - 1] === -1) p.push(-2);   // from the first excited level, one more drop to the ground
  S.casc = { t0: S.time + 3.4, path: p, emitted: 0 };
}

const bins = {
  cam: SMALL ? [[1.0, 9.6, 36], [0.6, 8.0, 0]] : [[3.5, 10.4, 31.5], [0.8, 8.1, 0]],
  build(g) {
    this.solidS = new Slabs(g, 60, { additive: false });         // rails, rungs, ruler ticks
    this.glowS = new Slabs(g, 20);                                // the glass shelves between bins (added light)
    this.dots = new Insts(g, new THREE.SphereGeometry(0.075, 8, 6), NDOT, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.bars = new Bars(g, NBD * (1 + 2 * NJM) + 30);
    this.ball = ball(C.warm, 0.38, 0.8); this.bglow = glowSprite(C.warm, 2.2, 0.45); g.add(this.ball, this.bglow);
    this.ph = new Photons(g, 10);
    this.nLab = Array.from({ length: NBD }, () => { const l = dynLabel({ size: SMALL ? 0.6 : 0.72, anchor: 'left', color: ACC, weight: 600 }); g.add(l); return l; });
    this.tick = Array.from({ length: 7 }, (_, i) => { const l = label(String(i * 5), { size: 0.72, anchor: 'right', color: SOFT }); g.add(l); return l; });
    this.rTitle = label('energy, MeV', { size: 0.76, anchor: 'center', color: SOFT }); g.add(this.rTitle);
    this.head = dynLabel({ size: SMALL ? 0.8 : 0.9, anchor: 'center', color: ACC, weight: 600 }); g.add(this.head);
    this.sHead = label('states in each bin', { size: 0.7, anchor: 'left', color: SOFT }); g.add(this.sHead);
    this.cLab = label('counted levels', { size: 0.76, anchor: 'left', color: SOFT }); g.add(this.cLab);
    this.leg = put(label(SMALL ? 'columns: spin J = 0…7; solid +, outline −' : 'in each bin: columns for spin J = 0 to 7, solid + parity, outline − parity', { size: SMALL ? 0.56 : 0.7, anchor: 'center', color: SOFT }), CXS, Y0 - 1.1, 0.7); g.add(this.leg);
    this.hit = new THREE.Mesh(new THREE.BoxGeometry(2 * HW, 1, 1.4), new THREE.MeshBasicMaterial({ visible: false })); g.add(this.hit);
    this.pickables = [this.hit, this.ball];
  },
  enter(S) { S.binT0 = S.time; newCascade(S); },
  frame(S, dt) {
    if (!S.casc) newCascade(S);
    const Emax = clamp(S.Emax, 8, 30), topE = Math.max(Emax, 12) * 1.05, Y = (e) => Y0 + (HT * e) / topE, now = S.time;
    const t = REDUCED ? 10 : now - S.binT0, dE = (Emax - ELAST) / NBD, cx = CXS, hw = HW;
    const walls = smooth(0.2, 1.0, t), collapse = smooth(1.3, 2.3, t), sortJ = smooth(2.5, 3.3, t);
    this.dE = dE; this.Y = Y;
    // the frame: rails, counted rungs, the ruler
    const So = this.solidS; So.begin();
    [-1, 1].forEach((s) => So.add(cx + s * (hw + 0.08), (Y(0) + Y(Emax)) / 2, 0.55, 0.14, Y(Emax) - Y(0) + 0.3, 0.14, 0x2a3550, 1));
    
    const RX = cx - hw - 0.7; So.add(RX, (Y(0) + Y(Emax)) / 2, 0, 0.04, Y(Emax) - Y(0), 0.04, 0x8a93a6, 1);
    this.tick.forEach((l, i) => { const E = i * 5, on = E <= Emax + 0.01; l.visible = on; if (on) { l.position.set(RX - 0.3, Y(E), 0); So.add(RX - 0.12, Y(E), 0, 0.24, 0.04, 0.04, 0x8a93a6, 1); } });
    this.rTitle.position.set(RX - 0.4, Y(Emax) + 0.85, 0);
    So.end();
    // bins: dots, shelves, blocks, spin columns, counts
    const G = this.glowS, D = this.dots, B = this.bars; G.begin(); D.begin(); B.begin();
    LEVELS.forEach((e, i) => B.add(cx, Y(e) - (i === 0 ? 0.05 : 0.025), 0.3, 2 * hw, i === 0 ? 0.1 : 0.05, i === 0 ? 0xcfe2ff : 0x8ec9f2, 1, 0.95));
    const r = rng(19), nTop = rhoGC(Emax - dE / 2) * dE;
    for (let b = 0; b < NBD; b++) {
      const E1 = ELAST + b * dE, E2 = E1 + dE, Em = 0.5 * (E1 + E2), n = rhoGC(Em) * dE, ya = Y(E2), yb = Y(E1), hpx = ya - yb;
      const nd = Math.round(clamp(1.6 * Math.pow(n, 0.36), 2, 70));
      const bw = (hw * 2 - 0.6) * clamp(0.18 + 0.12 * Math.log10(1 + n), 0.2, 0.9), bh = Math.max(0.14, hpx * 0.56), bx = cx - hw + 0.3, by = (ya + yb) / 2;
      for (let k = 0; k < nd; k++) {
        const fx = r(), fy = r(), fz = r(), ph = r() * TAU;
        if (collapse >= 0.999) continue;
        const dx = cx - hw + 0.3 + fx * (hw * 2 - 0.6) + (REDUCED ? 0 : Math.sin(now * 1.3 + ph) * 0.08), dy = yb + 0.1 + fy * Math.max(0.05, hpx - 0.2) + (REDUCED ? 0 : Math.cos(now * 1.1 + ph) * 0.04);
        D.add(lerp(dx, bx + bw / 2, collapse), lerp(dy, by, collapse), lerp((fz - 0.5) * 1.0, 0, collapse), C.ink, 1 - 0.6 * collapse, 0.75 * (1 - collapse));
      }
      // the shelves (drawn from the left as they slide in)
      if (walls > 0) { G.add(cx - hw + hw * walls, yb, 0, 2 * hw * walls, 0.05, 1.3, C.accent, 0.9); if (b === NBD - 1) G.add(cx - hw + hw * walls, ya, 0, 2 * hw * walls, 0.05, 1.3, C.accent, 0.9); }
      if (collapse > 0.02) {
        const al = collapse * (1 - sortJ), w = bw * collapse;
        B.add(bx + w / 2, by - bh / 2, 0.02, w, bh, C.accent, 1, 0.55 * al);
        if (sortJ > 0.02 && hpx > 0.35) {
          const U = Math.max(Em - DELTA, 0.5), s2 = sig2(U, aOfU(U, 0)), cw = ((hw * 2 - 0.5) / NJM) * 0.5;
          let mx = 0; const v = []; for (let J = 0; J < NJM; J++) { const q = (2 * J + 1) * Math.exp(-((J + 0.5) ** 2) / (2 * s2)); v.push(q); mx = Math.max(mx, q); }
          const sc = clamp(0.3 + (0.7 * Math.log10(1 + n)) / Math.log10(1 + nTop), 0.3, 1);
          for (let J = 0; J < NJM; J++) {
            const h = (hpx - 0.18) * (v[J] / mx) * sortJ * sc, xl = cx - hw + 0.3 + J * cw * 2;
            B.add(xl + cw * 0.42, yb + 0.06, 0.02, cw * 0.8, h, C.ink, 1, 0.85 * sortJ);
            B.add(xl + cw * 1.3, yb + 0.06, 0.02, cw * 0.8, h, C.ink, 0, 0.85 * sortJ);
          }
        }
      }
      const l = this.nLab[b], on = collapse > 0.02 && (hpx > 0.75 || b % 2 === 1);
      l.visible = on; if (on) { l.set(`≈ ${SMALL ? fmtShort(n) : fmtRho(n)}`).position.set(cx + hw + 0.45, by, 0.6); l.material.opacity = collapse; }
    }
    G.end(); D.end(); B.end();
    this.leg.visible = sortJ > 0.5; this.leg.material.opacity = sortJ;
    this.head.set(`${NBD} bins, each ${dE.toFixed(2)} MeV wide`).position.set(cx, Y(Emax) + 1.95, 0.6);
    this.sHead.position.set(cx + hw + 0.45, Y(Emax) + 0.8, 0.6); this.cLab.position.set(cx + hw + 0.45, Y(Math.min(2.4, ELAST * 0.5)), 0.6);
    this.hit.position.set(cx, (Y(ELAST) + Y(Emax)) / 2, 0); this.hit.scale.y = Y(Emax) - Y(ELAST);
    // the cascade: the ball drops from bin to bin, a photon each time, then down the counted levels
    const cs = S.casc, p = cs.path, ct = REDUCED ? 0.01 : now - cs.t0;
    const yOf = (i) => (i >= 0 ? Y(ELAST + (i + 0.5) * dE) : i === -1 ? Y(LEVELS[1]) : Y(0));
    this.ball.visible = this.bglow.visible = ct > 0;
    if (ct > 0) {
      const k = Math.min(Math.floor(ct / HOPT), p.length - 1), f = smooth(0.55, 1, (ct - k * HOPT) / HOPT), done = k >= p.length - 1;
      const i0 = p[k], i1 = p[Math.min(k + 1, p.length - 1)], y = done ? Y(0) : lerp(yOf(i0), yOf(Math.max(i1, -2)), f), x = cx + hw - 0.75;
      this.ball.position.set(x, y + 0.4, 0.75); this.bglow.position.copy(this.ball.position);
      if (!done && f > 0 && cs.emitted <= k && !REDUCED) { cs.emitted = k + 1; this.ph.spawn(this.ball.position, new THREE.Vector3(0.3, 0.45, 1), { speed: 7, life: 1.0, len: 1.6, amp: 0.22 }); }
      if (done && ct > (p.length - 1) * HOPT + 1.4) { newCascade(S); S.casc.t0 = now + 0.3; }
    }
    this.ph.update(dt);
  },
  tip(hit, S) {
    if (!hit) return '';
    if (hit.object === this.ball) return '<b>The nucleus</b><br>It drops from bin to bin, giving off a photon each time.';
    const Y = this.Y, dE = this.dE; if (!Y) return ''; for (let b = 0; b < NBD; b++) { const E1 = ELAST + b * dE; if (hit.point.y >= Y(E1) && hit.point.y < Y(E1 + dE)) return `<b>Bin ${b + 1}: ${E1.toFixed(1)}–${(E1 + dE).toFixed(1)} MeV</b><br>about ${fmtRho(rhoGC(E1 + dE / 2) * dE)} states, held as one block`; }
    return '';
  },
};
export default bins;
