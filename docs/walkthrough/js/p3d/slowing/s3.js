import { THREE, C, HEX, clamp, lerp, smooth, SMALL, label, dynLabel, line, dashed, setLine } from '../engine.js?v=842dc8ba';
import { INK, SOFT, FAINT, KT, log10, press, put, pill, fitPill } from './common.js?v=842dc8ba';

// ================================================================ step 3: the scattering law S(alpha, beta), the map
// The 2D chapter's map, square on: across, alpha (how hard the knock); up and down, beta (the energy the neutron gains or
// loses, in units of kT = 0.025 eV); colour from dark (rare) through blue to yellow (likely). Brightness also stands out
// towards you as relief, so the free-gas ridge is a real ridge and the molecule's fixed amounts real stripes when you turn
// the view. The outline (a thin glass fence) is what a neutron of the chosen energy can reach; outside it the map dims.
// Free gas: S = exp(-(alpha + beta)^2 / 4 alpha) / sqrt(4 pi alpha), exact. Bound: an illustrative molecule (translation
// with mass 18 plus bands at 0.06, 0.205, 0.45 eV, detailed balance) that turns into the free-atom ridge at large alpha.
const AM = 30, B0 = -30, B1 = 8;
const sFree = (a, b, M) => { const am = a / M; return Math.exp(-((am + b) ** 2) / (4 * am)) / Math.sqrt(4 * Math.PI * am); };
const gauss = (d, w) => Math.exp(-(d * d) / (2 * w * w)) / (w * 2.5066);
const BANDS = [[0.06, 1.0, 0.8], [0.205, 0.35, 0.45], [0.45, 0.5, 0.6]];   // illustrative: quantum (eV), weight, width (kT)
function sBound(a, b) {
  const dw = Math.exp(-a * 0.045); let s = 0.6 * dw * sFree(a, b, 18);
  for (const [eV, w, wd] of BANDS) { const e = eV / KT, amp = (dw * w * a) / e / (1 - Math.exp(-e)); s += amp * gauss(b + e, wd) + amp * Math.exp(-e) * gauss(b - e, wd); }
  return lerp(s, sFree(a, b, 1), smooth(6, 28, a));
}
const vOf = (s) => clamp((log10(Math.max(s, 1e-12)) + 3.2) / 3, 0, 1) ** 1.2;   // the 2D chapter's brightness scale

const MW = SMALL ? 22 : 30, MH = SMALL ? 22 : 23, HZ = 1.3, ZF = HZ + 0.3;     // map size; relief height; where lines float
const XA = (a) => -MW / 2 + (MW * a) / AM, YB = (b) => -MH / 2 + (MH * (b - B0)) / (B1 - B0);
const NA = SMALL ? 90 : 140, NB = SMALL ? 80 : 116, NO = 121;
const LO = new THREE.Color(0x0d1630), MID = new THREE.Color(C.neutron), HI = new THREE.Color(C.photon);
const fmtEn = (E) => (E < 0.1 ? (1000 * E).toFixed(0) + ' meV' : E.toFixed(2) + ' eV');

const map = {
  // square on across (no keystone: the map is read like a chart); a slight look down shows the relief
  cam: SMALL ? [[0, 0.4, 31], [0, -0.6, 0]] : [[0.2, 0.1, 40], [0.2, -1.4, 0]],
  build(g, S) {
    this.g = g; this.lastB = -1; this.lastE = null;
    // ---------------- the surface: a grid whose height and colour are the brightness
    const n = NA * NB, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), idx = [];
    this.vF = new Float32Array(n); this.vB = new Float32Array(n); this.ab = new Float32Array(n * 2);
    for (let j = 0; j < NB; j++) for (let i = 0; i < NA; i++) {
      const k = j * NA + i, a = Math.max(0.05, (i / (NA - 1)) * AM), b = B1 - (j / (NB - 1)) * (B1 - B0);
      this.ab[2 * k] = a; this.ab[2 * k + 1] = b; this.vF[k] = vOf(sFree(a, b, 1)); this.vB[k] = vOf(sBound(a, b));
      pos[3 * k] = XA((i / (NA - 1)) * AM); pos[3 * k + 1] = YB(b);
    }
    for (let j = 0; j < NB - 1; j++) for (let i = 0; i < NA - 1; i++) { const a = j * NA + i, b = a + 1, c = a + NA, d = c + 1; idx.push(a, c, b, b, c, d); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage)); geo.setIndex(idx);
    this.geo = geo; this.surf = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); this.surf.userData.map = true; g.add(this.surf);
    // a frame around it
    g.add(line([[XA(0), YB(B0), 0], [XA(AM), YB(B0), 0], [XA(AM), YB(B1), 0], [XA(0), YB(B1), 0], [XA(0), YB(B0), 0]], C.soft, 0.35));
    // lines that float above the relief sit in a group shrunk toward the view axis, so that from the starting view they
    // land exactly on the map (and not outside its frame: perspective pushes raised points outward)
    { const [cp, ct] = this.cam, D = Math.hypot(cp[0] - ct[0], cp[1] - ct[1], cp[2] - ct[2]), s = (D - ZF) / D;
      this.ov = new THREE.Group(); this.ov.scale.set(s, s, 1); this.ov.position.set(ct[0] * (1 - s), ct[1] * (1 - s), 0); g.add(this.ov); this.ovS = s; this.ovC = ct; }
    const ov = this.ov;
    // ---------------- the outline: a glass fence and a bright top edge
    const fp = new Float32Array(2 * NO * 2 * 3), fi = [];
    for (let k = 0; k < 2 * NO - 1; k++) { const a = 2 * k, b = a + 2; fi.push(a, a + 1, b, b, a + 1, b + 1); }
    this.fence = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(fp, 3).setUsage(THREE.DynamicDrawUsage)).setIndex(fi),
      new THREE.MeshBasicMaterial({ color: 0xdfe8ff, transparent: true, opacity: 0.035, side: THREE.DoubleSide, depthWrite: false }));
    this.fence.frustumCulled = false; ov.add(this.fence);
    this.edge = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(2 * NO * 3), 3).setUsage(THREE.DynamicDrawUsage)), new THREE.LineBasicMaterial({ color: 0xf2f5ff }));
    this.edge.frustumCulled = false; ov.add(this.edge);
    this.floor = dashed([[XA(0), 0, ZF], [XA(AM), 0, ZF]], C.ink, 0.35, 0.3, 0.6); ov.add(this.floor);
    this.floorL = dynLabel({ size: 0.8, anchor: 'left', color: INK }); this.floorP = pill(0.8); ov.add(this.floorP, this.floorL);
    // ---------------- guides: beta = 0, the free-atom recoil line beta = -alpha
    ov.add(line([[XA(0), YB(0), ZF - 0.1], [XA(AM), YB(0), ZF - 0.1]], C.soft, 0.4));
    const am = Math.min(AM, -B0);
    ov.add(dashed([[XA(0), YB(0), ZF], [XA(am), YB(-am), ZF]], C.ink, 0.18, 0.4, 0.55));
    const rp = put(label('free-atom recoil', { size: 0.8, color: SOFT }), XA(am * 0.7) + 0.6, YB(-am * 0.7) - 0.5, ZF + 0.1), rpp = pill(0.75); fitPill(rpp, rp); ov.add(rpp, rp);
    // ---------------- axes
    [0, 10, 20, 30].forEach((a) => g.add(put(label(String(a), { size: 0.8, anchor: 'center', color: FAINT }), XA(a), YB(B0) - 0.75)));
    [-30, -20, -10, 0].forEach((b) => g.add(put(label(String(b).replace('-', '−'), { size: 0.8, anchor: 'right', color: FAINT }), XA(0) - 0.35, YB(b))));
    const tk = []; [0, 10, 20, 30].forEach((a) => tk.push(XA(a), YB(B0), 0, XA(a), YB(B0) - 0.3, 0)); [-30, -20, -10, 0].forEach((b) => tk.push(XA(0), YB(b), 0, XA(0) - 0.25, YB(b), 0));
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(tk, 3)), new THREE.LineBasicMaterial({ color: C.soft })));
    g.add(put(label(SMALL ? 'α: how hard the knock →' : 'α: how hard the knock (momentum handed over) →', { size: 0.88, anchor: 'right', color: SOFT }), XA(AM), YB(B0) - 1.85));
    g.add(put(label(SMALL ? 'β: energy change (× 0.025 eV)' : "β: the neutron's energy change, in units of kT = 0.025 eV", { size: 0.88, anchor: 'left', color: SOFT }), XA(0) - 0.4, YB(B1) + 0.95));
    g.add(put(label('gain ↑', { size: 0.8, anchor: 'right', color: SOFT }), XA(AM) - 0.3, YB(0) + 0.6, ZF), put(label('loss ↓', { size: 0.8, anchor: 'right', color: SOFT }), XA(AM) - 0.3, YB(0) - 0.6, ZF));
    // ---------------- what the outline is for, the stripes, the key, the title
    this.outL = put(dynLabel({ size: 0.92, anchor: 'right', weight: 600, color: INK }), XA(AM), YB(B1) + (SMALL ? 2.15 : 0.95), 0.1); this.outP = pill(0.8); g.add(this.outP, this.outL);
    this.strL = put(dynLabel({ size: 0.8, anchor: 'center', color: INK }), XA(AM * 0.62), YB(-8.1), ZF + 0.1); this.strP = pill(0.8); g.add(this.strP, this.strL);
    this.strL.set(SMALL ? 'stripes: fixed amounts lost' : 'stripes: energy lost to the molecule in fixed amounts');
    const kw = SMALL ? 4 : 5, kx = XA(0), ky = YB(B0) - 1.85, kg = new THREE.PlaneGeometry(kw, 0.45, 12, 1), kc = [];
    for (let i = 0; i < kg.attributes.position.count; i++) { const u = (kg.attributes.position.getX(i) + kw / 2) / kw, c = this.ramp(u, new THREE.Color()); kc.push(c.r, c.g, c.b); }
    kg.setAttribute('color', new THREE.Float32BufferAttribute(kc, 3)); g.add(put(new THREE.Mesh(kg, new THREE.MeshBasicMaterial({ vertexColors: true })), kx + kw / 2, ky));
    g.add(put(label('rare → likely', { size: 0.8, color: SOFT }), kx + kw + 0.3, ky));
    this.title = put(dynLabel({ size: 1.1, anchor: 'center', weight: 600, serif: true, color: INK }), 0, YB(B0) - 3.3); g.add(this.title);
    this.pickables = [this.surf];
  },
  ramp(v, out) { return v < 0.6 ? out.copy(LO).lerp(MID, v / 0.6) : out.copy(MID).lerp(HI, (v - 0.6) / 0.4); },
  enter(S) { S.set('mode', 'map'); press('bind', !!S.bind); },
  // where a neutron of energy E (eV) can go: beta >= -E/kT and (sqrt(E) - sqrt(E'))^2 <= alpha kT <= (sqrt(E) + sqrt(E'))^2
  inside(a, b, eps) { if (b < -eps) return false; const e2 = eps + b, s0 = Math.sqrt(eps), s1 = Math.sqrt(e2); return a >= (s0 - s1) ** 2 && a <= (s0 + s1) ** 2; },
  frame(S, dt) {
    const bv = clamp(S.bindV, 0, 1), E = Math.pow(10, clamp(S.lgE, -2.3, 0)), eps = E / KT; S.Eshow = E;
    // ---------------- the surface: only when the binding or the energy changes
    if (Math.abs(bv - this.lastB) > 0.002 || E !== this.lastE) {
      const eChanged = E !== this.lastE; this.lastB = bv; this.lastE = E;
      const pos = this.geo.attributes.position.array, col = this.geo.attributes.color.array, c = new THREE.Color(), n = NA * NB;
      for (let k = 0; k < n; k++) {
        const v = lerp(this.vF[k], this.vB[k], bv), dim = this.inside(this.ab[2 * k], this.ab[2 * k + 1], eps) ? 1 : 0.38;
        this.ramp(v, c).multiplyScalar(0.92 * dim); col[3 * k] = c.r; col[3 * k + 1] = c.g; col[3 * k + 2] = c.b; pos[3 * k + 2] = v * HZ;
      }
      this.geo.attributes.color.needsUpdate = true; this.geo.attributes.position.needsUpdate = true;
      if (eChanged) this.outline(eps);
    }
    this.title.set(S.bind ? 'scattering law S(α,β) · hydrogen bound in water' : 'scattering law S(α,β) · free hydrogen gas');
    this.outL.set(`outline: reachable from ${fmtEn(E)}`); fitPill(this.outP, this.outL);
    this.strL.material.opacity = smooth(0.3, 0.8, bv); this.strP.visible = this.strL.visible = bv > 0.3; fitPill(this.strP, this.strL); this.strP.material.opacity = 0.8 * this.strL.material.opacity;
  },
  outline(eps) {
    // the 2D chapter's outline: for each beta from -E/kT up, the smallest and largest knock
    const dn = [], up = [];
    for (let i = 0; i < NO; i++) {
      const b = -eps + ((Math.min(B1, 60) + eps) * i) / (NO - 1), e2 = Math.max(0, eps + b), am = (Math.sqrt(eps) - Math.sqrt(e2)) ** 2, ap = (Math.sqrt(eps) + Math.sqrt(e2)) ** 2, y = YB(clamp(b, B0, B1));
      dn.push([XA(Math.min(am, AM)), y]); up.push([XA(Math.min(ap, AM)), y]);
    }
    const P = dn.reverse().concat(up), fp = this.fence.geometry.attributes.position, ep = this.edge.geometry.attributes.position;
    // the fence's foot is on the map itself (z = 0), so it is un-shrunk; its top edge floats at ZF
    const s = this.ovS, [cx, cy] = this.ovC;
    P.forEach(([x, y], k) => { fp.setXYZ(2 * k, cx + (x - cx) / s, cy + (y - cy) / s, 0); fp.setXYZ(2 * k + 1, x, y, ZF); ep.setXYZ(k, x, y, ZF); });
    fp.needsUpdate = ep.needsUpdate = true; this.fence.geometry.computeBoundingSphere(); this.edge.geometry.computeBoundingSphere();
    // the floor: it cannot lose more than it has
    const show = eps < -B0 - 0.3; this.floor.visible = this.floorL.visible = this.floorP.visible = show;
    if (show) {
      const y = YB(-eps); setLine(this.floor, [[XA(0), y, ZF], [XA(AM), y, ZF]]);
      this.floorL.set(`cannot lose more than its ${fmtEn(eps * KT)}`).position.set(XA(0) + 0.4, y - 0.6, ZF + 0.1); fitPill(this.floorP, this.floorL);
    }
  },
  tip(hit, S) {
    if (!hit || !hit.object.userData.map) return '';
    const p = this.surf.worldToLocal(hit.point.clone()), a = clamp(((p.x + MW / 2) / MW) * AM, 0, AM), b = clamp(B0 + ((p.y + MH / 2) / MH) * (B1 - B0), B0, B1);
    const bv = clamp(S.bindV, 0, 1), v = lerp(vOf(sFree(Math.max(a, 0.05), b, 1)), vOf(sBound(Math.max(a, 0.05), b)), bv), E = Math.pow(10, S.lgE);
    const how = v > 0.75 ? 'likely' : v > 0.45 ? 'possible' : v > 0.15 ? 'rare' : 'very rare', dE = Math.abs(b * KT);
    const reach = this.inside(Math.max(a, 0.05), b, E / KT) ? `inside the outline: a ${fmtEn(E)} neutron can do this` : `outside the outline: a ${fmtEn(E)} neutron cannot do this`;
    return `<b>α ≈ ${a.toFixed(1)}, β ≈ ${b.toFixed(1).replace('-', '−')}</b><br>the neutron ${b >= 0 ? 'gains' : 'loses'} ${dE < 0.1 ? (1000 * dE).toFixed(0) + ' meV' : dE.toFixed(2) + ' eV'}: ${how}<br>${reach}`;
  },
};
export default map;
