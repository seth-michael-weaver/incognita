/* Chapter 11 (the emission cascade) in 3D: the 2D chapter's physics (js/ch/cascade.js), ported line for line so every
 * number matches the 2D page: a small flux-propagation model built the way emission/multiple.py and compound/continuum.py
 * do it. Nuclei in order of decreasing Z and N, bins top down, each bin's flux shared between exits by T x rho, particle
 * flux landing on the daughter's bins, photon flux on the bins below. Separation energies are illustrative for an
 * iron-like target. Pure functions (no three.js), plus the chapter's shared lists of moving things. */

// window of the chart: dz = Z - Zcompound (0, -1, -2), dn = N - Ncompound (0..-3). S = [S_n, S_p, S_alpha] MeV.
export const NUC = {
  '0,0': { S: [7.6, 10.6, 7.3], ch: '(n,γ)', name: 'compound' },
  '0,-1': { S: [11.2, 10.2, 7.6], ch: '(n,n′)', name: 'target' },
  '0,-2': { S: [9.3, 9.2, 8.4], ch: '(n,2n)' },
  '0,-3': { S: [13.4, 8.9, 8.4], ch: '(n,3n)' },
  '-1,0': { S: [7.3, 6.5, 7.0], ch: '(n,p)' },
  '-1,-1': { S: [10.2, 8.1, 7.9], ch: '(n,np)', iso: 0.35 },
  '-1,-2': { S: [9.0, 7.6, 7.6], ch: '(n,2np)' },
  '-1,-3': { S: [12.0, 7.0, 8.0], ch: '(n,3np)' },
  '-2,0': { S: [8.5, 9.0, 7.8], ch: '(n,2p)' },
  '-2,-1': { S: [9.9, 9.8, 8.0], ch: '(n,n2p)' },
  '-2,-2': { S: [9.7, 11.0, 8.1], ch: '(n,α)', iso: 0.6 },
  '-2,-3': { S: [12.0, 10.5, 8.5], ch: '(n,nα)' },
};
export const KEYS = Object.keys(NUC);
export const EXITS = [{ k: 'n', dz: 0, dn: -1, col: 'neutron' }, { k: 'p', dz: -1, dn: 0, col: 'proton' }, { k: 'a', dz: -2, dn: -2, col: 'alpha' }];
const BAR = { p: 4.0, a: 7.5 }, BW = { p: 0.6, a: 0.4 };          // logistic steepness ~ Coulomb tunnelling
const ATILDE = 8.0, DELTA = 1.6, EMATCH = 6.5;
function rho(U) { if (U <= 0.05) return 1; const s = Math.sqrt(Math.max(2.5, 11.4 * Math.sqrt(U / ATILDE))); return Math.exp(2 * Math.sqrt(ATILDE * U)) / (12 * Math.SQRT2 * s * Math.pow(ATILDE, 0.25) * Math.pow(U, 1.25)); }
const rhoFG = (Ex) => rho(Ex - DELTA);
export const CT = (() => { const h = 0.02, sl = (Math.log(rhoFG(EMATCH + h)) - Math.log(rhoFG(EMATCH - h))) / (2 * h); const T = 1 / sl; return { T, E0: EMATCH - T * Math.log(T * rhoFG(EMATCH)) }; })();
export const rhoRes = (Ex) => (Ex < 0 ? 0 : Ex < EMATCH ? Math.exp((Ex - CT.E0) / CT.T) / CT.T : rhoFG(Ex));
const Tn = (e) => (e <= 0 ? 0 : 1 - Math.exp(-2.2 * Math.sqrt(e)));
const Tc = (e, k) => (e <= 0 ? 0 : 1 / (1 + Math.exp((BAR[k] - e) / BW[k])));
export const Tx = (k, e) => (k === 'n' ? 2 * Tn(e) : k === 'p' ? 2 * Tc(e, 'p') : Tc(e, 'a'));
export const DE = 0.5;                                                   // bin width, MeV
export const SC = NUC['0,0'].S[0];
// photon exit scale, fixed so that the photon share is ~1 % half an MeV above the compound's neutron threshold
const GAMK = (() => { const Ex = SC + 0.5, b = Math.round(Ex / DE); let wg = 0, wn = 0; for (let k = 0; k < b; k++) { const Eg = (b - k) * DE; wg += Eg * Eg * Eg * rhoRes(k * DE) * DE; } for (let k = 0; k < 40; k++) { const eps = Ex - SC - k * DE; if (eps <= 0) break; wn += Tx('n', eps) * rhoRes(k * DE) * DE; } return 0.01 * wn / wg; })();

/** Decay widths of bin b of nucleus key: photon (to bins below) and the three particles (to the daughters' bins). */
export function binWidths(key, b) {
  const [dz, dn] = key.split(',').map(Number), nuc = NUC[key], Ex = b * DE;
  const w = { g: 0, n: 0, p: 0, a: 0 }, dest = { g: [], n: [], p: [], a: [] };
  for (let k = 0; k < b; k++) { const Eg = (b - k) * DE; const v = GAMK * Eg * Eg * Eg * rhoRes(k * DE) * DE; w.g += v; dest.g.push([k, v]); }
  EXITS.forEach((ex, i) => {
    const S = nuc.S[i];
    for (let k = 0; k < 200; k++) { const eps = Ex - S - k * DE; if (eps <= 0) break; const v = Tx(ex.k, eps) * rhoRes(k * DE) * DE; if (v > 0) { w[ex.k] += v; dest[ex.k].push([k, v]); } }
    dest[ex.k].dkey = `${dz + ex.dz},${dn + ex.dn}`;
  });
  return { w, dest };
}

/** Propagate unit flux from the compound nucleus at excitation S_n + Einc through the window. */
function cascade(Einc) {
  const Etop = SC + Einc;
  const nb = Math.ceil(Etop / DE) + 1;
  const pop = {}, ends = {}, flow = {};
  for (const key of KEYS) { pop[key] = new Float64Array(nb); ends[key] = 0; flow[key] = { g: 0, n: 0, p: 0, a: 0 }; }
  pop['0,0'][Math.min(nb - 1, Math.round(Etop / DE))] = 1;
  const order = KEYS.slice().sort((a, b) => { const [za, na] = a.split(',').map(Number), [zb, nbb] = b.split(',').map(Number); return zb - za || nbb - na; });
  for (const key of order) {
    const nuc = NUC[key], P = pop[key], Smin = Math.min(...nuc.S);
    for (let b = nb - 1; b >= 0; b--) {
      const f = P[b]; if (f <= 0) continue;
      if (b * DE < Smin) { ends[key] += f; continue; }
      const { w, dest } = binWidths(key, b);
      const tot = w.g + w.n + w.p + w.a; if (tot <= 0) { ends[key] += f; continue; }
      for (const x of ['g', 'n', 'p', 'a']) {
        const share = f * w[x] / tot; if (share <= 0) continue; flow[key][x] += share;
        const target = x === 'g' ? P : pop[dest[x].dkey];
        if (!target) continue;                                   // outside the window: counted as leaving the picture
        for (const [k, v] of dest[x]) if (k < nb) target[k] += share * v / w[x];
      }
    }
  }
  return { Etop, nb, pop, ends, flow };
}
const cache = {};
export function model(E) { const k = (Math.round(E * 2) / 2).toFixed(1); return cache[k] || (cache[k] = cascade(parseFloat(k))); }
/** Residual excitation after the first neutron leaves the compound at incoming energy E: weights T_n(eps) rho(Er). */
export function firstEmission(E) { const out = []; for (let Er = 0; Er < E; Er += 0.1) out.push([Er, Tx('n', E - Er) * rhoRes(Er)]); return out; }
export function pick(arr, r) { let t = 0; for (const a of arr) t += a[1]; let u = r * t; for (const a of arr) { if (u < a[1]) return a[0]; u -= a[1]; } return arr.length ? arr[arr.length - 1][0] : 0; }

export const CHANNELS = ['(n,2n)', '(n,n′)', '(n,p)', '(n,np)', '(n,α)', '(n,3n)', '(n,γ)'];
// each channel plays at an energy where it is really open: (n,3n) needs about 20.5 MeV here (three separation
// energies minus the compound's), and capture matters only for slow neutrons
const CH_E = { '(n,3n)': 25, '(n,γ)': 1 };
export const chanE = (ch) => CH_E[ch] || 14;
export const pct = (f) => (f >= 0.01 ? `${(f * 100).toFixed(0)} %` : f >= 0.001 ? `${(f * 100).toFixed(1)} %` : '< 0.1 %');
export const keyOf = (p) => `${p[0]},${p[1]}`;
export const exitOf = (a, b) => EXITS.find((e) => e.dz === b[0] - a[0] && e.dn === b[1] - a[1]);

/** A random path over the squares, following the per-nucleus flow fractions (a Markov walk consistent with the totals). */
export function samplePath(m, r, t0) {
  const path = [[0, 0]]; let dz = 0, dn = 0, guard = 0;
  while (guard++ < 6) {
    const key = `${dz},${dn}`, fl = m.flow[key]; if (!fl) break;
    const tot = fl.n + fl.p + fl.a + m.ends[key]; if (tot <= 0) break;
    let u = r() * tot; let moved = false;
    for (const ex of EXITS) { if (u < fl[ex.k]) { dz += ex.dz; dn += ex.dn; path.push([dz, dn]); moved = true; break; } u -= fl[ex.k]; }
    if (!moved) break;
    if (!NUC[`${dz},${dn}`]) break;
  }
  return { path, t0, u: r() };
}

// step 4's histories, one at a time (as the 2D chapter plays them)
export const HIST = {
  '(n,2n)': [{ p: [[0, 0], [0, -1], [0, -2]], e: 'nn' }],
  '(n,n′)': [{ p: [[0, 0], [0, -1]], e: 'n' }],
  '(n,p)': [{ p: [[0, 0], [-1, 0]], e: 'p' }],
  '(n,np)': [{ p: [[0, 0], [0, -1], [-1, -1]], e: 'np' }, { p: [[0, 0], [-1, 0], [-1, -1]], e: 'pn' }, { ghost: true }],
  '(n,α)': [{ p: [[0, 0], [-2, -2]], e: 'a' }],
  '(n,3n)': [{ p: [[0, 0], [0, -1], [0, -2], [0, -3]], e: 'nnn' }],
  '(n,γ)': [{ p: [[0, 0]], e: '' }],
};
export const HOP = 0.95, PRE = 0.5, POST = 0.9, HOLD = 1.4;
export const playDur = (pl) => (pl.ghost ? 3.2 : PRE + HOP * (pl.p.length - 1) + POST + HOLD);

// the chapter's moving things, shared by the scenes and the button handlers (as the 2D chapter keeps them)
export const ST = { hops: [], drops: [], batches: [] };
