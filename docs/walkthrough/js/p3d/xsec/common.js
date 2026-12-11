/* Chapter 2 in 3D (What is a cross section?): the parts the three scenes share. The physics is the 2D chapter's
 * (js/ch/xsec.js): sigma(E) = 5 b of scattering + 50 b of capture at 0.0253 eV falling as 1/v + one single-level
 * resonance at 7 eV (peak 400 b, width 0.4 eV drawn wide). Illustrative, as on the 2D page.
 *
 * The sheet: a thin glass sheet of nuclei lying flat, seen from above. Each nucleus (a tiny red-and-blue cluster) sits
 * in the middle of a glowing disc whose AREA is its cross section sigma (radius = K sqrt(sigma / pi), K = one barn's
 * side). Neutrons rain straight down at random spots: one that lands inside a disc reacts (an orange flash, the disc
 * blinks orange); one that lands between the discs falls on through the glass and fades. The tally of the neutrons that
 * have landed since the energy last changed gives the share that reacted, next to the share of the sheet the discs
 * cover (measured on a fine grid of points): the two agree, which is the point of the step. */
import { THREE, C, HEX, clamp, lerp, smooth, TAU, rng, SMALL, label, dynLabel, glowSprite, line, dashed, setLine, Pool, packNucleons, nucleonMesh, FRAG_END } from '../engine.js?v=c1b389e9';

export const INK = HEX(C.ink), SOFT = HEX(C.soft), FAINT = HEX(C.faint), WARM = HEX(C.warm), BLUE = HEX(C.neutron), COOL = HEX(C.cool);
export const log10 = (x) => Math.log(x) / Math.LN10;
// ---------------------------------------------------------------- the 2D chapter's sigma(E), in barns
export const sig = (E) => { const x = (2 * (E - 7)) / 0.4; return 5 + 50 * Math.sqrt(0.0253 / E) + 400 / (1 + x * x); };
export const sigBg = (E) => 5 + 50 * Math.sqrt(0.0253 / E);   // the same without the resonance
export const L0 = -2.3, L1 = 2;                                  // the slider's range of log10(E / eV)
export const fmtS = (s) => s.toFixed(s < 10 ? 1 : 0) + ' b';
export const fmtE = (E) => (E < 0.1 ? E.toFixed(3) : E < 10 ? E.toFixed(2) : E < 100 ? E.toFixed(1) : E.toFixed(0)) + ' eV';
// a neutron's speed from its kinetic energy (non-relativistic; neutron rest energy 939.565 MeV)
export function fmtV(E) { const v = 2.998e8 * Math.sqrt((2 * E) / 939.565e6); return v < 1000 ? Math.round(v) + ' m/s' : (v / 1000).toFixed(v < 1e4 ? 1 : 0) + ' km/s'; }
export const put = (o, x, y, z = 0) => { o.position.set(x, y, z); return o; };

// ---------------------------------------------------------------- camera-aligned placement
/** the frame of a scene's camera: things placed with at() sit in a plane facing it, so charts read square on */
export function camFrame(cam) {
  const P = new THREE.Vector3(...cam[0]), T = new THREE.Vector3(...cam[1]), back = P.clone().sub(T).normalize();
  const right = new THREE.Vector3(0, 1, 0).cross(back).normalize(), up = back.clone().cross(right);
  return { T, right, up, back, q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, back)) };
}
/** a scene's camera moved along its own screen-up by dy and pulled in (k < 1) or back (k > 1); same direction */
export function zoomCam(cam, k, dy) {
  const F = camFrame(cam), P = new THREE.Vector3(...cam[0]), T = new THREE.Vector3(...cam[1]), d = P.distanceTo(T), T2 = T.clone().addScaledVector(F.up, dy), P2 = T2.clone().addScaledVector(F.back, d * k);
  return [[P2.x, P2.y, P2.z], [T2.x, T2.y, T2.z]];
}
export const at = (F, sx, sy, sd = 0) => F.T.clone().addScaledVector(F.right, sx).addScaledVector(F.up, sy).addScaledVector(F.back, sd);

// ---------------------------------------------------------------- the sheet
export const NX = SMALL ? 5 : 7, NY = SMALL ? 4 : 5, D = 4, SW = NX * D, SD = NY * D;   // nuclei per row / column (as in 2D), spacing
export const K = 0.075 * D;                                     // the side of one barn, in scene units
export const rOf = (s) => Math.min(K * Math.sqrt(s / Math.PI), 0.9 * D);
const HTOP = 12, RATE = 45, NMAX = 220, NHIST = 600, NFL = 30;
// the nuclei: a staggered grid with a little jitter, from the 2D chapter's generator (rng(9))
export const NUC = (() => { const q = rng(9), a = []; for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) a.push([-SW / 2 + D * (i + 0.5 + (j % 2 ? 0.25 : -0.25) + (q() - 0.5) * 0.2), -SD / 2 + D * (j + 0.5 + (q() - 0.5) * 0.2)]); return a; })();
// the falling speed on screen follows the neutron's speed (squeezed: the real one changes 140-fold over the slider)
const vFall = (lgE) => lerp(4.5, 26, clamp((lgE - L0) / (L1 - L0), 0, 1));

// a disc: soft fill, bright rim, optional dashed inner ring (the size without the resonance); clipped to the sheet
const DISC_VS = 'varying vec2 vU; varying vec2 vS; varying vec3 vC; varying float vR; void main(){ vec4 wp = instanceMatrix * vec4(position, 1.0); vS = wp.xz; vU = uv * 2.0 - 1.0; vR = length(instanceMatrix[0].xyz); vC = instanceColor; gl_Position = projectionMatrix * modelViewMatrix * wp; }';
const DISC_FS = 'uniform vec2 uHalf; uniform float uFill; uniform float uEdge; uniform float uGhost; varying vec2 vU; varying vec2 vS; varying vec3 vC; varying float vR; void main(){'
  + ' if (abs(vS.x) > uHalf.x || abs(vS.y) > uHalf.y) discard; float d = length(vU); float aa = fwidth(d) * 1.2; if (d > 1.0 + aa) discard;'
  + ' float w = clamp(uEdge / vR, 0.02, 0.5); float rim = smoothstep(1.0 - w - aa, 1.0 - w, d) * (1.0 - smoothstep(1.0 - aa, 1.0 + aa, d));'
  + ' float ins = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, d); float glow = smoothstep(0.35, 1.0, d) * 0.35;'
  + ' vec3 col = vC * (0.55 + glow) ; float a = ins * (uFill + glow * uFill) ; col = mix(col, vC * 1.25, rim); a = max(a, rim * 0.95);'
  + ' if (uGhost > 0.0 && uGhost < 0.8) { float gw = uEdge * 0.7 / vR; float gd = abs(d - uGhost); float gr = 1.0 - smoothstep(gw, gw + aa, gd); float ang = atan(vU.y, vU.x); float dash = step(0.0, sin(ang * 16.0)); gr *= dash; col = mix(col, vec3(0.92, 0.95, 1.0), gr * 0.85); a = max(a, gr * 0.95); }'
  + ' gl_FragColor = vec4(col, a);' + FRAG_END + '}';

export class Sheet {
  /** opts: { ghost: draw the dashed "without the resonance" ring } */
  constructor(g, opts = {}) {
    this.g = g; this.opts = opts; this.drops = []; this.hist = []; this.hits = 0; this.histE = null; this.rD = -1; this.cover = 0; this.lastSeen = 0;
    this.r = rng(3 + (opts.seed || 0)); this.acc = 0; this.pulse = new Float32Array(NUC.length);
    // the glass sheet: a thin slab with a faint glow and bright edges
    const slab = new THREE.Mesh(new THREE.BoxGeometry(SW, 0.16, SD), new THREE.MeshStandardMaterial({ color: 0x15203a, emissive: C.cool, emissiveIntensity: 0.05, roughness: 0.65, metalness: 0.05, transparent: true, opacity: 0.55, depthWrite: false }));
    slab.position.y = -0.09; slab.renderOrder = 1; g.add(slab); this.slab = slab; slab.userData.sheet = true;
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(slab.geometry), new THREE.LineBasicMaterial({ color: C.cool, transparent: true, opacity: 0.45 }));
    e.position.copy(slab.position); g.add(e);
    // the discs (one draw call)
    const pg = new THREE.PlaneGeometry(2, 2); pg.rotateX(-Math.PI / 2);
    this.uni = { uHalf: { value: new THREE.Vector2(SW / 2, SD / 2) }, uFill: { value: 0.2 }, uEdge: { value: 0.07 }, uGhost: { value: 0 } };
    this.discs = new THREE.InstancedMesh(pg, new THREE.ShaderMaterial({ uniforms: this.uni, vertexShader: DISC_VS, fragmentShader: DISC_FS, transparent: true, depthWrite: false }), NUC.length);
    this.discs.renderOrder = 2; this.discs.userData.disc = true; this.cDisc = new THREE.Color(C.cool); this.cHit = new THREE.Color(C.warm); this._c = new THREE.Color();
    NUC.forEach((_, i) => this.discs.setColorAt(i, this.cDisc)); g.add(this.discs);
    // the nuclei: tiny clusters of 12 nucleons (6 protons, 6 neutrons), about one barn across: one draw call
    const pk = packNucleons(12, 5), ext = pk.R + 0.78, Rn = 0.62 * K, sc = Rn / ext, isP = (i) => i % 2 === 0;
    this.nuc = nucleonMesh(NUC.length * 12, 0.78); this.nuc.userData.nuc = true;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(sc, sc, sc), v = new THREE.Vector3(), col = new THREE.Color(), rr = rng(21);
    NUC.forEach(([x, z], n) => { const qq = new THREE.Quaternion().setFromEuler(new THREE.Euler(rr() * TAU, rr() * TAU, 0)); pk.P.forEach((p, k) => { v.copy(p).applyQuaternion(qq).multiplyScalar(sc).add(new THREE.Vector3(x, Rn + 0.02, z)); this.nuc.setMatrixAt(n * 12 + k, m.compose(v, q, s)); this.nuc.setColorAt(n * 12 + k, col.set(isP(k) ? C.proton : C.neutron)); }); });
    this.nuc.instanceMatrix.needsUpdate = true; g.add(this.nuc);
    // the rain: glowing heads (one draw call) and their streaks (one draw call)
    this.heads = new Pool(g, NMAX, 0.13);
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NMAX * 6), 3).setUsage(THREE.DynamicDrawUsage)); sg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(NMAX * 6), 3).setUsage(THREE.DynamicDrawUsage));
    this.streaks = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); this.streaks.frustumCulled = false; g.add(this.streaks);
    // orange flashes where neutrons react
    this.fl = []; for (let i = 0; i < NFL; i++) { const sp = glowSprite(C.warm, 1, 0); sp.visible = false; sp.renderOrder = 6; g.add(sp); this.fl.push(sp); }
    this.cB = new THREE.Color(C.neutron);
    // the sample grid for "the share of the sheet the discs cover"
    this.grid = []; const gx = SMALL ? 60 : 84, gz = Math.round((gx * SD) / SW); for (let j = 0; j < gz; j++) for (let i = 0; i < gx; i++) this.grid.push([-SW / 2 + (SW * (i + 0.5)) / gx, -SD / 2 + (SD * (j + 0.5)) / gz]);
  }
  /** the disc a point lands in (nearest centre among those it is inside), or -1 */
  inside(x, z) { const r2 = this.rD * this.rD; let best = -1, bd = Infinity; for (let i = 0; i < NUC.length; i++) { const dx = x - NUC[i][0], dz = z - NUC[i][1], d = dx * dx + dz * dz; if (d < r2 && d < bd) { bd = d; best = i; } } return best; }
  reset() { this.hist.length = 0; this.hits = 0; this.histE = null; }
  spawn(S, age, frozen = false) {
    if (this.drops.length >= NMAX) return; const v = vFall(S.lgE);
    this.drops.push({ x: -SW / 2 + 0.15 + (SW - 0.3) * this.r(), z: -SD / 2 + 0.15 + (SD - 0.3) * this.r(), v, t0: S.time - age, tf: HTOP / v, hit: null, counted: frozen });
  }
  frame(S, dt) {
    const E = Math.pow(10, S.lgE), s = sig(E), rD = rOf(s); S.Eshow = E;
    // the discs follow the energy at once
    if (Math.abs(rD - this.rD) > 1e-6) {
      this.rD = rD; const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(rD, 1, rD), p = new THREE.Vector3();
      NUC.forEach(([x, z], i) => this.discs.setMatrixAt(i, m.compose(p.set(x, 0.015 + 0.0015 * i, z), q, sc)));
      this.discs.instanceMatrix.needsUpdate = true; this.discs.computeBoundingSphere();
      let c = 0; for (const [x, z] of this.grid) if (this.inside(x, z) >= 0) c++; this.cover = c / this.grid.length;
      if (this.opts.ghost) this.uni.uGhost.value = rOf(sigBg(E)) / rD;
    }
    // a new energy is a new experiment: restart the tally so the share never lags the slider
    if (this.histE == null || Math.abs(S.lgE - this.histE) > 0.004) {
      this.hist.length = 0; this.hits = 0; this.histE = S.lgE;
      if (dt === 0) { this.drops.length = 0; for (let i = 0; i < 26; i++) this.spawn(S, this.r() * 1.6 * (HTOP / vFall(S.lgE)), true); }
    }
    // a still picture (reduced motion): count 500 neutrons at once, as the 2D page does for a snapshot
    if (dt === 0 && !this.hist.length) for (let i = 0; i < 500; i++) { const h = this.inside(-SW / 2 + SW * this.r(), -SD / 2 + SD * this.r()) >= 0 ? 1 : 0; this.hist.push(h); this.hits += h; }
    // rain
    if (dt > 0) { this.acc += dt * RATE; while (this.acc >= 1) { this.acc--; this.spawn(S, this.acc / RATE); } }
    for (let i = 0; i < this.pulse.length; i++) this.pulse[i] = Math.max(0, this.pulse[i] - dt * 2.2);
    const pos = this.streaks.geometry.attributes.position.array, col = this.streaks.geometry.attributes.color.array; let k = 0, nf = 0;
    this.heads.begin();
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i], a = S.time - d.t0;
      if (a >= d.tf && d.hit === null) {
        const h = this.inside(d.x, d.z); d.hit = h;
        if (!d.counted) { d.counted = true; this.hist.push(h >= 0 ? 1 : 0); if (h >= 0) { this.hits++; this.pulse[h] = 1; } while (this.hist.length > NHIST) this.hits -= this.hist.shift(); }
      }
      const after = a - d.tf;
      if (d.hit !== null && d.hit >= 0) {
        // reacted: an orange flash where it landed
        const f = after / 0.75; if (f > 1) { this.drops.splice(i, 1); continue; }
        if (nf < NFL) { const sp = this.fl[nf++]; sp.visible = true; sp.position.set(d.x, 0.25, d.z); sp.scale.setScalar(0.9 + 2.6 * Math.sqrt(f)); sp.material.opacity = 0.95 * (1 - f) * (1 - f); }
        continue;
      }
      // falling (and, if it missed, on through the glass, fading)
      const y = a < d.tf ? HTOP - d.v * a : -d.v * after, fade = d.hit === null ? smooth(0, 0.15, a) : 1 - smooth(0, 0.7, after);
      if (d.hit !== null && after > 0.7) { this.drops.splice(i, 1); continue; }
      const b = fade * (d.hit === null ? 1 : 0.7); if (b < 0.06) continue;   // never a dark ball: a fading neutron shrinks and dims
      this.heads.add(d.x, y, d.z, C.neutron, d.hit === null ? 1 : 0.35 + 0.5 * fade, 1.7 * Math.max(b, 0.5));
      if (k < NMAX) { const L = clamp(d.v * 0.07, 0.35, 1.6); pos.set([d.x, y, d.z, d.x, y + L, d.z], k * 6); col.set([this.cB.r * b, this.cB.g * b, this.cB.b * b, 0, 0, 0], k * 6); k++; }
    }
    this.heads.end(); for (let i = nf; i < NFL; i++) this.fl[i].visible = false;
    this.streaks.geometry.setDrawRange(0, k * 2); this.streaks.geometry.attributes.position.needsUpdate = this.streaks.geometry.attributes.color.needsUpdate = true;
    // a disc that was hit blinks orange
    for (let i = 0; i < NUC.length; i++) { const p = this.pulse[i]; this.discs.setColorAt(i, p > 0.12 ? this.cHit : this.cDisc); }   // plain orange, then back to blue: a blend or a brightness boost reads as a third, whitish colour
    this.discs.instanceColor.needsUpdate = true;
    return { E, s, rD, n: this.hist.length, share: this.hist.length ? this.hits / this.hist.length : 0, cover: this.cover };
  }
}
/** the big caption under the sheet: the 2D page's readout, word for word */
export function readout(st) {
  const sx = fmtS(st.s);
  if (st.n < 25) return `σ ≈ ${sx} · counting the neutrons…`;
  const p = Math.round(100 * st.share); return `σ ≈ ${sx} · reacted ${p} % · passed through ${100 - p} %`;
}
export const coverLine = (st) => (SMALL ? `the discs cover ${Math.round(100 * st.cover)} % of the sheet` : `the discs cover ${Math.round(100 * st.cover)} % of the sheet` + (st.n >= 25 ? ` · ${st.n} neutrons counted` : ''));

// ---------------------------------------------------------------- the one-barn card
/** a pale tile with the 1-barn black square and, beside it, a nucleus at the same scale */
export function barnCard(g, x, z) {
  const grp = put(new THREE.Group(), x, 0, z); g.add(grp);
  const card = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 1.3), new THREE.MeshStandardMaterial({ color: 0x9aa5bb, roughness: 0.7, emissive: 0x9aa5bb, emissiveIntensity: 0.12 }));
  card.position.y = 0.04; card.userData.barn = true; grp.add(card);
  const sq = new THREE.Mesh(new THREE.PlaneGeometry(K, K), new THREE.MeshBasicMaterial({ color: 0x000000 })); sq.rotation.x = -Math.PI / 2; sq.position.set(0.45, 0.085, 0); grp.add(sq);
  return { grp, card };
}

// ---------------------------------------------------------------- the sigma(E) chart, read square on
/** a flat chart facing the camera: sigma against energy, both on log scales (or a linear close-up). opts:
 *  { w, h, kind: 'log' | 'lin', title } -> { grp, set(lgE), pickable, valAt(localX) } */
export function sigChart(g, F, cx, cy, opts) {
  const { w, h, kind = 'log' } = opts, KL = SMALL ? 1.3 : 1.2;
  const grp = new THREE.Group(); grp.position.copy(at(F, cx, cy)); grp.quaternion.copy(F.q); g.add(grp);
  const pl = 1.75 * KL, pr = 0.7, pb = 1.6 * KL, pt = 1.3 * KL, x0 = -w / 2 + pl, x1 = w / 2 - pr, y0 = -h / 2 + pb, y1 = h / 2 - pt;
  const lin = kind === 'lin', E0 = 5, E1 = 9, S1 = 450;
  const X = lin ? (E) => x0 + ((x1 - x0) * (E - E0)) / (E1 - E0) : (E) => x0 + ((x1 - x0) * (log10(E) - L0)) / (L1 - L0);
  const Y = lin ? (s) => y0 + (y1 - y0) * clamp(s / S1, 0, 1) : (s) => y0 + (y1 - y0) * clamp(log10(s / 4) / log10(125), 0, 1);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: 0x0a1226, transparent: true, opacity: 0.82, depthWrite: false }));
  back.position.z = -0.05; back.renderOrder = 3; grp.add(back);
  grp.add(line([[-w / 2, -h / 2, -0.04], [w / 2, -h / 2, -0.04], [w / 2, h / 2, -0.04], [-w / 2, h / 2, -0.04], [-w / 2, -h / 2, -0.04]], C.line, 0.9));
  // samples: even in log E, plus a fine run across the narrow peak
  const es = [];
  if (lin) for (let i = 0; i <= 400; i++) es.push(E0 + ((E1 - E0) * i) / 400);
  else { for (let i = 0; i <= 320; i++) es.push(Math.pow(10, L0 + ((L1 - L0) * i) / 320)); for (let e = 6; e <= 8; e += 0.01) es.push(e); es.sort((a, b) => a - b); }
  const P = es.map((e) => [X(e), Y(sig(e))]);
  // the fill under the curve and the curve itself (a ribbon, so it is thicker than a hairline)
  const fp = [], fi = []; P.forEach(([x, y], i) => { fp.push(x, y, 0, x, y0, 0); if (i) { const a = 2 * i - 2; fi.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); fg.setIndex(fi);
  const fill = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ color: C.cool, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide })); fill.renderOrder = 4; grp.add(fill);
  grp.add(ribbon(P, 0.075, C.cool));
  // axes, ticks and words
  const ax = [[x0, y0, 0.01], [x1, y0, 0.01], [x0, y0, 0.01], [x0, y1, 0.01]], tk = [];
  const xt = lin ? [[5, '5'], [6, '6'], [7, '7 eV'], [8, '8'], [9, '9']] : [[0.01, '0.01'], [0.1, '0.1'], [1, '1'], [10, '10'], [100, '100 eV']];
  const yt = lin ? [[0, '0'], [200, '200'], [400, '400 b']] : [[10, '10'], [100, '100 b']];
  const LS = 0.74 * KL;
  xt.forEach(([e, t]) => { const x = X(e); tk.push([x, y0, 0.01], [x, y0 - 0.22, 0.01]); grp.add(put(label(t, { size: LS, anchor: 'center', color: SOFT }), x, y0 - 0.62 * KL, 0.02)); });
  yt.forEach(([s, t]) => { const y = Y(s); tk.push([x0 - 0.22, y, 0.01], [x0, y, 0.01]); grp.add(put(label(t, { size: LS, anchor: 'right', color: SOFT }), x0 - 0.3, y, 0.02)); if (s) grp.add(dashed([[x0, y, 0.005], [x1, y, 0.005]], C.faint, 0.2, 0.25, 0.35)); });
  grp.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(ax.concat(tk).map((p) => new THREE.Vector3(...p))), new THREE.LineBasicMaterial({ color: C.soft, transparent: true, opacity: 0.8 })));
  grp.add(put(label(opts.title, { size: 0.86 * KL, anchor: 'left', color: COOL, weight: 600 }), x0 - 0.2, y1 + 0.62 * KL, 0.02));
  grp.add(put(label(lin ? 'neutron energy (eV)' : SMALL ? 'energy (eV)' : opts.ends ? 'energy (eV), log scale' : 'neutron energy (eV), log scale', { size: LS, anchor: 'center', color: FAINT }), (x0 + x1) / 2, y0 - 1.25 * KL, 0.02));
  if (opts.ends) { grp.add(put(label(opts.ends[0], { size: LS, anchor: 'left', color: FAINT, italic: true }), x0, y0 - 1.25 * KL, 0.02)); grp.add(put(label(opts.ends[1], { size: LS, anchor: 'right', color: FAINT, italic: true }), x1, y0 - 1.25 * KL, 0.02)); }
  if (!lin && !SMALL) grp.add(put(label('σ, log scale · illustration', { size: LS, anchor: 'right', color: FAINT }), x1, y1 + 0.62 * KL, 0.02));
  // the chosen energy: an orange dot on the curve, a dashed drop line, and its value
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.2 * KL, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(C.warm).multiplyScalar(1.3) }));
  dot.renderOrder = 6; grp.add(dot); const halo = glowSprite(C.warm, 1.4 * KL, 0.5); halo.renderOrder = 6; grp.add(halo);
  const drop = dashed([[0, 0, 0.02], [0, 1, 0.02]], C.warm, 0.15, 0.12, 0.8); grp.add(drop);
  const val = dynLabel({ size: 0.8 * KL, anchor: 'center', color: WARM, weight: 700 }); val.renderOrder = 7; grp.add(val);
  // an invisible plate over the plot area for hover and click
  const pick = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0 + 0.6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
  put(pick, (x0 + x1) / 2, (y0 + y1) / 2, 0.06); pick.userData.chart = true; grp.add(pick);
  const res = {
    grp, pick, x0, x1, y0, y1, X, Y,
    set(E, s) {
      const inR = lin ? E >= E0 && E <= E1 : true; dot.visible = halo.visible = drop.visible = val.visible = inR; if (!inR) return;
      const x = X(E), y = Y(s); dot.position.set(x, y, 0.05); halo.position.set(x, y, 0.06); setLine(drop, [[x, y0, 0.02], [x, y, 0.02]]);
      val.set(`σ ≈ ${fmtS(s)}`); const vw = val.scale.x / 2, top = y + 0.62 * KL > y1 - 0.35;
      // beside the dot near the top of the chart, or (log chart) on the near side of the narrow peak; above it elsewhere
      const nearPk = !lin && Math.abs(log10(E / 7)) < 0.4 && !top, side = top || nearPk, left = nearPk ? E < 7 : x > (x0 + x1) / 2;
      // close-up: the steep flanks leave no room beside the dot, so the value sits in the empty top corner on the dot's side
      if (lin) { val.position.set(E <= 7 ? x0 + vw + 0.3 : x1 - vw - 0.3, y1 - 0.3, 0.08); return; }
      val.position.set(clamp(side ? (left ? x - vw - 0.4 : x + vw + 0.4) : x, x0 + vw, x1 - vw), top ? y - 0.1 : nearPk ? y + 0.3 : y + 0.62 * KL, 0.08);
    },
    // the energy under a point of the chart (local x), or null
    eAt(lx) { if (lx < x0 || lx > x1) return null; const u = (lx - x0) / (x1 - x0); return lin ? E0 + u * (E1 - E0) : Math.pow(10, L0 + u * (L1 - L0)); },
  };
  return res;
}
/** a polyline in the xy plane drawn as a flat ribbon of width w */
function ribbon(P, w, color) {
  const pos = [], idx = [];
  P.forEach(([x, y], i) => {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)]; let tx = b[0] - a[0], ty = b[1] - a[1]; const L = Math.hypot(tx, ty) || 1; tx /= L; ty /= L;
    pos.push(x - (ty * w) / 2, y + (tx * w) / 2, 0.03, x + (ty * w) / 2, y - (tx * w) / 2, 0.03);
    if (i) { const k = 2 * i - 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.1), side: THREE.DoubleSide })); m.renderOrder = 5; return m;
}

// ---------------------------------------------------------------- hover / tap notes, shared by the three scenes
export function sheetTip(hit, S) {
  if (!hit) return ''; const u = hit.object.userData, E = Math.pow(10, S.lgE), s = sig(E);
  if (u.disc) { const c = NUC[hit.instanceId]; if (!c || Math.hypot(hit.point.x - hit.object.matrixWorld.elements[12] - c[0], hit.point.z - hit.object.matrixWorld.elements[14] - c[1]) > rOf(s)) return ''; }
  if (u.disc) return `<b>One nucleus's target area</b><br>σ ≈ ${fmtS(s)} at ${fmtE(E)}. A neutron that lands inside this disc reacts with the nucleus in its middle; one that lands outside passes by.`;
  if (u.nuc) return '<b>A nucleus</b><br>Its real face is only about one barn. The disc around it is how big it acts for a neutron of this energy.';
  if (u.barn) return `<b>One barn = 10⁻²⁴ cm²</b><br>The small black square. Right now each disc covers about ${s < 10 ? s.toFixed(1) : Math.round(s)} of these squares.`;
  if (u.chart) return '';
  return '';
}
/** hover / click on a chart: the energy under the pointer (snapped to the slider's step), or null */
export function chartE(chart, hit, step) {
  if (!hit || !hit.object.userData.chart || hit.object !== chart.pick) return null;
  const lp = chart.grp.worldToLocal(hit.point.clone()), E = chart.eAt(lp.x); if (E == null) return null;
  return clamp(Math.round(log10(E) / step) * step, L0, L1);
}
