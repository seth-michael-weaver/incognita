import { THREE, C, HEX, clamp, lerp, SMALL, REDUCED, glowSprite, fresnelBall, ball, dashed } from '../engine.js?v=842dc8ba';
import { calc, MU, RF, eTxt, INK, SOFT, FAINT, WARM, lab, dlab, segs, boxEdges, Flow, arcAt, pickW } from './common.js?v=842dc8ba';

// ================================================================ step 1: a transmission for every channel
// A row of glass columns on a floor, one per (l, j) of the incident neutron (pairs for l = 1..6: hollow j = l - 1/2,
// solid j = l + 1/2). Each column is filled to its transmission T_lj (linear scale; the dashed line at the top is T = 1,
// the faint frames show how far a column could fill). Neutrons climb the columns and fly into the compound nucleus (the
// orange ball at the right) at rates set by (2j + 1) T, as in the 2D chapter; the ball's size follows sigma_CN, whose
// value is written under it. Raising the energy opens the columns one by one, from l = 0 upwards.
const NL = 7, HT = 10, X0 = -11, SLOT = 3.0, CW = 0.72, CD = 0.72, DQ = 0.48, CNX = 11.6, CNY = 6.2, ZF = CD / 2 + 0.16;
const COLS = [];
for (let l = 0; l < NL; l++) [l - 0.5, l + 0.5].forEach((j, q) => { if (j < 0) return; const xc = X0 + l * SLOT; COLS.push({ l, j, q, x: l === 0 ? xc : xc + (q ? DQ : -DQ) }); });
const jTxt = (j) => `${Math.round(2 * j)}/2`;
const fmtT = (T) => (T >= 0.1 ? T.toFixed(2) : T.toFixed(3));
const _p = [0, 0, 0];

const tlj = {
  cam: SMALL ? [[2.2, 6.5, 33], [0.6, 4.4, 0]] : [[3.4, 7.7, 30.8], [0.5, 4.4, 0]],
  build(g) {
    const XL = X0 - 1.4, XR = X0 + (NL - 1) * SLOT + 1.3;
    // the floor and the scale: a ruler at the left (0 .. 1), faint lines across, the dashed T = 1 line
    const floor = new THREE.Mesh(new THREE.BoxGeometry(XR - XL, 0.2, 2.6), new THREE.MeshStandardMaterial({ color: 0x1a2336, emissive: C.cool, emissiveIntensity: 0.05, roughness: 0.4, metalness: 0.3 }));
    floor.position.set((XL + XR) / 2, -0.1, 0); g.add(floor);
    const grid = [], tk = [[[XL, 0, -0.5], [XL, HT, -0.5]]];
    [0.25, 0.5, 0.75].forEach((t) => grid.push([[XL, t * HT, -0.5], [XR, t * HT, -0.5]]));
    [0, 0.25, 0.5, 0.75, 1].forEach((t) => { tk.push([[XL - 0.25, t * HT, -0.5], [XL, t * HT, -0.5]]); lab(g, t === 0 ? '0' : t === 1 ? '1' : String(t), XL - 0.4, t * HT, -0.5, { size: 0.7, anchor: 'right', color: SOFT }); });
    g.add(segs(grid, C.line, 0.9), segs(tk, C.soft, 0.7));
    g.add(dashed([[XL, HT, 0.4], [XR, HT, 0.4]], C.faint, 0.4, 0.3, 0.8));
    lab(g, 'T = 1', XR + 0.2, HT, 0.4, { size: 0.74, anchor: 'left', color: FAINT });
    lab(g, 'transmission Tₗⱼ of the incident neutron', XL - 1.2, HT + 1.9, 0, { size: 0.86, anchor: 'left', color: INK, weight: 600 });
    // the columns: a fill whose height is T, and a faint frame up to T = 1; the hollow ones (j = l - 1/2) are glass with bright edges
    const geo = new THREE.BoxGeometry(CW, 1, CD); geo.translate(0, 0.5, 0);
    const solidM = new THREE.MeshStandardMaterial({ color: C.neutron, emissive: C.neutron, emissiveIntensity: 0.32, roughness: 0.35, transparent: true, opacity: 0.95 });
    const hollowM = new THREE.MeshStandardMaterial({ color: C.neutron, emissive: C.neutron, emissiveIntensity: 0.15, roughness: 0.35, transparent: true, opacity: 0.1, depthWrite: false });
    this.cols = COLS.map((c) => { const m = new THREE.Mesh(geo, c.q === 0 ? hollowM : solidM); m.position.set(c.x, 0, 0); m.scale.y = 0.001; m.userData.c = c; g.add(m); return m; });
    const fr = new Float32Array(COLS.length * 72); COLS.forEach((c, k) => boxEdges(fr, k, c.x - CW / 2, c.x + CW / 2, 0, HT, -CD / 2, CD / 2));
    const frG = new THREE.BufferGeometry(); frG.setAttribute('position', new THREE.BufferAttribute(fr, 3));
    g.add(new THREE.LineSegments(frG, new THREE.LineBasicMaterial({ color: 0x33405c, transparent: true, opacity: 0.3 })));
    this.hollow = COLS.map((c, k) => k).filter((k) => COLS[k].q === 0);
    const he = new THREE.BufferGeometry(); he.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.hollow.length * 72), 3).setUsage(THREE.DynamicDrawUsage));
    this.hEdge = new THREE.LineSegments(he, new THREE.LineBasicMaterial({ color: 0x8fbaff })); this.hEdge.frustumCulled = false; g.add(this.hEdge);
    // the numbers: T above each column (a pair's two numbers staggered, as in 2D); l under each pair
    this.tl = COLS.map((c) => dlab(g, c.x, 0, 0.3, { size: 0.7, anchor: 'center', color: SOFT }));
    for (let l = 0; l < NL; l++) lab(g, `l = ${l}`, X0 + l * SLOT, -0.85, 1.0, { size: 0.84, anchor: 'center', color: INK, weight: 600 });
    lab(g, 'hollow: j = l − ½ · solid: j = l + ½', X0 + 3 * SLOT, -2.05, 1.0, { size: 0.78, anchor: 'center', color: SOFT });
    // the compound nucleus: an orange ball whose size follows sigma_CN
    this.cn = ball(C.warm, 1, 0.75); this.cn.position.set(CNX, CNY, 0); g.add(this.cn);
    this.shell = fresnelBall(1, C.warm, 2.4, 0.5); this.shell.position.copy(this.cn.position); g.add(this.shell);
    this.glow = glowSprite(C.warm, 4, 0.35); this.glow.position.copy(this.cn.position); g.add(this.glow);
    this.cnL = lab(g, 'compound nucleus', CNX, 0, 0, { size: 0.8, anchor: 'center', color: WARM, weight: 600 });
    this.sig = dlab(g, CNX, 0, 0, { size: 0.9, anchor: 'center', color: INK, weight: 600, serif: true });
    this.cap = dlab(g, XL - 1.2, -3.3, 1.0, { size: 0.82, anchor: 'left', color: SOFT });
    this.flow = new Flow(g, 260, 0.15);
    this.cn.userData.cn = true; this.pickables = [...this.cols, this.cn];
    this.T = new Float32Array(COLS.length); this.w = new Float32Array(COLS.length); this.spawn = 0; this.r = 1;
  },
  frame(S, dt) {
    S.Eshow = Math.pow(10, S.lgE);
    const E = S.Eshow, Tlj = calc().Tlj; let tot = 0;
    COLS.forEach((c, k) => { const T = Tlj(c.l, c.j, E); this.T[k] = T; this.w[k] = (2 * c.j + 1) * T; tot += this.w[k]; });
    // columns and their numbers
    const he = this.hEdge.geometry.attributes.position.array;
    COLS.forEach((c, k) => {
      const T = this.T[k], h = Math.max(0.001, T * HT); this.cols[k].scale.y = h;
      const l = this.tl[k]; l.visible = !SMALL && T > 0.004;
      if (l.visible) { l.set(fmtT(T)); l.position.y = h + (c.q === 0 && c.l > 0 ? 0.5 : c.l > 0 ? 1.3 : 0.55); }
    });
    this.hollow.forEach((k, i) => { const c = COLS[k]; boxEdges(he, i, c.x - CW / 2, c.x + CW / 2, 0, Math.max(0.001, this.T[k] * HT), -CD / 2, CD / 2); });
    this.hEdge.geometry.attributes.position.needsUpdate = true;
    // the compound nucleus (2D: radius 10 + 8 sqrt(sigma) px, at most 46), sigma_CN in barns with g_J = (2j + 1) / 2 for I = 0
    const kk = 0.2197 * MU * Math.sqrt(E), sig = 10 * Math.PI / (kk * kk) * tot / 2 / 1000, R = clamp(10 + 8 * Math.sqrt(sig), 10, 46) / 46 * 2.1;
    this.r = R; const pulse = 1 + 0.03 * Math.sin(S.time * 3);
    this.cn.scale.setScalar(R * 0.62 * pulse); this.shell.scale.setScalar(R * pulse); this.glow.scale.setScalar(R * 4.2);
    this.cnL.position.y = CNY - R - 0.75; this.sig.position.y = CNY - R - 1.8; this.sig.set(`σ(CN) ≈ ${sig.toFixed(2)} b`);
    this.cap.set(`E = ${eTxt(E)} · kR = ${(kk * RF).toFixed(2)}`);
    // neutrons climb the columns and fly into the compound nucleus, chosen with weight (2j + 1) T
    const fl = this.flow;
    if (REDUCED) {
      fl.begin(S.time);
      COLS.forEach((c, k) => {
        const n = Math.round(30 * this.w[k] / Math.max(tot, 1e-9)); const top = this.T[k] * HT;
        for (let i = 0; i < n; i++) {
          const u = (i + 0.5) / n;
          if (u < 0.45) fl.add(c.x, top * (u / 0.45), ZF, C.neutron, 1);
          else { arcAt(_p, c.x, top, ZF, CNX - R, CNY, 0.4, (c.x + CNX) / 2, Math.max(top, CNY) + 3, 2.4, (u - 0.45) / 0.55); fl.add(_p[0], _p[1], _p[2], C.neutron, 1); }
        }
      });
      fl.end(); return;
    }
    this.spawn += dt * 14;
    while (this.spawn > 1) {
      this.spawn -= 1; if (tot <= 0) continue; const k = pickW(this.w), c = COLS[k], top = this.T[k] * HT;
      fl.spawn(c.x, 0, ZF, c.x, top, ZF, c.x, top / 2, ZF, S.time, 0.7, C.neutron, 1, true);
      fl.spawn(c.x, top, ZF, CNX - R * 0.4, CNY, 0.3, (c.x + CNX) / 2, Math.max(top, CNY) + 3, 2.4, S.time + 0.7, 0.8, C.neutron, 1);
    }
    fl.begin(S.time); fl.end();
  },
  tip(hit) {
    if (!hit) return ''; const u = hit.object.userData;
    if (u.cn) return '<b>The compound nucleus</b><br>Its size here follows σ(CN): the sum of what all the columns feed in, each with the weight g<sub>J</sub> T.';
    if (u.c) { const c = u.c, T = this.T[COLS.indexOf(c)]; return `<b>l = ${c.l}, j = ${jTxt(c.j)}</b><br>transmission T = ${fmtT(T)}<br>it feeds the compound nucleus with weight (2j + 1) T = ${(2 * c.j + 1) * T >= 0.1 ? ((2 * c.j + 1) * T).toFixed(2) : ((2 * c.j + 1) * T).toFixed(3)}`; }
    return '';
  },
};

export default tlj;
