import { label, dynLabel } from '../engine.js?v=3b095466';
import { THREE, C, HEX, clamp, smooth, SMALL, wfNew, wfStats, pick, sum, pct, follow, INK, SOFT, FAINT, WARM, BLUE, YEL, put, K, Inst, balls, Glows, Doors, heapPos, _v, _w } from './common.js?v=3b095466';

// ================================================================ step 6: elastic enhancement (width fluctuations)
// Eight resonances, one per row, each an orange glowing ball. On its left the entrance door (the neutron channel, width
// x, blue); on its right the other doors (mostly photons, widths y, yellow), as many as the slider says. The doors are
// turned a little so the travellers really pass through their gaps. Fire sends 40 neutrons from the source at the left:
// each picks a row in proportion to x, and leaves either back out through the entrance (chance x / (x + sum y)) into
// the blue tray, or through one of the other doors into the yellow tray. The two shares are written at the top: the true
// one (an average of products) and the simple estimate (a product of averages), and their ratio.
const YT = 12.2, RP = 1.85, Yc = (i) => YT - i * RP, DH = RP * 0.8, DW = DH * 0.62, RY = 0.5;
const XS = -14.8, XE = -10.6, XR = -6.8, XX0 = -3.8, XX1 = 13.6, YS = Yc(3.5);
const TB = -4.9, PITCH = 0.3, WIDE = 11, DEEP = 2, ROWS = 7, CAP = ROWS * WIDE * DEEP, TXB = -8.6, TXO = 6.4;
const open = (v) => Math.min(1, v / 3.5);

export default {
  cam: SMALL ? [[0, 4, 44], [0, 4.6, 0]] : [[2, 6, 31], [-0.5, 5.2, 0]],
  build(g, S) {
    this.balls = []; this.acc = 0; this.hover = -1;
    this.doors = new Doors(g, 8 * 13, { thick: 0.08 });
    this.res = balls(g, 8, 0.3); this.glows = new Glows(g, 80); this.fb = balls(g, 60, 0.2);
    this.pile = balls(g, 2 * CAP, 0.14);
    // the source
    this.src = balls(g, 1, 0.5); this.src.begin(); this.src.add(XS, YS, 0, C.neutron, 1, 1.3); this.src.end();
    g.add(put(label('neutrons in', { size: 0.72 * K, anchor: 'center', color: BLUE }), XS, YS - 1.0, 0));
    // headings
    this.h1 = put(dynLabel({ size: 1.0 * K, anchor: 'center', weight: 600, color: INK, serif: true }), 0, 16.4, -0.5);
    this.h2 = put(dynLabel({ size: 0.86 * K, anchor: 'center', weight: 600, color: WARM }), 0, 15.3, -0.5);
    this.h3 = put(dynLabel({ size: 0.76 * K, anchor: 'center', color: SOFT }), 0, 14.4, -0.5);
    g.add(this.h1, this.h2, this.h3);
    g.add(put(label(SMALL ? 'entrance x' : 'entrance, width x', { size: 0.74 * K, anchor: 'center', weight: 600, color: BLUE }), XE, YT + 1.25, 0));
    this.hY = put(dynLabel({ size: 0.74 * K, anchor: 'center', weight: 600, color: YEL }), 0, YT + 1.25, 0); g.add(this.hY);
    g.add(put(label('resonance', { size: 0.66 * K, anchor: 'center', color: WARM }), XR, YT + 1.25, 0));
    // trays
    const ol = [];
    [TXB, TXO].forEach((x) => { const hw = (WIDE * PITCH) / 2 + 0.35, hd = (DEEP * PITCH) / 2 + 0.3, y0 = TB - 0.05, y1 = TB + 1.1; const c = [[-hw, y0, -hd], [hw, y0, -hd], [hw, y0, hd], [-hw, y0, hd], [-hw, y1, -hd], [hw, y1, -hd], [hw, y1, hd], [-hw, y1, hd]];
      [[0, 1], [1, 2], [2, 3], [3, 0], [0, 4], [1, 5], [2, 6], [3, 7], [4, 5], [6, 7]].forEach(([a, b]) => ol.push(new THREE.Vector3(x + c[a][0], c[a][1], c[a][2]), new THREE.Vector3(x + c[b][0], c[b][1], c[b][2]))); });
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(ol), new THREE.LineBasicMaterial({ color: 0x55688f })));
    this.tB = put(dynLabel({ size: 0.8 * K, anchor: 'center', weight: 600, color: BLUE }), TXB, TB - 0.85, 0.5);
    this.tO = put(dynLabel({ size: 0.8 * K, anchor: 'center', weight: 600, color: YEL }), TXO, TB - 0.85, 0.5);
    this.hint = put(dynLabel({ size: 0.85 * K, anchor: 'center', color: SOFT, italic: true }), -1, TB + 2.2, 0.5); g.add(this.tB, this.tO, this.hint);
    // hover: one target per row
    this.rows = []; for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(XX1 - XE + 2, RP, 1.2), new THREE.MeshBasicMaterial({ visible: false })); m.position.set((XE + XX1) / 2, Yc(i), 0); m.userData.row = i; g.add(m); this.rows.push(m); }
    this.pickables = this.rows;
  },
  layout(WF, N) {
    this.N = N; this.step = Math.min(DW * 1.5, (XX1 - XX0) / N); this.dwX = Math.min(DW, this.step * 0.8);
    this.doors.begin();
    for (let i = 0; i < 8; i++) {
      this.doors.set(i * 13, { x: XE, y: Yc(i) - DH / 2, z: 0, h: DH, w: DW, open: open(WF.x[i]), color: C.neutron, ry: RY });
      for (let j = 0; j < N; j++) this.doors.set(i * 13 + 1 + j, { x: XX0 + (j + 0.5) * this.step, y: Yc(i) - DH / 2, z: 0, h: DH, w: this.dwX, open: open(WF.y[i][j]), color: C.photon, ry: RY });
    }
    this.doors.end();
    this.st = wfStats(WF, N);
    this.h1.set(`share back out: average of products ${pct(this.st.avgProd)} · product of averages ${pct(this.st.prodAvg)}`);
    this.h2.set(`ratio: × ${(this.st.avgProd / this.st.prodAvg).toFixed(1)}`);
    this.h3.set(`other doors together: ${pct(1 - this.st.avgProd)} instead of ${pct(1 - this.st.prodAvg)}`);
    this.hY.set(SMALL ? `${N} other doors, y` : `${N} other door${N > 1 ? 's' : ''}, widths y`).position.x = XX0 + Math.max(N * this.step, 5) / 2;
  },
  launch(WF, N) {
    const i = pick(WF.x, Math.random()), ys = WF.y[i].slice(0, N), x = WF.x[i], el = Math.random() < x / (x + sum(ys));
    return { i, j: el ? -1 : pick(ys, Math.random()), el, t: 0, jit: Math.random() - 0.5, jz: Math.random() - 0.5 };
  },
  frame(S, dt) {
    const WF = S.wf, N = Math.round(clamp(S.target.Nch ?? 2, 1, 12)), t = S.time, still = dt === 0;
    const key = WF.seed + ':' + N;
    if (WF.key !== key) {
      if (WF.key === null || WF.key.split(':')[0] !== String(WF.seed)) wfNew(WF, WF.seed);
      WF.key = key; this.balls.length = 0; WF.tot = 0; WF.el = 0; WF.queue = 0;
    }
    if (this.lk !== key) { this.lk = key; this.layout(WF, N); }
    // send the fired neutrons in (with reduced motion: all at once, straight into the trays)
    if (still) { while (WF.queue > 0) { WF.queue--; const b = this.launch(WF, N); WF.tot++; if (b.el) WF.el++; } }
    else {
      this.acc += dt * 16;
      while (this.acc > 1) { this.acc -= 1; if (WF.queue <= 0 || this.balls.length > 50) continue; WF.queue--; this.balls.push(this.launch(WF, N)); }
    }
    const d = this.doors, P = this.P || (this.P = [...Array(6)].map(() => new THREE.Vector3())), busy = this.busy || (this.busy = new Float32Array(8)); busy.fill(0);
    this.fb.begin(); this.glows.begin();
    for (let k = this.balls.length - 1; k >= 0; k--) {
      const b = this.balls[k]; b.t += dt; const i = b.i, e = i * 13;
      P[0].set(XS, YS, 0); P[1].copy(d.mid[e]).addScaledVector(d.ax[e], b.jit * Math.max(0, d.gapW[e] - 0.15)); P[2].set(XR, Yc(i), 0); P[3].copy(P[2]);
      let ts;
      if (b.el) { P[4].copy(P[1]); P[5].set(TXB + b.jit * 2.6, TB + 1.6, b.jz * 0.5); ts = [0.45, 0.16, 0.2, 0.16, 0.55]; }
      else { const x = e + 1 + b.j; P[4].copy(d.mid[x]).addScaledVector(d.ax[x], b.jit * Math.max(0, d.gapW[x] - 0.1)); P[5].set(TXO + b.jit * 2.6, TB + 1.6, b.jz * 0.5); ts = [0.45, 0.16, 0.2, 0.3, 0.55]; }
      const [seg] = follow(P, ts, b.t, _v);
      if (seg >= 5) { WF.tot++; if (b.el) WF.el++; this.balls.splice(k, 1); continue; }
      if (seg === 2 || seg === 3) busy[i] = 1;
      if (seg >= 4 && !b.el) { this.fb.add(_v.x, _v.y, _v.z, C.photon, 0.85, 1.4); this.glows.add(_v.x, _v.y, _v.z, C.photon, 0.7, 0.5); }
      else { this.fb.add(_v.x, _v.y, _v.z, C.neutron, 1, 1.2); this.glows.add(_v.x, _v.y, _v.z, C.neutron, 0.8, 0.4); }
    }
    this.fb.end();
    // the resonances
    this.res.begin();
    for (let i = 0; i < 8; i++) { const hb = i === this.hover ? 1.3 : 1; this.res.add(XR, Yc(i), 0, C.warm, 1, 1.1 * hb); this.glows.add(XR, Yc(i), 0, C.warm, busy[i] ? 1.7 : 1.1, busy[i] ? 0.8 : 0.25 * hb); }
    this.res.end(); this.glows.end();
    if (WF.tot > 400) { WF.el = Math.round(WF.el / 2); WF.tot = Math.round(WF.tot / 2); }
    // the trays
    const back = WF.el, on = WF.tot - WF.el, mx = Math.max(back, on, CAP * 0.6);
    this.pile.begin();
    [[TXB, back, C.neutron], [TXO, on, C.photon]].forEach(([x, c, col]) => { const n = mx > CAP ? Math.round(c * CAP / mx) : c; for (let k = 0; k < n; k++) { heapPos(k, WIDE, DEEP, PITCH, _v); this.pile.add(x + _v.x, TB + _v.y, _v.z, col, 1, 1); } });
    this.pile.end();
    this.tB.set(`back out the entrance: ${back} of ${WF.tot}`); this.tO.set(`out another door: ${on}`);
    this.hint.set(!WF.tot && !this.balls.length && WF.queue <= 0 ? 'press Fire to send neutrons in' : ''); this.hint.visible = !WF.tot && !this.balls.length && WF.queue <= 0;
  },
  tip(hit, S) {
    this.hover = hit && hit.object.userData.row != null ? hit.object.userData.row : -1; if (this.hover < 0) return '';
    const WF = S.wf, i = this.hover, x = WF.x[i], sy = sum(WF.y[i].slice(0, this.N || 1));
    return `<b>resonance ${i + 1}</b><br>entrance x = ${x.toFixed(2)}, other doors Σy = ${sy.toFixed(2)}<br>back out: x / (x + Σy) = ${pct(x / (x + sy))}`;
  },
};
