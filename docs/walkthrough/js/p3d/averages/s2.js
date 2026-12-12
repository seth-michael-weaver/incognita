import { THREE, C, clamp, lerp, TAU, SMALL } from '../engine.js?v=1c56e83d';
import { calc, D0, INK, SOFT, FAINT, WARM, PHOT, NEUT, put, lab, dlab, segs, Ribbon, Flight, _m, _q, _s, _v, _c } from './common.js?v=1c56e83d';

// ================================================================ step 2: the statistics behind the parameters
// Two histograms of glass columns, read straight on: left, the spacings between neighbouring levels (in units of D0, warm
// like the gap highlighted in the ladder); right, the reduced neutron widths (in units of their mean, neutron blue).
// The bright curve over each is the law (Wigner, Porter-Thomas). Above them, the newest ladder drawn: its first 40
// levels, a blue spike up for each neutron width (wildly different) and a yellow tick down for each capture width (all
// alike, so taken as fixed). A warm window steps from gap to gap and reads its spacing. "Draw ten more ladders" draws
// them one by one: each drops a few of its values into the columns, and the columns settle onto the curves.
const NB = 30, HH = 8.2, PX = [[-14.2, -1.6], [1.6, 14.2]], BWID = [0.12, 0.15];
const SY = HH + 4.6, SX0 = -14.2, SX1 = 3.6, SE = D0 * 40, NS = 40;
const sx = (e) => lerp(SX0, SX1, e / SE);
const wig = (s) => (Math.PI * s / 2) * Math.exp((-Math.PI * s * s) / 4), pt = (y) => Math.exp(-y / 2) / Math.sqrt(TAU * Math.max(y, 1e-3));
const PDF = [wig, pt], NCUR = 120;

const scene2 = {
  cam: SMALL ? [[0.2, 7.2, 37], [-0.6, 6.0, 0]] : [[0.6, 8.4, 35], [-0.9, 6.1, 0]],
  build(g, S) {
    this.acc = 0; this.h = [new Float32Array(NB), new Float32Array(NB)]; this.mx = [1, 1]; this.ladShown = null; this.cx = new Float64Array(NCUR + 1); this.cy = new Float64Array(NCUR + 1);
    // the two panels: floor line, ticks 0..3, titles
    const ax = [], titles = [['spacings: Wigner', WARM], ['reduced neutron widths: Porter–Thomas', NEUT]], xl = ['s = spacing / D₀', 'y = Γn⁰ / ⟨Γn⁰⟩'];
    PX.forEach(([x0, x1], p) => {
      ax.push([[x0, 0, 0.35], [x1, 0, 0.35]], [[x0, 0, 0.35], [x0, HH + 0.3, 0.35]]);
      [0, 1, 2, 3].forEach((v) => { const x = lerp(x0, x1, v / (NB * BWID[p])); if (x <= x1 + 1e-6) { ax.push([[x, -0.2, 0.35], [x, 0, 0.35]]); lab(g, `${v}`, x, -0.7, 0.35, { size: 0.72, anchor: 'center', color: SOFT }); } });
      lab(g, xl[p], x1, -1.65, 0.35, { size: 0.78, anchor: 'right', color: SOFT });
      lab(g, titles[p][0], x0, HH + 1.55, 0.35, { size: 0.86, anchor: 'left', color: titles[p][1], weight: 700 });
      lab(g, '↑ how often', x0 + 0.25, HH + 0.55, 0.35, { size: 0.66, anchor: 'left', color: FAINT });
    });
    g.add(segs(ax, C.soft, 0.8));
    const back = new THREE.Mesh(new THREE.PlaneGeometry(30.4, HH + 5), new THREE.MeshBasicMaterial({ color: 0x0b1328, transparent: true, opacity: 0.55, depthWrite: false }));
    back.position.set(0, HH / 2 - 0.3, -0.8); back.renderOrder = -2; g.add(back);
    // the columns: 2 x 30 glass boxes in one draw call
    const geo = new THREE.BoxGeometry(1, 1, 0.6); geo.translate(0, 0.5, 0);
    this.bars = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.05, transparent: true, opacity: 0.9, emissive: 0x111a30 }), 2 * NB);
    this.bars.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.bars.setColorAt(0, _c.set(0xffffff)); g.add(this.bars);
    for (let p = 0; p < 2; p++) for (let i = 0; i < NB; i++) this.bars.setColorAt(p * NB + i, _c.set(p ? C.neutron : C.warm).multiplyScalar(0.85));
    // the laws, in front of the columns
    this.law = [0, 1].map(() => new Ribbon(g, NCUR + 2, 0.11, 0xe9eefb, { z: 0.42 }));
    // the newest ladder, as a strip above
    g.add(segs([[[SX0 - 0.3, SY, 0], [SX1 + 0.3, SY, 0]]], C.soft, 0.7));
    const sg = new THREE.BoxGeometry(0.1, 1, 0.18); sg.translate(0, 0.5, 0);
    this.spk = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ color: new THREE.Color(C.neutron).multiplyScalar(1.25) }), NS); g.add(this.spk);
    const cg = new THREE.BoxGeometry(0.1, 0.55, 0.18); cg.translate(0, -0.275, 0);
    this.cpt = new THREE.InstancedMesh(cg, new THREE.MeshBasicMaterial({ color: new THREE.Color(C.photon).multiplyScalar(1.0) }), NS); g.add(this.cpt);
    lab(g, 'the newest ladder: its first 40 levels', SX0, SY + 2.75, 0, { size: 0.82, anchor: 'left', color: INK, weight: 600 });
    lab(g, '↑ neutron widths: all different', SX1 + 0.7, SY + 0.85, 0, { size: 0.74, anchor: 'left', color: NEUT, weight: 600 });
    lab(g, '↓ capture widths: all alike', SX1 + 0.7, SY - 0.45, 0, { size: 0.74, anchor: 'left', color: PHOT, weight: 600 });
    // the gap being read
    this.win = new THREE.Mesh(new THREE.BoxGeometry(1, 2.9, 0.4), new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending })); this.win.position.set(0, SY + 0.75, 0); g.add(this.win);
    this.lGap = dlab(g, 0, SY - 1.25, 0.1, { size: 0.78, anchor: 'center', color: WARM, weight: 700 });
    // values dropping from the ladder into the columns
    this.fl = new Flight(g, 90, 0.13);
    this.count = dlab(g, 0, -3.0, 0.35, { size: SMALL ? 0.9 : 1.0, anchor: 'center', color: INK, weight: 600, serif: true });
    this.pickables = [this.bars];
  },
  showLadder(lad) {
    this.ladShown = lad; const lv = lad.filter((q) => q.e < SE).slice(0, NS); this.lv = lv;
    lv.forEach((q, k) => { const x = sx(q.e); this.spk.setMatrixAt(k, _m.compose(_v.set(x, SY, 0), _q.identity(), _s.set(1, 0.25 + 1.7 * Math.min(1, (q.z * q.z) / 3), 1))); this.cpt.setMatrixAt(k, _m.compose(_v.set(x, SY, 0), _q.identity(), _s.set(1, 1, 1))); });
    this.spk.count = this.cpt.count = lv.length; this.spk.instanceMatrix.needsUpdate = this.cpt.instanceMatrix.needsUpdate = true; this.spk.boundingSphere = this.cpt.boundingSphere = null;
  },
  drop(S, lad) {
    // a few of the new ladder's spacings and widths fly into their columns (the histograms count all of them)
    const lv = lad.filter((q) => q.e < SE).slice(0, NS), t = S.time;
    for (let j = 0; j < 4 && lv.length > 3; j++) {
      const k = 1 + Math.floor(((j * 0.618 + S.nL * 0.37) % 1) * (lv.length - 1)), s = (lv[k].e - lv[k - 1].e) / D0, b = Math.min(NB - 1, Math.floor(s / BWID[0]));
      const [x0, x1] = PX[0], bx = lerp(x0, x1, (b + 0.5) / NB);
      this.fl.spawn([(sx(lv[k].e) + sx(lv[k - 1].e)) / 2, SY, 0.2], [bx, this.h[0][b] + 0.25, 0.4], 0.8, t + j * 0.05, 0.85, C.warm);
      const q = lv[(k + 7) % lv.length], y = q.z * q.z, c = Math.min(NB - 1, Math.floor(y / BWID[1])), [y0, y1] = PX[1], cx = lerp(y0, y1, (c + 0.5) / NB);
      this.fl.spawn([sx(q.e), SY + 0.4, 0.2], [cx, this.h[1][c] + 0.25, 0.4], 0.8, t + j * 0.05 + 0.03, 0.85, C.neutron);
    }
  },
  add(S) { const lad = calc().makeLadder(1000 + S.nL * 7); S.addStats(lad); this.drop(S, lad); },
  frame(S, dt) {
    if (S.queue > 0) {
      if (dt <= 0) { while (S.queue > 0) { S.queue--; this.add(S); } }
      else if ((this.acc += dt) > 0.12) { this.acc = 0; S.queue--; this.add(S); }
    }
    const lad = S.newest || S.lad; if (lad !== this.ladShown) this.showLadder(lad);
    // the columns, each panel scaled as in 2D: its tallest column or the curve's top, at most 3
    const k = dt > 0 ? Math.min(1, dt * 6) : 1;
    [S.hs, S.hw].forEach((hist, p) => {
      const bw = BWID[p], pdf = PDF[p], [x0, x1] = PX[p], w = (x1 - x0) / NB; let tot = 0; for (const v of hist) tot += v;
      let mx = 0; for (let i = 0; i < NB; i++) mx = Math.max(mx, hist[i] / Math.max(tot, 1) / bw, pdf((i + 0.5) * bw)); mx = Math.min(mx * 1.1, 3);
      this.mx[p] += (mx - this.mx[p]) * k;
      for (let i = 0; i < NB; i++) {
        const tgt = HH * Math.min(1, hist[i] / Math.max(tot, 1) / bw / this.mx[p]); this.h[p][i] += (tgt - this.h[p][i]) * k;
        this.bars.setMatrixAt(p * NB + i, _m.compose(_v.set(x0 + (i + 0.5) * w, 0, 0), _q.identity(), _s.set(w * 0.86, Math.max(0.001, this.h[p][i]), 1)));
      }
      for (let i = 0; i <= NCUR; i++) { const s = (NB * bw * Math.max(i, 1)) / NCUR; this.cx[i] = lerp(x0, x1, i / NCUR); this.cy[i] = HH * Math.min(1.05, pdf(s) / this.mx[p]); }
      this.law[p].set(this.cx, this.cy, NCUR + 1);
    });
    this.bars.instanceMatrix.needsUpdate = true; this.bars.boundingSphere = null;   // heights change: let culling and picking re-measure
    // the gap being read steps along the strip, one spacing at a time
    const lv = this.lv || [], n = lv.length;
    if (n > 2) {
      const j = 1 + Math.floor((((S.time * 1.5) % (n - 1)) + (n - 1)) % (n - 1)), a = sx(lv[j - 1].e), b = sx(lv[j].e);
      this.win.position.x = (a + b) / 2; this.win.scale.x = Math.max(0.05, b - a); this.lGap.position.x = (a + b) / 2; this.lGap.set(`s = ${((lv[j].e - lv[j - 1].e) / D0).toFixed(2)}`);
    }
    this.fl.update(S.time);
    let ns = 0; for (const v of S.hs) ns += v;
    this.count.set(`${S.nL} ladder${S.nL > 1 ? 's' : ''} · ${ns} spacings`);
  },
  tip(hit, S) {
    if (!hit || hit.object !== this.bars || hit.instanceId == null) return '';
    const p = hit.instanceId >= NB ? 1 : 0, i = hit.instanceId % NB, bw = BWID[p], hist = p ? S.hw : S.hs; let tot = 0; for (const v of hist) tot += v;
    const lo = (i * bw).toFixed(2), hi = ((i + 1) * bw).toFixed(2);
    return p ? `<b>Reduced neutron widths ${lo}–${hi} × the mean</b><br>${hist[i]} of ${tot} levels`
      : `<b>Spacings ${lo}–${hi} × D₀</b><br>${hist[i]} of ${tot} spacings`;
  },
};
export default scene2;
