import { THREE, C, clamp, lerp, SMALL, REDUCED, label, glowSprite, ball, arrow } from '../engine.js?v=1c56e83d';
import { INK, SOFT, WARM, GREEN, COOL, LOG10E, PB, lnRhoF, TF, Fmatch, lowLim, rootOf, Tmemp, board, Ribbon, Columns, bar, tagLabel, decLab, put, LS } from './common.js?v=1c56e83d';
import { fmtRho } from './s1.js?v=1c56e83d';

// ================================================================ step 4: when there is no joint
// The lead-like nucleus (A = 208, δW = −8 MeV) on the same kind of chart. Its Fermi gas (blue columns and line) is held
// far down; no tangent meets the counted levels, so the code falls back on rules of thumb: the joint at Eₓ = 2.33 +
// 253/A + Δ and the empirical temperature for the line below (orange). Values agree at the joint, slopes do not: the two
// arrows at the joint point different ways, a kink you can see in the skyline. "Tangent at the fallback energy" swings
// the line (and its columns, now green) to the Fermi gas's own temperature there: the kink goes. Below, a strip of
// F(Eₓ) shows why: it never reaches zero.
const n = PB, EMAX = 10, NB = 40, NP = 120;
const X0 = -14, X1 = 14, Y0 = -2.4, Y1 = 10.8, GY0 = -11.8, GY1 = -7.8;
const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), clamp(t, 0, 1)).getHex();

export default {
  cam: SMALL ? [[2, 2, 40], [0.6, -0.2, 0]] : [[3, 2.4, 37.5], [0.6, -0.2, 0]],
  build(g, S) {
    const B = (this.B = board(g, { x0: X0, x1: X1, y0: Y0, y1: Y1, xr: [0, EMAX], yr: [-1, 8], depth: 2, xt: [0, 2, 4, 6, 8, 10], yt: [-1, 0, 1, 2, 3, 4, 5, 6, 7, 8], yf: decLab, xTitle: 'E (MeV)', title: SMALL ? 'level density ρ (per MeV), lead-like, A = 208' : 'level density ρ (states per MeV), lead-like nucleus (A = 208, δW = −8 MeV)', ls: 0.8 * LS }));
    this.cols = new Columns(g, NB, { depth: 2, y0: Y0, y1: Y1 });
    this.Tm = Tmemp(n); this.Exm = n.Exmemp; this.Tfg = TF(n, this.Exm, n.dW);
    // the Fermi gas: dashed below the joint (not used there), solid above
    const Yd = (this.Yd = (ln) => B.Y(ln * LOG10E)), lo = [], hi = [];
    for (let i = 0; i < NP; i++) { const e = lerp(n.D + 0.4, this.Exm, i / (NP - 1)); lo.push([B.X(e), Yd(lnRhoF(n, e, n.dW))]); }
    for (let i = 0; i < NP; i++) { const e = lerp(this.Exm, EMAX, i / (NP - 1)); hi.push([B.X(e), Yd(lnRhoF(n, e, n.dW))]); }
    new Ribbon(g, NP, { color: 0x5d8db4, width: 0.1, z: 0.1 }).set(lo.map((p) => p[0]), lo.map((p) => p[1]), NP, Y0, Y1, [0.3, 0.25]);
    new Ribbon(g, NP, { color: 0x9fe2ff, width: 0.22, z: 0.12, outline: true }).set(hi.map((p) => p[0]), hi.map((p) => p[1]), NP, Y0, Y1);
    this.ct = new Ribbon(g, 4, { color: C.warm, width: 0.28, z: 0.16, outline: true });
    // the joint and its two slopes
    this.jx = B.X(this.Exm); this.jy = Yd(lnRhoF(n, this.Exm, n.dW));
    this.joint = put(ball(C.warm, 0.32, 0.9), this.jx, this.jy, 0.4); this.jGlow = put(glowSprite(C.warm, 2.6, 0.5), this.jx, this.jy, 0.4); g.add(this.joint, this.jGlow);
    this.aBelow = arrow(C.warm, 0.075); this.aAbove = arrow(C.cool, 0.075); g.add(this.aBelow, this.aAbove);
    this.lBelow = tagLabel({ size: 0.82 * LS, color: WARM, anchor: 'left' }); this.lAbove = tagLabel({ size: 0.82 * LS, color: COOL, anchor: 'left' }); g.add(this.lBelow, this.lAbove);
    this.tB = tagLabel({ size: 0.74 * LS, color: WARM, anchor: 'left', weight: 500 }).set('slope from below'); this.tA = tagLabel({ size: 0.74 * LS, color: COOL, anchor: 'right', weight: 500 }).set('slope above'); g.add(this.tB, this.tA);
    this.verdict = put(tagLabel({ size: 1.05 * LS, color: WARM, serif: true }), (X0 + X1) / 2, Y0 - 2.15, 0.6); g.add(this.verdict);
    this.lAbove.set(SMALL ? `above: Fermi gas, T = ${this.Tfg.toFixed(2)} MeV` : `above: Fermi gas, T = ${this.Tfg.toFixed(2)} MeV`).position.set(this.jx + 0.9, this.jy - 1.15, 0.8);
    // ---- the strip: F(Ex) over the search interval, never zero
    const x1 = lowLim(n, n.dW), x2 = 19 + 300 / n.A, r = rootOf(n, n.dW);
    const F = board(g, { x0: X0, x1: X1, y0: GY0, y1: GY1, xr: [x1, x2], yr: [0, 1], depth: 0.3, xt: [4, 8, 12, 16, 20], yt: [], xTitle: 'Eₓ (MeV)', title: r ? 'F changes sign: a root exists' : 'F(Eₓ) never reaches zero: no matching energy', titleColor: WARM, ls: 0.8 * LS });
    const pts = []; let mn = Infinity, mx = -Infinity; for (let i = 0; i <= 100; i++) { const e = lerp(x1, x2, i / 100), f = Fmatch(n, e, n.dW); if (isFinite(f)) { pts.push([e, f]); mn = Math.min(mn, f); mx = Math.max(mx, f); } }
    const span = Math.max(Math.abs(mn), Math.abs(mx), 1), Yf = (f) => lerp(GY0, GY1, 0.5 + 0.5 * clamp((Math.sign(f) * Math.log1p(Math.abs(f))) / Math.log1p(span), -1, 1));
    g.add(bar(C.soft, 0.7).setAB(X0, Yf(0), X1, Yf(0), 0.05, 0.05), put(label('F = 0', { size: 0.8 * LS, anchor: 'right', color: SOFT }), X0 - 0.45, Yf(0), 0.3));
    new Ribbon(g, 101, { color: C.warm, width: 0.17, z: 0.1 }).set(pts.map((p) => F.X(p[0])), pts.map((p) => Yf(p[1])), pts.length);
    this.pickables = [this.cols.m, this.joint]; this.key = '';
  },
  enter(S) { S.set('mode', 'fail'); },
  mount(S) { if (S.pressTang) S.pressTang(S.target.tang > 0.5); },
  frame(S, dt) {
    const B = this.B, Yd = this.Yd, tg = clamp(S.tang, 0, 1), key = tg.toFixed(4);
    if (key !== this.key) {
      this.key = key; const Tuse = lerp(this.Tm, this.Tfg, tg), lnF = (e) => lnRhoF(n, e, n.dW), Exm = this.Exm;
      const E0 = Exm - Tuse * (Math.log(Tuse) + lnF(Exm)), lnct = (e) => (e - E0) / Tuse - Math.log(Tuse), jump = Tuse / this.Tfg - 1, kink = Math.abs(jump) > 0.03;
      this.q = { Tuse, E0, jump };
      const col = mix(C.warm, C.fission, tg), colTxt = tg > 0.5 ? GREEN : WARM;
      this.ct.mat.color.setHex(col); this.ct.set([B.X(0.5), B.X(Exm)], [Yd(lnct(0.5)), Yd(lnct(Exm))], 2, B.y0, B.y1);
      const cl = this.cols, w = (B.x1 - B.x0) / NB; cl.begin();
      for (let b = 0; b < NB; b++) {
        const e = (b + 0.5) * (EMAX / NB); if (e < 0.5) continue; const below = e < Exm, l = below ? lnct(e) : lnF(e); if (!isFinite(l)) continue;
        const top = Math.min(B.y1, Yd(l)); if (top <= B.y0 + 0.02) continue;
        cl.add(B.X(e), w * 0.82, B.y0, top, below ? col : C.cool, below ? 0.55 : 0.6, { e, l: l * LOG10E, below });
      }
      cl.end();
      // the two slopes as arrows out of the joint: where the line from below heads, and where the Fermi gas heads.
      // With a kink they part; with the tangent they lie on top of each other.
      const L = 3.6, dir = (T) => { const dx = B.X(Exm + 1) - this.jx, dy = Yd(lnF(Exm) + 1 / T) - this.jy, l = Math.hypot(dx, dy); return [dx / l, dy / l]; };
      const d1 = dir(Tuse), d2 = dir(this.Tfg), J = new THREE.Vector3(this.jx, this.jy, 0.4);
      this.aBelow.set(J, new THREE.Vector3(this.jx + d1[0] * L, this.jy + d1[1] * L, 0.55), 0.075); this.aBelow.mat.color.setHex(col); this.aBelow.mat.emissive.setHex(col);
      this.aAbove.set(J, new THREE.Vector3(this.jx + d2[0] * L, this.jy + d2[1] * L, 0.4), 0.075);
      this.tB.position.set(this.jx + d1[0] * L + 0.35, this.jy + d1[1] * L - 0.1, 0.8); this.tB.set(tg > 0.5 ? 'slope from below (same)' : 'slope from below', colTxt);
      this.tA.position.set(this.jx + d2[0] * L - 0.45, this.jy + d2[1] * L + 0.2, 0.8);
      this.joint.material.color.setHex(kink ? C.warm : C.fission); this.joint.material.emissive.setHex(kink ? C.warm : C.fission); this.jGlow.material.color.setHex(kink ? C.warm : C.fission);
      const eb = 0.7; this.lBelow.set(`below: T = ${Tuse.toFixed(2)} MeV (${tg > 0.5 ? 'Fermi-gas T' : 'empirical T'})`, colTxt).position.set(B.X(eb), Yd(lnct(eb + 0.6)) + 1.0, 0.8);
      this.verdict.set(Math.abs(jump) > 0.005 ? `slope jumps by ${(100 * jump).toFixed(0)} % at Eₓ = ${Exm.toFixed(2)} MeV` : `tangent at Eₓ = ${Exm.toFixed(2)} MeV: no jump`, Math.abs(jump) > 0.005 ? WARM : GREEN);
    }
    this.jGlow.material.opacity = REDUCED ? 0.5 : 0.42 + 0.16 * Math.sin(S.time * 4);
    const s = REDUCED ? 2.6 : 2.6 + 0.35 * Math.sin(S.time * 4); this.jGlow.scale.setScalar(s);
  },
  tip(hit) {
    if (!hit) return ''; const o = hit.object;
    if (o === this.joint && this.q) return `<b>The joint at Eₓ = ${this.Exm.toFixed(2)} MeV</b><br>(the rule of thumb 2.33 + 253/A + Δ). Slope below: 1/${this.q.Tuse.toFixed(2)} per MeV; above: 1/${this.Tfg.toFixed(2)} per MeV.`;
    if (o === this.cols.m && hit.instanceId != null) { const q = this.cols.info[hit.instanceId]; if (!q) return ''; return `<b>E = ${q.e.toFixed(2)} MeV</b><br>${q.below ? 'constant temperature' : 'Fermi gas'}: about ${fmtRho(Math.pow(10, q.l))} states per MeV`; }
    return '';
  },
};
