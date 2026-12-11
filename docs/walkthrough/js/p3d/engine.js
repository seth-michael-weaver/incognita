/* The 3D walk-through's engine: renderer, lighting, bloom, camera controls, and the small helpers every chapter scene uses
 * (labels, glows, particle pools, packed nuclei, ladders of levels). The chapters live in ch-*.js; main.js runs them.
 * three.js r171 is vendored under js/vendor/three171 (MIT; the 2D pages keep r160 in js/vendor/three). */
import * as THREE from 'three';
import { OrbitControls } from '../vendor/three171/addons/OrbitControls.js';
import { EffectComposer } from '../vendor/three171/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../vendor/three171/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../vendor/three171/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../vendor/three171/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from '../vendor/three171/addons/environments/RoomEnvironment.js';
export { THREE };

// ---------------------------------------------------------------- small helpers
// vivid colours for the dark 3D page (3d.html sets the same values on the text's colour tokens)
export const C = { neutron: 0x3d8bff, proton: 0xff3b4e, alpha: 0xb45cff, photon: 0xffd23a, fission: 0x1fe08a, warm: 0xff8a2a, cool: 0x3fb6ff,
  ink: 0xe8ecf3, soft: 0xb3bccc, faint: 0x7d879a, line: 0x2a3242, accent: 0x7c9cff, bg: 0x070b17 };
export const HEX = (c) => '#' + c.toString(16).padStart(6, '0');
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
export const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const TAU = Math.PI * 2;
/** the same generator as the 2D kit (WT.util.rng), so seeded pictures match */
export function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
export const gauss = (r) => Math.sqrt(-2 * Math.log(1 - r() * 0.999999)) * Math.cos(TAU * r());
export const REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const SMALL = window.innerWidth < 720;
export const EL = (tag, attrs = {}, html = '') => { const e = document.createElement(tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (html) e.innerHTML = html; return e; };
export const tr = (s) => (window.WT && WT.tr ? WT.tr(s) : s);
export const ui = (k, en) => (window.WT && WT.ui ? WT.ui(k, en) : en);

// ---------------------------------------------------------------- materials and shapes
let GLOWTEX = null;   // one radial-gradient texture shared by every glow
function glowTex() {
  if (GLOWTEX) return GLOWTEX;
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64); grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.25, 'rgba(255,255,255,.55)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128); GLOWTEX = new THREE.CanvasTexture(cv); GLOWTEX.userData.shared = true; return GLOWTEX;
}
export function glowSprite(color, size, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.setScalar(size); return s;
}
export const FRAG_END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
export const RIM_VS = 'varying vec3 vN; varying vec3 vV; varying float vY; void main(){ vY = position.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }';
/** a glass-like shell that glows at its rim (fresnel) */
export function fresnelBall(r, color, power = 2.0, k = 1) {
  const m = new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color(color) }, k: { value: k }, p: { value: power } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: RIM_VS,
    fragmentShader: 'uniform vec3 c; uniform float k; uniform float p; varying vec3 vN; varying vec3 vV; varying float vY; void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), p); gl_FragColor = vec4(c * (0.1 + 1.5 * f) * k, 1.0);' + FRAG_END + '}' });
  return new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), m);
}
/** a glowing column whose brightness grows with height: a continuum of levels getting denser as energy rises */
export function hazeColumn(r, y0, y1, color, power = 2, k = 0.9) {
  const geo = new THREE.CylinderGeometry(r, r, y1 - y0, 48, 1, true); geo.translate(0, (y0 + y1) / 2, 0);
  const m = new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color(color) }, y0: { value: y0 }, y1: { value: y1 }, p: { value: power }, k: { value: k } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: RIM_VS,
    fragmentShader: 'uniform vec3 c; uniform float y0; uniform float y1; uniform float p; uniform float k; varying vec3 vN; varying vec3 vV; varying float vY; void main(){ float t = clamp((vY - y0) / (y1 - y0), 0.0, 1.0); float rim = 1.0 - abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(c * (0.15 + 0.85 * rim) * pow(t, p) * k, 1.0);' + FRAG_END + '}' });
  return new THREE.Mesh(geo, m);
}
export const ball = (color, r = 0.5, emissive = 0.25) => new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: emissive, roughness: 0.4 }));
export const dot = (color, r = 0.35) => new THREE.Mesh(new THREE.SphereGeometry(r, 12, 9), new THREE.MeshBasicMaterial({ color }));
/** a horizontal circle (as a line) at height y */
export function ringLine(r, y = 0, color = C.soft, opacity = 1, seg = 72) {
  const p = []; for (let i = 0; i <= seg; i++) { const a = (i / seg) * TAU; p.push(new THREE.Vector3(r * Math.cos(a), y, r * Math.sin(a))); }
  return new THREE.Line(new THREE.BufferGeometry().setFromPoints(p), new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity }));
}
/** a horizontal glowing hoop (a thin torus): a level that is clearly there */
export function hoop(r, y = 0, color = C.soft, tube = 0.06, emissive = 0.6) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 96), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: emissive, roughness: 0.5, transparent: true }));
  m.rotation.x = Math.PI / 2; m.position.y = y; return m;
}
/** a dashed horizontal circle */
export function dashedRing(r, y, color, dash = 0.6, gap = 0.45) {
  const p = []; for (let i = 0; i <= 120; i++) { const a = (i / 120) * TAU; p.push(new THREE.Vector3(r * Math.cos(a), y, r * Math.sin(a))); }
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(p), new THREE.LineDashedMaterial({ color, dashSize: dash, gapSize: gap })); l.computeLineDistances(); return l;
}
export function line(points, color = C.soft, opacity = 1) {
  return new THREE.Line(new THREE.BufferGeometry().setFromPoints(points.map((p) => (p.isVector3 ? p : new THREE.Vector3(...p)))), new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity }));
}
export function dashed(points, color = C.soft, dash = 0.5, gap = 0.35, opacity = 1) {
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points.map((p) => (p.isVector3 ? p : new THREE.Vector3(...p)))), new THREE.LineDashedMaterial({ color, dashSize: dash, gapSize: gap, transparent: opacity < 1, opacity }));
  l.computeLineDistances(); return l;
}
/** set a line's points in place (same count) */
export function setLine(l, pts) { const a = l.geometry.attributes.position; pts.forEach((p, i) => a.setXYZ(i, p[0], p[1], p[2])); a.needsUpdate = true; l.geometry.computeBoundingSphere(); if (l.material.isLineDashedMaterial) l.computeLineDistances(); }
/** an arrow from a to b (cylinder + cone) */
export function arrow(color, radius = 0.12) {
  const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6, transparent: true });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 12), mat), head = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 16), mat);
  g.add(shaft, head); const up = new THREE.Vector3(0, 1, 0);
  g.set = (a, b, r = radius) => { const d = new THREE.Vector3().subVectors(b, a), L = d.length(), hl = Math.min(L * 0.4, r * 5); g.position.copy(a); g.quaternion.setFromUnitVectors(up, d.clone().normalize());
    shaft.scale.set(r, Math.max(1e-3, L - hl), r); shaft.position.y = (L - hl) / 2; head.scale.set(r * 2.6, hl, r * 2.6); head.position.y = L - hl / 2; };
  g.mat = mat; return g;
}

// ---------------------------------------------------------------- text
const FAM = '"IBM Plex Sans", "Segoe UI", system-ui, sans-serif';
/** fixed text as a sprite (always faces the camera); anchor: 'left' | 'center' | 'right'. Text is translated like the 2D labels. */
export function label(text, { color = '#b3bccc', size = 0.8, weight = 500, anchor = 'left', serif = false, italic = false } = {}) {
  text = tr(text); if (SMALL) size *= 1.35; const font = `${italic ? 'italic ' : ''}${weight} 88px ${serif ? '"Source Serif 4", Georgia, serif' : FAM}`;
  const cv = document.createElement('canvas'), g = cv.getContext('2d'); g.font = font; const w = Math.ceil(g.measureText(text).width) + 32; cv.width = w; cv.height = 128;
  g.font = font; g.fillStyle = color; g.textBaseline = 'middle'; g.fillText(text, 16, 68);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
  s.scale.set((size * w) / 128, size, 1); s.center.set(anchor === 'left' ? 0 : anchor === 'right' ? 1 : 0.5, 0.5); s.renderOrder = 5; return s;
}
/** text that changes: one canvas redrawn only when the text or colour changes */
export function dynLabel({ color = '#b3bccc', size = 0.8, weight = 500, anchor = 'left', serif = false, italic = false } = {}) {
  if (SMALL) size *= 1.35;
  const cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = 512; cv.height = 128;
  let tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false })); s.renderOrder = 5;
  s.center.set(anchor === 'left' ? 0 : anchor === 'right' ? 1 : 0.5, 0.5); let last = null;
  const font = `${italic ? 'italic ' : ''}${weight} 88px ${serif ? '"Source Serif 4", Georgia, serif' : FAM}`;
  s.set = (text, col = color) => {
    text = tr(text); const key = text + '|' + col; if (key === last) return s; last = key;
    g.font = font; const w = Math.ceil(g.measureText(text).width) + 32;
    if (w > cv.width || w < cv.width / 3) { cv.width = Math.max(256, Math.ceil(w / 256) * 256); tex.dispose(); tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; s.material.map = tex; s.material.needsUpdate = true; }
    g.clearRect(0, 0, cv.width, cv.height); g.font = font; g.fillStyle = col; g.textBaseline = 'middle';
    g.textAlign = anchor === 'left' ? 'left' : anchor === 'right' ? 'right' : 'center'; g.fillText(text, anchor === 'left' ? 16 : anchor === 'right' ? cv.width - 16 : cv.width / 2, 68);
    tex.needsUpdate = true; s.scale.set((size * cv.width) / 128, size, 1); return s;
  };
  return s;
}

// ---------------------------------------------------------------- particles
/** short-lived glowing particles that fly and fade, in one draw call */
export class Sparks {
  constructor(group, n = 400, r = 0.3) {
    this.n = n; this.list = []; this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3(); this._c = new THREE.Color();
    this.m = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), n);
    this.m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.m.setColorAt(0, new THREE.Color()); this.m.count = 0; this.m.frustumCulled = false; group.add(this.m);
  }
  spawn(p, v, color, life = 2, size = 1, boost = 2.2) { if (this.list.length >= this.n) this.list.shift(); this.list.push({ p: p.clone(), v: v.clone(), c: new THREE.Color(color).multiplyScalar(boost), life, age: 0, size }); }
  update(dt) {
    let k = 0;
    this.list = this.list.filter((q) => {
      q.age += dt; if (q.age >= q.life) return false; q.p.addScaledVector(q.v, dt);
      const f = q.age / q.life, s = q.size * (f < 0.7 ? 1 : 1 - (f - 0.7) / 0.3); this._s.setScalar(Math.max(s, 1e-3));
      this.m.setMatrixAt(k, this._m.compose(q.p, this._q, this._s)); this.m.setColorAt(k, q.c); k++; return true;
    });
    this.m.count = k; this.m.instanceMatrix.needsUpdate = true; this.m.instanceColor.needsUpdate = true;
  }
  clear() { this.list = []; this.m.count = 0; }
}
/** balls placed fresh every frame (begin, add..., end): for things whose positions are computed, not simulated */
export class Pool {
  constructor(group, n = 200, r = 0.3, lit = false) {
    this.n = n; this.k = 0; this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3(); this._c = new THREE.Color();
    const mat = lit ? new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }) : new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.m = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 14, 10), mat, n); this.m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.m.setColorAt(0, new THREE.Color()); this.m.count = 0; this.m.frustumCulled = false; group.add(this.m);
  }
  begin() { this.k = 0; }
  add(x, y, z, color, size = 1, bright = 1) { if (this.k >= this.n || size <= 0.001) return; this._s.setScalar(size); this.m.setMatrixAt(this.k, this._m.compose(new THREE.Vector3(x, y, z), this._q, this._s)); this.m.setColorAt(this.k, this._c.set(color).multiplyScalar(bright)); this.k++; }
  end() { this.m.count = this.k; this.m.instanceMatrix.needsUpdate = true; this.m.instanceColor.needsUpdate = true; }
}

/** light as wave packets: a wiggling line with a bright head, flying straight out, in one draw call */
export class Photons {
  constructor(group, n = 40, color = C.photon) {
    this.n = n; this.seg = 26; this.list = []; this.t = 0; this.c = new THREE.Color(color);
    const N = n * this.seg * 2 * 3; this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N), 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N), 3).setUsage(THREE.DynamicDrawUsage));
    this.lines = new THREE.LineSegments(this.geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.lines.frustumCulled = false; group.add(this.lines); this.heads = new Pool(group, n, 0.17);
  }
  spawn(p, dir, { speed = 12, life = 1.4, len = 2.6, amp = 0.32, color } = {}) {
    if (this.list.length >= this.n) this.list.shift(); const d = dir.clone().normalize(), up = Math.abs(d.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    this.list.push({ p: p.clone(), d, perp: new THREE.Vector3().crossVectors(d, up).normalize(), speed, life, len, amp, age: 0, c: color != null ? new THREE.Color(color) : this.c });
  }
  update(dt) {
    this.t += dt; const pos = this.geo.attributes.position.array, col = this.geo.attributes.color.array, S = this.seg; let k = 0; this.heads.begin();
    this.list = this.list.filter((q) => {
      q.age += dt; if (q.age >= q.life) return false; q.p.addScaledVector(q.d, q.speed * dt);
      const f = 1 - smooth(0.55, 1, q.age / q.life), L = q.len * Math.min(1, (q.age * q.speed) / q.len + 0.15);
      for (let s = 0; s < S; s++) for (const e of [s, s + 1]) {
        const u = e / S, w = q.amp * Math.sin(Math.PI * u) * Math.sin(u * TAU * 3 - this.t * 24), b = f * (1 - 0.75 * u) * 1.8;
        pos[k * 3] = q.p.x - q.d.x * u * L + q.perp.x * w; pos[k * 3 + 1] = q.p.y - q.d.y * u * L + q.perp.y * w; pos[k * 3 + 2] = q.p.z - q.d.z * u * L + q.perp.z * w;
        col[k * 3] = q.c.r * b; col[k * 3 + 1] = q.c.g * b; col[k * 3 + 2] = q.c.b * b; k++;
      }
      this.heads.add(q.p.x, q.p.y, q.p.z, q.c.getHex(), 1, 2.4 * f); return true;
    });
    this.geo.setDrawRange(0, k); this.geo.attributes.position.needsUpdate = this.geo.attributes.color.needsUpdate = true; this.heads.end();
  }
  clear() { this.list = []; this.geo.setDrawRange(0, 0); this.heads.begin(); this.heads.end(); }
}

// ---------------------------------------------------------------- nuclei
/** A nucleons packed in a sphere (deterministic), sorted from the centre out: the first n of them are a smaller nucleus */
export function packNucleons(A, seed, r0 = 1.16, dmin = 1.5) {
  const R = r0 * Math.cbrt(A), r = rng(seed), P = []; let guard = 0;
  while (P.length < A && guard++ < 300000) {
    const p = new THREE.Vector3((r() * 2 - 1) * R, (r() * 2 - 1) * R, (r() * 2 - 1) * R);
    if (p.length() > R) continue; if (P.every((q) => q.distanceToSquared(p) > dmin * dmin)) P.push(p);
  }
  P.sort((a, b) => a.length() - b.length()); return { P, key: P.map(() => r()), R };
}
/** which of the first A nucleons are protons: the Z with the smallest keys (stable as A changes) */
export function protonSet(pack, A, Z) { const idx = [...Array(A).keys()].sort((a, b) => pack.key[a] - pack.key[b]); const s = new Set(idx.slice(0, Z)); return (i) => s.has(i); }
export function nucleonMesh(n, radius = 0.78) {
  const m = new THREE.InstancedMesh(new THREE.SphereGeometry(radius, SMALL ? 14 : 22, SMALL ? 10 : 16), new THREE.MeshPhysicalMaterial({ roughness: 0.32, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.25 }), n);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, new THREE.Color()); return m;
}

export function clear(g) {
  while (g.children.length) { const c = g.children.pop(); c.traverse((o) => { o.geometry?.dispose(); const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; ms.forEach((m) => { if (m.map && !m.map.userData.shared) m.map.dispose(); m.dispose(); }); }); }
}

// ---------------------------------------------------------------- the scene
export const stage = document.getElementById('stage'), panelEl = document.getElementById('panel');
const nav = document.querySelector('nav.toc'); const setTop = () => stage.style.setProperty('--p3d-top', `${nav ? nav.getBoundingClientRect().height : 56}px`); setTop();
export let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); } catch (e) { document.getElementById('fallback').style.display = 'grid'; throw e; }
export const Q = { PR: Math.min(window.devicePixelRatio || 1, SMALL ? 1.5 : 2), bloom: !SMALL };
renderer.setPixelRatio(Q.PR); stage.prepend(renderer.domElement);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
export const scene = new THREE.Scene(); scene.background = new THREE.Color(C.bg); scene.fog = new THREE.Fog(C.bg, 160, 460);
export const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 2000);
export const controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true; controls.dampingFactor = 0.08;
{ const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.4; pm.dispose(); }
scene.add(new THREE.HemisphereLight(0xbfd2ff, 0x1a1f2e, 0.7));
const sun = new THREE.DirectionalLight(0xffffff, 1.4); sun.position.set(30, 60, 40); scene.add(sun);
const rim = new THREE.DirectionalLight(0x7c9cff, 0.9); rim.position.set(-40, 20, -50); scene.add(rim);
// bloom: bright things (glows, particles, hot nuclei) bleed light; off on phones and dropped if frames run slow
export const composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.5, 0.88)); composer.addPass(new OutputPass());
export let stars;
{ const r = rng(7), n = SMALL ? 500 : 1200, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const v = new THREE.Vector3(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).normalize().multiplyScalar(500 + r() * 300); pos.set([v.x, v.y, v.z], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0x8b93a5, size: 1.4, sizeAttenuation: false, fog: false })); scene.add(stars); }
export function resize() {
  setTop(); const w = stage.clientWidth, h = stage.clientHeight; renderer.setPixelRatio(Q.PR); renderer.setSize(w, h, false); composer.setPixelRatio(Q.PR); composer.setSize(w, h); camera.aspect = w / Math.max(1, h);
  // keep the scene clear of the text panel: shift it right of the panel on wide screens, above it on phones
  const pw = panelEl.getBoundingClientRect().width;
  if (w > 720) camera.setViewOffset(w, h, -Math.round(Math.min(pw + 20, w * 0.45) / 2), 0, w, h); else camera.setViewOffset(w, h, 0, Math.round(h * 0.22), w, h);
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
export function render() { if (Q.bloom) composer.render(); else renderer.render(scene, camera); }
