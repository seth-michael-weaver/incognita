import { THREE, C, HEX, clamp, lerp, smooth, rng, SMALL, REDUCED, label, dynLabel, glowSprite, hazeColumn, hoop, dashedRing, dashed, arrow } from '../engine.js?v=1c56e83d';
import { CT, NUC, SC, firstEmission, pick, INK, SOFT, FAINT, WARM, BLUE, put, balls, ringStack, Segs, caption } from './common.js?v=1c56e83d';

// ================================================================ step 1: the residual is still hot
// Two glass towers of levels on one energy scale (the ruler at the left, MeV above the compound's ground state): the
// compound nucleus (left) and the residual (right), whose ground floor sits S_n = 7.6 MeV higher. Rings are levels:
// a few apart at the bottom, crowding into a glowing haze higher up. The orange ball is the compound's energy. Each
// event: the ball crosses to the residual at the same height, a neutron (blue) shoots off towards you, faster for a
// bigger drop, and the ball falls by exactly the neutron's kinetic energy. Where it stops is the residual's excitation;
// each landing becomes a dot in the 1 MeV rows on the right. The dashed blue ring is the residual's own neutron
// threshold: landings above it (blue dots) can afford a second neutron.
const KY = 0.5, Y = (e) => e * KY, EMAX = 40;
const XA = -6.6, XB = 1.4, TR = 1.65, XS = XB + TR + 0.9, HW = SMALL ? 7 : 9.2, DOT = 0.17;
const S1 = NUC['0,-1'].S[0];
/** level energies above a ground state, from the 2D chapter's counting formula, until they crowd closer than dMin */
function levelsUpTo(eTop, dMin) {
  const out = []; let last = -1, eC = null;
  for (let k = 1; k < 400; k++) { const e = CT.E0 + CT.T * Math.log(k + Math.exp(-CT.E0 / CT.T)); if (e <= 0.05) continue; if (e > eTop) break; if (e - last < dMin) { eC = e; break; } out.push(e); last = e; }
  return { out, eC: eC ?? last };
}

export default {
  cam: SMALL ? [[3, 8.5, 44], [3, 7.5, 0]] : [[6.5, 10.6, 35], [3.2, 7.3, 0]],
  build(g) {
    this.pickables = [];
    // ---- the ruler: MeV above the compound's ground state
    const RX = XA - TR - 0.8, tk = [new THREE.Vector3(RX, 0, 0), new THREE.Vector3(RX, Y(EMAX), 0)];
    this.tickL = [];
    for (let E = 0; E <= EMAX; E += 5) { tk.push(new THREE.Vector3(RX - 0.22, Y(E), 0), new THREE.Vector3(RX + 0.22, Y(E), 0)); const l = put(label(`${E}`, { size: 0.78, anchor: 'right', color: SOFT }), RX - 0.4, Y(E), 0); g.add(l); this.tickL.push([E, l]); }
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(tk), new THREE.LineBasicMaterial({ color: C.soft, transparent: true, opacity: 0.6 })));
    g.add(put(label('energy, MeV', { size: 0.8, anchor: 'center', color: SOFT }), RX, Y(EMAX) + 0.9, 0));
    // ---- two towers of levels
    const tower = (x, e0, name, sub) => {
      const { out, eC } = levelsUpTo(EMAX - e0, 0.28);
      const rs = ringStack(out.map((e) => [Y(e0 + e), TR * 0.92, 0.95]), C.cool); rs.position.x = x; g.add(rs);
      const hz = hazeColumn(TR, Y(e0 + eC), Y(EMAX), C.cool, 1.6, 0.2); hz.position.x = x; g.add(hz); hz.userData.tower = name; this.pickables.push(hz);
      const gr = hoop(TR, Y(e0), 0x9aa6bb, 0.06, 0.15); gr.position.x = x; g.add(gr);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(TR, 48), new THREE.MeshBasicMaterial({ color: 0x1b2540, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
      disc.rotation.x = -Math.PI / 2; disc.position.set(x, Y(e0) - 0.01, 0); g.add(disc);
      g.add(put(label(name, { size: 1.0, anchor: 'center', color: INK, weight: 600 }), x, Y(e0) - 0.85, TR));
      if (sub) g.add(put(label(sub, { size: 0.76, anchor: 'center', color: SOFT }), x, Y(e0) - 1.75, TR));
    };
    tower(XA, 0, 'compound'); tower(XB, SC, 'residual', 'one neutron fewer');
    g.add(put(label('ground', { size: 0.72, anchor: 'left', color: FAINT }), XA + TR + 0.25, Y(0) + 0.4, 0));
    // ---- S_n: the residual's ground floor is higher by the cost of the neutron
    g.add(dashed([[XA + TR + 0.2, 0, 0], [XB + 0.2, 0, 0]], C.faint, 0.3, 0.25, 0.8));
    const ar = arrow(C.soft, 0.06); ar.set(new THREE.Vector3(XB - TR - 1.15, 0.05, 0), new THREE.Vector3(XB - TR - 1.15, Y(SC) - 0.05, 0)); g.add(ar);
    g.add(put(label(`Sₙ = ${SC} MeV`, { size: 0.8, anchor: 'right', color: SOFT }), XB - TR - 1.4, Y(SC / 2), 0));
    // ---- the residual's own neutron threshold, carried across the landing rows
    const yT = Y(SC + S1);
    const thr = dashedRing(TR + 0.12, yT, C.neutron, 0.32, 0.22); thr.position.x = XB; g.add(thr);
    g.add(dashed([[XB + TR + 0.15, yT, 0], [XS + HW, yT, 0]], C.neutron, 0.32, 0.22, 0.75));
    g.add(put(label('its neutron', { size: 0.78, anchor: 'right', color: BLUE, weight: 600 }), XB - TR - 0.3, yT + 0.95, 0));
    g.add(put(label('threshold', { size: 0.78, anchor: 'right', color: BLUE, weight: 600 }), XB - TR - 0.3, yT + 0.2, 0));
    // ---- the landing rows: a faint rule for each MeV row and a spine
    { const p = [XS - 0.3, Y(SC), 0, XS - 0.3, Y(SC + 30), 0]; for (let k = 0; k <= 30; k += 5) p.push(XS - 0.5, Y(SC + k), 0, XS - 0.3, Y(SC + k), 0);
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: C.faint, transparent: true, opacity: 0.6 }))); }
    g.add(put(label(SMALL ? 'one dot per landing' : 'one dot per landing, in rows of 1 MeV', { size: 0.78, anchor: 'left', color: SOFT }), XS - 0.3, Y(SC + 31.2), 0));
    // ---- the moving parts
    this.pool = balls(g, 330);
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 16), new THREE.MeshStandardMaterial({ color: C.warm, emissive: C.warm, emissiveIntensity: 0.75, roughness: 0.4 }));
    this.glow = glowSprite(C.warm, 2.6, 0.5); g.add(this.ball, this.glow); this.ball.userData.ball = true; this.pickables.push(this.ball);
    this.ecL = dynLabel({ size: 0.9, anchor: 'right', color: WARM, weight: 700 }); g.add(this.ecL);
    this.ecTick = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.07, 0.07), new THREE.MeshBasicMaterial({ color: C.warm })); g.add(this.ecTick);
    this.drops = new Segs(g, 8, C.warm, 0.6);
    this.cap = put(caption(SMALL ? 0.95 : 1.1, INK, true), 2.6, -3.0, TR);
    this.sub = put(caption(0.8, WARM), 2.6, -4.2, TR); this.sub.set('each drop = the kinetic energy the neutron carries off');
    g.add(this.cap, this.sub);
    this.landed = []; this.flying = []; this.lastE0 = -1; this.evT = 0; this.counts = new Int32Array(40); this.seen = new Int32Array(40);
  },
  enter(S) { S.set('mode', 'second'); S.to('E', 15); this.lastE0 = -1; },
  frame(S, dt) {
    const E = clamp(S.target.E, 1, 30), Ec = SC + E, now = S.time;
    if (Math.abs(E - this.lastE0) > 0.01) {          // new energy: a fresh stack, seeded so it is never empty
      this.lastE0 = E; this.landed.length = 0; this.evT = now; this.flying.length = 0;
      const fe = firstEmission(E), r = rng(Math.round(E * 10) + 3); for (let i = 0; i < 40; i++) this.landed.push({ Er: pick(fe, r()), t: -9 });
      this.fe = fe;
    }
    // the compound state
    const yc = Y(Ec) + (REDUCED ? 0 : Math.sin(now * 2.4) * 0.05);
    this.ball.position.set(XA, yc, 0); this.glow.position.copy(this.ball.position); this.glow.material.opacity = 0.42 + 0.08 * Math.sin(now * 3);
    this.ecL.set(`${Ec.toFixed(1)} MeV`).position.set(XA - TR - 1.35, Y(Ec), 0); this.ecTick.position.set(XA - TR - 0.8, Y(Ec), 0);
    this.tickL.forEach(([e, l]) => { l.visible = Math.abs(e - Ec) > 1.6; });
    // events: cross over at the same energy, then drop by the neutron's kinetic energy
    if (now - this.evT > 0.6) { this.evT = now; if (this.flying.length < 6) this.flying.push({ Er: pick(this.fe, Math.random()), t0: now, x: (Math.random() - 0.5) * 1.3 * TR, z: (Math.random() - 0.5) * 1.1 * TR }); }
    const P = this.pool; P.begin(); this.drops.begin();
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i], age = now - f.t0, eps = E - f.Er;
      const cross = smooth(0, 0.6, age), drop = smooth(0.6, 0.6 + 0.25 + 0.04 * eps, age);
      const x = lerp(XA, XB + f.x, cross), z = lerp(0, f.z, cross), y = Y(lerp(Ec, SC + f.Er, drop));
      // the neutron: leaves from the crossing point towards you, speed ~ sqrt(kinetic energy)
      const na = age - 0.55;
      if (na > 0 && na < 1.6) { const sp = 2.2 + 2.0 * Math.sqrt(Math.max(eps, 0.05)), fade = 1 - smooth(1.1, 1.6, na); P.add(XB + f.x + na * sp * 0.55, Y(Ec) + na * sp * 0.25, f.z + na * sp * 0.8, C.neutron, 0.26 * (0.4 + 0.6 * fade), 1.1 * fade); }
      if (age > 0.6 && drop < 1) this.drops.add(XB + f.x, Y(Ec), f.z, XB + f.x, y, f.z);
      P.add(x, y, z, C.warm, 0.3, 1.3);
      if (drop >= 1) { this.landed.push({ Er: f.Er, t: now, x: XB + f.x, y, z: f.z }); if (this.landed.length > 220) this.landed.shift(); this.flying.splice(i, 1); }
    }
    this.drops.end();
    // the landing rows: one dot per landing, 1 MeV rows, right of the residual; a fresh landing slides over to its row
    const cnt = this.counts, seen = this.seen; cnt.fill(0); seen.fill(0); let above = 0, mxc = 0;
    for (const L of this.landed) { const row = Math.min(39, Math.floor(L.Er)); cnt[row]++; if (L.Er >= S1) above++; }
    for (let k = 0; k < 40; k++) mxc = Math.max(mxc, cnt[k]);
    const step = Math.min(DOT * 2.3, HW / Math.max(mxc, 1));
    for (const L of this.landed) {
      const row = Math.min(39, Math.floor(L.Er)), k = seen[row]++;
      let x = XS + k * step + DOT, y = Y(SC + row + 0.5), z = 0; const fresh = 1 - smooth(0, 0.5, now - L.t);
      if (L.x != null && fresh > 0) { const u = smooth(0, 1, 1 - fresh); x = lerp(L.x, x, u); y = lerp(L.y, y, u); z = lerp(L.z, 0, u); }
      P.add(x, y, z, L.Er >= S1 ? C.neutron : C.warm, DOT * (1 + fresh * 0.6), L.Er >= S1 ? 1.25 : 1.05);
    }
    P.end();
    const frac = this.landed.length ? above / this.landed.length : 0, pc = Math.round(frac * 100) || '<1';
    this.cap.set(frac > 0.004 ? (SMALL ? `${pc} % above the threshold: (n,2n) possible` : `${pc} % land above the threshold: a second neutron can leave`) : (SMALL ? 'all below the threshold: photons only' : 'all land below the threshold: only photons remain'), frac > 0.004 ? BLUE : INK);
  },
  tip(hit) {
    if (!hit) return ''; const u = hit.object.userData;
    if (u.ball) return '<b>The compound nucleus</b><br>The orange ball: its height is the energy it holds, the neutron energy plus Sₙ.';
    if (u.tower === 'compound') return '<b>The compound nucleus</b><br>Rings are its levels: a few at the bottom, a glowing crowd higher up.';
    if (u.tower === 'residual') return `<b>The residual</b><br>One neutron fewer. Its ground state sits ${SC} MeV higher: the price of removing that neutron.`;
    return '';
  },
};
