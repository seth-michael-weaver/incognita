import { label, dynLabel } from '../engine.js?v=ad7d4343';
import { THREE, C, HEX, clamp, lerp, smooth, SMALL, BAR, INK, SOFT, FAINT, RED, PURP, put, K, balls, Glows, ALPHA4, sup } from './common.js?v=ad7d4343';

// ================================================================ step 3: the Coulomb barrier in emission
// The 2D chapter's energy-versus-distance curve, spun half way round its centre into a crater with a rim: a volcano cut
// open along the front, so the cut edge (the bright line) is exactly the 2D curve, read straight on, while the bowl behind
// shows it in depth. The flat floor is the well (much deeper than drawn); the rim is the Coulomb hill, falling off as 1/r.
// The particle's energy is a thin sheet across the crater: below the rim the sheet runs into the hill, and the stretch of
// hill above it (the tunnel, shaded on the cut) is what the particle must tunnel through. The ball rattles from wall to
// wall; each knock is a try that succeeds with the WKB odds the 2D chapter computes, and then it leaves on the far side
// of the tunnel. The proton / alpha switch grows the hill (two charges).
const RN = 5.0, RC = RN + 1.6, RMAX = 30, KX = 0.6, KY = 1.45, VCLIP = -4.6;
const fws = (r) => 1 / (1 + Math.exp((r - RN) / 0.45));
const Vb = (r, B) => -40 * fws(r) + (1 - fws(r)) * B * RC / Math.max(r, RC);
const Y = (v) => Math.max(v, VCLIP) * KY;
const NR = 120, NPH = 44, RS = [...Array(NR + 1)].map((_, i) => 0.05 + (RMAX - 0.05) * Math.pow(i / NR, 1.6));
const NMER = 9, RINGS = [10, 20];
const AXY = -8.0, XE = KX * RMAX;
const cc = new THREE.Color(), c0 = new THREE.Color(0x121a30), c1 = new THREE.Color(0x3a63a3), c2 = new THREE.Color(0x7fa6e0);

export default {
  cam: SMALL ? [[2, 16, 52], [1.5, 0.5, -3]] : [[4, 15.5, 43], [3.4, 0.6, -4]],
  build(g, S) {
    this.Bd = null; this.calc = null;
    // the crater surface (half a revolution, behind the cut)
    const nv = (NR + 1) * (NPH + 1), pos = new Float32Array(nv * 3), col = new Float32Array(nv * 3), idx = [];
    for (let j = 0; j < NPH; j++) for (let i = 0; i < NR; i++) { const a = j * (NR + 1) + i, b = a + 1, c = a + NR + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(idx);
    this.surf = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15, side: THREE.DoubleSide, emissive: 0x0a1226, emissiveIntensity: 1 }));
    g.add(this.surf);
    // meridians and two distance rings drawn on the surface
    const nl = NMER * NR * 2 + RINGS.length * NPH * 2;
    this.grid = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(nl * 3), 3)), new THREE.LineBasicMaterial({ color: 0x6d8fca, transparent: true, opacity: 0.35, depthWrite: false }));
    g.add(this.grid);
    // the cut edge: the 2D curve, as a bright ribbon on both sides
    this.rib = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array((NR + 1) * 2 * 2 * 3), 3)), new THREE.MeshBasicMaterial({ color: 0xdfe8ff, side: THREE.DoubleSide }));
    { const ix = []; for (let s = 0; s < 2; s++) for (let i = 0; i < NR; i++) { const a = s * (NR + 1) * 2 + i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } this.rib.geometry.setIndex(ix); }
    g.add(this.rib);
    // the particle's energy: a sheet across the crater, its front edge, and the tunnel stretches on the cut
    // inside the wall: a faint half disc where the particle rattles; the tunnel: a brighter half ring under the hill, seen
    // through it (drawn without depth test), so the stretch it must tunnel through shows all the way round the crater
    const sheetGeo = new THREE.CircleGeometry(1, 72, 0, Math.PI); sheetGeo.rotateX(-Math.PI / 2);
    this.sheet = new THREE.Mesh(sheetGeo, new THREE.MeshBasicMaterial({ color: C.proton, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false }));
    this.ring = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: C.proton, transparent: true, opacity: 0.26, side: THREE.DoubleSide, depthWrite: false, depthTest: false }));
    this.ring.renderOrder = 2; this.ring.frustumCulled = false;
    g.add(this.sheet, this.ring);
    this.edge = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-XE, 0, 0.05), new THREE.Vector3(XE, 0, 0.05)]), new THREE.LineDashedMaterial({ color: C.proton, dashSize: 0.45, gapSize: 0.3 }));
    this.edge.computeLineDistances(); g.add(this.edge);
    this.tun = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.32, 0.3), new THREE.MeshBasicMaterial({ color: C.proton, transparent: true, opacity: 0.5, depthWrite: false })); g.add(m); return m; });
    // the ball (a proton, or the four of an alpha) and its glows
    this.ball = balls(g, 4, 0.5); this.glows = new Glows(g, 8);
    // labels
    // the hilltop and the "Coulomb hill" names go on the mirror half (left), so the right half keeps only the energy and the tunnel
    this.lTop = dynLabel({ size: 1.26 * K, anchor: 'right', weight: 700, color: RED }); g.add(this.lTop);
    g.add(put(label(SMALL ? 'well ↓' : 'well (much deeper) ↓', { size: 1.12 * K, anchor: 'right', color: SOFT }), -KX * RN - 0.5, Y(-3.4), 0.4));
    this.lHill = dynLabel({ size: 1.09 * K, anchor: 'center', color: SOFT }); this.lHill.set(SMALL ? 'falls as 1/r' : 'Coulomb hill, falling as 1/r'); g.add(this.lHill);
    this.lE = dynLabel({ size: 1.19 * K, anchor: 'right', weight: 600, color: RED }); g.add(this.lE);
    this.lTun = dynLabel({ size: 1.09 * K, anchor: 'center', weight: 600, color: RED }); g.add(this.lTun);
    this.cap = put(dynLabel({ size: 1.47 * K, anchor: 'center', weight: 600, color: INK, serif: true }), XE * 0.3, AXY - 3.0, 0.5);
    this.sub = put(dynLabel({ size: 1.19 * K, anchor: 'center', color: SOFT }), XE * 0.3, AXY - 4.6, 0.5); g.add(this.cap, this.sub);
    // axes: distance along the cut (right half), energy on a ruler at the right end
    const ax = [new THREE.Vector3(0, AXY, 0), new THREE.Vector3(XE, AXY, 0)];
    for (let r = 0; r <= RMAX; r += 5) ax.push(new THREE.Vector3(KX * r, AXY, 0), new THREE.Vector3(KX * r, AXY - (r % 10 ? 0.18 : 0.35), 0));
    const ex = XE + 1.4; ax.push(new THREE.Vector3(ex, Y(-4), 0), new THREE.Vector3(ex, Y(10), 0));
    for (let v = -4; v <= 10; v += 2) ax.push(new THREE.Vector3(ex, Y(v), 0), new THREE.Vector3(ex + 0.3, Y(v), 0));
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(ax), new THREE.LineBasicMaterial({ color: C.soft, transparent: true, opacity: 0.75 })));
    [0, 10, 20, 30].forEach((r) => g.add(put(label(String(r), { size: 0.92 * K, anchor: 'center', color: FAINT }), KX * r, AXY - 1.0, 0)));
    g.add(put(label('distance r from the centre (fm) →', { size: 1.04 * K, anchor: 'right', color: FAINT }), XE, AXY - 2.0, 0));
    for (let v = -4; v <= 10; v += 2) g.add(put(label(String(v), { size: 0.84 * K, anchor: 'left', color: FAINT }), ex + 0.45, Y(v), 0));
    g.add(put(label('energy (MeV)', { size: 0.92 * K, anchor: 'center', color: FAINT }), ex, Y(10) + 1.1, 0));
    // hover
    this.surf.userData.s = 'surf'; this.pickables = [this.surf];
  },
  enter(S) { S.cb = null; },
  shape(B) {
    // surface, grid and cut ribbon for the hill height B (eased, so the hill grows when the alpha comes in)
    const p = this.surf.geometry.attributes.position, cl = this.surf.geometry.attributes.color, ys = RS.map((r) => Y(Vb(r, B)));
    for (let j = 0; j <= NPH; j++) { const a = Math.PI * j / NPH, ca = Math.cos(a), sa = Math.sin(a);
      for (let i = 0; i <= NR; i++) { const k = j * (NR + 1) + i, r = RS[i], y = ys[i]; p.setXYZ(k, KX * r * ca, y, -KX * r * sa);
        const tt = clamp((y - VCLIP) / (8 - VCLIP), 0, 1), c = tt < 0.6 ? cc.lerpColors(c0, c1, tt / 0.6) : cc.lerpColors(c1, c2, (tt - 0.6) / 0.4); cl.setXYZ(k, c.r, c.g, c.b); } }
    p.needsUpdate = true; cl.needsUpdate = true; this.surf.geometry.computeVertexNormals(); this.surf.geometry.computeBoundingSphere();
    const gp = this.grid.geometry.attributes.position; let n = 0;
    for (let m = 0; m < NMER; m++) { const a = Math.PI * (m + 0.5) / NMER, ca = Math.cos(a), sa = Math.sin(a);
      for (let i = 0; i < NR; i++) { gp.setXYZ(n++, KX * RS[i] * ca, ys[i] + 0.02, -KX * RS[i] * sa); gp.setXYZ(n++, KX * RS[i + 1] * ca, ys[i + 1] + 0.02, -KX * RS[i + 1] * sa); } }
    RINGS.forEach((r) => { const y = Y(Vb(r, B)) + 0.03; for (let j = 0; j < NPH; j++) { const a0 = Math.PI * j / NPH, a1 = Math.PI * (j + 1) / NPH; gp.setXYZ(n++, KX * r * Math.cos(a0), y, -KX * r * Math.sin(a0)); gp.setXYZ(n++, KX * r * Math.cos(a1), y, -KX * r * Math.sin(a1)); } });
    gp.needsUpdate = true; this.grid.geometry.computeBoundingSphere();
    const rp = this.rib.geometry.attributes.position, hw = 0.085;
    for (let s = 0; s < 2; s++) { const sg = s ? -1 : 1;
      for (let i = 0; i <= NR; i++) { const i0 = Math.max(0, i - 1), i1 = Math.min(NR, i + 1), dx = KX * (RS[i1] - RS[i0]), dy = ys[i1] - ys[i0], L = Math.hypot(dx, dy) || 1, nx = (-dy / L) * hw, ny = (dx / L) * hw, x = KX * RS[i], k = s * (NR + 1) * 2 + i * 2;
        rp.setXYZ(k, sg * (x + nx), ys[i] + ny, 0.06); rp.setXYZ(k + 1, sg * (x - nx), ys[i] - ny, 0.06); } }
    rp.needsUpdate = true; this.rib.geometry.computeBoundingSphere();
  },
  physics(isA, eps) {
    const B = isA ? BAR.a : BAR.p, V = (r) => Vb(r, B); let rTop = RN, vTop = -1e9;
    for (let i = 0; i <= 300; i++) { const r = 0.3 + (RMAX - 0.3) * i / 300, v = V(r); if (v > vTop) { vTop = v; rTop = r; } }
    const over = eps >= vTop, rOutT = (e) => B * RC / e; let rIn = RN, rOut = RMAX;
    if (!over) { for (let r = 3; r < rTop; r += 0.02) if (V(r) >= eps) { rIn = r; break; } rOut = Math.min(RMAX, rOutT(eps)); }
    let T = 1;
    if (!over) { const MU = isA ? 3727.4 * 53 / 57 : 938.3 * 56 / 57, n = 400, h = (rOutT(eps) - rIn) / n; let sI = 0; for (let i = 0; i < n; i++) { const r = rIn + (i + 0.5) * h; sI += Math.sqrt(Math.max(0, 2 * MU * (V(r) - eps))) * h; } T = Math.exp(-2 * sI / 197.327); }
    return { B, rTop, vTop, over, rIn, rOut, rOutT: over ? RMAX : rOutT(eps), T };
  },
  frame(S, dt) {
    const isA = (S.target.alpha ?? 0) > 0.5, k = isA ? 'a' : 'p', col = isA ? C.alpha : C.proton, colH = isA ? PURP : RED, eps = clamp(S.eps ?? 3, 0.5, 12), t = S.time;
    const Bd = lerp(BAR.p, BAR.a, clamp(S.alpha ?? 0, 0, 1));
    if (this.Bd === null || Math.abs(Bd - this.Bd) > 1e-3) { this.Bd = Bd; this.shape(Bd); }
    const ck = k + ':' + eps.toFixed(4);
    if (!this.calc || this.calc.key !== ck) {
      this.calc = this.physics(isA, eps); this.calc.key = ck;
      this.ring.geometry.dispose();
      if (this.calc.over) this.ring.geometry = new THREE.BufferGeometry();
      else { const rg = new THREE.RingGeometry(KX * this.calc.rIn, KX * Math.max(this.calc.rIn + 0.05, this.calc.rOut), 72, 1, 0, Math.PI); rg.rotateX(-Math.PI / 2); this.ring.geometry = rg; }
    }
    const P = this.calc, ey = Y(eps);
    // the energy sheet (inside the wall) and the tunnel ring (under the hill)
    this.sheet.position.y = this.ring.position.y = ey; this.sheet.material.color.setHex(col); this.ring.material.color.setHex(col); this.edge.position.y = ey; this.edge.material.color.setHex(col);
    this.sheet.scale.setScalar(P.over ? XE : KX * P.rIn); this.sheet.material.opacity = P.over ? 0.05 : 0.13;
    this.sheet.visible = this.edge.visible = eps <= 10.5; this.ring.visible = !P.over && eps <= 10.5;
    // the ball: rattles from wall to wall, knocks, sometimes gets through
    if (!S.cb || S.cb.k !== k) S.cb = { k, ph: 'in', r: 0, dir: 1, knocks: 0, t: 0, last: 0, flash: -9, side: 1 };
    const cb = S.cb, wall = P.over ? RN : P.rIn;
    if (cb.ph === 'in') {
      const sp = (2 * Math.max(0.5, wall - 0.5)) / 0.42; cb.r += cb.dir * sp * dt;
      const hit = cb.r >= wall ? 1 : cb.r <= -wall ? -1 : 0;
      if (hit) {
        cb.r = hit * wall; cb.dir = -hit; cb.knocks++; cb.flash = t; cb.side = hit;
        if (P.over || Math.random() < P.T) { cb.ph = 'out'; cb.r = hit * (P.over ? wall : P.rOut); cb.v = 4; cb.t = t; cb.last = cb.knocks; cb.tun = !P.over; }
      }
      if (dt === 0) cb.r = clamp(cb.r, -wall, wall);
    } else {
      cb.v += dt * 30; cb.r += Math.sign(cb.r || 1) * cb.v * dt;
      if (Math.abs(cb.r) > RMAX + 1) { cb.ph = 'in'; cb.r = 0; cb.dir = 1; cb.knocks = 0; }
    }
    const bx = KX * cb.r, by = ey + (isA ? 0.45 : 0.5), fade = cb.ph === 'out' ? 1 - smooth(RMAX - 4, RMAX + 1, Math.abs(cb.r)) : 1;
    this.ball.begin(); this.glows.begin();
    if (isA) for (const [x, y, z, c] of ALPHA4) this.ball.add(bx + x * 2.2, by + y * 2.2, 0.6 + z * 2.2, c, 0.62 * fade, 1);
    else this.ball.add(bx, by, 0.6, C.proton, fade, 1);
    this.glows.add(bx, by, 0.6, col, 1.4, 0.32 * fade);
    const fl = t - cb.flash; if (cb.ph === 'in' && fl >= 0 && fl < 0.25) this.glows.add(cb.side * KX * wall, by, 0.5, col, 2.2, 0.6 * (1 - fl / 0.25));
    this.ball.end(); this.glows.end();
    // tunnel stretches on the cut (both sides); they flash as the ball goes through
    const tf = cb.ph === 'out' && cb.tun ? 1 - clamp((t - cb.t) / 0.5, 0, 1) : 0;
    this.tun.forEach((m, s) => {
      m.visible = !P.over; if (!m.visible) return; const sg = s ? -1 : 1, a = KX * P.rIn, b = KX * P.rOut;
      m.scale.x = Math.max(0.01, b - a); m.position.set(sg * (a + b) / 2, ey, 0.1); m.material.color.setHex(col); m.material.opacity = 0.42 + 0.5 * (cb.side === sg ? tf : 0);
    });
    // labels
    // left half: the hilltop over its peak, the hill's name by its slope (under it, or over it when the energy line runs there)
    const Bn = this.Bd; let yTop = Y(Vb(P.rTop, Bn)) + 1.15; if (Math.abs(yTop - ey) < 0.95) yTop = ey + 1.05;
    this.lTop.set(`hilltop ≈ ${P.vTop.toFixed(1)} MeV`, colH).position.set(-KX * P.rTop - 0.3, yTop, 0.3);
    const yc = Y(Vb(22, Bn)); let yh = yc - 1.0; if (Math.abs(yh - ey) < 0.85) yh = yc + 1.0;
    this.lHill.position.set(-KX * 22, yh, 0.2);
    // right half: the particle's energy, at the right end, kept clear of the hill's tail
    const right = eps > 10.5 ? 10.6 : ey;
    this.lE.set(`${isA ? 'alpha' : 'proton'} energy ${eps.toFixed(1)} MeV${eps > 10.5 ? ' ↑' : ''}`, colH);
    const rL = Math.max(P.rTop, (XE - 0.2 - this.lE.scale.x) / KX); let yE = right + 0.85; if (eps < Vb(rL, Bn) + 0.4) yE = Math.max(yE, Y(Vb(rL, Bn)) + 0.95);
    this.lE.position.set(XE - 0.2, yE, 0.3);
    this.lTun.visible = !P.over;
    if (!P.over) this.lTun.set(P.rOutT >= RMAX ? 'tunnel: wider than the picture' : `tunnel ${(P.rOut - P.rIn).toFixed(1)} fm`, colH).position.set(Math.max(KX * P.rIn + 2.8, KX * (P.rIn + P.rOut) / 2), ey - 1.4, 0.3);
    const odds = 1 / Math.max(P.T, 1e-12);
    const oddsTxt = odds < 1.5 ? 'nearly every knock' : odds < 1e5 ? `about 1 knock in ${Math.round(odds).toLocaleString('en')}` : (() => { const [m, e] = odds.toExponential(0).split('e+'); return `about 1 knock in ${m === '1' ? '' : m + ' × '}10${sup(e)}`; })();
    this.cap.set(P.over ? 'above the hilltop: it rolls straight out' : `below the top, must tunnel: ${oddsTxt} gets through`);
    this.sub.set(cb.ph === 'out' ? (P.over ? 'out' : `through after ${cb.last} knock${cb.last === 1 ? '' : 's'}`) : `knocks so far: ${cb.knocks}`);
  },
  tip(hit, S) {
    if (!hit) return ''; const isA = (S.target.alpha ?? 0) > 0.5, p = this.surf.worldToLocal(hit.point.clone()), r = Math.hypot(p.x, p.z) / KX;
    const v = Vb(r, isA ? BAR.a : BAR.p);
    return r < RN ? `<b>inside the nucleus</b><br>the well: the strong force holds the ${isA ? 'alpha' : 'proton'} in` : `<b>${r.toFixed(1)} fm from the centre</b><br>the Coulomb hill here: ${v.toFixed(1)} MeV`;
  },
};
