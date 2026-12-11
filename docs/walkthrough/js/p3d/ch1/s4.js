import { THREE, C, HEX, clamp, lerp, ease, smooth, TAU, rng, SMALL, REDUCED, label, dynLabel, glowSprite, Pool, Photons, arrow, hoop } from '../engine.js?v=25825f42';
import { INK, SOFT, FAINT, _c, _m, _q, _s, _v, fmtTime, put, sup, weisskopf } from './common.js?v=25825f42';

// ================================================================ step 4: a level with no easy way down
// Three things, side by side, read left to right:
//   * 64 excited nuclei (orange) on a glass shelf, the level, raised above the floor (the ground state) by the photon energy.
//     Each waits a random time, then flashes, drops to the floor and a photon (yellow) flies out.
//   * above them, a live chart: how many are still up, against time counted in half-lives. Orange: these 64; blue: the
//     average (64, 32, 16, 8 ...). At 1, 2 and 3 half-lives the real count is pinned on the chart.
//   * on the right, a glass tube: the real half-life on a log scale (femtoseconds at the bottom, a billion years at the top);
//     above 1 second is the isomer zone. Changing the spin change makes the bead jump many tens of decades, and says by how much.
// Waiting times are drawn in half-lives (each nucleus gets a fixed fate u = -log2(1-r)), and the clock that counts half-lives
// runs at a slowed, log-scaled pace, so a slider change speeds or slows the same 64 fates without reshuffling them
// (decay has no memory, so this is exact).
const POP = 64, UMAX = 5, GAP = 1.42, CW = 12, CH = 7, MX = SMALL ? 12.6 : 11.6, MH = 18, LG0 = -16, LG1 = 20, A56 = 56;
const halfOf = (dJ, Eg) => Math.LN2 / weisskopf(dJ, Eg, A56);
// seconds on screen for one half-life: 0.3 s for the fastest, ~3.5 s at the start (dJ 2, 0.3 MeV), minutes for dJ 4 and 5
const visHalf = (half) => clamp(0.4 * Math.pow(10, 0.13 * (Math.log10(Math.max(half, 1e-30)) + 15)), 0.3, 1e5);
// on phones the labels are bigger and sit on two lines each, so the lowest shelf stays higher
// (top shelf kept clear of the chart's time axis above it)
const shelfY = (Eg) => (SMALL ? 3.6 : 2.6) + (SMALL ? 3.6 : 4.8) * clamp(Eg / 1.5, 0, 1);
const meterY = (half) => MH * clamp((Math.log10(Math.max(half, 1e-30)) - LG0) / (LG1 - LG0), 0, 1);
// common.js's fmtTime rounds below 1 femtosecond to "0 femtoseconds" (dJ 1 at high energy is ~0.1 fs): keep 2 digits there
const fmtHalf = (s) => (s < 9.5e-15 ? +(s * 1e15).toPrecision(2) + ' femtoseconds' : fmtTime(s).replace(/\^(\d+)/, (_, d) => sup(d)));
const fmtShown = (s) => (s < 10 ? s.toFixed(1) + ' s' : s < 90 ? Math.round(s) + ' s' : s < 5400 ? Math.round(s / 60) + ' minutes' : Math.round(s / 3600) + ' hours');
const fmtX = (r) => (r < 1000 ? String(Math.round(r)) : r < 1e6 ? Math.round(r / 1e3) + ' thousand' : r < 1e9 ? Math.round(r / 1e6) + ' million' : r < 1e12 ? Math.round(r / 1e9) + ' billion' : '10' + sup(Math.round(Math.log10(r))));
const TICKS = [[-15, 'femtosecond'], [-9, 'nanosecond'], [-3, 'millisecond'], [0, '1 second'], [Math.log10(3.156e7), '1 year'], [Math.log10(3.156e16), '1 billion years']];
const _e = new THREE.Euler(), WARM = HEX(C.warm), PHOT = HEX(C.photon), COOL = HEX(C.cool), DOWN = 0x56617c;

const isomer = {
  cam: SMALL ? [[5.6, 28.6, 34.6], [5.6, 9.9, 0]] : [[2.6, 27, 33], [2.6, 9.3, 0]],
  build(g) {
    this.t = 0; this.r = rng(127); // a typical first draw (33, 16, 7 left after 1, 2, 3 half-lives); later runs differ this.u = 0; this.k = 0; this.phase = 'rise'; this.pop = null; this.marks = [null, null, null, null];
    const W = GAP * 8 + 0.5;
    // ---- the floor (ground state) and the glass shelf (the level)
    const floor = put(new THREE.Mesh(new THREE.BoxGeometry(W, 0.2, W), new THREE.MeshStandardMaterial({ color: 0x1a2234, roughness: 0.75, emissive: 0x0a0f1c })), 0, -0.1, 0);
    const fEdge = put(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(W, 0.2, W)), new THREE.LineBasicMaterial({ color: 0x3a4a68 })), 0, -0.1, 0);
    this.shelf = new THREE.Group();
    this.shelf.add(new THREE.Mesh(new THREE.BoxGeometry(W, 0.1, W), new THREE.MeshStandardMaterial({ color: C.warm, emissive: C.warm, emissiveIntensity: 0.15, transparent: true, opacity: 0.09, roughness: 0.15, depthWrite: false })));
    this.shelf.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(W, 0.1, W)), new THREE.LineBasicMaterial({ color: C.warm, transparent: true, opacity: 0.85 })));
    g.add(floor, fEdge, this.shelf);
    // ---- the level diagram on the left: names, and the drop with its spin change and photon energy
    const lx = -W / 2 - 0.7, lz = W / 2; this.lx = lx; this.lz = lz;
    // one line each on a desktop; two lines each on a phone (the second line of each is hidden on a desktop)
    this.lLevel = dynLabel({ size: 0.95, anchor: 'right', color: WARM, weight: 600 }); this.lLevel2 = dynLabel({ size: 0.85, anchor: 'right', color: WARM });
    this.lGround = put(label(SMALL ? 'ground' : 'ground · spin 1/2', { size: 0.9, anchor: 'right', color: INK, weight: 600 }), lx, SMALL ? 0.55 : 0.15, lz);
    this.lGround2 = put(label('spin 1/2', { size: 0.85, anchor: 'right', color: INK }), lx, -0.55, lz);
    this.ar = arrow(C.photon, 0.09); this.lDJ = dynLabel({ size: 0.9, anchor: 'right', color: PHOT, weight: 600 }); this.lDJ2 = dynLabel({ size: 0.85, anchor: 'right', color: PHOT });
    this.lLevel2.visible = this.lGround2.visible = this.lDJ2.visible = SMALL;
    g.add(this.lLevel, this.lLevel2, this.lGround, this.lGround2, this.ar, this.lDJ, this.lDJ2);
    // ---- the 64 nuclei, each with a spinning ring (faster for a bigger spin)
    this.nuc = new Pool(g, POP, 0.56, true);
    this.rings = new THREE.InstancedMesh(new THREE.TorusGeometry(0.66, 0.032, 6, 40), new THREE.MeshBasicMaterial({ color: 0xffffff }), POP);
    this.rings.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.rings.setColorAt(0, _c.set(0xffffff)); this.rings.frustumCulled = false; g.add(this.rings);
    this.tilt = Array.from({ length: POP }, (_, i) => [0.55 + 0.25 * Math.sin(i * 2.1), 0.25 * Math.cos(i * 1.3)]);
    this.ang = new Float32Array(POP).map((_, i) => i * 0.7);
    this.ph = new Photons(g, POP);
    // ---- the chart: still excited against time in half-lives, tilted to face the camera
    const ch = (this.chart = new THREE.Group()); ch.position.set(-7.6, SMALL ? 11 : 11.6, -4); ch.rotation.x = -Math.atan2(18, 33); g.add(ch);
    const sx = CW / UMAX, sy = CH / POP; this.sx = sx; this.sy = sy;
    this.panel = put(new THREE.Mesh(new THREE.PlaneGeometry(CW + 1.4, CH + 1.4), new THREE.MeshBasicMaterial({ color: 0x0c1426, transparent: true, opacity: 0.72, depthWrite: false })), CW / 2, CH / 2, -0.06);
    ch.add(this.panel);
    const seg = (pts, color, opacity) => { const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2] || 0))), new THREE.LineBasicMaterial({ color, transparent: true, opacity })); ch.add(l); return l; };
    seg([[0, 0], [CW, 0], [0, 0], [0, CH]], C.soft, 0.9);
    const gl = []; for (let k = 1; k <= UMAX; k++) gl.push([k * sx, 0], [k * sx, CH]); [16, 32, 64].forEach((n) => gl.push([0, n * sy], [CW, n * sy])); seg(gl, C.soft, 0.18);
    seg([[0, 32 * sy, 0.01], [CW, 32 * sy, 0.01]], C.soft, 0.45);
    // the average: a smooth blue tube 64 x 2^-u
    const avg = []; for (let k = 0; k <= 60; k++) { const u = (k / 60) * UMAX; avg.push(new THREE.Vector3(u * sx, POP * Math.pow(2, -u) * sy, 0.06)); }
    ch.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(avg), 120, 0.055, 6), new THREE.MeshBasicMaterial({ color: C.cool, transparent: true, opacity: 0.85 })));
    // these 64: a staircase, filled below, rebuilt each frame (at most 65 steps)
    this.areaGeo = new THREE.BufferGeometry(); this.areaGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((POP + 2) * 18), 3).setUsage(THREE.DynamicDrawUsage));
    ch.add(new THREE.Mesh(this.areaGeo, new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide })));
    this.lineGeo = new THREE.BufferGeometry(); this.lineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((2 * POP + 4) * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const tl = new THREE.Line(this.lineGeo, new THREE.LineBasicMaterial({ color: 0xffb070 })); tl.frustumCulled = false; ch.add(tl);
    this.head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffd0a0 })); this.headGlow = glowSprite(C.warm, 1.6, 0.8); ch.add(this.head, this.headGlow);
    // the real count pinned at 1, 2 and 3 half-lives
    this.pins = [1, 2, 3].map(() => { const d = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffffff })), l = dynLabel({ size: 0.8, anchor: 'left', color: INK, weight: 600 }); d.visible = l.visible = false; ch.add(d, l); return { d, l }; });
    // axis words
    ch.add(put(label('64', { size: 0.8, anchor: 'right', color: SOFT }), -0.25, CH, 0), put(label('32 = half', { size: 0.8, anchor: 'right', color: SOFT }), -0.25, 32 * sy, 0), put(label('0', { size: 0.8, anchor: 'right', color: SOFT }), -0.25, 0, 0));
    for (let k = 0; k <= UMAX; k++) ch.add(put(label(String(k), { size: 0.8, anchor: 'center', color: SOFT }), k * sx, -0.6, 0));
    ch.add(put(label('time, counted in half-lives', { size: 0.85, anchor: 'center', color: SOFT }), CW / 2, -1.45, 0));
    ch.add(put(label('still excited', { size: 0.9, anchor: 'left', color: INK, weight: 600 }), 0, CH + 0.75, 0));
    ch.add(put(label('these 64', { size: 0.8, anchor: 'right', color: WARM, weight: 600 }), CW - 0.3, CH - 0.7, 0.02), put(label('on average', { size: 0.8, anchor: 'right', color: COOL, weight: 600 }), CW - 0.3, CH - 1.75, 0.02));
    this.cap = put(dynLabel({ size: 1.15, anchor: 'center', color: INK, weight: 600 }), CW / 2, CH + (SMALL ? 2.1 : 2.3), 0); ch.add(this.cap);
    // ---- the half-life tube on the right (log scale), with the isomer zone above 1 second
    const mg = (this.meter = new THREE.Group()); mg.position.set(MX, 0, 0); mg.rotation.x = -Math.atan2(18, 33); g.add(mg);
    const tube = (this.tube = put(new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, MH + 0.4, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0x8fa6cc, transparent: true, opacity: 0.11, roughness: 0.1, depthWrite: false, side: THREE.DoubleSide })), 0, MH / 2, 0));
    const fillGeo = new THREE.CylinderGeometry(0.24, 0.24, 1, 20); fillGeo.translate(0, 0.5, 0);
    this.fill = put(new THREE.Mesh(fillGeo, new THREE.MeshStandardMaterial({ color: C.warm, emissive: C.warm, emissiveIntensity: 0.3, roughness: 0.4 })), 0, 0, 0);
    const y1s = meterY(1); const slGeo = new THREE.CylinderGeometry(0.62, 0.62, MH - y1s, 32, 1, true); slGeo.translate(0, (MH + y1s) / 2, 0);
    this.sleeve = put(new THREE.Mesh(slGeo, new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })), 0, 0, 0);
    this.ring1s = hoop(0.68, y1s, C.warm, 0.05, 0.8); this.ring1s.position.x = 0;
    const tk = []; for (let lg = LG0 + 1; lg < LG1; lg++) { const y = meterY(Math.pow(10, lg)), w = lg % 3 === 0 ? 0.42 : 0.2; tk.push(new THREE.Vector3(0 - 0.45 - w, y, 0), new THREE.Vector3(0 - 0.45, y, 0)); }
    mg.add(tube, this.fill, this.sleeve, this.ring1s, new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(tk), new THREE.LineBasicMaterial({ color: C.soft, transparent: true, opacity: 0.55 })));
    TICKS.forEach(([lg, txt]) => mg.add(put(label(txt, { size: 0.8, anchor: 'right', color: lg >= 0 ? WARM : SOFT, weight: lg === 0 ? 600 : 500 }), 0 - 1.05, meterY(Math.pow(10, lg)), 0)));
    mg.add(put(label('isomers', { size: 0.85, anchor: 'right', color: WARM, italic: true, serif: true }), 0 - 1.05, meterY(1e12), 0));
    mg.add(put(label('half-life (log scale)', { size: 0.9, anchor: 'center', color: INK, weight: 600 }), 0, MH + 2.2, 0));
    this.bead = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 16), new THREE.MeshStandardMaterial({ color: C.warm, emissive: C.warm, emissiveIntensity: 1.1, roughness: 0.3 }));
    this.beadGlow = glowSprite(C.warm, 2.6, 0.55); this.by = -1;
    this.lHalf = dynLabel({ size: SMALL ? 0.88 : 1.05, anchor: 'left', color: WARM, weight: 600 }); this.lShown = dynLabel({ size: 0.8, anchor: 'left', color: SOFT }); this.lJump = dynLabel({ size: SMALL ? 0.85 : 0.95, anchor: 'left', color: INK, weight: 700 });
    this.lJump.material.opacity = 0; mg.add(this.bead, this.beadGlow, this.lHalf, this.lShown, this.lJump);
    this.pickables = [this.nuc.m, this.panel, tube];
  },
  // all 64 back up on the level, each with a fresh fate (in half-lives)
  excite() {
    const t = this.t, old = this.pop;
    this.pop = Array.from({ length: POP }, (_, i) => ({ fate: -Math.log2(1 - this.r() * 0.999999), t: null, rise: t, wasDown: !!(old && old[i].t !== null) }));
    this.order = [...Array(POP).keys()].sort((a, b) => this.pop[a].fate - this.pop[b].fate);
    this.u = 0; this.k = 0; this.marks = [null, null, null, null]; this.phase = 'rise'; this.riseEnd = t + 0.7; this.ph.clear();
    // reduced motion: no waiting, show the state after exactly one half-life
    if (REDUCED) { this.phase = 'frozen'; this.u = 1; this.advance(false); }
  },
  advance(emit) {
    while (this.k < POP && this.pop[this.order[this.k]].fate <= this.u) {
      const i = this.order[this.k], p = this.pop[i]; p.t = this.t; this.k++;
      if (emit) {
        const x = ((i % 8) - 3.5) * GAP, z = (Math.floor(i / 8) - 3.5) * GAP, a = this.r() * Math.PI, Eg = this.Eg;
        this.ph.spawn(_v.set(x, this.yI + 0.7, z), new THREE.Vector3(Math.cos(a), 0.45, Math.sin(a)), { speed: 9, life: 1.1, len: 1.3 + 2.6 * (1 - Eg / 1.5), amp: 0.3 });
      }
    }
    for (let m = 1; m <= 3; m++) if (this.marks[m] === null && this.u >= m) { let n = 0; for (const p of this.pop) if (p.fate > m) n++; this.marks[m] = n; }
  },
  enter(S) { S.popReq = true; },
  frame(S, dt) {
    this.t += dt; const t = this.t;
    const dJ = clamp(Math.round(S.dJ), 1, 5), Eg = clamp(S.Eg, 0.05, 1.5), half = halfOf(dJ, Eg), vh = visHalf(half), J = 2 * dJ + 1, yI = shelfY(Eg);
    this.Eg = Eg; this.yI = yI;
    if (S.popReq || !this.pop) { S.popReq = false; this.excite(); }
    // a jump in spin change: say by how much the wait changed
    if (this.dJ0 !== undefined && dJ !== this.dJ0) { const r = half / halfOf(this.dJ0, Eg); this.jumpT = t; this.lJump.set(r >= 1 ? `× ${fmtX(r)} longer` : `${fmtX(1 / r)} × shorter`, r >= 1 ? INK : PHOT); if (REDUCED || dt === 0) this.jumpT = t - 0.001; }
    this.dJ0 = dJ;
    // the clock, counted in half-lives
    if (this.phase === 'rise' && t >= this.riseEnd) this.phase = 'run';
    if (this.phase === 'run') { this.u = Math.min(UMAX, this.u + dt / vh); this.advance(dt > 0); if (this.u >= UMAX || this.k >= POP) { this.phase = 'done'; this.refillAt = t + 2.2; } }
    else if (this.phase === 'done' && t >= this.refillAt) this.excite();
    const alive = POP - this.k;
    // ---- the level and the drop
    this.shelf.position.set(0, yI - 0.05, 0);
    if (SMALL) {
      const mid = (yI - 0.3 + 0.55) / 2;
      this.lLevel.set('the level').position.set(this.lx, yI + 0.75, this.lz); this.lLevel2.set(`spin ${J}/2`).position.set(this.lx, yI - 0.3, this.lz);
      this.lDJ.set(`ΔJ = ${dJ}`).position.set(this.lx - 0.1, mid + 0.5, this.lz); this.lDJ2.set(`${Eg.toFixed(2)} MeV`).position.set(this.lx - 0.1, mid - 0.5, this.lz);
    } else {
      this.lLevel.set(`the level · spin ${J}/2`).position.set(this.lx, yI + 0.2, this.lz);
      this.lDJ.set(`ΔJ = ${dJ} · ${Eg.toFixed(2)} MeV`).position.set(this.lx - 0.1, yI < 3.2 ? (yI + 0.35) / 2 : Math.max(1.4, yI / 2 + 0.1), this.lz);
    }
    this.ar.set(_v.set(this.lx + 0.45, yI - 0.15, this.lz), new THREE.Vector3(this.lx + 0.45, 0.3, this.lz), 0.09);
    // ---- the nuclei
    this.nuc.begin();
    for (let i = 0; i < POP; i++) {
      const p = this.pop[i], x = ((i % 8) - 3.5) * GAP, z = (Math.floor(i / 8) - 3.5) * GAP;
      let y, col, br, rs, spin;
      if (p.t === null) {
        const f = REDUCED || dt === 0 && t - p.rise > 0.6 ? 1 : ease(clamp((t - p.rise) / 0.6, 0, 1));
        y = p.wasDown ? lerp(0.56, yI + 0.6, f) : yI + 0.6; col = C.warm; br = 1.3 + 0.12 * Math.sin(t * 3 + i) + (p.wasDown ? 0.8 * (1 - f) : 0); rs = 1; spin = 0.6 + 0.55 * J;
      } else {
        const a = REDUCED ? 9 : t - p.t, f = clamp(a / 0.45, 0, 1);
        y = lerp(yI + 0.6, 0.56, f * f); col = a < 0.35 ? C.photon : DOWN; br = a < 0.35 ? 1.35 : 0.95; rs = 0.62; spin = 0.9;
      }
      this.nuc.add(x, y, z, col, 1, br);
      this.ang[i] += dt * spin; const tl = this.tilt[i];
      _q.setFromEuler(_e.set(tl[0], this.ang[i], tl[1])); this.rings.setMatrixAt(i, _m.compose(_v.set(x, y, z), _q, _s.setScalar(rs)));
      this.rings.setColorAt(i, p.t === null ? _c.setHex(C.warm).multiplyScalar(0.85) : _c.setHex(0x323b52));
    }
    _q.identity(); this.nuc.end(); this.rings.instanceMatrix.needsUpdate = true; this.rings.instanceColor.needsUpdate = true; this.ph.update(dt);
    // ---- the chart: staircase of the real count, its head, and the pinned counts
    const sx = this.sx, sy = this.sy, A = this.areaGeo.attributes.position.array, L = this.lineGeo.attributes.position.array;
    let q = 0, l = 0, x0 = 0, n = POP;
    const quad = (xa, xb, h) => { if (xb <= xa) return; const y = h * sy; A.set([xa, 0, 0, xb, 0, 0, xb, y, 0, xa, 0, 0, xb, y, 0, xa, y, 0], q * 18); q++; };
    const pt = (xx, yy) => { L[l * 3] = xx; L[l * 3 + 1] = yy; L[l * 3 + 2] = 0.03; l++; };
    pt(0, POP * sy);
    for (let j = 0; j < this.k; j++) { const f = Math.min(UMAX, this.pop[this.order[j]].fate) * sx; quad(x0, f, n); pt(f, n * sy); n--; pt(f, n * sy); x0 = f; }
    const xu = this.u * sx; quad(x0, xu, n); pt(Math.max(x0, xu), n * sy);
    this.areaGeo.setDrawRange(0, q * 6); this.areaGeo.attributes.position.needsUpdate = true; this.areaGeo.computeBoundingSphere();
    this.lineGeo.setDrawRange(0, l); this.lineGeo.attributes.position.needsUpdate = true; this.lineGeo.computeBoundingSphere();
    this.head.position.set(xu, alive * sy, 0.08); this.headGlow.position.copy(this.head.position);
    this.headGlow.material.opacity = 0.55 + 0.25 * Math.sin(t * 6);
    this.pins.forEach((pin, j) => {
      const m = this.marks[j + 1], on = m !== null; pin.d.visible = pin.l.visible = on; if (!on) return;
      pin.d.position.set((j + 1) * sx, m * sy, 0.1); pin.l.set(`${m} left`).position.set((j + 1) * sx + 0.3, m * sy + 0.55, 0.1);
    });
    // ---- the running caption
    let cap;
    if (this.phase === 'rise') cap = 'Excited: all 64 are up on the level';
    else if (this.phase === 'done') cap = 'Nearly all have dropped: exciting them again';
    else if (this.u >= 3) cap = `3 half-lives: ${this.marks[3]} left, about an eighth`;
    else if (this.u >= 2) cap = `2 half-lives: ${this.marks[2]} left, about a quarter`;
    else if (this.u >= 1) cap = `1 half-life: ${this.marks[1]} left, about half`;
    else if (half > 1) cap = `An isomer: ${alive} of 64 still waiting`;
    else if (vh > 30 && this.u < 0.05) cap = 'Waiting… this level is in no hurry';
    else cap = `Waiting: ${alive} of 64 still excited`;
    this.cap.set(cap);
    // ---- the half-life tube
    const by = meterY(half); this.by = this.by < 0 || dt === 0 ? by : this.by + (by - this.by) * (1 - Math.exp(-9 * dt));
    this.fill.scale.y = Math.max(0.01, this.by); this.bead.position.set(0, this.by, 0); this.beadGlow.position.copy(this.bead.position);
    const iso = half > 1, ja = this.jumpT !== undefined ? t - this.jumpT : 99, pulse = REDUCED ? 0 : Math.max(0, 1 - ja / 0.6);
    this.bead.scale.setScalar(1 + 0.6 * pulse); this.beadGlow.scale.setScalar(2.6 + 2.5 * pulse);
    this.sleeve.material.opacity = iso ? 0.2 + 0.06 * Math.sin(t * 3) : 0.05;
    this.lHalf.set(fmtHalf(half)).position.set(0 + 0.95, this.by + 0.3, 0);
    this.lShown.set(iso ? 'isomer: over 1 second' : `shown here as ${fmtShown(vh)}`, iso ? WARM : SOFT).position.set(0 + 0.95, this.by - 0.65, 0);
    this.lJump.position.set(0 + 0.95, this.by > MH - 2.6 ? this.by - 1.75 : this.by + 1.45, 0); this.lJump.material.opacity = ja < 3 ? 1 - smooth(2.2, 3, ja) : 0;
  },
  tip(hit, S) {
    if (!hit) return '';
    if (hit.object === this.panel) return 'How many of the 64 are <b>still excited</b>, against time counted in <b>half-lives</b>. Orange: these 64 nuclei. Blue: the average, which halves every half-life (64, 32, 16, 8 ...).';
    if (hit.object === this.tube) return `The <b>half-life</b> on a log scale: each small mark is 10 times longer than the one below. Now about <b>${fmtHalf(halfOf(clamp(Math.round(S.dJ), 1, 5), clamp(S.Eg, 0.05, 1.5)))}</b>. Above 1 second the level is an <b>isomer</b>.`;
    if (hit.object === this.nuc.m && hit.instanceId != null && this.pop) {
      const p = this.pop[hit.instanceId]; if (!p) return '';
      return p.t === null ? `An excited nucleus on the level (spin ${2 * clamp(Math.round(S.dJ), 1, 5) + 1}/2). It waits a random time, then drops and gives off a <b>photon</b> of ${clamp(S.Eg, 0.05, 1.5).toFixed(2)} MeV.` : 'Dropped to the ground state (spin 1/2); its photon has flown off.';
    }
    return '';
  },
};

export default isomer;
