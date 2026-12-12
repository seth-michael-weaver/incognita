import { THREE, C, HEX, clamp, lerp, smooth, TAU, SMALL, REDUCED, label, dynLabel, glowSprite, line, dashed, setLine } from '../engine.js?v=842dc8ba';
import { INK, SOFT, FAINT, KT, E0, ETH, LG0, LG1, log10, xiOf, collide, nMaxOf, extraOf, xiAcc, thAcc, qTxt, qVerb, fmtE, eCol,
  TW, TH, TD, NMOL, RO, RH, RN, MOL, molAtoms, START, run, ghosts, G, restart, nextTarget, rnd, put, rod, pill, fitPill, _m, _q, _s, _v, _c } from './common.js?v=842dc8ba';

// ================================================================ steps 1 and 2: a neutron slowing down in water
// Top: a glass tank of water molecules in 3D (red oxygen, pale hydrogen; their bonds as rods). A 2 MeV neutron enters
// from the left and flies from nucleus to nucleus; its colour is its energy (orange fast, blue slow) and a tag over it
// reads the energy. Each bounce flashes and the struck nucleus recoils: a free hydrogen alone; below 1 eV with the bonds
// on, the whole molecule (step 2), which may rock, bend or stretch when the neutron leaves one of its fixed amounts.
// Bottom: the chart of the 2D chapter, square on: energy after each bounce on a log scale (1 MeV, 1 keV, 1 eV, 1 meV down
// the side), the dashed line of a steady share per bounce, the thermal band, earlier neutrons faint; the readouts under it.
const TANK_Y = 8.3, CH_Y = -7.1;
const CW = SMALL ? 10.5 : 14.5, CL = -CW, CR = CW, CB = -4.4, CT = 4.4;   // the chart
const NSEG = 22, NRUN = 242;
const QI = (q) => { const a = Math.abs(q); return a < 0.1 ? 0 : a < 0.3 ? 1 : 2; };

export function walkScene(step) {
  const bound = step === 1;
  return {
    cam: SMALL ? [[0, 3, bound ? 42 : 39], [0, bound ? 2.2 : 1.6, 0]] : bound ? [[3.2, 4.6, 47.5], [0.4, 0.9, 0]] : [[3, 4, 44.5], [0.4, 0, 0]],
    build(g, S) {
      this.g = g; this.ver = -1; this.gver = -1; this.A = 0; this.npts = -1; this.capT = -9; this.capTxt = '';
      // ---------------- the tank
      const T = (this.T = new THREE.Group()); T.position.set(0, TANK_Y, 0); T.rotation.set(0.36, -0.15, 0); g.add(T);
      const box = new THREE.BoxGeometry(TW, TH, TD);
      T.add(new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: C.cool, transparent: true, opacity: 0.05, side: THREE.BackSide, depthWrite: false })));
      T.add(new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineBasicMaterial({ color: C.cool, transparent: true, opacity: 0.45 })));
      // a faint water surface: a slightly brighter lid
      const lid = new THREE.Mesh(new THREE.PlaneGeometry(TW, TD), new THREE.MeshBasicMaterial({ color: C.cool, transparent: true, opacity: 0.06, side: THREE.DoubleSide, depthWrite: false }));
      lid.rotation.x = -Math.PI / 2; lid.position.y = TH / 2; T.add(lid);
      this.oM = new THREE.InstancedMesh(new THREE.SphereGeometry(RO, SMALL ? 14 : 20, SMALL ? 10 : 14), new THREE.MeshStandardMaterial({ color: 0xe0485a, emissive: C.proton, emissiveIntensity: 0.12, roughness: 0.45 }), NMOL);
      this.hM = new THREE.InstancedMesh(new THREE.SphereGeometry(RH, SMALL ? 12 : 16, SMALL ? 8 : 12), new THREE.MeshStandardMaterial({ color: 0xaeb8ca, emissive: 0x8090a8, emissiveIntensity: 0.12, roughness: 0.55 }), NMOL * 2);
      this.bM = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6, 1, true), new THREE.MeshBasicMaterial({ color: C.soft, transparent: true, opacity: 0.35, depthWrite: false }), NMOL * 2);
      [this.oM, this.hM, this.bM].forEach((m) => { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; T.add(m); });
      this.oM.userData.el = 'O'; this.hM.userData.el = 'H';
      this.AP = MOL.map(() => [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]);
      // the neutron, its trail, the flashes
      this.nb = new THREE.Mesh(new THREE.SphereGeometry(RN, 20, 14), new THREE.MeshBasicMaterial({ color: C.warm, transparent: true })); this.nb.userData.neutron = true;
      this.ng = glowSprite(C.warm, 3.2, 0.6); T.add(this.nb, this.ng);
      this.trail = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6, 1, true), new THREE.MeshBasicMaterial({ color: 0xffffff }), NSEG);
      this.trail.setColorAt(0, _c.set(0xffffff)); this.trail.count = 0; this.trail.frustumCulled = false; T.add(this.trail);
      this.aim = glowSprite(0xffffff, 1.5, 0); T.add(this.aim);
      this.fl = Array.from({ length: 8 }, () => { const s = glowSprite(C.warm, 2, 0); s.visible = false; T.add(s); return s; });
      // one amount label at a time (the latest): several bounces in a row land close together and their labels piled up
      this.ql = [0].map(() => { const l = dynLabel({ size: 0.95, anchor: 'center', weight: 700, color: HEX(C.photon) }); l.material.depthTest = false; l.renderOrder = 9; l.visible = false; const p = pill(0.75); p.material.depthTest = false; p.renderOrder = 8; p.visible = false; l.userData.p = p; T.add(p, l); return l; });
      this.tag = dynLabel({ size: 0.95, anchor: 'center', weight: 700, color: INK }); this.tag.material.depthTest = false; this.tag.renderOrder = 9; T.add(this.tag);
      this.tagP = pill(0.7); this.tagP.material.depthTest = false; this.tagP.renderOrder = 8; T.add(this.tagP);
      // ---------------- the heading row and the key
      const yTop = TANK_Y + 5.75, xL = -TW / 2 - 0.4, RS = SMALL ? 1.3 : 1.2;
      this.title = put(dynLabel({ size: 1.0, anchor: 'left', weight: 600, color: HEX(C.cool) }), xL, yTop); g.add(this.title);
      const key = [[0xaeb8ca, RH, 'hydrogen'], [0xe0485a, RO * 0.8, 'oxygen'], [C.warm, RN, null], [C.neutron, RN, 'neutron: fast → slow']];
      let kx = xL; const ky = yTop + RS;
      key.forEach(([col, rr, txt]) => {
        const b = new THREE.Mesh(new THREE.SphereGeometry(rr, 14, 10), col === C.warm || col === C.neutron ? new THREE.MeshBasicMaterial({ color: col }) : new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.15, roughness: 0.4 }));
        g.add(put(b, kx + rr, ky)); kx += 2 * rr + 0.2;
        if (txt) { const l = put(label(txt, { size: 0.82, color: SOFT }), kx - 0.15, ky); g.add(l); kx += l.scale.x + 0.5; }
      });
      if (bound && SMALL) g.add(put(label('bright lines: bonds · flash: energy left in the molecule', { size: 0.86, color: HEX(C.photon) }), xL, yTop + 2 * RS));   // one row: the phone's top bar covers a third
      else if (bound) {
        g.add(put(label('bright flash: the neutron left a fixed amount of energy in the molecule', { size: 0.86, color: HEX(C.photon) }), xL, yTop + 2 * RS));
        g.add(put(label('bright lines: the bonds holding each H to its O', { size: 0.86, color: HEX(C.photon) }), xL, yTop + 3 * RS));
      }
      // ---------------- the caption between tank and chart
      this.cap = put(dynLabel({ size: 1.0, anchor: 'center', weight: 600, color: INK }), 0, 0.75, 2); g.add(this.cap);
      // ---------------- the chart, square on
      const P = (this.P = new THREE.Group()); P.position.set(0, CH_Y, 0); { const [cp, ct] = this.cam, dx = cp[0] - ct[0], dy = cp[1] - ct[1], dz = cp[2] - ct[2]; P.rotation.set(-Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(dx, dz), 0, "YXZ"); } g.add(P); this.buildChart(P);   // square on to the view: no keystone
      this.pickables = [this.hM, this.oM, this.nb, this.hit];
    },
    X(n) { return CL + ((CR - CL) * n) / nMaxOf(this.A || 1); },
    Y(E) { return lerp(CB, CT, (log10(clamp(E, 10 ** LG0, 10 ** LG1)) - LG0) / (LG1 - LG0)); },
    buildChart(P) {
      const Y = (E) => this.Y(E);
      P.add(put(new THREE.Mesh(new THREE.PlaneGeometry(CR - CL + 6.2, CT - CB + 4.2), new THREE.MeshBasicMaterial({ color: 0x0c1430, transparent: true, opacity: 0.55, depthWrite: false })), -1.6, -0.3, -0.3));
      // the thermal band (fading at its edges) and the band where the bonds matter (step 2)
      const tb = new THREE.PlaneGeometry(CR - CL, 1, 1, 2), y0 = Y(0.1), y1 = Y(0.006), tc = [];
      for (let j = 0; j < 3; j++) for (let i = 0; i < 2; i++) { tb.attributes.position.setY(j * 2 + i, lerp(y0, y1, j / 2)); const k = j === 1 ? 0.2 : 0; tc.push(0.24 * k, 0.55 * k, 1.0 * k); }
      tb.setAttribute('color', new THREE.Float32BufferAttribute(tc, 3)); tb.translate((CL + CR) / 2, 0, -0.1);
      P.add(new THREE.Mesh(tb, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
      this.bandB = put(new THREE.Mesh(new THREE.PlaneGeometry(CR - CL, Y(1) - CB), new THREE.MeshBasicMaterial({ color: C.photon, transparent: true, opacity: 0, depthWrite: false })), (CL + CR) / 2, (Y(1) + CB) / 2, -0.12); P.add(this.bandB);
      // the band's name sits bottom left, where no neutron is yet slow; dark pills keep both labels readable
      this.bandL = put(label(SMALL ? 'below 1 eV: bonds matter' : 'below 1 eV: the bonds shape each bounce', { size: 0.82, weight: 600, color: HEX(C.photon) }), CL + 0.35, CB + 0.42, 0.12);
      this.bandP = pill(0.8); fitPill(this.bandP, this.bandL); P.add(this.bandP, this.bandL);
      P.add(dashed([[CL, Y(KT), 0], [CR, Y(KT), 0]], C.neutron, 0.3, 0.25, 0.8));
      const thL = put(label('thermal · kT ≈ 0.025 eV', { size: 0.85, anchor: 'right', weight: 600, color: HEX(C.cool) }), CR - 0.2, Y(KT) + 0.62, 0.12), thP = pill(0.8); fitPill(thP, thL); P.add(thP, thL);
      // axes, ticks, titles
      const ax = [CL, CT + 0.2, 0, CL, CB, 0, CL, CB, 0, CR, CB, 0];
      for (const e of [1e6, 1e3, 1, 1e-3]) ax.push(CL - 0.3, Y(e), 0, CL, Y(e), 0);
      P.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(ax, 3)), new THREE.LineBasicMaterial({ color: C.soft, transparent: true, opacity: 0.7 })));
      // faint guide lines at each label
      const gl = []; for (const e of [1e6, 1e3, 1, 1e-3]) gl.push(CL, Y(e), -0.05, CR, Y(e), -0.05);
      P.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(gl, 3)), new THREE.LineBasicMaterial({ color: 0x2a3554 })));
      [[1e6, '1 MeV'], [1e3, '1 keV'], [1, '1 eV'], [1e-3, '1 meV']].forEach(([e, s]) => P.add(put(label(s, { size: 0.82, anchor: 'right', color: SOFT }), CL - 0.45, Y(e))));
      P.add(put(label('energy', { size: 0.85, anchor: 'center', color: SOFT }), CL, CT + 0.85));
      this.xt = [0, 1, 2, 3, 4].map(() => { const l = dynLabel({ size: 0.78, anchor: 'center', color: FAINT }); P.add(l); return l; });
      P.add(put(label('bounces →', { size: 0.85, anchor: 'right', color: SOFT }), CR, CB - 1.55));
      // the dashed line: the same share lost at every bounce
      this.theory = dashed(Array.from({ length: 41 }, () => [0, 0, 0]), C.soft, 0.32, 0.24, 0.75); this.theory.frustumCulled = false; P.add(this.theory);
      // earlier neutrons, faint
      this.gh = Array.from({ length: 6 }, () => {
        const l = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(NRUN * 3), 3)), new THREE.LineBasicMaterial({ color: C.soft, transparent: true, opacity: 0.22 }));
        l.frustumCulled = false; l.visible = false; P.add(l); return l;
      });
      // this neutron: rods between the points, a bead at each, the newest one glowing
      this.rs = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6, 1, true), new THREE.MeshBasicMaterial({ color: 0xffffff }), NRUN);
      this.bd = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), NRUN);
      [this.rs, this.bd].forEach((m) => { m.setColorAt(0, _c.set(0xffffff)); m.count = 0; m.frustumCulled = false; P.add(m); });
      this.bglow = glowSprite(C.warm, 1.6, 0); P.add(this.bglow);
      // readouts under the chart
      this.r1 = put(dynLabel({ size: 1.0, anchor: 'center', weight: 600, serif: true, color: INK }), -1, CB - 3.0); this.r2 = put(dynLabel({ size: 0.78, anchor: 'center', color: SOFT }), -1, CB - 4.2);
      P.add(this.r1, this.r2);
      this.hit = put(new THREE.Mesh(new THREE.PlaneGeometry(CR - CL, CT - CB), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false })), 0, 0, 0.2); this.hit.userData.chart = true; P.add(this.hit);
    },
    // ---------------------------------------------------------------- one collision, as in the 2D chapter
    collideNow(S) {
      const tp = this.AP[run.to.m][run.to.i], Eb = run.E, o = collide(Eb, S.A, run.bind), Ea = o.E, q = o.q;
      if (Eb > 1) { const acc = xiAcc[S.A]; acc[0] += Math.log(Eb / Ea); acc[1]++; }
      run.E = Ea; run.n++; run.pts.push(Ea);
      run.from.copy(tp); run.path.push({ p: tp.clone(), E: Ea }); if (run.path.length > NSEG + 1) run.path.shift();
      const mol = S.A === 1 && !!run.bind && Eb < 1;
      run.ev.push({ p: tp.clone(), t: S.time, q, Eb, Ea, mol, n: run.n }); if (run.ev.length > 10) run.ev.shift();
      // the struck nucleus recoils: harder when the neutron was fast and the nucleus light; a bound hydrogen below 1 eV
      // takes its whole molecule with it (a small nudge: 18 times heavier)
      const m = MOL[run.to.m], z = 2 * rnd() - 1, ph = TAU * rnd(), sq = Math.sqrt(1 - z * z);
      _v.set(sq * Math.cos(ph), sq * Math.sin(ph), z);
      if (mol) { _v.multiplyScalar(0.3); m.k.forEach((k) => k.add(_v)); if (q !== 0) { m.vibT = S.time; m.vibK = QI(q); } }
      else { const kick = Math.min(1.1, 0.5 * Math.sqrt(Math.max(0, Eb - Ea) / Math.max(Eb, 1e-6)) * (S.A === 1 ? 1.6 : 0.8) + 0.05); m.k[run.to.i].addScaledVector(_v, kick); }
      if (run.nTh < 0 && Ea < ETH) { run.nTh = run.n; thAcc[S.A].push(run.n); if (thAcc[S.A].length > 60) thAcc[S.A].shift(); }
      if (run.nTh >= 0) run.extra++;
      if (run.extra >= extraOf(S.A) || run.n >= nMaxOf(S.A)) { run.done = true; run.doneT = S.time; }
      else nextTarget(this.AP);
    },
    frame(S, dt) {
      const t = S.time, AP = this.AP, A = S.A;
      // ---------------- the molecules
      const kd = Math.exp(-3 * dt); for (const m of MOL) for (const k of m.k) k.multiplyScalar(kd);
      for (let i = 0; i < NMOL; i++) molAtoms(MOL[i], t, clamp(S.looseV, 0, 1), AP[i]);
      _q.identity(); this.bR = 0.06 + 0.05 * clamp(S.bindV, 0, 1);
      for (let i = 0; i < NMOL; i++) {
        const a = AP[i];
        this.oM.setMatrixAt(i, _m.compose(a[0], _q, _s.setScalar(1)));
        this.hM.setMatrixAt(2 * i, _m.compose(a[1], _q, _s.setScalar(1))); _q.identity();
        this.hM.setMatrixAt(2 * i + 1, _m.compose(a[2], _q, _s.setScalar(1))); _q.identity();
        rod(this.bM, 2 * i, a[0], a[1], this.bR); rod(this.bM, 2 * i + 1, a[0], a[2], this.bR); _q.identity();
      }
      this.oM.instanceMatrix.needsUpdate = this.hM.instanceMatrix.needsUpdate = this.bM.instanceMatrix.needsUpdate = true;
      const bOn = 1 - clamp(S.looseV, 0, 1), bv = clamp(S.bindV, 0, 1);
      this.bM.visible = bOn > 0.02; this.bM.material.opacity = (0.3 + 0.55 * bv) * bOn;
      this.bM.material.color.setHex(C.soft).lerp(_c.setHex(C.photon), bv);
      this.oM.material.emissiveIntensity = A === 16 ? 0.4 : 0.1; this.hM.material.emissiveIntensity = A === 1 ? 0.16 : 0.04;
      this.title.set(A === 1 ? 'water · the neutron hits hydrogen' : 'water · the neutron hits oxygen');
      // ---------------- advance the neutron (with reduced motion the whole run at once)
      const xi = xiOf(A), nExp = Math.log(E0 / ETH) / xi, stepT = clamp(6.5 / nExp, 0.045, 0.34);
      if (!run.done) {
        if (!run.to) nextTarget(AP);
        if (REDUCED) { let g = 0; while (!run.done && g++ < 400) { if (!run.to) nextTarget(AP); this.collideNow(S); } }
        else { run.u += dt / stepT; if (run.u >= 1) { run.u = 0; this.collideNow(S); } }
      } else if (!REDUCED && t - run.doneT > 2.2) restart(S);
      // ---------------- the neutron and its trail
      let hp = run.from;
      if (!run.done && run.to) { hp = _v.copy(run.from).lerp(AP[run.to.m][run.to.i], run.u); }
      const fade = run.done && !REDUCED ? 1 - smooth(0, 1.6, t - run.doneT) : 1;
      eCol(run.E, _c); this.nb.position.copy(hp); this.nb.material.color.copy(_c).multiplyScalar(1.25); this.nb.material.opacity = fade;
      this.ng.position.copy(hp); this.ng.material.color.copy(_c); this.ng.material.opacity = 0.6 * fade;
      this.tag.set(run.n === 0 ? `${fmtE(run.E)} neutron →` : fmtE(run.E), run.E > ETH ? HEX(C.warm) : HEX(C.cool));
      this.tag.position.copy(hp); this.tag.position.y += 0.95; this.tag.material.opacity = fade; fitPill(this.tagP, this.tag); this.tagP.material.opacity = 0.7 * fade;
      // where it is heading: a faint glow on that nucleus
      if (!run.done && run.to) { this.aim.position.copy(AP[run.to.m][run.to.i]); this.aim.material.opacity = 0.18 + 0.12 * smooth(0.3, 1, run.u); } else this.aim.material.opacity = 0;
      const P = run.path; let k = 0;
      for (let i = 1; i < P.length && k < NSEG; i++) {
        rod(this.trail, k, P[i - 1].p, P[i].p, 0.075); this.trail.setColorAt(k, eCol(P[i - 1].E, _c).multiplyScalar((0.25 + 0.75 * (i / P.length)) * fade)); k++; _q.identity();
      }
      if (!run.done && run.to && k < NSEG && P.length) { rod(this.trail, k, run.from, hp, 0.075); this.trail.setColorAt(k, eCol(run.E, _c).multiplyScalar(fade)); k++; _q.identity(); }
      this.trail.count = k; this.trail.instanceMatrix.needsUpdate = true; if (this.trail.instanceColor) this.trail.instanceColor.needsUpdate = true;
      // ---------------- flashes at each bounce; yellow when the molecule took a fixed amount
      const ev = run.ev; let f = 0, ql = 0;
      for (let i = ev.length - 1; i >= 0 && f < this.fl.length; i--) {
        const e = ev[i], a = t - e.t; if (a > 0.7 || a < 0) continue; const s = this.fl[f++];
        s.visible = true; s.position.copy(e.p); s.scale.setScalar(1 + 4.5 * a); s.material.color.setHex(e.q < 0 ? C.photon : C.warm); s.material.opacity = (e.q !== 0 ? 0.85 : 0.55) * (1 - a / 0.7);
      }
      for (; f < this.fl.length; f++) this.fl[f].visible = false;
      for (let i = ev.length - 1; i >= 0 && ql < this.ql.length; i--) {
        const e = ev[i], a = REDUCED ? 0.5 : t - e.t; if (e.q === 0 || a > 1.6 || a < 0) continue; const l = this.ql[ql++];
        l.visible = true; l.set(`${e.q < 0 ? '−' : '+'}${qTxt(e.q)} eV`, e.q < 0 ? HEX(C.photon) : HEX(C.warm)); l.position.copy(e.p); l.position.y -= 1.0 + 0.5 * a; l.material.opacity = 1 - smooth(1.0, 1.6, a); const lp = l.userData.p; lp.visible = true; fitPill(lp, l); lp.material.opacity = 0.75 * l.material.opacity;
      }
      for (; ql < this.ql.length; ql++) this.ql[ql].visible = this.ql[ql].userData.p.visible = false;
      // ---------------- the chart and the words
      this.updChart(S, t);
      this.caption(S, t);
    },
    updChart(S, t) {
      const A = S.A, P = this.P;
      if (A !== this.A) {
        this.A = A; const nt = A === 1 ? [0, 10, 20, 30, 40] : [0, 50, 100, 150, 200];
        this.xt.forEach((l, i) => { l.set(String(nt[i])); l.position.set(this.X(nt[i]), CB - 0.6, 0); });
        const xi = xiOf(A), nExp = Math.log(E0 / ETH) / xi, pts = [];
        for (let i = 0; i <= 40; i++) { const n = (nExp * i) / 40; pts.push([this.X(n), this.Y(E0 * Math.exp(-n * xi)), 0.02]); }
        setLine(this.theory, pts); this.npts = -1; this.gver = -1;
      }
      if (G.ver !== this.gver) {
        this.gver = G.ver;
        this.gh.forEach((l, i) => {
          const gh = ghosts[i]; l.visible = !!gh; if (!gh) return; const a = l.geometry.attributes.position, n = Math.min(NRUN, gh.pts.length);
          for (let j = 0; j < n; j++) a.setXYZ(j, this.X(j), this.Y(gh.pts[j]), -0.02); a.needsUpdate = true; l.geometry.setDrawRange(0, n); l.geometry.computeBoundingSphere();
        });
      }
      const pts = run.pts, n = Math.min(NRUN, pts.length);
      if (n !== this.npts || run.ver !== this.ver) {
        this.npts = n; this.ver = run.ver; const r = A === 1 ? 0.15 : 0.085, a = new THREE.Vector3(), b = new THREE.Vector3();
        for (let i = 0; i < n; i++) {
          _q.identity(); this.bd.setMatrixAt(i, _m.compose(b.set(this.X(i), this.Y(pts[i]), 0.05), _q, _s.setScalar(r))); this.bd.setColorAt(i, eCol(pts[i], _c).multiplyScalar(1.15));
          if (i > 0) { a.set(this.X(i - 1), this.Y(pts[i - 1]), 0.05); rod(this.rs, i - 1, a, b, r * 0.38); this.rs.setColorAt(i - 1, eCol(pts[i], _c)); }
        }
        this.bd.count = n; this.rs.count = Math.max(0, n - 1); _q.identity();
        [this.bd, this.rs].forEach((m) => { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });
      }
      const last = run.ev[run.ev.length - 1], a = last ? t - last.t : 9;
      this.bglow.position.set(this.X(n - 1), this.Y(pts[n - 1]), 0.1); eCol(pts[n - 1], this.bglow.material.color); this.bglow.material.opacity = REDUCED ? 0.4 : 0.15 + 0.5 * (1 - smooth(0, 0.6, a));
      // the bonds' band (only with hydrogen and the bonds on)
      const bb = A === 1 ? clamp(S.bindV, 0, 1) : 0; this.bandB.material.opacity = 0.09 * bb; this.bandL.visible = this.bandP.visible = bb > 0.02; this.bandL.material.opacity = bb; this.bandP.material.opacity = 0.8 * bb;
      // readouts: the measured and the expected typical bounce (energy shares multiply, so the average is on the log scale)
      const xi = xiOf(A), acc = xiAcc[A], xiM = acc[1] ? acc[0] / acc[1] : null, th = thAcc[A], thM = th.length ? th.reduce((x, y) => x + y, 0) / th.length : null;
      const kept = (x) => Math.exp(-x).toFixed(2);
      this.r1.set(`typical bounce: energy × ${xiM === null ? '…' : kept(xiM)} (theory × ${kept(xi)})${thM ? ` · ${thM.toFixed(0)} bounces to thermal` : ''}`);
      this.r2.set(SMALL ? "typical: the dashed line's step" : 'typical: the average step along the dashed line (energy shares multiply, so the average is taken on this scale)');
    },
    caption(S, t) {
      const key = run.ver * 1000 + run.n + (run.done ? 0.5 : 0); if (key === this.capK || (!REDUCED && S.A !== 1 && t - this.capT < 0.25 && !run.done)) return; this.capT = t; this.capK = key;
      const e = run.ev[run.ev.length - 1]; let txt, col = INK;
      if (run.n === 0) { txt = 'a 2 MeV neutron from fission enters the water'; col = HEX(C.warm); }
      else if (run.done) { txt = `thermal after ${run.nTh} bounces: now kicked up as often as slowed${REDUCED ? '' : ' · next neutron soon'}`; col = HEX(C.cool); }
      else if (e && e.mol && e.q < 0) { txt = `bounce ${e.n}: left ${qTxt(e.q)} eV in the molecule (it ${qVerb(e.q)})`; col = HEX(C.photon); }
      else if (e && e.mol && e.q > 0) { txt = `bounce ${e.n}: the warm molecule handed back ${qTxt(e.q)} eV`; col = HEX(C.warm); }
      else if (e && e.mol) txt = `bounce ${e.n}: hit a whole molecule, 18× heavier: ${fmtE(e.Eb)} → ${fmtE(e.Ea)}`;
      else if (run.nTh >= 0 && e) { txt = `thermal after ${run.nTh} bounces: kicked up as often as slowed (${fmtE(e.Ea)})`; col = HEX(C.cool); }
      else if (e) { const pc = Math.round((100 * e.Ea) / e.Eb); txt = `bounce ${e.n}: ${fmtE(e.Eb)} → ${fmtE(e.Ea)}, kept ${pc}%`; col = e.Ea > ETH ? INK : HEX(C.cool); }
      else txt = '';
      this.cap.set(txt, col);
    },
    tip(hit, S) {
      if (!hit) return ''; const o = hit.object;
      if (o.userData.neutron) return `<b>The neutron: ${fmtE(run.E)}</b><br>Orange while fast, blue once slow. Bounce ${run.n} so far.`;
      if (o.userData.el === 'H') return S.A === 1 ? '<b>A hydrogen nucleus</b><br>About the same mass as the neutron: like billiard balls, each bounce hands it on average half the neutron\'s energy.' : '<b>A hydrogen nucleus</b><br>Not the target in this run: press Hydrogen to aim at these.';
      if (o.userData.el === 'O') return S.A === 16 ? '<b>An oxygen nucleus</b><br>16 times heavier than the neutron: each bounce takes only a little.' : '<b>An oxygen nucleus</b><br>16 times heavier than the neutron. Press Oxygen to aim at these.';
      if (o.userData.chart) {
        const p = this.P.worldToLocal(hit.point.clone()), n = clamp(Math.round(((p.x - CL) / (CR - CL)) * nMaxOf(S.A)), 0, run.pts.length - 1);
        return `<b>After bounce ${n}: ${fmtE(run.pts[n])}</b><br>Each label down the side is a thousand times less energy.`;
      }
      return '';
    },
  };
}
