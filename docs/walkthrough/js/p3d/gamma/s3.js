import { THREE, C, clamp, smooth, rng, SMALL, REDUCED, label, dynLabel, glowSprite, ball, arrow } from '../engine.js?v=ad7d4343';
import { INK, SOFT, RED, BLUE, PHOT_TXT, fM1, put, ek, _v, _w, Waves, hatchMat, fillMat } from './common.js?v=ad7d4343';

// ================================================================ step 3: low-energy magnetic strength
// A deformed nucleus (A = 160, as on the 2D page): its protons (hatched red football) and neutrons (filled blue football)
// rock against each other like scissor blades, as far as the deformation allows (none for a sphere). Six nucleons in front
// flip their spins (the small white arrows) whatever the shape. Photons fly off in every direction, three kinds told apart
// by their look, as in the key below the nucleus: spin-flip (thick, bright, steady), scissors (medium; more of them the
// more stretched), upbend (thin and faint; fewer as the nucleus deforms). Rates are the 2D page's: 5·(β/0.35)², 1.2, 4·e^(−6β).
const A = 160, R = 3.9, KX = -4.6, KY0 = -6.9, KDY = 1.25;
const KIND = [
  { name: 'scissors', width: 0.11, len: 1.9, bright: 0.8, amp: 0.22, head: 0.9 },
  { name: 'spin-flip', width: 0.24, len: 2.7, bright: 1.05, amp: 0.3, head: 1.15 },
  { name: 'upbend', width: 0.035, len: 1.0, bright: 0.38, amp: 0.1, head: 0.35 },
];
const ORDER = [1, 0, 2];   // key rows: spin-flip, scissors, upbend
const Esc = 5 / Math.pow(A, 0.1), Esf = 18 / Math.pow(A, 1 / 6);

const m1 = {
  cam: [[3.2, 2.2, 25.5], [2.4, -1.6, 0]],
  build(g, S) {
    this.pickables = [];
    const sg = new THREE.SphereGeometry(1, SMALL ? 40 : 64, SMALL ? 28 : 44);
    this.nB = new THREE.Mesh(sg, fillMat(C.neutron)); this.pB = new THREE.Mesh(sg, hatchMat(C.proton, 0.17));
    this.nB.renderOrder = 3; this.pB.renderOrder = 4; this.nB.userData.n = true; this.pB.userData.p = true; g.add(this.nB, this.pB); this.pickables.push(this.pB, this.nB);
    this.glow = glowSprite(C.warm, 12, 0.06); g.add(this.glow);
    this.lP = dynLabel({ size: 0.85, anchor: 'left', weight: 600, color: RED }); this.lP.set('protons');
    this.lN = dynLabel({ size: 0.85, anchor: 'right', weight: 600, color: BLUE }); this.lN.set('neutrons'); g.add(this.lP, this.lN);
    this.lTop = put(dynLabel({ size: 0.95, anchor: 'center', weight: 600, color: INK, serif: true }), 0, 6.9, 0); g.add(this.lTop);
    // spin-flip: six nucleons in front, each with a spin arrow that turns over now and then
    this.spins = [];
    for (let k = 0; k < 6; k++) {
      const b = ball(0xdfe6f2, 0.27, 0.35), a = arrow(0xffffff, 0.06); a.mat.emissiveIntensity = 0.5; b.userData.spin = true;
      g.add(b, a); this.pickables.push(b); this.spins.push({ b, a, ang: 0 });
    }
    this.waves = new Waves(g, 56);
    // the key: a sample photon of each kind, and what it is
    this.key = new Waves(g, 3); this.kl = [];
    ORDER.forEach((kind, row) => {
      const K = KIND[kind], y = KY0 - row * KDY;
      this.key.spawn(new THREE.Vector3(KX - 0.45 - K.len, y, 0), new THREE.Vector3(1, 0, 0), { speed: K.len / 1e4, life: 1e9, len: K.len, width: K.width, bright: K.bright * 0.8, amp: K.amp, head: K.head * 0.7, age: 1e4 });
      const l = put(dynLabel({ size: 0.72, anchor: 'left', color: row === 1 ? INK : SOFT, weight: row === 1 ? 600 : 500 }), KX + 0.35, y, 0); g.add(l); this.kl.push(l);
    });
    this.acc = [0, 0, 0.5]; this.frozen = null; this.ph = 0;
  },
  frame(S, dt) {
    const beta = clamp(S.beta, 0, 0.35), vig = beta / 0.35, amp = 0.42 * vig;
    this.ph += dt * 4.2;
    const th = REDUCED ? amp : amp * Math.sin(this.ph);
    const rx = R * (1 + beta * 1.5), ry = R * (1 - beta * 0.9);
    this.nB.scale.set(rx, ry, ry); this.pB.scale.set(rx, ry, ry); this.nB.rotation.z = -th; this.pB.rotation.z = th;
    this.glow.scale.setScalar(rx * 3); this.glow.material.opacity = 0.05 + 0.03 * Math.abs(Math.sin(this.ph));
    this.lP.position.set(rx * 0.55, ry + 0.95, 0); this.lN.position.set(-rx * 0.55, ry + 0.95, 0);
    this.lTop.position.y = Math.max(ry + 2.3, 6.2);
    this.lTop.set(beta < 0.03 ? `β₂ = ${beta.toFixed(2)}: a sphere has no blades, nothing rocks` : `β₂ = ${beta.toFixed(2)}: two footballs rocking like scissor blades`);
    // spins
    this.spins.forEach((sp, k) => {
      const a = k * 1.05 + 0.4, rr = R * 0.52, x = Math.cos(a) * rr * (1 + beta), y = Math.sin(a) * rr * (1 - beta * 0.8), z = ry * 0.62;
      const up = REDUCED ? (k % 2 ? 1 : -1) : Math.sin(S.time * 1.3 + k * 2.1) > 0 ? 1 : -1;
      sp.ang += ((up > 0 ? 0 : Math.PI) - sp.ang) * ek(dt, 9);
      sp.b.position.set(x, y, z);
      const c = Math.cos(sp.ang), s = Math.sin(sp.ang), L = 0.75;
      sp.a.set(_v.set(x - s * L, y - c * L, z + 0.05), _w.set(x + s * L, y + c * L, z + 0.05), 0.06);
    });
    // photons of the three kinds
    const rates = [5 * vig * vig, 1.2, 4 * Math.exp(-6 * beta)];
    const shoot = (kind, r, age = 0) => {
      // out round the nucleus's waist (steeply up or down they would cross the title and the key), towards you and away
      const K = KIND[kind], u = (r() * 2 - 1) * 0.32, phi = r() * Math.PI * 2, s = Math.sqrt(1 - u * u), d = new THREE.Vector3(s * Math.cos(phi), u, s * Math.sin(phi) * 0.85 + 0.15).normalize();
      const p0 = new THREE.Vector3(d.x * rx * 1.05, d.y * ry * 1.05, d.z * ry * 1.05);
      this.waves.spawn(p0, d, { speed: 7, life: 1.4, len: K.len, width: K.width, bright: K.bright, amp: K.amp, head: K.head, age });
    };
    if (dt > 0) {
      for (let kind = 0; kind < 3; kind++) { this.acc[kind] += dt * rates[kind]; while (this.acc[kind] > 1) { this.acc[kind] -= 1; if (this.waves.list.length < 54) shoot(kind, Math.random); } }
    } else {
      // reduced motion: a still picture with as many photons of each kind as fly in about 1.4 s
      const key = Math.round(beta * 100);
      if (this.frozen !== key) { this.frozen = key; this.waves.clear(); const r = rng(7 + key); for (let kind = 0; kind < 3; kind++) { const n = Math.round(rates[kind] * 1.4); for (let i = 0; i < n; i++) shoot(kind, r, 0.15 + r() * 0.8); } }
    }
    this.waves.update(dt); this.key.update(dt);
    // the key's words (the 2D page's captions)
    const m = fM1(Esc, A, beta), m0 = fM1(Esc, A, 0.35);
    this.kl[0].set(`spin-flip ≈ ${Esf.toFixed(1)} MeV: steady, any shape (thick photons)`);
    this.kl[1].set(beta < 0.03 ? 'scissors: a sphere has no blades, so none' : `scissors ≈ ${Esc.toFixed(1)} MeV: strength ${((m.sc / m0.sc) * 100).toFixed(0)} % of the most stretched`, beta < 0.03 ? SOFT : PHOT_TXT);
    this.kl[2].set(`upbend below 2 MeV: soft photons, ${beta < 0.08 ? 'plenty' : beta < 0.2 ? 'fewer' : 'few'} at this shape`);
  },
  tip(hit, S) {
    if (!hit) return ''; const o = hit.object;
    if (o.userData.p) return '<b>The protons</b>: one football-shaped cloud, rocking against the neutrons.';
    if (o.userData.n) return '<b>The neutrons</b>: the other football, rocking the other way.';
    if (o.userData.spin) return '<b>Spin-flip</b>: a single nucleon turning its spin over; it happens in any shape.';
    return '';
  },
};
export default m1;
