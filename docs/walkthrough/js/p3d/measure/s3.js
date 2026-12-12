import { THREE, C, HEX, clamp, lerp, TAU, SMALL, label, dynLabel, glowSprite, dashed, Pool } from '../engine.js?v=ad7d4343';
import { INK, SOFT, FAINT, BLUE, ACC, put, camFrame, nucleusCluster, sampleOut, seedDetect, preeqFrac, Pile, bar } from './common.js?v=ad7d4343';

// ================================================================ step 3: emission spectra, by time of flight
// A pulsed beam comes in from the left to a target inside a ring of detector tiles (the forward half, facing along the
// beam, in lilac-blue; the backward half grey). Each pulse knocks out a dozen neutrons, sampled exactly as on the 2D
// page (evaporation every way alike, pre-equilibrium leaning forward by Kalbach); each flies at a speed set by its
// energy, so the fast ones reach the ring first. A tile that is hit blinks, and the neutron drops onto the pile of its
// half, sorted by energy. The two piles stand on a board that faces you square on, with an energy axis under each.
const T0 = new THREE.Vector3(0, 3.6, -2.5), L = SMALL ? 7 : 8, NT = 28, PER = 1.3, KV = (L * 62) / 220;   // ring radius; flight speed per sqrt(MeV)
const CAM = SMALL ? [[0, 15, 35], [0, -0.4, 1]] : [[0, 14.5, 30.5], [0, -0.2, 1]];
const PW = SMALL ? 9 : 10, PH = 4.6, NB = SMALL ? 16 : 22, GAP = 1.2;   // each pile: width, height, bins
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

const detect = {
  cam: CAM,
  build(g) {
    // the target and the ring of tiles
    this.tgt = nucleusCluster([[T0.x, T0.y, T0.z]], { A: 42, Z: 12, radius: 0.75, seed: 41 }); g.add(this.tgt);
    this.tflash = put(glowSprite(C.warm, 4.5, 0), T0.x, T0.y, T0.z); g.add(this.tflash);
    this.tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 1.5, (L * TAU / NT) * 0.84), new THREE.MeshBasicMaterial({ color: 0xffffff }), NT);
    for (let i = 0; i < NT; i++) { const a = (i + 0.5) * TAU / NT; _q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a); this.tiles.setMatrixAt(i, _m.compose(_v.set(T0.x + Math.cos(a) * L, T0.y, T0.z + Math.sin(a) * L), _q, _s.set(1, 1, 1))); this.tiles.setColorAt(i, _c.set(0)); }
    this.tiles.userData.tiles = true; g.add(this.tiles); this.tfl = new Float32Array(NT);
    // a faint floor disc under the ring, split into its halves
    const half = (fw) => { const m = new THREE.Mesh(new THREE.CircleGeometry(L, 64, fw ? -Math.PI / 2 : Math.PI / 2, Math.PI), new THREE.MeshBasicMaterial({ color: fw ? C.accent : C.soft, transparent: true, opacity: 0.05, depthWrite: false, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.position.set(T0.x, T0.y - 0.76, T0.z); return m; };
    g.add(half(true), half(false));
    g.add(put(label('forward half', { size: 0.9, anchor: 'left', color: ACC, weight: 600 }), T0.x + L * 0.72, T0.y + 1.3, T0.z - L * 0.72));
    g.add(put(label('backward half', { size: 0.9, anchor: 'right', color: SOFT, weight: 600 }), T0.x - L * 0.72, T0.y + 1.3, T0.z - L * 0.72));
    // the beam line
    g.add(dashed([[-24, T0.y, T0.z], [T0.x - L - 0.4, T0.y, T0.z]], C.neutron, 0.5, 0.4, 0.5));
    g.add(put(label('pulsed beam →', { size: 0.85, anchor: 'left', color: BLUE, weight: 600 }), -22, T0.y + 0.8, T0.z));
    this.balls = new Pool(g, 100, 0.2);
    this.trail = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(80 * 6), 3).setUsage(THREE.DynamicDrawUsage)), new THREE.LineBasicMaterial({ color: C.neutron, transparent: true, opacity: 0.4, depthWrite: false }));
    this.trail.frustumCulled = false; g.add(this.trail);
    // the board with the two piles, square on to the camera
    const F = camFrame(CAM), board = new THREE.Group(); board.quaternion.copy(F.q); board.position.set(0, -4.6, 6.5); g.add(board); this.board = board;
    const mk = (x0, title) => {
      const grp = new THREE.Group(); grp.position.x = x0; board.add(grp);
      const pile = new Pile(grp, { w: PW, h: PH, nb: NB, n: 640 });
      grp.add(bar([0, -0.06, 0], [PW, -0.06, 0], 0x55607a, 0.06));
      const ticks = [0, 0.5, 1].map((f) => { const l = put(dynLabel({ size: 0.72, anchor: 'center', color: FAINT }), PW * f, -0.6, 0); grp.add(l); return l; });
      grp.add(put(label(title, { size: 0.9, anchor: 'center', color: INK, weight: 600 }), PW / 2, PH + 0.7, 0));
      return { grp, pile, ticks, x0 };
    };
    this.bw = mk(-PW - GAP / 2, SMALL ? 'backward' : 'backward detectors'); this.fw = mk(GAP / 2, SMALL ? 'forward' : 'forward detectors');
    if (!SMALL) board.add(put(label('outgoing neutron energy from the flight time (MeV) →', { size: 0.72, anchor: 'right', color: FAINT }), PW + GAP / 2, -1.35, 0));
    this.lTail = dynLabel({ size: 0.78, anchor: 'center', color: INK, weight: 600 }); this.fw.grp.add(this.lTail);
    this.lHump = dynLabel({ size: 0.78, anchor: 'left', color: SOFT, weight: 600 }); this.bw.grp.add(this.lHump);
    this.lCap = put(dynLabel({ size: 1.0, anchor: 'center', color: INK, weight: 600, serif: true }), 0, SMALL ? -2.6 : -2.5, 0); board.add(this.lCap);
    this.pickables = [this.tiles, this.bw.pile.pool.m, this.fw.pile.pool.m];
  },
  enter(S) { const d = S.det; if (!d.fwd.length) seedDetect(S); d.pT = S.time + 0.35; d.pulse = 0; d.fired = false; },
  frame(S, dt) {
    const d = S.det, Ein = clamp(S.Ein, 5, 60), t = S.time;
    if (Math.abs(Ein - (d.Ein ?? Ein)) > 2) { d.fwd.length = 0; d.bwd.length = 0; d.fl.length = 0; seedDetect(S); }
    // pulses: every 1.3 s a bunch arrives; when it hits, a dozen neutrons fly out
    d.pulse += dt; if (d.pulse > PER) { d.pulse -= PER; d.pT = t + 0.35; }
    if (t >= d.pT && !d.fired) { d.fired = true; for (let i = 0; i < 12; i++) { const o = sampleOut(Ein, d.r); if (d.fl.length < 70) d.fl.push({ E: o.E, th: o.th, t0: d.pT }); } }
    if (t < d.pT) d.fired = false;
    this.balls.begin(); const tp = this.trail.geometry.attributes.position.array; let nt = 0;
    const bAge = t - (d.pT - 0.35);
    if (bAge >= 0 && bAge < 0.35) { const x = lerp(-22, T0.x - 0.8, bAge / 0.35); for (let k = 0; k < 4; k++) this.balls.add(x - k * 0.55, T0.y + (k % 2 ? 0.15 : -0.15), T0.z, C.neutron, 1 - k * 0.18, 1.3); }
    const fAge = t - d.pT; this.tflash.material.opacity = fAge >= 0 && fAge < 0.5 ? 0.6 * (1 - fAge / 0.5) : 0;
    const kd = dt > 0 ? Math.exp(-dt * 4) : 1; for (let i = 0; i < NT; i++) this.tfl[i] *= kd;
    for (let i = d.fl.length - 1; i >= 0; i--) {
      const p = d.fl[i], r = 0.9 + Math.max(0, t - p.t0) * KV * Math.sqrt(p.E), cx = Math.cos(p.th), cz = Math.sin(p.th);
      if (r >= L - 0.15) {   // it reached the ring: that tile blinks, its energy joins the pile of that half
        (Math.abs(p.th) < Math.PI / 2 ? d.fwd : d.bwd).push(p.E); d.fl.splice(i, 1);
        const a = ((p.th % TAU) + TAU) % TAU; this.tfl[Math.min(NT - 1, Math.floor(a / (TAU / NT)))] = 1; continue;
      }
      const x = T0.x + cx * r, z = T0.z + cz * r; this.balls.add(x, T0.y, z, C.neutron, 1, 1.35);
      const tl = Math.min(1.6, 0.25 * Math.sqrt(p.E)); if (nt < 80) { tp.set([x - cx * tl, T0.y, z - cz * tl, x, T0.y, z], nt * 6); nt++; }
    }
    this.balls.end(); this.trail.geometry.setDrawRange(0, nt * 2); this.trail.geometry.attributes.position.needsUpdate = true;
    while (d.fwd.length > 600) d.fwd.shift(); while (d.bwd.length > 600) d.bwd.shift();
    for (let i = 0; i < NT; i++) { const a = (i + 0.5) * TAU / NT, fw = Math.cos(a) > 0; this.tiles.setColorAt(i, _c.set(fw ? C.accent : C.soft).multiplyScalar((fw ? 0.42 : 0.26) + 0.75 * this.tfl[i])); }
    this.tiles.instanceColor.needsUpdate = true;
    // the piles
    const cb = this.bw.pile.set(d.bwd, Ein), cf = this.fw.pile.set(d.fwd, Ein);
    [this.bw, this.fw].forEach((P) => P.ticks.forEach((l, k) => l.set(`${(k * 0.5 * Ein).toFixed(0)}`)));
    const tb = Math.floor(NB * 0.62), Pf = this.fw.pile;
    this.lTail.set(SMALL ? 'fast tail' : 'fast tail: pre-equilibrium').position.set((tb + 0.5) * Pf.bw, Math.min(PH - 0.3, Pf.top(tb) + 0.8), 0.05);
    const Pb = this.bw.pile; let hb = 0; for (let b = 0; b < NB; b++) if (cb[b] > cb[hb]) hb = b;
    this.lHump.set(SMALL ? 'evaporated hump' : 'hump: evaporated, every way alike').position.set((hb + 1.6) * Pb.bw, Math.min(PH - 0.4, Pb.top(hb) * 0.55 + 0.5), 0.05);
    this.lCap.set(`${(100 * preeqFrac(Ein)).toFixed(0)} % leave before the energy is shared`);
  },
  tip(hit, S) {
    if (!hit) return ''; const o = hit.object, Ein = clamp(S.Ein, 5, 60);
    if (o === this.tiles) { const a = (hit.instanceId + 0.5) * 360 / NT, ang = a > 180 ? 360 - a : a; return `<b>${ang < 90 ? 'Forward' : 'Backward'} detector</b><br>about ${ang.toFixed(0)}° from the beam. It times each neutron's flight: the shorter the time, the higher the energy.`; }
    if (o === this.fw.pile.pool.m) return `<b>Forward pile</b><br>${S.det.fwd.length} neutrons so far, by energy (0 to ${Ein.toFixed(0)} MeV). The long fast tail is pre-equilibrium.`;
    if (o === this.bw.pile.pool.m) return `<b>Backward pile</b><br>${S.det.bwd.length} neutrons so far, by energy (0 to ${Ein.toFixed(0)} MeV). Mostly the slow evaporated hump.`;
    return '';
  },
};
export default detect;
