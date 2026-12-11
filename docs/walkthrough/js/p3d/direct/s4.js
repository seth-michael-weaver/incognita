import { THREE, C, clamp, lerp, smooth, TAU, SMALL, REDUCED, label, dynLabel } from '../engine.js?v=25825f42';
import { INK, SOFT, WARM_TXT, NEU_TXT, put, P2, Nucleus, GlowPts } from './common.js?v=25825f42';

// ================================================================ step 4: DWBA, one push at the rim
// The incoming neutron wave (as in chapter 5) is a rippling sheet flowing left to right through the nucleus: its height and
// brightness are the wave's crests (the 2D field: k = 2 pi / (0.62 R), omega = 2.4, crests a little faster inside the
// nucleus, a faint shadow behind it). The nucleus's rim wobbles with the level's deformation beta (2D: r = R (1 + 0.9 beta
// P2(cos theta) (0.55 + 0.45 sin 3.1 t))); where a crest strikes the rim it glows orange. The bright rings spreading from
// the rim are the outgoing wave of neutrons that left the nucleus excited: stronger forward, and as bright as beta^2
// allows (the 2D alpha 0.35 (beta/0.2)^2, capped).
const R = 5.04, K = TAU / (R * 0.62), OM = 2.4, LAMW = TAU / K, SX = 25, SZ = 16, NR = 6, RSEG = 72;
const NI = SMALL ? 84 : 132, NJ = SMALL ? 54 : 84;

const dwba = {
  cam: SMALL ? [[0, 30, 46], [0, -1, 2]] : [[2, 25, 41], [1.5, -1.5, 1.5]],
  build(g, S) {
    // ---- the wave sheet
    const geo = new THREE.PlaneGeometry(2 * SX, 2 * SZ, NI - 1, NJ - 1); geo.rotateX(-Math.PI / 2);
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(NI * NJ * 3), 3));
    geo.attributes.position.setUsage(THREE.DynamicDrawUsage); geo.attributes.color.setUsage(THREE.DynamicDrawUsage);
    this.sheet = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); this.sheet.frustumCulled = false; g.add(this.sheet);
    this.xz = new Float32Array(NI * NJ * 2); const p = geo.attributes.position;
    this.fade = new Float32Array(NI * NJ);
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); this.xz[i * 2] = x; this.xz[i * 2 + 1] = z; this.fade[i] = smooth(0, 5, SX - Math.abs(x)) * smooth(0, 4, SZ - Math.abs(z)); }
    this.cN = new THREE.Color(C.neutron); this.cB = new THREE.Color(0x0a1226);
    // ---- the outgoing rings: one draw call, brightness per vertex
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NR * RSEG * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    rg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(NR * RSEG * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.rings = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); this.rings.frustumCulled = false; g.add(this.rings);
    // a second, wider copy of each ring (lines are one pixel wide; three offsets make them read as bands)
    this.rings2 = new THREE.LineSegments(rg, this.rings.material); this.rings2.position.y = 0.12; this.rings2.scale.setScalar(1.012); g.add(this.rings2);
    // ---- the nucleus and its rim
    this.N = new Nucleus(g, { A: 56, Z: 26, seed: 9, pad: 0.6, k: 0.5 });
    this.rim = new THREE.LineLoop(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(90 * 3), 3)), new THREE.LineBasicMaterial({ color: 0xffc89a, transparent: true, opacity: 0.9 }));
    this.rim.frustumCulled = false; g.add(this.rim);
    this.hot = new GlowPts(g, 48, 4, C.warm);
    // ---- words
    this.lRim = put(label('rim: the push happens here', { size: 1.1, weight: 600, anchor: 'center', color: WARM_TXT }), -4, 8.6, 0); g.add(this.lRim);   // over the side the crests strike
    g.add(put(label('incoming wave →', { size: 1.25, weight: 600, anchor: 'center', color: NEU_TXT }), -11, 1.8, 11));
    this.lOut = put(dynLabel({ size: 1.35, anchor: 'center', color: SOFT }), SMALL ? 9 : 13, 3.5, -SZ - 2.5); g.add(this.lOut);   // past the sheet's far edge, on the dark, not across the rings
    this.lStr = put(dynLabel({ size: 1.3, weight: 600, anchor: 'center', serif: true, color: INK }), 1, -3.2, SZ + 2.5); g.add(this.lStr);
    this.pickables = [this.N.shell, this.sheet];
  },
  enter(S) { S.set('mode', 'dwba'); },
  frame(S, dt) {
    const t = REDUCED ? 0.6 : S.time, bd = clamp(S.bd, 0.02, 0.4), str = clamp((bd / 0.2) ** 2, 0, 4), wob = Math.sin(t * 3.1);
    const amp = 0.55 + 0.45 * wob, rimR = (c) => R * (1 + bd * 0.9 * P2(c) * amp);
    // ---- sheet: incoming plane wave with a faint shadow behind the nucleus
    const pos = this.sheet.geometry.attributes.position, col = this.sheet.geometry.attributes.color, cN = this.cN, cB = this.cB;
    for (let i = 0; i < pos.count; i++) {
      const x = this.xz[i * 2], z = this.xz[i * 2 + 1], r = Math.hypot(x, z), inside = r < R;
      const ph = K * x * (inside ? 1.35 : 1) - OM * t, cs = Math.cos(ph);
      const sh = x > 0 ? 1 - 0.35 * Math.exp(-((z / R) ** 4)) * smooth(0, R, x) : 1;
      const v = 0.5 + 0.5 * cs, a = v * v * (inside ? 0.4 : 0.85 * sh) * this.fade[i];
      pos.setY(i, 0.45 * cs * sh * this.fade[i] * (inside ? 0.3 : 1));
      col.setXYZ(i, lerp(cB.r, cN.r, a) * (0.35 + 0.65 * this.fade[i]), lerp(cB.g, cN.g, a) * (0.35 + 0.65 * this.fade[i]), lerp(cB.b, cN.b, a) * (0.35 + 0.65 * this.fade[i]));
    }
    pos.needsUpdate = col.needsUpdate = true;
    // ---- outgoing rings, forward-peaked, brightness ~ beta^2
    const rp = this.rings.geometry.attributes.position, rc = this.rings.geometry.attributes.color, base = clamp(0.35 * str, 0, 0.9) * 1.35; let k = 0;
    for (let n = 0; n < NR; n++) {
      const rr = R * 1.05 + (((t * OM) / K + n * LAMW) % (NR * LAMW)), fr = Math.max(0, 1 - (rr - R) / (NR * LAMW)) * smooth(R * 1.05, R * 1.05 + 0.6, rr);
      for (let s = 0; s < RSEG; s++) for (const e of [s, s + 1]) {
        const th = (e / RSEG) * TAU, cx = Math.cos(th), b = base * fr * (0.35 + 0.65 * (0.5 + 0.5 * cx)) * clamp(Math.min(SX - Math.abs(rr * cx), SZ - Math.abs(rr * Math.sin(th))) / 3, 0, 1);
        rp.setXYZ(k, rr * cx, 0.55, rr * Math.sin(th)); rc.setXYZ(k, 0.3 * b, 0.6 * b, 1.0 * b); k++;
      }
    }
    rp.needsUpdate = rc.needsUpdate = true;
    // ---- the nucleus wobbles (beta along the beam axis); its rim lights where a crest strikes
    this.N.deform((x) => 1 + bd * 0.9 * P2(x) * amp, t, 0.04);
    const ra = this.rim.geometry.attributes.position;
    for (let i = 0; i < 90; i++) { const th = (i / 90) * TAU, c = Math.cos(th), r = rimR(c); ra.setXYZ(i, r * c, 0.6, r * Math.sin(th)); }
    ra.needsUpdate = true;
    this.hot.begin();
    for (let i = 0; i < 48; i++) {
      const th = (i / 48) * TAU, c = Math.cos(th), r = rimR(c), x = r * c, z = r * Math.sin(th);
      const crest = Math.pow(Math.max(0, Math.cos(K * x - OM * t)), 6) * (x < R * 0.3 ? 1 : 0.35);
      if (crest > 0.05) this.hot.add(x, 0.8, z, crest * (0.5 + 0.5 * clamp(str, 0, 1.5)) * 2.2);
    }
    this.hot.end(); this.hot.pts.material.size = 3.6 + 2.8 * clamp(str, 0, 2);
    this.lRim.position.y = R * (1 + bd) + 3.2;
    this.lOut.set(str > 0.05 ? (SMALL ? 'outgoing: nucleus left excited' : 'outgoing circles: the nucleus left on an excited level') : ''); this.lOut.material.opacity = clamp(str * 2, 0, 1);
    this.lStr.set(`push strength ∝ β²: ${str.toFixed(1)}× that at β = 0.20`);
  },
  tip(hit, S) {
    if (!hit) return '';
    if (hit.object === this.N.shell) return `<b>The nucleus</b><br>Its rim wobbles with the level's deformation β = ${S.bd.toFixed(2)}; the push happens where the potential drops at the rim.`;
    if (hit.object === this.sheet) return '<b>The neutron wave</b><br>Crests are bright and high. It flows in from the left; the rings are the part that left the nucleus excited.';
    return '';
  },
};
export default dwba;
