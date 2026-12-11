import { THREE, C, HEX, clamp, lerp, smooth, TAU, rng, gauss, SMALL, label, dynLabel, glowSprite, hazeColumn, fresnelBall, ball, hoop, dashedRing, line, dashed, setLine, arrow, Sparks, Pool, Photons, packNucleons, protonSet, nucleonMesh, ui } from '../engine.js';
import { BR, ECONT, FAINT, FNB, FSWEEP, FT, INK, LV, SN_SHOW, SOFT, Sa, Sn, Sp, Z0, _c, _m, _q, _s, _v, bind, buildFT, fCatch, fE, fNear, fingerLoad, fmtMag, fmtTime, put, ringStack, sup, weisskopf } from './common.js';

// ================================================================ step 6: fingerprints just above the threshold
const LX = -20.5, LR = 2.4, LB = -9, LT = 12, IX0 = -11, IX1 = 25, IW = IX1 - IX0, TT = 5, TB = -3, TH = (TT - TB) * 0.92, BT = TB - 0.3, BB = TB - 1.8, YB = 13.5, NX = IX0 + IW * 0.6, RN = 2.1;
const finger = {
  cam: [[-9, 12, 58], [0, 3, 0]],
  build(g, S) {
    this.g = g; this.tower = new THREE.Group(); g.add(this.tower); this.Tdrawn = null;
    // magnifier wedge from the box at S_n to the measured strip, and the strip's backdrop
    this.wedge = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: C.accent, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false }));
    this.wedge.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(8 * 3), 3)); this.wedge.geometry.setIndex([0, 1, 5, 0, 5, 4, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 3, 7, 1, 7, 5]); g.add(this.wedge);
    this.wedgeL = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: C.accent, transparent: true, opacity: 0.55 })); this.wedgeL.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(8 * 3), 3)); g.add(this.wedgeL);
    this.back = put(new THREE.Mesh(new THREE.PlaneGeometry(IW + 2, TT - BB + 1.6), new THREE.MeshBasicMaterial({ color: C.accent, transparent: true, opacity: 0.045, depthWrite: false })), (IX0 + IX1) / 2, (TT + BB) / 2, -1.4); g.add(this.back);
    this.lMag = dynLabel({ size: 1.2, weight: 700, anchor: 'center', color: HEX(C.accent) }); this.lMag2 = label('magnified', { size: 0.95, anchor: 'center', color: HEX(C.accent) }); g.add(this.lMag, this.lMag2);
    // the measured trace: share of the beam taken in, bin by bin
    // a solid ridge (front, back and top faces), so the curve has depth when the view turns
    const tg = new THREE.BufferGeometry(), tp = new Float32Array(FNB * 4 * 3), tc = new Float32Array(FNB * 4 * 3), idx = [];
    for (let i = 0; i < FNB - 1; i++) { const a = 4 * i, b = a + 4; idx.push(a, a + 1, b, a + 1, b + 1, b, a + 2, b + 2, a + 3, a + 3, b + 2, b + 3, a, b, a + 2, b, b + 2, a + 2); }
    tg.setAttribute('position', new THREE.BufferAttribute(tp, 3)); tg.setAttribute('color', new THREE.BufferAttribute(tc, 3)); tg.setIndex(idx); this.tg = tg;
    g.add(new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, emissive: 0x0b1430, side: THREE.DoubleSide })));
    this.top = new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({ length: FNB }, () => new THREE.Vector3())), new THREE.LineBasicMaterial({ color: 0xaec0ff })); g.add(this.top);
    g.add(line([[IX0, TB, 0], [IX1, TB, 0]], C.soft, 0.8));
    this.lShare = put(dynLabel({ size: 0.95, color: SOFT }).set('share of the beam taken in'), IX0 + 0.2, TT + 0.5); g.add(this.lShare);
    // the barcode: one bar per resonance found
    this.bar = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), 80); this.bar.setColorAt(0, _c); this.bar.count = 0; this.bar.frustumCulled = false; g.add(this.bar);
    g.add(put(label('0 = exactly Sₙ', { size: 0.9, color: SOFT }), IX0, BB - 0.9), put(label('neutron\'s kinetic energy →', { size: 0.9, anchor: 'center', color: SOFT }), (IX0 + IX1) / 2, BB - 0.9));
    this.lSpan = put(dynLabel({ size: 0.9, anchor: 'right', color: SOFT }), IX1, BB - 0.9); g.add(this.lSpan);
    // the beam marker
    this.mark = dashed([[0, TT + 0.4, 0], [0, BB - 0.1, 0]], C.ink, 0.25, 0.2, 0.5); g.add(this.mark);
    this.cone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.5, 16), new THREE.MeshBasicMaterial({ color: C.ink })); g.add(this.cone);
    this.mglow = glowSprite(C.warm, 2, 0.6); this.mdot = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 9), new THREE.MeshBasicMaterial({ color: C.ink })); g.add(this.mglow, this.mdot);
    // the beam and the nucleus
    this.nuc = put(new THREE.Group(), NX, YB, 0); g.add(this.nuc); this.npack = packNucleons(48, 9); this.nisP = protonSet(this.npack, 48, 14);
    this.nmesh = nucleonMesh(48); this.npack.P.forEach((_, i) => this.nmesh.setColorAt(i, _c.setHex(this.nisP(i) ? C.proton : C.neutron))); this.nuc.add(this.nmesh);
    this.halo = glowSprite(C.warm, 8, 0.2); this.flash = glowSprite(C.photon, 6, 0); g.add(put(this.halo, NX, YB), put(this.flash, NX, YB));
    this.beam = new Pool(g, 90, 0.28);
    this.lBeam = put(dynLabel({ size: 1.2, weight: 600, color: INK }), IX0, YB + 4.4); this.lTook = put(dynLabel({ size: 1.0, anchor: 'center', color: SOFT }), NX, YB - 3.9);
    this.lSwell = put(label('swells on a peak: the size the neutron effectively “sees” (waves overlap), not a real size change', { size: 0.8, anchor: 'center', color: SOFT, italic: true }), (IX0 + IX1) / 2, YB - 5.1);
    this.lWide = put(dynLabel({ size: 0.85, anchor: 'center', color: FAINT, serif: true, italic: true }), (IX0 + IX1) / 2, BB - 4.6); g.add(this.lBeam, this.lTook, this.lSwell, this.lWide);
    // the three averages
    this.dBr = line([[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], C.ink); this.lD0 = dynLabel({ size: 1.0, weight: 600, anchor: 'center', color: INK });
    this.sLine = dashed([[IX0, 0, 0.05], [IX1, 0, 0.05]], C.ink, 0.5, 0.33, 0.75); this.lS0 = put(dynLabel({ size: 0.95, weight: 600, anchor: 'right', color: INK }), IX1, 7.7); this.sLead = line([[0, 0, 0], [0, 0, 0]], C.ink, 0.5);
    this.lGg = dynLabel({ size: 0.95, weight: 600, color: INK }); this.gLead = line([[0, 0, 0], [0, 0, 0]], C.ink, 0.5); this.gA = [arrow(C.ink, 0.045), arrow(C.ink, 0.045)];
    this.avg = [this.dBr, this.lD0, this.sLine, this.lS0, this.sLead, this.lGg, this.gLead, ...this.gA]; g.add(...this.avg);
  },
  drawTower(T) {
    const t = this.tower; t.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); t.clear(); this.Tdrawn = T;
    const Emax = T.Sn * 1.16, LY = (E) => LB + ((LT - LB) * E) / Emax, ySn = (this.ySn = LY(T.Sn));
    t.add(put(hazeColumn(LR + 0.05, LY(T.Ec), LY(Emax), 0x8b93a5, 1.3, 0.7), LX, 0));
    const nC = 70, chip = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.5, 0.06, 12), new THREE.MeshStandardMaterial({ color: 0x9aa6bf, emissive: 0x5b6780, emissiveIntensity: 0.4 }), nC);
    for (let k = 0; k < nC; k++) { const E = T.Ec + (Emax - T.Ec) * Math.pow(k / nC, 0.55), a = -k * 0.7; chip.setMatrixAt(k, _m.compose(_v.set(LX + 1.6 * Math.cos(a), LY(E), 1.6 * Math.sin(a)), _q, _s.setScalar(1))); }
    t.add(chip);
    t.add(put(new THREE.Mesh(new THREE.CylinderGeometry(LR, LR, 0.22, 48), new THREE.MeshStandardMaterial({ color: 0x9aa6bd, emissive: C.ink, emissiveIntensity: 0.06 })), LX, LB));
    const pg = new THREE.CylinderGeometry(0.75, 0.75, 0.14, 24);
    T.lv.forEach((E, i) => { const a = 1.2 - i * 1.1; t.add(put(new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ color: 0x6f85b0, emissive: C.cool, emissiveIntensity: 0.12 })), LX + 1.6 * Math.cos(a), LY(E), 1.6 * Math.sin(a))); });
    t.add(put(dashedRing(LR + 0.5, ySn, C.ink, 0.45, 0.3), LX, 0));
    t.add(put(label(`${T.cn} levels`, { size: 1.2, weight: 600, anchor: 'center', color: INK }), LX, LT + 2.6), put(label('ground state', { size: 0.95, anchor: 'center', color: SOFT }), LX, LB - 1.3));
    t.add(put(label('continuum', { size: 0.9, anchor: 'center', color: SOFT }), LX, LY((T.Ec + T.Sn) / 2), LR + 0.6));
    t.add(put(label(`Sₙ ≈ ${T.Sn.toFixed(1)} MeV`, { size: 0.95, weight: 600, anchor: 'right', color: INK }), LX - LR - 0.7, ySn + 0.25));
    t.add(put(label('a slow neutron lands here:', { size: 0.95, weight: 600, color: HEX(C.accent) }), LX + LR + 0.8, ySn + 2.4), put(label('Sₙ + its kinetic energy', { size: 0.95, weight: 600, color: HEX(C.accent) }), LX + LR + 0.8, ySn + 1.3));
    const box = new THREE.BoxGeometry(2 * LR + 0.8, 0.5, 2 * LR + 0.8);
    t.add(put(new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: C.accent, transparent: true, opacity: 0.25, depthWrite: false })), LX, ySn + 0.25));
    t.add(put(new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineBasicMaterial({ color: C.accent })), LX, ySn + 0.25));
    this.lSpan.set(fE(T, T.span, 0));
    this.lWide.set(T.X > 1.5 ? `peaks drawn about ${Math.round(T.X)}× wider than life so they show` : '');
    // magnification: strip width per eV over ladder height per eV (in this drawing's units, like the 2D one)
    this.lMag.set(`×${fmtMag(IW / T.span / ((LT - LB) / (Emax * 1e6)))}`);
  },
  mount(S, el) {
    const inp = el.querySelector('#st-fe'), btn = el.querySelector('#st-fplay'); S.fOut = el.querySelector('#st-fe-out'); S.fBtn = btn;
    if (inp) inp.addEventListener('input', () => S.fSetPlay(false)); S.fSetPlay(S.fplay);
  },
  enter(S) { S.fT0 = S.time; if (!S.fbins.length || S.fbins.every((b) => !b.n)) { fingerLoad(S, S.ft, 0.3); S.fplay = true; } },
  frame(S, dt) {
    const T = FT[S.ft], r = S.fr; if (!S.fbins.length) fingerLoad(S, S.ft, 0.3); if (T !== this.Tdrawn) this.drawTower(T);
    // ---- sweep and measurement: many virtual neutrons per bin, a few drawn ----
    if (S.fplay) { let f = S.fe + dt / FSWEEP; if (f > 1.06) { f = 0; S.fpass++; S.fprev = -1; } S.set('fe', f); }
    const fe = clamp(S.fe, 0, 1), Eb = fe * T.span, cur = Math.min(FNB - 1, Math.floor(fe * FNB));
    if (fe <= 1) {
      const a = S.fprev < 0 ? cur : S.fprev, lo = Math.min(a, cur), hi = Math.max(a, cur), many = hi - lo > 0;
      for (let i = lo; i <= hi; i++) {
        const b = S.fbins[i]; if (b.pass !== S.fpass) { b.pass = S.fpass; b.n = 0; b.h = 0; }
        const E = ((i + (i === cur && !many ? fe * FNB - i : r())) / FNB) * T.span, P = fCatch(T, E), m = many ? 10 : 24;
        for (let k = 0; k < m; k++) if (r() < P) b.h++; b.n += m;
        for (const q of T.res) if (q.bin === i) q.found = true;
      }
      S.fprev = cur;
    }
    let cov = 0; for (const b of S.fbins) if (b.n) cov++; cov /= FNB;
    T.res.forEach((q) => { if (q.found) q.fa = Math.min(1, q.fa + dt * 2.5); });
    if (S.fOut) { const s = fE(T, Eb); if (S.fOut.textContent !== s) S.fOut.textContent = s; }
    // ---- magnifier opens on arrival ----
    const open = smooth(0, 1, (S.time - S.fT0) / 1.1), ySn = this.ySn, x0 = LX + LR + 0.4, x1 = lerp(x0, IX0 - 1, open), yT = lerp(ySn + 0.5, TT + 0.8, open), yBt = lerp(ySn, BB - 0.6, open), z0 = LR + 0.4, z1 = lerp(z0, 2.5, open);
    const W = [[x0, ySn, -z0], [x0, ySn, z0], [x0, ySn + 0.5, -z0], [x0, ySn + 0.5, z0], [x1, yBt, -z1], [x1, yBt, z1], [x1, yT, -z1], [x1, yT, z1]], wp = this.wedge.geometry.attributes.position;
    W.forEach((p, i) => wp.setXYZ(i, ...p)); wp.needsUpdate = true; this.wedge.geometry.computeBoundingSphere();
    const lp = this.wedgeL.geometry.attributes.position; [[0, 4], [1, 5], [2, 6], [3, 7]].forEach(([a, b], i) => { lp.setXYZ(2 * i, ...W[a]); lp.setXYZ(2 * i + 1, ...W[b]); }); lp.needsUpdate = true; this.wedgeL.geometry.computeBoundingSphere();
    const mx = lerp(x0, IX0 - 1, 0.5), my = lerp(ySn + 0.25, (TT + BB) / 2, 0.5) + 2.2; this.lMag.position.set(mx, my, 0); this.lMag2.position.set(mx, my - 1.0, 0);
    this.lMag.material.opacity = this.lMag2.material.opacity = smooth(0.5, 1, open); this.back.material.opacity = 0.045 * open;
    // ---- the trace ----
    const tp = this.tg.attributes.position, tc = this.tg.attributes.color, top = this.top.geometry.attributes.position, tx = (i) => IX0 + ((i + 0.5) / FNB) * IW, ty = (v) => TB + v * TH;
    for (let i = 0; i < FNB; i++) {
      const b = S.fbins[i], v = b.n ? b.h / b.n : 0, y = b.n ? ty(v) : TB;
      const D = 0.9; tp.setXYZ(4 * i, tx(i), y, D); tp.setXYZ(4 * i + 1, tx(i), TB, D); tp.setXYZ(4 * i + 2, tx(i), y, -D); tp.setXYZ(4 * i + 3, tx(i), TB, -D); top.setXYZ(i, tx(i), y + 0.02, D + 0.02);
      _c.setHex(0x1c3c8c).lerp(new THREE.Color(0xffc24a), b.n ? clamp(v * 1.15, 0, 1) : 0); const lo = 0.35;
      tc.setXYZ(4 * i, _c.r, _c.g, _c.b); tc.setXYZ(4 * i + 2, _c.r, _c.g, _c.b); tc.setXYZ(4 * i + 1, 0.11 * lo, 0.23 * lo, 0.55 * lo); tc.setXYZ(4 * i + 3, 0.11 * lo, 0.23 * lo, 0.55 * lo);
    }
    tp.needsUpdate = tc.needsUpdate = top.needsUpdate = true; this.tg.computeVertexNormals(); this.tg.computeBoundingSphere(); this.top.geometry.computeBoundingSphere();
    this.lShare.material.opacity = 1 - (S.fanA || 0);
    let nb = 0; for (const q of T.res) if (q.fa > 0 && nb < 80) {
      const w = Math.max(0.08, Math.min(0.3, (q.Gd / T.span) * IW)), br = (0.3 + 0.7 * q.P) * q.fa * open;
      this.bar.setMatrixAt(nb, _m.compose(_v.set(IX0 + (q.E / T.span) * IW, (BT + BB) / 2, 0), _q, _s.set(w, BT - BB, 1.4))); this.bar.setColorAt(nb, _c.setHex(C.ink).multiplyScalar(br)); nb++;
    }
    this.bar.count = nb; this.bar.instanceMatrix.needsUpdate = true; if (this.bar.instanceColor) this.bar.instanceColor.needsUpdate = true;
    const xm = IX0 + fe * IW, P = fCatch(T, Eb); setLine(this.mark, [[xm, TT + 0.4, 1.0], [xm, BB - 0.1, 1.0]]); this.cone.position.set(xm, TB - 0.3, 1.0);
    this.mglow.position.set(xm, ty(P), 1.1); this.mglow.scale.setScalar(1.6 + 2.2 * P); this.mglow.material.opacity = 0.3 + 0.5 * P; this.mdot.position.set(xm, ty(P), 1.1);
    // ---- the beam and the nucleus ----
    this.lBeam.set(`beam of neutrons at ${fE(T, Eb)}`);
    if (S.time > S.fnext) { S.fnext = S.time + 0.15; const q = fNear(T, Eb); S.fbeam.push({ t0: S.time, y: r() - 0.5, z: r() - 0.5, hit: r() < P, gam: q ? r() < q.Gg / q.G : true, ang: r() * TAU, counted: false }); if (S.fbeam.length > 40) S.fbeam.shift(); }
    { const e0 = S.fEprev != null && Math.abs(Eb - S.fEprev) < 0.05 * T.span ? S.fEprev : Eb, n = Math.min(24, 2 + Math.ceil(Math.abs(Eb - e0) / (T.X * T.Gg * 0.25 + 1e-9)));
      let s = 0; for (let k = 0; k <= n; k++) { const E = lerp(e0, Eb, k / n); let v = 0; for (const q of T.res) { const d = (E - q.E) / (q.Gd / 2); if (d > -40 && d < 40) v += q.h / (1 + d * d); } s = Math.max(s, v); }
      const goal = 1 + 0.6 * clamp(Math.pow(s / T.hRef, 0.5), 0, 1), c0 = S.fswell || 1; S.fswell = clamp(c0 + (goal - c0) * clamp(dt / (goal > c0 ? 0.3 : 1.0), 0, 1), 1, 1.6); S.fEprev = Eb; }
    const Rv = RN * S.fswell, sc = Rv / this.npack.R, jig = 0.08 + 0.25 * S.fhalo;
    this.npack.P.forEach((p, i) => this.nmesh.setMatrixAt(i, _m.compose(_v.set(p.x + jig * Math.sin(S.time * 5 + i), p.y + jig * Math.sin(S.time * 4.3 + i * 2), p.z), _q, _s.setScalar(1)))); this.nmesh.instanceMatrix.needsUpdate = true;
    this.nuc.scale.setScalar(sc); this.nuc.rotation.y += dt * 0.3; this.halo.scale.setScalar(Rv * 4.5); this.halo.material.opacity = 0.12 + 0.45 * S.fhalo; S.fhalo = Math.max(0, S.fhalo - dt * 1.6);
    const fly = 0.9, sx = IX0 + 0.4, spread = RN * 1.1; let flash = 0, flashGam = true; this.beam.begin();
    for (const n of S.fbeam) {
      const age = S.time - n.t0, u = age / fly, yy = (v) => v * spread * (1 - smooth(0.6, 1, u) * (n.hit ? 1 : 0));
      if (u >= 1 && !n.counted) { n.counted = true; S.flast.push(n.hit); if (S.flast.length > 20) S.flast.shift(); if (n.hit) S.fhalo = Math.min(1, S.fhalo + 0.5); }
      if (!n.hit) { const xx = lerp(sx, NX - RN * 0.6, u); if (xx < IX1) this.beam.add(xx, YB + yy(n.y), yy(n.z), C.neutron, 1, 1.6 * (1 - smooth(0.85, 1, (xx - IX0) / IW))); continue; }
      if (u < 1) { this.beam.add(lerp(sx, NX - Rv * 0.6, u), YB + yy(n.y), yy(n.z), C.neutron, 1, 1.6); continue; }
      const e = age - fly - 0.25; if (e < 0 || e > 1.2) continue;
      const d = Rv + e * IW * 0.26, fa = 1 - smooth(0.6, 1.2, e); if (e < 0.25) { flash = Math.max(flash, 1 - e / 0.25); flashGam = n.gam; }
      this.beam.add(NX + Math.cos(n.ang) * d, YB + Math.sin(n.ang) * d * 0.5, Math.sin(n.ang * 1.7) * d * 0.4, n.gam ? C.photon : C.neutron, n.gam ? 0.8 : 1, (n.gam ? 2.6 : 1.6) * fa);
    }
    this.beam.end(); this.flash.material.color.setHex(flashGam ? C.photon : C.neutron); this.flash.material.opacity = 0.6 * flash;
    this.lTook.set(`${T.tgt}: took in ${S.flast.filter(Boolean).length} of the last ${S.flast.length}`);
    // ---- the three averages, once enough of the fingerprint exists ----
    const found = T.res.filter((q) => q.found && q.E < T.span), X = (E) => IX0 + (E / T.span) * IW;
    S.fanA = (S.fanA || 0) + ((cov > 0.45 && found.length >= 4 ? 1 : 0) - (S.fanA || 0)) * Math.min(1, dt * 3);
    const A = S.fanA * open; this.avg.forEach((o) => { o.visible = A > 0.02; });
    if (A > 0.02) {
      let pr = null, pd = Infinity; for (let i = 1; i < found.length; i++) { const gp = found[i].E - found[i - 1].E, d = Math.abs(gp - T.D0) + 0.15 * T.D0 * Math.abs(found[i].E / T.span - 0.35); if (d < pd) { pd = d; pr = [found[i - 1], found[i]]; } }
      const yD = BB - 1.9;
      if (pr) { const xa = X(pr[0].E), xb = X(pr[1].E); setLine(this.dBr, [[xa, yD + 0.5, 0], [xa, yD, 0], [xb, yD, 0], [xb, yD + 0.5, 0]]); this.dBr.material.opacity = A; this.dBr.material.transparent = true;
        this.lD0.set(`D₀ ≈ ${fE(T, T.D0, 0)}: the average gap`).position.set(clamp((xa + xb) / 2, IX0 + 7, IX1 - 7), yD - 0.85, 0); this.lD0.material.opacity = A; }
      const avgP = found.reduce((s, q) => s + q.P, 0) / found.length, yS = ty(avgP);
      setLine(this.sLine, [[IX0, yS, 0.05], [IX1, yS, 0.05]]); this.sLine.material.opacity = 0.75 * A;
      this.lS0.set('S₀: how strong the peaks are on average (how easily a neutron gets in)'); this.lS0.material.opacity = A; setLine(this.sLead, [[IX1 - 1.6, 7.2, 0], [IX1 - 1.6, yS + 0.1, 0]]); this.sLead.material.opacity = 0.5 * A;
      let best = null, bs = -Infinity;
      for (const q of found) { const iso = Math.min(...T.res.filter((o) => o !== q).map((o) => Math.abs(o.E - q.E))) / q.Gd, s = (q.P > 0.25 && q.P < 0.85 ? 1 : 0) + Math.min(iso, 8) / 8 + q.Gg / q.G - 1.2 * Math.abs(q.E / T.span - 0.3); if (s > bs) { bs = s; best = q; } }
      if (best) {
        const xc = X(best.E), hw = Math.max(0.15, ((best.Gd / 2) / T.span) * IW), yh = ty(best.P / 2), wide = best.Gg / best.G > 0.5, gg = T.Gg < 0.1 ? T.Gg.toFixed(3) : T.Gg.toFixed(2);
        this.gA.forEach((a, i) => { a.visible = wide; a.set(new THREE.Vector3(xc, yh, 0.1), new THREE.Vector3(xc + (i ? 1 : -1) * (hw + 0.05), yh, 0.1), 0.04); a.mat.opacity = A; });
        this.lGg.set(wide ? `⟨Γγ⟩ ≈ ${gg} eV: photon width, about the same for every peak` : `⟨Γγ⟩ ≈ ${T.Gg.toFixed(0)} eV: a hairline here; neutrons widen these peaks`);
        const lx = clamp(xc - 1.2, IX0, IX1 - this.lGg.scale.x * 0.9); this.lGg.position.set(lx, 6.45, 0); this.lGg.material.opacity = A;
        setLine(this.gLead, [[clamp(xc, lx + 0.4, lx + this.lGg.scale.x * 0.8), 5.95, 0], [xc, ty(best.P) + 0.2, 0]]); this.gLead.material.opacity = 0.5 * A;
      }
    }
  },
};

export default finger;
