import { THREE, C, clamp, lerp, smooth, rng, SMALL, REDUCED, label, dynLabel, Photons } from '../engine.js?v=3b095466';
import { NUC, DE, binWidths, firstEmission, pick, INK, SOFT, FAINT, WARM, BLUE, ACC, put, balls, caption, _m, _q, _s, _v, _c } from './common.js?v=3b095466';

// ================================================================ step 3: population bookkeeping, top down
// Two bookcases of glass shelves, one shelf per 1 MeV bin, on one energy scale (ruler between them): right, the residual
// from the first emission; left, its daughter (one neutron fewer). Orange balls are reactions waiting in a bin. The
// glowing frame is the marker: it sweeps the residual from the top shelf down, then the daughter. At each shelf every
// ball takes an exit by the competition of Chapter 9 (the same widths as the 2D chapter): a photon (yellow wave) drops
// it to a lower shelf, a neutron carries it across into the daughter, a proton or alpha takes it off the picture. Below
// every threshold photons carry the rest to the ground floor, where it turns grey. Swept shelves dim.
const TD_KEYS = ['0,-1', '0,-2'];
const HT = 17, HW = SMALL ? 2.7 : 3.1, HD = 1.25, XS = [SMALL ? 4.2 : 5.4, SMALL ? -4.2 : -5.4];

function newTD(E) {
  const s = { E, shelves: [[], []], fly: [], gone: 0, goneN: 0, phase: 0, cur: -1, wait: 0.8, done: [[], []] };
  const nShelf = Math.ceil(E) + 1; s.n = nShelf;
  for (let j = 0; j < 2; j++) for (let k = 0; k < nShelf; k++) { s.shelves[j].push([]); s.done[j].push(false); }
  const fe = firstEmission(E), r = rng(Math.round(E * 7) + 11);
  for (let i = 0; i < 44; i++) { const Er = pick(fe, r()); s.shelves[0][Math.min(nShelf - 1, Math.floor(Er))].push({ id: i, cold: false }); }
  s.cur = nShelf - 1; return s;
}
function tdProcess(s, j, k, now) {
  const key = TD_KEYS[j], nuc = NUC[key], Ex = k + 0.5, list = s.shelves[j][k];
  s.done[j][k] = true; if (!list.length) return 0;
  s.shelves[j][k] = [];
  const Smin = Math.min(...nuc.S);
  if (Ex < Smin) {                                       // below every threshold: photons carry it to the ground state
    list.forEach((b, i) => s.fly.push({ b, j0: j, k0: k, j1: j, k1: 0, kind: 'gs', t0: now + i * 0.04, dur: 0.7 }));
    return list.length;
  }
  const { w, dest } = binWidths(key, 2 * k + 1);
  const gLow = dest.g.filter(([kk]) => kk * DE < k);       // photon destinations strictly on lower shelves
  let wg = 0; gLow.forEach((d) => (wg += d[1]));
  const tot = wg + w.n + w.p + w.a;
  list.forEach((b, i) => {
    let u = Math.random() * tot, x;
    if ((u -= wg) < 0) x = 'g'; else if ((u -= w.n) < 0) x = 'n'; else if ((u -= w.p) < 0) x = 'p'; else x = 'a';
    const f = { b, j0: j, k0: k, kind: x, t0: now + i * 0.05, dur: 0.75 };
    if (x === 'g') { f.j1 = j; f.k1 = Math.floor(pick(gLow, Math.random()) * DE); }
    else if (x === 'n' && j === 0) { f.j1 = 1; f.k1 = Math.min(s.n - 1, Math.floor(pick(dest.n, Math.random()) * DE)); }
    else { f.j1 = -1; }
    s.fly.push(f);
  });
  return list.length;
}
/** land every ball in the air at once (reduced motion: the finished picture) */
function settle(s) { for (const f of s.fly) { if (f.j1 >= 0) { if (f.kind === 'gs') f.b.cold = true; s.shelves[f.j1][f.k1].push(f.b); } else { s.gone++; if (f.kind === 'n') s.goneN++; } } s.fly.length = 0; }
function finish(s) {
  while (s.phase < 2) { tdProcess(s, s.phase, s.cur, 0); settle(s); s.cur--; if (s.cur < 0) { s.phase++; s.cur = s.n - 1; } }
  s.phase = 3; s.wait = 1e9;
}

export default {
  cam: SMALL ? [[2, 10.6, 40], [0, 8.8, 0]] : [[4, 10.0, 32.5], [0, 6.7, 0]],
  build(g) {
    this.pickables = [];
    // shelves: one instanced draw for all of them; the ground shelf is drawn apart (thicker, ink)
    this.shelf = new THREE.InstancedMesh(new THREE.BoxGeometry(2 * HW, 0.07, 2 * HD), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.2, transparent: true, opacity: 0.5, depthWrite: false }), 64);
    this.shelf.setColorAt(0, new THREE.Color()); this.shelf.count = 0; g.add(this.shelf); this.pickables.push(this.shelf);
    this.posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.05, HT + 0.4, 6), new THREE.MeshBasicMaterial({ color: 0x33405e }), 8);
    let pi = 0; for (const x of XS) for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this.posts.setMatrixAt(pi++, _m.makeTranslation(x + sx * HW, (HT + 0.4) / 2 - 0.2, sz * HD)); g.add(this.posts);
    XS.forEach((x, j) => {
      const gr = new THREE.Mesh(new THREE.BoxGeometry(2 * HW + 0.2, 0.22, 2 * HD + 0.2), new THREE.MeshStandardMaterial({ color: 0x9aa6bb, roughness: 0.5, emissive: C.ink, emissiveIntensity: 0.08 }));
      gr.position.set(x, -0.11, 0); g.add(gr);
      g.add(put(label(j === 0 ? 'residual' : 'daughter', { size: 1.05, anchor: 'center', color: INK, weight: 600 }), x, -1.0, HD + 0.6));
      g.add(put(label(j === 0 ? 'after the first neutron' : 'one neutron fewer', { size: 0.8, anchor: 'center', color: SOFT }), x, -1.95, HD + 0.6));
    });
    g.add(put(label('ground state', { size: 0.72, anchor: 'center', color: FAINT }), 0, 0.15, HD));
    // the ruler between the bookcases (MeV), labels rebuilt with the number of shelves
    this.ruler = new THREE.Group(); g.add(this.ruler);
    // thresholds: a dashed blue line across the front of each bookcase
    this.thr = XS.map(() => { const p = []; for (let i = 0; i < 14; i++) { const x0 = -HW - 0.2 + i * (2 * HW + 0.4) / 14; p.push(new THREE.Vector3(x0, 0, HD + 0.05), new THREE.Vector3(x0 + 0.26, 0, HD + 0.05)); }
      const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(p), new THREE.LineBasicMaterial({ color: C.neutron })); g.add(l); return l; });
    this.thrL = XS.map(() => { const l = label('n threshold', { size: 0.72, anchor: 'right', color: BLUE, weight: 600 }); g.add(l); return l; });
    // the marker: a glowing frame around the shelf being emptied, an arrow and the bin's energies
    const fp = [], h = 0.5, w = HW + 0.18, d = HD + 0.18;
    for (const [a, b] of [[[-w, -h, -d], [w, -h, -d]], [[w, -h, -d], [w, -h, d]], [[w, -h, d], [-w, -h, d]], [[-w, -h, d], [-w, -h, -d]], [[-w, h, -d], [w, h, -d]], [[w, h, -d], [w, h, d]], [[w, h, d], [-w, h, d]], [[-w, h, d], [-w, h, -d]], [[-w, -h, -d], [-w, h, -d]], [[w, -h, -d], [w, h, -d]], [[w, -h, d], [w, h, d]], [[-w, -h, d], [-w, h, d]]]) fp.push(new THREE.Vector3(...a), new THREE.Vector3(...b));
    this.frame_ = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(fp), new THREE.LineBasicMaterial({ color: C.accent })); g.add(this.frame_);
    this.mk = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.7, 16), new THREE.MeshBasicMaterial({ color: C.accent })); g.add(this.mk);
    this.mkL = dynLabel({ size: 0.82, anchor: 'left', color: ACC, weight: 700 }); this.mkL.material.depthTest = false; this.mkL.renderOrder = 8; g.add(this.mkL);
    // balls, particles, photons, captions
    this.pool = balls(g, 160, SMALL ? 10 : 14); this.ph = new Photons(g, 30);
    this.top = put(caption(SMALL ? 0.95 : 1.05, INK, true), 0, HT + 1.6, 0); g.add(this.top);
    this.bot = put(caption(0.8, SOFT), 0, -3.2, HD + 0.6); g.add(this.bot);
    this.bot.set(SMALL ? 'orange: waiting · grey: settled · dim shelf: emptied' : 'orange ball = reactions waiting in a bin · grey = settled on the ground state · dim shelf = already emptied');
    this.shelfJK = new Int32Array(64); this.td = null; this.nS = -1; this.tdLastE = null; this.tdLastT = 0; this.restartN = -1;
  },
  enter(S) { S.set('mode', 'topdown'); S.to('E', 18); this.td = null; },
  layout(nS) {
    this.nS = nS; this.shH = HT / nS; this.r = Math.min(this.shH * 0.3, 0.27);
    this.ruler.children.forEach((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); this.ruler.clear();
    const tk = [], every = nS > 20 ? 5 : nS > 10 ? 2 : 1;
    for (let k = 0; k <= nS; k += every) { tk.push(new THREE.Vector3(-0.3, this.Yk(k), 0), new THREE.Vector3(0.3, this.Yk(k), 0)); if (k === 0) continue; this.ruler.add(put(label(`${k}`, { size: 0.72, anchor: 'center', color: SOFT }), 0, this.Yk(k) + 0.32, 0)); }
    tk.push(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, HT, 0));
    this.ruler.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(tk), new THREE.LineBasicMaterial({ color: C.faint })));
    this.ruler.add(put(label('MeV', { size: 0.78, anchor: 'center', color: SOFT }), 0, HT + 0.5, 0));
    XS.forEach((x, j) => { const Sn = NUC[['0,-1', '0,-2'][j]].S[0], on = Sn < nS; this.thr[j].visible = this.thrL[j].visible = on; this.thr[j].position.set(x, this.Yk(Sn), 0); this.thrL[j].position.set(x + HW, this.Yk(Sn) + 0.35, HD + 0.1); });
  },
  Yk(k) { return k * this.shH; },
  frame(S, dt) {
    const E = clamp(S.target.E, 8, 30), now = S.time;
    if (E !== this.tdLastE) { this.tdLastE = E; this.tdLastT = now; }
    if (!this.td || (this.td.E !== E && (REDUCED || now - this.tdLastT > 0.4)) || S.tdRestart !== this.restartN) { this.restartN = S.tdRestart; this.td = newTD(E); if (REDUCED) finish(this.td); }
    const s = this.td, nS = s.n; if (nS !== this.nS) this.layout(nS);
    const shH = this.shH, r = this.r, Yk = (k) => k * shH;
    // sweep logic: one shelf at a time, never while balls are still in the air
    const inAir = s.fly.some((f) => f.j1 >= 0);
    s.wait -= dt;
    if (s.wait <= 0 && !inAir) {
      if (s.phase < 2) {
        const j = s.phase; const nMoved = tdProcess(s, j, s.cur, now);
        s.wait = nMoved ? 0.55 : 0.12; s.cur--;
        if (s.cur < 0) { s.phase++; s.cur = nS - 1; s.wait = 1.0; }
      } else if (s.phase === 2) { s.phase = 3; s.wait = 3.0; }
      else this.td = newTD(E);
    }
    // shelves: waiting (cool), being swept (accent), emptied (dim)
    let si = 0;
    for (let j = 0; j < 2; j++) for (let k = 1; k < nS; k++) {
      const cur = s.phase === j && s.cur === k, done = s.done[j][k];
      this.shelf.setMatrixAt(si, _m.compose(_v.set(XS[j], Yk(k), 0), _q.identity(), _s.set(1, 1, 1)));
      this.shelf.setColorAt(si, _c.set(cur ? C.accent : done ? 0x2a2f3c : 0x4a70bc).multiplyScalar(cur ? 0.9 : 1)); this.shelfJK[si] = j * 100 + k; si++;
    }
    this.shelf.count = si; this.shelf.instanceMatrix.needsUpdate = true; this.shelf.instanceColor.needsUpdate = true; this.shelf.computeBoundingSphere();
    // balls on shelves: rows across, three deep, then a second layer
    const P = this.pool; P.begin();
    const per = Math.max(1, Math.floor((2 * HW - 0.3) / (2 * r + 0.08))), sp = (2 * HW - 0.3) / per;
    const seat = (j, k, i, out) => { const layer = Math.floor(i / (per * 3)), q = i % (per * 3), row = Math.floor(q / per), col = q % per;
      return out.set(XS[j] - HW + 0.15 + (col + 0.5 + (layer % 2) * 0.5) * sp - (layer % 2 ? sp * 0.5 : 0), Yk(k) + 0.04 + r + layer * r * 1.7, (row - 1) * Math.min(0.8, HD * 0.62)); };
    for (let j = 0; j < 2; j++) for (let k = 0; k < nS; k++) {
      const list = s.shelves[j][k];
      for (let i = 0; i < list.length; i++) { const b = list[i]; seat(j, k, i, _v); P.add(_v.x, _v.y + (b.cold || REDUCED ? 0 : Math.sin(now * 3 + b.id) * 0.02), _v.z, b.cold ? 0x8e97a8 : C.warm, r, b.cold ? 0.9 : 1.15); }
    }
    // flights
    for (let i = s.fly.length - 1; i >= 0; i--) {
      const f = s.fly[i], age = now - f.t0; if (age < 0) continue;
      const u = clamp(age / f.dur, 0, 1), x0 = XS[f.j0] + (f.b.id % 7 - 3) * HW * 0.2, y0 = Yk(f.k0) + r + 0.04, z0 = ((f.b.id % 3) - 1) * 0.7;
      if (!f.spawned && !REDUCED) {
        f.spawned = true; const out = f.j0 === 0 ? 1 : -1;
        if (f.kind === 'g' || f.kind === 'gs') { if (Math.random() < 0.6) this.ph.spawn(_v.set(x0, y0, z0 + 0.3), _s.set(out * 0.7, 0.35, 0.65), { speed: 9, life: 1.1, len: 1.6, amp: 0.2 }); }
      }
      if (f.j1 >= 0) {
        const x1 = XS[f.j1] + (f.b.id % 5 - 2) * HW * 0.25, y1 = Yk(f.k1) + r + 0.04, z1 = z0;
        const across = f.j1 !== f.j0, x = lerp(x0, x1, smooth(0, 1, u)), y = lerp(y0, y1, across ? smooth(0, 1, u) : u * u) + Math.sin(u * Math.PI) * (across ? 3.2 : 0.15);
        P.add(x, y, z0, f.kind === 'gs' && u > 0.5 ? 0x8e97a8 : C.warm, r, 1.2);
        if (f.kind === 'n') P.add(x0 - u * 9, y0 + 1 + u * 6, z0 - u * 3, C.neutron, r * 0.9, 1.3 * (1 - smooth(0.6, 1, u)));
        if (u >= 1) { if (f.kind === 'gs') f.b.cold = true; s.shelves[f.j1][f.k1].push(f.b); s.fly.splice(i, 1); }
      } else {
        const off = f.j0 === 0 ? 1 : -1, col = f.kind === 'n' ? C.neutron : f.kind === 'p' ? C.proton : C.alpha, fade = 1 - u;
        const x = x0 + off * u * 7, y = y0 + u * 5, z = z0 + u * 6;
        P.add(x, y, z, C.warm, r * fade, 1.2); P.add(x + off * 0.5, y + 0.4, z + 0.3, col, r * 0.85 * (0.3 + 0.7 * fade), 1.3);
        if (u >= 1) { s.gone++; if (f.kind === 'n') s.goneN++; s.fly.splice(i, 1); }
      }
    }
    P.end(); this.ph.update(dt);
    // the marker
    const sweeping = s.phase < 2; this.frame_.visible = this.mk.visible = this.mkL.visible = sweeping;
    if (sweeping) {
      const j = s.phase, k = clamp(s.cur, 0, nS - 1), y = Yk(k) + shH / 2, dir = j === 0 ? 1 : -1, x = XS[j];
      this.frame_.position.set(x, y, 0); this.frame_.scale.set(1, shH, 1);
      this.mk.position.set(x + dir * (HW + 0.75), y, HD); this.mk.rotation.set(0, 0, dir * Math.PI / 2);
      this.mkL.center.set(dir > 0 ? 0 : 1, 0.5); this.mkL.set(`${k}–${k + 1} MeV`).position.set(x + dir * (HW + 1.2), y, HD);
      this.top.set(j === 0 ? 'emptying the residual, top shelf first' : 'now its daughter, top shelf first', INK);
    } else {
      const left = s.gone - s.goneN;
      this.top.set(s.gone ? `done: ${left ? `${left} left by proton or alpha` : ''}${left && s.goneN ? ', ' : ''}${s.goneN ? `${s.goneN} by another neutron` : ''}; the rest sit on ground states` : 'done: everything sits on a ground state', INK);
    }
  },
  tip(hit) {
    if (!hit || hit.object !== this.shelf || hit.instanceId == null || !this.td) return '';
    const jk = this.shelfJK[hit.instanceId]; if (jk == null) return ''; const j = Math.floor(jk / 100), k = jk % 100, n = this.td.shelves[j][k].length;
    return `<b>${j === 0 ? 'Residual' : 'Daughter'}: bin ${k}–${k + 1} MeV</b><br>${n} reaction${n === 1 ? '' : 's'} waiting here${this.td.done[j][k] ? ' (already emptied)' : ''}`;
  },
};
