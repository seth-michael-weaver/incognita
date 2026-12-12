import { THREE, C, HEX, clamp, smooth, REDUCED, SMALL, dynLabel, line, dashed, Pool } from '../engine.js?v=842dc8ba';
import { INK, LAYERS, N, NP, XS, XW, YW, PTS, Ribbon, Terrain, Dots, Band, Window, engine, msDelta, terra, half, winOf, put, pill } from './common.js?v=842dc8ba';

// ================================================================ step 5: current status
// The picture of the previous steps, pulled apart into its layers and fanned out like a deck of glass sheets: the
// measurements at the back (top right), then layer 1 (the engine's landscape), layer 2 (the line with each nucleus's own
// values, purple), layer 3 (TERRA's line and its measured window) and layer 4 (the band) in front. On entering, the
// sheets start as one picture and slide apart. Faint threads run from each measurement through the same place on every
// sheet: each layer is judged against the same measurements. Each sheet carries its name and its status from the text:
// the engine in use (solid, brighter frame), TERRA a candidate, the other two still being tested (dashed frames).
const SC = 0.6, FW = 15.4, FH = 7.6, FY = 2.9;   // a sheet's frame (the picture inside is scaled by SC)
const DX = 3.0, DY = 2.7, DZ = 4.4, NS = 5;
const off = (k) => new THREE.Vector3((NS - 1 - k) * DX, (NS - 1 - k) * DY, -(NS - 1 - k) * DZ);   // sheet 4 (front) at the origin
const MID = off(2);
const SHEETS = [
  { name: 'measurements', status: 'what every layer is tested against', col: C.soft, sc: C.soft, frame: 'solid', o: 0.5 },
  { name: '1 · engine', status: LAYERS[0].status, col: LAYERS[0].col, sc: LAYERS[0].sc, frame: 'solid', o: 1 },
  { name: '2 · measured structure', status: LAYERS[1].status, col: LAYERS[1].col, sc: LAYERS[1].sc, frame: 'dashed', o: 0.75 },
  { name: '3 · TERRA', status: LAYERS[2].status, col: LAYERS[2].col, sc: LAYERS[2].sc, frame: 'solid', o: 0.8 },
  { name: '4 · uncertainty band', status: LAYERS[3].status, col: LAYERS[3].col, sc: LAYERS[3].sc, frame: 'dashed', o: 0.75 },
];
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const s5 = {
  cam: SMALL ? [[MID.x + 5, MID.y + 8.5, MID.z + 46], [MID.x, MID.y + 1.4, MID.z]] : [[MID.x + 7, MID.y + 8.2, MID.z + 42], [MID.x - 0.6, MID.y + 1.1, MID.z]],
  build(g) {
    this.sheets = []; this.pickables = [];
    SHEETS.forEach((d, k) => {
      const sh = new THREE.Group(); g.add(sh);
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(FW, FH), new THREE.MeshBasicMaterial({ color: d.col, transparent: true, opacity: k === 1 ? 0.06 : 0.006, depthWrite: false, side: THREE.DoubleSide }));
      glass.position.y = FY; glass.userData.sheet = k; sh.add(glass); this.pickables.push(glass);
      const x0 = -FW / 2, x1 = FW / 2, y0 = FY - FH / 2, y1 = FY + FH / 2, pts = [[x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0], [x0, y0, 0]];
      sh.add(d.frame === 'dashed' ? dashed(pts, d.col, 0.5, 0.35, d.o) : line(pts, d.col, d.o));
      const inner = new THREE.Group(); inner.scale.setScalar(SC); inner.position.x = 0.3; sh.add(inner);
      // the tag above the sheet's top-left corner: its name, then its status
      const nm = pill(d.name, { color: HEX(d.col === C.soft ? C.ink : d.col), border: HEX(d.col), size: 1.05, weight: 700 }); nm.center.set(0, 0.5); nm.position.set(x0, y1 + 0.9, 0);
      const st = pill(d.status, { color: HEX(d.sc), size: 0.95 }); st.center.set(0, 0.5); st.position.set(x0 + nm.scale.x + 0.15, y1 + 0.9, 0);
      sh.add(nm, st);
      this.sheets.push({ g: sh, inner, glass });
    });
    // sheet contents
    const I = (k) => this.sheets[k].inner;
    this.dots = new Dots(I(0), 0);
    this.ter = new Terrain(C.neutron, 2.6); I(1).add(this.ter.mesh, this.ter.ridges);
    this.eng = new Ribbon(NP, 0.22, 0x66a6ff); I(1).add(this.eng.mesh);
    this.ms = new Ribbon(NP, 0.2, 0xc58cff, { dash: 0.6, opacity: 0.9 }); I(2).add(this.ms.mesh);
    this.tl = new Ribbon(NP, 0.26, 0xa9bcff); this.tlH = new Ribbon(NP, 0.7, C.accent, { opacity: 0.2, additive: true }); I(3).add(this.tlH.mesh, this.tl.mesh);
    this.win = new Window(I(3), 10.4, 0.6, false);
    this.band = new Band(I(4), 0.06);
    this.bl = new Ribbon(NP, 0.1, C.warm, { opacity: 0.5, dash: 0.5 }); I(4).add(this.bl.mesh);   // the line the band sits around
    this.yt = new Float32Array(NP); this.hw = new Float32Array(NP);
    const ye = new Float32Array(NP), ym = new Float32Array(NP);
    for (let i = 0; i < NP; i++) { const x = i / N; ye[i] = YW(engine(x)); ym[i] = YW(engine(x) + msDelta(x)); }
    this.ter.set(ye); this.eng.set(XS, ye, 0.05); this.ms.set(XS, ym, 0.05);
    // threads: from each measurement through the same place on every sheet, with a light running along each
    this.tpos = new Float32Array(PTS.length * 6); const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(this.tpos, 3).setUsage(THREE.DynamicDrawUsage));
    this.threads = new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ color: C.ink, transparent: true, opacity: 0.16, depthWrite: false })); this.threads.frustumCulled = false; g.add(this.threads);
    this.runners = new Pool(g, PTS.length, 0.07);
    this.cap = put(dynLabel({ size: 0.95, anchor: 'center', weight: 600, color: INK }), 0, FY - FH / 2 - 1.1, 0.4); this.cap.set('the picture, pulled apart into its layers (illustrative curves)'); g.add(this.cap);
    this.t0 = null;
  },
  enter(S) { S.set('layer', 4); S.to('reveal', 1); S.to('anchor', 1); S.to('bandOn', 1); if (S.target.cov < 0.45) S.to('cov', 0.45); this.t0 = S.time; },
  frame(S, dt) {
    if (this.t0 === null || S.time < this.t0) this.t0 = S.time;
    const s = REDUCED ? 1 : smooth(0.4, 2.4, S.time - this.t0);
    // the sheets slide apart from one picture into the fanned deck
    this.sheets.forEach((sh, k) => { sh.g.position.lerpVectors(MID, off(k), s); });
    const front = this.sheets[NS - 1].g.position; this.cap.position.set(front.x, FY - FH / 2 - 1.1 + front.y, front.z + 0.4);
    const w = winOf(S);
    for (let i = 0; i < NP; i++) { const x = i / N; this.yt[i] = YW(terra(x, S, w)); this.hw[i] = YW(half(x, S, w)) - YW(0); }
    this.tl.set(XS, this.yt, 0.1); this.tlH.set(XS, this.yt, 0.08); this.win.set(w, S.anchor); this.band.set(this.yt, this.hw, 1); this.bl.set(XS, this.yt, 0.06);
    const r = this.dots.update(S, w, dt, { layer: 4 });
    // threads and their running lights (only the measurements that exist: those inside the measured window)
    const pb = this.sheets[0].g.position, pf = front;
    this.runners.begin();
    PTS.forEach((p, i) => {
      const a = this.dots.a[i] * clamp(S.reveal, 0, 1), x = XW(p.x) * SC + 0.3, y = YW(p.y) * SC;
      _a.set(pb.x + x, pb.y + y, pb.z); _b.set(pf.x + x, pf.y + y, pf.z + 0.5);
      if (a > 0.05) this.tpos.set([_a.x, _a.y, _a.z, _b.x, _b.y, _b.z], i * 6); else this.tpos.fill(0, i * 6, i * 6 + 6);
      if (a > 0.05 && !REDUCED && dt > 0 && s > 0.5) { const u = (S.time * 0.22 + i * 0.137) % 1; _a.lerp(_b, u); this.runners.add(_a.x, _a.y, _a.z, C.ink, 1, 1.1 * a * Math.sin(Math.PI * u)); }
    });
    this.runners.end(); this.threads.geometry.attributes.position.needsUpdate = true; this.threads.material.opacity = 0.11 * s;
    S.covPct = Math.round(S.cov * 100); S.inside = r.shown ? Math.round((100 * r.inside) / r.shown) : 0;
  },
  tip(hit) {
    if (!hit || hit.object.userData.sheet == null) return ''; const d = SHEETS[hit.object.userData.sheet];
    return `<b>${d.name}</b><br>${d.status}`;
  },
};
export default s5;
