import { THREE, C, SMALL, REDUCED, glowSprite, ball, arrow, dynLabel, Sparks } from '../engine.js?v=842dc8ba';
import { INK, WARM, put, makeWells, seaTip, tag } from './common.js?v=842dc8ba';

// ================================================================ step 1: the sea
// Two glass tanks, protons (red) and neutrons (blue). Height is energy: the balls fill the rungs from the floor up to the
// glowing Fermi surface; the dashed pane higher up is the "free" line (enough energy to escape). The incoming neutron
// hovers above the neutron tank in an orange glow, with an orange arrow from the surface up to it: all that energy is
// held by this one nucleon. The sea shimmers, most at its surface.
const sea = {
  cam: SMALL ? [[5, 11, 33], [0.2, 8.6, 0]] : [[11, 15, 35], [2.6, 8.8, 0]],
  build(g) {
    const W = (this.W = makeWells(g));
    this.x = W.at('n', 0.5); this.y0 = W.yTop - 1.3;
    this.nb = ball(C.neutron, 0.58, 0.45); this.nb.userData.inc = true; g.add(this.nb);
    this.glow = glowSprite(C.warm, 4.6, 0.5); g.add(this.glow);
    this.ax = W.at('n', 0.84);
    this.arr = arrow(C.warm, 0.09); this.arr.mat.opacity = 0.85; this.arr.mat.depthWrite = false; g.add(this.arr);
    this.arr.set(new THREE.Vector3(this.ax, W.yF + 0.12, W.WD / 2), new THREE.Vector3(this.ax, this.y0 - 0.4, W.WD / 2), 0.09);
    this.lab = put(tag({ size: 0.82, anchor: 'right', color: WARM }), this.ax - 0.45, (W.yF + this.y0) / 2 + 0.6, W.WD / 2).set('all the energy in one nucleon'); g.add(this.lab);
    this.cap = put(dynLabel({ size: 1.15, anchor: 'center', color: INK, weight: 600, serif: true }), 0, -2.7, W.WD / 2).set('1 particle, 0 holes'); g.add(this.cap);
    this.sparks = new Sparks(g, SMALL ? 40 : 80, 0.07); this.sk = 0;
    this.pickables = [...W.pickables, this.nb];
  },
  frame(S, dt) {
    const t = S.time, W = this.W; W.tick(t);
    const y = this.y0 + (REDUCED ? 0 : Math.sin(t * 2) * 0.18);
    this.nb.position.set(this.x, y, 0.4); this.glow.position.copy(this.nb.position);
    this.glow.material.opacity = 0.42 + 0.1 * Math.sin(t * 3); this.glow.scale.setScalar(4.6 + 0.4 * Math.sin(t * 3));
    // a few warm sparks drift off the hot neutron
    if (dt > 0) { this.sk += dt * 14; while (this.sk > 1) { this.sk -= 1; const a = Math.random() * Math.PI * 2, b = Math.random() - 0.5; this.sparks.spawn(this.nb.position, new THREE.Vector3(Math.cos(a) * 0.7, 0.5 + b * 0.6, Math.sin(a) * 0.7), C.warm, 0.9, 0.9, 1.8); } }
    this.sparks.update(dt);
  },
  tip(hit) {
    if (!hit) return '';
    if (hit.object.userData.inc) return '<b>The incoming neutron</b><br>It holds all the energy: its own plus several MeV released by its capture.';
    return seaTip(this.W, hit);
  },
};
export default sea;
