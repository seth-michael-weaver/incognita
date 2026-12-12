import { THREE, C, clamp, lerp, SMALL, REDUCED, glowSprite, fresnelBall, ball, dashed } from '../engine.js?v=842dc8ba';
import { calc, fmtMb, eTxt, COL, COLH, EXIT, INK, SOFT, FAINT, WARM, lab, dlab, segs, Flow, pickW, pillTex, UP } from './common.js?v=842dc8ba';

// ================================================================ step 3: width fluctuations
// The compound nucleus (orange, bottom centre; neutrons arrive from the front) empties through four glass pipes, one per
// kind of exit, summed over all J^pi: compound elastic, the first 2+ level, higher levels and the continuum, capture. A
// pipe's thickness shows its share of the flux (cross-section area proportional to sigma). Above each pipe a bar on the
// ratio chart shows sigma with the correction divided by sigma without (x1 line; up = gains, down = loses) and its badge
// gives the number. "Without correction" / "Moldauer" morph between the two calculations (the 2D chapter's withW).
const EXIT2 = [['compound', 'elastic'], ['first 2⁺', 'level'], ['higher', 'levels'], ['capture']];
const XS = [-9, -3, 3, 9], YM = 7, SP = 3.0, CNP = [0, -2.6, 2.8], CY = 1.7, TOPN = 12.9;
const RY = (r) => YM + clamp(Math.log(r) / Math.LN2, -1, 1) * SP;

const wfcScene = {
  cam: SMALL ? [[0, 5, 36], [0, 3.6, 0]] : [[0.8, 5.4, 28.5], [-1.4, 3.6, 0]],
  build(g) {
    // the ratio chart: x1 line, x0.5 .. x2 gridlines and their labels
    const xl = -11.2, xr = 11.2;
    g.add(segs([[[xl, YM, -0.3], [xr, YM, -0.3]]], C.soft, 0.85));
    lab(g, '×1', xl - 0.3, YM, -0.3, { size: 0.82, anchor: 'right', color: SOFT });
    [1.5, 2, 0.75, 0.5].forEach((r) => { g.add(dashed([[xl, RY(r), -0.3], [xr, RY(r), -0.3]], C.faint, 0.3, 0.22, 0.4)); lab(g, `×${r}`, xl - 0.3, RY(r), -0.3, { size: 0.74, anchor: 'right', color: FAINT }); });
    lab(g, 'σ with correction / σ without', xl - 1.2, RY(2) + 1.05, -0.3, { size: 0.76, anchor: 'left', color: SOFT });
    const bg = new THREE.BoxGeometry(2.2, 1, 0.7); bg.translate(0, 0.5, 0);
    this.bar = []; this.badge = []; this.pill = []; this.closed = []; this.mb = []; this.pipe = []; this.mouth = [];
    const pg = new THREE.CylinderGeometry(1, 1, 1, 24, 1, true); pg.translate(0, 0.5, 0);
    XS.forEach((x, k) => {
      const m = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ color: COL[k], emissive: COL[k], emissiveIntensity: 0.4, roughness: 0.4, transparent: true, opacity: 0.85 }));
      m.position.set(x, YM, 0); m.userData.k = k; g.add(m); this.bar.push(m);
      const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: pillTex(), color: 0x0b1222, transparent: true, opacity: 0.9, depthWrite: false, fog: false })); p.renderOrder = 6; g.add(p); this.pill.push(p);
      const b = dlab(g, x, YM, 0.9, { size: SMALL ? 0.8 : 0.92, anchor: 'center', weight: 600, serif: true }); b.renderOrder = 7; this.badge.push(b);
      this.closed.push(lab(g, 'closed', x, YM + 0.6, 0.5, { size: 0.66, anchor: 'center', color: FAINT }));
      // names at the top (two short lines on phones), cross sections under them
      if (SMALL) EXIT2[k].forEach((t, i) => lab(g, t, x, TOPN + 0.5 - i * 0.95, 0, { size: 0.74, anchor: 'center', color: COLH[k], weight: 600 }));
      else lab(g, EXIT[k], x, TOPN, 0, { size: 0.8, anchor: 'center', color: COLH[k], weight: 600 });
      this.mb.push(dlab(g, x, TOPN - (SMALL ? 1.65 : 0.85), 0, { size: 0.76, anchor: 'center', color: INK }));
      // the pipe from the nucleus to this exit, and its mouth
      const end = new THREE.Vector3(x, CY, 0), a = new THREE.Vector3(...CNP), d = end.clone().sub(a), L = d.length();
      const pm = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ color: COL[k], emissive: COL[k], emissiveIntensity: 0.35, roughness: 0.3, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }));
      pm.position.copy(a); pm.quaternion.setFromUnitVectors(UP, d.normalize()); pm.scale.set(0.1, L, 0.1); pm.userData.k = k; g.add(pm); this.pipe.push(pm);
      const mo = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 8, 40), new THREE.MeshBasicMaterial({ color: COL[k], transparent: true, opacity: 0.8 }));
      mo.position.copy(end); mo.quaternion.copy(pm.quaternion); mo.rotateX(Math.PI / 2); g.add(mo); this.mouth.push(mo);
    });
    // the compound nucleus
    this.cn = ball(C.warm, 0.75, 0.75); this.cn.position.set(...CNP); g.add(this.cn);
    const sh = fresnelBall(1.2, C.warm, 2.4, 0.5); sh.position.copy(this.cn.position); g.add(sh);
    const gl = glowSprite(C.warm, 4.6, 0.4); gl.position.copy(this.cn.position); g.add(gl);
    lab(g, 'compound nucleus', CNP[0] + 1.6, CNP[1] - 0.2, CNP[2], { size: 0.72, anchor: 'left', color: WARM, weight: 600 });
    this.cap1 = dlab(g, 0, -5.2, 2.2, { size: SMALL ? 0.85 : 0.98, anchor: 'center', color: INK, weight: 600, serif: true });
    this.cap2 = dlab(g, 0, -6.35, 2.2, { size: 0.72, anchor: 'center', color: SOFT });
    this.flow = new Flow(g, 300, 0.12); this.spawn = 0; this.inSp = 0; this.key = ''; this.v0 = [0, 0, 0, 0]; this.v1 = [0, 0, 0, 0]; this.sh = [0, 0, 0, 0];
    this.pickables = [...this.bar, ...this.pipe];
  },
  mount(S, el) {
    const on = S.target.withW > 0.5 ? 'w1' : 'w0';
    el.querySelectorAll('[data-act="w0"], [data-act="w1"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.act === on)));
  },
  frame(S, dt) {
    S.Eshow = Math.pow(10, S.lgE); const E = S.Eshow, key = S.lgE.toFixed(3);
    if (key !== this.key) { this.key = key; const h0 = calc().hf(E, 0), h1 = calc().hf(E, 1); this.h0 = h0; this.v0 = [h0.ce, h0.n1, h0.n2, h0.g]; this.v1 = [h1.ce, h1.n1, h1.n2, h1.g]; }
    const wv = clamp(S.withW, 0, 1), v0 = this.v0, v1 = this.v1; let tot = 0;
    for (let k = 0; k < 4; k++) { this.sh[k] = lerp(v0[k], v1[k], wv); tot += this.sh[k]; }
    for (let k = 0; k < 4; k++) {
      const open = v0[k] > 1e-9, rT = open ? v1[k] / v0[k] : 1, r = Math.exp(Math.log(rT) * wv), yR = RY(r), m = this.bar[k];
      m.visible = open; this.closed[k].visible = !open; this.badge[k].visible = this.pill[k].visible = open;
      if (open) {
        const h = Math.max(0.04, Math.abs(yR - YM)); m.position.y = Math.min(yR, YM); m.scale.y = h;
        const b = this.badge[k]; b.set(`×${rT.toFixed(2)}`, COLH[k]); b.position.set(XS[k], yR + (rT >= 1 ? 0.75 : -0.75), 0.9); b.material.opacity = 0.4 + 0.6 * wv;
        const p = this.pill[k], hy = b.scale.y; p.position.copy(b.position); p.position.z -= 0.05; p.scale.set(hy * 2.9, hy * 1.0, 1); p.material.opacity = 0.85 * (0.4 + 0.6 * wv);
      }
      this.mb[k].set(open ? `${fmtMb(this.sh[k])} mb` : '—', open ? INK : FAINT);
      // pipe thickness: radius ~ sqrt(share), so the pipe's cross-section follows the flux
      const s = tot > 0 ? this.sh[k] / tot : 0, rr = open ? 0.07 + 0.62 * Math.sqrt(s) : 0.04;
      this.pipe[k].scale.x = this.pipe[k].scale.z = rr; this.pipe[k].material.opacity = open ? 0.32 : 0.08; this.mouth[k].scale.setScalar(rr + 0.12); this.mouth[k].material.opacity = open ? 0.85 : 0.15;
    }
    this.cap1.set(wv > 0.5 ? "with Moldauer's correction" : 'Hauser–Feshbach without correction');
    this.cap2.set(`compound formation ${fmtMb(this.h0.cn)} mb at ${eTxt(E)}`);
    // particles: neutrons in from the front; out along the pipes at the shares (with or without the correction)
    const fl = this.flow, now = S.time, [ax, ay, az] = CNP;
    if (REDUCED) {
      fl.begin(now);
      for (let k = 0; k < 4; k++) { const n = Math.round(40 * this.sh[k] / Math.max(tot, 1e-9)); for (let q = 0; q < n; q++) { const u = (q + 0.5) / n; fl.add(lerp(ax, XS[k], u), lerp(ay, CY, u), lerp(az, 0, u), COL[k], 1); } }
      for (let q = 0; q < 4; q++) fl.add(ax, ay - 1.3 - 0.9 * q, az + 1.2 + 0.9 * q, C.neutron, 1);
      fl.end(); return;
    }
    this.inSp += dt * 6; while (this.inSp > 1) { this.inSp -= 1; fl.spawn(ax, ay - 4.5, az + 5, ax, ay, az, ax, ay - 2.2, az + 2.4, now, 0.6, C.neutron, 1, true); }
    this.spawn += dt * 22;
    while (this.spawn > 1) { this.spawn -= 1; if (tot <= 0) continue; const k = pickW(this.sh, 4); fl.spawn(ax, ay, az, XS[k], CY, 0, (ax + XS[k]) / 2, (ay + CY) / 2, az / 2, now, 0.9, COL[k], 1); }
    fl.begin(now); fl.end();
  },
  tip(hit) {
    if (!hit) return ''; const k = hit.object.userData.k; if (k == null) return '';
    const v0 = this.v0[k], v1 = this.v1[k]; if (!(v0 > 1e-9)) return `<b>${EXIT[k]}</b><br>closed at this energy`;
    return `<b>${EXIT[k]}</b><br>without correction: ${fmtMb(v0)} mb<br>with Moldauer: ${fmtMb(v1)} mb<br>ratio ×${(v1 / v0).toFixed(2)}`;
  },
};

export default wfcScene;
