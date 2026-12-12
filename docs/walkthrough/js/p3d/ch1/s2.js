import { THREE, C, HEX, clamp, lerp, smooth, ease, SMALL, REDUCED, label, dynLabel, glowSprite, dashedRing, line, dashed, Sparks, Pool } from '../engine.js?v=1c56e83d';
import { FAINT, INK, SOFT, Sa, Sn, Sp, Z0, put, ringStack, sup } from './common.js?v=1c56e83d';

// ================================================================ step 2: the cost of pulling one out
// The nucleus as a well, seen from the front: height is energy, the dashed line at the rim is "free", and depth below it
// is how tightly a particle is held. Neutrons (left) and protons (right) sit on ledges on the back wall, the top ledge at
// the separation energy. A pull lifts the top particle straight up and out; a glowing orange column grows under it (the
// energy paid). Once it is free, that same column slides sideways, unchanged, into the meter: the meter hangs from the
// same free line with the same MeV scale, so its mark is exactly the climb. On the far right, Sn for every neutron count
// on the same scale: the zigzag, with the isotope you chose lit up (click a dot to choose one).
const DMAX = 18, RW = 7, BRAD = 0.62, SHELF = 2.6, NMIN = 24, NMAX = 38;
const rW = (d) => RW + 1.3 * Math.exp(-d / 1.1) - 1.6 * smooth(DMAX - 3.5, DMAX, d);   // well radius at depth d (MeV)
const TH = [Math.PI + 0.62, Math.PI - 0.62, Math.PI];                                   // back-left neutrons, back-right protons, alpha between
const NAMES = ['neutron', 'proton', 'alpha'], COL = [C.neutron, C.proton, C.alpha];
const MX = 12, SX0 = 19.9, SP = 0.6, sx = (n) => SX0 + (n - NMIN) * SP, XEND = sx(NMAX), XR = SMALL ? MX + 1.6 : XEND;   // phones: no room for the zigzag beside the meter; the caption says it
// one pull: (alpha: gather) -> climb c0..c1 -> escape c1..e1; the paid column slides to the meter x0..x1; next pull at end
const TIM = (k) => { const c0 = k === 2 ? 0.9 : 0.6; return { c0, c1: c0 + 1.5, e1: c0 + 2.3, x0: c0 + 1.75, x1: c0 + 2.65, end: c0 + 4.9 }; };
const wallPt = (d, th, inset, out = new THREE.Vector3()) => { const r = rW(d) - inset; return out.set(r * Math.sin(th), -d, r * Math.cos(th)); };
const slotPt = (j, d, a, out) => { const th = TH[j] + (a ? 1 : -1) * 0.78 / (rW(d) - 1.0); wallPt(d, th, 1.0, out); out.y += BRAD; return out; };
const fmt = (x) => x.toFixed(1);
const M4 = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), SC1 = new THREE.Vector3(1, 1, 1), CC = new THREE.Color();

const pulling = {
  cam: SMALL ? [[6, -5.2, 48.5], [6, -6.6, 0]] : [[10.2, -4, 52], [10.2, -6.4, 0]],
  build(g) {
    // ---- the well: back half solid, front half faint glass, contour rings every 4 MeV
    const pts = [new THREE.Vector2(0.01, -DMAX)];
    for (let i = 0; i <= 90; i++) { const d = DMAX * (1 - i / 90); pts.push(new THREE.Vector2(rW(d), -d)); }
    const shade = (geo, k0, k1) => { const col = [], pa = geo.attributes.position, c0 = new THREE.Color(0x16223e), c1 = new THREE.Color(0x2f56b4), c = new THREE.Color();
      for (let i = 0; i < pa.count; i++) { c.copy(c0).lerp(c1, Math.pow(clamp(-pa.getY(i) / DMAX, 0, 1), 0.8)).multiplyScalar(lerp(k0, k1, 0.5)); col.push(c.r, c.g, c.b); }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return geo; };
    const back = new THREE.Mesh(shade(new THREE.LatheGeometry(pts, 72, Math.PI / 2, Math.PI), 1, 1), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.1, side: THREE.DoubleSide, transparent: true, opacity: 0.92 }));
    const front = new THREE.Mesh(shade(new THREE.LatheGeometry(pts, 72, -Math.PI / 2, Math.PI), 1, 1), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, side: THREE.DoubleSide, transparent: true, opacity: 0.07, depthWrite: false }));
    g.add(back, front); this.well = back;
    g.add(ringStack([4, 8, 12, 16].map((d) => [-d, rW(d) - 0.02, 0.55]).concat([[-DMAX + 0.02, rW(DMAX), 0.35]]), C.cool));
    const floor = glowSprite(C.cool, 14, 0.08); floor.position.set(0, -DMAX + 1, -2); g.add(floor);
    // ---- free: the dashed rim, carried straight across to the meter and the zigzag
    const R0 = rW(0);
    g.add(dashedRing(R0, 0, C.ink, 0.6, 0.45));
    g.add(dashed([[R0, 0, 0], [XR + 0.8, 0, 0]], C.ink, 0.6, 0.45, 0.9));
    g.add(put(label('free: outside the nucleus', { size: 1.15, color: INK, weight: 600 }), -R0, 2.3, 0));
    // the shared MeV grid: faint lines from the well wall to the far right, so every depth reads the same everywhere
    { const p = []; [4, 8, 12, 16].forEach((d) => p.push(rW(d), -d, 0, XR + 0.5, -d, 0));
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: C.cool, transparent: true, opacity: 0.22, depthWrite: false }))); }
    // ---- ledges (one instanced draw) and particles
    this.shelf = new THREE.InstancedMesh(new THREE.BoxGeometry(2.9, 0.14, 1.3), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, emissive: C.cool, emissiveIntensity: 0.18 }), 16);
    this.shelf.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.shelf.setColorAt(0, new THREE.Color()); this.shelf.count = 0; this.shelf.frustumCulled = false; g.add(this.shelf);
    this.balls = new Pool(g, 48, BRAD, true); this.balls.m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -8, 0), 30); this.binfo = [];
    this.ghost = new THREE.Mesh(new THREE.TorusGeometry(BRAD * 0.92, 0.045, 8, 40), new THREE.MeshBasicMaterial({ color: C.neutron, transparent: true, opacity: 0.75 })); g.add(this.ghost);
    this.lGhost = dynLabel({ size: 1.0, color: HEX(C.neutron), anchor: 'center', weight: 600 }).set('no partner'); this.lGhost.material.depthTest = false; g.add(this.lGhost);
    this.lCol = [dynLabel({ size: 1.15, anchor: 'center', color: HEX(C.neutron), weight: 600 }).set('neutrons'), dynLabel({ size: 1.15, anchor: 'center', color: HEX(C.proton), weight: 600 }).set('protons')]; g.add(...this.lCol);
    this.lCol[0].position.set(-3.6, -DMAX - 1.7, 5); this.lCol[1].position.set(3.6, -DMAX - 1.7, 5);
    this.focus = glowSprite(0xffffff, 3.2, 0.4); g.add(this.focus);
    this.flashN = glowSprite(C.neutron, 3.2, 0.0); g.add(this.flashN);
    this.trail = new Sparks(g, 120, 0.11);
    // the column of energy paid: top at y = 0 after the geometry shift, so scale.y is its height in MeV
    const colGeo = new THREE.CylinderGeometry(0.42, 0.42, 1, 24); colGeo.translate(0, -0.5, 0);
    this.bar = new THREE.Mesh(colGeo, new THREE.MeshStandardMaterial({ color: C.warm, emissive: C.warm, emissiveIntensity: 0.7, transparent: true, opacity: 0.9, roughness: 0.4 })); g.add(this.bar);
    this.barCap = glowSprite(C.warm, 2.0, 0.5); g.add(this.barCap);
    // ---- the meter: a glass tube hanging from the free line, ticked in MeV like the well
    const mt = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, DMAX, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0x8fb4ff, transparent: true, opacity: 0.075, side: THREE.DoubleSide, depthWrite: false, roughness: 0.15, metalness: 0.2 }));
    g.add(put(mt, MX, -DMAX / 2, 0)); this.meter = mt;
    g.add(put(new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.06, 8, 40), new THREE.MeshBasicMaterial({ color: C.soft })).rotateX(Math.PI / 2), MX, -DMAX, 0));
    g.add(put(new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.05, 8, 40), new THREE.MeshBasicMaterial({ color: C.ink })).rotateX(Math.PI / 2), MX, 0, 0));
    { const p = []; [0, 4, 8, 12, 16].forEach((d) => p.push(MX - 1.35, -d, 0, MX - 0.95, -d, 0)); const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: C.soft }))); }
    [4, 8, 12, 16].forEach((d) => g.add(put(label(d === 16 ? '16 MeV' : String(d), { size: 1.0, anchor: 'right', color: SOFT }), MX - 1.5, -d, 0)));
    g.add(put(label('the meter:', { size: 1.1, anchor: 'center', color: SOFT }), MX, 3.5, 0), put(label('energy paid', { size: 1.1, anchor: 'center', color: SOFT }), MX, 2.15, 0));
    g.add(put(label('deeper = harder', { size: 1.0, anchor: 'center', color: SOFT }), MX, -DMAX - 1.3, 0), put(label('to remove', { size: 1.0, anchor: 'center', color: SOFT }), MX, -DMAX - 2.5, 0));
    this.fill = new THREE.Mesh(colGeo.clone().scale(0.75 / 0.42, 1, 0.75 / 0.42), new THREE.MeshStandardMaterial({ color: C.warm, emissive: C.warm, emissiveIntensity: 0.55, transparent: true, opacity: 0.9, roughness: 0.4 }));
    this.fill.position.set(MX, 0, 0); this.fill.visible = false; g.add(this.fill); this.last = null;
    this.mk = COL.map((c) => { const m = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.12, 8, 48), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.8 })); m.rotation.x = Math.PI / 2; m.visible = false; g.add(m); return m; });
    this.mkL = COL.map((c) => { const l = dynLabel({ size: 1.05, weight: 600, color: HEX(c) }); l.visible = false; g.add(l); return l; });
    this.land = glowSprite(C.warm, 5, 0); g.add(this.land);
    // ---- the zigzag: Sn for every neutron count, hanging from the same free line on the same scale
    const gMain = g; g = this.strip = new THREE.Group(); gMain.add(g); g.visible = !SMALL;
    const ns = []; for (let n = NMIN; n <= NMAX; n++) ns.push(n);
    const stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.07, 1, 6).translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.13, depthWrite: false }), ns.length);
    const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.28, 16, 12), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, emissive: C.neutron, emissiveIntensity: 0.25 }), ns.length);
    const m4 = new THREE.Matrix4(), cc = new THREE.Color();
    ns.forEach((n, i) => { const s = Sn(Z0, n), ev = n % 2 === 0;
      stems.setMatrixAt(i, m4.makeScale(1, s, 1).setPosition(sx(n), 0, 0)); stems.setColorAt(i, cc.set(C.neutron).multiplyScalar(ev ? 0.75 : 0.45));
      dots.setMatrixAt(i, m4.makeScale(1, 1, 1).setPosition(sx(n), -s, 0)); dots.setColorAt(i, cc.set(C.neutron).multiplyScalar(ev ? 1.0 : 0.6)); });
    dots.computeBoundingSphere(); g.add(stems, dots); this.dots = dots;
    g.add(line(ns.map((n) => [sx(n), -Sn(Z0, n), 0]), C.neutron, 0.8));
    const sxc = (SX0 + XEND) / 2;
    g.add(put(label('Sₙ, the neutron cost,', { size: 1.1, anchor: 'center', color: SOFT }), sxc, 3.5, 0), put(label('for each neutron count', { size: 1.1, anchor: 'center', color: SOFT }), sxc, 2.15, 0));
    this.lEnd = [put(label(String(NMIN), { size: 0.95, anchor: 'center', color: FAINT }), sx(NMIN), 0.9, 0), put(label(String(NMAX), { size: 0.95, anchor: 'center', color: FAINT }), sx(NMAX), 0.9, 0)]; g.add(...this.lEnd);
    g.add(put(label('high dots: odd count, last one alone', { size: 0.95, anchor: 'center', color: SOFT }), sxc, -DMAX - 1.3, 0), put(label('low dots: even count, last one paired', { size: 0.95, anchor: 'center', color: SOFT }), sxc, -DMAX - 2.5, 0));
    this.cur = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 16), new THREE.MeshStandardMaterial({ color: C.neutron, emissive: C.neutron, emissiveIntensity: 0.9, roughness: 0.3 })); g.add(this.cur);
    this.curStem = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 1, 10).translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ color: C.neutron })); g.add(this.curStem);
    this.curGlow = glowSprite(C.neutron, 2.0, 0.4); g.add(this.curGlow);
    this.lCurN = dynLabel({ size: 1.1, anchor: 'center', color: INK, weight: 700 }); this.lCurV = dynLabel({ size: 0.95, anchor: 'left', color: HEX(C.neutron), weight: 700 }); this.lCurVL = dynLabel({ size: 0.95, anchor: 'right', color: HEX(C.neutron), weight: 700 }); g.add(this.lCurN, this.lCurV, this.lCurVL);
    g = gMain;
    // ---- the running caption
    this.cap = put(dynLabel({ size: SMALL ? 1.2 : 1.6, weight: 600, anchor: 'center', serif: true, color: INK }), SMALL ? 6 : 10, 7.9, 0);
    this.sub = put(dynLabel({ size: SMALL ? 0.95 : 1.1, anchor: 'center', color: SOFT }), SMALL ? 6 : 10, 6.2, 0); g.add(this.cap, this.sub);
    this.pickables = SMALL ? [this.balls.m, this.meter] : [this.dots, this.balls.m, this.meter];
    this.dep = null; this.nf = null; this.lastN = null; this.nMsg = false; this.nT = -100; this.seenT0 = null; this._p = new THREE.Vector3(); this._q = new THREE.Vector3();
  },
  enter(S) { S.pullK = 0; S.pullT0 = S.time; this.lastN = Math.round(S.N); this.nMsg = false; },
  frame(S, dt) {
    const N = clamp(Math.round(S.N), NMIN, NMAX), A = Z0 + N, cost = [Sn(Z0, N), Sp(Z0, N), Math.max(0.3, Sa(Z0, N))];
    let t = S.time - S.pullT0;
    if (t > TIM(S.pullK).end) { S.pullK = (S.pullK + 1) % 3; S.pullT0 = S.time; t = 0; }
    const k = clamp(S.pullK | 0, 0, 2), T = TIM(k);
    if (REDUCED) t = T.x1 + 0.4;   // still pictures: show each pull already done and recorded
    if (S.pullT0 !== this.seenT0) { this.seenT0 = S.pullT0; this.nMsg = false; }
    if (N !== this.lastN) { if (this.lastN !== null) { this.nMsg = true; this.nT = S.time; } this.lastN = N; }
    // depths follow the slider in about a quarter of a second
    const a = dt > 0 ? 1 - Math.exp(-14 * dt) : 1;
    if (!this.dep) this.dep = cost.slice();
    for (let j = 0; j < 3; j++) this.dep[j] += (cost[j] - this.dep[j]) * a;
    const dep = this.dep, d0 = dep[k], P = this._p, bob = (i) => 0.05 * Math.sin(S.time * 2.1 + i * 1.7);
    // ---- ledges and the particles on them
    const m4 = M4, q4 = Q4, sc = SC1, cc = CC;
    this.balls.begin(); this.binfo.length = 0; let si = 0;
    const addB = (x, y, z, col, size, bright, info) => { if (size > 0.001 && this.balls.k < this.balls.n) this.binfo[this.balls.k] = info; this.balls.add(x, y, z, col, size, bright); };
    const restore = smooth(T.end - 1.1, T.end - 0.6, t);   // a fresh nucleus for the next pull
    const gathered = [];
    this.ghost.visible = this.lGhost.visible = false;
    for (let j = 0; j < 2; j++) {
      const slots = [];
      for (let s = 0; s < 7; s++) {
        const d = dep[j] + s * SHELF; if (d > DMAX - 0.25) break;
        const al = 1 - 0.55 * smooth(DMAX - 5, DMAX - 0.6, d), th = TH[j];
        wallPt(d, th, 1.0, P); q4.setFromAxisAngle(this._q.set(0, 1, 0), th);
        this.shelf.setMatrixAt(si, m4.compose(P.set(P.x, -d - 0.07, P.z), q4, sc)); this.shelf.setColorAt(si, cc.setHex(0x9fb3dc).multiplyScalar(0.55 + 0.45 * al)); si++;
        for (let aa = 0; aa < 2; aa++) {
          if (j === 0 && s === 0 && aa === 1 && N % 2 === 1) { slotPt(0, d, 1, P); this.ghost.position.copy(P); this.ghost.visible = true; this.lGhost.position.set(P.x * 0.8 + 0.4, P.y + 1.3, P.z * 0.6); this.lGhost.visible = true; continue; }
          slots.push({ s, aa, d, al });
        }
      }
      const nPull = k === j ? 1 : k === 2 ? 2 : 0;
      slots.forEach((sl, i) => {
        slotPt(j, sl.d, sl.aa, P);
        if (i < nPull) { gathered.push({ j, x: P.x, y: P.y, z: P.z }); if (restore > 0) addB(P.x, P.y, P.z, COL[j], restore, sl.al, j); return; }
        addB(P.x, P.y + bob(j * 7 + i), P.z, COL[j], 1, sl.al, j);
      });
    }
    this.shelf.count = si; this.shelf.instanceMatrix.needsUpdate = true; this.shelf.instanceColor.needsUpdate = true;
    // ---- the particle being pulled: (alpha: four gather) -> straight up the wall -> over the rim and away
    const s = ease(clamp((t - T.c0) / (T.c1 - T.c0), 0, 1)), esc = smooth(T.c1, T.e1, t);
    let base;
    if (k === 2) base = wallPt(dep[2], Math.PI, 1.6, new THREE.Vector3()); else { base = slotPt(k, dep[k], 0, new THREE.Vector3()); base.y -= BRAD; }
    const outv = new THREE.Vector3(Math.sin(TH[k]), 0, Math.cos(TH[k])), yBot = -d0 * (1 - s);
    const cx = base.x + outv.x * esc * 2.2, cz = base.z + outv.z * esc * 2.2, fade = 1 - esc;
    let cy = yBot + esc * 1.4;
    if (t < T.e1) {
      if (k === 2) {
        const gg = ease(smooth(0.1, T.c0, t)), offs = [[-0.56, 0.56], [0.56, 1.68], [0.56, 0.56], [-0.56, 1.68]];   // n, n, p, p in a 2x2 block
        const order = [gathered.filter((q) => q.j === 0), gathered.filter((q) => q.j === 1)];
        [order[0][0], order[0][1], order[1][0], order[1][1]].forEach((q, i) => { if (!q) return;
          const tx = cx + offs[i][0] * fade, ty = cy + offs[i][1] * fade + (1 - fade) * 0.6;
          addB(lerp(q.x, tx, gg), lerp(q.y, ty, gg), lerp(q.z, cz + 0.3, gg), COL[q.j], Math.max(0.01, fade), 1.15, 2); });
        cy += 1.1;
      } else { const pulse = t < T.c0 ? 1 + 0.12 * Math.sin(t * 14) : 1.08; cy += BRAD; addB(cx, cy, cz, COL[k], Math.max(0.01, pulse * fade), 1.2, k); }
    }
    this.focus.visible = t < T.e1; this.focus.position.set(cx, cy, cz + 0.6); this.focus.material.color.setHex(COL[k]); this.focus.material.opacity = 0.42 * fade * (t < T.c0 ? smooth(0, T.c0, t) : 1);
    // crossing the free line: a burst in the particle's colour, so the moment it is free is unmistakable
    if (dt > 0 && this.prevT0 === S.pullT0 && this.prevT < T.c1 && t >= T.c1) for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2;
      this.trail.spawn(this._q.set(cx, cy, cz + 0.4), new THREE.Vector3(Math.cos(a) * 3.2, Math.sin(a) * 2.2 + 1.2, 0.6), COL[k], 0.9, 1.5, 2.0); }
    this.prevT = t; this.prevT0 = S.pullT0;
    if (dt > 0 && t > T.c0 && t < T.c1) this.trail.spawn(this._q.set(cx + (Math.random() - 0.5) * 0.5, cy - 0.5, cz + 0.4), new THREE.Vector3((Math.random() - 0.5) * 0.4, -0.6, 0.2), C.warm, 0.8, 0.9, 1.6);
    this.trail.update(dt); this.balls.end();
    // ---- the paid column: grows under the climb, then slides, unchanged, into the meter
    const xf = ease(smooth(T.x0, T.x1, t)), paid = d0 * s;
    this.bar.visible = this.barCap.visible = t > T.c0 && t < T.x1 && paid > 0.02;
    if (this.bar.visible) { const bx = lerp(base.x, MX, xf), bz = lerp(base.z, 0, xf), top = t < T.c1 ? yBot : 0;
      this.bar.position.set(bx, top, bz); this.bar.scale.y = Math.max(1e-3, paid); this.barCap.position.set(bx, top, bz); this.barCap.material.opacity = 0.55 * (1 - xf); }
    if (t >= T.x1 && (!this.last || this.last.t0 !== S.pullT0)) { S.marks[k] = cost[k]; this.last = { k, v: cost[k], t0: S.pullT0 }; }   // recorded once per pull
    this.fill.visible = !!this.last;
    // the previous pull's fill fades out as the next climb starts, so the meter never shows two stories at once
    if (this.last) { const old = this.last.t0 !== S.pullT0, op = old ? 0.9 * (1 - smooth(0, T.c0 + 0.2, t)) : 0.9;
      this.fill.scale.y = Math.max(1e-3, this.last.v); this.fill.material.opacity = op; this.fill.visible = op > 0.01; }
    const lt = t - T.x1; this.land.visible = lt > 0 && lt < 0.9; if (this.land.visible) { this.land.position.set(MX, -cost[k], 0.5); this.land.material.opacity = 0.55 * (1 - lt / 0.9); }
    // marks: one ring per particle, labels nudged apart so they never collide
    const marks = [0, 1, 2].filter((i) => S.marks[i] !== null && S.marks[i] !== undefined).map((i) => ({ i, y: -S.marks[i] }));
    marks.sort((p, q) => q.y - p.y); marks.forEach((m, j) => { m.ly = j && marks[j - 1].ly - m.y < 1.3 ? marks[j - 1].ly - 1.3 : m.y; });
    for (let i = 0; i < 3; i++) this.mk[i].visible = this.mkL[i].visible = false;
    marks.forEach((m) => { const pop = m.i === k && lt > 0 && lt < 0.5 ? 1 + 0.35 * Math.sin((Math.PI * lt) / 0.5) : 1;
      this.mk[m.i].visible = this.mkL[m.i].visible = true; this.mk[m.i].position.set(MX, m.y, 0); this.mk[m.i].scale.setScalar(pop);
      this.mkL[m.i].set(`${NAMES[m.i]} ${fmt(S.marks[m.i])}`).position.set(MX + 1.55, m.ly, 0); });
    // ---- the zigzag's lit dot follows the slider along the line
    if (this.nf === null) this.nf = N; this.nf += (N - this.nf) * a;
    const n0 = clamp(Math.floor(this.nf), NMIN, NMAX), n1 = Math.min(NMAX, n0 + 1), fr = this.nf - n0, yc = -lerp(Sn(Z0, n0), Sn(Z0, n1), fr), xc = sx(this.nf);
    this.cur.position.set(xc, yc, 0); this.curGlow.position.set(xc, yc, 0.3); this.curStem.position.set(xc, 0, 0); this.curStem.scale.y = Math.max(1e-3, -yc);
    this.lCurN.set(String(N)).position.set(xc, 0.9, 0); { const odd = N % 2 === 1, lv = odd ? this.lCurVL : this.lCurV; this.lCurV.visible = !odd; this.lCurVL.visible = odd;
      lv.set(`${fmt(cost[0])} MeV`).position.set(xc + (odd ? -0.45 : 0.45), yc + 0.62, 0.4); }
    this.lEnd[0].visible = N - NMIN > 2; this.lEnd[1].visible = NMAX - N > 2;
    // a change of neutron count: flash the top neutron and the zigzag dot, and say what changed
    const nAge = S.time - this.nT, showN = this.nMsg && (REDUCED || nAge < 2.8);
    const fl = this.nMsg && !REDUCED && nAge < 0.9 ? 1 - nAge / 0.9 : 0;
    this.flashN.visible = fl > 0; if (fl > 0) { slotPt(0, dep[0], 0, P); this.flashN.position.set(P.x, P.y, P.z + 0.6); this.flashN.material.opacity = 0.7 * fl; }
    this.curGlow.material.opacity = 0.35 + 0.5 * fl;
    // ---- caption
    const nm = NAMES[k], an = k === 2 ? 'an alpha' : 'a ' + nm, An = k === 2 ? 'An alpha' : 'A ' + nm, iso = `${sup(A)}Fe: 26 protons, ${N} neutrons`;
    if (showN) {
      const odd = N % 2 === 1;
      this.cap.set(odd ? `${N} neutrons: the top one has no partner` : `${N} neutrons: the top two are a pair`, HEX(C.neutron));
      this.sub.set(`so the last neutron is held by ${odd ? 'only ' : ''}${fmt(cost[0])} MeV`);
    } else if (t < T.c0) { this.cap.set(k === 2 ? 'Two protons and two neutrons team up as an alpha' : `The top ${nm} sits ${fmt(d0)} MeV down`, HEX(COL[k])); this.sub.set(k === 2 ? 'teaming up gives back energy, so the alpha starts higher' : iso); }
    else if (t < T.c1) { this.cap.set(`Pulling ${an} out: ${fmt(paid)} MeV paid`, HEX(COL[k])); this.sub.set(iso); }
    else if (t < T.x1 + 0.2) { this.cap.set(`Free! ${An} costs ${fmt(cost[k])} MeV`, HEX(COL[k])); this.sub.set('the same climb goes on the meter, same scale'); }
    else { const v = this.last && this.last.t0 === S.pullT0 ? this.last.v : cost[k]; this.cap.set(`Free! ${An} costs ${fmt(v)} MeV`, HEX(COL[k])); this.sub.set(iso); }
  },
  tip(hit, S) {
    if (!hit) return '';
    const N = clamp(Math.round(S.N), NMIN, NMAX);
    if (hit.object === this.dots && hit.instanceId != null) { const n = NMIN + hit.instanceId;
      return `<b>${sup(Z0 + n)}Fe</b>, ${n} neutrons (${n % 2 ? 'odd' : 'even'}): the last neutron costs <b>${fmt(Sn(Z0, n))} MeV</b>${n === N ? '' : '. Click to choose it.'}`; }
    if (hit.object === this.balls.m && hit.instanceId != null) { const j = this.binfo[hit.instanceId];
      if (j === 0) return `A neutron. The top one costs <b>${fmt(Sn(Z0, N))} MeV</b> to pull out`;
      if (j === 1) return `A proton. The top one costs <b>${fmt(Sp(Z0, N))} MeV</b> to pull out`;
      if (j === 2) return `Two protons and two neutrons: an alpha, <b>${fmt(Math.max(0.3, Sa(Z0, N)))} MeV</b> to pull out`; return ''; }
    if (hit.object === this.meter) return 'The meter: the energy each pull cost, in MeV, on the same scale as the well';
    return '';
  },
  pick(hit, S) { if (hit && hit.object === this.dots && hit.instanceId != null) S.to('N', NMIN + hit.instanceId, true); },
};

export default pulling;
