import { THREE, C, clamp, SMALL, label } from '../engine.js?v=1c56e83d';
import { INK, SOFT, FAINT, WARM, BLUE, SHEX, Chart, Stairs, tag, put, sci, sup, chainOf, escShare, tagOf } from './common.js?v=1c56e83d';

// ================================================================ step 2: transition and emission rates
// Above: the two rates of each stage as bars on a log scale, read square on: orange lambda+ (the next collision) and
// blue W (a neutron escapes), with W/lambda+ over each pair. Below them, the same five stages as a staircase: a stream
// of nuclei (orange balls) steps down it towards the compound nucleus; at each stage a share W/(lambda+ + W) of them
// send out a neutron instead (the ball turns blue and flies off). The energy slider changes both at once.
const L = SMALL
  ? { cx: -11, cy: 2.2, w: 20, h: 8.5, sy: -2.6, sdy: 0.7, sz: 2.2, by: -8.3, pw: 2.3 }
  : { cx: -13, cy: 3.6, w: 22, h: 9.5, sy: -0.5, sdy: 0.8, sz: 2.4, by: -5.2, pw: 2.9 };
const Y0 = 1e17, Y1 = 1e23, BW = SMALL ? 1.1 : 1.25;
const s2 = {
  cam: SMALL ? [[-0.75, 2.4, 34.5], [-0.75, 0.6, 0]] : [[-0.2, 5.6, 33.5], [-0.2, 2.4, 0]],
  build(g) {
    const yt = []; for (let d = 17; d <= 23; d++) yt.push([Math.pow(10, d), `10${sup(d)}`]);
    const ch = (this.ch = new Chart(g, { x: L.cx, y: L.cy, w: L.w, h: L.h, xr: [0, 5], yr: [Y0, Y1], ylog: true, yt, pad: [3.0, 0.8, 2.5, 1.9], title: 'rate per second, log scale (s⁻¹)' }));
    const slot = L.w / 5; this.slot = slot;
    // the bars: one instanced mesh per rate
    const geo = new THREE.BoxGeometry(BW, 1, 0.9); geo.translate(0, 0.5, 0);
    this.barL = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: C.warm, emissive: C.warm, emissiveIntensity: 0.22, roughness: 0.75, envMapIntensity: 0.15 }), 5);
    this.barW = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: C.neutron, emissive: C.neutron, emissiveIntensity: 0.3, roughness: 0.75, envMapIntensity: 0.15 }), 5);
    [this.barL, this.barW].forEach((b, j) => { b.instanceMatrix.setUsage(THREE.DynamicDrawUsage); b.userData.bar = j; b.frustumCulled = false; ch.grp.add(b); });
    this.rLab = []; this.m = new THREE.Matrix4();
    for (let i = 0; i < 5; i++) {
      const xc = (i + 0.5) * slot;
      ch.grp.add(put(label(`n = ${2 * i + 3}`, { size: 0.86, anchor: 'center', color: SHEX[i], weight: 600 }), xc, -0.75, 0.05));
      ch.grp.add(put(label(tagOf(i + 2), { size: 0.78, anchor: 'center', color: FAINT }), xc, -1.6, 0.05));
      const l = tag({ size: 0.76, anchor: 'center', color: INK, weight: 500 }); ch.grp.add(l); this.rLab.push(l);
      // each bar named at its foot, in dark ink on the bar itself
      ch.grp.add(put(label('λ⁺', { size: 0.8, anchor: 'center', color: '#2a1404', weight: 700 }), xc - BW / 2 - 0.08, 0.55, 0.8));
      ch.grp.add(put(label('W', { size: 0.8, anchor: 'center', color: '#06162e', weight: 700 }), xc + BW / 2 + 0.08, 0.55, 0.8));
    }
    // the staircase, one platform under each pair of bars
    this.st = new Stairs(g, { x0: L.cx + slot / 2, y0: L.sy, dx: slot, dy: L.sdy, z: L.sz, pw: L.pw, pd: 2.0, cx: L.cx + L.w + 1.6, cy: L.sy - 5 * L.sdy - 0.5, labels: false, hop: 0.75, rate: 11, drop: 2, ball: 0.24, pd: 2.2 });
    g.add(put(label('compound nucleus', { size: 0.8, anchor: 'center', color: WARM, weight: 600 }), L.cx + L.w + 1.6, L.sy - 5 * L.sdy + 1.0, L.sz));
    const ly = L.by;
    this.leg1 = put(label('orange: λ⁺, the next collision', { size: 0.82, anchor: 'right', color: WARM, weight: 600 }), L.cx + L.w / 2 - 0.4, ly, L.sz);
    this.leg2 = put(label('blue: W, a neutron escapes', { size: 0.82, anchor: 'left', color: BLUE, weight: 600 }), L.cx + L.w / 2 + 0.4, ly, L.sz);
    g.add(this.leg1, this.leg2);
    g.add(put(label(SMALL ? 'balls: nuclei stepping down the chain' : 'balls: nuclei stepping down the chain; at each stage W/(λ⁺ + W) of them send out a neutron', { size: 0.78, anchor: 'center', color: SOFT }), L.cx + L.w / 2, ly - 1.15, L.sz));
    this.read = put(tag({ size: SMALL ? 0.86 : 0.95, anchor: 'center', color: INK, weight: 600 }), L.cx + L.w / 2, ly - 2.4, L.sz); g.add(this.read);
    this.pickables = [this.barL, this.barW, this.st.box];
  },
  frame(S, dt) {
    const Cc = chainOf(S, S.Ein), ch = this.ch, slot = this.slot, m = this.m, hY = (v) => Math.max(0.02, ch.Y(clamp(v, Y0, Y1)));
    Cc.st.forEach((q, i) => {
      const xc = (i + 0.5) * slot, hl = hY(q.lp), hw = hY(q.W);
      this.barL.setMatrixAt(i, m.makeScale(1, hl, 1).setPosition(xc - BW / 2 - 0.08, 0, 0.3));
      this.barW.setMatrixAt(i, m.makeScale(1, hw, 1).setPosition(xc + BW / 2 + 0.08, 0, 0.3));
      const r = q.W / q.lp; this.rLab[i].set(`W/λ⁺ = ${r.toFixed(r < 0.01 ? 4 : 3)}`).position.set(xc, Math.max(hl, hw) + 0.62, 0.4);
      if (SMALL) this.rLab[i].visible = i % 2 === 0;
    });
    this.barL.instanceMatrix.needsUpdate = this.barW.instanceMatrix.needsUpdate = true;
    this.st.setEsc(Cc.st.map(escShare)); this.st.update(S, dt);
    this.read.set(`E = ${S.Ein.toFixed(1)} + Sₙ = ${Cc.E.toFixed(1)} MeV · τ(n=3) = ${(Cc.st[0].tau / 1e-22).toFixed(2)} × 10⁻²² s`);
  },
  tip(hit, S) {
    if (!hit) return ''; const o = hit.object, i = hit.instanceId; if (i == null || i < 0 || i > 4) return '';
    const q = chainOf(S, S.Ein).st[i];
    return `<b>n = ${q.n} (${tagOf(q.p)})</b><br>λ⁺ = ${sci(q.lp, 2)} s⁻¹: the next collision<br>W = ${sci(q.W, 2)} s⁻¹: a neutron escapes<br>lifetime τ = ${(q.tau / 1e-22).toFixed(2)} × 10⁻²² s · escape share W/(λ⁺ + W) = ${(100 * escShare(q)).toFixed(1)} %`;
  },
};
export default s2;
