/* Step 6: what the statistics can predict. Each glowing row is one ladder drawn from the same four numbers, from -25 to
 * +70 eV (levels below zero hang down). A thermal neutron drops in at 0 eV; the white bracket reaches to the peak that
 * sets its capture; the blue disc on the right of the row has an area in proportion to that thermal cross section, and
 * then a dot flies into the pile on the far right (a log scale of barns, stacked four dots a layer). New ladders enter at
 * the top; the line at the bottom compares the spread of thermal capture with that of the resonance integral. */
import { THREE, C, clamp, lerp, smooth, SMALL, REDUCED, label, dynLabel, Pool } from '../engine.js?v=842dc8ba';
import { INK, SOFT, FAINT, NEU, ETH, log10, fmtB, ens, addRow, PeakSet, Segs, put } from './common.js?v=842dc8ba';

const NR = SMALL ? 11 : 18, TOP = 13.4, RH = SMALL ? 1.45 : 0.95, ELO = -25, EHI = 70, RX0 = -15.5, RX1 = 0.6, DX = 4.4;
const PX0 = 7.4, PX1 = 15.8, PY = 1.2, LO = 0.1, HI = 1000, NB = 16, BW = (PX1 - PX0) / NB, DR = 0.15, PITCH = 0.32, PER = 2;
const X = (e) => RX0 + ((RX1 - RX0) * (e - ELO)) / (EHI - ELO), XT = X(ETH);
const PXv = (v) => PX0 + ((PX1 - PX0) * Math.log(clamp(v, LO, HI * 0.999) / LO)) / Math.log(HI / LO);
const binOf = (v) => clamp(Math.floor((PXv(v) - PX0) / BW), 0, NB - 1);
const rd = (v) => clamp(0.17 * Math.sqrt(v), 0.06, 1.0);   // disc radius: area in proportion to sigma (clamped at the ends)
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

const s6 = {
  cam: SMALL ? [[1.5, 6, 36], [0.4, 4.2, 0]] : [[2, 6.6, 37.5], [0.6, 3.9, 0]],
  build(g) {
    this.pk = new PeakSet(g, NR * 110, { n: 8, dz: 0.18, tipR: 0.05, tipMin: 0.3, minHW: 0.05 });
    this.seg = new Segs(g, NR * 6 + 4);
    this.balls = new Pool(g, 2 * NR + 210, DR, true);   // the rows' neutrons, the flying dots and a pile of up to 200
    const dg = new THREE.CircleGeometry(1, 40), rg = new THREE.RingGeometry(0.88, 1, 40);
    const mk = (geo) => { const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), NR); m.setColorAt(0, _c); m.count = 0; m.frustumCulled = false; g.add(m); return m; };
    this.disc = mk(dg); this.ring = mk(rg); this.discRow = [];
    this.lab = Array.from({ length: NR }, () => { const l = dynLabel({ size: SMALL ? 0.72 : 0.8, anchor: 'left', color: SOFT }); g.add(l); return l; });
    // each disc's value, so the swing from ladder to ladder can be read as well as seen (big discs are capped in size)
    this.sLab = Array.from({ length: NR }, () => { const l = dynLabel({ size: SMALL ? 0.7 : 0.74, anchor: 'left', color: '#9cc4ff' }); g.add(l); return l; });
    const ty = TOP + 0.55;
    g.add(put(label('−20', { size: 0.8, anchor: 'center', color: FAINT }), X(-20), ty, 0), put(label('0 eV', { size: 0.8, anchor: 'center', color: FAINT }), XT, ty, 0), put(label('+60 eV', { size: 0.8, anchor: 'center', color: FAINT }), X(60), ty, 0));
    g.add(put(label(SMALL ? 'σ disc' : 'disc area = σ at 0.025 eV', { size: 0.82, anchor: 'center', color: SOFT }), DX + 0.6, TOP + 1.55, 0));
    g.add(put(label('thermal neutron', { size: 0.85, anchor: 'center', color: NEU }), XT, TOP - NR * RH - 0.75, 0));
    g.add(put(label(SMALL ? 'bracket' : 'bracket length', { size: 0.8, anchor: 'left', color: FAINT }), RX1 + 0.3, TOP + 0.55, 0));
    // the pile's floor, ticks, title, and the median mark
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(PX1 - PX0 + 0.6, 1.2), new THREE.MeshBasicMaterial({ color: 0x101a36, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }));
    fl.rotation.x = -Math.PI / 2; fl.position.set((PX0 + PX1) / 2, PY - 0.01, 0); g.add(fl);
    (SMALL ? [1, 10, 100] : [1, 10, 100, 1000]).forEach((v) => g.add(put(label(v >= 1000 ? '1k' : String(v), { size: 0.8, anchor: 'center', color: FAINT }), PXv(v), PY - 0.7, 0.6)));
    g.add(put(label(SMALL ? 'thermal σ (b)' : 'thermal σ of each ladder, barns', { size: 0.85, anchor: 'center', color: SOFT }), (PX0 + PX1) / 2, PY - 1.65, 0.6));
    this.medL = dynLabel({ size: 0.8, anchor: 'center', color: INK }); g.add(this.medL);
    this.st1 = put(dynLabel({ size: SMALL ? 0.9 : 1.0, anchor: 'center', color: INK, weight: 600, serif: true }), 0, TOP - NR * RH - 2.1, 0.5);
    this.st2 = put(dynLabel({ size: SMALL ? 0.85 : 0.92, anchor: 'center', color: SOFT, serif: true }), 0, TOP - NR * RH - 3.25, 0.5);
    g.add(this.st1, this.st2);
    this.sig = ''; this.pickables = [this.disc, this.balls.m];
  },
  enter(S) { S.set('mode', 'ensemble'); S.to('ptMix', 1); if (!ens.rows.length) for (let i = 0; i < 18; i++) addRow(S, true); },
  frame(S, dt) {
    ens.qT += dt; ens.auto += dt;
    if (REDUCED) while (ens.queue > 0) { addRow(S, true); ens.queue--; }
    if (ens.queue > 0 && ens.qT > 0.3) { addRow(S); ens.queue--; ens.qT = 0; ens.auto = 0; }
    else if (ens.auto > 3.2 && ens.pile.length < 40) { addRow(S); ens.auto = 0; }
    const a = dt > 0 ? 1 - Math.exp(-7 * dt) : 1; let sig = '';
    // ---- where each row is and how bright (new rows slide in at the top; the last three fade out)
    ens.rows.forEach((row, i) => {
      if (i >= NR) return;
      const ty = TOP - (i + 0.78) * RH; if (row.y === null) row.y = ty; row.y += (ty - row.y) * a; if (Math.abs(ty - row.y) < 1e-3) row.y = ty;
      const age = S.time - row.t0, fin = smooth(0, 0.4, age); row.al = fin * (i > NR - 3 ? 1 - (i - (NR - 3)) / 3 : 1);
      sig += `${row.id}:${row.y.toFixed(3)}:${row.al.toFixed(2)},`;
    });
    // ---- the peaks: rebuilt only while something moves
    if (sig !== this.sig) {
      this.sig = sig; const pk = this.pk; pk.begin();
      ens.rows.forEach((row, i) => {
        if (i >= NR || row.al <= 0.01) return;
        for (const t of row.trees) {
          const x = X(t.er);
          if (t.er > 0) pk.add(x, row.y, 0, RH * 0.82 * clamp(log10(Math.max(t.pk, 1)) / 4.6, 0.06, 1), 0.13, C.cool, { hollow: t.l === 1, alpha: row.al });
          else if (t.l === 0) pk.add(x, row.y, 0, RH * 0.35 * clamp(Math.sqrt(t.w), 0.3, 1.4), 0.13, C.cool, { down: true, alpha: 0.5 * row.al });
        }
      });
      pk.end();
    }
    // ---- per row: ground line, bracket, thermal neutron, disc, the dot to the pile
    const sg = this.seg, bp = this.balls; sg.begin(); bp.begin(); let nd = 0; this.discRow.length = 0;
    const cnt = new Array(NB).fill(0); for (const v of ens.pile) cnt[binOf(v)]++;
    ens.rows.forEach((row, i) => {
      const l = this.lab[i], sl = this.sLab[i]; if (l) l.visible = sl.visible = false;
      if (i >= NR || row.al <= 0.01) return;
      const y = row.y, al = row.al, age = S.time - row.t0, xb = clamp(X(row.best), RX0 - 0.4, RX1 + 0.1), by = y - RH * 0.16;
      sg.seg(RX0, y, 0, RX1, y, 0, 0x3a4766, al);
      sg.seg(XT, by, 0.2, xb, by, 0.2, C.ink, 0.6 * al); sg.seg(xb, by - 0.12, 0.2, xb, by + 0.12, 0.2, C.ink, 0.6 * al);
      l.visible = true; l.set(`${Math.abs(row.best).toFixed(1)} eV`); l.position.set(RX1 + 0.3, y + 0.05, 0); l.material.opacity = 0.9 * al;
      const fall = smooth(0.4, 0.8, age); bp.add(XT, lerp(y + RH, y + 0.13, fall), 0.25, C.neutron, 1, 1.2 * al);
      const r = rd(row.th) * smooth(0.8, 1.2, age);
      if (r > 0.01) { sl.visible = true; sl.set(fmtB(row.th)); sl.position.set(DX + 1.15, y + 0.13, 0); sl.material.opacity = 0.95 * al * smooth(0.8, 1.2, age); }
      sg.seg(XT + 0.2, y + 0.13, 0, DX - r, y + 0.13, 0, C.neutron, 0.16 * al);
      if (r > 0.01) {
        _m.compose(_p.set(DX, y + 0.13, 0), _q, _s.set(r, r, 1)); this.disc.setMatrixAt(nd, _m); this.ring.setMatrixAt(nd, _m);
        this.disc.setColorAt(nd, _c.set(C.neutron).multiplyScalar(0.5 * al)); this.ring.setColorAt(nd, _c.set(C.neutron).multiplyScalar(0.95 * al)); this.discRow[nd++] = row;
      }
      if (!row.done && age > 1.2) {
        const f = smooth(1.2, 1.8, age), b = binOf(row.th), k = cnt[b];
        bp.add(lerp(DX, PX0 + (b + 0.5) * BW, f), lerp(y, PY + DR + Math.floor(k / PER) * PITCH, f) + Math.sin(Math.PI * f) * 2.2, 0, C.neutron, 1.2, 1.3);
        if (age > 1.8) { row.done = true; ens.pile.push(row.th); }
      }
    });
    this.disc.count = this.ring.count = nd; for (const m of [this.disc, this.ring]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    // ---- the pile, four dots a layer
    cnt.fill(0); let top = 0;
    for (const v of ens.pile) { const b = binOf(v), k = cnt[b]++, wk = k % PER; const y = PY + DR + Math.floor(k / PER) * PITCH; top = Math.max(top, y); bp.add(PX0 + (b + 0.5) * BW + ((wk % 2) - 0.5) * 0.3, y, 0, C.neutron, 1, 1.05); }
    const so = [...ens.pile].sort((p, q) => p - q), n = so.length;
    if (n > 5) {
      const med = so[n >> 1], q1 = so[Math.floor(n * 0.16)], q3 = so[Math.floor(n * 0.84)], ri = [...ens.ri].sort((p, q) => p - q), m = ri.length, rs = ri[Math.floor(m * 0.84)] / ri[Math.floor(m * 0.16)];
      const xm = PXv(med), hm = PY + (Math.ceil(cnt[binOf(med)] / PER)) * PITCH + 0.5;
      sg.seg(xm, PY - 0.15, 0.4, xm, hm, 0.4, C.ink, 0.85); this.medL.visible = true; this.medL.set('median').position.set(xm, hm + 0.45, 0.4);
      this.st1.set(SMALL ? `${n} ladders · thermal σ spread ×${(q3 / q1).toFixed(0)}` : `${n} ladders · thermal σ: median ${fmtB(med)}, middle two thirds spread over ×${(q3 / q1).toFixed(0)}`);
      this.st2.set(`resonance integral: spread only ×${rs.toFixed(1)}`);
    } else { this.medL.visible = false; this.st1.set(''); this.st2.set(''); }
    sg.end(); bp.end();
  },
  tip(hit) {
    if (!hit) return '';
    if (hit.object === this.disc && hit.instanceId != null) {
      const row = this.discRow[hit.instanceId]; if (!row) return '';
      return `<b>This ladder: thermal σ ≈ ${fmtB(row.th)}</b><br>the disc's area. Mostly set by the level ${Math.abs(row.best).toFixed(1)} eV ${row.best < 0 ? 'below' : 'above'} zero.`;
    }
    if (hit.object === this.balls.m && ens.pile.length) { const so = [...ens.pile].sort((p, q) => p - q); return `<b>${so.length} ladders</b><br>thermal σ from ${fmtB(so[0])} to ${fmtB(so[so.length - 1])}`; }
    return '';
  },
};
export default s6;
