import { THREE, C, clamp, smooth, rng, SMALL, REDUCED, label, dynLabel, glowSprite, ball } from '../engine.js?v=3b095466';
import { INK, SOFT, FAINT, WARM_TXT, PHOT_TXT, ACC, ACC_TXT, LV, ECONT, walk, put, LY, LYT, HW, DEP, seatOf, buildLadder, ladderTip, Waves, _v } from './common.js?v=3b095466';

// ================================================================ step 4: gamma cascades
// The ladder stands like a tower: the upper half is the bins (glass slabs of light, states too dense to list), the lower
// half the twelve named levels, stretched so they can be read (solid rung parity +, hollow rung −; the isomer blue-violet).
// "Drop a cascade" sends the orange ball (the nucleus) down from the top, one drop at a time; at every drop a photon (a
// yellow wave packet, brighter for a bigger drop) flies off carrying that energy. The route stays as an orange trail;
// the last few routes stay faint, so you see the top part change every time while the endings repeat a few paths.
// Walk and drop handler are the 2D page's; a new cascade starts by itself a moment after the last one has ended.
const HOP = 0.4, RB = 0.34;
const lab = (pt) => (pt.lv !== undefined ? LV[pt.lv].name : `${pt.E.toFixed(2)} MeV`);

function route(p) {   // the curves of one cascade: a gentle arc towards the viewer for every drop
  const cp = new THREE.CurvePath(), hops = [];
  for (let i = 0; i < p.length - 1; i++) {
    const A = seatOf(p[i], i, RB), B = seatOf(p[i + 1], i + 1, RB), M = A.clone().add(B).multiplyScalar(0.5); M.z += 0.9; M.x += 0.25 * Math.sign(B.x - A.x || 1);
    const c = new THREE.QuadraticBezierCurve3(A, M, B); cp.add(c); hops.push(c);
  }
  return { cp, hops };
}

const cascade = {
  cam: [[3.2, 12.6, 33.5], [-1.2, 6.9, 0]],
  build(g, S) {
    this.L = buildLadder(g); this.pickables = [...this.L.pick];
    const LX = -HW - 0.55, side = (t, E, col = SOFT, w = 500, sz = 0.72) => g.add(put(label(t, { size: sz, anchor: 'right', color: col, weight: w }), LX, LY(E), DEP / 2));
    side('ground state', 0, INK, 600); side(SMALL ? 'isomer' : 'isomer: long-lived', 0.4, ACC_TXT, 700);
    if (!SMALL) { side('measured branching ratios', 1.2); side('one photon at a time', 3.6); }
    side('bins: too dense to list', 5.5);
    // parity key, top right: a small solid rung and a small hollow one
    const ky = LYT + 1.55, kx = HW - 0.4;
    const sol = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 0.6), new THREE.MeshStandardMaterial({ color: 0x7d8aa6, emissive: 0x7d8aa6, emissiveIntensity: 0.25, roughness: 0.75 })); sol.position.set(kx, ky, 0); sol.rotation.x = 0.95; g.add(sol);   // tipped towards you, so solid and hollow read apart
    g.add(put(label('parity +', { size: 0.66, anchor: 'left', color: SOFT }), kx + 0.75, ky, 0));
    const hm = new THREE.MeshStandardMaterial({ color: 0x7d8aa6, emissive: 0x7d8aa6, emissiveIntensity: 0.3, roughness: 0.6 });   // a small hollow frame, like the − rungs
    const hk = new THREE.Group(); hk.position.set(kx, ky - 0.85, 0); hk.rotation.x = 0.95; g.add(hk);
    [[0, 0.25, 1.1, 0.1], [0, -0.25, 1.1, 0.1], [-0.5, 0, 0.1, 0.6], [0.5, 0, 0.1, 0.6]].forEach(([x, z, sx, sz]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.11, sz), hm); m.position.set(x, 0, z); hk.add(m); });
    g.add(put(label('parity −', { size: 0.66, anchor: 'left', color: SOFT }), kx + 0.75, ky - 0.85, 0));
    // the moving parts
    this.trails = new THREE.Group(); g.add(this.trails);
    this.mAct = new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0.9, depthWrite: false });
    this.mOld = new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0.2, depthWrite: false });
    this.ball = ball(C.warm, RB, 0.8); this.ball.userData.ball = true; this.glow = glowSprite(C.warm, 2.4, 0.45); this.end = glowSprite(C.warm, 3.6, 0); g.add(this.ball, this.glow, this.end); this.pickables.push(this.ball);
    this.waves = new Waves(g, 16);
    this.tags = [0, 1, 2].map(() => { const l = dynLabel({ size: 0.68, anchor: 'left', weight: 600, color: PHOT_TXT }); l.visible = false; g.add(l); return l; }); this.tq = [];
    this.cap = put(dynLabel({ size: 0.85, anchor: 'center', weight: 600, color: INK }), 0.6, -1.55, DEP / 2); this.led = put(dynLabel({ size: 0.72, anchor: 'center', color: PHOT_TXT }), 0.6, -2.6, DEP / 2); g.add(this.cap, this.led);
    this.key = ''; this.cur = null;
  },
  enter(S) { if (!S.paths.length) { const r = rng(3); S.paths.push({ p: walk(6.5, 5, r), t0: S.time }); } },   // the 2D page's first cascade
  rebuild(S) {
    this.trails.children.forEach((m) => m.geometry.dispose()); this.trails.clear();
    S.paths.forEach((P, n) => {
      if (!P.r) P.r = route(P.p);
      const last = n === S.paths.length - 1, segs = 24 * Math.max(1, P.r.hops.length);
      const m = new THREE.Mesh(new THREE.TubeGeometry(P.r.cp, segs, last ? 0.085 : 0.045, 8), last ? this.mAct : this.mOld);
      m.position.z = last ? 0 : -0.12 * (S.paths.length - 1 - n); this.trails.add(m); if (last) { this.act = m; this.segs = segs; }
    });
    const P = S.paths[S.paths.length - 1]; this.cur = P; this.em = 0; this.tq.length = 0; this.waves.clear();
    const lens = P.r.cp.getCurveLengths(); this.lens = lens; this.total = lens[lens.length - 1] || 1;
  },
  frame(S, dt) {
    if (!S.paths.length) this.enter(S);
    const key = S.paths.map((P) => P.t0).join('|') + S.paths.length;
    if (key !== this.key) { this.key = key; this.rebuild(S); }
    const P = this.cur, p = P.p, hops = P.r.hops, n = hops.length, age = REDUCED ? 1e6 : Math.max(0, S.time - P.t0), k = Math.min(n, Math.floor(age / HOP)), u = k < n ? (age - k * HOP) / HOP : 1;
    // a new cascade by itself, a moment after this one has ended (the 2D page drops one every 4.5 s)
    S.autoDrop += dt; if (S.autoDrop > 4.5 && age > n * HOP + 1.2 && dt > 0) S.handlers.drop();
    // the trail so far
    const done = k >= n, f = done ? 1 : ((k ? this.lens[k - 1] : 0) + smooth(0, 1, u) * (this.lens[k] - (k ? this.lens[k - 1] : 0))) / this.total;
    this.act.geometry.setDrawRange(0, Math.floor(f * this.segs) * 8 * 6);
    // the ball
    if (done) this.ball.position.copy(seatOf(p[n], n, RB)); else hops[k].getPoint(smooth(0, 1, u), this.ball.position);
    this.glow.position.copy(this.ball.position); this.glow.material.opacity = 0.35 + 0.08 * Math.sin(S.time * 3);
    const endIso = p[n].lv !== undefined && LV[p[n].lv].iso;
    this.end.position.copy(seatOf(p[n], n, RB)); this.end.material.color.setHex(endIso ? C.accent : C.warm); this.end.material.opacity = done ? 0.55 : 0;
    this.ball.material.color.setHex(done && endIso ? C.accent : C.warm); this.ball.material.emissive.setHex(done && endIso ? C.accent : C.warm);
    // a photon at the start of each drop, carrying the energy of that drop. It flies out to the right, past the level
    // names; its energy appears just beyond them (TX), at the height where it left, so tags never sit on the names.
    const PD = this.pd || (this.pd = new THREE.Vector3(1, 0, 0.35).normalize()), PS = 11, TX = HW + 3.9;
    const launch = (i, frozen) => {
      const Eg = p[i].E - p[i + 1].E, w = Math.min(1, (Eg / 4) ** 3), p0 = seatOf(p[i], i, RB), tx = (TX - p0.x) / (PS * PD.x);
      this.waves.spawn(p0, PD, { speed: PS, life: 1.25, len: 1.2 + 1.3 * w, width: 0.045 + 0.14 * w, bright: 0.4 + 0.85 * w, amp: 0.12 + 0.16 * w, head: 0.5 + 0.8 * w, age: frozen ? 0.75 : 0 });
      const at = p0.clone().addScaledVector(PD, PS * tx); at.y += 0.42;
      this.tq.push({ t0: S.time - (frozen ? 0.75 : 0), tx, at, txt: `${Eg.toFixed(2)} MeV`, frozen });
    };
    if (REDUCED) { if (this.em < n) { for (let i = Math.max(0, n - 3); i < n; i++) launch(i, true); this.em = n; } }
    else while (this.em < Math.min(n, k + 1) && this.em <= k) { if (this.em >= k - 1) launch(this.em, false); this.em++; }
    this.waves.update(dt);
    this.tq = this.tq.filter((q) => q.frozen || S.time - q.t0 < q.tx + 1.4);
    // newest first; a tag that would sit on a newer one (closer than a line) is left out
    const ys = []; let li = 0;
    for (let j = this.tq.length - 1; j >= 0 && li < this.tags.length; j--) {
      const q = this.tq[j], a = q.frozen ? 1 : S.time - q.t0 - q.tx; if (a < 0) continue;
      if (ys.some((y) => Math.abs(y - q.at.y) < 0.8)) continue; ys.push(q.at.y);
      const l = this.tags[li++]; l.visible = true; l.set(q.txt).position.copy(q.at);
      l.material.opacity = q.frozen ? 1 : smooth(0, 0.12, a) * (1 - smooth(1.0, 1.4, a));
    }
    for (; li < this.tags.length; li++) this.tags[li].visible = false;
    // words
    const shown = done ? n : k, carried = p[0].E - p[shown].E;
    let cap, col = INK;
    if (done) { cap = `ends on the ${endIso ? 'isomer (11/2−)' : 'ground state'} after ${n} photon${n > 1 ? 's' : ''}`; col = endIso ? ACC_TXT : INK; }
    else if (p[k].E > ECONT) { cap = 'through the bins: each drop is drawn at random'; col = WARM_TXT; }
    else { cap = 'named levels: the measured branching ratios decide'; col = WARM_TXT; }
    this.cap.set(cap, col);
    this.led.set(shown === 0 ? `starts at ${p[0].E.toFixed(2)} MeV` : `${shown} photon${shown > 1 ? 's' : ''}: ${carried.toFixed(2)} of ${p[0].E.toFixed(2)} MeV carried off` + (done && endIso ? '; the rest stays in the isomer' : ''));
  },
  tip(hit, S) {
    if (!hit) return '';
    if (hit.object.userData.ball) { const P = this.cur; return `<b>The nucleus</b><br>This cascade started at ${P.p[0].E.toFixed(2)} MeV with spin ${P.p[0].j2}/2.`; }
    return ladderTip(hit);
  },
};
export default cascade;
