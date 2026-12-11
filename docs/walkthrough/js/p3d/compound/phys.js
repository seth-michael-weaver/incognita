/* Chapter 8 in 3D (The compound nucleus): the 2D chapter's physics (js/ch/compound.js), unchanged, with no imports so it
 * can be checked on its own. Shapes follow density/models.py (gilcam, fermi), density/parameters.py (ignatyuk, spincut,
 * spindis, colenhance), density/matching.py and core/grids.py (exgrid). Numbers are illustrative for A = 56 (a~ = 8 MeV^-1). */
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
export const A = 56, ATILDE = 8.0, DELTA = 3.2, GAM = 0.433 / Math.cbrt(A);
// a mock even-even level scheme (MeV), roughly iron-like: the "counted" levels
export const LEVELS = [0, 0.85, 2.09, 2.66, 2.94, 3.12, 3.37, 3.45, 3.60, 3.76, 3.83, 3.86, 4.05, 4.12, 4.30, 4.40, 4.46, 4.51, 4.61, 4.68, 4.73, 4.80];
export const NLOW = 2, NTOP = 20, ELAST = LEVELS[LEVELS.length - 1];

export function aOfU(U, dW) { if (U <= 0) return Math.max(1, ATILDE * (1 + dW * GAM)); return Math.max(1, ATILDE * (1 + dW * (1 - Math.exp(-GAM * U)) / U)); }
export function sig2(U, a) { return Math.max(2.5, 0.01389 * Math.pow(A, 5 / 3) * Math.sqrt(Math.max(U, 0.05) / a)); }
/** Fermi-gas total level density per MeV (fermi.f90 shape). */
export function rhoFG(E, dW = 0) { const U = E - DELTA; if (U <= 0.05) return 1; const a = aOfU(U, dW); const s = Math.sqrt(sig2(U, a)); return Math.exp(2 * Math.sqrt(a * U)) / (12 * Math.SQRT2 * s * Math.pow(a, 0.25) * Math.pow(U, 1.25)); }
export function lnRhoFG(E, dW = 0) { return Math.log(rhoFG(E, dW)); }
/** Constant-temperature law tangent to the Fermi gas at Ex: T = 1 / slope, E0 from equal value. */
export function ctAt(Ex) { const h = 0.02, slope = (lnRhoFG(Ex + h) - lnRhoFG(Ex - h)) / (2 * h); const T = 1 / Math.max(slope, 0.05); const E0 = Ex - T * Math.log(T * rhoFG(Ex)); return { T, E0 }; }
export function rhoCT(E, ct) { return Math.exp((E - ct.E0) / ct.T) / ct.T; }
export function ctCount(ct, E1, E2) { return Math.exp((E2 - ct.E0) / ct.T) - Math.exp((E1 - ct.E0) / ct.T); }
// the matching energy the engine would pick: the CT law tangent there reproduces counted levels NLOW..NTOP
export const WANT = NTOP - NLOW;
export const EXSTAR = (() => { let a = 4.5, b = 12; for (let i = 0; i < 50; i++) { const m = 0.5 * (a + b); if (ctCount(ctAt(m), LEVELS[NLOW], LEVELS[NTOP]) < WANT) a = m; else b = m; } return 0.5 * (a + b); })();
export const CTSTAR = ctAt(EXSTAR);
export function rhoGC(E) { return E > EXSTAR ? rhoFG(E) : rhoCT(E, CTSTAR); }
export function fmtRho(r) { if (r < 10) return r.toFixed(1); if (r < 1000) return Math.round(r).toString(); if (r < 1e6) return (r / 1000).toFixed(r < 1e4 ? 1 : 0) + ' thousand'; if (r < 1e9) return (r / 1e6).toFixed(1) + ' million'; return (r / 1e9).toFixed(1) + ' billion'; }
export function fmtShort(r) { if (r < 10) return r.toFixed(1); if (r < 1000) return Math.round(r).toString(); if (r < 1e6) return (r / 1000).toFixed(r < 1e4 ? 1 : 0) + 'k'; if (r < 1e9) return (r / 1e6).toFixed(r < 1e7 ? 1 : 0) + 'M'; return (r / 1e9).toFixed(1) + 'B'; }
export const hash = (k) => { const s = Math.sin(k * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// cumulative number of levels N(E): counted levels below ELAST, the integral of rho above (fine table, interpolated)
const CUM_DE = 0.002, CUM_E1 = 21.5;
const CUM = (() => { const n = Math.ceil((CUM_E1 - ELAST) / CUM_DE) + 1, t = new Float64Array(n); t[0] = LEVELS.length; for (let i = 1; i < n; i++) { const e = ELAST + (i - 0.5) * CUM_DE; t[i] = t[i - 1] + rhoGC(e) * CUM_DE; } return t; })();
export function cumN(E) { if (E <= ELAST) { let n = 0; for (const l of LEVELS) if (l <= E) n++; return n; } const x = (E - ELAST) / CUM_DE, i = Math.min(CUM.length - 2, Math.floor(x)); return lerp(CUM[i], CUM[i + 1], x - i); }
export function energyOfN(k) { let lo = 0, hi = CUM.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (CUM[m] < k) lo = m; else hi = m; } return ELAST + (lo + (k - CUM[lo]) / Math.max(1e-12, CUM[hi] - CUM[lo])) * CUM_DE; }

// ---------- shells: two single-particle schemes (energies in MeV, two nucleons per level) ----------
export const SCHEME_DEFS = [
  { name: 'closed shell', dW: -3, levels: [...Array(8).keys(), ...Array.from({ length: 30 }, (_, k) => 11 + k)], np: 16, vis: [4, 5, 6, 7, 8, 9, 10] },
  { name: 'mid-shell', dW: 2.5, levels: Array.from({ length: 38 }, (_, k) => k), np: 17, vis: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13] },
];
/** Number of ways to place np nucleons (2 per level) with each integer excitation 0..UMAX (exact count). */
export function configCounts(levels, np, UMAX) {
  let eg = 0, left = np; for (const e of levels) { const k = Math.min(2, left); eg += k * e; left -= k; }
  const NB = eg + UMAX + 1; let dp = []; for (let n = 0; n <= np; n++) dp.push(new Float64Array(NB)); dp[0][0] = 1;
  const Cb = [1, 2, 1];
  for (const e of levels) {
    const nd = []; for (let n = 0; n <= np; n++) nd.push(new Float64Array(NB));
    for (let n = 0; n <= np; n++) for (let b = 0; b < NB; b++) { const v = dp[n][b]; if (!v) continue; for (let k = 0; k <= 2 && n + k <= np; k++) { const bb = b + k * e; if (bb < NB) nd[n + k][bb] += v * Cb[k]; } }
    dp = nd;
  }
  const out = new Float64Array(UMAX + 1); for (let u = 0; u <= UMAX; u++) out[u] = dp[np][eg + u]; return out;
}
SCHEME_DEFS.forEach((s) => { s.ways = configCounts(s.levels, s.np, 42); });
export function waysAt(s, U) { const u = clamp(U, 0, 41.99), i = Math.floor(u), f = u - i; const a = Math.log(1 + s.ways[i]), b = Math.log(1 + s.ways[i + 1]); return Math.exp(lerp(a, b, f)) - 1; }

// ---------- spin drawers ----------
export const NJ = 11;
/** the share of states in each spin drawer J = 0..10 at excitation U2, and the rotational enhancement for deformation beta */
export function spinTargets(U2, beta) {
  const U = clamp(U2, 1, 30), a = aOfU(U, 0), s2 = sig2(U, a), T = Math.sqrt(U / a);
  const Krot = beta > 0.02 ? clamp(1 + (0.0139 * Math.pow(A, 5 / 3) * (1 + beta / 3) * T - 1) * (beta / 0.3), 1, 40) : 1;
  const dist = []; let sum = 0; for (let J = 0; J < NJ; J++) { const v = (2 * J + 1) * Math.exp(-((J + 0.5) ** 2) / (2 * s2)); dist.push(v); sum += v; }
  return { s2, Krot, frac: dist.map((v) => v / sum) };
}
// ---------- bins ----------
export const NBD = 10;
