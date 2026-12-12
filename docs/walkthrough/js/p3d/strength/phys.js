/* Chapter 25 in 3D (Photon strength, in detail): the 2D chapter's physics, copied from js/ch/strength.js unchanged so
 * every number matches the 2D page. Illustrative compound nucleus A = 57 (iron-57-like), S_n = 7.646 MeV.
 *  SLO f = K s0 G0^2 E / ((E^2 - E0^2)^2 + E^2 G0^2); SMLO f = K s0 G0 E G(E,T) / ((E^2 - E0^2)^2 + E^2 G(E,T)^2) / (1 - e^(-E/T)),
 *  G(E,T) = (G0/E0)(E + 4 pi^2 T^2/E0); M1 spin-flip at 41 A^(-1/3) MeV with f_M1(7 MeV) = 1.6e-9 MeV^-3; scissors 1.0e-9 at
 *  3 MeV for beta = 0.25 (~ beta^2); upbend 3.6e-9 e^(-0.9 E); T_XL = 2 pi E^(2L+1) f_XL; level density as in Chapter 24. */
export const TAU = Math.PI * 2;
export const log10 = (x) => Math.log(x) / Math.LN10;
export const A = 57, Z = 26, N = 31, K = 8.674e-8, SN = 7.646, GGMEAS = 0.92;
export const E0 = 31.2 * Math.pow(A, -1 / 3) + 20.6 * Math.pow(A, -1 / 6), G0 = 0.026 * Math.pow(E0, 1.91), S0 = 1.2 * 120 * N * Z / (A * Math.PI * G0);
export const EM = 41 * Math.pow(A, -1 / 3), GM = 4;
export const slo = (E, e0, g0, s0) => K * s0 * g0 * g0 * E / ((E * E - e0 * e0) ** 2 + E * E * g0 * g0);
const SM1 = 1.6e-9 / slo(7, EM, GM, 1);
export function fE1(E, T, model) {
  if (model === 0) return slo(E, E0, G0, S0);
  const G = (G0 / E0) * (E + 4 * Math.PI * Math.PI * T * T / E0), th = T > 1e-3 ? 1 / (1 - Math.exp(-E / T)) : 1;
  return K * S0 * G0 * E * G / ((E * E - E0 * E0) ** 2 + E * E * G * G) * th;
}
export const fSF = (E) => slo(E, EM, GM, SM1);
export const fSC = (E, beta) => (beta > 0 ? slo(E, 3.0, 1.5, 1) * 1.0e-9 / slo(3, 3.0, 1.5, 1) * (beta / 0.25) ** 2 : 0);
export const fUP = (E, on) => (on ? 3.6e-9 * Math.exp(-0.9 * E) : 0);
// level density of the compound nucleus (Chapter 24 formulas; a~ scaled so that D0 ~ 25 keV)
const AT = (0.0692559 * A + 0.282769 * Math.pow(A, 2 / 3)) * 0.918, DEL = 12 / Math.sqrt(A), SIG2C = (U) => Math.hypot(2, 0.01389 * Math.pow(A, 5 / 3) / AT * Math.sqrt(AT * Math.max(U, 0.01)));
const lnFG = (E) => { const U = Math.max(E - DEL, 0.05); return 2 * Math.sqrt(AT * U) - Math.log(12 * Math.SQRT2 * Math.sqrt(SIG2C(U)) * Math.pow(AT, 0.25) * Math.pow(U, 1.25)); };
const EXM = 5.0, TCT = (() => { const h = 0.01; return 1 / ((lnFG(EXM + h) - lnFG(EXM - h)) / (2 * h)); })(), E0CT = EXM - TCT * (Math.log(TCT) + lnFG(EXM));
export const rho = (E) => (E >= EXM ? Math.exp(lnFG(E)) : Math.exp((E - E0CT) / TCT) / TCT);
const fJ = (J, E) => { const s2 = SIG2C(Math.max(E - DEL, 0.1)); return (2 * J + 1) / (2 * s2) * Math.exp(-((J + 0.5) ** 2) / (2 * s2)); };
export const temp = (Ef) => Math.sqrt(Math.max(Ef - DEL, 0.01) / AT);
/** <Gamma_gamma> (eV) of the s-wave resonances (J = 1/2+) at S_n, and the integrand per multipolarity */
export function gammaWidth(o) {
  const scale = o.scale ?? 1, beta = o.beta ?? 0, up = o.up ?? 1, n = 300, dE = SN / n; let sE1 = 0, sM1 = 0; const curve = [];
  for (let i = 0; i < n; i++) {
    const Eg = (i + 0.5) * dE, Ef = SN - Eg, r = rho(Ef), wE1 = fJ(0.5, Ef) + fJ(1.5, Ef), wM1 = wE1;
    const tE1 = TAU * Eg ** 3 * fE1(Eg, temp(Ef), 1) * scale, tM1 = TAU * Eg ** 3 * (fSF(Eg) + fSC(Eg, beta) + fUP(Eg, up)) * scale;
    const a = tE1 * 0.5 * r * wE1 * dE, b = tM1 * 0.5 * r * wM1 * dE; sE1 += a; sM1 += b; curve.push([Eg, a / dE, b / dE]);
  }
  const rJ = 0.5 * rho(SN) * fJ(0.5, SN), D0 = 1 / rJ;
  return { gg: (sE1 + sM1) * D0 / TAU * 1e6, e1: sE1 * D0 / TAU * 1e6, m1: sM1 * D0 / TAU * 1e6, D0: D0 * 1e3, D0MeV: D0, curve };
}
/** the primary spectrum from a start energy ex: [[E_gamma, T(E) rho(ex - E)], ...] (160 points) and its maximum */
export function spec(ex, up) {
  const p = []; let mx = 0;
  for (let i = 1; i <= 160; i++) { const e = ex * i / 160, v = TAU * e ** 3 * (fE1(e, temp(ex - e), 1) + fSF(e) + fUP(e, up)) * rho(ex - e); p.push([e, v]); mx = Math.max(mx, v); }
  return { p, mx };
}
// ---------- Monte Carlo cascades (the 2D chapter's, unchanged)
export const EDISC = 1.2;
export function sampleEg(ex, up) {
  const n = 60; let tot = 0; const w = new Float64Array(n);
  for (let i = 0; i < n; i++) { const e = ex * (i + 0.5) / n, ef = ex - e; w[i] = e ** 3 * (fE1(e, temp(ef), 1) + fSF(e) + fUP(e, up)) * (ef < EDISC ? 2 : rho(ef)); tot += w[i]; }
  let u = Math.random() * tot; for (let i = 0; i < n; i++) { u -= w[i]; if (u <= 0) return ex * (i + Math.random()) / n; } return ex;
}
export function cascadeOnce(S) {
  let ex = SN; const steps = []; let guard = 0;
  while (ex > EDISC && guard++ < 20) { const e = sampleEg(ex, S.up > 0.5 ? 1 : 0); steps.push(e); ex -= e; }
  if (ex > 0.02) steps.push(ex);
  for (const e of steps) { const b = Math.min(39, Math.floor(e / SN * 40)); S.hist[b]++; }
  S.nC++; S.mult += steps.length; return steps;
}
