/* Chapter 16 in 3D (time-of-flight measurements): the parts the five scenes share.
 * The physics is the 2D chapter's (js/ch/tof.js), ported line for line: E = (72.3 L[m] / t[us])^2 eV; one isolated
 * resonance (A = 238, E0 = 6.7 eV, Gn = 1.5 meV, Gg = 23.5 meV, g = 1, 9 b potential scattering), single-level shape,
 * Doppler-broadened at room temperature; transmission T = exp(-n sigma), n = 4.8e-6 atoms/b per um; resolution a
 * Gaussian in energy with FWHM 2 E sqrt((dt/t)^2 + (dL/L)^2), dL = 2 cm, applied to the transmission; the dots are a
 * Monte Carlo of the experiment; the fit (step 5) is the same one-number search for the neutron width.
 *
 * The beamline (Beam): a pulsed source (orange block), a glass flight tube whose drawn length grows with L (on a log
 * scale, as in 2D), an optional purple sample slab whose drawn thickness follows the thickness slider (log scale), and
 * a detector. Neutrons (blue, with a streak as long as their speed) cover the drawn tube in a time proportional to L and
 * to 1/speed: the real flight slowed about 1400 times. A neutron caught in the sample flashes yellow there.
 * The chart (Chart): transmission against energy, read square on, with the same lines and dots as the 2D chart. */
import { THREE, C, HEX, clamp, lerp, smooth, TAU, rng, SMALL, REDUCED, label, dynLabel, glowSprite, line, Pool, Photons, RIM_VS, FRAG_END } from '../engine.js?v=1c56e83d';

export const INK = HEX(C.ink), SOFT = HEX(C.soft), FAINT = HEX(C.faint), WARM = HEX(C.warm), BLUE = HEX(C.neutron), COOL = HEX(C.cool), ACC = HEX(C.accent), PURP = HEX(C.alpha), YEL = HEX(C.photon);
export const put = (o, x, y, z = 0) => { o.position.set(x, y, z); return o; };

// ---------------------------------------------------------------- the 2D chapter's physics (unchanged)
export const E0 = 6.7, GN = 0.0015, GG = 0.0235, GT = GN + GG, A = 238, KT = 0.0253, SPOT = 9, NAT = 4.8e-6, DL = 0.02;
export const ELO = 5.9, EHI = 7.5, NG = 641, dE = (EHI - ELO) / (NG - 1);
const s0of = (gn) => 2.608e6 / E0 * ((A + 1) / A) ** 2 * gn / (gn + GG);   // 4 pi lambdabar^2 g Gn/G, barns
export const s0 = s0of(GN);
export const DOP = Math.sqrt(4 * E0 * KT / A);
/** Doppler-broadened cross section on the grid for a neutron width gn (the true one, or a fit's trial) */
export function sigTab(gn) {
  const sp = s0of(gn), gt = gn + GG;
  const cold = [], ext = 160; for (let i = -ext; i < NG + ext; i++) { const e = ELO + i * dE, x = 2 * (e - E0) / gt; cold.push(sp * Math.sqrt(E0 / Math.max(e, 0.1)) / (1 + x * x)); }
  const k = Math.ceil(3 * DOP / dE), w = []; let ws = 0; for (let j = -k; j <= k; j++) { const v = Math.exp(-((j * dE) ** 2) / (DOP * DOP)); w.push(v); ws += v; }
  const out = new Float64Array(NG); for (let i = 0; i < NG; i++) { let s = 0; for (let j = -k; j <= k; j++) s += w[j + k] * cold[clamp(i + ext + j, 0, cold.length - 1)]; out[i] = s / ws + SPOT; }
  return out;
}
export const SIG = sigTab(GN);
export const SMAX = Math.max(...SIG);
export const sigAt = (e, tab = SIG) => { const f = (e - ELO) / dE; if (f <= 0) return tab[0]; if (f >= NG - 1) return tab[NG - 1]; const i = Math.floor(f), u = f - i; return tab[i] * (1 - u) + tab[i + 1] * u; };
/** anywhere (the animated pulse spans 3-30 eV): the grid inside the chart's window, the cold single-level shape outside */
export const sigAny = (e) => (e >= ELO && e <= EHI ? sigAt(e) : s0 * Math.sqrt(E0 / e) / (1 + (2 * (e - E0) / GT) ** 2) + SPOT);
export const tUs = (L, E) => 72.3 * L / Math.sqrt(E);
export const fwhmE = (L, dt, E) => 2 * E * Math.hypot(dt / tUs(L, E), DL / L);
/** the experiment's expected curve: resolution applied to exp(-n sigma) */
export function curve(n, fw, tab = SIG) {
  const T = tab.map((s) => Math.exp(-n * s)), sg = Math.max(fw / 2.3548, 1e-6), k = Math.min(400, Math.ceil(3.5 * sg / dE));
  if (k < 1) return T;
  const w = []; let ws = 0; for (let j = -k; j <= k; j++) { const v = Math.exp(-0.5 * ((j * dE) / sg) ** 2); w.push(v); ws += v; }
  const out = new Float64Array(NG); for (let i = 0; i < NG; i++) { let s = 0; for (let j = -k; j <= k; j++) s += w[j + k] * Math.exp(-n * sigAt(ELO + (i + j) * dE, tab)); out[i] = s / ws; }
  return out;
}

// ---------- the Monte Carlo experiment (one for the chapter, as in 2D)
export const NB = 64;
const r = rng(61);
const nrm = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(TAU * r());
export const mc = { key: '', open: new Float64Array(NB), inn: new Float64Array(NB), cur: null, fw: 0, depth: 0 };
export function shoot(S, k) {
  const L = S.L, dt = S.dt, n = S.thk * NAT;
  for (let i = 0; i < k; i++) {
    const E = (ELO - 0.15) + (EHI - ELO + 0.3) * r(), Lt = L + DL * nrm() * 0.5, t = tUs(Lt, E) + dt * (r() - 0.5);
    const Em = (72.3 * L / t) ** 2, b = Math.floor((Em - ELO) / (EHI - ELO) * NB); if (b < 0 || b >= NB) continue;
    mc.open[b]++; if (r() < Math.exp(-n * sigAt(E))) mc.inn[b]++;
  }
}
/** S.L, S.thk, S.dt from the sliders; a new experiment (fresh counts, the expected curve) when any of them changes */
export function sync(S) {
  const Lv = Number.isFinite(S.Lv) ? clamp(S.Lv, 5, 200) : 50, lgT = Number.isFinite(S.lgT) ? clamp(S.lgT, 0, 3.5) : 1.5, lgDt = Number.isFinite(S.lgDt) ? clamp(S.lgDt, -2, 1) : -1;
  S.L = Lv; S.thk = Math.pow(10, lgT); S.dt = Math.pow(10, lgDt);
  const key = [S.L.toFixed(0), lgT.toFixed(2), lgDt.toFixed(2)].join('|');
  if (key !== mc.key) {
    mc.key = key; mc.open.fill(0); mc.inn.fill(0); mc.fw = fwhmE(S.L, S.dt, E0); mc.cur = curve(S.thk * NAT, mc.fw); shoot(S, 12000);
    let tmin = 1; for (let i = 0; i < NG; i++) tmin = Math.min(tmin, mc.cur[i]); mc.depth = 1 - tmin;
  }
}
/** keep counting while the step is shown (stops at 4000 per bin on average, as in 2D) */
export function count(S, dt) { if (dt > 0) { let tot = 0; for (let b = 0; b < NB; b++) tot += mc.open[b]; if (tot < NB * 4000) shoot(S, 900); } }

/** misfit of a curve against the simulated counts: chi-square per point (about 1 = as close as the counting noise allows) */
export function chi2(cur) {
  let s = 0, n = 0;
  for (let b = 0; b < NB; b++) { if (mc.open[b] < 20) continue; const t = mc.inn[b] / mc.open[b], e = ELO + (b + 0.5) * (EHI - ELO) / NB, er2 = Math.max(t * (1 - t), 1e-4) / mc.open[b];
    const f = clamp((e - ELO) / dE, 0, NG - 1.001), i = Math.floor(f), m = cur[i] * (1 - (f - i)) + cur[i + 1] * (f - i); s += (t - m) ** 2 / er2; n++; }
  return n ? s / n : 0;
}
// ---------- the fit (step 5): a one-number search for the neutron width, starting nearly four times too large
export const fit = { key: '', x: 0, step: 0, dir: -1, tried: false, chi: 0, cur: null, done: false, T: 0, n: 0 };
export function fitTick(S) {
  const n = S.thk * NAT, make = (x) => curve(n, mc.fw, sigTab(Math.exp(x)));
  if (fit.key !== mc.key) { fit.key = mc.key; fit.x = Math.log(3.7 * GN); fit.step = Math.LN2; fit.dir = -1; fit.tried = false; fit.done = false; fit.cur = make(fit.x); fit.chi = chi2(fit.cur); fit.n++; return; }
  if (fit.done) { fit.chi = chi2(fit.cur); return; }
  fit.chi = chi2(fit.cur);                                 // the counts keep growing: re-score the current guess
  const xc = fit.x + fit.dir * fit.step, cc = make(xc), cchi = chi2(cc);
  if (cchi < fit.chi) { fit.x = xc; fit.cur = cc; fit.chi = cchi; fit.tried = false; fit.n++; }
  else if (!fit.tried) { fit.dir = -fit.dir; fit.tried = true; }
  else { fit.step /= 2; fit.tried = false; if (fit.step < 0.015) fit.done = true; }
}

// ---------- the beamline animation's clock (as in 2D): TA seconds per metre at 6.7 eV, the real flight slowed SLOW times
export const TA = 2.0 / 50, SLOW = TA / (72.3 / Math.sqrt(E0) * 1e-6), EF0 = 3, EF1 = 30;
export const tA = (L, E) => TA * L * Math.sqrt(E0 / E);
export const fmtUs = (t) => (t >= 1000 ? `${(t / 1000).toFixed(2)} ms` : `${t.toFixed(0)} µs`);
export const meV = (v) => (v >= 0.1 ? `${v.toFixed(2)} eV` : `${(1000 * v).toFixed(v < 0.002 ? 1 : 0)} meV`);

// ---------------------------------------------------------------- shapes
/** glass: a rim that glows (fresnel), nothing in the middle, so the neutrons inside stay clear */
function glassMat(color, k = 0.55, power = 2.2) {
  return new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color(color) }, k: { value: k }, p: { value: power } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: RIM_VS,
    fragmentShader: 'uniform vec3 c; uniform float k; uniform float p; varying vec3 vN; varying vec3 vV; varying float vY; void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), p); gl_FragColor = vec4(c * (0.06 + 1.1 * f) * k, 1.0);' + FRAG_END + '}' });
}
/** a curve in the xy plane drawn as a flat ribbon (thicker than a hairline), optionally dashed; set() moves it in place */
export class Ribbon {
  constructor(g, n, w, color, { opacity = 1, dash = 0, gap = 0, z = 0.04, bright = 1.1, order = 5 } = {}) {
    this.n = n; this.w = w; this.dash = dash; this.gap = gap; this.z = z;
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage));
    const idx = new Uint16Array((n - 1) * 6); for (let i = 0; i < n - 1; i++) { const k = 2 * i; idx.set([k, k + 1, k + 2, k + 1, k + 3, k + 2], i * 6); }
    geo.setIndex(new THREE.BufferAttribute(idx, 1)); this.idx = idx; this.geo = geo;
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(bright), transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; g.add(this.mesh);
  }
  set(xs, ys) {
    const p = this.geo.attributes.position.array, n = this.n, w = this.w / 2; let s = 0, on = 0;
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); let tx = xs[b] - xs[a], ty = ys[b] - ys[a]; const L = Math.hypot(tx, ty) || 1; tx /= L; ty /= L;
      p[i * 6] = xs[i] - ty * w; p[i * 6 + 1] = ys[i] + tx * w; p[i * 6 + 2] = this.z; p[i * 6 + 3] = xs[i] + ty * w; p[i * 6 + 4] = ys[i] - tx * w; p[i * 6 + 5] = this.z;
    }
    this.geo.attributes.position.needsUpdate = true;
    if (this.dash > 0) {   // dashes: keep the quads whose middle falls in a dash
      const per = this.dash + this.gap; let k = 0;
      for (let i = 0; i < n - 1; i++) { const sl = Math.hypot(xs[i + 1] - xs[i], ys[i + 1] - ys[i]); if ((s + sl / 2) % per < this.dash) { const q = 2 * i; this.idx.set([q, q + 1, q + 2, q + 1, q + 3, q + 2], k * 6); k++; } s += sl; }
      this.geo.index.needsUpdate = true; this.geo.setDrawRange(0, k * 6); on = k;
    }
    return on;
  }
}

// ---------------------------------------------------------------- the beamline
const NFL = 7, NMAX = 60;
export class Beam {
  /** opts: { y, xs (the source's x), lenMin, lenMax (drawn tube length at 5 m and 200 m), R (tube radius), sample, labels } */
  constructor(g, o = {}) {
    Object.assign(this, { y: 0, xs: -13, lenMin: 12, lenMax: 28, R: 0.9, sample: true, seed: 62 }, o);
    const R = this.R, y = this.y;
    this.g = g; this.r = rng(this.seed); this.fly = []; this.arrivals = []; this.pulseT = -1e9; this.hitT = -9; this.pulseN = 0; this.onArrive = null;
    // the tube: glass, with steel flanges along it
    this.tube = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 1, 48, 1, true), glassMat(0x6f95e8, 0.6)); this.tube.rotation.z = Math.PI / 2; this.tube.position.y = y; this.tube.userData.kind = 'tube'; g.add(this.tube);
    this.core = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.97, R * 0.97, 1, 32, 1, true), new THREE.MeshBasicMaterial({ color: 0x0a1430, transparent: true, opacity: 0.35, side: THREE.BackSide, depthWrite: false })); this.core.rotation.z = Math.PI / 2; this.core.position.y = y; g.add(this.core);
    this.fl = new THREE.InstancedMesh(new THREE.TorusGeometry(R + 0.03, 0.07, 8, 48), new THREE.MeshStandardMaterial({ color: 0x8796b3, metalness: 0.6, roughness: 0.35, emissive: C.cool, emissiveIntensity: 0.12 }), NFL); g.add(this.fl);
    // the source: a target block that flashes with each pulse
    this.src = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.5, 2.5), new THREE.MeshStandardMaterial({ color: C.warm, emissive: C.warm, emissiveIntensity: 0.45, roughness: 0.45, metalness: 0.1 }));
    put(this.src, this.xs, y); this.src.userData.kind = 'src'; g.add(this.src);
    this.srcGlow = put(glowSprite(C.warm, 6, 0.3), this.xs + 0.3, y, 0.3); g.add(this.srcGlow);
    // the detector
    this.det = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.8, 2.8), new THREE.MeshStandardMaterial({ color: C.accent, emissive: C.accent, emissiveIntensity: 0.35, roughness: 0.4, metalness: 0.2 }));
    this.det.position.y = y; this.det.userData.kind = 'det'; g.add(this.det);
    this.detGlow = glowSprite(C.accent, 5.5, 0.2); g.add(this.detGlow);
    // the sample: a purple slab across the beam, its drawn thickness following the slider
    if (this.sample) {
      const bg = new THREE.BoxGeometry(1, 1, 1);
      this.smp = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ color: C.alpha, emissive: C.alpha, emissiveIntensity: 0.35, roughness: 0.3, metalness: 0.1, transparent: true, opacity: 0.72, depthWrite: false }));
      this.smp.userData.kind = 'smp'; this.smp.renderOrder = 2; g.add(this.smp);
      this.smpE = new THREE.LineSegments(new THREE.EdgesGeometry(bg), new THREE.LineBasicMaterial({ color: 0xd9b3ff, transparent: true, opacity: 0.8 })); g.add(this.smpE);
      this.lSmp = dynLabel({ size: 0.82, anchor: 'center', color: PURP, weight: 600 }); g.add(this.lSmp);
    }
    // the neutrons: balls with a streak as long as their speed (one draw call each)
    this.balls = new Pool(g, NMAX, 0.2);
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NMAX * 6), 3).setUsage(THREE.DynamicDrawUsage)); tg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(NMAX * 6), 3).setUsage(THREE.DynamicDrawUsage));
    this.trail = new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); this.trail.frustumCulled = false; g.add(this.trail);
    // catches: a yellow flash and two photons
    this.flash = Array.from({ length: 8 }, () => { const s = glowSprite(C.photon, 2.2, 0); s.visible = false; g.add(s); return s; });
    this.ph = new Photons(g, 24, C.photon);
    // words
    this.lSrc = put(label(SMALL ? 'source' : 'pulsed source', { size: 0.85, anchor: 'center', color: WARM, weight: 600 }), this.xs, y - R - 1.25, 0.6); g.add(this.lSrc);
    this.lDet = label('detector', { size: 0.85, anchor: 'center', color: ACC, weight: 600 }); g.add(this.lDet);
    this.pickables = [this.src, this.det, this.tube]; if (this.smp) this.pickables.push(this.smp);
    this.geoKey = '';
  }
  len(L) { return lerp(this.lenMin, this.lenMax, clamp(Math.log(L / 5) / Math.log(40), 0, 1)); }
  /** where things are for flight path L and sample thickness (log10 um) lgT */
  lay(L, lgT) {
    const len = this.len(L), xd = this.xs + len, x0 = this.xs + 0.55, x1 = xd - 0.45, xsm = this.xs + Math.min(len * 0.22, 5.2), sw = 0.16 + 0.42 * clamp(lgT, 0, 3.5);
    return { len, xd, x0, x1, xsm, sw };
  }
  reset() { this.fly.length = 0; this.arrivals.length = 0; this.pulseT = -1e9; this.ph.clear(); this.flash.forEach((s) => (s.visible = false)); }
  update(S, dt) {
    const L = S.L, P = this.lay(L, S.lgT), y = this.y, R = this.R, now = S.time, r = this.r;
    this.P = P;
    // ---- placement (cheap; only when L or the thickness changed)
    const gk = L.toFixed(0) + '|' + (S.lgT || 0).toFixed(2);
    if (gk !== this.geoKey) {
      this.geoKey = gk;
      const tl = P.xd - 0.4 - (this.xs + 0.45); this.tube.scale.y = this.core.scale.y = tl; this.tube.position.x = this.core.position.x = this.xs + 0.45 + tl / 2;
      const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2), s1 = new THREE.Vector3(1, 1, 1);
      for (let i = 0; i < NFL; i++) { const x = this.xs + 0.5 + (tl * i) / (NFL - 1); this.fl.setMatrixAt(i, m.compose(new THREE.Vector3(x, y, 0), q, s1)); } this.fl.instanceMatrix.needsUpdate = true;
      put(this.det, P.xd, y); put(this.detGlow, P.xd - 0.3, y, 0.3); put(this.lDet, P.xd, y - R - 1.25, 0.6);
      if (this.smp) { this.smp.scale.set(P.sw, 2 * R + 0.5, 2 * R + 0.5); put(this.smp, P.xsm, y); this.smpE.scale.copy(this.smp.scale); put(this.smpE, P.xsm, y); }
    }
    if (this.lSmp) { this.lSmp.set(`sample · ${S.thk.toFixed(0)} µm`); put(this.lSmp, P.xsm, y + R + 1.0, 0.6); }
    // ---- a new pulse when the slowest of the last one has had time to arrive (the 2D rule)
    const still = !(dt > 0);
    if (this.pulseT < -1e8 || (!still && now - this.pulseT > tA(L, EF0) + 1.0)) {
      this.pulseT = now; this.pulseN++;
      // with reduced motion: one pulse, shown part-way down the tube
      const t0 = still ? now - 0.5 * tA(L, E0) : now;
      // energies as in 2D (3 to 30 eV, extra ones in the chart's window); with a sample in, a few more right at the
      // resonance, so its catches (the flashes the text points to) are seen without waiting minutes. Each neutron is still
      // caught with the true probability exp(-n sigma), so a thin sample still lets most of them through.
      const nBase = SMALL ? 12 : 18, nAll = nBase + (this.sample ? (SMALL ? 5 : 8) : 0);
      for (let i = 0; i < nAll; i++) {
        const E = i >= nBase ? E0 + 0.08 * (2 * r() - 1) : r() < 0.4 ? ELO + (EHI - ELO) * r() : EF0 * Math.pow(EF1 / EF0, r()), a = r() * TAU, rr = Math.sqrt(r()) * R * 0.6;
        this.fly.push({ E, oy: rr * Math.sin(a), oz: rr * Math.cos(a), t0, dead: false, abs: false, chk: false });
      }
      while (this.fly.length > NMAX) this.fly.shift();
    }
    const pA = now - this.pulseT;
    this.srcGlow.material.opacity = still ? 0.45 : 0.25 + 0.65 * Math.max(0, 1 - pA / 0.35);
    this.src.material.emissiveIntensity = still ? 0.5 : 0.4 + 0.8 * Math.max(0, 1 - pA / 0.35);
    // ---- the flight
    this.balls.begin(); const tp = this.trail.geometry.attributes.position.array, tc = this.trail.geometry.attributes.color.array; let k = 0, nf = 0;
    const cb = new THREE.Color(C.neutron);
    for (const f of this.fly) {
      if (f.dead) continue; const a = now - f.t0; if (a < 0) continue;
      const span = P.x1 - P.x0, ta = tA(L, f.E), x = P.x0 + span * a / ta;
      if (this.sample && !f.abs && !f.chk && x >= P.xsm) {
        f.chk = true; const tau = S.thk * NAT * sigAny(f.E);
        if (r() > Math.exp(-tau)) {
          // caught: where in the sample, front to back (exponential fall-off, given that it was caught)
          const u = r(), fr = tau < 1e-6 ? u : -Math.log(1 - u * (1 - Math.exp(-tau))) / tau;
          f.abs = true; f.frac = clamp(fr, 0, 1); f.ax = P.xsm - P.sw / 2 + f.frac * P.sw; f.at = now;
          if (!still) { const p0 = new THREE.Vector3(f.ax, y + f.oy, f.oz); for (let j = 0; j < 2; j++) { const an = r() * TAU, dir = new THREE.Vector3(0.25 * (r() - 0.5), Math.cos(an), Math.sin(an)); this.ph.spawn(p0, dir, { speed: 4.5, life: 0.9, len: 1.1, amp: 0.16 }); } }
          if (this.onCatch) this.onCatch(f);
        }
      }
      if (f.abs) { const q = now - f.at; if (!still && q > 0.8) { f.dead = true; continue; } if (nf < this.flash.length) { const s = this.flash[nf++]; s.visible = true; put(s, f.ax, y + f.oy, f.oz); s.scale.setScalar(0.8 + 2.6 * q); s.material.opacity = still ? 0.6 : 0.85 * (1 - q / 0.8); } continue; }
      if (x >= P.x1) { f.dead = true; if (!still) { this.hitT = now; const ar = { E: f.E, t: tUs(L, f.E), at: now }; this.arrivals.push(ar); while (this.arrivals.length > 40) this.arrivals.shift(); if (this.onArrive) this.onArrive(ar); } continue; }
      this.balls.add(x, y + f.oy, f.oz, C.neutron, 1, 1.5);
      if (k < NMAX) {
        const tl = Math.min(3, Math.max(0.3, (span / ta) * 0.16)), xt = Math.max(P.x0, x - tl);
        tp.set([x, y + f.oy, f.oz, xt, y + f.oy, f.oz], k * 6); tc.set([cb.r * 1.3, cb.g * 1.3, cb.b * 1.3, 0, 0, 0], k * 6); k++;
      }
    }
    for (let i = nf; i < this.flash.length; i++) this.flash[i].visible = false;
    this.balls.end(); this.trail.geometry.setDrawRange(0, k * 2); this.trail.geometry.attributes.position.needsUpdate = this.trail.geometry.attributes.color.needsUpdate = true;
    this.fly = this.fly.filter((f) => !f.dead || false);
    this.ph.update(still ? 0 : dt);
    this.detGlow.material.opacity = 0.18 + 0.55 * Math.max(0, 1 - (now - this.hitT) / 0.4);
  }
  tip(o, S) {
    const u = o.userData.kind, L = S.L;
    if (u === 'src') return `<b>The pulsed source</b><br>A short burst of neutrons with all sorts of energies leaves here at once; the clock starts.`;
    if (u === 'det') return `<b>The detector</b><br>${L.toFixed(0)} m from the source. It notes when each neutron arrives; the time gives the energy.`;
    if (u === 'smp') return `<b>The sample, ${S.thk.toFixed(0)} µm thick</b><br>Its nuclei have a resonance near ${E0} eV: neutrons with about that energy are caught (yellow flashes).`;
    if (u === 'tube') return `<b>The flight tube, ${L.toFixed(0)} m</b><br>Empty, so nothing slows the neutrons: a ${E0} eV neutron takes ${fmtUs(tUs(L, E0))}.`;
    return '';
  }
}

// ---------------------------------------------------------------- the chart: transmission against energy
const TOP = 1.3;   // the chart reads 0..1; the room above 1 holds the legend
export class Chart {
  /** o: { x0, x1, y0 (T = 0), y1 (top), fit, legend: [[kind, color, text], ...] } */
  constructor(g, o) {
    Object.assign(this, o); const { x0, x1, y0, y1 } = this, LS = 0.8;
    this.g = g; this.key = ''; this.xs = new Float32Array(321); this.ys = new Float32Array(321);
    const X = (this.X = (e) => x0 + ((x1 - x0) * (e - ELO)) / (EHI - ELO)), Y = (this.Y = (t) => y0 + ((y1 - y0) * t) / TOP);
    for (let i = 0; i < 321; i++) this.xs[i] = X(ELO + 2 * i * dE);
    // the board, the frame, the axes
    const pad = 0.6, back = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0 + 2 * pad, y1 - y0 + 2 * pad), new THREE.MeshBasicMaterial({ color: 0x0a1226, transparent: true, opacity: 0.78, depthWrite: false }));
    put(back, (x0 + x1) / 2, (y0 + y1) / 2, -0.06); back.renderOrder = 1; g.add(back);
    g.add(line([[x0 - pad, y0 - pad, -0.05], [x1 + pad, y0 - pad, -0.05], [x1 + pad, y1 + pad, -0.05], [x0 - pad, y1 + pad, -0.05], [x0 - pad, y0 - pad, -0.05]], C.line, 0.9));
    const ax = [[x0, y0], [x1, y0], [x0, y0], [x0, Y(1.08)]], tk = [];
    [6, 6.5, 7, 7.5].forEach((e) => { tk.push([X(e), y0], [X(e), y0 - 0.25]); g.add(put(label(`${e}`, { size: LS, anchor: 'center', color: SOFT }), X(e), y0 - 0.8, 0.02)); });
    [[0, '0'], [0.5, '0.5'], [1, '1']].forEach(([t, s]) => { tk.push([x0 - 0.25, Y(t)], [x0, Y(t)]); g.add(put(label(s, { size: LS, anchor: 'right', color: SOFT }), x0 - 0.35, Y(t), 0.02)); });
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(ax.concat(tk).map(([a, b]) => new THREE.Vector3(a, b, 0.01))), new THREE.LineBasicMaterial({ color: C.soft, transparent: true, opacity: 0.8 })));
    g.add(dashedLine([[x0, Y(1), 0.01], [x1, Y(1), 0.01]], C.faint, 0.25, 0.25, 0.6));
    g.add(put(label('transmission', { size: LS, anchor: 'left', color: SOFT, weight: 600 }), x0 - 0.3, y1 + 1.15, 0.02));
    g.add(put(label('neutron energy (eV) →', { size: LS, anchor: 'right', color: SOFT }), x1, y0 - 1.9, 0.02));
    // the share removed (between 1 and the expected curve), faint
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(321 * 6), 3).setUsage(THREE.DynamicDrawUsage));
    const fi = new Uint16Array(320 * 6); for (let i = 0; i < 320; i++) { const k = 2 * i; fi.set([k, k + 1, k + 2, k + 1, k + 3, k + 2], i * 6); } fg.setIndex(new THREE.BufferAttribute(fi, 1));
    this.fill = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ color: C.accent, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false })); this.fill.frustumCulled = false; this.fill.renderOrder = 2; g.add(this.fill);
    // the cross section's shape (dashed purple), the expected measurement (solid), the fit (blue)
    this.shape = new Ribbon(g, 321, 0.075, C.alpha, { dash: 0.42, gap: 0.3, z: 0.09, opacity: 0.95, order: 6 });
    this.exp = new Ribbon(g, 321, 0.13, C.accent, { z: 0.05, bright: 1.15 });
    if (this.fit) { this.fitR = new Ribbon(g, 321, 0.12, C.cool, { z: 0.07, bright: 1.1, order: 6 }); this.ghosts = Array.from({ length: 5 }, () => { const gr = new Ribbon(g, 321, 0.07, C.cool, { z: 0, opacity: 0, bright: 0.9, order: 4 }); gr.mesh.visible = false; gr.age = 9; return gr; }); this.gi = 0; this.fitN = -1; }
    // the counts: dots with error bars
    this.dots = new Pool(g, NB, 0.13); this.dots.m.renderOrder = 7;
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NB * 6), 3).setUsage(THREE.DynamicDrawUsage));
    this.err = new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: C.ink, transparent: true, opacity: 0.45 })); this.err.frustumCulled = false; g.add(this.err);
    // arrivals: a short blue tick on the energy axis for each neutron that reaches the detector inside the chart's window
    const ag = new THREE.BufferGeometry(); ag.setAttribute('position', new THREE.BufferAttribute(new Float32Array(24 * 6), 3).setUsage(THREE.DynamicDrawUsage)); ag.setAttribute('color', new THREE.BufferAttribute(new Float32Array(24 * 6), 3).setUsage(THREE.DynamicDrawUsage));
    this.arr = new THREE.LineSegments(ag, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); this.arr.frustumCulled = false; g.add(this.arr);
    // the legend, in the room above 1
    const lg = this.legend || [], cw = (x1 - x0) / 2;
    lg.forEach(([kind, color, text], i) => {
      const lx = x0 + 0.4 + (i % 2) * cw, ly = Y(1.08) + 0.75 + (i < 2 ? 1.05 : 0) - 0.15;
      if (kind === 'dot') g.add(put(new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 9), new THREE.MeshBasicMaterial({ color: C.ink })), lx + 0.6, ly, 0.05));
      else if (kind === 'dash') { const rb = new Ribbon(g, 13, 0.075, color, { dash: 0.36, gap: 0.25, opacity: 0.9 }), xs = [], ys = []; for (let j = 0; j < 13; j++) { xs.push(lx + (1.25 * j) / 12); ys.push(ly); } rb.set(xs, ys); }
      else { const rb = new Ribbon(g, 2, kind === 'fit' ? 0.12 : 0.13, color, { bright: 1.1 }); rb.set([lx, lx + 1.25], [ly, ly]); }
      g.add(put(label(text, { size: SMALL ? 0.68 : 0.78, anchor: 'left', color: HEX(color) }), lx + 1.55, ly, 0.05));
    });
    // an invisible sheet over the plot, for hovering
    this.hit = put(new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, Y(1.1) - y0), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false })), (x0 + x1) / 2, (Y(1.1) + y0) / 2, 0.1);
    this.hit.userData.kind = 'chart'; g.add(this.hit);
  }
  /** the expected curve and the shape (when the experiment changed), the counts (every frame), arrivals (from a Beam) */
  update(S, dt, arrivals) {
    const Y = this.Y, xs = this.xs, ys = this.ys;
    if (mc.key !== this.key && mc.cur) {
      this.key = mc.key; const cur = mc.cur, depth = mc.depth;
      for (let i = 0; i < 321; i++) ys[i] = Y(1 - (depth * (SIG[2 * i] - SPOT)) / (SMAX - SPOT));
      this.shape.set(xs, ys);
      for (let i = 0; i < 321; i++) ys[i] = Y(cur[2 * i]);
      this.exp.set(xs, ys);
      const fp = this.fill.geometry.attributes.position.array, y1 = Y(1); for (let i = 0; i < 321; i++) fp.set([xs[i], y1, 0.02, xs[i], ys[i], 0.02], i * 6); this.fill.geometry.attributes.position.needsUpdate = true;
    }
    // the counts
    this.dots.begin(); const ep = this.err.geometry.attributes.position.array; let k = 0;
    for (let b = 0; b < NB; b++) {
      if (mc.open[b] < 20) continue; const t = mc.inn[b] / mc.open[b], e = ELO + (b + 0.5) * (EHI - ELO) / NB, er = Math.sqrt(Math.max(t * (1 - t), 1e-4) / mc.open[b]), x = this.X(e);
      this.dots.add(x, Y(t), 0.09, C.ink, 1, 1.05); ep.set([x, Y(Math.max(0, t - er)), 0.08, x, Y(t + er), 0.08], k * 6); k++;
    }
    this.dots.end(); this.err.geometry.setDrawRange(0, k * 2); this.err.geometry.attributes.position.needsUpdate = true;
    // arrivals in the window
    const ap = this.arr.geometry.attributes.position.array, ac = this.arr.geometry.attributes.color.array, cb = new THREE.Color(C.neutron); let n = 0;
    if (arrivals) for (let i = arrivals.length - 1; i >= 0 && n < 24; i--) {
      const a = arrivals[i], q = S.time - a.at; if (q > 1.5 || q < 0 || a.E < ELO || a.E > EHI) continue; const x = this.X(a.E), f = 0.75 * (1 - q / 1.5);
      ap.set([x, this.y0, 0.015, x, this.y0 + 1.3, 0.015], n * 6); ac.set([cb.r * f * 1.6, cb.g * f * 1.6, cb.b * f * 1.6, 0, 0, 0], n * 6); n++;
    }
    this.arr.geometry.setDrawRange(0, n * 2); this.arr.geometry.attributes.position.needsUpdate = this.arr.geometry.attributes.color.needsUpdate = true;
  }
  /** step 5: the fit's current guess; each accepted change leaves a faint copy that sinks back and fades */
  setFit(cur, n, dt) {
    if (!this.fitR) return; const Y = this.Y, ys = this.ys;
    if (cur && n !== this.fitN) {
      if (this.fitN >= 0 && this.lastFit && !REDUCED) { const gr = this.ghosts[this.gi++ % this.ghosts.length]; gr.set(this.xs, this.lastFit); gr.age = 0; gr.mesh.visible = true; }
      this.fitN = n; for (let i = 0; i < 321; i++) ys[i] = Y(cur[2 * i]); this.fitR.set(this.xs, ys); this.lastFit = Float32Array.from(ys);
    }
    this.fitR.mesh.visible = !!cur;
    for (const gr of this.ghosts) { if (!gr.mesh.visible) continue; gr.age += dt; const u = gr.age / 2.4; if (u >= 1) { gr.mesh.visible = false; continue; } gr.mesh.position.z = -0.1 - 3.2 * smooth(0, 1, u); gr.mesh.material.opacity = 0.55 * (1 - u); }
  }
  clearGhosts() { if (this.ghosts) this.ghosts.forEach((gr) => (gr.mesh.visible = false)); this.fitN = -1; this.lastFit = null; }
  /** the energy under a point of the chart */
  eAt(p) { return clamp(ELO + ((p.x - this.x0) / (this.x1 - this.x0)) * (EHI - ELO), ELO, EHI); }
  tip(hit, S) {
    const E = this.eAt(this.hit.worldToLocal(hit.point.clone()).add(this.hit.position)), i = clamp(Math.round((E - ELO) / dE), 0, NG - 1), b = clamp(Math.floor(((E - ELO) / (EHI - ELO)) * NB), 0, NB - 1);
    const cnt = mc.open[b] >= 20 ? `<br>simulated counts: ${(mc.inn[b] / mc.open[b]).toFixed(2)} (${Math.round(mc.open[b])} neutrons without the sample)` : '';
    return `<b>${E.toFixed(2)} eV</b><br>arrives after ${fmtUs(tUs(S.L, E))} over ${S.L.toFixed(0)} m<br>the detector records, on average: ${mc.cur ? mc.cur[i].toFixed(2) : '–'} of the neutrons get through${cnt}`;
  }
}
function dashedLine(pts, color, dash, gap, opacity) {
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(...p))), new THREE.LineDashedMaterial({ color, dashSize: dash, gapSize: gap, transparent: true, opacity }));
  l.computeLineDistances(); return l;
}
