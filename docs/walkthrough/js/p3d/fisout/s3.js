import { THREE, C, clamp, lerp, smooth, SMALL, REDUCED, label, dynLabel, glowSprite, ball, Pool, Sparks } from '../engine.js?v=ad7d4343';
import { Show, tick, kick, put, INK, SOFT, FAINT, LBLUE, WARM, SPD, T_CNT, _m, _q, _s, _c } from './common.js?v=ad7d4343';
import { nucleusTip } from './s1.js?v=ad7d4343';

// ================================================================ step 3: a few come seconds later
// The bottom line is a clock after the fission, from 0.01 s to 100 s, on a scale where each tick is ten times later than
// the one before. The big blue ball at its left is every prompt neutron so far: those of the fission at the top fly
// straight into it, all at once, and it grows with the count. A delayed neutron is a small blue dot held in an orange
// shell (the fragment it is still waiting in): it rides along the line while its wait runs, on a clock sped up 20 times,
// then the shell lets it go (a small burst) and the dot settles in a stack where it came out. The tally at the top right
// gives the share: about 0.65 % of all the neutrons.
const EV = new THREE.Vector3(SMALL ? 0 : 1.5, SMALL ? 4.4 : 6.4, 0);
const RY = SMALL ? -3.4 : -6.2, X0 = SMALL ? -6.2 : -10, X1 = SMALL ? 8.6 : 16, PX = SMALL ? -9.6 : -13.8, L0 = -2, L1 = 2.5;
const TX = (t) => X0 + ((X1 - X0) * (Math.log10(clamp(t, 10 ** L0, 10 ** L1)) - L0)) / (L1 - L0);
const CW = SMALL ? 0.44 : 0.46, RH = 0.44, ROWS = 11;
const fmtT = (s) => (s < 1 ? s.toFixed(2) : s < 10 ? s.toFixed(1) : s.toFixed(0)) + ' s';
const _v = new THREE.Vector3();

const s3 = {
  cam: SMALL ? [[0.5, 0.2, 26], [0.5, -1.3, 0]] : [[0, 1.4, 38], [0, -1.0, 0]],
  build(g, S) {
    this.show = new Show(g, EV, 'prompt', { target: (E, out) => out.set(PX, RY, 0), onLand: () => { this.pulseT = S.time; } });
    this.pulseT = -100;
    // the clock: a glowing rail, a tick at every power of ten (and faint ones between), times underneath
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, X1 - X0, 12), new THREE.MeshStandardMaterial({ color: 0x5a6680, emissive: C.cool, emissiveIntensity: 0.25, roughness: 0.4 }));
    rail.rotation.z = Math.PI / 2; put(rail, (X0 + X1) / 2, RY, 0); rail.userData.rail = true; g.add(rail);
    const mn = []; for (let d = L0; d < L1; d++) for (let m = 2; m <= 9; m++) { const t = m * 10 ** d; if (Math.log10(t) > L1) continue; mn.push(new THREE.Vector3(TX(t), RY - 0.18, 0), new THREE.Vector3(TX(t), RY + 0.18, 0)); }
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(mn), new THREE.LineBasicMaterial({ color: C.faint, transparent: true, opacity: 0.7 })));
    const tg = new THREE.BoxGeometry(0.08, 0.7, 0.08), tm = new THREE.MeshBasicMaterial({ color: C.soft });
    [[0.01, '0.01 s'], [0.1, '0.1 s'], [1, '1 s'], [10, '10 s'], [100, '100 s']].forEach(([t, s]) => { g.add(put(new THREE.Mesh(tg, tm), TX(t), RY, 0)); g.add(put(label(s, { size: 0.9, anchor: 'center', color: SOFT, weight: 600 }), TX(t), RY - 1.0, 0.4)); });
    g.add(put(label(SMALL ? 'time after fission (clock 20× fast)' : 'time after fission · each tick 10 times later · clock sped up 20×', { size: 0.85, anchor: SMALL ? 'center' : 'left', color: SOFT }), SMALL ? (X0 + X1) / 2 : X0 - 0.2, RY - 2.2, 0.4));
    // the prompt ball
    this.pball = ball(C.neutron, 1, 0.3); put(this.pball, PX, RY, 0); this.pball.userData.prompt = true; g.add(this.pball);
    this.pglow = put(glowSprite(C.neutron, 5, 0.35), PX, RY, 0); g.add(this.pglow);
    this.pLab = put(label('prompt', { size: 1.0, anchor: 'center', color: LBLUE, weight: 700 }), PX, RY + 2.7, 0.5); g.add(this.pLab);
    this.pN = put(dynLabel({ size: 1.0, anchor: 'center', color: INK, weight: 600 }), PX, RY - 2.7, 0.5); g.add(this.pN);
    // the delayed neutrons: settled dots, and riders (a dot in an orange shell)
    this.dots = new Pool(g, 700, 0.2); this.riders = new Pool(g, 220, 0.2);
    this.shell = new THREE.InstancedMesh(new THREE.SphereGeometry(0.42, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }), 220);
    this.shell.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.shell.setColorAt(0, _c.setHex(C.warm)); this.shell.count = 0; this.shell.frustumCulled = false; g.add(this.shell);
    this.sparks = new Sparks(g, 200, 0.1);
    // legend and tallies
    const lx = SMALL ? X0 - 0.4 : X0, ly = SMALL ? RY - 3.3 : RY - 3.45, l2x = SMALL ? lx : X0 + 13.5, l2y = SMALL ? ly - 1.0 : ly;
    this.legR = new Pool(g, 2, 0.2); this.legS = put(new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })), lx, ly, 0.4); g.add(this.legS);
    g.add(put(label('still waiting in its fragment', { size: 0.8, anchor: 'left', color: SOFT }), lx + 0.6, ly, 0.4));
    g.add(put(label('one delayed neutron, out', { size: 0.8, anchor: 'left', color: SOFT }), l2x + 0.6, l2y, 0.4));
    this.legPos = [[lx, ly], [l2x, l2y]];
    this.tally = put(dynLabel({ size: 1.0, anchor: 'right', color: LBLUE, weight: 600 }), X1, SMALL ? RY - 5.5 : RY + 6.6, 0.4); g.add(this.tally);
    this.nf = put(dynLabel({ size: 1.1, anchor: 'center', color: INK, weight: 600, serif: true }), SMALL ? 0 : 1, RY - (SMALL ? 6.6 : 5.0), 0.5); g.add(this.nf);
    this.pickables = [this.show.mesh, this.pball, rail, this.dots.m, this.riders.m]; this.dMap = []; this.rMap = []; this.cnt = new Map();
  },
  enter(S) { kick(S); },
  frame(S, dt) {
    tick(S, dt, false); this.show.update(S, dt);
    const F = S.fo, t = S.time;
    // the prompt ball grows with the count, and pulses as a fission's neutrons arrive
    const p = REDUCED ? 0 : Math.exp(-(t - this.pulseT) * 5), R = 0.55 + Math.min(SMALL ? 1.0 : 1.3, Math.log10(1 + F.nP) * 0.36);
    this.pball.scale.setScalar(R * (1 + 0.18 * p)); this.pball.material.emissiveIntensity = 0.3 + 0.6 * p;
    this.pglow.scale.setScalar(R * 3.0 * (1 + 0.3 * p)); this.pglow.material.opacity = 0.22 + 0.25 * p;
    this.pLab.position.y = RY + R + 1.25; this.pN.position.y = RY - R - 1.15; this.pN.set(String(F.nP));
    // the delayed neutrons
    this.dots.begin(); this.riders.begin(); this.cnt.clear(); this.dMap.length = 0; this.rMap.length = 0; let ns = 0;
    for (const d of F.del) {
      const el = REDUCED ? Infinity : (t - d.born) * SPD;
      if (el < d.t) {
        const x = TX(Math.max(el, 0.01)), k = this.riders.k; this.riders.add(x, RY, 0.25, 0x8cbcff, 1, 1.3);
        if (this.riders.k > k) { this.rMap.push(d); if (ns < 220) { _s.setScalar(1); this.shell.setMatrixAt(ns, _m.compose(_v.set(x, RY, 0.25), _q.identity(), _s)); this.shell.setColorAt(ns, _c.setHex(C.warm)); ns++; } }
        continue;
      }
      const x = TX(d.t), col = Math.round((x - X0) / CW), n = (this.cnt.get(col) || 0) + 1; this.cnt.set(col, n);
      if (n > ROWS) continue;
      const f = REDUCED ? 1 : smooth(0, 0.25, (el - d.t) / SPD), y = lerp(RY, RY + 0.45 + (n - 1) * RH, f), k = this.dots.k;
      if (!d.rel && !REDUCED && dt > 0) { d.rel = true; for (let j = 0; j < 8; j++) { const a = (j / 8) * Math.PI * 2; this.sparks.spawn(_v.set(X0 + col * CW, RY, 0.3), new THREE.Vector3(Math.cos(a) * 2.2, Math.sin(a) * 2.2, 0.6), j % 2 ? C.warm : C.neutron, 0.45, 0.9, 2.0); } }
      this.dots.add(X0 + col * CW, y, 0.2, C.neutron, 1 + 0.6 * (1 - f), 1.3 + 0.8 * (1 - f)); if (this.dots.k > k) this.dMap.push(d);
    }
    this.dots.end(); this.riders.end(); this.shell.count = ns; this.shell.instanceMatrix.needsUpdate = true; if (this.shell.instanceColor) this.shell.instanceColor.needsUpdate = true;
    this.dots.m.boundingSphere = null; this.riders.m.boundingSphere = null; this.sparks.update(dt);
    this.legR.begin(); this.legR.add(this.legPos[0][0], this.legPos[0][1], 0.4, 0x8cbcff, 1, 1.3); this.legR.add(this.legPos[1][0], this.legPos[1][1], 0.4, C.neutron, 1, 1.3); this.legR.end();
    const nd = F.del.length, tot = F.nP + nd;
    this.tally.set(`delayed ${nd} of ${tot} (${F.nP ? ((100 * nd) / tot).toFixed(2) : '–'} %)`);
    this.nf.set(`${F.n} fissions`);
  },
  tip(hit, S) {
    if (!hit) return ''; const o = hit.object, F = S.fo;
    if (o === this.show.mesh) return nucleusTip(this.show, S);
    if (o.userData.prompt) return `<b>${F.nP} prompt neutrons</b><br>each out within far less than a millionth of a second of its fission`;
    if (o.userData.rail) return '<b>The clock after the fission</b><br>from 0.01 s to 100 s; each tick is ten times later than the one before';
    if (o === this.dots.m && this.dMap[hit.instanceId]) return `<b>One delayed neutron</b><br>came out ${fmtT(this.dMap[hit.instanceId].t)} after its fission`;
    if (o === this.riders.m && this.rMap[hit.instanceId]) { const d = this.rMap[hit.instanceId]; return `<b>A delayed neutron, still waiting</b><br>${fmtT(Math.min(d.t, (S.time - d.born) * SPD))} so far, inside its fragment`; }
    return '';
  },
};
export default s3;
