import { THREE, C, HEX, clamp, smooth, SMALL, REDUCED, FRAG_END, label, dynLabel, line, Sparks, hoop } from '../engine.js?v=ad7d4343';
import { R_FM, V0, A_WS, kOf, INK, SOFT, FAINT, WARM, BLUE, TAU, KL, put, face, at, dashCircle, glassNucleus, plateLabel, _v } from './common.js?v=ad7d4343';

// ================================================================ steps 1-3: the neutron as a wave, through a cloudy glass ball
// The neutron wave is a wide sheet rolling in from the left; its crests are bright ridges (the 2D page's eikonal field:
// phase k x + (k_in - k) L_in - w t along straight chords, amplitude exp(-kappa * rim * L_in), kappa = 0.055 W).
// The nucleus is the glass ball cut by the sheet; the dashed circle on the sheet is its edge (R = 4.8 fm).
// Step 2 sinks the sheet into the real well (Woods-Saxon, 50 MeV deep, drawn as a dip): inside it the crests crowd.
// Step 3 adds the imaginary part: an orange absorbing surface; behind the ball the sheet goes flat and dark (the shadow).
// Step 1 has a ruler at the bottom: one wavelength against the nucleus's 9.6 fm.
const X0 = -34, X1 = 34, Z0 = -17, Z1 = 15, HS = 1.6, DIP = 3.0, OM = 2.2;
export const WCAM = SMALL ? [[0, 22.5, 37.5], [1, -5.5, 0]] : [[-2, 23.5, 34.5], [1.5, -5.6, 0]];
const VS = `uniform float uK; uniform float uKin; uniform float uKap; uniform float uPh; uniform float uR; uniform float uH; uniform float uDip; uniform float uA;
varying float vA; varying vec3 vW; varying vec2 vXZ;
void main(){
  vec3 p = position; float x = p.x, z = p.z;
  float hh = abs(z) < uR ? sqrt(uR * uR - z * z) : 0.0;
  float Lin = hh > 0.0 ? clamp(x + hh, 0.0, 2.0 * hh) : 0.0;
  float rim = hh > 0.0 ? 1.0 + 1.4 * (1.0 - hh / uR) : 1.0;
  float ph = uK * x + (uKin - uK) * Lin - uPh;
  float amp = exp(-uKap * rim * Lin);
  float v = 0.5 + 0.5 * cos(ph); float a = v * v * amp;
  float r = length(vec2(x, z));
  p.y = uH * a - uDip / (1.0 + exp((r - uR) / uA));
  vA = a; vXZ = vec2(x, z);
  vec4 wp = modelMatrix * vec4(p, 1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const FS = `uniform vec3 uCol; uniform float uAbs; uniform float uR; uniform vec4 uBox; varying float vA; varying vec3 vW; varying vec2 vXZ;
void main(){
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW))); if (n.y < 0.0) n = -n;
  float lit = 0.4 + 0.6 * max(dot(n, normalize(vec3(-0.35, 1.0, 0.5))), 0.0);
  vec3 col = vec3(0.012, 0.024, 0.06) * lit + uCol * (0.5 * pow(vA, 1.4)) * (0.45 + 0.55 * lit);
  // faint lines across the sheet, every 1.5 fm: they ride up and over each crest, so the surface's shape reads in depth
  float gz = abs(fract(vXZ.y / 1.5 + 0.5) - 0.5) * 1.5, gw = fwidth(vXZ.y);
  col += vec3(0.16, 0.32, 0.7) * (1.0 - smoothstep(0.0, gw * 1.2, gz)) * (0.22 + 0.5 * vA);
  float r = length(vXZ), band = exp(-pow((r - uR) / 0.75, 2.0)) * uAbs;
  col = mix(col, vec3(1.0, 0.42, 0.09) * 0.75, band * 0.55);
  float f = smoothstep(uBox.x, uBox.x + 8.0, vXZ.x) * smoothstep(uBox.y, uBox.y - 7.0, vXZ.x) * smoothstep(uBox.z, uBox.z + 6.0, vXZ.y) * smoothstep(uBox.w, uBox.w - 3.0, vXZ.y);
  gl_FragColor = vec4(col, f);` + FRAG_END + '}';

export function waveStep(kind) {
  return {
    cam: WCAM,
    build(g, S) {
      this.kind = kind;
      // ---- the wave sheet
      const nx = SMALL ? 200 : 320, nz = SMALL ? 96 : 150, geo = new THREE.PlaneGeometry(X1 - X0, Z1 - Z0, nx, nz);
      geo.rotateX(-Math.PI / 2); geo.translate((X0 + X1) / 2, 0, (Z0 + Z1) / 2);
      this.u = { uK: { value: 1 }, uKin: { value: 1 }, uKap: { value: 0 }, uPh: { value: 0 }, uR: { value: R_FM }, uH: { value: HS }, uDip: { value: 0 }, uA: { value: A_WS },
        uCol: { value: new THREE.Color(C.neutron) }, uAbs: { value: 0 }, uBox: { value: new THREE.Vector4(X0, X1, Z0, Z1) } };
      this.sheet = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VS, fragmentShader: FS, transparent: true, side: THREE.DoubleSide }));
      this.sheet.renderOrder = 1; this.sheet.userData.sheet = true; g.add(this.sheet);
      // ---- the nucleus: glass ball, faint nucleons, its edge as a dashed circle on the sheet
      this.nuc = glassNucleus(R_FM, { bead: 0.46, shell: 0.3, opacity: 0.55 }); g.add(this.nuc);
      this.edge = dashCircle(C.ink, { plane: 'xz', dash: 0.55, gap: 0.4, opacity: 0.9 }).setR(R_FM); this.edge.material.depthTest = false; this.edge.renderOrder = 4; g.add(this.edge);
      this.absRing = hoop(R_FM, 0, C.warm, 0.16, 1.2); this.absRing.material.opacity = 0; this.absRing.material.depthWrite = false; this.absRing.renderOrder = 4; g.add(this.absRing);
      this.sparks = new Sparks(g, 120, 0.12);
      // ---- labels
      const L = (t, o) => { const l = label(t, Object.assign({ size: 0.9 * KL, anchor: 'center', color: SOFT }, o)); l.material.depthTest = false; return l; };
      const P = (t, o) => plateLabel(t, Object.assign({ size: 0.9 * KL }, o));
      const D = (o) => { const l = dynLabel(o); l.material.depthTest = false; return l; };
      g.add(put(L(SMALL ? 'neutron wave →' : 'the neutron wave, moving this way →', { color: BLUE, weight: 600, anchor: 'left' }), SMALL ? -15 : -17.5, 6.2, -9));
      this.lNuc = put(L('nucleus (dashed circle)', { color: INK, weight: 600 }), 0, R_FM + 1.3, 0); g.add(this.lNuc);
      this.lAbs = put(P('absorbing surface', { color: WARM }), 0, R_FM + 1.3, 0); g.add(this.lAbs);
      this.lShadow = put(P('shadow: neutrons lost to reactions', { color: '#d4dbe8' }), SMALL ? 9.5 : 12.5, 1.9, -1.2); g.add(this.lShadow);
      this.lCrowd = put(P('crests crowd inside the well', { color: '#8fbcff' }), 1.5, -1.6, R_FM + 4.6); g.add(this.lCrowd);
      // the well's depth: a little ruler standing in the dip
      this.depth = new THREE.Group(); g.add(this.depth);
      this.dLine = line([[0, 0, 0], [0, -DIP, 0]], C.warm, 0.95); this.dLine.material.depthTest = false; this.dLine.renderOrder = 4;
      this.dTicks = line([[-0.5, 0, 0], [0.5, 0, 0]], C.warm, 0.95); this.dTicks.material.depthTest = false; this.dTicks.renderOrder = 4;
      this.dTicks2 = line([[-0.5, -DIP, 0], [0.5, -DIP, 0]], C.warm, 0.95); this.dTicks2.material.depthTest = false; this.dTicks2.renderOrder = 4;
      this.lDepth = P('well 50 MeV deep', { color: WARM, anchor: 'right', size: 0.85 * KL }); this.lDepth.position.set(-0.7, -DIP * 0.55, 0);
      this.depth.add(this.dLine, this.dTicks, this.dTicks2, this.lDepth); this.depth.position.set(-R_FM - 2.6, 0, 1.5);
      // ---- the readout at the bottom (and, in step 1, a ruler: one wavelength against the nucleus)
      // placed in the camera's view plane through the target: Y is height on screen (world units at the target's distance)
      const one = kind === 1, Y0 = SMALL ? -8.2 : -8.6;
      this.rd = D({ size: 1.0 * KL, anchor: 'center', color: INK, weight: 600 }); this.rd.position.copy(at(WCAM, 0, Y0)); g.add(this.rd);
      this.rd2 = D({ size: 0.82 * KL, anchor: 'center', color: SOFT }); this.rd2.position.copy(at(WCAM, 0, Y0 - (one ? 5.7 : 1.35))); g.add(this.rd2);
      if (one) {
        const rg = (this.ruler = new THREE.Group()); rg.position.copy(at(WCAM, 0, Y0 - 3.0)); face(rg, WCAM); g.add(rg);
        this.RS = SMALL ? 0.42 : 0.6; this.RX = -8.4;
        const bar = (col, y) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.42), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.95, depthWrite: false })); m.geometry.translate(0.5, 0, 0); m.position.set(this.RX, y, 0); m.renderOrder = 5; rg.add(m); return m; };
        this.barW = bar(C.neutron, 0.75); this.barN = bar(0x9aa6bb, -1.45); this.barN.scale.x = 2 * R_FM * this.RS;
        const tick = (x, y) => rg.add(line([[x, y - 0.45, 0], [x, y + 0.45, 0]], C.ink, 0.8));
        tick(this.RX, 0.75); tick(this.RX, -1.45);
        this.lBarW = put(D({ size: 0.86 * KL, anchor: 'left', color: BLUE, weight: 600 }), this.RX, 1.5, 0); rg.add(this.lBarW);
        rg.add(put(label('the nucleus: 9.6 fm across', { size: 0.86 * KL, anchor: 'left', color: SOFT, weight: 600 }), this.RX, -0.7, 0));
        this.more = put(label('→', { size: 0.9, anchor: 'left', color: BLUE, weight: 700 }), 0, 0.75, 0); rg.add(this.more);
        rg.traverse((o) => { if (o.material) { o.material.depthTest = false; o.renderOrder = 6; } });   // it sits below the sheet's level: draw it over
      }
      this.pickables = [this.sheet, this.nuc.glass];
    },
    enter(S) {
      if (kind === 1) { S.to('V', 0); S.to('Wshow', 0); S.to('nucAlpha', 0.25); }
      else if (kind === 2) { S.to('V', V0); S.to('Wshow', 0); S.to('nucAlpha', 0.45); }
      else { S.to('V', V0); S.to('Wshow', 1); S.to('nucAlpha', 0.45); }
    },
    frame(S, dt) {
      const E = S.E, V = S.V || 0, Ws = S.Wshow || 0, W = S.W, k = kOf(E), kin = kOf(E + V), dip = (DIP * V) / V0, u = this.u;
      u.uK.value = k; u.uKin.value = kin; u.uKap.value = 0.055 * W * Ws; u.uPh.value = (OM * S.time) % TAU; u.uDip.value = dip; u.uAbs.value = Ws * clamp(W / 14, 0, 1);
      // the sheet at the nucleus's edge sits at half the well's depth (Woods-Saxon at r = R)
      const yE = -dip * 0.5;
      this.edge.position.y = yE + 0.06; this.absRing.position.y = yE;
      this.absRing.visible = Ws > 0.01; this.absRing.material.opacity = Ws * (0.15 + 0.85 * clamp(W / 14, 0, 1));
      this.nuc.mesh.material.opacity = 0.6; this.nuc.mesh.visible = kind === 1;   // later steps: the glass ball alone, so the crests inside show
      if (dt > 0) this.nuc.jiggle(S.time);
      // reactions at the absorbing surface: orange sparks, more of them the larger W
      if (dt > 0 && Ws > 0.5 && W > 0.01 && Math.random() < dt * 2.0 * W) {
        const a = Math.PI * (0.5 + Math.random()), r = R_FM * (0.95 + 0.1 * Math.random());
        this.sparks.spawn(_v.set(r * Math.cos(a), yE + 0.3, r * Math.sin(a)), new THREE.Vector3(0, 1.1 + Math.random(), 0), C.warm, 0.9, 1.3, 2.0);
      }
      this.sparks.update(dt);
      // labels
      this.lNuc.visible = kind !== 3; this.lAbs.visible = kind === 3; this.lAbs.material.opacity = 0.4 + 0.6 * clamp(W / 7, 0, 1);
      this.lShadow.visible = kind === 3; this.lShadow.material.opacity = smooth(0.3, 3, W);
      this.lCrowd.visible = kind !== 1; this.lCrowd.material.opacity = smooth(5, 40, V);
      this.depth.visible = kind !== 1 && V > 1;
      if (this.depth.visible) { const d = Math.max(dip, 0.02); this.dLine.scale.y = d / DIP; this.dTicks2.position.y = -d + DIP; this.lDepth.position.y = -d * 0.55; this.depth.position.y = 0; }
      const lam = (2 * Math.PI) / k, lamIn = (2 * Math.PI) / kin;
      if (kind === 1) {
        this.rd.set(`wavelength ${lam.toFixed(1)} fm   ·   nucleus ${(2 * R_FM).toFixed(1)} fm across`);
        this.rd2.set(lam > 2 * R_FM ? 'one wavelength is wider than the whole nucleus' : 'one wavelength is shorter than the nucleus is wide');
        const maxL = 17.2, wl = lam * this.RS; this.barW.scale.x = Math.min(wl, maxL); this.more.visible = wl > maxL; this.more.position.x = this.RX + maxL + 0.2;
        this.lBarW.set(`one wavelength: ${lam.toFixed(1)} fm`);
      } else if (kind === 2) {
        this.rd.set(`wavelength ${lam.toFixed(1)} fm outside · ${lamIn.toFixed(1)} fm inside the well`);
        this.rd2.set('the neutron speeds up in the well, so its crests crowd together');
      } else {
        this.rd.set(W > 0.01 ? `absorption W = ${W.toFixed(1)} MeV: the wave shrinks as it crosses` : 'W = 0: no absorption, the shadow fills in');
        this.rd2.set(W > 0.01 ? 'the nucleus partly bends the wave and partly absorbs it' : 'no absorption, no reactions: the wave only bends');
      }
    },
    tip(hit, S) {
      if (!hit) return '';
      if (hit.object === this.nuc.glass) return '<b>The nucleus</b><br>Mass 56 (like iron-56), radius 4.8 fm.' + (kind === 1 ? ' Nothing acts on the wave yet.' : kind === 2 ? ' Its real potential, a 50 MeV well, speeds the wave up inside.' : ' A cloudy glass ball: it partly bends and partly absorbs the wave.');
      const p = this.sheet.worldToLocal(hit.point.clone());
      if (kind === 3 && S.W > 0.5 && p.x > 0 && Math.abs(p.z) < R_FM * 0.9) return '<b>The shadow</b><br>Behind the nucleus the wave is weak: that part of it was absorbed. Those neutrons were lost to reactions.';
      if (Math.hypot(p.x, p.z) < R_FM && kind !== 1) return `<b>Inside the well</b><br>The neutron speeds up: one wavelength here is ${((2 * Math.PI) / kOf(S.E + S.V)).toFixed(1)} fm.`;
      return `<b>The neutron wave</b><br>Bright ridges are its crests, one wavelength (${((2 * Math.PI) / kOf(S.E)).toFixed(1)} fm) apart.`;
    },
  };
}
