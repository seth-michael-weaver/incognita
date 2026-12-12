/* Chapter 5 in 3D (the optical model): the 2D chapter's physics (js/ch/omp.js) and the shared pieces of its scenes.
 * Numbers are the 2D page's: a nucleus of mass 56 (like iron-56), radius R = 4.8 fm, a real well V = 50 MeV deep;
 * k = 0.2197 sqrt(E) fm^-1; the schematic transmission coefficient T_l(E, W) and sigma_R = (pi/k^2) sum (2l+1) T_l.
 * The well's Woods-Saxon edge uses the diffuseness of the engine's global neutron potential for A = 56
 * (physics/hf/omp/omprotor.py: a_V = 0.6778 - 1.487e-4 A = 0.67 fm). */
import { THREE, C, HEX, clamp, SMALL, FRAG_END, renderer, camera, fresnelBall, packNucleons, protonSet, nucleonMesh, tr } from '../engine.js?v=1c56e83d';

export const INK = HEX(C.ink), SOFT = HEX(C.soft), FAINT = HEX(C.faint), WARM = HEX(C.warm), BLUE = HEX(C.neutron), COOL = HEX(C.cool);
export const TAU = Math.PI * 2;
// ---------------------------------------------------------------- the 2D chapter's physics
export const R_FM = 4.8, V0 = 50, A_WS = 0.6778 - 1.487e-4 * 56;
export const kOf = (E) => 0.2197 * Math.sqrt(Math.max(E, 1e-4));   // fm^-1, nucleon on A = 56
export function Tl(l, E, W) {
  const k = kOf(E), kr = k * (R_FM + 1.0);
  const edge = 1 / (1 + Math.exp((l + 0.5 - kr) / 0.55));
  const lowE = 1 - Math.exp(-2.2 * Math.sqrt(E));
  const abs = 1 - Math.exp(-W / 2.5);
  return clamp(edge * lowE * abs, 0, 1);
}
export function sigmaR(E, W) { const k = kOf(E); let s = 0; for (let l = 0; l < 40; l++) s += (2 * l + 1) * Tl(l, E, W); return (Math.PI / (k * k)) * s / 100; } // barns

// the volley of step 4 (the 2D chapter's `shots` and `tally`), shared with the chapter's "fire" handler
export const shots = [];
export const tally = { hit: new Array(9).fill(0), tot: new Array(9).fill(0), E: undefined, refireAt: 0 };
export const resetTally = () => { tally.hit.fill(0); tally.tot.fill(0); };

// ---------------------------------------------------------------- small helpers
export const put = (o, x, y, z = 0) => { o.position.set(x, y, z); return o; };
export const _v = new THREE.Vector3(), _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();
/** turn a flat group (built in its x-y plane) parallel to the screen of a camera [[pos], [target]]: read square on */
export function face(o, cam) { const [c, t] = cam, dx = c[0] - t[0], dy = c[1] - t[1], dz = c[2] - t[2]; o.rotation.set(-Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(dx, dz), 0, 'YXZ'); return o; }

/** a point in the plane through a camera's target that faces it: X to the right, Y up on screen (world units there) */
export function at(cam, X, Y) {
  const [c, t] = cam, P = new THREE.Vector3(...c), T = new THREE.Vector3(...t), d = T.clone().sub(P).normalize(), r = new THREE.Vector3().crossVectors(d, new THREE.Vector3(0, 1, 0)).normalize(), u = new THREE.Vector3().crossVectors(r, d);
  return T.addScaledVector(r, X).addScaledVector(u, Y);
}
/** glowing soft dots, one draw call: begin(), add(...) as many as needed, end() */
export class GlowPoints {
  constructor(group, n = 256) {
    this.n = n; this.k = 0; const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 3); this.siz = new Float32Array(n);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aCol', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.siz, 1).setUsage(THREE.DynamicDrawUsage));
    this.u = { uS: { value: 500 } }; this.g = g;
    this.pts = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'uniform float uS; attribute vec3 aCol; attribute float aSize; varying vec3 vC; void main(){ vC = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uS / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = exp(-d * d * 3.5) * (1.0 - smoothstep(0.75, 1.0, d)); gl_FragColor = vec4(vC * a, 1.0);' + FRAG_END + '}' }));
    this.pts.frustumCulled = false; this.pts.renderOrder = 4; group.add(this.pts); g.setDrawRange(0, 0);
  }
  begin() { this.k = 0; }
  add(x, y, z, color, size, bright = 1) {
    if (this.k >= this.n || size <= 0.001 || bright <= 0.002) return; const i = this.k++;
    _c.set(color); this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.col[i * 3] = _c.r * bright; this.col[i * 3 + 1] = _c.g * bright; this.col[i * 3 + 2] = _c.b * bright; this.siz[i] = size;
  }
  end() {
    const a = this.g.attributes; this.g.setDrawRange(0, this.k); a.position.needsUpdate = a.aCol.needsUpdate = a.aSize.needsUpdate = true;
    const h = renderer.domElement.height || 880; this.u.uS.value = h / (2 * Math.tan((camera.fov * Math.PI) / 360));
  }
}

/** instanced small balls whose positions are set each frame (no per-call allocation) */
export class Beads {
  constructor(group, n, r, seg = 12) {
    this.n = n; this.k = 0; this.m = new THREE.InstancedMesh(new THREE.SphereGeometry(r, seg, Math.max(6, seg - 4)), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true }), n);
    this.m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.m.setColorAt(0, _c.set(0)); this.m.count = 0; this.m.frustumCulled = false; group.add(this.m);
  }
  begin() { this.k = 0; }
  add(x, y, z, color, size = 1, bright = 1) {
    if (this.k >= this.n || size <= 0.001) return; _v.set(x, y, z); _s.setScalar(size);
    this.m.setMatrixAt(this.k, _m.compose(_v, _q.identity(), _s)); this.m.setColorAt(this.k, _c.set(color).multiplyScalar(bright)); this.k++;
  }
  end() { this.m.count = this.k; this.m.instanceMatrix.needsUpdate = true; if (this.m.instanceColor) this.m.instanceColor.needsUpdate = true; }
}

/** a dashed circle in a plane (xy: facing +z, or xz: lying flat) whose radius can change; dashes keep their length */
export function dashCircle(color, { plane = 'xy', dash = 0.45, gap = 0.35, opacity = 1, seg = 160 } = {}) {
  const pts = new Float32Array((seg + 1) * 3), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
  const l = new THREE.Line(geo, new THREE.LineDashedMaterial({ color, dashSize: dash, gapSize: gap, transparent: true, opacity, depthWrite: false }));
  let r0 = -1;
  l.setR = (r) => {
    if (Math.abs(r - r0) < 1e-4) return l; r0 = r;
    for (let i = 0; i <= seg; i++) { const a = (i / seg) * TAU, c = r * Math.cos(a), s = r * Math.sin(a); if (plane === 'xy') pts.set([c, s, 0], i * 3); else pts.set([c, 0, s], i * 3); }
    geo.attributes.position.needsUpdate = true; geo.computeBoundingSphere(); l.computeLineDistances(); return l;
  };
  l.setR(1); return l;
}

/** a flat annulus (in its x-y plane) with inner and outer radius set every frame */
export function annulus(color, opacity = 0.85) {
  const u = { uIn: { value: 0 }, uOut: { value: 1 }, uCol: { value: new THREE.Color(color) }, uA: { value: opacity } };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uIn; uniform float uOut; uniform vec3 uCol; uniform float uA; varying vec2 vP; void main(){ float r = length(vP) * uOut; float aa = fwidth(r) * 1.2; float a = smoothstep(uIn - aa, uIn + aa, r) * (1.0 - smoothstep(uOut - aa, uOut, r)); if (a < 0.003) discard; gl_FragColor = vec4(uCol, a * uA);' + FRAG_END + '}' }));
  m.u = u; m.set = (rIn, rOut) => { rOut = Math.max(rOut, 1e-3); u.uIn.value = Math.max(0, rIn); u.uOut.value = rOut; m.scale.set(rOut, rOut, 1); m.visible = rOut > 0.01 && rOut > rIn + 1e-4; return m; };
  return m;
}

/** The target seen head-on, split into partial-wave rings (in its x-y plane, facing +z): a pale plate with ring l shaded
 * from pale (T_l = 0, neutrons pass) to deep blue (T_l = 1, all absorbed): darker = more absorbed, as the text says.
 * Thin dark lines part the rings; the nuclear radius is a dashed circle. Ring l spans l/k .. (l+1)/k fm. */
export function ringDisc(maxR = 10) {
  const u = { uDr: { value: 1 }, uMax: { value: maxR }, uT: { value: new Float32Array(48) }, uDim: { value: new Float32Array(48).fill(1) }, uN: { value: 10 }, uRn: { value: 0 }, uHi: { value: -1 } };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * maxR + 0.4, 2 * maxR + 0.4), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uDr; uniform float uMax; uniform float uT[48]; uniform float uDim[48]; uniform int uN; uniform float uRn; uniform float uHi; varying vec2 vP;
      void main(){
        float r = length(vP), aa = fwidth(r) * 1.3; if (r > uMax + aa) discard;
        float q = r / uDr; int l = int(floor(q)); if (l >= uN) discard; l = min(l, 47);
        float T = uT[l], d = uDim[l];
        vec3 pale = vec3(0.21, 0.27, 0.38), deep = vec3(0.012, 0.035, 0.13);
        vec3 col = mix(pale, deep, T);
        float a = 0.96;
        if (d < 0.5) col = mix(col, vec3(0.075, 0.08, 0.09), 0.8);   // already added: one even grey, so it never reads as a shade of T
        if (float(l) == uHi) col = mix(col, vec3(0.9, 0.62, 0.3), 0.35);
        float f = fract(q), e = (l == 0 ? 1.0 - f : min(f, 1.0 - f)) * uDr;
        float sep = 1.0 - smoothstep(0.03, 0.03 + aa, e);
        col = mix(col, vec3(0.004, 0.008, 0.02), sep * 0.85);
        float ang = atan(vP.y, vP.x);
        float dn = abs(r - uRn), dash = step(0.5, fract(ang * 9.549)) ;
        float halo = 1.0 - smoothstep(0.07, 0.07 + aa, dn), core = (1.0 - smoothstep(0.035, 0.035 + aa, dn)) * dash;
        col = mix(col, vec3(0.0), halo * 0.8 * dash); col = mix(col, vec3(1.0, 0.97, 0.92), core);
        a = max(a, halo * dash);
        a *= 1.0 - smoothstep(uMax - aa, uMax + aa, r);
        gl_FragColor = vec4(col, a);` + FRAG_END + '}' }));
  m.u = u; m.renderOrder = 1;
  /** k in fm^-1, px world units per fm, Ts the T_l list (or a function l -> T), n rings to draw */
  m.setRings = (k, px, n, Tf, rn) => { u.uDr.value = px / k; u.uN.value = Math.min(48, n); for (let l = 0; l < 48; l++) u.uT.value[l] = l < n ? Tf(l) : 0; u.uRn.value = rn; };
  return m;
}

/** the nucleus: a glass shell (glowing rim) with 56 small nucleons inside, 26 protons (red) and 30 neutrons (blue) */
export function glassNucleus(R, { bead = 0.5, shell = 0.32, opacity = 0.6 } = {}) {
  const grp = new THREE.Group(), pack = packNucleons(56, 7), isP = protonSet(pack, 56, 26), f = (R * 0.84) / pack.R;
  const mesh = nucleonMesh(56); mesh.material.transparent = true; mesh.material.opacity = opacity; mesh.renderOrder = 2;
  pack.P.forEach((p, i) => { _v.copy(p).multiplyScalar(f); mesh.setMatrixAt(i, _m.compose(_v, _q.identity(), _s.setScalar(bead))); mesh.setColorAt(i, _c.setHex(isP(i) ? C.proton : C.neutron)); });
  mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
  const glass = fresnelBall(R, C.cool, 2.4, shell); glass.renderOrder = 3;
  grp.add(mesh, glass); grp.mesh = mesh; grp.glass = glass; grp.pack = pack; grp.f = f; grp.bead = bead;
  /** a slow jiggle of the nucleons (t in seconds) */
  grp.jiggle = (t) => {
    pack.P.forEach((p, i) => { _v.copy(p).multiplyScalar(f); _v.x += 0.09 * Math.sin(t * 2.6 + i * 1.7); _v.y += 0.09 * Math.sin(t * 2.2 + i * 2.3); _v.z += 0.09 * Math.sin(t * 2.9 + i * 0.9); mesh.setMatrixAt(i, _m.compose(_v, _q.identity(), _s.setScalar(bead))); });
    mesh.instanceMatrix.needsUpdate = true;
  };
  return grp;
}
/** a fixed label on a soft dark backing, for text that sits over the bright wave sheet (same sizing as engine label) */
export function plateLabel(text, { color = '#b3bccc', size = 0.8, weight = 600, anchor = 'center' } = {}) {
  text = tr(text); if (SMALL) size *= 1.35; const font = `${weight} 88px "IBM Plex Sans", "Segoe UI", system-ui, sans-serif`;
  const cv = document.createElement('canvas'), g = cv.getContext('2d'); g.font = font; const w = Math.ceil(g.measureText(text).width) + 56; cv.width = w; cv.height = 128;
  g.fillStyle = 'rgba(4, 7, 16, 0.72)'; const r = 30; g.beginPath(); g.moveTo(r, 6); g.arcTo(w - 2, 6, w - 2, 122, r); g.arcTo(w - 2, 122, 2, 122, r); g.arcTo(2, 122, 2, 6, r); g.arcTo(2, 6, w - 2, 6, r); g.closePath(); g.fill();
  g.font = font; g.fillStyle = color; g.textBaseline = 'middle'; g.fillText(text, 28, 68);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, fog: false }));
  s.scale.set((size * w) / 128, size, 1); s.center.set(anchor === 'left' ? 0 : anchor === 'right' ? 1 : 0.5, 0.5); s.renderOrder = 7; return s;
}
export const fmt = (x, d) => x.toFixed(d);
export const KL = SMALL ? 1.15 : 1;
