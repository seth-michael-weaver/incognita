import { THREE, C, clamp, lerp, smooth, TAU, SMALL, REDUCED, label, dynLabel, glowSprite, ball, hoop, dashedRing, dashed, arrow, Pool } from '../engine.js?v=1c56e83d';
import { INK, SOFT, FAINT, PHOT_TXT, NEU_TXT, put, segs, Squiggle } from './common.js?v=1c56e83d';

// ================================================================ step 6: direct capture
// The well of chapter 5 as a real bowl, cut in half so you can see inside: height is energy, the flat plain around it is
// "free" (zero), and its shape is the 2D chapter's Woods-Saxon profile (wall at 0.78 of its half-width, diffuseness 0.07).
// The orbits are rings at the 2D chapter's depths (0.9, 0.78, 0.66, 0.54 filled, two neutrons each; 0.40 and 0.26
// empty, dashed). "Drop a neutron in" plays the 2D timeline: a free neutron (with its wave crests) comes in over the
// plain (0-1.2 s), drops straight into the empty orbit (1.3-2.0 s) and a photon flies off with the spare energy (the
// yellow bracket); then it stays, circling in its orbit.
const W = 12, D = 13, ROUT = 20, YARR = 2.4, P = 4;
const depth = (r) => 1 / (1 + Math.exp((r / W - 0.78) / 0.07));
const wy = (r) => -D * depth(r);
const ORB = [0.9, 0.78, 0.66, 0.54, 0.4, 0.26].map((f) => ({ f, y: -D * f, r: W * (0.78 + 0.07 * Math.log(1 / f - 1)) - 1.2 }));
const OE = ORB[4];   // the empty orbit it drops into

const capture = {
  cam: SMALL ? [[2, 12, 56], [2, -5, 0]] : [[4, 11, 47], [3, -4.6, 0]],
  build(g, S) {
    // ---- the bowl (back half) with a faint grid, and its cut edge: the well's profile, as in 2D
    const prof = []; for (let i = 0; i <= 80; i++) { const r = (ROUT * i) / 80; prof.push(new THREE.Vector2(Math.max(r, 0.001), wy(r))); }
    const bowl = new THREE.Mesh(new THREE.LatheGeometry(prof, SMALL ? 40 : 64, Math.PI / 2, Math.PI), new THREE.MeshStandardMaterial({ color: 0x2a3b62, emissive: C.cool, emissiveIntensity: 0.07, roughness: 0.75, metalness: 0.1, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
    bowl.userData.well = true; g.add(bowl); this.bowl = bowl;
    const gl = [];
    [2, 4, 6, 7.5, 8.5, 9.2, 9.8, 10.5, 11.5, 13.5, 16.5, 19.5].forEach((r) => { const y = wy(r); for (let i = 0; i < 32; i++) { const a0 = Math.PI / 2 + (Math.PI * i) / 32, a1 = Math.PI / 2 + (Math.PI * (i + 1)) / 32; gl.push(r * Math.sin(a0), y, r * Math.cos(a0), r * Math.sin(a1), y, r * Math.cos(a1)); } });
    for (let k = 1; k < 12; k++) { const a = Math.PI / 2 + (Math.PI * k) / 12; for (let i = 0; i < 40; i++) { const r0 = (ROUT * i) / 40, r1 = (ROUT * (i + 1)) / 40; gl.push(r0 * Math.sin(a), wy(r0), r0 * Math.cos(a), r1 * Math.sin(a), wy(r1), r1 * Math.cos(a)); } }
    g.add(segs(gl, C.cool, 0.18));
    const edge = []; for (let i = -80; i <= 80; i++) { const r = (ROUT * Math.abs(i)) / 80; edge.push(new THREE.Vector3((ROUT * i) / 80, wy(r), 0)); }
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(edge), new THREE.LineBasicMaterial({ color: C.ink })));
    // ---- free: the zero line, and the energy axis
    g.add(dashed([[-ROUT - 1, 0.03, 0.4], [ROUT + 1, 0.03, 0.4]], C.faint, 0.55, 0.45, 0.9));
    g.add(put(label('free: outside the nucleus', { size: 1.05, color: SOFT }), 12, 0.9, 0));
    // the energy axis stands clear of the bowl, on its right (inside it, it cut across the rim and the orbits)
    const AXX = ROUT + 2.6, ax = arrow(C.faint, 0.06); ax.set(new THREE.Vector3(AXX, -D - 0.5, 0), new THREE.Vector3(AXX, 5.2, 0)); ax.mat.emissiveIntensity = 0.3; g.add(ax);
    g.add(put(label('energy', { size: 1.0, anchor: 'center', color: FAINT }), AXX, 6.2, 0));
    // ---- the orbits: filled ones solid with their two neutrons, empty ones dashed
    ORB.forEach((o, i) => { if (i < 4) g.add(hoop(o.r, o.y, 0x8fa6d6, 0.045, 0.25)); else { const d = dashedRing(o.r, o.y, C.soft, 0.6, 0.45); g.add(d); } });
    // names outside the bowl's left wall, each with a short leader to the left end of its ring (inside, they sat on
    // the rings and the neutrons)
    const lead = [], fl = (o, txt, col) => { const xl = -W - 2.4; lead.push(-o.r, o.y, 0, xl + 0.3, o.y, 0); g.add(put(label(txt, { size: 1.0, weight: 600, anchor: 'right', color: col }), xl, o.y, 0)); };
    fl(OE, 'empty orbits', SOFT); lead.push(-ORB[5].r, ORB[5].y, 0, -W - 2.1, OE.y, 0); fl(ORB[1], 'filled orbits', FAINT); g.add(segs(lead, C.soft, 0.6));
    this.pool = new Pool(g, 12, 0.55, true);
    // ---- the incoming neutron, its wave crests, the photon and the spare-energy bracket
    this.n = ball(C.neutron, 0.6, 0.7); this.n.material.transparent = true; this.nGlow = glowSprite(C.neutron, 3, 0.5); g.add(this.n, this.nGlow);
    const cr = []; for (let k = 0; k < 5; k++) for (let i = 0; i < 24; i++) { const a0 = (TAU * i) / 24, a1 = (TAU * (i + 1)) / 24, x = 1.2 * (k + 1), rr = 1.3 - 0.1 * k; cr.push(x, rr * Math.cos(a0), rr * Math.sin(a0), x, rr * Math.cos(a1), rr * Math.sin(a1)); }
    this.crests = segs(cr, C.neutron, 0.5); this.crests.material.transparent = true; g.add(this.crests);
    this.ph = new Squiggle(g); this.lPh = dynLabel({ size: 1.05, weight: 600, color: PHOT_TXT }); this.lPh.set('photon'); g.add(this.lPh);
    this.br = segs(new Array(18).fill(0), C.photon, 0.9); this.br.material.transparent = true; g.add(this.br);
    this.lBr = dynLabel({ size: 1.0, weight: 600, color: PHOT_TXT }); this.lBr.set('spare energy'); g.add(this.lBr);
    this.lCap = put(dynLabel({ size: 1.2, anchor: 'center', serif: true, italic: true, color: INK }), 2, -D - 3.6, 6); g.add(this.lCap);
    this._p = new THREE.Vector3(); this._h = new THREE.Vector3(); this._d = new THREE.Vector3(0.55, 0.8, 0.25).normalize();
    this.pickables = [this.n, bowl];
  },
  enter(S) { S.set('mode', 'capture'); S.capT = S.time - 1.7; },
  frame(S, dt) {
    const t = S.time, rot = REDUCED ? 0 : t * 0.35;
    // the filled orbits' neutrons circle slowly, two to an orbit, opposite each other
    this.pool.begin();
    for (let i = 0; i < 4; i++) { const o = ORB[i], a = rot * (i % 2 ? -1 : 1) + i * 0.9 + 0.4; for (const s of [0, Math.PI]) this.pool.add(o.r * Math.cos(a + s), o.y + 0.55, o.r * Math.sin(a + s), C.neutron, 1, 1); }
    this.pool.end();
    // the drop: the 2D timeline
    const age = REDUCED ? 2.6 : Math.max(0, t - S.capT);
    const come = smooth(0, 1.2, age), drop = smooth(1.3, 2.0, age), gone = smooth(3.2, 4, age);
    const zN = OE.r, xN = lerp(ROUT + 4, 0, come), yN = lerp(YARR, OE.y + 0.55, drop * drop);
    if (age < 2.0) this.n.position.set(xN, yN, zN);
    else { const a = Math.PI / 2 - (REDUCED ? 0.5 : (age - 2.0) * 0.35); this.n.position.set(OE.r * Math.cos(a), OE.y + 0.55, OE.r * Math.sin(a)); }
    const na = age > P ? 0.85 : 1; this.n.material.opacity = na; this.nGlow.position.copy(this.n.position); this.nGlow.material.opacity = 0.5 * na;
    this.crests.position.set(xN, yN, zN); this.crests.material.opacity = 0.55 * (1 - drop) * smooth(0, 0.2, age); this.crests.visible = drop < 0.99;
    // the photon: leaves where the neutron lands, carrying off the spare energy
    const p0 = this._p.set(0.6, OE.y + 1.0, zN), u = smooth(0.2, 1, drop) * 0.7 + smooth(2, 3.2, age) * 0.3, pa = drop > 0.2 ? 1 - gone : 0;
    const head = this._h.copy(p0).addScaledVector(this._d, 1 + u * 15);
    this.ph.set(head, this._d, 3.4, 0.38, REDUCED ? 0 : t * 22, pa);
    this.lPh.position.set(head.x + 0.9, head.y + 0.5, head.z); this.lPh.material.opacity = pa; this.lPh.visible = pa > 0.01;
    // the spare energy: from the free neutron's height down to the orbit
    const ba = smooth(0.3, 1, drop) * (1 - gone), bx = 2.2, a = this.br.geometry.attributes.position, w = 0.4; let k = 0; const sv = (x, y) => a.setXYZ(k++, x, y, zN);
    sv(bx, YARR); sv(bx, OE.y + 0.55); sv(bx - w, YARR); sv(bx + w, YARR); sv(bx - w, OE.y + 0.55); sv(bx + w, OE.y + 0.55); a.needsUpdate = true;
    this.br.material.opacity = 0.9 * ba; this.br.visible = ba > 0.01; this.lBr.position.set(bx + 0.7, (YARR + OE.y) / 2, zN); this.lBr.material.opacity = ba; this.lBr.visible = ba > 0.01;
    // words
    let cap = '', ca = 1;
    if (age > P) cap = 'bound in the orbit; press the button to drop another';
    else if (drop > 0.5) { cap = 'drops straight in; a photon carries off the spare energy'; ca = smooth(0.5, 1, drop) * (1 - gone) + gone; if (age > 3.2) cap = 'bound in the orbit; press the button to drop another'; }
    else { cap = 'a free neutron comes in'; ca = smooth(0, 0.3, age); }
    this.lCap.set(cap, age > P || age > 3.2 ? SOFT : INK); this.lCap.material.opacity = ca;
  },
  tip(hit) {
    if (!hit) return '';
    if (hit.object === this.n) return '<b>The neutron</b><br>Free outside, then bound in an empty orbit of the well.';
    if (hit.object.userData.well) return '<b>The well</b> (Chapter 5), cut in half: height is energy. The rings inside are orbits; the blue pairs fill the lower ones.';
    return '';
  },
};
export default capture;
