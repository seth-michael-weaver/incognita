/* Chapter 12 (fission) in 3D: the physics of js/ch/fission.js (same shapes, same numbers) and the pieces every scene
 * of the chapter shares: the deformation-energy landscape as a terrain, a charged liquid drop that stretches, necks
 * and splits, labels with a dark backing, and thick (optionally dashed) lines. */
import { THREE, C, HEX, clamp, lerp, smooth, tr, SMALL, fresnelBall, packNucleons, protonSet, nucleonMesh } from '../engine.js?v=3b095466';

export const INK = HEX(C.ink), SOFT = HEX(C.soft), FAINT = HEX(C.faint), WARM = HEX(C.warm), GREEN = HEX(C.fission), BLUE = HEX(C.accent);
export const WARM_TXT = '#ffb878';
export const put = (o, x, y, z = 0) => { o.position.set(x, y, z); return o; };
export const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Color();

// ---------------------------------------------------------------- the 2D chapter's physics (js/ch/fission.js)
// Numbers are illustrative, U-238-like: inner hump 6.0 MeV, outer 5.6 MeV, hbar-omega 0.8 MeV.
export const TAU = Math.PI * 2;
export const HW = 0.8, B_IN = 6.0, B_OUT = 5.6;
export const X_IN = 0.34, X_OUT = 0.66, X_GS = 0.12, X_W2 = 0.5;
export const CP_LD = [[0, 0], [0.55, 6.8], [1, -7]];
export function herm(cp, x) {
  x = clamp(x, 0, 1); let i = 0; while (i < cp.length - 2 && x > cp[i + 1][0]) i++;
  const [x0, y0] = cp[i], [x1, y1] = cp[i + 1], t = (x - x0) / (x1 - x0); return y0 + (y1 - y0) * t * t * (3 - 2 * t);
}
export const cpShell = (bout) => [[0, 2.5], [X_GS, 0], [X_IN, B_IN], [X_W2, 2.6], [X_OUT, bout], [0.82, 2.0], [1, -7]];
let _cpB = null, _cp = null;
const cpS = (b) => { if (b !== _cpB) { _cpB = b; _cp = cpShell(b); } return _cp; };
/** the energy (MeV) at deformation x (0 round .. 1 split); mix 0 = smooth liquid drop, 1 = with shell effects */
export function Vof(x, mix = 1, Bb = B_OUT) { const vs = herm(cpS(Bb), x); return mix > 0.999 ? vs : lerp(herm(CP_LD, x), vs, mix); }
export const thill = (e, b) => 1 / (1 + Math.exp(clamp(-TAU * (e - b) / HW, -80, 80)));
export const fmtT = (T) => (T >= 0.01 ? T.toFixed(2) : T.toExponential(1).replace('e-', '·10⁻'));
/** WKB through the inner hump along the real landscape; the scale is fixed so a parabola would give Hill-Wheeler exactly */
export function wkbT(E, Bb = B_OUT) {
  if (E >= B_IN) return thill(E, B_IN);
  const V = (x) => Vof(x, 1, Bb), h = 0.004, k = Math.abs((V(X_IN + h) - 2 * V(X_IN) + V(X_IN - h)) / (h * h));
  const c = Math.sqrt(2 * k) / HW; let K = 0; const n = 160, dx = (X_W2 - X_GS) / n;
  for (let i = 0; i <= n; i++) { const v = V(X_GS + i * dx) - E; if (v > 0) K += Math.sqrt(v) * dx * (i === 0 || i === n ? 0.5 : 1); }
  return 1 / (1 + Math.exp(Math.min(80, 2 * c * K)));
}
/** where the energy line E meets the inner hump on either side (the classical turning points) */
export function turning(E, Bb = B_OUT) {
  let xa = X_IN, xb = X_IN;
  for (let x = X_GS; x < X_IN; x += 0.002) if (Vof(x, 1, Bb) > E) { xa = x; break; }
  for (let x = X_IN; x < X_W2; x += 0.002) if (Vof(x, 1, Bb) <= E) { xb = x; break; }
  return [xa, xb];
}
// transition states on the hilltop: [height above the top (MeV), spin and parity]
export const GATES = [[0, '0⁺'], [0.2, '2⁻'], [0.42, '1⁻'], [0.6, '0⁺'], [0.8, '3⁻'], [1.0, '2⁺']];
export const FECONT = 1.22;
/** the continuum's share of the opening (the 2D chapter's sum over the gate density above B + FECONT) */
export function contOpen(E) { const fc = B_IN + FECONT; let cont = 0; for (let e = fc; e < fc + 4; e += 0.02) cont += 3 * Math.exp((e - fc) / 0.4) * thill(E, e) * 0.02; return cont; }

// multi-chance fission down the neutron-emission chain (js/ch/fission.js, fission/chain.py)
export const PF = 0.62;  // illustrative fission share when the barrier is wide open (vs neutron emission)
export const CH = [{ name: '²³⁹U*', Sn: 4.8, B: 6.2, lab: '1st chance (n,f)' }, { name: '²³⁸U*', Sn: 6.15, B: 6.0, lab: '2nd chance (n,n′f)' }, { name: '²³⁷U*', Sn: 5.1, B: 6.2, lab: '3rd chance (n,2nf)' }];
export const EPS = 0.7;
export function chances(En) { const out = []; let ex = CH[0].Sn + En; for (let k = 0; k < 3; k++) { const f = smooth(CH[k].B - 1.6, CH[k].B + 0.8, ex), spare = ex - CH[k].Sn; out.push({ ex, f, canEmit: spare > 0.05 }); ex = spare > 0.05 ? spare - Math.min(EPS, 0.5 * spare) : 0; } return out; }
/** the chance that a nucleus splits at all (first, second or third chance): the shape of the fission cross section */
export function pFis(En) { const ch = chances(En); let alive = 1, p = 0; for (let k = 0; k < 3; k++) { const q = ch[k]; p += alive * PF * q.f; alive *= 1 - PF * q.f; if (!(q.canEmit && k < 2)) break; } return p; }
/** one nucleus's history: list of {k, out: "fis" | "emit" | "gamma"} */
export function history(En, r) { const ch = chances(En), h = []; for (let k = 0; k < 3; k++) { const q = ch[k]; if (r() < PF * q.f) { h.push({ k, out: 'fis' }); return h; } if (q.canEmit && k < 2) h.push({ k, out: 'emit' }); else { h.push({ k, out: 'gamma' }); return h; } } return h; }
export function resultOf(h) { const l = h[h.length - 1]; return l.out === 'fis' ? l.k : 3; }

// ---------------------------------------------------------------- labels with an optional dark backing
/** text that can change (set(text, colour)); bg draws a dark rounded backing; drawn over the scene (no depth test) */
export function tag({ color = SOFT, size = 0.85, weight = 500, anchor = 'center', serif = false, italic = false, bg = false, depth = false } = {}) {
  if (SMALL) size *= 1.3;
  const cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = 512; cv.height = 128;
  let tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: depth, fog: false })); s.renderOrder = 10;
  s.center.set(anchor === 'left' ? 0 : anchor === 'right' ? 1 : 0.5, 0.5);
  const font = `${italic ? 'italic ' : ''}${weight} 84px ${serif ? '"Source Serif 4", Georgia, serif' : '"IBM Plex Sans", "Segoe UI", system-ui, sans-serif'}`;
  let last = null;
  s.set = (text, col = color) => {
    text = tr(text); const key = text + '|' + col; if (key === last) return s; last = key;
    g.font = font; const pad = bg ? 30 : 14, tw = Math.ceil(g.measureText(text).width), w = tw + 2 * pad;
    if (w > cv.width || w < cv.width / 3) { cv.width = Math.max(256, Math.ceil(w / 256) * 256); tex.dispose(); tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; s.material.map = tex; s.material.needsUpdate = true; }
    g.clearRect(0, 0, cv.width, cv.height);
    const x0 = anchor === 'left' ? 0 : anchor === 'right' ? cv.width - w : (cv.width - w) / 2;
    if (bg) { g.fillStyle = 'rgba(7,11,23,0.8)'; const r = 40, y0 = 14, y1 = 118; g.beginPath(); g.moveTo(x0 + r, y0); g.lineTo(x0 + w - r, y0); g.arcTo(x0 + w, y0, x0 + w, y0 + r, r); g.lineTo(x0 + w, y1 - r); g.arcTo(x0 + w, y1, x0 + w - r, y1, r); g.lineTo(x0 + r, y1); g.arcTo(x0, y1, x0, y1 - r, r); g.lineTo(x0, y0 + r); g.arcTo(x0, y0, x0 + r, y0, r); g.fill(); }
    g.font = font; g.fillStyle = col; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(text, x0 + pad, 68);
    tex.needsUpdate = true; s.scale.set((size * cv.width) / 128, size, 1); return s;
  };
  return s;
}
export const stat = (text, o) => tag(o).set(text);

// ---------------------------------------------------------------- thick lines
/** a flat strip of fixed width along a polyline (in its own plane, facing +z), optionally dashed; set(points) moves it */
export class Ribbon {
  constructor(n, width, color, { dash = 0, gap = 0, opacity = 1, depthTest = true, order = 2, add = false } = {}) {
    this.n = n; this.w = width; this.dash = dash; this.gap = gap; this.pts = new Float32Array(n * 3); this.k = 0;
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage));
    const idx = []; for (let i = 0; i < n - 1; i++) { const a = 2 * i; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } geo.setIndex(idx);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: opacity < 1 || add, opacity, side: THREE.DoubleSide, depthWrite: false, depthTest, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }));
    this.mesh.renderOrder = order; this.mesh.frustumCulled = false;
  }
  /** pts: flat array [x,y,z, x,y,z, ...] with m points (m <= n) */
  set(pts, m) {
    m = Math.min(this.n, m ?? pts.length / 3); const P = this.mesh.geometry.attributes.position, a = P.array; let s = 0;
    for (let i = 0; i < m; i++) {
      const i0 = Math.max(0, i - 1), i1 = Math.min(m - 1, i + 1);
      let tx = pts[i1 * 3] - pts[i0 * 3], ty = pts[i1 * 3 + 1] - pts[i0 * 3 + 1]; const L = Math.hypot(tx, ty) || 1; tx /= L; ty /= L;
      if (i > 0) s += Math.hypot(pts[i * 3] - pts[i * 3 - 3], pts[i * 3 + 1] - pts[i * 3 - 2]);
      let w = this.w / 2; if (this.dash > 0 && s % (this.dash + this.gap) > this.dash) w = 0;
      const x = pts[i * 3], y = pts[i * 3 + 1], z = pts[i * 3 + 2];
      a[i * 6] = x - ty * w; a[i * 6 + 1] = y + tx * w; a[i * 6 + 2] = z; a[i * 6 + 3] = x + ty * w; a[i * 6 + 4] = y - tx * w; a[i * 6 + 5] = z;
    }
    this.mesh.geometry.setDrawRange(0, Math.max(0, (m - 1) * 6)); P.needsUpdate = true; return this;
  }
}

// ---------------------------------------------------------------- the landscape as terrain
/** The deformation-energy curve given depth: the same profile at every depth (nothing invented across), a front face
 *  that shows the curve straight on, a bright line along that curve, and faint cross-lines every few points. */
export class Terrain {
  constructor(g, o = {}) {
    Object.assign(this, { bMin: 0, bMax: 1, xL: -15, xR: 15, y0: 0, KY: 0.9, zB: -6, zF: 2, nx: 160, nz: 6, floorV: -8.5, line: 0.16, grid: 32, vLo: -7, vHi: 7 }, o);
    const nx = this.nx, nz = this.nz, NV = (nx + 1) * (nz + 1);
    this.ys = new Float32Array(nx + 1); this.vs = new Float32Array(nx + 1);
    // top surface
    const top = new THREE.BufferGeometry(); top.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NV * 3), 3)); top.setAttribute('color', new THREE.BufferAttribute(new Float32Array(NV * 3), 3));
    const idx = []; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; idx.push(a, c, b, b, c, d); } top.setIndex(idx);
    this.top = new THREE.Mesh(top, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15, side: THREE.DoubleSide }));
    // front face: from the curve down to the floor, fading into the background
    const fr = new THREE.BufferGeometry(); fr.setAttribute('position', new THREE.BufferAttribute(new Float32Array((nx + 1) * 6), 3)); fr.setAttribute('color', new THREE.BufferAttribute(new Float32Array((nx + 1) * 6), 3));
    const fi = []; for (let i = 0; i < nx; i++) { const a = 2 * i; fi.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } fr.setIndex(fi);
    { const c = fr.attributes.color.array, bg = new THREE.Color(C.bg), tc = new THREE.Color(0x34497a); for (let i = 0; i <= nx; i++) { c.set([tc.r, tc.g, tc.b], i * 6); c.set([bg.r, bg.g, bg.b], i * 6 + 3); } }
    this.front = new THREE.Mesh(fr, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    // cross-lines on the surface ("point by point")
    const gl = new THREE.BufferGeometry(); gl.setAttribute('position', new THREE.BufferAttribute(new Float32Array((this.grid + 1) * 6 + 3 * 2 * nx * 3), 3));
    this.gridL = new THREE.LineSegments(gl, new THREE.LineBasicMaterial({ color: 0x5c7cb8, transparent: true, opacity: 0.35, depthWrite: false }));
    // the curve itself, along the top of the front face
    this.rib = new Ribbon(nx + 1, this.line, 0xc9d3e6, { order: 3 }); this.ribPts = new Float32Array((nx + 1) * 3);
    g.add(this.top, this.front, this.gridL, this.rib.mesh);
    this._lo = new THREE.Color(0x0e1a35); this._hi = new THREE.Color(0x58719f);
  }
  X(b) { return this.xL + ((this.xR - this.xL) * (b - this.bMin)) / (this.bMax - this.bMin); }
  B(x) { return this.bMin + ((this.bMax - this.bMin) * (x - this.xL)) / (this.xR - this.xL); }
  Y(v) { return this.y0 + v * this.KY; }
  /** recompute every vertex from V(b) (MeV) */
  update(Vfn) {
    const nx = this.nx, nz = this.nz, P = this.top.geometry.attributes.position.array, Cc = this.top.geometry.attributes.color.array, F = this.front.geometry.attributes.position.array;
    for (let i = 0; i <= nx; i++) { const b = this.bMin + ((this.bMax - this.bMin) * i) / nx; this.vs[i] = Vfn(b); this.ys[i] = this.Y(Math.max(this.floorV + 0.2, this.vs[i])); }
    const yF = this.Y(this.floorV);
    for (let j = 0; j <= nz; j++) {
      const z = lerp(this.zB, this.zF, j / nz), back = 1 - j / nz;
      for (let i = 0; i <= nx; i++) {
        const k = j * (nx + 1) + i, x = lerp(this.xL, this.xR, i / nx); P[k * 3] = x; P[k * 3 + 1] = this.ys[i]; P[k * 3 + 2] = z;
        const t = clamp((this.vs[i] - this.vLo) / (this.vHi - this.vLo), 0, 1); _c.copy(this._lo).lerp(this._hi, t).multiplyScalar(1 - 0.35 * back);
        Cc[k * 3] = _c.r; Cc[k * 3 + 1] = _c.g; Cc[k * 3 + 2] = _c.b;
      }
    }
    for (let i = 0; i <= nx; i++) { const x = lerp(this.xL, this.xR, i / nx); F.set([x, this.ys[i], this.zF, x, yF, this.zF], i * 6); this.ribPts.set([x, this.ys[i] + 0.02, this.zF + 0.03], i * 3); }
    const G = this.gridL.geometry.attributes.position.array; let q = 0;
    for (let k = 0; k <= this.grid; k++) { const i = Math.round((k * nx) / this.grid), x = lerp(this.xL, this.xR, i / nx), y = this.ys[i] + 0.02; G.set([x, y, this.zB, x, y, this.zF], q); q += 6; }
    for (const zz of [0.33, 0.66, 1]) { const z = lerp(this.zB, this.zF, zz) - (zz === 1 ? 0.02 : 0); for (let i = 0; i < nx; i++) { const x0 = lerp(this.xL, this.xR, i / nx), x1 = lerp(this.xL, this.xR, (i + 1) / nx); G.set([x0, this.ys[i] + 0.02, z, x1, this.ys[i + 1] + 0.02, z], q); q += 6; } }
    this.gridL.geometry.setDrawRange(0, q / 3); this.gridL.geometry.attributes.position.needsUpdate = true;
    this.top.geometry.attributes.position.needsUpdate = true; this.top.geometry.attributes.color.needsUpdate = true; this.top.geometry.computeVertexNormals(); this.top.geometry.computeBoundingSphere();
    this.front.geometry.attributes.position.needsUpdate = true; this.front.geometry.computeBoundingSphere();
    this.rib.set(this.ribPts);
  }
  /** surface height (world y) at deformation b, from the stored samples */
  yAt(b) { const f = clamp(((b - this.bMin) / (this.bMax - this.bMin)) * this.nx, 0, this.nx), i = Math.min(this.nx - 1, Math.floor(f)); return lerp(this.ys[i], this.ys[i + 1], f - i); }
}

/** a vertical energy ruler at (x, z): ticks every `step` MeV, numbers every `labStep`, a title on top */
export function energyAxis(g, T, { x, z, vFrom, vTo, step = 1, labStep = 2, title = 'energy, MeV', side = 'left', size = 0.8 }) {
  const pts = [new THREE.Vector3(x, T.Y(vFrom), z), new THREE.Vector3(x, T.Y(vTo), z)], s = side === 'left' ? -1 : 1;
  for (let v = Math.ceil(vFrom / step) * step; v <= vTo + 1e-6; v += step) {
    const big = Math.abs(v / labStep - Math.round(v / labStep)) < 1e-6; pts.push(new THREE.Vector3(x, T.Y(v), z), new THREE.Vector3(x + s * (big ? 0.45 : 0.25), T.Y(v), z));
    if (big) g.add(put(stat(`${Math.round(v * 10) / 10}`, { size, anchor: side === 'left' ? 'right' : 'left', color: SOFT }), x + s * 0.6, T.Y(v), z));
  }
  g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: C.soft, transparent: true, opacity: 0.75 })));
  // the title starts at the axis and reads away from the numbers, so it never runs off towards the text panel
  g.add(put(stat(title, { size, anchor: side === 'left' ? 'left' : 'right', color: SOFT }), x - s * 0.5, T.Y(vTo) + 0.9, z));
}

// ---------------------------------------------------------------- the charged drop
/** A nucleus as a drop of nucleons inside a glowing surface. set(d) follows the 2D chapter's drop: stretched (1 + 1.3 d
 *  long, 1 - 0.4 d thick), a neck forming from d = 0.42 to 0.92, and the halves parting from d = 0.84. The nucleons are
 *  spread through the shape by volume, so none are left in the neck when it closes. */
export class Drop {
  constructor(parent, { A = 238, Z = 92, seed = 7, scale = 1, color = C.warm, k = 0.55, seg = 48, nucleons = true } = {}) {
    this.g = new THREE.Group(); parent.add(this.g); this.g.scale.setScalar(scale); this.lastD = -1;
    const pack = packNucleons(A, seed), isP = protonSet(pack, A, Z); this.A = A; this.Rn = pack.R + 0.85;
    this.q = pack.P.map((p) => p.clone().divideScalar(this.Rn)); this.ph = pack.key.slice(); this.Fs = this.q.map((q) => (2 + 3 * q.x - q.x * q.x * q.x) / 4);
    if (nucleons) { this.mesh = nucleonMesh(A, 0.78); this.q.forEach((_, i) => this.mesh.setColorAt(i, _c.setHex(isP(i) ? C.proton : C.neutron))); this.mesh.frustumCulled = false; this.g.add(this.mesh); }
    const fb = fresnelBall(1, color, 2.2, k); this.mat = fb.material; fb.geometry.dispose();
    this.halves = [1, -1].map((s) => {
      const geo = new THREE.SphereGeometry(1, seg, Math.round(seg / 2), 0, TAU, s > 0 ? 0 : Math.PI / 2, Math.PI / 2); geo.rotateZ(-Math.PI / 2);
      const m = new THREE.Mesh(geo, this.mat); m.userData.base = Float32Array.from(geo.attributes.position.array); m.userData.side = s; m.frustumCulled = false; this.g.add(m); return m;
    });
    this.M = 64; this.cum = new Float64Array(this.M + 1);
  }
  set(d, t = 0, heat = 1) {
    d = clamp(d, 0, 1);
    const sx = 1 + 1.3 * d, sy = 1 - 0.4 * d, n = smooth(0.42, 0.92, d), sep = smooth(0.84, 1, d) * 0.55, K = 0.96 + 0.04 * smooth(0.84, 0.95, d), R = this.Rn;
    const neck = (X) => 1 - K * n * Math.exp(-(X * X) / 0.1);
    if (Math.abs(d - this.lastD) > 1e-5) {
      this.lastD = d;
      for (const h of this.halves) {
        const b = h.userData.base, P = h.geometry.attributes.position.array, s = h.userData.side;
        for (let i = 0; i < b.length; i += 3) { const X = b[i] * sx, nk = neck(X) * sy; P[i] = (X + s * sep) * R; P[i + 1] = b[i + 1] * nk * R; P[i + 2] = b[i + 2] * nk * R; }
        h.geometry.attributes.position.needsUpdate = true; h.geometry.computeVertexNormals();
      }
      // the volume along the long axis, so the nucleons can be shared out by volume
      const M = this.M, cum = this.cum; let prev = 0; cum[0] = 0;
      for (let i = 0; i <= M; i++) { const qx = -1 + (2 * i) / M, r = sy * neck(qx * sx) * Math.sqrt(Math.max(0, 1 - qx * qx)), a = r * r; if (i > 0) cum[i] = cum[i - 1] + 0.5 * (a + prev); prev = a; }
      const tot = cum[M] || 1; for (let i = 0; i <= M; i++) cum[i] /= tot;
      this.sx = sx; this.sy = sy; this.sep = sep; this.neck = neck;
    }
    if (!this.mesh) return;
    const M = this.M, cum = this.cum, j = 0.012 * heat;
    for (let i = 0; i < this.q.length; i++) {
      const q = this.q[i], F = this.Fs[i]; let lo = 0, hi = M;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= F) lo = mid; else hi = mid; }
      const span = cum[hi] - cum[lo], f = span > 1e-9 ? (F - cum[lo]) / span : 0.5, qx = -1 + (2 * (lo + f)) / M;
      const rs = Math.sqrt(Math.max(1e-4, 1 - q.x * q.x)), rn = this.sy * this.neck(qx * this.sx) * Math.sqrt(Math.max(0, 1 - qx * qx)), lat = rn / rs;
      const s = qx > 0 || (qx === 0 && q.x >= 0) ? 1 : -1, ph = this.ph[i];
      const Xc = s * (0.5 * this.sx + this.sep), X0 = qx * this.sx + s * this.sep, Xn = X0 + (Xc - X0) * 0.14 * smooth(0.6, 1, this.lastD);   // tucked in from the pinched tips once split
      _v.set((Xn + Math.sin(t * 3 + ph * 20) * j) * R, (q.y * lat + Math.cos(t * 2.6 + ph * 17) * j) * R, (q.z * lat + Math.sin(t * 2.2 + ph * 13) * j) * R);
      this.mesh.setMatrixAt(i, _m.compose(_v, _q.identity(), _s.set(1, 1, 1)));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  /** half-length and half-thickness now, in the drop's own units times its scale */
  ext() { const k = this.Rn * this.g.scale.x; return [((this.sx ?? 1) + (this.sep ?? 0)) * k, (this.sy ?? 1) * k]; }
}
