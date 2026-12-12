/* Chapter 11 in 3D (The emission cascade): helpers the five scenes share. The physics is in phys.js (the 2D chapter's).
 * The corner of the chart of nuclides lies on the floor like a board: neutron number N runs across (left = fewer), proton
 * number Z runs away from you (further back = more protons, so "one proton out" steps towards you, which reads as one
 * square down on the screen, as on the 2D chart). Hops between squares are arcs over the board. */
import { THREE, C, HEX, TAU, SMALL, label, dynLabel, tr } from '../engine.js?v=1c56e83d';
import { NUC, KEYS } from './phys.js?v=1c56e83d';
export * from './phys.js?v=1c56e83d';

export const INK = HEX(C.ink), SOFT = HEX(C.soft), FAINT = HEX(C.faint), WARM = HEX(C.warm), BLUE = HEX(C.neutron), RED = HEX(C.proton),
  PURPLE = HEX(C.alpha), GREEN = HEX(C.fission), ACC = HEX(C.accent), PHOT = HEX(C.photon);
export const put = (o, x, y, z = 0) => { o.position.set(x, y, z); return o; };
export const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _c = new THREE.Color();
export const PCOL = { n: C.neutron, p: C.proton, a: C.alpha, d: C.soft };

/** an instanced shape placed fresh every frame: begin(), add(x, y, z, colour, scale, brightness[, sy])..., end() */
export class Inst {
  constructor(group, geo, mat, n = 100) {
    this.n = n; this.k = 0; this.m = new THREE.InstancedMesh(geo, mat, n); this.m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.m.setColorAt(0, new THREE.Color()); this.m.count = 0; this.m.frustumCulled = false; group.add(this.m);
    this._p = new THREE.Vector3(); this._s = new THREE.Vector3(); this._q = new THREE.Quaternion(); this._m = new THREE.Matrix4(); this._c = new THREE.Color();
  }
  begin() { this.k = 0; }
  add(x, y, z, color, s = 1, bright = 1, sy = s, sz = s) {
    if (this.k >= this.n || s <= 0.001) return -1;
    this.m.setMatrixAt(this.k, this._m.compose(this._p.set(x, y, z), this._q, this._s.set(s, sy, sz)));
    this.m.setColorAt(this.k, this._c.set(color).multiplyScalar(bright)); return this.k++;
  }
  end() { this.m.count = this.k; this.m.instanceMatrix.needsUpdate = true; if (this.m.instanceColor) this.m.instanceColor.needsUpdate = true; }
}
/** flat glowing rings on the board (landings): one draw call */
export function flatRings(group, n = 120) {
  const geo = new THREE.RingGeometry(0.78, 1, 40); geo.rotateX(-Math.PI / 2);
  return new Inst(group, geo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), n);
}
/** lit balls of radius 1 (scaled per instance) */
export function balls(group, n = 200, seg = SMALL ? 12 : 16) {
  return new Inst(group, new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7)), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.38, metalness: 0.05, emissive: 0x000000 }), n);
}
/** a particle drawn into a ball pool: n, p, alpha (two protons, two neutrons) or deuteron (one of each) */
const TET = [[1, 1, 1, 'p'], [-1, -1, 1, 'n'], [-1, 1, -1, 'n'], [1, -1, -1, 'p']];
export function addParticle(pool, k, x, y, z, r, bright = 1) {
  if (k === 'n') pool.add(x, y, z, C.neutron, r, bright);
  else if (k === 'p') pool.add(x, y, z, C.proton, r, bright);
  else if (k === 'a') { const q = r * 0.42; TET.forEach(([a, b, c, t]) => pool.add(x + a * q, y + b * q, z + c * q, t === 'p' ? C.proton : C.neutron, r * 0.66, bright)); }
  else if (k === 'd') { pool.add(x - r * 0.5, y, z, C.proton, r * 0.75, bright); pool.add(x + r * 0.5, y, z, C.neutron, r * 0.75, bright); }
}
/** many horizontal circles in one draw call, each with its own brightness: [[y, r, brightness], ...] */
export function ringStack(list, color, seg = 64) {
  const pos = [], col = [], c0 = new THREE.Color(color);
  list.forEach(([y, r, b]) => { for (let i = 0; i < seg; i++) { const a0 = (i / seg) * TAU, a1 = ((i + 1) / seg) * TAU; pos.push(r * Math.cos(a0), y, r * Math.sin(a0), r * Math.cos(a1), y, r * Math.sin(a1)); col.push(c0.r * b, c0.g * b, c0.b * b, c0.r * b, c0.g * b, c0.b * b); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
}
/** a few line segments that move: set(i, a, b) then end(); one draw call */
export class Segs {
  constructor(group, n, color, opacity = 0.7) {
    this.n = n; this.k = 0; this.geo = new THREE.BufferGeometry(); this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage));
    this.l = new THREE.LineSegments(this.geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false })); this.l.frustumCulled = false; group.add(this.l);
  }
  begin() { this.k = 0; }
  add(x0, y0, z0, x1, y1, z1) { if (this.k >= this.n) return; this.geo.attributes.position.array.set([x0, y0, z0, x1, y1, z1], this.k * 6); this.k++; }
  end() { this.geo.setDrawRange(0, this.k * 2); this.geo.attributes.position.needsUpdate = true; }
}

// ---------------------------------------------------------------- the board: a corner of the chart of nuclides
export const CELL = 4.2, TW = CELL - 0.32, TOP = 0.3;
export const XN = (dn) => (dn + 1.5) * CELL;           // dn = -3..0, left to right
export const ZZ = (dz) => -(dz + 1) * CELL;            // dz = 0 at the back, -2 at the front
export const KIDX = Object.fromEntries(KEYS.map((k, i) => [k, i]));
export const dzdn = (key) => key.split(',').map(Number);
/** point u along the hop from square a to square b ([dz, dn]), as an arc over the board; alpha hops (two squares
 *  diagonally) arc higher and bow a little sideways, as in 2D, so they do not run through the square between */
export function hopPt(a, b, u, out, hA = TOP, hB = TOP, lift = 1.3, off = 0) {
  // off: step 2 runs neutron streams along the front of the squares and proton streams along their right side
  const ox = off && a[1] === b[1] ? off * 1.25 : 0, oz = off && a[0] === b[0] ? off : 0;
  const x1 = XN(a[1]) + ox, z1 = ZZ(a[0]) + oz, x2 = XN(b[1]) + ox, z2 = ZZ(b[0]) + oz, diag = a[0] - b[0] === 2;
  const L = Math.hypot(x2 - x1, z2 - z1) || 1, bow = diag ? CELL * 0.22 : 0, top = Math.max(hA, hB) + lift * (diag ? 1.7 : 1);
  const qx = (x1 + x2) / 2 + (-(z2 - z1) / L) * bow, qz = (z1 + z2) / 2 + ((x2 - x1) / L) * bow, qy = 2 * top - (hA + hB) / 2;
  const v = 1 - u; return out.set(v * v * x1 + 2 * v * u * qx + u * u * x2, v * v * hA + 2 * v * u * qy + u * u * hB, v * v * z1 + 2 * v * u * qz + u * u * z2);
}
/** a tube along the hop between u0 and u1 */
export function hopTube(a, b, r, u0 = 0.12, u1 = 0.88, hA = TOP, hB = TOP, lift = 1.3, off = 0) {
  const pts = []; for (let i = 0; i <= 16; i++) pts.push(hopPt(a, b, u0 + (u1 - u0) * (i / 16), new THREE.Vector3(), hA, hB, lift, off));
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 28, r, 8);
}
/** the board: ghost squares fading out around the window, the twelve squares (instanced, height and colour per square),
 *  their reaction names, the compound square outlined, and the N / Z axis labels */
export function buildBoard(g, { sub = true, front = true } = {}) {
  const B = { h: new Float32Array(KEYS.length).fill(TOP) };
  // ghost neighbours
  { const pos = [], col = [], c = new THREE.Color();
    for (let dz = 2; dz >= -4; dz--) for (let dn = -6; dn <= 2; dn++) {
      if (NUC[`${dz},${dn}`] || (!front && dz < -2)) continue;
      const ddz = dz > 0 ? dz : dz < -2 ? -2 - dz : 0, ddn = dn > 0 ? dn : dn < -3 ? -3 - dn : 0, d = Math.hypot(ddz, ddn);
      const a = 0.75 * Math.max(0, 1 - d / 2.2); if (a < 0.03) continue;
      const x = XN(dn), z = ZZ(dz), h = TW / 2, P = [[x - h, z - h], [x + h, z - h], [x + h, z + h], [x - h, z + h]];
      for (let i = 0; i < 4; i++) { const p = P[i], q = P[(i + 1) % 4]; pos.push(p[0], 0.02, p[1], q[0], 0.02, q[1]); c.set(0x3a4766).multiplyScalar(a); col.push(c.r, c.g, c.b, c.r, c.g, c.b); }
    }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); lg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true }))); }
  // the squares: unit-height boxes scaled per instance
  const bg = new THREE.BoxGeometry(TW, 1, TW); bg.translate(0, 0.5, 0);
  B.tiles = new THREE.InstancedMesh(bg, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.0, envMapIntensity: 0.3 }), KEYS.length);
  B.tiles.setColorAt(0, new THREE.Color()); g.add(B.tiles);
  // the compound square's outline
  { const h = TW / 2 + 0.06, p = [[-h, -h], [h, -h], [h, h], [-h, h], [-h, -h]].map(([x, z]) => new THREE.Vector3(x, 0, z));
    B.outline = new THREE.Line(new THREE.BufferGeometry().setFromPoints(p), new THREE.LineBasicMaterial({ color: C.ink })); B.outline.position.set(XN(0), TOP + 0.02, ZZ(0)); g.add(B.outline); }
  // names: top-left corner of each square, as on the 2D chart
  B.names = KEYS.map((key) => { const [dz, dn] = dzdn(key), l = pill({ size: 0.86, color: INK, weight: 600, anchor: 'left' }).set(NUC[key].ch);
    l.material.depthTest = false; l.renderOrder = 6; l.position.set(XN(dn) - TW / 2 + 0.15, TOP + 0.35, ZZ(dz) - TW / 2 + 0.45); g.add(l); return l; });
  B.subs = {};
  if (sub) for (const key of ['0,0', '0,-1']) { const [dz, dn] = dzdn(key), l = pill({ size: 0.8, color: key === '0,0' ? INK : SOFT, anchor: 'center', weight: key === '0,0' ? 600 : 500 }).set(NUC[key].name);
    l.position.set(XN(dn), TOP + 0.35, ZZ(dz) - TW / 2 - 1.25); g.add(l); B.subs[key] = l; }
  // axes
  const fz = ZZ(-2) + CELL / 2 + 0.95, lx = XN(-3) - CELL / 2 - 0.45;
  ['N−2', 'N−1', 'N', 'N+1'].forEach((s, i) => g.add(put(label(s, { size: 0.8, color: FAINT, anchor: 'center' }), XN(i - 3), 0, fz)));
  g.add(put(label('neutron number →', { size: 0.8, color: FAINT, anchor: 'center' }), XN(-1.5), 0, fz + 1.15));
  ['Z', 'Z−1', 'Z−2'].forEach((s, i) => g.add(put(label(s, { size: 0.8, color: FAINT, anchor: 'right' }), lx, 0, ZZ(-i))));
  { const l = put(label('proton number ↑', { size: 0.8, color: FAINT, anchor: 'right' }), lx - 0.3, 0, ZZ(0) - CELL / 2 - 0.7);
    l.material.depthTest = false; l.renderOrder = 5; g.add(l); }   // never hidden behind a tall block
  /** set square i's height (top of the box) and colour */
  B.set = (i, h, color) => { B.h[i] = h; const [dz, dn] = dzdn(KEYS[i]); B.tiles.setMatrixAt(i, _m.compose(_v.set(XN(dn), 0, ZZ(dz)), _q.identity(), _s.set(1, h, 1))); B.tiles.setColorAt(i, _c.set(color).multiplyScalar(0.7)); };
  B.end = () => {
    B.tiles.instanceMatrix.needsUpdate = true; B.tiles.instanceColor.needsUpdate = true; B.tiles.computeBoundingSphere();
    KEYS.forEach((key, i) => { B.names[i].position.y = B.h[i] + 0.35; if (B.subs[key]) B.subs[key].position.y = B.h[i] + 0.35; });
    B.outline.position.y = B.h[KIDX['0,0']] + 0.02;
  };
  KEYS.forEach((k, i) => B.set(i, TOP, CARD)); B.end();
  return B;
}
export const CARD = 0x121a2c;
/** a caption: centred text that changes */
export const caption = (size, color = INK, serif = false) => { const l = dynLabel({ size, anchor: 'center', weight: 600, color, serif }); l.material.depthTest = false; l.renderOrder = 9; return l; };

/** text on a dark rounded backing (readable over streams and glows); set(text[, colour]) redraws only on change */
export function pill({ size = 0.8, color = INK, weight = 600, anchor = 'center', serif = false, bg = 'rgba(7,11,23,0.78)' } = {}) {
  if (SMALL) size *= 1.35;
  const cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = 256; cv.height = 128;
  let tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, fog: false })); s.renderOrder = 8;
  s.center.set(anchor === 'left' ? 0 : anchor === 'right' ? 1 : 0.5, 0.5); let last = null;
  const font = `${weight} 80px ${serif ? '"Source Serif 4", Georgia, serif' : '"IBM Plex Sans", "Segoe UI", system-ui, sans-serif'}`;
  s.set = (text, col = color) => {
    text = tr(text); const key = text + '|' + col; if (key === last) return s; last = key;
    g.font = font; const w = Math.ceil(g.measureText(text).width) + 44;
    if (w !== cv.width) { cv.width = w; tex.dispose(); tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; s.material.map = tex; s.material.needsUpdate = true; }
    g.clearRect(0, 0, cv.width, cv.height); g.fillStyle = bg; const r = 30; g.beginPath();
    if (g.roundRect) g.roundRect(4, 16, cv.width - 8, 96, r); else g.rect(4, 16, cv.width - 8, 96); g.fill();
    g.font = font; g.fillStyle = col; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(text, cv.width / 2, 68);
    tex.needsUpdate = true; s.scale.set((size * cv.width) / 128, size, 1); return s;
  };
  return s;
}
