/* Chapter 14 in 3D, shared: the physics and data of js/ch/products.js, unchanged (the two-hump mass yield of thermal
 * U-235, the fragment names with Z ~ 92 A / 236, and the Way-Wigner decay heat after a year at full power), plus a few
 * small helpers the two scenes share. */
import { THREE, C, HEX } from '../engine.js?v=3b095466';

export const EL = ['', 'H', 'He', 'Li', 'Be', 'B', 'C', 'N', 'O', 'F', 'Ne', 'Na', 'Mg', 'Al', 'Si', 'P', 'S', 'Cl', 'Ar', 'K', 'Ca', 'Sc', 'Ti', 'V', 'Cr', 'Mn', 'Fe', 'Co', 'Ni', 'Cu', 'Zn', 'Ga', 'Ge', 'As', 'Se', 'Br', 'Kr', 'Rb', 'Sr', 'Y', 'Zr', 'Nb', 'Mo', 'Tc', 'Ru', 'Rh', 'Pd', 'Ag', 'Cd', 'In', 'Sn', 'Sb', 'Te', 'I', 'Xe', 'Cs', 'Ba', 'La', 'Ce', 'Pr', 'Nd', 'Pm', 'Sm', 'Eu', 'Gd'];
/** share of fissions (%) that make a fragment of mass number a: two Gaussian humps at 95 and 139, peak 6.5 %, width 6 */
export const yld = (a) => 6.5 * (Math.exp(-((a - 95) ** 2) / 72) + Math.exp(-((a - 139) ** 2) / 72));
export const ALO = 70, AHI = 164, AMID = 117, PAIR = 234, TOP = 3.156e7, P0 = 3000;
/** Way-Wigner: decay heat as a fraction of full power, t seconds after shutdown, after TOP seconds at full power */
export const ww = (t) => 0.0622 * (Math.pow(t, -0.2) - Math.pow(t + TOP, -0.2));
export const zOf = (a) => Math.round((92 * a) / 236);
export const nm = (a) => `${EL[zOf(a)] || '?'}-${a}`;
export const sig3 = (v) => (v >= 100 ? v.toFixed(0) : v.toPrecision(3));
export const fmtY = (a) => { const v = yld(a); return v.toFixed(v < 0.1 ? 3 : 1); };
export const fmtT = (t) => (t < 60 ? `${t.toFixed(0)} s` : t < 3600 ? `${(t / 60).toFixed(0)} min` : t < 86400 ? `${(t / 3600).toFixed(t < 36000 ? 1 : 0)} h` : t < 3.156e7 ? `${(t / 86400).toFixed(0)} ${(t / 86400).toFixed(0) === '1' ? 'day' : 'days'}` : `${(t / 3.156e7).toFixed(1)} years`);

export const INK = HEX(C.ink), SOFT = HEX(C.soft), FAINT = HEX(C.faint);
export const put = (o, x, y, z = 0) => { o.position.set(x, y, z); return o; };
export const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Color();

/** a lit material that also glows a little in its own (vertex x instance) colour, so bars read on the dark page */
export function selfLit(mat, k) {
  mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * ${k.toFixed(3)};`); };
  mat.customProgramCacheKey = () => 'p14selfLit' + k.toFixed(3); return mat;
}
/** a set of straight segments (pairs of points) in one draw call */
export function segs(pts, color, opacity = 1) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 }));
}
/** dashed straight segments in one draw call */
export function dashSegs(pts, color, dash = 0.3, gap = 0.25, opacity = 1) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const l = new THREE.LineSegments(g, new THREE.LineDashedMaterial({ color, dashSize: dash, gapSize: gap, transparent: opacity < 1, opacity })); l.computeLineDistances(); return l;
}
