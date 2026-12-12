import { THREE, C, clamp, smooth, TAU, rng, SMALL, REDUCED, label, dynLabel, glowSprite, Pool } from '../engine.js?v=1c56e83d';
import { INK, SOFT, FAINT, WARM_TXT, NEU_TXT, put, Nucleus, GlowPts, segs } from './common.js?v=1c56e83d';

// ================================================================ step 7: direct versus compound flux
// A beam of neutrons of energy E comes in from the left, spread over a disc of aim points (in 3D, all round the nucleus).
// Each meets one of three fates with the 2D chapter's illustrative shares(E): direct (aimed at the rim, it bends off and
// flies on: an orange flash where it touched), fast (pre-equilibrium: a nucleon, red or blue, shoots out at once) or
// compound (it sinks in and the nucleus glows warmer with the shared energy). The three piles below count the last 60
// fates seen; under each, its share seen and the model's share. Moving E keeps only the last 6 and lets the piles refill.
const R = 5.04, NY = 6, V = 14, XIN = -36, PER = 8, TOK = 1.15, YP = -13.5, PX = [-15, 0, 15];
const FCOL = [C.neutron, 0xc9d2e3, C.warm];
const NAMES = SMALL ? ['direct', 'fast (pre-eq.)', 'compound'] : ['direct: grazed, flew on', 'fast collision: one out at once', 'compound: swallowed'];
export function shares(E) {
  const dir = clamp(0.015 + 0.06 * Math.log10(1 + E / 2), 0, 0.2) * (E > 0.8 ? 1 : 0);
  const pre = E < 1 ? 0 : clamp(0.42 * (1 - Math.exp(-(E - 1) / 14)), 0, 0.5);
  return [dir, pre, 1 - dir - pre];
}

const ledger = {
  cam: SMALL ? [[0, 2, 60], [0, -1, 0]] : [[2, 4, 52], [0.5, -1, 0]],
  build(g, S) {
    this.N = new Nucleus(g, { A: 56, Z: 26, seed: 9, pad: 0.6, k: 0.5 }); this.N.g.position.y = NY;
    this.halo = put(glowSprite(C.warm, 17, 0.1), 0, NY); g.add(this.halo);
    this.beam = new Pool(g, 40, 0.5, true); this.trail = new Pool(g, 260, 0.32); this.flashes = new GlowPts(g, 12, 4, C.warm);
    // the piles
    this.tok = new Pool(g, 3 * 64, 0.48, true);
    const base = []; PX.forEach((x) => base.push(x - 5.4, YP - 0.1, 0, x + 5.4, YP - 0.1, 0)); g.add(segs(base, C.soft, 0.8));
    this.lName = PX.map((x, k) => { const l = put(label(NAMES[k], { size: 1.05, weight: 600, anchor: 'center', color: k === 0 ? NEU_TXT : k === 2 ? WARM_TXT : INK }), x, YP - 1.4); g.add(l); return l; });
    this.lPct = PX.map((x) => { const l = put(dynLabel({ size: 0.95, anchor: 'center', color: SOFT }), x, YP - 2.8); g.add(l); return l; });
    this.lTop = put(dynLabel({ size: 1.05, anchor: 'center', color: FAINT }), 0, NY + 11.5); g.add(this.lTop);
    this.r = rng(404); this.list = []; this.ej = []; this.fl = []; this.fates = []; this.ft = []; this.acc = 0; this.glowN = 0; this.beamE = -1; this.clock = 0;
    this.pickables = [this.N.shell, this.tok.m];
  },
  pick3(sh) { const u = this.r(); return u < sh[0] ? 0 : u < sh[0] + sh[1] ? 1 : 2; },
  newN(f, x, ang) {
    const b = f === 0 ? R * (0.92 + 0.2 * this.r()) : R * 0.7 * Math.sqrt(this.r()), a = ang ?? this.r() * TAU;
    return { x, y: NY + b * Math.cos(a), z: b * Math.sin(a), b, a, f, st: 0, vx: V, vy: 0, vz: 0 };
  },
  seed(S) {
    this.beamE = S.E; const sh = shares(S.E); this.fates = []; this.ft = [];
    for (let i = 0; i < 30; i++) { this.fates.push(this.pick3(sh)); this.ft.push(-100); }
    // open with neutrons already in flight, one of each fate (as in 2D)
    this.list = [[-27, 2, 0.3], [-17, 2, 2.4], [-22, 0, 1.1], [-11.6, 1, 4.0], [-30, 2, 5.2]].map(([x, f, a]) => this.newN(f, x, a));
    this.ej = []; this.glowN = 0.7;
  },
  enter(S) { S.set('mode', 'ledger'); this.seed(S); },
  frame(S, dt) {
    const E = clamp(S.E, 1, 60), sh = shares(E); this.clock += dt;
    if (Math.abs(E - this.beamE) > 1.5) {   // a new energy: keep the last few, let the piles refill (reduced motion: refill at once)
      this.beamE = E;
      if (dt > 0) { this.fates = this.fates.slice(-6); this.ft = this.ft.slice(-6); }
      else { this.fates = []; this.ft = []; for (let i = 0; i < 30; i++) { this.fates.push(this.pick3(sh)); this.ft.push(-100); } }
    }
    // spawn one every 0.22 s
    this.acc += dt; while (this.acc > 0.22) { this.acc -= 0.22; if (this.list.length < 26) this.list.push(this.newN(this.pick3(sh), XIN)); }
    this.glowN *= Math.exp(-dt * 0.6);
    const push = (f) => { this.fates.push(f); this.ft.push(this.clock); if (this.fates.length > 60) { this.fates.shift(); this.ft.shift(); } };
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const contact = -Math.sqrt(Math.max(0, R * R - p.b * p.b * 0.8));
      if (p.st === 0 && p.x >= contact) {
        if (p.f === 0) { p.st = 1; p.vx = V * 0.88; p.vy = Math.cos(p.a) * V * 0.32; p.vz = Math.sin(p.a) * V * 0.32; this.fl.push({ x: p.x, y: p.y, z: p.z, t: this.clock }); push(0); }
        else if (p.f === 1) {
          const ang = (this.r() - 0.5) * 1.2, az = this.r() * TAU, s = V * 1.9;
          this.ej.push({ x: p.x + R * 0.2, y: p.y, z: p.z, vx: Math.cos(ang) * s, vy: Math.sin(ang) * Math.cos(az) * s, vz: Math.sin(ang) * Math.sin(az) * s, pro: this.r() < 0.45 });
          this.glowN = Math.min(1.5, this.glowN + 0.08); push(1); this.list.splice(i, 1); continue;
        } else { p.st = 3; p.tx = (this.r() - 0.5) * R * 0.6; p.ty = NY + (this.r() - 0.5) * R * 0.6; p.tz = (this.r() - 0.5) * R * 0.6; }
      }
      if (p.st === 3) {
        const k = Math.min(1, dt * 6); p.vx = p.vy = p.vz = 0; p.x += (p.tx - p.x) * k; p.y += (p.ty - p.y) * k; p.z += (p.tz - p.z) * k;
        if (Math.hypot(p.tx - p.x, p.ty - p.y, p.tz - p.z) < 0.3) { this.glowN = Math.min(1.5, this.glowN + 0.25); push(2); this.list.splice(i, 1); continue; }
      }
      if (p.x > 40 || Math.abs(p.y - NY) > 30 || Math.abs(p.z) > 30) this.list.splice(i, 1);
    }
    for (let i = this.ej.length - 1; i >= 0; i--) { const e = this.ej[i]; e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt; if (e.x > 40 || Math.abs(e.y - NY) > 30 || Math.abs(e.z) > 30) this.ej.splice(i, 1); }
    // draw the particles and their short trails
    this.beam.begin(); this.trail.begin();
    for (const p of this.list) {
      const fade = p.st === 3 ? clamp(Math.hypot(p.tx - p.x, p.ty - p.y, p.tz - p.z) / 1.5, 0.15, 1) : 1;
      this.beam.add(p.x, p.y, p.z, C.neutron, fade, 1.2);
      for (let k = 1; k < 6; k++) this.trail.add(p.x - p.vx * 0.03 * k, p.y - p.vy * 0.03 * k, p.z - p.vz * 0.03 * k, C.neutron, 1 - k * 0.14, 0.7 - k * 0.11);
    }
    for (const e of this.ej) {
      const col = e.pro ? C.proton : C.neutron; this.beam.add(e.x, e.y, e.z, col, 1, 1.3);
      for (let k = 1; k < 8; k++) this.trail.add(e.x - e.vx * 0.02 * k, e.y - e.vy * 0.02 * k, e.z - e.vz * 0.02 * k, col, 1 - k * 0.1, 0.75 - k * 0.09);
    }
    this.beam.end(); this.trail.end();
    this.flashes.begin(); for (let i = this.fl.length - 1; i >= 0; i--) { const f = this.fl[i], a = 1 - (this.clock - f.t) / 0.6; if (a <= 0) { this.fl.splice(i, 1); continue; } this.flashes.add(f.x, f.y, f.z, 1.4 * a); } this.flashes.end();
    // the nucleus glows with the swallowed energy
    this.N.deform(() => 1, S.time, 0.05 + 0.05 * this.glowN, 'round'); this.N.heat(0.45 * clamp(this.glowN / 1.5, 0, 1)); this.halo.material.opacity = 0.05 + 0.12 * this.glowN;
    // the piles: 8 to a row, newest tokens pop in
    const cnt = [0, 0, 0]; this.tok.begin();
    this.fates.forEach((f, j) => {
      const n = cnt[f]++, row = Math.floor(n / 8), col = n % 8, age = this.clock - this.ft[j];
      this.tok.add(PX[f] + (col - 3.5) * TOK, YP + 0.5 + row * TOK, 0, FCOL[f], REDUCED || age > 0.3 ? 1 : smooth(0, 0.3, age) * 1.3, f === 1 ? 0.9 : 1.1);
    });
    this.tok.end();
    const tot = this.fates.length || 1;
    this.lPct.forEach((l, k) => l.set(`${Math.round((100 * cnt[k]) / tot)}% seen · model ${Math.round(sh[k] * 100)}%`));
    this.lTop.set(`${E.toFixed(1)} MeV neutrons on a medium-mass nucleus (illustrative shares)`);
    this.cnt = cnt;
  },
  tip(hit, S) {
    if (!hit) return '';
    if (hit.object === this.N.shell) return '<b>The nucleus</b><br>It glows warmer each time a neutron is swallowed and its energy shared.';
    if (hit.object === this.tok.m) { const c = this.cnt || [0, 0, 0], f = this.fates[hit.instanceId]; if (f == null) return ''; return `<b>${NAMES[f]}</b><br>${c[f]} of the last ${this.fates.length} neutrons`; }
    return '';
  },
};
export default ledger;
