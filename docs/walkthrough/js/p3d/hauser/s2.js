import { THREE, C, clamp, lerp, SMALL, REDUCED, glowSprite, fresnelBall, ball } from '../engine.js?v=842dc8ba';
import { calc, LEV, EC, log10, sup, jName, pct, COL, COLH, INK, SOFT, FAINT, WARM, lab, dlab, segs, Flow, arcAt, pickW } from './common.js?v=842dc8ba';

// ================================================================ step 2: one spin and parity at a time
// One J^pi block of the compound nucleus (the orange ball, top left; neutrons come in from above). Every exit of that
// block is a glass column on a log scale (ruler at the left): elastic back to the ground state, one column per excited
// level (the (l, j) that couple to J summed; "n x" counts them), the continuum above 3.6 MeV, capture. Particles leave
// the nucleus and land in front of the columns at the Hauser-Feshbach rates T_b / sum T; the bar at the bottom is that
// split, with the shares written under it.
const NC = LEV.length + 2, SL = 2.3, XA = -9.4, HH = 9, ZP = 1.45, CNX = -12.6, CNY = 11.6, CNZ = 2;
const XC = (i) => XA + i * SL;
const LT = (t) => clamp((log10(Math.max(t, 1e-5)) + 5) / (5 + log10(30)), 0, 1);
const grp = (L) => (L === 0 ? 0 : L === 1 ? 1 : L === -2 ? 3 : 2);
const BX0 = XA - 1.4, BX1 = XC(NC - 1) + 0.9, BY = -4.9;
const _p = [0, 0, 0];

function blockOf(S, E) {
  const all = calc().blocks(E), idx = clamp(Math.round(S.jb), 0, 9), J2 = 2 * Math.floor(idx / 2) + 1, par = idx % 2 ? -1 : 1;
  return all.find((b) => b.J2 === J2 && b.par === par) || all[0];
}

const group = {
  cam: SMALL ? [[-0.6, 6.2, 35], [-0.6, 3.6, 0]] : [[0.7, 5.2, 33.8], [-1.1, 3.3, 0]],
  build(g) {
    // the log ruler and grid on a back wall
    const xl = XA - 1.1, xr = XC(NC - 1) + 1.1, grid = [], tk = [[[xl, 0, -0.6], [xl, HH * LT(10) + 0.3, -0.6]]];
    for (let d = 1; d >= -4; d--) {
      const y = LT(Math.pow(10, d)) * HH; grid.push([[xl, y, -0.6], [xr, y, -0.6]]); tk.push([[xl - 0.25, y, -0.6], [xl, y, -0.6]]);
      lab(g, d === 0 ? '1' : d === 1 ? '10' : `10${sup(d)}`, xl - 0.4, y, -0.6, { size: 0.62, anchor: 'right', color: SOFT });
    }
    g.add(segs(grid, C.line, 0.9), segs(tk, C.soft, 0.7));
    lab(g, 'transmission T of each exit (log scale)', xl - 1.3, HH * LT(10) + 1.25, -0.6, { size: 0.74, anchor: 'left', color: SOFT });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(xr - xl + 0.6, 0.16, 3.6), new THREE.MeshStandardMaterial({ color: 0x1a2336, emissive: C.cool, emissiveIntensity: 0.05, roughness: 0.4, metalness: 0.3 }));
    floor.position.set((xl + xr) / 2, -0.08, 0.6); g.add(floor);
    // the columns, their pads (where the leaving particles land) and their names
    const geo = new THREE.BoxGeometry(0.95, 1, 0.95); geo.translate(0, 0.5, 0);
    this.cols = []; this.pads = []; this.nx = []; this.nm = [];
    for (let i = 0; i < NC; i++) {
      const L = i < LEV.length ? i : i === LEV.length ? -1 : -2, k = grp(L), x = XC(i);
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: COL[k], emissive: COL[k], emissiveIntensity: 0.25, roughness: 0.35, transparent: true, opacity: 0.92 }));
      m.position.set(x, 0, 0); m.userData.i = i; g.add(m); this.cols.push(m);
      const pad = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.42, 32), new THREE.MeshBasicMaterial({ color: COL[k], transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }));
      pad.rotation.x = -Math.PI / 2; pad.position.set(x, 0.02, ZP); g.add(pad); this.pads.push(pad);
      const nm = L === 0 ? 'elastic' : L === -1 ? 'cont.' : L === -2 ? 'γ' : `${LEV[L].I}⁺`;
      this.nm.push(dlab(g, x, -0.75, 2.2, { size: 0.76, anchor: 'center', weight: 600 }).set(nm, COLH[k])); this.nm[i].userData.t = nm;
      if (L > 0) lab(g, LEV[L].e.toFixed(2), x, -1.5, 2.2, { size: 0.6, anchor: 'center', color: FAINT });
      this.nx.push(L > 0 ? dlab(g, x, 0, 0, { size: 0.55, anchor: 'center', color: SOFT }) : null);
    }
    lab(g, SMALL ? 'level energy (MeV) under each column' : 'residual level (energy in MeV) · n×: number of (l, j) channels summed', XA - 1.4, -2.3, 2.2, { size: 0.62, anchor: 'left', color: FAINT });
    // the compound nucleus of this block, and its header
    this.cn = ball(C.warm, 0.62, 0.75); this.cn.position.set(CNX, CNY, CNZ); g.add(this.cn);
    const sh = fresnelBall(1, C.warm, 2.4, 0.5); sh.position.copy(this.cn.position); g.add(sh);
    const gl = glowSprite(C.warm, 4.2, 0.4); gl.position.copy(this.cn.position); g.add(gl);
    this.head = dlab(g, CNX + 1.5, CNY + 0.1, CNZ, { size: SMALL ? 0.7 : 0.82, anchor: 'left', color: INK, weight: 600 });
    // the split: one glass bar cut into the four kinds of exit, its shares under it
    lab(g, 'Hauser–Feshbach split: T / ΣT for each exit', BX0, BY + 1.0, 0.6, { size: 0.72, anchor: 'left', color: INK, weight: 600 });
    const sg = new THREE.BoxGeometry(1, 0.8, 0.8); sg.translate(0.5, 0, 0);
    this.seg = COL.map((c) => { const m = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.3, roughness: 0.4 })); m.position.set(BX0, BY, 0.6); g.add(m); return m; });
    const fr = segs([[[BX0, BY - 0.42, 1.02], [BX1, BY - 0.42, 1.02]], [[BX0, BY + 0.42, 1.02], [BX1, BY + 0.42, 1.02]], [[BX0, BY - 0.42, 1.02], [BX0, BY + 0.42, 1.02]], [[BX1, BY - 0.42, 1.02], [BX1, BY + 0.42, 1.02]]], C.soft, 0.6); g.add(fr);
    this.sl = COL.map(() => dlab(g, 0, BY - 1.05, 0.6, { size: 0.7, anchor: 'left', weight: 600 }));
    this.flow = new Flow(g, 260, 0.13); this.spawn = 0; this.inSp = 0; this.key = ''; this.B = null;
    this.cn.userData.cn = true; this.pickables = [...this.cols, this.cn];
    this.T = new Float32Array(NC); this.open = new Array(NC).fill(false); this.share = [0, 0, 0, 0]; this.nch = new Array(NC).fill(0);
  },
  mount(S, el) { this.jbOut = el.querySelector('output[data-show="jbShow"]'); this.jbTxt = ''; },
  frame(S, dt) {
    S.Eshow = Math.pow(10, S.lgE); const E = S.Eshow;
    const idx = clamp(Math.round(S.jb), 0, 9), jt = `${jName(2 * Math.floor(idx / 2) + 1)}${idx % 2 ? '⁻' : '⁺'}`;
    if (this.jbOut && this.jbTxt !== jt) { this.jbTxt = jt; this.jbOut.textContent = jt; }
    const key = S.lgE.toFixed(3) + '|' + idx;
    if (key !== this.key) {
      this.key = key; const B = (this.B = blockOf(S, E));
      for (let i = 0; i < NC; i++) {
        const L = i < LEV.length ? i : i === LEV.length ? -1 : -2; let T = 0, n = 0;
        if (L >= 0) B.ch.forEach((q) => { if (q.lev === L) { T += q.T; n++; } });
        else if (L === -1) B.ch.forEach((q) => { if (q.lev < 0) T += q.m * q.T; });
        else T = B.Tg;
        this.T[i] = T; this.nch[i] = n; this.open[i] = L === -2 ? true : L === -1 ? E > EC : E > LEV[L].e;
      }
      let st = 0; for (let i = 0; i < NC; i++) st += this.T[i]; this.st = st;
      this.share.fill(0); for (let i = 0; i < NC; i++) { const L = i < LEV.length ? i : i === LEV.length ? -1 : -2; this.share[grp(L)] += this.T[i] / st; }
      // columns, numbers, header, split
      for (let i = 0; i < NC; i++) {
        const on = this.open[i] && this.T[i] > 0, h = on ? Math.max(0.04, LT(this.T[i]) * HH) : 0.05, m = this.cols[i];
        m.scale.y = h; m.material.opacity = on ? 0.9 : 0.35; m.material.emissiveIntensity = on ? 0.25 : 0.05; m.material.color.setHex(on ? COL[grp(i < LEV.length ? i : i === LEV.length ? -1 : -2)] : C.faint);
        this.pads[i].visible = on; this.nm[i].set(this.nm[i].userData.t, on ? COLH[grp(i < LEV.length ? i : i === LEV.length ? -1 : -2)] : FAINT);
        const nx = this.nx[i]; if (nx) { nx.visible = on && this.nch[i] > 0; if (nx.visible) { nx.set(`${this.nch[i]}×`); nx.position.set(XC(i), h + 0.45, 0.3); } }
      }
      this.head.set(`${jt} block · in through l = ${B.l}, Tₐ = ${B.ch[0].T.toFixed(3)}`);
      let acc = 0, lx = BX0; const W = BX1 - BX0, names = ['elastic', '2⁺', 'higher', 'γ'];
      this.share.forEach((s, k) => {
        const m = this.seg[k], l = this.sl[k]; m.visible = s > 0; l.visible = s > 0; if (s <= 0) return;
        m.position.x = BX0 + acc * W; m.scale.x = Math.max(0.05, s * W); acc += s;
        l.set(`${names[k]} ${pct(s)} %`, COLH[k]); l.position.x = lx; lx += Math.max(SMALL ? 5.2 : 4.6, l.scale.x * 0.62 + 0.9);
      });
    }
    // particles: in from above into the nucleus; out to each exit's pad at the rate T_b / sum T
    const fl = this.flow, now = S.time;
    if (REDUCED) {
      fl.begin(now);
      for (let i = 0; i < NC; i++) {
        if (!this.open[i] || !(this.T[i] > 0)) continue; const x = XC(i), n = Math.round(36 * this.T[i] / this.st);
        for (let q = 0; q < n; q++) { arcAt(_p, CNX, CNY, CNZ, x, 0.15, ZP, CNX + 0.35 * (x - CNX), CNY - 4.5, 5.5, (q + 0.5) / n); fl.add(_p[0], _p[1], _p[2], COL[grp(i < LEV.length ? i : i === LEV.length ? -1 : -2)], 1); }
      }
      for (let q = 0; q < 4; q++) fl.add(CNX, CNY + 1.2 + q * 0.9, CNZ + 0.5 * q, C.neutron, 1);
      fl.end(); return;
    }
    this.inSp += dt * 5; while (this.inSp > 1) { this.inSp -= 1; fl.spawn(CNX + 0.6, CNY + 3.6, CNZ + 3, CNX, CNY, CNZ, CNX + 0.3, CNY + 2, CNZ + 1.4, now, 0.7, C.neutron, 1, true); }
    this.spawn += dt * 16;
    while (this.spawn > 1) {
      this.spawn -= 1; const i = pickW(this.T, NC); if (!this.open[i]) continue; const x = XC(i) + (Math.random() - 0.5) * 0.25;
      fl.spawn(CNX, CNY, CNZ, x, 0.15, ZP, CNX + 0.35 * (x - CNX), CNY - 4.5, 5.5, now, 1.1, COL[grp(i < LEV.length ? i : i === LEV.length ? -1 : -2)], 1);
    }
    fl.begin(now); fl.end();
  },
  tip(hit) {
    if (!hit || !this.B) return ''; const u = hit.object.userData;
    if (u.cn) return `<b>The compound nucleus, ${this.jbTxt} block</b><br>It came in through the elastic channel (l = ${this.B.l}) and leaves through any open exit of the same spin and parity.`;
    if (u.i != null) {
      const i = u.i, L = i < LEV.length ? i : i === LEV.length ? -1 : -2, T = this.T[i], f = (x) => (x >= 0.01 ? x.toFixed(3) : x.toExponential(1));
      const nm = L === 0 ? 'Elastic: back to the ground state' : L === -1 ? `The continuum above ${EC} MeV` : L === -2 ? 'Capture (one lumped channel)' : `Inelastic: the ${LEV[L].I}⁺ level at ${LEV[L].e.toFixed(3)} MeV`;
      if (!this.open[i] || !(T > 0)) return `<b>${nm}</b><br>closed at this energy`;
      return `<b>${nm}</b><br>T = ${f(T)}${L > 0 ? ` (sum of ${this.nch[i]} (l, j) channels)` : ''}<br>share T / ΣT = ${pct(T / this.st)} %`;
    }
    return '';
  },
};

export default group;
