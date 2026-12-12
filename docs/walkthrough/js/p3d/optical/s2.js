import { THREE, C, clamp, lerp, smooth, SMALL, REDUCED, label, dynLabel, glowSprite } from '../engine.js?v=ad7d4343';
import { lineXY, BLUE, FAINT, INK, ORANGE, SOFT, KD, HS, NR, RMAX, depths, potAt, solve, put, Ribbon, Fill, rod, card, segs } from './common.js?v=ad7d4343';

// ================================================================ step 2: integrating the radial equation
// One partial wave u_lj(r) along a radial axis (0 to 15 fm, left to right). u is complex, so in 3D it is a corkscrew:
// its distance from the axis is the size |u| (the faint blue sheath), and it turns in time as u e^(-i w t). The glass
// cylinder at the left is the inside of the nucleus, glowing red where the potential absorbs (strongest at the surface).
// When the step opens or l changes, the wave is integrated outward from r = 0 (an orange ring marks how far Numerov has got).
// Above, on a dark card, the same wave seen straight on: the solid line is Re[u e^(-i w t)], the shaded band |u|, and the
// dashed line the free wave F_l(kr), exactly as on the 2D page; the dashed vertical line is the nuclear surface.
const SX = 1.3, X0 = -9.75, XR = (r) => X0 + r * SX, X1 = XR(RMAX);
const HY = -2.3, AMP = 2.5, CYL = 3.0;          // the corkscrew's axis height, its largest radius, the nucleus cylinder's radius
const CY = 5.5, AC = 2.3;                        // the straight-on chart: its zero line and half-height
const NP = Math.floor(NR / 2) + 1;               // every second Numerov point (0.08 fm)
const NSH = Math.floor(NR / 4) + 1, NAS = SMALL ? 18 : 28;   // the sheath: every fourth point, around
const REV = 1.6, OM = 2.4;                       // seconds to integrate out to 15 fm; the time-turn rate (the 2D page's 2.4)

const wave = {
  cam: SMALL ? [[2.55, 2.9, 24.8], [0.2, 0.3, 0]] : [[7.5, 6.0, 29.5], [0.5, 0.3, 0]],
  build(g, S) {
    this.g = g; this.key = ''; this.t0 = -100; this.lastL = -1; this.lastE = -1; this.pickables = [];
    // ---- the nucleus: a glass cylinder around the axis out to R, and a red glow shell where the potential absorbs
    const lenN = KD.RV * SX, cyl = new THREE.Mesh(new THREE.CylinderGeometry(CYL, CYL, lenN, 48, 1, true), new THREE.MeshStandardMaterial({ color: 0x1b3870, emissive: C.cool, emissiveIntensity: 0.1, transparent: true, opacity: 0.09, side: THREE.FrontSide, depthWrite: false, roughness: 0.3 }));
    cyl.rotation.z = -Math.PI / 2; cyl.position.set(X0 + lenN / 2, HY, 0); cyl.userData.k = 'nuc'; g.add(cyl); this.pickables.push(cyl);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(CYL, 48), new THREE.MeshBasicMaterial({ color: C.cool, transparent: true, opacity: 0.06, side: THREE.DoubleSide, depthWrite: false }));
    disc.rotation.y = Math.PI / 2; disc.position.set(X0, HY, 0); g.add(disc);
    const lenA = 9 * SX; this.shellLen = lenA;
    const sg = new THREE.CylinderGeometry(CYL + 0.03, CYL + 0.03, lenA, 48, 72, true); sg.translate(0, 0, 0); sg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(sg.attributes.position.count * 3), 3));
    this.shell = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide }));
    this.shell.rotation.z = -Math.PI / 2; this.shell.position.set(X0 + lenA / 2, HY, 0); g.add(this.shell);
    // the axis and its ruler
    const tk = [[X0, HY, 0, X1 + 0.4, HY, 0]]; g.add(segs(tk, C.soft, 0.45));
    // ---- the corkscrew (rebuilt when the wave changes) and its sheath |u|
    this.helix = new THREE.Group(); this.helix.position.set(0, HY, 0); g.add(this.helix);
    this.tubeMat = new THREE.MeshStandardMaterial({ color: C.neutron, emissive: C.neutron, emissiveIntensity: 0.9, roughness: 0.35 });
    this.tube = null;
    const shg = new THREE.BufferGeometry(); shg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NSH * NAS * 3), 3));
    const si = []; for (let i = 0; i < NSH - 1; i++) for (let j = 0; j < NAS; j++) { const a = i * NAS + j, b = i * NAS + ((j + 1) % NAS); si.push(a, a + NAS, b, a + NAS, b + NAS, b); }
    shg.setIndex(si); this.sheath = new THREE.Mesh(shg, new THREE.MeshBasicMaterial({ color: C.neutron, transparent: true, opacity: 0.035, side: THREE.FrontSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.sheath.frustumCulled = false; this.sheath.position.set(0, HY, 0); g.add(this.sheath);
    // ---- the integration front: an orange ring around the axis, and a glowing point on the wave
    this.front = new THREE.Mesh(new THREE.TorusGeometry(CYL * 0.92, 0.05, 8, 64), new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0.9 }));
    this.front.rotation.y = Math.PI / 2; g.add(this.front);
    this.spark = glowSprite(C.warm, 1.6, 0.9); g.add(this.spark);
    // ---- the straight-on chart above
    g.add(card(X0 - 1.1, CY - AC - 1.25, X1 + 0.9, CY + AC + 1.15, -0.1, 0.62));
    const ct = [[X0, CY, 0, X1, CY, 0]];
    [0, 5, 10, 15].forEach((r) => { ct.push([XR(r), CY - AC - 0.35, 0, XR(r), CY - AC - 0.1, 0]); g.add(put(label(`${r} fm`, { size: 0.68, anchor: 'center', color: FAINT }), XR(r), CY - AC - 0.75, 0)); });
    ct.push([X0, CY - AC - 0.22, 0, X1, CY - AC - 0.22, 0]);
    g.add(segs(ct, C.soft, 0.45));
    this.env = new Fill(NP, C.neutron, 0.11, 0.0); this.free = new Ribbon(NP, C.soft, 0.07, { z: 0.02, dash: 0.32, gap: 0.24, opacity: 0.9 }); this.re = new Ribbon(NP, C.neutron, 0.12, { z: 0.04 });
    g.add(this.env.mesh, this.free.mesh, this.re.mesh);
    this.xy = { re: new Float32Array(NP * 2), up: new Float32Array(NP * 2), dn: new Float32Array(NP * 2), fr: new Float32Array(NP * 2) };
    this.cFront = rod(0, CY - AC, 0, CY + AC, 0.05, C.warm, 0.8, 0.05); g.add(this.cFront);
    g.add(put(label(SMALL ? 'solid: the wave now · shaded: |u| · dashed: free wave' : 'solid: the wave now · shaded: its size |u| · dashed: free wave', { size: 0.7, anchor: 'right', color: SOFT }), X1 + 0.6, CY + AC + 0.6, 0));
    g.add(put(label('seen straight on', { size: 0.74, anchor: 'left', color: INK, weight: 600 }), X0 - 0.8, CY + AC + 0.6, 0));
    // the nuclear surface: one dashed line through both pictures
    const surf = new Ribbon(80, C.ink, 0.04, { dash: 0.2, gap: 0.22, opacity: 0.45, z: 0.06 }); surf.set(lineXY(XR(KD.RV), HY - CYL - 0.35, XR(KD.RV), CY + AC + 0.1, 80), 80); g.add(surf.mesh);
    g.add(put(label('nuclear surface', { size: 0.72, anchor: 'center', color: SOFT }), XR(KD.RV), HY - CYL - 0.75, 0));
    // ---- words
    g.add(put(label('inside the nucleus (red: absorption)', { size: 0.72, anchor: 'left', color: SOFT }), X0 - 0.3, HY + CYL + 0.75, 0));
    this.lCork = put(label(SMALL ? 'u in 3D: a corkscrew' : 'the same wave in 3D: a corkscrew turning in time', { size: 0.72, anchor: 'right', color: BLUE }), X1 + 0.5, HY - CYL - 0.55, 0); g.add(this.lCork);
    this.cap = put(dynLabel({ size: SMALL ? 0.78 : 0.9, anchor: 'center', weight: 600, color: INK }), 0, HY - CYL - 2.45, 0); g.add(this.cap);
    this.cap2 = put(dynLabel({ size: 0.76, anchor: 'center', weight: 600, color: ORANGE }), 0, HY - CYL - (SMALL ? 3.65 : 3.45), 0); g.add(this.cap2);
  },
  enter(S) { this.t0 = S.time; this.lastL = Math.round(S.L); },
  waveOf(S) {
    const l = Math.round(clamp(S.L, 0, 10)), E = clamp(S.E, 0.1, 80), key = `${l}|${E.toFixed(2)}|${S.target.absOn}`;
    if (this.key !== key) { this.key = key; this.w = { l, E, s: solve(l, l + 0.5, E, { keep: true, noAbs: S.target.absOn < 0.5 }) }; this.dirty = true; }
    return this.w;
  },
  rebuild() {
    const s = this.w.s; let mx = 0; for (let n = 0; n <= NR; n++) mx = Math.max(mx, Math.hypot(s.wr[n], s.wi[n]), Math.abs(s.fr[n]));
    this.sc = AMP / Math.max(mx, 1e-9); const sc = this.sc;
    // the corkscrew: (r, Re u, Im u), turned about the axis in frame()
    const pts = []; for (let n = 0; n <= NR; n += 2) pts.push(new THREE.Vector3(XR(n * HS), s.wr[n] * sc, s.wi[n] * sc));
    if (this.tube) { this.helix.remove(this.tube); this.tube.geometry.dispose(); }
    this.tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, SMALL ? 0.09 : 0.075, 6, false), this.tubeMat); this.tube.frustumCulled = false; this.helix.add(this.tube);
    const P = this.sheath.geometry.attributes.position.array;
    for (let i = 0; i < NSH; i++) { const n = Math.min(NR, i * 4), m = Math.hypot(s.wr[n], s.wi[n]) * sc, x = XR(n * HS); for (let j = 0; j < NAS; j++) { const a = (j / NAS) * Math.PI * 2, o = (i * NAS + j) * 3; P[o] = x; P[o + 1] = m * Math.cos(a); P[o + 2] = m * Math.sin(a); } }
    this.sheath.geometry.attributes.position.needsUpdate = true;
    // the absorbing shell: brightness = |Im U(r)|
    const d = depths(this.w.E), sg = this.shell.geometry, py = sg.attributes.position.array, col = sg.attributes.color.array, red = new THREE.Color(C.proton);
    for (let v = 0; v < sg.attributes.position.count; v++) { const r = (py[v * 3 + 1] + this.shellLen / 2) / SX, p = potAt(r, d, 0), a = this.abs ? 0.3 * Math.pow(clamp(-(p.imV + p.imD) / 7, 0, 1.2), 1.5) : 0; col[v * 3] = red.r * a; col[v * 3 + 1] = red.g * a; col[v * 3 + 2] = red.b * a; }
    sg.attributes.color.needsUpdate = true;
    const X = this.xy; for (let i = 0; i < NP; i++) { const n = i * 2, x = XR(n * HS), m = Math.hypot(s.wr[n], s.wi[n]) * sc * (AC / AMP); X.up[2 * i] = X.dn[2 * i] = X.re[2 * i] = X.fr[2 * i] = x; X.up[2 * i + 1] = CY + m; X.dn[2 * i + 1] = CY - m; }
    this.dirty = false;
  },
  frame(S, dt) {
    const l = Math.round(clamp(S.L, 0, 10)); if (l !== this.lastL) { this.lastL = l; this.t0 = S.time; }
    this.abs = S.target.absOn > 0.5;
    const w = this.waveOf(S), s = w.s; if (this.dirty) this.rebuild();
    const f = REDUCED ? 1 : clamp((S.time - this.t0) / REV, 0, 1), rf = f * RMAX, np = Math.max(2, Math.min(NP, Math.floor(f * (NP - 1)) + 1));
    // time: the wave turns as e^(-i w t)
    const om = OM * S.time, co = Math.cos(om), si = Math.sin(om); this.helix.rotation.x = -om;
    if (this.tube) { const segsN = this.tube.geometry.parameters.tubularSegments; this.tube.geometry.setDrawRange(0, Math.floor(f * segsN) * 6 * 6); }
    this.sheath.geometry.setDrawRange(0, Math.floor(f * (NSH - 1)) * NAS * 6);
    const X = this.xy, sc = this.sc * (AC / AMP);
    for (let i = 0; i < NP; i++) { const n = i * 2; X.re[2 * i + 1] = CY + sc * (s.wr[n] * co + s.wi[n] * si); X.fr[2 * i + 1] = CY + sc * s.fr[n] * co; }
    this.re.set(X.re, np); this.env.set(X.up, np, 0, X.dn); this.free.set(X.fr, NP);
    // the integration front
    const on = f < 1; this.front.visible = this.spark.visible = this.cFront.visible = on;
    if (on) {
      const n = Math.min(NR, Math.round(rf / HS)), x = XR(rf); this.front.position.set(x, HY, 0); this.cFront.position.x = x;
      const y = s.wr[n] * this.sc, z = s.wi[n] * this.sc, c2 = Math.cos(-om), s2 = Math.sin(-om); this.spark.position.set(x, HY + y * c2 - z * s2, y * s2 + z * c2);
    }
    const eta = Math.sqrt(s.Sr * s.Sr + s.Si * s.Si), del = 0.5 * Math.atan2(s.Si, s.Sr) * 180 / Math.PI;
    this.cap.set(SMALL ? `l = ${w.l}, j = ${w.l}+½ · E = ${w.E.toFixed(1)} MeV · T = ${s.T.toFixed(3)}` : `l = ${w.l}, j = ${w.l}+½ · E = ${w.E.toFixed(1)} MeV · |S| = ${eta.toFixed(3)} · δ = ${del.toFixed(0)}° · T = ${s.T.toFixed(3)}`);
    this.cap2.set(on ? `Numerov, step by step outward (0.04 fm a step): r = ${rf.toFixed(1)} fm` : 'integrated from r = 0 out to 15 fm, through the full complex potential', on ? ORANGE : '#7d879a');
  },
  tip(hit) {
    if (!hit) return ''; if (hit.object.userData.k === 'nuc') return '<b>Inside the nucleus</b><br>Here the real well speeds the neutron up (a shorter wave) and the imaginary part absorbs it (a smaller wave). The red glow is the absorption, strongest at the surface.';
    return '';
  },
};
export default wave;
