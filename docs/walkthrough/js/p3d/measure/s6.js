import { THREE, C, clamp, lerp, smooth, SMALL, label, dynLabel, glowSprite, Pool } from '../engine.js?v=1c56e83d';
import { INK, SOFT, FAINT, WARM, LEVELS, put } from './common.js?v=1c56e83d';

// ================================================================ step 6: thermally excited targets
// The target's six lowest levels as glass shelves (height = energy, stretched near the bottom as on the 2D page, so the
// close levels stay apart). Forty orange balls, the target nuclei, sit on them in the shares (2J+1) e^{-E/kT} / G; when
// the temperature changes, balls hop from shelf to shelf (mostly up when heating), so you watch nuclei move up. Beside
// each shelf a small fan of arrows shows the level's 2J+1 orientations (the allowed tilts of a spin J), which is why a
// higher-spin level can hold more. The share is written at each shelf's end; the partition function G below.
const NBALL = 40, SW = SMALL ? 9.5 : 11, SD = 3.4, X0 = -2, YB = -5.2, HT = 12.6, RB = 0.33, PER_ROW = Math.floor((SW - 0.4) / (2 * RB + 0.12));
const Y = (e) => YB + HT * Math.sqrt(e / 0.85);
const HOP = 0.75;
const supJ = (j) => String(j).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]) + '⁺';
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _u = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3();
// the seat of the k-th ball on a shelf: rows from the front edge backwards
const seat = (lv, k, out) => { const row = Math.floor(k / PER_ROW), col = k % PER_ROW; return out.set(X0 + 0.45 + RB + col * (2 * RB + 0.12), Y(LEVELS[lv][0]) + RB + 0.07, SD / 2 - 0.45 - row * (2 * RB + 0.15)); };

const hot = {
  cam: SMALL ? [[4, 6, 35], [2.2, 0.6, 0]] : [[5, 6.5, 30], [2.6, 0.8, 0]],
  build(g) {
    this.heat = put(glowSprite(C.warm, 30, 0.1), X0 + SW / 2, 0.5, -3); this.heat.scale.set(SW + 14, HT + 10, 1); g.add(this.heat);
    const sg = new THREE.BoxGeometry(SW, 0.14, SD), eg = new THREE.BoxGeometry(SW, 0.05, 0.05);
    this.shelves = [];
    LEVELS.forEach(([e, j], i) => {
      const y = Y(e), m = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: 0x24324f, emissive: C.cool, emissiveIntensity: 0.14, roughness: 0.25, metalness: 0.2, transparent: true, opacity: 0.8 }));
      m.position.set(X0 + SW / 2, y - 0.07, 0); m.userData.lv = i; g.add(m); this.shelves.push(m);
      g.add(put(new THREE.Mesh(eg, new THREE.MeshBasicMaterial({ color: C.cool })), X0 + SW / 2, y, SD / 2));
      g.add(put(label(`${supJ(j)}  ${e === 0 ? (SMALL ? 'ground' : 'ground state') : (1000 * e).toFixed(0) + ' keV'}`, { size: 0.86, anchor: 'right', color: SOFT, weight: 600 }), X0 - 2.6, y + 0.15, SD / 2));
    });
    // the fans of orientations: 2J+1 arrows at the allowed tilts (cos = m / sqrt(J(J+1))), in one draw call
    const nA = LEVELS.reduce((s, [, j]) => s + 2 * j + 1, 0), ag = new THREE.CylinderGeometry(0.035, 0.035, 1, 6).translate(0, 0.5, 0);
    const fans = new THREE.InstancedMesh(ag, new THREE.MeshBasicMaterial({ color: C.cool, transparent: true, opacity: 0.8 }), nA); let k = 0;
    const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: C.cool }), nA);
    LEVELS.forEach(([e, j], i) => {
      const c = new THREE.Vector3(X0 - 1.25, Y(e) + 0.12, SD / 2), Lr = 0.95;
      for (let mm = -j; mm <= j; mm++) {
        const ct = j ? mm / Math.sqrt(j * (j + 1)) : 0, ang = Math.acos(ct), L = j ? Lr : 0.001;
        _d.set(Math.sin(ang) * (mm % 2 ? 0.55 : -0.55), ct, Math.sin(ang) * 0.84).normalize();   // spread round, so each tilt is visible
        _q.setFromUnitVectors(_u, _d); fans.setMatrixAt(k, _m.compose(c, _q, _s.set(1, L * 0.9, 1)));
        dots.setMatrixAt(k, _m.compose(_v.copy(c).addScaledVector(_d, L * 0.9), _q, _s.setScalar(j ? 1 : 1.5))); k++;
      }
    });
    fans.userData.fan = true; g.add(fans, dots); this.fans = fans;
    // the balls
    this.balls = new Pool(g, NBALL + 2, RB, true); this.balls.m.material.emissive = new THREE.Color(C.warm); this.balls.m.material.emissiveIntensity = 0.35;
    this.lv = new Int8Array(NBALL); this.from = new Int8Array(NBALL); this.slot = new Int8Array(NBALL); this.fslot = new Int8Array(NBALL); this.t0 = new Float64Array(NBALL).fill(-9);
    this.pc = LEVELS.map(([e], i) => { const l = put(dynLabel({ size: 0.82, anchor: 'left', color: INK, weight: 600 }), X0 + SW + 0.4, Y(e) + 0.35, SD / 2); g.add(l); return l; });
    const K = SMALL ? 1.1 : 1;
    this.kL = put(dynLabel({ size: 0.95 * K, anchor: 'right', color: WARM, weight: 700 }), X0 + SW, Y(0.78) + 2.0, 0); g.add(this.kL);
    g.add(put(label(SMALL ? 'fans: the 2J+1 orientations' : 'fans: each level\'s 2J+1 orientations · energy scale stretched near the bottom', { size: 0.74 * K, anchor: 'center', color: FAINT }), X0 + SW / 2 - 1.5, YB - 1.35, SD / 2));
    this.lCap = put(dynLabel({ size: 1.0 * K, anchor: 'center', color: INK, weight: 600, serif: true }), X0 + SW / 2 - 1.5, YB - 2.7, SD / 2); g.add(this.lCap);
    this.pickables = [...this.shelves, fans, this.balls.m]; this.ready = false;
  },
  /** the shares at kT (keV) and the counts of 40 balls (largest remainder, so they always add to 40) */
  shares(kTk) {
    const kT = kTk / 1000, w = LEVELS.map(([e, j]) => (2 * j + 1) * Math.exp(-e / kT)), G = w.reduce((a, b) => a + b, 0), p = w.map((x) => x / G);
    const n = p.map((x) => Math.floor(x * NBALL)); let left = NBALL - n.reduce((a, b) => a + b, 0);
    const ord = p.map((x, i) => [x * NBALL - n[i], i]).sort((a, b) => b[0] - a[0]); for (let q = 0; q < left; q++) n[ord[q][1]]++;
    return { p, G, n };
  },
  frame(S, dt) {
    const kTk = clamp(S.kT, 5, 100), { p, G, n } = this.shares(kTk), t = S.time;
    if (!this.ready) { let b = 0; n.forEach((c, i) => { for (let q = 0; q < c; q++) { this.lv[b] = i; this.slot[b] = q; b++; } }); this.ready = true; }
    // move balls until each shelf holds its count: a shelf with too many sends its last ball to the nearest shelf short of balls
    const cnt = [0, 0, 0, 0, 0, 0]; for (let b = 0; b < NBALL; b++) cnt[this.lv[b]]++;
    for (let guard = 0; guard < 80; guard++) {
      const over = cnt.findIndex((c, i) => c > n[i]); if (over < 0) break;
      let best = -1; for (let i = 0; i < 6; i++) if (cnt[i] < n[i] && (best < 0 || Math.abs(i - over) < Math.abs(best - over))) best = i; if (best < 0) break;
      let pick = -1; for (let b = 0; b < NBALL; b++) if (this.lv[b] === over && (pick < 0 || this.slot[b] > this.slot[pick])) pick = b;
      const used = new Set(); for (let b = 0; b < NBALL; b++) if (this.lv[b] === best) used.add(this.slot[b]); let s = 0; while (used.has(s)) s++;
      this.from[pick] = over; this.fslot[pick] = this.slot[pick]; this.lv[pick] = best; this.slot[pick] = s; this.t0[pick] = dt > 0 ? t + 0.04 * guard : -9; cnt[over]--; cnt[best]++;
    }
    // a shelf keeps its balls packed from the front: slots above the count slide down into gaps
    for (let i = 0; i < 6; i++) { const on = []; for (let b = 0; b < NBALL; b++) if (this.lv[b] === i) on.push(b); on.sort((a, b) => this.slot[a] - this.slot[b]).forEach((b, k) => (this.slot[b] = k)); }
    this.balls.begin();
    for (let b = 0; b < NBALL; b++) {
      const u = clamp((t - this.t0[b]) / HOP, 0, 1); seat(this.lv[b], this.slot[b], _v);
      if (u < 1) { seat(this.from[b], this.fslot[b], _d); const e = smooth(0, 1, u); _d.lerp(_v, e); _d.y += Math.sin(Math.PI * u) * 1.2; _v.copy(_d); }
      this.balls.add(_v.x, _v.y, _v.z, C.warm, 1, u < 1 ? 1.4 : 1.05);
    }
    this.balls.end(); this.balls.m.boundingSphere = null;
    this.pc.forEach((l, i) => l.set(p[i] > 0.004 ? `${(100 * p[i]).toFixed(p[i] < 0.1 ? 1 : 0)} %` : '< 0.4 %', p[i] > 0.004 ? INK : FAINT));
    this.heat.material.opacity = 0.04 + 0.14 * kTk / 100;
    this.kL.set(`kT = ${kTk.toFixed(0)} keV`);
    this.lCap.set(`${(100 * p[0]).toFixed(0)} % start from the ground state · partition function G ≈ ${G.toFixed(2)}`);
  },
  tip(hit, S) {
    if (!hit) return ''; const o = hit.object;
    if (o.userData.lv != null) { const [e, j] = LEVELS[o.userData.lv], { p } = this.shares(clamp(S.kT, 5, 100)); return `<b>${supJ(j)} level${e ? ` at ${(1000 * e).toFixed(0)} keV` : ': the ground state'}</b><br>spin ${j}: ${2 * j + 1} orientation${j ? 's' : ''}; holds ${(100 * p[o.userData.lv]).toFixed(1)} % of the nuclei now.`; }
    if (o.userData.fan) return '<b>Orientations</b><br>A spin J can point in 2J+1 allowed ways; each counts once, so a high-spin level holds more when it is reachable.';
    if (o === this.balls.m) return '<b>Target nuclei</b><br>Forty of them, shared out over the levels as the temperature sets.';
    return '';
  },
};
export default hot;
