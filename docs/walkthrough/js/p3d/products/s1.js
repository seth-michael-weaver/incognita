import { THREE, C, HEX, clamp, lerp, smooth, SMALL, REDUCED, label, dynLabel, glowSprite, ball, dashed, setLine, packNucleons, protonSet, nucleonMesh } from '../engine.js?v=3b095466';
import { ALO, AHI, AMID, PAIR, yld, zOf, nm, fmtY, INK, SOFT, put, _m, _q, _s, _v, _c, selfLit, segs, dashSegs } from './common.js?v=3b095466';

// ================================================================ step 1: the two humps, and the pair they come from
// The mass yield as a row of glowing columns standing on a stage, one per fragment mass A (70 to 164), read straight on:
// height is the share of fissions that make that mass, on a scale where each dashed line is ten times the one below.
// Light pieces are blue, heavy ones orange (as in 2D). The chosen light mass and its partner (234 - A) light up; under
// the chart the two pieces themselves hang, real packed nuclei (Z ~ 92 A / 236 protons in red, the rest neutrons in blue),
// each under its own column, so moving the slider swings them apart or together like a mirror around A = 117. Between
// them two neutrons fly off: 236 nucleons went in, the two pieces hold 234. On arrival the pieces fly out of one point.
const KX = 0.3, HB = 10, L0 = -3, L1 = 1.1, NB = AHI - ALO + 1;
const xA = (a) => (a - AMID) * KX, XL = xA(ALO) - 0.45, XR = xA(AHI) + 0.45;
const yV = (v) => ((clamp(Math.log10(Math.max(v, 1e-12)), L0, 9) - L0) / (L1 - L0)) * HB;
const YF = -6.2, FS = 0.31, MINSEP = 12.6, YLAB = YF - 3.0, YN = YLAB - 1.25, YCAP = YLAB - 2.45, BEAM0 = -2.55;
const RAD = (A) => 1.16 * Math.cbrt(A) + 0.78;                       // packed radius in nucleon units (before FS)
// both fly up and towards you, away from the labels under the pieces
const NDIR = [new THREE.Vector3(-0.42, 0.55, 0.72).normalize(), new THREE.Vector3(0.45, 0.5, 0.74).normalize()];
const LS = SMALL ? 1.22 : 1;                                          // labels a little larger on phones
const N_PER = 3.2, easeOut = (u) => 1 - Math.pow(1 - clamp(u, 0, 1), 3);
const COLS = [C.cool, C.warm], SIDE = ['light', 'heavy'];

const yieldScene = {
  cam: SMALL ? [[0, 1.2, 41], [0, 0.4, 0]] : [[0.6, 3.0, 40], [-0.7, 0.3, 0]],
  build(g) {
    this.g = g;
    // ---- the stage: a dark back panel, a floor plate, the ×10 lines and their values
    const back = new THREE.Mesh(new THREE.PlaneGeometry(XR - XL, HB + 0.6), new THREE.MeshBasicMaterial({ color: 0x0c1324, transparent: true, opacity: 0.6, depthWrite: false }));
    back.position.set((XL + XR) / 2, (HB + 0.6) / 2, -0.75); g.add(back);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(XR - XL, 0.14, 1.6), new THREE.MeshStandardMaterial({ color: 0x1a2336, emissive: C.cool, emissiveIntensity: 0.07, roughness: 0.4, metalness: 0.3 }));
    floor.position.set((XL + XR) / 2, -0.07, 0); g.add(floor);
    const dl = [], tk = [];
    for (let e = L0 + 1; e <= 1; e++) dl.push(XL, yV(10 ** e), -0.62, XR, yV(10 ** e), -0.62);
    g.add(dashSegs(dl, C.soft, 0.32, 0.26, 0.55));
    g.add(segs([XL, 0.005, 0.8, XR, 0.005, 0.8], C.cool, 0.8));
    for (let e = L0; e <= 1; e++) g.add(put(label(`${10 ** e} %`, { size: 0.74 * LS, anchor: 'right', color: SOFT }), XL - 0.25, yV(10 ** e), -0.6));
    g.add(put(label('share of fissions that make it (each line ×10)', { size: 0.84 * LS, anchor: 'left', color: SOFT, weight: 600 }), XL - 2.6, HB + 1.75, -0.6));
    [80, 100, 120, 140, 160].forEach((a) => { tk.push(xA(a), 0, 0.81, xA(a), -0.28, 0.81); g.add(put(label(String(a), { size: 0.74 * LS, anchor: 'center', color: SOFT }), xA(a), -0.85, 0.8)); });
    g.add(segs(tk, C.soft, 0.7));
    g.add(put(label('fragment mass number A →', { size: 0.84 * LS, anchor: 'right', color: SOFT, weight: 600 }), XR, -1.8, 0.8));
    // the humps, named
    g.add(put(label('light pieces', { size: 0.9 * LS, anchor: 'center', color: HEX(C.cool), weight: 700 }), xA(95), yV(6.5) + 1.3, 0));
    g.add(put(label('heavy pieces', { size: 0.9 * LS, anchor: 'center', color: HEX(C.warm), weight: 700 }), xA(139), yV(6.5) + 1.3, 0));
    // the even split: named up in the dark gap between the humps, with a dashed pointer down to its short column
    g.add(put(label('even split', { size: 0.8 * LS, anchor: 'center', color: SOFT, weight: 600 }), 0, 7.55, 0.5));
    g.add(dashSegs([0, 6.95, 0.5, 0, yV(yld(AMID)) + 0.25, 0.5], C.soft, 0.18, 0.14, 0.7));
    // ---- the columns: one instanced draw; each is dim at its foot and bright at its top, like the 2D bars
    const bg = new THREE.BoxGeometry(KX * 0.74, 1, 0.95); bg.translate(0, 0.5, 0);
    { const pa = bg.attributes.position, col = []; for (let i = 0; i < pa.count; i++) { const k = lerp(0.14, 1, pa.getY(i)); col.push(k, k, k); } bg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); }
    this.bars = new THREE.InstancedMesh(bg, selfLit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.1 }), 0.55), NB);
    this.bars.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.bars.setColorAt(0, _c.set(0xffffff)); this.bars.frustumCulled = false; g.add(this.bars);
    // ---- the chosen pair: glows on the two column tops, marks at their feet, and dashed lines down to the pieces
    this.topGlow = COLS.map((c) => { const s = glowSprite(c, 1.7, 0.75); g.add(s); return s; });
    this.foot = COLS.map((c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(KX * 1.1, 0.12, 0.14), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.15) })); g.add(m); return m; });
    this.beam = COLS.map((c) => { const l = dashed([[0, 0, 0], [0, -1, 0]], c, 0.28, 0.2, 0.75); g.add(l); return l; });
    // ---- the two pieces: packed nuclei that keep their nucleons as the mass changes (the first A of one big pack)
    this.packs = [packNucleons(AHI, 14), packNucleons(AHI, 29)];
    this.frag = COLS.map((c, i) => {
      const grp = new THREE.Group(), m = nucleonMesh(AHI); m.count = 0; m.frustumCulled = false; m.userData.frag = i; grp.add(m); grp.scale.setScalar(FS); grp.rotation.x = 0.35 * (i ? -1 : 1);
      const halo = glowSprite(c, 6, 0.28), lab = dynLabel({ size: 0.98 * LS, anchor: 'center', weight: 700, color: HEX(c) });
      g.add(grp, halo, lab); return { grp, m, halo, lab, x: 0, A: 0 };
    });
    // ---- the neutrons that leave, and a flash where the nucleus split
    this.neu = NDIR.map(() => { const b = ball(C.neutron, 0.3, 0.7), gl = glowSprite(C.neutron, 1.5, 0.55); b.material.transparent = true; g.add(b, gl); return { b, gl }; });
    this.flash = glowSprite(C.warm, 7, 0); g.add(this.flash);
    g.add(put(label('+ about 2.4 neutrons', { size: 0.8 * LS, anchor: 'center', color: HEX(C.neutron), weight: 600 }), 0, YN, 0.3));
    this.cap = put(dynLabel({ size: 0.84 * LS, anchor: 'center', color: INK, weight: 600 }), 0, YCAP, 0.3); g.add(this.cap);
    this.pickables = [this.bars, this.frag[0].m, this.frag[1].m];
    this.aL = -1; this.key = ''; this.t0 = 0; this.popT = -100; this.nT0 = 0;
  },
  enter(S) { S.set('mode', 'yield'); this.t0 = S.time; this.nT0 = S.time + 0.15; this.key = ''; this.frag.forEach((f) => (f.x = 0)); },
  setFrag(i, A) {
    const f = this.frag[i], P = this.packs[i].P, Z = zOf(A), isP = protonSet(this.packs[i], A, Z);
    for (let k = 0; k < A; k++) { f.m.setMatrixAt(k, _m.compose(P[k], _q.identity(), _s.set(1, 1, 1))); f.m.setColorAt(k, _c.set(isP(k) ? C.proton : C.neutron)); }
    f.m.count = A; f.A = A; f.m.instanceMatrix.needsUpdate = true; f.m.instanceColor.needsUpdate = true; f.m.computeBoundingSphere();
  },
  frame(S, dt) {
    const now = S.time, aL = clamp(Math.round(Number.isFinite(S.pick) ? S.pick : 95), ALO, AMID), aH = PAIR - aL, age = REDUCED ? 1e6 : Math.max(0, now - this.t0);
    if (aL !== this.aL) { this.aL = aL; this.setFrag(0, aL); this.setFrag(1, aH); this.popT = now; if (age > 1.2) this.nT0 = now; }
    // ---- the columns grow in on arrival; colours follow the chosen pair
    const grow = REDUCED ? 1 : easeOut(age / 1.1), key = aL + ':' + (grow < 1 ? grow.toFixed(3) : '1');
    if (key !== this.key) {
      this.key = key;
      for (let i = 0; i < NB; i++) {
        const a = ALO + i, h = Math.max(0.03, yV(yld(a)) * grow), sel = a === aL || a === aH;
        this.bars.setMatrixAt(i, _m.compose(_v.set(xA(a), 0, 0), _q.identity(), _s.set(1, h, 1)));
        this.bars.setColorAt(i, _c.set(a < AMID ? C.cool : C.warm).multiplyScalar(sel ? 1.25 : 0.58));
      }
      this.bars.instanceMatrix.needsUpdate = true; this.bars.instanceColor.needsUpdate = true; this.bars.computeBoundingSphere();
    }
    // ---- the pieces sit under their own columns (pushed apart near the even split so they never overlap)
    let xl = xA(aL), xh = xA(aH); if (xh - xl < MINSEP) { xl = -MINSEP / 2; xh = MINSEP / 2; }
    const kf = dt > 0 ? Math.min(1, dt * 7) : 1, split = REDUCED ? 1 : easeOut((age - 0.15) / 0.95), pop = REDUCED ? 0 : Math.exp(-Math.max(0, now - this.popT) * 6);
    [[aL, xl], [aH, xh]].forEach(([a, tx], i) => {
      const f = this.frag[i]; f.x += (tx - f.x) * kf; const x = f.x * split, r = RAD(f.A) * FS;
      f.grp.position.set(x, YF, 0); f.grp.scale.setScalar(FS * (1 + 0.12 * pop)); f.grp.rotation.y += dt * (i ? -0.3 : 0.4);
      f.halo.position.set(x, YF, -0.6); f.halo.scale.setScalar(r * 3.6); f.halo.material.opacity = 0.26 + 0.25 * pop;
      f.lab.set(`${nm(a)} · ${fmtY(a)} %`).position.set(x, YLAB, 0.3);
      // the chosen columns: glow on top, a mark at the foot, a dashed line down to the piece
      const bx = xA(a), top = yV(yld(a)) * (REDUCED ? 1 : easeOut(age / 1.1));
      this.topGlow[i].position.set(bx, top + 0.05, 0.5); this.foot[i].position.set(bx, 0.03, 0.82);
      setLine(this.beam[i], [[bx, BEAM0, 0.3], [x, YF + r + 0.3, 0.3]]); this.beam[i].material.opacity = 0.75 * smooth(0.5, 1, split);
    });
    // ---- the split flash, and the two neutrons flying off (towards you and out), again and again
    this.flash.position.set(0, YF, 0.4); this.flash.material.opacity = REDUCED ? 0 : 0.75 * (1 - smooth(0, 0.9, age));
    const p = REDUCED ? 0.3 : (((now - this.nT0) % N_PER) + N_PER) % N_PER / N_PER, live = now >= this.nT0 || REDUCED;
    this.neu.forEach((n, i) => {
      const d = 0.9 + 6.2 * easeOut(p / 0.8), o = live ? 1 - smooth(0.6, 0.8, p) : 0;
      n.b.position.set(0, YF, 0).addScaledVector(NDIR[i], d); n.gl.position.copy(n.b.position);
      n.b.material.opacity = o; n.gl.material.opacity = 0.55 * o; n.b.visible = n.gl.visible = o > 0.01;
    });
    this.cap.set(`masses: ${aL} + ${aH} = 234, not 236: the rest leave as neutrons`);
  },
  tip(hit) {
    if (!hit) return ''; const o = hit.object;
    if (o === this.bars && hit.instanceId != null) {
      const a = ALO + hit.instanceId;
      return `<b>A = ${a}</b> · ${nm(a)}<br>made in ${fmtY(a)} % of fissions<br>${a === AMID ? 'an even split: its partner is the same mass' : `its partner piece: A = ${PAIR - a}`}<br><i>click to choose this split</i>`;
    }
    if (o.userData.frag != null) {
      const f = this.frag[o.userData.frag], A = f.A, Z = zOf(A);
      return `<b>${nm(A)}</b>, the ${SIDE[o.userData.frag]} piece<br>${Z} protons (red), ${A - Z} neutrons (blue)<br>made in ${fmtY(A)} % of fissions`;
    }
    return '';
  },
  pick(hit, S) {
    if (!hit || hit.object !== this.bars || hit.instanceId == null) return;
    let a = ALO + hit.instanceId; if (a > AMID) a = PAIR - a; S.set('pick', clamp(a, ALO, AMID));
  },
};

export default yieldScene;
