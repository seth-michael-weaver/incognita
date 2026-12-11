/* Chapter "landscape" in 3D: shared pieces. The chart of nuclides lies on the floor (neutrons N to the right, protons Z
 * away from you, so it reads like the 2D map from the usual camera), one little block per nucleus in a single instanced
 * mesh. Data and wording are the 2D chapter's (js/ch/landscape.js, data js/data/chart3d.js: AME2020 B/A, NUBASE2020
 * half-lives, INCOGNITA tier). Row: [Z, N, B/A (MeV), estimated mass (1), log10 half-life in s (99 = stable, null = unknown), tier]. */
import { THREE, C, HEX, clamp, SMALL, label, dynLabel, line } from '../engine.js?v=25825f42';

export const INK = HEX(C.ink), SOFT = HEX(C.soft), FAINT = HEX(C.faint);
export const D = () => (window.WT && WT.CHART3D) || [];
export const MAGIC = [8, 20, 28, 50, 82, 126];
export const EL = ['n', 'H', 'He', 'Li', 'Be', 'B', 'C', 'N', 'O', 'F', 'Ne', 'Na', 'Mg', 'Al', 'Si', 'P', 'S', 'Cl', 'Ar', 'K', 'Ca', 'Sc', 'Ti', 'V', 'Cr', 'Mn', 'Fe', 'Co', 'Ni', 'Cu', 'Zn', 'Ga', 'Ge', 'As', 'Se', 'Br', 'Kr', 'Rb', 'Sr', 'Y', 'Zr', 'Nb', 'Mo', 'Tc', 'Ru', 'Rh', 'Pd', 'Ag', 'Cd', 'In', 'Sn', 'Sb', 'Te', 'I', 'Xe', 'Cs', 'Ba', 'La', 'Ce', 'Pr', 'Nd', 'Pm', 'Sm', 'Eu', 'Gd', 'Tb', 'Dy', 'Ho', 'Er', 'Tm', 'Yb', 'Lu', 'Hf', 'Ta', 'W', 'Re', 'Os', 'Ir', 'Pt', 'Au', 'Hg', 'Tl', 'Pb', 'Bi', 'Po', 'At', 'Rn', 'Fr', 'Ra', 'Ac', 'Th', 'Pa', 'U', 'Np', 'Pu', 'Am', 'Cm', 'Bk', 'Cf', 'Es', 'Fm', 'Md', 'No', 'Lr', 'Rf', 'Db', 'Sg', 'Bh', 'Hs', 'Mt', 'Ds', 'Rg', 'Cn', 'Nh', 'Fl', 'Mc', 'Lv', 'Ts', 'Og'];
export const sym = (z) => EL[z] || 'Z ' + z;
export const name = (z, a) => `${EL[z] || 'Z' + z}-${a}`;
export const fmtT = (lt) => lt == null ? 'half-life unknown' : lt >= 99 ? 'stable' : lt > 7.5 ? `half-life ${(Math.pow(10, lt) / 3.156e7).toPrecision(2)} years`
  : lt > 4.94 ? `half-life ${(Math.pow(10, lt) / 86400).toPrecision(2)} days` : lt > 1.78 ? `half-life ${(Math.pow(10, lt) / 60).toPrecision(2)} minutes`
  : lt > -0.5 ? `half-life ${Math.pow(10, lt).toPrecision(2)} s` : `half-life ${(Math.pow(10, lt) * 1000).toPrecision(2)} ms`;
export function chainOf(A) { return D().filter((d) => d[0] + d[1] === A).sort((a, b) => a[0] - b[0]); }
/** the 2D chapter's roll: the most tightly bound member, where the ball starts, which way it goes, how many hops */
export function rollOf(ch) {
  let top = 0; ch.forEach((d, i) => { if (d[2] > ch[top][2]) top = i; });
  const start = top > 0 ? 0 : ch.length - 1, dir = start < top ? 1 : -1; return { top, start, dir, hops: Math.abs(top - start) };
}

// ---------------------------------------------------------------- where things are: N to the right, Z away from you
export const U = 0.22;                                   // one cell (one nucleon number) in world units
export const wx = (N) => (N - 90) * U, wz = (Z) => -(Z - 60) * U;
export const CELLS = (k) => k * U;                       // heights are given in cells

// ---------------------------------------------------------------- colours (sRGB mixing, as the 2D chapter does)
export function mixHex(a, b, t) {
  t = clamp(t, 0, 1); const r = Math.round(((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * t), g = Math.round(((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * t), bb = Math.round((a & 255) + ((b & 255) - (a & 255)) * t);
  return (r << 16) | (g << 8) | bb;
}
export const DARK = 0x252c3c;    // "dark": stable (step 1) and tier A (step 4)
export const GREY = 0x5d6576;    // "grey" / unknown: not in the library, half-life unknown
export const PALE = 0xc9d0dc;    // estimated masses are drawn paler
export const paled = (hex, d) => (d[3] ? mixHex(hex, PALE, 0.42) : hex);
/** the 2D chapter's binding colour: orange (held least) -> blue -> green (held most tightly), u = (B/A - 7) / 1.8 */
export const bindU = (ba) => clamp((ba - 7.0) / 1.8, 0, 1);
export const bindCol = (ba) => { const u = bindU(ba); return u > 0.5 ? mixHex(C.accent, C.fission, (u - 0.5) * 2) : mixHex(C.warm, C.accent, u * 2); };
/** the 2D chapter's half-life colour: orange (gone in a blink) -> blue (lives years); stable dark */
export const lifeU = (lt) => clamp((lt + 3) / 13, 0, 1);
export const lifeCol = (lt) => (lt === 99 ? DARK : lt == null ? GREY : mixHex(C.warm, C.accent, lifeU(lt)));

export const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Color();
export const put = (o, x, y, z = 0) => { o.position.set(x, y, z); return o; };

// the blocks glow a little in their own colour (instance colour as emissive), so they read on the dark page
function blockMat() {
  const m = new THREE.MeshStandardMaterial({ color: 0x8f8f8f, roughness: 0.75, metalness: 0 });
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef USE_COLOR\n\ttotalEmissiveRadiance += vColor * 0.2;\n#endif'); };
  return m;
}
/** n blocks (unit height, base on the floor) in one draw call */
export function blocks(n, w = 0.86 * U) {
  const geo = new THREE.BoxGeometry(w, 1, w); geo.translate(0, 0.5, 0);
  const m = new THREE.InstancedMesh(geo, blockMat(), Math.max(1, n)); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.setColorAt(0, _c.set(0)); m.count = n; m.frustumCulled = false; return m;
}

/** every nucleus of the chart as a block: x, z fixed; height and colour set per step */
export class Chart {
  constructor(g) {
    const data = D(); this.D = data; this.n = data.length;
    this.mesh = blocks(this.n); g.add(this.mesh);
    this.x = new Float32Array(this.n); this.z = new Float32Array(this.n); this.h = new Float32Array(this.n).fill(-1);
    data.forEach((d, i) => { this.x[i] = wx(d[1]); this.z[i] = wz(d[0]); });
    // a fixed bounding sphere for picking (the heights change; the chart never leaves this)
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2, 0), 40); this.mesh.boundingBox = new THREE.Box3(new THREE.Vector3(-25, -1, -18), new THREE.Vector3(25, 8, 18));
    this.dirty = true; this.cdirty = true;
  }
  /** set block i's height (world units) */
  setH(i, h) { h = Math.max(0.006, h); if (Math.abs(this.h[i] - h) > 1e-4) { this.h[i] = h; const a = this.mesh.instanceMatrix.array, k = i * 16;
    a[k] = 1; a[k + 1] = 0; a[k + 2] = 0; a[k + 3] = 0; a[k + 4] = 0; a[k + 5] = h; a[k + 6] = 0; a[k + 7] = 0; a[k + 8] = 0; a[k + 9] = 0; a[k + 10] = 1; a[k + 11] = 0; a[k + 12] = this.x[i]; a[k + 13] = 0; a[k + 14] = this.z[i]; a[k + 15] = 1; this.dirty = true; } }
  setC(i, hex, k = 1) { _c.setHex(hex); if (k !== 1) _c.multiplyScalar(k); this.mesh.setColorAt(i, _c); this.cdirty = true; }
  flush() { if (this.dirty) { this.mesh.instanceMatrix.needsUpdate = true; this.dirty = false; } if (this.cdirty && this.mesh.instanceColor) { this.mesh.instanceColor.needsUpdate = true; this.cdirty = false; } }
  /** the index of the nucleus (Z, N), or -1 */
  find(z, n) { if (!this.idx) { this.idx = new Map(); this.D.forEach((d, i) => this.idx.set(d[0] * 1000 + d[1], i)); } const i = this.idx.get(z * 1000 + n); return i == null ? -1 : i; }
}

/** the floor under the chart, its edges and grid, axis titles and (optionally) tick numbers every 20 */
export function floor(g, { ticks = true } = {}) {
  const n0 = -3, n1 = 184, z0 = -3, z1 = 122, K = SMALL ? 1.2 : 1;
  const f = new THREE.Mesh(new THREE.PlaneGeometry((n1 - n0) * U, (z1 - z0) * U), new THREE.MeshStandardMaterial({ color: 0x0d1527, roughness: 0.95, metalness: 0 }));
  f.rotation.x = -Math.PI / 2; f.position.set(wx((n0 + n1) / 2), -0.02, wz((z0 + z1) / 2)); g.add(f);
  const gp = [];
  for (let n = 20; n <= 180; n += 20) gp.push(new THREE.Vector3(wx(n - 0.5), 0.004, wz(z0)), new THREE.Vector3(wx(n - 0.5), 0.004, wz(z1)));
  for (let z = 20; z <= 120; z += 20) gp.push(new THREE.Vector3(wx(n0), 0.004, wz(z - 0.5)), new THREE.Vector3(wx(n1), 0.004, wz(z - 0.5)));
  g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(gp), new THREE.LineBasicMaterial({ color: 0x1a2640 })));
  g.add(line([[wx(n0), 0.01, wz(-0.5)], [wx(n1), 0.01, wz(-0.5)]], C.faint, 0.8), line([[wx(-0.5), 0.01, wz(z0)], [wx(-0.5), 0.01, wz(z1)]], C.faint, 0.8));
  if (ticks) {
    for (let n = 0; n <= 180; n += 20) if (!SMALL || n % 40 === 0) g.add(put(label(String(n), { size: 0.95 * K, anchor: 'center', color: FAINT }), wx(n), 0.5, wz(-4.2)));
    for (let z = 20; z <= 120; z += 20) if (!SMALL || z % 40 === 0) g.add(put(label(String(z), { size: 0.95 * K, anchor: 'right', color: FAINT }), wx(-2.5), 0.5, wz(z)));
  }
  g.add(put(label('neutrons N →', { size: 1.15, anchor: 'center', color: SOFT, weight: 600 }), wx(90), 0.6, wz(-10.5)));
  g.add(put(label('protons Z ↑', { size: 1.15, anchor: 'left', color: SOFT, weight: 600 }), wx(-2), 0.6, wz(127)));
}

/** a line of text above the far edge of the map (a step's running caption) */
export const topCaption = (g, size = 1.2) => put(dynLabel({ size, anchor: 'left', weight: 600, color: INK }), wx(30), 0.7, wz(128));
/** turn an object to face the step's camera (so a panel of text and swatches reads straight on) */
export function face(o, cam) {
  const [p, t] = cam, dx = p[0] - t[0], dy = p[1] - t[1], dz = p[2] - t[2];
  o.rotation.set(-Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(dx, dz), 0, 'YXZ');
}
/** a key facing the camera: rows of [colour, text]; returns the rows (swatch, label) so a step can restyle them */
export function legend(g, rows, at, cam, { size = 1.0, gap = 1.45, sw = 0.62, title = '' } = {}) {
  const grp = new THREE.Group(); grp.position.copy(at); face(grp, cam); g.add(grp); if (SMALL) { size *= 1.0; gap *= 1.35; }
  const geo = new THREE.PlaneGeometry(sw, sw), out = [];
  rows.forEach(([col, txt], i) => {
    const s = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, transparent: true })); s.position.set(0, -i * gap, 0); grp.add(s);
    const l = dynLabel({ size, anchor: 'left', color: SOFT }); l.set(txt); l.position.set(sw * 0.5 + 0.25, -i * gap, 0); grp.add(l);
    const hit = new THREE.Mesh(new THREE.PlaneGeometry(9, gap * 0.95), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(4.2, -i * gap, 0); grp.add(hit);
    out.push({ s, l, hit });
  });
  if (title) grp.add(put(label(title, { size: size * 1.05, anchor: 'left', color: INK, weight: 600 }), -sw * 0.5, gap * 1.1, 0));
  out.group = grp; return out;
}
/** the HTML line under a slider (the 2D chapter's own readouts) */
export function zReadout(z) {
  const row = D().filter((d) => d[0] === z), st = row.filter((d) => d[4] === 99).length;
  return row.length ? `${EL[z] || 'Z = ' + z}: ${row.length} isotopes seen, ${st ? st + ' stable' : 'none stable'} (from ${name(z, z + row[0][1])} to ${name(z, z + row[row.length - 1][1])})` : `Z = ${z}: none seen yet`;
}
export function aReadout(A) {
  const ch = chainOf(A); if (!ch.length) return `A = ${A}: none seen yet`;
  const { top, start, hops } = rollOf(ch), s0 = ch[start], t = ch[top];
  return hops ? `A = ${A}: from ${name(s0[0], A)} (${fmtT(s0[4])}), ${hops} beta decay${hops > 1 ? 's' : ''} to ${name(t[0], A)}, the most tightly bound of the chain`
    : `A = ${A}: only one nucleus seen in this chain`;
}
/** a nucleus as a short HTML tip */
export function tipOf(d, extra = '') {
  const A = d[0] + d[1];
  return `<b>${name(d[0], A)}</b> · ${d[0]} protons, ${d[1]} neutrons<br>${fmtT(d[4])}<br>binding ${d[2].toFixed(2)} MeV per nucleon${d[3] ? ' (mass estimated, not yet weighed)' : ''}${extra}`;
}
/** a small square outline that marks the block under the pointer */
export function hoverMark(g) {
  const s = 0.6 * U, m = line([[-s, 0, -s], [s, 0, -s], [s, 0, s], [-s, 0, s], [-s, 0, -s]], 0xffffff, 0.95); m.visible = false; m.renderOrder = 4; g.add(m); return m;
}
/** a label on a dark rounded backing (for a name that moves over the coloured blocks); .set(text, colour) */
export function tagLabel({ size = 1.2, color = '#ffffff', weight = 700 } = {}) {
  if (SMALL) size *= 1.35;
  const cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = 512; cv.height = 128;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, fog: false })); s.renderOrder = 9;
  const font = `${weight} 80px "IBM Plex Sans", "Segoe UI", system-ui, sans-serif`; let last = null;
  s.set = (text, col = color) => {
    const key = text + '|' + col; if (key === last) return s; last = key;
    g.font = font; const w = Math.min(cv.width - 8, Math.ceil(g.measureText(text).width) + 56), x0 = (cv.width - w) / 2, r = 40;
    g.clearRect(0, 0, cv.width, cv.height); g.fillStyle = 'rgba(8,12,24,0.82)'; g.beginPath(); g.moveTo(x0 + r, 14); g.lineTo(x0 + w - r, 14); g.arc(x0 + w - r, 64, 50 - 0, -Math.PI / 2, Math.PI / 2); g.lineTo(x0 + r, 114); g.arc(x0 + r, 64, 50, Math.PI / 2, -Math.PI / 2); g.fill();
    g.font = font; g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, cv.width / 2, 68); tex.needsUpdate = true; return s;
  };
  s.scale.set((size * cv.width) / 128, size, 1); return s;
}
