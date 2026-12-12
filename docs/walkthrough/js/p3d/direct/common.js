/* Chapter 6 in 3D (direct reactions): helpers shared by the scenes in this folder. */
import { THREE, C, HEX, clamp, TAU, SMALL, fresnelBall, packNucleons, protonSet, nucleonMesh, glowSprite } from '../engine.js?v=ad7d4343';

export const INK = HEX(C.ink), SOFT = HEX(C.soft), FAINT = HEX(C.faint), WARM_TXT = '#ffb878', NEU_TXT = '#8ab8ff', COOL_TXT = '#7fd0ff', ALPHA_TXT = '#cf9bff', PHOT_TXT = HEX(C.photon);
export const put = (o, x, y, z = 0) => { o.position.set(x, y, z); return o; };
export const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Color();
export const P2 = (x) => (3 * x * x - 1) / 2, P3 = (x) => (5 * x * x * x - 3 * x) / 2;
/** easing factor that also works with dt = 0 (reduced motion: jump straight to the target) */
export const ek = (dt, rate) => (dt > 0 ? 1 - Math.exp(-rate * dt) : 1);
const ONE = new THREE.Vector3(1, 1, 1), WARM = new THREE.Color(C.warm);

/** A packed nucleus (protons red, neutrons blue) inside a glowing surface that can change shape.
 *  deform(fn, t): fn(x, y, z) of a unit direction (in the nucleus's own frame) gives the radius factor there; the
 *  nucleons follow the surface. heat(h): 0 cold .. 1 hot (the nucleons glow orange). */
export class Nucleus {
  constructor(parent, { A = 56, Z = 26, seed = 9, pad = 0.9, k = 0.5, seg, grid = 0 } = {}) {
    this.pack = packNucleons(A, seed); const isP = protonSet(this.pack, A, Z);
    this.g = new THREE.Group(); parent.add(this.g);
    this.mesh = nucleonMesh(A); this.base = this.pack.P.map((_, i) => new THREE.Color(isP(i) ? C.proton : C.neutron));
    this.base.forEach((c, i) => this.mesh.setColorAt(i, c)); this.g.add(this.mesh);
    this.R0 = this.pack.R + pad;
    const ns = seg || (SMALL ? 40 : 64);
    this.shell = fresnelBall(this.R0, C.warm, 2.2, k); this.shell.geometry.dispose();
    this.shell.geometry = new THREE.SphereGeometry(this.R0, ns, Math.round(ns * 0.75)); this.g.add(this.shell);
    if (grid > 0) { this.grid = new THREE.Mesh(this.shell.geometry, new THREE.MeshBasicMaterial({ color: C.warm, wireframe: true, transparent: true, opacity: grid, depthWrite: false })); this.g.add(this.grid); }
    const sp = this.shell.geometry.attributes.position; this.dirs = new Float32Array(sp.count * 3);
    for (let i = 0; i < sp.count; i++) { _v.set(sp.getX(i), sp.getY(i), sp.getZ(i)).normalize(); this.dirs[i * 3] = _v.x; this.dirs[i * 3 + 1] = _v.y; this.dirs[i * 3 + 2] = _v.z; }
    this.h = -1; this.key = null; this.heat(0); this.deform(() => 1, 0, 0, 'round');
  }
  deform(fn, t, jig = 0.06, key) {
    if (key === undefined || key !== this.key) {
      const sp = this.shell.geometry.attributes.position, d = this.dirs;
      for (let i = 0; i < sp.count; i++) { const x = d[i * 3], y = d[i * 3 + 1], z = d[i * 3 + 2], r = this.R0 * fn(x, y, z); sp.setXYZ(i, x * r, y * r, z * r); }
      sp.needsUpdate = true; this.shell.geometry.computeVertexNormals(); this.shell.geometry.computeBoundingSphere(); this.key = key;
    }
    _q.identity(); const P = this.pack.P;
    for (let i = 0; i < P.length; i++) {
      const p = P[i], L = p.length() || 1, f = fn(p.x / L, p.y / L, p.z / L);
      _v.set(p.x * f + jig * Math.sin(t * 3 + i), p.y * f + jig * Math.sin(t * 2.6 + i * 1.3), p.z * f + jig * Math.sin(t * 2.2 + i * 0.7));
      this.mesh.setMatrixAt(i, _m.compose(_v, _q, ONE));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  heat(h) {
    h = clamp(h, 0, 1); if (Math.abs(h - this.h) < 0.004) return; this.h = h;
    this.base.forEach((c, i) => this.mesh.setColorAt(i, _c.copy(c).lerp(WARM, h * 0.42).multiplyScalar(1 + 0.3 * h)));
    this.mesh.instanceColor.needsUpdate = true;
  }
}

// the engine's soft round glow texture (shared, never disposed)
let GT = null;
export function glowTexture() { if (GT) return GT; const s = glowSprite(0xffffff, 1); GT = s.material.map; s.material.dispose(); return GT; }
/** many soft glows of one size in one draw call: begin(), add(x, y, z, brightness, colour?), end() */
export class GlowPts {
  constructor(parent, n, size, color) {
    this.n = n; this.k = 0; this.c = new THREE.Color(color); this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage)); geo.setDrawRange(0, 0);
    this.pts = new THREE.Points(geo, new THREE.PointsMaterial({ size, map: glowTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false }));
    this.pts.frustumCulled = false; this.pts.renderOrder = 3; parent.add(this.pts);
  }
  begin() { this.k = 0; }
  add(x, y, z, b, color) {
    if (this.k >= this.n || b <= 0.003) return; const c = color != null ? _c.set(color) : this.c, i = this.k * 3;
    this.pos[i] = x; this.pos[i + 1] = y; this.pos[i + 2] = z; this.col[i] = c.r * b; this.col[i + 1] = c.g * b; this.col[i + 2] = c.b * b; this.k++;
  }
  end() { const g = this.pts.geometry; g.setDrawRange(0, this.k); g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true; }
}

/** a photon drawn by hand (so it also stands still with reduced motion): a wiggling yellow line with a bright head */
export class Squiggle {
  constructor(parent, n = 48, color = C.photon) {
    this.n = n; this.c = new THREE.Color(color);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.line = new THREE.Line(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.line.frustumCulled = false; this.head = glowSprite(color, 2.2, 0.9); this.dot = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 9), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.6), transparent: true }));
    parent.add(this.line, this.head, this.dot); this.perp = new THREE.Vector3(); this.up = new THREE.Vector3(0, 0, 1);
  }
  /** head position p, unit direction d, length L, wiggle amplitude amp, phase ph, brightness a (0 hides it) */
  set(p, d, L, amp, ph, a) {
    const vis = a > 0.01; this.line.visible = this.head.visible = this.dot.visible = vis; if (!vis) return;
    this.perp.crossVectors(d, Math.abs(d.z) > 0.9 ? _s.set(0, 1, 0) : this.up).normalize();
    const pos = this.line.geometry.attributes.position, col = this.line.geometry.attributes.color;
    for (let i = 0; i < this.n; i++) {
      const u = i / (this.n - 1), w = amp * Math.sin(Math.PI * u) * Math.sin(u * TAU * 3 - ph), b = a * (1 - 0.8 * u) * 1.7;
      pos.setXYZ(i, p.x - d.x * u * L + this.perp.x * w, p.y - d.y * u * L + this.perp.y * w, p.z - d.z * u * L + this.perp.z * w);
      col.setXYZ(i, this.c.r * b, this.c.g * b, this.c.b * b);
    }
    pos.needsUpdate = col.needsUpdate = true; this.head.position.copy(p); this.head.material.opacity = 0.8 * a; this.dot.position.copy(p); this.dot.material.opacity = a;
  }
}

/** line segments from a flat list of numbers [x0,y0,z0, x1,y1,z1, ...] */
export function segs(arr, color, opacity = 1) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 }));
}
/** a glass shelf for a level ladder (as in chapter 1): a translucent bar with a glowing front edge */
export function shelf(w, color = 0x8fa6d6) {
  return new THREE.Mesh(new THREE.BoxGeometry(w, 0.3, 1.0), new THREE.MeshStandardMaterial({ color, emissive: C.cool, emissiveIntensity: 0.25, roughness: 0.4, metalness: 0.1, transparent: true }));
}
/** light a shelf orange (on) or leave it cool blue */
export function lightShelf(m, on, k = 1) {
  m.material.color.setHex(on ? 0xe8955a : 0x8fa6d6); m.material.emissive.setHex(on ? C.warm : C.cool); m.material.emissiveIntensity = on ? 0.45 + 0.4 * k : 0.22;
}
/** an arc between two levels of a ladder: a tube from (x, y0) to (x, y1) bulging by (bx, bz) */
export function arcCurve(x, y0, y1, bx, bz) {
  return new THREE.QuadraticBezierCurve3(new THREE.Vector3(x, y0, 0), new THREE.Vector3(x + bx, (y0 + y1) / 2, bz), new THREE.Vector3(x, y1, 0));
}
