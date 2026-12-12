import { THREE, C, HEX, clamp, lerp, smooth, SMALL, REDUCED, label, dynLabel, glowSprite, ball, line, dashed, packNucleons, protonSet, nucleonMesh } from '../engine.js?v=842dc8ba';
import { INK, SOFT, FAINT, WARM, BLUE, put, Glows, Bars, _m, _q, _s, _v, _c } from './common.js?v=842dc8ba';

// ================================================================ step 1: Bohr's compound nucleus
// A nucleus of 56 nucleons floats in the middle. A neutron (blue, with a glowing trail) flies in from one side; where it
// strikes, the nucleons it touches light up orange and shake (a hot spot). The glow spreads through the ball until every
// nucleon glows and shakes the same. Around the nucleus a ring of bars, one per nucleon at its angle around the centre,
// shows how much of the heat it holds: first a few long bars on the side that was struck (a blue mark points there),
// then all of them settle on the dashed circle of an even share, whichever side was hit. The 2D chapter's timeline:
// approach 0-1.4 s, hit 1.35-1.5 s, spread 1.5-4.2 s, uniform 3.2-4.6 s, a new side every 7 s (or at once with the button).
const CY = 2.5, P = 7.0, NB = 56, BH = 2.4, EVEN = 0.45;
const dirOf = (a, out) => out.set(Math.cos(a), Math.sin(a), 0.62).normalize();   // tilted towards the camera, so the hot spot is seen
const thOf = (k) => -Math.PI + (2 * Math.PI * (k + 0.5)) / NB;                      // bar k's angle (nucleons sorted by angle)

const bohr = {
  cam: SMALL ? [[0, 1.6, 36], [0, 1.0, 0]] : [[0, 2.6, 33], [0, 1.2, 0]],
  build(g) {
    const pk = (this.pk = packNucleons(NB, 11)), isP = protonSet(pk, NB, 26);
    this.R = Math.max(...pk.P.map((p) => p.length()));
    this.prot = pk.P.map((_, i) => isP(i)); this.ph = pk.P.map((_, i) => i * 0.618 % 1);
    this.core = put(new THREE.Group(), 0, CY, 0); g.add(this.core);
    this.mesh = nucleonMesh(NB); this.core.add(this.mesh);
    this.halo = new Glows(this.core, NB);
    this.big = glowSprite(C.warm, 17, 0); this.big.renderOrder = -1; this.core.add(this.big);
    this.flash = glowSprite(C.warm, 6, 0); this.core.add(this.flash);
    this.heat = new Float32Array(NB);
    // the neutron and its trail
    this.n = ball(C.neutron, 0.78, 0.5); this.core.add(this.n);
    this.trail = new Glows(this.core, 10, { depthTest: false });
    // the ring of bars: one per nucleon, in order of their angle around the nucleus as you see it
    const ang = pk.P.map((p) => Math.atan2(p.y, p.x));
    this.order = [...Array(NB).keys()].sort((a, b) => ang[a] - ang[b]);
    this.r0 = this.R + 1.4; const r0 = this.r0, re = r0 + EVEN * BH;
    this.bars = new Bars(g, NB);
    const circ = (r) => { const p = []; for (let i = 0; i <= 96; i++) { const t = (i / 96) * 2 * Math.PI; p.push([Math.cos(t) * r, CY + Math.sin(t) * r, 0]); } return p; };
    const ev = dashed(circ(re), C.ink, 0.3, 0.22, 0.9); ev.position.z = 0.08; ev.renderOrder = 3; g.add(line(circ(r0 - 0.05), C.faint, 0.7), ev);
    g.add(put(label('bars: each nucleon\'s share of the heat   ·   dashed circle: an even share', { size: SMALL ? 0.6 : 0.76, anchor: 'center', color: SOFT }), 0, CY - r0 - BH - 0.55, 0));
    // where the neutron struck, on the ring
    this.mark = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.6, 3), new THREE.MeshBasicMaterial({ color: C.neutron, transparent: true })); g.add(this.mark);
    this.markL = dynLabel({ size: 0.8, anchor: 'center', color: BLUE, weight: 600 }); this.markL.set('hit here'); g.add(this.markL);
    // captions
    this.cap = put(dynLabel({ size: 1.0, anchor: 'center', weight: 600, serif: true, italic: true, color: WARM }), 0, CY - this.r0 - BH - 1.85, 0);
    this.cap2 = put(dynLabel({ size: 0.8, anchor: 'center', color: SOFT }), 0, CY - this.r0 - BH - 2.95, 0);
    g.add(this.cap, this.cap2);
    this.pickables = [this.mesh, this.n];
    this.hd = new THREE.Vector3(); this.pos = pk.P.map((p) => p.clone());
  },
  enter(S) { S.hitT = S.time; },
  frame(S, dt) {
    let t = S.time - S.hitT;
    if (t > P) { S.hitT = S.time - (t % P); S.hitA += 2.4; t = t % P; }
    if (REDUCED) t = 5.6;   // no motion: the settled state
    const approach = smooth(0, 1.4, t), hit = smooth(1.35, 1.5, t), spread = smooth(1.5, 4.2, t), uniform = smooth(3.2, 4.6, t);
    const hd = dirOf(S.hitA, this.hd), R = this.R, sig = 0.12 + spread * 1.3, now = S.time;
    const hx = hd.x * 0.95, hy = hd.y * 0.95, hz = hd.z * 0.95;
    // each nucleon's heat: a Gaussian around the struck point that widens and flattens, then the even share
    for (let i = 0; i < NB; i++) {
      const p = this.pk.P[i], d2 = (p.x / R - hx) ** 2 + (p.y / R - hy) ** 2 + (p.z / R - hz) ** 2;
      const local = (hit * Math.exp(-d2 / (2 * sig * sig))) / (0.25 + spread * 1.6) * 1.1;
      this.heat[i] = clamp(lerp(local, EVEN, uniform), 0, 1);
    }
    // nucleons: they shake harder the more heat they hold, and keep their own colours (heat is the orange halo)
    this.halo.begin();
    for (let i = 0; i < NB; i++) {
      const h = this.heat[i], q = this.pos[i].copy(this.pk.P[i]), a = 0.03 + h * 0.2, f = this.ph[i] * 20;
      q.x += a * Math.sin(now * 13 + f); q.y += a * Math.cos(now * 11 + f * 1.3); q.z += a * Math.sin(now * 12 + f * 0.7);
      this.mesh.setMatrixAt(i, _m.compose(q, _q.identity(), _s.setScalar(1)));
      this.mesh.setColorAt(i, _c.setHex(this.prot[i] ? C.proton : C.neutron).multiplyScalar(1 + 0.35 * h));
      if (h > 0.06) this.halo.add(q.x, q.y, q.z, C.warm, 1.56 * (1.6 + h * 1.4), h * 0.75);
    }
    this.halo.end(); this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true;
    this.big.material.opacity = 0.03 + uniform * 0.16;
    // the neutron: flies in along the strike direction, a trail behind it
    const show = t < 1.5, d = R + 0.9 + (1 - approach) * 24;
    this.n.visible = show; this.trail.begin();
    if (show) {
      this.n.position.copy(hd).multiplyScalar(d); this.n.material.opacity = 1;
      for (let k = 1; k < 9; k++) { const dd = d + k * 0.75; this.trail.add(hd.x * dd, hd.y * dd, hd.z * dd, C.neutron, 1.4 - k * 0.12, (0.5 - k * 0.05) * (1 - hit)); }
    }
    this.trail.end();
    const fl = hit * (1 - smooth(1.5, 2.3, t)); this.flash.material.opacity = 0.75 * fl; this.flash.position.copy(hd).multiplyScalar(R * 0.95);
    // the ring of bars
    this.bars.begin();
    const w = ((2 * Math.PI * this.r0) / NB) * 0.62;
    for (let k = 0; k < NB; k++) { const h = this.heat[this.order[k]], th = thOf(k); this.bars.add(Math.cos(th) * this.r0, CY + Math.sin(th) * this.r0, 0, w, Math.max(0.03, h * BH), C.warm, 1, 0.35 + 0.65 * Math.min(1, h * 1.6), th - Math.PI / 2); }
    this.bars.end();
    // the strike mark: just outside the ring, pointing in; it fades once the heat is even
    const an = Math.atan2(Math.sin(S.hitA), Math.cos(S.hitA)), rm = this.r0 + BH + 0.55, ma = 1 - smooth(3.6, 4.8, t);
    this.mark.position.set(Math.cos(an) * rm, CY + Math.sin(an) * rm, 0); this.mark.rotation.z = an + Math.PI / 2; this.mark.material.opacity = ma; this.mark.visible = ma > 0.02;
    const rl = rm + 0.75 + 1.6 * Math.abs(Math.cos(an)); this.markL.position.set(Math.cos(an) * rl, CY + Math.sin(an) * rl, 0); this.markL.material.opacity = ma; this.markL.visible = ma > 0.02;
    // captions
    this.cap.set(t < 1.4 ? 'a neutron comes in' : t < 3.4 ? 'a hot spot: the energy is still local' : 'equilibrium: every nucleon holds a share', t < 1.4 ? BLUE : WARM);
    this.cap2.set('no trace left of where it was hit'); this.cap2.material.opacity = smooth(4.4, 5, t); this.cap2.visible = t > 4.4;
    this.core.rotation.y = REDUCED ? 0 : 0.12 * Math.sin(now * 0.2);
  },
  tip(hit) {
    if (!hit) return '';
    if (hit.object === this.n) return '<b>The neutron</b><br>It brings its own energy, and more is released when it is captured.';
    const i = hit.instanceId; if (i == null) return '';
    return `<b>${this.prot[i] ? 'A proton' : 'A neutron'}</b><br>Its orange glow is its share of the heat: ${Math.round(this.heat[i] * 100 / EVEN)}% of an even share right now.`;
  },
};
export default bohr;
