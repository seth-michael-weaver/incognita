import { THREE, C, HEX, clamp, lerp, smooth, TAU, rng, SMALL, REDUCED, label, dynLabel, arrow, nucleonMesh } from '../engine.js?v=414fe9c9';
import { INK, SOFT, FAINT, WARM, ACC, ATILDE, SCHEME_DEFS, aOfU, waysAt, fmtRho, put, Slabs, Glows, segs, _m, _q, _s, _v, _c } from './common.js?v=414fe9c9';

// ================================================================ step 4: shell effects and their damping
// Two towers of single-nucleon levels (energy upward, two seats per level), the 2D chapter's two schemes: left a closed
// shell (levels 0-7 full, then a 4-MeV gap to 11), right a mid-shell nucleus (a level every MeV, the top one half full).
// Nucleons are blue balls; at heat U each one tries hops at the temperature T = sqrt(U / a): up with probability
// e^(-dE/T), down always (as in 2D). A hop arcs out towards you; a nucleon lifted above the ground arrangement glows
// orange. Under each tower: its name and the exact number of arrangements that hold this heat (counted by the 2D chapter's
// dynamic program). Below them, a gauge per nucleus for the level-density parameter a(U) (Ignatyuk): the needles start
// apart (closed shell low, mid-shell high) and both swing towards the tick for a-tilde as the heat rises.
const CX = SMALL ? [-5.6, 5.6] : [-6.6, 6.6], HALF = SMALL ? 2.0 : 2.3, SEAT = 0.75, BR = 0.34, ELO = 3.5, Ye = (e) => (e - ELO) * 1.0;
const GY = -7.5, GR = SMALL ? 2.0 : 2.3, gAng = (v) => Math.PI - clamp((v - 4) / 8, 0, 1) * Math.PI;

const shell = {
  cam: SMALL ? [[0, 3.6, 34], [0, 1.2, 0]] : [[0, 4.6, 31], [0, 1.4, 0]],
  build(g) {
    // the schemes, each with its seats, its nucleons and its own random stream (as in 2D)
    this.sch = SCHEME_DEFS.map((d, k) => {
      const s = { ...d, cx: CX[k], slots: [], balls: [], acc: 0, rand: rng(d.dW + 50) };
      const occ = []; let left = s.np; s.levels.forEach((e, i) => { const n = Math.min(2, left); left -= n; if (s.vis.includes(i)) occ.push(n >= 1, n >= 2); });
      s.vis.forEach((li) => { s.slots.push({ li, e: s.levels[li], side: -1 }, { li, e: s.levels[li], side: 1 }); });
      occ.forEach((o, si) => { if (o) s.balls.push({ slot: si, from: si, t0: -10 }); });
      return s;
    });
    // levels (glowing shelves) and empty seats (faint rings)
    const nSlots = this.sch.reduce((a, s) => a + s.slots.length, 0);
    const shelves = new Slabs(g, 24); shelves.begin();
    this.seats = new THREE.InstancedMesh(new THREE.TorusGeometry(BR, 0.035, 6, 28), new THREE.MeshBasicMaterial({ color: C.faint, transparent: true, opacity: 0.7 }), nSlots);
    let si = 0;
    this.sch.forEach((s) => {
      s.vis.forEach((li) => shelves.add(s.cx, Ye(s.levels[li]), 0, 2 * HALF, 0.07, 1.3, C.cool, 0.75));
      s.slots.forEach((sl) => this.seats.setMatrixAt(si++, _m.compose(_v.set(s.cx + sl.side * SEAT, Ye(sl.e) + BR + 0.04, 0), _q.identity(), _s.setScalar(1))));
      g.add(put(label(s.name, { size: 0.9, anchor: 'center', color: INK, weight: 600 }), s.cx, -1.0, 0));
      s.lab = put(dynLabel({ size: 0.82, anchor: 'center', color: SOFT }), s.cx, -2.1, 0); g.add(s.lab);
      // energy ruler beside each tower
      const rx = s.cx - HALF - 0.45, tk = [[[rx, Ye(4), 0], [rx, Ye(s.levels[s.vis[s.vis.length - 1]]), 0]]];
      [4, 7, 10, 13].forEach((e) => { if (e <= s.levels[s.vis[s.vis.length - 1]]) { tk.push([[rx - 0.15, Ye(e), 0], [rx, Ye(e), 0]]); g.add(put(label(String(e), { size: 0.66, anchor: 'right', color: SOFT }), rx - 0.22, Ye(e), 0)); } });
      g.add(segs(tk, C.faint, 0.6));
    });
    shelves.end(); g.add(this.seats);
    g.add(put(label('MeV', { size: 0.66, anchor: 'right', color: SOFT }), CX[0] - HALF - 0.45, Ye(13.9) + 0.35, 0));
    // the gap of the closed shell
    const gx = CX[0] + HALF + 0.65, ym = (Ye(7) + Ye(11)) / 2;
    const a1 = arrow(C.soft, 0.05), a2 = arrow(C.soft, 0.05); a1.set(new THREE.Vector3(gx, ym, 0), new THREE.Vector3(gx, Ye(11) - 0.05, 0)); a2.set(new THREE.Vector3(gx, ym, 0), new THREE.Vector3(gx, Ye(7) + 0.05, 0)); g.add(a1, a2);
    g.add(put(label('gap', { size: 0.8, anchor: 'left', color: SOFT }), gx + 0.3, ym, 0));
    // the nucleons and their heat
    this.nb = this.sch.reduce((a, s) => a + s.balls.length, 0);
    this.balls = nucleonMesh(this.nb, BR); this.balls.frustumCulled = false; g.add(this.balls);
    this.glow = new Glows(g, this.nb);
    this.temp = put(dynLabel({ size: 0.82, anchor: 'center', color: WARM, weight: 600 }), 0, Ye(13.6) + 1.1, 0); g.add(this.temp);
    // the gauges for a(U)
    g.add(put(label('level-density parameter a', { size: 0.8, anchor: 'center', color: SOFT }), 0, GY + GR + 0.35, 0));
    this.sch.forEach((s) => {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(GR, 0.045, 6, 64, Math.PI), new THREE.MeshBasicMaterial({ color: C.soft, transparent: true, opacity: 0.6 }));
      arc.position.set(s.cx, GY, 0); g.add(arc);
      const tk = []; for (let v = 4; v <= 12; v++) { const t = gAng(v), l = v === 8 ? 0.42 : 0.2; tk.push([[s.cx + Math.cos(t) * GR, GY + Math.sin(t) * GR, 0], [s.cx + Math.cos(t) * (GR - l), GY + Math.sin(t) * (GR - l), 0]]); }
      g.add(segs(tk, C.soft, 0.85));
      g.add(put(label('ã', { size: 0.8, anchor: 'center', color: INK, serif: true, italic: true }), s.cx, GY + GR + 0.45, 0));
      g.add(put(label('4', { size: 0.66, anchor: 'center', color: SOFT }), s.cx - GR, GY - 0.42, 0), put(label('12', { size: 0.66, anchor: 'center', color: SOFT }), s.cx + GR, GY - 0.42, 0));
      s.needle = new THREE.Group(); s.needle.position.set(s.cx, GY, 0.05);
      const nd = new THREE.Mesh(new THREE.BoxGeometry(GR * 0.86, 0.09, 0.06), new THREE.MeshBasicMaterial({ color: C.accent })); nd.position.x = GR * 0.43; s.needle.add(nd);
      s.needle.add(new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 10), new THREE.MeshBasicMaterial({ color: C.accent }))); g.add(s.needle);
      s.aLab = put(dynLabel({ size: 0.8, anchor: 'center', color: ACC, weight: 600 }), s.cx, GY - 0.75, 0); g.add(s.aLab);
    });
    this.pickables = [this.balls];
  },
  frame(S, dt) {
    const U = clamp(S.U, 0, 40), now = S.time;
    let bi = 0; this.glow.begin();
    this.sch.forEach((s, k) => {
      const a = aOfU(U, s.dW), T = Math.sqrt(U / a);
      // Metropolis hops at temperature T: up with probability e^(-dE/T), down always
      s.acc += dt;
      while (s.acc > 0.11) {
        s.acc -= 0.11; const r = s.rand;
        const b = s.balls[Math.floor(r() * s.balls.length)]; if (now - b.t0 < 0.4) continue;
        const occ = new Set(s.balls.map((x) => x.slot)), empty = s.slots.map((_, i) => i).filter((i) => !occ.has(i));
        const j = empty[Math.floor(r() * empty.length)]; const dE = s.slots[j].e - s.slots[b.slot].e;
        if (dE === 0) continue;
        if (dE < 0 || (T > 0.01 && r() < Math.exp(-dE / T))) { b.from = b.slot; b.slot = j; b.t0 = now; }
      }
      s.balls.forEach((b) => {
        const u = smooth(0, 1, (now - b.t0) / 0.38), A0 = s.slots[b.from], A1 = s.slots[b.slot], arc = Math.sin(u * Math.PI);
        const x = lerp(s.cx + A0.side * SEAT, s.cx + A1.side * SEAT, u), y = lerp(Ye(A0.e), Ye(A1.e), u) + BR + 0.04 + arc * 0.7, z = arc * 1.6;
        this.balls.setMatrixAt(bi, _m.compose(_v.set(x, y, z), _q.identity(), _s.setScalar(1)));
        const up = A1.e > 7.5 && (k === 1 ? A1.e > 8 : true);
        this.balls.setColorAt(bi, _c.setHex(C.neutron).multiplyScalar(up ? 1.25 : 1)); bi++;
        if (u < 1 || up) this.glow.add(x, y, z, C.warm, 1.7, u < 1 ? 0.75 : 0.5);
      });
      const ways = waysAt(s, U), flick = ways > 2 && !REDUCED ? 1 + 0.015 * Math.sin(now * 17 + k * 3) : 1;
      s.lab.set(ways < 0.5 ? 'no arrangement holds this heat' : `≈ ${fmtRho(ways * flick)} arrangement${ways < 1.5 ? '' : 's'}`, ways < 0.5 ? INK : SOFT);
      s.needle.rotation.z = gAng(a) + (REDUCED ? 0 : Math.sin(now * 9 + k) * 0.01);
      s.aLab.set(`a ≈ ${a.toFixed(1)}`);
    });
    this.glow.end(); this.balls.instanceMatrix.needsUpdate = true; this.balls.instanceColor.needsUpdate = true;
    const T0 = Math.sqrt(U / ATILDE);
    this.temp.set(U < 0.3 ? 'cold: nobody can move' : `temperature ≈ ${T0.toFixed(1)} MeV`);
  },
  tip(hit) {
    if (!hit || hit.instanceId == null) return '';
    let i = hit.instanceId; for (const s of this.sch) { if (i < s.balls.length) { const e = s.slots[s.balls[i].slot].e; return `<b>A nucleon</b> (${s.name})<br>in the level at ${e} MeV`; } i -= s.balls.length; }
    return '';
  },
};
export default shell;
