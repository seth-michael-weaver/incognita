/* Chapter 25 in 3D (Photon strength, in detail): the parts the five scenes share. Charts stand as dark glass panels
 * facing the camera, so every curve is read straight on against its axes; the curves are glowing ribbons (a solid line,
 * or dashes) with a soft glowing fill under them. Curves are clipped to the plot box, never clamped to its edge (a curve
 * pressed flat along the bottom would look like a floor that is not there). */
import { THREE, C, HEX, clamp, lerp, SMALL, label, dynLabel } from '../engine.js?v=1c56e83d';
import { log10 } from './phys.js?v=1c56e83d';

export const INK = HEX(C.ink), SOFT = HEX(C.soft), FAINT = HEX(C.faint), WARM = HEX(C.warm), YEL = HEX(C.photon), PUR = HEX(C.alpha), COOL = HEX(C.cool), GRN = HEX(C.fission), BLUE = HEX(C.neutron), RED = HEX(C.proton);
export const put = (o, x, y, z = 0) => { o.position.set(x, y, z); return o; };
export const sup = (n) => String(n).replace(/[-0-9]/g, (ch) => '⁻⁰¹²³⁴⁵⁶⁷⁸⁹'['-0123456789'.indexOf(ch)]);
/** 3.2×10⁻⁹ */
export const sci = (f) => { if (!(f > 0)) return '0'; let e = Math.floor(log10(f)), m = f / Math.pow(10, e); if (m >= 9.95) { m /= 10; e++; } return `${m.toFixed(1)}×10${sup(e)}`; };
/** a label with a word in front of a dark pill, for text that must stay readable over curves */
export const LBL = (t, o) => label(t, o);

// ---------------------------------------------------------------- a chart panel
/** a flat chart in its own group (xy plane, facing +z). o: { x, y, z, w, h, e0, e1, ticks: [[value, text]], log: [d0, d1]
 *  (decades) or lin: [v0, v1], title, titleColor, xTitle, ylab (false: no decade labels), pad } -> { grp, X, Y, x0, x1, y0, y1, pick } */
export function chart(g, o) {
  const grp = put(new THREE.Group(), o.x || 0, o.y || 0, o.z || 0); g.add(grp);
  const { w, h } = o, x0 = -w / 2, x1 = w / 2, y0 = -h / 2, y1 = h / 2, e0 = o.e0 ?? 0, e1 = o.e1;
  const X = (e) => x0 + ((x1 - x0) * (e - e0)) / (e1 - e0);
  const Y = o.log ? (f) => y0 + ((y1 - y0) * (log10(Math.max(f, 1e-30)) - o.log[0])) / (o.log[1] - o.log[0]) : (v) => y0 + ((y1 - y0) * (v - o.lin[0])) / (o.lin[1] - o.lin[0]);
  const pad = o.pad ?? 0.6, LS = o.ls || 0.8;
  // the glass: a dark panel with a faint rim
  const back = new THREE.Mesh(new THREE.PlaneGeometry(w + 2 * pad, h + 2 * pad), new THREE.MeshBasicMaterial({ color: 0x0a1226, transparent: true, opacity: o.opacity ?? 0.8, depthWrite: false }));
  back.position.z = -0.06; back.renderOrder = 1; grp.add(back);
  const rim = [[x0 - pad, y0 - pad], [x1 + pad, y0 - pad], [x1 + pad, y1 + pad], [x0 - pad, y1 + pad], [x0 - pad, y0 - pad]];
  grp.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(rim.map(([a, b]) => new THREE.Vector3(a, b, -0.05))), new THREE.LineBasicMaterial({ color: 0x2a3a5c, transparent: true, opacity: 0.9 })));
  // grid: a line at every decade (log) and a faint line at every x tick; axes in a brighter tone
  const gp = [], ap = [x0, y0, 0, x1, y0, 0, x0, y0, 0, x0, y1, 0];
  if (o.log) for (let d = o.log[0]; d <= o.log[1]; d++) { const y = lerp(y0, y1, (d - o.log[0]) / (o.log[1] - o.log[0])); if (d > o.log[0]) gp.push(x0, y, -0.02, x1, y, -0.02); if (o.ylab !== false) grp.add(put(label(`10${sup(d)}`, { size: LS, anchor: 'right', color: SOFT }), x0 - 0.3, y, 0.02)); ap.push(x0 - 0.22, y, 0, x0, y, 0); }
  (o.ticks || []).forEach(([e, t]) => { const x = X(e); if (x > x0 + 0.01 && x < x1 - 0.01) gp.push(x, y0, -0.02, x, y1, -0.02); ap.push(x, y0 - 0.22, 0, x, y0, 0); grp.add(put(label(t, { size: LS, anchor: 'center', color: SOFT }), x, y0 - 0.72, 0.02)); });
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3));
  grp.add(new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: 0x24304a, transparent: true, opacity: 0.9, depthWrite: false })));
  const ag = new THREE.BufferGeometry(); ag.setAttribute('position', new THREE.Float32BufferAttribute(ap, 3));
  grp.add(new THREE.LineSegments(ag, new THREE.LineBasicMaterial({ color: C.soft, transparent: true, opacity: 0.75 })));
  if (o.xTitle) grp.add(put(label(o.xTitle, { size: LS, anchor: 'right', color: SOFT }), x1 + pad, y0 - 1.55, 0.02));
  if (o.title) grp.add(put(label(o.title, { size: o.titleSize || 0.92, anchor: 'left', color: o.titleColor || INK, weight: 600 }), x0 - pad, y1 + pad + 0.62, 0.02));
  // an invisible plate over the plot area, for hover notes
  const pick = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
  pick.position.z = 0.08; pick.userData.chart = true; grp.add(pick);
  const eAt = (lx) => (lx < x0 || lx > x1 ? null : e0 + ((lx - x0) / (x1 - x0)) * (e1 - e0));
  return { grp, X, Y, x0, x1, y0, y1, e0, e1, pick, eAt };
}
/** the photon energy under a hit on a chart's plate, or null */
export function hitE(ch, hit) { if (!hit || hit.object !== ch.pick) return null; return ch.eAt(ch.grp.worldToLocal(hit.point.clone()).x); }

// ---------------------------------------------------------------- curves: ribbon, optional dashes, glow and fill
/** One curve of up to n segments in a chart's plane. o: { color, w, z, dash, gap, fill (top brightness of the fill),
 *  halo (brightness of a wide soft glow), bright (colour boost of the line), opacity, box: chart (clip to it) }.
 *  set(P) takes [[x, y], ...] in the chart's local units. */
export class Curve {
  constructor(parent, n, o) {
    this.n = n; this.o = Object.assign({ w: 0.12, z: 0.04, dash: 0, gap: 0, fill: 0, halo: 0, bright: 1, opacity: 1 }, o);
    this.grp = new THREE.Group(); parent.add(this.grp);
    const col = new THREE.Color(this.o.color), mk = (w, mat, ro, z) => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 12), 3).setUsage(THREE.DynamicDrawUsage)); geo.setIndex(Curve.index(n)); geo.setDrawRange(0, 0); const m = new THREE.Mesh(geo, mat); m.renderOrder = ro; m.position.z = z; m.frustumCulled = false; m.userData.w = w; this.grp.add(m); return m; };
    this.line = mk(this.o.w, new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(this.o.bright), transparent: true, opacity: this.o.opacity, depthWrite: false, side: THREE.DoubleSide }), 5, this.o.z);
    if (this.o.halo) this.haloM = mk(this.o.w * 2.6, new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(this.o.halo), transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), 4, this.o.z - 0.01);
    if (this.o.fill) {
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 12), 3).setUsage(THREE.DynamicDrawUsage));
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 12), 3).setUsage(THREE.DynamicDrawUsage)); geo.setIndex(Curve.index(n)); geo.setDrawRange(0, 0);
      this.fillM = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      this.fillM.renderOrder = 3; this.fillM.position.z = this.o.z - 0.03; this.fillM.frustumCulled = false; this.grp.add(this.fillM); this.fc = col;
    }
  }
  static index(n) { const a = new Uint16Array(n * 6); for (let k = 0; k < n; k++) a.set([4 * k, 4 * k + 1, 4 * k + 2, 4 * k + 1, 4 * k + 3, 4 * k + 2], 6 * k); return new THREE.BufferAttribute(a, 1); }
  setOpacity(a) { this.line.material.opacity = this.o.opacity * a; if (this.haloM) this.haloM.material.color.set(this.o.color).multiplyScalar(this.o.halo * a); if (this.fillM) this.fillA = a; this.grp.visible = a > 0.01; }
  set(P) {
    const box = this.o.box, yb = box ? box.y0 : -1e9, yt = box ? box.y1 : 1e9, xl = box ? box.x0 : -1e9, xr = box ? box.x1 : 1e9;
    const per = this.o.dash + this.o.gap; let s = 0, kL = 0, kF = 0;
    const pl = this.line.geometry.attributes.position.array, ph = this.haloM ? this.haloM.geometry.attributes.position.array : null;
    const pf = this.fillM ? this.fillM.geometry.attributes.position.array : null, cf = this.fillM ? this.fillM.geometry.attributes.color.array : null;
    const ft = (this.o.fill || 0) * (this.fillA ?? 1), c = this.fc;
    for (let i = 0; i + 1 < P.length && kL < this.n; i++) {
      let [ax, ay] = P[i], [bx, by] = P[i + 1]; const L = Math.hypot(bx - ax, by - ay); s += L;
      if (!(isFinite(ay) && isFinite(by))) continue;
      // the fill: under the curve, down to the bottom of the box (clamped at its top)
      if (pf && kF < this.n && ax >= xl - 1e-6 && bx <= xr + 1e-6) {
        const ta = clamp(ay, yb, yt), tb = clamp(by, yb, yt);
        if (ta > yb || tb > yb) { const ua = (ta - yb) / Math.max(1e-6, yt - yb), ub = (tb - yb) / Math.max(1e-6, yt - yb);
          pf.set([ax, ta, 0, ax, yb, 0, bx, tb, 0, bx, yb, 0], kF * 12);
          const ka = ft * (0.45 + 0.55 * ua), kb = ft * (0.45 + 0.55 * ub), kz = ft * 0.06;
          cf.set([c.r * ka, c.g * ka, c.b * ka, c.r * kz, c.g * kz, c.b * kz, c.r * kb, c.g * kb, c.b * kb, c.r * kz, c.g * kz, c.b * kz], kF * 12); kF++; }
      }
      if (per > 0 && (s - L / 2) % per > this.o.dash) continue;
      // clip the segment to the box
      if ((ay < yb && by < yb) || (ay > yt && by > yt)) continue;
      if (ay < yb || ay > yt || by < yb || by > yt) {
        const cl = (y0, y1, lim) => (lim - y0) / (y1 - y0);
        if (ay < yb) { const u = cl(ay, by, yb); ax += (bx - ax) * u; ay = yb; } else if (ay > yt) { const u = cl(ay, by, yt); ax += (bx - ax) * u; ay = yt; }
        if (by < yb) { const u = cl(ay, by, yb); bx = ax + (bx - ax) * u; by = yb; } else if (by > yt) { const u = cl(ay, by, yt); bx = ax + (bx - ax) * u; by = yt; }
      }
      // a quad along the segment, its ends cut along the mean normal of the neighbours (so the ribbon has no gaps)
      const nrm = (j) => { const p = P[Math.max(0, j - 1)], q = P[Math.min(P.length - 1, j + 1)]; let tx = q[0] - p[0], ty = q[1] - p[1]; const l = Math.hypot(tx, ty) || 1; return [-ty / l, tx / l]; };
      const na = nrm(i), nb = nrm(i + 1);
      const put4 = (arr, w) => arr.set([ax + na[0] * w / 2, ay + na[1] * w / 2, 0, ax - na[0] * w / 2, ay - na[1] * w / 2, 0, bx + nb[0] * w / 2, by + nb[1] * w / 2, 0, bx - nb[0] * w / 2, by - nb[1] * w / 2, 0], kL * 12);
      put4(pl, this.o.w); if (ph) put4(ph, this.o.w * 2.6); kL++;
    }
    const fin = (m, k) => { m.geometry.setDrawRange(0, k * 6); m.geometry.attributes.position.needsUpdate = true; if (m.geometry.attributes.color) m.geometry.attributes.color.needsUpdate = true; };
    fin(this.line, kL); if (this.haloM) fin(this.haloM, kL); if (this.fillM) fin(this.fillM, kF);
  }
}
/** sample a function of photon energy into chart points */
export function samples(ch, f, a, b, n, out) {
  out = out || []; out.length = n + 1;
  for (let i = 0; i <= n; i++) { const e = a + ((b - a) * i) / n; const p = out[i] || (out[i] = [0, 0]); p[0] = ch.X(e); p[1] = ch.Y(f(e)); }
  return out;
}
/** a dark rounded backing behind a label (one shared texture) */
let PILL = null;
export function pill(w, h) {
  if (!PILL) { const cv = document.createElement('canvas'); cv.width = 256; cv.height = 96; const g = cv.getContext('2d'), r = 40; g.fillStyle = '#fff'; g.beginPath(); g.moveTo(r, 6); g.lineTo(256 - r, 6); g.arc(256 - r, 48, r - 6, -Math.PI / 2, Math.PI / 2); g.lineTo(r, 90); g.arc(r, 48, r - 6, Math.PI / 2, -Math.PI / 2); g.fill(); PILL = new THREE.CanvasTexture(cv); PILL.userData.shared = true; }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: PILL, color: 0x0a1226, transparent: true, opacity: 0.85, depthWrite: false, fog: false })); s.scale.set(w, h, 1); s.renderOrder = 4; return s;
}
export const SZ = SMALL ? 1.0 : 1;
export { clamp, lerp, dynLabel, label };
