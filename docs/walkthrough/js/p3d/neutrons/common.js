/* Chapter 4 in 3D ("Why reactors run on neutrons"): the physics of js/ch/neutrons.js, unchanged. Lead-208 (Z = 82): a
 * square nuclear well 50 MeV deep; for the proton the Coulomb push 1.44 Z / r MeV fm outside the touching radius
 * R = r0 (A^(1/3) + 1), r0 = 1.3 fm (9.0 fm), a uniformly charged sphere inside, so the hill top is 1.44 Z / R = 13.1 MeV;
 * the neutron's well ends at r0 A^(1/3) (7.7 fm) and it has no hill. Tunnelling: WKB, s-wave, as in the 2D chapter. */
import { THREE, C, HEX } from '../engine.js?v=1c56e83d';

export const INK = HEX(C.ink), SOFT = HEX(C.soft), FAINT = HEX(C.faint);
export const Z = 82, A = 208, R0 = 1.3, R = R0 * (Math.cbrt(A) + 1), RN = R0 * Math.cbrt(A), V0 = 50, MU = 938.27 * A / (A + 1), HC = 197.327;
export const ZE = 1.44 * Z, MP = 938.27, MN = 939.565;
export const vN = (r) => (r < RN ? -V0 : 0);
export const vC = (r) => (r >= R ? 1.44 * Z / r : 1.44 * Z / (2 * R) * (3 - (r * r) / (R * R)));
export const vP = (r) => (r < R ? -V0 : 0) + vC(r);
export let BTOP = 0, RTOP = R;
for (let r = R; r < 20; r += 0.01) { const v = vP(r); if (v > BTOP) { BTOP = v; RTOP = r; } }
function tunnelRaw(E) {
  if (E >= BTOP) return 1; let ri = RTOP, ro = RTOP; while (ri > 0.1 && vP(ri) > E) ri -= 0.01; while (ro < 400 && vP(ro) > E) ro += 0.01;
  let s = 0; const n = 400, h = (ro - ri) / n; for (let i = 0; i < n; i++) { const r = ri + (i + 0.5) * h; s += Math.sqrt(Math.max(0, 2 * MU * (vP(r) - E))) * h; }
  return Math.exp(-2 * s / HC);
}
// the WKB sum walks out to the turning point in 0.01 fm steps: remember the last few energies asked for
const TCACHE = new Map();
export function tunnel(E) {
  const k = Math.round(E * 1e4) / 1e4; let v = TCACHE.get(k); if (v !== undefined) return v;
  v = tunnelRaw(k); if (TCACHE.size > 64) TCACHE.clear(); TCACHE.set(k, v); return v;
}
export const fmtE = (mev) => (mev >= 1 ? `${mev.toFixed(1)} MeV` : mev >= 1e-3 ? `${(mev * 1000).toFixed(0)} keV` : mev >= 1e-6 ? `${(mev * 1e6).toFixed(mev < 1e-5 ? 1 : 0)} eV` : `${(mev * 1e6).toFixed(3)} eV`);
export const sup = (d) => [...String(d)].map((x) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[x]).join('');
/** a neutron's speed from its kinetic energy (MeV), relativistic, in friendly units */
export function fmtSpeed(mev) {
  const g = 1 + mev / MN, v = 299792.458 * Math.sqrt(1 - 1 / (g * g));   // km/s
  if (v < 10) return `${v.toFixed(1)} km/s`; if (v < 1000) return `${v.toFixed(0)} km/s`;
  return `${(Math.round(v / 1000) * 1000).toLocaleString('en')} km/s`;
}

// ---------------------------------------------------------------- scene scales (steps 1 and 2)
export const SX = 0.36, SY = 0.72, RF = 50;   // world units per fm, per MeV; the ground shown reaches 50 fm from the centre
export const FR = RF * SX;
export const put = (o, x, y, z = 0) => { o.position.set(x, y, z); return o; };
export const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Color();

/** many horizontal circles in one draw call: [[y, r, brightness], ...] */
export function ringStack(list, color, seg = 72, opacity = 1) {
  const pos = [], col = [], c0 = new THREE.Color(color);
  list.forEach(([y, r, b]) => { for (let i = 0; i < seg; i++) { const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2; pos.push(r * Math.cos(a0), y, r * Math.sin(a0), r * Math.cos(a1), y, r * Math.sin(a1)); col.push(c0.r * b, c0.g * b, c0.b * b, c0.r * b, c0.g * b, c0.b * b); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity, depthWrite: false }));
}
/** line segments from a flat list of points [x,y,z, x,y,z, ...] */
export function segs(arr, color, opacity = 1) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
}
