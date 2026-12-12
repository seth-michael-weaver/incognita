import { THREE, C, HEX, clamp, lerp, smooth, TAU, SMALL, REDUCED, camera, label, dynLabel, glowSprite, hazeColumn, ball, dashed, line, setLine, arrow, Pool, packNucleons, protonSet, nucleonMesh } from '../engine.js?v=ad7d4343';
import { INK, SOFT, FAINT, R, RN, BTOP, RTOP, ZE, MP, vC, vP, vN, tunnel, fmtE, fmtSpeed, sup, SX, SY, RF, FR, put, ringStack, segs, _m, _q, _s, _v, _c } from './common.js?v=ad7d4343';

// ================================================================ steps 1 and 2: the energy hill around lead-208
// The ground is the space around the nucleus (rings every 10 fm); height is energy. For a proton the push of the
// nucleus's +82 charge rises out of the ground as a red hill, 1.44 Z / r MeV high, up to 13.1 MeV at the nucleus's edge,
// where it drops into the strong force's deep pit. The proton's own energy is a flat orange sheet at that height: it can
// roll only where the hill is lower than the sheet, so it turns back on the ring where the sheet cuts the hill (and,
// rarely, slips through the hill at that height: tunnelling). The path is the real Coulomb (Rutherford) orbit of the 2D
// chapter, aimed a little off-centre, slowed down to be seen; the arrow is the push, growing as 1/r^2.
// For the neutron (step 2) the same hill sinks into the ground: no charge, no push. Faint red rings keep its outline.
const NI = 66, NJ = SMALL ? 64 : 112, BRAD = 0.55, NYP = 2.0;
const RI = 30, VL = -55, VH = 20, IW = 12, IH = 7;                     // the small graph: 0..30 fm, -55..20 MeV
const IX = (r) => (IW * clamp(r, 0, RI)) / RI, IY = (u) => (IH * (clamp(u, VL, VH) - VL)) / (VH - VL);
const TRAIL = 240, LA = 0.62;                                        // trail length; the angle of the distance labels (front right, clear of the nucleus)
// the particle comes in from the front left (155 degrees), between the hill's spokes: the 2D path (x towards the nucleus
// from -x, y the aim offset) turned by -25 degrees about the vertical
const CA = Math.cos(-25 * Math.PI / 180), SA = Math.sin(-25 * Math.PI / 180);
const wx = (x, y) => (x * CA - y * SA) * SX, wz = (x, y) => (x * SA + y * CA) * SX;
const _W = new THREE.Vector3(), RED = new THREE.Color(C.proton), DARK = new THREE.Color(0x1c0710), FLOORC = new THREE.Color(0x16203a);
// lines that follow the proton's hill: rings at fixed distances and spokes from its edge out
function wireOf(color, opacity) {
  const p = [], hr = (r) => SY * vC(r) + 0.03;
  [R, 10, 12.5, 15, 20, 25, 30, 40, 50].forEach((r) => { const rr = r * SX, y = hr(r); for (let i = 0; i < 120; i++) { const a0 = (i / 120) * TAU, a1 = ((i + 1) / 120) * TAU; p.push(rr * Math.cos(a0), y, rr * Math.sin(a0), rr * Math.cos(a1), y, rr * Math.sin(a1)); } });
  for (let k = 0; k < 24; k++) { const a = (k / 24) * TAU, c = Math.cos(a), sn = Math.sin(a); for (let i = 0; i < 40; i++) { const r0 = R + (RF - R) * (i / 40) ** 2, r1 = R + (RF - R) * ((i + 1) / 40) ** 2; p.push(r0 * SX * c, hr(r0), r0 * SX * sn, r1 * SX * c, hr(r1), r1 * SX * sn); } }
  return segs(p, color, opacity);
}

export function field(mode) {
  const isP = mode === 'p', COL = isP ? C.proton : C.neutron, V = isP ? vP : vN;
  return {
    cam: SMALL ? [[0, 19, 50], [0, 3.6, 0]] : [[0, 19, 44], [0.6, 4.4, 0]],   // high enough that the energy sheet is seen from above even at 20 MeV
    build(g) {
      this.g = g;
      // ---------------- the ground: rings every 10 fm and spokes, with the distances along the front
      const fl = [];
      for (let r = 10; r <= RF; r += 10) { const rr = r * SX; for (let i = 0; i < 96; i++) { const a0 = (i / 96) * TAU, a1 = ((i + 1) / 96) * TAU; fl.push(rr * Math.cos(a0), -0.04, rr * Math.sin(a0), rr * Math.cos(a1), -0.04, rr * Math.sin(a1)); } }
      for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; fl.push(RN * SX * Math.cos(a), -0.04, RN * SX * Math.sin(a), FR * Math.cos(a), -0.04, FR * Math.sin(a)); }
      g.add(segs(fl, C.cool, 0.2));
      [10, 20, 30, 40, 50].forEach((r) => g.add(put(label(r === 50 ? '50 fm' : String(r), { size: 0.78, anchor: 'center', color: FAINT }), r * SX * Math.cos(LA), -0.75, r * SX * Math.sin(LA))));
      // ---------------- the hill: a polar sheet (an inner wall, then outward), rebuilt only while it changes
      const nV = NI * (NJ + 1); this.sPos = new Float32Array(nV * 3); this.sCol = new Float32Array(nV * 3); this.cs = [];
      for (let j = 0; j <= NJ; j++) { const a = (j / NJ) * TAU; this.cs.push([Math.cos(a), Math.sin(a)]); }
      const idx = []; for (let i = 0; i < NI - 1; i++) for (let j = 0; j < NJ; j++) { const a = i * (NJ + 1) + j, b = a + 1, c = a + NJ + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
      const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(this.sPos, 3).setUsage(THREE.DynamicDrawUsage));
      sg.setAttribute('color', new THREE.BufferAttribute(this.sCol, 3).setUsage(THREE.DynamicDrawUsage)); sg.setIndex(idx);
      this.surf = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.05, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }));
      this.surf.renderOrder = 2; this.surf.userData.hill = true; g.add(this.surf); this.kNow = -1; this.setSurf(1, R);
      // a mesh drawn on the hill (rings at 10, 15, 20 ... 50 fm, and spokes), so its shape reads at a glance; it sinks with the hill
      this.cont = wireOf(0xff7a88, 0.55); this.cont.renderOrder = 3; g.add(this.cont);
      // the strong force's pit: a cool glow going down below the nucleus
      this.pit = hazeColumn(1, -5, 0, C.cool, 1.4, 0.3); this.pit.scale.set((isP ? R : RN) * SX, 1, (isP ? R : RN) * SX); g.add(this.pit);
      // ---------------- the nucleus: lead-208, 82 protons and 126 neutrons, to scale
      this.nuc = new THREE.Group(); g.add(this.nuc);
      const pk = packNucleons(208, 3), isPr = protonSet(pk, 208, 82); this.mesh = nucleonMesh(208, 0.78 * SX);
      pk.P.forEach((p, i) => { this.mesh.setMatrixAt(i, _m.compose(_v.copy(p).multiplyScalar(SX), _q.identity(), _s.set(1, 1, 1))); this.mesh.setColorAt(i, _c.setHex(isPr(i) ? C.proton : C.neutron)); });
      this.mesh.instanceMatrix.needsUpdate = true; this.mesh.userData.nuc = true;
      // drawn after the see-through hill, so the nucleus keeps its true red and blue instead of being tinted by the wall in front
      this.mesh.material.transparent = true; this.mesh.renderOrder = 4; this.mesh.computeBoundingSphere(); this.nuc.add(this.mesh);
      this.flash = glowSprite(C.warm, 10, 0); g.add(this.flash);
      this.lNuc = dynLabel({ size: 0.95, anchor: 'center', weight: 600, color: INK }); g.add(this.lNuc);
      // ---------------- labels that belong to one particle only
      if (isP) {
        this.lTop = put(label('hill top ≈ 13 MeV', { size: 0.85, anchor: 'left', color: HEX(0xff8a96), weight: 600 }), R * SX + 0.5, SY * BTOP + 0.35, 0); g.add(this.lTop);
      } else {
        this.ghost = wireOf(C.proton, 0); g.add(this.ghost);
        const prof = []; for (let i = 0; i <= 60; i++) { const r = R + (RF - R) * (i / 60) ** 2; prof.push([0, SY * vC(r), -r * SX]); }
        this.ghostP = dashed([[0, 0, -R * SX], ...prof], C.proton, 0.35, 0.3, 0); g.add(this.ghostP);
        this.lGhost = put(label("where a proton's hill would be", { size: 0.8, anchor: 'left', color: HEX(0xff8a96) }), R * SX + 0.5, SY * BTOP + 0.35, 0); g.add(this.lGhost);
        this.lNo = put(label('no charge, no push: no hill', { size: 1.1, anchor: 'center', weight: 600, color: HEX(C.neutron) }), 0, SY * BTOP + 2.3, 0); g.add(this.lNo);
        this.lPit = put(label('the strong force pulls it in', { size: 0.85, anchor: 'right', color: HEX(C.cool) }), -(RN * SX + 0.7), -3.4, 0); g.add(this.lPit);
      }
      // ---------------- the particle's energy: a flat orange sheet
      this.plane = new THREE.Mesh(new THREE.CircleGeometry(FR, 96), new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0.09, side: THREE.DoubleSide, depthWrite: false }));
      this.plane.rotation.x = -Math.PI / 2; this.plane.renderOrder = 1; this.plane.userData.plane = true; g.add(this.plane);
      const ep = []; for (let i = 0; i <= 128; i++) { const a = (i / 128) * TAU; ep.push([FR * Math.cos(a), 0, FR * Math.sin(a)]); }
      this.pEdge = line(ep, C.warm, 0.75); g.add(this.pEdge);
      this.lPlane = dynLabel({ size: 1.0, anchor: SMALL ? 'center' : 'left', weight: 600, color: HEX(C.warm) }); g.add(this.lPlane);
      // where the sheet cuts the hill: the proton turns back on this ring
      if (isP) {
        this.cut = new THREE.Mesh(new THREE.TorusGeometry(1, 0.07, 6, 160), new THREE.MeshBasicMaterial({ color: 0xffb070 })); this.cut.rotation.x = Math.PI / 2; this.cutR = -1; g.add(this.cut);
        this.lCut = dynLabel({ size: 0.85, anchor: 'center', weight: 600, color: '#ffc58a' }); g.add(this.lCut);
        this.tun = line([[0, 0, 0], [1, 0, 0]], 0xffd0a0, 0.95); this.tun.visible = false; g.add(this.tun);
        this.push = arrow(C.proton, 0.09); g.add(this.push); this.lPush = put(label('push', { size: 0.85, anchor: 'center', weight: 600, color: HEX(0xff8a96) }), 0, 0, 0); g.add(this.lPush);
      }
      // ---------------- the particle, its path so far, its name
      this.ball = ball(COL, BRAD, 0.7); this.ball.userData.ball = true; this.glow = glowSprite(COL, 2.2, 0.45); g.add(this.ball, this.glow);
      // the path so far: a row of small beads, older ones dimmer
      this.trPos = new Float32Array(TRAIL * 3); this.trail = new Pool(g, TRAIL, 0.1); this.trN = 0; this.trCol = isP ? 0xffb0b8 : 0xa8c8ff;
      this.lBall = dynLabel({ size: 0.9, anchor: 'center', weight: 600, color: HEX(isP ? 0xff8a96 : 0x8fbcff) }); g.add(this.lBall);
      this.lSpeed = dynLabel({ size: 0.8, anchor: 'center', color: SOFT }); this.lSpeed.visible = !isP; g.add(this.lSpeed);
      // ---------------- the verdict, along the front edge
      this.cap = put(dynLabel({ size: SMALL ? 1.0 : 1.25, anchor: 'center', weight: 600, serif: true, color: INK }), SMALL ? 0 : -7, SMALL ? -3 : 17.4, SMALL ? FR + 1.2 : -9);
      this.sub = put(dynLabel({ size: 0.9, anchor: 'center', color: SOFT }), SMALL ? 0 : -7, SMALL ? -4.4 : 15.9, SMALL ? FR + 1.2 : -9); g.add(this.cap, this.sub);
      // ---------------- the small graph: the same thing as energy against distance, facing you
      this.buildInset(g);
      this.pickables = [this.ball, this.mesh, this.surf, this.plane];
      this.pr = { st: 'wait', t0: -9, x: 0, y: 0, vx: 0, vy: 0, tun: false, E: -1 }; this.nb = { r: RF, inT: -9 }; this.out = null; this.shown = NaN;
    },
    buildInset(g) {
      const I = new THREE.Group(); this.inset = I; g.add(I);
      const P = new THREE.Group(); P.position.set(-IW / 2, -IH / 2, 0); I.add(P);   // P: plot space, origin at the bottom-left corner
      const back = new THREE.Mesh(new THREE.PlaneGeometry(IW + 3.6, IH + 3.9), new THREE.MeshBasicMaterial({ color: 0x0b1222, transparent: true, opacity: 0.86, depthWrite: false }));
      back.position.set(-0.55, -0.05, -0.05); back.renderOrder = 6; I.add(back);
      const fr = segs([0, 0, 0, IW, 0, 0, 0, 0, 0, 0, IH, 0], C.soft, 0.7); fr.renderOrder = 7; P.add(fr);
      const tk = []; [0, 10, 20, 30].forEach((r) => tk.push(IX(r), 0, 0, IX(r), -0.2, 0)); [-50, 0].forEach((u) => tk.push(0, IY(u), 0, -0.2, IY(u), 0)); const tkm = segs(tk, C.soft, 0.7); tkm.renderOrder = 7; P.add(tkm);
      const z0 = dashed([[0, IY(0), 0], [IW, IY(0), 0]], C.faint, 0.25, 0.2); z0.renderOrder = 7; P.add(z0);
      const pts = []; for (let k = 0; k <= 240; k++) { const r = (RI * k) / 240; pts.push([IX(r), IY(V(r)), 0.01]); }
      const path = new THREE.CurvePath(); for (let k = 1; k < pts.length; k++) path.add(new THREE.LineCurve3(new THREE.Vector3(...pts[k - 1]), new THREE.Vector3(...pts[k])));
      const cv = new THREE.Mesh(new THREE.TubeGeometry(path, 480, 0.07, 5), new THREE.MeshBasicMaterial({ color: isP ? 0xff6070 : 0x5aa0ff })); cv.renderOrder = 8; P.add(cv);
      this.iE = dashed([[0, 0, 0.02], [IW, 0, 0.02]], C.warm, 0.3, 0.2); this.iE.renderOrder = 8; P.add(this.iE);
      this.iDot = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 9), new THREE.MeshBasicMaterial({ color: COL })); this.iDot.renderOrder = 9; P.add(this.iDot);
      const L = (t, x, y, o) => { const l = put(label(t, o), x, y, 0.03); l.renderOrder = 9; P.add(l); return l; };
      L('energy (MeV) against distance', -0.5, IH + 0.85, { size: 0.82, anchor: 'left', color: INK, weight: 600 });
      [0, 10, 20, 30].forEach((r) => L(r === 30 ? '30 fm' : String(r), IX(r), -0.7, { size: 0.72, anchor: 'center', color: SOFT }));
      L('0', -0.35, IY(0), { size: 0.72, anchor: 'right', color: SOFT }); L('−50', -0.35, IY(-50), { size: 0.72, anchor: 'right', color: SOFT });
      if (isP) L('hill ≈ 13 MeV', IX(RTOP) + 0.35, IY(BTOP) + 0.45, { size: 0.72, anchor: 'left', color: '#ff8a96', weight: 600 });
      else L('flat: no hill', IX(14), IY(0) + 0.55, { size: 0.72, anchor: 'left', color: '#8fbcff', weight: 600 });
      L(isP ? 'pit' : 'pit', IX(RN * 0.5), IY(-50) + 0.55, { size: 0.7, anchor: 'center', color: SOFT });
      I.position.set(SMALL ? 0 : 15, SMALL ? 16.2 : 15.6, SMALL ? -12 : -9); if (SMALL) I.scale.setScalar(0.92);   // phones: clear of the step bar
    },
    /** the hill at height scale k (1: the proton's push, 0: flat ground), its inner edge at Rh fm */
    setSurf(k, Rh) {
      if (Math.abs(k - this.kNow) < 1e-4 && Math.abs(Rh - this.rhNow) < 1e-4) return; this.kNow = k; this.rhNow = Rh;
      const P = this.sPos, Cc = this.sCol;
      for (let i = 0; i < NI; i++) {
        let r, h; if (i === 0) { r = Rh; h = 0; } else { const u = (i - 1) / (NI - 2); r = Rh + (RF - Rh) * u * u; h = k * SY * vC(r); }
        const t = clamp(vC(r) / BTOP, 0, 1), rr = r * SX;
        _c.copy(DARK).lerp(RED, 0.08 + 0.8 * Math.pow(t, 1.6)).lerp(FLOORC, 1 - k);
        for (let j = 0; j <= NJ; j++) { const o = (i * (NJ + 1) + j) * 3; P[o] = rr * this.cs[j][0]; P[o + 1] = h; P[o + 2] = rr * this.cs[j][1]; Cc[o] = _c.r; Cc[o + 1] = _c.g; Cc[o + 2] = _c.b; }
      }
      const g = this.surf.geometry; g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere();
    },
    enter(S) {
      S.set('mode', mode); this.t0 = S.time; this.pr.st = 'wait'; this.pr.t0 = S.time - 9; this.pr.E = -1; this.nb.r = RF; this.nb.inT = -9; this.trN = 0;
    },
    mount(S, el) { this.out = el.querySelector('#wn-en-out'); this.shown = NaN; },
    hillK(S) { return isP ? 1 : REDUCED ? 0 : 1 - smooth(1.3, 3.0, S.time - this.t0); },
    hz(r, k) { return k * SY * vC(Math.max(r, isP ? R : lerp(RN, R, k))); },   // the sheet's height at r (fm), outside the pit
    frame(S, dt) {
      const E = isP ? clamp(S.Ep, 0.5, 20) : Math.pow(10, clamp(S.lgEn, -1.6, 7.3)) * 1e-6, now = S.time;
      // the neutron slider's readout, in friendly units (the 2D chapter writes it from its own drawing loop)
      if (!isP && this.out && this.shown !== S.lgEn) { this.shown = S.lgEn; this.out.textContent = `${fmtE(E)} · ${E < 1e-6 ? 'slow (thermal)' : E < 0.1 ? 'medium' : 'fast'}`; }
      // ---------------- the hill (step 2: it sinks into the ground as you arrive)
      const k = this.hillK(S), Rh = isP ? R : lerp(RN, R, k);
      this.setSurf(k, Rh); this.cont.scale.y = Math.max(k, 1e-3); this.cont.material.opacity = 0.55 * k; this.cont.visible = k > 0.01;
      this.pit.scale.set(Rh * SX, 1, Rh * SX);
      if (!isP) {
        const gh = 1 - k; this.ghost.material.opacity = 0.13 * gh; this.ghostP.material.opacity = 0.4 * gh; this.ghostP.material.transparent = true;
        this.lGhost.material.opacity = 0.85 * gh; this.lNo.material.opacity = smooth(0.4, 1, gh); this.lPit.material.opacity = smooth(0.4, 1, gh);
      }
      const NY = isP ? NYP : lerp(0, NYP, k); this.nuc.position.y = NY; if (!REDUCED) this.nuc.rotation.y += dt * 0.15;
      // ---------------- the energy sheet
      const ey = SY * E; this.plane.position.y = ey; this.pEdge.position.y = ey;
      const lpTxt = `${isP ? 'proton' : 'neutron'} energy: ${fmtE(E)}`;
      if (SMALL) this.lPlane.set(`orange sheet: ${lpTxt}`).position.set(0, -5.8, FR + 1.2);   // phones: a third caption line under the verdict, clear of the crowded hill
      else { const la = 3.75; this.lPlane.set(lpTxt).position.set(FR * Math.cos(la) - 1, ey + (ey > 9 ? -1.0 : 1.1), FR * Math.sin(la)); }   // a high sheet: name it just below, clear of the caption
      setLine(this.iE, [[0, IY(E), 0.02], [IW, IY(E), 0.02]]);
      this.inset.quaternion.copy(camera.quaternion);
      // ---------------- the particle
      let bx = 0, bz = 0, by = 0, show = true, rNow = -1, msg = '', sub = '', evt = '', far = false;
      if (isP) {
        const d = ZE / E, bImp = clamp(0.12 * d, 0.5, 0.55 * R), rmin = 0.5 * d * (1 + Math.sqrt(1 + Math.pow((2 * bImp) / d, 2))), rStart = RF, pr = this.pr;
        far = rmin > rStart * 0.92;
        if (Math.abs(pr.E - E) > 1e-6) { pr.E = E; pr.st = 'wait'; pr.t0 = now - 9; this.trN = 0; }
        if (!far && pr.st === 'wait' && now - pr.t0 > 0.4) {
          const ke0 = E - ZE / rStart; pr.x = -rStart; pr.y = bImp; pr.vx = Math.sqrt((2 * Math.max(ke0, 1e-6)) / MP); pr.vy = 0; pr.st = 'in'; pr.tun = false; this.trN = 0;
        }
        if (!far && (pr.st === 'in' || pr.st === 'out') && dt > 0) {
          const tPhys = rStart / Math.sqrt((2 * E) / MP), Tshow = lerp(4.6, 2.2, clamp(E / 20, 0, 1)), steps = 24, h = (dt * tPhys) / Tshow / steps;
          for (let s = 0; s < steps; s++) {
            const r = Math.hypot(pr.x, pr.y), a = ZE / (r * r) / MP;
            pr.vx += (a * pr.x) / r * h; pr.vy += (a * pr.y) / r * h; pr.x += pr.vx * h; pr.y += pr.vy * h;
            const r2 = Math.hypot(pr.x, pr.y), radial = pr.x * pr.vx + pr.y * pr.vy;
            if (r2 <= R) { pr.st = 'abs'; pr.t0 = now; pr.ax = wx(pr.x, pr.y) / SX; pr.ay = wz(pr.x, pr.y) / SX; break; }
            if (pr.st === 'in' && radial > 0) { pr.st = 'out'; const P = tunnel(E); if (P > 0.002 && Math.random() < P) { pr.st = 'abs'; pr.tun = true; pr.t0 = now; pr.ax = wx(pr.x, pr.y) / SX; pr.ay = wz(pr.x, pr.y) / SX; break; } }
          }
          if (pr.st === 'out' && Math.hypot(pr.x, pr.y) > rStart + 4) { pr.st = 'wait'; pr.t0 = now; }
        }
        if (REDUCED && !far) { const ang = 2.6; pr.x = Math.cos(ang) * (rmin + 6); pr.y = Math.sin(ang) * (rmin + 6); pr.st = 'in'; }
        // the ring where the sheet cuts the hill: the closest approach for this energy and aim
        const ringOn = E < BTOP && rmin < RF;
        this.cut.visible = this.lCut.visible = ringOn;
        if (ringOn) {
          if (Math.abs(rmin - this.cutR) > 0.02) { this.cutR = rmin; this.cut.geometry.dispose(); this.cut.geometry = new THREE.TorusGeometry(rmin * SX, 0.07, 6, 160); }
          this.cut.position.y = SY * vC(rmin) + 0.03;
          const ca = -0.3, rl = rmin * SX + 0.4; this.lCut.set('turns back here').position.set(rl * Math.cos(ca), SY * vC(rmin) + 0.45, rl * Math.sin(ca));
        }
        const P = tunnel(E);
        msg = E >= BTOP ? 'over the hill: it gets in' : P > 0.01 ? `mostly pushed back · ${(100 * P).toFixed(0)} % tunnel through` : `pushed back · about 1 in 10${sup(Math.round(-Math.log10(Math.max(P, 1e-300))))} tunnels through`;
        if (far) { sub = `too slow: it turns back about ${rmin.toFixed(0)} fm away, off this picture`; show = false; }
        else if (E < BTOP) sub = 'it can only roll where the hill is lower than its energy';
        else sub = 'its energy is above the hill top';
        this.tun.visible = false;
        if (!far && pr.st === 'abs') {
          const a = now - pr.t0, ra = Math.hypot(pr.ax, pr.ay), ux = pr.ax / ra, uz = pr.ay / ra;
          if (pr.tun) {   // straight through the hill at its own energy, then down into the nucleus
            const f = smooth(0, 0.45, a), rr = lerp(ra, R * 0.7, f), f2 = smooth(0.45, 0.75, a);
            bx = lerp(ux * rr * SX, 0, f2); bz = lerp(uz * rr * SX, 0, f2); by = lerp(SY * E, NY, f2);
            this.tun.visible = true; setLine(this.tun, [[ux * ra * SX, SY * E, uz * ra * SX], [ux * rr * SX, SY * E, uz * rr * SX]]);
          } else { const f = smooth(0, 0.3, a); bx = lerp(pr.ax * SX, 0, f); bz = lerp(pr.ay * SX, 0, f); by = lerp(this.hz(ra, 1) + BRAD, NY, f); }
          show = a < (pr.tun ? 0.75 : 0.3); if (a > 0.25) evt = pr.tun ? 'tunnelled through!' : 'over the barrier: in!';
          this.flashAt(a - (pr.tun ? 0.6 : 0.2), NY);
          if (a >= 1.25 + (pr.tun ? 0.45 : 0.1)) { pr.st = 'wait'; pr.t0 = now; }
        } else if (!far && (pr.st === 'in' || pr.st === 'out')) {
          const r = Math.hypot(pr.x, pr.y); rNow = r; bx = wx(pr.x, pr.y); bz = wz(pr.x, pr.y); by = this.hz(r, 1) + BRAD; show = r < RF + 1; this.flashAt(9, NY);
        } else { show = false; this.flashAt(9, NY); }
        // the push: away from the nucleus, longer as 1/r^2
        const pushOn = show && rNow > 0;
        this.push.visible = this.lPush.visible = pushOn;
        if (pushOn) {
          const L = clamp(7 * Math.pow(RTOP / rNow, 2), 0.45, 4.5), ux = bx / (rNow * SX), uz = bz / (rNow * SX);
          this.push.set(_v.set(bx + ux * BRAD * 1.1, by, bz + uz * BRAD * 1.1), _W.set(bx + ux * (BRAD * 1.1 + L), by, bz + uz * (BRAD * 1.1 + L)), 0.09);
          this.lPush.visible = L > 1.0; this.lPush.position.set(bx + ux * (BRAD + L + 1.0), by + 0.25, bz + uz * (BRAD + L + 1.0));
        }
        if (dt > 0 && show && (pr.st === 'in' || pr.st === 'out')) this.addTrail(bx, by - BRAD * 0.5, bz);
      } else {
        // the neutron: no push; once the hill has gone it rolls straight in, as fast as its energy says (2D timing)
        const nb = this.nb, rStart = RF, T = lerp(9, 1.6, clamp((S.lgEn + 1.6) / 8.9, 0, 1)), v0 = rStart / T, rIn = RN * 0.55, ready = k < 0.02;
        if (nb.inT > 0 && now - nb.inT > 1.3) { nb.inT = -9; nb.r = rStart; this.trN = 0; }
        if (REDUCED) { nb.r = rStart * 0.45; nb.inT = -9; }
        else if (nb.inT < 0 && ready) { nb.r -= v0 * dt; if (nb.r <= rIn) { nb.inT = now; nb.r = rIn; } }
        if (nb.inT > 0) { const a = now - nb.inT; show = false; evt = 'in!'; this.flashAt(a, NY); }
        else {
          rNow = nb.r; bx = wx(-nb.r, 0); bz = wz(-nb.r, 0); by = (nb.r > Rh ? this.hz(nb.r, k) : 0) + BRAD; this.flashAt(9, NY);
          if (dt > 0 && ready) this.addTrail(bx, by - BRAD * 0.6, bz);
        }
        msg = E < 1e-6 ? 'even this crawling neutron gets in' : 'it gets in';
        sub = 'the ground is flat all the way to the nucleus';
      }
      this.ball.visible = this.glow.visible = this.lBall.visible = show; this.lSpeed.visible = show && !isP;
      if (show) {
        this.ball.position.set(bx, by, bz); this.glow.position.copy(this.ball.position);
        this.lBall.set(isP ? 'proton' : `neutron · ${fmtE(E)}`).position.set(bx, by + 1.7, bz);
        if (!isP) this.lSpeed.set(`speed ${fmtSpeed(E)}`).position.set(bx, by + 2.65, bz);
      }
      const trOn = this.trN > 1 && (show || (isP && this.pr.st === 'abs')), tp = this.trPos; this.trail.begin();
      if (trOn) for (let i = 0; i < this.trN; i++) this.trail.add(tp[i * 3], tp[i * 3 + 1], tp[i * 3 + 2], this.trCol, 1, 0.35 + 0.75 * (i / this.trN));
      this.trail.end();
      this.iDot.visible = rNow >= 0 && rNow <= RI; if (this.iDot.visible) this.iDot.position.set(IX(rNow), IY(E), 0.04);
      // ---------------- words
      this.lNuc.set(evt || (isP ? 'lead-208: 82 protons' : 'lead-208'), evt ? HEX(C.warm) : INK).position.set(0, isP ? SY * BTOP + 2.0 : NY + 3.7, 0);
      this.cap.set(msg, INK); this.sub.set(sub, far ? HEX(0xff8a96) : SOFT);
    },
    flashAt(a, NY) {
      const on = a >= 0 && a < 1.3; this.flash.visible = on; if (!on) return;
      this.flash.position.set(0, NY, 0); this.flash.scale.setScalar(4 + 9 * a); this.flash.material.opacity = 0.55 * (1 - a / 1.3);
    },
    addTrail(x, y, z) {
      const p = this.trPos; if (this.trN > 0) { const o = (this.trN - 1) * 3; if (Math.hypot(p[o] - x, p[o + 1] - y, p[o + 2] - z) < 0.3) return; }
      if (this.trN >= TRAIL) { p.copyWithin(0, 3); this.trN = TRAIL - 1; }
      const o = this.trN * 3; p[o] = x; p[o + 1] = y; p[o + 2] = z; this.trN++;
    },
    tip(hit) {
      if (!hit) return ''; const u = hit.object.userData;
      if (u.ball) return isP ? '<b>A proton</b><br>Positive, like the 82 protons of the nucleus: it is pushed away.' : '<b>A neutron</b><br>No charge: nothing pushes it away.';
      if (u.nuc) return '<b>Lead-208</b><br>82 protons (red) and 126 neutrons (blue), to scale with the ground (rings every 10 fm).';
      if (u.plane) return isP ? "<b>The proton's energy</b><br>It can roll only where the hill is lower than this sheet." : "<b>The neutron's energy</b><br>The ground is flat, so even the lowest sheet reaches the nucleus.";
      if (u.hill) return isP ? '<b>The push as an energy hill</b><br>Height is the energy it takes to get this close: 1.44 × 82 / distance MeV, about 13 MeV at the nucleus\'s edge.' : '<b>Flat ground</b><br>No charge, no push: no hill to climb.';
      return '';
    },
  };
}
