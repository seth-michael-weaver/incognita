import { THREE, C, HEX, clamp, smooth, SMALL, REDUCED, glowSprite, arrow, Sparks } from '../engine.js?v=414fe9c9';
import { INK, SOFT, FAINT, WARM_TXT, CP_LD, herm, put, tag, stat, Ribbon, Drop } from './common.js?v=414fe9c9';

// ================================================================ step 1: a charged liquid drop
// A uranium-like drop (92 protons, 146 neutrons) inside its glowing surface. Grey arrows all round squeeze it (surface
// tension), red arrows at its ends push it apart (the protons' charge). The slider stretches it exactly as the 2D
// chapter's drop does: longer and thinner, a neck from about 0.4, the halves parting from about 0.85. Below it, the small
// energy curve of the drop (the 2D chapter's liquid-drop hill) with an orange dot at the present stretch.
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const CY = 1.2, SC = 0.6, NA = 10;
const GX0 = -7, GX1 = 7, GY0 = -14.8, GY1 = -11.6;                 // the small energy curve
const gx = (d) => GX0 + (GX1 - GX0) * d, gy = (v) => GY0 + ((GY1 - GY0) * (v + 7)) / 13.8;

const drop = {
  cam: [[5, 4.5, 42], [0.3, -2.8, 0]],
  build(g, S) {
    this.core = put(new THREE.Group(), 0, CY, 0); g.add(this.core);
    this.drop = new Drop(this.core, { A: 238, Z: 92, seed: 23, scale: SC, k: 0.5 });
    this.glow = glowSprite(C.warm, 16, 0.08); this.core.add(this.glow);
    this.flash = glowSprite(C.warm, 10, 0); this.core.add(this.flash);
    this.sparks = new Sparks(this.core, SMALL ? 80 : 160, 0.12); this.wasSplit = false;
    // surface tension: grey arrows all round, pointing in
    this.tens = []; for (let i = 0; i < NA; i++) { const a = arrow(C.soft, 0.09); a.mat.emissiveIntensity = 0.35; a.mat.opacity = 0.85; this.core.add(a); this.tens.push(a); }
    // the charge: red arrows at the two ends, pointing out
    this.push = [arrow(C.proton, 0.17), arrow(C.proton, 0.17)]; this.push.forEach((a) => { a.mat.emissiveIntensity = 0.7; this.core.add(a); });
    this.lTop = put(stat('surface tension pulls it round', { size: 0.95, color: SOFT, bg: true }), 0, 9.6); g.add(this.lTop);
    this.lPush = put(stat('the protons push it apart', { size: 0.95, color: HEX(C.proton), bg: true, weight: 600 }), 0, -5.7); g.add(this.lPush);
    this.lCap = put(tag({ size: 1.2, weight: 600, serif: true, color: INK }), 0, -9.4); g.add(this.lCap);
    // the small energy curve
    const pts = []; for (let i = 0; i <= 100; i++) pts.push(gx(i / 100), gy(herm(CP_LD, i / 100)), 0);
    const fill = []; for (let i = 0; i <= 100; i++) { const x = gx(i / 100), y = gy(herm(CP_LD, i / 100)); fill.push(new THREE.Vector3(x, y, -0.05), new THREE.Vector3(x, GY0 - 0.6, -0.05)); }
    const fg = new THREE.BufferGeometry().setFromPoints(fill), fi = []; for (let i = 0; i < 100; i++) { const a = 2 * i; fi.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } fg.setIndex(fi);
    const fc = new Float32Array(fill.length * 3), top = new THREE.Color(0x26324a), bot = new THREE.Color(C.bg); for (let i = 0; i <= 100; i++) { fc.set([top.r, top.g, top.b], i * 6); fc.set([bot.r, bot.g, bot.b], i * 6 + 3); }
    fg.setAttribute('color', new THREE.BufferAttribute(fc, 3)); g.add(new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
    this.curve = new Ribbon(101, 0.11, 0xb3bccc); this.curve.set(pts); g.add(this.curve.mesh);
    this.dot = new THREE.Mesh(new THREE.SphereGeometry(0.36, 20, 14), new THREE.MeshStandardMaterial({ color: C.warm, emissive: C.warm, emissiveIntensity: 0.8 })); this.dot.userData.dot = true;
    this.dotGlow = glowSprite(C.warm, 2.2, 0.5); g.add(this.dot, this.dotGlow);
    g.add(put(stat('energy of the drop', { size: 0.85, anchor: 'right', color: SOFT }), GX0 - 0.6, gy(2)));
    g.add(put(stat('stretch →', { size: 0.8, anchor: 'right', color: FAINT }), GX1, GY0 - 1.0));
    g.add(put(stat('round', { size: 0.75, anchor: 'left', color: FAINT }), GX0, GY0 - 1.0));
    this.pickables = [...this.drop.halves, this.dot];
  },
  enter(S) { S.set('mode', 'drop'); S.to('shellMix', 0); },
  frame(S, dt) {
    const d = clamp(S.def ?? 0, 0, 1), t = S.time, heat = 1 + smooth(0.84, 1, d) * 2;
    this.drop.set(d, t, REDUCED ? 0 : heat);
    const [hx, hy] = this.drop.ext(), sepW = smooth(0.84, 1, d);
    this.glow.scale.setScalar(16 * (1 + 0.6 * d)); this.glow.material.opacity = 0.07 + 0.04 * smooth(0.5, 1, d);
    // the split: a flash and a burst of sparks from the neck, once each time the halves part
    const split = d > 0.9;
    if (split && !this.wasSplit && dt > 0) {
      for (let i = 0; i < 40; i++) { const a = Math.random() * Math.PI * 2, b = Math.random() * 2 - 1, v = new THREE.Vector3(Math.cos(a) * Math.sqrt(1 - b * b), b, Math.sin(a) * Math.sqrt(1 - b * b)).multiplyScalar(4 + 6 * Math.random()); this.sparks.spawn(new THREE.Vector3(), v, C.warm, 0.9 + 0.5 * Math.random(), 1); }
      this.flashT = 0;
    }
    this.wasSplit = split; this.sparks.update(dt);
    if (this.flashT != null) { this.flashT += dt; this.flash.material.opacity = 0.7 * (1 - smooth(0, 0.8, this.flashT)); if (this.flashT > 0.8) this.flashT = null; } else this.flash.material.opacity = 0;
    // arrows: grey ones squeeze from all round (on an ellipse just outside the drop), red ones push the ends apart
    const ex = hx + 0.9, ey = hy + 0.9;
    this.tens.forEach((a, i) => {
      const ang = (i / NA) * Math.PI * 2 + 0.3, c = Math.cos(ang), s = Math.sin(ang);
      a.set(_a.set(c * (ex + 2.0), s * (ey + 2.0), 0), _b.set(c * ex, s * ey, 0), 0.09);
    });
    const L = 1.6 + 1.3 * d;
    this.push[0].set(_a.set(hx + 0.5, 0, 0), _b.set(hx + 0.5 + L, 0, 0), 0.17);
    this.push[1].set(_a.set(-hx - 0.5, 0, 0), _b.set(-hx - 0.5 - L, 0, 0), 0.17);
    this.push.forEach((a) => (a.mat.opacity = 0.75 + 0.25 * sepW));
    this.lTop.position.y = CY + ey + 3.1; this.lPush.position.y = CY - ey - 3.0;
    const cap = d < 0.3 ? 'a charged drop, nearly round' : d < 0.6 ? 'stretched: more surface, charge further apart' : d < 0.88 ? 'a neck forms' : 'two fragments, carrying about 200 MeV';
    this.lCap.set(cap, d >= 0.88 ? WARM_TXT : INK);
    // the dot on the energy curve
    const y = gy(herm(CP_LD, d)); this.dot.position.set(gx(d), y, 0.2); this.dotGlow.position.copy(this.dot.position);
  },
  tip(hit) {
    if (!hit) return ''; const o = hit.object;
    if (o.userData.dot) return '<b>The energy of the drop</b><br>It rises while the stretch adds surface, then falls once the charge wins.';
    return '<b>The nucleus as a charged drop</b><br>92 protons (red) and 146 neutrons (blue), like uranium-238.';
  },
};
export default drop;
