import { THREE, C, HEX, clamp, TAU, rng, SMALL, REDUCED, label, dynLabel, glowSprite, fresnelBall, dashedRing, arrow, setLine, Photons, packNucleons, protonSet, nucleonMesh } from '../engine.js?v=414fe9c9';
import { INK, SOFT, FAINT, _c, _m, _q, _v, put } from './common.js?v=414fe9c9';

// ================================================================ step 5: round, or not
// Left: the nucleus. Its surface stretches (β₂), ripples (a vibrator) or turns end over end (a rotor); the nucleons follow.
// Right: ONE level ladder that morphs between the three patterns (sphere / vibrator / rotor). A small orange copy of the
// nucleus rides the ladder and shows which level the big one is on right now: when "Rotating" is pressed the nucleus spins
// faster and faster and the marker climbs 0⁺ → 2⁺ → 4⁺ → 6⁺, then it slows and drops back, one photon per step; when
// "Vibrating" is pressed the ripple grows one phonon at a time, one equal step at a time. Level heights follow the 2D
// chapter exactly (rotor: k·J(J+1) with k shrinking as |β₂| grows; vibrator: equal steps; sphere: no regular pattern).
const P2 = (x) => (3 * x * x - 1) / 2, P3 = (x) => (5 * x * x * x - 3 * x) / 2;
const NX = -5, NY = 0.5;                                  // the nucleus
const BX0 = 9.6, BX1 = 15.4, YB = -8.5, YT = 10, H = YT - YB; // the ladder
const LX = BX1 + 1.35, DX = BX1 + 0.65, MX = BX0 - 1.0, AX = BX0 - 2.9, CX = (BX0 + BX1) / 2 + 1.4;
const ONE = new THREE.Vector3(1, 1, 1), NB = 8, NG = 5, WARM_TXT = '#ffb878';
const SPH = [0.43, 0.58, 0.66, 0.84], SPHL = ['2⁺', '4⁺', '3⁻', '0⁺'];   // the round nucleus's irregular low levels (as before)
// the climb: [level, seconds]; the last three are the drop back down (one photon per step)
const SEQ = [[1, 2.6], [2, 2.6], [3, 2.6], [2, 0.6], [1, 0.6], [0, 1.8]], SEQT = SEQ.reduce((a, s) => a + s[1], 0);
const fac = (beta) => clamp(0.3 / Math.max(Math.abs(beta), 0.08), 0.5, 2.2);   // 2D chapter: bigger stretch, closer rotor levels
const ek = (dt, rate) => (dt > 0 ? 1 - Math.exp(-rate * dt) : 1);
const shapeWord = (b) => (Math.abs(b) < 0.05 ? 'round' : b > 0 ? 'stretched like a football' : 'squashed into a disc');

/** the levels of one pattern: groups (one label each) and bars (a group can have several, the 2-phonon triplet) */
function pattern(pat, beta) {
  let groups, bars;
  if (pat === 'rot') {
    const k = (H / 42) * fac(beta) * 0.9;
    groups = [0, 2, 4, 6].map((J) => ({ y: YB + k * J * (J + 1), lab: `${J}⁺`, J }));
    bars = groups.map((q, i) => ({ y: q.y, g: i }));
  } else if (pat === 'vib') {
    const d = H / 3.4;
    groups = [{ y: YB, lab: '0⁺', n: 0 }, { y: YB + d, lab: '1 phonon', n: 1 }, { y: YB + 2 * d, lab: '2 phonons', n: 2 }, { y: YB + 3 * d, lab: '3 phonons', n: 3 }];
    bars = [{ y: YB, g: 0 }, { y: YB + d, g: 1 }, { y: YB + 2 * d - 0.5, g: 2 }, { y: YB + 2 * d, g: 2 }, { y: YB + 2 * d + 0.5, g: 2 }, { y: YB + 3 * d, g: 3 }];
  } else {
    groups = [{ y: YB, lab: '0⁺' }, ...SPH.map((f, i) => ({ y: YB + f * H, lab: SPHL[i] }))];
    bars = groups.map((q, i) => ({ y: q.y, g: i }));
  }
  groups.forEach((q) => { q.on = q.y <= YT + 0.3; });
  return { pat, groups, bars };
}

const shape = {
  cam: [[2, 5, 46], [3, 0.5, 0]],
  build(g, S) {
    // ---- the nucleus: 150 nucleons (62 protons) inside a glowing surface, all in a body that turns end over end
    this.pack = packNucleons(150, 5); this.isP = protonSet(this.pack, 150, 62);
    this.core = put(new THREE.Group(), NX, NY, 0); this.body = new THREE.Group(); this.core.add(this.body); g.add(this.core);
    this.mesh = nucleonMesh(150); this.pack.P.forEach((_, i) => this.mesh.setColorAt(i, _c.setHex(this.isP(i) ? C.proton : C.neutron))); this.body.add(this.mesh);
    this.R0 = this.pack.R + 1.0; this.shell = fresnelBall(this.R0, C.warm, 2.2, 0.5);
    this.shell.geometry.dispose(); this.shell.geometry = new THREE.SphereGeometry(this.R0, SMALL ? 48 : 72, SMALL ? 36 : 54); this.body.add(this.shell);
    const sp = this.shell.geometry.attributes.position; this.dirs = [];
    for (let i = 0; i < sp.count; i++) this.dirs.push(new THREE.Vector3(sp.getX(i), sp.getY(i), sp.getZ(i)).normalize());
    this.grid = new THREE.Mesh(this.shell.geometry, new THREE.MeshBasicMaterial({ color: C.warm, wireframe: true, transparent: true, opacity: 0.05, depthWrite: false })); this.body.add(this.grid);
    this.glow = put(glowSprite(C.warm, 26, 0.09), NX, NY); g.add(this.glow);
    // a dashed circle: what "round" would look like, so the stretch is easy to see
    this.ghost = dashedRing(this.R0, 0, C.faint, 0.55, 0.45); this.ghost.rotation.x = Math.PI / 2; put(this.ghost, NX, NY, 0); g.add(this.ghost);
    // two swooshes that turn with the body: they show the spin and its speed
    const sm = new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0, depthWrite: false }); this.swMat = sm;
    const RA = this.R0 * 1.42, a0 = 0.5, a1 = 1.42;
    for (const off of [0, Math.PI]) {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(RA, 0.11, 6, 40, a1 - a0), sm); arc.rotation.z = a0 + off; this.body.add(arc);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.1, 14), sm); const ae = a1 + off;
      cone.position.set(RA * Math.cos(ae), RA * Math.sin(ae), 0); cone.rotation.z = ae; this.body.add(cone);
    }
    this.lWhat = put(dynLabel({ size: 1.25, weight: 600, anchor: 'center', serif: true, color: INK }), NX, -12.2);
    this.lBeta = put(dynLabel({ size: SMALL ? 1.3 : 1.1, anchor: 'center', color: SOFT }), NX, 12.6); g.add(this.lWhat, this.lBeta);

    // ---- the ladder: one set of bars that slides between the three patterns
    const bg = new THREE.BoxGeometry(BX1 - BX0, 0.32, 1.0);
    this.bars = []; this.by = []; this.bs = [];
    for (let i = 0; i < NB; i++) {
      const m = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ color: 0x8fa6d6, emissive: C.cool, emissiveIntensity: 0.25, roughness: 0.4, metalness: 0.1, transparent: true }));
      m.position.set((BX0 + BX1) / 2, YB, 0); m.scale.x = 0.001; m.visible = false; g.add(m); this.bars.push(m); this.by.push(YB); this.bs.push(0);
    }
    this.labs = []; this.gy = []; this.ga = []; this.glab = [];
    for (let k = 0; k < NG; k++) { const l = put(dynLabel({ size: SMALL ? 1.5 : 1.15, weight: 600, color: SOFT }), LX, YB); l.material.opacity = 0; g.add(l); this.labs.push(l); this.gy.push(YB); this.ga.push(0); this.glab.push(null); }
    // gap markers (|-| between neighbouring levels): equal for a vibrator, growing for a rotor
    // (thin boxes, not 1-pixel lines, so they stay visible on every screen; one draw call)
    this.dims = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0.8, depthWrite: false }), NG * 3);
    this.dims.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.dims.count = 0; this.dims.frustumCulled = false; g.add(this.dims);
    // a faint thread from the big nucleus to its marker on the ladder: "this nucleus is on that level"
    this.thread = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(1, 0, 0)]),
      new THREE.LineDashedMaterial({ color: C.warm, dashSize: 0.5, gapSize: 0.4, transparent: true, opacity: 0.45, depthWrite: false }));
    this.thread.frustumCulled = false; g.add(this.thread);
    // the energy axis
    const ax = arrow(C.faint, 0.05); ax.set(new THREE.Vector3(AX, YB - 0.4, 0), new THREE.Vector3(AX, YT + 1.2, 0)); ax.mat.emissiveIntensity = 0.25; g.add(ax);
    // beside the arrow tip (not above it), so it never runs into the ladder's subtitle on narrow screens
    g.add(put(label('energy', { size: SMALL ? 1.2 : 0.95, anchor: 'right', color: FAINT }), AX - 0.35, YT + 0.6));
    this.lTitle = put(dynLabel({ size: 1.35, weight: 600, anchor: 'center', color: INK }), CX, YT + 4.6);
    this.lSub = put(dynLabel({ size: SMALL ? 1.2 : 0.95, anchor: 'center', color: SOFT }), CX, YT + 3.2);
    this.lCap = put(dynLabel({ size: SMALL ? 1.3 : 1.1, weight: 600, anchor: 'center', color: WARM_TXT }), CX, YB - 2.4); g.add(this.lTitle, this.lSub, this.lCap);
    // when a small stretch pushes the top rotor levels past the top of the ladder, say where they went
    this.lUp = put(dynLabel({ size: SMALL ? 1.2 : 0.95, anchor: 'left', color: SOFT }), LX - 0.2, YT + 1.1); this.lUp.material.opacity = 0; g.add(this.lUp); this.upA = 0;
    // the marker: a small copy of the nucleus, same shape and same spin, sitting on its current level
    this.mini = new THREE.Mesh(new THREE.SphereGeometry(0.62, 24, 16), new THREE.MeshStandardMaterial({ color: C.warm, emissive: C.warm, emissiveIntensity: 0.7, roughness: 0.35 }));
    this.miniGlow = glowSprite(C.warm, 2.6, 0.5); g.add(this.mini, this.miniGlow);
    this.photons = new Photons(g, 10); this.pr = rng(55);

    this.kind = null; this.ct = 0; this.lvl = 0; this.seq = 0; this.flash = 0; this.om = 0; this.ang = 0; this.amp = 0; this.my = YB; this.pat = null;
    this.lb = null; this.lr = null; this.tb = S.target.beta; this.bT = -100; this.bDir = 1; this.clock = 0; this.cur = pattern('rot', S.beta);
    this.pickables = [...this.bars, this.mini, this.shell];
  },
  enter(S) {
    if (S.shapeKind === 'rot') S.to('rotW', 1); else if (S.shapeKind === 'vib') S.to('vibA', 1);
    this.ct = 0; this.tb = S.target.beta; this.bT = -100;
  },
  frame(S, dt) {
    const t = S.time, beta = S.beta, kind = S.shapeKind === 'rot' || S.shapeKind === 'vib' ? S.shapeKind : 'still';
    this.clock += dt;
    if (kind !== this.kind) { this.kind = kind; this.ct = 0; }
    this.ct += dt;
    const pat = kind === 'vib' ? 'vib' : kind === 'rot' || Math.abs(beta) >= 0.12 ? 'rot' : 'sph', P = pattern(pat, beta); this.cur = P;
    let maxG = 0; P.groups.forEach((q, k) => { if (q.on) maxG = k; });
    // which level the nucleus is on: a climb and a drop when it moves, the lowest level when it is still
    let lvl = 0, seq = 0;
    if (kind !== 'still') {
      if (REDUCED) lvl = 2;
      else { let u = this.ct % SEQT; for (let s = 0; s < SEQ.length; s++) { if (u < SEQ[s][1]) { lvl = SEQ[s][0]; seq = s; break; } u -= SEQ[s][1]; } }
      lvl = Math.min(lvl, maxG);
    }
    if (lvl !== this.lvl) {
      if (lvl < this.lvl && kind !== 'still' && dt > 0) {   // a drop: one photon flies off the nucleus
        // it starts at the surface (not hidden inside) and heads up or down, away from the ladder
        const a = TAU * this.pr(), d = new THREE.Vector3(0.25 * Math.cos(a), (this.pr() < 0.5 ? -1 : 1) * (0.75 + 0.25 * this.pr()), 0.5 + 0.3 * this.pr()).normalize();
        this.photons.spawn(_v.set(NX, NY, 0).addScaledVector(d, this.R0 * 1.05), d, { speed: 15, life: 1.3 });
      }
      this.lvl = lvl; this.flash = 1;
    }
    this.seq = seq; this.flash = Math.max(0, this.flash - dt * 2.2);
    // beta moved by the visitor: say what that does to the rotor's levels for a moment
    const tb = S.target.beta;
    if (Math.abs(tb - this.tb) > 1e-6) { const d = Math.abs(tb) - Math.abs(this.tb); if (Math.abs(d) > 1e-6) { this.bDir = Math.sign(d); this.bT = this.clock; } this.tb = tb; }

    // ---- motion: spin speed follows the level (ω grows with J, and a bigger stretch turns slower), ripple grows with phonons
    const J = pat === 'rot' ? 2 * lvl : 0, omT = kind === 'rot' ? S.rotW * Math.min(5.5, 0.5 * J * fac(beta)) : 0;
    this.om += (omT - this.om) * ek(dt, 2.6); this.ang += this.om * dt;
    const nT = kind === 'vib' ? lvl : 0, ampT = S.vibA * Math.sqrt(nT / 2); this.amp += (ampT - this.amp) * ek(dt, 4);
    const vib = this.amp * 0.22 * Math.sin(t * 4.2), rip = this.amp * 0.07 * Math.sin(t * 5.3 + 1), b = beta * (1 - S.vibA) + vib;
    const surf = (c) => 1 + 0.63 * b * P2(c) + rip * P3(c);
    if (this.lb === null || Math.abs(b - this.lb) > 1e-4 || Math.abs(rip - this.lr) > 1e-4) {
      const sp = this.shell.geometry.attributes.position;
      this.dirs.forEach((d, i) => { const r = this.R0 * surf(d.y); sp.setXYZ(i, d.x * r, d.y * r, d.z * r); });
      sp.needsUpdate = true; this.shell.geometry.computeVertexNormals(); this.shell.geometry.computeBoundingSphere(); this.lb = b; this.lr = rip;
    }
    _q.identity();
    this.pack.P.forEach((p, i) => {
      const L = p.length() || 1, k = surf(p.y / L), j = 0.06;
      _v.set(p.x * k + j * Math.sin(t * 3 + i), p.y * k + j * Math.sin(t * 2.6 + i * 1.3), p.z * k); this.mesh.setMatrixAt(i, _m.compose(_v, _q, ONE));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
    this.body.rotation.z = this.ang; this.core.rotation.y = 0.3 * Math.sin(t * 0.25);
    this.swMat.opacity = 0.75 * clamp(this.om / 1.2, 0, 1);
    this.glow.material.opacity = 0.09 + 0.12 * this.flash;

    // ---- the ladder
    const kb = ek(dt, 7);
    this.bars.forEach((m, i) => {
      const q = P.bars[i], on = !!q && P.groups[q.g].on;
      if (q) this.by[i] += (q.y - this.by[i]) * kb; this.bs[i] += ((on ? 1 : 0) - this.bs[i]) * kb;
      m.visible = this.bs[i] > 0.02; m.position.y = this.by[i]; m.scale.x = Math.max(0.001, this.bs[i]);
      const act = on && q.g === lvl;
      m.material.color.setHex(act ? 0xe8955a : 0x8fa6d6); m.material.emissive.setHex(act ? C.warm : C.cool);
      m.material.emissiveIntensity = act ? 0.45 + 0.55 * this.flash : 0.22; m.material.opacity = 0.35 + 0.65 * this.bs[i];
    });
    this.labs.forEach((l, k) => {
      const q = P.groups[k], on = !!q && q.on;
      if (q && this.glab[k] !== q.lab) { this.glab[k] = q.lab; this.ga[k] = 0; }
      if (q) { this.gy[k] += (q.y - this.gy[k]) * kb; l.set(q.lab, k === lvl ? WARM_TXT : SOFT); }
      this.ga[k] += ((on ? 1 : 0) - this.ga[k]) * ek(dt, 5); l.position.y = this.gy[k]; l.material.opacity = this.ga[k]; l.visible = this.ga[k] > 0.02;
    });
    // gap markers between neighbouring visible levels
    let n = 0; const TH = 0.1, seg = (x0, y0, x1, y1) => {
      _v.set((x0 + x1) / 2, (y0 + y1) / 2, 0.6); this._ds = (this._ds || new THREE.Vector3()).set(Math.max(TH, Math.abs(x1 - x0)), Math.max(TH, Math.abs(y1 - y0)), TH);
      this.dims.setMatrixAt(n++, _m.compose(_v, _q.identity(), this._ds));
    };
    for (let k = 0; k + 1 < NG; k++) {
      const a = P.groups[k], c = P.groups[k + 1]; if (!a || !c || !a.on || !c.on) continue;
      const y0 = this.gy[k] + (k === 2 && pat === 'vib' ? 0.5 : 0) + 0.22, y1 = this.gy[k + 1] - (k + 1 === 2 && pat === 'vib' ? 0.5 : 0) - 0.22; if (y1 - y0 < 0.5) continue;
      seg(DX, y0, DX, y1); seg(DX - 0.25, y0, DX + 0.25, y0); seg(DX - 0.25, y1, DX + 0.25, y1);
    }
    this.dims.count = n; this.dims.instanceMatrix.needsUpdate = true;
    // the marker: a little copy of the nucleus on its level
    const gy = P.groups[lvl] ? P.groups[lvl].y : YB; this.my += (gy - this.my) * ek(dt, 6);
    this.mini.position.set(MX, this.my, 0.4); this.mini.scale.set(1 - 0.315 * b, 1 + 0.63 * b, 1 - 0.315 * b); this.mini.rotation.set(0, 0, this.ang);
    this.mini.material.emissiveIntensity = 0.6 + 0.8 * this.flash; this.miniGlow.position.set(MX, this.my, 0.2); this.miniGlow.material.opacity = 0.35 + 0.4 * this.flash;
    // the thread: from the big nucleus's surface (on the side facing the marker) to just short of the marker
    const tx = MX - 1.0 - NX, ty = this.my - NY, tl = Math.hypot(tx, ty) || 1, r0 = this.R0 * 1.25;
    setLine(this.thread, [[NX + (tx / tl) * r0, NY + (ty / tl) * r0, 0.3], [MX - 1.0, this.my, 0.3]]);
    this.thread.material.opacity = 0.3 + 0.35 * this.flash;
    this.photons.update(dt);

    // ---- words
    // a vibrator ripples around a round shape (as on the 2D page), so the stretch the slider sets is not shown then: say so
    if (S.vibA > 0.5) this.lBeta.set('ripples around a round shape'); else this.lBeta.set(`β₂ = ${beta.toFixed(2)}`);
    this.lBeta.material.opacity = 1;
    this.lWhat.set(kind === 'vib' ? 'rippling at the surface: a vibrator' : kind === 'rot' ? (Math.abs(beta) < 0.05 ? 'round, turning' : `${shapeWord(beta)}, turning end over end`)
      : Math.abs(beta) < 0.05 ? 'round: a sphere' : beta > 0 ? 'stretched (prolate): a football' : 'squashed (oblate): a disc');
    const off = pat === 'rot' ? P.groups.filter((q) => !q.on).map((q) => q.lab) : [];
    if (off.length) this.lUp.set(`${off.join(', ')} higher up ↑`);
    this.upA += ((off.length ? 1 : 0) - this.upA) * ek(dt, 5); this.lUp.material.opacity = this.upA; this.lUp.visible = this.upA > 0.02;
    this.lTitle.set(pat === 'rot' ? 'rotor' : pat === 'vib' ? 'vibrator' : 'sphere');
    this.lSub.set(pat === 'rot' ? 'gaps grow like J(J+1)' : pat === 'vib' ? 'equal steps, one phonon each' : 'no regular pattern');
    const lab = P.groups[lvl] ? P.groups[lvl].lab : '0⁺', down = seq >= 3 && !REDUCED;
    let cap;
    const dragging = dt > 0 && this.clock - this.bT < 2.6;
    if (pat === 'rot' && dragging) cap = this.bDir > 0 ? 'more stretch: the levels move closer together' : 'less stretch: the levels spread apart';
    else if (pat === 'vib' && dragging) cap = 'β₂ changes the rotor, not the vibrator';
    else if (pat === 'sph' && dragging) cap = 'nearly round: no rotor pattern';
    else if (kind === 'rot') cap = lvl === 0 ? 'the photons took the spin away: back to 0⁺' : down ? 'slowing down: a photon at each step' : lvl === 1 ? 'spinning lifts it to 2⁺' : `spinning faster lifts it to ${lab}`;
    else if (kind === 'vib') cap = lvl === 0 ? 'the photons took the ripple away: back to 0⁺' : down ? 'calming down: a photon at each step' : `${lvl} phonon${lvl > 1 ? 's' : ''} of ripple: ${lvl} equal step${lvl > 1 ? 's' : ''} up`;
    else cap = 'at rest on the lowest level, 0⁺';
    this.lCap.set(cap);
  },
  tip(hit, S) {
    if (!hit || !hit.object.visible) return '';
    const o = hit.object;
    if (o === this.shell) return S.vibA > 0.5 ? '<b>The nucleus</b>: rippling around a round shape' : `<b>The nucleus</b>: β₂ = ${S.beta.toFixed(2)}, ${shapeWord(S.beta)}`;
    if (o === this.mini) { const G = this.cur && this.cur.groups[this.lvl]; return `<b>You are here</b>: the big nucleus is on the ${G ? G.lab : '0⁺'} level right now`; }
    const i = this.bars.indexOf(o), P = this.cur, q = P && P.bars[i]; if (i < 0 || !q) return '';
    const G = P.groups[q.g];
    if (P.pat === 'rot') return G.J === 0 ? '<b>0⁺</b>: the ground state, not rotating' : `<b>${G.lab}</b>: rotating with spin ${G.J}; its height grows like J(J+1) = ${G.J * (G.J + 1)}`;
    if (P.pat === 'vib') return G.n === 0 ? '<b>0⁺</b>: the ground state, no ripple' : G.n === 2 ? '<b>2 phonons</b>: two equal units of ripple energy; two ripples can combine in three ways (0⁺, 2⁺, 4⁺), so three levels sit close together'
      : `<b>${G.lab}</b>: ${G.n} equal unit${G.n > 1 ? 's' : ''} of ripple energy`;
    return `<b>${G.lab}</b>: a level of a round nucleus; the gaps follow no simple rule`;
  },
};

export default shape;
