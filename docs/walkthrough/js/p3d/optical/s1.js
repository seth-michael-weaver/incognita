import { THREE, C, clamp, lerp, smooth, TAU, SMALL, REDUCED, label, dynLabel, glowSprite, Pool, Sparks } from '../engine.js?v=ad7d4343';
import { lineXY, BLUE, FAINT, INK, ORANGE, PURPLE, RED, SOFT, KD, RMAX, depths, gsurf, potAt, put, Ribbon, Fill, rod, card, segs } from './common.js?v=ad7d4343';

// ================================================================ step 1: the Koning-Delaroche potential
// The potential of neutrons on iron-56 as a landscape: the real well is a round crater (depth = MeV, drawn to scale), cut in
// half so its front edge is the 2D page's curve, readable straight on: blue the real well, red the absorption (volume + the
// surface part, dashed), purple a spin-orbit example. The absorbing part also glows red on the crater itself: at low energy
// a thin red ring at the rim of the well (surface absorption), at high energy a red floor (volume absorption).
// Probe neutrons fly across at the energy you set (the orange plane, on the same MeV scale): faster where the well is deep,
// fading where the absorption bites (their mean free path is hbar v / 2|W|); a neutron that is absorbed flashes orange.
// Below, a small chart of the three depths against energy, with the energy you set marked.
const SX = 0.68, SY = 0.105, RR = RMAX * SX;              // 1 fm = 0.68 units across, 1 MeV = 0.105 units up
const NRR = 61, NA = SMALL ? 26 : 40;                      // crater grid: radii 0..15 fm, angles over the back half
const PX = 121;                                            // points on the front profile, r = -15..15 fm
const DC = { x0: -8, x1: 8, y0: -13.8, h: 4.2 };          // the depth chart: E 0..80 MeV across, 0..60 MeV up
const EX = (e) => lerp(DC.x0, DC.x1, e / 80), DY = (v) => DC.y0 + (v / 60) * DC.h;
const YE = (E) => E * SY;
const fmtMfp = (m, d) => (m < 100 ? m.toFixed(d) : '> 100');

const pot = {
  cam: SMALL ? [[1.1, 4.6, 30.4], [0.4, -3.2, -1]] : [[3.2, 8.6, 31.5], [0.6, -3.0, -1.2]],
  build(g, S) {
    this.g = g; this.lastE = -1; this.pickables = [];
    // ---- the crater (back half): lit blue surface, a red glow where it absorbs, and contour lines
    const nv = NRR * NA, geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
    const idx = []; for (let i = 0; i < NRR - 1; i++) for (let j = 0; j < NA - 1; j++) { const a = i * NA + j, b = a + NA; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    geo.setIndex(idx); this.cgeo = geo;
    this.crater = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x1d4a9a, emissive: C.neutron, emissiveIntensity: 0.12, roughness: 0.75, metalness: 0, side: THREE.DoubleSide, transparent: true, opacity: 0.92, depthWrite: true }));
    this.crater.userData.k = 'well';
    // the absorbing (imaginary) part as its own glowing red surface on the same MeV scale: the red curve, turned round
    const ageo = new THREE.BufferGeometry(); ageo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nv * 3), 3)); ageo.setAttribute('color', geo.attributes.color); ageo.setIndex(idx); this.ageo = ageo;
    this.burn = new THREE.Mesh(ageo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.burn.userData.k = 'abs';
    g.add(this.crater, this.burn); this.pickables.push(this.burn, this.crater);
    const nRing = 15, nSpoke = 9, lv = nRing * (NA - 1) * 2 + nSpoke * (NRR - 1) * 2;
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(lv * 3), 3));
    this.grid = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x7fb0ff, transparent: true, opacity: 0.22, depthWrite: false })); g.add(this.grid);
    this.th = []; for (let j = 0; j < NA; j++) this.th.push(Math.PI + (Math.PI * j) / (NA - 1));
    // ---- the front cut: the 2D page's curves, on the plane z = 0
    this.xy = { re: new Float32Array(PX * 2), im: new Float32Array(PX * 2), ims: new Float32Array(PX * 2), so: new Float32Array(61 * 2) };
    this.reFill = new Fill(PX, C.neutron, 0.2, 0.0); this.reLine = new Ribbon(PX, C.neutron, 0.13, { z: 0.02 });
    this.imFill = new Fill(PX, C.proton, 0.26, 0.04); this.imLine = new Ribbon(PX, C.proton, 0.11, { z: 0.06 });
    this.imsLine = new Ribbon(PX, 0xff8a96, 0.06, { z: 0.07, dash: 0.28, gap: 0.2, opacity: 0.85 });
    this.soLine = new Ribbon(61, C.alpha, 0.08, { z: 0.08, opacity: 0.95 });
    [this.reFill, this.reLine, this.imFill, this.imLine, this.imsLine, this.soLine].forEach((r) => g.add(r.mesh));
    g.add(rod(-RR, 0, RR, 0, 0.045, C.soft, 0.6, 0.01));
    // ---- the MeV ruler at the left, and the r axis under the well
    const RX = -RR - 1.3, tk = [];   // clear of the volume-absorption label
    tk.push([RX, -55 * SY, 0, RX, 80 * SY, 0]);
    [-50, -25, 0, 25, 50, 75].forEach((v) => { tk.push([RX - 0.22, v * SY, 0, RX + 0.22, v * SY, 0]); g.add(put(label(v === 0 ? '0 MeV' : v > 0 ? `+${v}` : `−${-v}`, { size: 0.72, anchor: 'right', color: v === 0 ? SOFT : FAINT }), RX - 0.35, v * SY, 0)); });
    const AY = -6.45; tk.push([-RR, AY, 0, RR, AY, 0]);
    [-15, -10, -5, 0, 5, 10, 15].forEach((r) => { tk.push([r * SX, AY - 0.2, 0, r * SX, AY + 0.2, 0]); g.add(put(label(r === 0 ? 'r = 0' : `${Math.abs(r)} fm`, { size: 0.72, anchor: 'center', color: FAINT }), r * SX, AY - 0.6, 0)); });
    g.add(segs(tk, C.soft, 0.6));
    // ---- the energy you set: a faint orange plane at that height, its edge, and a dashed line along the cut
    this.eDisc = new THREE.Mesh(new THREE.CircleGeometry(RR, 48, 0, Math.PI), new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0.035, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.eDisc.rotation.x = -Math.PI / 2;
    const rp = []; for (let i = 0; i <= 48; i++) { const a = Math.PI + (i / 48) * Math.PI; rp.push(new THREE.Vector3(RR * Math.cos(a), 0, RR * Math.sin(a))); }   // the back half only, like the well: a front arc crossed the labels
    this.eRing = new THREE.Line(new THREE.BufferGeometry().setFromPoints(rp), new THREE.LineBasicMaterial({ color: C.warm, transparent: true, opacity: 0.5 }));
    this.eLine = new Ribbon(100, C.warm, 0.06, { z: 0.1, dash: 0.4, gap: 0.3, opacity: 0.9 });
    g.add(this.eDisc, this.eRing, this.eLine.mesh); this.eXY = new Float32Array(200);
    // ---- the probe neutrons
    this.balls = new Pool(g, 10, 0.3); this.halo = []; this.hot = [];
    for (let i = 0; i < 8; i++) { const h = glowSprite(C.neutron, 1.6, 0); const w = glowSprite(C.warm, 2.6, 0); h.visible = w.visible = false; g.add(h, w); this.halo.push(h); this.hot.push(w); }
    this.sparks = new Sparks(g, SMALL ? 80 : 160, 0.1);
    // ---- labels
    const L = (o) => { const l = dynLabel(o); g.add(l); return l; };
    this.lReal = L({ size: 0.84, anchor: 'left', weight: 600, color: BLUE });
    this.lSurf = L({ size: 0.84, anchor: 'left', weight: 600, color: RED });
    this.lVol = L({ size: 0.78, anchor: 'right', weight: 600, color: RED });
    this.lSO = L({ size: 0.74, anchor: 'left', weight: 500, color: PURPLE }); this.lSO.visible = !SMALL;
    this.lE = L({ size: 0.86, anchor: 'left', weight: 700, color: ORANGE });
    this.lMfp = L({ size: 0.9, anchor: 'center', weight: 600, color: INK });
    this.lead = rod(0, 0, 1, 0, 0.04, C.neutron, 0.8, 0.05); g.add(this.lead);
    // ---- the depth chart
    g.add(card(DC.x0 - 1.5, DC.y0 - 1.05, DC.x1 + 3.1, DC.y0 + DC.h + 1.1, -0.1, 0.6));
    const ct = [[DC.x0, DC.y0, 0, DC.x1, DC.y0, 0], [DC.x0, DC.y0, 0, DC.x0, DC.y0 + DC.h, 0]];
    [0, 20, 40, 60, 80].forEach((e) => { ct.push([EX(e), DC.y0 - 0.15, 0, EX(e), DC.y0, 0]); g.add(put(label(`${e}`, { size: 0.7, anchor: 'center', color: FAINT }), EX(e), DC.y0 - 0.5, 0)); });
    [20, 40, 60].forEach((v) => { ct.push([DC.x0, DY(v), 0, DC.x1, DY(v), 0]); g.add(put(label(`${v}`, { size: 0.7, anchor: 'right', color: FAINT }), DC.x0 - 0.2, DY(v), 0)); });
    g.add(put(label('0', { size: 0.7, anchor: 'right', color: FAINT }), DC.x0 - 0.2, DC.y0, 0));
    g.add(segs(ct, C.soft, 0.35));
    g.add(put(label('depths (MeV) against neutron energy (MeV)', { size: 0.76, anchor: 'left', color: SOFT }), DC.x0 - 0.4, DC.y0 + DC.h + 0.55, 0));
    const cl = [['VV', C.neutron, 'real', BLUE, 0], ['WV', C.proton, 'volume', RED, 0.3], ['WD', C.proton, 'surface', RED, -0.3]];
    this.dots = new Pool(g, 3, 0.16);
    cl.forEach(([k, col, nm, hx, dy]) => {
      const n = 101, xy = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const e = 0.2 + (79.8 * i) / (n - 1); xy[2 * i] = EX(e); xy[2 * i + 1] = DY(depths(e)[k]); }
      const r = new Ribbon(n, col, k === 'WD' ? 0.07 : 0.1, k === 'WD' ? { dash: 0.3, gap: 0.2, z: 0.02 } : { z: 0.02 }); r.set(xy, n); g.add(r.mesh);
      g.add(put(label(nm, { size: 0.72, anchor: 'left', color: hx }), DC.x1 + 0.55, DY(depths(80)[k]) + dy, 0));   // clear of the "80" tick label
    });
    this.eMark = rod(0, DC.y0, 0, DC.y0 + DC.h, 0.06, C.warm, 0.85, 0.03); g.add(this.eMark);
    this.chartCard = card(DC.x0, DC.y0, DC.x1, DC.y0 + DC.h, -0.08, 0.01); this.chartCard.userData.k = 'chart'; g.add(this.chartCard); this.pickables.push(this.chartCard);
    S.probes = []; S.spawn = 0;
  },
  // the landscape for this energy (the crater, its glow and contours, the cut, the labels)
  shape(E) {
    const d = depths(E), P = this.cgeo.attributes.position.array, Q = this.ageo.attributes.position.array, Cc = this.cgeo.attributes.color.array, red = new THREE.Color(C.proton);
    const ry = new Float32Array(NRR);
    for (let i = 0; i < NRR; i++) {
      const r = (RMAX * i) / (NRR - 1), p = potAt(r, d, 0), y = p.re * SY, yi = (p.imV + p.imD) * SY, a = clamp(-(p.imV + p.imD) / 7, 0, 1.2), b = 0.75 * Math.pow(a, 1.4); ry[i] = y;   // power 1.4: a weak absorption stays dark, no pink lid over the whole well
      for (let j = 0; j < NA; j++) { const o = (i * NA + j) * 3, t = this.th[j], cx = r * SX * Math.cos(t), cz = r * SX * Math.sin(t); P[o] = Q[o] = cx; P[o + 1] = y; Q[o + 1] = yi; P[o + 2] = Q[o + 2] = cz; Cc[o] = red.r * b; Cc[o + 1] = red.g * b; Cc[o + 2] = red.b * b; }
    }
    this.cgeo.attributes.position.needsUpdate = this.cgeo.attributes.color.needsUpdate = this.ageo.attributes.position.needsUpdate = true; this.cgeo.computeVertexNormals(); this.cgeo.computeBoundingSphere(); this.ageo.computeBoundingSphere();
    const G = this.grid.geometry.attributes.position.array; let k = 0;
    const at = (i, j) => { const r = (RMAX * i) / (NRR - 1), t = this.th[j]; G[k++] = r * SX * Math.cos(t); G[k++] = ry[i] + 0.015; G[k++] = r * SX * Math.sin(t); };
    for (let q = 1; q <= 15; q++) { const i = Math.round((q * (NRR - 1)) / 15); for (let j = 0; j < NA - 1; j++) { at(i, j); at(i, j + 1); } }
    for (let s = 0; s < 9; s++) { const j = Math.round(((s + 0.5) * (NA - 1)) / 9); for (let i = 0; i < NRR - 1; i++) { at(i, j); at(i + 1, j); } }
    this.grid.geometry.attributes.position.needsUpdate = true; this.grid.geometry.computeBoundingSphere();
    // the cut: r from -15 to 15 fm
    const X = this.xy;
    for (let i = 0; i < PX; i++) {
      const xr = -RMAX + (2 * RMAX * i) / (PX - 1), r = Math.abs(xr), p = potAt(r, d, 3);
      X.re[2 * i] = X.im[2 * i] = X.ims[2 * i] = xr * SX; X.re[2 * i + 1] = p.re * SY; X.im[2 * i + 1] = (p.imV + p.imD) * SY; X.ims[2 * i + 1] = p.imD * SY;
    }
    for (let i = 0; i < 61; i++) { const r = 1 + (14 * i) / 60, p = potAt(r, d, 3); X.so[2 * i] = r * SX; X.so[2 * i + 1] = p.soR * SY; }
    this.reFill.set(X.re, PX, 0); this.reLine.set(X.re, PX); this.imFill.set(X.im, PX, 0); this.imLine.set(X.im, PX); this.imsLine.set(X.ims, PX); this.soLine.set(X.so, 61);
    // labels: next to what they name
    const yf = -d.VV * SY;
    this.lReal.set(`real well, depth ${d.VV.toFixed(1)} MeV`).position.set(3.75, yf + 0.5, 0.2);
    { const ws = 0.92, rr = KD.RV - KD.aV * Math.log(1 / ws - 1), x0 = rr * SX + 0.15; this.lead.position.set((x0 + 3.6) / 2, yf + 0.5, 0.15); this.lead.scale.x = Math.max(0.05, 3.6 - x0); }
    this.lSurf.set(SMALL ? `surface absorption ${d.WD.toFixed(1)} MeV` : `surface absorption, peak ${d.WD.toFixed(1)} MeV`).position.set(3.9, -1.35, 0.2);
    this.lVol.set(`volume absorption ${d.WV.toFixed(1)} MeV`).position.set(-3.75, -1.35, 0.2);
    { const v = potAt(KD.RS + 0.4, d, 3).soR; this.lSO.set(`spin–orbit for l = 3, j = 7/2: ${(-v).toFixed(1)} MeV`).position.set(3.9, yf + 0.5 > -3.35 ? yf - 0.45 : -2.45, 0.2); }   // under the real-well label when a shallow well brings that up here
    // mean free paths, as the 2D page computes them
    const mfp0 = 197.327 * Math.sqrt(2 * (E + d.VV) / 939.565) / (2 * Math.max(d.WV + 4 * d.WD * gsurf(0, KD.RD, KD.aD), 1e-6));
    const pS = potAt(KD.RD, d, 0), mfpS = 197.327 * Math.sqrt(2 * Math.max(0.05, E - pS.re) / 939.565) / (2 * Math.max(-(pS.imV + pS.imD), 1e-6));
    this.lMfp.set(SMALL ? `mean free path: ${fmtMfp(mfpS, 1)} fm at the surface, ${fmtMfp(mfp0, 0)} fm in the centre` : `mean free path of the neutron: ${fmtMfp(mfpS, 1)} fm at the surface, ${fmtMfp(mfp0, 0)} fm in the centre`).position.set(0, -7.85, 0.2);
    // the chart marker
    this.eMark.position.x = EX(E); this.dots.begin(); this.dots.add(EX(E), DY(d.VV), 0.05, C.neutron, 1, 1.6); this.dots.add(EX(E), DY(d.WV), 0.05, C.proton, 1, 1.6); this.dots.add(EX(E), DY(d.WD), 0.05, 0xff8a96, 1, 1.6); this.dots.end();
  },
  frame(S, dt) {
    const E = clamp(S.E, 0.1, 80), d = depths(E);
    if (Math.abs(E - this.lastE) > 0.02) { this.lastE = E; this.shape(E); }
    const yE = YE(E); this.eDisc.position.y = yE; this.eRing.position.y = yE;
    lineXY(-RR, yE, RR, yE, 100, this.eXY); this.eLine.set(this.eXY, 100); this.lE.set(`E = ${E.toFixed(1)} MeV`).position.set(RR + 0.35, Math.max(yE, 0.75), 0);
    // probes: speed from E - Re U, survival from the local mean free path hbar v / 2|W| (the 2D page's rule)
    S.spawn += dt * 1.6; if (S.spawn > 1 && S.probes.length < 7) { S.spawn = 0; S.probes.push({ r: RMAX, surv: 1, dir: -1, phi: Math.PI + 0.35 + Math.random() * (Math.PI - 0.7) }); }
    if (REDUCED && !S.probes.length) [11, 7, 3.2].forEach((r, i) => S.probes.push({ r, surv: 1, dir: -1, phi: Math.PI * (1.3 + 0.2 * i) }));
    this.balls.begin(); let n = 0;
    for (let i = S.probes.length - 1; i >= 0; i--) {
      const q = S.probes[i], p = potAt(Math.max(Math.abs(q.r), 0.05), d, 0), Tk = Math.max(0.05, E - p.re), v = Math.sqrt(2 * Tk / 939.565);
      const Wabs = -(p.imV + p.imD), mfp = 197.327 * v / (2 * Math.max(Wabs, 1e-6)), step = dt * 3.2 * (0.35 + v / 0.15);
      q.surv *= Math.exp(-step / mfp); q.r += q.dir * step; if (q.r < 0) { q.r = -q.r; q.dir = 1; }
      const s = q.dir < 0 ? q.r : -q.r, x = s * SX * Math.cos(q.phi), z = s * SX * Math.sin(q.phi);   // in from the back, out at the front
      if (q.r > RMAX + 0.5) { S.probes.splice(i, 1); continue; }
      if (q.surv < 0.02) { for (let k = 0; k < 14; k++) { const a = Math.random() * TAU, b = Math.random() * 2 - 1, c = Math.sqrt(1 - b * b); this.sparks.spawn(new THREE.Vector3(x, yE, z), new THREE.Vector3(c * Math.cos(a), b, c * Math.sin(a)).multiplyScalar(1.4 + Math.random() * 1.4), C.warm, 0.9, 1, 2); } S.probes.splice(i, 1); continue; }
      if (n < 8) {
        this.balls.add(x, yE, z, C.neutron, 1, 0.6 + 1.2 * q.surv);
        const h = this.halo[n], w = this.hot[n]; h.visible = w.visible = true; h.position.set(x, yE, z); w.position.set(x, yE, z);
        h.material.opacity = 0.5 * q.surv; w.material.opacity = q.surv < 0.6 ? 0.55 * (1 - q.surv) : 0; n++;
      }
    }
    for (let k = n; k < 8; k++) this.halo[k].visible = this.hot[k].visible = false;
    this.balls.end(); this.sparks.update(dt);
    this.burn.material.opacity = 0.85 + (REDUCED ? 0 : 0.15 * Math.sin(S.time * 2.2));
  },
  tip(hit) {
    if (!hit) return ''; const k = hit.object.userData.k;
    if (k === 'well') return '<b>The real well</b><br>Its depth is the blue curve along the cut: it binds the neutron and speeds it up inside.';
    if (k === 'abs') return '<b>The absorbing part</b><br>The red curve turned round: a thin ring at the surface at low energy, a whole red floor at high energy.';
    if (k === 'chart') return '<b>The depths against energy</b><br>The real depth falls slowly; the surface absorption peaks near 10 MeV; the volume absorption grows until it takes over, above about 45 MeV.';
    return '';
  },
};
export default pot;
