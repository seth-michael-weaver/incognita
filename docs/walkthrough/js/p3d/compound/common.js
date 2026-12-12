/* Chapter 8 in 3D (The compound nucleus): helpers the six scenes share. The physics is in phys.js (the 2D chapter's). */
import { THREE, C, HEX, FRAG_END, SMALL } from '../engine.js?v=1c56e83d';
export * from './phys.js?v=1c56e83d';

export const INK = HEX(C.ink), SOFT = HEX(C.soft), FAINT = HEX(C.faint), WARM = HEX(C.warm), BLUE = HEX(C.neutron), ACC = HEX(C.accent),
  GREEN = HEX(C.fission), COOL = HEX(C.cool), PHOT = HEX(C.photon);
export const put = (o, x, y, z = 0) => { o.position.set(x, y, z); return o; };
export const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _c = new THREE.Color();
const ZAX = new THREE.Vector3(0, 0, 1);
export const K = SMALL ? 1.15 : 1;   // phones: a little extra on small print that the engine's x1.35 does not cover

/** soft round glows as points, many in one draw call: begin(), add(x, y, z, colour, worldSize, brightness)..., end() */
export class Glows {
  constructor(group, n = 200, { depthTest = true } = {}) {
    this.n = n; this.k = 0; this._c = new THREE.Color();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage));
    this.u = { uScale: { value: 400 } };
    const m = new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, depthTest, blending: THREE.AdditiveBlending,
      vertexShader: 'uniform float uScale; attribute vec3 aCol; attribute float aSize; varying vec3 vC; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vC = aCol; gl_PointSize = aSize * uScale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = exp(-d * d * 3.2) * (1.0 - smoothstep(0.75, 1.0, d)); gl_FragColor = vec4(vC * a, 1.0);' + FRAG_END + '}' });
    this.pts = new THREE.Points(g, m); this.pts.frustumCulled = false; this.g = g;
    const sz = new THREE.Vector2();
    this.pts.onBeforeRender = (r, s, cam) => { r.getDrawingBufferSize(sz); this.u.uScale.value = (cam.projectionMatrix.elements[5] * sz.y) / 2; };
    group.add(this.pts);
  }
  begin() { this.k = 0; }
  add(x, y, z, color, size = 1, bright = 1) {
    if (this.k >= this.n || size <= 0 || bright <= 0) return; const k = this.k++, c = this._c.set(color).multiplyScalar(bright);
    this.g.attributes.position.setXYZ(k, x, y, z); this.g.attributes.aCol.setXYZ(k, c.r, c.g, c.b); this.g.attributes.aSize.setX(k, size);
  }
  end() { this.g.setDrawRange(0, this.k); this.g.attributes.position.needsUpdate = this.g.attributes.aCol.needsUpdate = this.g.attributes.aSize.needsUpdate = true; }
}

/** flat bars facing +z, many in one draw call; each solid (fill 1) or an outline only (fill 0), with its own colour and
 *  opacity: begin(), add(x, yBottom, z, width, height, colour, fill, alpha)..., end() */
export class Bars {
  constructor(group, n = 200) {
    this.n = n; this.k = 0; const geo = new THREE.PlaneGeometry(1, 1); geo.translate(0, 0.5, 0);
    this.fill = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aFA', this.fill);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'attribute vec2 aFA; varying vec2 vUv; varying vec2 vFA; varying vec3 vC; void main(){ vUv = uv; vFA = aFA; vC = instanceColor; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vUv; varying vec2 vFA; varying vec3 vC; void main(){ vec2 w = fwidth(vUv) * 1.6; vec2 e = smoothstep(vec2(0.0), w, vUv) * smoothstep(vec2(0.0), w, 1.0 - vUv); float edge = 1.0 - min(e.x, e.y); float a = (vFA.x > 0.5 ? 0.9 : edge) * vFA.y; if (a < 0.003) discard; gl_FragColor = vec4(vC, a);' + FRAG_END + '}' });
    this.m = new THREE.InstancedMesh(geo, m, n); this.m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.m.setColorAt(0, new THREE.Color()); this.m.count = 0; this.m.frustumCulled = false;
    group.add(this.m);
  }
  begin() { this.k = 0; }
  add(x, y, z, w, h, color, fill = 1, alpha = 1, rot = 0) {
    if (this.k >= this.n || w <= 0 || h <= 0.001 || alpha <= 0.003) return; const k = this.k++;
    this.m.setMatrixAt(k, _m.compose(_v.set(x, y, z), rot ? _q.setFromAxisAngle(ZAX, rot) : _q.identity(), _s.set(w, h, 1))); this.m.setColorAt(k, _c.set(color)); this.fill.setXY(k, fill, alpha);
  }
  end() { this.m.count = this.k; this.m.instanceMatrix.needsUpdate = true; this.m.instanceColor.needsUpdate = true; this.fill.needsUpdate = true; }
}

/** thin boxes (rungs, plates) in one draw call, added light: begin(), add(x, y, z, sx, sy, sz, colour, brightness)..., end() */
export class Slabs {
  constructor(group, n = 300, { additive = true, opacity = 1 } = {}) {
    this.n = n; this.k = 0;
    this.m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity, depthWrite: !additive, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }), n);
    this.m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.m.setColorAt(0, new THREE.Color()); this.m.count = 0; this.m.frustumCulled = false; group.add(this.m);
  }
  begin() { this.k = 0; }
  add(x, y, z, sx, sy, sz, color, bright = 1) {
    if (this.k >= this.n || bright <= 0.002) return; const k = this.k++;
    this.m.setMatrixAt(k, _m.compose(_v.set(x, y, z), _q.identity(), _s.set(sx, sy, sz))); this.m.setColorAt(k, _c.set(color).multiplyScalar(bright));
  }
  end() { this.m.count = this.k; this.m.instanceMatrix.needsUpdate = true; this.m.instanceColor.needsUpdate = true; }
}

/** many line segments in one draw call: [[x0,y0,z0],[x1,y1,z1]] pairs */
export function segs(pairs, color = C.soft, opacity = 1) {
  const p = []; pairs.forEach(([a, b]) => p.push(new THREE.Vector3(...a), new THREE.Vector3(...b)));
  return new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(p), new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity }));
}

/** lit instances of one shape (balls, tokens) placed fresh each frame without allocation:
 *  begin(), add(x, y, z, colour, scale, brightness)..., end() */
export class Insts {
  constructor(group, geo, n = 200, mat = null) {
    this.n = n; this.k = 0;
    this.m = new THREE.InstancedMesh(geo, mat || new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, emissive: 0x1a1a1a }), n);
    this.m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.m.setColorAt(0, new THREE.Color()); this.m.count = 0; this.m.frustumCulled = false; group.add(this.m);
  }
  begin() { this.k = 0; }
  add(x, y, z, color, scale = 1, bright = 1) {
    if (this.k >= this.n || scale <= 0.001) return; const k = this.k++;
    this.m.setMatrixAt(k, _m.compose(_v.set(x, y, z), _q.identity(), _s.setScalar(scale))); this.m.setColorAt(k, _c.set(color).multiplyScalar(bright));
  }
  end() { this.m.count = this.k; this.m.instanceMatrix.needsUpdate = true; this.m.instanceColor.needsUpdate = true; }
}
