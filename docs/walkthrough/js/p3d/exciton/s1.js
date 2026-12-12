import { THREE, C, clamp, lerp, smooth, TAU, SMALL, REDUCED, label, dynLabel, glowSprite, dashedRing, Pool } from '../engine.js?v=1c56e83d';
import { INK, SOFT, FAINT, WARM, SCOL, SHEX, Chart, Ribbon, tag, put, sci, omega, pauli, tagOf, ringTex } from './common.js?v=1c56e83d';

// ================================================================ step 1: counting particle-hole states
// Left: the chart of omega(p, h, E) for 2p1h ... 6p5h on a log scale, read square on; the chosen p is the thick curve,
// the dashed one beside it the same count without the Pauli correction, and a tick on the energy axis marks where the
// corrected curve starts (A_p,h). Right: the Fermi sea as a slowly turning tower of levels (hoops): below the dashed
// orange Fermi level each level holds three nucleons; a hole is one of them missing (an open orange ring); above it the
// particles glow. A new configuration with the chosen p is drawn at random about once a second; faint arcs show which
// holes the lifted nucleons came from.
const L = SMALL
  ? { cx: -8.6, cy: -12.5, w: 15.5, h: 10.5, TX: 0, FY: 6.2, dy: 0.62, R: 1.45 }
  : { cx: -15.4, cy: -6.4, w: 17, h: 12.5, TX: 11.9, FY: -0.1, dy: 0.98, R: 2.05 };
const EMAX = 40, NS = 201, KMIN = -7, KMAX = 7;
const lvY = (k) => L.FY + (k + 0.5) * L.dy;
const s1 = {
  cam: SMALL ? [[-0.6, 0.6, 40], [-0.6, -1.4, 0]] : [[-0.2, 2.9, 36.5], [-0.2, 0.4, 0]],
  build(g) {
    this.pickables = [];
    const ch = (this.ch = new Chart(g, { x: L.cx, y: L.cy, w: L.w, h: L.h, xr: [0, EMAX], yr: [0.1, 1e11], ylog: true, pad: [2.7, SMALL ? 3.2 : 3.6, 2.4, 1.9],
      yt: [[1, '1'], [1e2, '10²'], [1e4, '10⁴'], [1e6, '10⁶'], [1e8, '10⁸'], [1e10, '10¹⁰']], xt: [[0, '0'], [10, '10'], [20, '20'], [30, '30'], [40, '40']],
      title: 'ω(p, h, E): ways to share E, per MeV', xlab: 'E (MeV)' }));
    this.pickables.push(ch.pick);
    this.cur = []; this.ghost = new Ribbon(ch.grp, NS, 0.07, 0xffffff, { dash: [0.45, 0.3], opacity: 0.85, z: 0.025 });
    for (let p = 2; p <= 6; p++) this.cur.push(new Ribbon(ch.grp, NS, 0.08, SCOL[p - 2], { z: 0.03 + 0.002 * p }));
    this.lab = [2, 3, 4, 5, 6].map((p) => { const l = tag({ size: 0.8, anchor: 'left', color: SHEX[p - 2], weight: 600, bg: false }).set(tagOf(p)); ch.grp.add(l); return l; });
    this.dashNote = put(tag({ size: 0.78, anchor: 'right', color: SOFT, weight: 500 }).set('dashed: no Pauli correction'), L.w - 0.2, 0.75, 0.1); ch.grp.add(this.dashNote);
    // the Pauli threshold of the chosen curve: a tick on the energy axis and its value
    this.aTick = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 1.0), new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, depthWrite: false })); ch.grp.add(this.aTick);
    this.aLab = tag({ size: 0.78, anchor: 'left', color: WARM, weight: 600 }); ch.grp.add(this.aLab);
    // ---- the Fermi sea tower
    const T = (this.tower = new THREE.Group()); T.position.set(L.TX, 0, 0); g.add(T);
    const nL = KMAX - KMIN, hoops = new THREE.InstancedMesh(new THREE.TorusGeometry(L.R, 0.035, 6, 72), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false }), nL);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2), s = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3(), c = new THREE.Color();
    for (let k = KMIN; k < KMAX; k++) { hoops.setMatrixAt(k - KMIN, m.compose(v.set(0, lvY(k), 0), q, s)); hoops.setColorAt(k - KMIN, c.set(C.cool).multiplyScalar(k < 0 ? 0.55 : 0.28)); }
    T.add(hoops);
    // a faint glass core, for hover
    const core = new THREE.Mesh(new THREE.CylinderGeometry(L.R + 0.3, L.R + 0.3, (KMAX - KMIN) * L.dy + 0.6, 32, 1, true), new THREE.MeshBasicMaterial({ color: C.cool, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    core.position.set(L.TX, L.FY, 0); core.userData.tower = true; g.add(core); this.pickables.push(core);
    // the Fermi level: a dashed orange ring and a faint disc
    const fr = dashedRing(L.R + 0.55, 0, C.warm, 0.35, 0.25); T.add(put(fr, 0, L.FY, 0));
    const fd = new THREE.Mesh(new THREE.CircleGeometry(L.R + 0.55, 48), new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false })); fd.rotation.x = -Math.PI / 2; fd.position.y = L.FY; T.add(fd);
    g.add(put(label('Fermi level', { size: 0.82, anchor: 'right', color: WARM, weight: 600 }), L.TX - L.R - 1.3, L.FY, 0));
    this.nuc = new Pool(T, 40, SMALL ? 0.28 : 0.34, true);
    this.glows = []; for (let i = 0; i < 6; i++) { const gl = glowSprite(C.warm, 1.5, 0.5); gl.visible = false; T.add(gl); this.glows.push(gl); }
    this.holes = []; for (let i = 0; i < 5; i++) { const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTex(), color: new THREE.Color(C.warm).multiplyScalar(1.2), transparent: true, depthWrite: false })); h.scale.setScalar(0.9); h.visible = false; h.renderOrder = 6; T.add(h); this.holes.push(h); }
    // arcs from the holes to the particles (the lifted nucleons), faint and fading
    this.arcs = []; for (let i = 0; i < 6; i++) { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(25 * 3), 3)); const l = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: C.warm, transparent: true, opacity: 0, depthWrite: false })); l.frustumCulled = false; T.add(l); this.arcs.push(l); }
    this.cap = put(tag({ size: 0.95, anchor: 'center', color: INK, weight: 600 }), L.TX, lvY(KMAX) + 0.9, 0); g.add(this.cap);
    this.cap2 = put(label('one configuration, drawn at random', { size: 0.78, anchor: 'center', color: FAINT }), L.TX, lvY(KMIN - 1) - 0.2, 0); g.add(this.cap2);
    this.pLab = tag({ size: 0.8, anchor: 'left', color: '#9fd0ff', weight: 600, bg: false }).set('particle'); this.hLab = tag({ size: 0.8, anchor: 'left', color: WARM, weight: 600, bg: false }).set('hole');
    g.add(this.pLab, this.hLab);
    this.key = ''; this.cfg = null; this.cfgT = 0; this.ang = 0.5; this.pts = null;
  },
  enter(S) { this.cfg = null; },
  newCfg(pSel) {
    const r = Math.random, used = new Set(), pick = (lo, hi) => { let k; do { k = lo + Math.floor(r() * (hi - lo)); } while (used.has(k)); used.add(k); return k; };
    const parts = [], holes = []; for (let i = 0; i < pSel; i++) parts.push(pick(0, 7)); for (let i = 0; i < pSel - 1; i++) holes.push(pick(-7, 0));
    // which of the three slots on a hole's level is empty, and where on its level each particle sits
    const hs = holes.map(() => Math.floor(r() * 3)), ps = parts.map(() => r() * TAU);
    this.cfg = { p: pSel, parts, holes, hs, ps, t: 0 };
  },
  frame(S, dt) {
    const pSel = clamp(Math.round(S.pp), 2, 6), on = clamp(S.pauliOn, 0, 1), ch = this.ch;
    // ---- the curves (rebuilt only when the choice or the Pauli switch moves)
    const key = pSel + '|' + on.toFixed(3);
    if (key !== this.key) {
      this.key = key; const ends = [];
      for (let p = 2; p <= 6; p++) {
        const h = p - 1, P = [], Q = [];
        for (let i = 0; i < NS; i++) {
          const e = (EMAX * i) / (NS - 1), v1 = omega(p, h, e, true), v0 = omega(p, h, e, false), v = lerp(v0, v1, on);
          P.push(v > 0.1 && v < 1e11 ? [ch.X(e), ch.Y(v)] : null); Q.push(v0 > 0.1 && v0 < 1e11 ? [ch.X(e), ch.Y(v0)] : null);
        }
        const rb = this.cur[p - 2], sel = p === pSel; rb.w = sel ? 0.17 : 0.07; rb.mat.opacity = sel ? 1 : 0.5; rb.z = sel ? 0.05 : 0.03; rb.set(P);
        if (sel) { this.ghost.set(Q); this.ghost.mat.color.setHex(SCOL[p - 2]); }
        let last = null; for (let i = P.length - 1; i >= 0; i--) if (P[i]) { last = P[i]; break; }
        ends.push({ p, y: last ? last[1] : 0, x: last ? last[0] : 0 });
      }
      // the names sit just right of where each curve leaves the plot, pushed apart so they never overlap
      ends.sort((a, b) => a.y - b.y); const gap = SMALL ? 1.05 : 0.85;
      for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + gap);
      const over = ends[ends.length - 1].y - (L.h + 0.2); if (over > 0) for (const e of ends) e.y -= over;
      for (let i = ends.length - 2; i >= 0; i--) ends[i].y = Math.min(ends[i].y, ends[i + 1].y - gap);
      for (const e of ends) { const l = this.lab[e.p - 2], sel = e.p === pSel; l.position.set(L.w + 0.3, e.y, 0.1); l.material.opacity = sel ? 1 : 0.62; const sc = (SMALL ? 1.35 : 1) * (sel ? 0.95 : 0.78); l.scale.set(sc * (l.material.map.image.width / 128), sc, 1); }
      const a = pauli(pSel, pSel - 1, true);
      this.aTick.position.set(ch.X(a), 0.5, 0.06); this.aLab.set(`Pauli: starts at A = ${a.toFixed(2)} MeV`).position.set(ch.X(a) + 0.25, 1.35 + (pSel - 2) * 0.0, 0.1);
    }
    this.ghost.mesh.visible = this.dashNote.visible = on > 0.5;
    this.aTick.visible = this.aLab.visible = on > 0.5; this.aTick.material.opacity = this.aLab.material.opacity = smooth(0.5, 0.9, on);
    // ---- the tower: a new random configuration about once a second (held still with reduced motion)
    if (dt > 0) { this.ang += dt * 0.22; this.cfgT += dt; }
    if (!this.cfg || this.cfg.p !== pSel || this.cfgT > 1.15) { this.cfgT = 0; this.newCfg(pSel); }
    const cfg = this.cfg; cfg.t += dt; const grow = REDUCED || dt === 0 ? 1 : smooth(0, 0.25, cfg.t), T = this.tower, R = L.R;
    T.rotation.y = this.ang;
    const nuc = this.nuc; nuc.begin();
    for (let k = KMIN; k < 0; k++) {
      const hi = cfg.holes.indexOf(k);
      for (let j = 0; j < 3; j++) { if (hi >= 0 && cfg.hs[hi] === j) continue; const a = (j * TAU) / 3 + k * 0.7; nuc.add(R * Math.cos(a), lvY(k), R * Math.sin(a), C.neutron, 1, 0.8); }
    }
    cfg.holes.forEach((k, i) => { const a = (cfg.hs[i] * TAU) / 3 + k * 0.7, h = this.holes[i]; h.visible = true; h.position.set(R * Math.cos(a), lvY(k), R * Math.sin(a)); h.scale.setScalar(0.92 * grow + 0.001); });
    for (let i = cfg.holes.length; i < 5; i++) this.holes[i].visible = false;
    cfg.parts.forEach((k, i) => { const a = cfg.ps[i], x = R * Math.cos(a), z = R * Math.sin(a), y = lvY(k); nuc.add(x, y, z, C.neutron, 1.05 * grow, 1.25); const gl = this.glows[i]; gl.visible = true; gl.position.set(x, y, z); gl.material.opacity = 0.5 * grow; });
    for (let i = cfg.parts.length; i < 6; i++) this.glows[i].visible = false;
    nuc.end();
    // arcs: hole i -> particle i (the extra particle is the neutron that came in)
    const fade = REDUCED || dt === 0 ? 0.35 : 0.55 * (1 - smooth(0.2, 1.0, cfg.t));
    this.arcs.forEach((l, i) => {
      if (i >= cfg.holes.length || fade < 0.01) { l.visible = false; return; } l.visible = true; l.material.opacity = fade;
      const k0 = cfg.holes[i], a0 = (cfg.hs[i] * TAU) / 3 + k0 * 0.7, k1 = cfg.parts[i], a1 = cfg.ps[i], pa = l.geometry.attributes.position.array;
      for (let s = 0; s <= 24; s++) { const u = s / 24, a = lerp(a0, a1, u), r = R * (1 + 0.35 * Math.sin(Math.PI * u)); pa[s * 3] = r * Math.cos(a); pa[s * 3 + 1] = lerp(lvY(k0), lvY(k1), u); pa[s * 3 + 2] = r * Math.sin(a); }
      l.geometry.attributes.position.needsUpdate = true;
    });
    this.cap.set(`${pSel} particles, ${pSel - 1} holes`);
    // name one particle and one hole: the highest particle, the lowest hole (on the right of the tower)
    const kp = Math.max(...cfg.parts), kh = Math.min(...cfg.holes);
    this.pLab.position.set(L.TX + R + 0.7, lvY(kp), 0); this.hLab.position.set(L.TX + R + 0.7, lvY(kh), 0);
  },
  tip(hit, S) {
    if (!hit) return ''; const pSel = clamp(Math.round(S.pp), 2, 6);
    if (hit.object.userData.tower) return `<b>${pSel} particles, ${pSel - 1} holes</b><br>Below the Fermi level each level holds three nucleons; a hole (open orange ring) is one of them missing. The particles above glow. Each new picture is another of the many ways to share the energy.`;
    const lp = this.ch.local(hit); if (!lp) return '';
    const e = clamp(this.ch.xAt(lp.x), 0, EMAX), h = pSel - 1, v1 = omega(pSel, h, e, true), v0 = omega(pSel, h, e, false);
    return `<b>E = ${e.toFixed(1)} MeV, ${tagOf(pSel)}</b><br>with the Pauli correction: ${v1 > 0 ? sci(v1) : 'none (below the threshold)'} per MeV<br>without it: ${sci(v0)} per MeV`;
  },
};
export default s1;
