import { THREE, C, clamp, SMALL, REDUCED, label, dynLabel, glowSprite, ball, dashedRing } from '../engine.js?v=842dc8ba';
import { INK, SOFT, FAINT, WARM_TXT, COOL_TXT, ALPHA_TXT, put, P2, P3, ek, Nucleus, shelf, lightShelf, arcCurve } from './common.js?v=842dc8ba';

// ================================================================ step 3: surface vibrations (phonons)
// Left: a round nucleus whose surface ripples as r = R (1 + 1.4 a P_lambda(cos theta)), a = 0.13 sqrt(n) sin(3.6 t), the
// 2D chapter's formula: lambda = 2 football <-> disc, lambda = 3 a pear that flips; n = the number of phonons (one or two,
// so two ripple sqrt(2) times as hard). A dashed circle shows the round shape it ripples about.
// Right: the phonon ladder with equal energy steps: 0+ (no phonon), one phonon (2+ or 3-), two phonons (a close group:
// 0+ 2+ 4+ for lambda = 2, 0+ 2+ 4+ 6+ for lambda = 3), with the 2D arcs: one push per step (blue) and the two pushes it
// takes to reach the top group (purple). The orange marker sits on the level the ripple is on now.
const NX = -12, NY = 0.5, X0 = 4.5, X1 = 9.5, XM = (X0 + X1) / 2, YB = -8.5, YT = 8.5, DY = (YT - YB) / 2;

const vib = {
  cam: SMALL ? [[2, 2, 56], [2, 0.3, 0]] : [[3, 4, 48], [2.5, 0.5, 0]],
  build(g, S) {
    this.core = put(new THREE.Group(), NX, NY, 0); g.add(this.core);
    this.N = new Nucleus(this.core, { A: 100, Z: 44, seed: 23, pad: 1.0, k: 0.55, grid: 0.07 });
    this.core.rotation.x = 0.28;   // the ripple's axis leans towards you a little, so its 3D shape reads
    this.glow = put(glowSprite(C.neutron, 30, 0.12), NX, NY); g.add(this.glow);
    const ghost = dashedRing(this.N.R0, 0, C.faint, 0.55, 0.45); ghost.rotation.x = Math.PI / 2; put(ghost, NX, NY, 0); g.add(ghost);
    g.add(put(label('dashed: the round shape', { size: 0.9, anchor: 'center', color: FAINT }), NX, NY + this.N.R0 * 1.5 + 1.0));
    this.lShape = put(dynLabel({ size: 1.3, weight: 600, anchor: 'center', serif: true, color: INK }), NX, -11.2); g.add(this.lShape);
    // ---- the ladder
    this.b0 = shelf(X1 - X0); this.b1 = shelf(X1 - X0); put(this.b0, XM, YB); put(this.b1, XM, YB + DY); g.add(this.b0, this.b1);
    this.b2 = [0, 1, 2, 3].map(() => { const m = shelf(X1 - X0); m.scale.y = 0.6; m.position.set(XM, YB + 2 * DY, 0); g.add(m); return m; });
    this.b0.userData.n = 0; this.b1.userData.n = 1; this.b2.forEach((m) => (m.userData.n = 2));
    this.l0 = put(label('0⁺  no phonon', { size: 1.1, weight: 600, color: INK }), X1 + 0.6, YB); g.add(this.l0);
    this.l1 = put(dynLabel({ size: 1.1, weight: 600, color: SOFT }), X1 + 0.6, YB + DY); this.l2 = put(dynLabel({ size: 1.1, weight: 600, color: SOFT }), X1 + 0.6, YB + 2 * DY); g.add(this.l1, this.l2);
    const m2 = new THREE.MeshStandardMaterial({ color: C.cool, emissive: C.cool, emissiveIntensity: 0.7, roughness: 0.4, transparent: true, opacity: 0.8 });
    const m4 = new THREE.MeshStandardMaterial({ color: C.alpha, emissive: C.alpha, emissiveIntensity: 0.7, roughness: 0.4, transparent: true, opacity: 0.7 });
    const c1 = arcCurve(X0 - 0.2, YB, YB + DY, -3.2, 1.2), c2 = arcCurve(X0 - 0.2, YB + DY, YB + 2 * DY, -3.2, 1.2), c3 = arcCurve(X0 - 0.2, YB, YB + 2 * DY - 0.6, -7, 2.6);
    [c1, c2].forEach((c) => { const m = new THREE.Mesh(new THREE.TubeGeometry(c, 24, 0.12, 8), m2); m.userData.push = 1; g.add(m); });
    const m3 = new THREE.Mesh(new THREE.TubeGeometry(c3, 32, 0.07, 8), m4); m3.userData.push = 2; g.add(m3);
    const p1 = c2.getPoint(0.5), p3 = c3.getPoint(0.3);
    // 'one push' sits inside the blue arc, in the empty gap between the 2+ shelf and the two-phonon group (to the left it
    // was crossed by the arc itself)
    g.add(put(label('one push', { size: 1.0, weight: 600, anchor: 'left', color: COOL_TXT }), p1.x + 0.9, p1.y, p1.z));
    g.add(put(label('two pushes', { size: 1.0, weight: 600, anchor: 'right', color: ALPHA_TXT }), p3.x - 0.3, p3.y, p3.z));
    g.add(put(label('equal energy steps', { size: 1.1, anchor: 'center', color: SOFT }), XM + 1, YT + 4.0));
    this.mk = ball(C.warm, 0.55, 0.8); this.mkGlow = glowSprite(C.warm, 3, 0.5); g.add(this.mk, this.mkGlow); this.my = YB + DY;
    this.amp = 0; this.pickables = [this.N.shell, this.b0, this.b1, ...this.b2];
  },
  enter(S) { S.set('mode', 'vib'); },
  frame(S, dt) {
    const t = S.time, lam = Math.round(clamp(S.lam, 2, 3)), nph = clamp(S.nph, 0, 2);
    // the ripple (2D: amp = 0.13 sqrt(n) sin(3.6 t)); reduced motion: one fixed moment of it
    const a = 0.13 * Math.sqrt(nph) * (REDUCED ? 0.85 : Math.sin(t * 3.6)), PL = lam === 2 ? P2 : P3;
    this.N.deform((x, y) => 1 + 1.4 * a * PL(y), t, 0.05);
    this.core.rotation.y = 0.4 * Math.sin(t * 0.25);
    // the ladder: the top group has three levels for lambda = 2, four for lambda = 3
    const n2 = lam === 2 ? 3 : 4, on1 = Math.abs(nph - 1) < 0.5, on2 = nph > 1.5;
    this.b2.forEach((m, k) => { m.visible = k < n2; m.position.y = YB + 2 * DY + (k - (n2 - 1) / 2) * 0.55; lightShelf(m, on2); });
    lightShelf(this.b0, false); lightShelf(this.b1, on1);
    this.l1.set(`${lam === 2 ? '2⁺' : '3⁻'}  one phonon`, on1 ? WARM_TXT : SOFT);
    this.l2.set(`${lam === 2 ? '0⁺ 2⁺ 4⁺' : '0⁺ 2⁺ 4⁺ 6⁺'}  two phonons`, on2 ? WARM_TXT : SOFT);
    const yT = on2 ? YB + 2 * DY + (n2 - 1) * 0.275 + 0.35 : on1 ? YB + DY + 0.35 : YB + 0.35; this.my += (yT - this.my) * ek(dt, 6);
    this.mk.position.set(XM, this.my + 0.45, 0.3); this.mkGlow.position.copy(this.mk.position);
    this.lShape.set(lam === 2 ? 'quadrupole ripple: football ↔ disc' : 'octupole ripple: pear ↔ pear');
  },
  tip(hit, S) {
    if (!hit) return ''; const o = hit.object, lam = Math.round(S.lam);
    if (o === this.N.shell) return `<b>The rippling nucleus</b><br>${lam === 2 ? 'λ = 2: it swings between a football and a disc.' : 'λ = 3: it swings between two pear shapes.'} ${S.nph > 1.5 ? 'Two phonons: it ripples harder.' : 'One phonon.'}`;
    if (o.userData.n === 0) return '<b>0⁺</b>: the ground state, no ripple';
    if (o.userData.n === 1) return `<b>${lam === 2 ? '2⁺' : '3⁻'}</b>: one phonon, one packet of ripple energy`;
    if (o.userData.n === 2) return `<b>Two phonons</b>: twice the energy; two ripples combine in ${lam === 2 ? 'three' : 'four'} ways, so ${lam === 2 ? 'three' : 'four'} levels sit close together`;
    return '';
  },
};
export default vib;
