import { THREE, C, clamp, smooth, SMALL, label, dynLabel, glowSprite, dashedRing } from '../engine.js?v=1c56e83d';
import { INK, SOFT, FAINT, put, nucleusCluster, sigTmc, addVariant } from './common.js?v=1c56e83d';

// ================================================================ step 7: Total Monte Carlo
// Three dials at the top are the engine's inputs (optical well depth, level density, photon strength); each run nudges
// them at random (TASMAN factors, as on the 2D page) and the dials swing to the new values. Below, the capture cross
// section at three energies as discs round a nucleus, each energy drawn at its own scale (disc area proportional to
// sigma; the dashed ring is the best-value inputs). Every run lays one faint disc on each: where the runs agree the rim
// stays crisp, where they disagree it goes fuzzy. A new run arrives as a bright rim that settles into the stack.
const E3 = [[0.01, '10 keV'], [0.5, '500 keV'], [10, '10 MeV']], DXS = SMALL ? 8 : 9.5, DY = -2.6, R0 = SMALL ? 2.6 : 2.8, KY = 6.2, KR = SMALL ? 1.25 : 1.4, NMAX = 150;
const KNOBS = [['omp', 'optical well depth', 'optical well'], ['ld', 'level density', 'level density'], ['psf', 'photon strength', 'photon strength']];
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), WHITE = new THREE.Color(0xdde8ff);

const tmc = {
  cam: SMALL ? [[-3, 2.5, 38], [0, 0.2, 0]] : [[-3.5, 1.8, 33], [0, -0.3, 0]],
  build(g) {
    // the dials
    this.knob = KNOBS.map(([key, name, short], i) => {
      const x = (i - 1) * DXS, grp = put(new THREE.Group(), x, KY, 0); g.add(grp);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(KR, KR * 1.04, 0.6, 48).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2a3550, roughness: 0.35, metalness: 0.55, emissive: C.cool, emissiveIntensity: 0.05 }));
      body.userData.knob = i; grp.add(body);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(KR * 1.02, 0.05, 8, 64), new THREE.MeshBasicMaterial({ color: C.soft, transparent: true, opacity: 0.6 })); rim.position.z = 0.3; grp.add(rim);
      // the scale: ticks round the top, the middle one longer
      const tk = []; for (let k = -4; k <= 4; k++) { const a = Math.PI / 2 - k * 0.32, r0 = KR + 0.18, r1 = KR + (k ? 0.42 : 0.66); tk.push(new THREE.Vector3(Math.cos(a) * r0, Math.sin(a) * r0, 0.3), new THREE.Vector3(Math.cos(a) * r1, Math.sin(a) * r1, 0.3)); }
      grp.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(tk), new THREE.LineBasicMaterial({ color: C.faint })));
      const ptr = new THREE.Group(); ptr.position.z = 0.32; grp.add(ptr);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.16, KR * 0.85, 0.08).translate(0, KR * 0.42, 0), new THREE.MeshStandardMaterial({ color: 0xd6deec, emissive: C.ink, emissiveIntensity: 0.1 })); ptr.add(bar);
      ptr.add(new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), new THREE.MeshStandardMaterial({ color: 0xd6deec, emissive: C.ink, emissiveIntensity: 0.1 })));
      grp.add(put(label(SMALL ? short : name, { size: 0.82, anchor: 'center', color: SOFT }), 0, -KR - 0.75, 0));
      const val = put(dynLabel({ size: 0.9, anchor: 'center', color: INK, weight: 700 }), 0, -KR - 1.75, 0); grp.add(val);
      return { key, ptr, val, show: 0, body };
    });
    g.add(put(label("the engine's inputs, nudged at random for each run", { size: 0.78, anchor: 'center', color: FAINT }), 0, KY + KR + 1.3, 0));
    // the discs: per energy, a fill and a rim per run (two draw calls each), the best-value dashed ring, the nucleus
    const cg = new THREE.CircleGeometry(1, 72), rg = new THREE.RingGeometry(0.975, 1, 96);
    this.E = E3.map(([e, name], i) => {
      const x = (i - 1) * DXS;
      const fill = new THREE.InstancedMesh(cg, new THREE.MeshBasicMaterial({ color: C.neutron, transparent: true, opacity: 0.03, depthWrite: false }), NMAX);
      const rim = new THREE.InstancedMesh(rg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, depthWrite: false }), NMAX);
      [fill, rim].forEach((m) => { m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; g.add(m); }); rim.setColorAt(0, _c.set(C.neutron));
      fill.userData.e = i;
      const ring = dashedRing(R0, 0, C.ink, 0.35, 0.28); ring.rotation.x = Math.PI / 2; ring.position.set(x, DY, 0.04); ring.material.transparent = true; ring.material.opacity = 0.75; ring.material.needsUpdate = true; g.add(ring);
      const nuc = nucleusCluster([[x, DY, 0.3]], { A: 42, Z: 12, radius: 0.62, seed: 5 + i }); g.add(nuc);
      g.add(put(label(name, { size: 1.05, anchor: 'center', color: INK, weight: 700 }), x, DY - R0 * 1.62 - 0.4, 0));
      const sl = put(dynLabel({ size: 0.85, anchor: 'center', color: SOFT, weight: 600 }), x, DY - R0 * 1.62 - 1.55, 0); g.add(sl);
      const hit = new THREE.Mesh(new THREE.CircleGeometry(R0 * 1.5, 32), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(x, DY, 0); hit.userData.e = i; g.add(hit);
      return { e, x, fill, rim, sl, hit, nom: sigTmc(e) };
    });
    this.flash = put(glowSprite(C.cool, 3, 0), 0, KY, 0.5); g.add(this.flash);
    g.add(put(label(SMALL ? 'dashed: best inputs · each disc at its own scale' : 'dashed ring: the best-value inputs · each energy drawn at its own scale (disc area ∝ σ)', { size: 0.76, anchor: 'center', color: FAINT }), 0, DY + R0 * 1.55 + 0.35, 0));
    this.lCap = put(dynLabel({ size: 1.0, anchor: 'center', color: INK, weight: 600, serif: true }), 0, DY - R0 * 1.62 - 2.85, 0); g.add(this.lCap);
    this.pickables = [...this.E.map((d) => d.hit), ...this.knob.map((k) => k.body)]; this.nKey = '';
  },
  enter(S) { if (!S.tmcS.variants.length) for (let i = 0; i < 14; i++) addVariant(S, true); },
  frame(S, dt) {
    const T = S.tmcS, t = S.time; T.qT += dt; if (T.queue > 0 && (T.qT > 0.35 || dt === 0)) { addVariant(S); T.queue--; T.qT = 0; }
    const V = T.variants, k = T.knobs, a = dt > 0 ? 1 - Math.exp(-8 * dt) : 1;
    // dials ease to the latest run's settings, with a small idle tremble
    const tgt = { psf: Math.log(k.psf) / Math.log(1.9), ld: k.ld / 0.9, omp: k.omp / 0.75 };
    this.knob.forEach((kn, i) => {
      kn.show += (tgt[kn.key] - kn.show) * a; kn.ptr.rotation.z = -(clamp(kn.show, -1, 1) * 1.28 + Math.sin(t * 2 + i * 2) * 0.03);
      kn.val.set(kn.key === 'omp' ? `${k.omp >= 0 ? '+' : '−'}${Math.abs(4 * k.omp).toFixed(1)} %` : kn.key === 'ld' ? `${k.ld >= 0 ? '+' : '−'}${Math.abs(30 * k.ld).toFixed(0)} %` : `×${k.psf.toFixed(2)}`);
    });
    const last = V[V.length - 1], newAge = last ? t - last.t0 : 99; this.flash.material.opacity = newAge < 0.6 ? 0.5 * (1 - newAge / 0.6) : 0;
    // the discs: every run one faint disc; the newest grows in and its rim glows white before settling
    this.E.forEach((d) => {
      V.forEach((v, j) => {
        const grow = dt === 0 ? 1 : smooth(0, 0.5, t - v.t0), r = Math.max(1e-3, R0 * Math.sqrt(sigTmc(d.e, v) / d.nom) * grow);
        _m.compose(_v.set(d.x, DY, 0.001 * j), _q, _s.set(r, r, 1)); d.fill.setMatrixAt(j, _m); d.rim.setMatrixAt(j, _m);
        const nw = j === V.length - 1 ? 1 - smooth(0.4, 1.6, t - v.t0) : 0; d.rim.setColorAt(j, _c.set(C.neutron).lerp(WHITE, nw).multiplyScalar(1 + 2.2 * nw));
      });
      d.fill.count = d.rim.count = V.length; d.fill.instanceMatrix.needsUpdate = d.rim.instanceMatrix.needsUpdate = true; if (d.rim.instanceColor) d.rim.instanceColor.needsUpdate = true;
      let txt = '';
      if (V.length >= 4) { let m = 0, s2 = 0; V.forEach((v) => (m += Math.log(sigTmc(d.e, v)))); m /= V.length; V.forEach((v) => (s2 += (Math.log(sigTmc(d.e, v)) - m) ** 2)); txt = ` ±${(100 * Math.sqrt(s2 / V.length)).toFixed(0)} %`; }
      d.sl.set(`σ ≈ ${d.nom >= 1 ? d.nom.toFixed(1) + ' b' : (1000 * d.nom).toFixed(0) + ' mb'}${txt}`);
      d.spread = txt;
    });
    this.lCap.set(`${V.length} runs of the engine, each with its inputs nudged at random`);
  },
  tip(hit, S) {
    if (!hit) return ''; const u = hit.object.userData;
    if (u.knob != null) { const k = S.tmcS.knobs, v = [`${k.omp >= 0 ? '+' : '−'}${Math.abs(4 * k.omp).toFixed(1)} %`, `${k.ld >= 0 ? '+' : '−'}${Math.abs(30 * k.ld).toFixed(0)} %`, `×${k.psf.toFixed(2)}`][u.knob];
      return `<b>${KNOBS[u.knob][1]}</b><br>${['how deep the well the neutron feels on its way in', 'how many states the nucleus can share its energy among', 'how readily the nucleus gives off light'][u.knob]}; the latest run: ${v}.`; }
    if (u.e != null) { const d = this.E[u.e]; return `<b>Capture at ${E3[u.e][1]}</b><br>best value ${d.nom >= 1 ? d.nom.toFixed(2) + ' b' : (1000 * d.nom).toFixed(0) + ' mb'}; spread of the runs${d.spread || ': run a few more'}.`; }
    return '';
  },
};
export default tmc;
