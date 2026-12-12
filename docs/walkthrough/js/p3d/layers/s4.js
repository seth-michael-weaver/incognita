import { THREE, C, HEX, clamp, label, dynLabel } from '../engine.js?v=ad7d4343';
import { CAM, CAPY, Chart, INK, SOFT, FAINT, put, chartTip } from './common.js?v=ad7d4343';

// ================================================================ step 4: layer 4, honest error bars
// An orange glassy band wraps TERRA's line: narrow where the measurements pin it down, wide elsewhere; the slider scales
// it. Each measurement inside the band lights orange, those outside stay grey, and a meter under the caption shows the
// share inside against the 68 % aim (the same number as the panel's readout).
const MW = 12, MY = CAPY - 1.45, MX0 = 0.5 - MW / 2;
const s4 = {
  cam: CAM,
  build(g) {
    this.ch = new Chart(g);
    this.cap = put(dynLabel({ size: 0.95, anchor: 'center', weight: 600, color: INK }), 0.5, CAPY, 0.6); g.add(this.cap);
    // the meter: a dark track, a fill, and the 68 % mark
    const track = new THREE.Mesh(new THREE.BoxGeometry(MW, 0.32, 0.1), new THREE.MeshBasicMaterial({ color: 0x1a2236 })); track.position.set(0.5, MY, 0.5); g.add(track);
    this.fill = new THREE.Mesh(new THREE.BoxGeometry(1, 0.32, 0.12), new THREE.MeshBasicMaterial({ color: C.soft })); this.fill.position.set(MX0, MY, 0.52); g.add(this.fill);
    const mk = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.75, 0.14), new THREE.MeshBasicMaterial({ color: C.warm })); mk.position.set(MX0 + 0.68 * MW, MY, 0.56); g.add(mk);
    g.add(put(label('0 %', { size: 0.8, anchor: 'right', color: FAINT }), MX0 - 0.25, MY, 0.5), put(label('100 %', { size: 0.8, anchor: 'left', color: FAINT }), MX0 + MW + 0.25, MY, 0.5));
    g.add(put(label('aim: about 68 %', { size: 0.8, anchor: 'center', color: HEX(C.warm) }), MX0 + 0.68 * MW, MY - 0.85, 0.5));
    this.pickables = [...this.ch.stack.pickables, this.ch.dots.ring, this.ch.ter.mesh, this.ch.band.mesh];
  },
  enter(S) { S.set('layer', 4); S.to('reveal', 1); S.to('anchor', 1); S.to('bandOn', 1); if (S.target.cov < 0.45) S.to('cov', 0.45); },
  frame(S, dt) {
    const r = this.ch.frame(S, dt), f = r.shown ? r.inside / r.shown : 0, wide = f > 0.85;
    this.fill.scale.x = Math.max(0.001, f * MW); this.fill.position.x = MX0 + (f * MW) / 2; this.fill.visible = r.shown > 0 && S.bandOn > 0.5;
    this.fill.material.color.setHex(wide ? C.warm : C.soft);
    this.cap.set(S.bandOn > 0.5 ? (r.shown ? `${r.inside} of ${r.shown} measurements inside the band (aim: about 68 %)` : 'no measurements to check the band against') : '', wide ? HEX(C.warm) : INK);
  },
  tip(hit) {
    if (hit && hit.object === this.ch.band.mesh) return '<b>The band</b><br>should hold the truth about two times in three (68 %)';
    return chartTip(hit);
  },
};
export default s4;
