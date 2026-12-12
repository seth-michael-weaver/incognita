/* Chapter 9 in 3D (Compound-nucleus decay): the 2D chapter's physics (js/ch/decay.js, ported unchanged: the same
 * formulas, data and numbers) and the small 3D helpers the seven scenes share (doors, instanced balls, glows, a hot nucleus). */
import { THREE, C, HEX, clamp, lerp, smooth, TAU, rng, SMALL, glowSprite, fresnelBall, packNucleons, protonSet, nucleonMesh } from '../engine.js?v=1c56e83d';

// ================================================================ physics (as in js/ch/decay.js)
export const SEP = { n: 8.0, p: 9.0, a: 7.0 }, BAR = { p: 4.0, a: 7.5 }, BW = { p: 0.6, a: 0.4 };
const ATILDE = 8.0, DELTA = 1.6, EMATCH = 6.5;
function rho(U) { if (U <= 0.05) return 1; const s = Math.sqrt(Math.max(2.5, 11.4 * Math.sqrt(U / ATILDE))); return Math.exp(2 * Math.sqrt(ATILDE * U)) / (12 * Math.SQRT2 * s * Math.pow(ATILDE, 0.25) * Math.pow(U, 1.25)); }
const rhoFG = (Ex) => rho(Ex - DELTA);
const CT = (() => { const h = 0.02, sl = (Math.log(rhoFG(EMATCH + h)) - Math.log(rhoFG(EMATCH - h))) / (2 * h); const T = 1 / sl; return { T, E0: EMATCH - T * Math.log(T * rhoFG(EMATCH)) }; })();
export const rhoRes = (Ex) => (Ex <= 0 ? 0 : Ex < EMATCH ? Math.exp((Ex - CT.E0) / CT.T) / CT.T : rhoFG(Ex));
export const Tn = (e) => (e <= 0 ? 0 : 1 - Math.exp(-2.2 * Math.sqrt(e)));
export const Tsum = (e) => (e <= 0 ? 0 : 1 - Math.exp(-e / 1.5));
export const Tc = (e, k) => (e <= 0 ? 0 : 1 / (1 + Math.exp((BAR[k] - e) / BW[k])));
const fE1 = (e) => { const Er = 18, G = 6; return e * G * G / ((e * e - Er * Er) ** 2 + e * e * G * G); };
let CGAM = 1;
export function width(k, E) {
  const n = 48; let s = 0;
  if (k === 'g') { for (let i = 0; i < n; i++) { const e = (i + 0.5) / n * E; s += e * e * e * fE1(e) * rhoRes(E - e) * E / n; } return CGAM * s; }
  const top = E - SEP[k]; if (top <= 0) return 0;
  for (let i = 0; i < n; i++) { const e = (i + 0.5) / n * top; const T = k === 'n' ? Tn(e) : Tc(e, k); s += T * rhoRes(top - e) * top / n; }
  return (k === 'n' ? 2 : k === 'p' ? 2 : 1) * s;
}
export function shares(E) { const w = { g: width('g', E), n: width('n', E), p: width('p', E), a: width('a', E) }; const tot = w.g + w.n + w.p + w.a; const sh = {}; for (const k in w) sh[k] = w[k] / tot; return { w, sh, tot }; }
(function calibrate() { const E = SEP.n + 0.5; const wn = width('n', E); CGAM = 1; const wg = width('g', E); CGAM = 0.01 * wn / wg; })();
export function rooms(k, E) { const top = k === 'g' ? E : E - SEP[k]; if (top <= 0) return 0; const n = 30; let s = 0; for (let i = 0; i < n; i++) s += rhoRes(top - (i + 0.5) / n * top) * top / n; return s; }
export function fmt(n) { if (n < 1.5) return '1'; if (n < 100) return n.toFixed(0); if (n < 1e4) return Math.round(n / 10) * 10 + ''; if (n < 1e6) return (n / 1e3).toFixed(0) + ' thousand'; return (n / 1e6).toFixed(1) + ' million'; }
export const pct = (v) => (v >= 0.995 ? '≈ 100 %' : v >= 0.01 ? `${(v * 100).toFixed(0)} %` : v >= 0.001 ? `${(v * 100).toFixed(1)} %` : v > 0 ? `${(v * 100).toFixed(2)} %` : '0 %');
export const sum = (a) => a.reduce((s, v) => s + v, 0);
export function pick(ws, r) { let u = r * sum(ws); for (let i = 0; i < ws.length; i++) { if (u < ws[i]) return i; u -= ws[i]; } return ws.length - 1; }
export const sup = (s) => String(s).replace(/[0-9-]/g, (d) => (d === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]));

// width fluctuations: eight resonances with Porter-Thomas door widths (the 2D chapter's WF)
export function wfNew(WF, seed) {
  const r = rng(seed * 7919 + 3);
  const gauss = () => Math.sqrt(-2 * Math.log(Math.max(1e-9, r()))) * Math.cos(TAU * r());
  WF.x = []; WF.y = [];
  for (let i = 0; i < 8; i++) { WF.x.push(gauss() ** 2); const ys = []; for (let j = 0; j < 12; j++) ys.push(gauss() ** 2); WF.y.push(ys); }
}
export function wfStats(WF, N) {
  let sx = 0, sxx = 0; const ybar = new Array(N).fill(0);
  for (let i = 0; i < 8; i++) { const x = WF.x[i]; let sy = 0; for (let j = 0; j < N; j++) { sy += WF.y[i][j]; ybar[j] += WF.y[i][j] / 8; } sx += x; sxx += x * x / (x + sy); }
  const xbar = sx / 8, avgProd = sxx / sx, prodAvg = xbar / (xbar + sum(ybar));
  return { avgProd, prodAvg };
}
// spin drawers: for compound spin (2J+1)/2, each residual spin J' is reached by the smallest l that can; its door T(l) and its states
export const NJ = 13;
export function spinLit(J) {
  const kR = 2.3, Tl = (l) => 1 / (1 + Math.exp((l + 0.5 - kR) / 0.55)), s2 = 12, lit = [];
  for (let Jr = 0; Jr < NJ; Jr++) { const need = Math.max(0, Math.round(Math.abs(J + 0.5 - Jr) - 0.5)); const T = Tl(need), nRooms = (2 * Jr + 1) / (2 * s2) * Math.exp(-((Jr + 0.5) ** 2) / (2 * s2)); lit.push({ need, T, nRooms, w: T * nRooms }); }
  return lit;
}
// the three fates of an absorbed neutron (compound/normalization.py, as drawn in 2D)
export function fates(E) { const fDir = 0.05 + 0.08 * smooth(0, 30, E), fPre = 0.5 * E * E / (E * E + 14 * 14); return [fDir, fPre, 1 - fDir - fPre]; }
// piecewise-linear path through 3D waypoints; returns the segment index (== ts.length when done) and writes the point to out
export function follow(pts, ts, t, out) {
  for (let i = 0; i < ts.length; i++) { if (t < ts[i]) { const u = t / ts[i]; out.lerpVectors(pts[i], pts[i + 1], u); return [i, u]; } t -= ts[i]; }
  out.copy(pts[pts.length - 1]); return [ts.length, 1];
}

// ================================================================ 3D helpers
export const INK = HEX(C.ink), SOFT = HEX(C.soft), FAINT = HEX(C.faint), WARM = HEX(C.warm), BLUE = HEX(C.neutron), RED = HEX(C.proton), PURP = HEX(C.alpha), YEL = HEX(C.photon), GREEN = HEX(C.fission);
export const put = (o, x, y, z = 0) => { o.position.set(x, y, z); return o; };
export const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _c = new THREE.Color();
export const K = SMALL ? 1.1 : 1;

/** instanced copies of one geometry, placed fresh each frame: begin(), add(x, y, z, colour, scale, bright, quat?)..., end() */
export class Inst {
  constructor(group, geo, mat, n) {
    this.n = n; this.k = 0; this.m = new THREE.InstancedMesh(geo, mat, n); this.m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.m.setColorAt(0, new THREE.Color()); this.m.count = 0; this.m.frustumCulled = false; group.add(this.m); this.p = new THREE.Vector3(); this.sc = new THREE.Vector3(); this.q0 = new THREE.Quaternion();
  }
  begin() { this.k = 0; }
  add(x, y, z, color, s = 1, bright = 1, q = null, sy = null, sz = null) {
    if (this.k >= this.n || s <= 1e-4) return -1; const k = this.k++;
    this.m.setMatrixAt(k, _m.compose(this.p.set(x, y, z), q || this.q0, this.sc.set(s, sy ?? s, sz ?? s))); this.m.setColorAt(k, _c.set(color).multiplyScalar(bright)); return k;
  }
  end() { this.m.count = this.k; this.m.instanceMatrix.needsUpdate = true; if (this.m.instanceColor) this.m.instanceColor.needsUpdate = true; }
}
export const balls = (group, n, r = 0.25, lit = true) => new Inst(group, new THREE.SphereGeometry(r, SMALL ? 12 : 16, SMALL ? 9 : 12), lit ? new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, emissive: 0x000000 }) : new THREE.MeshBasicMaterial({ color: 0xffffff }), n);

// a soft radial texture for glows (shared, never disposed)
let GT = null;
export function glowTex() {
  if (GT) return GT; const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32); grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.2, 'rgba(255,255,255,.55)'); grd.addColorStop(0.5, 'rgba(255,255,255,.14)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64); GT = new THREE.CanvasTexture(cv); GT.userData.shared = true; return GT;
}
/** many soft glows in one draw call (points with a world size): begin(), add(x, y, z, colour, size, bright)..., end() */
export class Glows {
  constructor(group, n = 100) {
    this.n = n; this.k = 0; const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage));
    this.u = { uScale: { value: 400 }, map: { value: glowTex() } };
    const m = new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'uniform float uScale; attribute vec3 aCol; attribute float aSize; varying vec3 vC; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vC = aCol; gl_PointSize = aSize * uScale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform sampler2D map; varying vec3 vC; void main(){ float a = texture2D(map, gl_PointCoord).r; gl_FragColor = vec4(vC * a, 1.0); }' });
    this.pts = new THREE.Points(g, m); this.pts.frustumCulled = false; this.g = g; const sz = new THREE.Vector2();
    this.pts.onBeforeRender = (r, s, cam) => { r.getDrawingBufferSize(sz); this.u.uScale.value = (cam.projectionMatrix.elements[5] * sz.y) / 2; };
    group.add(this.pts);
  }
  begin() { this.k = 0; }
  add(x, y, z, color, size = 1, bright = 1) {
    if (this.k >= this.n || size <= 0 || bright <= 0.002) return; const k = this.k++, c = _c.set(color).multiplyScalar(bright);
    this.g.attributes.position.setXYZ(k, x, y, z); this.g.attributes.aCol.setXYZ(k, c.r, c.g, c.b); this.g.attributes.aSize.setX(k, size);
  }
  end() { this.g.setDrawRange(0, this.k); const a = this.g.attributes; a.position.needsUpdate = a.aCol.needsUpdate = a.aSize.needsUpdate = true; }
}

/** a set of doorways in one handful of draw calls. A door: two posts and a lintel (coloured when open, grey when shut),
 *  two sliding panels and the lit gap between them, whose width is the door's openness (0..1), as in the 2D kit's g.door.
 *  set(i, { x, y, z (bottom centre), h, w, open, color, rx (tilt about x), ry (turn about y) }); then end().
 *  After set: mid[i] = the centre of the gap (world, in the group's frame), ax[i] = the door's across direction, gapW[i]. */
export class Doors {
  constructor(group, n, { thick = 0.12 } = {}) {
    this.n = n; this.t = thick; const box = new THREE.BoxGeometry(1, 1, 1), pl = new THREE.PlaneGeometry(1, 1);
    this.frame = new Inst(group, box, new THREE.MeshBasicMaterial({ color: 0xffffff }), n * 3);
    this.panel = new Inst(group, box, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.2, transparent: true, opacity: 0.55 }), n * 2);
    this.gap = new Inst(group, pl, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }), n);
    this.halo = new Inst(group, pl, new THREE.MeshBasicMaterial({ color: 0xffffff, map: glowTex(), transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }), n);
    this.mid = [...Array(n)].map(() => new THREE.Vector3()); this.ax = [...Array(n)].map(() => new THREE.Vector3(1, 0, 0)); this.nrm = [...Array(n)].map(() => new THREE.Vector3(0, 0, 1)); this.gapW = new Float32Array(n);
    this.M = new THREE.Matrix4(); this.L = new THREE.Matrix4(); this.e = new THREE.Euler(); this.qq = new THREE.Quaternion(); this.pp = new THREE.Vector3(); this.ss = new THREE.Vector3(); this.used = 0;
  }
  begin() { this.frame.begin(); this.panel.begin(); this.gap.begin(); this.halo.begin(); }
  part(inst, x, y, z, sx, sy, sz, color, bright) {
    if (inst.k >= inst.n || sx <= 1e-4 || sy <= 1e-4) return; this.L.compose(this.pp.set(x, y, z), _q.identity(), this.ss.set(sx, sy, sz));
    const k = inst.k++; inst.m.setMatrixAt(k, _m.multiplyMatrices(this.M, this.L)); inst.m.setColorAt(k, _c.set(color).multiplyScalar(bright));
  }
  set(i, { x, y, z = 0, h, w, open, color, rx = 0, ry = 0, dim = 1 }) {
    const op = clamp(open || 0, 0, 1), shut = op < 1e-6, t = this.t, iw = w - 2 * t, gw = shut ? 0 : Math.max(0.08, iw * op), pw = (iw - gw) / 2;
    this.qq.setFromEuler(this.e.set(rx, ry, 0, 'YXZ')); this.M.compose(this.pp.set(x, y, z), this.qq, this.ss.set(1, 1, 1));
    const fc = shut ? C.faint : color, fb = (shut ? 0.55 : 1.15) * dim;
    this.part(this.frame, -w / 2 + t / 2, h / 2, 0, t, h, t * 1.4, fc, fb); this.part(this.frame, w / 2 - t / 2, h / 2, 0, t, h, t * 1.4, fc, fb); this.part(this.frame, 0, h - t / 2, 0, w, t, t * 1.4, fc, fb);
    const ph = h - t, pc = shut ? 0x3a4458 : 0x55627c;
    if (pw > 0.01) { this.part(this.panel, -iw / 2 + pw / 2, ph / 2, -0.02, pw, ph, t * 0.5, pc, dim); this.part(this.panel, iw / 2 - pw / 2, ph / 2, -0.02, pw, ph, t * 0.5, pc, dim); }
    if (!shut) { this.part(this.gap, 0, ph / 2, 0, gw, ph, 1, color, (0.5 + 0.3 * Math.sqrt(op)) * dim); this.part(this.halo, 0, ph / 2, -0.06, gw + h * 0.7 * Math.sqrt(op), h * 1.2, 1, color, (0.12 + 0.18 * Math.sqrt(op)) * dim); }
    this.mid[i].set(0, ph / 2, 0).applyMatrix4(this.M); this.ax[i].set(1, 0, 0).applyQuaternion(this.qq); this.nrm[i].set(0, 0, 1).applyQuaternion(this.qq); this.gapW[i] = gw;
  }
  end() { this.frame.end(); this.panel.end(); this.gap.end(); this.halo.end(); }
}

/** a hot nucleus: packed protons and neutrons that jiggle more the hotter it is, inside a warm glow and a faint rim */
export function hotNucleus(group, A = 57, Z = 26, seed = 9, rN = 0.78, scale = 1) {
  const pk = packNucleons(A, seed), isP = protonSet(pk, A, Z), mesh = nucleonMesh(A, rN), root = new THREE.Group(); root.add(mesh);
  for (let i = 0; i < A; i++) mesh.setColorAt(i, _c.setHex(isP(i) ? C.proton : C.neutron));
  mesh.instanceColor.needsUpdate = true;
  const glow = glowSprite(C.warm, pk.R * 5, 0.35), shell = fresnelBall(pk.R + rN + 0.15, C.warm, 2.6, 0.35); root.add(glow, shell); root.scale.setScalar(scale); group.add(root);
  const ph = pk.P.map((_, i) => [i * 1.7, i * 2.3, i * 0.9]), q = new THREE.Vector3(), q0 = new THREE.Quaternion(), s1 = new THREE.Vector3(1, 1, 1);
  return {
    root, R: (pk.R + rN) * scale, mesh, glow, shell,
    update(t, heat = 1, still = false) {
      const j = 0.05 + 0.06 * heat;
      for (let i = 0; i < A; i++) {
        const p = pk.P[i], f = ph[i]; q.copy(p);
        if (!still) { q.x += j * Math.sin(t * (5 + heat) + f[0]); q.y += j * Math.sin(t * (4.4 + heat) + f[1]); q.z += j * Math.sin(t * (5.6 + heat) + f[2]); }
        mesh.setMatrixAt(i, _m.compose(q, q0, s1));
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
/** the four balls of an alpha particle (two protons, two neutrons) around a centre: offsets and colours */
export const ALPHA4 = [[0.17, 0.17, 0.17, C.proton], [-0.17, -0.17, 0.17, C.proton], [-0.17, 0.17, -0.17, C.neutron], [0.17, -0.17, -0.17, C.neutron]];
/** a ball pile: k-th ball's place in a heap `wide` across and `deep` front to back, stacked up from y0 */
export function heapPos(k, wide, deep, pitch, out) {
  const per = wide * deep, row = Math.floor(k / per), r = k % per, col = r % wide, d = Math.floor(r / wide);
  return out.set((col - (wide - 1) / 2) * pitch, pitch / 2 + row * pitch * 0.97, (d - (deep - 1) / 2) * pitch);
}
export { THREE, C, HEX, clamp, lerp, smooth, TAU, rng, SMALL };
