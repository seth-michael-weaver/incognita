/* Chapter 13 in 3D (Fission neutrons): the parts the three scenes share. The physics and numbers are the 2D chapter's
 * (js/ch/fisout.js): thermal-neutron fission of uranium-235; nu prompt neutrons per fission drawn from the measured
 * P(nu) = 0.0317, 0.172, 0.3363, 0.3038, 0.1268, 0.0266, 0.0026, 0.0002 (nu = 0..7, mean 2.41); their energies from the
 * Watt spectrum f(E) ~ exp(-E/a) sinh(sqrt(b E)), a = 0.988 MeV, b = 2.249 /MeV, sampled as OpenMC does; delayed
 * neutrons 0.0158 per fission, their waits from the six Keepin groups. The same generator (rng(71)) drives the samples.
 *
 * The show: one fission at a time, in 3D. A neutron flies in and a uranium nucleus of 236 nucleons (235 + the one it
 * caught, 92 of them protons) stretches, necks and tears into two fragments, which fly apart (the light one faster: equal
 * and opposite momenta). Then the fragments boil off their prompt neutrons: blue nucleons from their surfaces that fly
 * free, faster the more energy they carry (speed ~ sqrt(E)). What happens to those neutrons depends on the step: they
 * fly away and are counted (step 1), fly into the bin of their energy on the right chart (step 2), or join the
 * "prompt" ball at the start of the clock (step 3). A fission's numbers join the charts when the picture shows them
 * arrive, so the bars never move ahead of the story. The buttons add 100 or 1000 fissions at once (exactly as in 2D);
 * a stream of tokens from the nucleus carries them into the bars, which rise as the tokens land. */
import { THREE, C, HEX, clamp, lerp, smooth, ease, TAU, rng, SMALL, REDUCED, label, dynLabel, glowSprite, Pool, Sparks, nucleonMesh } from '../engine.js?v=1c56e83d';

export const INK = HEX(C.ink), SOFT = HEX(C.soft), FAINT = HEX(C.faint), BLUE = HEX(C.neutron), WARM = HEX(C.warm), LBLUE = '#8cbcff';
export const put = (o, x, y, z = 0) => { o.position.set(x, y, z); return o; };
export const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Color();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3(), _p = new THREE.Vector3(), XAX = new THREE.Vector3(1, 0, 0);

// ---------------------------------------------------------------- the 2D chapter's physics
export const PNU = [0.0317, 0.172, 0.3363, 0.3038, 0.1268, 0.0266, 0.0026, 0.0002], NUD = 0.0158, WA = 0.988, WB = 2.249;
export const GRP = [[55.72, 0.033], [22.72, 0.219], [6.22, 0.196], [2.3, 0.395], [0.61, 0.115], [0.23, 0.042]];
export const NU_MEAN = PNU.reduce((s, p, i) => s + p * i, 0), PNU_MAX = Math.max(...PNU);
export const watt = (E) => Math.exp(-E / WA) * Math.sinh(Math.sqrt(WB * E));
export const NB = 30, EB = 10 / NB;   // the energy chart: 30 bins of 1/3 MeV from 0 to 10 MeV
export const [W_NORM, W_PEAK, E_PEAK] = (() => { let n = 0, pk = 0, ep = 0; for (let i = 0; i < 4000; i++) { const e = (i + 0.5) * 0.005, w = watt(e); n += w * 0.005; if (w > pk) { pk = w; ep = e; } } return [n, pk, ep]; })();
export const SPD = 20;                 // the delayed-neutron clock runs 20 times fast, as in 2D
const r = rng(71);
// OpenMC watt_spectrum: a Maxwellian w (temperature a), then E = w + a^2 b / 4 + (2u - 1) sqrt(a^2 b w)
function sampleWatt() { const c = Math.cos(Math.PI * r() / 2), w = -WA * (Math.log(1 - r()) + Math.log(1 - r()) * c * c); return w + WA * WA * WB / 4 + (2 * r() - 1) * Math.sqrt(WA * WA * WB * w); }
function sampleNu() { let u = r(), k = 0; while (k < 7 && u > PNU[k]) { u -= PNU[k]; k++; } return k; }
function sampleDelay() { let u = r(), k = 0; while (k < 5 && u > GRP[k][1]) { u -= GRP[k][1]; k++; } return -Math.log(1 - r()) * GRP[k][0] / Math.LN2; }
// rng(71)'s very first fission frees 0 neutrons (a 3 % case): as the first one every visitor sees it would contradict
// "two or three", so that one draw is skipped (the same as starting the generator one fission later; nothing else changes)
sampleNu(); r();
export const fmtE = (E) => (E < 1 ? E.toFixed(2) : E.toFixed(1)) + ' MeV';

// ---------------------------------------------------------------- the timetable of one shown fission (seconds)
export const T_IN = 0.6, T_SC = 1.15, T_EM = 1.25, T_CNT = 2.1, T_TOK = 0.45, PERIOD = 2.7, LIFE = 4.6;
const KV = 4.4;                         // a free neutron's speed on screen: KV sqrt(E / MeV) units per second
const tfSort = (E) => clamp(1.9 / (0.6 + 0.45 * Math.sqrt(E)), 0.55, 2.0);   // step 2: faster neutrons reach their bin sooner

// ---------------------------------------------------------------- the chapter's state and buttons (as in 2D)
export function setupState(S) {
  const F = (S.fo = { n: 0, nuH: new Array(8).fill(0), eH: new Array(NB).fill(0), nP: 0, sumE: 0, del: [], ev: [], rain: [], seq: 0, batchT: -100, batchN: 0 });
  S.ft = 0;
  S.on('f100', () => batch(S, 100)); S.on('f1000', () => batch(S, 1000));
  S.on('clear', () => { F.n = 0; F.nuH.fill(0); F.eH.fill(0); F.nP = 0; F.sumE = 0; F.del.length = 0; F.rain.length = 0; F.ev.forEach((e) => { e.counted = true; e.void = true; e.binned.fill(true); }); });
}
function binOne(F, E) { F.sumE += E; if (E < 10) F.eH[Math.min(NB - 1, Math.floor(E / EB))]++; }
function countFission(S, e) { const F = S.fo; F.n++; F.nuH[e.nu]++; F.nP += e.nu; if (e.del >= 0) F.del.push({ t: e.del, born: e.t0 }); e.counted = true; }
function settle(S, e) { if (!e.counted) countFission(S, e); e.es.forEach((E, k) => { if (!e.binned[k]) { binOne(S.fo, E); e.binned[k] = true; } }); }
/** a neutron of a shown fission has landed in its energy bin (step 2) */
export function binNeutron(S, e, k) { if (e.binned[k]) return; binOne(S.fo, e.es[k]); e.binned[k] = true; }
/** one shown fission: sampled now (same order of draws as the 2D page), counted when the picture gets there */
export function fire(S) {
  const F = S.fo, nu = sampleNu(), es = []; for (let i = 0; i < nu; i++) es.push(sampleWatt());
  const del = r() < NUD ? sampleDelay() : -1;
  F.ev.push({ t0: S.time, nu, es, del, counted: false, binned: es.map(() => false), vis: makeVis(nu, ++F.seq) });
  while (F.ev.length > 3) settle(S, F.ev.shift());
}
/** the buttons: n fissions at once, counted at once (as in 2D); a stream of tokens shows them going into the bars */
function batch(S, n) {
  const F = S.fo, cNu = new Array(8).fill(0), cE = new Array(NB).fill(0);
  for (let i = 0; i < n; i++) {
    const nu = sampleNu();
    for (let k = 0; k < nu; k++) { const e = sampleWatt(); F.sumE += e; if (e < 10) { const b = Math.min(NB - 1, Math.floor(e / EB)); F.eH[b]++; cE[b]++; } }
    F.n++; F.nuH[nu]++; cNu[nu]++; F.nP += nu;
    if (r() < NUD) F.del.push({ t: sampleDelay(), born: S.time });
  }
  F.batchT = S.time; F.batchN = n;
  if (REDUCED) return;
  const vr = rng(++F.seq * 4111 + 7), items = [];
  const add = (kind, counts, K) => {
    const tot = counts.reduce((a, b) => a + b, 0); if (!tot) return;
    counts.forEach((c, b) => { const k = Math.round((c * K) / tot); if (!k) return;
      for (let j = 0; j < k; j++) items.push({ kind, b, w: c / k, ts: 1.1 * Math.pow(vr(), 0.85), tf: 0.75 + 0.35 * vr(), ox: (vr() - 0.5) * 2.6, oy: (vr() - 0.5) * 1.8, oz: (vr() - 0.5) * 2.2, cy: 2 + 2.5 * vr() }); });
  };
  add(0, cNu, SMALL ? 50 : 110); add(1, cE, SMALL ? 170 : 380);
  F.rain.push({ t0: S.time, items }); while (F.rain.length > 4) F.rain.shift();
}
/** every frame: the clock of shown fissions (a new one every PERIOD seconds), and their counting */
export function tick(S, dt, landMode) {
  const F = S.fo;
  if (!REDUCED && dt > 0) { S.ft += dt; if (S.ft > PERIOD) { S.ft = 0; fire(S); } }
  for (const e of F.ev) {
    const a = S.time - e.t0; if (a < T_CNT) continue;
    if (!e.counted) countFission(S, e);
    if (!landMode) e.es.forEach((E, k) => { if (!e.binned[k]) { binOne(F, E); e.binned[k] = true; } });
  }
  if (F.ev.length && S.time - F.ev[0].t0 > LIFE) settle(S, F.ev.shift());
  // the tokens of a button press still in the air: the bars show the counts without them, and rise as they land
  PEND.nu.fill(0); PEND.e.fill(0);
  if (F.rain.length && S.time - F.rain[0].t0 > 2.6) F.rain.shift();
  for (const R of F.rain) for (const it of R.items) if (S.time < R.t0 + it.ts + it.tf) (it.kind ? PEND.e : PEND.nu)[it.b] += it.w;
}
export const PEND = { nu: new Float64Array(8), e: new Float64Array(NB) };
/** a fission to show when nothing moves (reduced motion): a fixed sample, not counted */
const DEMO = (() => { return { t0: 0, nu: 3, es: [0.84, 2.31, 1.37], del: -1, counted: true, binned: [true, true, true], vis: null, demo: true }; })();
/** on entering a step: a fission starts soon if none is under way */
export function kick(S) { const F = S.fo, l = F.ev[F.ev.length - 1]; if (!l || S.time - l.t0 > PERIOD - 0.2) S.ft = Math.max(S.ft, PERIOD - 0.35); }

// ---------------------------------------------------------------- the nucleus: 236 nucleons, and how they split
const A0 = 236, Z0 = 92, NL = 96, NH = A0 - NL, DIA = 1.56;
/** a liquid drop of A balls: random points squeezed together while overlaps are pushed apart (as chapter 1 packs iron) */
function tight(A, seed) {
  const q = rng(seed), R = 1.16 * Math.cbrt(A), P = [];
  while (P.length < A) { const p = new THREE.Vector3(q() * 2 - 1, q() * 2 - 1, q() * 2 - 1); if (p.lengthSq() <= 1) P.push(p.multiplyScalar(R)); }
  const d = new THREE.Vector3();
  for (let it = 0; it < 110; it++) {
    if (it < 85) for (const p of P) p.multiplyScalar(0.986);
    for (let i = 0; i < A; i++) for (let j = i + 1; j < A; j++) {
      d.subVectors(P[j], P[i]); const L2 = d.lengthSq(); if (L2 >= DIA * DIA) continue; const L = Math.sqrt(L2) || 1e-3;
      d.multiplyScalar((DIA - L) / (2 * L)); P[i].sub(d); P[j].add(d);
    }
  }
  const c = new THREE.Vector3(); P.forEach((p) => c.add(p)); c.divideScalar(A); P.forEach((p) => p.sub(c)); return P;
}
let NUC = null;
export function nuc() {
  if (NUC) return NUC;
  const P = tight(A0, 23), q = rng(91), key = P.map(() => q()), prot = new Array(A0).fill(false);
  [...P.keys()].sort((a, b) => key[a] - key[b]).slice(0, Z0).forEach((i) => (prot[i] = true));
  const byX = [...P.keys()].sort((a, b) => P[a].x - P[b].x), PF = [tight(NL, 31), tight(NH, 47)];
  const frag = new Int8Array(A0), home = new Array(A0), RF = PF.map((Pf) => Math.max(...Pf.map((p) => p.length())) + 0.78);
  [byX.slice(0, NL), byX.slice(NL)].forEach((list, f) => { const s = [...PF[f].keys()].sort((a, b) => PF[f][a].x - PF[f][b].x); list.forEach((i, k) => { frag[i] = f; home[i] = PF[f][s[k]].clone(); }); });
  const D0 = RF[0] + RF[1] - 0.6, c0 = [(-D0 * NH) / A0, (D0 * NL) / A0];
  // the neutrons each fragment can boil off: surface neutrons, spread out over the fragment, the front one first
  const cand = [0, 1].map((f) => {
    const sg = f ? 1 : -1, ids = [...Array(A0).keys()].filter((i) => frag[i] === f && !prot[i]).sort((a, b) => home[b].length() - home[a].length()).slice(0, 40), out = [];
    out.push(ids.reduce((b, i) => (home[i].x * sg > home[b].x * sg ? i : b), ids[0]));
    while (out.length < 7) { let best = -1, bd = -1; for (const i of ids) { if (out.includes(i)) continue; const u = home[i].clone().normalize(); const m = Math.min(...out.map((j) => u.distanceTo(home[j].clone().normalize()))); if (m > bd) { bd = m; best = i; } } out.push(best); }
    return out;
  });
  // the fragments fly apart from rest, quickly reaching full speed; momentum is shared, so the light one is faster
  const V = 11.5, VF = [(2 * V * NH) / A0, (2 * V * NL) / A0];
  const R = Math.max(...P.map((p) => p.length())) + 0.78;
  return (NUC = { P, prot, frag, home, c0, RF, R, cand, VF });
}
const TAUF = 0.14, cOff = (N, f, s) => (f ? 1 : -1) * N.VF[f] * (s - TAUF * (1 - Math.exp(-s / TAUF)));
/** how one shown fission looks: its axis, and which surface neutrons leave, when, and in which direction */
function makeVis(nu, seq) {
  const N = nuc(), vr = rng(seq * 7919 + 17), ang = (vr() - 0.5) * 1.5;
  const dir = new THREE.Vector3(Math.cos(ang), (vr() - 0.5) * 0.45, Math.sin(ang)).normalize(); if (vr() < 0.5) dir.negate();
  const qv = new THREE.Quaternion().setFromUnitVectors(XAX, dir).multiply(new THREE.Quaternion().setFromAxisAngle(XAX, vr() * TAU));
  const f0 = vr() < 0.5 ? 0 : 1, used = [0, 0], em = [], emAt = new Map();
  for (let j = 0; j < nu; j++) {
    const f = (j + f0) % 2, i = N.cand[f][used[f]++ % 7], te = T_EM + 0.1 * j + 0.04 * vr();
    em.push({ i, f, te, dir: N.home[i].clone().normalize().add(new THREE.Vector3(f ? 0.6 : -0.6, 0, 0)).normalize() }); emAt.set(i, te);
  }
  return { q: qv, em, emAt };
}
DEMO.vis = makeVis(3, 5);

// ---------------------------------------------------------------- the show
/** One fission at a time at `at`. mode: 'count' (neutrons fly off, numbered), 'sort' (each flies into the bin of its
 *  energy: opts.target(E, out)), 'prompt' (all fly into the prompt ball: opts.target(E, out)). */
export class Show {
  constructor(g, at, mode, opts = {}) {
    this.g = g; this.at = at.clone(); this.mode = mode; this.opts = opts; this.k = SMALL ? 0.36 : 0.42; const N = nuc();
    this.grp = new THREE.Group(); this.grp.position.copy(at); this.grp.scale.setScalar(this.k); g.add(this.grp);
    this.mesh = nucleonMesh(A0); this.mesh.frustumCulled = false;
    for (let i = 0; i < A0; i++) this.mesh.setColorAt(i, _c.setHex(N.prot[i] ? C.proton : C.neutron));
    this.mesh.instanceColor.needsUpdate = true; this.grp.add(this.mesh);
    this.heat = glowSprite(C.warm, 20, 0); this.flash = glowSprite(C.warm, 30, 0); this.grp.add(this.heat, this.flash);
    this.free = new Pool(g, 30, 0.34, true); this.sparks = new Sparks(g, SMALL ? 220 : 460, 0.1);
    this.tags = []; for (let i = 0; i < 10; i++) { const l = dynLabel({ size: mode === 'sort' ? 0.82 : 0.9, anchor: mode === 'sort' ? (i % 2 ? 'right' : 'left') : 'center', weight: 700, color: LBLUE }); l.visible = false; l.renderOrder = 7; l.material.depthTest = false; g.add(l); this.tags.push(l); }
    const capY = SMALL ? 3.0 : 4.9;   // the caption sits above the nucleus: the neutrons fly off below and to the sides
    this.cap = put(dynLabel({ size: 0.95, anchor: 'center', weight: 600, color: INK }), at.x, at.y + capY, 1); g.add(this.cap);
    this.burst = dynLabel({ size: 1.0, anchor: 'center', weight: 700, color: WARM }); this.burst.visible = false; this.burst.renderOrder = 8; this.burst.material.depthTest = false; g.add(this.burst);
    this.pos = new Array(A0).fill(0).map(() => new THREE.Vector3()); this.lastCap = '';
  }
  /** a point of the shown fission's local frame, in the scene */
  toScene(e, v, out) { return out.copy(v).applyQuaternion(e.vis.q).multiplyScalar(this.k).add(this.at); }
  /** where nucleon i of fission e is at age a (local frame) */
  place(e, i, a, out) {
    const N = nuc(), f = N.frag[i];
    if (a < T_IN) return out.copy(N.P[i]);
    if (a < T_SC) { const u = ease(smooth(T_IN, T_SC, a)); out.copy(N.home[i]); out.x += N.c0[f]; out.lerpVectors(N.P[i], out, u); const w = 1 + 0.05 * Math.sin(a * 30) * smooth(T_IN, T_IN + 0.2, a); out.x *= w; return out; }
    out.copy(N.home[i]); out.x += N.c0[f] + cOff(N, f, a - T_SC); return out;
  }
  update(S, dt) {
    const F = S.fo, N = nuc(), live = !REDUCED, evs = live ? F.ev : [DEMO], aStat = this.mode === 'count' ? 1.85 : this.mode === 'sort' ? 1.95 : 1.62;
    const age = (e) => (live ? S.time - e.t0 : aStat), last = evs[evs.length - 1], t = S.time;
    // ---- the nucleus of the latest fission
    const a = last ? age(last) : -1;
    if (last) this.grp.quaternion.copy(last.vis.q);
    const sc0 = !last ? 1 : smooth(0, 0.15, a) * (1 - smooth(2.2, 2.7, a)), jig = 0.07 + (last && a > T_IN && a < T_SC + 0.1 ? 0.22 * smooth(T_IN, T_SC, a) : 0);
    for (let i = 0; i < A0; i++) {
      const p = this.pos[i]; if (last) this.place(last, i, a, p); else p.copy(N.P[i]);
      if (live) { p.x += jig * Math.sin(t * 3.1 + i * 1.7); p.y += jig * Math.sin(t * 2.7 + i * 2.3); p.z += jig * Math.sin(t * 3.4 + i * 0.9); }
      const te = last ? last.vis.emAt.get(i) : undefined, gone = te !== undefined && a >= te;
      _s.setScalar(gone || sc0 < 0.01 ? 1e-3 : sc0); this.mesh.setMatrixAt(i, _m.compose(p, _q.identity(), _s));
    }
    this.mesh.instanceMatrix.needsUpdate = true; this.mesh.boundingSphere = null;
    // heat while it stretches; a flash when it tears
    const heat = !last ? 0.1 : a < T_IN ? 0.1 * sc0 : a < T_SC ? 0.1 + 0.18 * smooth(T_IN, T_SC, a) : 0.28 * (1 - smooth(T_SC, T_SC + 0.5, a));
    this.heat.material.opacity = heat; this.heat.scale.setScalar(20 + (a > T_IN && a < T_SC ? 6 * smooth(T_IN, T_SC, a) : 0));
    this.flash.material.opacity = last && a >= T_SC ? 0.55 * Math.exp(-(a - T_SC) * 7) : 0;
    // ---- free neutrons: the one coming in, and the prompt ones of every fission still on screen
    this.free.begin(); let nt = 0;
    if (last && live && a < T_IN) {
      _a.set(-12, 2.2, 2.5).add(this.at); _b.copy(_a).sub(this.at).normalize().multiplyScalar(N.R * this.k).add(this.at);
      _p.lerpVectors(_a, _b, smooth(0, T_IN, a) * 0.3 + 0.7 * (a / T_IN)); this.free.add(_p.x, _p.y, _p.z, C.neutron, 1, 1.4);
      if (dt > 0) this.sparks.spawn(_p, _d.set(0, 0, 0), C.neutron, 0.35, 0.8, 1.6);
    }
    for (const e of evs) {
      const ae = age(e); if (ae < T_EM) continue;
      e.vis.em.forEach((m, k) => {
        const tt = ae - m.te; if (tt < 0 || m.i === undefined) return; const E = e.es[k];
        this.place(e, m.i, m.te, _e); this.toScene(e, _e, _a); _d.copy(m.dir).applyQuaternion(e.vis.q); if (_d.z < 0) { _d.z *= -0.5; _d.normalize(); }
        let vis = 1;
        if (this.mode === 'count') { _p.copy(_a).addScaledVector(_d, KV * Math.sqrt(E) * tt); vis = 1 - smooth(0.85, 1.35, tt); }
        else {
          const TF = this.mode === 'sort' ? tfSort(E) : 0.6 + 0.06 * k, u = tt / TF;
          if (u >= 1) { if (live && this.opts.onLand) this.opts.onLand(e, k); return; }
          this.opts.target(E, _b); _e.copy(_a).addScaledVector(_d, this.mode === 'sort' ? 2.4 : 1.6); _e.y += this.mode === 'sort' ? 2.2 : 0.5;
          const w = this.mode === 'sort' ? u : ease(u), w1 = 1 - w; _p.set(0, 0, 0).addScaledVector(_a, w1 * w1).addScaledVector(_e, 2 * w * w1).addScaledVector(_b, w * w);
        }
        if (vis <= 0.01) return;
        this.free.add(_p.x, _p.y, _p.z, C.neutron, vis, 1.5);
        if (dt > 0 && vis > 0.3) this.sparks.spawn(_p, _d.set(0, 0, 0), C.neutron, 0.32, 0.75 * vis, 1.7);
        if (this.mode !== 'prompt' && nt < this.tags.length && tt > 0.1) {
          const l = this.tags[nt++]; l.visible = true; l.set(this.mode === 'count' ? String(k + 1) : fmtE(E)); if (this.mode === 'sort') l.position.set(_p.x + (nt % 2 ? 0.45 : -0.45), _p.y + 0.35, _p.z); else l.position.set(_p.x, _p.y + 0.85, _p.z);
          l.material.opacity = smooth(0.1, 0.25, tt) * Math.min(1, vis * 1.5);
        }
      });
    }
    for (let i = nt; i < this.tags.length; i++) this.tags[i].visible = false;
    this.free.end(); this.sparks.update(dt);
    // ---- what is happening, in words, under the nucleus
    let cap = this.lastCap || 'one fission at a time', col = INK;
    if (last) {
      const nu = last.nu;
      if (!live) cap = this.mode === 'count' ? 'one fission: two fragments and the 3 neutrons they freed' : this.mode === 'sort' ? 'one fission: each neutron goes to the bin of its energy' : 'one fission: its prompt neutrons go straight to the ball';
      else if (a < T_IN) cap = 'a neutron hits a uranium-235 nucleus';
      else if (a < T_SC) { cap = 'the nucleus stretches and tears in two'; col = WARM; }
      else if (a < T_CNT - T_TOK) { cap = nu ? 'the two fragments fly apart and boil off neutrons' : 'the two fragments fly apart'; col = WARM; }
      else if (!nu) cap = 'this fission freed no neutrons at all';
      else if (this.mode === 'count') { cap = `this fission freed ${nu} neutron${nu > 1 ? 's' : ''}`; col = LBLUE; }
      else if (this.mode === 'sort') { cap = `${nu} neutron${nu > 1 ? 's' : ''}, each into the bin of its energy`; col = LBLUE; }
      else { cap = `${nu} prompt neutron${nu > 1 ? 's' : ''}, all out at once`; col = LBLUE; }
    }
    this.lastCap = cap; this.cap.set(cap, col);
    // ---- a button press: the tokens stream out of the nucleus
    const bt = t - F.batchT, bon = live && bt >= 0 && bt < 1.8;
    this.burst.visible = bon; if (bon) { this.burst.set(`+${F.batchN} fissions`); if (SMALL) this.burst.position.set(this.at.x + 5.2, this.at.y + 0.6 - 0.6 * smooth(0, 1.8, bt), this.at.z + 1); else this.burst.position.set(this.at.x, this.at.y - 4.4 - 0.6 * smooth(0, 1.8, bt), this.at.z + 1); this.burst.material.opacity = smooth(0, 0.15, bt) * (1 - smooth(1.2, 1.8, bt)); }
  }
}

// ---------------------------------------------------------------- the two charts (as in 2D: bars scaled to the tallest)
const nice = (x) => { const p = Math.pow(10, Math.floor(Math.log10(Math.max(x, 1e-9)))), m = x / p; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p; };
const TOPF = 0.86;   // the tallest bar (or line) reaches this share of the chart's height
function fadeAll(list, f) { list.forEach((o) => { o.material.transparent = true; o.material.opacity = f * (o.userData.op ?? 1); }); }

/** Left chart: how many fissions freed 0, 1, ... 7 neutrons (blue bars); a light line on each bar = the measured share. */
export class MultChart {
  constructor(g, { x0, x1, y0, H, focus = 1 }) {
    Object.assign(this, { x0, x1, y0, H, f: focus }); const bw = (this.bw = (x1 - x0) / 8), KL = SMALL ? 1.1 : 1;
    this.X = (v) => x0 + (v + 0.5) * bw; this.h = new Float64Array(8); this.l = new Float64Array(8); this.prev = new Float64Array(8); this.pt = new Float64Array(8).fill(-100); this.init = false;
    const geo = new THREE.BoxGeometry(bw * 0.62, 1, 0.8); geo.translate(0, 0.5, 0);
    const lgeo = new THREE.BoxGeometry(bw * 0.86, 0.11, 1.0), lmat = new THREE.MeshBasicMaterial({ color: 0xd2d9e4, transparent: true });
    const pgeo = new THREE.BoxGeometry(bw * 0.96, H + 1, 1.4); pgeo.translate(0, (H + 1) / 2, 0);
    this.bars = []; this.lines = []; this.cnt = []; this.fade = [lmat]; this.labs = []; this.pickables = [];
    for (let v = 0; v < 8; v++) {
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: C.neutron, emissive: C.neutron, emissiveIntensity: 0.32, roughness: 0.35, metalness: 0.1, transparent: true }));
      put(m, this.X(v), y0, 0); g.add(m); this.bars.push(m); this.fade.push(m.material);
      const ln = put(new THREE.Mesh(lgeo, lmat), this.X(v), y0, 0.05); g.add(ln); this.lines.push(ln);
      const pk = put(new THREE.Mesh(pgeo, new THREE.MeshBasicMaterial()), this.X(v), y0, 0); pk.visible = false; pk.userData.nu = v; g.add(pk); this.pickables.push(pk);
      const tl = put(label(String(v), { size: 0.95 * KL, anchor: 'center', color: SOFT, weight: 600 }), this.X(v), y0 - 0.8 * KL, 0.5); g.add(tl); this.labs.push(tl);
      const cl = dynLabel({ size: 0.8 * KL, anchor: 'center', color: FAINT }); cl.visible = false; g.add(cl); this.cnt.push(cl); this.labs.push(cl);
    }
    const base = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0 + 0.4, 0.06, 0.06), new THREE.MeshBasicMaterial({ color: C.faint, transparent: true })); put(base, (x0 + x1) / 2, y0, 0.45); g.add(base); this.fade.push(base.material);
    const ttl = put(label('prompt neutrons per fission', { size: 0.95 * KL, anchor: 'center', color: SOFT }), (x0 + x1) / 2, y0 - 2.0 * KL, 0.5);
    const TY = y0 + H + (SMALL ? 1.1 : 0.65), leg = put(label('lines: measured shares', { size: 0.85 * KL, anchor: 'left', color: SOFT }), x0, TY, 0.5);
    this.mean = put(dynLabel({ size: 1.05 * KL, anchor: 'right', color: INK, weight: 600 }), x1, TY, 0.5);
    this.plusT = -100; this.plusV = -1;
    g.add(ttl, leg, this.mean); this.labs.push(ttl, leg, this.mean);
    this.setFocus(focus);
  }
  setFocus(f) { this.f = f; fadeAll(this.bars, f > 0.9 ? 0.95 : 0.6); if (f < 0.9) this.bars.forEach((m) => { m.material.color.setHex(0x1c3566); m.material.emissive.setHex(0x0f2a66); }); this.lines[0].material.opacity = f > 0.9 ? 1 : f * 1.2; this.labs.forEach((l) => (l.material.opacity = Math.max(f, 0.45))); }
  /** the top of bar v, in the scene */
  top(v, out) { return out.set(this.X(v), this.y0 + this.h[v] + 0.1, 0.2); }
  plusOne(v, t) { this.plusV = v; this.plusT = t; }
  update(S, dt) {
    const F = S.fo, d = this.prev, k = !this.init || dt <= 0 ? 1 : 1 - Math.exp(-dt * 9); let nD = 0, mxD = 0;
    const cur = this._cur || (this._cur = new Float64Array(8));
    for (let v = 0; v < 8; v++) { cur[v] = Math.max(0, F.nuH[v] - PEND.nu[v]); nD += cur[v]; mxD = Math.max(mxD, cur[v]); }
    const mx = Math.max(1, mxD, PNU_MAX * Math.max(nD, 1)) / TOPF, H = this.H;
    for (let v = 0; v < 8; v++) {
      if (this.init && cur[v] > d[v] + 0.5) this.pt[v] = S.time; d[v] = cur[v];
      this.h[v] += (H * cur[v] / mx - this.h[v]) * k; this.l[v] += (H * PNU[v] * Math.max(nD, 1) / mx - this.l[v]) * k;
      this.bars[v].scale.y = Math.max(1e-3, this.h[v]); this.lines[v].position.y = this.y0 + this.l[v];
      const p = Math.exp(-(S.time - this.pt[v]) * 4); this.bars[v].material.emissiveIntensity = (this.f > 0.9 ? 0.32 : 0.15) + 0.9 * p; this.bars[v].scale.x = this.bars[v].scale.z = 1 + 0.15 * p;
      const cl = this.cnt[v], hot = !REDUCED && v === this.plusV ? Math.exp(-Math.max(0, S.time - this.plusT) * 2.5) : 0; cl.visible = nD > 0;
      if (cl.visible) { cl.set(String(Math.round(cur[v])), hot > 0.3 ? LBLUE : FAINT); cl.position.set(this.X(v), this.y0 + Math.max(this.h[v], this.l[v]) + 0.6, 0.5); const sy = (SMALL ? 1.1 * 1.35 : 1) * 0.8 * (1 + 0.35 * hot); cl.scale.set(sy * (cl.material.map.image.width / 128), sy, 1); }
    }
    this.mean.set(F.n ? `mean ${(F.nP / F.n).toFixed(2)}` : 'mean –');
    this.init = true;
  }
  tip(v, S) { const F = S.fo, c = F.nuH[v]; return `<b>${v} neutron${v === 1 ? '' : 's'}</b><br>${c} of ${F.n} fissions fired (${F.n ? ((100 * c) / F.n).toFixed(1) : '–'} %)<br>measured share: ${(100 * PNU[v]).toFixed(PNU[v] < 0.01 ? 2 : 1)} %`; }
}

/** Right chart: the prompt neutrons sorted by energy, 30 bins of 1/3 MeV (orange bars); the light line = the Watt shape. */
export class EnergyChart {
  constructor(g, { x0, x1, y0, H, focus = 1, notes = false }) {
    Object.assign(this, { x0, x1, y0, H, f: focus }); const bw = (this.bw = (x1 - x0) / NB), KL = SMALL ? 1.1 : 1;
    this.X = (E) => x0 + ((x1 - x0) * E) / 10; this.h = new Float64Array(NB); this.prev = new Float64Array(NB); this.pt = new Float64Array(NB).fill(-100); this.init = false; this.mx = 1; this.curveK = -1;
    const geo = new THREE.BoxGeometry(bw * 0.8, 1, 0.7); geo.translate(0, 0.5, 0);
    this.bars = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: C.warm, emissiveIntensity: 0.28, roughness: 0.4, metalness: 0.1, transparent: true }), NB);
    this.bars.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.bars.frustumCulled = false; for (let b = 0; b < NB; b++) this.bars.setColorAt(b, _c.setHex(C.warm)); g.add(this.bars);
    // the measured shape: a ribbon (a line with thickness) just in front of the bars
    this.NPT = 121; const pos = new Float32Array(this.NPT * 2 * 3), idx = [];
    for (let i = 0; i < this.NPT - 1; i++) { const a = 2 * i; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); rg.setIndex(idx);
    this.rib = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xd2d9e4, side: THREE.DoubleSide, transparent: true })); this.rib.frustumCulled = false; this.rib.renderOrder = 2; g.add(this.rib);
    // axes: the baseline with a tick at every MeV; light grid lines at round counts
    const tk = [new THREE.Vector3(x0 - 0.2, y0, 0.4), new THREE.Vector3(x1 + 0.2, y0, 0.4)]; for (let E = 0; E <= 10; E++) tk.push(new THREE.Vector3(this.X(E), y0, 0.4), new THREE.Vector3(this.X(E), y0 - 0.3, 0.4));
    this.axis = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(tk), new THREE.LineBasicMaterial({ color: C.soft, transparent: true })); g.add(this.axis);
    this.grid = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(new Array(6).fill(0).map(() => new THREE.Vector3())), new THREE.LineBasicMaterial({ color: 0x3a4560, transparent: true })); this.grid.frustumCulled = false; g.add(this.grid);
    this.labs = []; this.yl = [];
    for (let E = 0; E <= 10; E += 2) { const l = put(label(String(E), { size: 0.9 * KL, anchor: 'center', color: SOFT, weight: 600 }), this.X(E), y0 - 0.85 * KL, 0.5); g.add(l); this.labs.push(l); }
    for (let i = 0; i < 3; i++) { const l = dynLabel({ size: 0.8 * KL, anchor: 'right', color: FAINT }); l.visible = false; g.add(l); this.yl.push(l); this.labs.push(l); }
    const ttl = put(label('prompt-neutron energy (MeV)', { size: 0.95 * KL, anchor: 'center', color: SOFT }), (x0 + x1) / 2, y0 - 2.0 * KL, 0.5);
    const TY = y0 + H + (SMALL ? 1.1 : 0.65), yt = put(label('neutrons', { size: 0.8 * KL, anchor: 'right', color: FAINT }), x0 - 0.3, TY, 0.5);
    this.mean = put(dynLabel({ size: 1.05 * KL, anchor: 'right', color: INK, weight: 600 }), x1, TY, 0.5);
    const leg = put(label('line: measured shape', { size: 0.85 * KL, anchor: 'right', color: SOFT }), x1, y0 + H - 0.45, 0.5);
    if (SMALL && notes) leg.visible = false;   // phones: the notes on the line say enough, and the chart is short
    g.add(ttl, yt, this.mean, leg); this.labs.push(ttl, yt, this.mean, leg);
    if (notes) {
      this.hump = label(`hump near 1 MeV`, { size: 0.85 * KL, anchor: 'left', color: INK }); this.tail = label('long tail out to 10 MeV →', { size: 0.85 * KL, anchor: 'center', color: INK });
      g.add(this.hump, this.tail); this.labs.push(this.hump, this.tail);
    }
    this.pickables = []; const pgeo = new THREE.BoxGeometry(bw, H + 1, 1.4); pgeo.translate(0, (H + 1) / 2, 0);
    for (let b = 0; b < NB; b++) { const pk = put(new THREE.Mesh(pgeo, new THREE.MeshBasicMaterial()), this.X((b + 0.5) * EB), y0, 0); pk.visible = false; pk.userData.bin = b; g.add(pk); this.pickables.push(pk); }
    this.setFocus(focus);
  }
  setFocus(f) { this.f = f; this.bars.material.opacity = f > 0.9 ? 0.95 : f; this.bars.material.emissiveIntensity = f > 0.9 ? 0.28 : 0.1; this.rib.material.opacity = f > 0.9 ? 1 : f * 1.2; this.axis.material.opacity = Math.max(f, 0.5); this.grid.material.opacity = f; this.labs.forEach((l) => (l.material.opacity = Math.max(f, 0.45))); }
  /** the curve's count at energy E, for the chart's current total */
  curve(E, tot) { return tot * EB * watt(E) / W_NORM; }
  /** the top of the bin holding energy E, in the scene */
  top(E, out) { const b = clamp(Math.floor(E / EB), 0, NB - 1); return out.set(this.X((b + 0.5) * EB), this.y0 + this.h[b] + 0.1, 0.2); }
  topBin(b, out) { return out.set(this.X((b + 0.5) * EB), this.y0 + this.h[b] + 0.1, 0.2); }
  update(S, dt) {
    const F = S.fo, k = !this.init || dt <= 0 ? 1 : 1 - Math.exp(-dt * 9), cur = this._cur || (this._cur = new Float64Array(NB)); let tot = 0, mxD = 0;
    for (let b = 0; b < NB; b++) { cur[b] = Math.max(0, F.eH[b] - PEND.e[b]); tot += cur[b]; mxD = Math.max(mxD, cur[b]); }
    const tc = tot > 0 ? tot : 1, mxT = Math.max(tot > 0 ? 1 : 0, mxD, this.curve(E_PEAK, tc)) / TOPF; this.mx += (mxT - this.mx) * k; this.mx = Math.max(this.mx, mxD / TOPF); const mx = this.mx, H = this.H;
    for (let b = 0; b < NB; b++) {
      if (this.init && cur[b] > this.prev[b] + 0.5) this.pt[b] = S.time; this.prev[b] = cur[b];
      this.h[b] += (H * cur[b] / mx - this.h[b]) * k; const p = Math.exp(-(S.time - this.pt[b]) * 4);
      _s.set(1 + 0.25 * p, Math.max(1e-3, this.h[b]), 1); _p.set(this.X((b + 0.5) * EB), this.y0, 0); this.bars.setMatrixAt(b, _m.compose(_p, _q.identity(), _s)); this.bars.setColorAt(b, _c.setHex(C.warm).multiplyScalar((this.f > 0.9 ? 0.8 : 0.45) * (1 + 0.9 * p)));
    }
    this.bars.instanceMatrix.needsUpdate = true; this.bars.instanceColor.needsUpdate = true;
    // the curve follows the chart's total (redrawn only when its height changes)
    const ck = (H * this.curve(E_PEAK, tc)) / mx;
    if (Math.abs(ck - this.curveK) > 1e-4) {
      this.curveK = ck; const a = this.rib.geometry.attributes.position, th = 0.07, N = this.NPT, y = (E) => this.y0 + (H * this.curve(E, tc)) / mx;
      for (let i = 0; i < N; i++) {
        const E = (10 * i) / (N - 1), x = this.X(E), yy = y(E), dx = this.X(Math.min(10, E + 0.05)) - this.X(Math.max(0, E - 0.05)), dy = y(Math.min(10, E + 0.05)) - y(Math.max(0, E - 0.05)), L = Math.hypot(dx, dy) || 1;
        a.setXYZ(2 * i, x + (dy / L) * th, yy - (dx / L) * th, 0.42); a.setXYZ(2 * i + 1, x - (dy / L) * th, yy + (dx / L) * th, 0.42);
      }
      a.needsUpdate = true;
      if (this.hump) { this.hump.position.set(this.X(E_PEAK) - 0.4, this.y0 + TOPF * H + 0.55, 0.6); this.tail.position.set(this.X(7), this.y0 + Math.max(2.3, (H * this.curve(5, tc)) / mx + 1.2), 0.6); }
    }
    // round counts up the side
    const st = nice((mx * TOPF) / 2.5), ga = this.grid.geometry.attributes.position; let n = 0;
    for (let i = 0; i < 3; i++) {
      const v = st * (i + 1), yy = this.y0 + (H * v) / mx, on = yy < this.y0 + H * 0.97 && tot > 0, l = this.yl[i];
      l.visible = on; if (on) { l.set(String(Math.round(v))); l.position.set(this.x0 - 0.3, yy, 0.4); ga.setXYZ(2 * i, this.x0, yy, -0.4); ga.setXYZ(2 * i + 1, this.x1, yy, -0.4); n++; } else { ga.setXYZ(2 * i, 0, -1e4, 0); ga.setXYZ(2 * i + 1, 0, -1e4, 0); }
    }
    ga.needsUpdate = true;
    this.mean.set(F.nP ? `mean ${(F.sumE / F.nP).toFixed(2)} MeV` : 'mean –');
    this.init = true;
  }
  tip(b, S) { const F = S.fo, lo = b * EB, hi = lo + EB; return `<b>${lo.toFixed(2)} to ${hi.toFixed(2)} MeV</b><br>${F.eH[b]} prompt neutrons of ${F.nP}`; }
}

/** the tokens of a button press, streaming from the nucleus into the bars (fissions: orange, into the left chart;
 *  neutrons: blue, into the right chart) */
export class Rain {
  constructor(g, at, mult, en) {
    this.at = at.clone(); this.mult = mult; this.en = en;
    this.tok = mult ? new Pool(g, SMALL ? 70 : 140, 0.2) : null; this.neu = en ? new Pool(g, SMALL ? 200 : 420, 0.15) : null;
  }
  update(S) {
    const F = S.fo, t = S.time; this.tok && this.tok.begin(); this.neu && this.neu.begin();
    for (const R of F.rain) for (const it of R.items) {
      const u = (t - R.t0 - it.ts) / it.tf; if (u < 0 || u >= 1) continue;
      const ch = it.kind ? this.en : this.mult, pool = it.kind ? this.neu : this.tok; if (!ch) continue;
      if (it.kind) ch.topBin(it.b, _b); else ch.top(it.b, _b);
      _a.set(this.at.x + it.ox, this.at.y + it.oy, this.at.z + it.oz); _e.set((_a.x + _b.x) / 2, Math.max(_a.y, _b.y) + it.cy, _a.z * 0.5);
      const w = u * u * (1.5 - 0.5 * u), w1 = 1 - w; _p.set(0, 0, 0).addScaledVector(_a, w1 * w1).addScaledVector(_e, 2 * w * w1).addScaledVector(_b, w * w);
      pool.add(_p.x, _p.y, _p.z, it.kind ? C.neutron : C.warm, smooth(0, 0.1, u) * (1 - 0.4 * smooth(0.8, 1, u)), it.kind ? 1.6 : 1.5);
    }
    this.tok && this.tok.end(); this.neu && this.neu.end();
  }
}
