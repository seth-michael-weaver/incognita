import { THREE, C, HEX, clamp, smooth, rng, SMALL, label, dynLabel, glowSprite, fresnelBall, dashed, line, Sparks, packNucleons, nucleonMesh, ui } from '../engine.js?v=25825f42';
import { FAINT, INK, SOFT, Z0, _c, _m, _q, _s, _v, bind, put, sup } from './common.js?v=25825f42';

// ================================================================ step 1: a packed ball of protons and neutrons
// The iron nucleus floats above a row of bars (binding energy per nucleon, one bar per isotope). Moving the slider sends
// neutrons in from outside: each one is caught by the nucleons it touches (glowing links snap on and pull it snug), and
// the ball grows a little. Taking one away stretches those links until they snap and the neutron flies off. When nothing
// is happening, the links of one surface nucleon at a time light up: each nucleon holds on only to its nearest neighbours.
const NMIN = 24, NMAX = 38, AMIN = Z0 + NMIN, AMAX = Z0 + NMAX;   // the slider's range: iron-50 .. iron-64
const STABLE = new Set([54, 56, 57, 58]);                          // the iron isotopes found in nature
const PMIN = 8.25, PMAX = 8.85, HMAX = 6, BASE = -13.6, BZ = 2;    // bar axis (as in the 2D chart): 8.25 .. 8.85 MeV
const barH = (p) => HMAX * clamp((p - PMIN) / (PMAX - PMIN), 0.05, 1);
const CY = 4.2, DIA = 1.56, NB = 1.85;                            // nucleus centre height; nucleon diameter; "touching" distance between centres
const BARC = 0x343f56;                                             // the bars (lit square on, so kept dark: the chosen one in orange stands out)
const GRAB = 0.75;                                                 // progress at which a nucleon's links catch (in) or snap (out)
// distance of an outer neutron from its place, by progress u (0 = far away, 1 = in place): a long flight, then a short pull
const off = (u) => (u >= GRAB ? 0.95 * (1 - smooth(GRAB, 1, u)) : 0.95 + 17 * ((GRAB - u) / GRAB) ** 2);
const W_DIR = new THREE.Vector3(0.55, 0.62, 0.5).normalize();     // neutrons come and go up and to the right (world frame)
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _w = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

// The 64 places, packed so neighbours really touch: a seeded random pack, squeezed toward the centre while overlaps are
// pushed apart (a little liquid drop). The 14 places the slider fills or empties are on the surface facing the viewer,
// so every neutron that comes or goes is seen; the inner 50 hold the 26 protons.
function packTight() {
  const pk = packNucleons(AMAX, 11), P = pk.P, n = P.length, d = new THREE.Vector3();
  for (let it = 0; it < 140; it++) {
    for (const p of P) p.multiplyScalar(it < 110 ? 0.985 : 1);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      d.subVectors(P[j], P[i]); const L = d.length(); if (L >= DIA || L < 1e-6) continue;
      d.multiplyScalar((DIA - L) / (2 * L)); P[i].sub(d); P[j].add(d);
    }
  }
  const byR = [...Array(n).keys()].sort((a, b) => P[a].length() - P[b].length()), F = new THREE.Vector3(0.45, 0.35, 1).normalize();
  const shell = byR.slice(n - 30).sort((a, b) => P[b].clone().normalize().dot(F) - P[a].clone().normalize().dot(F)).slice(0, AMAX - AMIN);
  const inner = byR.filter((i) => !shell.includes(i));
  // the most frontal places are the first to change from the default iron-56: slots 56, 55, 57, 54, 58, ...
  const slot = [56, 55, 57, 54, 58, 53, 59, 52, 60, 51, 61, 50, 62, 63].map((a) => a - AMIN), outer = new Array(shell.length);
  shell.forEach((idx, k) => (outer[slot[k]] = idx));
  const order = [...inner, ...outer];
  return { P: order.map((i) => P[i].clone()), key: order.map((i) => pk.key[i]), R: Math.max(...P.map((p) => p.length())) };
}
const build1 = {
  cam: [[0, 6.6, 46.5], [0, -2.0, 0]],
  build(g, S) {
    this.t = 0; this.init = false; this.A = -1; this.hover = -1; this.hoverBar = null;
    const pack = (this.pack = packTight()), P = pack.P;
    this.core = put(new THREE.Group(), 0, CY, 0); this.core.scale.setScalar(1.15); g.add(this.core);
    // the 26 protons sit among the inner 50 places; the outer 14 places are the neutrons the slider adds or removes,
    // so changing the isotope never recolours a nucleon that stays
    this.prot = new Set([...Array(AMIN).keys()].sort((a, b) => pack.key[a] - pack.key[b]).slice(0, Z0));
    this.rad = P.map((p, i) => (p.length() > 0.3 ? p.clone().normalize() : new THREE.Vector3(Math.cos(i), 0.4, Math.sin(i)).normalize()));
    this.nb = P.map((p, i) => P.map((_, j) => j).filter((j) => j !== i && P[j].distanceTo(p) < NB));
    this.u = new Float32Array(AMAX).fill(1); this.pos = P.map((p) => p.clone());
    this.mesh = nucleonMesh(AMAX); this.core.add(this.mesh);
    this.glow = glowSprite(C.warm, 18, 0.15); this.core.add(this.glow);
    this.shell = fresnelBall(1, C.cool, 3.6, 0.2); this.core.add(this.shell);   // the edge of the nucleus: grows, never gets denser
    // the strong-force links of one nucleon: glowing tubes drawn through the balls (x-ray), one draw call
    this.links = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, depthTest: false, toneMapped: false }), 16);
    this.links.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.links.setColorAt(0, _c.set(0)); this.links.count = 0; this.links.frustumCulled = false; this.links.renderOrder = 3; this.core.add(this.links);
    this.sparks = new Sparks(this.core, SMALL ? 140 : 260, 0.13);
    this.halo = glowSprite(C.warm, 3.6, 0); this.halo.renderOrder = 4; this.core.add(this.halo);   // marks the nucleon whose links are lit
    // labels: the isotope above, a running caption below
    // (on a phone the isotope's name sits left of the ball, clear of the floating menu, and the captions are a size up)
    const K = SMALL ? 1.2 : 1, side = SMALL ? 'right' : null, xs = -6.9;
    this.lA = put(dynLabel({ size: 2.2, weight: 600, anchor: side || 'center', color: INK, serif: true }), side ? xs : 0, side ? 6.4 : 12.9);
    this.lP = put(dynLabel({ size: SMALL ? 1.25 : 1.0, weight: 600, anchor: 'right', color: HEX(C.proton) }), side ? xs : -0.42, side ? 4.05 : 10.95);
    this.lPlus = put(label('+', { size: 1.0, anchor: 'center', color: SOFT }), 0, 10.95); this.lPlus.visible = !side;
    this.lN = put(dynLabel({ size: SMALL ? 1.25 : 1.0, weight: 600, anchor: side || 'left', color: HEX(C.neutron) }), side ? xs : 0.42, side ? 2.05 : 10.95);
    this.lCap = put(dynLabel({ size: 1.0 * K, anchor: 'center', color: INK }), 0, SMALL ? -2.4 : -2.3);
    this.lCap2 = put(label('more nucleons make a bigger ball, not a denser one', { size: 0.85 * K, anchor: 'center', color: FAINT }), 0, SMALL ? -3.9 : -3.5);
    this.lB = put(dynLabel({ size: 1.25 * K, weight: 600, anchor: 'center', color: INK, serif: true }), 0, SMALL ? -5.8 : -5.35);
    g.add(this.lA, this.lP, this.lPlus, this.lN, this.lCap, this.lCap2, this.lB);
    // the bars: binding energy per nucleon for each isotope, in a straight row. The whole chart leans back so that it
    // faces the camera square on: the heights are compared without perspective, and no box tops stick out above the
    // value lines (which sit right behind the bars, at the same depth as their faces)
    const ch = (this.chart = put(new THREE.Group(), 0, BASE, BZ)); ch.rotation.x = -Math.atan2(6.6 - (BASE + 3), 46.5 - BZ); g.add(ch);
    const D = 0.7, geo = new THREE.BoxGeometry(1.3, 1, D); geo.translate(0, 0.5, 0); this.bars = [];
    const KL = SMALL ? 1.3 : 1;   // phones: the chart's small print a size up
    const X = (n) => -13 + (26 * (n - NMIN)) / (NMAX - NMIN), dotGeo = new THREE.SphereGeometry(0.17 * KL, 12, 9), dotMat = new THREE.MeshBasicMaterial({ color: C.soft });
    for (let n = NMIN; n <= NMAX; n++) {
      const A = Z0 + n, p = bind(Z0, n) / A, x = X(n);
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: BARC, emissive: C.cool, emissiveIntensity: 0.04, roughness: 0.6, metalness: 0.15 }));
      m.position.set(x, 0, 0); m.scale.y = barH(p); m.userData = { n, p }; ch.add(m); this.bars.push(m);
      const ml = put(dynLabel({ size: 0.86 * KL, anchor: 'center', color: FAINT }), x, -1.1 * KL, D); ml.set(String(A)); m.userData.ml = ml; ch.add(ml);
      if (STABLE.has(A)) ch.add(put(new THREE.Mesh(dotGeo, dotMat), x, -2.05 * KL, D));
    }
    // a value scale, so the heights can be read (the axis starts at 8.25 MeV, as in the 2D chart)
    const zb = -D / 2 - 0.02;
    ch.add(line([[-14.3, 0, zb], [14.3, 0, zb]], C.faint, 0.7));
    [8.3, 8.5, 8.7].forEach((v) => {
      const y = barH(v); ch.add(dashed([[-14.3, y, zb], [14.3, y, zb]], C.faint, 0.28, 0.3, 0.5));
      ch.add(put(label(v === 8.7 ? '8.7 MeV' : v.toFixed(1), { size: 0.82 * KL, anchor: 'right', color: FAINT }), -14.6, y, zb));
    });
    this.lBar = dynLabel({ size: 1.0 * KL, anchor: 'center', color: HEX(C.warm), weight: 600 }); ch.add(this.lBar); this.lbx = null;
    ch.add(put(label(SMALL ? '● = stable in nature' : 'binding energy per nucleon for each iron isotope    ● = stable in nature', { size: 0.85 * KL, anchor: 'center', color: FAINT }), 0, -3.15 * KL, D));
    this.pickables = [this.mesh, ...this.bars];
    this.feat = -1; this.fk = 'idle'; this.ft = -100; this.cyc = -1; this.idleI = -1; this.tSel = -100; this.tN = -100; this.burst = null;
  },
  present(j) { return this.u[j] > 0.999; },
  holders(i) { return this.nb[i].filter((j) => this.present(j)); },
  event(i, kind) {
    this.feat = i; this.fk = kind; this.ft = this.t; this.burst = kind;
    const k = kind === 'snap' ? this.snapK : this.holders(i).length;
    if (kind === 'pull') this.snapK = k;
    this.lCap.set(kind === 'grab' ? `+1 neutron: ${k} neighbours grab it and pull it in`
      : kind === 'pull' ? `−1 neutron: its ${k} links stretch as it is pulled out…`
      : `…until they snap. Breaking links is what costs energy`, kind === 'grab' ? HEX(C.cool) : HEX(C.warm));
  },
  // the outer neutron i's flight direction in the core's frame: out from its place, leaning up and to the right on screen
  dirOf(i, out) {
    const a = -this.core.rotation.y, c = Math.cos(a), s = Math.sin(a);
    _w.set(W_DIR.x * c + W_DIR.z * s, W_DIR.y, -W_DIR.x * s + W_DIR.z * c);
    return out.copy(this.rad[i]).addScaledVector(_w, 0.8).normalize();
  },
  frame(S, dt) {
    const N = clamp(Math.round(S.N), NMIN, NMAX), A = Z0 + N, P = this.pack.P, u = this.u, still = dt === 0 || !this.init;
    this.t += dt; const t = this.t;
    // ---- the outer neutrons: fly in one after another (or stretch out and fly off), never all at once
    for (let i = AMIN; i < AMAX; i++) {
      const want = i < A ? 1 : 0, was = u[i];
      if (!this.init) u[i] = want;
      else if (still) u[i] = want;
      else if (want > was) { if (i === AMIN || u[i - 1] > 0.15) u[i] = Math.min(1, was + dt * (was < GRAB ? 1.35 : 0.85)); }
      else if (want < was) { if (i === AMAX - 1 || u[i + 1] < 0.88) u[i] = Math.max(0, was - dt * (was > GRAB ? 0.55 : 1.4)); }
      if (!this.init) continue;
      if (was < GRAB && u[i] >= GRAB) this.event(i, 'grab');
      else if (was >= GRAB && u[i] < GRAB) { if (this.feat !== i || this.fk !== 'pull') this.event(i, 'pull'); this.event(i, 'snap'); }
      else if (was === 1 && u[i] < 1) this.event(i, 'pull');
    }
    // ---- labels and bars follow the slider at once
    if (A !== this.A) {
      const per = bind(Z0, N) / A, first = this.A < 0; this.A = A; this.tSel = t; if (!first) this.tN = t;
      this.lA.set(`${sup(A)}Fe`); this.lP.set(`${Z0} ${ui('p3d_protons', 'protons')}`); this.lN.set(`${N} ${ui('p3d_neutrons', 'neutrons')}`); this.lNs = this.lN.scale.clone();
      this.lB.set(`binding energy per nucleon: about ${per.toFixed(2)} MeV`);
      this.bars.forEach((m) => { const on = m.userData.n === N; m.material.color.setHex(on ? 0xb8541a : BARC); m.material.emissive.setHex(on ? C.warm : C.cool); m.material.emissiveIntensity = on ? 0.32 : 0.04; m.userData.ml.set(String(Z0 + m.userData.n), on ? HEX(C.warm) : FAINT); m.userData.ml.visible = !SMALL || on || m.userData.n % 2 === 0; });
      this.lBar.set(`${per.toFixed(2)} MeV`);
    }
    // ---- where every nucleon is
    const jig = 0.08;
    for (let i = 0; i < AMAX; i++) {
      const p = P[i], q = this.pos[i]; q.copy(p); let sc = 1;
      if (i >= AMIN) { q.addScaledVector(this.dirOf(i, _d), off(u[i])); sc = smooth(0, 0.2, u[i]); }
      q.x += jig * Math.sin(t * 3.1 + i * 1.7); q.y += jig * Math.sin(t * 2.7 + i * 2.3); q.z += jig * Math.sin(t * 3.4 + i * 0.9);
      if (dt > 0 && i >= AMIN && u[i] > 0.02 && u[i] < GRAB && (i + Math.floor(t * 60)) % 2 === 0) this.sparks.spawn(q, _v.set(0, 0, 0), C.neutron, 0.45, 0.9, 2.0);
    }
    // ---- whose links are lit: the hovered nucleon, else the one that just moved, else a surface nucleon facing us
    if (this.fk !== 'idle' && t - this.ft > (this.fk === 'pull' ? 6 : 3.6)) this.fk = 'idle';
    let who = -1, b = 0;
    if (this.hover >= 0 && this.present(this.hover)) { who = this.hover; b = 0.95; }
    else if (this.fk === 'grab') { who = this.feat; b = still ? 1 : 0.85 + 1.3 * Math.exp(-(t - this.ft) * 5); }
    else if (this.fk === 'pull') { who = this.feat; b = 0.85 + 1.6 * clamp((1 - u[who]) / (1 - GRAB), 0, 1); }
    else if (this.fk === 'idle') {
      const per = 3.8, cyc = Math.floor(t / per), ph = (t / per) % 1;
      if (cyc !== this.cyc || this.idleI < 0 || !this.present(this.idleI)) { this.cyc = cyc; this.idleI = this.pickIdle(cyc); }
      this.lCap.set(ui('p3d_s1_idle', 'each nucleon holds on only to the ones it touches'), INK);
      who = this.idleI; b = still ? 0.85 : 0.9 * smooth(0, 0.14, ph) * (1 - smooth(0.82, 1, ph));
    }
    const lit = new Set(); let k = 0;
    if (who >= 0 && b > 0.01 && u[who] >= GRAB) {
      const q = this.pos[who];
      for (const j of this.nb[who]) {
        if (!this.present(j) || k >= 16) continue; lit.add(j);
        const L = _d.subVectors(q, this.pos[j]).length(), r = (SMALL ? 0.21 : 0.16) * Math.sqrt(clamp(P[who].distanceTo(P[j]) / Math.max(L, 1e-3), 0.3, 1.2));
        _a.addVectors(q, this.pos[j]).multiplyScalar(0.5); _q.setFromUnitVectors(UP, _d.normalize()); _s.set(r, L, r);
        this.links.setMatrixAt(k, _m.compose(_a, _q, _s)); this.links.setColorAt(k, _c.setHex(C.warm).multiplyScalar(1.05 + 0.6 * clamp(b - 0.9, 0, 1.4))); k++;
      }
    }
    // the links are solid orange bonds drawn over the balls (not added light, which washes out to white over a bright ball)
    this.links.material.opacity = k ? 0.95 * clamp(b / 0.85, 0, 1) : 0;
    if (k) this.halo.position.copy(this.pos[who]); this.halo.material.opacity = k ? 0.35 * clamp(b, 0, 1.2) : 0;
    this.links.count = k; this.links.instanceMatrix.needsUpdate = true; if (this.links.instanceColor) this.links.instanceColor.needsUpdate = true;
    _q.identity();
    // ---- a burst when links catch or snap
    if (this.burst && !still) {
      const i = this.feat, q = this.pos[i], r = rng(Math.floor(t * 1000) + i);
      if (this.burst === 'grab') for (let n = 0; n < 10; n++) { _v.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(2.2); this.sparks.spawn(q, _v, C.warm, 0.6, 0.8, 2.2); }
      else if (this.burst === 'snap') for (const j of this.nb[i]) { if (!this.present(j)) continue; _a.addVectors(q, this.pos[j]).multiplyScalar(0.5); for (let n = 0; n < 3; n++) { _v.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(3); this.sparks.spawn(_a, _v, C.warm, 0.7, 0.9, 2.4); } }
    }
    this.burst = null;
    // ---- draw the nucleons
    for (let i = 0; i < AMAX; i++) {
      const sc = i >= AMIN ? smooth(0, 0.2, u[i]) : 1, f = i === who && k ? 1.14 : 1;
      _s.setScalar(sc > 0.01 ? sc * f : 1e-3); this.mesh.setMatrixAt(i, _m.compose(this.pos[i], _q, _s));
      const base = this.prot.has(i) ? C.proton : C.neutron, br = i === who && k ? 1.75 : lit.has(i) ? 1.3 : 1;
      this.mesh.setColorAt(i, _c.setHex(base).multiplyScalar(br));
    }
    this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true;
    // ---- the ball's edge grows with every nucleon that arrives: bigger, never denser
    let Aeff = AMIN; for (let i = AMIN; i < AMAX; i++) Aeff += smooth(GRAB, 1, u[i]);
    const R = this.pack.R * Math.cbrt(Aeff / AMAX) + 0.95; this.shell.scale.setScalar(R); this.glow.scale.setScalar(18 * (R / 5.4));
    this.core.rotation.y = 0.2 * Math.sin(t * 0.16); this.sparks.update(dt);
    // ---- the bars: the chosen one pops, its value label slides across to it
    const pop = still ? 0 : Math.exp(-(t - this.tSel) * 7);
    let tx = 0, ty = 0;
    this.bars.forEach((m) => {
      const on = m.userData.n === N, sx = on ? 1 + 0.35 * pop : 1; m.scale.x = m.scale.z = sx;
      if (!on) m.material.emissiveIntensity = m === this.hoverBar ? 0.22 : 0.04;
      if (on) { const nb = this.bars.filter((o) => Math.abs(o.userData.n - N) <= 1); tx = m.position.x; ty = Math.max(...nb.map((o) => o.scale.y)) + (SMALL ? 1.25 : 1.0); }
    });
    if (this.lbx === null || still) this.lbx = [tx, ty]; else { const a = Math.min(1, dt * 11); this.lbx[0] += (tx - this.lbx[0]) * a; this.lbx[1] += (ty - this.lbx[1]) * a; }
    this.lBar.position.set(this.lbx[0], this.lbx[1], 0.7);
    if (this.lNs) this.lN.scale.copy(this.lNs).multiplyScalar(1 + (still ? 0 : 0.3 * Math.exp(-(t - this.tN) * 6)));
    this.init = true;
  },
  // a surface nucleon facing the camera, different each time
  pickIdle(cyc) {
    const a = this.core.rotation.y, c = Math.cos(a), s = Math.sin(a), P = this.pack.P, r = rng(cyc * 7919 + 13), cand = [];
    for (let i = 0; i < AMAX; i++) {
      if (!this.present(i) || this.holders(i).length < 3) continue; const p = P[i], x = p.x * c + p.z * s, z = -p.x * s + p.z * c;
      cand.push([z - 0.35 * Math.abs(x) - 0.35 * Math.abs(p.y), i]);
    }
    cand.sort((m, n) => n[0] - m[0]); const top = cand.slice(0, 8).filter((e) => e[1] !== this.idleI);
    return top.length ? top[Math.floor(r() * top.length)][1] : cand.length ? cand[0][1] : -1;
  },
  tip(hit) {
    this.hover = hit && hit.object === this.mesh && this.present(hit.instanceId) ? hit.instanceId : -1;
    this.hoverBar = hit && hit.object !== this.mesh ? hit.object : null;
    if (!hit) return '';
    if (hit.object === this.mesh) return this.hover < 0 ? '' : `${this.prot.has(this.hover) ? ui('p3d_proton', 'Proton') : ui('p3d_neutron', 'Neutron')}: ${this.holders(this.hover).length} ${ui('p3d_nb', 'nearest neighbours hold it')}`;
    const { n, p } = hit.object.userData;
    return `<b>${sup(Z0 + n)}Fe</b> · ${p.toFixed(2)} MeV ${ui('p3d_pernuc', 'per nucleon')}${STABLE.has(Z0 + n) ? ' · ' + ui('p3d_stable', 'stable in nature') : ''}`;
  },
  pick(hit, S) { if (hit && hit.object.userData.n) S.to('N', hit.object.userData.n, true); },
};

export default build1;
