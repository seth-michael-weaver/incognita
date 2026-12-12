import { THREE, C, clamp, lerp, smooth, rng, SMALL, REDUCED, label, dynLabel, glowSprite, packNucleons, protonSet, nucleonMesh, Pool } from '../engine.js?v=1c56e83d';
import { INK, SOFT, FAINT, PHOT_TXT, BLUE, fmtE, dec, put, ek, _m, _q, _s, _v, _c, Waves } from './common.js?v=1c56e83d';

// ================================================================ step 6: radiative capture
// A nucleus that has just swallowed a slow neutron, with two exit doors: a hatch in the ceiling for photons (yellow) and a
// door in the wall on the right for the neutron going back out (blue). Each door's gap is its width (the 2D page's
// openness Γ/(Γ + 0.4 eV)): the photon door stays the same, the neutron door opens as the neutron energy rises. Neutrons
// fly in from the left (faster when the slider is up), the nucleus holds each one a moment, then one door wins: a photon
// through the top (capture), or the neutron out through the right. The tallies restart from 40 when the slider moves.
const R = 2.3, DW = 5.2, DD = 2.6, TOPY = 5.4, RIGHTX = 6.6, DH = 0.3;
const D0 = 200, Gg = 0.12, open = (G) => G / (G + 0.4);

function widths(lg) {   // the 2D page's two widths, in eV
  const EkeV = Math.pow(10, lg), EeV = EkeV * 1000;
  const Ts = 1 - Math.exp(-2 * Math.PI * 1.2e-4 * Math.sqrt(EeV));
  const Tp = 1 - Math.exp(-2 * Math.PI * 1.0e-4 * Math.pow(EeV, 1.5) / 1.6e5 / (1 + EeV / 4e5));
  const inel = EkeV > 250 ? 0.8 * (1 - Math.exp(-(EkeV - 250) / 300)) : 0;
  const Gn = (Ts + Tp + inel) * D0 / (2 * Math.PI);
  return { EkeV, Gn, inel, shareG: Gg / (Gg + Gn) };
}
/** a door: two sliding panels in a lit frame, lying across the way out. Local frame: the way out is +y, the panels slide along x. */
function door(color) {
  const g = new THREE.Group(), pm = new THREE.MeshStandardMaterial({ color: 0x4a5878, roughness: 0.5, metalness: 0.2 });
  const pa = new THREE.Mesh(new THREE.BoxGeometry(1, DH, DD), pm), pb = new THREE.Mesh(new THREE.BoxGeometry(1, DH, DD), pm); g.add(pa, pb);
  const fm = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.45, roughness: 0.5 });
  const bars = [[0, DD / 2 + 0.07, DW + 0.3, 0.14], [0, -DD / 2 - 0.07, DW + 0.3, 0.14], [-DW / 2 - 0.08, 0, 0.16, DD], [DW / 2 + 0.08, 0, 0.16, DD]];
  bars.forEach(([x, z, sx, sz]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, DH + 0.1, sz), fm); m.position.set(x, 0, z); g.add(m); });
  const gap = new THREE.Mesh(new THREE.PlaneGeometry(1, DD), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  gap.rotation.x = -Math.PI / 2; g.add(gap);
  const glow = glowSprite(color, 4, 0.1); g.add(glow);
  g.userData = { pa, pb, gap, glow, w: 0 };
  g.setGap = (op) => {   // op 0..1: the width of the gap as a share of the doorway
    const w = Math.max(0.12, DW * clamp(op, 0, 1)), pw = Math.max(0.001, (DW - w) / 2); g.userData.w = w;
    pa.scale.x = pw; pa.position.x = -DW / 2 + pw / 2; pb.scale.x = pw; pb.position.x = DW / 2 - pw / 2; pa.visible = pb.visible = pw > 0.01;
    gap.scale.x = w; glow.scale.setScalar(1.2 + 2.2 * Math.sqrt(op)); glow.material.opacity = 0.05 + 0.12 * op;
  };
  return g;
}

const capture = {
  cam: [[3.2, 9.4, 29.5], [0.3, 0.5, 0]],
  build(g, S) {
    this.pickables = [];
    // the nucleus, warm with the energy the neutron brought in
    this.pack = packNucleons(60, 21); const isP = protonSet(this.pack, 60, 26);
    this.core = new THREE.Group(); this.core.scale.setScalar(R / (this.pack.R + 0.6)); g.add(this.core);
    this.mesh = nucleonMesh(60, 0.8); this.pack.P.forEach((p, i) => { this.mesh.setColorAt(i, _c.setHex(isP(i) ? C.proton : C.neutron)); this.mesh.setMatrixAt(i, _m.compose(p, _q.identity(), _s.set(1, 1, 1))); });
    this.mesh.frustumCulled = false; this.mesh.userData.nuc = true; this.core.add(this.mesh); this.pickables.push(this.mesh);
    this.heat = glowSprite(C.warm, R * 4.2, 0.25); g.add(this.heat);
    // the two doors
    this.dG = door(C.photon); this.dG.position.set(0, TOPY, 0); this.dG.rotation.x = 0.72; g.add(this.dG);
    this.dN = door(C.neutron); this.dN.rotation.set(0, -0.8, -Math.PI / 2, 'YXZ'); this.dN.position.set(RIGHTX, 0, 0); g.add(this.dN);
    [this.dG, this.dN].forEach((d, k) => d.traverse((o) => { if (o.isMesh) { o.userData.door = k ? 'n' : 'g'; this.pickables.push(o); } }));
    // words
    this.lG1 = put(dynLabel({ size: 0.82, anchor: 'right', weight: 600, color: PHOT_TXT }), -DW / 2 - 0.7, TOPY + 0.55, 0); this.lG2 = put(dynLabel({ size: 0.82, anchor: 'right', weight: 600, color: INK }), -DW / 2 - 0.7, TOPY - 0.5, 0);
    this.lN1 = put(dynLabel({ size: 0.82, anchor: 'center', weight: 600, color: BLUE }), RIGHTX + 0.6, -DW / 2 - 1.05, 0); this.lN2 = put(dynLabel({ size: 0.82, anchor: 'center', weight: 600, color: INK }), RIGHTX + 0.6, -DW / 2 - 2.05, 0);
    this.lN3 = put(dynLabel({ size: 0.66, anchor: 'center', color: FAINT }), RIGHTX + 0.6, -DW / 2 - 2.95, 0);
    this.lIn = put(dynLabel({ size: 0.82, anchor: 'left', color: BLUE, weight: 600 }), -12.9, R + 0.9, 0);
    this.lCap = put(dynLabel({ size: 0.95, anchor: 'center', weight: 600, color: INK, serif: true }), -1.0, -7.2, 0);
    g.add(this.lG1, this.lG2, this.lN1, this.lN2, this.lN3, this.lIn, this.lCap);
    // the stream
    this.nb = new Pool(g, 24, 0.32, true); this.waves = new Waves(g, 16);
    this.key = null; this.balls = []; this.acc = 0; this.cg = 0; this.cn = 0; this.op = open(0.1); this.out = null; this.eShown = -99; this.hold = 0;
  },
  mount(S, el) { this.out = el.querySelector('#gm-eout'); this.eShown = -99; },
  frame(S, dt) {
    const lg = clamp(S.lgE, -2, 3.3), W = widths(lg);
    if (this.out && Math.abs(lg - this.eShown) > 0.004) { this.eShown = lg; this.out.textContent = dec(fmtE(W.EkeV)); }
    const key = Math.round((S.target.lgE ?? 0) * 20);
    if (this.key !== key) {
      this.key = key; const Wt = widths(clamp(S.target.lgE ?? 0, -2, 3.3)); this.cg = Math.round(40 * Wt.shareG); this.cn = 40 - this.cg; this.balls.length = 0;
      if (REDUCED) { this.waves.clear(); const r = rng(9 + key); for (let k = 0; k < 6; k++) this.balls.push({ t: 0.2 + r() * 2, g: r() < Wt.shareG, j: r() - 0.5 }); }
    }
    // the doors (eased, so the neutron door slides as you drag)
    this.op += (open(W.Gn) - this.op) * ek(dt, 8);
    this.dG.setGap(open(Gg)); this.dN.setGap(this.op);
    // the nucleus: a gentle shimmer, warmer for a moment each time it catches a neutron
    this.hold = Math.max(0, this.hold - dt * 2);
    this.core.rotation.y += dt * 0.15; this.heat.material.opacity = 0.2 + 0.25 * this.hold;
    // the stream: a neutron arrives, the nucleus holds it, then one door wins
    const sp = 0.7 + 0.5 * clamp((lg + 2) / 5.3, 0, 1), tin = 1.1 / sp, dwell = 0.35, tout = 0.8;
    if (dt > 0) { this.acc += dt * 2.6; while (this.acc > 1) { this.acc -= 1; if (this.balls.length < 12) this.balls.push({ t: 0, g: Math.random() < W.shareG, j: Math.random() - 0.5 }); } }
    this.nb.begin();
    const gG = this.dG.userData.w, gN = this.dN.userData.w;
    for (let k = this.balls.length - 1; k >= 0; k--) {
      const b = this.balls[k]; b.t += dt;
      if (b.t < tin) { const u = b.t / tin; this.nb.add(lerp(-13, -R * 1.05, u), b.j * R * 0.6, b.j * 0.8, C.neutron, 1, 1.2); continue; }
      if (b.t < tin + dwell) { if (dt > 0 && !b.caught) { b.caught = true; this.hold = 1; } continue; }
      const u = (b.t - tin - dwell) / tout;
      if (u >= 1) { if (b.g) this.cg++; else this.cn++; this.balls.splice(k, 1); continue; }
      if (b.g) {
        if (!b.sent) { b.sent = true; const x = b.j * Math.max(0, gG - 0.5); this.waves.spawn(new THREE.Vector3(x, R * 0.9, b.j * 0.6), new THREE.Vector3(0, 1, 0), { speed: 9, life: tout + 0.4, len: 2.0, width: 0.13, bright: 1, amp: 0.26, age: REDUCED ? 0.3 : 0 }); }
      } else {
        const gy = b.j * Math.max(0, gN - 0.6), x = u < 0.45 ? lerp(R, RIGHTX, u / 0.45) : lerp(RIGHTX, 17, (u - 0.45) / 0.55), y = u < 0.45 ? lerp(b.j * R * 0.5, gy, u / 0.45) : gy;
        this.nb.add(x, y, b.j * 0.5 * (1 - Math.min(1, u / 0.45)), C.neutron, 1, 1.2);
      }
    }
    this.nb.end(); this.waves.update(dt);
    // the words (the 2D page's)
    const tot = Math.max(1, this.cg + this.cn), Gn = W.Gn, sh = W.shareG;
    this.lG1.set(`photon door: ${Gg} eV, barely changes`);
    this.lG2.set(`captured (n,γ): ${this.cg} (${Math.round((100 * this.cg) / tot)} %)`);
    this.lN1.set(SMALL ? `neutron: ${Gn < 1 ? Gn.toFixed(2) : Gn.toFixed(0)} eV` : `neutron door: ${Gn < 1 ? Gn.toFixed(2) : Gn < 100 ? Gn.toFixed(1) : Gn.toFixed(0)} eV, wider when faster`);
    this.lN2.set(`back out: ${this.cn} (${Math.round((100 * this.cn) / tot)} %)`);
    this.lN3.set(W.inel > 0 ? 'more doors open (target left excited)' : ''); this.lN3.visible = W.inel > 0;
    this.lIn.set(`${fmtE(W.EkeV)} neutrons →`);
    this.lCap.set(sh > 0.5 ? 'slow neutrons: the photon door wins' : sh > 0.03 ? `the neutron door wins; capture takes about ${Math.round(100 * sh)} %` : 'fast: capture is a rare event');
  },
  tip(hit, S) {
    if (!hit) return ''; const o = hit.object, W = widths(clamp(S.lgE, -2, 3.3));
    if (o.userData.nuc) return '<b>The compound nucleus</b><br>It has just absorbed the neutron and holds its energy for a moment.';
    if (o.userData.door === 'g') return `<b>The photon door</b><br>width Γ<sub>γ</sub> = ${Gg} eV: the same at every neutron energy here.`;
    if (o.userData.door === 'n') return `<b>The neutron door</b><br>width Γ<sub>n</sub> ≈ ${W.Gn < 1 ? W.Gn.toFixed(3) : W.Gn.toFixed(1)} eV at ${fmtE(W.EkeV)}: it grows with the neutron's speed.`;
    return '';
  },
};
export default capture;
