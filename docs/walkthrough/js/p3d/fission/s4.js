import { THREE, C, HEX, clamp, lerp, smooth, rng, SMALL, REDUCED, glowSprite, Pool } from '../engine.js?v=414fe9c9';
import { INK, SOFT, GREEN, WARM_TXT, B_IN, B_OUT, X_IN, GATES, FECONT, Vof, thill, contOpen, put, tag, stat, Terrain, Ribbon, energyAxis } from './common.js?v=414fe9c9';

// ================================================================ step 4: transition states
// The top of the inner hill, magnified (as in the 2D chapter). On the hilltop stands a row of doors facing you, one per
// transition state, each raised on a column to its own height above the 6 MeV top and marked with its spin and parity.
// Each door's lit green gap is how open it is at this energy (Hill-Wheeler, one gate each). The orange dashed line is
// the excitation energy: doors below it are open, doors above it shut. Higher up, thin green lines crowd into the
// continuum. Orange balls (nuclei) fly in from your side to the doors they may use and pass with a chance equal to the
// opening, or bounce back; with one spin and parity picked, only the matching doors are lit and visited.
const LAND4 = { bMin: 0.19, bMax: 0.5, xL: -13, xR: 13, y0: 2 - 1.6 * 6, KY: 1.6, zB: -6, zF: 3, nz: 6, nx: 140, floorV: 0.8, vLo: 1.6, vHi: 7.2, grid: 24 };
const VMIN = 1.6, VMAX = 9.8, GW = 1.8, DH = 1.5, GSP = 2.55, NB = 24, DZ = 0.6;
const GC = new THREE.Color(C.fission);

const gates = {
  cam: [[1.5, 6.2, 34], [0.8, 2.6, 0]],
  build(g, S) {
    this.g = g; const T = (this.T = new Terrain(g, LAND4)); T.update((b) => Vof(b, 1, B_OUT)); const rx = (this.rx = T.X(X_IN));
    energyAxis(g, T, { x: rx - GSP * 3.6 - 1.2, z: DZ, vFrom: 3, vTo: 9.5, step: 0.5, labStep: 1, side: 'left' });
    const gx = (i) => rx + (i - (GATES.length - 1) / 2) * GSP;
    // the doors, facing you
    const post = new THREE.BoxGeometry(0.14, DH, 0.14), lint = new THREE.BoxGeometry(GW + 0.14, 0.14, 0.14), leafG = new THREE.BoxGeometry(1, DH - 0.08, 0.06), gapG = new THREE.PlaneGeometry(1, DH - 0.1), sillG = new THREE.BoxGeometry(GW + 0.5, 0.1, 0.6), pedG = new THREE.BoxGeometry(GW - 0.3, 1, 0.45);
    this.doors = GATES.map(([e, jp], i) => {
      const d = { e, jp, i, grp: put(new THREE.Group(), gx(i), T.Y(B_IN + e), DZ) }; g.add(d.grp);
      d.mFrame = new THREE.MeshStandardMaterial({ color: 0xb8c4da, emissive: C.cool, emissiveIntensity: 0.2, roughness: 0.4, metalness: 0.3, transparent: true });
      d.mLeaf = new THREE.MeshStandardMaterial({ color: 0x3a4b70, emissive: 0x101a30, roughness: 0.5, metalness: 0.2, transparent: true });
      d.mGap = new THREE.MeshBasicMaterial({ color: C.fission, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
      for (const s of [-1, 1]) d.grp.add(put(new THREE.Mesh(post, d.mFrame), (s * GW) / 2, DH / 2, 0));
      d.grp.add(put(new THREE.Mesh(lint, d.mFrame), 0, DH, 0), put(new THREE.Mesh(sillG, d.mFrame), 0, -0.05, 0));
      d.leaves = [-1, 1].map(() => { const m = put(new THREE.Mesh(leafG, d.mLeaf), 0, DH / 2, 0); m.userData.gate = i; d.grp.add(m); return m; });
      d.gap = put(new THREE.Mesh(gapG, d.mGap), 0, DH / 2, -0.02); d.gap.userData.gate = i; d.grp.add(d.gap);
      d.glow = put(glowSprite(C.fission, 2.4, 0), 0, DH / 2, 0.1); d.grp.add(d.glow);
      // a column from the ground up to the door's height
      const ground = T.yAt(T.B(gx(i))), h = T.Y(B_IN + e) - ground;
      if (h > 0.05) { const p = new THREE.Mesh(pedG, new THREE.MeshStandardMaterial({ color: 0x2b3a5a, emissive: C.cool, emissiveIntensity: 0.1, roughness: 0.6, transparent: true })); p.scale.y = h; p.position.set(0, -h / 2 - 0.1, 0); d.grp.add(p); d.ped = p; }
      d.lab = put(stat(jp, { size: 1.05, weight: 700, color: INK }), 0, DH + 0.7, 0); d.grp.add(d.lab);
      return d;
    });
    this.pickables = this.doors.flatMap((d) => [...d.leaves, d.gap]);
    g.add(put(stat('gates: transition states', { size: 0.9, color: GREEN, bg: true }), rx, T.Y(B_IN) - 1.05, DZ + 0.6), put(stat('↑', { size: 0.8, color: GREEN, weight: 700 }), rx, T.Y(B_IN) - 0.3, DZ + 0.6));
    g.add(put(stat(`hilltop ${B_IN.toFixed(1)} MeV`, { size: 0.9, color: SOFT, bg: true }), rx, T.Y(B_IN) - 2.5, LAND4.zF + 0.2));
    // the continuum: thin lines crowding upward, just behind the doors
    const fc = B_IN + FECONT; this.cE = [];
    for (let i = 0; i < 46; i++) { const e = fc + 2.4 * Math.pow(i / 46, 0.7); if (e > VMAX - 0.15) break; this.cE.push(e); }
    const cp = new Float32Array(this.cE.length * 6), cc = new Float32Array(this.cE.length * 6), half = GSP * 3.6;
    this.cE.forEach((e, k) => cp.set([rx - half, T.Y(e), DZ - 0.8, rx + half, T.Y(e), DZ - 0.8], k * 6));
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.BufferAttribute(cp, 3)); cg.setAttribute('color', new THREE.BufferAttribute(cc, 3));
    this.cont = new THREE.LineSegments(cg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); g.add(this.cont);
    g.add(put(stat(SMALL ? 'continuum: a density' : 'continuum of gates: counted as a density', { size: 0.9, color: GREEN, bg: true }), rx, T.Y(fc + 1.85), DZ - 0.8));
    // the excitation energy: a dashed line across, and a faint sheet behind it
    this.sheet = new THREE.Mesh(new THREE.PlaneGeometry(LAND4.xR - LAND4.xL, LAND4.zF - LAND4.zB), new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false }));
    this.sheet.rotation.x = -Math.PI / 2; this.sheet.position.set((LAND4.xL + LAND4.xR) / 2, 0, (LAND4.zB + LAND4.zF) / 2); g.add(this.sheet);
    this.eFront = new Ribbon(60, 0.12, C.warm, { dash: 0.6, gap: 0.4, order: 4 }); g.add(this.eFront.mesh); this.efp = new Float32Array(180);
    this.lE = tag({ size: 0.95, color: WARM_TXT, bg: true, weight: 600, anchor: 'left' }); g.add(this.lE);
    this.lCap = put(tag({ size: 1.1, weight: 600, serif: true, color: INK }), rx, -6.2, LAND4.zF); g.add(this.lCap);
    // nuclei flying in to the doors
    this.pool = new Pool(g, NB, 0.24); this.glows = new Pool(g, NB, 0.45); this.glows.m.material.dispose();
    this.glows.m.material = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending });
    this.balls = []; this.acc = 0; this.r = rng(41);
  },
  enter(S) { S.set('mode', 'gates'); S.to('shellMix', 1); S.to('Bb', B_OUT); S.to('E', 6.5); this.balls.length = 0; this.acc = 0; },
  frame(S, dt) {
    const T = this.T, E = clamp(S.E ?? 6.5, 3, 8), ey = T.Y(clamp(E, VMIN, VMAX)), jp = S.jp || 'all';
    this.sheet.position.y = ey;
    const h = GSP * 3.6; for (let i = 0; i < 60; i++) this.efp.set([lerp(this.rx - h - 1.2, this.rx + h, i / 59), ey, DZ + 0.4], i * 3); this.eFront.set(this.efp);
    this.lE.set(SMALL ? `E = ${E.toFixed(2)} MeV` : `excitation ${E.toFixed(2)} MeV`).position.set(this.rx + GSP * 3.6 + 0.3, ey, DZ + 0.4);
    // the doors open by Hill-Wheeler; the ones not matching the picked spin and parity step back
    let open = 0;
    this.doors.forEach((d) => {
      const Tg = thill(E, B_IN + d.e), ok = jp === 'all' || d.jp === jp, a = ok ? 1 : 0.22; d.T = Tg; d.ok = ok; if (ok) open += Tg;
      const lw = (GW / 2) * (1 - Tg) + 0.02; d.leaves.forEach((m, k) => { m.scale.x = lw; m.position.x = (k ? 1 : -1) * (GW / 2 - lw / 2); });
      d.gap.scale.x = Math.max(0.001, GW * Tg); d.mGap.opacity = (ok ? 0.85 : 0.1) * smooth(0, 0.05, Tg); d.glow.material.opacity = (ok ? 0.4 : 0.06) * Tg;
      d.mFrame.opacity = a; d.mLeaf.opacity = a; if (d.ped) d.ped.material.opacity = 0.35 + 0.65 * a; d.lab.material.opacity = ok ? 1 : 0.3;
    });
    // the continuum: lines light up as the energy reaches them, fading out towards the top
    const cc = this.cont.geometry.attributes.color.array;
    this.cE.forEach((e, k) => { const fade = 1 - smooth(VMAX - 1.2, VMAX - 0.15, e), o = E > e ? 1 : thill(E, e), b = (0.15 + 0.45 * o) * fade; for (const j of [0, 3]) { cc[k * 6 + j] = GC.r * b; cc[k * 6 + j + 1] = GC.g * b; cc[k * 6 + j + 2] = GC.b * b; } });
    this.cont.geometry.attributes.color.needsUpdate = true;
    const cont = contOpen(E), who = jp === 'all' ? 'all gates' : `${jp} gates only`;
    this.lCap.set(`${who}: total opening ${open.toFixed(2)}` + (cont > 0.005 ? ` + ${cont.toFixed(2)} from the continuum` : ''));
    // nuclei: fly in to a matching door; through it (a chance equal to its opening) or back
    const ok = this.doors.filter((d) => d.ok);
    if (dt > 0 && ok.length) { this.acc += dt; while (this.acc > 0.3) { this.acc -= 0.3; if (this.balls.length < NB) { const d = ok[Math.floor(this.r() * ok.length) % ok.length]; this.balls.push({ d, t: 0, xo: (this.r() - 0.5) * 0.8, pass: null }); } } }
    this.pool.begin(); this.glows.begin();
    const Z0 = DZ + 7;
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i]; b.t += dt; const d = b.d, yc = d.grp.position.y + DH / 2, x = d.grp.position.x + b.xo * 0.5; let y = yc, z, a = 1, col = C.warm;
      if (b.t < 1.4) { const u = b.t / 1.4; z = lerp(Z0, DZ + 0.2, u); y = lerp(yc + 1.2, yc, u); a = smooth(0, 0.25, u); }
      else { if (b.pass === null) b.pass = this.r() < (d.ok ? d.T : 0); const v = clamp((b.t - 1.4) / 1.1, 0, 1);
        if (b.pass) { z = lerp(DZ, DZ - 5, v); col = v < 0.3 ? C.fission : C.warm; } else { z = lerp(DZ + 0.2, DZ + 4, smooth(0, 1, v)); y = yc + 1.5 * v; }
        a = 1 - smooth(0.5, 1, v); if (v >= 1) { this.balls.splice(i, 1); continue; } }
      this.pool.add(x, y, z, col, 1, 1.5 * a); this.glows.add(x, y, z, col, 1, 0.8 * a);
    }
    this.pool.end(); this.glows.end();
  },
  tip(hit) {
    if (!hit || hit.object.userData.gate == null) return ''; const d = this.doors[hit.object.userData.gate];
    return `<b>Gate ${d.jp}</b><br>a transition state ${d.e.toFixed(2)} MeV above the hilltop, at ${(B_IN + d.e).toFixed(2)} MeV<br>open now: ${(d.T ?? 0).toFixed(2)}` + (d.ok ? '' : '<br><i>not this nucleus’s spin and parity</i>');
  },
};
export default gates;
