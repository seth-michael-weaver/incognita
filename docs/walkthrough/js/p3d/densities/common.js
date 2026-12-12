/* Chapter 24 in 3D (level densities, matched): the 2D chapter's physics (js/ch/densities.js, ported line for line, so the
 * numbers match the 2D page) and the few pieces every scene of this chapter uses: a chart board that faces you, thick
 * curves (ribbons) that stay visible on every screen, and the level density drawn as a row of glowing columns standing
 * on the chart (one per energy bin, as tall as the density on the chart's log scale), so the density rises like a skyline. */
import { THREE, C, HEX, FRAG_END, SMALL, label, tr } from '../engine.js?v=ad7d4343';

export const INK = HEX(C.ink), SOFT = HEX(C.soft), FAINT = HEX(C.faint), WARM = HEX(C.warm), GREEN = HEX(C.fission), COOL = HEX(C.cool), NEU = HEX(C.neutron);
export const LOG10E = 1 / Math.LN10;

// ---------------------------------------------------------------- the 2D chapter's physics (ldmodel 1, Gilbert-Cameron)
export function nucleus(A, chi, dW, levels, Nlow, Ntop) {
  const at = 0.0692559 * A + 0.282769 * Math.pow(A, 2 / 3), gam = 0.43309 / Math.cbrt(A), D = chi * 12 / Math.sqrt(A);
  return { A, at, gam, D, dW, levels, Nlow, Ntop, Exmemp: 2.33 + 253 / A + D };
}
export const MID = nucleus(56, 2, 1.0, [0, 0.85, 2.09, 2.66, 2.94, 3.12, 3.37, 3.45, 3.60, 3.76, 3.83, 3.86, 4.05, 4.12, 4.30, 4.40, 4.46, 4.51, 4.61, 4.68, 4.73, 4.80], 2, 20);
export const PB = nucleus(208, 2, -8.0, [0, 2.614, 3.198, 3.475, 3.708, 3.920, 3.946, 3.961, 4.037, 4.086, 4.106, 4.125, 4.180, 4.206, 4.230, 4.254, 4.262, 4.297, 4.324, 4.359, 4.383], 2, 20);
PB.at *= 1.3;   // illustrative (as in 2D): a~ raised so the Fermi-gas T stays below the empirical T up to ~24 MeV
export const aU = (n, U, dW) => { const d = dW ?? n.dW; if (U <= 1e-6) return n.at * (1 + d * n.gam); return Math.max(0.5, n.at * (1 + d * (1 - Math.exp(-n.gam * U)) / U)); };
export const sig2 = (n, U, a) => Math.max(1, 0.01389 * Math.pow(n.A, 5 / 3) / n.at * Math.sqrt(a * Math.max(U, 0.05)));
export function lnRhoF(n, E, dW, as) { const U = E - n.D; if (U <= 0.05) return NaN; const a = aU(n, U, dW) * (as || 1), s2 = sig2(n, U, a); return 2 * Math.sqrt(a * U) - Math.log(12 * Math.SQRT2 * Math.sqrt(s2) * Math.pow(a, 0.25) * Math.pow(U, 1.25)); }
export const TF = (n, E, dW) => { const h = 0.01; return 1 / Math.max(1e-3, (lnRhoF(n, E + h, dW) - lnRhoF(n, E - h, dW)) / (2 * h)); };
export const ctAt = (n, Ex, dW) => { const T = TF(n, Ex, dW); return { T, E0: Ex - T * (Math.log(T) + lnRhoF(n, Ex, dW)) }; };
export const ctCount = (ct, E) => Math.exp((E - ct.E0) / ct.T);
export const want = (n) => n.Ntop - n.Nlow;
export const Fmatch = (n, Ex, dW) => { const ct = ctAt(n, Ex, dW); return ctCount(ct, n.levels[n.Ntop]) - ctCount(ct, n.levels[n.Nlow]) - want(n); };
export const lowLim = (n, dW) => 2.25 / aU(n, 2, dW) + n.D + 0.11;
/** the engine's search: scan [x1, x2] in 100 steps for a sign change (zbrak), then bisect (rtbis); null if none.
 *  Same arithmetic as the 2D chapter; it also keeps the scan (step index and samples) so the scene can show it. */
export function findRoot(n, dW, x2) {
  const x1 = lowLim(n, dW), dx = (x2 - x1) / 100; let a = x1, fa = Fmatch(n, a, dW); const scan = [[a, fa]];
  for (let i = 1; i <= 100; i++) { const b = x1 + i * dx, fb = Fmatch(n, b, dW); scan.push([b, fb]); if (isFinite(fa) && isFinite(fb) && fa * fb < 0) return Object.assign(bisect(n, dW, a, b), { scan, i, x1, x2 }); a = b; fa = fb; }
  return null;
}
function bisect(n, dW, a, b) { const hist = [[a, b]]; let fa = Fmatch(n, a, dW); for (let i = 0; i < 40; i++) { const m = 0.5 * (a + b), fm = Fmatch(n, m, dW); if (fa * fm <= 0) b = m; else { a = m; fa = fm; } hist.push([a, b]); } return { x: 0.5 * (a + b), hist }; }
const ROOTS = {};
export function rootOf(n, dW) { const k = `${n.A}|${dW.toFixed(2)}`; if (!(k in ROOTS)) ROOTS[k] = findRoot(n, dW, 19 + 300 / n.A); return ROOTS[k]; }
// D0 for an iron-57-like compound nucleus (odd A: chi = 1), s-wave on a 0+ target: J = 1/2, positive parity only
export const C57 = nucleus(57, 1, 0, [], 0, 0), SN57 = 7.646, D0MEAS = 25.4, D0ERR = 2.2;
export function D0of(as, dW) {
  const U = SN57 - C57.D, a = aU(C57, U, dW) * as, s2 = sig2(C57, U, a), rho = Math.exp(lnRhoF(C57, SN57, dW, as));
  const rJ = 0.5 * rho * (2 * 0.5 + 1) / (2 * s2) * Math.exp(-((0.5 + 0.5) ** 2) / (2 * s2));
  return { D0: 1000 / rJ, rho, s2, a };   // keV
}
export const fmtN = (v) => (v < 10 ? v.toFixed(1) : v < 1e4 ? v.toFixed(0) : v.toExponential(1).replace('e+', 'e'));
/** the empirical (fallback) temperature, as in TALYS and the 2D chapter */
export const Tmemp = (n) => -0.25 + 10.2 / Math.sqrt(n.A * (1 + n.gam * n.dW));

// ---------------------------------------------------------------- small helpers
export const put = (o, x, y, z = 0) => { o.position.set(x, y, z); return o; };
export const supN = (n) => String(n).replace(/[-0-9]/g, (ch) => '⁻⁰¹²³⁴⁵⁶⁷⁸⁹'['-0123456789'.indexOf(ch)]);
/** a decade as a tick label: 1, 10, 10², ... 10⁻¹ */
export const decLab = (d) => (d === 0 ? '1' : d === 1 ? '10' : `10${supN(d)}`);
export const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Color();
export const ek = (dt, rate) => (dt > 0 ? 1 - Math.exp(-rate * dt) : 1);

/** a chart board facing you: the plot rectangle [x0, x1] x [y0, y1] (world) for data ranges xr, yr; a dark backing behind
 *  the columns, faint grid lines across the front, axis lines, and tick labels. Returns the mapping and a few handles. */
export function board(g, { x0, x1, y0, y1, xr, yr, depth = 2, xt = [], yt = [], xf = (v) => `${v}`, yf = (v) => `${v}`, xTitle = '', title = '', titleColor = INK, back = true, ls = 0.8 }) {
  const X = (v) => x0 + ((x1 - x0) * (v - xr[0])) / (xr[1] - xr[0]), Y = (v) => y0 + ((y1 - y0) * (v - yr[0])) / (yr[1] - yr[0]);
  if (back) {
    const pad = 0.6, bk = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0 + 2 * pad, y1 - y0 + 2 * pad), new THREE.MeshBasicMaterial({ color: 0x0c1426, transparent: true, opacity: 0.88, depthWrite: false }));
    bk.position.set((x0 + x1) / 2, (y0 + y1) / 2, -depth - 0.3); bk.renderOrder = -2; g.add(bk);
  }
  // grid (front, faint, so values read across the columns) and the axes
  const gp = [];
  yt.forEach((v) => { const y = Y(v); gp.push(x0, y, 0.03, x1, y, 0.03); });
  const grid = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)), new THREE.LineBasicMaterial({ color: 0x8796b8, transparent: true, opacity: 0.22, depthWrite: false }));
  grid.renderOrder = 4; g.add(grid);
  const ax = [x0, y0, 0.04, x1, y0, 0.04, x0, y0, 0.04, x0, y1, 0.04];
  xt.forEach((v) => { const x = X(v); ax.push(x, y0, 0.04, x, y0 - 0.3, 0.04); });
  yt.forEach((v) => { const y = Y(v); ax.push(x0 - 0.3, y, 0.04, x0, y, 0.04); });
  const axes = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(ax, 3)), new THREE.LineBasicMaterial({ color: C.soft, transparent: true, opacity: 0.75 }));
  g.add(axes);
  xt.forEach((v) => g.add(put(label(xf(v), { size: ls, anchor: 'center', color: SOFT }), X(v), y0 - 0.85, 0.3)));
  yt.forEach((v) => g.add(put(label(yf(v), { size: ls, anchor: 'right', color: SOFT }), x0 - 0.45, Y(v), 0.3)));
  if (xTitle) g.add(put(label(xTitle, { size: ls, anchor: 'left', color: SOFT }), x1 + 0.9, y0 - 0.85, 0.3));   // on the tick row, past the last tick
  if (title) g.add(put(label(title, { size: 0.9, anchor: 'left', color: titleColor, weight: 600 }), x0, y1 + 1.0, 0.3));
  return { X, Y, x0, x1, y0, y1, xr, yr, depth };
}

/** a thick line in the chart's plane (two triangles per segment), clipped to [lo, hi] in y, optionally dashed */
export class Ribbon {
  constructor(g, n, { color = C.ink, width = 0.16, z = 0.08, opacity = 1, outline = false } = {}) {
    if (outline) { this.o = new Ribbon(g, n, { color: 0x060a14, width: width + 0.16, z: z - 0.01 }); this.o.mesh.renderOrder = 2; }   // a dark edge, so the line reads over the columns
    this.n = n; this.w = width; this.z = z; this.pos = new Float32Array(n * 18);
    this.geo = new THREE.BufferGeometry(); this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(this.geo, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.geo.setDrawRange(0, 0); g.add(this.mesh);
  }
  /** px, py: world coordinates (arrays), m points; dash: [on, off] in world units along the line */
  set(px, py, m, lo = -Infinity, hi = Infinity, dash = null) {
    if (this.o) this.o.set(px, py, m, lo, hi, dash);
    const P = this.pos, w = this.w / 2, z = this.z; let k = 0, s = 0;
    for (let i = 0; i < m - 1 && k < this.n; i++) {
      let ax = px[i], ay = py[i], bx = px[i + 1], by = py[i + 1];
      if (!isFinite(ay) || !isFinite(by) || !isFinite(ax) || !isFinite(bx)) continue;
      const L = Math.hypot(bx - ax, by - ay), s0 = s; s += L;
      if (dash && (s0 + L / 2) % (dash[0] + dash[1]) > dash[0]) continue;
      const dy = by - ay;
      if (ay < lo || ay > hi || by < lo || by > hi) {
        if (Math.abs(dy) < 1e-9) continue;
        const t1 = (lo - ay) / dy, t2 = (hi - ay) / dy, ta = Math.max(0, Math.min(t1, t2)), tb = Math.min(1, Math.max(t1, t2));
        if (tb - ta < 1e-6) continue;
        const dx = bx - ax; bx = ax + dx * tb; by = ay + dy * tb; ax = ax + dx * ta; ay = ay + dy * ta;
      }
      const dx = bx - ax, dd = by - ay, l = Math.hypot(dx, dd) || 1, ux = dx / l, uy = dd / l, nx = -uy * w, ny = ux * w, ex = dash ? 0 : ux * w * 0.6, ey = dash ? 0 : uy * w * 0.6;
      const x0 = ax - ex, y0 = ay - ey, x1 = bx + ex, y1 = by + ey, o = k * 18;
      P[o] = x0 + nx; P[o + 1] = y0 + ny; P[o + 2] = z; P[o + 3] = x0 - nx; P[o + 4] = y0 - ny; P[o + 5] = z; P[o + 6] = x1 + nx; P[o + 7] = y1 + ny; P[o + 8] = z;
      P[o + 9] = x1 + nx; P[o + 10] = y1 + ny; P[o + 11] = z; P[o + 12] = x0 - nx; P[o + 13] = y0 - ny; P[o + 14] = z; P[o + 15] = x1 - nx; P[o + 16] = y1 - ny; P[o + 17] = z;
      k++;
    }
    this.geo.setDrawRange(0, k * 6); this.geo.attributes.position.needsUpdate = true; return this;
  }
  hide() { this.geo.setDrawRange(0, 0); if (this.o) this.o.hide(); }
}

/** the level density as glowing columns (one draw call): base at y = yb, front face at z = 0, going back `depth`;
 *  brighter the higher they reach (uniforms y0..y1 in world height), the top face brightest */
export class Columns {
  constructor(g, n, { depth = 2, y0 = 0, y1 = 10, opacity = 1 } = {}) {
    const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, -0.5);
    const mat = new THREE.ShaderMaterial({
      uniforms: { y0: { value: y0 }, y1: { value: y1 }, op: { value: opacity } }, transparent: opacity < 1,
      vertexShader: 'uniform float y0; uniform float y1; varying float vT; varying vec3 vC; varying float vS; void main(){ vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0); vT = clamp((wp.y - y0) / (y1 - y0), 0.0, 1.0);\n' +
        '#ifdef USE_INSTANCING_COLOR\n vC = instanceColor;\n#else\n vC = vec3(1.0);\n#endif\n vS = normal.y > 0.5 ? 1.45 : (normal.z > 0.5 ? 1.0 : (normal.y < -0.5 ? 0.25 : 0.6)); gl_Position = projectionMatrix * viewMatrix * wp; }',
      fragmentShader: 'uniform float op; varying float vT; varying vec3 vC; varying float vS; void main(){ vec3 c = vC * vS * (0.22 + 0.85 * pow(vT, 1.2)); gl_FragColor = vec4(c, op);' + FRAG_END + '}',
    });
    this.m = new THREE.InstancedMesh(geo, mat, n); this.m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.m.setColorAt(0, new THREE.Color());
    this.m.count = 0; this.m.frustumCulled = false; this.depth = depth; this.n = n; this.k = 0; this.info = new Array(n); g.add(this.m);
  }
  begin() { this.k = 0; }
  add(xc, w, yb, yt, color, bright = 1, info = null) {
    if (this.k >= this.n || !(yt > yb + 1e-3)) return; _v.set(xc, yb, 0); _s.set(w, yt - yb, this.depth);
    this.m.setMatrixAt(this.k, _m.compose(_v, _q.identity(), _s)); this.m.setColorAt(this.k, _c.set(color).multiplyScalar(bright)); this.info[this.k] = info; this.k++;
  }
  end() { this.m.count = this.k; this.m.instanceMatrix.needsUpdate = true; if (this.m.instanceColor) this.m.instanceColor.needsUpdate = true; }
}

/** a thin box (a bar you can see on every screen) from (ax, ay) to (bx, by) in the chart plane */
export function bar(color, opacity = 1) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 0.06), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
  m.renderOrder = 4;
  m.setAB = (ax, ay, bx, by, t = 0.1, z = 0.1) => { const L = Math.hypot(bx - ax, by - ay); m.position.set((ax + bx) / 2, (ay + by) / 2, z); m.rotation.set(0, 0, Math.atan2(by - ay, bx - ax)); m.scale.set(Math.max(L, 1e-3), t, 1); return m; };
  return m;
}
export const LS = SMALL ? 0.9 : 1;   // phones: labels are already 1.35x (engine); shrink the chart's own a little so they still fit

/** text that changes, on a rounded dark backing (so it reads over the glowing columns); one canvas, redrawn on change */
const FAM = '"IBM Plex Sans", "Segoe UI", system-ui, sans-serif';
export function tagLabel({ color = INK, size = 0.8, weight = 600, anchor = 'center', serif = false, bg = 'rgba(9,14,28,0.86)' } = {}) {
  if (SMALL) size *= 1.35;
  const cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = 512; cv.height = 128;
  let tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, fog: false })); s.renderOrder = 9;
  s.center.set(anchor === 'left' ? 0 : anchor === 'right' ? 1 : 0.5, 0.5); let last = null;
  const font = `${weight} 80px ${serif ? '"Source Serif 4", Georgia, serif' : FAM}`;
  s.set = (text, col = color) => {
    text = tr(text); const key = text + '|' + col; if (key === last) return s; last = key;
    g.font = font; const tw = Math.ceil(g.measureText(text).width), w = tw + 56;
    if (w > cv.width || w < cv.width / 3) { cv.width = Math.max(256, Math.ceil(w / 256) * 256); tex.dispose(); tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; s.material.map = tex; s.material.needsUpdate = true; }
    g.clearRect(0, 0, cv.width, cv.height);
    const bx = anchor === 'left' ? 4 : anchor === 'right' ? cv.width - 4 - w + 8 : (cv.width - w + 8) / 2, r = 50;
    g.fillStyle = bg; g.beginPath(); g.moveTo(bx + r, 14); g.lineTo(bx + w - 8 - r, 14); g.arc(bx + w - 8 - r, 64, r, -Math.PI / 2, Math.PI / 2); g.lineTo(bx + r, 114); g.arc(bx + r, 64, r, Math.PI / 2, -Math.PI / 2); g.fill();
    g.font = font; g.fillStyle = col; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(text, bx + (w - 8) / 2, 68);
    tex.needsUpdate = true; s.scale.set((size * cv.width) / 128, size, 1); return s;
  };
  return s;
}
