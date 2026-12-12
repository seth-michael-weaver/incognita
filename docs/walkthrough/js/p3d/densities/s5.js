import { THREE, C, clamp, smooth, TAU, SMALL, REDUCED, label, glowSprite, ball } from '../engine.js?v=1c56e83d';
import { INK, SOFT, FAINT, WARM, GREEN, NEU, C57, D0MEAS, D0ERR, D0of, fmtN, bar, tagLabel, put, LS, _m, _q, _s, _v, _c } from './common.js?v=1c56e83d';

// ================================================================ step 5: the spacing D0 as a check
// Top: a gauge for D₀ on a log scale (3 to 200 keV) with the measured value as a green band; the orange bead is the D₀
// the level density gives at Sₙ for the slider's scale on ã. Bottom: what that spacing means: the s-wave resonances
// just above Sₙ, a 400 keV slice drifting past (blue bars, Wigner spacings, Porter-Thomas heights, as in the 2D chapter),
// stretched to the computed spacing; the bracket at the left is one mean spacing D₀. Raise ã by a few per cent and the
// bead slides far to the left and the resonances crowd together.
const GX0 = -14, GX1 = 14, GY = 4.6, LX0 = -14, LX1 = 14, LY = -7.2, LH = 5.2, WIN = 400, NR = 400;
const lg = (v) => Math.log10(v), XG = (v) => GX0 + ((GX1 - GX0) * (lg(v) - lg(3))) / (lg(200) - lg(3));

export default {
  cam: SMALL ? [[2, 2, 36], [0.4, 0, 0]] : [[2.6, 2.6, 32.5], [0.4, 0, 0]],
  build(g, S) {
    g.add(put(label(SMALL ? 'iron-57-like nucleus, Sₙ = 7.65 MeV, ½⁺' : 'iron-57-like compound nucleus, Sₙ = 7.65 MeV, spin and parity ½⁺', { size: 0.95 * LS, anchor: 'left', color: INK, weight: 600 }), GX0, 8.6, 0.3));
    // ---- the gauge
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, GX1 - GX0, 16), new THREE.MeshStandardMaterial({ color: 0x9aa6bd, emissive: 0x2a3242, roughness: 0.4, metalness: 0.4 }));
    rail.rotation.z = Math.PI / 2; rail.position.set((GX0 + GX1) / 2, GY, 0); g.add(rail);
    [3, 10, 30, 100, 200].forEach((v) => { g.add(bar(C.soft, 0.8).setAB(XG(v), GY - 0.4, XG(v), GY + 0.4, 0.07, 0)); g.add(put(label(`${v} keV`, { size: 0.8 * LS, anchor: 'center', color: SOFT }), XG(v), GY - 1.05, 0.3)); });
    g.add(put(label('D₀, log scale', { size: 0.8 * LS, anchor: 'right', color: SOFT }), GX1, GY + 1.15, 0.3));
    const xa = XG(D0MEAS - D0ERR), xb = XG(D0MEAS + D0ERR);
    this.band = new THREE.Mesh(new THREE.BoxGeometry(xb - xa, 1.5, 1.2), new THREE.MeshStandardMaterial({ color: C.fission, emissive: C.fission, emissiveIntensity: 0.35, transparent: true, opacity: 0.35, depthWrite: false }));
    this.band.position.set((xa + xb) / 2, GY, 0); this.band.renderOrder = 2; g.add(this.band);
    g.add(put(label(`measured ${D0MEAS} ± ${D0ERR} keV`, { size: 0.85 * LS, anchor: 'center', color: GREEN, weight: 600 }), (xa + xb) / 2, GY + 1.45, 0.4));
    this.bead = ball(C.warm, 0.42, 0.8); this.bGlow = glowSprite(C.warm, 2.6, 0.5); g.add(this.bead, this.bGlow);
    this.dLab = tagLabel({ size: 1.1 * LS, color: WARM, serif: true }); g.add(this.dLab);
    this.rd = put(tagLabel({ size: 0.8 * LS, color: SOFT, weight: 500 }), 0, GY - 3.55, 0.5); g.add(this.rd);
    if (SMALL) { this.rd2 = put(tagLabel({ size: 0.8 * LS, color: SOFT, weight: 500 }), 0, GY - 4.6, 0.5); g.add(this.rd2); }
    // ---- the resonances (the 2D chapter's ladder: Wigner spacings in units of D0, Porter-Thomas heights)
    const L = []; let e = 0, sd = 9; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < NR; i++) { e += Math.sqrt((-4 / Math.PI) * Math.log(1 - rnd())); const z = Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(TAU * rnd()); L.push({ u: e, h: z * z }); }
    this.lad = L; this.uMax = e;
    const base = new THREE.Mesh(new THREE.BoxGeometry(LX1 - LX0 + 1, 0.16, 1.6), new THREE.MeshStandardMaterial({ color: 0x1c2538, emissive: C.cool, emissiveIntensity: 0.08, roughness: 0.4, metalness: 0.3 }));
    base.position.set((LX0 + LX1) / 2, LY - 0.08, -0.2); g.add(base);
    this.res = new THREE.InstancedMesh(new THREE.BoxGeometry(0.13, 1, 0.5), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }), 260);
    this.res.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.res.setColorAt(0, new THREE.Color()); this.res.count = 0; this.res.frustumCulled = false; this.res.renderOrder = 3; g.add(this.res);
    this.cnt = put(tagLabel({ size: 0.85 * LS, color: SOFT, weight: 500 }), (LX0 + LX1) / 2, LY - 1.25, 0.6); g.add(this.cnt);
    // one mean spacing, and a 100 keV scale, above the resonances at the left
    this.d1 = bar(C.warm, 0.95); this.d2 = bar(C.warm, 0.95); this.d3 = bar(C.warm, 0.95); g.add(this.d1, this.d2, this.d3);
    this.dsLab = tagLabel({ size: 0.8 * LS, color: WARM, anchor: 'left' }); g.add(this.dsLab);
    const s100 = ((LX1 - LX0) * 100) / WIN, sy = LY + LH + 1.3;
    g.add(bar(C.soft, 0.85).setAB(LX1 - s100, sy, LX1, sy, 0.07, 0.2), bar(C.soft, 0.85).setAB(LX1 - s100, sy - 0.25, LX1 - s100, sy + 0.25, 0.07, 0.2), bar(C.soft, 0.85).setAB(LX1, sy - 0.25, LX1, sy + 0.25, 0.07, 0.2));
    g.add(put(label('100 keV', { size: 0.8 * LS, anchor: 'center', color: SOFT }), LX1 - s100 / 2, sy + 0.7, 0.3));
    this.pickables = [this.bead, this.band, this.res]; this.key = ''; this.shift = 0;
  },
  enter(S) { S.set('mode', 'd0'); },
  frame(S, dt) {
    const as = clamp(S.as, 0.8, 1.2), key = as.toFixed(4);
    if (key !== this.key) {
      this.key = key; this.as = as; const d = (this.d = D0of(as, 0)), x = XG(clamp(d.D0, 3, 200));
      this.bead.position.set(x, GY, 0.2); this.bGlow.position.set(x, GY, 0.2);
      this.dLab.set(`computed D₀ = ${d.D0.toFixed(1)} keV`).position.set(clamp(x, GX0 + 5, GX1 - 5), GY - 2.3, 0.7);
      if (SMALL) { this.rd.set(`ã × ${as.toFixed(3)} = ${(C57.at * as).toFixed(2)} MeV⁻¹ · σ² = ${d.s2.toFixed(1)}`); this.rd2.set(`ρ(Sₙ) = ${fmtN(d.rho)} per MeV`); }
      else this.rd.set(`ã × ${as.toFixed(3)} = ${(C57.at * as).toFixed(2)} MeV⁻¹ · σ² = ${d.s2.toFixed(1)} · ρ(Sₙ) = ${fmtN(d.rho)} per MeV`);
      this.cnt.set(SMALL ? `${WIN} keV of s-wave resonances: about ${(WIN / d.D0).toFixed(0)}` : `s-wave resonances above Sₙ, ${WIN} keV shown: about ${(WIN / d.D0).toFixed(0)} levels`);
      // one mean spacing D0 drawn to the same scale as the resonances
      const w = ((LX1 - LX0) * d.D0) / WIN, y = LY + LH + 1.3, x0 = LX0 + 0.2;
      this.d1.setAB(x0, y, x0 + w, y, 0.08, 0.3); this.d2.setAB(x0, y - 0.3, x0, y + 0.3, 0.08, 0.3); this.d3.setAB(x0 + w, y - 0.3, x0 + w, y + 0.3, 0.08, 0.3);
      this.dsLab.set(`one mean spacing D₀ = ${d.D0.toFixed(1)} keV`).position.set(x0 + w + 0.4, y, 0.6);
    }
    // the slice drifts past (about 2.4 spacings a second); it wraps only after a long while
    this.shift = (this.shift + dt * 2.4) % 250; const sh = REDUCED ? 30 : this.shift, span = WIN / this.d.D0, R = this.res; let k = 0;
    for (const q of this.lad) {
      const x = LX0 + ((LX1 - LX0) * (q.u - sh)) / span; if (x < LX0 || x > LX1) continue; if (k >= 260) break;
      const h = Math.min(1, 0.12 + 0.5 * q.h) * LH, fade = smooth(LX0, LX0 + 1.2, x) * (1 - smooth(LX1 - 1.2, LX1, x));
      R.setMatrixAt(k, _m.compose(_v.set(x, LY + h / 2, 0), _q.identity(), _s.set(1, h, 1))); R.setColorAt(k, _c.setHex(C.neutron).multiplyScalar(0.25 + 0.95 * fade)); k++;
    }
    R.count = k; R.instanceMatrix.needsUpdate = true; if (R.instanceColor) R.instanceColor.needsUpdate = true;
    this.bGlow.material.opacity = REDUCED ? 0.5 : 0.42 + 0.12 * Math.sin(S.time * 3);
  },
  tip(hit) {
    if (!hit) return ''; const o = hit.object;
    if (o === this.bead && this.d) return `<b>Computed D₀ = ${this.d.D0.toFixed(1)} keV</b><br>one over the density of ½⁺ states at Sₙ, from the level density with ã × ${this.as.toFixed(3)}.`;
    if (o === this.band) return `<b>Measured D₀ = ${D0MEAS} ± ${D0ERR} keV</b><br>the mean spacing of s-wave resonances in iron-57 (RIPL).`;
    if (o === this.res) return '<b>s-wave resonances</b><br>states of spin and parity ½⁺ just above Sₙ; their mean spacing is D₀.';
    return '';
  },
};
