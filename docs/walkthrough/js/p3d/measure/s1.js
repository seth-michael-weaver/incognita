import { THREE, C, clamp, smooth, SMALL, label, dynLabel, glowSprite, Pool } from '../engine.js?v=ad7d4343';
import { INK, SOFT, FAINT, BLUE, sigR, FACE, put, hash, nucleusCluster } from './common.js?v=ad7d4343';

// ================================================================ step 1: the cross section as an area
// A thin glass foil stands across the beam; in it sit nuclei (tiny red-and-blue clusters), each inside a pale blue disc
// that faces the beam: its cross section, drawn to scale against the nucleus (disc area / nucleus face = sigma / 1.7 b).
// Neutrons stream in from the left; one whose path meets a disc reacts there (an orange flash, the disc blinks orange),
// the rest fly on through. The share of the beam's cross-section that the discs cover is measured on a fine grid of
// points: that is the share that reacts in this foil. Lower the energy and the discs swell.
const SP = 4.4, ROWS = 4, COLS = SMALL ? 3 : 4, RN = 0.62;
const NUC = []; for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) NUC.push([(j - (ROWS - 1) / 2) * SP, (i - (COLS - 1) / 2) * SP + ((j % 2) - 0.5) * 0.35 * SP]);   // [y, z]
const YB = (ROWS / 2) * SP, ZB = (COLS / 2) * SP + 0.2 * SP;     // the beam's half height and half width: it covers the whole foil
const X0 = -19, X1 = 15, V = 13, T = (X1 - X0) / V, NS = SMALL ? 70 : 110, FL = 0.45;
const rDisc = (E) => RN * Math.sqrt(sigR(E) / FACE);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _w = new THREE.Color(C.warm);

const area = {
  cam: SMALL ? [[-22, 9, 34], [0.5, -2.2, 0]] : [[-21, 8, 29.5], [1.5, -2.5, 0]],
  build(g) {
    // the foil: a faint glass slab with bright edges
    const fw = 2 * ZB + 1.6, fh = 2 * YB + 1.6;
    const foil = new THREE.Mesh(new THREE.BoxGeometry(0.3, fh, fw), new THREE.MeshStandardMaterial({ color: 0x8fa3c4, transparent: true, opacity: 0.08, roughness: 0.2, metalness: 0.1, depthWrite: false }));
    foil.userData.foil = true; g.add(foil);
    g.add(new THREE.LineSegments(new THREE.EdgesGeometry(foil.geometry), new THREE.LineBasicMaterial({ color: C.soft, transparent: true, opacity: 0.35 })));
    // the discs (fill and rim), facing the beam, one draw call each
    const cg = new THREE.CircleGeometry(1, 64); cg.rotateY(Math.PI / 2);
    const rg = new THREE.RingGeometry(0.94, 1, 72); rg.rotateY(Math.PI / 2);
    this.disc = new THREE.InstancedMesh(cg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }), NUC.length);
    this.rim = new THREE.InstancedMesh(rg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }), NUC.length);
    [this.disc, this.rim].forEach((m) => { m.setColorAt(0, _c.set(C.neutron)); m.frustumCulled = false; g.add(m); });
    this.disc.userData.disc = true;
    this.nuc = nucleusCluster(NUC.map(([y, z]) => [0, y, z]), { A: 50, Z: 14, radius: RN, seed: 17 }); this.nuc.userData.nuc = true; g.add(this.nuc);
    this.glow = NUC.map(([y, z]) => { const s = put(glowSprite(C.warm, 3.2, 0), 0.2, y, z); g.add(s); return s; });
    this.flash = new Float32Array(NUC.length);
    // the beam: neutrons as balls with short streaks behind them
    this.balls = new Pool(g, NS + 10, 0.15);
    this.streak = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(NS * 6), 3).setUsage(THREE.DynamicDrawUsage)),
      new THREE.LineBasicMaterial({ color: C.neutron, transparent: true, opacity: 0.35, depthWrite: false }));
    this.streak.frustumCulled = false; g.add(this.streak);
    this.cyc = new Float64Array(NS).fill(-1); this.res = new Int16Array(NS).fill(-2); this.ly = new Float32Array(NS); this.lz = new Float32Array(NS);
    // labels
    const K = SMALL ? 1.1 : 1;
    this.lTop = put(dynLabel({ size: 0.95 * K, anchor: 'center', color: INK, weight: 600 }), 0, YB + 2.1, 0);
    this.lBot = put(dynLabel({ size: 0.85 * K, anchor: 'center', color: SOFT }), -6, -YB - 3.6, 0);
    this.lCap = put(dynLabel({ size: 1.05 * K, anchor: 'center', color: INK, weight: 600, serif: true }), -6, -YB - 5.1, 0);
    g.add(this.lTop, this.lBot, this.lCap);
    g.add(put(label('beam →', { size: 1.0 * K, anchor: 'left', color: BLUE, weight: 600 }), -11, YB - 0.6, 0));
    g.add(put(label('foil of nuclei', { size: 0.8 * K, anchor: 'left', color: FAINT }), 0, YB + 0.2, ZB + 1.0));
    this.pickables = [this.disc, this.nuc, foil];
    this.lastE = -1; this.frac = 0;
  },
  /** the share of the beam's cross-section covered by the discs, on a 64 x 64 grid of points */
  cover(r) {
    let n = 0; const N = 64, r2 = r * r;
    for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) {
      const y = -YB + (2 * YB * (a + 0.5)) / N, z = -ZB + (2 * ZB * (b + 0.5)) / N;
      for (const [ny, nz] of NUC) if ((y - ny) ** 2 + (z - nz) ** 2 < r2) { n++; break; }
    }
    return n / (N * N);
  },
  frame(S, dt) {
    const E = clamp(S.E, 0.1, 20), sig = sigR(E), r = rDisc(E), t = S.time;
    if (Math.abs(E - this.lastE) > 1e-4) { this.lastE = E; this.frac = this.cover(r); }
    // the beam: each of NS slots carries one neutron at a time along its own random path through the foil
    this.flash.fill(0); this.balls.begin(); const sp = this.streak.geometry.attributes.position.array; let ns = 0;
    for (let j = 0; j < NS; j++) {
      const u = t / T + j / NS, c = Math.floor(u), x = X0 + (u - c) * (X1 - X0);
      if (this.cyc[j] !== c) { this.cyc[j] = c; this.res[j] = -2; this.ly[j] = (hash(2 * j, c) * 2 - 1) * YB * 0.98; this.lz[j] = (hash(2 * j + 1, c) * 2 - 1) * ZB * 0.98; }
      const y = this.ly[j], z = this.lz[j];
      if (x >= 0 && this.res[j] === -2) { this.res[j] = -1; for (let k = 0; k < NUC.length; k++) if ((y - NUC[k][0]) ** 2 + (z - NUC[k][1]) ** 2 < r * r) { this.res[j] = k; break; } }
      if (this.res[j] >= 0) {   // it reacted where it met the disc
        const ts = x / V; if (ts < FL) { const f = 1 - ts / FL; this.flash[this.res[j]] = Math.max(this.flash[this.res[j]], f); this.balls.add(0.15, y, z, C.warm, 1.3 * f, 1.6); }
        continue;
      }
      const fade = x > X1 - 5 ? clamp((X1 - x) / 5, 0, 1) : x < X0 + 3 ? clamp((x - X0) / 3, 0, 1) : 1;
      this.balls.add(x, y, z, C.neutron, fade, 1.25);
      const tl = 1.6 * fade; sp.set([x - tl, y, z, x - 0.15, y, z], ns * 6); ns++;
    }
    this.balls.end(); this.streak.geometry.setDrawRange(0, ns * 2); this.streak.geometry.attributes.position.needsUpdate = true;
    // the discs: size from the energy, a blink of orange when hit
    NUC.forEach(([y, z], k) => {
      _m.compose(_v.set(0, y, z), _q, _s.setScalar(r)); this.disc.setMatrixAt(k, _m); this.rim.setMatrixAt(k, _m);
      const f = this.flash[k]; _c.set(C.neutron).lerp(_w, 0.8 * f); this.disc.setColorAt(k, _c); this.rim.setColorAt(k, _c);
      this.glow[k].material.opacity = 0.75 * f;
    });
    [this.disc, this.rim].forEach((m) => { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; });
    this.disc.computeBoundingSphere();
    // the words
    const s1 = sig.toFixed(1), pc = (100 * this.frac).toFixed(0);
    this.lTop.set(SMALL ? `each disc: σ ≈ ${s1} b` : `each disc: cross section σ ≈ ${s1} b, the area a neutron must hit`);
    this.lBot.set(SMALL ? `nucleus's own face ≈ ${FACE.toFixed(1)} b · ${pc} % reacts` : `the nucleus's own face ≈ ${FACE.toFixed(1)} b · ${pc} % of the beam reacts in this foil`);
    this.lCap.set(E < 0.5 ? "slow: the neutron's wave reaches well past the surface" : E < 5 ? 'the target still looks bigger than the nucleus' : "fast: close to the nucleus's own size");
  },
  tip(hit, S) {
    if (!hit) return ''; const u = hit.object.userData, E = clamp(S.E, 0.1, 20), s = sigR(E);
    if (u.disc) return `<b>Cross section σ ≈ ${s.toFixed(1)} b</b><br>The area a ${E.toFixed(1)} MeV neutron must hit for a reaction: ${(s / FACE).toFixed(1)} times the nucleus's own face (≈ ${FACE.toFixed(1)} b).`;
    if (u.nuc) return `<b>A nucleus</b><br>Protons red, neutrons blue. Its own face is about ${FACE.toFixed(1)} b; the pale disc round it is what the neutron sees.`;
    if (u.foil) return '<b>A thin foil</b><br>The share of the beam that reacts is the area of the discs times how many nuclei the beam meets.';
    return '';
  },
};
export default area;
