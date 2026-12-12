import { THREE, C, HEX, clamp, lerp, smooth, rng, SMALL, REDUCED, glowSprite, Pool, Sparks, Photons, line, setLine } from '../engine.js?v=842dc8ba';
import { INK, SOFT, FAINT, GREEN, WARM_TXT, B_IN, B_OUT, X_GS, X_IN, Vof, CH, chances, pFis, history, resultOf, turning, put, tag, stat, Terrain, Ribbon, energyAxis, _v } from './common.js?v=842dc8ba';

// ================================================================ step 6: multi-chance fission
// One landscape (the energy scale squeezed to fit up to 14 MeV), one nucleus at a time. The dashed orange line is its
// excitation E*; the orange ball climbs towards the barrier and then splits (two green fragments fly apart), throws out
// a neutron (blue; the line drops and the cooler nucleus left behind tries again: the next chance), or, too cool to do
// either, gives off a photon. When a nucleus is done a token flies to its pile in front: 1st, 2nd, 3rd chance or no
// fission. Top right: the chance to split at each neutron energy, the steps the new chances make, the slider's energy
// marked. Histories, odds and the staircase are the 2D chapter's (chances, history, pFis).
const LAND6 = { xL: -14, xR: 14, y0: 2.2, KY: 0.52, zB: -4, zF: 1.5, floorV: -8, vLo: -7, vHi: 7, grid: 28 };
const VMAX = 14, R_BALL = 0.45, PZ = 3.2, PBASE = -7.0, PER = 6, PSP = 0.62, MXR = 6, CAPN = PER * MXR;
const PX = [-11.4, -3.8, 3.8, 11.4], DUR = { fis: 3.0, emit: 2.6, gamma: 2.4 };
// the chart sits at the top right on every screen (the text says so); on phones it is a little larger and the view taller
const GPOS = SMALL ? new THREE.Vector3(6.4, 14.8, 0) : new THREE.Vector3(8.8, 13.0, -1), GW = 9.4, GH = 3.0, GSC = SMALL ? 1.2 : 1;

const chance = {
  cam: SMALL ? [[1, 11.6, 40], [0.5, 4.2, 0]] : [[2, 7, 39], [1, 1.6, 0]],
  build(g, S) {
    this.g = g; const T = (this.T = new Terrain(g, LAND6)); T.update((b) => Vof(b, 1, B_OUT)); const zf = LAND6.zF;
    // the excitation energy line, and the thread from the ball up to it
    this.eLine = new Ribbon(50, 0.12, C.warm, { dash: 0.5, gap: 0.32, order: 4 }); this.ePts = new Float32Array(150); g.add(this.eLine.mesh);
    this.thread = line([[0, 0, 0], [0, 1, 0]], C.warm, 0.35); g.add(this.thread);
    this.lE = tag({ size: 0.9, color: WARM_TXT, bg: true, anchor: 'left', weight: 600 }); this.lUp = put(tag({ size: 0.8, color: WARM_TXT, bg: true }).set('↑ E* above the picture'), T.X(0.4), T.Y(VMAX) + 0.75, zf + 0.3);
    energyAxis(g, T, { x: LAND6.xL - 1.2, z: zf, vFrom: -6, vTo: 14, step: 2, labStep: 4 });
    this.lAtt = put(tag({ size: 0.9, color: INK, bg: true }), T.X(X_IN), T.Y(B_IN) + 1.3, zf + 0.3);
    this.lEv = tag({ size: 0.9, bg: true, anchor: 'left', weight: 600 }); g.add(this.lE, this.lUp, this.lAtt, this.lEv);
    g.add(put(stat('stretch →', { size: 0.8, anchor: 'right', color: FAINT }), LAND6.xR, T.Y(-7) - 0.9, zf));
    // the nucleus, the fragments, the neutron, the photon
    const mk = (col, r, e = 0.7) => new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: e, roughness: 0.35, transparent: true }));
    this.ball = mk(C.warm, R_BALL); this.bGlow = glowSprite(C.warm, 2.6, 0.4);
    this.frag = [mk(C.fission, 0.42), mk(C.fission, 0.36)]; this.fGlow = glowSprite(C.fission, 5, 0);
    this.neut = mk(C.neutron, 0.3, 0.8); this.nGlow = glowSprite(C.neutron, 1.6, 0.5);
    g.add(this.ball, this.bGlow, ...this.frag, this.fGlow, this.neut, this.nGlow);
    this.sparks = new Sparks(g, SMALL ? 60 : 120, 0.1); this.photons = new Photons(g, 4);
    // the piles
    this.pile = new Pool(g, CAPN * 4 + 8, 0.28, true); this.tok = new Pool(g, 8, 0.3);
    const plate = new THREE.BoxGeometry(PER * PSP + 0.6, 0.16, 1.2), pm = new THREE.MeshStandardMaterial({ color: 0x1c2538, emissive: C.cool, emissiveIntensity: 0.06, roughness: 0.4, metalness: 0.3 });
    const names = SMALL ? ['1st (n,f)', '2nd (n,n′f)', '3rd (n,2nf)', 'no fission'] : [CH[0].lab, CH[1].lab, CH[2].lab, 'no fission'];
    this.pLab = PX.map((x, k) => { g.add(put(new THREE.Mesh(plate, pm), x, PBASE - 0.1, PZ)); g.add(put(stat(names[k], { size: 0.85, weight: 600, color: INK }), x, PBASE - 0.8, PZ)); const l = put(tag({ size: 0.8, color: SOFT }), x, PBASE - 1.8, PZ); g.add(l); return l; });
    // the staircase: chance to split vs neutron energy, a flat chart turned to face the camera
    const gr = (this.graph = put(new THREE.Group(), GPOS.x, GPOS.y, GPOS.z)); gr.scale.setScalar(GSC); g.add(gr);
    gr.rotation.x = -Math.atan2(this.cam[0][1] - GPOS.y, this.cam[0][2] - GPOS.z);
    const gx0 = -GW / 2, gx1 = GW / 2, gy0 = -GH / 2, gy1 = GH / 2, GX = (e) => gx0 + ((gx1 - gx0) * e) / 25, GY = (p) => gy0 + (gy1 - gy0) * p; this.GX = GX; this.GY = GY;
    gr.add(put(new THREE.Mesh(new THREE.PlaneGeometry(GW + 2.2, GH + 3.0), new THREE.MeshBasicMaterial({ color: 0x0a1122, transparent: true, opacity: 0.75, depthWrite: false })), 0, 0.15, -0.1));
    gr.add(line([[gx0, gy0, 0], [gx1, gy0, 0]], C.soft, 0.7), line([[gx0, gy0, 0], [gx0, gy1, 0]], C.soft, 0.7), line([[gx0, gy1, 0], [gx1, gy1, 0]], C.line, 0.8));
    const sp = [], area = []; for (let i = 0; i <= 125; i++) { const e = i * 0.2, x = GX(e), y = GY(pFis(e)); sp.push(x, y, 0.02); area.push(new THREE.Vector3(x, y, 0), new THREE.Vector3(x, gy0, 0)); }
    const ag = new THREE.BufferGeometry().setFromPoints(area), ai = []; for (let i = 0; i < 125; i++) { const a = 2 * i; ai.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } ag.setIndex(ai);
    gr.add(new THREE.Mesh(ag, new THREE.MeshBasicMaterial({ color: C.fission, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false })));
    const cr = new Ribbon(126, 0.09, C.fission, { order: 4 }); cr.set(sp); gr.add(cr.mesh);
    this.gMark = new Ribbon(24, 0.06, C.warm, { dash: 0.16, gap: 0.12, order: 5 }); gr.add(this.gMark.mesh); this.gmp = new Float32Array(72);
    this.gDot = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), new THREE.MeshBasicMaterial({ color: C.warm })); gr.add(this.gDot);
    gr.add(put(stat(SMALL ? 'chance to split' : 'chance to split vs neutron energy', { size: 0.8, weight: 600, color: INK, anchor: 'left' }), gx0, gy1 + 1.05, 0.05));
    gr.add(put(stat('0', { size: 0.7, color: FAINT }), gx0, gy0 - 0.5, 0.05), put(stat('25 MeV', { size: 0.7, color: FAINT, anchor: 'right' }), gx1, gy0 - 0.5, 0.05));
    gr.add(put(stat('2nd', { size: 0.7, color: GREEN }), GX(6.3), GY(pFis(9)) + 0.45, 0.05), put(stat('3rd', { size: 0.7, color: GREEN }), GX(12.6), GY(pFis(15)) + 0.45, 0.05));
    this.rand = rng(2024); this.piles = [0, 0, 0, 0]; this.pileEn = -1; this.hist = null; this.tokens = [];
    this.pickables = [this.ball];
  },
  enter(S) { S.set('mode', 'chance'); S.to('shellMix', 1); S.to('Bb', B_OUT); },
  seed(En) { this.piles = [0, 0, 0, 0]; for (let i = 0; i < 40; i++) this.piles[resultOf(history(En, this.rand))]++; this.pileEn = En; this.tokens.length = 0; },
  frame(S, dt) {
    const T = this.T, En = clamp(S.En ?? 7, 0, 25), ch = chances(En), zf = LAND6.zF, now = S.time, z = zf - 0.8;
    if (Math.abs(En - this.pileEn) > 0.4) { this.seed(En); this.hist = null; }
    if (!this.hist) this.hist = { h: history(En, this.rand), i: 0, ti: now, fx: false, gx: false };
    const H = this.hist, st = H.h[H.i], q = ch[st.k], u = REDUCED ? 0.3 : (now - H.ti) / DUR[st.out];
    let ex = q.ex; if (st.out === 'emit' && u > 0.55) ex = lerp(q.ex, ch[st.k + 1].ex, smooth(0.55, 0.85, u));
    const ey = T.Y(clamp(ex, -7, VMAX)), [xa] = turning(Math.min(ex, B_IN - 0.01)), xTop = ex >= B_IN ? X_IN : xa;
    // where the ball is along the road
    let bx = X_GS, ba = 1; const climb = smooth(0, 0.35, u);
    if (st.out === 'fis') { bx = u < 0.35 ? lerp(X_GS, xTop, climb) : lerp(xTop, 0.9, smooth(0.35, 0.7, u)); if (ex < B_IN && u > 0.35 && u < 0.6) ba = 0.55; }
    else bx = u < 0.35 ? lerp(X_GS, xTop, climb) : lerp(xTop, X_GS, smooth(0.35, 0.55, u));
    for (let i = 0; i < 50; i++) this.ePts.set([lerp(T.X(0.02), T.X(0.62), i / 49), ey, zf + 0.1], i * 3); this.eLine.set(this.ePts);
    const by = T.Y(Vof(bx)) + R_BALL + 0.05;
    setLine(this.thread, [[T.X(bx), by + R_BALL, z], [T.X(bx), ey, z]]); this.thread.visible = ey > by + R_BALL + 0.2 && bx < 0.63;   // only under the dashed line
    this.lE.set(`${CH[st.k].name}  E* = ${ex.toFixed(1)} MeV`).position.set(T.X(0.62) + 0.4, Math.min(ey, T.Y(VMAX)), zf + 0.3);   // at the line's right end, clear of the ruler
    this.lUp.visible = ex > VMAX;
    this.lAtt.set(`attempt ${st.k + 1}: barrier ${(100 * q.f).toFixed(0)} % open`);
    // the outcome of this attempt
    const split = st.out === 'fis' ? smooth(0.7, 0.85, u) : 0, x9 = T.X(0.9), y9 = T.Y(Vof(0.9)) + R_BALL + 0.4;
    this.ball.visible = this.bGlow.visible = split < 0.05; this.ball.position.set(T.X(bx), by, z); this.ball.material.opacity = ba; this.bGlow.position.copy(this.ball.position); this.bGlow.material.opacity = 0.4 * ba;
    this.frag.forEach((m) => (m.visible = split >= 0.05)); this.fGlow.material.opacity = 0;
    if (split >= 0.05) {
      const d = split * 2.4 + Math.max(0, u - 0.85) * 4, fade = 1 - smooth(0.9, 1, u);
      this.frag[0].position.set(x9 - d, y9 + d * 0.45, z + d * 0.5); this.frag[1].position.set(x9 + d * 0.7, y9 + d * 0.15, z - d * 0.4);
      this.frag.forEach((m) => (m.material.opacity = fade)); this.fGlow.position.set(x9, y9, z); this.fGlow.material.opacity = 0.5 * fade * (1 - smooth(0.75, 1, u));
      if (!H.fx && dt > 0) { H.fx = true; for (let i = 0; i < 28; i++) { const a = Math.random() * Math.PI * 2, c = Math.random() * 2 - 1, s = Math.sqrt(1 - c * c); this.sparks.spawn(_v.set(x9, y9, z), new THREE.Vector3(Math.cos(a) * s, c, Math.sin(a) * s).multiplyScalar(3 + 4 * Math.random()), C.fission, 0.7 + 0.4 * Math.random(), 1); } }
    }
    this.sparks.update(dt);
    const em = st.out === 'emit' && u > 0.5; this.neut.visible = this.nGlow.visible = em;
    if (em) { const v = smooth(0.5, 1, u), p = this.neut.position.set(T.X(X_GS) + v * 7, by + v * 6, z + v * 3); this.neut.material.opacity = 1 - smooth(0.85, 1, u); this.nGlow.position.copy(p); this.nGlow.material.opacity = 0.5 * this.neut.material.opacity; }
    if (st.out === 'gamma' && u > 0.45 && !H.gx && dt > 0) { H.gx = true; this.photons.spawn(_v.set(T.X(X_GS), by, z), new THREE.Vector3(0.75, 0.55, 0.35), { speed: 9, life: 1.4 }); }
    this.photons.update(dt);
    let ev = '', evc = INK, evp = null;
    if (st.out === 'fis' && u > 0.75) { ev = 'fission!'; evc = GREEN; evp = [x9 - 1.6, y9 + 1.9]; }
    else if (em && u < 0.9) { ev = SMALL ? 'a neutron out: cooler, tries again' : 'emits a neutron, cools, tries again'; evc = HEX(C.neutron); evp = [T.X(X_GS) + 1.4, by + 3.4]; }
    else if (st.out === 'gamma' && u > 0.45) { ev = SMALL ? 'too cool: a photon, no fission' : 'too cool to split: a photon, no fission'; evc = HEX(C.photon); evp = [T.X(X_GS) + 1.4, by + 3.4]; }
    this.lEv.visible = !!ev; if (ev) { this.lEv.set(ev, evc).position.set(evp[0], evp[1], zf + 0.5); }
    // the attempt is over: on to the next chance, or the nucleus is done and a token flies to its pile
    if (u >= 1) {
      H.i++; H.ti = now; H.fx = H.gx = false;
      if (H.i >= H.h.length) { const k = resultOf(H.h), p0 = k < 3 ? new THREE.Vector3(x9, y9, z) : new THREE.Vector3(T.X(X_GS), by, z); this.tokens.push({ k, t0: now, p0 }); if (this.tokens.length > 6) this.land(this.tokens.shift()); this.hist = null; }
    }
    // tokens in flight, then the piles
    this.tok.begin();
    for (let i = this.tokens.length - 1; i >= 0; i--) {
      const t = this.tokens[i], v = clamp((now - t.t0) / 0.9, 0, 1), top = this.pileTop(t.k), e = smooth(0, 1, v);
      if (v >= 1) { this.land(t); this.tokens.splice(i, 1); continue; }
      this.tok.add(lerp(t.p0.x, top.x, e), lerp(t.p0.y, top.y, e) + Math.sin(Math.PI * v) * 2.5, lerp(t.p0.z, top.z, e), t.k < 3 ? C.fission : C.soft, 1, 1.4);
    }
    this.tok.end();
    const tot = this.piles.reduce((a, b) => a + b, 0), mxP = Math.max(...this.piles), psc = mxP > CAPN ? CAPN / mxP : 1;
    this.pile.begin();
    this.piles.forEach((n, k) => {
      const show = Math.round(n * psc), col = k < 3 ? C.fission : 0x8a93a6;
      for (let m = 0; m < show; m++) this.pile.add(PX[k] + ((m % PER) - (PER - 1) / 2) * PSP, PBASE + 0.3 + Math.floor(m / PER) * PSP * 0.92, PZ + (Math.floor(m / PER) % 2) * 0.12, col, 1, k < 3 ? 0.9 : 0.8);
      this.pLab[k].set(`${n} · ${tot ? Math.round((100 * n) / tot) : 0}%`);
    });
    this.pile.end();
    // the staircase's marker at the slider's energy
    const gx = this.GX(En), gy = this.GY(pFis(En)); for (let i = 0; i < 24; i++) this.gmp.set([gx, lerp(-GH / 2, GH / 2, i / 23), 0.04], i * 3); this.gMark.set(this.gmp); this.gDot.position.set(gx, gy, 0.06);
  },
  land(t) { this.piles[t.k]++; },
  pileTop(k) { const mxP = Math.max(...this.piles), psc = mxP + 1 > CAPN ? CAPN / (mxP + 1) : 1, m = Math.round((this.piles[k] + 1) * psc) - 1; return _v.set(PX[k] + ((m % PER) - (PER - 1) / 2) * PSP, PBASE + 0.3 + Math.floor(m / PER) * PSP * 0.92, PZ).clone(); },
  tip(hit) { if (hit && hit.object === this.ball) return '<b>The excited nucleus</b><br>Its height on the landscape is where it is on the road to splitting; the dashed line is its energy.'; return ''; },
};
export default chance;
