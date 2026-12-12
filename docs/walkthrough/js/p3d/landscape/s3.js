import { THREE, C, HEX, clamp, lerp, smooth, SMALL, REDUCED, label, dynLabel, glowSprite, ball, line } from '../engine.js?v=ad7d4343';
import { CELLS, Chart, INK, SOFT, FAINT, aReadout, bindCol, chainOf, face, floor, fmtT, hoverMark, name, paled, put, rollOf, tipOf, wx, wz , tagLabel } from './common.js?v=ad7d4343';
import { BH } from './s2.js?v=ad7d4343';

// ================================================================ step 3: beta decay toward stability
// The binding landscape again, lower, so the walk along it is easy to follow. The nuclei of one mass number A (a
// diagonal line across the map) rise in red. The orange ball starts at the neutron-rich end and hops one place along the
// line at each beta decay (a neutron turns into a proton), up onto the ridge, and stops on the most tightly bound member.
// The small graph at the lower right (the empty corner past the neutron-rich edge) is the same chain as a valley: binding per nucleon drawn upside down (deeper = more
// tightly bound), protons Z across; a ball rolls down it in step with the hops on the map. The 2D chapter's roll: the
// start is the neutron-rich end unless the most tightly bound is already there (then it starts at the other end).
const cam = SMALL ? [[0.5, 50, 24], [0.5, 0, 1]] : [[0.5, 47.5, 23.6], [0.5, 0, 1]];
const LOW = 0.45, LIFT = CELLS(3), R = 0.32, RATE = 0.9, REST = 2.5;
const GW = 18, GH = 9.2, PX0 = 5.4, PX1 = GW - 1.2, PY0 = 2.0, PY1 = GH - 2.1, MAXP = 24, KS = 1;

const s3 = {
  cam,
  build(g, S) {
    const ch = (this.chart = new Chart(g)); floor(g);
    this.base = new Float32Array(ch.n); this.col = new Uint32Array(ch.n);
    ch.D.forEach((d, i) => { this.base[i] = BH(d[2]) * LOW; this.col[i] = paled(bindCol(d[2]), d); ch.setC(i, this.col[i]); });
    this.lift = new Float32Array(ch.n); this.A = -1; this.cIdx = []; this.aShown = null;
    // the ball, its glow, its trail, its name
    this.ball = ball(C.warm, R, 0.7); this.glow = glowSprite(C.warm, 2.4, 0.45); this.flash = glowSprite(C.warm, 4, 0); g.add(this.ball, this.glow, this.flash);
    this.trail = line(new Array(MAXP).fill([0, 0, 0]), C.warm, 0.9); this.trail.frustumCulled = false; g.add(this.trail);
    this.bLab = tagLabel({ size: 1.25, color: HEX(C.warm) }); g.add(this.bLab);
    this.cap = put(dynLabel({ size: 1.2, anchor: 'center', weight: 600, color: INK }), wx(90), 0.7, wz(-17)); g.add(this.cap);
    this.aLab = dynLabel({ size: 1.15, anchor: 'right', weight: 700, color: HEX(C.proton) }); g.add(this.aLab);
    // ---- the small graph: a board facing you, in the empty lower right of the map (no nucleus lives there)
    const bg = (this.board = new THREE.Group()); bg.position.set(wx(SMALL ? 102 : 106), 0.25, wz(SMALL ? 1 : 1.5)); face(bg, cam); if (SMALL) bg.scale.setScalar(1.05); g.add(bg);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(GW, GH), new THREE.MeshBasicMaterial({ color: 0x0e1628, transparent: true, opacity: 0.9, depthWrite: false }));
    panel.position.set(GW / 2, GH / 2, -0.6); bg.add(panel);
    bg.add(line([[0, 0, -0.58], [GW, 0, -0.58], [GW, GH, -0.58], [0, GH, -0.58], [0, 0, -0.58]], C.line, 1));
    this.gTitle = put(dynLabel({ size: 1.15 * KS, anchor: 'left', weight: 600, color: INK }), 0.45, GH - 0.8, 0); bg.add(this.gTitle);
    bg.add(line([[PX0 - 0.3, PY0 - 0.5, 0], [PX1 + 0.3, PY0 - 0.5, 0]], C.faint, 0.8), line([[PX0 - 0.3, PY0 - 0.5, 0], [PX0 - 0.3, PY1 + 0.3, 0]], C.faint, 0.8));
    bg.add(put(label('protons Z →', { size: 1.0 * KS, anchor: 'center', color: SOFT }), (PX0 + PX1) / 2, PY0 - 1.15, 0));
    this.gZ0 = put(dynLabel({ size: 1.0 * KS, anchor: 'center', color: SOFT }), PX0, PY0 - 1.15, 0); this.gZ1 = put(dynLabel({ size: 1.0 * KS, anchor: 'center', color: SOFT }), PX1, PY0 - 1.15, 0); bg.add(this.gZ0, this.gZ1);
    this.gTop = put(dynLabel({ size: 1.0 * KS, anchor: 'right', color: SOFT }), PX0 - 0.5, PY1, 0); this.gBot = put(dynLabel({ size: 1.0 * KS, anchor: 'right', color: SOFT }), PX0 - 0.5, PY0, 0); bg.add(this.gTop, this.gBot);
    this.gLine = line(new Array(MAXP).fill([0, 0, 0]), C.proton, 1); this.gLine.frustumCulled = false; this.gLine.position.z = 0.02; bg.add(this.gLine);
    this.gDots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.12, 12, 9), new THREE.MeshBasicMaterial({ color: 0xffffff }), MAXP); this.gDots.setColorAt(0, new THREE.Color()); this.gDots.count = 0; this.gDots.frustumCulled = false; bg.add(this.gDots);
    this.gMat = new THREE.MeshStandardMaterial({ color: 0x4a1520, emissive: C.proton, emissiveIntensity: 0.12, roughness: 0.6, transparent: true, opacity: 0.85 }); this.slab = null;
    this.gBall = ball(C.warm, 0.26, 0.8); bg.add(this.gBall);
    this.gName = put(dynLabel({ size: 1.0 * KS, anchor: 'center', weight: 700, color: HEX(C.fission) }), 0, 0, 0.1); bg.add(this.gName);
    this.hov = hoverMark(g); this.hovI = -1; this.pickables = [ch.mesh];
    this.flashT = -100; this.lastK = -1;
  },
  enter(S) { S.rollT = S.time; this.aShown = null; },
  mount(S, el) { this.out = el.querySelector('#ls-a-out'); this.aShown = null; },
  // a new chain: which blocks are red, and the small graph
  setChain(A) {
    const ch = this.chart, D = ch.D; this.A = A;
    this.cIdx.forEach((i) => ch.setC(i, this.col[i]));
    const chain = chainOf(A); this.chain = chain; this.cIdx = chain.map((d) => ch.find(d[0], d[1])); this.roll = chain.length ? rollOf(chain) : null;
    this.cIdx.forEach((i) => ch.setC(i, C.proton, 1.2));
    // the graph: Z across, binding per nucleon downwards (deeper = more tightly bound)
    const n = chain.length, zs = chain.map((d) => d[0]), bs = chain.map((d) => d[2]), bmin = Math.min(...bs), bmax = Math.max(...bs);
    const IX = (z) => PX0 + ((PX1 - PX0) * (z - zs[0])) / Math.max(1, zs[n - 1] - zs[0]), VY = (b) => PY1 - ((PY1 - PY0) * (b - bmin)) / Math.max(1e-6, bmax - bmin);
    this.IX = IX; this.VY = VY; this.gTitle.set(`A = ${A}: deeper = more tightly bound`);
    if (this.slab) { this.board.remove(this.slab); this.slab.geometry.dispose(); this.slab = null; }
    const a = this.gLine.geometry.attributes.position;
    for (let k = 0; k < MAXP; k++) { const d = chain[Math.min(k, n - 1)]; if (d) a.setXYZ(k, IX(d[0]), VY(d[2]), 0); }
    a.needsUpdate = true; this.gLine.geometry.setDrawRange(0, n); this.gLine.geometry.computeBoundingSphere();
    this.gDots.count = Math.min(n, MAXP);
    chain.slice(0, MAXP).forEach((d, k) => { this.gDots.setMatrixAt(k, new THREE.Matrix4().makeTranslation(IX(d[0]), VY(d[2]), 0.05)); this.gDots.setColorAt(k, new THREE.Color(d[4] === 99 ? C.ink : C.proton)); });
    this.gDots.instanceMatrix.needsUpdate = true; if (this.gDots.instanceColor) this.gDots.instanceColor.needsUpdate = true;
    if (n >= 2) {
      // the valley as a solid slab: the curve on top, the floor of the plot below, a little depth
      const sh = new THREE.Shape(); sh.moveTo(IX(zs[0]), PY0 - 0.5); chain.forEach((d) => sh.lineTo(IX(d[0]), VY(d[2]))); sh.lineTo(IX(zs[n - 1]), PY0 - 0.5); sh.lineTo(IX(zs[0]), PY0 - 0.5);
      const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.5, bevelEnabled: false }); geo.translate(0, 0, -0.5);
      this.slab = new THREE.Mesh(geo, this.gMat); this.board.add(this.slab);
    }
    this.gZ0.set(n ? `${zs[0]}` : ''); this.gZ1.set(n >= 2 ? `${zs[n - 1]}` : ''); this.gTop.set(n >= 2 ? `${bmin.toFixed(2)} MeV` : ''); this.gBot.set(n >= 2 ? `${bmax.toFixed(2)} MeV` : n ? `${bmax.toFixed(2)} MeV` : '');
    if (this.roll) { const t = chain[this.roll.top]; this.gName.set(`${name(t[0], A)}`); this.gName.position.set(clamp(IX(t[0]), PX0 + 1.5, PX1 - 1.5), VY(t[2]) + 1.05, 0.1); }
    this.gName.visible = !!this.roll && n >= 2;
    this.trail.geometry.setDrawRange(0, 0);
  },
  cellTop(i) { const ch = this.chart; return [ch.x[i], ch.h[i], ch.z[i]]; },
  frame(S, dt) {
    const ch = this.chart, D = ch.D; if (!ch.n) return;
    const A = clamp(Math.round(S.aSel || 137), 8, 250);
    if (A !== this.A) { this.setChain(A); S.rollT = S.time; this.lastK = -1; }
    // heights: the low landscape, the chain lifted
    const k = dt > 0 ? Math.min(1, dt * 7) : 1;
    for (let i = 0; i < ch.n; i++) { const d = D[i], t = d[0] + d[1] === A ? 1 : 0; let l = this.lift[i]; if (l !== t) { l += (t - l) * (REDUCED ? 1 : k); if (Math.abs(t - l) < 1e-3) l = t; this.lift[i] = l; } ch.setH(i, this.base[i] + LIFT * l); }
    ch.flush();
    const chain = this.chain, ro = this.roll;
    this.ball.visible = this.glow.visible = this.bLab.visible = this.gBall.visible = !!ro;
    if (!ro) { this.cap.set(`A = ${A}: none seen yet`, SOFT); this.aLab.visible = false; return; }
    // the 2D chapter's timetable (a hop a little over every second, a pause at each nucleus, a rest at the end, again)
    let tt = Math.max(0, S.time - (S.rollT || 0)) * RATE; if (tt > ro.hops + REST) { S.rollT = S.time; tt = 0; }
    if (REDUCED) tt = ro.hops + 0.5;
    const kk = Math.min(ro.hops, Math.floor(tt)), mv = kk < ro.hops ? smooth(0.35, 1, tt - kk) : 0;
    const ia = ro.start + ro.dir * kk, ib = ro.start + ro.dir * Math.min(ro.hops, kk + 1), a = chain[ia], b = chain[ib];
    const pa = this.cellTop(this.cIdx[ia]), pb = this.cellTop(this.cIdx[ib]);
    const bx = lerp(pa[0], pb[0], mv), bz = lerp(pa[2], pb[2], mv), by = lerp(pa[1], pb[1], mv) + R + Math.sin(Math.PI * mv) * 1.1;
    this.ball.position.set(bx, by, bz); this.glow.position.set(bx, by, bz);
    if (kk !== this.lastK) { if (this.lastK >= 0 && kk > this.lastK) this.flashT = S.time; this.lastK = kk; }
    const fa = REDUCED ? 0 : 1 - smooth(0, 0.5, S.time - this.flashT); this.flash.material.opacity = 0.6 * fa; this.flash.position.set(bx, by, bz);
    const now = mv < 0.5 ? a : b; this.bLab.set(name(now[0], A)); this.bLab.position.set(bx, by + 1.3, bz - 0.5);
    // the trail: from the start to where the ball is
    const tp = this.trail.geometry.attributes.position; let np = 0;
    for (let j = 0; j <= kk && np < MAXP - 1; j++) { const p = this.cellTop(this.cIdx[ro.start + ro.dir * j]); tp.setXYZ(np++, p[0], p[1] + 0.06, p[2]); }
    if (mv > 0 && np < MAXP) tp.setXYZ(np++, bx, lerp(pa[1], pb[1], mv) + 0.06, bz);
    tp.needsUpdate = true; this.trail.geometry.setDrawRange(0, np < 2 ? 0 : np);
    const e = this.cIdx[this.cIdx.length - 1], pe = this.cellTop(e);   // the chain's name past its proton-rich end (upper left: empty floor)
    this.aLab.visible = true; this.aLab.set(`A = ${A}`); this.aLab.position.set(pe[0] - 0.8, pe[1] + 0.4, pe[2] - 0.3);
    // the caption
    const nb = ro.dir > 0 ? 'a neutron turns into a proton' : 'a proton turns into a neutron';
    if (!ro.hops) this.cap.set(`A = ${A}: only one nucleus seen in this chain`, SOFT);
    else if (mv > 0) this.cap.set(`beta decay, ${name(a[0], A)} → ${name(b[0], A)}: ${nb}`, HEX(C.warm));
    else if (kk >= ro.hops) this.cap.set(`${name(a[0], A)}: the most tightly bound of its chain. It stops here.`, HEX(C.fission));
    else this.cap.set(`${name(a[0], A)}: ${fmtT(a[4])}`, INK);
    // the ball in the small graph rolls along the valley in step
    if (chain.length >= 2) { const gx = this.IX(lerp(a[0], b[0], mv)), gy = this.VY(lerp(a[2], b[2], mv)); this.gBall.position.set(gx, gy + 0.3, -0.25); }
    else this.gBall.visible = false;
    if (A !== this.aShown && this.out) { this.aShown = A; this.out.textContent = aReadout(A); }
    if (this.hovI >= 0) this.hov.position.set(ch.x[this.hovI], ch.h[this.hovI] + 0.01, ch.z[this.hovI]);
  },
  tip(hit) {
    const ch = this.chart; this.hovI = hit && hit.object === ch.mesh && hit.instanceId != null ? hit.instanceId : -1; this.hov.visible = this.hovI >= 0;
    if (this.hovI < 0) return ''; const d = ch.D[this.hovI], A = d[0] + d[1];
    return tipOf(d, A >= 8 && A <= 250 ? `<br><i>click: follow the A = ${A} chain</i>` : '');
  },
  pick(hit, S) { const ch = this.chart; if (hit && hit.object === ch.mesh && hit.instanceId != null) { const d = ch.D[hit.instanceId], A = d[0] + d[1]; if (A >= 8 && A <= 250) S.to('aSel', A, true); } },
};
export default s3;
