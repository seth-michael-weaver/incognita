import { THREE, C, HEX, clamp, lerp, smooth, rng, gauss, SMALL, REDUCED, label, dynLabel, glowSprite, ball, dashed, setLine, Sparks } from '../engine.js?v=842dc8ba';
import { TOP, P0, ww, sig3, fmtT, INK, SOFT, put, _m, _q, _s, _v, _c, segs, dashSegs } from './common.js?v=842dc8ba';

// ================================================================ step 2: decay heat after shutdown
// Above: a fuel bundle just taken out of the core, glowing orange with the heat its fission products still release; the
// sparks rising from it are those decays (far too many to show one by one), and both fade as time goes on. Beside it the
// big readout: the share of full power, and the megawatts that means in a 3000 MW reactor. Below, read straight on, the
// Way-Wigner curve on scales that jump by ten at each mark (thin lines up the chart, one per factor of ten in time; dashed lines across):
// the part already lived through is bright, the rest dim, and the orange ball marks "now". Click the chart to jump there.
const X0 = -13, X1 = 13, LT = 8.5, HY = 9, L0 = -6, L1 = -1, NC = 200, TSEG = 340;
const Xl = (lg) => X0 + ((X1 - X0) * lg) / LT;
const Yf = (f) => ((clamp(Math.log10(Math.max(f, 1e-12)), L0 - 0.5, L1 + 0.5) - L0) / (L1 - L0)) * HY;
const NR = SMALL ? 4 : 5, PITCH = 0.74, RODH = 4.4, BX = -10.4, BY = 12.9;
const MARKS = [[1, '1 s'], [60, '1 min'], [3600, '1 h'], [86400, '1 day'], [3.156e7, '1 yr']];
const YLAB = ['0.0001 %', '0.001 %', '0.01 %', '0.1 %', '1 %', '10 %'];
const heatLv = (f) => clamp((Math.log10(f) + 5) / 4, 0, 1);   // the 2D glow's brightness rule
const LS = SMALL ? 1.15 : 1;                                          // small labels a little larger on phones
const HOT = new THREE.Color(C.warm), COLD = new THREE.Color(0x7a1d08);

const heatScene = {
  cam: SMALL ? [[-1.2, 7.9, 36], [-1.2, 7.3, 0]] : [[-1.4, 8.7, 39], [-1.6, 7.6, 0]],
  build(g) {
    this.g = g;
    // ---- the chart: back panel, ×10 lines (both ways), named time marks, labels
    const back = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0 + 0.6, HY + 0.6), new THREE.MeshBasicMaterial({ color: 0x0c1324, transparent: true, opacity: 0.6, depthWrite: false }));
    back.position.set(0, HY / 2, -0.5); g.add(back);
    const dl = [], vl = [], tk = [];
    for (let e = L0 + 1; e <= L1; e++) dl.push(X0, Yf(10 ** e), -0.4, X1, Yf(10 ** e), -0.4);
    for (let k = 1; k <= 8; k++) vl.push(Xl(k), 0, -0.42, Xl(k), HY, -0.42);
    MARKS.forEach(([t]) => tk.push(Xl(Math.log10(t)), 0, 0.3, Xl(Math.log10(t)), -0.42, 0.3));
    g.add(dashSegs(dl, C.soft, 0.3, 0.25, 0.5), segs(vl, C.soft, 0.17), segs(tk, C.soft, 0.75), segs([X0, 0, 0.3, X1, 0, 0.3, X0, 0, 0.3, X0, HY, 0.3], C.soft, 0.6));
    for (let e = L0; e <= L1; e++) g.add(put(label(YLAB[e - L0], { size: 0.72 * LS, anchor: 'right', color: SOFT }), X0 - 0.3, Yf(10 ** e), 0));
    MARKS.forEach(([t, s]) => g.add(put(label(s, { size: 0.74 * LS, anchor: 'center', color: SOFT }), Xl(Math.log10(t)), -0.95, 0.3)));
    g.add(put(label('time after shutdown (each thin line ×10 later) →', { size: 0.82 * LS, anchor: 'right', color: SOFT, weight: 600 }), X1, -2.0, 0.3));
    g.add(put(label('decay heat, as a share of full power (each line ×10)', { size: 0.82 * LS, anchor: 'left', color: SOFT, weight: 600 }), X0 - 3.4, HY + 1.2, 0));
    g.add(put(label('Way–Wigner rule of thumb, after a year at full power', { size: 0.76 * LS, anchor: 'center', color: SOFT, italic: true }), 0, -3.25, 0.3));
    // ---- the curve: a dim tube for all of it, a bright tube for the time already gone by; a glowing fill under it
    const pts = [], cum = [0];
    for (let i = 0; i <= NC; i++) { const lg = (LT * i) / NC; pts.push(new THREE.Vector3(Xl(lg), Yf(ww(10 ** lg)), 0.05)); if (i) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1])); }
    this.cum = cum; const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), tg = new THREE.TubeGeometry(curve, TSEG, 0.1, 8, false);
    g.add(new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: new THREE.Color(C.warm).multiplyScalar(0.45) })));
    this.tubeHot = new THREE.Mesh(new THREE.TubeGeometry(curve, TSEG, 0.15, 8, false), new THREE.MeshBasicMaterial({ color: new THREE.Color(C.warm).multiplyScalar(1.05) })); g.add(this.tubeHot);
    const fill = () => {
      const pos = [], col = [], idx = [], top = new THREE.Color(C.warm).multiplyScalar(0.42), bot = new THREE.Color(C.warm).multiplyScalar(0.03);
      pts.forEach((p) => { pos.push(p.x, p.y, 0, p.x, 0, 0); col.push(top.r, top.g, top.b, bot.r, bot.g, bot.b); });
      for (let i = 0; i < NC; i++) { const a = 2 * i; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); return geo;
    };
    const fmat = (o) => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    g.add(new THREE.Mesh(fill(), fmat(0.3))); this.fillHot = new THREE.Mesh(fill(), fmat(0.95)); this.fillHot.position.z = 0.01; g.add(this.fillHot);
    // ---- "now": a line up through the chart, a dashed line across to the scale, and the orange ball on the curve
    this.now = new THREE.Mesh(new THREE.BoxGeometry(0.05, HY, 0.05), new THREE.MeshBasicMaterial({ color: C.ink, transparent: true, opacity: 0.35, depthWrite: false })); g.add(this.now);
    this.across = dashed([[X0, 0, 0.2], [0, 0, 0.2]], C.warm, 0.3, 0.22, 0.7); g.add(this.across);
    this.ball = ball(C.warm, 0.34, 0.8); this.bglow = glowSprite(C.warm, 2.4, 0.55); g.add(this.ball, this.bglow);
    // a click target over the chart
    this.hit = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0, HY + 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false }));
    this.hit.position.set(0, HY / 2, 0.4); this.hit.userData.chart = true; g.add(this.hit);
    // ---- the fuel bundle: rods between two end plates, heated from inside
    this.bundle = new THREE.Group(); this.bundle.position.set(BX, BY, 0); this.bundle.rotation.set(0.2, 0.55, 0); g.add(this.bundle);
    this.rodMat = new THREE.MeshStandardMaterial({ color: 0x485062, metalness: 0.6, roughness: 0.3, emissive: C.warm, emissiveIntensity: 0.5 });
    const n = NR * NR, rods = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.26, 0.26, RODH, 14), this.rodMat, n), off = ((NR - 1) * PITCH) / 2;
    for (let i = 0; i < n; i++) rods.setMatrixAt(i, _m.compose(_v.set((i % NR) * PITCH - off, RODH / 2 + 0.25, Math.floor(i / NR) * PITCH - off), _q.identity(), _s.set(1, 1, 1)));
    rods.userData.fuel = true; this.bundle.add(rods); this.rods = rods;
    const pg = new THREE.BoxGeometry(NR * PITCH + 0.3, 0.22, NR * PITCH + 0.3), pm = new THREE.MeshStandardMaterial({ color: 0x56607a, metalness: 0.6, roughness: 0.4 });
    const p1 = new THREE.Mesh(pg, pm), p2 = new THREE.Mesh(pg, pm); p1.position.y = 0.11; p2.position.y = RODH + 0.39; this.bundle.add(p1, p2);
    this.heatGlow = glowSprite(C.warm, 8, 0.4); this.heatGlow.position.set(BX, BY + RODH / 2 + 0.3, -1.2); g.add(this.heatGlow);
    this.sparks = new Sparks(g, SMALL ? 110 : 220, 0.075); this.acc = 0; this.r = rng(1414);
    g.add(put(label('the fuel: still heated by its own decays', { size: 0.74 * LS, anchor: 'center', color: SOFT }), BX, BY - 1.05, 0.8));
    // ---- the readout
    const RX = BX + 3.6;
    this.big = put(dynLabel({ size: 1.55, anchor: 'left', color: INK, weight: 600, serif: true }), RX, BY + 3.75, 0.5);
    this.sub = put(dynLabel({ size: 0.84, anchor: 'left', color: SOFT }), RX, BY + 2.25, 0.5);
    g.add(this.big, this.sub);
    this.pickables = [this.hit, this.rods];
  },
  enter(S) { S.set('mode', 'heat'); S.tOut = ''; this.sparks.clear(); this.acc = 0; },
  frame(S, dt) {
    const lg = clamp(Number.isFinite(S.lgt) ? S.lgt : 0, 0, LT), t = 10 ** lg, f = ww(t), lv = heatLv(f);
    // the slider's readout (the 2D chapter writes it from its drawing loop too)
    const ts = fmtT(t); if (ts !== S.tOut) { S.tOut = ts; const o = document.getElementById('pr-tout'); if (o) o.textContent = window.WT && WT.dec ? WT.dec(ts) : ts; }
    S.tShow = t < 60 ? t : t < 3600 ? t / 60 : t < 86400 ? t / 3600 : t / 86400;
    // ---- the curve so far
    const fi = (lg / LT) * NC, i0 = Math.min(NC - 1, Math.floor(fi)), u = fi - i0, len = lerp(this.cum[i0], this.cum[i0 + 1], u) / this.cum[NC];
    this.tubeHot.geometry.setDrawRange(0, Math.round(len * TSEG) * 8 * 6); this.fillHot.geometry.setDrawRange(0, Math.round(fi) * 6);
    const x = Xl(lg), y = Yf(f);
    this.now.position.set(x, HY / 2, 0.15); this.ball.position.set(x, y, 0.2); this.bglow.position.set(x, y, 0.3);
    setLine(this.across, [[X0, y, 0.2], [x, y, 0.2]]);
    // ---- the bundle: its glow and its sparks fade as the decays die away
    this.rodMat.emissive.copy(COLD).lerp(HOT, lv); this.rodMat.emissiveIntensity = 0.03 + 0.62 * Math.pow(lv, 1.8);
    this.heatGlow.material.opacity = 0.05 + 0.4 * lv * lv; this.heatGlow.scale.setScalar(4 + 6 * lv);
    if (!REDUCED && dt > 0) {
      this.bundle.rotation.y += dt * 0.12;
      const rate = (SMALL ? 0.5 : 1) * (0.25 + 70 * lv * lv * lv); this.acc = Math.min(this.acc + dt * rate, 12); const ry = this.bundle.rotation.y, cy = Math.cos(ry), sy = Math.sin(ry), r = this.r, off = ((NR - 1) * PITCH) / 2;
      while (this.acc >= 1) {
        this.acc -= 1; const rx = Math.floor(r() * NR) * PITCH - off + 0.3 * (r() - 0.5), rz = Math.floor(r() * NR) * PITCH - off;
        _v.set(BX + rx * cy + rz * sy, BY + 0.5 + r() * RODH, rz * cy - rx * sy + 0.3);
        this.sparks.spawn(_v, new THREE.Vector3(gauss(r) * 0.35, 1.1 + r() * 1.3, gauss(r) * 0.35), r() < 0.35 ? C.photon : C.warm, 1.1 + r() * 0.9, 0.8 + r() * 0.6, 1.4);
      }
    }
    this.sparks.update(dt);
    // ---- the readout (the 2D chapter's words)
    this.big.set(`${sig3(100 * f)} % of full power`);
    this.sub.set(`≈ ${sig3(P0 * f)} MW in a ${P0} MW reactor · ${fmtT(t)} after shutdown`);
  },
  lgAt(hit) { const p = this.g.worldToLocal(hit.point.clone()); return clamp(((p.x - X0) / (X1 - X0)) * LT, 0, LT); },
  tip(hit) {
    if (!hit) return '';
    if (hit.object.userData.chart) { const t = 10 ** this.lgAt(hit), f = ww(t); return `<b>${fmtT(t)} after shutdown</b><br>${sig3(100 * f)} % of full power, ≈ ${sig3(P0 * f)} MW<br><i>click to go there</i>`; }
    if (hit.object.userData.fuel) return '<b>The fuel</b><br>Its fission products are radioactive: they keep decaying, and every decay releases heat, even with the chain reaction stopped.';
    return '';
  },
  pick(hit, S) { if (hit && hit.object.userData.chart) S.set('lgt', Math.round(this.lgAt(hit) * 100) / 100); },
};

export default heatScene;
