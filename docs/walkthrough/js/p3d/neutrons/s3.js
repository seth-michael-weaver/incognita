import { THREE, C, HEX, clamp, lerp, smooth, SMALL, REDUCED, camera, label, dynLabel, glowSprite, Pool, packNucleons, nucleonMesh } from '../engine.js?v=414fe9c9';
import { INK, SOFT, FAINT, put, _m, _q, _s, _v, _c } from './common.js?v=414fe9c9';

// ================================================================ step 3: a slow neutron splits uranium-235 (a sketch)
// The 2D chapter's story, in space: a slow neutron drifts in and is swallowed by U-235 (235 nucleons, 92 protons); the
// U-236 it makes is hot (glows orange) and wobbles, stretches into two lobes joined by a thinning neck, and breaks into
// barium-141 (56 p) and krypton-92 (36 p) plus 3 neutrons: 141 + 92 + 3 = 236 nucleons, 56 + 36 = 92 protons, every one
// of them the same ball before and after. The lighter fragment flies faster (equal and opposite momenta). Then the chain:
// two of the three new neutrons fly back into the picture's depth and split two more U-235 nuclei; the third flies off.
const CYC = 10.5, T_IN = 2.2, T_HOT = 3.0, T_NECK = 3.7, NBA = 141, NKR = 92, AU = 236;
const NB = [new THREE.Vector3(22, 20.5, -55), new THREE.Vector3(-20, 19.5, -50)];   // the next two U-235 nuclei, further back
const NDIR = [null, null, new THREE.Vector3(0.45, -0.55, 0.7).normalize()];       // the third neutron flies off towards you
const VN = 24, SPLIT = 1.0;                                                        // new neutrons' speed (units/s); a neighbour splits this long after it is hit
const WARM = new THREE.Color(C.warm), _a = new THREE.Vector3(), _b = new THREE.Vector3();

function matchTo(src, dst) {   // which src point goes to each dst place: greedy nearest, outer places first
  const used = new Uint8Array(src.length), out = new Array(dst.length), order = [...dst.keys()].sort((a, b) => dst[b].length() - dst[a].length());
  for (const j of order) { let best = -1, bd = Infinity; for (let i = 0; i < src.length; i++) if (!used[i]) { const d = src[i].distanceToSquared(dst[j]); if (d < bd) { bd = d; best = i; } } used[best] = 1; out[j] = best; }
  return out;
}

const fission = {
  cam: SMALL ? [[0, 3, 84], [0, -2, -8]] : [[4, 6, 62], [2, -2.5, -8]],
  build(g) {
    // ---- U-236: pack 236 places; the 141 furthest left become barium, the 92 furthest right krypton, the 3 between them
    //      (the neck) the free neutrons. Each fragment's protons: the right number of its nucleons, picked by the pack's keys.
    const pu = packNucleons(AU, 4), PU = pu.P, byX = [...PU.keys()].sort((a, b) => PU[a].x - PU[b].x);
    const ba = byX.slice(0, NBA), fr = byX.slice(NBA, NBA + 3), kr = byX.slice(NBA + 3);
    const prot = new Set([...[...ba].sort((a, b) => pu.key[a] - pu.key[b]).slice(0, 56), ...[...kr].sort((a, b) => pu.key[a] - pu.key[b]).slice(0, 36)]);
    this.isProt = (i) => prot.has(i); this.PU = PU; this.R = pu.R + 0.78;
    // the swallowed neutron's place: the barium-side neutron furthest to the left
    this.slot = ba.filter((i) => !prot.has(i)).sort((a, b) => PU[a].x - PU[b].x)[0];
    // fragment shapes and who goes where
    const pb = packNucleons(NBA, 7), pk = packNucleons(NKR, 9);
    this.RBA = pb.R + 0.78; this.RKR = pk.R + 0.78;
    const cen = (ids) => ids.reduce((s, i) => s.add(PU[i]), new THREE.Vector3()).multiplyScalar(1 / ids.length);
    const cBa = cen(ba), cKr = cen(kr), sBa = this.RBA / this.R, sKr = this.RKR / this.R;
    this.dest = new Array(AU); this.frag = new Int8Array(AU);   // 0 barium, 1 krypton, 2 free neutron
    const mb = matchTo(ba.map((i) => PU[i].clone().sub(cBa).multiplyScalar(1 / sBa)), pb.P), mk = matchTo(kr.map((i) => PU[i].clone().sub(cKr).multiplyScalar(1 / sKr)), pk.P);
    pb.P.forEach((p, j) => { const i = ba[mb[j]]; this.dest[i] = p.clone(); this.frag[i] = 0; });
    pk.P.forEach((p, j) => { const i = kr[mk[j]]; this.dest[i] = p.clone(); this.frag[i] = 1; });
    this.free = fr; fr.forEach((i) => { this.dest[i] = new THREE.Vector3(); this.frag[i] = 2; });
    this.mesh = nucleonMesh(AU); this.mesh.frustumCulled = false; this.mesh.userData.u = true; g.add(this.mesh); this.heat = -1;
    // ---- the next nuclei: two U-235s (same pack, lighter spheres), in one draw call
    this.nbMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.78, SMALL ? 8 : 12, SMALL ? 6 : 9), new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0 }), 2 * 235);
    this.nbMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.nbMesh.setColorAt(0, _c); this.nbMesh.frustumCulled = false; this.nbMesh.userData.nb = true; g.add(this.nbMesh);
    this.nbIdx = byX.filter((i) => i !== this.slot).slice(0, 235); this.nbHeat = [-1, -1];
    this.nbLab = NB.map((p) => { const l = put(label('U-235', { size: 2.5, anchor: 'center', color: SOFT, weight: 600 }), p.x, p.y + this.R + 2.6, p.z); g.add(l); return l; });
    this.nbFlash = NB.map(() => { const s = glowSprite(C.warm, 20, 0); g.add(s); return s; });
    // ---- glows, the neck, the energy shell, the free neutrons
    this.hot = glowSprite(C.warm, 26, 0); this.flash = glowSprite(0xffe2c0, 30, 0); g.add(this.hot, this.flash);
    this.neck = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 24, 1, true), new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.neck.rotation.z = Math.PI / 2; g.add(this.neck);
    this.wave = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 6, 120), new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); this.wave.visible = false; g.add(this.wave);
    this.nPool = new Pool(g, 12, 0.95, true); this.nGlow = [0, 1, 2, 3].map(() => { const s = glowSprite(C.neutron, 4, 0); g.add(s); return s; });
    this.trails = new Pool(g, 120, 0.28);
    // ---- words
    this.lIn = dynLabel({ size: 1.6, anchor: 'center', weight: 600, color: '#8fbcff' }); this.lU = dynLabel({ size: 1.7, anchor: 'center', weight: 600, color: INK });
    this.lBa = dynLabel({ size: 1.6, anchor: 'center', weight: 600, color: INK }).set('Ba-141'); this.lKr = dynLabel({ size: 1.6, anchor: 'center', weight: 600, color: INK }).set('Kr-92');
    this.lE = dynLabel({ size: 1.9, anchor: 'center', weight: 700, color: HEX(C.warm) }).set('≈ 200 MeV released');
    this.lNew = dynLabel({ size: 1.4, anchor: 'center', weight: 600, color: '#8fbcff' }).set('3 new neutrons');
    g.add(this.lIn, this.lU, this.lBa, this.lKr, this.lE, this.lNew);
    const yb = SMALL ? -19 : -16.2;
    this.cap = put(dynLabel({ size: 1.75, anchor: 'center', weight: 600, color: INK }), 2, yb, 0);
    this.main = put(label(SMALL ? 'slow neutron + U-235 → fission' : 'a slow neutron + U-235 → two fragments, 2–3 new neutrons, about 200 MeV', { size: 1.55, anchor: 'center', weight: 600, serif: true, color: INK }), 2, yb - 2.7, 0);
    this.note = put(label('a proton this slow could never get in', { size: 1.3, anchor: 'center', italic: true, serif: true, color: SOFT }), 2, yb - 4.9, 0);
    this.ill = put(label('illustration', { size: 1.1, anchor: 'right', color: FAINT }), 30, 19, -6);
    g.add(this.cap, this.main, this.note, this.ill);
    this.pickables = [this.mesh, this.nbMesh];
  },
  enter(S) { S.set('mode', 'f'); this.t0 = S.time; },
  frame(S, dt) {
    const a = REDUCED ? 4.4 : (((S.time - this.t0) % CYC) + CYC) % CYC, t = S.time, Rn = this.R;
    let cap = '', capC = SOFT;
    // ---- the big nucleus: where every nucleon is now
    let heat = 0, beta = 0, f = 0, dBa = 0, dKr = 0, al = 1, jig = 0;
    if (a < T_IN) { cap = 'U-235'; jig = 0.05; }
    else if (a < T_HOT) { const u = (a - T_IN) / (T_HOT - T_IN); heat = smooth(0, 0.4, u); beta = 0.06 + 0.12 * u + 0.06 * Math.sin(a * 18) * (1 - u); jig = 0.18; cap = 'U-236, hot and wobbling'; capC = HEX(C.warm); }
    else if (a < T_NECK) { f = smooth(T_HOT, T_NECK, a); heat = 1; beta = 0.18; dBa = lerp(0, 0.75 * Rn, f); dKr = lerp(0, 0.75 * Rn, f); jig = 0.15; cap = 'stretching: a neck forms'; capC = HEX(C.warm); }
    else {
      f = 1; const u = clamp((a - T_NECK) / 3.2, 0, 1), e = 1 - Math.pow(1 - u, 2.2);   // pushed apart by their charges, then coasting
      dBa = 0.75 * Rn + 11 * e; dKr = 0.75 * Rn + 11 * (NBA / NKR) * e; heat = 1 - 0.6 * smooth(T_NECK, 6.5, a); al = 1 - smooth(7.0, 7.8, a); jig = 0.1;
      cap = a < 5.6 ? 'two fragments + 3 new neutrons' : 'the new neutrons can split the next nuclei: a chain reaction';
    }
    if (REDUCED) jig = 0;
    const PU = this.PU, M = this.mesh, sx = 1 + beta, sy = 1 / Math.sqrt(1 + beta);
    const slotIn = a >= T_IN;
    for (let i = 0; i < AU; i++) {
      const fr = this.frag[i]; let sc = 1;
      if (fr === 2 && a >= T_NECK) sc = 0;                      // the free neutrons are drawn by the pool
      if (i === this.slot && !slotIn) sc = 0;                    // not swallowed yet
      if (al <= 0.01 && fr !== 2) sc = 0;
      const p = PU[i], j = jig ? 0.12 * jig * Math.sin(t * 13 + i * 2.3) : 0;
      if (fr === 2 || f === 0) _v.set(p.x * sx + j, p.y * sy + j, p.z * sy);
      else { const c = fr === 0 ? -dBa : dKr; _a.set(p.x * sx, p.y * sy, p.z * sy); _b.copy(this.dest[i]); _b.x += c; _v.lerpVectors(_a, _b, f); _v.x += j; }
      M.setMatrixAt(i, _m.compose(_v, _q.identity(), _s.setScalar(sc * (fr === 2 || f === 0 ? 1 : al > 0.5 ? 1 : al * 2))));
    }
    M.instanceMatrix.needsUpdate = true;
    const hq = Math.round(heat * 40) / 40;
    if (hq !== this.heat) { this.heat = hq; for (let i = 0; i < AU; i++) M.setColorAt(i, _c.setHex(this.isProt(i) ? C.proton : C.neutron).lerp(WARM, 0.14 * hq)); M.instanceColor.needsUpdate = true; }
    // ---- glows: hot nucleus, the neck, the flash of the split and its energy shell
    this.hot.material.opacity = 0.3 * heat * (a < T_NECK ? 1 : al); this.hot.position.set(a < T_NECK ? (dKr - dBa) / 2 : 0, 0, 0);
    this.neck.visible = a >= T_HOT && a < T_NECK + 0.15;
    if (this.neck.visible) { const nk = Math.max(0.15, lerp(0.7, 0.12, f)) * Rn; this.neck.scale.set(nk, dBa + dKr + 0.01, nk); this.neck.material.opacity = 0.22 * (a < T_NECK ? 1 : 1 - (a - T_NECK) / 0.15); }
    const fl = a >= T_NECK ? 1 - smooth(T_NECK, T_NECK + 1.1, a) : 0; this.flash.material.opacity = 0.5 * fl; this.flash.scale.setScalar(14 + 30 * (1 - fl));
    // the energy set free: a ring racing outwards from the split, facing you
    this.wave.visible = a >= T_NECK && a < T_NECK + 1.6 && !REDUCED;
    if (this.wave.visible) { const u = (a - T_NECK) / 1.6; this.wave.scale.setScalar(Rn * (1.1 + 2.6 * u)); this.wave.material.opacity = 0.35 * Math.pow(1 - u, 1.5); this.wave.quaternion.copy(camera.quaternion); }
    // ---- labels by the nucleus and the fragments
    this.lU.visible = a < T_NECK; if (this.lU.visible) this.lU.set(a < T_IN ? 'U-235' : 'U-236', a < T_IN ? INK : HEX(C.warm)).position.set(0, -Rn - 2.2, 0);
    const fragOn = a >= T_NECK && al > 0.02;
    this.lBa.visible = this.lKr.visible = fragOn;
    if (fragOn) { this.lBa.position.set(-dBa, -this.RBA - 2.0, 0); this.lKr.position.set(dKr, -this.RKR - 2.0, 0); this.lBa.material.opacity = this.lKr.material.opacity = al; }
    this.lE.visible = a >= T_NECK + 0.25 && al > 0.02; if (this.lE.visible) { this.lE.position.set(0, -Rn - 2.9, 0); this.lE.material.opacity = al * smooth(T_NECK + 0.25, T_NECK + 0.6, a); }
    // ---- neutrons: the slow one coming in, then the three new ones
    this.nPool.begin(); this.trails.begin(); this.nGlow.forEach((s) => (s.visible = false));
    this.lIn.visible = a < T_IN;
    if (a < T_IN) {
      const u = smooth(0, T_IN, a), sl = this.PU[this.slot], x = lerp(-34, sl.x, u), y = lerp(0, sl.y, u) + (REDUCED ? 0 : Math.sin(a * 3) * 0.35), z = lerp(4, sl.z, u);
      this.nPool.add(x, y, z, C.neutron, 1, 1.25); this.glowAt(0, x, y, z, 0.5);
      this.lIn.set('slow neutron, 0.025 eV').position.set(x, y + 2.6, z);
      for (let k = 1; k <= 8; k++) { const uu = smooth(0, T_IN, a - k * 0.12); if (a - k * 0.12 > 0) this.trails.add(lerp(-34, sl.x, uu), lerp(0, sl.y, uu), lerp(4, sl.z, uu), C.neutron, 1 - k / 9, 0.55); }
    }
    this.lNew.visible = false;
    if (a >= T_NECK) {
      const u = a - T_NECK;
      this.free.forEach((i, n) => {
        const p0 = this.PU[i], dir = n < 2 ? _a.copy(NB[n]).sub(p0).normalize() : _a.copy(NDIR[2]), D = n < 2 ? NB[n].distanceTo(p0) - this.R * 0.6 : 99;
        const s = Math.min(VN * u, D); if (n < 2 && VN * u > D) return;   // swallowed by the next nucleus
        const op = n === 2 ? 1 - smooth(2.2, 3.0, u) : 1; if (op <= 0.01) return;
        const x = p0.x + dir.x * s, y = p0.y + dir.y * s, z = p0.z + dir.z * s; this.nPool.add(x, y, z, C.neutron, 1, 1.25 * op); this.glowAt(n + 1, x, y, z, 0.45 * op);
        for (let k = 1; k <= 6; k++) { const ss = Math.max(0, s - k * 0.9); this.trails.add(p0.x + dir.x * ss, p0.y + dir.y * ss, p0.z + dir.z * ss, C.neutron, (1 - k / 7) * op, 0.5); }
        if (n === 0 && u > 0.35 && u < 1.6) { this.lNew.visible = true; this.lNew.position.set(0, Rn + 2.6, 0); this.lNew.material.opacity = smooth(0.35, 0.6, u) * (1 - smooth(1.3, 1.6, u)); }
      });
    }
    this.nPool.end(); this.trails.end();
    // ---- the next nuclei: waiting, hit, hot, split
    let k = 0; const NM = this.nbMesh;
    NB.forEach((c, n) => {
      const p0 = this.PU[this.free[n]], tHit = T_NECK + (NB[n].distanceTo(p0) - this.R * 0.6) / VN, h = a - tHit;
      const hotN = h >= 0 ? smooth(0, 0.3, h) : 0, sp = h > SPLIT ? smooth(SPLIT, SPLIT + 1.4, h) : 0, fade = REDUCED ? 1 : 1 - smooth(SPLIT + 1.1, SPLIT + 1.9, h);
      const wob = h >= 0 && h < SPLIT && !REDUCED ? 0.1 * Math.sin(h * 20) : 0;
      this.nbIdx.forEach((i) => {
        const p = this.PU[i], ax = n ? -0.4 : 0.4, side = p.x * ax + p.y > 0 ? 1 : -1; let scl = sp > 0 ? Math.max(0, fade) : 1;   // it splits across a tilted line, the halves flying apart along it
        _v.set(c.x + p.x * (1 + wob) + side * sp * 7 * ax, c.y + p.y * (1 - wob * 0.5) + side * sp * 7, c.z + p.z); if (scl < 0.01) scl = 0;
        NM.setMatrixAt(k, _m.compose(_v, _q.identity(), _s.setScalar(scl))); NM.setColorAt(k, _c.setHex(this.isProt(i) ? C.proton : C.neutron).multiplyScalar(0.85).lerp(WARM, 0.18 * hotN)); k++;
      });
      const fl2 = h > SPLIT ? 1 - smooth(SPLIT, SPLIT + 0.9, h) : hotN * 0.4; this.nbFlash[n].position.copy(c); this.nbFlash[n].material.opacity = 0.45 * fl2; this.nbFlash[n].visible = fl2 > 0.01;
      this.nbLab[n].material.opacity = h > SPLIT ? 1 - smooth(SPLIT, SPLIT + 0.6, h) : 1;
    });
    NM.instanceMatrix.needsUpdate = true; NM.instanceColor.needsUpdate = true;
    this.cap.set(cap, capC);
  },
  glowAt(n, x, y, z, o) { const s = this.nGlow[n]; s.visible = true; s.position.set(x, y, z); s.material.opacity = o; },
  tip(hit) {
    if (!hit) return '';
    if (hit.object === this.mesh) return '<b>Uranium</b><br>U-235: 92 protons (red) and 143 neutrons (blue). With the slow neutron it becomes U-236, which splits into barium-141 and krypton-92 plus 3 neutrons.';
    if (hit.object === this.nbMesh) return '<b>The next U-235 nuclei</b><br>A new neutron that reaches one can split it in turn: a chain reaction.';
    return '';
  },
};

export default fission;
