/* Chapter 7 (pre-equilibrium) in 3D: shared pieces. The physics and numbers are those of the 2D chapter js/ch/preeq.js
 * (separation energy drawn at 8 MeV, the exciton-chain spectrum sampler, the arrangement counter on a 1 MeV ladder),
 * ported unchanged so the 3D pictures and the 2D page agree. */
import { THREE, C, HEX, clamp, rng, SMALL, label, glowSprite, tr } from '../engine.js?v=25825f42';

export const INK = HEX(C.ink), SOFT = HEX(C.soft), FAINT = HEX(C.faint), WARM = HEX(C.warm), PRO = HEX(C.proton), NEU = HEX(C.neutron), ALPHA = HEX(C.alpha);
export const SEP = 8;   // MeV: separation energy, drawn as the "free" line above the Fermi surface
export const put = (o, x, y, z = 0) => { o.position.set(x, y, z); return o; };
export const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Color();
export const kindCol = (k) => (k === 'p' ? C.proton : C.neutron);
export const kindName = (k) => (k === 'p' ? 'proton' : 'neutron');
export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// ---------------------------------------------------------------- a label with a dark backing, drawn over everything
const FAM = '"IBM Plex Sans", "Segoe UI", system-ui, sans-serif';
export function tag({ color = SOFT, size = 0.8, weight = 600, anchor = 'left', serif = false, italic = false, bg = true, top = true } = {}) {
  if (SMALL) size *= 1.35;
  const cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = 512; cv.height = 128;
  let tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: !top, fog: false })); s.renderOrder = top ? 9 : 5;
  s.center.set(anchor === 'left' ? 0 : anchor === 'right' ? 1 : 0.5, 0.5);
  const font = `${italic ? 'italic ' : ''}${weight} 80px ${serif ? '"Source Serif 4", Georgia, serif' : FAM}`;
  let last = null;
  s.set = (text, col = color) => {
    text = tr(text); const key = text + '|' + col; if (key === last) return s; last = key;
    g.font = font; const tw = Math.ceil(g.measureText(text).width), bw = tw + (bg ? 48 : 16), w = bw + 8;
    if (w > cv.width || w < cv.width / 3) { cv.width = Math.max(256, Math.ceil(w / 256) * 256); tex.dispose(); tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; s.material.map = tex; s.material.needsUpdate = true; }
    g.clearRect(0, 0, cv.width, cv.height);
    const x0 = anchor === 'left' ? 4 : anchor === 'right' ? cv.width - 4 - bw : (cv.width - bw) / 2;
    if (bg) { g.fillStyle = 'rgba(7,11,23,0.82)'; g.beginPath(); if (g.roundRect) g.roundRect(x0, 14, bw, 100, 30); else g.rect(x0, 14, bw, 100); g.fill(); }
    g.font = font; g.fillStyle = col; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(text, x0 + (bg ? 24 : 8), 66);
    tex.needsUpdate = true; s.scale.set((size * cv.width) / 128, size, 1); return s;
  };
  return s;
}

// ---------------------------------------------------------------- balls placed fresh every frame, without allocating
export class Balls {
  constructor(group, n, r = 0.5, { lit = true, transparent = false, seg = 20 } = {}) {
    const mat = lit ? new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.05, transparent }) : new THREE.MeshBasicMaterial({ color: 0xffffff, transparent, depthWrite: !transparent });
    this.m = new THREE.InstancedMesh(new THREE.SphereGeometry(r, SMALL ? 14 : seg, SMALL ? 10 : Math.round(seg * 0.7)), mat, n);
    this.m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.m.setColorAt(0, _c.set(0)); this.m.count = 0; this.m.frustumCulled = false; group.add(this.m);
    this.n = n; this.k = 0; this.mat = mat;
  }
  begin() { this.k = 0; }
  add(x, y, z, color, size = 1, bright = 1) {
    if (this.k >= this.n || size <= 0.001) return -1;
    _v.set(x, y, z); _s.setScalar(size); _q.identity(); this.m.setMatrixAt(this.k, _m.compose(_v, _q, _s)); this.m.setColorAt(this.k, _c.set(color).multiplyScalar(bright)); return this.k++;
  }
  end() { this.m.count = this.k; this.m.instanceMatrix.needsUpdate = true; this.m.instanceColor.needsUpdate = true; }
}

/** open rings (holes), facing the viewer, placed fresh every frame */
export class Rings {
  constructor(group, n, r = 0.44, tube = 0.075) {
    this.m = new THREE.InstancedMesh(new THREE.TorusGeometry(r, tube, 10, 40), new THREE.MeshBasicMaterial({ color: 0xffffff }), n);
    this.m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.m.setColorAt(0, _c.set(0)); this.m.count = 0; this.m.frustumCulled = false; this.m.renderOrder = 2; group.add(this.m); this.n = n; this.k = 0;
  }
  begin() { this.k = 0; }
  add(x, y, z, color, size = 1, bright = 1.15) { if (this.k >= this.n || size <= 0.001) return; _v.set(x, y, z); _s.setScalar(size); _q.identity(); this.m.setMatrixAt(this.k, _m.compose(_v, _q, _s)); this.m.setColorAt(this.k, _c.set(color).multiplyScalar(bright)); this.k++; }
  end() { this.m.count = this.k; this.m.instanceMatrix.needsUpdate = true; this.m.instanceColor.needsUpdate = true; }
}

/** a curved arrow (tube + cone) along a quadratic curve; rebuilt only when asked */
export function curveArrow(color, opacity = 0.9) {
  const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.55, roughness: 0.5, transparent: true, opacity, depthWrite: false });
  const head = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 20), mat); g.add(head); let tube = null; const up = new THREE.Vector3(0, 1, 0);
  g.mat = mat;
  g.set = (curve, r) => {
    if (tube) { g.remove(tube); tube.geometry.dispose(); }
    const L = curve.getLength(), hl = Math.min(L * 0.35, r * 3.2 + 0.4), u1 = 1 - hl / L, pts = [];
    for (let i = 0; i <= 24; i++) pts.push(curve.getPointAt((u1 * i) / 24));
    tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, r, 12), mat); g.add(tube);
    const a = curve.getPointAt(u1), b = curve.getPointAt(1), d = new THREE.Vector3().subVectors(b, a);
    head.position.copy(a).addScaledVector(d, 0.5); head.quaternion.setFromUnitVectors(up, d.clone().normalize()); head.scale.set(r * 2.6 + 0.12, d.length(), r * 2.6 + 0.12);
  };
  return g;
}

// ---------------------------------------------------------------- the two wells (protons left, neutrons right)
// Energy is height. Each well is a glass tank; its sea of nucleons fills rungs (trays) from the floor up to the Fermi
// surface, three across and three deep. Above the surface are empty rungs (dashed) and the dashed "free" line at SEP MeV.
// A hole empties a whole column of its cell (front to back), so the gap reads from any angle, and gets an open ring.
export function makeWells(g, o = {}) {
  const W = Object.assign({ WW: 6.6, GAP: 2.4, WD: 2.8, yFl: 0, yF: 8, yFree: 10.8, yTop: 19, NR: 6, R: 0.46, ls: 1, side: 'right', names: true, sideLabels: true }, o);
  const { WW, GAP, WD, yFl, yF, yTop, NR, R, ls } = W;
  W.px = -(WW + GAP) / 2; W.nx = (WW + GAP) / 2;
  W.cx = (k) => (k === 'p' ? W.px : W.nx);
  W.x0 = (k) => W.cx(k) - WW / 2;
  W.at = (k, f) => W.x0(k) + WW * f;
  W.rung = (i) => yFl + 0.3 + (i * (yF - 1.25 - 0.3)) / (NR - 1);
  W.ZS = [0.85, 0, -0.85];
  W.sx = (k, j) => W.at(k, 0.3 + 0.2 * j);
  W.sy = (i) => W.rung(i) + R;
  W.Y = (E) => yF + ((W.yFree - yF) * E) / SEP;
  W.key = (k, i, j) => (k === 'p' ? 0 : 100) + i * 10 + j;
  const root = (W.root = new THREE.Group()); g.add(root);
  const H = yTop - yFl, xl = W.x0('p'), xr = W.x0('n') + WW;
  // glass tanks: back and side panes, a floor, and their edges
  const pane = new THREE.MeshStandardMaterial({ color: 0x1d2944, emissive: C.cool, emissiveIntensity: 0.05, roughness: 0.3, metalness: 0.1, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false });
  const edges = [];
  for (const k of ['p', 'n']) {
    const x0 = W.x0(k), cx = W.cx(k);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(WW, H), pane); back.position.set(cx, yFl + H / 2, -WD / 2); root.add(back);
    for (const x of [x0, x0 + WW]) { const sd = new THREE.Mesh(new THREE.PlaneGeometry(WD, H), pane); sd.rotation.y = Math.PI / 2; sd.position.set(x, yFl + H / 2, 0); root.add(sd); }
    const fl = new THREE.Mesh(new THREE.BoxGeometry(WW, 0.16, WD), new THREE.MeshStandardMaterial({ color: 0x1a2236, roughness: 0.5, metalness: 0.2 })); fl.position.set(cx, yFl - 0.08, 0); root.add(fl);
    for (const x of [x0, x0 + WW]) for (const z of [-WD / 2, WD / 2]) edges.push(x, yFl, z, x, yTop, z);
    edges.push(x0, yFl, WD / 2, x0 + WW, yFl, WD / 2, x0, yFl, -WD / 2, x0 + WW, yFl, -WD / 2);
    // the sea: a faint tint up to the surface, and the surface itself
    const sea = new THREE.Mesh(new THREE.BoxGeometry(WW - 0.08, yF - yFl, WD - 0.08), new THREE.MeshBasicMaterial({ color: kindCol(k), transparent: true, opacity: 0.07, depthWrite: false }));
    sea.position.set(cx, (yF + yFl) / 2, 0); root.add(sea);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(WW - 0.08, WD - 0.08), new THREE.MeshBasicMaterial({ color: kindCol(k), transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }));
    top.rotation.x = -Math.PI / 2; top.position.set(cx, yF, 0); root.add(top); (W.tops = W.tops || []).push(top);
  }
  const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(edges, 3));
  root.add(new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: 0x405074, transparent: true, opacity: 0.85 })));
  // rungs: filled ones solid, empty ones dashed (each a tray outline)
  const tray = (arr, x0, y) => { const a = x0 + WW * 0.1, b = x0 + WW * 0.9, z = WD / 2 - 0.2; arr.push(a, y, z, b, y, z, b, y, z, b, y, -z, b, y, -z, a, y, -z, a, y, -z, a, y, z); };
  const full = [], empty = [];
  for (const k of ['p', 'n']) {
    for (let i = 0; i < NR; i++) tray(full, W.x0(k), W.rung(i));
    for (let i = 1; i <= 5; i++) tray(empty, W.x0(k), yF + (i * (yTop - yF)) / 5.5);
  }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(full, 3));
  root.add(new THREE.LineSegments(fg, new THREE.LineBasicMaterial({ color: 0x4a5878, transparent: true, opacity: 0.8 })));
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute(empty, 3));
  const ml = new THREE.LineSegments(mg, new THREE.LineDashedMaterial({ color: 0x55648a, dashSize: 0.35, gapSize: 0.3, transparent: true, opacity: 0.75 })); ml.computeLineDistances(); root.add(ml);
  // the Fermi surface across both wells (front and back edges, bright), and the "free" line (dashed, faint, with a faint pane)
  const fr = [xl - 0.5, yF, WD / 2, xr + 0.5, yF, WD / 2, xl - 0.5, yF, -WD / 2, xr + 0.5, yF, -WD / 2];
  const frg = new THREE.BufferGeometry(); frg.setAttribute('position', new THREE.Float32BufferAttribute(fr, 3));
  root.add(new THREE.LineSegments(frg, new THREE.LineBasicMaterial({ color: C.ink, transparent: true, opacity: 0.85 })));
  W.free = new THREE.Group(); W.free.position.y = W.yFree; root.add(W.free);
  const fz = WD / 2 + 0.02, frl = [xl - 0.5, 0, fz, xr + 0.5, 0, fz, xl - 0.5, 0, -fz, xr + 0.5, 0, -fz, xl - 0.5, 0, fz, xl - 0.5, 0, -fz, xr + 0.5, 0, fz, xr + 0.5, 0, -fz];
  const flg = new THREE.BufferGeometry(); flg.setAttribute('position', new THREE.Float32BufferAttribute(frl, 3));
  const fdl = new THREE.LineSegments(flg, new THREE.LineDashedMaterial({ color: 0xaab4c8, dashSize: 0.45, gapSize: 0.35, transparent: true, opacity: 0.85 })); fdl.computeLineDistances(); W.free.add(fdl);
  const fp = new THREE.Mesh(new THREE.PlaneGeometry(xr - xl + 1, WD), new THREE.MeshBasicMaterial({ color: 0xaab4c8, transparent: true, opacity: 0.035, depthWrite: false, side: THREE.DoubleSide }));
  fp.rotation.x = -Math.PI / 2; fp.position.x = (xl + xr) / 2; W.free.add(fp);
  if (W.sideLabels && SMALL) {
    // phones: no room beside the tanks, so the two lines are named inside the proton tank, on dark backings
    W.lFermi = put(tag({ size: 0.78 * ls, anchor: 'left', color: INK }), xl + 0.15, yF - 0.6, WD / 2).set('Fermi surface'); root.add(W.lFermi);
    W.lFree = put(tag({ size: 0.78 * ls, anchor: 'left', color: SOFT, weight: 500 }), xl + 0.15, 0.6, WD / 2).set(W.freeText || 'free: can escape'); W.free.add(W.lFree);
  } else if (W.sideLabels) {
    const right = W.side === 'right', lx = right ? xr + 0.8 : xl - 0.8, an = right ? 'left' : 'right';
    W.lFermi = put(label('Fermi surface', { size: 0.85 * ls, anchor: an, color: INK, weight: 600 }), lx, yF, WD / 2); root.add(W.lFermi);
    W.lFree = put(label(W.freeText || 'free: can escape', { size: 0.8 * ls, anchor: an, color: SOFT }), lx, 0, WD / 2); W.free.add(W.lFree);
  }
  if (W.names) {
    root.add(put(label('protons', { size: 0.95 * ls, anchor: 'center', color: PRO, weight: 600 }), W.px, yFl - 0.9, WD / 2));
    root.add(put(label('neutrons', { size: 0.95 * ls, anchor: 'center', color: NEU, weight: 600 }), W.nx, yFl - 0.9, WD / 2));
  }
  // the sea of nucleons: one instanced mesh, NR rows x 3 across x 3 deep in each well
  const NS = 2 * NR * 9;
  W.sea = new THREE.InstancedMesh(new THREE.SphereGeometry(R, SMALL ? 14 : 20, SMALL ? 10 : 14), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.32, metalness: 0.05 }), NS);
  W.sea.instanceMatrix.setUsage(THREE.DynamicDrawUsage); W.sea.setColorAt(0, _c.set(0)); W.sea.frustumCulled = false; root.add(W.sea);
  W.seaInfo = [];
  for (const k of ['p', 'n']) for (let i = 0; i < NR; i++) for (let z = 0; z < 3; z++) for (let j = 0; j < 3; j++) W.seaInfo.push({ k, i, j, z, key: W.key(k, i, j), ph: i * 1.7 + j * 2.3 + z * 1.1 + (k === 'p' ? 0.9 : 0), amp: 0.025 + 0.15 * Math.pow(i / (NR - 1), 3) });
  W.glint = ['p', 'n'].map((k) => { const s = glowSprite(kindCol(k), WW * 0.5, 0.18); root.add(s); return s; });
  W.holes = new Set();
  /** move the sea (it shimmers most at the surface) and leave out the cells in W.holes */
  W.tick = (t) => {
    let n = 0;
    for (const q of W.seaInfo) {
      const hid = W.holes.has(q.key), x = W.sx(q.k, q.j) + Math.sin(t * 1.3 + q.ph) * q.amp * 0.6, y = W.sy(q.i) + Math.sin(t * 2.1 + q.ph * 1.4) * q.amp, z = W.ZS[q.z] + Math.sin(t * 1.7 + q.ph * 0.7) * q.amp * 0.4;
      _v.set(x, y, z); _s.setScalar(hid ? 1e-4 : 1); _q.identity(); W.sea.setMatrixAt(n, _m.compose(_v, _q, _s));
      W.sea.setColorAt(n, _c.setHex(kindCol(q.k)).multiplyScalar(q.z === 0 ? 1.05 : q.z === 1 ? 0.82 : 0.62)); n++;
    }
    W.sea.instanceMatrix.needsUpdate = true; W.sea.instanceColor.needsUpdate = true;
    W.glint.forEach((s, i) => { const k = i ? 'n' : 'p'; s.position.set(W.cx(k) + WW * 0.36 * Math.sin(t * 0.45 + i * 2), yF + 0.05, 0.4); });
  };
  W.setFree = (y) => { W.yFree = y; W.free.position.y = y; };
  W.pickables = [W.sea];
  return W;
}
/** the nearest free sea cell to height y (MeV-free coordinates: world y), avoiding cells in `taken` */
export function nearestCell(W, k, y, j0, taken) {
  const rows = [...Array(W.NR).keys()].sort((a, b) => Math.abs(W.sy(a) - y) - Math.abs(W.sy(b) - y));
  for (const i of rows) for (let d = 0; d < 3; d++) { const j = (j0 + d) % 3; if (!taken || !taken.has(W.key(k, i, j))) return { i, j }; }
  return { i: rows[0], j: j0 % 3 };
}
export const seaTip = (W, hit) => {
  if (!hit || hit.object !== W.sea) return '';
  const q = W.seaInfo[hit.instanceId]; if (!q) return '';
  return `<b>A ${kindName(q.k)} in the sea</b><br>Every rung up to the Fermi surface is full, so it can only move up to an empty rung.`;
};

// ---------------------------------------------------------------- step 4: the spectrum built from events (2D sampler)
// Each reaction: the chain picks the stage at which the top neutron escapes (or none: evaporation later), then an energy
// from that stage's shape, e (Emax - e)^(n-2), or e exp(-e/T) for evaporation. Stage shares fall with n.
export const STAGES = [3, 5, 7, 9], STAGE_W = [0.55, 0.27, 0.12, 0.06], TEVAP = 1.2, ESPAN = 62, NCOL = 41;
export function sampleEmission(E, r) {
  const F = 0.6 * clamp((E - 1) / 18, 0, 1);
  let u = r(), stage = 0;
  for (let i = 0; i < 4; i++) { if (u < F * STAGE_W[i]) { stage = STAGES[i]; break; } u -= F * STAGE_W[i]; }
  let e;
  if (stage) { const m = stage - 2, emode = E / (m + 1), fmax = emode * Math.pow(E - emode, m); for (let k = 0; k < 200; k++) { e = r() * E; if (r() * fmax <= e * Math.pow(E - e, m)) break; } }
  else { do { e = -TEVAP * Math.log(Math.max(1e-9, r() * r())); } while (e > E); }
  return { stage, e };
}
export const colOf = (e) => clamp(Math.floor((e / ESPAN) * NCOL), 0, NCOL - 1);
export function land(R, ev) { const k = colOf(ev.e); R.counts[k]++; R.cols[k].push(ev.stage); }
export function startRun(S, E, prefill) {
  const old = S.run;
  const r = rng(Math.round(E * 31) + (S.runN = (S.runN || 0) + 1) * 977);
  const evs = []; for (let i = 0; i < 300; i++) evs.push(sampleEmission(E, r));
  S.run = { E, evs, next: 0, t0: S.time, fly: [], counts: new Array(NCOL).fill(0), cols: [], fadeFrom: old ? { cols: old.cols, counts: old.counts, t: S.time } : null };
  for (let k = 0; k < NCOL; k++) S.run.cols.push([]);
  for (let i = 0; i < prefill; i++) land(S.run, evs[i]); S.run.next = prefill; S.run.tNext = S.time + 0.3;
}

// ---------------------------------------------------------------- step 5: counting arrangements on a 1 MeV ladder (2D)
export const DEPTH = 8, UP = 17;
const cfgCache = {};
function distinctSets(n, sum, lo, hi) {
  const out = [], cur = [];
  (function rec(start, left, need) {
    if (need === 0) { if (left === 0) out.push(cur.slice()); return; }
    for (let v = start; v <= hi; v++) { if (v * need > left + 1e-9 && v > 0) break; cur.push(v); rec(v + 1, left - v, need - 1); cur.pop(); }
  })(lo, sum, n);
  return out;
}
export function configs(p, h, U) {
  const key = p + ',' + h + ',' + U; if (cfgCache[key]) return cfgCache[key];
  const segs = []; let total = 0;
  for (let a = 0; a <= U; a++) {
    const P = distinctSets(p, a, 1, UP), Hs = distinctSets(h, U - a, 0, DEPTH - 1);
    if (P.length && Hs.length) { segs.push({ P, Hs, start: total }); total += P.length * Hs.length; }
  }
  return (cfgCache[key] = { segs, total });
}
export function configAt(Cf, i) { let s = Cf.segs[0]; for (const q of Cf.segs) { if (q.start <= i) s = q; else break; } const j = i - s.start; return [s.P[Math.floor(j / s.Hs.length)], s.Hs[j % s.Hs.length]]; }
export const fmtN = (n) => n.toLocaleString(window.WT && WT.loc ? WT.loc() : 'en-US');
