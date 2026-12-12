import { THREE, C, clamp, lerp, rng, TAU, SMALL, glowSprite, dashed, setLine } from '../engine.js?v=ad7d4343';
import { calc, log10, sup, INK, SOFT, FAINT, WARM, lab, dlab, segs, tubeGeo } from './common.js?v=ad7d4343';

// ================================================================ step 5: limits of the elastic enhancement
// Top: the chart, straight on: the elastic enhancement W_aa against the total transmission sum T (= 2 pi Gamma / D, log
// scale) for N equal channels and no capture; Moldauer solid, HRTW dashed (the 2D chapter's limitW). The orange diamond
// on the left edge is the exact isolated value 3N / (N + 2); the dotted line marks where each channel would reach T = 1.
// An orange point sweeps slowly along the Moldauer curve, its numbers written under the axis.
// Bottom: the inset, as a lit ridge in depth: resonances on a ladder of unit mean spacing (the 2D chapter's seeded ladder)
// with the width Gamma = sum T / 2 pi of the moving point: separate spikes when isolated, a rolling landscape when they
// overlap. "Open channels N" rebuilds the curves.
const LO = -2, HI = 2.2, XL = -11, XR = 12, YT = 10;
const X = (lg) => lerp(XL, XR, (lg - LO) / (HI - LO)), Y = (w) => YT * (w - 1) / 2.3;
const IB = -9.7, IH = 4.0, NL = 14, NS = SMALL ? 320 : 480, ZF = 0.9, ZB = -0.9;
const XE = (x) => lerp(XL, XR, x / NL), NCOL = new THREE.Color(C.neutron);

const limit = {
  cam: SMALL ? [[0.5, 2.5, 38], [0.5, 0.4, 0]] : [[3.5, 3.6, 34.5], [0.6, 0.5, 0]],
  build(g) {
    // axes
    const tk = [[[XL, 0, -0.2], [XR, 0, -0.2]], [[XL, 0, -0.2], [XL, Y(3.3), -0.2]]];
    [1, 1.5, 2, 3].forEach((w) => {
      if (w === 1) g.add(segs([[[XL, Y(w), -0.2], [XR, Y(w), -0.2]]], C.soft, 0.85)); else g.add(dashed([[XL, Y(w), -0.2], [XR, Y(w), -0.2]], C.line, 0.3, 0.22));
      tk.push([[XL - 0.25, Y(w), -0.2], [XL, Y(w), -0.2]]); lab(g, `${w}`, XL - 0.4, Y(w), -0.2, { size: 0.64, anchor: 'right', color: SOFT });
    });
    [-2, -1, 0, 1, 2].forEach((d) => { tk.push([[X(d), 0, -0.2], [X(d), -0.3, -0.2]]); lab(g, d === 0 ? '1' : d === 1 ? '10' : d === 2 ? '100' : `10${sup(d)}`, X(d), -0.8, -0.2, { size: 0.62, anchor: 'center', color: SOFT }); });
    g.add(segs(tk, C.soft, 0.7));
    lab(g, 'ΣT = 2πΓ/D →', XR, -1.7, -0.2, { size: 0.66, anchor: 'right', color: FAINT });
    lab(g, 'elastic enhancement Wₐₐ', XL - 1.2, Y(3.3) + 0.9, -0.2, { size: 0.76, anchor: 'left', color: INK, weight: 600 });
    lab(g, 'solid: Moldauer · dashed: HRTW', XR, Y(3.3) + 0.9, -0.2, { size: 0.66, anchor: 'right', color: SOFT });
    lab(g, 'Porter–Thomas: 3', XL + 0.4, Y(3) + 0.5, 0.2, { size: 0.66, anchor: 'left', color: INK });
    lab(g, 'Ericson: 2', X(HI) - 0.3, Y(2) - 0.9, 0.2, { size: 0.66, anchor: 'right', color: INK });
    // the curves (rebuilt when N changes), the T -> 1 line, the exact diamond and its label (fixed low on the left, with a leader)
    this.mM = new THREE.MeshBasicMaterial({ color: C.neutron }); this.hM = new THREE.MeshBasicMaterial({ color: new THREE.Color(C.neutron).multiplyScalar(0.8) });
    this.cM = new THREE.Mesh(new THREE.BufferGeometry(), this.mM); this.cH = new THREE.Mesh(new THREE.BufferGeometry(), this.hM); g.add(this.cM, this.cH);
    this.tl = dashed([[0, 0, -0.1], [0, YT, -0.1]], C.faint, 0.15, 0.25, 0.8); g.add(this.tl);
    this.tlL = lab(g, 'T → 1 per channel', 0, 0.6, 0.2, { size: 0.58, anchor: 'right', color: FAINT });
    this.dia = new THREE.Mesh(new THREE.OctahedronGeometry(0.42), new THREE.MeshStandardMaterial({ color: C.warm, emissive: C.warm, emissiveIntensity: 0.6, roughness: 0.3 }));
    this.dia.scale.set(0.8, 1, 0.8); g.add(this.dia);
    this.diaL = dlab(g, XL + 0.7, Y(1.25), 0.3, { size: 0.64, anchor: 'left', color: WARM, weight: 600 });
    this.lead = dashed([[XL + 0.5, Y(1.25), 0.3], [XL, 1, 0.3]], C.warm, 0.12, 0.12, 0.6); g.add(this.lead);
    // the moving point
    this.pt = new THREE.Mesh(new THREE.SphereGeometry(0.26, 18, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(C.warm).multiplyScalar(1.2) })); g.add(this.pt);
    this.ptG = glowSprite(C.warm, 2.2, 0.5); g.add(this.ptG);
    this.read = dlab(g, 0.5, -2.85, 0.5, { size: SMALL ? 0.76 : 0.86, anchor: 'center', color: WARM, weight: 600 });
    // the inset: a ridge of resonances, front face and top in one mesh, brighter with height
    const r = rng(5), lev = []; let e = -2;
    for (let i = 0; i < NL + 8; i++) { e += 0.45 + 1.1 * r(); const z = Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(TAU * r()); lev.push({ e, h: z * z + 0.02 }); }
    this.lad = lev; this.prof = new Float32Array(NS + 1);
    const nv = (NS + 1) * 3, pos = new Float32Array(nv * 3), col = new Float32Array(nv * 3), idx = [];
    for (let i = 0; i < NS; i++) { const a = i * 3, b = (i + 1) * 3; idx.push(a, b, b + 1, a, b + 1, a + 1, a + 2, b + 2, b, a + 2, b, a); }   // rows: 0 top front, 1 top back, 2 bottom front
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage)); geo.setIndex(idx);
    this.ridge = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.92 })); this.ridge.frustumCulled = false; g.add(this.ridge);
    this.edgeL = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array((NS + 1) * 3), 3).setUsage(THREE.DynamicDrawUsage)), new THREE.LineBasicMaterial({ color: 0x9cc4ff })); this.edgeL.frustumCulled = false; g.add(this.edgeL);
    g.add(segs([[[XL, IB, ZF], [XR, IB, ZF]]], C.soft, 0.6));
    lab(g, 'resonances with the width of the moving point (Γ/D = ΣT / 2π)', XL - 0.2, IB + IH + 0.75, 0, { size: 0.62, anchor: 'left', color: SOFT });
    this.insetL = dlab(g, 0.5, IB - 0.85, ZF, { size: 0.74, anchor: 'center', color: SOFT, weight: 600 });
    this.N = -1; this.dia.userData.dia = true; this.pickables = [this.dia, this.pt];
  },
  rebuild(N) {
    this.N = N; const lim = calc().limitW, top = Math.min(HI, log10(0.97 * N)), m = [], h = [];
    for (let i = 0; i <= 90; i++) { const lg = LO + (top - LO) * i / 90, st = Math.pow(10, lg); m.push(new THREE.Vector3(X(lg), Y(clamp(lim(N, st, 1), 1, 3.3)), 0.1)); h.push(new THREE.Vector3(X(lg), Y(clamp(lim(N, st, 2), 1, 3.3)), 0)); }
    this.cM.geometry.dispose(); this.cH.geometry.dispose(); this.cM.geometry = tubeGeo(m, 0.09, 0, 200); this.cH.geometry = tubeGeo(h, 0.06, 3, 150);
    this.top = top; const xt = X(top); this.tl.visible = this.tlL.visible = top < HI;
    if (top < HI) { setLine(this.tl, [[xt, 0, -0.1], [xt, YT, -0.1]]); this.tlL.position.x = xt - 0.2; }
    const ex = 3 * N / (N + 2); this.ex = ex; this.dia.position.set(XL, Y(ex), 0.3);
    this.diaL.set(`exact, isolated: 3N/(N+2) = ${ex.toFixed(2)}`); setLine(this.lead, [[XL + 0.55, Y(1.25) + 0.35, 0.3], [XL + 0.05, Y(ex) - 0.45, 0.3]]);
    this.lead.visible = Y(ex) - 0.45 > Y(1.25) + 0.5;
  },
  frame(S, dt) {
    const N = Math.round(clamp(S.nch, 2, 60)); if (N !== this.N) this.rebuild(N);
    this.dia.rotation.y = S.time * 0.8;
    // the moving point: a slow sweep in sum T
    S.lim = (((S.lim + dt / 10) % 1) + 1) % 1;
    const u = 0.5 - 0.5 * Math.cos(TAU * S.lim), lgx = lerp(LO + 0.05, this.top - 0.02, u), stx = Math.pow(10, lgx), w = calc().limitW(N, stx, 1);
    this.pt.position.set(X(lgx), Y(clamp(w, 1, 3.3)), 0.35); this.ptG.position.copy(this.pt.position); this.w = w; this.stx = stx;
    this.read.set(`${N} channels · ΣT = ${stx < 1 ? stx.toFixed(2) : stx.toFixed(1)} · Wₐₐ = ${w.toFixed(2)}`);
    // the inset: Lorentzian resonances of width G on the ladder, scaled to the tallest
    const G = stx / TAU, g4 = G * G / 4, P = this.prof; let mx = 0;
    for (let i = 0; i <= NS; i++) { const x = NL * i / NS; let s = 0; for (const q of this.lad) { const d = x - q.e; s += q.h * g4 / (d * d + g4); } P[i] = s; if (s > mx) mx = s; }
    const pos = this.ridge.geometry.attributes.position.array, col = this.ridge.geometry.attributes.color.array, ep = this.edgeL.geometry.attributes.position.array, c = NCOL;
    for (let i = 0; i <= NS; i++) {
      const x = XE(NL * i / NS), v = mx > 0 ? P[i] / mx : 0, y = IB + IH * v, o = i * 9, b = 0.25 + 0.95 * v;
      pos[o] = x; pos[o + 1] = y; pos[o + 2] = ZF; pos[o + 3] = x; pos[o + 4] = y; pos[o + 5] = ZB; pos[o + 6] = x; pos[o + 7] = IB; pos[o + 8] = ZF;
      col[o] = c.r * b; col[o + 1] = c.g * b; col[o + 2] = c.b * b; col[o + 3] = c.r * b * 0.6; col[o + 4] = c.g * b * 0.6; col[o + 5] = c.b * b * 0.6; col[o + 6] = c.r * 0.12; col[o + 7] = c.g * 0.12; col[o + 8] = c.b * 0.12;
      ep[i * 3] = x; ep[i * 3 + 1] = y + 0.01; ep[i * 3 + 2] = ZF + 0.01;
    }
    this.ridge.geometry.attributes.position.needsUpdate = this.ridge.geometry.attributes.color.needsUpdate = this.edgeL.geometry.attributes.position.needsUpdate = true;
    this.insetL.set(G < 0.12 ? 'isolated resonances: Γ ≪ D' : G < 1.2 ? 'resonances begin to overlap' : 'strongly overlapping: Γ ≫ D');
  },
  tip(hit) {
    if (!hit) return ''; const u = hit.object.userData;
    if (u.dia) return `<b>The exact isolated limit</b><br>For ${this.N} isolated channels: 3N/(N+2) = ${this.ex.toFixed(2)}.`;
    return `<b>The moving point</b><br>${this.N} channels, ΣT = ${this.stx < 1 ? this.stx.toFixed(2) : this.stx.toFixed(1)}: Moldauer gives W<sub>aa</sub> = ${this.w.toFixed(2)}.`;
  },
};

export default limit;
