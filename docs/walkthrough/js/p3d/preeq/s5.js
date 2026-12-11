import { THREE, C, SMALL, REDUCED, smooth, glowSprite, label, dynLabel } from '../engine.js?v=25825f42';
import { INK, SOFT, FAINT, WARM, put, tag, Balls, Rings, DEPTH, UP, configs, configAt, fmtN, plural } from './common.js?v=25825f42';

// ================================================================ step 5: counting the arrangements (Pauli blocking)
// One neutron well as a tall glass ladder, rungs 1 MeV apart: empty rungs above the Fermi surface, full ones below, down
// to the bottom of the well. The orange band marks the energy to share. The counter steps through every arrangement of
// p particles (on empty rungs) and h holes (in full rungs) whose energies add up to it, about five seconds for all of
// them; dotted orange arcs (beads drifting upwards) tie each hole to the nucleon lifted out of it. On the right: the count, and a wall that gains one
// tile per arrangement (the first 120), so you see it grow.
const RG = 0.66, YF = 6, LX = -5.5, LW = 4.6, LD = 2.2, RR = 0.25;
const yP = (k) => YF + (k - 0.5) * RG;         // particle on empty rung k (k MeV above the surface)
const yH = (j) => YF - (j + 0.5) * RG;         // hole / sea nucleon on full rung j
const YBOT = YF - DEPTH * RG, YTOPL = YF + UP * RG;
const TX = 9.6, NTILE = 120, PER = 20, TS = 0.5;
const pauli = {
  cam: SMALL ? [[3.5, 10.5, 37], [2.4, 9.2, 0]] : [[6, 11, 33.5], [3.4, 9.2, 0]],
  build(g) {
    // the ladder: glass back and sides, rungs as trays, the sea tint below the surface
    const pane = new THREE.MeshStandardMaterial({ color: 0x1d2944, emissive: C.cool, emissiveIntensity: 0.05, roughness: 0.3, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false });
    const Hh = YTOPL + 0.4 - YBOT, back = new THREE.Mesh(new THREE.PlaneGeometry(LW, Hh), pane); back.position.set(LX, YBOT + Hh / 2, -LD / 2); g.add(back);
    for (const x of [LX - LW / 2, LX + LW / 2]) { const s = new THREE.Mesh(new THREE.PlaneGeometry(LD, Hh), pane); s.rotation.y = Math.PI / 2; s.position.set(x, YBOT + Hh / 2, 0); g.add(s); }
    const fl = new THREE.Mesh(new THREE.BoxGeometry(LW, 0.14, LD), new THREE.MeshStandardMaterial({ color: 0x1a2236, roughness: 0.5 })); fl.position.set(LX, YBOT - 0.07, 0); g.add(fl);
    const sea = new THREE.Mesh(new THREE.BoxGeometry(LW - 0.06, YF - YBOT, LD - 0.06), new THREE.MeshBasicMaterial({ color: C.neutron, transparent: true, opacity: 0.07, depthWrite: false })); sea.position.set(LX, (YF + YBOT) / 2, 0); g.add(sea);
    const tray = (arr, y) => { const a = LX - LW * 0.36, b = LX + LW * 0.36, z = LD / 2 - 0.2; arr.push(a, y, z, b, y, z, b, y, z, b, y, -z, b, y, -z, a, y, -z, a, y, -z, a, y, z); };
    const up = [], dn = []; for (let k = 1; k <= UP; k++) tray(up, yP(k) - RR); for (let j = 0; j < DEPTH; j++) tray(dn, yH(j) - RR);
    const ug = new THREE.BufferGeometry(); ug.setAttribute('position', new THREE.Float32BufferAttribute(up, 3));
    const ul = new THREE.LineSegments(ug, new THREE.LineDashedMaterial({ color: 0x55648a, dashSize: 0.22, gapSize: 0.2, transparent: true, opacity: 0.8 })); ul.computeLineDistances(); g.add(ul);
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(dn, 3)); g.add(new THREE.LineSegments(dg, new THREE.LineBasicMaterial({ color: 0x4a5878 })));
    const edge = (y, col, op) => { const p = [LX - LW / 2 - 0.4, y, LD / 2, LX + LW / 2 + 0.4, y, LD / 2, LX - LW / 2 - 0.4, y, -LD / 2, LX + LW / 2 + 0.4, y, -LD / 2]; const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); return new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: op })); };
    g.add(edge(YF, C.ink, 0.85));
    this.floorEdge = edge(YBOT, C.ink, 0.5); g.add(this.floorEdge);
    const LR = LX + LW / 2 + 0.7;
    g.add(put(label('Fermi surface', { size: 0.8, anchor: 'left', color: INK, weight: 600 }), LR, YF, LD / 2));
    this.lBot = put(dynLabel({ size: 0.74, anchor: 'left', color: FAINT }), LR, YBOT, LD / 2); g.add(this.lBot);
    g.add(put(label('rungs 1 MeV apart', { size: 0.72, anchor: 'center', color: FAINT }), LX, YBOT - 1.0, LD / 2));
    // the band of energy in play: two orange edges, a faint slab between them, and its size
    this.bandTop = edge(0, C.warm, 0.85); this.bandBot = edge(0, C.warm, 0.85); g.add(this.bandTop, this.bandBot);
    this.band = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1, 0.22), new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0.45, depthWrite: false })); g.add(this.band);
    this.lBand = tag({ size: 0.74, anchor: 'left', color: WARM }); g.add(this.lBand);
    // the arrangement: particles, holes, sea nucleons, and arcs from each hole to its lifted nucleon
    this.balls = new Balls(g, UP + DEPTH + 2, RR); this.rings = new Rings(g, 4, RR * 0.95, 0.05);
    this.beads = new Balls(g, 3 * 16, 0.08, { lit: false });   // dotted arcs from each hole to its lifted nucleon
    // the counter
    this.lPH = put(dynLabel({ size: 0.95, anchor: 'center', color: SOFT }), TX, 17.0, 0);
    this.lNum = put(dynLabel({ size: 3.0, anchor: 'center', color: INK, weight: 600, serif: true }), TX, 14.9, 0);
    this.lWhat = put(dynLabel({ size: 0.9, anchor: 'center', color: SOFT }), TX, 12.85, 0);
    this.lMore = put(dynLabel({ size: 0.82, anchor: 'center', color: FAINT }), TX, 11.75, 0);
    // when more pairs give fewer ways (too little energy: every particle and hole needs its own rung), say why
    this.lWhy = put(dynLabel({ size: 0.74, anchor: 'center', color: WARM }), TX, 11.0, 0);
    this.lRule = put(label('never two on one rung · holes only where a nucleon was', { size: 0.72, anchor: 'center', color: FAINT }), TX, 10.2, 0);
    g.add(this.lPH, this.lNum, this.lWhat, this.lMore, this.lWhy, this.lRule);
    this.glow = glowSprite(C.warm, 5, 0.0); this.glow.position.set(TX, 14.9, -0.5); g.add(this.glow);
    // the tile wall: one tile per arrangement shown (the first 120)
    this.tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(TS * 0.8, TS * 0.8, 0.22), new THREE.MeshStandardMaterial({ color: C.warm, emissive: C.warm, emissiveIntensity: 0.35, roughness: 0.4 }), NTILE);
    this.tiles.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.tiles.count = 0; this.tiles.frustumCulled = false; g.add(this.tiles);
    this.lWall = put(label('one tile for each arrangement counted', { size: 0.72, anchor: 'center', color: FAINT }), TX, 9.1, 0); g.add(this.lWall);
    this.lFirst = put(label('(only the first 120 shown as tiles)', { size: 0.68, anchor: 'center', color: FAINT }), TX, 9.1 - 0.7 - 6 * TS - 0.55, 0); g.add(this.lFirst);
    this._m = new THREE.Matrix4(); this._v = new THREE.Vector3(); this._s = new THREE.Vector3(); this._q = new THREE.Quaternion();
    this.key = ''; this.t0 = 0;
  },
  enter(S) { S.to('U', 8); S.cntT = S.time; },
  frame(S, dt) {
    const t = S.time, U = Math.round(S.target.U), pairs = S.ph || 1, p = pairs + 1, h = pairs;
    const key = p + ',' + h + ',' + U; if (S.cntKey !== key) { S.cntKey = key; S.cntT = t; }
    const Cf = configs(p, h, U);
    // all of them, one after another, in about five seconds; then a pause and again
    const rate = Math.max(5, Cf.total / 5), el = REDUCED ? 1e9 : t - S.cntT, finished = el * rate >= Cf.total, cycle = Cf.total / rate + 2;
    const idx = Math.max(0, Math.min(Cf.total - 1, Math.floor(el * rate)));
    if (!REDUCED && el > cycle) S.cntT = t;
    const [P, Hs] = Cf.total ? configAt(Cf, idx) : [[], []];
    // the band and the floor
    const yb1 = yP(Math.min(U, UP)) + RR + 0.04, yb0 = Math.max(YBOT, YF - U * RG);
    this.bandTop.position.y = yb1; this.bandBot.position.y = yb0;
    this.band.position.set(LX - LW / 2 - 0.25, (yb0 + yb1) / 2, LD / 2); this.band.scale.y = yb1 - yb0;
    put(this.lBand, LX + LW / 2 + 0.7, yb1 + 0.05, LD / 2).set(`${U} MeV to share`);
    const deep = U >= DEPTH; this.lBot.set(deep ? 'well bottom: no deeper hole' : 'bottom of the well', deep ? INK : '#7d879a'); this.floorEdge.material.opacity = deep ? 0.95 : 0.5;
    // balls: particles on their rungs, the sea with its holes
    this.balls.begin(); this.rings.begin();
    for (const k of P) this.balls.add(LX, yP(k), 0.2, C.neutron, 1, 1.15);
    for (let j = 0; j < DEPTH; j++) {
      if (Hs.includes(j)) this.rings.add(LX, yH(j), 0.25, C.neutron);
      else this.balls.add(LX + (REDUCED ? 0 : Math.sin(t * 1.7 + j) * 0.02), yH(j), 0.2, C.neutron, 1, 0.75);
    }
    this.balls.end(); this.rings.end();
    // arcs: hole q is tied to particle P[P.length - 1 - q] (the first particle is the incoming one)
    this.beads.begin();
    for (let q = 0; q < Hs.length && q < 3; q++) {
      const k = P[P.length - 1 - q]; if (!k) continue;
      const a0 = yH(Hs[q]), a1 = yP(k), bulge = 1.0 + 0.55 * q, ph = REDUCED ? 0 : (t * 0.8) % 1;
      for (let i = 0; i < 16; i++) { const u = (i + ph) / 16, sn = Math.sin(Math.PI * u); this.beads.add(LX + RR + 0.1 + sn * bulge, a0 + (a1 - a0) * u, 0.25 + sn * (0.7 + 0.35 * q), C.warm, 1, 1.2); }
    }
    this.beads.end();
    // the counter and the wall
    const shown = finished ? Cf.total : idx + 1;
    this.lPH.set(`${plural(p, 'particle')} · ${plural(h, 'hole')}`);
    this.lNum.set(fmtN(shown));
    this.lWhat.set(finished ? 'ways, all counted' : 'arrangements so far');
    const next = pairs < 3 ? configs(p + 1, h + 1, U).total : -1;
    this.lMore.visible = pairs < 3; if (pairs < 3) this.lMore.set(`one more pair: ${fmtN(next)} ways`);
    const why = Cf.total === 0 || (next >= 0 && next < Cf.total);
    this.lWhy.visible = why; if (why) this.lWhy.set(Cf.total === 0 ? `${U} MeV is too little to lift this many onto separate rungs` : 'fewer: each nucleon needs its own rung, and that costs energy');
    this.glow.material.opacity = finished && !REDUCED ? 0.25 * (1 - smooth(0, 1.2, el - Cf.total / rate)) : 0;
    const nt = Math.min(NTILE, shown), x0 = TX - (PER * TS) / 2 + TS / 2, y0 = 9.1 - 0.75 - TS / 2;
    for (let i = 0; i < nt; i++) {
      const col = i % PER, row = Math.floor(i / PER), born = REDUCED ? 1 : smooth(0, 0.25, el - i / rate);
      this._v.set(x0 + col * TS, y0 - row * TS, 0); this._s.setScalar(0.4 + 0.6 * born); this.tiles.setMatrixAt(i, this._m.compose(this._v, this._q, this._s));
    }
    this.tiles.count = nt; this.tiles.instanceMatrix.needsUpdate = true;
    this.lFirst.visible = Cf.total > NTILE;
  },
};
export default pauli;
