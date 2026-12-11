import { THREE, C, HEX, clamp, lerp, smooth, TAU, rng, gauss, SMALL, label, dynLabel, glowSprite, hazeColumn, fresnelBall, ball, hoop, dashedRing, line, dashed, setLine, arrow, Sparks, Pool, Photons, packNucleons, protonSet, nucleonMesh, ui } from '../engine.js';
import { BR, ECONT, FAINT, FNB, FSWEEP, FT, INK, LV, SN_SHOW, SOFT, Sa, Sn, Sp, Z0, _c, _m, _q, _s, _v, bind, buildFT, fCatch, fE, fNear, fingerLoad, fmtMag, fmtTime, put, ringStack, sup, weisskopf } from './common.js';

// ================================================================ step 3: energy levels, and dropping down
// The levels of iron-56 as a staircase on a curved stage facing you: height is energy (read it on the ruler), each slab one
// level with its spin and parity; the ground state is the long floor band. Above 4.9 MeV the levels crowd into a faint
// continuum; the dashed line at the top is S_n.
const KL = 1.75, AR = 13, AC = 6, YL = (E) => E * KL, TH0 = 1.0, thI = (i) => lerp(-TH0, TH0, (i - 1) / (LV.length - 2));
const arcP = (th, y, r = AR) => new THREE.Vector3(r * Math.sin(th), y, AC - r * Math.cos(th));
const platTop = (i, th = 0) => (i === 0 ? arcP(th, 0.14, AR - 0.9) : arcP(thI(i), YL(LV[i][0]) + 0.1));
function hopCurve(a, b, bi) {
  const A = platTop(a), B = platTop(b, thI(a) - 0.05 * bi), m = A.clone().add(B).multiplyScalar(0.5), inw = new THREE.Vector3(-m.x, 0, AC - m.z).normalize();
  return new THREE.QuadraticBezierCurve3(A, m.addScaledVector(inw, 1.4 + bi * 1.5).add(new THREE.Vector3(0, 0.7, 0)), B);
}
const levels = {
  cam: [[2, 12, 37], [1.5, 7.5, -3]],
  build(g) {
    this.plats = [];
    const band = new THREE.Mesh(new THREE.RingGeometry(AR - 1.3, AR + 1.3, 96, 1, Math.PI / 2 - TH0 - 0.18, 2 * TH0 + 0.36), new THREE.MeshStandardMaterial({ color: 0x8794ad, emissive: C.ink, emissiveIntensity: 0.08, roughness: 0.55, side: THREE.DoubleSide }));
    band.rotation.x = -Math.PI / 2; band.position.set(0, 0, AC); g.add(band); this.plats[0] = band;
    const sg = new THREE.BoxGeometry(2.0, 0.2, 1.5);
    for (let i = 1; i < LV.length; i++) {
      const p = platTop(i), m = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: 0x6f85b0, emissive: C.cool, emissiveIntensity: 0.12, roughness: 0.5 }));
      m.position.set(p.x, p.y - 0.1, p.z); m.rotation.y = -thI(i); g.add(m); this.plats[i] = m;
      const [E, jp] = LV[i];
      g.add(put(label(jp.replace('+', '⁺').replace('−', '⁻'), { size: 0.85, anchor: 'center', color: INK, weight: 600 }), p.x, p.y + 0.75, p.z));
      g.add(put(label(`${E.toFixed(2)}`, { size: 0.62, anchor: 'center', color: FAINT }), p.x, p.y + 1.45, p.z));
    }
    g.add(put(label('0⁺  ground state', { size: 0.9, anchor: 'center', color: INK, weight: 600 }), 0, -1.0, AC - AR + 1.8));
    // the energy ruler, at the left end of the stage
    const rp = arcP(TH0 + 0.34, 0); g.add(line([[rp.x, 0, rp.z], [rp.x, YL(SN_SHOW + 0.4), rp.z]], C.soft, 0.6));
    for (let E = 0; E <= 5; E++) { g.add(line([[rp.x - 0.3, YL(E), rp.z], [rp.x + 0.3, YL(E), rp.z]], C.soft, 0.8)); g.add(put(label(`${E}`, { size: 0.75, anchor: 'left', color: SOFT }), rp.x + 0.5, YL(E), rp.z)); }
    g.add(put(label('MeV', { size: 0.75, anchor: 'left', color: SOFT }), rp.x + 0.5, YL(5.6), rp.z));
    // the continuum: slivers too many to list, crowding upward
    const nC = 160, r = rng(57), chip = new THREE.InstancedMesh(new THREE.BoxGeometry(1.1, 0.05, 0.9), new THREE.MeshStandardMaterial({ color: 0x55617a, emissive: 0x2c3650, emissiveIntensity: 0.4, transparent: true, opacity: 0.4 }), nC);
    for (let k = 0; k < nC; k++) { const E = ECONT + (SN_SHOW - ECONT) * Math.pow(k / nC, 0.7), th = lerp(-TH0, TH0, r()), p = arcP(th, YL(E)); _q.setFromAxisAngle(_v.set(0, 1, 0), -th); chip.setMatrixAt(k, _m.compose(p, _q, _s.setScalar(1))); }
    _q.identity(); g.add(chip);
    const lc = arcP(0, YL(8.2)); g.add(put(label('continuum: too many levels to list', { size: 1.0, anchor: 'center', color: SOFT }), lc.x, lc.y, lc.z + 1.5));
    const sp = []; for (let k = 0; k <= 64; k++) sp.push(arcP(lerp(-TH0 - 0.2, TH0 + 0.34, k / 64), YL(SN_SHOW)));
    g.add(dashed(sp, C.neutron, 0.6, 0.4));
    const ls = arcP(0, YL(SN_SHOW) + 1.1); g.add(put(label(`above this line, Sₙ ≈ ${SN_SHOW} MeV, a neutron can leave`, { size: 0.95, anchor: 'center', color: HEX(C.neutron) }), ls.x, ls.y, ls.z));
    g.add(put(label('path width and % = measured odds of each hop', { size: 0.85, anchor: 'center', color: SOFT, serif: true, italic: true }), 0, -3.7, AC - AR + 2.5));
    this.lState = put(dynLabel({ size: 1.05, anchor: 'center', weight: 600, color: INK }), 0, -2.35, AC - AR + 2.5); g.add(this.lState);
    this.ph = new Photons(g, 24); this.phq = []; this.phl = [0, 1, 2, 3].map(() => { const l = dynLabel({ size: 0.95, anchor: 'center', weight: 700, color: HEX(C.photon) }); l.visible = false; g.add(l); return l; });
    this.ball = ball(C.warm, 0.62, 0.9); this.glow = glowSprite(C.warm, 3.6, 0.7); this.flash = glowSprite(C.warm, 9, 0); this.br = new THREE.Group(); this.trails = new THREE.Group(); this.brs = []; this.bkey = this.tkey = null;
    g.add(this.ball, this.glow, this.flash, this.br, this.trails);
  },
  enter(S) { const d = S.drops[S.drops.length - 1]; if (!d || S.time - d.t0 > 9) S.handlers.drop(); },
  // one nucleus at a time: it is lifted to the top level, then at each level the ways down appear with their odds, the
  // chosen one lights, the ball slides down it and a photon leaves carrying the difference. Earlier routes stay faint.
  frame(S, dt) {
    const now = S.time, RISE = 1.1, CHOOSE = 0.9, FALL = 0.65, HOP = CHOOSE + FALL, d = S.drops[S.drops.length - 1];
    this.ph.update(dt); this.updPh(now);
    if (!d) return;
    const age = Math.max(0, now - d.t0), top = d.path[0], h = age - RISE, kk = h < 0 ? -1 : Math.min(Math.floor(h / HOP), d.path.length - 1), done = kk >= d.path.length - 1;
    // trails: earlier routes faint, this one as far as it has got
    const tkey = S.drops.map((x) => x.t0).join('|') + ':' + kk;
    if (tkey !== this.tkey) {
      this.tkey = tkey; this.trails.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); this.trails.clear();
      S.drops.forEach((x) => {
        const act = x === d, n = act ? Math.max(0, kk) : x.path.length - 1;
        for (let k = 0; k < n; k++) {
          const a = x.path[k], b = x.path[k + 1], bi = Math.max(0, (BR[a] || []).findIndex(([t]) => t === b));
          this.trails.add(new THREE.Mesh(new THREE.TubeGeometry(hopCurve(a, b, bi), 24, act ? 0.09 : 0.05, 6), new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: act ? 0.75 : 0.2, depthWrite: false })));
        }
      });
    }
    // the branches out of the current level
    const from = kk < 0 ? top : d.path[kk], to = done || kk < 0 ? from : d.path[kk + 1], local = kk < 0 ? 0 : h - kk * HOP, bkey = kk < 0 || done ? '' : `${d.t0}:${kk}`;
    if (bkey !== this.bkey) {
      this.bkey = bkey; this.br.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); }); this.br.clear(); this.brs = [];
      if (bkey) (BR[from] || []).forEach(([t, pr], bi) => {
        const curve = hopCurve(from, t, bi), tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.06 + 0.26 * pr, 10), new THREE.MeshStandardMaterial({ color: C.photon, emissive: C.photon, emissiveIntensity: 0.4, transparent: true, opacity: 0, depthWrite: false }));
        const mp = curve.getPoint(0.5), l = put(label(`${Math.round(pr * 100)}%`, { size: 1.0, anchor: 'center', color: HEX(C.photon), weight: 700 }), mp.x, mp.y + 0.9, mp.z);
        this.br.add(tube, l); this.brs.push({ tube, l, chosen: t === to });
      });
    }
    const grow = smooth(0, 0.3, local), pick = smooth(CHOOSE * 0.55, CHOOSE * 0.85, local);
    this.brs.forEach(({ tube, l, chosen }) => {
      const o = chosen ? lerp(0.45, 0.65, pick) : lerp(0.45, 0.08, pick); tube.material.opacity = o * grow; tube.material.emissiveIntensity = chosen ? 0.25 + 0.3 * pick : 0.25; l.material.opacity = (chosen ? 1 : lerp(1, 0.25, pick)) * grow;
    });
    // the ball
    const P = new THREE.Vector3(), lift = new THREE.Vector3(0, 0.62, 0);
    if (kk < 0) { const f = smooth(0, 1, age / RISE), A = platTop(0, thI(top)), B = platTop(top); P.lerpVectors(A, B, f); P.y += Math.sin(Math.PI * f) * 1.5; }
    else if (done) P.copy(platTop(0, thI(d.path[d.path.length - 2]) - 0.05 * Math.max(0, (BR[d.path[d.path.length - 2]] || []).findIndex(([t]) => t === 0))));
    else if (local < CHOOSE) { P.copy(platTop(from)); P.y += 0.12 * Math.sin(local * 14) * (1 - pick); }
    else { const bi = Math.max(0, (BR[from] || []).findIndex(([t]) => t === to)); P.copy(hopCurve(from, to, bi).getPoint(smooth(0, 1, (local - CHOOSE) / FALL))); }
    P.add(lift); this.ball.position.copy(P); this.glow.position.copy(P);
    // photon out at the start of each fall, carrying the energy difference
    if (kk >= 0 && !done && local >= CHOOSE && d.emitted <= kk) {
      d.emitted = kk + 1; const out = new THREE.Vector3(-P.x, 0, AC - P.z).normalize(); out.y = 0.45; out.normalize();
      this.ph.spawn(P, out, { speed: 7, life: 2.2, len: 2.6 }); this.phq.push({ t0: now, p0: P.clone(), dir: out, txt: `γ ${(LV[from][0] - LV[to][0]).toFixed(2)} MeV` });
    }
    // flashes: energy in at the start, landing at the end
    const fl = Math.max(1 - age / 0.5, done ? 1 - (h - (d.path.length - 1) * HOP) / 0.8 : 0, 0); this.flash.material.opacity = 0.7 * clamp(fl, 0, 1); this.flash.position.copy(kk < 0 ? platTop(0, thI(top)) : P);
    this.plats.forEach((m, i) => { const on = i === (kk < 0 ? -1 : done ? 0 : from); m.material.emissive.setHex(on ? C.warm : i ? C.cool : C.ink); m.material.emissiveIntensity = on ? 0.55 : i ? 0.12 : 0.08; });
    const E = (i) => LV[i][0].toFixed(2), nG = d.path.length - 1;
    this.lState.set(kk < 0 ? `excited: lifted to ${E(top)} MeV` : done ? `ground state again: ${nG} photon${nG > 1 ? 's' : ''}, route ${d.path.map(E).join(' → ')}` : local < CHOOSE ? `at ${E(from)} MeV: which way down?` : `down to ${E(to)} MeV, a photon carries off ${(LV[from][0] - LV[to][0]).toFixed(2)} MeV`, done ? INK : HEX(C.warm));
  },
  updPh(now) {
    this.phq = this.phq.filter((q) => now - q.t0 < 2.2); this.phl.forEach((l, i) => {
      const q = this.phq[this.phq.length - 1 - i]; l.visible = !!q; if (!q) return; const a = now - q.t0;
      l.set(q.txt).position.copy(q.p0).addScaledVector(q.dir, 7 * a).add(new THREE.Vector3(0, 0.9, 0)); l.material.opacity = 1 - smooth(1.4, 2.2, a);
    });
  },
};

export default levels;
