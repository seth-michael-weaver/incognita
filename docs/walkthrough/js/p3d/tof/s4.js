import { THREE, C, HEX, SMALL, label, dynLabel } from '../engine.js?v=1c56e83d';
import { SOFT, INK, BLUE, WARM, PURP, E0, GT, DOP, ELO, EHI, NG, mc, meV, sync, count, put } from './common.js?v=1c56e83d';
import { rig, CAM } from './rig.js?v=1c56e83d';

// ================================================================ step 4: longer pulses, shorter flights, and the dip blurs
// The beamline and chart again. Under the chart, the three things that set the dip's width, each drawn as a bar on the
// chart's own energy scale, centred under 6.7 eV: the timing blur (from the pulse width and the flight path: the 2D
// chapter's FWHM 2 E sqrt((dt/t)^2 + (dL/L)^2)), the heat (Doppler) width and the resonance's own width. Lengthen the
// pulse or shorten the tube and the timing bar grows past the others while the dip gets wider and shallower. The faint
// fill between 1 and the solid line is the share of neutrons the dip removes; its value is written under the bars and
// stays about the same.
const X0 = -13, X1 = 15, Y0 = -6;
export default {
  cam: SMALL ? [[1, 2.6, 36.5], [1, 1.0, 0]] : [[1.5, 3.9, 40], [1.2, 1.3, 0]],
  build(g) {
    this.R = rig(g); this.pickables = [...this.R.pickables]; const ch = this.R.chart;
    this.R.lRead.position.y = Y0 - 6.2;
    const rows = [['timing', C.neutron], ['heat (Doppler)', C.warm], ['the resonance’s own', C.alpha]];
    this.bars = rows.map(([name, col], i) => {
      const y = Y0 - 3.0 - 1.05 * i, m = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.42), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(1.05), transparent: true, opacity: 0.9, depthWrite: false }));
      put(m, ch.X(E0), y, 0.05); m.userData.kind = 'w' + i; g.add(m); this.pickables.push(m);
      const ends = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 4 }, () => new THREE.Vector3())), new THREE.LineBasicMaterial({ color: col })); ends.frustumCulled = false; g.add(ends);
      const l = dynLabel({ size: 0.82, anchor: 'left', color: HEX(col), weight: 600 }); g.add(l);
      return { m, ends, l, y, name };
    });
    g.add(put(label(SMALL ? 'widths, to scale:' : 'what sets the width, to scale:', { size: 0.82, anchor: 'left', color: SOFT }), X0, Y0 - 3.0, 0.05));
    this.key = '';
  },
  enter(S) { S.set('mode', 3); S.set('lgT', 1.5); S.set('lgDt', 0.3); S.set('Lv', 20); sync(S); this.R.beam.reset(); },
  frame(S, dt) {
    sync(S); count(S, dt); this.R.update(S, dt);
    if (mc.key === this.key) return; this.key = mc.key;
    const ch = this.R.chart, kx = (X1 - X0) / (EHI - ELO), xc = ch.X(E0), vals = [mc.fw, DOP, GT];
    this.bars.forEach((b, i) => {
      const w = Math.min(vals[i], 2 * (EHI - E0)) * kx, half = Math.max(w / 2, 0.03);
      b.m.scale.x = 2 * half; const p = b.ends.geometry.attributes.position; p.setXYZ(0, xc - half, b.y - 0.32, 0.06); p.setXYZ(1, xc - half, b.y + 0.32, 0.06); p.setXYZ(2, xc + half, b.y - 0.32, 0.06); p.setXYZ(3, xc + half, b.y + 0.32, 0.06); p.needsUpdate = true;
      put(b.l.set(`${b.name}: ${meV(vals[i])}${vals[i] > 2 * (EHI - E0) ? ' (wider than the chart)' : ''}`), xc + half + 0.45, b.y, 0.06);
    });
    let s = 0; for (let i = 0; i < NG; i++) s += 1 - mc.cur[i];
    this.R.lRead.set(`neutrons the dip removes across the chart: ${((100 * s) / NG).toFixed(1)} %`);
  },
  tip(hit, S) {
    if (!hit) return ''; const k = hit.object.userData.kind;
    if (k === 'w0') return `<b>Timing blur: ${meV(mc.fw)}</b><br>A ${S.dt.toFixed(2)} µs pulse and a ${S.L.toFixed(0)} m path (known to about 2 cm) make each arrival time, and so each energy, this uncertain at ${E0} eV.`;
    if (k === 'w1') return `<b>Heat (Doppler): ${meV(DOP)}</b><br>The sample's atoms jiggle at room temperature, smearing each collision's energy by about this much.`;
    if (k === 'w2') return `<b>The resonance's own width: ${meV(GT)}</b><br>Set by how quickly the level decays (by a neutron or a photon).`;
    return this.R.tip(hit, S);
  },
};
