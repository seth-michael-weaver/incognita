import { THREE, C, clamp, lerp, smooth, SMALL, REDUCED, label, glowSprite, Pool } from '../engine.js?v=1c56e83d';
import { INK, SOFT, FAINT, WARM, BLUE, SCOL, SHEX, tag, put, chainOf, tagOf } from './common.js?v=1c56e83d';

// ================================================================ step 3: the chain in time
// The staircase again, now with a glass tube on every stage and a big tank at the bottom (the compound nucleus). The
// orange level in each tube is the share P(n, t) of the nuclei at that stage, from the master equation integrated to the
// time on the clock (units of 10^-22 s; it runs to 8 and starts again). Orange sparks carry the flow down the stairs
// (at the rate lambda+ P), blue ones are neutrons leaving (at the rate W P). The blue gauge at the bottom adds up what
// has escaped so far, against the share that escapes in the end.
const L = SMALL
  ? { x0: -8.4, dx: 3.3, y0: 2.6, dy: 1.0, TR: 0.62, TH: 4.2, cx: 8.4, cy: -3.4, KR: 1.0, gy: -8.2, gx0: -8.4, gx1: 8.4 }
  : { x0: -11, dx: 4.3, y0: 3.0, dy: 1.2, TR: 0.85, TH: 5.2, cx: 11.2, cy: -3.6, KR: 1.4, gy: -7.2, gx0: -11, gx1: 11 };
const PERIOD = 7, TEND = 8, NS = 240, TSC = 1e-22, SPK = 3e-21;
const s3 = {
  cam: SMALL ? [[-0.5, 3.7, 29.5], [-0.5, 0.15, 0]] : [[0.4, 6.0, 33.5], [0.4, 1.9, 0]],
  build(g) {
    this.pickables = []; this.pos = [];
    const glass = new THREE.MeshStandardMaterial({ color: 0x9fc8ff, emissive: C.cool, emissiveIntensity: 0.05, transparent: true, opacity: 0.05, envMapIntensity: 0.3, depthWrite: false, side: THREE.DoubleSide, roughness: 0.15 });
    const liq = new THREE.MeshStandardMaterial({ color: C.warm, emissive: C.warm, emissiveIntensity: 0.3, roughness: 0.75, envMapIntensity: 0.15 });
    const plat = new THREE.MeshStandardMaterial({ color: 0x22304c, emissive: C.cool, emissiveIntensity: 0.16, roughness: 0.3, metalness: 0.25 });
    this.liq = []; this.pct = [];
    for (let i = 0; i <= 5; i++) {
      const last = i === 5, x = last ? L.cx : L.x0 + i * L.dx, y = last ? L.cy : L.y0 - i * L.dy, r = last ? L.KR : L.TR, H = L.TH;
      this.pos.push(new THREE.Vector3(x, y, 0));
      if (!last) { const p = new THREE.Mesh(new THREE.BoxGeometry(L.dx * 0.82, 0.3, 2.4), plat); p.position.set(x, y - 0.15, 0); g.add(p); }
      else { const b = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.7, r + 0.5, 0.4, 40), new THREE.MeshStandardMaterial({ color: 0x3a2412, emissive: C.warm, emissiveIntensity: 0.25, roughness: 0.4 })); b.position.set(x, y - 0.2, 0); g.add(b); }
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(r, r, H, 36, 1, true), glass); tube.position.set(x, y + H / 2, 0); tube.userData.stage = i; g.add(tube); this.pickables.push(tube);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.045, 6, 48), new THREE.MeshBasicMaterial({ color: last ? C.warm : SCOL[i] })); rim.rotation.x = Math.PI / 2; rim.position.set(x, y + H, 0); g.add(rim);
      const lg = new THREE.CylinderGeometry(r * 0.9, r * 0.9, 1, 32); lg.translate(0, 0.5, 0);
      const lm = new THREE.Mesh(lg, liq); lm.position.set(x, y + 0.02, 0); lm.scale.y = 0.001; g.add(lm); this.liq.push(lm);
      const pl = tag({ size: 0.82, anchor: 'center', color: INK, weight: 600, bg: false }); pl.position.set(x, y + H + 0.7, 0); g.add(pl); this.pct.push(pl);
      g.add(put(label(last ? 'compound' : `n = ${2 * i + 3}`, { size: 0.86, anchor: 'center', color: last ? WARM : SHEX[i], weight: 600 }), x, y - 0.95, 1.4));
      if (!last && !SMALL) g.add(put(label(tagOf(i + 2), { size: 0.74, anchor: 'center', color: FAINT }), x, y - 1.8, 1.4));
    }
    // the scale of the tubes: full = 100 %
    g.add(put(label('100 %', { size: 0.72, anchor: 'right', color: FAINT }), this.pos[0].x - L.TR - 0.3, this.pos[0].y + L.TH, 0));
    g.add(put(label('0', { size: 0.72, anchor: 'right', color: FAINT }), this.pos[0].x - L.dx * 0.41 - 0.3, this.pos[0].y + 0.15, 0));
    this.glow = glowSprite(C.warm, L.KR * 5, 0.2); this.glow.position.set(L.cx, L.cy + 1, 0); g.add(this.glow);
    // the clock
    this.clock = put(tag({ size: SMALL ? 1.1 : 1.25, anchor: 'center', color: INK, weight: 600, serif: true }), 0, this.pos[0].y + L.TH + 2.4, 0); g.add(this.clock);
    // the escaped-so-far gauge: a horizontal glass tube, 0 to 100 %, the final share marked
    const GL = L.gx1 - L.gx0, gx = (L.gx0 + L.gx1) / 2;
    const gt = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, GL, 32, 1, true), glass); gt.rotation.z = Math.PI / 2; gt.position.set(gx, L.gy, 0); gt.userData.gauge = true; g.add(gt); this.pickables.push(gt);
    const fg = new THREE.CylinderGeometry(0.36, 0.36, 1, 24); fg.rotateZ(-Math.PI / 2); fg.translate(0.5, 0, 0);
    this.gf = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ color: C.neutron, emissive: C.neutron, emissiveIntensity: 0.7, roughness: 0.3 })); this.gf.position.set(L.gx0, L.gy, 0); this.gf.scale.x = 0.001; g.add(this.gf);
    this.gmark = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.3, 0.08), new THREE.MeshBasicMaterial({ color: 0xcfe2ff })); g.add(this.gmark);
    [0, 0.25, 0.5, 0.75, 1].forEach((f) => g.add(put(label(`${Math.round(f * 100)} %`, { size: 0.7, anchor: 'center', color: FAINT }), L.gx0 + GL * f, L.gy - 1.0, 0)));
    this.gLab = put(tag({ size: SMALL ? 0.85 : 0.92, anchor: 'left', color: BLUE, weight: 600, bg: false }), L.gx0 - 0.2, L.gy + 1.1, 0); g.add(this.gLab);
    // sparks: the flow down (orange) and the neutrons out (blue)
    this.pool = new Pool(g, 160, 0.2); this.fl = []; this.v = new THREE.Vector3();
    this.t0 = 0; this.mk = null;
  },
  enter(S) { this.t0 = S.time; this.fl.length = 0; this.mk = null; },
  frame(S, dt) {
    const Cc = chainOf(S, S.Ein), st = Cc.st, n = st.length;
    if (this.mk !== Cc) { this.mk = Cc; this.t0 = S.time; this.fl.length = 0; }
    const el = Math.max(0, S.time - this.t0), ph = REDUCED ? 1.5 / TEND : Math.min(1, (el % PERIOD) / (PERIOD - 1)), tNow = ph * TEND * TSC, h = tNow / NS;
    // the master equation, integrated from t = 0 (the 2D chapter's scheme)
    const P = this.P || (this.P = new Float64Array(6)), out = this.out || (this.out = new Float64Array(5)), d = this.d || (this.d = new Float64Array(6));
    P.fill(0); out.fill(0); P[0] = 1;
    for (let k = 0; k < NS; k++) { d.fill(0); for (let i = 0; i < n; i++) { const loss = (st[i].lp + st[i].W) * P[i] * h; d[i] -= loss; d[i + 1] += st[i].lp * P[i] * h; out[i] += st[i].W * P[i] * h; } for (let i = 0; i <= n; i++) P[i] = Math.max(0, P[i] + d[i]); }
    for (let i = 0; i <= 5; i++) {
      this.liq[i].scale.y = Math.max(0.001, P[i] * (L.TH - 0.05));
      this.pct[i].set(P[i] > 0.005 ? `${(100 * P[i]).toFixed(0)} %` : '', i === 5 ? '#ffc08a' : '#e8ecf3');
    }
    this.glow.material.opacity = 0.12 + 0.3 * P[5];
    const em = out.reduce((s, v) => s + v, 0), GL = L.gx1 - L.gx0;
    this.gf.scale.x = Math.max(0.001, em * GL); this.gmark.position.set(L.gx0 + GL * Cc.emitted, L.gy, 0);
    this.gLab.set(SMALL ? `emitted so far ${(100 * em).toFixed(1)} % (in the end ${(100 * Cc.emitted).toFixed(1)} %)` : `emitted before equilibrium: ${(100 * em).toFixed(1)} % (of ${(100 * Cc.emitted).toFixed(1)} % in the end)`);
    this.clock.set(`t = ${(tNow / TSC).toFixed(2)} × 10⁻²² s`);
    // sparks: down the stairs at the rate lambda+ P, out of the tubes at the rate W P (frozen with reduced motion)
    // one scale for both kinds, so blue against orange is the true W against lambda+ (accumulated, not random draws)
    const ac = this.ac || (this.ac = new Float64Array(10));
    if (dt > 0 && ph < 1) {
      for (let i = 0; i < n; i++) {
        ac[i] += st[i].lp * P[i] * dt * SPK; ac[5 + i] += st[i].W * P[i] * dt * SPK;
        while (ac[i] >= 1) { ac[i] -= 1; this.fl.push({ i, t0: S.time, out: false }); }
        while (ac[5 + i] >= 1) { ac[5 + i] -= 1; this.fl.push({ i, t0: S.time, out: true, a: ((this.nk = (this.nk || 0) + 1) * 0.618034) % 1 }); }
      }
      if (this.fl.length > 150) this.fl.splice(0, this.fl.length - 150);
    } else if (ph >= 1) ac.fill(0);
    const pool = this.pool, v = this.v; pool.begin();
    for (let k = this.fl.length - 1; k >= 0; k--) {
      const q = this.fl[k], a = dt > 0 ? S.time - q.t0 : 0.5, A0 = this.pos[q.i], top = A0.y + 0.1 + P[q.i] * L.TH;
      if (q.out) {
        if (a > 1.6) { this.fl.splice(k, 1); continue; }
        const f = 1 - smooth(1.1, 1.6, a); pool.add(A0.x + (q.a - 0.5) * 2.4 * a, top + 2.6 * a, 3.6 * a, C.neutron, 1.7 * Math.max(f, 0.2), 1.8 * f + 0.2);
      } else {
        if (a > 0.7) { this.fl.splice(k, 1); continue; }
        const B = this.pos[q.i + 1], u = a / 0.7, x = lerp(A0.x + L.TR, B.x - (q.i + 1 === 5 ? L.KR : L.TR), u), y = lerp(A0.y + 0.4, B.y + 0.4, u) + 1.1 * Math.sin(Math.PI * u);
        pool.add(x, y, 1.3, C.warm, 1, 1.4);
      }
    }
    pool.end();
    this.S = S; this.Pnow = P; this.emNow = em;
  },
  tip(hit, S) {
    if (!hit || !this.Pnow) return ''; const u = hit.object.userData, Cc = chainOf(S, S.Ein);
    if (u.gauge) return `<b>Emitted so far: ${(100 * this.emNow).toFixed(1)} %</b><br>The neutrons sent out before the nucleus settles. The light tick is where it ends: ${(100 * Cc.emitted).toFixed(1)} %.`;
    if (u.stage === 5) return `<b>Compound nucleus: ${(100 * this.Pnow[5]).toFixed(0)} %</b><br>The nuclei that got through every stage without sending a neutron out. They are handed to the compound nucleus, whose decay is the evaporation of the next step.`;
    if (u.stage != null) { const q = Cc.st[u.stage]; return `<b>n = ${q.n} (${tagOf(q.p)}): ${(100 * this.Pnow[u.stage]).toFixed(0)} % now</b><br>lifetime τ = ${(q.tau / 1e-22).toFixed(2)} × 10⁻²² s<br>fills from the stage before, empties into the next one (λ⁺) and into the continuum (W)`; }
    return '';
  },
};
export default s3;
