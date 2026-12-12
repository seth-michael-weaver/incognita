import { THREE, C, clamp, lerp, smooth, TAU, SMALL, REDUCED, label, glowSprite, fresnelBall, dashed, arrow, Pool } from '../engine.js?v=1c56e83d';
import { INK, SOFT, FAINT, WARM, BLUE, Chart, Ribbon, Fill, tag, marker, put, secondChance, ringTex } from './common.js?v=1c56e83d';

// ================================================================ step 6: two components, and a second escape
// Top: the two-step picture. A nucleus in the three-exciton stage (2 particles, 1 hole) sends out a fast neutron; the
// residual still holds 1 particle and 1 hole, and that particle may escape too before its next collision.
// Bottom left: the toy estimate of that chance against the incident energy, read square on, with the 20 MeV line where
// the engine switches multiple pre-equilibrium on and a dot at the slider's energy. Bottom right: the same chance as
// 100 residual nuclei; the lit ones send out a second fast neutron.
const L = SMALL
  ? { cx: -8.6, cy: -14.5, w: 15.5, h: 7.5, ax: -6, bx: 1.5, sy: 11.4, tx: 0, ty: 2.2, tz: 0, ts: 0.62, fx: 4, fy: 2.5 }
  : { cx: -15.2, cy: -8, w: 16.5, h: 9, ax: -11.5, bx: -2.5, sy: 7.2, tx: 9.8, ty: -3.2, tz: 0, ts: 0.74, fx: 6.5, fy: 4 };
const E0 = 5, E1 = 60, LOOP = 4.2;
const s6 = {
  cam: SMALL ? [[-2, 0.5, 45.4], [-2, -1.3, 0]] : [[-0.8, 4.0, 36], [-0.8, 0.9, 0]],
  build(g, S) {
    const mp = []; for (let e = 5; e <= 60; e += 2.5) mp.push([e, secondChance(e)]); this.mp = mp;
    // round ticks (0, 3, 6, 9, 12 % for this curve): the top is the curve's peak plus a margin, rounded up to a step
    const top = Math.max(...mp.map((p) => p[1])) * 1.1 || 0.01, stp = [0.005, 0.01, 0.02, 0.025, 0.03, 0.05, 0.1, 0.2, 0.25].find((s) => top / s <= 5) || 0.25;
    const mx = Math.ceil(top / stp) * stp; this.mx = mx;
    const yt = []; for (let f = 0; f <= mx + 1e-9; f += stp) yt.push([f, `${+(100 * f).toFixed(1)} %`]);
    const ch = (this.ch = new Chart(g, { x: L.cx, y: L.cy, w: L.w, h: L.h, xr: [E0, E1], yr: [0, mx], yt, pad: [3.0, 0.8, 2.5, 1.9],
      xt: [[5, '5'], [20, '20'], [40, '40'], [60, '60']], title: 'chance of a second fast emission (toy estimate)', xlab: 'incident neutron energy (MeV)' }));
    const pts = mp.map(([e, f]) => [ch.X(e), ch.Y(f)]);
    new Fill(ch.grp, pts.length, C.neutron, 0.08).set(pts, 0); new Ribbon(ch.grp, pts.length, 0.16, C.neutron, { z: 0.06, order: 6 }).set(pts);
    const x20 = ch.X(20); ch.grp.add(dashed([[x20, 0, 0.04], [x20, L.h, 0.04]], C.warm, 0.3, 0.25, 0.85));
    ch.grp.add(put(tag({ size: 0.76, anchor: 'left', color: WARM, weight: 600 }).set('20 MeV: multiple pre-equilibrium on'), x20 + 0.3, L.h - 0.6, 0.15));
    this.dot = marker(ch.grp, C.neutron, 0.22); this.dl = tag({ size: 0.86, anchor: 'center', color: BLUE, weight: 700 }); ch.grp.add(this.dl);
    // ---- the two-step picture
    const mk = (x, r, txt1, txt2) => {
      const grp = new THREE.Group(); grp.position.set(x, L.sy, 0); g.add(grp);
      const sh = fresnelBall(r, C.warm, 2.2, 0.8); grp.add(sh); const core = glowSprite(C.warm, r * 2.6, 0.35); grp.add(core);
      grp.add(put(label(txt1, { size: 0.86, anchor: 'center', color: INK, weight: 600 }), 0, -r - 0.75, 0));
      grp.add(put(label(txt2, { size: 0.74, anchor: 'center', color: SOFT }), 0, -r - 1.55, 0));
      sh.userData.nuc = txt1; return { grp, sh, core };
    };
    this.A = mk(L.ax, 1.5, '2p1h', '(2 particles, 1 hole)'); this.B = mk(L.bx, 1.3, 'residual: 1p1h', '(1 particle, 1 hole)');
    const ar = arrow(C.soft, 0.06); ar.set(new THREE.Vector3(L.ax + 2.0, L.sy, 0), new THREE.Vector3(L.bx - 1.8, L.sy, 0)); ar.mat.opacity = 0.6; g.add(ar);
    // two short lines, so the caption fits between the two nuclei
    const am = (L.ax + 1.5 + L.bx - 1.3) / 2;
    g.add(put(label('after the first', { size: 0.72, anchor: 'center', color: SOFT }), am, L.sy + 1.55, 0), put(label('neutron leaves', { size: 0.72, anchor: 'center', color: SOFT }), am, L.sy + 0.75, 0));
    // the excitons inside: particles (small blue balls) and holes (open orange rings)
    this.inner = new Pool(g, 8, 0.2, false);
    this.hole = [0, 1].map(() => { const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTex(), color: new THREE.Color(C.warm).multiplyScalar(1.2), transparent: true, depthWrite: false })); h.scale.setScalar(0.5); h.renderOrder = 6; g.add(h); return h; });
    this.fly = new Pool(g, 4, 0.26, false); this.flyGlow = [0, 1].map(() => { const s = glowSprite(C.neutron, 1.4, 0); g.add(s); return s; });
    this.n1 = tag({ size: 0.78, anchor: 'left', color: BLUE, weight: 600, bg: false }).set('first fast neutron'); this.n2 = tag({ size: 0.78, anchor: 'left', color: BLUE, weight: 600, bg: false });
    g.add(this.n1, this.n2);
    // ---- 100 residual nuclei
    const T = (this.tray = new THREE.Group()); T.position.set(L.tx, L.ty, L.tz); T.rotation.x = 0.55; g.add(T);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(10 * L.ts + 0.5, 0.12, 10 * L.ts + 0.5), new THREE.MeshStandardMaterial({ color: 0x1a2438, emissive: C.cool, emissiveIntensity: 0.06, roughness: 0.5, transparent: true, opacity: 0.8 }));
    plate.position.y = -0.22; plate.userData.tray = true; T.add(plate);
    this.cells = new Pool(T, 100, L.ts * 0.3, true); this.ups = new Pool(T, 100, L.ts * 0.3, false);
    // which cells light first: a fixed shuffle, so raising the energy only ever adds lit cells
    const order = [...Array(100).keys()]; let s = 12345; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 99; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; } this.order = order; this.rank = new Int16Array(100); order.forEach((c, k) => (this.rank[c] = k));
    this.tc1 = put(tag({ size: 0.86, anchor: 'center', color: INK, weight: 600, bg: false }), L.tx, L.ty - 4.6, 1.5);
    this.tc2 = put(tag({ size: 0.8, anchor: 'center', color: SOFT, weight: 500, bg: false }), L.tx, L.ty - 5.6, 1.5);
    this.tc0 = put(label('100 residual nuclei', { size: 0.8, anchor: 'center', color: SOFT }), L.tx, L.ty + 4.6, -1.0);
    g.add(this.tc1, this.tc2, this.tc0);
    this.pickables = [ch.pick, this.A.sh, this.B.sh, plate]; this.key = ''; this.f = 0;
  },
  enter(S) { if (S.einKeep == null) S.einKeep = S.target.Ein; S.to('Ein', 30); },
  frame(S, dt) {
    const E = clamp(S.Ein, E0, E1), key = E.toFixed(2), ch = this.ch;
    if (key !== this.key) { this.key = key; this.f = secondChance(E); }
    const f = this.f, x = ch.X(E), y = ch.Y(f);
    this.dot.position.set(x, y, 0.12); this.dl.set(`${E.toFixed(0)} MeV: ${(100 * f).toFixed(1)} %`).position.set(clamp(x, 2, L.w - 2), Math.min(y + 0.85, L.h - 0.2), 0.2);
    // ---- the two-step picture, on a loop (a still frame with reduced motion: both neutrons on their way)
    const t = REDUCED || dt === 0 ? 0.62 : ((S.time % LOOP) + LOOP) % LOOP / LOOP, now = S.time, inner = this.inner;
    inner.begin();
    const orb = (cx, k, r, ph) => [cx + r * Math.cos(now * 1.3 + ph), L.sy + 0.45 * r * Math.sin(now * 1.7 + ph), r * Math.sin(now * 1.3 + ph)];
    const u1 = smooth(0.08, 0.4, t), u2 = smooth(0.55, 0.92, t);
    // A: two particles (one leaves at u1), one hole
    const pa = orb(L.ax, 0, 0.75, 0), pb = orb(L.ax, 1, 0.7, 2.4); inner.add(...pa, C.neutron, 1, 1.4);
    if (t < 0.08) inner.add(...pb, C.neutron, 1, 1.4);
    this.hole[0].position.set(L.ax + 0.2, L.sy - 0.5, 0.9);
    // B: one particle (it leaves at u2 for the lucky ones), one hole
    const lit = t > 0.4; this.B.core.material.opacity = lit ? 0.45 : 0.15; this.B.sh.material.uniforms.k.value = lit ? 0.85 : 0.35;
    const pc = orb(L.bx, 2, 0.6, 1.1); if (lit && t < 0.55) inner.add(...pc, C.neutron, 1, 1.4);
    this.hole[1].visible = lit; this.hole[1].position.set(L.bx - 0.2, L.sy - 0.45, 0.8);
    inner.end();
    const fly = this.fly; fly.begin();
    const p1 = [lerp(pb[0], L.ax + 3.2, u1), L.sy + lerp(0, L.fy, u1), lerp(pb[2], 2.5, u1)], o1 = t > 0.08 && t < 0.5 ? 1 - smooth(0.4, 0.5, t) : 0;
    if (o1 > 0) fly.add(...p1, C.neutron, 1, 2.0 * o1 + 0.2);
    this.flyGlow[0].material.opacity = 0.6 * o1; this.flyGlow[0].position.set(...p1);
    this.n1.visible = o1 > 0.05; this.n1.material.opacity = o1; this.n1.position.set(p1[0] + 0.6, p1[1], p1[2]);
    const p2 = [lerp(pc[0], L.bx + L.fx, u2), L.sy + lerp(0, 2.4, u2), lerp(pc[2], 2.5, u2)], o2 = t > 0.55 ? 1 - smooth(0.92, 1, t) : 0;
    if (o2 > 0) fly.add(...p2, C.neutron, 1, 2.0 * o2 + 0.2);
    this.flyGlow[1].material.opacity = 0.6 * o2; this.flyGlow[1].position.set(...p2);
    this.n2.visible = o2 > 0.05; this.n2.material.opacity = o2; this.n2.set(`a second one? chance ${(100 * f).toFixed(1)} %`); if (SMALL) this.n2.position.set(L.bx - 4, L.sy + 2.4, 0); else this.n2.position.set(p2[0] - 1.5, p2[1] + 0.9, p2[2]);
    fly.end();
    // ---- 100 residual nuclei: round(100 f) of them send out a second neutron (each on its own beat)
    const k = Math.round(100 * f), cells = this.cells, ups = this.ups, s = L.ts; cells.begin(); ups.begin();
    for (let c = 0; c < 100; c++) {
      const cx = ((c % 10) - 4.5) * s, cz = (Math.floor(c / 10) - 4.5) * s, on = this.rank[c] < k;
      cells.add(cx, 0, cz, C.warm, on ? 1.15 : 1, on ? 1.5 : 0.5);
      if (on) { const ph = REDUCED || dt === 0 ? 0.5 : ((now * 0.55 + this.rank[c] * 0.37) % 1), a = smooth(0, 0.12, ph) * (1 - smooth(0.75, 1, ph)); ups.add(cx, 0.45 + ph * 2.0, cz, C.neutron, a + 0.3, 1.1 * a + 0.1); }
    }
    cells.end(); ups.end();
    this.tc1.set(f < 0.005 ? 'fewer than 1 in 100 residual nuclei' : `about ${(100 * f).toFixed(1)} in 100 residual nuclei`);
    this.tc2.set(SMALL ? 'send out a second fast neutron' : 'send out a second fast neutron (blue, rising)');
  },
  tip(hit, S) {
    if (!hit) return ''; const u = hit.object.userData;
    if (u.nuc === '2p1h') return '<b>The three-exciton stage</b><br>2 particles and 1 hole. One particle leaves as the first fast neutron.';
    if (u.nuc) return '<b>The residual nucleus</b><br>It still holds 1 particle and 1 hole. If the particle escapes before its next collision, that is a second fast neutron.';
    if (u.tray) return `<b>100 residual nuclei at ${S.Ein.toFixed(0)} MeV</b><br>The lit ones (${Math.round(100 * this.f)}) send out a second fast neutron; the rest collide again and settle.`;
    const lp = this.ch.local(hit); if (!lp) return ''; const e = clamp(this.ch.xAt(lp.x), E0, E1);
    return `<b>${e.toFixed(1)} MeV</b><br>chance of a second fast emission: ${(100 * secondChance(e)).toFixed(2)} % (toy estimate)`;
  },
};
export default s6;
