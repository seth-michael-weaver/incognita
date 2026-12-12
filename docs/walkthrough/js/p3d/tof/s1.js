import { THREE, C, clamp, smooth, SMALL, label, dynLabel, glowSprite, line, Pool } from '../engine.js?v=842dc8ba';
import { INK, SOFT, FAINT, ACC, BLUE, WARM, Beam, E0, EF0, SLOW, tA, tUs, fmtUs, sync, count, put } from './common.js?v=842dc8ba';

// ================================================================ step 1: a neutron's flight time tells its energy
// The beamline across the top: a pulse leaves the orange source, the neutrons stretch out down the glass tube (the fast
// ones ahead, each with a streak as long as its speed) and reach the detector one by one. Above the tube: the flight
// path L and the clock since the pulse. Under the tube: the detector's record, a time axis in real milliseconds (fixed,
// 0-9 ms). Each arrival drops from the detector onto it at its arrival time; the moving marker is the clock. Tags above the
// axis show where 30, 10, 6.7 and 3 eV neutrons land for this L: drag L and they spread apart or crowd together.
// The readout turns the last arrival into an energy, as the text says.
const BY = 3.4, XS = -13, AY = -3.3, AX0 = -13, AX1 = 15, TMAX = 9000, MARKS = [30, 10, 6.7, 3];
const AX = (t) => AX0 + ((AX1 - AX0) * clamp(t, 0, TMAX)) / TMAX;
const DROP = 0.5;

export default {
  cam: SMALL ? [[1, 2.4, 33], [1, -0.1, 0]] : [[1.5, 4.2, 35.5], [1.2, -0.2, 0]],
  build(g) {
    this.beam = new Beam(g, { y: BY, xs: XS, lenMin: 11, lenMax: 28, R: 1.0, sample: false, seed: 63 });
    this.drops = [];
    this.beam.onArrive = (a) => { this.drops.push(a); while (this.drops.length > 40) this.drops.shift(); };
    // above the tube: the flight path and the clock
    this.dim = line([[0, 0, 0], [1, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]].slice(0, 2), C.soft, 0.7); g.add(this.dim);
    this.dimT = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 4 }, () => new THREE.Vector3())), new THREE.LineBasicMaterial({ color: C.soft, transparent: true, opacity: 0.7 })); g.add(this.dimT);
    this.lL = dynLabel({ size: 0.9, anchor: 'center', color: SOFT, weight: 600 }); g.add(this.lL);
    this.lClock = put(dynLabel({ size: 1.1, anchor: 'center', color: INK, weight: 600 }), 1, BY + 4.1, 0.3); g.add(this.lClock);
    // the detector's record: a time axis in milliseconds
    const pts = [[AX0, AY], [AX1, AY]];
    for (let ms = 0; ms <= 9; ms++) { const x = AX(ms * 1000); pts.push([x, AY], [x, AY - 0.3]); g.add(put(label(ms === 9 ? '9 ms' : `${ms}`, { size: 0.8, anchor: 'center', color: SOFT }), x, AY - 0.85, 0.02)); }
    for (let ms = 0.5; ms < 9; ms += 1) { const x = AX(ms * 1000); pts.push([x, AY], [x, AY - 0.15]); }
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts.map(([a, b]) => new THREE.Vector3(a, b, 0))), new THREE.LineBasicMaterial({ color: C.soft, transparent: true, opacity: 0.8 })));
    g.add(put(label('the detector’s record: arrival time since the pulse', { size: 0.85, anchor: 'center', color: SOFT }), (AX0 + AX1) / 2, AY - 1.95, 0.02));
    const back = new THREE.Mesh(new THREE.PlaneGeometry(AX1 - AX0 + 1.6, 6.3), new THREE.MeshBasicMaterial({ color: 0x0a1226, transparent: true, opacity: 0.6, depthWrite: false }));
    put(back, (AX0 + AX1) / 2, AY - 0.25, -0.1); back.renderOrder = 1; back.userData.kind = 'axis'; g.add(back); this.axisBack = back;
    // where each energy lands for this L
    this.mk = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 8 }, () => new THREE.Vector3())), new THREE.LineBasicMaterial({ color: C.faint })); this.mk.frustumCulled = false; g.add(this.mk);
    this.mkL = MARKS.map(() => { const l = dynLabel({ size: 0.8, anchor: 'center', color: FAINT, weight: 600 }); g.add(l); return l; });
    this.mkG = dynLabel({ size: 0.8, anchor: 'left', color: FAINT, weight: 600 }); g.add(this.mkG);
    // the clock's marker on the axis
    this.cur = line([[0, AY - 0.45, 0.05], [0, AY + 0.55, 0.05]], C.warm, 0.95); g.add(this.cur);
    this.curG = glowSprite(C.warm, 1.4, 0.55); g.add(this.curG);
    // arrivals: dots on the axis (and in flight from the detector to it)
    this.dots = new Pool(g, 48, 0.17); this.dots.m.renderOrder = 6;
    this.last = glowSprite(C.neutron, 1.6, 0); g.add(this.last);
    // the readout and the plain-words line
    this.lRead = put(dynLabel({ size: 0.9, anchor: 'center', color: ACC, weight: 600 }), (AX0 + AX1) / 2, AY - 3.25, 0.1); g.add(this.lRead);
    this.lCap = put(dynLabel({ size: 0.95, anchor: 'center', color: INK, weight: 600, serif: true }), (AX0 + AX1) / 2, AY - 4.6, 0.1); g.add(this.lCap);
    this.pickables = [...this.beam.pickables, back];
    this.mkPos = new Float32Array(4); this.lastKey = '';
  },
  enter(S) { S.set('mode', 0); S.set('Lv', 50); S.set('lgT', 1.5); S.set('lgDt', -1); sync(S); this.beam.reset(); this.drops.length = 0; },
  frame(S, dt) {
    sync(S); count(S, dt);
    const b = this.beam; b.update(S, dt); const P = b.P, L = S.L, now = S.time;
    // the flight path and the clock
    const ly = BY + 2.35;
    const dp = this.dim.geometry.attributes.position; dp.setXYZ(0, XS, ly, 0); dp.setXYZ(1, P.xd, ly, 0); dp.needsUpdate = true; this.dim.geometry.computeBoundingSphere();
    const tp = this.dimT.geometry.attributes.position; tp.setXYZ(0, XS, ly - 0.3, 0); tp.setXYZ(1, XS, ly + 0.3, 0); tp.setXYZ(2, P.xd, ly - 0.3, 0); tp.setXYZ(3, P.xd, ly + 0.3, 0); tp.needsUpdate = true; this.dimT.geometry.computeBoundingSphere();
    put(this.lL.set(`flight path L = ${L.toFixed(0)} m`), (XS + P.xd) / 2, ly + 0.6, 0.2);
    const still = !(dt > 0), pA = now - b.pulseT, clock = still ? 0.5 * tA(L, E0) / SLOW * 1e6 : (Math.min(pA, tA(L, EF0) + 0.6) / SLOW) * 1e6;
    this.lClock.set(SMALL ? `clock: ${fmtUs(clock)}` : `clock: ${fmtUs(clock)} since the pulse`);
    const cx = AX(clock); this.cur.position.x = cx; put(this.curG, cx, AY, 0.06);
    // where 30, 10, 6.7 and 3 eV land: tags in two rows, or one note when they crowd too close to tell apart
    const mp = this.mk.geometry.attributes.position, gap = SMALL ? 3.2 : 2.5, lastX = [-1e9, -1e9]; let crowd = false;
    MARKS.forEach((E, i) => {
      const x = AX(tUs(L, E)); mp.setXYZ(2 * i, x, AY, 0.02); mp.setXYZ(2 * i + 1, x, AY + 0.7, 0.02);
      let row = x - lastX[0] > gap ? 0 : x - lastX[1] > gap ? 1 : -1; if (row < 0) crowd = true; this.mkPos[i] = row;
      if (row >= 0) lastX[row] = x;
      this.mkL[i].set(`${E} eV`); put(this.mkL[i], x, AY + 1.25 + (row === 1 ? 0.95 : 0), 0.05);
    });
    mp.needsUpdate = true; this.mk.geometry.computeBoundingSphere();
    this.mkL.forEach((l, i) => (l.visible = !crowd));
    this.mkG.visible = crowd;
    if (crowd) { this.mkG.set(`3 to 30 eV: all between ${fmtUs(tUs(L, 30))} and ${fmtUs(tUs(L, 3))}`); put(this.mkG, AX(tUs(L, 30)) - 0.1, AY + 1.25, 0.05); }
    // arrivals: drop from the detector onto the axis, then stay (fading) for a while
    if (L !== this.lastL) { this.lastL = L; this.drops.length = 0; }   // the record belongs to one flight path
    this.dots.begin(); let lastA = null;
    for (const a of this.drops) {
      const q = now - a.at; if (q > 7) continue; const x = AX(a.t);
      if (q < DROP) { const u = smooth(0, 1, q / DROP), sx = P.xd, sy = BY - 1.0; this.dots.add(sx + (x - sx) * u, sy + (AY + 0.3 - sy) * u + 2.2 * Math.sin(Math.PI * u) * 0.4, 0.3, C.neutron, 1, 1.6); }
      else { this.dots.add(x, AY + 0.3, 0.06, C.neutron, 1, 1.4 * (1 - 0.6 * smooth(2, 7, q))); lastA = a; }
    }
    this.dots.end();
    const la = this.drops[this.drops.length - 1];
    if (la && lastA === la) { put(this.last, AX(la.t), AY + 0.3, 0.1); this.last.material.opacity = 0.8 * (1 - smooth(1.5, 3, now - la.at)); } else this.last.material.opacity = 0;
    // the readout
    if (la) {
      const fresh = 1 - smooth(1.2, 2.5, now - la.at);
      this.lRead.set(SMALL ? `arrived at ${fmtUs(la.t)} → E = ${la.E.toFixed(1)} eV` : `last arrival: t = ${fmtUs(la.t)} → E = (72.3 × ${L.toFixed(0)} / ${la.t.toFixed(0)})² = ${la.E.toFixed(1)} eV`);
      this.lRead.material.opacity = 0.45 + 0.55 * fresh;
    } else { this.lRead.set(still ? 'each arrival time gives an energy: E = (72.3 · L / t)²' : 'waiting for the first arrival…'); this.lRead.material.opacity = 0.85; }
    this.lCap.set(SMALL ? 'fast neutrons first, slow ones later' : 'fast neutrons arrive first, slow ones later: the clock sorts them by energy');
  },
  tip(hit, S) {
    if (!hit) return ''; const o = hit.object;
    if (o.userData.kind === 'axis') return `<b>The detector’s record</b><br>Each dot is one neutron, placed at its arrival time. Over ${S.L.toFixed(0)} m a 30 eV neutron arrives after ${fmtUs(tUs(S.L, 30))}, a 3 eV one after ${fmtUs(tUs(S.L, 3))}.`;
    return this.beam.tip(o, S);
  },
};
