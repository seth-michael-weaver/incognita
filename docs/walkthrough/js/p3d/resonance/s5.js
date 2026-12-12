/* Step 5: the thermal region. The same peaks on a logarithmic energy floor from 0.003 to 300 eV (equal steps are equal
 * factors). Left of the peaks the ground itself rises: the 1/v tails of the resonances (and of a bound level below zero,
 * hanging under the left end). Neutrons (blue) hop leftwards down in energy, each hop the same length on this floor;
 * some are caught on a peak (orange flash, photons), the rest settle at 0.025 eV under the thermal disc, whose area is
 * the cross section there. The yellow bracket on top spans the resonance integral (above 0.5 eV, weighted by 1/E). */
import { THREE, C, clamp, lerp, smooth, TAU, SMALL, REDUCED, label, dynLabel, glowSprite, ball, line, dashed, setLine, Pool, Photons } from '../engine.js?v=3b095466';
import { INK, SOFT, FAINT, PHOT, NEU, EMAX, ETH, ECUT, log10, forestOf, thOf, riOf, sigVis, sigma, fmtB, sd, seedSlow, spawnSlow, PeakSet, floorStrip, put } from './common.js?v=3b095466';

const LO = 0.003, X0 = -14, X1 = 14, L = X1 - X0, LN = Math.log(EMAX / LO), HM = 8.5, ZF = 1.7, ZN = 1.0, TZ = 0.9, NT = 90, HOP = 0.2;
const X = (e) => X0 + (L * Math.log(e / LO)) / LN;
const hOf = (pk) => HM * clamp(log10(Math.max(pk, 1e-6)) / 5, 0, 1);
const _v = new THREE.Vector3(), _d = new THREE.Vector3();

const s5 = {
  cam: SMALL ? [[1.5, 7.2, 33], [-0.6, 2.7, 0]] : [[2.4, 8.8, 38], [0.4, 2.9, 0]],
  build(g) {
    this.fx = []; this.fw = []; this.F = null; this.terrY = new Float32Array(NT + 1);
    this.floor = floorStrip(g, X0 - 0.5, X1 + 0.5, 0, -1.5, ZF);
    const gl = []; for (let p = -2; p <= 2; p++) gl.push(new THREE.Vector3(X(10 ** p), 0.005, -1.5), new THREE.Vector3(X(10 ** p), 0.005, ZF));
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(gl), new THREE.LineBasicMaterial({ color: 0x2b3a5c, transparent: true, opacity: 0.8 })));
    [0.01, 0.1, 1, 10, 100].forEach((e) => g.add(put(label(`${e} eV`, { size: 0.8, anchor: 'center', color: FAINT }), X(e), -0.8, ZF)));
    // the log ruler, as in step 1
    const RX = X0 - 0.9, tk = [new THREE.Vector3(RX, 0, 0), new THREE.Vector3(RX, HM, 0)];
    ['1 b', '10 b', '100 b', '1k b', '10k b', '100k b'].forEach((t, i) => { const y = (HM * i) / 5; tk.push(new THREE.Vector3(RX - 0.22, y, 0), new THREE.Vector3(RX + 0.22, y, 0)); g.add(put(label(t, { size: 0.78, anchor: 'right', color: SOFT }), RX - 0.35, y, 0)); });
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(tk), new THREE.LineBasicMaterial({ color: C.soft, transparent: true, opacity: 0.7 })));
    g.add(put(label(SMALL ? 'capture (log scale)' : 'height: capture cross section, log scale', { size: 0.88, color: SOFT, weight: 600 }), RX - 1.2, HM + 2.2, 0));
    // the ground: built per ladder (draw)
    this.terr = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide })); g.add(this.terr);
    this.terrL = line(Array.from({ length: NT + 1 }, () => [0, 0, TZ]), C.soft, 0.8); this.terrL.frustumCulled = false; g.add(this.terrL);
    this.pk = new PeakSet(g, 460, { n: 14, dz: 0.3, tipR: 0.07 });
    this.bnd = new PeakSet(g, 1, { n: 16, dz: 0.3, tips: false });
    this.bLab = put(dynLabel({ size: 0.82, color: SOFT }), X0 + 0.5, -2.1, ZF); g.add(this.bLab);
    // the resonance integral's bracket
    const yb = HM + 1.15, x0 = X(ECUT);
    g.add(line([[x0, yb, 0], [X1, yb, 0]], C.photon, 0.8), line([[x0, yb - 0.3, 0], [x0, yb + 0.3, 0]], C.photon, 0.8), line([[X1, yb - 0.3, 0], [X1, yb + 0.3, 0]], C.photon, 0.8));
    this.riLab = put(dynLabel({ size: 0.92, anchor: 'center', color: PHOT, weight: 600 }), (x0 + X1) / 2, yb + 0.85, 0); g.add(this.riLab);
    // the thermal point: a disc whose area is the cross section, a small nucleus at its centre
    this.disc = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshBasicMaterial({ color: C.neutron, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }));
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64), new THREE.MeshBasicMaterial({ color: C.neutron, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
    this.nuc = ball(C.warm, 0.14, 0.8); this.nglow = glowSprite(C.warm, 0.9, 0.5);
    this.dline = dashed([[0, 0, 0], [0, 1, 0]], C.neutron, 0.16, 0.12, 0.55); this.dline.frustumCulled = false;
    this.thLab = dynLabel({ size: 0.92, anchor: 'center', color: INK, weight: 600 });
    this.vLab = put(label('1/v', { size: 0.9, anchor: 'center', color: SOFT }), X(0.006), 2, TZ); g.add(this.disc, this.ring, this.nuc, this.nglow, this.dline, this.thLab, this.vLab);
    // the neutrons, captures, captions
    this.balls = new Pool(g, 64, 0.3, true); this.ph = new Photons(g, 30); this.fl = [0, 1, 2, 3].map(() => { const s = glowSprite(C.warm, 2.5, 0); g.add(s); return s; }); this.flK = 0; this.flT = [-9, -9, -9, -9];
    this.c1 = put(dynLabel({ size: 1.0, anchor: 'center', color: INK, weight: 600, serif: true }), -0.6, -3.5, ZF);
    this.c2 = put(label('each hop: one bounce, the same fraction of energy lost', { size: 0.88, anchor: 'center', color: SOFT, serif: true, italic: true }), -0.6, -4.7, ZF);
    g.add(this.c1, this.c2);
    this.pickables = [this.pk.mesh, this.bnd.mesh, this.disc, this.terr];
  },
  enter(S) { S.set('mode', 'thermal'); S.to('ptMix', 1); if (!sd.ns.length) seedSlow(S); },
  yAt(e) { if (e >= 3) return 0; return this.terrY[clamp(Math.round((log10(e / LO) / log10(3 / LO)) * NT), 0, NT)]; },
  draw(F) {
    this.F = F;
    // ground rising toward low energy: the 1/v tails (capped where the peaks take over), as in 2D
    const ty = this.terrY, xs = [], pos = [], col = [], idx = [], cs = new THREE.Color(C.soft);
    for (let i = 0; i <= NT; i++) { const e = LO * Math.pow(10, (i * log10(3 / LO)) / NT); ty[i] = hOf(Math.min(sigma(F.lad, e), e < 1 ? 1e4 : 60)); xs.push(X(e)); }
    const P = (x, y, z, a) => { pos.push(x, y, z); col.push(cs.r, cs.g, cs.b, a); };
    for (let i = 0; i <= NT; i++) { P(xs[i], 0, TZ, 0.03); P(xs[i], ty[i], TZ, 0.17); }
    for (let i = 0; i <= NT; i++) { P(xs[i], ty[i], TZ, 0.16); P(xs[i], ty[i], -TZ, 0.05); }
    for (let f = 0; f < 2; f++) for (let i = 0; i < NT; i++) { const a = f * 2 * (NT + 1) + 2 * i, c = a + 2; idx.push(a, c, a + 1, a + 1, c, c + 1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); geo.setIndex(idx);
    this.terr.geometry.dispose(); this.terr.geometry = geo;
    setLine(this.terrL, xs.map((x, i) => [x, ty[i], TZ]));
    // the peaks, drawn 30x wide on this log floor
    const pk = this.pk; pk.begin(); this.fx.length = this.fw.length = 0;
    F.trees.forEach((t, i) => { const e = t.r.er, x = X(e), ppe = L / LN / e, w = clamp(t.G * ppe * 30, 0.07, 0.58); this.fx[i] = x; this.fw[i] = w; pk.add(x, 0, 0, hOf(t.peak), w, C.cool, { hollow: t.r.l === 1, meta: i }); });
    pk.end();
    // the bound level below zero energy, hanging under the left end
    this.bound = F.lad.filter((r) => r.l === 0 && r.er < 0).pop();
    this.bnd.begin(); if (this.bound) this.bnd.add(X0 + 0.2, 0, 0, 1.6, 0.24, C.cool, { down: true, alpha: 0.6, meta: 'bound' }); this.bnd.end();
    this.bLab.set(this.bound ? (SMALL ? `bound level −${(-this.bound.er).toFixed(1)} eV` : `a bound level at −${(-this.bound.er).toFixed(1)} eV: its tail lifts this end`) : '');
    this.riLab.set(SMALL ? `resonance integral ≈ ${riOf(F).toFixed(0)} b` : `resonance integral above 0.5 eV ≈ ${riOf(F).toFixed(0)} b`);
    const th = thOf(F), xt = X(ETH), y0 = this.yAt(ETH), r = clamp(Math.sqrt(th / 10), 0.15, 2.6), yd = y0 + 1.7 + r;
    this.rD = r; this.disc.position.set(xt, yd, 0); this.disc.scale.setScalar(r); this.ring.position.set(xt, yd, 0.01); this.ring.scale.setScalar(r);
    this.nuc.position.set(xt, yd, 0.05); this.nglow.position.copy(this.nuc.position);
    setLine(this.dline, [[xt, y0 + 0.5, 0], [xt, yd - r, 0]]);
    this.thLab.set(`thermal, 0.025 eV: σ ≈ ${fmtB(th)}`).position.set(Math.max(xt, X0 + (SMALL ? 5.5 : 4.5)), yd + r + 0.75, 0);
    this.vLab.position.y = this.yAt(0.006) + 0.75;
  },
  burst(x) {
    const k = this.flK++ % 4; this.flT[k] = this.t; this.fl[k].position.set(x, 0.6, ZN); _v.set(x, 0.45, ZN);
    const a0 = this.flK * 0.9; for (let j = 0; j < 4; j++) { const a = a0 + (j * TAU) / 4; this.ph.spawn(_v, _d.set(Math.cos(a), Math.abs(Math.sin(a)) * 0.9 + 0.2, 0.4), { speed: 8, life: 1.0, len: 1.4, amp: 0.2 }); }
  },
  frame(S, dt) {
    const F = forestOf(S); if (F !== this.F) this.draw(F);
    this.t = S.time; const xt = X(ETH), yT = this.yAt(ETH);
    // ---- launching: the queue from the button, else one now and then while fewer than four are about
    sd.spawn += dt;
    if (REDUCED) while (sd.queue > 0) { sd.queue--; this.instant(F); }
    if (sd.queue > 0 && sd.spawn > 0.35) { spawnSlow(S); sd.queue--; sd.spawn = 0; } else if (sd.spawn > 2.4 && sd.ns.length < 4) { spawnSlow(S); sd.spawn = 0; }
    const bp = this.balls; bp.begin();
    for (let i = sd.ns.length - 1; i >= 0; i--) {
      const n = sd.ns[i], age = S.time - n.t;
      if (n.st === 'hop') {
        n.u += dt / HOP;
        if (n.u >= 1) {
          n.u = 0; const E = n.E1;
          if (E > ECUT) { const x = X(E), sv = sigVis(F, E, x, this.fx, this.fw); if (sd.r() < sv / (sv + 300)) { n.st = 'caught'; n.t = S.time; sd.down++; this.burst(x); continue; } }
          if (E < 0.035) { n.st = 'thermal'; n.t = S.time; n.dx = (sd.r() - 0.5) * 0.7; sd.reached++; continue; }
          n.E0 = E; n.E1 = E * (0.62 + 0.38 * sd.r());
        }
        const x = lerp(X(n.E0), X(n.E1), n.u), y = lerp(this.yAt(n.E0), this.yAt(n.E1), n.u) + 0.32 + Math.sin(Math.PI * n.u) * 0.7;
        bp.add(x, y, ZN, C.neutron, 1, 1.15);
      } else if (n.st === 'caught') { if (age > 0.9) sd.ns.splice(i, 1); }
      else {
        if (age > 4 && !REDUCED) { sd.ns.splice(i, 1); continue; }
        const f = REDUCED ? 1 : 1 - smooth(3.4, 4, age); bp.add(xt + n.dx + Math.sin(S.time * 7 + n.j) * 0.1, yT + 0.32 + Math.abs(Math.sin(S.time * 9 + n.j)) * 0.12, ZN, C.neutron, f, 1.15);
      }
    }
    bp.end(); this.ph.update(dt);
    this.fl.forEach((s, k) => { const a = S.time - this.flT[k]; const on = a >= 0 && a < 0.9; s.material.opacity = on ? 0.7 * (1 - a / 0.9) : 0; if (on) s.scale.setScalar(1.6 + 3.5 * a); });
    this.nglow.material.opacity = 0.4 + 0.1 * Math.sin(S.time * 3);
    this.c1.set(`caught by a peak on the way down: ${sd.down} · reached thermal: ${sd.reached}`);
  },
  /** reduced motion: one neutron's whole way down at once (the same rules, nothing drawn moving) */
  instant(F) {
    let E = 300;
    for (let k = 0; k < 400; k++) {
      const E1 = E * (0.62 + 0.38 * sd.r());
      if (E1 > ECUT) { const x = X(E1), sv = sigVis(F, E1, x, this.fx, this.fw); if (sd.r() < sv / (sv + 300)) { sd.down++; return; } }
      if (E1 < 0.035) { sd.reached++; if (sd.ns.filter((n) => n.st === 'thermal').length < 6) sd.ns.push({ st: 'thermal', t: 0, dx: (sd.r() - 0.5) * 0.7, j: sd.r() * TAU }); return; }
      E = E1;
    }
  },
  tip(hit) {
    if (!hit || !this.F) return '';
    if (hit.object === this.disc) return `<b>Thermal capture: σ ≈ ${fmtB(thOf(this.F))}</b><br>the disc's area. At 0.025 eV it is the sum of the resonances' tails.`;
    if (hit.object === this.bnd.mesh && this.bound) return `<b>A bound level at −${(-this.bound.er).toFixed(1)} eV</b><br>below zero energy: no neutron can land on it, but its tail still adds to capture at thermal.`;
    if (hit.object === this.terr) return '<b>The 1/v tails</b><br>far below the peaks, capture grows as 1/v: the slower the neutron, the higher the ground.';
    const i = this.pk.metaOf(hit), t = i != null && this.F.trees[i];
    if (t) return `<b>A resonance at ${t.r.er.toFixed(1)} eV</b><br>${t.r.l ? 'p-wave (outlined)' : 's-wave (solid)'} · peak capture ≈ ${fmtB(t.peak)}`;
    return '';
  },
};
export default s5;
