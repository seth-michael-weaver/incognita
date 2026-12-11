/* Chapter 1 in 3D: what a nucleus is made of. One scene per step of js/ch/structure.js, which supplies the text and
 * controls; the physics below is that chapter's (liquid-drop masses, iron-56 levels and branchings, Weisskopf rates,
 * resonance ladders with Wigner spacings and Porter-Thomas widths), so the numbers match the 2D page. */
import { THREE, C, HEX, clamp, lerp, smooth, TAU, rng, gauss, SMALL, label, dynLabel, glowSprite, hazeColumn, fresnelBall, ball, hoop, dashedRing, line, dashed, setLine, arrow, Sparks, Pool, Photons, packNucleons, protonSet, nucleonMesh, ui } from '../engine.js?v=56374e3b';

export const INK = HEX(C.ink), SOFT = HEX(C.soft), FAINT = HEX(C.faint);
// ---------------------------------------------------------------- the 2D chapter's physics
export const Z0 = 26;
export function bind(Z, N) {
  const A = Z + N; if (A <= 0 || Z <= 0 || N <= 0) return 0;
  const pair = Z % 2 === 0 && N % 2 === 0 ? 1 : Z % 2 === 1 && N % 2 === 1 ? -1 : 0;
  return 15.75 * A - 17.8 * Math.pow(A, 2 / 3) - (0.711 * Z * Z) / Math.cbrt(A) - (23.7 * (N - Z) * (N - Z)) / A + (pair * 11.18) / Math.sqrt(A);
}
export const Sn = (Z, N) => bind(Z, N) - bind(Z, N - 1);
export const Sp = (Z, N) => bind(Z, N) - bind(Z - 1, N);
export const Sa = (Z, N) => bind(Z, N) - bind(Z - 2, N - 2) - 28.3;
export const LV = [[0, '0+'], [0.847, '2+'], [2.085, '4+'], [2.658, '2+'], [2.942, '0+'], [3.123, '2+'], [3.370, '3+'], [3.449, '1+'], [3.832, '2+'], [4.120, '4+'], [4.510, '3−'], [4.730, '2+'], [5.120, '1−']];
export const BR = { 12: [[9, 0.4], [6, 0.35], [1, 0.25]], 11: [[8, 0.5], [3, 0.3], [1, 0.2]], 10: [[1, 0.5], [2, 0.3], [5, 0.2]], 9: [[2, 0.7], [1, 0.3]], 8: [[1, 0.6], [0, 0.4]], 7: [[0, 0.5], [1, 0.5]], 6: [[1, 0.4], [2, 0.4], [3, 0.2]], 5: [[1, 0.6], [0, 0.4]], 4: [[1, 1]], 3: [[1, 0.9], [0, 0.1]], 2: [[1, 1]], 1: [[0, 1]] };
export const ECONT = 4.9, SN_SHOW = 11.2;
export function weisskopf(L, E, A) { const c = [0, 1.0e14 * Math.pow(A, 2 / 3), 7.3e7 * Math.pow(A, 4 / 3), 34 * A * A, 1.1e-5 * Math.pow(A, 8 / 3), 2.4e-12 * Math.pow(A, 10 / 3)]; return c[L] * Math.pow(E, 2 * L + 1); }
export function fmtTime(s) {
  if (s < 1e-12) return (s * 1e15).toFixed(0) + ' femtoseconds'; if (s < 1e-9) return (s * 1e12).toFixed(0) + ' picoseconds'; if (s < 1e-6) return (s * 1e9).toFixed(0) + ' nanoseconds';
  if (s < 1e-3) return (s * 1e6).toFixed(0) + ' microseconds'; if (s < 1) return (s * 1e3).toFixed(0) + ' milliseconds'; if (s < 120) return s.toFixed(1) + ' seconds';
  if (s < 7200) return (s / 60).toFixed(0) + ' minutes'; if (s < 2 * 86400) return (s / 3600).toFixed(1) + ' hours'; if (s < 2 * 3.156e7) return (s / 86400).toFixed(0) + ' days';
  if (s < 1e6 * 3.156e7) return (s / 3.156e7).toFixed(0) + ' years'; return (s / 3.156e7).toExponential(1).replace('e+', '×10^') + ' years';
}
// resonance fingerprints (structure/resonances.py statistics, as in the 2D chapter)
export const FT = {
  Fe: { tgt: 'iron-56', cn: 'iron-57', Sn: 7.646, D0: 25000, Gg: 1.0, S0: 2.2e-4, span: 150000, keV: true, Ec: 2.4, seed: 5602, thick: 1.0 },
  Au: { tgt: 'gold-197', cn: 'gold-198', Sn: 6.512, D0: 15.8, Gg: 0.125, S0: 1.7e-4, span: 200, keV: false, Ec: 0.55, seed: 19707 },
  U: { tgt: 'uranium-238', cn: 'uranium-239', Sn: 4.806, D0: 20.9, Gg: 0.023, S0: 1.0e-4, span: 250, keV: false, Ec: 0.32, seed: 23811 },
};
export const FNB = 360, FSWEEP = 64;
export function buildFT(T) {
  const r = rng(T.seed), res = []; let E = T.D0 * (0.25 + 0.5 * r());
  while (E < T.span * 0.985) {
    const x = gauss(r), Gn = T.S0 * T.D0 * x * x * Math.sqrt(E), Gg = T.Gg * (0.9 + 0.2 * r());
    res.push({ E, Gn, Gg, G: Gn + Gg, h: Gn / (Gn + Gg), fa: 0, found: false });
    E += T.D0 * Math.sqrt((-4 / Math.PI) * Math.log(1 - r() * 0.999));
  }
  const Gs = res.map((q) => q.G).sort((a, b) => a - b), hs = res.map((q) => q.h).sort((a, b) => a - b);
  T.X = Math.max(1, (0.08 * T.D0) / Gs[Gs.length >> 1]); T.tau = (T.thick || 0.55) / Math.max(hs[hs.length >> 1], 1e-3);
  res.forEach((q) => { q.Gd = q.G * T.X; q.P = 1 - Math.exp(-T.tau * q.h); q.bin = Math.min(FNB - 1, Math.floor((q.E / T.span) * FNB)); });
  T.res = res; T.lv = []; const rl = rng(T.seed + 7);
  for (let k = 1; k <= 16; k++) T.lv.push((T.Ec * Math.log(1 + k + 0.6 * (rl() - 0.5))) / Math.log(17.3));
  const hh = res.map((q) => q.h).sort((a, b) => a - b); T.hRef = hh[hh.length >> 1] || 1;
}
Object.values(FT).forEach(buildFT);
export function fCatch(T, E) { let s = 0; for (const q of T.res) { const d = (E - q.E) / (q.Gd / 2); if (d > -40 && d < 40) s += q.h / (1 + d * d); } return 1 - Math.exp(-T.tau * s); }
export function fNear(T, E) { let b = null, bd = Infinity; for (const q of T.res) { const d = Math.abs(E - q.E) / q.Gd; if (d < bd) { bd = d; b = q; } } return b; }
export const fE = (T, e, dec) => (T.keV ? (e / 1000).toFixed(dec ?? (e < 9950 ? 1 : 0)) + ' keV' : e.toFixed(dec ?? (e < 9.95 ? 2 : 1)) + ' eV');
export const fmtMag = (m) => (m >= 1e6 ? (m / 1e6).toFixed(1) + ' million' : m >= 1e4 ? Math.round(m / 1000) + ' thousand' : m >= 1000 ? Math.round(m / 100) * 100 + '' : Math.round(m) + '');
export function fingerLoad(S, k, upto) {
  const T = FT[k], r = rng(T.seed + 3); S.ft = k; S.fpass = 0; S.fbeam.length = 0; S.flast.length = 0;
  S.fbins = []; for (let i = 0; i < FNB; i++) S.fbins.push({ n: 0, h: 0, pass: 0 });
  T.res.forEach((q) => { q.found = false; q.fa = 0; });
  const nb = Math.floor(upto * FNB);
  for (let i = 0; i < nb; i++) { const P = fCatch(T, ((i + 0.5) / FNB) * T.span), n = 120; S.fbins[i].n = n; S.fbins[i].h = clamp(Math.round(P * n + gauss(r) * Math.sqrt(n * P * (1 - P))), 0, n); }
  T.res.forEach((q) => { if (q.bin < nb) { q.found = true; q.fa = 1; } });
  S.set('fe', upto); S.fprev = nb - 1; S.fanA = 0;
  const rb = rng(T.seed + 9), P0 = fCatch(T, upto * T.span), q0 = fNear(T, upto * T.span);
  for (let j = 14; j >= 1; j--) S.fbeam.push({ t0: S.time - j * 0.15, y: rb() - 0.5, z: rb() - 0.5, hit: (j === 9 && P0 > 0.3) || rb() < P0, gam: q0 ? (j === 9 && q0.Gg / q0.G > 0.25) || rb() < q0.Gg / q0.G : true, ang: rb() * TAU, counted: j * 0.15 > 0.9 });
  for (let j = 0; j < 20; j++) S.flast.push(rb() < P0);
}

/** many horizontal circles in one draw call, each with its own brightness: [[y, r, brightness], ...] */
export function ringStack(list, color, seg = 64) {
  const pos = [], col = [], c0 = new THREE.Color(color);
  list.forEach(([y, r, b]) => { for (let i = 0; i < seg; i++) { const a0 = (i / seg) * TAU, a1 = ((i + 1) / seg) * TAU; pos.push(r * Math.cos(a0), y, r * Math.sin(a0), r * Math.cos(a1), y, r * Math.sin(a1)); col.push(c0.r * b, c0.g * b, c0.b * b, c0.r * b, c0.g * b, c0.b * b); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
}
export const put = (o, x, y, z = 0) => { o.position.set(x, y, z); return o; };
export const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Color();

export const sup = (n) => String(n).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]);