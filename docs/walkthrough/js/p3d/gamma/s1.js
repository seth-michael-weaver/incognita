import { THREE, C, HEX, clamp, lerp, smooth, rng, SMALL, REDUCED, label, dynLabel, glowSprite, hazeColumn, hoop, ball } from '../engine.js?v=414fe9c9';
import { INK, SOFT, FAINT, PHOT, PHOT_TXT, WARM_TXT, A0, Z0, dropWeights, pick, put, ek, _m, _q, _s, _v, _c, Waves } from './common.js?v=414fe9c9';

// ================================================================ step 1: a hot state sheds photons
// A glass column of states, height = energy (ruler at the left). Below 2 MeV a few named levels (rings); above, a crowd of
// grey dots that thickens steeply with energy. The hot state is the orange ball at the start energy. Each photon is a
// yellow wave packet that flies from the ball down to the state it lands on, brighter and thicker in proportion to E³;
// a bead then rolls out into the pile on the right, in the row at the landing height. The pile starts pre-filled with the
// 2D page's weights (Eγ³ · f(Eγ) · density of states below) and grows as photons land; "Emit 100" sends a burst.
const KY = 1.45, Y = (E) => E * KY, EMAX = 9.5, NB = 38, CR = 2.45, PX0 = 3.5, PXMAX = 10.4, CAPMAX = 60;   // the pile stops at PXMAX so its labels fit to its right
const RUNGS = [0, 0.5, 0.9, 1.25, 1.5, 1.75, 1.95];
const TFLY = 1.1, TPH = 0.6;   // a landing takes 1.1 s: 60 % photon flight, 40 % the bead rolling to the pile

const emit = {
  cam: [[7.8, 9.4, 30.5], [3.6, 6.9, 0]],
  build(g, S) {
    this.g = g; this.pickables = [];
    // ---- the column: a faint glass tube that glows more where the states crowd, with the named levels as rings
    const col = hazeColumn(CR, 0, Y(EMAX), C.cool, 2.2, 0.11); g.add(col);
    RUNGS.forEach((e, i) => { const h = hoop(CR, Y(e), i ? 0x8395b8 : 0xaab6cc, i ? 0.04 : 0.07, i ? 0.22 : 0.28); g.add(h); });
    // the crowd: up to 26 dots in every 0.12 MeV slice from 2.1 MeV up (the 2D page's count), scattered through the tube
    this.rows = []; for (let e = 2.1; e < EMAX; e += 0.12) this.rows.push(e);
    const nC = this.rows.length * 26, r = rng(11);
    this.crowd = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.075, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }), nC);
    this.cpos = [];
    this.rows.forEach((e) => { for (let k = 0; k < 26; k++) { const a = r() * Math.PI * 2, rr = (CR - 0.15) * Math.sqrt(r()); this.cpos.push(new THREE.Vector3(rr * Math.cos(a), Y(e + r() * 0.12), rr * Math.sin(a))); } });
    this.crowd.setColorAt(0, _c.set(0)); this.crowd.userData.crowd = true; g.add(this.crowd); this.pickables.push(this.crowd);
    // ---- the energy ruler
    const RX = -CR - 0.85, tk = [new THREE.Vector3(RX, 0, 0), new THREE.Vector3(RX, Y(EMAX), 0)];
    for (let E = 0; E <= 9; E++) { tk.push(new THREE.Vector3(RX - 0.22, Y(E), 0), new THREE.Vector3(RX + 0.22, Y(E), 0)); g.add(put(label(`${E}`, { size: 0.62, anchor: 'right', color: SOFT }), RX - 0.35, Y(E), 0)); }
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(tk), new THREE.LineBasicMaterial({ color: C.soft, transparent: true, opacity: 0.7 })));
    g.add(put(label('energy, MeV', { size: 0.7, anchor: 'center', color: SOFT }), RX, Y(EMAX) + 0.8, 0));
    this.lNamed = put(label('named levels', { size: 0.75, anchor: 'right', color: SOFT }), RX - 1.05, Y(1), 0); g.add(this.lNamed);
    this.lCrowd = put(dynLabel({ size: 0.75, anchor: 'right', color: SOFT }), RX - 1.05, Y(6), 0); this.lCrowd.set('a crowd of states'); g.add(this.lCrowd);
    // ---- the hot state
    this.hot = ball(C.warm, 0.42, 0.9); this.hot.userData.hot = true; this.hotGlow = glowSprite(C.warm, 3.2, 0.55); g.add(this.hot, this.hotGlow); this.pickables.push(this.hot);
    this.lHot = dynLabel({ size: 0.82, anchor: 'right', weight: 600, color: WARM_TXT }); g.add(this.lHot);
    this.hy = Y(S.target.E0 ?? 8);
    // ---- the pile: beads in rows at the landing heights (one draw call), and the beads rolling out to it
    this.pile = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: C.photon, emissiveIntensity: 0.45, roughness: 0.5 }), NB * CAPMAX);
    this.pile.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.pile.setColorAt(0, _c.setHex(C.photon)); this.pile.count = 0; this.pile.frustumCulled = false; this.pile.userData.pile = true; g.add(this.pile); this.pickables.push(this.pile);
    this.rowOf = new Int16Array(NB * CAPMAX);
    this.roll = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(C.photon).multiplyScalar(1.3) }), 64);
    this.roll.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.roll.count = 0; this.roll.frustumCulled = false; g.add(this.roll);
    this.base = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1, 0.06), new THREE.MeshBasicMaterial({ color: C.faint })); g.add(this.base);
    this.guide = new THREE.Mesh(new THREE.BoxGeometry(1, 0.035, 0.035), new THREE.MeshBasicMaterial({ color: C.photon, transparent: true, opacity: 0.4, depthWrite: false })); g.add(this.guide);
    this.lPk = dynLabel({ size: 0.85, anchor: 'left', weight: 600, color: PHOT_TXT }); g.add(this.lPk);
    this.lPile = put(label('where the photons land', { size: 0.78, anchor: 'left', color: SOFT, weight: 600 }), PX0, Y(EMAX) + 0.8, 0); g.add(this.lPile);
    if (!SMALL) {
      this.lSmall = dynLabel({ size: 0.68, anchor: 'left', color: FAINT }); this.lSmall.set('small drops: faint (E³ tiny)'); g.add(this.lSmall);
      this.lBig = dynLabel({ size: 0.68, anchor: 'left', color: FAINT }); this.lBig.set('big drops: bright, but few states to land on'); g.add(this.lBig);
    }
    this.lCap = put(dynLabel({ size: 0.82, anchor: 'center', color: INK, weight: 600 }), 4.2, -1.5, 0); g.add(this.lCap);
    this.waves = new Waves(g, 64);
    this.key = null; this.w = []; this.cnt = []; this.fly = []; this.acc = 0; this.sent = 0;
  },
  enter(S) { this.key = null; },
  reset(E0) {
    this.key = E0; this.w = dropWeights(E0, NB); const wm = Math.max(...this.w);
    const rowGap = (KY * E0) / NB; this.rb = Math.min(0.13, rowGap * 0.42); this.step = this.rb * 2.15; this.cap = Math.min(CAPMAX, Math.floor((PXMAX - PX0) / this.step));
    this.cnt = this.w.map((v) => Math.round((0.45 * this.cap * v) / wm)); this.fly.length = 0; this.waves.clear(); this.sent = 0;
    this.iPk = 0; this.w.forEach((v, i) => { if (v > this.w[this.iPk]) this.iPk = i; });
    // the crowd for this start energy: 26·exp((e − E0)/0.75) dots per slice, at most 26; above the hot state, dimmer
    _q.identity();
    this.rows.forEach((e, ri) => {
      const n = Math.max(1, Math.min(26, Math.round(26 * Math.exp((e - E0) / 0.75))));
      for (let k = 0; k < 26; k++) { const j = ri * 26 + k; this.crowd.setMatrixAt(j, _m.compose(this.cpos[j], _q, _s.setScalar(k < n ? 1 : 0))); this.crowd.setColorAt(j, _c.setHex(C.soft).multiplyScalar(e > E0 ? 0.22 : 0.62)); }
    });
    this.crowd.instanceMatrix.needsUpdate = true; this.crowd.instanceColor.needsUpdate = true;
    // with reduced motion nothing flies: a few photons are shown frozen on their way down instead
    if (REDUCED) { const r = rng(5); for (let k = 0; k < 7; k++) this.launch(E0, r, 0.45 + 0.1 * r()); }
  },
  /** one photon: from the hot state down to the state it lands on */
  launch(E0, r, frozenAt = 0) {
    const i = pick(this.w, r()), Eg = clamp(((i + 0.5) / NB) * E0 + (r() - 0.5) * (E0 / NB), 0.02, E0);
    const a = r() * Math.PI * 2, rr = (CR - 0.5) * Math.sqrt(r()), x1 = rr * Math.cos(a), z1 = rr * Math.sin(a) * 0.6 + 0.6, y1 = Y(E0 - Eg);
    const p0 = _v.set(0, Y(E0), 0), d = new THREE.Vector3(x1, y1 - p0.y, z1), dist = d.length(), wgt = Math.min(1, (Eg / 5) ** 3);
    const T = TFLY * TPH, q = this.waves.spawn(p0, d, { speed: dist / T, life: T + 0.05, len: Math.min(dist * 0.6, 1.1 + 1.6 * wgt), amp: 0.1 + 0.16 * wgt, width: 0.025 + 0.13 * wgt, bright: 0.22 + 0.95 * wgt, head: 0.4 + 0.9 * wgt, age: frozenAt * T });
    if (!frozenAt) this.fly.push({ i, Eg, t: 0, x1, y1, z1, q });
  },
  frame(S, dt) {
    const E0 = clamp(S.target.E0 ?? 8, 3, 9);
    if (this.key !== E0) this.reset(E0);
    // the hot state glides to its height
    this.hy += (Y(E0) - this.hy) * ek(dt, 6); this.hot.position.set(0, this.hy, 0); this.hotGlow.position.copy(this.hot.position);
    this.hotGlow.material.opacity = 0.45 + 0.1 * Math.sin(S.time * 3);
    this.lHot.set(SMALL ? `hot, ${E0.toFixed(1)} MeV` : `hot state, ${E0.toFixed(1)} MeV`).position.set(-CR - 2.2, this.hy, 0);
    this.lCrowd.position.y = E0 >= 5 ? Y(E0 - 1.9) : Y(E0 + 1.6);
    // photons: a trickle, or 45 a second while an "Emit 100" burst lasts
    if (dt > 0) {
      this.acc += dt * (S.emQueue > 0 ? 45 : 3);
      while (this.acc > 1) { this.acc -= 1; if (S.emQueue > 0) { S.emQueue--; this.sent++; } if (this.fly.length > 60) continue; this.launch(E0, Math.random); }
    } else if (S.emQueue > 0) {   // reduced motion: a burst lands at once
      const r = Math.random; for (let k = 0; k < S.emQueue; k++) this.cnt[pick(this.w, r())]++; this.sent += S.emQueue; S.emQueue = 0;
    }
    // the pile's scale: if a row outgrows the space, every row shrinks by the same factor (as on the 2D page)
    const maxC = Math.max(...this.cnt), sc = maxC > this.cap ? this.cap / maxC : 1, rb = this.rb, step = this.step;
    const rowY = (i) => Y(E0 - ((i + 0.5) / NB) * E0);
    // beads in flight: the photon's flight, then the bead rolls out to the end of its row
    let nr = 0; _q.identity();
    for (let k = this.fly.length - 1; k >= 0; k--) {
      const f = this.fly[k]; f.t += dt; const u = f.t / TFLY;
      if (u >= 1) { this.cnt[f.i]++; this.fly.splice(k, 1); continue; }
      if (u < TPH) continue;
      const v = smooth(0, 1, (u - TPH) / (1 - TPH)), slot = Math.min(this.cap - 1, Math.round(this.cnt[f.i] * sc)), sx = PX0 + slot * step, yb = rowY(f.i);
      if (nr < 64) this.roll.setMatrixAt(nr++, _m.compose(_v.set(lerp(f.x1, sx, v), lerp(f.y1, yb, v), lerp(f.z1, 0, v)), _q, _s.setScalar(rb * 1.25)));
    }
    this.roll.count = nr; this.roll.instanceMatrix.needsUpdate = true;
    this.waves.update(dt);
    // the pile itself
    let n = 0;
    for (let i = 0; i < NB; i++) {
      const m = Math.min(this.cap, Math.round(this.cnt[i] * sc)), y = rowY(i), wgt = Math.min(1, ((((i + 0.5) / NB) * E0) / 5) ** 3);
      _c.setHex(C.photon).multiplyScalar(0.7 + 0.4 * wgt);
      for (let k = 0; k < m; k++) { this.pile.setMatrixAt(n, _m.compose(_v.set(PX0 + k * step, y, 0), _q, _s.setScalar(rb))); this.pile.setColorAt(n, _c); this.rowOf[n] = i; n++; }
    }
    this.pile.count = n; this.pile.instanceMatrix.needsUpdate = true; if (this.pile.instanceColor) this.pile.instanceColor.needsUpdate = true;
    this.base.position.set(PX0 - rb - 0.15, Y(E0) / 2, 0); this.base.scale.y = Math.max(0.01, Y(E0));
    // the peak row: a guide from the column, and the words, just clear of the longest row the words sit beside
    const clearX = (y, h) => { let mx = 0; for (let i = 0; i < NB; i++) if (Math.abs(rowY(i) - y) < h) mx = Math.max(mx, Math.min(this.cap, Math.round(this.cnt[i] * sc))); return PX0 + mx * step + 0.35; };
    const iPk = this.iPk, EgPk = ((iPk + 0.5) / NB) * E0, yPk = rowY(iPk);
    this.guide.position.set((CR + PX0 - rb) / 2, yPk, 0); this.guide.scale.x = Math.max(0.01, PX0 - rb - CR - 0.2);
    this.lPk.set(SMALL ? `most ≈ ${EgPk.toFixed(1)} MeV` : `most photons ≈ ${EgPk.toFixed(1)} MeV`).position.set(clearX(yPk, 0.55), yPk, 0.3);
    if (this.lSmall) { const ys = Y(E0) + 0.45, yb = Y(Math.min(1.2, E0 * 0.2)) - 0.55; this.lSmall.position.set(clearX(ys, 0.45), ys, 0); this.lBig.position.set(clearX(yb, 0.45), yb, 0); }
    const busy = S.emQueue > 0 || (this.sent > 0 && this.fly.length > 0);
    this.lCap.set(busy ? `photons sent: ${this.sent}` : 'each photon carries off the energy of its drop', busy ? PHOT_TXT : INK);
  },
  tip(hit, S) {
    if (!hit) return ''; const o = hit.object, E0 = clamp(S.target.E0 ?? 8, 3, 9);
    if (o.userData.hot) return `<b>The hot state, ${E0.toFixed(1)} MeV</b><br>It cools by giving off photons, one drop at a time.`;
    if (o.userData.crowd) return '<b>A crowd of states</b><br>Above about 2 MeV the states are too many to name; there are more and more of them the higher you go.';
    if (o.userData.pile && hit.instanceId != null) { const i = this.rowOf[hit.instanceId], Eg = ((i + 0.5) / NB) * E0; return `<b>Landed at ${(E0 - Eg).toFixed(1)} MeV</b><br>These photons carried about ${Eg.toFixed(1)} MeV each: ${this.cnt[i]} so far.`; }
    return '';
  },
};
export default emit;
