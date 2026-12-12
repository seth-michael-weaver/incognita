/* Chapter 21 in 3D (How the model is layered): the parts the five scenes share.
 * The picture is the 2D chapter's (js/ch/layers.js), with its very formulas: one reaction's cross section over neutron
 * energy, for one made-up nucleus (illustrative), and 26 fixed measurements. Here the engine's line is the glowing front
 * edge of a blue landscape that runs back into the depth; the measurements are hollow rings with error bars standing in
 * front of it; TERRA's line, the measured window and the orange band are drawn on the same plane, so everything that is
 * compared reads straight on. A stack of four glass slabs (layer 1 at the bottom) shows which layers are on. */
import { THREE, C, HEX, clamp, lerp, smooth, rng, SMALL, label, dynLabel, FRAG_END, panelEl } from '../engine.js?v=1c56e83d';

export const INK = HEX(C.ink), SOFT = HEX(C.soft), FAINT = HEX(C.faint);
export const put = (o, x, y, z = 0) => { o.position.set(x, y, z); return o; };

// ---------------------------------------------------------------- the 2D chapter's picture (verbatim)
export const truth = (x) => 0.78 - 0.46 * x + 0.05 * Math.sin(7 * x) + 0.09 * Math.exp(-Math.pow((x - 0.62) / 0.06, 2));
export const engine = (x) => truth(x) + 0.06 * Math.sin(3.1 * x + 0.6) - 0.045 * Math.exp(-Math.pow((x - 0.62) / 0.09, 2));
export const msDelta = (x) => 0.008 * Math.sin(9 * x + 1);
export const PTS = (() => { const r = rng(11), a = []; for (let i = 0; i < 26; i++) { const x = 0.04 + 0.92 * (i + r() * 0.8) / 26; a.push({ x, y: truth(x) + (r() - 0.5) * 0.05, e: 0.02 + r() * 0.012 }); } return a; })();
export const winOf = (S) => { const c = 0.56, h = 0.5 * S.cov; return [c - h, c + h]; };
export const wIn = (x, w) => smooth(w[0] - 0.05, w[0] + 0.02, x) * (1 - smooth(w[1] - 0.02, w[1] + 0.05, x));   // 1 inside the window
export const terra = (x, S, w) => { const e = engine(x) + S.ms * msDelta(x); return e + S.anchor * wIn(x, w) * (truth(x) - e) * 0.94; };
export const half = (x, S, w) => S.band * lerp(0.06, 0.017, S.anchor * wIn(x, w));

export const LAYERS = [
  { n: 1, name: 'engine', col: C.neutron, status: 'in use', sc: C.fission },
  { n: 2, name: 'measured structure', col: C.alpha, status: 'tested: no gain yet', sc: C.soft },
  { n: 3, name: 'TERRA: anchored to data', col: C.accent, status: 'candidate', sc: C.accent },
  { n: 4, name: 'uncertainty band', col: C.warm, status: 'work in progress', sc: C.warm },
];
/** the buttons' pressed state, as the 2D chapter keeps it (here the buttons live in the 3D page's panel) */
export const press = (act, on) => panelEl.querySelectorAll(`[data-act="${act}"]`).forEach((b) => b.setAttribute('aria-pressed', String(on)));

// ---------------------------------------------------------------- picture coordinates
// energy 0..1 across 24 units; the 2D chart's value range 0.15..0.95 over 10 units of height
export const XW = (x) => -12 + 24 * x, YW = (v) => ((v - 0.15) / 0.8) * 10;
export const N = 120, NP = N + 1;
export const XS = new Float32Array(NP).map((_, i) => XW(i / N));
export const BASE = -0.6;   // the floor of the landscape and the energy axis

// ---------------------------------------------------------------- a flat ribbon line (thick, optionally dashed), one draw call
const RIB_VS = 'attribute float aS; varying float vS; void main(){ vS = aS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const RIB_FS = 'uniform vec3 c; uniform float o; uniform float dash; varying float vS; void main(){ if (dash > 0.0 && fract(vS / dash) > 0.56) discard; gl_FragColor = vec4(c, o);' + FRAG_END + '}';
export class Ribbon {
  constructor(n, width, color, { dash = 0, opacity = 1, additive = false } = {}) {
    this.n = n; this.w = width; const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 6); this.s = new Float32Array(n * 2);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aS', new THREE.BufferAttribute(this.s, 1).setUsage(THREE.DynamicDrawUsage));
    const idx = []; for (let i = 0; i < n - 1; i++) { const a = 2 * i; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(idx);
    this.u = { c: { value: new THREE.Color(color) }, o: { value: opacity }, dash: { value: dash } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: RIB_VS, fragmentShader: RIB_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 2;
  }
  /** xs, ys: world points (length n); z: the plane */
  set(xs, ys, z = 0) {
    const n = this.n, h = this.w / 2, p = this.pos; let s = 0;
    for (let i = 0; i < n; i++) {
      const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1); let tx = xs[i1] - xs[i0], ty = ys[i1] - ys[i0]; const L = Math.hypot(tx, ty) || 1; tx /= L; ty /= L;
      if (i) s += Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
      p[6 * i] = xs[i] - ty * h; p[6 * i + 1] = ys[i] + tx * h; p[6 * i + 2] = z; p[6 * i + 3] = xs[i] + ty * h; p[6 * i + 4] = ys[i] - tx * h; p[6 * i + 5] = z;
      this.s[2 * i] = this.s[2 * i + 1] = s;
    }
    const g = this.mesh.geometry; g.attributes.position.needsUpdate = true; g.attributes.aS.needsUpdate = true;
  }
  opacity(o) { this.u.o.value = o; this.mesh.visible = o > 0.004; }
  dash(d) { this.u.dash.value = d; }
}

// ---------------------------------------------------------------- the landscape: the engine's line with ground under it, running back into depth
export class Terrain {
  constructor(color = C.neutron, depth = 6) {
    const n = NP; this.D = depth; const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 4 * 3); const col = new Float32Array(n * 4 * 3), c = new THREE.Color(color), t = new THREE.Color();
    const shade = [0.42, 0.02, 0.7, 0.1];   // front top, front bottom, top front, top back
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { t.copy(c).multiplyScalar(shade[k]); col.set([t.r, t.g, t.b], (k < 2 ? 2 * i + k : 2 * n + 2 * i + (k - 2)) * 3); }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const idx = []; for (const off of [0, 2 * n]) for (let i = 0; i < n - 1; i++) { const a = off + 2 * i; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, emissive: color, emissiveIntensity: 0.0, roughness: 0.55, metalness: 0.1, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false; this.mesh.userData.terrain = true;
    // ridges: the line's shape repeated back across the top, so the ground reads as a landscape
    this.rpos = new Float32Array(3 * (n - 1) * 2 * 3); const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(this.rpos, 3).setUsage(THREE.DynamicDrawUsage));
    this.ridges = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.45, depthWrite: false })); this.ridges.frustumCulled = false;
    this.last = null;
  }
  set(ys) {
    const n = NP, p = this.pos, D = this.D;
    for (let i = 0; i < n; i++) {
      const x = XS[i], y = ys[i];
      p.set([x, y, 0, x, BASE, 0], 6 * i); p.set([x, y, 0, x, y, -D], 6 * (n + i));
    }
    let k = 0; for (const z of [-D * 0.3, -D * 0.6, -D * 0.88]) for (let i = 0; i < n - 1; i++) { this.rpos.set([XS[i], ys[i] + 0.02, z, XS[i + 1], ys[i + 1] + 0.02, z], k); k += 6; }
    this.mesh.geometry.attributes.position.needsUpdate = true; this.mesh.geometry.computeVertexNormals(); this.mesh.geometry.boundingSphere = null; this.ridges.geometry.attributes.position.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- the measurements: hollow rings with error bars
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Color();
export class Dots {
  constructor(g, z = 0.4) {
    const n = PTS.length; this.z = z; this.a = new Float32Array(n);
    this.fill = new THREE.InstancedMesh(new THREE.CircleGeometry(0.2, 20), new THREE.MeshBasicMaterial({ color: 0x0b1222 }), n);
    this.ring = new THREE.InstancedMesh(new THREE.TorusGeometry(0.2, 0.06, 8, 28), new THREE.MeshBasicMaterial({ color: 0xffffff }), n);
    for (const m of [this.fill, this.ring]) { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; g.add(m); }
    for (let i = 0; i < n; i++) this.ring.setColorAt(i, _c.set(C.ink));
    this.ring.userData.dots = true;
    this.bpos = new Float32Array(n * 6 * 3); const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(this.bpos, 3).setUsage(THREE.DynamicDrawUsage));
    this.bars = new THREE.LineSegments(bg, new THREE.LineBasicMaterial({ color: C.ink, transparent: true, opacity: 0.6, depthWrite: false })); this.bars.frustumCulled = false; g.add(this.bars);
    this.first = true;
  }
  /** the 2D chapter's rule: before layer 3 every measurement is there; from layer 3 on only those inside the measured
   * window exist. Returns the counts the 2D chapter reads: shown, and inside the band */
  update(S, w, dt, { layer = S.layer, bandMode = false, curve = null } = {}) {
    const n = PTS.length, k = dt > 0 && !this.first ? 1 - Math.exp(-8 * dt) : 1; this.first = false;
    let shown = 0, inside = 0;
    for (let i = 0; i < n; i++) {
      const p = PTS[i], exists = layer < 3 || (p.x >= w[0] && p.x <= w[1]);
      this.a[i] += ((exists ? 1 : 0) - this.a[i]) * k;
      let isIn = false;
      if (exists && S.reveal >= 0.02) { shown++; const m = terra(p.x, S, w); isIn = Math.abs(p.y - m) <= half(p.x, S, w); if (isIn) inside++; }
      // reveal: the rings drop in one after another, left to right
      const d0 = 0.3 * (i / (n - 1)), rv = smooth(d0, d0 + 0.7, S.reveal), sc = Math.max(1e-3, rv * this.a[i]);
      const x = XW(p.x), y = YW(p.y) + (1 - rv) * 1.6;
      _s.setScalar(sc); this.fill.setMatrixAt(i, _m.compose(_v.set(x, y, this.z - 0.02), _q.identity(), _s)); this.ring.setMatrixAt(i, _m.compose(_v.set(x, y, this.z), _q, _s));
      this.ring.setColorAt(i, _c.set(bandMode ? (isIn ? C.warm : C.faint) : C.ink).multiplyScalar(bandMode && isIn ? 1.15 : 1));
      const e = (YW(p.y + p.e) - YW(p.y)) * sc, cw = 0.13 * sc, z = this.z - 0.04;
      this.bpos.set([x, y - e, z, x, y + e, z, x - cw, y + e, z, x + cw, y + e, z, x - cw, y - e, z, x + cw, y - e, z], i * 18);   // stem and two caps
    }
    this.fill.instanceMatrix.needsUpdate = this.ring.instanceMatrix.needsUpdate = true; this.ring.instanceColor.needsUpdate = true; this.bars.geometry.attributes.position.needsUpdate = true;
    this.bars.material.opacity = 0.6 * clamp(S.reveal, 0, 1); this.bars.visible = S.reveal > 0.01;
    return { shown, inside };
  }
}

// ---------------------------------------------------------------- the uncertainty band: a thin glassy volume around TERRA's line
export class Band {
  constructor(g, depth = 0.9) {
    const n = NP; this.h = depth / 2; const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 2 * 4 * 3); geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    const idx = []; for (let s = 0; s < 4; s++) for (let i = 0; i < n - 1; i++) { const a = s * 2 * n + 2 * i; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } geo.setIndex(idx);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
    this.up = new Ribbon(n, 0.07, C.warm, { opacity: 0.85 }); this.dn = new Ribbon(n, 0.07, C.warm, { opacity: 0.85 });
    g.add(this.mesh, this.up.mesh, this.dn.mesh); this.yu = new Float32Array(n); this.yd = new Float32Array(n);
  }
  /** mid: the line it sits around; hw: its half width (both world y, length NP) */
  set(mid, hw, a) {
    const n = NP, p = this.pos, z0 = this.h, z1 = -this.h;
    for (let i = 0; i < n; i++) {
      const x = XS[i], u = mid[i] + hw[i], d = mid[i] - hw[i]; this.yu[i] = u; this.yd[i] = d;
      p.set([x, u, z0, x, d, z0], 6 * i); p.set([x, u, z1, x, d, z1], 6 * (n + i));          // front and back faces
      p.set([x, u, z0, x, u, z1], 6 * (2 * n + i)); p.set([x, d, z0, x, d, z1], 6 * (3 * n + i));   // top and bottom
    }
    this.mesh.geometry.attributes.position.needsUpdate = true; this.mesh.geometry.boundingSphere = null;
    this.up.set(XS, this.yu, z0); this.dn.set(XS, this.yd, z0);
    this.mesh.material.opacity = 0.24 * a; this.mesh.visible = a > 0.01; this.up.opacity(0.85 * a); this.dn.opacity(0.85 * a);
  }
}

// ---------------------------------------------------------------- the measured window: a column of light over the measured energies
export class Window {
  constructor(g, top = 10.4, depth = 4.6, withLabel = true) {
    this.top = top;
    this.col = new THREE.Mesh(new THREE.BoxGeometry(1, 1, depth), new THREE.MeshBasicMaterial({ color: C.accent, transparent: true, opacity: 0.07, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.col.position.z = 0.5 - depth / 2; this.col.renderOrder = 0;
    const em = new THREE.MeshBasicMaterial({ color: C.accent, transparent: true, opacity: 0.6, depthWrite: false });
    this.e0 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1, 0.05), em); this.e1 = new THREE.Mesh(this.e0.geometry, em); this.em = em;
    this.bar = new THREE.Mesh(new THREE.BoxGeometry(1, 0.16, 0.3), new THREE.MeshBasicMaterial({ color: C.accent, transparent: true, opacity: 0.85 }));
    g.add(this.col, this.e0, this.e1, this.bar);
    if (withLabel) { this.lab = put(label('measured here', { size: 0.85, anchor: 'center', color: HEX(C.accent), weight: 600 }), XW(0.56), BASE - 1.15, 0.6); g.add(this.lab); }
  }
  set(w, a) {
    const x0 = XW(Math.max(0, w[0])), x1 = XW(Math.min(1, w[1])), on = a > 0.01 && w[1] > w[0] && x1 - x0 > 1e-3, H = this.top - BASE;
    this.col.visible = this.e0.visible = this.e1.visible = this.bar.visible = on; if (this.lab) this.lab.visible = on;
    if (!on) return;
    this.col.scale.set(x1 - x0, H, 1); this.col.position.set((x0 + x1) / 2, (BASE + this.top) / 2, this.col.position.z); this.col.material.opacity = 0.05 * a;
    this.e0.scale.y = this.e1.scale.y = H; this.e0.position.set(x0, (BASE + this.top) / 2, 0.5); this.e1.position.set(x1, (BASE + this.top) / 2, 0.5); this.em.opacity = 0.45 * a;
    this.bar.scale.x = x1 - x0; this.bar.position.set((x0 + x1) / 2, BASE - 0.45, 0.4); this.bar.material.opacity = 0.85 * a;
    if (this.lab) this.lab.material.opacity = a;
  }
}

// ---------------------------------------------------------------- axis words (a landscape, not a chart: no numbers, as in 2D)
export function axes(g) {
  const ax = new THREE.Group(); g.add(ax);
  const mat = new THREE.MeshBasicMaterial({ color: C.soft, transparent: true, opacity: 0.55 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(25.4, 0.05, 0.05), mat); base.position.set(0.2, BASE, 0.5); ax.add(base);
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.5, 12), mat); head.rotation.z = -Math.PI / 2; head.position.set(13.1, BASE, 0.5); ax.add(head);
  const side = new THREE.Mesh(new THREE.BoxGeometry(0.05, 11.2, 0.05), mat); side.position.set(-12.5, BASE + 5.6, 0.5); ax.add(side);
  const head2 = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.5, 12), mat); head2.position.set(-12.5, BASE + 11.4, 0.5); ax.add(head2);
  ax.add(put(label('neutron energy →', { size: 0.85, anchor: 'right', color: SOFT }), 13.2, BASE - 1.15, 0.6));   // same row as 'measured here', below its bar
  ax.add(put(label('how often the reaction happens', { size: 0.85, anchor: 'left', color: SOFT }), -12.1, BASE + 11.5, 0.6));
  ax.add(put(label('illustrative curves', { size: 0.8, anchor: 'left', color: FAINT, italic: true }), -12.1, BASE - 1.15, 0.6));
  return ax;
}

// ---------------------------------------------------------------- the stack of layers: four glass slabs, layer 1 at the bottom
export const STACK = { x: 9.0, y: 11.2, w: 9.2, h: 0.95, gap: 0.3, d: 2.2 };
export class Stack {
  constructor(g, { x = STACK.x, y = STACK.y, status = false } = {}) {
    this.g = new THREE.Group(); this.g.position.set(x, y, -0.6); g.add(this.g); this.slabs = []; this.pickables = [];
    const geo = new THREE.BoxGeometry(STACK.w, STACK.h, STACK.d), eg = new THREE.EdgesGeometry(geo);
    LAYERS.forEach((L, i) => {
      const grp = new THREE.Group(); grp.position.y = i * (STACK.h + STACK.gap); this.g.add(grp);
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: L.col, emissive: L.col, emissiveIntensity: 0.2, roughness: 0.3, metalness: 0.1, transparent: true, opacity: 0.3, depthWrite: false }));
      m.userData.layer = L.n; grp.add(m); this.pickables.push(m);
      const ed = new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: L.col, transparent: true, opacity: 0.8 })); grp.add(ed);
      const lb = put(dynLabel({ size: 0.8, anchor: 'left', color: INK, weight: 600 }), -STACK.w / 2 + 0.3, 0.02, STACK.d / 2 + 0.12); grp.add(lb);
      this.slabs.push({ grp, m, ed, lb, z: 0, o: 0 });
    });
    this.first = true;
  }
  /** lit = on in this step (layer n <= S.layer); the current one slides forward, as a drawer */
  update(S, dt) {
    const k = dt > 0 && !this.first ? 1 - Math.exp(-6 * dt) : 1; this.first = false;
    this.slabs.forEach((s, i) => {
      const L = LAYERS[i], on = L.n <= S.layer, here = L.n === S.layer;
      s.z += ((here ? 1.1 : 0) - s.z) * k; s.o += ((on ? (here ? 1 : 0.55) : 0.12) - s.o) * k;
      s.grp.position.z = s.z; s.m.material.opacity = 0.08 + 0.5 * s.o; s.m.material.emissiveIntensity = 0.08 + 0.5 * s.o; s.ed.material.opacity = 0.25 + 0.7 * s.o;
      s.lb.set(`${L.n} · ${L.name}`, here ? INK : on ? SOFT : FAINT); s.lb.material.opacity = 0.45 + 0.55 * s.o;
    });
  }
  tip(n) { const L = LAYERS[n - 1]; return `<b>Layer ${n} · ${L.name}</b><br>status: ${L.status}`; }
}

/** a word on a dark rounded backing (pill), as one sprite */
export function pill(text, { color = INK, bg = 'rgba(11,18,34,0.92)', border = null, size = 0.85, weight = 600 } = {}) {
  text = window.WT && WT.tr ? WT.tr(text) : text; if (SMALL) size *= 1.35;
  const font = `${weight} 80px "IBM Plex Sans", "Segoe UI", system-ui, sans-serif`, cv = document.createElement('canvas'), g = cv.getContext('2d');
  g.font = font; const w = Math.ceil(g.measureText(text).width) + 90; cv.width = w; cv.height = 128;
  const r = 52; g.beginPath(); g.moveTo(r, 12); g.lineTo(w - r, 12); g.arc(w - r, 64, r, -Math.PI / 2, Math.PI / 2); g.lineTo(r, 116); g.arc(r, 64, r, Math.PI / 2, -Math.PI / 2); g.closePath();
  g.fillStyle = bg; g.fill(); if (border) { g.lineWidth = 5; g.strokeStyle = border; g.stroke(); }
  g.font = font; g.fillStyle = color; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(text, w / 2, 68);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false })); s.scale.set((size * w) / 128 * 1.1, size * 1.1, 1); s.renderOrder = 6; return s;
}

// ---------------------------------------------------------------- the whole picture of steps 1-4 (the 2D chapter's frame, in 3D)
export const CAM = SMALL ? [[1, 12, 36], [1, 6.2, 0]] : [[1.3, 12.6, 31.5], [1.3, 5.4, 0]];
export class Chart {
  constructor(g) {
    this.g = g;
    this.ter = new Terrain(C.neutron); g.add(this.ter.mesh, this.ter.ridges);
    this.engHalo = new Ribbon(NP, 0.55, C.neutron, { opacity: 0.22, additive: true });
    this.eng = new Ribbon(NP, 0.2, 0x66a6ff, { opacity: 1 });
    this.ghost = new Ribbon(NP, 0.09, C.soft, { dash: 0.45, opacity: 0 });
    this.terHalo = new Ribbon(NP, 0.6, C.accent, { opacity: 0, additive: true });
    this.ter3 = new Ribbon(NP, 0.2, 0xa9bcff, { opacity: 0 });
    g.add(this.engHalo.mesh, this.eng.mesh, this.ghost.mesh, this.terHalo.mesh, this.ter3.mesh);
    this.band = new Band(g); this.win = new Window(g); this.dots = new Dots(g);
    axes(g); this.stack = new Stack(g);
    this.ye = new Float32Array(NP); this.yg = new Float32Array(NP); this.yt = new Float32Array(NP); this.hw = new Float32Array(NP);
    this.lastMs = null;
  }
  frame(S, dt) {
    const w = winOf(S); S.covPct = Math.round(S.cov * 100);
    for (let i = 0; i < NP; i++) {
      const x = i / N; this.ye[i] = YW(engine(x) + S.ms * msDelta(x)); this.yg[i] = YW(engine(x));
      this.yt[i] = YW(terra(x, S, w)); this.hw[i] = (YW(half(x, S, w)) - YW(0));
    }
    // layer 1: the engine's line as a landscape (dashed, behind TERRA's line, once TERRA is on)
    if (this.lastMs === null || Math.abs(S.ms - this.lastMs) > 1e-5) { this.ter.set(this.ye); this.lastMs = S.ms; }
    const an = S.anchor > 0.5, A = clamp(S.anchor, 0, 1);
    // once TERRA's line is on, the ground steps back so the two lines (solid TERRA, dashed engine) read clearly
    this.ter.mesh.material.opacity = 0.8 - 0.42 * A; this.ter.ridges.material.opacity = 0.45 - 0.3 * A;
    this.eng.set(XS, this.ye, 0.05); this.eng.opacity(an ? 0.95 : 1); this.eng.dash(an ? 0.5 : 0);
    this.engHalo.set(XS, this.ye, 0.04); this.engHalo.opacity(an ? 0.06 : 0.22);
    // layer 2: the global rule as a faint dashed ghost, while the own-measurement switch is on
    const gA = S.layer === 2 ? 0.8 * S.ms : 0; this.ghost.set(XS, this.yg, 0.12); this.ghost.opacity(gA > 0.02 ? gA : 0);
    // layer 3: TERRA's line and the measured window
    this.ter3.set(XS, this.yt, 0.2); this.ter3.opacity(S.anchor > 0.01 ? S.anchor : 0);
    this.terHalo.set(XS, this.yt, 0.18); this.terHalo.opacity(S.anchor > 0.01 ? 0.2 * S.anchor : 0);
    this.win.set(w, S.anchor);
    // layer 4: the band
    if (S.bandOn > 0.01) this.band.set(this.yt, this.hw, S.bandOn); else this.band.set(this.yt, this.hw, 0);
    // the measurements, and the share inside the band
    const r = this.dots.update(S, w, dt, { bandMode: S.layer === 4 && S.bandOn > 0.5 });
    S.inside = r.shown ? Math.round((100 * r.inside) / r.shown) : 0;
    this.stack.update(S, dt);
    return r;
  }
}

export const CAPY = BASE - 2.5;   // the running caption, under the picture
/** hover / tap text for the parts every chart scene has */
export function chartTip(hit) {
  if (!hit) return ''; const u = hit.object.userData;
  if (u.layer) { const L = LAYERS[u.layer - 1]; return `<b>Layer ${L.n} · ${L.name}</b>`; }
  if (u.dots && hit.instanceId != null) return "<b>A measurement</b><br>the ring is the measured value, the bar its error";
  if (u.terrain) return "<b>The engine's prediction</b><br>for one reaction, across neutron energy (illustrative)";
  return '';
}
