import { THREE, C, clamp, lerp, smooth, SMALL, REDUCED, label, dynLabel, glowSprite, ball, hoop, dashedRing, Photons } from '../engine.js?v=1c56e83d';
import { SN, EDISC, rho, log10, cascadeOnce } from './phys.js?v=1c56e83d';
import { put, INK, SOFT, FAINT, WARM, YEL, BLUE } from './common.js?v=1c56e83d';

// ================================================================ step 5: the cascade
// Left: the nucleus's energy as a glass column, 0 to 8 MeV. Above 1.2 MeV it is the continuum, a stack of rings whose
// brightness follows the level density (brighter = more levels; the 2D page shades it the same way); below are the known
// levels (glowing hoops at 0, 0.37, 0.71 and 1.0 MeV); the blue dashed ring is S_n, where capture starts. The orange ball
// is one nucleus: it starts at S_n and drops one photon at a time, each drawn from T(E) rho(E_x - E) at its current energy,
// until it reaches the ground. Each photon flies across to the bar of its energy in the spectrum on the right: the summed
// spectrum of every photon from every cascade, as a calorimeter would see it (many more cascades are run quietly in the
// background). The caption counts the cascades and gives the mean number of photons per cascade.
const LX = -11.2, LR = 1.35, YB = -5.6, KY = 1.55, YL = (E) => YB + E * KY;
const HX0 = -4.2, HX1 = 12.4, HY = YB, HH = 10.4, NB = 40, BW = (HX1 - HX0) / NB, HXe = (e) => lerp(HX0, HX1, e / SN);
const STEP = 0.55, NPH = 8;
const f2 = (x) => x.toFixed(2);
const s5 = {
  cam: SMALL ? [[1, 3, 40], [0.4, 0.8, 0]] : [[3, 4.5, 32], [0.6, 0.9, 0]],
  build(g) {
    // ---- the column
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(LR, LR, YL(8) - YB, 40, 1, true), new THREE.MeshBasicMaterial({ color: C.cool, transparent: true, opacity: 0.05, depthWrite: false, side: THREE.DoubleSide }));
    glass.position.set(LX, (YB + YL(8)) / 2, 0); g.add(glass);
    // continuum rings: brightness from log10(rho) as on the 2D page (one draw call)
    const pos = [], col = [], cc = new THREE.Color(C.cool), seg = 48;
    for (let i = 0; i < 80; i++) {
      const e = (8 * i) / 80; if (e < EDISC) continue; const d = clamp(log10(rho(e + 0.05)) / 5, 0, 1), b = 0.05 + 0.5 * d, y = YL(e + 0.05);
      for (let k = 0; k < seg; k++) { const a0 = (k / seg) * Math.PI * 2, a1 = ((k + 1) / seg) * Math.PI * 2; pos.push(LX + LR * Math.cos(a0), y, LR * Math.sin(a0), LX + LR * Math.cos(a1), y, LR * Math.sin(a1)); col.push(cc.r * b, cc.g * b, cc.b * b, cc.r * b, cc.g * b, cc.b * b); }
    }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    this.rings = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false })); this.rings.userData.cont = true; g.add(this.rings);
    // the known levels
    this.lv = [0, 0.37, 0.71, 1.0].map((e) => { const h = hoop(LR, YL(e), C.soft, e ? 0.05 : 0.1, 0.3); h.position.x = LX; g.add(h); return h; });
    // S_n
    const sn = dashedRing(LR + 0.35, YL(SN), C.neutron, 0.4, 0.3); sn.position.x = LX; g.add(sn);
    g.add(put(label('Sₙ', { size: 0.95, anchor: 'left', color: BLUE, weight: 700 }), LX + LR + 0.55, YL(SN), 0));
    // the energy ruler
    const tk = [LX - LR - 0.9, YB, 0, LX - LR - 0.9, YL(8), 0];
    for (let e = 0; e <= 8; e++) { tk.push(LX - LR - 1.1, YL(e), 0, LX - LR - 0.9, YL(e), 0); g.add(put(label(`${e}`, { size: 0.78, anchor: 'right', color: SOFT }), LX - LR - 1.25, YL(e), 0)); }
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(tk, 3)); g.add(new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ color: C.soft, transparent: true, opacity: 0.7 })));
    g.add(put(label('energy (MeV)', { size: 0.8, anchor: 'center', color: SOFT }), LX - 0.6, YL(8) + 0.9, 0));
    g.add(put(label('continuum:', { size: 0.8, anchor: 'left', color: SOFT, weight: 600 }), LX + LR + 0.4, YL(4.6), 0));
    g.add(put(label('brighter = denser', { size: 0.8, anchor: 'left', color: SOFT }), LX + LR + 0.4, YL(4.6) - 0.9, 0));
    g.add(put(label('known levels', { size: 0.8, anchor: 'left', color: INK, weight: 600 }), LX + LR + 0.4, YL(0.5), 0));
    // ---- the nucleus
    this.ball = ball(C.warm, 0.45, 0.8); this.glow = glowSprite(C.warm, 2.4, 0.45); g.add(this.ball, this.glow);
    // ---- the spectrum
    const back = new THREE.Mesh(new THREE.PlaneGeometry(HX1 - HX0 + 1.2, HH + 1.6), new THREE.MeshBasicMaterial({ color: 0x0a1226, transparent: true, opacity: 0.7, depthWrite: false }));
    back.position.set((HX0 + HX1) / 2, HY + HH / 2 + 0.3, -0.9); back.renderOrder = 1; g.add(back);
    this.bars = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: C.photon, emissiveIntensity: 0.4, roughness: 0.5 }), NB);
    this.bars.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < NB; i++) this.bars.setColorAt(i, new THREE.Color(C.photon)); this.bars.userData.bars = true; this.bars.frustumCulled = false; g.add(this.bars);
    this.flash = new Float32Array(NB); this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._v = new THREE.Vector3(); this._s = new THREE.Vector3(); this._c = new THREE.Color();
    const ax = [HX0, HY, 0.6, HX1, HY, 0.6];
    [0, 1, 2, 3, 4, 5, 6, 7].forEach((e) => { ax.push(HXe(e), HY, 0.6, HXe(e), HY - 0.25, 0.6); g.add(put(label(`${e}`, { size: 0.8, anchor: 'center', color: SOFT }), HXe(e), HY - 0.75, 0.6)); });
    const ag = new THREE.BufferGeometry(); ag.setAttribute('position', new THREE.Float32BufferAttribute(ax, 3)); g.add(new THREE.LineSegments(ag, new THREE.LineBasicMaterial({ color: C.soft })));
    g.add(put(label('photon energy Eγ (MeV)', { size: 0.8, anchor: 'right', color: SOFT }), HX1 + 0.6, HY - 1.65, 0.6));
    g.add(put(label('all photons from all cascades', { size: 0.95, anchor: 'left', color: INK, weight: 600 }), HX0 - 0.6, HY + HH + 1.6, 0));
    g.add(put(label('bar height: how many photons had that energy (tallest = 1)', { size: 0.78, anchor: 'left', color: FAINT }), HX0 - 0.6, HY + HH + 0.7, 0));
    this.cap = put(dynLabel({ size: 1.05, anchor: 'center', color: INK, weight: 600, serif: true }), (HX0 + HX1) / 2 - 2, HY - 3.0, 0.6);
    this.cap2 = put(dynLabel({ size: 0.85, anchor: 'center', color: WARM, weight: 600 }), (HX0 + HX1) / 2 - 2, HY - 4.1, 0.6); g.add(this.cap, this.cap2);
    // photons in flight, each with its energy riding beside it
    this.ph = new Photons(g, 10); this.fl = [];
    this.tags = [0, 1, 2].map(() => { const l = dynLabel({ size: 0.78, anchor: 'left', color: YEL, weight: 700 }); l.visible = false; g.add(l); return l; });
    this.pickables = [this.bars, this.rings, ...this.lv];
    this.lv.forEach((h) => (h.userData.known = true));
  },
  enter(S) { S.set('mode', 'casc'); S.casc = null; },
  mount(S) { S.press(S.target.up > 0.5); },
  frame(S, dt) {
    const now = S.time, still = REDUCED || dt === 0;
    // cascades counted in the background (a still picture: a full spectrum at once)
    if (still) { while (S.nC < 1500) cascadeOnce(S); } else for (let k = 0; k < (S.nC < 4000 ? 6 : 0); k++) cascadeOnce(S);
    // the cascade shown, one photon every 0.55 s
    if (!S.casc || (!still && now - S.casc.t0 > S.casc.steps.length * STEP + 0.6)) { S.casc = { steps: cascadeOnce(S), t0: now, sent: 0 }; }
    const cs = S.casc, n = cs.steps.length, tt = still ? n * STEP + 0.3 : now - cs.t0, k = Math.min(n, Math.floor(tt / STEP));
    let ex = SN; for (let i = 0; i < k; i++) ex -= cs.steps[i];
    const f = k < n ? smooth(0.3, 0.55, tt - k * STEP) : 0, exNow = Math.max(0, ex - (k < n ? cs.steps[k] * f : 0));
    this.ball.position.set(LX, YL(exNow) + 0.45, 0.2); this.glow.position.copy(this.ball.position);
    // a photon leaves as each drop starts, and flies to the bar of its energy
    if (!still && k < n && f > 0 && cs.sent <= k) {
      cs.sent = k + 1; const e = cs.steps[k], b = Math.min(NB - 1, Math.floor((e / SN) * NB)), p0 = new THREE.Vector3(LX + LR + 0.3, YL(ex) + 0.3, 0.3);
      const top = this.hOf(S, b), p1 = new THREE.Vector3(HX0 + (b + 0.5) * BW, HY + top + 0.4, 0.3), d = p1.clone().sub(p0), L = d.length(), sp = 16;
      this.ph.spawn(p0, d, { speed: sp, life: L / sp + 0.08, len: 2.4, amp: 0.26 }); this.fl.push({ t0: now, dur: L / sp, b, e, p0, d: d.normalize(), L });
    }
    this.ph.update(dt);
    // the photon energy beside each photon in flight; a flash on its bar when it lands
    this.fl = this.fl.filter((q) => now - q.t0 < q.dur + 0.6);
    this.tags.forEach((l, i) => {
      const q = this.fl[this.fl.length - 1 - i]; l.visible = !!q && now - q.t0 < q.dur; if (!l.visible) return; const a = now - q.t0;
      l.set(`${f2(q.e)} MeV`).position.copy(q.p0).addScaledVector(q.d, Math.min(q.L, 16 * a)); l.position.y += 0.75; l.material.opacity = smooth(0, 0.1, a);
    });
    this.fl.forEach((q) => { if (now - q.t0 >= q.dur && now - q.t0 < q.dur + 0.05) this.flash[q.b] = 1; });
    // the bars
    let mx = 1; for (const v of S.hist) mx = Math.max(mx, v);
    for (let i = 0; i < NB; i++) {
      const h = Math.max(0.001, (HH * S.hist[i]) / mx); this.flash[i] = Math.max(0, this.flash[i] - dt * 2.5);
      this._v.set(HX0 + (i + 0.5) * BW, HY + h / 2, 0); this._s.set(BW * 0.82, h, 0.9); this.bars.setMatrixAt(i, this._m.compose(this._v, this._q, this._s));
      this.bars.setColorAt(i, this._c.setHex(C.photon).lerp(this._c2 || (this._c2 = new THREE.Color(C.warm)), this.flash[i]).multiplyScalar(0.8 + 0.6 * this.flash[i]));
    }
    this.bars.instanceMatrix.needsUpdate = true; this.bars.instanceColor.needsUpdate = true;
    this.cap.set(`${S.nC} cascades · mean multiplicity ${(S.mult / Math.max(1, S.nC)).toFixed(2)}`);
    const shown = cs.steps.slice(0, still ? n : Math.min(n, k + (f > 0 ? 1 : 0)));
    this.cap2.set(shown.length ? `this cascade: ${shown.map(f2).join(' + ')} MeV${shown.length === n ? ` = ${f2(shown.reduce((a, b) => a + b, 0))} MeV` : ''}` : `this cascade: starting at Sₙ = ${f2(SN)} MeV`);
  },
  hOf(S, b) { let mx = 1; for (const v of S.hist) mx = Math.max(mx, v); return (HH * S.hist[b]) / mx; },
  tip(hit, S) {
    if (!hit) return ''; const u = hit.object.userData;
    if (u.bars && hit.instanceId != null) { const b = hit.instanceId, e0 = (b * SN) / NB, e1 = ((b + 1) * SN) / NB; return `<b>${f2(e0)} to ${f2(e1)} MeV</b><br>${S.hist[b]} photons in this bin, from ${S.nC} cascades.`; }
    if (u.cont) return '<b>The continuum</b><br>Above 1.2 MeV the levels are too many to list; the brighter the ring, the more levels per MeV.';
    if (u.known) return '<b>Known levels</b><br>At 0, 0.37, 0.71 and 1.0 MeV here. Once the nucleus is below 1.2 MeV, the last photon here takes it to the ground state.';
    return '';
  },
};
export default s5;
