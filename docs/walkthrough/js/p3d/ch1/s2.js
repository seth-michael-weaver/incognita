import { THREE, C, HEX, clamp, lerp, smooth, TAU, rng, gauss, SMALL, label, dynLabel, glowSprite, hazeColumn, fresnelBall, ball, hoop, dashedRing, line, dashed, setLine, arrow, Sparks, Pool, Photons, packNucleons, protonSet, nucleonMesh, ui } from '../engine.js';
import { BR, ECONT, FAINT, FNB, FSWEEP, FT, INK, LV, SN_SHOW, SOFT, Sa, Sn, Sp, Z0, _c, _m, _q, _s, _v, bind, buildFT, fCatch, fE, fNear, fingerLoad, fmtMag, fmtTime, put, ringStack, sup, weisskopf } from './common.js';

// ================================================================ step 2: the cost of pulling one out
// The nucleus as a funnel: depth is how tightly a particle is held. Neutrons and protons sit on ledges up its wall; a pull
// rolls the top one up the wall and over the rim (the dashed "free" ring). The meter, on the same scale, records the climb.
const PULL_DUR = 3.0, PULL_GAP = 3.8, DMAX = 17, K2 = 1.05, HW = 13, BRAD = 0.62;
const rAt = (d) => HW * 1.18 * (0.8 + 0.06 * Math.log(DMAX / clamp(d, 0.05, DMAX - 0.05) - 1));
const THW = [Math.PI - 0.1, 0.1];   // where the ledges are: neutrons back-left, protons back-right
function onWall(d, th, inset = 0.95) {
  const r = d > 0.05 ? rAt(d) - inset : rAt(0.05) - inset + (0.05 - d) * 1.6;
  return new THREE.Vector3(r * Math.cos(th), -d * K2 + BRAD, r * Math.sin(th));
}
const pulling = {
  cam: [[0, 11, 54], [3, -8.5, 0]],
  build(g) {
    const pts = []; for (let i = 0; i <= 120; i++) { const v = i / 120, f = 1 / (1 + Math.exp((v - 0.8) / 0.06)); pts.push(new THREE.Vector2(Math.max(0.01, v * HW * 1.18), -f * DMAX * K2)); }
    pts.push(new THREE.Vector2(HW * 1.55, 0));
    const lathe = new THREE.LatheGeometry(pts, 128), col = [], pa = lathe.attributes.position;
    for (let i = 0; i < pa.count; i++) { const d = -pa.getY(i) / (DMAX * K2); _c.setHex(0x1c2a48).lerp(new THREE.Color(0x3f66c0), d); col.push(_c.r, _c.g, _c.b); }
    lathe.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.add(new THREE.Mesh(lathe, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false, roughness: 0.6 })));
    // depth contours every 4 MeV, labelled on the front wall
    g.add(ringStack([4, 8, 12, 16].map((d) => [-d * K2, rAt(d), 0.5]), C.cool));
    [4, 8, 12, 16].forEach((d) => g.add(put(label(`${d} MeV`, { size: 0.7, anchor: 'center', color: '#6f8fc8' }), 0, -d * K2 + 0.5, rAt(d) + 0.3)));
    g.add(dashedRing(HW * 1.34, 0.05, C.ink, 0.7, 0.5)); g.add(put(label('free: outside the nucleus', { size: 0.95, color: SOFT }), -HW * 1.34, 1.1, 6));
    this.shelf = []; const sg = new THREE.BoxGeometry(2.7, 0.14, 1.3);
    for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: 0xc9d3e6, emissive: C.cool, emissiveIntensity: 0.25, transparent: true, roughness: 0.5 })); g.add(m); this.shelf.push(m); }
    this.balls = new Pool(g, 40, BRAD, true); this.glow = glowSprite(C.warm, 5, 0.6); g.add(this.glow); this.trail = new Sparks(g, 220, 0.14);
    this.lCol = [dynLabel({ size: 0.95, anchor: 'center', color: HEX(C.neutron), weight: 600 }), dynLabel({ size: 0.95, anchor: 'center', color: HEX(C.proton), weight: 600 })]; this.lCol[0].set('neutrons'); this.lCol[1].set('protons'); g.add(...this.lCol);
    this.lAlpha = dynLabel({ size: 0.85, anchor: 'center', color: HEX(C.alpha) }).set('an alpha forms from the top pairs'); g.add(this.lAlpha);
    // the meter: same scale as the funnel, so each mark is exactly the climb
    const mx = (this.mx = HW * 1.42), mz = (this.mz = 11), mh = DMAX * K2;
    g.add(put(new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, mh, 32, 1, true), new THREE.MeshStandardMaterial({ color: C.soft, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false })), mx, -mh / 2, mz));
    g.add(put(new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.05, 8, 48), new THREE.MeshBasicMaterial({ color: C.soft })).rotateX(Math.PI / 2), mx, -mh, mz));
    const fg = new THREE.CylinderGeometry(0.95, 0.95, 1, 32); fg.translate(0, 0.5, 0);
    this.fill = put(new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ color: C.warm, emissive: C.warm, emissiveIntensity: 0.6, transparent: true, opacity: 0.92 })), mx, -mh, mz); g.add(this.fill);
    this.mk = [C.neutron, C.proton, C.alpha].map((c) => { const m = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.11, 8, 48), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.9 })); m.rotation.x = Math.PI / 2; m.visible = false; g.add(m); return m; });
    this.mkL = [C.neutron, C.proton, C.alpha].map((c) => { const l = dynLabel({ size: 0.95, weight: 600, color: HEX(c) }); l.visible = false; g.add(l); return l; });
    g.add(put(label('energy to pull', { size: 0.9, anchor: 'center', color: SOFT }), mx, 2.9, mz), put(label('each one out (MeV)', { size: 0.9, anchor: 'center', color: SOFT }), mx, 1.8, mz));
    g.add(put(label('higher mark =', { size: 0.8, anchor: 'center', color: FAINT }), mx, -mh - 1.3, mz), put(label('harder to remove', { size: 0.8, anchor: 'center', color: FAINT }), mx, -mh - 2.2, mz));
    this.title = put(dynLabel({ size: 1.4, weight: 600, anchor: 'center', serif: true, color: INK }), 0, 7.5, -4); g.add(this.title);
  },
  frame(S, dt) {
    const N = Math.round(S.N), A = Z0 + N, costs = [Sn(Z0, N), Sp(Z0, N), Math.max(0.3, Sa(Z0, N))];
    let u = (S.time - S.pullT0) / PULL_DUR;
    if (S.time - S.pullT0 > PULL_GAP) { S.pullK = (S.pullK + 1) % 3; S.pullT0 = S.time; u = 0; }
    const k = S.pullK, prog = smooth(0.12, 0.7, u), cols = [[THW[0], costs[0], C.neutron], [THW[1], costs[1], C.proton]];
    this.balls.begin(); let si = 0; const dth = 0.058;
    cols.forEach(([th, top, col], j) => {
      let lowest = top;
      for (let s = 0; s < 6; s++) {
        const d = top + s * 2.6; if (d > DMAX - 0.5) break; lowest = d; const al = 1 - smooth(DMAX - 4, DMAX, d), sh = this.shelf[si++], c = onWall(d, th, 1.0);
        sh.visible = true; sh.position.set(c.x, c.y - BRAD - 0.07, c.z); sh.rotation.y = -(th + Math.PI / 2); sh.material.opacity = 0.9 * al;
        const pulled = s === 0 && ((k === j && u < 1.05) || k === 2), two = !(j === 0 && s === 0 && N % 2 === 1), a = onWall(d, th - dth), b = onWall(d, th + dth);
        if (!(pulled && k === j)) this.balls.add(a.x, a.y, a.z, col, 1, al);
        if ((two && !(pulled && k === 2)) || (two && k === 2 && u > 1.05)) this.balls.add(b.x, b.y, b.z, col, 1, al);
      }
      const lp = onWall(Math.min(lowest + 2.2, DMAX - 0.3), th, 2.5); this.lCol[j].position.copy(lp);
    });
    while (si < 12) this.shelf[si++].visible = false;
    // the particle being pulled rolls up the wall, over the rim and away
    const th = k === 2 ? (THW[0] + THW[1]) / 2 : THW[k] - (k === 0 ? dth : -dth), d = lerp(costs[k], -2.4, prog) - smooth(0.75, 1, u) * 1.5, fade = 1 - smooth(0.9, 1.05, u);
    const P = onWall(d, k === 2 ? THW[1] - dth : th), on = u < 1.05 && prog > 0.001;
    this.glow.visible = on && prog < 1; this.glow.position.copy(P);
    if (u < 1.05) {
      if (k === 2) [[-1, -1, C.neutron], [1, -1, C.proton], [-1, 1, C.proton], [1, 1, C.neutron]].forEach(([dx, dy, c]) => this.balls.add(P.x + dx * BRAD * 0.85 * fade, P.y + dy * BRAD * 0.85 * fade, P.z, c, Math.max(0.01, fade), 1));
      else this.balls.add(P.x, P.y, P.z, k === 0 ? C.neutron : C.proton, Math.max(0.01, 1.1 * fade), 1);
      if (on && prog < 1) this.trail.spawn(P, new THREE.Vector3(0, 0.4, 0), C.warm, 0.8, 1, 2.2);
    }
    this.balls.end(); this.trail.update(dt);
    this.lAlpha.visible = k === 2 && u < 0.25; this.lAlpha.position.copy(onWall(costs[2] - 1.6, (THW[0] + THW[1]) / 2, 1.5));
    this.fill.scale.y = Math.max(1e-3, costs[k] * prog * K2);
    if (u >= 0.7) S.marks[k] = costs[k];
    const names = ['neutron', 'proton', 'alpha'], marks = [0, 1, 2].filter((i) => S.marks[i] !== null).map((i) => ({ i, y: -DMAX * K2 + S.marks[i] * K2 }));
    marks.sort((a, b) => a.y - b.y); marks.forEach((m, j) => { m.ly = j && m.y - marks[j - 1].ly < 1.1 ? marks[j - 1].ly + 1.1 : m.y; });
    [0, 1, 2].forEach((i) => { this.mk[i].visible = this.mkL[i].visible = false; });
    marks.forEach((m) => { this.mk[m.i].visible = this.mkL[m.i].visible = true; this.mk[m.i].position.set(this.mx, m.y, this.mz); this.mkL[m.i].set(`${names[m.i]} ${S.marks[m.i].toFixed(1)}`).position.set(this.mx + 2.1, m.ly, this.mz); });
    this.title.set(u < 1 ? `pulling out ${names[k] === 'alpha' ? 'an alpha' : 'a ' + names[k]}: ${(costs[k] * prog).toFixed(1)} MeV paid` : `${sup(A)}Fe`, u < 1 ? HEX([C.neutron, C.proton, C.alpha][k]) : INK);
  },
};

export default pulling;
