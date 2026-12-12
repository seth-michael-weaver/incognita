import { THREE, camera, C, HEX, clamp, lerp, smooth, rng, SMALL, REDUCED, label, dynLabel, glowSprite, ball, line, dashed, arrow, Photons } from '../engine.js?v=1c56e83d';
import { BR, ECONT, FAINT, INK, LV, SN_SHOW, SOFT, _m, _q, _s, _v, put } from './common.js?v=1c56e83d';

// ================================================================ step 3: energy levels, and dropping down
// The levels of iron-56 as glowing shelves in a tall room facing you: height is energy (read it on the ruler at the left),
// and each shelf sits in the column of its spin J (labels under the floor), so no two labels collide and a hop that changes
// spin visibly moves sideways. The floor is the ground state. Above 4.9 MeV the levels crowd into a continuum; the blue
// glass ceiling at 11.2 MeV is S_n.
// "Excite the nucleus" lifts the orange ball to the top level (5.12 MeV). At each level the ways down fan out towards you,
// their width and % the measured branching ratios; a highlight flickers between them and settles on the one chance picks;
// the ball hops down it and a photon (yellow wave packet) flies off carrying the energy difference. The ledger under the
// floor adds the photons up: they always sum to the energy put in. Earlier routes stay as faint orange trails.
const KL = 1.3, YL = (E) => E * KL, COLW = SMALL ? 4.2 : 3.8, SHW = 1.6, X0 = -1.5, X1 = 4 * COLW + 1.7, XC = 2 * COLW, R_BALL = 0.42;
const spinOf = (i) => parseInt(LV[i][1], 10);
const colX = (i) => spinOf(i) * COLW;
const seat = (i) => new THREE.Vector3(colX(i), YL(LV[i][0]) + R_BALL, 0);   // where the ball sits on level i
const supJ = (jp) => jp.replace('+', '⁺').replace('−', '⁻');
const f2 = (E) => E.toFixed(2), f3 = (x) => (Math.round(x * 1000) / 1000).toFixed(3);
const gam = (a, b) => LV[a][0] - LV[b][0];
const RISE = 1.4, FALL = 0.8, CH1 = 0.75, CHN = 1.7, GROW = 0.35;
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five'];

// a hop arcs over (and towards you); each further branch out of a level arcs wider, so the fan spreads in depth
function hopCurve(a, b, bi) {
  const A = seat(a), B = seat(b), M = A.clone().add(B).multiplyScalar(0.5), dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy) || 1;
  let px = -dy / L, py = dx / L; if (Math.abs(dx) > 0.5 ? py < 0 : px < 0) { px = -px; py = -py; }
  const side = 0.3 + 0.55 * bi; M.x += px * side; M.y += py * side + 0.25; M.z += 1.3 + 1.0 * bi;
  return new THREE.QuadraticBezierCurve3(A, M, B);
}
// the timetable of one excitation: rise, then for each hop a moment to choose and a fall
// The chapter's drop handler seeds its generator with consecutive numbers, so its first draw barely moves between presses
// and the first hop came out the same almost every time. Each excitation here re-draws its route once, from the same
// measured odds (BR), with a well-mixed seed; the route then stays fixed for that excitation.
let ROLLS = 0;
function reroll(d) {
  let a = Math.imul(++ROLLS, 0x9e3779b9) >>> 0;   // mulberry32
  const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const path = [d.path[0]];
  while (path[path.length - 1] !== 0 && path.length < 12) { const br = BR[path[path.length - 1]] || [[0, 1]]; let u = r(), to = br[br.length - 1][0]; for (const [k, p] of br) { if (u < p) { to = k; break; } u -= p; } path.push(to); }
  d.path = path;
}
function plan(d) {
  if (d._s3) return d._s3;
  reroll(d); let t = RISE; const hops = [];
  for (let k = 0; k < d.path.length - 1; k++) {
    const a = d.path[k], b = d.path[k + 1], br = BR[a] || [[0, 1]], bi = Math.max(0, br.findIndex(([x]) => x === b)), ch = br.length > 1 ? CHN : CH1;
    hops.push({ a, b, bi, br, pr: br[bi] ? br[bi][1] : 1, t0: t, ch, t1: t + ch + FALL, curve: hopCurve(a, b, bi) }); t += ch + FALL;
  }
  return (d._s3 = { hops, end: t, emitted: 0 });
}
function phase(P, age) {
  if (age < RISE) return { ph: 'rise', u: age / RISE, k: -1 };
  for (let k = 0; k < P.hops.length; k++) { const h = P.hops[k]; if (age < h.t1) { const l = age - h.t0; return l < h.ch ? { ph: 'choose', k, l } : { ph: 'fall', k, l, u: (l - h.ch) / FALL }; } }
  return { ph: 'done', k: P.hops.length, l: age - P.end };
}
const bounce = (l) => (l < 0 ? 0 : 0.32 * Math.exp(-l * 7) * Math.abs(Math.sin(l * 13)));

const levels = {
  // phones: straight on and a little closer (the page pulls a portrait camera far back), so the level labels stay legible
  cam: SMALL ? [[XC, 7.4, 25.5], [XC, 5.3, 0]] : [[11, 8.6, 30], [XC - 0.2, 5.5, 0]],
  build(g) {
    this.g = g; this.pickables = []; this.geo = new Map();
    // --- the room: a faint back wall with a line at every MeV, and the ruler
    const gl = []; for (let E = 0; E <= 12; E++) gl.push(new THREE.Vector3(-2.7, YL(E), -0.8), new THREE.Vector3(X1, YL(E), -0.8));   // just behind the shelves, so each reads against its own MeV line
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(gl), new THREE.LineBasicMaterial({ color: 0x232d44 })));
    const RX = -2.7, tk = [new THREE.Vector3(RX, 0, 0), new THREE.Vector3(RX, YL(12), 0)];
    for (let E = 0; E <= 12; E++) { tk.push(new THREE.Vector3(RX - 0.25, YL(E), 0), new THREE.Vector3(RX + 0.25, YL(E), 0)); if (E < 12) g.add(put(label(`${E}`, { size: 0.62, anchor: 'right', color: SOFT }), RX - 0.4, YL(E), 0)); }
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(tk), new THREE.LineBasicMaterial({ color: C.soft, transparent: true, opacity: 0.7 })));
    g.add(put(label('energy, MeV', { size: 0.66, anchor: 'center', color: SOFT }), RX, YL(12) + 0.7, 0));
    // --- the ground state: the floor
    const floor = new THREE.Mesh(new THREE.BoxGeometry(X1 - X0, 0.3, 3.4), new THREE.MeshStandardMaterial({ color: 0x1c2538, emissive: C.cool, emissiveIntensity: 0.06, roughness: 0.35, metalness: 0.3 }));
    floor.position.set((X0 + X1) / 2, -0.15, 0); floor.userData.lv = 0; g.add(floor); this.pickables.push(floor);
    this.floorEdge = new THREE.Mesh(new THREE.BoxGeometry(X1 - X0, 0.06, 0.06), new THREE.MeshBasicMaterial({ color: new THREE.Color(C.cool).multiplyScalar(1.1) }));
    this.floorEdge.position.set((X0 + X1) / 2, 0, 1.7); g.add(this.floorEdge);
    g.add(put(label('0⁺', { size: 0.86, anchor: 'right', color: INK, weight: 600 }), -SHW / 2 - 0.25, 0.25, 0.4));
    g.add(put(label('ground state', { size: 0.8, anchor: 'right', color: INK, weight: 600 }), X1 - 0.3, 0.55, 1.2));
    const pad = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.68, 48), new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
    pad.rotation.x = -Math.PI / 2; pad.position.set(0, 0.02, 0); g.add(pad);
    // the spin of each column, under the floor
    for (let J = 0; J <= 4; J++) g.add(put(label(`spin ${J}`, { size: 0.72, anchor: 'center', color: SOFT }), J * COLW, -0.8, 1.2));
    // --- the measured levels: a glass shelf with a glowing front edge (the "line"), spin-parity at its left, energy at its right
    this.shelf = [floor]; this.edge = [this.floorEdge]; this.lvLab = []; this.lvO = [1];
    const sg = new THREE.BoxGeometry(SHW, 0.14, 1.5), eg = new THREE.BoxGeometry(SHW, 0.055, 0.055);
    for (let i = 1; i < LV.length; i++) {
      const [E, jp] = LV[i], x = colX(i), y = YL(E);
      const m = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: 0x24324f, emissive: C.cool, emissiveIntensity: 0.14, roughness: 0.25, metalness: 0.2, transparent: true, opacity: 0.85 }));
      m.position.set(x, y - 0.07, 0); m.userData.lv = i; g.add(m); this.shelf[i] = m; this.pickables.push(m);
      const e = new THREE.Mesh(eg, new THREE.MeshBasicMaterial({ color: new THREE.Color(C.cool) })); e.position.set(x, y, 0.75); g.add(e); this.edge[i] = e;
      const lj = put(label(supJ(jp), { size: 0.86, anchor: 'right', color: INK, weight: 600 }), x - SHW / 2 - 0.12, y + 0.08, 0.6), le = put(label(f2(E), { size: 0.7, anchor: 'left', color: SOFT }), x + SHW / 2 + 0.1, y + 0.06, 0.6);
      g.add(lj, le); this.lvLab[i] = [lj, le]; this.lvO[i] = 1;
    }
    // --- the continuum: thin levels, more and more of them the higher you go, in the same spin columns
    const nC = SMALL ? 150 : 260, r = rng(56), T = 1.25, span = SN_SHOW - ECONT, eMax = Math.exp(span / T) - 1;
    const chip = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 0.025, 0.7), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }), nC);
    const cc = new THREE.Color();
    for (let k = 0; k < nC; k++) {
      const E = ECONT + T * Math.log(1 + r() * eMax), J = Math.min(4, Math.floor(r() * 5)), t = (E - ECONT) / span;
      _v.set(J * COLW + (r() - 0.5) * 0.6, YL(E), (r() - 0.5) * 0.5); chip.setMatrixAt(k, _m.compose(_v, _q.identity(), _s.set(0.8 + 0.4 * r(), 1, 1)));
      chip.setColorAt(k, cc.set(C.cool).multiplyScalar(0.02 + 0.042 * t));
    }
    chip.userData.cont = true; g.add(chip); this.chip = chip; this.pickables.push(chip);
    g.add(put(label('continuum: too many levels to list', { size: 0.85, anchor: 'center', color: SOFT }), XC, YL(8.5), 1.9));
    // --- S_n: a faint blue glass ceiling with a dashed edge
    const ys = YL(SN_SHOW);
    this.ceil = new THREE.Mesh(new THREE.BoxGeometry(X1 - X0 + 1.2, 0.04, 3.4), new THREE.MeshBasicMaterial({ color: C.neutron, transparent: true, opacity: 0.06, depthWrite: false }));
    this.ceil.position.set((X0 + X1) / 2 - 0.6, ys, 0); this.ceil.userData.sn = true; g.add(this.ceil); this.pickables.push(this.ceil);
    g.add(dashed([[-2.7, ys, 1.7], [X1, ys, 1.7]], C.neutron, 0.5, 0.35));
    g.add(put(label(`Sₙ ≈ ${SN_SHOW} MeV: above this line a neutron can leave`, { size: 0.82, anchor: 'center', color: HEX(C.neutron), weight: 600 }), XC, ys + (SMALL ? -0.75 : 0.75), 1.7));   // on phones the chapter bar covers the very top
    // --- the moving parts
    this.fan = new THREE.Group(); this.trails = new THREE.Group(); g.add(this.fan, this.trails);
    this.fanMat = [0, 1, 2].map(() => new THREE.MeshBasicMaterial({ color: 0xffe6cc, transparent: true, opacity: 0, depthWrite: false }));
    this.fanLab = [0, 1, 2].map(() => { const l = dynLabel({ size: 0.82, anchor: 'center', weight: 700, color: '#ffd9b0' }); l.renderOrder = 8; l.visible = false; g.add(l); return l; });
    this.fanPill = this.fanLab.map(() => { const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: pillTex(), color: 0x0b1222, transparent: true, opacity: 0, depthWrite: false, fog: false })); p.renderOrder = 7; p.visible = false; g.add(p); return p; });
    this.trMat = { act: new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0.85, depthWrite: false }), old: new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0.22, depthWrite: false }) };
    this.tags = [0, 1, 2, 3, 4, 5].map(() => { const l = dynLabel({ size: 0.6, anchor: 'left', weight: 600, color: HEX(C.photon) }); l.visible = false; g.add(l); return l; });
    this.ball = ball(C.warm, R_BALL, 0.75); this.ball.userData.ball = true; this.pickables.push(this.ball);
    this.glow = glowSprite(C.warm, 1.9, 0.4); this.flash = glowSprite(C.warm, 6, 0); this.yflash = glowSprite(C.photon, 2.4, 0);
    this.ripple = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 48), new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
    this.ripple.rotation.x = -Math.PI / 2;
    this.lift = arrow(C.warm, 0.1); this.lift.mat.opacity = 0; this.lift.mat.depthWrite = false;
    this.liftLab = dynLabel({ size: 0.8, anchor: 'right', weight: 700, color: HEX(C.warm) }); this.liftLab.visible = false;
    g.add(this.ball, this.glow, this.flash, this.yflash, this.ripple, this.lift, this.liftLab);
    this.ph = new Photons(g, 12); this.phq = []; this.phl = [0, 1, 2].map(() => { const l = dynLabel({ size: 0.82, anchor: 'left', weight: 700, color: HEX(C.photon) }); l.visible = false; g.add(l); return l; });
    // --- the running caption and the photon ledger, under the floor
    this.cap = put(dynLabel({ size: 0.95, anchor: 'center', weight: 600, color: INK }), XC, -2.05, 1.2); this.ledger = put(dynLabel({ size: 0.72, anchor: 'center', weight: 600, color: HEX(C.photon) }), XC, -3.15, 1.2);
    g.add(this.cap, this.ledger);
    this.fanFor = this.trFor = null; this.fanK = -2; this.trKey = '';
  },
  enter(S) { const d = S.drops[S.drops.length - 1]; if (!d || S.time - d.t0 > plan(d).end + 1.5) S.handlers.drop(); },
  tube(curve, r, kind) {   // tube geometries are few and reused (one per hop and thickness)
    const k = `${kind}:${curve.v0.x},${curve.v0.y},${curve.v2.x},${curve.v2.y},${curve.v1.z}:${r}`;
    let g = this.geo.get(k); if (!g) { g = new THREE.TubeGeometry(curve, 40, r, 10); this.geo.set(k, g); }
    return kind === 'act' ? g.clone() : g;   // the active trail grows by draw range, so it needs its own copy
  },
  frame(S, dt) {
    const now = S.time, d = S.drops[S.drops.length - 1];
    this.ph.update(dt); this.updPhotons(now);
    this.chip.material.opacity = 0.8 + 0.12 * Math.sin(now * 0.9);
    if (!d) return;
    const P = plan(d), age = REDUCED ? 1e6 : Math.max(0, now - d.t0), st = phase(P, age), top = d.path[0], H = P.hops;
    // ---------------- trails: older routes faint, this one drawn as far as the ball has got
    const tkey = S.drops.map((x) => x.t0 + ':' + x.path.join('')).join('|');
    if (tkey !== this.trKey || this.trFor !== d) {
      this.trKey = tkey; this.trFor = d; this.trails.children.forEach((m) => { if (m.userData.own) m.geometry.dispose(); }); this.trails.clear(); this.act = [];
      S.drops.forEach((x, n) => {
        const Px = plan(x);
        Px.hops.forEach((h) => {
          if (x === d) { const m = new THREE.Mesh(this.tube(h.curve, 0.085, 'act'), this.trMat.act); m.userData.own = true; m.geometry.setDrawRange(0, 0); this.trails.add(m); this.act.push(m); }
          else { const m = new THREE.Mesh(this.tube(h.curve, 0.045, 'old'), this.trMat.old); m.position.z = -0.12 * (S.drops.length - 1 - n); this.trails.add(m); }
        });
      });
    }
    this.act.forEach((m, k) => {
      const f = k < st.k ? 1 : k === st.k && st.ph === 'fall' ? smoothFall(st.u) : 0;
      m.geometry.setDrawRange(0, Math.floor(f * 40) * 10 * 6);
    });
    // ---------------- the fan of ways down from the current level
    const fk = st.ph === 'choose' || st.ph === 'fall' ? st.k : -1;
    if (this.fanFor !== d || this.fanK !== fk) {
      this.fanFor = d; this.fanK = fk; this.fan.clear(); this.fanT = []; this.pickables.length = 0; this.pickables.push(...this.shelf, this.chip, this.ceil, this.ball);
      this.fanLab.forEach((l, i) => (l.visible = this.fanPill[i].visible = false));
      // where each % label goes: the point along its path (30-80 %) whose label box, as seen on screen from the current
      // camera, overlaps the fewest level labels, shelves and % labels already placed; ties go to the point nearest 64 %
      this.fan.updateMatrixWorld(true); camera.updateMatrixWorld();
      const pv = new THREE.Vector3(), scr = (x0, x1, y0, y1, z) => { let r = [Infinity, -Infinity, Infinity, -Infinity];
        for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) { pv.set(x, y, z).applyMatrix4(this.fan.matrixWorld).project(camera); pv.x *= camera.aspect;
          r = [Math.min(r[0], pv.x), Math.max(r[1], pv.x), Math.min(r[2], pv.y), Math.max(r[3], pv.y)]; } return r; };
      const boxes = [];
      for (let i = 1; i < LV.length; i++) { const x = colX(i), y = YL(LV[i][0]);
        boxes.push(scr(x - SHW / 2 - 1.1, x - SHW / 2 - 0.05, y - 0.4, y + 0.55, 0.6), scr(x - SHW / 2, x + SHW / 2, y - 0.3, y + 0.3, 0), scr(x + SHW / 2 + 0.05, x + SHW / 2 + 1.75, y - 0.4, y + 0.5, 0.6)); }
      const ovl = (a, b) => Math.max(0, Math.min(a[1], b[1]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[2], b[2]));
      const spot = (c) => { let best = null, bp = Infinity;
        for (let t = 0.22; t <= 0.861; t += 0.02) { const q = c.getPointAt(t), x = q.x + 0.15, y = q.y + 0.45, r = scr(x - 0.8, x + 0.8, y - 0.42, y + 0.42, q.z + 0.9);
          const pen = boxes.reduce((s2, b2) => s2 + ovl(r, b2), 0) + Math.abs(t - 0.64) * 1e-4;
          if (pen < bp) { bp = pen; best = { q, r }; } }
        boxes.push(best.r); return best.q; };
      if (fk >= 0) H[fk].br.forEach(([t, pr], bi) => {
        if (bi > 2) return; const c = hopCurve(H[fk].a, t, bi), m = new THREE.Mesh(this.tube(c, 0.05 + 0.24 * pr, 'fan'), this.fanMat[bi]);
        m.userData.br = { a: H[fk].a, b: t, pr }; this.fan.add(m); this.fanT.push(m); this.pickables.push(m);
        const mp = spot(c), l = this.fanLab[bi]; l.set(`${Math.round(pr * 100)}%`); l.userData.n = `${Math.round(pr * 100)}%`.length; l.position.set(mp.x + 0.15, mp.y + 0.45, mp.z + 0.9); l.visible = true;   // in front of the level labels
      });
    }
    let pickIdx = -1, lockAt = 1;
    if (fk >= 0) {
      const h = H[fk], nb = Math.min(3, h.br.length), l = st.l, grow = smooth(0, GROW, l);
      // a highlight flickers between the ways down, slowing, and settles on the one chance picks
      if (nb > 1) { const rs = GROW + 0.05, re = h.ch - 0.35, u = clamp((l - rs) / (re - rs), 0, 1), M = 2 * nb + 2, s = Math.floor((1 - Math.pow(1 - u, 2.2)) * M); pickIdx = (((h.bi - (M - s)) % nb) + nb) % nb; lockAt = re; }
      else { pickIdx = 0; lockAt = GROW; }
      const locked = st.ph === 'fall' || l >= lockAt, fadeFall = st.ph === 'fall' ? smooth(0.2, 1, st.u) : 0;
      this.fanT.forEach((m, bi) => {
        const ch = bi === h.bi, hi = bi === pickIdx;
        const o = locked ? (ch ? 0.85 * (1 - fadeFall) : 0.12 * (1 - fadeFall)) : hi ? 0.85 : 0.35;
        m.material.opacity = o * grow; m.material.color.setHex(locked && ch ? C.warm : hi ? 0xf2cfa8 : 0xd9c2a8);   // not near-white: bloom must not smear the % labels
        const lb = this.fanLab[bi]; lb.material.opacity = grow * (locked ? (ch ? 1 - fadeFall : 0) : hi ? 1 : 0.75);   // the ways not taken drop their % once chance has picked
        lb.set(`${Math.round(h.br[bi][1] * 100)}%`, locked && ch ? HEX(C.warm) : '#ffd9b0'); const sc = (locked && ch) || (!locked && hi) ? 1.18 : 1; lb.scale.y = (SMALL ? 1.35 : 1) * 0.82 * sc; lb.scale.x = lb.scale.y * (lb.material.map.image.width / 128);
        const pl = this.fanPill[bi], tw = lb.scale.y * 0.5 * Math.max(2, lb.userData.n || 3); pl.visible = lb.visible; pl.position.copy(lb.position); pl.scale.set(tw + lb.scale.y * 0.7, lb.scale.y * 1.05, 1); pl.material.opacity = 0.95 * Math.min(1, lb.material.opacity * 1.4);   // solid backing: a % never reads over a level number
      });
    }
    // ---------------- focus: while the ways down are shown, the levels not involved step back
    const foc = fk >= 0 ? new Set([H[fk].a, ...H[fk].br.map(([t]) => t)]) : null, kf = dt > 0 ? Math.min(1, dt * 7) : 1;
    for (let i = 1; i < LV.length; i++) {
      const tgt = !foc || foc.has(i) ? 1 : 0.28; this.lvO[i] += (tgt - this.lvO[i]) * kf;
      this.lvLab[i][0].material.opacity = this.lvO[i]; this.lvLab[i][1].material.opacity = this.lvO[i]; this.shelf[i].material.opacity = 0.35 + 0.5 * this.lvO[i];
    }
    // ---------------- the ball
    const Pb = this.ball.position;
    let litLv = -1;
    if (st.ph === 'rise') {
      const B = seat(top), f = smooth(0.1, 1, st.u), e = 1 - Math.pow(1 - f, 3);
      Pb.set(lerp(0, B.x, smooth(0, 0.22, st.u)), lerp(R_BALL, B.y, e), 0); if (st.u > 0.85) litLv = top;
    } else if (st.ph === 'choose') {
      const h = H[st.k]; Pb.copy(seat(h.a)); Pb.y += st.k > 0 ? bounce(st.l) : 0; Pb.y += 0.05 * Math.sin(st.l * 10) * smooth(0.4, 0.8, st.l); litLv = h.a;
    } else if (st.ph === 'fall') { H[st.k].curve.getPointAt(smoothFall(st.u), Pb); litLv = H[st.k].a; }
    else { Pb.copy(seat(0)); Pb.y += bounce(st.l); litLv = 0; }
    this.glow.position.copy(Pb); this.glow.material.opacity = 0.32 + 0.08 * Math.sin(now * 3);
    // shelves: the one the ball is on glows orange
    this.shelf.forEach((m, i) => { const on = i === litLv; m.material.emissive.setHex(on ? C.warm : C.cool); m.material.emissiveIntensity = on ? (i ? 0.6 : 0.1) : i ? 0.14 : 0.06; this.edge[i].material.color.setHex(on ? C.warm : C.cool); });
    // while chance is choosing, the level the highlight points at lights up too, so you see where that path would land
    if (fk >= 0 && pickIdx >= 0 && st.ph === 'choose') { const to = H[fk].br[pickIdx][0]; if (to !== litLv && this.edge[to]) this.edge[to].material.color.setHex(0xffe6cc); }
    // energy in: a flash on the floor and an arrow up to the top level
    const inF = st.ph === 'rise' ? 1 - smooth(0.75, 1, st.u) : st.ph === 'choose' && st.k === 0 ? 1 - smooth(0, 0.5, st.l) : 0;
    this.lift.visible = this.liftLab.visible = inF > 0.01;
    if (inF > 0.01) { const B = seat(top); this.lift.set(new THREE.Vector3(B.x, 0.1, -0.2), new THREE.Vector3(B.x, YL(LV[top][0]) - 0.15, -0.2), 0.09); this.lift.mat.opacity = 0.55 * inF; this.liftLab.set(`+${f2(LV[top][0])} MeV in`).position.set(B.x - 0.5, YL(1.7), 0.3); this.liftLab.material.opacity = inF; }
    const fl = st.ph === 'rise' ? 1 - smooth(0, 0.6, st.u) : 0; this.flash.material.opacity = 0.65 * fl; this.flash.position.set(lerp(0, seat(top).x, 0.3), 0.4, 0.3);
    // landing: a ripple on the shelf
    const land = st.ph === 'choose' && st.k > 0 ? { l: st.l, at: seat(H[st.k].a) } : st.ph === 'done' ? { l: st.l, at: seat(0) } : null;
    this.ripple.visible = !!land && land.l < 0.7 && !REDUCED;
    if (this.ripple.visible) { const s = 0.5 + 1.0 * smooth(0, 0.7, land.l); this.ripple.scale.setScalar(s); this.ripple.position.set(land.at.x, land.at.y - R_BALL + 0.03, land.at.z); this.ripple.material.opacity = 0.6 * (1 - smooth(0, 0.7, land.l)); }
    // ---------------- photons: one leaves at the start of each fall, carrying the energy difference
    if (st.ph === 'fall' && P.emitted <= st.k) {
      P.emitted = st.k + 1; const h = H[st.k], p0 = seat(h.a), dir = new THREE.Vector3(1, 0.12, 0.8).normalize();
      this.ph.spawn(p0, dir, { speed: 9, life: 2.1, len: 2.4, amp: 0.3 }); this.phq.push({ t0: now, p0: p0.clone(), dir, txt: `photon: ${f3(gam(h.a, h.b))} MeV` });
    } else if (st.ph === 'done') P.emitted = H.length;
    const yf = st.ph === 'fall' ? 1 - smooth(0, 0.45, st.u) : 0; this.yflash.material.opacity = 0.7 * yf; if (st.ph === 'fall') this.yflash.position.copy(seat(H[st.k].a));
    // ---------------- with reduced motion there are no flying photons: each hop of the route carries its photon's energy
    const nDone = st.ph === 'done' ? H.length : Math.max(0, st.k);
    this.tags.forEach((l, k) => {
      l.visible = REDUCED && k < nDone; if (!l.visible) return; const h = H[k], mp = h.curve.getPointAt(0.5);
      l.set(`${f3(gam(h.a, h.b))} MeV`).position.set(mp.x + 0.35, mp.y + 0.1, mp.z + 0.2); l.material.opacity = st.ph === 'done' ? 1 : 0.8;
    });
    // ---------------- caption and ledger
    const Etop = LV[top][0], outs = H.slice(0, st.ph === 'done' ? H.length : st.ph === 'fall' ? st.k + 1 : Math.max(0, st.k)).map((h) => gam(h.a, h.b));
    let cap, capC = INK;
    if (st.ph === 'rise') { cap = `Excite: the nucleus is lifted to ${f2(Etop)} MeV`; capC = HEX(C.warm); }
    else if (st.ph === 'choose') {
      const h = H[st.k], E = f2(LV[h.a][0]), nb = h.br.length;
      if (nb === 1) cap = `at ${E} MeV: only one way down (100%)`;
      else cap = st.l < lockAt ? `at ${E} MeV: ${WORDS[nb] || nb} ways down; chance picks one` : `chance picks: down to ${f2(LV[h.b][0])} MeV (${Math.round(h.pr * 100)}%)`;
      capC = HEX(C.warm);
    } else if (st.ph === 'fall') { const h = H[st.k]; cap = `down to ${f2(LV[h.b][0])} MeV: a photon carries off ${f3(gam(h.a, h.b))} MeV`; capC = HEX(C.photon); }
    else {
      const prev = S.drops[S.drops.length - 2], same = prev && prev.path.join() === d.path.join();
      cap = `ground state after ${H.length} photon${H.length > 1 ? 's' : ''}` + (prev ? (same ? ': the same route as last time' : ': a different route from last time') : ': press again for another route');
    }
    this.cap.set(cap, capC);
    const sum = outs.reduce((a, b) => a + b, 0);
    this.ledger.set(st.ph === 'rise' ? `energy put in: ${f3(Etop)} MeV` : !outs.length ? `energy put in: ${f3(Etop)} MeV; no photons yet` :
      (st.ph === 'done' ? `photons out: ${outs.map(f3).join(' + ')} = ${f3(sum)} MeV, all the energy put in` : `photons out so far: ${outs.length > 1 ? outs.map(f3).join(' + ') + ' = ' : ''}${f3(sum)} MeV of ${f3(Etop)}`), st.ph === 'rise' || !outs.length ? HEX(C.warm) : HEX(C.photon));
  },
  updPhotons(now) {
    this.phq = this.phq.filter((q) => now - q.t0 < 2.1 && now >= q.t0);
    this.phl.forEach((l, i) => {
      const q = this.phq[this.phq.length - 1 - i]; l.visible = !!q; if (!q) return; const a = now - q.t0;
      l.set(q.txt).position.copy(q.p0).addScaledVector(q.dir, 9 * a); l.position.y += 0.7; l.material.opacity = smooth(0, 0.15, a) * (1 - smooth(1.2, 2.0, a));
    });
  },
  tip(hit) {
    if (!hit) return ''; const o = hit.object, u = o.userData;
    if (u.ball) return '<b>The nucleus</b><br>The orange ball: its height is the extra energy the nucleus holds right now.';
    if (u.br) return `<b>${Math.round(u.br.pr * 100)}% of the time</b><br>a nucleus on the ${f2(LV[u.br.a][0])} MeV level takes this hop to ${f2(LV[u.br.b][0])} MeV, giving off a ${f3(gam(u.br.a, u.br.b))} MeV photon.`;
    if (u.cont) return '<b>The continuum</b><br>Above about 4.9 MeV the levels crowd too close to list one by one; the engine treats them as a smooth density.';
    if (u.sn) return `<b>S<sub>n</sub> ≈ ${SN_SHOW} MeV</b><br>With more energy than this, the nucleus can throw out a neutron instead of only light.`;
    if (u.lv === 0) return '<b>Ground state 0⁺</b><br>The lowest energy the nucleus can have: nothing lower to fall to.';
    if (u.lv != null) {
      const i = u.lv, [E, jp] = LV[i], J = spinOf(i), par = jp.endsWith('+') ? '+' : '−', br = BR[i] || [];
      return `<b>${supJ(jp)} level at ${E.toFixed(3)} MeV</b><br>spin ${J}, parity ${par}<br>` + br.map(([t, p]) => `→ ${f2(LV[t][0])} MeV: ${Math.round(p * 100)}%`).join('<br>');
    }
    return '';
  },
};
// a rounded dark backing that keeps the odds readable over whatever lies behind them
let PILL = null;
function pillTex() {
  if (PILL) return PILL; const cv = document.createElement('canvas'); cv.width = 256; cv.height = 96; const g = cv.getContext('2d'), r = 44;
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(r, 4); g.lineTo(256 - r, 4); g.arc(256 - r, 48, r, -Math.PI / 2, Math.PI / 2); g.lineTo(r, 92); g.arc(r, 48, r, Math.PI / 2, -Math.PI / 2); g.fill();
  PILL = new THREE.CanvasTexture(cv); PILL.userData.shared = true; return PILL;
}
// the ball speeds up as it falls
function smoothFall(u) { u = clamp(u, 0, 1); return u * u * (1.6 - 0.6 * u); }

export default levels;
