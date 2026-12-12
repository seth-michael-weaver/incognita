/* Step 3: Porter-Thomas width fluctuations. Top left, a row of peaks whose LINEAR height is each level's neutron width,
 * each with a yellow cap (its gamma width, nearly the same for all). Bottom left, the bell curve as a glass slab: a roll
 * drops a white ball onto it at x; a violet square of side |x| (area x squared) grows beside it, then reshapes into the
 * next peak at the right end of the row; a dot flies off into the pile on the right. The pile is stacked in depth (six
 * dots a layer), so its height counts the rolls; the dashed steps are the Porter-Thomas law for the same number. */
import { THREE, C, clamp, lerp, smooth, SMALL, REDUCED, label, dynLabel, ball, line, dashed, setLine, Pool } from '../engine.js?v=842dc8ba';
import { INK, SOFT, FAINT, PHOT, pt, seedPT, commitTree, startRoll, chi1cdf, PeakSet, floorStrip, put } from './common.js?v=842dc8ba';

const NT = SMALL ? 12 : 18, RX0 = -15.5, RX1 = 1.0, SLOT = (RX1 - RX0) / NT, YG = 3.2, HMEAN = 1.3, HCAP = 0.3, MAXH = 7.6;
const PX0 = 4.8, PX1 = 14.6, NB = 13, BW = (PX1 - PX0) / NB, DR = 0.17, PITCH = 0.36;
const perOf = (n) => (n > 90 ? 4 : 2);   // dots a layer: two side by side (so the height counts the rolls), 2 x 2 in depth past 90 rolls
const BX0 = -15, BX1 = -3.5, BCX = (BX0 + BX1) / 2, U = (BX1 - BX0) / 7, BY = -5.6, BH = 3.0, SQX = -1.6, SMAX = 6;
const slotX = (p) => RX0 + (p + 0.5) * SLOT, binOf = (v) => Math.min(NB - 1, Math.floor(v / 0.5));
const fx = (v) => v.toFixed(2).replace('-', '−');
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

const s3 = {
  cam: SMALL ? [[1.5, 6.5, 36], [-0.3, 2.8, 0]] : [[1.5, 7.6, 38], [-0.4, 2.9, 0]],
  build(g) {
    // ---- the row of peaks, their caps, and arrows for peaks taller than the room
    floorStrip(g, RX0 - 0.3, RX1 + 0.3, YG, -0.7, 0.7);
    this.pk = new PeakSet(g, NT + 2, { n: 18, dz: 0.3, tipMin: 99 });
    this.caps = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(C.photon).multiplyScalar(0.95) }), NT + 2);
    this.caps.count = 0; this.caps.frustumCulled = false; g.add(this.caps);
    this.arr = new THREE.InstancedMesh(new THREE.ConeGeometry(0.16, 0.38, 10), new THREE.MeshBasicMaterial({ color: C.soft }), NT + 2); this.arr.count = 0; this.arr.frustumCulled = false; g.add(this.arr);
    g.add(put(label(SMALL ? 'height: neutron width Γn (linear)' : 'peak height: neutron width Γn, linear scale', { size: 0.9, color: SOFT, weight: 600 }), RX0, 12.4, 0));
    g.add(put(label(SMALL ? 'yellow: γ width' : 'yellow cap: γ width, nearly the same on every peak', { size: 0.85, color: PHOT }), RX0, 11.35, 0));
    this.eq = put(label('equal widths: every peak the average', { size: 0.95, anchor: 'center', color: INK, weight: 600 }), (RX0 + RX1) / 2, YG + HMEAN + HCAP + 1.3, 0.7); g.add(this.eq);
    // ---- the pile of rolled widths, with the Porter-Thomas steps
    floorStrip(g, PX0 - 0.3, PX1 + 0.3, YG, -0.7, 0.7);
    this.pile = new Pool(g, 190, DR, true);
    this.ref = dashed(Array.from({ length: 2 * NB }, () => [0, YG, 0.55]), C.ink, 0.22, 0.14, 0.9); this.ref.frustumCulled = false; g.add(this.ref);
    [0, 2, 4, 6].forEach((v) => g.add(put(label(v === 6 ? '6+' : String(v), { size: 0.8, anchor: 'center', color: FAINT }), PX0 + v * 2 * BW, YG - 0.7, 0.7)));
    g.add(put(label(SMALL ? 'rolled widths' : 'pile of rolled widths', { size: 0.88, anchor: 'center', color: SOFT }), (PX0 + PX1) / 2, YG - 1.7, 0.7));
    g.add(put(label(SMALL ? '× average' : '(in units of the average)', { size: 0.8, anchor: 'center', color: FAINT }), (PX0 + PX1) / 2, YG - 2.6, 0.7));
    this.ptLab = put(label(SMALL ? 'dashed: Porter–Thomas' : 'dashed: the Porter–Thomas law', { size: 0.82, anchor: 'right', color: SOFT }), PX1 + 0.3, YG + 8.2, 0); g.add(this.ptLab);
    this.nLab = put(dynLabel({ size: 0.8, anchor: 'right', color: FAINT }), PX1 + 0.3, YG + 7.25, 0); g.add(this.nLab);
    // ---- the bell curve as a translucent slab, its ticks, the ball and the square
    const sh = new THREE.Shape(); sh.moveTo(BX0, BY); for (let i = 0; i <= 70; i++) { const x = -3.5 + (7 * i) / 70; sh.lineTo(BCX + x * U, BY + BH * Math.exp((-x * x) / 2)); } sh.lineTo(BX1, BY); sh.closePath();
    const bg = new THREE.ExtrudeGeometry(sh, { depth: 0.9, bevelEnabled: false, curveSegments: 1 }); bg.translate(0, 0, -0.45);
    g.add(new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ color: 0x8796b5, emissive: 0x24304a, emissiveIntensity: 0.6, roughness: 0.4, transparent: true, opacity: 0.32, depthWrite: false })));
    const top = []; for (let i = 0; i <= 70; i++) { const x = -3.5 + (7 * i) / 70; top.push([BCX + x * U, BY + BH * Math.exp((-x * x) / 2), 0.46]); }
    g.add(line(top, C.soft, 0.9), line([[BX0 - 0.3, BY, 0.46], [BX1 + 0.3, BY, 0.46]], C.soft, 0.5));
    [-2, 0, 2].forEach((v) => g.add(put(label(String(v).replace('-', '−'), { size: 0.8, anchor: 'center', color: FAINT }), BCX + v * U, BY - 0.7, 0.46)));
    g.add(put(label('bell-curve number x', { size: 0.88, anchor: 'center', color: SOFT }), BCX, BY + BH + 0.85, 0));
    this.ball = ball(C.ink, 0.24, 0.5); g.add(this.ball);
    this.sq = new THREE.Group(); const pg = new THREE.PlaneGeometry(1, 1); pg.translate(0.5, 0.5, 0);
    this.sq.add(new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ color: C.accent, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide })), line([[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 0]], C.accent, 1));
    g.add(this.sq);
    this.dl = dashed([[0, 0, 0.5], [1, 1, 0.5]], C.faint, 0.15, 0.12, 0.6); this.dl.frustumCulled = false; g.add(this.dl);
    this.rl = put(dynLabel({ size: 0.9, anchor: 'left', color: INK, weight: 600 }), SQX, BY + 0.8, 0.5); g.add(this.rl);
    this.pickables = [this.pk.mesh, this.pile.m];
  },
  enter(S) { S.set('mode', 'widths'); S.to('ptMix', 1); if (!pt.trees.length) seedPT(); },
  frame(S, dt) {
    // ---- the roll's timeline (as in 2D); with reduced motion a roll lands at once
    pt.auto += dt; if (!pt.roll && pt.auto > 2.6 && pt.pile.length < 70) startRoll(S);
    if (REDUCED && pt.roll) { commitTree(); pt.pile.push(pt.roll.z * pt.roll.z); pt.last = pt.roll.z; pt.roll = null; }
    let rl = pt.roll; const age = rl ? S.time - rl.t0 : 0;
    if (rl && age >= 1.9) commitTree();
    if (rl && age >= 2.5) { pt.pile.push(rl.z * rl.z); pt.last = rl.z; pt.roll = null; rl = null; }
    while (pt.trees.length > NT) pt.trees.shift();
    while (pt.pile.length > 160) pt.pile.shift();
    // ---- the row
    const a = dt > 0 ? 1 - Math.exp(-6 * dt) : 1, off = NT - pt.trees.length, pk = this.pk, w = SLOT * 0.62; pk.begin(); let nc = 0, na = 0;
    pt.trees.forEach((t, i) => {
      const p = i + off; if (t.pos === 99) t.pos = p; t.pos += (p - t.pos) * a;
      const raw = lerp(1, t.z2, S.ptMix) * HMEAN, h = Math.min(MAXH, raw), x = slotX(t.pos);
      pk.add(x, YG, 0, h, w, C.cool, { meta: t });
      const chh = HCAP * t.gg; this.caps.setMatrixAt(nc++, _m.compose(_p.set(x, YG + h + chh / 2, 0), _q, _s.set(w * 0.75, chh, 0.5)));
      if (raw > MAXH + 0.05) this.arr.setMatrixAt(na++, _m.compose(_p.set(x, YG + h + chh + 0.45, 0), _q, _s.set(1, 1, 1)));
    });
    pk.end(); this.caps.count = nc; this.caps.instanceMatrix.needsUpdate = true; this.arr.count = na; this.arr.instanceMatrix.needsUpdate = true;
    this.eq.visible = S.ptMix < 0.5;
    // ---- the pile, six dots a layer
    const cnt = new Array(NB).fill(0), pl = this.pile, PER = perOf(pt.pile.length); pl.begin();
    for (const v of pt.pile) { const b = binOf(v), k = cnt[b]++, wk = k % PER, ix = wk % 2, iz = Math.floor(wk / 2); pl.add(PX0 + (b + 0.5) * BW + (ix - 0.5) * PITCH, YG + DR + Math.floor(k / PER) * PITCH, (iz - 0.5) * PITCH, C.accent, 1, 1.15); }
    const N = pt.pile.length, rp = [];
    for (let b = 0; b < NB; b++) { const p = b < NB - 1 ? chi1cdf((b + 1) * 0.5) - chi1cdf(b * 0.5) : 1 - chi1cdf(6), hh = Math.min(MAXH, ((N * p) / PER) * PITCH); rp.push([PX0 + b * BW, YG + hh, 0.55], [PX0 + (b + 1) * BW, YG + hh, 0.55]); }
    setLine(this.ref, rp);
    this.nLab.set(`${N} rolls so far`);
    // the two captions sit just above the pile (or its dashed law), whichever is taller
    let topY = 0; for (let b = 0; b < NB; b++) topY = Math.max(topY, Math.ceil(cnt[b] / PER) * PITCH, rp[2 * b][1] - YG);
    const ly = YG + Math.min(MAXH, topY) + 2.0; this.ptLab.position.y = ly; this.nLab.position.y = ly - 0.95;
    // ---- the roll: ball onto the bell, the square, the reshaping into a peak, the dot into the pile
    this.ball.visible = this.sq.visible = this.dl.visible = false; let txt = '';
    if (rl) {
      const z = clamp(rl.z, -3.4, 3.4), lx = BCX + z * U, ly = BY + BH * Math.exp((-z * z) / 2), s = Math.min(Math.abs(z) * U, SMAX);
      if (age < 0.6) { const f = smooth(0, 0.6, age); this.ball.visible = true; this.ball.position.set(lx, lerp(BY + BH + 2.6, ly + 0.24, f * f), 0); this.ball.scale.setScalar(1); }
      else if (age < 1.9) { this.ball.visible = true; this.ball.position.set(lx, ly + 0.24, 0); this.ball.scale.setScalar(Math.max(0.01, 1 - smooth(1.4, 1.9, age))); }
      if (age >= 0.6 && age < 1.9) {
        const k = age < 1.2 ? smooth(0.6, 1.2, age) : 1, m = smooth(1.2, 1.9, age);
        const tx = slotX(NT - 1), th = Math.min(MAXH, lerp(1, z * z, S.ptMix) * HMEAN), tw = SLOT * 0.3;
        const rx = lerp(SQX, tx - tw / 2, m), rw = lerp(s * k, tw, m), rh = lerp(s * k, th, m), yb = lerp(BY, YG, m);
        this.sq.visible = true; this.sq.position.set(rx, yb, 0.5); this.sq.scale.set(Math.max(rw, 1e-3), Math.max(rh, 1e-3), 1);
        if (m < 0.3) { this.dl.visible = true; setLine(this.dl, [[lx, ly, 0.5], [SQX, BY, 0.5]]); txt = `x = ${fx(z)}  →  x² = ${(z * z).toFixed(2)}`; this.rl.position.set(SQX + Math.max(s, 1.6) * k + 0.5, BY + 0.8, 0.5); }
      }
      if (age >= 1.9) {
        const f = smooth(1.9, 2.5, age), b = binOf(z * z), th = Math.min(MAXH, lerp(1, z * z, S.ptMix) * HMEAN);
        pl.add(lerp(slotX(NT - 1), PX0 + (b + 0.5) * BW, f), lerp(YG + th + HCAP, YG + (Math.floor(cnt[b] / PER) + 0.5) * PITCH, f) + Math.sin(Math.PI * f) * 1.8, 0, C.accent, 1.3, 1.3);
      }
    } else if (REDUCED && pt.last != null) { txt = `last roll: x = ${fx(pt.last)}  →  x² = ${(pt.last * pt.last).toFixed(2)}`; this.rl.position.set(SQX + 0.4, BY + 0.8, 0.5); }
    else { txt = 'press Roll a width'; this.rl.position.set(SQX + 0.4, BY + 0.8, 0.5); }
    pl.end();
    this.rl.visible = !!txt; if (txt) this.rl.set(txt, txt.startsWith('press') ? FAINT : INK);
  },
  tip(hit, S) {
    if (!hit) return '';
    if (hit.object === this.pile.m) { const n = pt.pile.length, lo = pt.pile.filter((v) => v < 0.5).length; return n ? `<b>${n} rolled widths</b><br>${Math.round((100 * lo) / n)}% are under half the average; the largest is ${Math.max(...pt.pile).toFixed(1)} × the average` : ''; }
    const t = this.pk.metaOf(hit); if (!t) return '';
    return S.ptMix < 0.5 ? '<b>Equal widths</b><br>every peak drawn at the average neutron width' : `<b>Neutron width Γn = ${t.z2.toFixed(2)} × the average</b><br>the square of one bell-curve number<br>yellow cap: γ width ${t.gg.toFixed(2)} × its average`;
  },
};
export default s3;
