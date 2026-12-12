import { THREE, C, clamp, lerp, TAU, SMALL, REDUCED, label, dynLabel, glowSprite, ball, arrow } from '../engine.js?v=1c56e83d';
import { INK, SOFT, FAINT, WARM_TXT, COOL_TXT, ALPHA_TXT, put, P2, ek, Nucleus, shelf, lightShelf, arcCurve } from './common.js?v=1c56e83d';

// ================================================================ step 2: a rotor and its coupled channels
// Left: a stretched nucleus (A = 150, 62 protons; the 2D chapter's) with the stretch beta2 of the slider. "Push it up a
// level" climbs its rotational band 0+ 2+ 4+ 6+ 8+ (then back to 0+); it turns end over end at 0.13 J radians a second
// (the 2D rate), with two swooshes showing the spin, and a neutron flies off at each push. Right: the band as glass
// shelves at heights k J(J+1) (k shrinking as beta2 grows, as in 2D: the drawn ladder is squeezed to fit; the real
// spacing is printed under it from E(2+) beta2^2 ~ 1225 / A^(7/3) MeV). The orange marker sits on the current level.
// The couplings are glowing arcs that bulge out towards you: lambda = 2 (blue) links neighbours, lambda = 4 (purple)
// jumps two; both thicken with beta2 (2D line widths 1 + 10 beta and 0.6 + 40 beta^2).
const NX = -10, NY = 0.5, X0 = 7.5, X1 = 13.5, XM = (X0 + X1) / 2, YB = -9, YT = 9.5, JS = [0, 2, 4, 6, 8];
const levelY = (j, beta) => YB + ((YT - YB) / 74) * lerp(1, 0.6, clamp((beta - 0.05) / 0.35, 0, 1)) * j * (j + 1);
const e2keV = (beta) => (1225 / Math.pow(150, 7 / 3) / (beta * beta)) * 1000;
const fmtE2 = (e2) => (e2 >= 995 ? (e2 / 1000).toFixed(1) + ' MeV' : e2.toFixed(0) + ' keV');

const rotor = {
  cam: SMALL ? [[0, 2, 46], [0, 0.5, 0]] : [[1, 4, 45], [-0.5, 0.8, 0]],
  build(g, S) {
    // ---- the nucleus, in a body that turns end over end (about the axis pointing at you)
    this.core = put(new THREE.Group(), NX, NY, 0); g.add(this.core); this.body = new THREE.Group(); this.core.add(this.body);
    this.N = new Nucleus(this.body, { A: 150, Z: 62, seed: 5, pad: 1.0, k: 0.5, grid: 0.05 });
    this.halo = put(glowSprite(C.warm, 26, 0), NX, NY); g.add(this.halo);
    const sm = new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0, depthWrite: false }); this.swMat = sm;
    const RA = this.N.R0 * 1.35, a0 = 0.5, a1 = 1.42;
    for (const off of [0, Math.PI]) {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(RA, 0.12, 6, 40, a1 - a0), sm); arc.rotation.z = a0 + off; this.body.add(arc);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.2, 14), sm), ae = a1 + off; cone.position.set(RA * Math.cos(ae), RA * Math.sin(ae), 0); cone.rotation.z = ae; this.body.add(cone);
    }
    this.lState = put(dynLabel({ size: 1.35, weight: 600, anchor: 'center', serif: true, color: INK }), NX, -11.6); this.lBeta = put(dynLabel({ size: 1.05, anchor: 'center', color: SOFT }), NX, 12.2); g.add(this.lState, this.lBeta);
    // the neutron that gave the push, flying off towards you
    this.kn = ball(C.neutron, 0.7, 0.7); this.kn.material.transparent = true; this.knGlow = glowSprite(C.neutron, 3, 0.5); this.kFlash = glowSprite(C.warm, 8, 0); g.add(this.kn, this.knGlow, this.kFlash);
    this.kDir = new THREE.Vector3(0.42, 0.55, 0.72).normalize();
    // ---- the band: shelves, labels, the marker
    this.bars = JS.map((j) => { const m = shelf(X1 - X0); m.position.set(XM, YB, 0); m.userData.J = j; g.add(m); return m; });
    this.labs = JS.map((j) => { const l = put(dynLabel({ size: 1.15, weight: 600, color: SOFT }), X1 + 0.6, YB); g.add(l); return l; });
    this.mk = ball(C.warm, 0.6, 0.8); this.mkGlow = glowSprite(C.warm, 3.2, 0.5); g.add(this.mk, this.mkGlow); this.my = YB;
    g.add(put(label('levels solved together', { size: 1.1, anchor: 'center', color: SOFT }), XM - 1.5, YT + 3.6));
    this.lE2 = put(dynLabel({ size: 1.0, anchor: 'center', color: SOFT }), XM - 1, YB - 1.7); g.add(this.lE2);
    const ax = arrow(C.faint, 0.05); ax.set(new THREE.Vector3(X1 + 4.6, YB, 0), new THREE.Vector3(X1 + 4.6, YT + 1.0, 0)); ax.mat.emissiveIntensity = 0.25; g.add(ax);
    g.add(put(label('energy', { size: 0.95, anchor: 'center', color: FAINT }), X1 + 4.6, YT + 1.8));
    // ---- the couplings (rebuilt when beta2 moves)
    this.arcs = new THREE.Group(); g.add(this.arcs);
    this.m2 = new THREE.MeshStandardMaterial({ color: C.cool, emissive: C.cool, emissiveIntensity: 0.7, roughness: 0.4, transparent: true, opacity: 0.8 });
    this.m4 = new THREE.MeshStandardMaterial({ color: C.alpha, emissive: C.alpha, emissiveIntensity: 0.7, roughness: 0.4, transparent: true, opacity: 0.7 });
    const la = SMALL ? 'center' : 'right'; this.l2 = dynLabel({ size: 1.05, weight: 600, anchor: la, color: COOL_TXT }); this.l4 = dynLabel({ size: 1.05, weight: 600, anchor: la, color: ALPHA_TXT }); g.add(this.l2, this.l4);
    this.l2.set('λ = 2 links neighbours'); this.l4.set('λ = 4 jumps two');
    if (SMALL) { put(this.l2, XM - 1, YB - 3.6, 0); put(this.l4, XM - 1, YB - 5.3, 0); } else { put(this.l2, X0 - 0.6, YT + 1.9, 0); put(this.l4, X0 - 0.6, YT + 0.7, 0); }
    this.ak = null; this.phase = 0; this.lastT = null;
    this.pickables = [...this.bars, this.N.shell];
  },
  enter(S) { S.set('mode', 'rotor'); if (S.J === 0) { S.set('J', 2); S.kickT = S.time; } this.lastT = null; },
  buildArcs(beta) {
    this.arcs.children.forEach((m) => m.geometry.dispose()); this.arcs.clear(); this.arcList = [];
    const r2 = 0.035 * (1 + 10 * beta), r4 = 0.035 * (0.6 + 40 * beta * beta), seg = SMALL ? 16 : 28;
    for (let k = 0; k < 4; k++) { const c = arcCurve(X0 - 0.2, levelY(JS[k], beta), levelY(JS[k + 1], beta), -(2.2 + 6 * beta), 1.2); const m = new THREE.Mesh(new THREE.TubeGeometry(c, seg, r2, 8), this.m2); m.userData.lam = 2; this.arcs.add(m); }
    for (let k = 0; k < 3; k++) { const c = arcCurve(X0 - 0.2, levelY(JS[k], beta), levelY(JS[k + 2], beta), -(5.5 + 9 * beta), 2.6); const m = new THREE.Mesh(new THREE.TubeGeometry(c, seg, r4, 8), this.m4); m.userData.lam = 4; this.arcs.add(m); }
    this.pickables = [...this.bars, this.N.shell, ...this.arcs.children];
  },
  frame(S, dt) {
    const t = S.time, J = Math.round(S.J), beta = clamp(S.beta2, 0.05, 0.4);
    // spin: rate grows with J (0+ does not rotate), real time, pausable
    if (!S.rotPaused) this.phase += 0.13 * J * dt;
    this.body.rotation.z = this.phase; this.core.rotation.y = 0.35 * Math.sin(t * 0.2);
    this.N.deform((x, y) => 1 + 0.63 * beta * P2(y), t, 0.05, beta.toFixed(4));
    this.swMat.opacity = S.rotPaused ? 0.25 : 0.8 * clamp(J / 4, 0, 1);
    // the push: a flash at the surface and the neutron flying on
    const age = t - S.kickT, f = REDUCED ? 0 : clamp(1 - age / 1.4, 0, 1);
    this.halo.material.opacity = 0.1 + 0.35 * f; this.kFlash.material.opacity = 0.8 * clamp(1 - age / 0.5, 0, 1) * (REDUCED ? 0 : 1);
    const r0 = this.N.R0 * 1.05; this.kFlash.position.set(NX + this.kDir.x * r0, NY + this.kDir.y * r0, this.kDir.z * r0);
    const d = r0 + Math.max(0, age) * 14; this.kn.position.set(NX + this.kDir.x * d, NY + this.kDir.y * d, this.kDir.z * d);
    this.kn.visible = this.knGlow.visible = f > 0.01; this.kn.material.opacity = f; this.knGlow.position.copy(this.kn.position); this.knGlow.material.opacity = 0.5 * f;
    // the band
    const akey = Math.round(beta * 400); if (akey !== this.ak) { this.ak = akey; this.buildArcs(beta); }
    const kb = ek(dt, 7);
    this.bars.forEach((m, i) => { const y = levelY(JS[i], beta); m.position.y += (y - m.position.y) * kb; lightShelf(m, JS[i] === J, f); });
    this.labs.forEach((l, i) => { l.set(`${JS[i]}⁺`, JS[i] === J ? WARM_TXT : SOFT); l.position.y = this.bars[i].position.y; });
    // the 0+ and 2+ labels of a stretched nucleus sit close: keep them apart
    if (this.labs[1].position.y - this.labs[0].position.y < 1.2) this.labs[1].position.y = this.labs[0].position.y + 1.2;
    const yJ = levelY(J, beta); this.my += (yJ - this.my) * ek(dt, 6);
    this.mk.position.set(XM, this.my + 0.75, 0.2); this.mkGlow.position.copy(this.mk.position); this.mkGlow.material.opacity = 0.4 + 0.4 * f;
    this.lE2.set(`2⁺ at about ${fmtE2(e2keV(beta))}`);
    // words
    this.lState.set(J === 0 ? 'at rest: 0⁺' : `rotating: ${J}⁺${S.rotPaused ? ' (paused)' : ''}`, J === 0 ? INK : WARM_TXT);
    this.lBeta.set(`β₂ = ${beta.toFixed(2)}: stretched like a football`);
  },
  tip(hit, S) {
    if (!hit) return ''; const o = hit.object;
    if (o === this.N.shell) return `<b>The nucleus</b><br>β₂ = ${S.beta2.toFixed(2)}; spin ${Math.round(S.J)}, turning ${S.rotPaused ? '(paused)' : 'end over end'}`;
    if (o.userData.lam === 2) return '<b>λ = 2 coupling</b><br>The overall stretch: it links neighbouring levels. A more stretched nucleus links them more strongly.';
    if (o.userData.lam === 4) return '<b>λ = 4 coupling</b><br>A finer bulge: it jumps two levels at once.';
    if (o.userData.J != null) { const j = o.userData.J; return j === 0 ? '<b>0⁺</b>: the ground state, not rotating' : `<b>${j}⁺</b>: rotating with spin ${j}; its height grows like J(J+1) = ${j * (j + 1)}`; }
    return '';
  },
};
export default rotor;
