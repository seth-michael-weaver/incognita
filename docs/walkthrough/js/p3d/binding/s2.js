import { THREE, C, HEX, clamp, lerp, smooth, SMALL, REDUCED, label, dynLabel, glowSprite, dashedRing, ball, line, dashed, setLine, arrow, Sparks, Photons, protonSet, nucleonMesh } from '../engine.js?v=3b095466';
import { bOf, nameOf, TOP, XA, X0, X1, ZF, INK, SOFT, FAINT, GREEN, ACC, put, pack, buildChart } from './common.js?v=3b095466';

// ================================================================ step 2: split uranium
// The same curve, its upper part stretched so the steps are easy to see (the axis starts at 5 MeV, marked). The uranium
// nucleus (236 nucleons) floats over its point (blue-violet ball). It stretches, splits, and the very same nucleons fly
// apart as two pieces that land over their own points on the curve, both higher than uranium: an orange arrow climbs from
// the uranium level (dashed) to each. The energy comes out as a burst of light and sparks, and the meter on the right
// adds it up: each piece's nucleons times what each gained, stacked, about 200 MeV whatever the split.
// Choosing the lighter piece (slider, or a click on the curve) moves the nucleons between the pieces; a click on the
// uranium outline splits it again.
const H = 15, B0 = 5, B1 = 9.5, NS = 0.25, NU = 236, ZU = 92, KM = 0.056, MX = 15.4, QMAX = 250;
const T = { st0: 0.55, sc: 1.75, land: 3.15, f0: 3.0, f1: 3.75, f2: 4.5 };
const TINT = [C.warm, 0xffa95a], TH = TINT.map(HEX);
const bp = bOf(NU);
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1);
const f2 = (x) => x.toFixed(2), f3 = (x) => x.toFixed(3);
const qOf = (a1) => { const a2 = NU - a1; return [a1 * (bOf(a1) - bp), a2 * (bOf(a2) - bp)]; };

const s2 = {
  cam: SMALL ? [[4.4, 8.4, 41.5], [4.4, 6.6, 0]] : [[5.4, 9.8, 42.5], [4.9, 6.6, 0]],
  build(g) {
    const ch = this.ch = buildChart(g, { b0: B0, b1: B1, H, ticks: [5, 6, 7, 8, 9] }), Y = ch.Y;
    // the axis starts at 5 MeV: a break mark on it says so
    g.add(line([[X0 - 0.35, 0.55, ZF], [X0 + 0.35, 0.8, ZF]], C.soft, 0.9), line([[X0 - 0.35, 0.8, ZF], [X0 + 0.35, 1.05, ZF]], C.soft, 0.9));
    g.add(put(label('measured masses (AME2020)', { size: 0.7, anchor: 'right', color: SOFT }), X1 - 0.2, 0.75, ZF + 0.2));
    this.peakTag = put(label(`${TOP[3]}-${TOP[0]}`, { size: 0.75, anchor: 'center', color: GREEN, weight: 600 }), ch.peak.x, ch.peak.y + 0.75, ZF + 0.2); g.add(this.peakTag);
    // uranium-236: its point, the outline left behind after the split, the level line the pieces climb from
    const ux = XA(NU), uy = Y(bp), P = pack();
    this.RU = P.rad[NU] * NS; this.UC = new THREE.Vector3(ux, uy + 0.5 + this.RU + 0.3, ZF);
    this.uBall = put(ball(C.accent, 0.33, 0.8), ux, uy, ZF + 0.15); g.add(this.uBall, put(glowSprite(C.accent, 2, 0.35), ux, uy, ZF + 0.25));
    this.uLead = line([[ux, uy + 0.33, ZF], [ux, this.UC.y - this.RU, ZF]], C.accent, 0.5); g.add(this.uLead);
    this.uName = put(label('U-236', { size: 1.0, anchor: 'center', weight: 700, color: ACC }), ux, this.UC.y + this.RU + 0.75, ZF); g.add(this.uName);
    this.again = put(label(SMALL ? 'tap to split again' : 'click to split again', { size: 0.7, anchor: 'center', color: SOFT }), ux, this.UC.y + this.RU + 1.75, ZF); g.add(this.again);
    this.gRing = dashedRing(this.RU, 0, C.accent, 0.35, 0.28); this.gRing.rotation.x = Math.PI / 2; this.gRing.position.copy(this.UC); this.gRing.material.transparent = true; g.add(this.gRing);
    this.level = dashed([[0, 0, 0], [1, 0, 0]], C.soft, 0.35, 0.25, 0.85); g.add(this.level);
    // the two pieces: points on the curve, the climb arrows, names, leaders, and the per-nucleon gain under each arrow
    this.fm = TINT.map((c) => { const m = ball(c, 0.3, 0.85); g.add(m); return m; });
    this.ar = TINT.map((c) => { const a = arrow(c, 0.085); a.mat.depthWrite = false; g.add(a); return a; });
    this.fName = TH.map((c) => { const l = dynLabel({ size: 1.0, anchor: 'center', weight: 700, color: c }); g.add(l); return l; });
    this.fGain = TH.map((c, i) => { const l = dynLabel({ size: SMALL ? 0.6 : 0.74, anchor: i ? 'left' : 'right', weight: 600, color: c }); g.add(l); return l; });
    // the lighter piece's gain goes right of its arrow when the arrow is near the axis (room enough: the pieces are far apart then)
    this.fGainR = put(dynLabel({ size: SMALL ? 0.6 : 0.74, anchor: 'left', weight: 600, color: TH[0] }), 0, 0, 0); g.add(this.fGainR);
    this.fLead = TINT.map((c) => { const l = line([[0, 0, 0], [0, 1, 0]], c, 0.5); g.add(l); return l; });
    // the nucleons: one instanced mesh; each keeps its colour from the uranium it started in
    this.nm = nucleonMesh(NU); this.nm.count = NU; this.nm.frustumCulled = false; g.add(this.nm);
    const isP = protonSet(P, NU, ZU), c0 = P.cent[NU], col = new THREE.Color();
    this.base = []; for (let i = 0; i < NU; i++) { this.base.push(P.P[i].clone().sub(c0).multiplyScalar(NS)); this.nm.setColorAt(i, col.set(isP(i) ? C.proton : C.neutron)); }
    this.nm.instanceColor.needsUpdate = true;
    this.ord = [...Array(NU).keys()].sort((i, j) => this.base[i].x - this.base[j].x);   // left to right across the uranium
    this.fr = new Int8Array(NU); this.rk = new Int16Array(NU); this.cur = []; for (let i = 0; i < NU; i++) this.cur.push(new THREE.Vector3());
    this.split = -1; this.live = false;
    // the energy: sparks and light at the moment of splitting
    this.sparks = new Sparks(g, 160, 0.09); this.ph = new Photons(g, 10); this.flash = glowSprite(C.warm, 9, 0); g.add(this.flash);
    // the meter: energy released, MeV, the two pieces' shares stacked
    const HM = QMAX * KM, tube = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, HM, 32, 1, true), new THREE.MeshBasicMaterial({ color: 0x8fb4ff, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false }));
    g.add(put(tube, MX, HM / 2, 0)); this.tube = tube;
    { const p = [MX - 0.75, 0, 0, MX + 0.75, 0, 0]; for (let q = 0; q <= QMAX; q += 50) p.push(MX - 1.15, q * KM, 0, MX - 0.8, q * KM, 0);
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: C.soft }))); }
    [0, 100, 200].forEach((q) => g.add(put(label(String(q), { size: 0.8, anchor: 'right', color: SOFT }), MX - 1.3, q * KM, 0)));
    g.add(put(label('energy released', { size: 0.9, anchor: 'center', color: INK, weight: 600 }), MX, HM + 1.9, 0), put(label('MeV', { size: 0.8, anchor: 'center', color: SOFT }), MX, HM + 0.85, 0));
    const sg = new THREE.CylinderGeometry(0.6, 0.6, 1, 28); sg.translate(0, 0.5, 0);
    this.seg = TINT.map((c) => { const m = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.3, roughness: 0.5 })); m.position.set(MX, 0, 0); g.add(m); return m; });
    this.segN = TH.map((c) => { const l = dynLabel({ size: 1.0, anchor: 'left', weight: 700, color: c }); g.add(l); return l; });
    this.segQ = TH.map((c) => { const l = dynLabel({ size: 0.9, anchor: 'left', weight: 600, color: c }); g.add(l); return l; });
    this.total = dynLabel({ size: 1.0, anchor: 'left', weight: 700, color: HEX(C.warm) }); g.add(this.total);
    if (!SMALL) g.add(put(label('burning one fuel molecule: a few eV,', { size: 0.74, anchor: 'center', color: SOFT }), MX + 1.6, -1.0, 0), put(label('far too little to show on this scale', { size: 0.74, anchor: 'center', color: SOFT }), MX + 1.6, -1.95, 0));
    this.qs = null;
    // captions under the chart
    this.cap = put(dynLabel({ size: SMALL ? 1.0 : 1.12, anchor: 'center', weight: 600, serif: true, color: INK }), 0, -3.5, ZF);
    this.sub = put(dynLabel({ size: SMALL ? 0.82 : 0.9, anchor: 'center', color: SOFT }), 0, -4.8, ZF); g.add(this.cap, this.sub);
    // hover / click targets
    const inv = new THREE.MeshBasicMaterial({ visible: false }), sp = new THREE.SphereGeometry(1, 16, 12);
    this.pU = new THREE.Mesh(sp, inv); this.pU.scale.setScalar(this.RU); this.pU.position.copy(this.UC); this.pF = [new THREE.Mesh(sp, inv), new THREE.Mesh(sp, inv)]; g.add(this.pU, ...this.pF);
    this.hov = glowSprite(0xffffff, 1.3, 0); g.add(this.hov);
    this.pickables = [this.pU, ...this.pF, tube, ch.cols];
    this.t0 = -100; this.prevT = 1e9;
  },
  enter(S) { S.set('mode', 1); this.restart(S); },
  mount(S, el) { this.out = el.querySelector('#bi-split-out'); this.shown = null; },
  restart(S) { this.t0 = S.time; this.prevT = -1; this.live = false; this.sparks.clear(); this.ph.clear(); },
  // which nucleons go to which piece: the lighter piece takes the a1 leftmost; inside each piece the nucleons nearest the
  // cut sit outermost, so a change of split moves only the few at the cut from one piece to the other
  assign(a1) {
    this.split = a1;
    for (let j = 0; j < NU; j++) { const i = this.ord[j]; if (j < a1) { this.fr[i] = 0; this.rk[i] = j; } else { this.fr[i] = 1; this.rk[i] = NU - 1 - j; } }
  },
  frame(S, dt) {
    const Y = this.ch.Y, P = pack(), a1 = clamp(Math.round(S.frag), 70, 118), a2 = NU - a1, A = [a1, a2], b = [bOf(a1), bOf(a2)], q = qOf(a1), Q = q[0] + q[1];
    if (a1 !== this.split) this.assign(a1);
    let t = S.time - this.t0; if (REDUCED) t = Math.max(t, 99);
    // where each piece ends up: over its own point, pushed apart sideways if the two would touch
    const R = A.map((a) => P.rad[a] * NS), cx = A.map((a) => XA(a)), cy = A.map((a, k) => Y(b[k]) + 0.5 + R[k] + 0.3);
    const need = R[0] + R[1] + 0.7; if (cx[1] - cx[0] < need) { const m = (cx[0] + cx[1]) / 2; cx[0] = m - need / 2; cx[1] = m + need / 2; }
    const fin = [new THREE.Vector3(cx[0], cy[0], ZF), new THREE.Vector3(cx[1], cy[1], ZF)];
    // ---- the nucleons
    const k = smooth(T.st0, T.sc, t), u = smooth(T.sc, T.land, t), ue = 1 - Math.pow(1 - u, 3), mo = smooth(0, 0.55, u), spin = Math.max(0, t - T.land) * (dt > 0 ? 0.3 : 0);
    const wob = t < T.st0 && dt > 0 ? 0.04 * Math.sin(t * 9) : 0;
    // the lobes' centres at the moment of the split (the mean of each side, stretched)
    const lobe = [new THREE.Vector3(), new THREE.Vector3()], cnt = [0, 0];
    const stretch = (i, kk, out) => { const p = this.base[i], s = this.fr[i] ? 1 : -1; return out.set(p.x * (1 + 0.3 * kk + wob) + s * kk * 0.9, p.y * (1 - 0.12 * kk - wob * 0.5), p.z * (1 - 0.12 * kk)); };
    if (u > 0) for (let i = 0; i < NU; i++) { stretch(i, 1, _v); lobe[this.fr[i]].add(_v); cnt[this.fr[i]]++; }
    if (u > 0) for (let f = 0; f < 2; f++) lobe[f].divideScalar(Math.max(1, cnt[f]));
    const cen = [0, 1].map((f) => { const c = new THREE.Vector3().copy(this.UC).add(lobe[f]).lerp(fin[f], ue); const bump = Math.sin(Math.PI * u); c.y += bump * 1.6; c.z += bump * 3.5; return c; });
    const cs = Math.cos(spin), sn = Math.sin(spin), ease = dt > 0 && t > T.land ? 1 - Math.exp(-9 * dt) : 1;
    for (let i = 0; i < NU; i++) {
      const f = this.fr[i], c = P.cent[A[f]];
      _w.copy(P.P[this.rk[i]]).sub(c).multiplyScalar(NS); const wx = _w.x * cs + _w.z * sn, wz = -_w.x * sn + _w.z * cs; _w.x = wx; _w.z = wz;   // its seat in the piece
      if (u <= 0) _v.copy(this.UC).add(stretch(i, k, _v));
      else { stretch(i, 1, _v).sub(lobe[f]).lerp(_w, mo).add(cen[f]); }
      if (t > T.land) this.cur[i].lerp(_v, ease); else this.cur[i].copy(_v);
      this.nm.setMatrixAt(i, _m.compose(this.cur[i], _q, _s.setScalar(NS)));
    }
    this.nm.instanceMatrix.needsUpdate = true;
    // ---- the moment of splitting: a flash, sparks and light flying out (energy leaving)
    if (dt > 0 && this.prevT < T.sc && t >= T.sc) {
      for (let i = 0; i < (SMALL ? 50 : 90); i++) { const d = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(); this.sparks.spawn(this.UC, d.multiplyScalar(4 + 6 * Math.random()), C.warm, 0.9 + 0.7 * Math.random(), 1, 2.0); }
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.4; this.ph.spawn(this.UC, new THREE.Vector3(Math.cos(a), Math.sin(a) * 0.8, 0.5), { speed: 11, life: 1.6, len: 2.2, amp: 0.26 }); }
    }
    this.prevT = t; this.sparks.update(dt); this.ph.update(dt);
    const fl = t >= T.sc && t < T.sc + 0.7 && dt > 0 ? 1 - (t - T.sc) / 0.7 : 0; this.flash.position.copy(this.UC); this.flash.material.opacity = 0.55 * fl;
    // ---- uranium: its outline stays behind once it has split
    const gk = smooth(T.sc, T.sc + 0.6, t); this.gRing.material.opacity = 0.8 * gk; this.gRing.visible = gk > 0.01;
    const ag = smooth(T.f2, T.f2 + 0.6, t); this.again.material.opacity = 0.9 * ag; this.again.visible = ag > 0.01;
    // ---- the climb: dashed uranium level, an arrow up to each piece's point, the gain per nucleon under each arrow
    const show = smooth(T.land - 0.5, T.land + 0.2, t), ux = XA(NU), uy = Y(bp);
    setLine(this.level, [[XA(a1) - 0.4, uy, ZF + 0.12], [ux, uy, ZF + 0.12]]); this.level.material.opacity = 0.85 * show; this.level.visible = show > 0.01;
    for (let f = 0; f < 2; f++) {
      const x = XA(A[f]), y = Y(b[f]), same = f === 1 && a1 === a2, vis = show > 0.01 && !same;
      this.fm[f].visible = vis; this.fm[f].position.set(x, y, ZF + 0.15);
      this.ar[f].visible = vis; if (vis) { const top = lerp(uy, y - 0.32, show); this.ar[f].set(_v.set(x, uy, ZF + 0.18), _w.set(x, Math.max(uy + 0.05, top), ZF + 0.18), 0.085); this.ar[f].mat.opacity = 0.95 * show; }
      const flip = f === 0 && a1 < 80, gl = flip ? this.fGainR : this.fGain[f], go = flip ? this.fGain[0] : this.fGainR;
      if (f === 0) go.visible = false;
      gl.visible = vis; gl.set(`+${f3(b[f] - bp)} ${SMALL ? 'MeV/nucleon' : 'MeV per nucleon'}`).position.set(x + (f || flip ? 0.35 : -0.35), uy - 0.75, ZF + 0.35); gl.material.opacity = show;
      // the piece's name over it, and a leader down to its point
      const on = u > 0.02, pc = t > T.land ? fin[f] : cen[f]; this.fName[f].visible = on; this.fName[f].set(nameOf(A[f])).position.set(pc.x, pc.y + R[f] + 0.75, pc.z); this.fName[f].material.opacity = smooth(0.5, 1, u);
      this.fLead[f].visible = vis; setLine(this.fLead[f], [[x, y + 0.3, ZF], [fin[f].x, fin[f].y - R[f], ZF]]); this.fLead[f].material.opacity = 0.5 * show;
      this.pF[f].position.copy(pc); if (!on) this.pF[f].position.y = -1e4; this.pF[f].scale.setScalar(R[f]);
    }
    // ---- the meter fills: first the lighter piece's share, then the heavier's on top
    if (!this.qs || dt <= 0) this.qs = q.slice(); else for (let f = 0; f < 2; f++) this.qs[f] += (q[f] - this.qs[f]) * (1 - Math.exp(-10 * dt));
    const fill = [smooth(T.f0, T.f1, t), smooth(T.f1, T.f2, t)], h0 = Math.max(0, this.qs[0]) * KM * fill[0], h1 = Math.max(0, this.qs[1]) * KM * fill[1];
    this.seg[0].scale.y = Math.max(1e-3, h0); this.seg[0].visible = h0 > 0.01;
    this.seg[1].position.y = h0; this.seg[1].scale.y = Math.max(1e-3, h1); this.seg[1].visible = h1 > 0.01;
    const ys = [h0 / 2, h0 + h1 / 2];
    if (ys[1] - ys[0] < 2.6) ys[1] = ys[0] + 2.6;
    for (let f = 0; f < 2; f++) {
      const o = smooth(0.25, 0.7, fill[f]); this.segN[f].visible = this.segQ[f].visible = o > 0.01 && !SMALL;
      this.segN[f].set(nameOf(A[f])).position.set(MX + 1.0, ys[f] + 0.55, 0); this.segQ[f].set(`${A[f]} × ${f3(b[f] - bp)} = ${q[f].toFixed(0)} MeV`).position.set(MX + 1.0, ys[f] - 0.55, 0);
      this.segN[f].material.opacity = this.segQ[f].material.opacity = o;
    }
    const run = this.qs[0] * fill[0] + this.qs[1] * fill[1];
    this.total.visible = fill[0] > 0.02; this.total.set(fill[1] > 0.98 ? `about ${Q.toFixed(0)} MeV` : `${run.toFixed(0)} MeV`).position.set(MX + 1.0, h0 + h1 + 0.5, 0);
    // the peak's tag steps aside when a piece floats over it
    const near = fin.some((p, f) => Math.abs(p.x - this.ch.peak.x) < R[f] + 1.6) && u > 0.3; this.peakTag.material.opacity = near ? 0 : 1;
    // ---- captions
    const out = `${nameOf(NU)} → ${nameOf(a1)} + ${nameOf(a2)}: ${Q >= 0 ? 'about ' + Q.toFixed(0) + ' MeV released' : 'costs ' + (-Q).toFixed(0) + ' MeV'}`;
    if (t < T.st0) { this.cap.set(`U-236: ${bp.toFixed(3)} MeV per nucleon`, ACC); this.sub.set('236 nucleons, held less tightly than in the middle of the curve'); }
    else if (t < T.sc) { this.cap.set('The uranium nucleus stretches and splits', INK); this.sub.set(`into ${a1} + ${a2} nucleons`); }
    else if (t < T.land - 0.3) { this.cap.set('It splits in two, and energy flies out', HEX(C.warm)); this.sub.set(`${a1} + ${a2} = 236: the same nucleons`); }
    else if (t < T.f2) { this.cap.set('Both pieces sit higher on the curve than uranium', HEX(C.warm)); this.sub.set('the same nucleons, now bound more tightly'); }
    else { this.cap.set(out, HEX(C.warm)); this.sub.set(`the same 236 nucleons, each bound ${f2(Q / NU)} MeV more tightly on average`); }
    // the step text's result line, under the slider
    if (this.out && a1 !== this.shown) { this.shown = a1; this.out.textContent = out; this.out.classList.toggle('cost', Q < 0); }
  },
  tip(hit) {
    this.hov.material.opacity = 0; if (!hit) return '';
    const o = hit.object, a1 = this.split > 0 ? this.split : 95, A = [a1, NU - a1];
    if (o === this.pU) return `<b>U-236</b>: ${bp.toFixed(3)} MeV per nucleon, 236 nucleons<br>Click to split it again`;
    const f = this.pF.indexOf(o);
    if (f >= 0) { const a = A[f], b = bOf(a); return `<b>${nameOf(a)}</b>: ${b.toFixed(3)} MeV per nucleon, ${f3(b - bp)} MeV more than in U-236<br>${a} nucleons × ${f3(b - bp)} MeV = ${(a * (b - bp)).toFixed(0)} MeV`; }
    if (o === this.tube) { const q = qOf(a1); return `<b>Energy released</b>: about ${(q[0] + q[1]).toFixed(0)} MeV<br>each piece's nucleons × what each one gained, added up`; }
    if (o === this.ch.cols && hit.instanceId != null) {
      const a = this.ch.colA[hit.instanceId], b = bOf(a); this.hov.position.set(XA(a), this.ch.Y(b), ZF + 0.2); this.hov.material.opacity = 0.55;
      return `<b>${nameOf(a)}</b>: ${b.toFixed(3)} MeV per nucleon` + (a >= 70 && a <= 166 ? '<br>Click to split uranium here' : '');
    }
    return '';
  },
  pick(hit, S) {
    if (!hit) return; const o = hit.object;
    if (o === this.pU) { this.restart(S); return; }
    if (o === this.ch.cols && hit.instanceId != null) { const a = this.ch.colA[hit.instanceId]; if (a >= 70 && a <= 166) S.to('frag', a <= 118 ? a : NU - a, true); }
  },
};

export default s2;
