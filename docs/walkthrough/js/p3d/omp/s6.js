import { THREE, C, HEX, clamp, lerp, smooth, SMALL, REDUCED, label, dynLabel, glowSprite } from '../engine.js?v=25825f42';
import { R_FM, kOf, Tl, INK, SOFT, FAINT, WARM, KL, put, dashCircle, annulus, ringDisc } from './common.js?v=25825f42';

// ================================================================ step 6: adding up the rings into the reaction cross section
// Left: the rings of step 4 (shade = T_l), drawn out to the last ring that still matters (T_l > 0.01).
// Right: a blue disc whose area is the running sum; the dashed circle is the geometric size pi (R + lambda-bar)^2.
// One ring at a time lifts off the target as an orange annulus that keeps T_l of its area, arcs over towards you and
// wraps onto the disc (the 2D chapter's animation and numbers: ring l adds (2l+1) T_l pi/k^2). Both pictures share one
// scale, so the areas compare directly. A new energy (or "Add up again") runs the sum again.
const SIDE = SMALL ? 6.2 : 6.8, XL = SMALL ? -7.6 : -8.6, XR = SMALL ? 7.6 : 8.6;
const CAM = SMALL ? [[0, 2.5, 42], [0, -0.6, 0]] : [[0, 3, 37], [0, -0.8, 0]];
const NR = 32;

const s6 = {
  cam: CAM,
  build(g) {
    this.left = ringDisc(SIDE * 1.06); this.left.position.x = XL; g.add(this.left);
    this.disc = new THREE.Mesh(new THREE.CircleGeometry(1, 96), new THREE.MeshBasicMaterial({ color: C.neutron, transparent: true, opacity: 0.85, depthWrite: false })); this.disc.position.set(XR, 0, 0); this.disc.renderOrder = 1; g.add(this.disc);
    this.dGlow = glowSprite(C.neutron, 1, 0.22); this.dGlow.position.set(XR, 0, -0.1); g.add(this.dGlow);
    this.geoC = dashCircle(C.ink, { plane: 'xy', dash: 0.45, gap: 0.35, opacity: 0.9 }); this.geoC.position.set(XR, 0, 0.05); this.geoC.renderOrder = 3; g.add(this.geoC);
    this.fly = annulus(C.warm, 0.88); this.fly.renderOrder = 4; g.add(this.fly);
    this.flyGlow = glowSprite(C.warm, 1, 0); g.add(this.flyGlow);
    const yb = -SIDE - 1.2;
    this.lTop = put(dynLabel({ size: 1.0 * KL, anchor: 'center', color: WARM, weight: 600 }), 0, SIDE + 2.6, 0); g.add(this.lTop);
    g.add(put(label('rings: darker = larger Tₗ · grey = already added', { size: 0.76 * KL, anchor: 'center', color: SOFT }), XL, yb, 0));
    g.add(put(label('reaction cross section', { size: 0.8 * KL, anchor: 'center', color: SOFT, weight: 600 }), XR, yb, 0));
    this.lSig = put(dynLabel({ size: 1.25 * KL, anchor: 'center', color: INK, weight: 600, serif: true }), XR, yb - 1.45, 0); g.add(this.lSig);
    this.lGeoV = put(dynLabel({ size: 0.76 * KL, anchor: 'center', color: FAINT }), XR, yb - 2.65, 0); g.add(this.lGeoV);
    this.lGeo = put(label('geometric size π(R + 1/k)²', { size: 0.72 * KL, anchor: 'center', color: INK }), XR, 0, 0.1); g.add(this.lGeo);
    this.T = new Float32Array(NR); this.add = new Float32Array(NR); this.before = new Float32Array(NR);
    this.pickables = [this.left, this.disc];
  },
  enter(S) { S.to('W', 7, true); S.set('mode', 'sum'); S.to('ringMix', 1); S.to('hillMix', 0); S.sumT0 = S.time; S.sumE = S.target.E; },
  frame(S, dt) {
    if (S.target.E !== S.sumE) { S.sumE = S.target.E; S.sumT0 = S.time + 0.4; }
    const E = S.E, W = S.W, k = kOf(E), lam = 1 / k;
    let L = 0; while (L < 30 && (Tl(L, E, W) > 0.01 || L < 1)) L++;
    let acc = 0;
    for (let l = 0; l < L; l++) { const T = Tl(l, E, W), a = Math.PI * lam * lam * (2 * l + 1) * T; this.T[l] = T; this.add[l] = a; this.before[l] = acc; acc += a; }
    const total = acc, geoR = R_FM + lam;
    // one shared fm scale for both pictures
    const bMax = Math.max(L * lam, geoR) * 1.05, px = SIDE / bMax;
    const per = Math.max(0.35, Math.min(0.9, 4.5 / L)), t = REDUCED ? 1e6 : Math.max(0, S.time - (S.sumT0 ?? S.time));
    const done = Math.min(L, Math.floor(t / per)), frac = smooth(0, 1, (t - done * per) / per);
    // left: the rings, dimmed once added
    this.left.setRings(k, px, L, (l) => this.T[l], R_FM * px);
    for (let l = 0; l < 48; l++) this.left.u.uDim.value[l] = l < L && (l < done || (l === done && frac > 0.05)) ? 0.28 : 1;
    this.left.u.uMax.value = L * lam * px;
    // right: the growing disc
    const grown = done >= L ? total : this.before[done] + this.add[done] * frac, rD = Math.sqrt(grown / Math.PI) * px;
    this.disc.scale.setScalar(Math.max(rD, 1e-3)); this.disc.visible = rD > 0.01; this.dGlow.scale.setScalar(rD * 2.9); this.dGlow.material.opacity = 0.2;
    this.geoC.setR(geoR * px); this.lGeo.position.y = geoR * px + 0.6;
    // the ring in flight: an annulus that keeps T_l of its area, shrinking to the band that wraps onto the disc
    if (done < L) {
      const l = done, r0 = l * lam, r1 = (l + 1) * lam, T = this.T[l], f = frac;
      const rOutT = Math.sqrt((this.before[l] + this.add[l]) / Math.PI), rInT = Math.sqrt(this.before[l] / Math.PI);
      const rOut = lerp(r1, rOutT, f) * px, rIn = lerp(r1 - (r1 - r0) * T, rInT, f) * px, arc = Math.sin(f * Math.PI);
      this.fly.position.set(lerp(XL, XR, f), arc * 2.6, 0.3 + arc * 6.5); this.fly.rotation.y = -arc * 0.55; this.fly.rotation.x = -arc * 0.25;
      this.fly.set(rIn, rOut);
      this.flyGlow.position.copy(this.fly.position); this.flyGlow.scale.setScalar(rOut * 2.2); this.flyGlow.material.opacity = 0.18 * arc;
      this.lTop.set(`ring l=${l}: (2l+1)·Tₗ·π/k² = +${(this.add[l] / 100).toFixed(3)} b`, WARM);
    } else { this.fly.visible = false; this.flyGlow.material.opacity = 0; this.lTop.set(`all ${L} rings added`, SOFT); }
    this.lSig.set(`σ = ${(grown / 100).toFixed(2)} b`);
    this.lGeoV.set(`geometric ${((Math.PI * geoR * geoR) / 100).toFixed(2)} b`);
  },
  tip(hit, S) {
    if (!hit) { this.left.u.uHi.value = -1; return ''; }
    const E = S.E, W = S.W, k = kOf(E), lam = 1 / k;
    if (hit.object === this.left) {
      let L = 0; while (L < 30 && (Tl(L, E, W) > 0.01 || L < 1)) L++;
      const px = SIDE / (Math.max(L * lam, R_FM + lam) * 1.05), p = this.left.worldToLocal(hit.point.clone()), l = Math.floor((Math.hypot(p.x, p.y) / px) * k);
      if (l >= L) { this.left.u.uHi.value = -1; return ''; }
      const T = Tl(l, E, W); this.left.u.uHi.value = l;
      return `<b>Ring l = ${l}</b><br>T<sub>${l}</sub> = ${T.toFixed(2)}<br>adds (2l+1)·T<sub>l</sub>·π/k² = ${((Math.PI * lam * lam * (2 * l + 1) * T) / 100).toFixed(3)} b`;
    }
    this.left.u.uHi.value = -1;
    return '<b>The reaction cross section</b><br>How big the nucleus looks to the neutron: the area of this disc is the sum of all the rings, each times its T<sub>l</sub>.';
  },
};
export default s6;
