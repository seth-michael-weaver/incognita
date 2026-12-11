import { THREE, C, HEX, clamp, lerp, smooth, TAU, SMALL, REDUCED, label, dynLabel, glowSprite, hazeColumn, fresnelBall, line, dashed, setLine, arrow, Sparks, Pool, Photons, packNucleons, protonSet, nucleonMesh } from '../engine.js?v=25825f42';
import { FAINT, FNB, FSWEEP, FT, INK, SOFT, _c, _m, _q, _s, _v, fCatch, fE, fNear, fingerLoad, fmtMag, put, sup } from './common.js?v=25825f42';

// ================================================================ step 6: fingerprints just above the threshold
// Left: the compound nucleus's levels as a tower (energy up), with the small box just above S_n.
// Right: that box magnified into a panel (energy left to right). On arrival the panel grows out of the box and turns on
// its side. A beam of neutrons hits the target nucleus, which rides along the panel at the beam's energy: the curve below
// it is the share of the beam taken in, the bars below that the resonances found, and the three averages under the panel.
const LX = -15, LR = 2.0, LB = SMALL ? -10.4 : -12, LT = 4.3, BH = 0.55, BW = LR + 0.4;          // the tower; the box's height and half-width
const IX0 = -5, IX1 = 19, IW = IX1 - IX0;                                      // the panel's energy axis
const TB = -3, TT = 6, TH = TT - TB;                                            // the curve: none .. all of the beam
const BT = TB - 0.35, BB = TB - 2.4;                                                // the bars
const FX0 = IX0 - 2.5, FX1 = IX1 + 2.2, FY0 = BB - 4.2, FY1 = TT + (SMALL ? 3.3 : 2.9);           // the panel's frame
const PCX = (FX0 + FX1) / 2, PCY = (FY0 + FY1) / 2;
const YN = FY1 + (SMALL ? 4.2 : 5.6), RN = 2.0, BL = 7.5, FLY = 0.9;                               // the nucleus: height, radius; beam length, flight time
const MAXBAR = 120, NMOTE = SMALL ? 18 : 34;
const tx = (i) => IX0 + ((i + 0.5) / FNB) * IW, ty = (v) => TB + v * TH;
const HOT = new THREE.Color(2.0, 1.1, 0.4);
const fmtS0 = (s) => { const e = Math.floor(Math.log10(s)), m = s / Math.pow(10, e); return `${m.toFixed(1)}×10⁻${sup(-e)}`; };

const finger = {
  cam: SMALL ? [[-2.5, 5.4, 46], [0.5, 3.8, 0]] : [[-4.6, 6.8, 50], [1, 4, 0]],
  build(g, S) {
    this.g = g; this.tower = new THREE.Group(); g.add(this.tower); this.Tdrawn = null; this.em = []; this.lastEmit = null; this.cap = { k: '', t: -9 }; this.avgT = -99; this.avgWas = 0;
    // ---- the magnifier: a translucent wedge (and its four edges) from the box to the panel, with light flowing along it
    this.wedge = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: C.accent, transparent: true, opacity: 0.06, side: THREE.DoubleSide, depthWrite: false }));
    this.wedge.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(8 * 3), 3)); this.wedge.geometry.setIndex([0, 1, 5, 0, 5, 4, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 3, 7, 1, 7, 5]); g.add(this.wedge);
    this.wedgeL = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: C.accent, transparent: true, opacity: 0.5 })); this.wedgeL.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(8 * 3), 3)); g.add(this.wedgeL);
    this.motes = new Pool(g, NMOTE, 0.09); const rm = S.fr; this.moteP = Array.from({ length: NMOTE }, () => [rm(), rm(), rm()]);
    this.W = Array.from({ length: 8 }, () => new THREE.Vector3());
    this.lMag = put(dynLabel({ size: 1.4, weight: 700, anchor: 'center', color: HEX(C.accent) }), 0, 0); g.add(this.lMag);

    // ---- the panel: everything in it lives in P (local coordinates), which grows out of the box on arrival
    const P = (this.P = new THREE.Group()); g.add(P); const PL = (this.PL = new THREE.Group()); P.add(PL);   // PL: the panel's labels
    P.add(put(new THREE.Mesh(new THREE.PlaneGeometry(FX1 - FX0, FY1 - FY0), new THREE.MeshBasicMaterial({ color: 0x0c1430, transparent: true, opacity: 0.6, depthWrite: false })), PCX, PCY, -1.6));
    this.border = line([[FX0, FY0, -1.5], [FX1, FY0, -1.5], [FX1, FY1, -1.5], [FX0, FY1, -1.5], [FX0, FY0, -1.5]], C.accent, 0.85); P.add(this.border);
    this.lHead = put(dynLabel({ size: 1.2, weight: 700, color: HEX(C.accent) }), FX0 + 0.5, FY1 - 0.8); PL.add(this.lHead);
    // the curve: the share of the beam taken in, measured bin by bin, as a ridge with depth
    const tg = new THREE.BufferGeometry(), tp = new Float32Array(FNB * 4 * 3), tc = new Float32Array(FNB * 4 * 3), idx = [];
    for (let i = 0; i < FNB - 1; i++) { const a = 4 * i, b = a + 4; idx.push(a, a + 1, b, a + 1, b + 1, b, a + 2, b + 2, a + 3, a + 3, b + 2, b + 3, a, b, a + 2, b, b + 2, a + 2); }
    tg.setAttribute('position', new THREE.BufferAttribute(tp, 3).setUsage(THREE.DynamicDrawUsage)); tg.setAttribute('color', new THREE.BufferAttribute(tc, 3).setUsage(THREE.DynamicDrawUsage)); tg.setIndex(idx); this.tg = tg;
    this.trace = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.1, emissive: 0x0a1330, side: THREE.DoubleSide })); this.trace.frustumCulled = false; P.add(this.trace);
    this.top = new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({ length: FNB }, () => new THREE.Vector3())), new THREE.LineBasicMaterial({ vertexColors: true })); this.top.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(FNB * 3), 3)); this.top.frustumCulled = false; P.add(this.top);
    P.add(line([[IX0, TB, 0], [IX1, TB, 0]], C.soft, 0.8), line([[IX0, TT, -0.9], [IX1, TT, -0.9]], C.faint, 0.35));
    PL.add(put(label('all', { size: 1.1, anchor: 'right', color: FAINT }), IX0 - 0.3, TT), put(label('none', { size: 1.1, anchor: 'right', color: FAINT }), IX0 - 0.3, TB));
    PL.add(put(label('↑ share of the beam taken in', { size: 1.15, color: SOFT }), IX0 + 0.2, TT + 0.7));
    // the bars: one per resonance found
    this.bar = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), MAXBAR); this.bar.setColorAt(0, _c.set(0xffffff)); this.bar.count = 0; this.bar.frustumCulled = false; P.add(this.bar); this.barQ = [];
    PL.add(put(label('0 = exactly Sₙ', { size: 1.1, color: SOFT }), IX0, BB - 0.85), put(label('neutron energy →', { size: 1.1, anchor: 'center', color: SOFT }), (IX0 + IX1) / 2 + 1, BB - 0.85));
    this.lBars = put(dynLabel({ size: 1.1, anchor: 'right', color: INK }), IX1, BB - 2.1); this.lSpan = put(dynLabel({ size: 1.1, anchor: 'right', color: SOFT }), IX1, BB - 0.85); PL.add(this.lBars, this.lSpan);
    this.lWide = put(dynLabel({ size: 0.95, anchor: 'right', color: FAINT, italic: true }), IX1, TT + 0.7); PL.add(this.lWide);
    // an invisible sheet over the curve and bars, for hovering and clicking
    this.hit = put(new THREE.Mesh(new THREE.PlaneGeometry(IW, TT - BB + 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false })), (IX0 + IX1) / 2, (TT + BB) / 2, 1.0); P.add(this.hit);
    // the beam's energy: a dashed line from the nucleus down through the curve to the bars, a glowing dot on the curve
    this.mark = dashed([[0, 0, 1.0], [0, 1, 1.0]], C.warm, 0.3, 0.22, 0.75); this.mark.frustumCulled = false; P.add(this.mark);
    this.mglow = glowSprite(C.warm, 2, 0.5); this.mdot = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffd9b0 })); P.add(this.mglow, this.mdot);

    // ---- the nucleus riding at the beam's energy, the beam, what comes back out
    this.nuc = new THREE.Group(); P.add(this.nuc); this.npack = packNucleons(48, 9); this.nisP = protonSet(this.npack, 48, 20);
    this.nmesh = nucleonMesh(48); this.npack.P.forEach((_, i) => this.nmesh.setColorAt(i, _c.setHex(this.nisP(i) ? C.proton : C.neutron))); this.nuc.add(this.nmesh);
    this.shell = fresnelBall(1, C.warm, 2.4, 0.2); P.add(this.shell);
    this.halo = glowSprite(C.warm, 8, 0.15); this.flash = glowSprite(C.photon, 6, 0); P.add(this.halo, this.flash);
    this.beam = new Pool(P, 60, 0.26); this.ph = new Photons(P, 14, C.photon); this.nOut = new Sparks(P, 16, 0.26);
    this.lE = dynLabel({ size: 1.25, weight: 700, anchor: 'center', color: INK }); this.lTgt = dynLabel({ size: 1.0, anchor: 'center', color: SOFT }); PL.add(this.lE, this.lTgt);
    // the running caption: what is happening right now
    this.lCap = put(dynLabel({ size: 1.3, weight: 600, anchor: 'center', color: INK }), PCX, YN + (SMALL ? 5.6 : 7.6)); g.add(this.lCap);

    // ---- the three averages: marks on the panel, and a row of three plain-word cards under it
    this.dBr = line([[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], C.ink); this.lD0m = dynLabel({ size: 1.0, weight: 700, anchor: 'center', color: INK }).set('D₀');
    this.sLine = dashed([[IX0, 0, 0.95], [IX1, 0, 0.95]], C.ink, 0.5, 0.33, 0.7); this.lS0m = dynLabel({ size: 1.0, weight: 700, anchor: 'right', color: INK }).set('S₀');
    this.gA = [arrow(C.photon, 0.045), arrow(C.photon, 0.045)]; this.lGgm = dynLabel({ size: 1.0, weight: 700, anchor: 'center', color: HEX(C.photon) }).set('Γγ');
    this.avgMarks = [this.dBr, this.lD0m, this.sLine, this.lS0m, ...this.gA, this.lGgm]; P.add(...this.avgMarks);
    this.cards = [0, 1, 2].map((i) => {
      const cw = (FX1 - FX0) / 3, y = SMALL ? FY0 - 1.3 : FY0 - 1.5 - 1.6 * i;
      const v = put(dynLabel({ size: 1.2, weight: 700, color: i === 1 ? HEX(C.photon) : INK }), SMALL ? FX0 + cw * i : FX0 + 0.3, y), m = put(dynLabel({ size: 1.1, color: SOFT }), SMALL ? FX0 + cw * i : FX0 + 9.6, SMALL ? y - 1.55 : y);
      PL.add(v, m); return [v, m];
    });
    this.pickables = [this.hit, this.nmesh];
  },
  drawTower(T) {
    const t = this.tower; t.traverse((o) => { if (o === t) return; o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); t.clear(); this.Tdrawn = T;
    const Emax = T.Sn * 1.07, LY = (E) => LB + ((LT - LB) * E) / Emax, ySn = (this.ySn = LY(T.Sn));
    t.add(put(hazeColumn(LR + 0.05, LY(T.Ec), LT, 0x8b93a5, 1.3, 0.75), LX, 0));
    const nC = 70, chip = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.5, 0.06, 12), new THREE.MeshStandardMaterial({ color: 0x9aa6bf, emissive: 0x5b6780, emissiveIntensity: 0.4 }), nC);
    for (let k = 0; k < nC; k++) { const E = T.Ec + (Emax - T.Ec) * Math.pow(k / nC, 0.55), a = -k * 0.7; chip.setMatrixAt(k, _m.compose(_v.set(LX + 1.5 * Math.cos(a), LY(E), 1.5 * Math.sin(a)), _q, _s.setScalar(1))); }
    t.add(chip);
    const lv = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.75, 0.75, 0.14, 24), new THREE.MeshStandardMaterial({ color: 0x6f85b0, emissive: C.cool, emissiveIntensity: 0.15 }), T.lv.length);
    T.lv.forEach((E, i) => { const a = 1.2 - i * 1.1; lv.setMatrixAt(i, _m.compose(_v.set(LX + 1.5 * Math.cos(a), LY(E), 1.5 * Math.sin(a)), _q, _s.setScalar(1))); }); t.add(lv);
    t.add(put(new THREE.Mesh(new THREE.CylinderGeometry(LR, LR, 0.22, 48), new THREE.MeshStandardMaterial({ color: 0x9aa6bd, emissive: C.ink, emissiveIntensity: 0.06 })), LX, LB));
    // the small box: just above S_n
    const box = new THREE.BoxGeometry(2 * BW, BH, 2 * BW);
    this.boxM = put(new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: C.accent, transparent: true, opacity: 0.4, depthWrite: false })), LX, ySn + BH / 2); t.add(this.boxM);
    t.add(put(new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineBasicMaterial({ color: 0xb8c8ff })), LX, ySn + BH / 2));
    this.boxGlow = put(glowSprite(C.accent, 7, 0.25), LX, ySn + BH / 2); t.add(this.boxGlow);
    // where the beam is inside the box: a thin warm ring, flashing when a neutron is taken in
    this.boxRing = put(new THREE.Mesh(new THREE.TorusGeometry(BW + 0.02, 0.05, 6, 64), new THREE.MeshBasicMaterial({ color: C.warm, transparent: true })), LX, ySn); this.boxRing.rotation.x = Math.PI / 2; t.add(this.boxRing);
    const acc = HEX(C.accent);
    t.add(put(label(`${T.cn} levels`, { size: 1.35, weight: 700, anchor: 'center', color: INK }), LX, LT + 5.0), put(label(`Sₙ = ${T.Sn.toFixed(2)} MeV`, { size: 1.15, anchor: 'center', color: SOFT }), LX, LT + 3.6));
    t.add(put(label('the small box:', { size: 1.15, weight: 700, anchor: 'center', color: acc }), LX, LT + 2.2), put(label('Sₙ + a slow neutron', { size: 1.1, weight: 600, anchor: 'center', color: acc }), LX, LT + 1.1));
    t.add(put(label('ground state', { size: 1.1, anchor: 'center', color: SOFT }), LX, LB - 1.2));
    // magnification: panel width per eV over tower height per eV (as in the 2D chapter)
    this.mag = IW / T.span / ((LT - LB) / (Emax * 1e6));
    this.lSpan.set(fE(T, T.span, 0)); this.lWide.set(!SMALL && T.X > 1.5 ? `peaks drawn ${Math.round(T.X)}× wider than life` : '');
    this.lHead.set(`the small box, magnified ×${fmtMag(this.mag)}`);
    const gg = `${+T.Gg.toPrecision(3)} eV`;
    this.cards[0][0].set(`D₀ ≈ ${fE(T, T.D0, 0)}`); this.cards[0][1].set(SMALL ? 'average gap' : 'the average gap between peaks');
    this.cards[1][0].set(`⟨Γγ⟩ ≈ ${gg}`);
    this.cards[2][0].set(`S₀ ≈ ${fmtS0(T.S0)}`); this.cards[2][1].set(SMALL ? 'how easily it gets in' : 'how easily a slow neutron gets in');
    this.em.length = 0; this.ph.clear(); this.nOut.clear(); this.lastEmit = null;
  },
  mount(S, el) {
    const inp = el.querySelector('#st-fe'), btn = el.querySelector('#st-fplay'); S.fOut = el.querySelector('#st-fe-out'); S.fBtn = btn;
    if (inp) inp.addEventListener('input', () => { S.fSetPlay(false); S.fprev = -1; }); S.fSetPlay(S.fplay);
  },
  enter(S) { S.fT0 = S.time; if (!S.fbins.length || S.fbins.every((b) => !b.n)) { fingerLoad(S, S.ft, 0.3); S.fplay = true; } },
  // where a point on the panel is, in energy
  local(hit) { const p = this.P.worldToLocal(hit.point.clone()); return p.x; },
  nearRes(T, x) { let b = null, bd = 0.7; for (const q of T.res) if (q.found) { const d = Math.abs(IX0 + (q.E / T.span) * IW - x); if (d < bd) { bd = d; b = q; } } return b; },
  tip(hit, S) {
    if (!hit) return ''; const T = FT[S.ft];
    if (hit.object === this.nmesh) return `<b>${T.tgt}</b>, the target. On a peak it is drawn bigger: the bigger target the neutron effectively sees, not a real change of size.`;
    if (hit.object === this.hit) {
      const x = this.local(hit), q = this.nearRes(T, x);
      if (q) return `<b>A resonance at ${fE(T, q.E)}</b><br>takes in ${Math.round(100 * q.P)}% of the beam; gives the energy back as a photon ${Math.round((100 * q.Gg) / q.G)}% of the time, otherwise as a neutron<br><i>click to tune the beam here</i>`;
      const E = clamp((x - IX0) / IW, 0, 1) * T.span, b = S.fbins[Math.min(FNB - 1, Math.floor(clamp((x - IX0) / IW, 0, 0.9999) * FNB))];
      return `<b>${fE(T, E)}</b> above Sₙ: ${b && b.n ? `${Math.round((100 * b.h) / b.n)}% of the beam taken in` : 'not measured yet'}<br><i>click to tune the beam here</i>`;
    }
    return '';
  },
  pick(hit, S) {
    if (!hit || hit.object !== this.hit) return; const T = FT[S.ft], x = this.local(hit), q = this.nearRes(T, x);
    S.fSetPlay(false); S.fprev = -1; S.set('fe', clamp(q ? q.E / T.span : (x - IX0) / IW, 0, 1));
  },
  frame(S, dt) {
    const T = FT[S.ft], r = S.fr; if (!S.fbins.length) fingerLoad(S, S.ft, 0.3); if (T !== this.Tdrawn) this.drawTower(T);
    const now = performance.now() / 1000;
    // ---- sweep and measurement: many virtual neutrons per bin, a few drawn ----
    if (S.fplay) { let f = S.fe + dt / FSWEEP; if (f > 1.06) { f = 0; S.fpass++; S.fprev = -1; } S.set('fe', f); }
    const fe = clamp(S.fe, 0, 1), Eb = fe * T.span, cur = Math.min(FNB - 1, Math.floor(fe * FNB));
    {
      const a = S.fprev < 0 ? cur : S.fprev, lo = Math.min(a, cur), hi = Math.max(a, cur), many = hi - lo > 0;
      for (let i = lo; i <= hi; i++) {
        const b = S.fbins[i]; if (b.pass !== S.fpass) { b.pass = S.fpass; b.n = 0; b.h = 0; }
        const E = ((i + (i === cur && !many ? fe * FNB - i : r())) / FNB) * T.span, Pc = fCatch(T, E), m = many ? 10 : 24;
        for (let k = 0; k < m; k++) if (r() < Pc) b.h++; b.n += m;
        for (const q of T.res) if (q.bin === i) q.found = true;
      }
      S.fprev = cur;
    }
    let cov = 0; for (const b of S.fbins) if (b.n) cov++; cov /= FNB;
    T.res.forEach((q) => { if (q.found) q.fa = Math.min(1, q.fa + (REDUCED ? 1 : dt * 2.2)); });
    if (S.fOut) { const s = fE(T, Eb); if (S.fOut.textContent !== s) S.fOut.textContent = s; }

    // ---- the panel grows out of the box and turns on its side (energy up -> energy left to right) ----
    const e = REDUCED ? 1 : smooth(0, 1, (S.time - S.fT0 - 0.15) / 1.7), ySn = this.ySn, P = this.P, box = _v.set(LX + BW, ySn + BH / 2, 0);
    const sc = lerp(0.04, 1, e * e * (3 - 2 * e)), cx = lerp(box.x + 0.6, PCX, e), cy = lerp(box.y, PCY, e), rot = (1 - e) * Math.PI / 2;
    P.scale.setScalar(sc); P.rotation.z = rot; const cr = Math.cos(rot), sr = Math.sin(rot);
    P.position.set(cx - sc * (cr * PCX - sr * PCY), cy - sc * (sr * PCX + cr * PCY), 0); P.updateMatrix();
    this.PL.visible = e > 0.9; P.visible = e > 0.005;
    // the wedge: from the box's right face to the panel's left edge
    const W = this.W, z0 = BW, z1 = 1.6, x0 = LX + BW;
    W[0].set(x0, ySn, -z0); W[1].set(x0, ySn, z0); W[2].set(x0, ySn + BH, -z0); W[3].set(x0, ySn + BH, z0);
    W[4].set(FX0, FY0, -z1).applyMatrix4(P.matrix); W[5].set(FX0, FY0, z1).applyMatrix4(P.matrix); W[6].set(FX0, FY1, -z1).applyMatrix4(P.matrix); W[7].set(FX0, FY1, z1).applyMatrix4(P.matrix);
    const wp = this.wedge.geometry.attributes.position; W.forEach((p, i) => wp.setXYZ(i, p.x, p.y, p.z)); wp.needsUpdate = true; this.wedge.geometry.computeBoundingSphere();
    const lp = this.wedgeL.geometry.attributes.position; [[0, 4], [1, 5], [2, 6], [3, 7]].forEach(([a, b], i) => { lp.setXYZ(2 * i, W[a].x, W[a].y, W[a].z); lp.setXYZ(2 * i + 1, W[b].x, W[b].y, W[b].z); }); lp.needsUpdate = true; this.wedgeL.geometry.computeBoundingSphere();
    const wa = smooth(0.35, 1, e); this.wedge.material.opacity = 0.06 * wa; this.wedgeL.material.opacity = 0.5 * wa;
    // light flowing from the box into the panel
    this.motes.begin();
    if (wa > 0.01) for (const [a, b, ph] of this.moteP) {
      const u = (((REDUCED ? 0 : S.time) * 0.32 + ph) % 1 + 1) % 1, A = _v.set(x0, ySn + b * BH, (a - 0.5) * 2 * z0), y1 = lerp(W[4].y, W[6].y, b), zz = (a - 0.5) * 2 * z1;
      this.motes.add(lerp(A.x, W[4].x, u), lerp(A.y, y1, u), lerp(A.z, zz, u), C.accent, 0.6 + 1.6 * u, 1.3 * Math.sin(Math.PI * u) * wa);
    }
    this.motes.end();
    // the magnification, counting up as the panel grows
    // (it flies from the box into the panel's heading, which then keeps it)
    const hx = FX0 + 0.5 + 9, hy = FY1 - 0.8, hp = _v.set(hx, hy, 0).applyMatrix4(P.matrix), ue = smooth(0.1, 1, e);
    this.lMag.set(`×${fmtMag(Math.max(1, Math.pow(this.mag, Math.min(1, e * 1.1))))}`).position.set(lerp(LX + BW + 2.5, hp.x, ue), lerp(ySn + 1.6, hp.y, ue), 0.5);
    this.lMag.material.opacity = smooth(0.02, 0.2, e) * (1 - smooth(0.88, 0.99, e)); this.lMag.visible = e < 0.99;

    // ---- the curve ----
    const tp = this.tg.attributes.position, tc = this.tg.attributes.color, top = this.top.geometry.attributes.position;
    const tcl = this.top.geometry.attributes.color;
    for (let i = 0; i < FNB; i++) {
      // a bin not measured yet is flattened to nothing (not drawn as 'none taken in')
      const b = S.fbins[i], v = b.n ? b.h / b.n : 0, y = b.n ? ty(v) : TB, D = b.n ? 0.85 : 0, X = tx(i);
      if (b.n) tcl.setXYZ(i, 0.78, 0.83, 1.0); else tcl.setXYZ(i, 0.05, 0.08, 0.19);
      tp.setXYZ(4 * i, X, y, D); tp.setXYZ(4 * i + 1, X, TB, D); tp.setXYZ(4 * i + 2, X, y, -D); tp.setXYZ(4 * i + 3, X, TB, -D); top.setXYZ(i, X, y + 0.02, D + 0.02);
      const k = b.n ? clamp(v * 1.2, 0, 1) : 0; _c.setRGB(lerp(0.12, 1.0, k), lerp(0.24, 0.7, k), lerp(0.62, 0.22, k));
      tc.setXYZ(4 * i, _c.r, _c.g, _c.b); tc.setXYZ(4 * i + 2, _c.r * 0.8, _c.g * 0.8, _c.b * 0.8); tc.setXYZ(4 * i + 1, 0.04, 0.08, 0.2); tc.setXYZ(4 * i + 3, 0.04, 0.08, 0.2);
    }
    tp.needsUpdate = tc.needsUpdate = top.needsUpdate = tcl.needsUpdate = true; this.tg.computeVertexNormals();

    // ---- the bars: one per resonance found, flashing warm when it is first found ----
    let nb = 0; this.barQ.length = 0;
    for (const q of T.res) if (q.fa > 0 && nb < MAXBAR) {
      const w = Math.max(0.1, Math.min(0.32, (q.Gd / T.span) * IW)), f = q.fa, pop = 1 + 0.5 * (1 - f) * (1 - f), h = (BT - BB) * pop;
      this.bar.setMatrixAt(nb, _m.compose(_v.set(IX0 + (q.E / T.span) * IW, BB + h / 2, 0), _q, _s.set(w * pop, h, 1.2)));
      const br = 0.45 + 0.55 * q.P; _c.setHex(C.ink).multiplyScalar(0.85 * br).lerp(HOT, (1 - f) * (1 - f));
      this.bar.setColorAt(nb, _c); this.barQ.push(q); nb++;
    }
    this.bar.count = nb; this.bar.instanceMatrix.needsUpdate = true; if (this.bar.instanceColor) this.bar.instanceColor.needsUpdate = true;
    const nFound = T.res.filter((q) => q.found && q.E < T.span).length;
    this.lBars.set(nFound === 1 ? 'bars: 1 resonance found' : `bars: ${nFound} resonances found`);

    // ---- the swelling: the nucleus looks bigger on a peak (checked along the path since the last frame, so no peak is skipped) ----
    {
      const e0 = S.fEprev != null && Math.abs(Eb - S.fEprev) < 0.05 * T.span ? S.fEprev : Eb, n = Math.min(24, 2 + Math.ceil(Math.abs(Eb - e0) / (T.X * T.Gg * 0.25 + 1e-9)));
      let s = 0; for (let k = 0; k <= n; k++) { const E = lerp(e0, Eb, k / n); let v = 0; for (const q of T.res) { const d = (E - q.E) / (q.Gd / 2); if (d > -40 && d < 40) v += q.h / (1 + d * d); } s = Math.max(s, v); }
      const goal = 1 + 0.6 * clamp(Math.pow(s / T.hRef, 0.5), 0, 1), c0 = S.fswell || 1;
      S.fswell = REDUCED ? goal : clamp(c0 + (goal - c0) * clamp(dt / (goal > c0 ? 0.25 : 0.9), 0, 1), 1, 1.6); S.fEprev = Eb;
    }
    const Pnow = fCatch(T, Eb), xn = IX0 + fe * IW, Rv = RN * S.fswell, sw = (S.fswell - 1) / 0.6;
    // the marker and the dot on the curve
    setLine(this.mark, [[xn, YN - Rv - 0.4, 1.0], [xn, BB - 0.15, 1.0]]);
    this.mdot.position.set(xn, ty(Pnow), 1.1); this.mglow.position.set(xn, ty(Pnow), 1.15); this.mglow.scale.setScalar(1.4 + 2.4 * Pnow); this.mglow.material.opacity = 0.25 + 0.45 * Pnow;
    // the nucleus
    const k = Rv / this.npack.R, jig = 0.06 + 0.3 * S.fhalo, tt = S.time;
    this.npack.P.forEach((p, i) => this.nmesh.setMatrixAt(i, _m.compose(_v.set(p.x + jig * Math.sin(tt * 5 + i), p.y + jig * Math.sin(tt * 4.3 + i * 2), p.z + jig * Math.sin(tt * 3.7 + i)), _q, _s.setScalar(1)))); this.nmesh.instanceMatrix.needsUpdate = true;
    this.nuc.position.set(xn, YN, 0); this.nuc.scale.setScalar(k); this.nuc.rotation.y += dt * 0.3;
    this.shell.position.set(xn, YN, 0); this.shell.scale.setScalar(Rv * 1.18); this.shell.material.uniforms.k.value = 0.12 + 0.75 * sw + 0.3 * S.fhalo;
    this.halo.position.set(xn, YN, -0.5); this.halo.scale.setScalar(Rv * 4); this.halo.material.opacity = 0.08 + 0.18 * sw + 0.3 * S.fhalo;
    S.fhalo = Math.max(0, S.fhalo - dt * 1.6);
    this.lE.set(`neutrons at ${fE(T, Eb)}`).position.set(clamp(xn, IX0 + 4, IX1 - 4), YN + (SMALL ? 4.0 : 5.6), 0); this.lTgt.set(SMALL ? '' : `on ${T.tgt}`).position.set(clamp(xn, IX0 + 4, IX1 - 4), YN + 4.4, 0);
    // the beam: most neutrons fly straight through; those taken in vanish into the nucleus, which then sends out a photon or a neutron
    if (S.time > S.fnext) { S.fnext = S.time + 0.15; const q = fNear(T, Eb); S.fbeam.push({ t0: S.time, y: r() - 0.5, z: r() - 0.5, hit: r() < Pnow, gam: q ? r() < q.Gg / q.G : true, ang: r() * TAU, counted: false }); if (S.fbeam.length > 40) S.fbeam.shift(); }
    const spread = RN * 1.15, v = BL / FLY; this.beam.begin();
    for (const n of S.fbeam) {
      const age = S.time - n.t0, u = age / FLY;
      if (u >= 1 && !n.counted) {
        n.counted = true; S.flast.push(n.hit); if (S.flast.length > 20) S.flast.shift();
        if (n.hit) { S.fhalo = Math.min(1, S.fhalo + 0.55); this.em.push({ t: S.time + 0.22, gam: n.gam, ang: n.ang }); if (this.em.length > 12) this.em.shift(); }
      }
      const fin = smooth(0, 0.25, u);
      if (!n.hit) { if (u < 2) this.beam.add(xn - BL + v * age, YN + n.y * spread, n.z * spread, C.neutron, 1, 1.5 * fin * (1 - smooth(1.5, 2, u))); continue; }
      if (u < 1) { const c = 1 - smooth(0.55, 1, u); this.beam.add(xn - BL * (1 - u), YN + n.y * spread * c, n.z * spread * c, C.neutron, 1, 1.5 * fin); }
    }
    this.beam.end();
    let flash = 0, flashGam = true;
    for (let i = this.em.length - 1; i >= 0; i--) {
      const q = this.em[i]; if (S.time < q.t) continue; this.em.splice(i, 1);
      const th = q.ang, ph = Math.acos(clamp(1.6 * r() - 0.8, -1, 1)), d = new THREE.Vector3(Math.cos(th) * Math.sin(ph), Math.cos(ph) * 0.8 + 0.25, Math.sin(th) * Math.sin(ph)).normalize(), p = new THREE.Vector3(xn, YN, 0).addScaledVector(d, Rv * 0.9);
      if (q.gam) this.ph.spawn(p, d, { speed: 10, life: 1.0, len: 2.4, amp: 0.3 }); else this.nOut.spawn(p, d.multiplyScalar(8), C.neutron, 1.0, 1, 1.4);
      this.lastEmit = { t: S.time, gam: q.gam };
    }
    if (this.lastEmit && S.time - this.lastEmit.t < 0.35) { flash = 1 - (S.time - this.lastEmit.t) / 0.35; flashGam = this.lastEmit.gam; }
    if (this.lastEmit && S.time < this.lastEmit.t) this.lastEmit = null;   // a target switch or a replay rewound the clock
    this.ph.update(dt); this.nOut.update(dt);
    this.flash.position.set(xn, YN, 0.6); this.flash.material.color.setHex(flashGam ? C.photon : C.neutron); this.flash.material.opacity = 0.5 * flash; this.flash.scale.setScalar(Rv * 3);
    // the box on the tower: where the beam is inside it, flashing as neutrons are taken in
    if (this.boxRing) { this.boxRing.position.y = ySn + 0.04 + fe * (BH - 0.08); this.boxRing.material.color.setHex(C.warm).multiplyScalar(0.7 + 1.2 * S.fhalo); this.boxGlow.material.opacity = 0.26 + 0.3 * S.fhalo + 0.08 * Math.sin(S.time * 2.5); }

    // ---- the three averages, once enough of the fingerprint exists ----
    const found = T.res.filter((q) => q.found && q.E < T.span), X = (E) => IX0 + (E / T.span) * IW;
    S.fanA = (S.fanA || 0) + ((cov > 0.45 && found.length >= 4 ? 1 : 0) - (S.fanA || 0)) * (REDUCED ? 1 : Math.min(1, dt * 3));
    if (S.fanA > 0.5 && this.avgWas <= 0.5) this.avgT = now; this.avgWas = S.fanA;
    const A = S.fanA; this.avgMarks.forEach((o) => { o.visible = A > 0.02; }); this.cards.forEach(([a, b]) => { a.visible = b.visible = A > 0.02; a.material.opacity = A; b.material.opacity = A; });
    if (A > 0.02) {
      let pr = null, pd = Infinity; for (let i = 1; i < found.length; i++) { const gp = found[i].E - found[i - 1].E, d = Math.abs(gp - T.D0) + 0.15 * T.D0 * Math.abs(found[i].E / T.span - 0.35); if (d < pd) { pd = d; pr = [found[i - 1], found[i]]; } }
      const yD = BB - 2.5;   // below the axis labels' row, so the bracket never underlines them
      if (pr) { const xa = X(pr[0].E), xb = X(pr[1].E); setLine(this.dBr, [[xa, yD + 0.45, 0], [xa, yD, 0], [xb, yD, 0], [xb, yD + 0.45, 0]]); this.dBr.material.transparent = true; this.dBr.material.opacity = A; this.lD0m.position.set((xa + xb) / 2, yD - 0.75, 0); this.lD0m.material.opacity = A; }
      else this.dBr.visible = this.lD0m.visible = false;
      const avgP = found.reduce((s2, q) => s2 + q.P, 0) / Math.max(1, found.length), yS = ty(avgP);
      setLine(this.sLine, [[IX0, yS, 0.95], [IX1, yS, 0.95]]); this.sLine.material.opacity = 0.7 * A; this.lS0m.position.set(IX1 + 1.6, yS, 0.95); this.lS0m.material.opacity = A;
      let best = null, bs = -Infinity;
      for (const q of found) { let iso = Infinity; for (const o of T.res) if (o !== q) iso = Math.min(iso, Math.abs(o.E - q.E)); iso /= q.Gd; const s2 = (q.P > 0.25 && q.P < 0.85 ? 1 : 0) + Math.min(iso, 8) / 8 + q.Gg / q.G - 1.2 * Math.abs(q.E / T.span - 0.3); if (s2 > bs) { bs = s2; best = q; } }
      const wide = best && best.Gg / best.G > 0.5;
      if (best && wide) {
        const xc = X(best.E), hw = Math.max(0.15, ((best.Gd / 2) / T.span) * IW), yh = ty(best.P / 2);
        this.gA.forEach((a, i) => { a.set(new THREE.Vector3(xc, yh, 1.0), new THREE.Vector3(xc + (i ? 1 : -1) * (hw + 0.05), yh, 1.0), 0.045); a.mat.opacity = A; });
        if (ty(best.P) + 0.7 < TT - 0.2) this.lGgm.position.set(xc, ty(best.P) + 0.7, 1.0); else this.lGgm.position.set(xc + hw + 1.0, yh + 0.6, 1.0); this.lGgm.material.opacity = A;
      } else { this.gA.forEach((a) => (a.visible = false)); this.lGgm.visible = false; }
      this.cards[1][1].set(SMALL ? 'photon width' : wide ? 'photon width: nearly the same for every peak' : 'photon width: a hairline at this scale');
    }

    // ---- the running caption ----
    const onPeak = Pnow > 0.18 || S.fswell > 1.2, em = this.lastEmit && S.time - this.lastEmit.t < 1.1 && S.time >= this.lastEmit.t;
    let key, txt, col = INK;
    if (e < 0.98) { key = 'zoom'; txt = 'zooming into the small box just above Sₙ'; col = HEX(C.accent); }
    else if (now - this.avgT < 4.5) { key = 'avg'; txt = 'enough peaks found: three averages sum them up (below)'; }
    else if (em && onPeak) { key = this.lastEmit.gam ? 'g' : 'n'; txt = this.lastEmit.gam ? 'a resonance: taken in, then given back as a photon' : 'a resonance: taken in, then given back as a neutron'; col = HEX(this.lastEmit.gam ? C.photon : 0x8fbaff); }
    else if (onPeak) { key = 'peak'; txt = 'on a resonance: much of the beam is taken in'; col = HEX(0xffb36b); }
    else { key = 'pass'; txt = 'between peaks: the beam passes straight through'; }
    if (key !== this.cap.k && (now - this.cap.t > 0.7 || key === 'zoom' || this.cap.k === 'zoom' || REDUCED)) { this.cap = { k: key, t: now }; this.lCap.set(txt, col); }
    else if (key === this.cap.k) this.lCap.set(txt, col);
  },
};

export default finger;
