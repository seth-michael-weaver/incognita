import { THREE, C, HEX, clamp, lerp, smooth, TAU, SMALL, REDUCED, label, dynLabel, glowSprite, dashed, setLine, Sparks } from '../engine.js?v=3b095466';
import { INK, SOFT, FAINT, ACC, GREEN, DELTA, LEVELS, NLOW, NTOP, WANT, CTSTAR, lnRhoFG, ctAt, rhoCT, ctCount, put, Bars, segs } from './common.js?v=3b095466';

// ================================================================ step 3: the composite level density
// A terrain seen from the front and a little above: energy runs to the right (0-16 MeV), height is the level density on a
// log scale (ruler at the left: 1, 10, 100 ... levels per MeV). The hillside is the Fermi gas, ln rho(E), extruded into
// depth. Bottom left stands the stack of counted levels (levels 2-20 of the 2D chapter's scheme). The plank is the
// constant-temperature law, tangent to the hill at the joint (same height, same slope): drag the matching energy and the
// joint slides along the hill while the plank pivots. Where the plank crosses the stack it either sinks below the top
// (too few levels predicted: a blue gap with sparks), floats above it (too many), or rests on it (equal: green). The two
// rung stacks below compare the counts: 18 counted against what the plank predicts between levels 2 and 20.
const EM = 16, XA = -11, XB = 11, HY = 11, ZB = -3.4, ZF = 0.6, LNMIN = -1.3, LNMAX = lnRhoFG(EM) + 0.4;
const X = (E) => XA + ((XB - XA) * E) / EM, Y = (v) => (HY * (v - LNMIN)) / (LNMAX - LNMIN);
const EP = 0.5 * (LEVELS[NLOW] + LEVELS[NTOP]), TOPV = Math.log(rhoCT(EP, CTSTAR)), PX = X(EP), PW = 0.55;
const SY = -9.1, SPC = 0.2, CAP = 32, SXC = SMALL ? -4.4 : -3.6, SXP = SMALL ? 4.0 : 3.6, SW = SMALL ? 2.4 : 3.0, SUP = ['', '', '', '', '10⁴', '10⁵', '10⁶'];

const join = {
  cam: SMALL ? [[1.0, 5.2, 32], [0.2, 0.8, 0]] : [[2.5, 6.8, 33.5], [0.6, 0.9, 0]],
  build(g) {
    // ---- the axes, behind the terrain: a decade grid, the ruler, the energy ticks
    const RX = XA - 0.6, grid = [], tk = [[[RX, 0, ZF], [RX, HY + 0.2, ZF]], [[RX, 0, ZF], [XB + 0.3, 0, ZF]]];
    for (let d = 0; d <= 5; d++) {
      const y = Y(d * Math.LN10); if (y > HY) break; grid.push([[RX, y, ZB - 0.05], [XB, y, ZB - 0.05]]); tk.push([[RX - 0.22, y, ZF], [RX, y, ZF]]);
      g.add(put(label(d < 4 ? String(10 ** d) : SUP[d], { size: 0.72, anchor: 'right', color: SOFT }), RX - 0.3, y, ZF));
    }
    for (let E = 0; E <= EM; E += 2) { tk.push([[X(E), 0, ZF], [X(E), -0.22, ZF]]); g.add(put(label(String(E), { size: 0.72, anchor: 'center', color: SOFT }), X(E), -0.75, ZF)); }
    g.add(segs(grid, C.line, 0.9), segs(tk, C.soft, 0.7));
    g.add(put(label('levels per MeV (log scale)', { size: 0.78, anchor: 'left', color: SOFT }), RX - 0.4, HY + 0.85, ZF));
    g.add(put(label('energy, MeV', { size: 0.78, anchor: 'right', color: SOFT }), XB + 0.3, -1.6, ZF));
    // ---- the Fermi-gas hillside: a top surface in depth, a translucent front face, a bright edge
    const pts = []; for (let i = 0; i <= 160; i++) { const E = DELTA + 0.6 + ((EM - DELTA - 0.6) * i) / 160; pts.push([X(E), Y(lnRhoFG(E))]); }
    const top = [], tc = [], front = [], fc = [], cs = new THREE.Color(0x8fa3c4), cd = new THREE.Color(0x141b2c);
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
      top.push(x0, y0, ZF, x1, y1, ZF, x1, y1, ZB, x0, y0, ZF, x1, y1, ZB, x0, y0, ZB);
      const k0 = 0.35 + 0.45 * (y0 / HY), k1 = 0.35 + 0.45 * (y1 / HY);
      for (const [k, z] of [[k0, ZF], [k1, ZF], [k1, ZB], [k0, ZF], [k1, ZB], [k0, ZB]]) { const c = cd.clone().lerp(cs, k * (z === ZF ? 1 : 0.55)); tc.push(c.r, c.g, c.b); }
      front.push(x0, y0, ZF, x0, 0, ZF, x1, 0, ZF, x0, y0, ZF, x1, 0, ZF, x1, y1, ZF);
      for (const a of [0.22, 0, 0, 0.22, 0, 0.22]) fc.push(cs.r, cs.g, cs.b, a);
    }
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(top, 3)); tg.setAttribute('color', new THREE.Float32BufferAttribute(tc, 3)); tg.computeVertexNormals();
    this.hill = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05, side: THREE.DoubleSide, emissive: 0x1a2236, emissiveIntensity: 0.4 })); g.add(this.hill);
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(front, 3)); fg.setAttribute('color', new THREE.Float32BufferAttribute(fc, 4));
    g.add(new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide })));
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts.map(([x, y]) => new THREE.Vector3(x, y, ZF + 0.02))), new THREE.LineBasicMaterial({ color: C.ink })));
    // ---- the counted levels: a stack of 18 rungs whose top is where the matched plank passes
    const pyTop = Y(TOPV); this.pyTop = pyTop;
    const st = new Bars(g, WANT + 2); st.begin();
    for (let k = 0; k < WANT; k++) st.add(PX, lerp(0.15, pyTop, (k + 1) / WANT) - 0.05, ZF + 0.02, 2 * PW, 0.05, C.ink, 1, 0.95);
    st.end();
    g.add(segs([[[PX - PW, 0, ZF], [PX - PW, pyTop, ZF]], [[PX + PW, 0, ZF], [PX + PW, pyTop, ZF]]], C.soft, 0.8));
    this.stackHit = new THREE.Mesh(new THREE.BoxGeometry(2 * PW, pyTop, 1.4), new THREE.MeshBasicMaterial({ visible: false })); this.stackHit.position.set(PX, pyTop / 2, ZF - 0.7); g.add(this.stackHit);
    g.add(put(label('counted levels', { size: SMALL ? 0.6 : 0.76, anchor: 'left', color: INK }), PX + PW + 0.3, 0.6, ZF + 0.3));
    // ---- the plank, the joint, the gap
    this.plankM = new THREE.MeshStandardMaterial({ color: C.accent, emissive: C.accent, emissiveIntensity: 0.35, roughness: 0.45, metalness: 0.1 });
    this.plank = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), this.plankM); g.add(this.plank);
    this.joint = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 14), new THREE.MeshBasicMaterial({ color: C.accent })); g.add(this.joint);
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.04, 8, 48), new THREE.MeshBasicMaterial({ color: C.accent, transparent: true, opacity: 0.6 })); g.add(this.ring);
    this.green = glowSprite(C.fission, 8, 0); g.add(this.green);
    this.seat = glowSprite(C.accent, 2.4, 0); this.seat.position.set(PX, pyTop, ZF); g.add(this.seat);
    this.gapL = dashed([[PX, 0, ZF + 0.1], [PX, 1, ZF + 0.1]], C.accent, 0.12, 0.1); g.add(this.gapL);
    this.gapT = put(label('gap', { size: 0.76, anchor: 'right', color: ACC, weight: 600 }), PX - PW - 0.25, pyTop, ZF + 0.3); g.add(this.gapT);
    this.sparks = new Sparks(g, 120, 0.07);
    this.lPlank = dynLabel({ size: SMALL ? 0.62 : 0.78, anchor: 'left', weight: 600 }); this.lJoint = dynLabel({ size: SMALL ? 0.62 : 0.78, anchor: 'left', weight: 600 });
    this.lHill = put(label('Fermi-gas hillside', { size: 0.82, anchor: 'center', color: INK }), X(13.2), Y(lnRhoFG(13.2)) + 1.1, ZF); g.add(this.lPlank, this.lJoint, this.lHill);
    // ---- the two rung stacks below: counted against predicted
    this.stk = new Bars(g, 2 * CAP + 4);
    g.add(segs([[[SXC - SW / 2 - 0.5, SY - 0.05, 0], [SXC + SW / 2 + 0.5, SY - 0.05, 0]], [[SXP - SW / 2 - 0.5, SY - 0.05, 0], [SXP + SW / 2 + 0.5, SY - 0.05, 0]]], C.faint, 0.8));
    this.lC = put(label(`${WANT} counted`, { size: 0.8, anchor: 'left', color: INK }), SXC + SW / 2 + 0.35, SY + (WANT * SPC) / 2, 0); g.add(this.lC);
    this.lP = dynLabel({ size: 0.8, anchor: 'left', weight: 600 }); this.lMore = dynLabel({ size: 0.72, anchor: 'center', weight: 600 }); g.add(this.lP, this.lMore);
    this.cap = put(dynLabel({ size: SMALL ? 0.82 : 0.95, anchor: 'center', weight: 600, serif: true }), 0, SY - 1.0, 0); g.add(this.cap);
    this.pickables = [this.stackHit, this.hill, this.plank, this.joint];
    this.sparkAcc = 0; this.got = 0; this._v = new THREE.Vector3(); this._u = new THREE.Vector3();
  },
  frame(S, dt) {
    const Ex = clamp(S.Ex, 4.5, 12), ct = ctAt(Ex), now = S.time;
    const got = ctCount(ct, LEVELS[NLOW], LEVELS[NTOP]), ok = Math.abs(got / WANT - 1) < 0.08; this.got = got; this.ct = ct;
    S.snap = dt > 0 ? S.snap + ((ok ? 1 : 0) - S.snap) * (1 - Math.exp(-8 * dt)) : ok ? 1 : 0;
    const pyTop = this.pyTop, plankV = (E) => Math.log(rhoCT(E, ct)), eL = 0.2, wob = ok || REDUCED ? 0 : Math.sin(now * 7) * 0.08;
    let yL = Y(plankV(eL)), yAtP = Y(plankV(EP));
    const snapDy = (pyTop - yAtP) * S.snap; yL += (snapDy * (Ex - eL)) / (Ex - EP); yAtP += snapDy;
    const jx = X(Ex), jy = Y(lnRhoFG(Ex)), col = S.snap > 0.5 ? C.fission : C.accent, colH = HEX(col);
    // the plank from its left end to the joint
    let x0 = X(eL), y0 = yL + wob; if (y0 < 0) { const u = -y0 / (jy - y0); x0 += u * (jx - x0); y0 = 0; }   // the plank rests on the floor of the chart
    const L = Math.hypot(jx - x0, jy - y0);
    this.plank.position.set((x0 + jx) / 2, (y0 + jy) / 2, (ZB + ZF) / 2); this.plank.rotation.z = Math.atan2(jy - y0, jx - x0); this.plank.scale.set(L, 0.26, ZF - ZB);
    this.plankM.color.setHex(col); this.plankM.emissive.setHex(col);
    this.joint.position.set(jx, jy, ZF + 0.05); this.joint.material.color.setHex(col);
    this.ring.position.copy(this.joint.position); this.ring.material.color.setHex(col); this.ring.scale.setScalar(1 + (REDUCED ? 0 : 0.1 * Math.sin(now * 3)));
    this.green.position.set((x0 + jx) / 2, (y0 + jy) / 2, ZF); this.green.scale.setScalar(L * 0.55); this.green.material.opacity = 0.018 * S.snap;   // a faint halo only: the colour change says it
    // the contact at the stack: a gap with sparks, or a clean seat
    const ys = Math.min(yAtP, pyTop), ye = Math.max(yAtP, pyTop);
    this.gapL.visible = this.gapT.visible = !ok && ye - ys > 0.08;
    if (this.gapL.visible) { setLine(this.gapL, [[PX, ys, ZF + 0.1], [PX, ye, ZF + 0.1]]); this.gapT.position.y = (ys + ye) / 2 + (ye - ys < 0.9 ? 0.55 : 0); }
    this.seat.material.color.setHex(ok ? C.fission : C.accent); this.seat.material.opacity = ok ? 0.5 : 0.35 + (REDUCED ? 0 : 0.2 * Math.sin(now * 17));
    if (!ok && dt > 0) { this.sparkAcc += dt; while (this.sparkAcc > 0.03) { this.sparkAcc -= 0.03; const a = Math.random() * TAU, b = (Math.random() - 0.5) * 2; this.sparks.spawn(this._v.set(PX, pyTop, ZF), this._u.set(Math.cos(a) * 2.2, Math.sin(a) * 2.2, b), C.accent, 0.35, 1, 2); } }
    this.sparks.update(dt);
    // labels
    // the plank's name sits above its middle stretch, between the counted stack and the joint
    // it starts just right of the ruler and sits above the plank's highest point under it (the plank rises to the right)
    this.lPlank.set(SMALL ? 'the plank' : 'constant-temperature plank', colH);
    const lx0 = XA + 0.35, lxEnd = lx0 + this.lPlank.scale.x * 0.92, lx1 = Math.min(lxEnd, jx), yUnder = lx1 <= x0 ? 0 : y0 + ((jy - y0) * (lx1 - x0)) / Math.max(0.1, jx - x0);
    let yLab = Math.max(yUnder, 0) + 0.95;
    if (lxEnd > jx - 0.8) yLab = Math.max(yLab, jy + 1.05, Y(lnRhoFG(clamp(((lxEnd - XA) * EM) / (XB - XA), DELTA + 0.6, EM))) + 0.7);   // clear of the joint's ring and the hill
    if (this.gapT.visible && lxEnd > PX - PW - 2.2) yLab = Math.max(yLab, this.gapT.position.y + (SMALL ? 1.2 : 0.9));   // above the 'gap' tag
    this.lPlank.position.set(lx0, yLab, ZF + 0.3);
    this.lJoint.set(`joint ${Ex.toFixed(1)} MeV`, colH).position.set(jx + 0.6, jy - 0.85, ZF + 0.3);
    // the two stacks
    const m = Math.min(CAP, Math.round(got)), S2 = this.stk; S2.begin();
    for (let k = 0; k < WANT; k++) S2.add(SXC, SY + (k + 0.5) * SPC - 0.05, 0, SW, 0.1, C.ink, 1, 0.95);
    for (let k = 0; k < m; k++) S2.add(SXP, SY + (k + 0.5) * SPC - 0.05, 0, SW, 0.1, col, 1, 0.95);
    S2.end();
    this.lP.set(`${got < 999 ? Math.round(got) : '999+'} predicted`, colH).position.set(SXP + SW / 2 + 0.35, SY + (Math.max(m, 1) * SPC) / 2, 0);
    this.lMore.visible = got > CAP + 0.5; if (this.lMore.visible) this.lMore.set(`+${Math.round(got - CAP)} more`, colH).position.set(SXP, SY + CAP * SPC + 0.45, 0);
    this.cap.set(ok ? 'equal: the plank rests on the counted rungs' : got < WANT ? 'too few: the plank is too steep and sinks' : 'too many: the plank is too shallow and floats', ok ? HEX(C.fission) : SOFT);
  },
  tip(hit) {
    if (!hit || !this.ct) return '';
    const o = hit.object;
    if (o === this.stackHit) return `<b>Counted levels</b><br>${WANT} measured levels between ${LEVELS[NLOW]} and ${LEVELS[NTOP]} MeV.`;
    if (o === this.plank || o === this.joint) return `<b>Constant temperature</b><br>T ≈ ${this.ct.T.toFixed(2)} MeV: ρ multiplies by e every ${this.ct.T.toFixed(2)} MeV. It predicts ${Math.round(this.got)} levels where ${WANT} are counted.`;
    const E = clamp((hit.point.x - XA) / ((XB - XA) / EM), DELTA + 0.6, EM); return `<b>Fermi gas at ${E.toFixed(1)} MeV</b><br>about ${Math.round(Math.exp(lnRhoFG(E))).toLocaleString('en-US')} levels per MeV`;
  },
};
export default join;
