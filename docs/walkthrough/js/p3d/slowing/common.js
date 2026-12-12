/* Chapter 18 in 3D (slowing down): the physics of js/ch/slowing.js, ported unchanged, plus the run state the two
 * "walk" scenes share. A fission neutron (2 MeV) bounces through water: elastic scattering, isotropic in the centre of
 * mass, off a free nucleus of mass A that has its own thermal motion (free gas at kT = 0.0253 eV); below 1 eV a bound
 * hydrogen recoils with its whole molecule (mass 18) or trades a quantum of the molecule's motion (0.06, 0.205, 0.45 eV,
 * illustrative weights, gains weighted by the Boltzmann factor). Units: E in eV, E = v^2. */
import { THREE, C, HEX, smooth, TAU, rng, SMALL, panelEl } from '../engine.js?v=ad7d4343';

export const INK = HEX(C.ink), SOFT = HEX(C.soft), FAINT = HEX(C.faint);
export const KT = 0.0253, E0 = 2e6, ETH = 0.1, LG0 = -3, LG1 = 6.5;
export const log10 = (x) => Math.log(x) / Math.LN10;
export const xiOf = (A) => { if (A === 1) return 1; const a = ((A - 1) / (A + 1)) ** 2; return 1 + a * Math.log(a) / (1 - a); };
const r = rng(29);
export const rnd = r;
const nrm = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(TAU * r());
const unit = () => { const z = 2 * r() - 1, p = TAU * r(), s = Math.sqrt(1 - z * z); return [s * Math.cos(p), s * Math.sin(p), z]; };
/** one elastic collision with a free nucleus of mass A (neutron masses) in a gas at kT (the 2D chapter's freeGas) */
export function freeGas(E, A) {
  const v = Math.sqrt(E), sV = Math.sqrt(KT / (2 * A)); let V = [0, 0, 0];
  for (let k = 0; k < 200; k++) { V = [nrm() * sV, nrm() * sV, nrm() * sV]; const rel = Math.hypot(v - V[0], V[1], V[2]), vv = Math.hypot(V[0], V[1], V[2]); if (r() * (v + vv) <= rel) break; }
  const ur = Math.hypot(v - V[0], V[1], V[2]), c = 1 / (1 + A), m = A * c * ur, o = unit();
  const vc = [(v + A * V[0]) * c, A * V[1] * c, A * V[2] * c];
  return (vc[0] + m * o[0]) ** 2 + (vc[1] + m * o[1]) ** 2 + (vc[2] + m * o[2]) ** 2;
}
export const QUANTA = [[0.06, 1.0], [0.205, 0.35], [0.45, 0.5]];   // illustrative (eV, weight)
export function boundH(E) {
  const ch = [[0, 1.2]];
  for (const [q, w] of QUANTA) { if (E > q) ch.push([-q, w]); ch.push([q, w * Math.exp(-q / KT)]); }
  let s = 0; ch.forEach((x) => (s += x[1])); let u = r() * s, k = 0; while (k < ch.length - 1 && u > ch[k][1]) { u -= ch[k][1]; k++; }
  return { E: freeGas(Math.max(2e-4, E + ch[k][0]), 18), q: ch[k][0] };
}
export function collide(E, A, bind) { if (A === 1 && bind && E < 1) return boundH(E); return { E: freeGas(E, A), q: 0 }; }
export const nMaxOf = (A) => (A === 1 ? 40 : 230), extraOf = (A) => (A === 1 ? 10 : 24);
export const xiAcc = { 1: [0, 0], 16: [0, 0] }, thAcc = { 1: [], 16: [] };
/** a whole run computed at once (the earlier neutrons, drawn faint on the chart) */
export function simRun(A, bind) {
  let E = E0, n = 0, nTh = -1, extra = 0; const pts = [E0];
  while (n < nMaxOf(A) && extra < extraOf(A)) { const Eb = E; E = collide(E, A, bind).E; n++; pts.push(E); if (Eb > 1) { xiAcc[A][0] += Math.log(Eb / E); xiAcc[A][1]++; } if (nTh < 0 && E < ETH) { nTh = n; thAcc[A].push(n); } if (nTh >= 0) extra++; }
  return { A, bind, pts };
}
/** how a quantum is named in the scene (the text rounds 0.205 to 0.2) */
export const qTxt = (q) => { const a = Math.abs(q); return a > 0.2 && a < 0.21 ? '0.2' : String(a); };
export const qVerb = (q) => { const a = Math.abs(q); return a < 0.1 ? 'rocks' : a < 0.3 ? 'bends' : 'stretches'; };

// ---------------------------------------------------------------- formatting and colour
export function fmtE(E) {
  const f = (x) => (x >= 100 ? x.toFixed(0) : x >= 10 ? x.toFixed(1) : x.toFixed(2));
  if (E >= 1e6) return f(E / 1e6) + ' MeV'; if (E >= 1e3) return f(E / 1e3) + ' keV'; if (E >= 1) return f(E) + ' eV';
  return E.toFixed(E < 0.1 ? 3 : 2) + ' eV';
}
const _warm = new THREE.Color(C.warm);
/** the neutron's colour: orange while fast, blue once slow (as in the 2D chapter) */
export const eCol = (E, out) => out.setHex(C.neutron).lerp(_warm, smooth(-1.6, 6.3, log10(Math.max(E, 1e-6))));

// ---------------------------------------------------------------- the water tank: molecules in tank coordinates
export const TW = SMALL ? 22 : 30, TH = 7.5, TD = 7, NMOL = SMALL ? 44 : 72, BOND = 1.3, RO = 0.46, RH = 0.3, RN = 0.42;
export const MOL = [];
{
  const q = rng(5);
  for (let i = 0; i < NMOL; i++) {
    const ax = new THREE.Vector3(q() - 0.5, q() - 0.5, q() - 0.5).normalize();
    MOL.push({ p: new THREE.Vector3((q() - 0.5) * (TW - 1.6), (q() - 0.5) * (TH - 1.6), (q() - 0.5) * (TD - 1.6)), quat: new THREE.Quaternion().setFromAxisAngle(ax, q() * TAU),
      ph: q() * TAU, w: 0.6 + 0.8 * q(), hf: [0, 1].map(() => new THREE.Vector3(q() - 0.5, q() - 0.5, q() - 0.5)), k: [0, 1, 2].map(() => new THREE.Vector3()), vibT: -99, vibK: 0 });
  }
  // relax so molecules do not overlap
  const hx = (TW - 1.6) / 2, hy = (TH - 1.6) / 2, hz = (TD - 1.6) / 2, d0 = 2.5, dv = new THREE.Vector3();
  for (let it = 0; it < 40; it++) for (const m of MOL) for (const n of MOL) {
    if (m === n) continue; dv.subVectors(m.p, n.p); const d = dv.length();
    if (d < d0 && d > 1e-6) { m.p.addScaledVector(dv, ((d0 - d) * 0.25) / d); m.p.set(Math.max(-hx, Math.min(hx, m.p.x)), Math.max(-hy, Math.min(hy, m.p.y)), Math.max(-hz, Math.min(hz, m.p.z))); }
  }
}
export const VIB_T = 1.1;   // how long a molecule rocks / bends / stretches after taking a quantum
const _e = new THREE.Euler(), _qq = new THREE.Quaternion(), _h = new THREE.Vector3(), _b = new THREE.Vector3();
/** the three atoms of molecule m at time t (out[0] = O, out[1..2] = H); loose = 0 bonded, 1 hydrogens set free */
export function molAtoms(m, t, loose, out) {
  const O = out[0];
  O.set(m.p.x + 0.09 * Math.sin(t * 0.7 * m.w + m.ph), m.p.y + 0.09 * Math.cos(t * 0.6 * m.w + m.ph), m.p.z + 0.08 * Math.sin(t * 0.5 * m.w + m.ph * 1.7));
  _e.set(0.2 * Math.sin(t * 1.1 * m.w + m.ph), 0.2 * Math.cos(t * 0.9 * m.w + m.ph), 0); _qq.setFromEuler(_e).premultiply(m.quat);
  let half = 0.91, d = BOND, rock = 0; const age = t - m.vibT;
  if (age >= 0 && age < VIB_T) { const amp = (1 - age / VIB_T) * Math.sin(age * 24); if (m.vibK === 0) rock = 0.55 * amp; else if (m.vibK === 1) half += 0.32 * amp; else d *= 1 + 0.3 * amp; }
  for (let j = 0; j < 2; j++) {
    const a = (j ? half : -half) + rock; _h.set(Math.sin(a) * d, Math.cos(a) * d, 0).applyQuaternion(_qq); _b.copy(O).add(_h);
    const H = out[j + 1], f = m.hf[j];
    H.set(m.p.x + f.x * 2.6 + 0.5 * Math.sin(t * 0.9 * m.w + j * 2 + m.ph), m.p.y + f.y * 2.6 + 0.5 * Math.cos(t * 0.8 * m.w + j * 3 + m.ph), m.p.z + f.z * 2.6 + 0.4 * Math.sin(t * 0.7 * m.w + j + m.ph));
    H.lerp(_b, 1 - loose).add(m.k[j + 1]);
  }
  O.add(m.k[0]);
}

// ---------------------------------------------------------------- one neutron's run (shared by the two walk scenes)
export const START = new THREE.Vector3(-TW / 2 - 2.6, 0.4, 0);
export const run = { pts: [E0], E: E0, n: 0, nTh: -1, extra: 0, done: false, doneT: 0, path: [], u: 0, from: START.clone(), to: null, A: 1, bind: 0, ev: [], ver: 0, t0: 0 };
export const ghosts = [], G = { ver: 0 };
export function restart(S) {
  if (run.pts.length > 3 && run.done) ghosts.push({ A: run.A, bind: run.bind, pts: run.pts.slice() });
  for (let i = ghosts.length - 1; i >= 0; i--) if (ghosts[i].A !== S.A || ghosts[i].bind !== S.bind) ghosts.splice(i, 1);
  while (ghosts.length < 3) ghosts.unshift(simRun(S.A, S.bind));
  while (ghosts.length > 6) ghosts.shift();
  Object.assign(run, { pts: [E0], E: E0, n: 0, nTh: -1, extra: 0, done: false, doneT: 0, path: [{ p: START.clone(), E: E0 }], u: 0, to: null, A: S.A, bind: S.bind, ev: [], t0: S.time || 0 });
  run.from.copy(START); run.ver++; G.ver++;
}
/** where the neutron flies next: a random direction and a random flight length (first flight into the tank), then the
 * nearest nucleus of the target kind there (the 2D chapter's rule, in three dimensions) */
const _t = new THREE.Vector3(), _d = new THREE.Vector3();
export function nextTarget(AP) {
  const first = run.n === 0;
  if (first) _d.set(1, (r() - 0.5) * 0.5, (r() - 0.5) * 0.5).normalize(); else { const u = unit(); _d.set(u[0], u[1], u[2]); }
  const len = (0.1 + 0.16 * -Math.log(1 - r() * 0.9)) * (first ? 1.6 : 1) * 14;
  _t.copy(run.from).addScaledVector(_d, len);
  const hs = [TW / 2 - 0.4, TH / 2 - 0.4, TD / 2 - 0.4];
  ['x', 'y', 'z'].forEach((k, i) => { const h = hs[i]; let v = _t[k]; if (v < -h) v = -2 * h - v; if (v > h) v = 2 * h - v; _t[k] = Math.max(-h, Math.min(h, v)); });
  const wantH = run.A === 1; let best = null, bd = Infinity;
  for (let m = 0; m < NMOL; m++) for (let i = wantH ? 1 : 0; i <= (wantH ? 2 : 0); i++) {
    if (run.to && run.to.m === m && run.to.i === i) continue; const d = AP[m][i].distanceToSquared(_t); if (d < bd) { bd = d; best = { m, i }; }
  }
  run.to = best;
}
/** buttons that toggle: show their state (aria-pressed), as the 2D chapter does */
export const press = (act, on) => panelEl.querySelectorAll(`[data-act="${act}"]`).forEach((b) => b.setAttribute('aria-pressed', String(on)));
export const put = (o, x, y, z = 0) => { o.position.set(x, y, z); return o; };
export const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0), _dd = new THREE.Vector3(), _mid = new THREE.Vector3();
/** an instanced cylinder from a to b with radius rad */
export function rod(mesh, k, a, b, rad) {
  _dd.subVectors(b, a); const L = _dd.length(); _mid.addVectors(a, b).multiplyScalar(0.5);
  if (L < 1e-5) _q.identity(); else _q.setFromUnitVectors(UP, _dd.multiplyScalar(1 / L));
  mesh.setMatrixAt(k, _m.compose(_mid, _q, _s.set(rad, Math.max(L, 1e-4), rad)));
}
// a rounded dark backing that keeps a label readable over whatever lies behind it
let PILL = null;
export function pillTex() {
  if (PILL) return PILL; const cv = document.createElement('canvas'); cv.width = 256; cv.height = 96; const g = cv.getContext('2d'), rr = 44;
  g.fillStyle = '#fff'; g.beginPath(); g.moveTo(rr, 4); g.lineTo(256 - rr, 4); g.arc(256 - rr, 48, rr, -Math.PI / 2, Math.PI / 2); g.lineTo(rr, 92); g.arc(rr, 48, rr, Math.PI / 2, -Math.PI / 2); g.fill();
  PILL = new THREE.CanvasTexture(cv); PILL.userData.shared = true; return PILL;
}
export function pill(opacity = 0.85) { const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: pillTex(), color: 0x0b1222, transparent: true, opacity, depthWrite: false, fog: false })); p.renderOrder = 4; return p; }
/** fit a backing pill behind a label sprite (same position, a little larger) */
export function fitPill(p, l, padX = 0.7, padY = 1.15) {
  const w = l.scale.x, h = l.scale.y, cx = l.center.x; p.position.copy(l.position); p.position.x += (0.5 - cx) * w; p.position.z -= 0.01;
  p.scale.set(Math.max(0.01, w * 0.9 + padX), h * 0.62 * padY, 1);
}
