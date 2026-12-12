/* Chapter 10 in 3D (Gamma-ray emission): the 2D chapter's physics (js/ch/gamma.js: GDR, M1, scissors and upbend
 * systematics, the constant-temperature level density, the mock cadmium-like level scheme with its 11/2- isomer, the
 * random cascade walk and the isomer counts) plus the helpers the six scenes share: photon wave packets drawn as ribbons
 * (so a "thick" or "bright" photon really is thicker and brighter), the hatched proton cloud and filled neutron cloud,
 * and the stretched level ladder of steps 4 and 5. */
import { THREE, C, HEX, clamp, lerp, smooth, TAU, rng, SMALL, camera, label, dynLabel, Pool } from '../engine.js?v=1c56e83d';

export const INK = HEX(C.ink), SOFT = HEX(C.soft), FAINT = HEX(C.faint), WARM = HEX(C.warm), PHOT = HEX(C.photon), BLUE = HEX(C.neutron), RED = HEX(C.proton), ACC = HEX(C.accent);
export const WARM_TXT = '#ffb878', PHOT_TXT = '#ffe07a', ACC_TXT = '#a9bcff';
export const put = (o, x, y, z = 0) => { o.position.set(x, y, z); return o; };
export const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _c = new THREE.Color();
export const ek = (dt, rate) => (dt > 0 ? 1 - Math.exp(-rate * dt) : 1);
export const dec = (s) => (window.WT && WT.dec ? WT.dec(s) : s);

// ---------------------------------------------------------------- the 2D chapter's physics (same formulas, same numbers)
const KGR1 = 8.674e-8;                                             // kgr(1) = pi2h2c2 / 3, mb^-1 MeV^-2
export const slo = (E, Er, G, sig) => KGR1 * sig * G * G * E / ((E * E - Er * Er) ** 2 + E * E * G * G);
export function gdr(A, Z) { const N = A - Z; const Er = 31.2 * Math.pow(A, -1 / 3) + 20.6 * Math.pow(A, -1 / 6); const G = 0.026 * Math.pow(Er, 1.91); const sig = 1.2 * 120 * N * Z / (A * Math.PI * G); return { Er, G, sig }; }
export function fE1(E, A, Z) { const p = gdr(A, Z); return slo(E, p.Er, p.G, p.sig); }
export function fM1(E, A, beta) {
  const spin = slo(E, 18 / Math.pow(A, 1 / 6), 4.0, 0.03 * Math.pow(A, 5 / 6));
  const sc = slo(E, 5 / Math.pow(A, 0.1), 1.5, 1e-2 * Math.abs(beta) * Math.pow(A, 0.9));
  const up = 3.5e-8 * Math.exp(-0.8 * E) * Math.exp(-6.0 * Math.abs(beta));
  return { spin, sc, up, tot: spin + sc + up };
}
/** the 2D chapter's Z for a mass number A (the valley of stability) */
export const ZofA = (A) => Math.round(A / (1.98 + 0.0155 * Math.pow(A, 2 / 3)));
export const rhoCT = (Ex, T = 0.75) => (Ex < 0 ? 0 : Math.exp(Ex / T) / T);
export const A0 = 112, Z0 = 48;
export const LV = [
  { E: 0, j2: 1, p: 1, name: '1/2+', gs: true },
  { E: 0.25, j2: 5, p: 1, name: '5/2+' },
  { E: 0.34, j2: 3, p: 1, name: '3/2+' },
  { E: 0.40, j2: 11, p: -1, name: '11/2−', iso: true },
  { E: 0.62, j2: 7, p: 1, name: '7/2+' },
  { E: 0.75, j2: 3, p: 1, name: '3/2+' },
  { E: 0.86, j2: 9, p: -1, name: '9/2−' },
  { E: 1.05, j2: 5, p: 1, name: '5/2+' },
  { E: 1.19, j2: 7, p: -1, name: '7/2−' },
  { E: 1.33, j2: 1, p: 1, name: '1/2+' },
  { E: 1.46, j2: 9, p: 1, name: '9/2+' },
  { E: 1.58, j2: 13, p: -1, name: '13/2−' },
];
export const ECONT = 1.7, ETOP = 7.0;
function branches(i) { const L = LV[i]; const out = []; let s = 0; for (let k = 0; k < i; k++) { const d = Math.abs(L.j2 - LV[k].j2) / 2; if (d > 2) continue; const Eg = L.E - LV[k].E; const w = Eg ** 3 * Math.exp(-1.2 * d) * (L.p === LV[k].p ? 1 : 0.6); out.push([k, w]); s += w; } return out.map(([k, w]) => [k, w / s]); }
export const BR = LV.map((_, i) => (i ? branches(i) : []));
/** One random cascade from (E, 2J) in the continuum down to the ground state or the isomer (the 2D chapter's walk). */
export function walk(E, j2, r) {
  const path = [{ E, j2 }];
  let guard = 0;
  while (E > ECONT && guard++ < 40) {
    const n = 48; const w = []; let s = 0;
    for (let i = 0; i < n; i++) { const Eg = (i + 0.5) / n * E; const v = Eg ** 3 * fE1(Eg, A0, Z0) * rhoCT(E - Eg); w.push(v); s += v; }
    let u = r() * s, i = 0; while (i < n - 1 && u > w[i]) { u -= w[i]; i++; }
    E = E - (i + 0.5) / n * E;
    const dj = r() < 0.34 ? -2 : r() < 0.5 ? 2 : 0; j2 = Math.max(1, j2 + dj);
    if (E <= ECONT) {
      let best = -1, bd = 1e9; LV.forEach((L, k) => { const d = Math.abs(L.E - E) + 0.25 * Math.abs(L.j2 - j2) / 2; if (Math.abs(L.j2 - j2) <= 4 && d < bd) { bd = d; best = k; } });
      if (best < 0) best = LV.length - 1;
      E = LV[best].E; j2 = LV[best].j2; path.push({ E, j2, lv: best }); break;
    }
    path.push({ E, j2 });
  }
  let lv = path[path.length - 1].lv ?? 0;
  guard = 0;
  while (!LV[lv].gs && !LV[lv].iso && guard++ < 20) {
    let u = r(), k = 0; for (const [kk, p] of BR[lv]) { if (u < p) { k = kk; break; } u -= p; k = kk; }
    lv = k; path.push({ E: LV[lv].E, j2: LV[lv].j2, lv });
  }
  return path;
}
const isoCache = {};
/** of 300 cascades from the top with spin j2/2, how many end on the isomer (the 2D chapter's seeded count) */
export function isomerCount(j2) { if (isoCache[j2] !== undefined) return isoCache[j2]; const r = rng(1000 + j2); let n = 0; for (let i = 0; i < 300; i++) { const p = walk(ETOP, j2, r); if (LV[p[p.length - 1].lv].iso) n++; } return (isoCache[j2] = n); }
export const sum = (a) => a.reduce((s, v) => s + v, 0);
export function pick(ws, r) { let u = r * sum(ws); for (let i = 0; i < ws.length; i++) { if (u < ws[i]) return i; u -= ws[i]; } return ws.length - 1; }
/** photon weights from a state at E: Eg^3 f_E1(Eg) rho(E - Eg) on NB bins */
export function dropWeights(E, NB) { const w = []; for (let i = 0; i < NB; i++) { const Eg = (i + 0.5) / NB * E; w.push(Eg ** 3 * fE1(Eg, A0, Z0) * rhoCT(E - Eg)); } return w; }
export function fmtE(keV) { return keV < 1 ? `${(keV * 1000).toFixed(0)} eV` : keV < 1000 ? `${keV.toFixed(keV < 10 ? 1 : 0)} keV` : `${(keV / 1000).toFixed(1)} MeV`; }

// ---------------------------------------------------------------- light: wave packets as camera-facing ribbons
/** Photons as wiggling ribbons with a bright head, all in two draw calls. Unlike 1-pixel lines, a ribbon can be thick
 *  or thin, so "a bright, thick photon" and "a faint, thin one" read at a glance. spawn(p, dir, opts); update(dt). */
export class Waves {
  constructor(group, n = 48, seg = SMALL ? 16 : 22) {
    this.n = n; this.seg = seg; this.list = []; this.t = 0;
    const V = n * seg * 6; this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(V * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(V * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; group.add(this.mesh);
    this.heads = new Pool(group, n, 0.16); this.heads.m.renderOrder = 2;
    this.P = Array.from({ length: seg + 1 }, () => new THREE.Vector3()); this.cam = new THREE.Vector3(); this.vw = new THREE.Vector3(); this.tg = new THREE.Vector3(); this.sd = new THREE.Vector3();
  }
  /** opts: speed, life, len, amp, width, bright (0..1.5), color, cycles, head (head size), age (start part-way, for still pictures) */
  spawn(p, dir, { speed = 10, life = 1.4, len = 2.4, amp = 0.28, width = 0.1, bright = 1, color = C.photon, cycles = 3, head = 1, age = 0 } = {}) {
    if (this.list.length >= this.n) this.list.shift();
    const q = { p: p.clone(), d: dir.clone().normalize(), speed, life, len, amp, width, bright, c: new THREE.Color(color), cycles, head, age: 0 };
    if (age > 0) { q.age = age; q.p.addScaledVector(q.d, speed * age); }
    this.list.push(q); return q;
  }
  update(dt) {
    this.t += dt; this.mesh.updateWorldMatrix(true, false); this.mesh.worldToLocal(this.cam.copy(camera.position));
    const pos = this.geo.attributes.position.array, col = this.geo.attributes.color.array, S = this.seg, P = this.P; let k = 0; this.heads.begin();
    this.list = this.list.filter((q) => {
      q.age += dt; if (q.age >= q.life) return false; q.p.addScaledVector(q.d, q.speed * dt);
      const f = 1 - smooth(0.55, 1, q.age / q.life), L = q.len * Math.min(1, (q.age * q.speed) / q.len + 0.15);
      const vw = this.vw.subVectors(this.cam, q.p).normalize(), sd = this.sd.crossVectors(q.d, vw);
      if (sd.lengthSq() < 1e-6) sd.set(1, 0, 0); sd.normalize();
      for (let s = 0; s <= S; s++) { const u = s / S, w = q.amp * Math.sin(Math.PI * u) * Math.sin(u * TAU * q.cycles - this.t * 24); P[s].copy(q.p).addScaledVector(q.d, -u * L).addScaledVector(sd, w); }
      for (let s = 0; s < S; s++) {
        const u0 = s / S, u1 = (s + 1) / S, tg = this.tg.subVectors(P[s + 1], P[s]);
        const wd = _w.crossVectors(tg, vw); if (wd.lengthSq() < 1e-9) wd.copy(sd); wd.normalize();
        const w0 = q.width * (1 - 0.6 * u0), w1 = q.width * (1 - 0.6 * u1), b0 = f * (1 - 0.75 * u0) * 1.6 * q.bright, b1 = f * (1 - 0.75 * u1) * 1.6 * q.bright;
        const a = P[s], b = P[s + 1];
        const vx = [a.x + wd.x * w0, a.y + wd.y * w0, a.z + wd.z * w0, a.x - wd.x * w0, a.y - wd.y * w0, a.z - wd.z * w0, b.x + wd.x * w1, b.y + wd.y * w1, b.z + wd.z * w1, b.x - wd.x * w1, b.y - wd.y * w1, b.z - wd.z * w1];
        const order = [0, 1, 2, 2, 1, 3];
        for (const o of order) { pos[k * 3] = vx[o * 3]; pos[k * 3 + 1] = vx[o * 3 + 1]; pos[k * 3 + 2] = vx[o * 3 + 2]; const bb = o < 2 ? b0 : b1; col[k * 3] = q.c.r * bb; col[k * 3 + 1] = q.c.g * bb; col[k * 3 + 2] = q.c.b * bb; k++; }
      }
      if (q.head > 0) this.heads.add(q.p.x, q.p.y, q.p.z, q.c.getHex(), q.head, 2.2 * f * q.bright);
      return true;
    });
    this.geo.setDrawRange(0, k); this.geo.attributes.position.needsUpdate = this.geo.attributes.color.needsUpdate = true; this.heads.end();
  }
  clear() { this.list = []; this.geo.setDrawRange(0, 0); this.heads.begin(); this.heads.end(); }
}

// ---------------------------------------------------------------- the two clouds: protons hatched, neutrons filled
const CLOUD_VS = 'varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }';
const TAIL = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
/** the proton cloud: a shell cut into parallel slices (the 2D page's hatching) with a bright rim; the slices move with it */
export function hatchMat(color, spacing = 0.9) {
  return new THREE.ShaderMaterial({
    uniforms: { c: { value: new THREE.Color(color) }, sp: { value: spacing }, k: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: CLOUD_VS,
    fragmentShader: 'uniform vec3 c; uniform float sp; uniform float k; varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ float s = fract((vP.x + vP.y) / sp); float w = fwidth((vP.x + vP.y) / sp) * 1.2; float ln = smoothstep(0.0, w + 0.04, s) * (1.0 - smoothstep(0.30, 0.30 + w + 0.04, s)); float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); float rim = pow(f, 3.0); float face = gl_FrontFacing ? 1.0 : 0.45; gl_FragColor = vec4(c * (ln * 0.75 * face + rim * 1.25) * k, 1.0);' + TAIL + '}',
  });
}
/** the neutron cloud: a soft filled glow, denser in the middle, with a rim */
export function fillMat(color) {
  return new THREE.ShaderMaterial({
    uniforms: { c: { value: new THREE.Color(color) }, k: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: CLOUD_VS,
    fragmentShader: 'uniform vec3 c; uniform float k; varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ float d = abs(dot(normalize(vN), normalize(vV))); float rim = pow(1.0 - d, 3.0); gl_FragColor = vec4(c * (0.30 * d + 0.9 * rim) * k, 1.0);' + TAIL + '}',
  });
}

// ---------------------------------------------------------------- the stretched ladder of steps 4 and 5
// Height is energy, but the named levels (below 1.7 MeV) get the lower half and the bins (1.7 to 7 MeV) the upper half,
// as on the 2D page, so the named levels can be read. Parity: + is a solid rung, − a hollow frame. The isomer is blue-violet.
export const LYB = 0, LYM = 8, LYT = 15.6, LEMAX = ETOP + 0.5;
export const LY = (E) => (E <= ECONT ? LYB + ((LYM - LYB) * E) / ECONT : LYM + ((LYT - LYM) * (E - ECONT)) / (LEMAX - ECONT));
export const HW = 3.4, DEP = 2.2;
export const pathX = (i) => Math.sin(i * 1.7 + 0.6) * HW * 0.55;
export const pathZ = (i) => Math.cos(i * 1.3 + 0.2) * DEP * 0.28;
/** where a ball sits at point i of a cascade (on top of a rung when it is on a named level) */
export const seatOf = (pt, i, r = 0.34) => new THREE.Vector3(pathX(i), LY(pt.E) + (pt.lv !== undefined ? r + 0.07 : 0), pathZ(i));

export function buildLadder(g, { nameX = HW + 0.5 } = {}) {
  const L = { rungs: [], pick: [] };
  // four faint corner posts
  const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.045, LYT - LYB + 0.6, 8), new THREE.MeshBasicMaterial({ color: 0x46526c }), 4);
  [[-HW, -DEP / 2], [HW, -DEP / 2], [-HW, DEP / 2], [HW, DEP / 2]].forEach(([x, z], i) => posts.setMatrixAt(i, _m.compose(_v.set(x, (LYB + LYT) / 2 + 0.1, z), _q.identity(), _s.set(1, 1, 1))));
  g.add(posts);
  // the bins: 16 slabs of faint light, alternately brighter, filling 1.7 .. 7 MeV
  const nb = 16, bins = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }), nb);
  for (let b = 0; b < nb; b++) {
    const e1 = ECONT + ((ETOP - ECONT) * b) / nb, e2 = e1 + (ETOP - ECONT) / nb, y1 = LY(e1), y2 = LY(e2);
    bins.setMatrixAt(b, _m.compose(_v.set(0, (y1 + y2) / 2, 0), _q.identity(), _s.set(2 * HW - 0.1, (y2 - y1) * 0.86, DEP - 0.1)));
    bins.setColorAt(b, _c.setHex(C.cool).multiplyScalar(b % 2 ? 0.018 : 0.04));
  }
  bins.userData.bins = true; g.add(bins); L.pick.push(bins); L.bins = bins;
  // bin edges: thin bright lines on the front, so each bin reads as a band
  const eg = []; for (let b = 0; b <= nb; b++) { const y = LY(ECONT + ((ETOP - ECONT) * b) / nb); eg.push(new THREE.Vector3(-HW, y, DEP / 2), new THREE.Vector3(HW, y, DEP / 2)); }
  g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(eg), new THREE.LineBasicMaterial({ color: 0x3a4c6e, transparent: true, opacity: 0.8 })));
  // the named levels: solid slabs (+) in one draw call, hollow frames (−) as four bars each in another
  const nPlus = LV.filter((l) => l.p > 0).length, nMinus = LV.length - nPlus;
  const solid = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, metalness: 0.05, emissive: 0xffffff, emissiveIntensity: 0.12 }), nPlus);
  const frame = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 0.3 }), nMinus * 4);
  let ip = 0, im = 0; solid.userData.lvs = []; frame.userData.lvs = [];
  LV.forEach((l, i) => {
    const y = LY(l.E), th = l.iso || l.gs ? 0.18 : 0.11, col = l.iso ? C.accent : 0x7d8aa6;
    if (l.p > 0) { solid.setMatrixAt(ip, _m.compose(_v.set(0, y, 0), _q.identity(), _s.set(2 * HW, th, DEP))); solid.setColorAt(ip, _c.setHex(col).multiplyScalar(l.gs ? 1.15 : 0.85)); solid.userData.lvs.push(i); L.rungs[i] = { inst: solid, k: ip++ }; }
    else {
      const t = 0.14;
      [[0, DEP / 2 - t / 2, 2 * HW, t], [0, -DEP / 2 + t / 2, 2 * HW, t], [-HW + t / 2, 0, t, DEP], [HW - t / 2, 0, t, DEP]].forEach(([x, z, sx, sz]) => {
        frame.setMatrixAt(im, _m.compose(_v.set(x, y, z), _q.identity(), _s.set(sx, th, sz))); frame.setColorAt(im, _c.setHex(col)); im++;
      });
      frame.userData.lvs.push(i); L.rungs[i] = { inst: frame, k: im - 4 };
    }
  });
  solid.userData.kind = 'plus'; frame.userData.kind = 'minus'; g.add(solid, frame); L.pick.push(solid, frame); L.solid = solid; L.frame = frame;
  // names at the right, spread so they never stack, with a short leader to their rung
  const rows = LV.map((l, i) => ({ i, y: LY(l.E), ly: LY(l.E) })).sort((a, b) => a.y - b.y), MIN = SMALL ? 0.95 : 0.74;
  for (let k = 1; k < rows.length; k++) rows[k].ly = Math.max(rows[k].ly, rows[k - 1].ly + MIN);
  const ld = [];
  rows.forEach((rw) => {
    const l = LV[rw.i], x = nameX;
    g.add(put(label(l.name, { size: l.iso ? 0.72 : 0.64, anchor: 'left', color: l.iso ? ACC_TXT : SOFT, weight: l.iso ? 700 : 500 }), x + 0.95, rw.ly, DEP / 2));
    ld.push(new THREE.Vector3(HW, rw.y, DEP / 2), new THREE.Vector3(x + 0.2, rw.y, DEP / 2), new THREE.Vector3(x + 0.2, rw.y, DEP / 2), new THREE.Vector3(x + 0.85, rw.ly, DEP / 2));
  });
  g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(ld), new THREE.LineBasicMaterial({ color: C.faint, transparent: true, opacity: 0.7 })));
  // the border between the bins and the named levels
  const yb = LY(ECONT); const bl = []; for (let x = -HW - 0.6; x < HW + 0.6; x += 0.5) bl.push(new THREE.Vector3(x, yb, DEP / 2 + 0.05), new THREE.Vector3(Math.min(x + 0.3, HW + 0.6), yb, DEP / 2 + 0.05));
  g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(bl), new THREE.LineBasicMaterial({ color: 0x9fb0cc })));
  L.yb = yb;
  return L;
}
/** the hover text for the ladder's parts */
export function ladderTip(hit) {
  const o = hit.object;
  if (o.userData.bins) { const E = clamp(ECONT + ((hit.point ? hit.point.y : LYM) - LYM) / (LYT - LYM) * (LEMAX - ECONT), ECONT, ETOP); return `<b>A bin near ${E.toFixed(1)} MeV</b><br>Too many states to list one by one (Chapter 8): the engine handles them as bins.`; }
  if (o.userData.kind && hit.instanceId != null) {
    const i = o.userData.lvs[o.userData.kind === 'plus' ? hit.instanceId : Math.floor(hit.instanceId / 4)];
    if (i === undefined) return ''; const l = LV[i];
    const br = BR[i].slice().sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, p]) => `→ ${LV[k].name} (${LV[k].E.toFixed(2)} MeV): ${Math.round(p * 100)}%`).join('<br>');
    return `<b>${l.name} at ${l.E.toFixed(2)} MeV</b>${l.iso ? ' (the isomer)' : l.gs ? ' (the ground state)' : ''}<br>parity ${l.p > 0 ? '+ (solid rung)' : '− (hollow rung)'}` + (l.iso ? '<br>Long-lived: whatever lands here stays.' : l.gs ? '' : '<br>' + br);
  }
  return '';
}

