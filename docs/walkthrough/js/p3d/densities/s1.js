import { THREE, C, HEX, clamp, TAU, SMALL, REDUCED, label, dynLabel, glowSprite, ball } from '../engine.js?v=1c56e83d';
import { INK, SOFT, FAINT, WARM, COOL, LOG10E, MID, aU, lnRhoF, board, Ribbon, Columns, bar, tagLabel, decLab, put, supN, LS } from './common.js?v=1c56e83d';

// ================================================================ step 1: the Fermi gas with damped shell effects
// Two charts facing you, as in the 2D page. Top: a(U)/ã against U, a thin line for each of several shell corrections
// δW (−6 … +4 MeV) and yours bold (blue); an orange ball rides your curve and reads out U, a and T ≈ √(U/a).
// Bottom: the Fermi-gas level density for A = 56 on a log scale, drawn as a skyline of glowing columns (one per
// half-MeV, as tall as ρ_F there), with the δW = 0 curve dashed for comparison; at 8 MeV an orange bracket shows the
// factor between them. Slide δW and the whole skyline sinks (negative δW: a closed shell) or rises.
const n = MID, UMAX = 30, EMAX = 25, NB = 50, NF = 120, NP = 160;
const UX0 = -14, UX1 = 14, UY0 = 7.6, UY1 = 13.6;      // the a(U)/ã board
const RX0 = -14, RX1 = 14, RY0 = -11.2, RY1 = 1.4;     // the rho_F board
const FAN = [-6, -4, -2, 0, 2, 4];
const f1 = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1);
export const fmtRho = (v) => { if (v < 1000) return v < 1 ? v.toFixed(2) : v.toFixed(v < 10 ? 1 : 0); const k = Math.floor(Math.log10(v)); return `${(v / Math.pow(10, k)).toFixed(1)} × 10${supN(k)}`; };
const fmtX = (r) => (r >= 0.1 ? r.toFixed(2) : r.toFixed(3));

export default {
  cam: SMALL ? [[2, 2, 41], [0.6, 1.2, 0]] : [[3.2, 3, 38], [0.6, 1.3, 0]],
  build(g, S) {
    // ---- top board: a(U)/ã
    this.U = board(g, { x0: UX0, x1: UX1, y0: UY0, y1: UY1, xr: [0, UMAX], yr: [0.4, 1.6], depth: 0.4, xt: [0, 10, 20, 30], yt: [0.5, 1, 1.5], yf: (v) => v.toFixed(1), xTitle: 'U (MeV)', title: 'a(U) / ã', ls: 0.8 * LS });
    const UB = this.U;
    g.add(put(label('thin lines: δW = −6, −4, … +4 MeV', { size: 0.75 * LS, anchor: 'right', color: SOFT }), UX1 - 0.2, UB.Y(1.5), 0.3));
    const fx = new Float32Array(NF), fy = new Float32Array(NF);
    FAN.forEach((d) => {
      const r = new Ribbon(g, NF, { color: 0x7d879a, width: 0.07, z: 0.05 });
      for (let i = 0; i < NF; i++) { const u = (UMAX * (i + 1)) / NF; fx[i] = UB.X(u); fy[i] = UB.Y(aU(n, u, d) / n.at); }
      r.set(fx, fy, NF, UB.y0, UB.y1);
    });
    this.bold = new Ribbon(g, NP, { color: C.cool, width: 0.24, z: 0.1 });
    this.bx = new Float32Array(NP); this.by = new Float32Array(NP);
    this.boldLab = tagLabel({ size: 0.82 * LS, color: COOL }); g.add(this.boldLab);
    this.probe = ball(C.warm, 0.32, 0.8); this.pGlow = glowSprite(C.warm, 2.0, 0.45); g.add(this.probe, this.pGlow);
    this.pDrop = bar(C.warm, 0.45); g.add(this.pDrop);
    this.read = put(dynLabel({ size: 0.82 * LS, anchor: 'center', weight: 600, color: WARM }), (UX0 + UX1) / 2, UY0 - 2.05, 0.4); g.add(this.read);
    // ---- bottom board: rho_F on a log scale, as columns
    this.R = board(g, { x0: RX0, x1: RX1, y0: RY0, y1: RY1, xr: [0, EMAX], yr: [0, 10], depth: 2, xt: [0, 5, 10, 15, 20, 25], yt: [0, 2, 4, 6, 8, 10], yf: decLab, xTitle: 'E (MeV)', title: 'Fermi-gas level density ρ (states per MeV), A = 56', ls: 0.8 * LS });
    this.cols = new Columns(g, NB, { depth: 2, y0: RY0, y1: RY1 });
    this.curve = new Ribbon(g, NP, { color: 0x9fe2ff, width: 0.2, z: 0.12, outline: true });
    this.zero = new Ribbon(g, NP, { color: 0xeef2f8, width: 0.13, z: 0.18, outline: true });
    this.cx = new Float32Array(NP); this.cy = new Float32Array(NP); this.zx = new Float32Array(NP); this.zy = new Float32Array(NP);
    const RB = this.R; for (let i = 0; i < NP; i++) { const e = n.D + 0.3 + ((EMAX - n.D - 0.3) * i) / (NP - 1); this.zx[i] = RB.X(e); this.zy[i] = RB.Y(lnRhoF(n, e, 0) * LOG10E); }
    this.zero.set(this.zx, this.zy, NP, RB.y0, RB.y1, [0.45, 0.3]);
    this.zLab = put(tagLabel({ size: 0.78 * LS, color: '#dfe5ef', weight: 500 }).set('dashed: δW = 0'), RB.X(15.5), RB.Y(lnRhoF(n, 15.5, 0) * LOG10E) + 1.1, 0.6); g.add(this.zLab);
    this.yLab = put(tagLabel({ size: 0.78 * LS, color: COOL, weight: 600 }), RB.X(21), 0, 0.6); g.add(this.yLab);
    // the factor at 8 MeV: an orange bracket between the two curves
    this.k1 = bar(C.warm, 0.95); this.k2 = bar(C.warm, 0.95); this.k3 = bar(C.warm, 0.95); g.add(this.k1, this.k2, this.k3);
    this.kLab = tagLabel({ size: 0.82 * LS, color: WARM, anchor: 'left' }); g.add(this.kLab);
    this.k20 = [bar(C.warm, 0.95), bar(C.warm, 0.95), bar(C.warm, 0.95)]; g.add(...this.k20);
    this.k20Lab = tagLabel({ size: 0.82 * LS, color: WARM }); g.add(this.k20Lab);
    this.pickables = [this.cols.m, this.probe]; this.key = '';
  },
  enter(S) { S.set('mode', 'fg'); },
  frame(S, dt) {
    const dW = clamp(S.dW, -6, 4), UB = this.U, RB = this.R, key = dW.toFixed(3);
    if (key !== this.key) {
      this.key = key;
      for (let i = 0; i < NP; i++) { const u = (UMAX * (i + 1)) / NP; this.bx[i] = UB.X(u); this.by[i] = UB.Y(aU(n, u, dW) / n.at); }
      this.bold.set(this.bx, this.by, NP, UB.y0, UB.y1);
      // the bold curve's name: above it near its left end (on its dark backing it may cover a thin line, never the bold one)
      const ul = dW < 0 ? 9 : 4.5, yl = UB.Y(aU(n, ul, dW) / n.at);
      this.boldLab.set(`bold: yours, δW = ${f1(dW)} MeV`).position.set(UB.X(ul) + 3.2, clamp(yl + 0.85, UB.y0 + 0.8, UB.y1 - 0.4), 0.6);
      // rho_F: the curve and the columns
      for (let i = 0; i < NP; i++) { const e = n.D + 0.3 + ((EMAX - n.D - 0.3) * i) / (NP - 1); this.cx[i] = RB.X(e); this.cy[i] = RB.Y(lnRhoF(n, e, dW) * LOG10E); }
      this.curve.set(this.cx, this.cy, NP, RB.y0, RB.y1);
      const c = this.cols, w = (RB.x1 - RB.x0) / NB; c.begin();
      for (let b = 0; b < NB; b++) {
        const e = (b + 0.5) * (EMAX / NB), l = lnRhoF(n, e, dW) * LOG10E; if (!isFinite(l) || l <= 0) continue;
        c.add(RB.X(e), w * 0.84, RB.y0, Math.min(RB.y1, RB.Y(l)), C.cool, 0.6, { e, l, dW });
      }
      c.end();
      // the two curves' names sit on the side away from each other
      const ly = lnRhoF(n, 21, dW) * LOG10E; this.yLab.set(`yours: δW = ${f1(dW)} MeV`).position.set(RB.X(21), clamp(RB.Y(ly) + (dW >= 0 ? 1.1 : -1.2), RB.y0 + 0.6, RB.y1 - 0.2), 0.6);
      // "dashed: δW = 0" beside the rising dashed line, never on it: upper left of a point on it, or lower right when yours lies above
      const zy = RB.Y(lnRhoF(n, 16, 0) * LOG10E); this.zLab.position.set(RB.X(16) + (dW > 0.05 ? 2.7 : -2.7), zy + (dW > 0.05 ? -0.75 : 0.75), 0.6);
      // the factor against δW = 0 at 8 MeV and (as the text says: it fades only slowly) at 20 MeV, each an orange bracket
      const brk = (E, k) => {
        const l0 = lnRhoF(n, E, 0), l1 = lnRhoF(n, E, dW), xa = RB.X(E) - 0.15, ya = RB.Y(l0 * LOG10E), yb = RB.Y(l1 * LOG10E), on = Math.abs(ya - yb) > 0.12;
        k[0].visible = k[1].visible = k[2].visible = on;
        if (on) { const xk = xa - 0.55; k[0].setAB(xk, ya, xk, yb, 0.1, 0.5); k[1].setAB(xk - 0.05, ya, xa, ya, 0.1, 0.5); k[2].setAB(xk - 0.05, yb, xa, yb, 0.1, 0.5); }
        return { r: Math.exp(l1 - l0), xa, ya, yb };
      };
      const b8 = brk(8, [this.k1, this.k2, this.k3]), b20 = brk(20, this.k20);
      this.kLab.set(`at 8 MeV: ×${fmtX(b8.r)} against δW = 0`).position.set(b8.xa + 0.35, Math.min(b8.ya, b8.yb) - 0.75, 0.8);
      // the 20 MeV factor beside the dashed line like its name (up-left of it, or down-right when yours lies above)
      this.k20Lab.set(`at 20 MeV: ×${fmtX(b20.r)}`).position.set(RB.X(20) + (dW > 0.05 ? 2.6 : -3.1), b20.ya + (dW > 0.05 ? -0.75 : 0.75), 0.8);
    }
    // the probe rides the bold curve (the 2D chapter's timing: there and back in 7 s)
    if (S.dot == null) S.dot = 0;
    S.dot = (((S.dot + dt / 7) % 1) + 1) % 1; const up = REDUCED ? 12 : 0.5 + 29 * (0.5 - 0.5 * Math.cos(TAU * S.dot)), ap = aU(n, up, dW);
    const px = UB.X(up), py = clamp(UB.Y(ap / n.at), UB.y0, UB.y1); this.probe.position.set(px, py, 0.3); this.pGlow.position.set(px, py, 0.3);
    this.pDrop.setAB(px, UB.y0, px, py - 0.3, 0.06, 0.05);
    this.read.set(`U = ${up.toFixed(1)} MeV · a = ${ap.toFixed(2)} MeV⁻¹ · T ≈ √(U/a) = ${Math.sqrt(up / ap).toFixed(2)} MeV`);
  },
  tip(hit) {
    if (!hit) return ''; const o = hit.object;
    if (o === this.probe) return '<b>The orange ball</b><br>rides your a(U) curve; the line under the top chart reads out U, a and the temperature T ≈ √(U/a) at that point.';
    if (o === this.cols.m && hit.instanceId != null) { const q = this.cols.info[hit.instanceId]; if (!q) return ''; return `<b>E = ${q.e.toFixed(2)} MeV</b><br>Fermi gas: about ${fmtRho(Math.pow(10, q.l))} states per MeV (δW = ${f1(q.dW)} MeV)`; }
    return '';
  },
};
