import { label, dynLabel } from '../engine.js?v=ad7d4343';
import { THREE, C, HEX, clamp, smooth, TAU, rng, SMALL, fates, follow, INK, SOFT, FAINT, WARM, BLUE, put, K, balls, Glows, hotNucleus, heapPos, _v, _w } from './common.js?v=ad7d4343';

// ================================================================ step 7: flux after direct reactions
// Absorbed neutrons stream in from the left at the nucleus. A few make one glancing hit on its surface and fly off
// (direct); some knock about once or twice and shoot out fast (pre-equilibrium); the rest stay, wander inside and melt
// into its heat (compound nucleus): they never leave, they are only counted. Three counters on the right tally the fates
// (the bottom one, orange, counts the ones that stayed). The nucleus glows hotter the larger the share that stays.
// The shares are the 2D chapter's: direct 5 % rising to 13 % at 30 MeV, pre-equilibrium 0.5 E^2 / (E^2 + 14^2).
const NUC = new THREE.Vector3(-2.5, 3.2, 0), XT = 11.5, TY = [9.6, 3.6, -2.4], PITCH = 0.38, WIDE = 12, DEEP = 2, ROWS = 4, CAP = ROWS * WIDE * DEEP;
const NAMES = [['direct', 'one glancing hit on the surface'], ['pre-equilibrium', 'a knock or two, then out fast'], ['compound nucleus', 'stayed inside: counted here, not moved']];

export default {
  cam: SMALL ? [[2, 4, 50], [3, 3.6, 0]] : [[1.5, 6.5, 38], [3.4, 3.6, 0]],
  build(g) {
    this.key = null; this.cnt = [0, 0, 0]; this.list = []; this.acc = 0; this.hover = -1;
    this.nuc = hotNucleus(g, 57, 26, 31, 0.78, 0.72); this.nuc.root.position.copy(NUC); this.R = this.nuc.R;
    this.lIn = put(dynLabel({ size: 0.9 * K, anchor: 'left', weight: 600, color: BLUE }), -12.5, NUC.y + this.R + 1.2, 0); g.add(this.lIn);
    this.fb = balls(g, 60, 0.3); this.glows = new Glows(g, 80); this.pile = balls(g, 3 * CAP, 0.17);
    // the three counters: glass trays, a heading with the share over each, a line of explanation under it
    const ol = [], hw = (WIDE * PITCH) / 2 + 0.35, hd = (DEEP * PITCH) / 2 + 0.3;
    this.lab = TY.map((y, f) => {
      const c = [[-hw, y - 0.05, -hd], [hw, y - 0.05, -hd], [hw, y - 0.05, hd], [-hw, y - 0.05, hd], [-hw, y + 1.6, -hd], [hw, y + 1.6, -hd], [hw, y + 1.6, hd], [-hw, y + 1.6, hd]];
      [[0, 1], [1, 2], [2, 3], [3, 0], [0, 4], [1, 5], [2, 6], [3, 7], [4, 5], [6, 7]].forEach(([a, b]) => ol.push(new THREE.Vector3(XT + c[a][0], c[a][1], c[a][2]), new THREE.Vector3(XT + c[b][0], c[b][1], c[b][2])));
      const h = put(dynLabel({ size: (f === 2 ? 1.0 : 0.92) * K, anchor: 'center', weight: 700, color: f === 2 ? WARM : INK, serif: f === 2 }), XT, y + 2.5, 0.4);
      g.add(h); if (!SMALL) g.add(put(label(NAMES[f][1], { size: 0.72 * K, anchor: 'center', color: FAINT }), XT, y - 0.75, 0.4));
      const m = new THREE.Mesh(new THREE.BoxGeometry(2 * hw, 3.6, 2 * hd), new THREE.MeshBasicMaterial({ visible: false })); m.position.set(XT, y + 0.9, 0); m.userData.f = f; g.add(m);
      return { h, m };
    });
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(ol), new THREE.LineBasicMaterial({ color: 0x55688f })));
    this.pickables = [...this.lab.map((l) => l.m), this.nuc.mesh];
  },
  newBall(f, t) {
    const jit = Math.random() - 0.5, R = this.R, cx = NUC.x, cy = NUC.y, y0 = cy + jit * R * 0.8, z0 = (Math.random() - 0.5) * R * 0.6;
    const dest = new THREE.Vector3(XT + jit * WIDE * PITCH * 0.8, TY[f] + 1.8, (Math.random() - 0.5) * 0.4), V = (x, y, z) => new THREE.Vector3(x, y, z);
    const b = { f, t: 0, jit };
    if (f === 0) { const yh = cy + R * 0.98; b.pts = [V(-17, yh, 0), V(cx - R * 0.2, yh, 0), dest]; b.ts = [1.0, 0.7]; }
    else if (f === 1) { const s = Math.sign(jit || 1); b.pts = [V(-17, y0, z0), V(cx - R * 0.85, y0, z0), V(cx - R * 0.1, cy - R * 0.4 * s, -z0), V(cx + R * 0.4, cy + R * 0.2, z0 * 0.5), dest]; b.ts = [1.0, 0.12, 0.12, 0.45]; }
    else { const r2 = rng(((Math.random() * 1e9) | 0) + 1); b.pts = [V(-17, y0, z0), V(cx - R * 0.85, y0, z0)]; for (let k = 0; k < 6; k++) { const a = r2() * TAU, rr = Math.sqrt(r2()) * R * 0.7, zz = (r2() - 0.5) * R * 0.8; b.pts.push(V(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, zz)); } b.ts = [1.0, 0.3, 0.35, 0.4, 0.4, 0.4, 0.5]; }
    return b;
  },
  frame(S, dt) {
    const E = clamp(S.target.Einc ?? 8, 1, 30), t = S.time, still = dt === 0, fr = fates(E);
    if (this.key !== E) { this.key = E; const n = CAP * 0.7; this.cnt = fr.map((v) => Math.round(n * v)); this.list.length = 0; this.lIn.set(`absorbed neutrons, ${E.toFixed(1)} MeV →`); }
    this.nuc.update(t, 1 + 2 * fr[2], still); this.nuc.root.rotation.y = 0.12 * t;
    this.nuc.glow.material.opacity = 0.1 + 0.24 * fr[2]; this.nuc.shell.material.uniforms.k.value = 0.2 + 0.28 * fr[2];
    if (!still) {
      this.acc += dt * 10;
      while (this.acc > 1) { this.acc -= 1; if (this.list.length > 40) continue; const r = Math.random(), f = r < fr[0] ? 0 : r < fr[0] + fr[1] ? 1 : 2; this.list.push(this.newBall(f, t)); }
    }
    this.fb.begin(); this.glows.begin();
    for (let k = this.list.length - 1; k >= 0; k--) {
      const b = this.list[k]; b.t += dt; const [seg, u] = follow(b.pts, b.ts, b.t, _v);
      if (seg >= b.ts.length) { this.cnt[b.f]++; this.list.splice(k, 1); continue; }
      if (b.f === 0 && seg === 1 && u < 0.25) this.glows.add(_v.x, _v.y, _v.z, C.neutron, 1.8, 0.6);
      if (b.f === 2 && seg >= 1) { const fa = seg === b.ts.length - 1 ? 1 - u : 1; this.glows.add(_v.x, _v.y, _v.z, C.warm, 2.4, 0.9 * fa); this.fb.add(_v.x, _v.y, _v.z, C.warm, 0.7 * Math.max(0.05, fa), 1.3); }
      else { this.fb.add(_v.x, _v.y, _v.z, C.neutron, 1, 1.2); this.glows.add(_v.x, _v.y, _v.z, C.neutron, 0.9, 0.35); }
    }
    this.fb.end(); this.glows.end();
    const tot = Math.max(1, this.cnt[0] + this.cnt[1] + this.cnt[2]), mx = Math.max(...this.cnt, CAP * 0.5);
    this.pile.begin();
    TY.forEach((y, f) => {
      const n = mx > CAP ? Math.round(this.cnt[f] * CAP / mx) : this.cnt[f], col = f === 2 ? C.warm : C.neutron, hb = this.hover === f ? 1.4 : 1;
      for (let k = 0; k < n; k++) { heapPos(k, WIDE, DEEP, PITCH, _v); this.pile.add(XT + _v.x, y + _v.y, _v.z, col, 1, hb); }
      this.lab[f].h.set(`${NAMES[f][0]}: ${Math.round(100 * this.cnt[f] / tot)} %`);
    });
    this.pile.end();
    if (tot > 900) this.cnt = this.cnt.map((v) => Math.round(v / 2));
  },
  tip(hit, S) {
    this.hover = hit && hit.object.userData.f != null ? hit.object.userData.f : -1; if (!hit) return '';
    const E = clamp(S.target.Einc ?? 8, 1, 30), fr = fates(E);
    if (hit.object === this.nuc.mesh) return `<b>The nucleus</b><br>at ${E.toFixed(1)} MeV about ${Math.round(100 * fr[2])} % of the absorbed neutrons stay and heat it.`;
    const f = this.hover; return `<b>${NAMES[f][0]}</b><br>${NAMES[f][1]}: about ${Math.round(100 * fr[f])} % at ${E.toFixed(1)} MeV`;
  },
};
