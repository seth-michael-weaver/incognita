import { THREE, C, clamp, SMALL, label } from '../engine.js?v=ad7d4343';
import { INK, SOFT, FAINT, WARM, SCOL, SHEX, Chart, Ribbon, Fill, tag, marker, put, sci, sup, chainOf, NE, SIGCN } from './common.js?v=ad7d4343';

// ================================================================ step 4: the high-energy tail
// The neutron spectrum on a log scale, read square on: each stage's part (dashed, in its stage colour), the evaporation
// (orange, dotted) and the total (solid white over a blue fill). A marker sweeps across the outgoing energies; beside
// the chart a glass column shows what the spectrum is made of at that energy, stage by stage: near the end point it is
// almost all n = 3, at 1 to 2 MeV almost all evaporation.
const L = SMALL
  ? { cx: -9.4, cy: -2, w: 17, h: 10.5, jx: 0, jy: 12.2, jh: 5.5, jr: 0.9, horiz: true }
  : { cx: -15.6, cy: -5, w: 19.5, h: 13, jx: 8.9, jy: -5, jh: 13, jr: 1.15 };
const Y0 = 1e-2, Y1 = 1e3;
const s4 = {
  cam: SMALL ? [[-2, 8, 37.5], [-2, 6.9, 0]] : [[-1.6, 3.6, 36], [-1.6, 1.3, 0]],
  build(g) {
    const yt = []; for (let d = -2; d <= 3; d++) yt.push([Math.pow(10, d), d === 0 ? '1' : `10${sup(d)}`]);
    const ch = (this.ch = new Chart(g, { x: L.cx, y: L.cy, w: L.w, h: L.h, xr: [0, 20], yr: [Y0, Y1], ylog: true, yt, pad: [2.9, 0.8, 2.5, 1.9], title: 'dσ/dε (mb/MeV), log scale', xlab: 'outgoing neutron energy ε (MeV)' }));
    this.fill = new Fill(ch.grp, NE, C.neutron, 0.07, 0.01);
    this.stc = SCOL.map((c, k) => new Ribbon(ch.grp, NE, 0.075, c, { dash: [0.35, 0.22], opacity: 0.95, z: 0.03 + 0.003 * k }));
    this.evr = new Ribbon(ch.grp, NE, 0.1, C.warm, { dash: [0.18, 0.18], z: 0.08, order: 6 });
    this.tot = new Ribbon(ch.grp, NE, 0.16, 0xe8ecf3, { z: 0.07, order: 6 });
    this.stl = SHEX.map((c, k) => { const l = tag({ size: 0.76, anchor: 'center', color: c, weight: 600 }).set(`n = ${2 * k + 3}`); ch.grp.add(l); return l; });
    this.evl = tag({ size: 0.78, anchor: 'left', color: WARM, weight: 600 }).set('evaporation'); ch.grp.add(this.evl);
    // the sweep
    this.sw = new THREE.Mesh(new THREE.PlaneGeometry(0.05, L.h), new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0.5, depthWrite: false })); ch.grp.add(this.sw);
    this.dot = marker(ch.grp, 0xe8ecf3, 0.2);
    this.swl = tag({ size: 0.8, anchor: 'left', color: INK, weight: 600 }); ch.grp.add(this.swl);
    this.cap = put(tag({ size: SMALL ? 0.9 : 1.0, anchor: 'center', color: INK, weight: 600, serif: true }), L.cx + L.w / 2, L.cy - 3.6, 0); g.add(this.cap);
    // the column: what the spectrum is made of at the swept energy (bottom n = 3 ... n = 11, evaporation on top)
    const jg = new THREE.CylinderGeometry(L.jr, L.jr, 1, 36); jg.translate(0, 0.5, 0);
    this.jar = new THREE.InstancedMesh(jg, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, envMapIntensity: 0.15 }), 6);
    this.jar.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.jar.frustumCulled = false; this.jar.userData.jar = true;
    const cc = new THREE.Color(); for (let k = 0; k < 6; k++) this.jar.setColorAt(k, cc.set(k < 5 ? SCOL[k] : C.warm).multiplyScalar(k < 5 ? 0.85 : 1));
    g.add(this.jar);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(L.jr + 0.12, L.jr + 0.12, L.jh, 36, 1, true), new THREE.MeshStandardMaterial({ color: 0x9fc8ff, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }));
    glass.position.set(L.jx, L.jy + L.jh / 2, 0); g.add(glass);
    this.jt = put(tag({ size: 0.86, anchor: 'center', color: INK, weight: 600, bg: false }), L.jx, L.jy + L.jh + 1.7, 0); g.add(this.jt);
    g.add(put(label('made of:', { size: 0.78, anchor: 'center', color: SOFT }), L.jx, L.jy + L.jh + 0.75, 0));
    g.add(put(label('100 %', { size: 0.7, anchor: 'right', color: FAINT }), L.jx - L.jr - 0.35, L.jy + L.jh, 0), put(label('0', { size: 0.7, anchor: 'right', color: FAINT }), L.jx - L.jr - 0.35, L.jy + 0.1, 0));
    this.jl = []; for (let k = 0; k < 6; k++) { const l = tag({ size: 0.78, anchor: 'left', color: k < 5 ? SHEX[k] : WARM, weight: 600, bg: false }); g.add(l); this.jl.push(l); }
    this.pickables = [ch.pick, this.jar]; this.key = ''; this.m = new THREE.Matrix4(); this.tt = new Float64Array(NE);
  },
  frame(S, dt) {
    const Cc = chainOf(S, S.Ein), ch = this.ch, key = S.Ein.toFixed(2), tot = this.tt;
    if (key !== this.key) {
      this.key = key; ch.xr[1] = Cc.emax;
      const step = Cc.emax > 30 ? 10 : 5, xt = []; for (let e = 0; e <= Cc.emax + 1e-9; e += step) xt.push([e, `${e}`]); ch.xTicks(xt);
      const X = (i) => ch.X((i + 0.5) * Cc.de), Y = (v) => ch.Y(v), ok = (v) => v > Y0 && v < Y1 * 1.2;
      for (let i = 0; i < NE; i++) tot[i] = Cc.ev[i];
      Cc.st.forEach((q, k) => {
        const pts = []; let last = -1;
        for (let i = 0; i < NE; i++) { const v = SIGCN * q.P * q.tau * q.sp[i]; tot[i] += v; pts.push(ok(v) ? [X(i), Y(v)] : null); if (pts[i]) last = i; }
        this.stc[k].set(pts);
        // the stage's name sits on its curve: n = 3 far out on the tail, the later (softer) ones at mid range
        const vis = pts.map((p, i) => (p ? i : -1)).filter((i) => i >= 0), at = !vis.length ? -1 : k === 0 ? vis[Math.floor(vis.length * 0.78)] : vis[vis.length - 1];
        // the later stages are named where their curves run out at the bottom of the chart, which spreads the names apart
        this.stl[k].visible = at >= 0; if (at >= 0) this.stl[k].position.set(pts[at][0] + (k === 0 ? 0 : 0.55), pts[at][1] + (k === 0 ? 0.55 : 0.45), 0.2);
      });
      const ev = []; for (let i = 0; i < NE; i++) ev.push(ok(Cc.ev[i]) ? [X(i), Y(Cc.ev[i])] : null); this.evr.set(ev);
      const ei = Math.min(NE - 1, 6), ep = ev[ei]; this.evl.visible = !!ep; if (ep) this.evl.position.set(ep[0] + 0.35, ep[1] + 0.75, 0.2);
      const tp = []; for (let i = 0; i < NE; i++) tp.push([X(i), Y(clamp(tot[i], Y0, Y1))]); this.tot.set(tp); this.fill.set(tp, 0);
      this.cap.set(`pre-equilibrium ${(100 * Cc.emitted).toFixed(0)} % of the emission · solid: total`);
    }
    // the sweep: an energy runs across the spectrum; the column shows the mix there
    const u = (((S.time * 0.09) % 1) + 1) % 1, i = Math.min(NE - 1, Math.floor(u * NE)), e = (i + 0.5) * Cc.de, x = ch.X(e), tt = Math.max(tot[i], 1e-12), y = ch.Y(clamp(tt, Y0, Y1));
    this.sw.position.set(x, L.h / 2, 0.04); this.dot.position.set(x, y, 0.12);
    const v3 = SIGCN * Cc.st[0].P * Cc.st[0].tau * Cc.st[0].sp[i];
    this.swl.set(`ε = ${e.toFixed(1)} MeV: ${(100 * v3 / tt).toFixed(0)} % from n = 3`);
    const wl = this.swl.scale.x, right = x + 0.4 + wl < L.w + 0.6; this.swl.center.x = right ? 0 : 1;
    this.swl.position.set(right ? x + 0.4 : x - 0.4, clamp(y + 0.8, 0.6, L.h - 0.4), 0.2);
    // the column
    const parts = Cc.st.map((q) => SIGCN * q.P * q.tau * q.sp[i]); parts.push(Cc.ev[i]);
    let acc = 0; const H = L.jh - 0.04, labs = [];
    parts.forEach((v, k) => {
      const f = v / tt, hgt = Math.max(0.0005, f * H);
      this.m.makeScale(1, hgt, 1).setPosition(L.jx, L.jy + 0.02 + acc * H, 0); this.jar.setMatrixAt(k, this.m);
      if (f > 0.04) labs.push({ k, y: L.jy + (acc + f / 2) * H, f }); else this.jl[k].visible = false;
      acc += f;
    });
    this.jar.instanceMatrix.needsUpdate = true;
    labs.sort((a, b) => a.y - b.y); for (let j = 1; j < labs.length; j++) labs[j].y = Math.max(labs[j].y, labs[j - 1].y + 0.95);
    labs.forEach((q) => { const l = this.jl[q.k]; l.visible = true; l.set(`${q.k < 5 ? `n = ${2 * q.k + 3}` : 'evaporation'}: ${(100 * q.f).toFixed(0)} %`); l.position.set(L.jx + L.jr + 0.45, q.y, 0); });
    this.jt.set(`at ε = ${e.toFixed(1)} MeV`);
    this.tip_i = i;
  },
  tip(hit, S) {
    if (!hit) return ''; const Cc = chainOf(S, S.Ein);
    let i = this.tip_i;
    const lp = this.ch.local(hit);
    if (lp) i = clamp(Math.floor((this.ch.xAt(lp.x) / Cc.de)), 0, NE - 1); else if (!hit.object.userData.jar) return '';
    const e = (i + 0.5) * Cc.de, parts = Cc.st.map((q) => SIGCN * q.P * q.tau * q.sp[i]), ev = Cc.ev[i], t = parts.reduce((a, b) => a + b, ev);
    return `<b>ε = ${e.toFixed(1)} MeV: ${sci(t, 2)} mb/MeV in all</b><br>` + parts.map((v, k) => `n = ${2 * k + 3}: ${(100 * v / t).toFixed(1)} %`).join(' · ') + `<br>evaporation: ${(100 * ev / t).toFixed(1)} %`;
  },
};
export default s4;
