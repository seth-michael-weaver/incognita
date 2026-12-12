/* Chapter 17 in 3D (Observables): what the seven scenes share. The physics is the 2D chapter's (js/ch/measure.js), copied
 * formula for formula: the effective target area sigR(E), the channel shares and thresholds CH, the Kalbach slope and
 * angular shape, the pre-equilibrium share, the stellar capture curve sigStar(E), the target levels LEVELS, and the
 * Total Monte Carlo curve sigTmc(E, variant) with TASMAN-style factors. Numbers are illustrative, as on the 2D page. */
import { THREE, C, HEX, clamp, smooth, TAU, rng, SMALL, Pool, packNucleons, protonSet, nucleonMesh } from '../engine.js?v=842dc8ba';

export const INK = HEX(C.ink), SOFT = HEX(C.soft), FAINT = HEX(C.faint), WARM = HEX(C.warm), BLUE = HEX(C.neutron), YEL = HEX(C.photon), ACC = HEX(C.accent);
export const put = (o, x, y, z = 0) => { o.position.set(x, y, z); return o; };

// ---------------------------------------------------------------- the 2D chapter's physics
export const sigR = (E) => Math.PI * Math.pow(7.4 + 4.57 / Math.sqrt(Math.max(E, 0.01)), 2) / 100;   // b, A ~ 238
export const FACE = Math.PI * 7.4 * 7.4 / 100;                                                         // b, the nucleus's own face
// channel shares (b) of an illustrative heavy, non-fissile target; th = where the door opens (MeV)
export const CH = [
  { k: 'el', name: 'elastic', col: 'neutron', n: 1, th: 0, f: (E) => 1.2 * (1 - smooth(0.05, 2.5, E)) },
  { k: 'in', name: 'n′ inelastic', col: 'neutron', n: 1, th: 0.08, f: (E) => 1.7 * smooth(0.08, 1.6, E) * (1 - 0.75 * smooth(7.5, 12, E)) },
  { k: '2n', name: '2n', col: 'neutron', n: 2, th: 7.5, f: (E) => 1.5 * smooth(7.5, 12, E) * (1 - 0.55 * smooth(14, 20, E)) },
  { k: '3n', name: '3n', col: 'neutron', n: 3, th: 14, f: (E) => 0.7 * smooth(14, 20, E) },
  { k: 'g', name: 'γ capture', col: 'photon', n: 1, th: 0, f: (E) => 0.35 / Math.sqrt(Math.max(E, 0.02)) / (1 + Math.pow(E / 1.0, 1.5)) },
  { k: 'p', name: 'p', col: 'proton', n: 1, th: 3, f: (E) => 0.06 * smooth(3, 10, E) },
  { k: 'a', name: 'α', col: 'alpha', n: 1, th: 5, f: (E) => 0.025 * smooth(5, 14, E) },
];
export function kalbachA(Ein, Eout) { const ea = Ein + 8, eb = Eout + 8, x1 = Math.min(ea, 130) * eb / ea, x3 = Math.min(ea, 41) * eb / ea; return 0.04 * x1 + 1.8e-6 * x1 ** 3 + 6.7e-7 * 0.5 * x3 ** 4; }
export const kal = (a, th) => (a < 1e-3 ? 1 / (4 * Math.PI) : a / (4 * Math.PI * Math.sinh(a)) * Math.exp(a * Math.cos(th)));
export const preeqFrac = (Ein) => 0.06 + 0.5 * smooth(5, 55, Ein);
export const sigStar = (E) => 60 * Math.sqrt(30 / Math.max(E, 0.5)) * (1 + 0.45 * Math.exp(-((E - 140) ** 2) / (2 * 50 * 50)));   // mb, E keV
export const LEVELS = [[0, 0], [0.045, 2], [0.148, 4], [0.307, 6], [0.52, 8], [0.78, 10]];                                     // MeV, spin J (all +)
export const sigTmc = (E, v) => { const base = 0.9 * Math.pow(E, -0.45) / (1 + Math.pow(E / 1.2, 1.3)) * (1 + 0.1 * smooth(6, 10, E)); if (!v) return base; return base * v.psf * Math.pow(Math.max(E, 1e-3) / 0.3, v.ld * 0.25) * (1 + v.omp * smooth(0.3, 3, E)); };
export const nrm = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(TAU * r());

/** an outgoing neutron of the detector scene: energy (MeV) and signed angle to the beam (pre-equilibrium by Kalbach, evaporation isotropic) */
export function sampleOut(Ein, r) {
  const pe = r() < preeqFrac(Ein); let E, mu;
  if (pe) { E = Math.max(0.2, Ein * Math.pow(r(), 1 / 1.3) - 0.5); const a = kalbachA(Ein, E); mu = Math.log(Math.exp(-a) + r() * (Math.exp(a) - Math.exp(-a))) / a; }
  else { const T = 0.75 * Math.sqrt(Ein / 10); E = Math.min(Ein, -T * Math.log((1 - r()) * (1 - r()))); mu = 2 * r() - 1; }
  return { E, th: Math.acos(clamp(mu, -1, 1)) * (r() < 0.5 ? 1 : -1) };
}
export function seedDetect(S) { const d = S.det; for (let i = 0; i < 260; i++) { const o = sampleOut(S.Ein, d.r); (Math.abs(o.th) < Math.PI / 2 ? d.fwd : d.bwd).push(o.E); } d.Ein = S.Ein; }
/** Maxwell gas: E/kT ~ Gamma(3/2) */
export function gam15(r) { const z = nrm(r); return -Math.log(1 - r()) + 0.5 * z * z; }
/** energy of a captured neutron: E sigma(E) e^{-E/kT}, by rejection */
export function sampleCap(kT, r) { for (let k = 0; k < 200; k++) { const e = -kT * Math.log((1 - r()) * (1 - r())); if (r() < sigStar(e) / sigStar(0.5)) return e; } return kT; }
export function seedStar(S) {
  const st = S.star, r = st.r;
  for (let i = 0; i < 64; i++) { const x = gam15(r); st.gas.push({ x: r(), y: r(), z: r(), a: r() * TAU, b: Math.acos(2 * r() - 1), e: x, near: -1 }); }
  for (let i = 0; i < 9; i++) st.nuc.push({ x: 0.1 + 0.8 * ((i * 0.618) % 1), y: 0.15 + 0.7 * ((i * 0.381 + 0.2) % 1), z: 0.2 + 0.6 * r() });
  st.kT = S.kT; for (let i = 0; i < 70; i++) st.caps.push(sampleCap(S.kT, r));
}
/** MACS = (2/sqrt pi) int E sigma e^{-E/kT} dE / (kT)^2, in mb */
export function macs(kT) { let num = 0, prev = null; for (let i = 0; i <= 200; i++) { const e = 0.5 + 400 * i / 200, v = e * sigStar(e) * Math.exp(-e / kT); if (prev) num += 0.5 * (v + prev[1]) * (e - prev[0]); prev = [e, v]; } return 2 / Math.sqrt(Math.PI) * num / (kT * kT); }
/** one Total Monte Carlo variant: the three inputs nudged (TASMAN factors, truncated at 3 sigma) */
export function addVariant(S, instant) {
  const T = S.tmcS, r = S.rT, z = () => clamp(nrm(r), -3, 3), fac = (RR, d) => (RR >= 0 ? 1 + RR * d : 1 / (1 + Math.abs(RR) * d));
  const v = { psf: fac(z(), 0.3), ld: z() * 0.3, omp: z() * 0.25, t0: instant ? -99 : S.time };
  if (T.variants.length >= 150) T.variants.shift(); T.variants.push(v); T.knobs = v;
}
export function initState(S) {
  S.det = { fl: [], fwd: [], bwd: [], pulse: 0, pT: -9, r: rng(5), fired: false, Ein: undefined };
  S.star = { gas: [], nuc: [], caps: [], n: 0, kT: 0, r: rng(23) };
  S.tmcS = { knobs: { psf: 1, ld: 0, omp: 0 }, queue: 0, qT: 0, variants: [] };
}

// ---------------------------------------------------------------- small helpers
/** a well-mixed hash of two integers into [0, 1) */
export const hash = (a, b) => { let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
/** the frame of a scene's camera: a group given F.q faces it square on (x right, y up) */
export function camFrame(cam) {
  const P = new THREE.Vector3(...cam[0]), T = new THREE.Vector3(...cam[1]), back = P.clone().sub(T).normalize();
  const right = new THREE.Vector3(0, 1, 0).cross(back).normalize(), up = back.clone().cross(right);
  return { T, right, up, back, q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, back)) };
}
const IDQ = new THREE.Quaternion();
/** several small nuclei (red protons, blue neutrons) in one draw call; centers: [[x,y,z], ...] */
export function nucleusCluster(centers, { A = 50, Z = 14, radius = 0.6, seed = 3 } = {}) {
  const pk = packNucleons(A, seed), isP = protonSet(pk, A, Z), sc = radius / (pk.R + 0.78), m = nucleonMesh(A * centers.length);
  const q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(sc, sc, sc), M = new THREE.Matrix4(), col = new THREE.Color(), r = rng(seed + 1); let k = 0;
  centers.forEach((c) => {
    e.set(r() * TAU, r() * TAU, r() * TAU); q.setFromEuler(e);
    for (let i = 0; i < A; i++) { v.copy(pk.P[i]).applyQuaternion(q).multiplyScalar(sc); v.x += c[0]; v.y += c[1]; v.z += c[2]; m.setMatrixAt(k, M.compose(v, IDQ, s)); m.setColorAt(k, col.set(isP(i) ? C.proton : C.neutron)); k++; }
  });
  m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); return m;
}
/** a pile of balls, one column per energy bin, drawn in its own (camera-facing) group: x in [0, w], y up from 0 */
export class Pile {
  constructor(g, { w, h, nb, n = 700, color = C.neutron }) {
    this.w = w; this.h = h; this.nb = nb; this.color = color; this.cnt = new Array(nb).fill(0);
    this.r = clamp((w / nb) * 0.34, 0.07, 0.24); this.pool = new Pool(g, n, 1, true); this.pool.m.material.emissive = new THREE.Color(color); this.pool.m.material.emissiveIntensity = 0.35;
  }
  /** vals: energies; max: the top of the axis; returns the bin counts and the vertical pitch */
  set(vals, max) {
    const { nb, w, h, r } = this, cnt = this.cnt; cnt.fill(0);
    for (const e of vals) cnt[clamp(Math.floor(e / max * nb), 0, nb - 1)]++;
    let mx = 10; for (const c of cnt) mx = Math.max(mx, c);
    const pitch = Math.min(2 * r + 0.03, (h - 2 * r) / mx), bw = w / nb; this.pitch = pitch; this.bw = bw; this.mx = mx;
    this.pool.begin(); for (let b = 0; b < nb; b++) { const x = (b + 0.5) * bw; for (let k = 0; k < cnt[b]; k++) this.pool.add(x, r + k * pitch, 0, this.color, r, 0.95); } this.pool.end(); this.pool.m.boundingSphere = null;   // re-measured lazily when the pointer asks
    return cnt;
  }
  top(b) { return this.r + Math.max(0, this.cnt[b] - 1) * this.pitch + this.r; }
}
/** a thin straight bar (a line with some body), for axes */
export function bar(a, b, color, thick = 0.05, opacity = 1) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
  const m = new THREE.Mesh(new THREE.BoxGeometry(thick, L, thick), new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity }));
  m.position.copy(A).add(B).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return m;
}
export const SM = SMALL;
