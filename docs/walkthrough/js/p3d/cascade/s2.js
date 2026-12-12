import { THREE, C, clamp, smooth, rng, SMALL, REDUCED, dynLabel } from '../engine.js?v=414fe9c9';
import { pill, NUC, KEYS, EXITS, model, samplePath, pct, keyOf, exitOf, ST, INK, SOFT, buildBoard, hopPt, hopTube, XN, ZZ, TOP, CARD, KIDX, dzdn, balls, flatRings, put, caption, _v, _w } from './common.js?v=414fe9c9';

// ================================================================ step 2: sequential emission across the chart
// The corner of the chart lies on the floor. Each square is a block whose height, shade and % say how much of the
// reactions end in that nucleus (the panel's "shade and percentage"). Glowing streams arc from square to square: a
// neutron out goes one square left, a proton one square towards you (one row down the chart), an alpha two squares
// diagonally, arcing higher. A stream's thickness is how much takes that step; dots flow along it all the time.
// "Fire 200 reactions" sends 200 single reactions hopping along the streams (their colour is the particle that
// leaves at each hop); each lands with a ring on the square where it ends.
const HMAX = 3.4, LIFT = 1.15, OFF = 0.85;
const SHADE = new THREE.Color(), CBASE = new THREE.Color(CARD), CACC = new THREE.Color(C.accent);
const hOf = (end) => TOP + HMAX * end;

export default {
  cam: SMALL ? [[-1, 23.5, 22.5], [-1, 1.0, 1.4]] : [[1.4, 24.5, 22], [0.4, 1.4, 1.4]],
  build(g) {
    this.B = buildBoard(g); this.pickables = [this.B.tiles];
    this.streams = new THREE.Group(); g.add(this.streams);
    this.mat = {}; for (const ex of EXITS) this.mat[ex.k] = [new THREE.MeshStandardMaterial({ color: C[ex.col], emissive: C[ex.col], emissiveIntensity: 0.9, transparent: true, opacity: 0.55, depthWrite: false, roughness: 0.4 }),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(C[ex.col]).multiplyScalar(1.15) })];
    this.cone = new THREE.ConeGeometry(1, 1, 16); this.cone.translate(0, -0.5, 0);
    this.pct = KEYS.map(() => { const l = pill({ size: 0.9, anchor: 'center', weight: 700, color: INK, serif: true }); g.add(l); return l; });
    this.dots = balls(g, 200, 10); this.hopB = balls(g, 420, 12); this.rings = flatRings(g, 240);
    this.top = put(caption(SMALL ? 1.0 : 1.15, INK, true), XN(-1.5), 7.4, ZZ(0) - 3.4); g.add(this.top);
    this.bot = put(caption(0.8, SOFT), XN(-1.5), 6.1, ZZ(0) - 3.4); g.add(this.bot);
    this.bot.set(SMALL ? 'height, shade and % = where reactions end' : 'stream width = how much takes that step · height, shade and % = where reactions end');
    this.flows = []; this.shownE = null;
  },
  enter(S) {
    S.set('mode', 'chart'); S.to('E', 14); S.chartE = null; ST.hops.length = 0;
    const m = model(14), r = rng(7); for (let i = 0; i < 60; i++) ST.hops.push(samplePath(m, r, S.time + 0.3 + i * 0.05));
  },
  rebuild(E) {
    const m = model(E); this.m = m; this.shownE = E;
    this.streams.children.forEach((o) => o.geometry.dispose()); this.streams.clear(); this.flows.length = 0;
    let mxEnd = 0; for (const k in m.ends) mxEnd = Math.max(mxEnd, m.ends[k]);
    KEYS.forEach((key, i) => { const e = m.ends[key], a = mxEnd > 0 ? 0.04 + 0.42 * Math.sqrt(e / mxEnd) : 0; this.B.set(i, hOf(e), SHADE.copy(CBASE).lerp(CACC, Math.min(1, a * 1.7))); });
    this.B.end();
    let mxFlow = 0; for (const k in m.flow) for (const x of ['n', 'p', 'a']) mxFlow = Math.max(mxFlow, m.flow[k][x]);
    for (const key of KEYS) {
      const a = dzdn(key), hA = this.B.h[KIDX[key]];
      for (const ex of EXITS) {
        const f = m.flow[key][ex.k]; if (f < 0.002 * mxFlow) continue;
        const b = [a[0] + ex.dz, a[1] + ex.dn], bk = keyOf(b); if (!NUC[bk]) continue;
        const hB = this.B.h[KIDX[bk]], wgt = Math.sqrt(f / mxFlow), r = 0.07 + 0.4 * wgt;
        const tube = new THREE.Mesh(hopTube(a, b, r, 0.1, 0.84, hA, hB, LIFT, OFF), this.mat[ex.k][0]); this.streams.add(tube);
        const core = new THREE.Mesh(hopTube(a, b, 0.045, 0.1, 0.84, hA, hB, LIFT, OFF), this.mat[ex.k][1]); this.streams.add(core);
        // the arrowhead at the end of the stream
        const tip = hopPt(a, b, 0.9, new THREE.Vector3(), hA, hB, LIFT, OFF), back = hopPt(a, b, 0.83, new THREE.Vector3(), hA, hB, LIFT, OFF), dir = tip.clone().sub(back), L = dir.length();
        const cone = new THREE.Mesh(this.cone, this.mat[ex.k][1]); cone.position.copy(tip); cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()); cone.scale.set(0.2 + 0.32 * wgt, Math.max(L, 0.55 + 0.4 * wgt), 0.2 + 0.32 * wgt);
        cone.geometry = this.cone; cone.userData.shared = true; this.streams.add(cone);
        this.flows.push({ a, b, hA, hB, wgt, col: C[ex.col], n: Math.max(1, Math.round(7 * wgt)) });
      }
    }
    KEYS.forEach((key, i) => { const [dz, dn] = dzdn(key), e = m.ends[key]; const l = this.pct[i]; l.visible = e >= 0.0005; if (l.visible) l.set(pct(e)).position.set(XN(dn) - 0.55, this.B.h[i] + 0.6, ZZ(dz) + 0.15); });
  },
  frame(S, dt) {
    const E = clamp(Math.round(S.target.E * 2) / 2, 1, 30), now = S.time;
    if (E !== S.chartE) { if (S.chartE != null) ST.hops.length = 0; S.chartE = E; }
    if (E !== this.shownE) {
      // the shared cone geometry must survive the clean-up: detach the cones first
      this.streams.children.filter((o) => o.geometry === this.cone).forEach((o) => this.streams.remove(o));
      this.rebuild(E);
    }
    // dots flowing along the streams
    const D = this.dots; D.begin();
    for (const f of this.flows) for (let i = 0; i < f.n; i++) {
      const u = 0.1 + 0.74 * ((now * 0.35 + i / f.n) % 1); hopPt(f.a, f.b, u, _v, f.hA, f.hB, LIFT, OFF);
      D.add(_v.x, _v.y, _v.z, f.col, 0.13 + 0.16 * f.wgt, 1.6 * Math.sin(Math.PI * (u - 0.1) / 0.74) + 0.2);
    }
    D.end();
    // single reactions hopping across
    const H = this.hopB, R = this.rings, B = this.B; H.begin(); R.begin();
    for (let i = ST.hops.length - 1; i >= 0; i--) {
      const h = ST.hops[i], age = now - h.t0; if (age < 0) continue;
      const seg = Math.floor(age / 0.55), u = (age / 0.55) % 1, n = h.path.length - 1;
      if (seg > n) { ST.hops.splice(i, 1); continue; }
      if (seg === n) { const p = h.path[n], k = KIDX[keyOf(p)]; R.add(XN(p[1]) + (h.u - 0.5) * 1.6, (k == null ? TOP : B.h[k]) + 0.03, ZZ(p[0]) + 0.6, C.accent, 0.25 + 0.9 * u, 0.7 * (1 - u)); continue; }
      const a = h.path[seg], b = h.path[seg + 1], ex = exitOf(a, b);
      hopPt(a, b, smooth(0, 1, u), _w, B.h[KIDX[keyOf(a)]], B.h[KIDX[keyOf(b)]], LIFT, OFF);
      H.add(_w.x, _w.y + 0.25, _w.z, ex ? C[ex.col] : C.neutron, 0.2, 1.3);
    }
    H.end(); R.end();
    this.top.set(`incoming neutron: ${E.toFixed(1)} MeV`);
  },
  tip(hit) {
    if (!hit || hit.object !== this.B.tiles || hit.instanceId == null || !this.m) return '';
    const key = KEYS[hit.instanceId], n = NUC[key], fl = this.m.flow[key], e = this.m.ends[key];
    const out = [['neutron', fl.n], ['proton', fl.p], ['alpha', fl.a]].filter(([, v]) => v >= 0.001).map(([w, v]) => `${w} out: ${pct(v)}`).join('<br>');
    return `<b>${n.ch}${n.name ? ' · ' + n.name : ''}</b><br>reactions that end here: ${e >= 0.0005 ? pct(e) : 'none'}${out ? '<br>' + out : ''}`;
  },
};
