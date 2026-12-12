import { THREE, C, HEX, clamp, lerp, smooth, SMALL, REDUCED, label, dynLabel, glowSprite, ball, dashed, setLine } from '../engine.js?v=1c56e83d';
import { INK, SOFT, FAINT, WARM, BLUE, ACC, COOL, LEVELS, ELAST, rhoGC, cumN, energyOfN, hash, fmtRho, fmtShort, put, Slabs, Bars, segs } from './common.js?v=1c56e83d';

// ================================================================ step 2: from discrete levels to the continuum
// Left: the whole ladder of states, 0 to 20 MeV upward (ruler at its left). The measured levels are bright rungs at the
// bottom; above the last one (4.8 MeV) the ladder fills with a glow that brightens as the levels crowd (its brightness
// follows log rho). Right: a deep glass window that magnifies the 1-MeV slice bracketed on the ladder around the orange
// ball. Every level in that slice is a thin glowing plate across the window: a handful near the bottom, hundreds near
// 8 MeV, and from about 260 on (too close to draw one by one) the plates merge into a solid glowing block. The rungs sit
// where the 2D chapter puts them: level k where the running count N(E) passes k (measured levels, then the integral of
// rho), with the same small jitter. The count under the window is the number of levels in the slice (rho x 1 MeV).
const EMAX = 20, KY = 0.8, Y = (E) => E * KY, LX = SMALL ? -7.5 : -9.6, LH = 1.3, LD = 1.2;
const WX0 = SMALL ? -3.2 : -2.5, WX1 = SMALL ? 9.6 : 10.6, WY0 = 2.4, WY1 = 14.2, WD = 2.4, WC = (WX0 + WX1) / 2;
const NR = 300;

const ladder = {
  cam: SMALL ? [[1.0, 8.4, 28], [0.2, 7.8, 0]] : [[4.5, 9.4, 32.5], [0.6, 7.7, 0]],
  build(g) {
    // ---- the ladder: rails, measured rungs, and the glow of the continuum
    const railM = new THREE.MeshStandardMaterial({ color: 0x2a3550, emissive: C.cool, emissiveIntensity: 0.12, roughness: 0.4, metalness: 0.3 });
    [-1, 1].forEach((s) => { const r = new THREE.Mesh(new THREE.BoxGeometry(0.16, Y(EMAX) + 0.6, 0.16), railM); r.position.set(LX + s * (LH + 0.1), Y(EMAX) / 2 + 0.1, LD / 2); g.add(r); });
    const meas = new Bars(g, LEVELS.length); meas.begin();
    LEVELS.forEach((e, i) => meas.add(LX, Y(e) - (i === 0 ? 0.06 : 0.025), LD / 2, 2 * LH, i === 0 ? 0.12 : 0.05, i === 0 ? 0xcfe2ff : 0x8ec9f2, 1, 1));
    meas.end();
    // the continuum: one glass column whose glow follows log rho (a gradient baked into a small texture)
    const cv = document.createElement('canvas'); cv.width = 4; cv.height = 256; const cx = cv.getContext('2d'), cc = new THREE.Color(C.cool);
    for (let j = 0; j < 256; j++) { const e = ELAST + ((EMAX - ELAST) * (255 - j + 0.5)) / 256, k = 0.06 + clamp(Math.log10(rhoGC(e)) / 7, 0, 1) * 0.45;
      cx.fillStyle = `rgb(${Math.round(cc.r * 255 * k)},${Math.round(cc.g * 255 * k)},${Math.round(cc.b * 255 * k)})`; cx.fillRect(0, j, 4, 1); }
    const tex = new THREE.CanvasTexture(cv);
    const col = new THREE.Mesh(new THREE.BoxGeometry(2 * LH, Y(EMAX) - Y(ELAST), LD * 0.8), new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    col.position.set(LX, (Y(ELAST) + Y(EMAX)) / 2, 0); g.add(col);
    this.ladHit = new THREE.Mesh(new THREE.BoxGeometry(2 * LH + 0.4, Y(EMAX), LD), new THREE.MeshBasicMaterial({ visible: false })); this.ladHit.position.set(LX, Y(EMAX) / 2, 0); g.add(this.ladHit);
    g.add(put(label('ground state', { size: 0.78, anchor: 'center', color: INK }), LX, -0.75, 0.6));
    // the ruler
    const RX = LX - LH - 0.55, tk = [[[RX, 0, 0], [RX, Y(EMAX), 0]]];
    for (let E = 0; E <= EMAX; E += 5) { tk.push([[RX - 0.22, Y(E), 0], [RX, Y(E), 0]]); g.add(put(label(String(E), { size: 0.74, anchor: 'right', color: SOFT }), RX - 0.3, Y(E), 0)); }
    for (let E = 1; E < EMAX; E++) if (E % 5) tk.push([[RX - 0.1, Y(E), 0], [RX, Y(E), 0]]);
    g.add(segs(tk, C.soft, 0.7));
    g.add(put(label('energy, MeV', { size: 0.78, anchor: 'center', color: SOFT }), LX - 0.6, Y(EMAX) + 0.95, 0));
    // the bracket around the magnified slice, and the rays to the window
    this.bracket = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(2 * LH + 0.5, Y(1), LD + 0.4)), new THREE.LineBasicMaterial({ color: C.accent }));
    g.add(this.bracket);
    this.rayT = dashed([[0, 0, 0], [1, 1, 0]], C.accent, 0.3, 0.25, 0.5); this.rayB = dashed([[0, 0, 0], [1, 1, 0]], C.accent, 0.3, 0.25, 0.5); g.add(this.rayT, this.rayB);
    this.lball = ball(C.warm, 0.3, 0.8); this.lglow = glowSprite(C.warm, 1.6, 0.4); g.add(this.lball, this.lglow);
    this.snL = put(dynLabel({ size: 0.7, anchor: 'left', color: BLUE, weight: 600 }), LX + LH + 0.55, 0, 0.8); g.add(this.snL);
    // ---- the window: a glass box, its rails, and the plates (one per level in the slice)
    const box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(WX1 - WX0, WY1 - WY0, WD)), new THREE.LineBasicMaterial({ color: C.soft, transparent: true, opacity: 0.35 }));
    box.position.set(WC, (WY0 + WY1) / 2, 0); g.add(box);
    [WX0, WX1].forEach((x) => { const r = new THREE.Mesh(new THREE.BoxGeometry(0.14, WY1 - WY0 + 0.5, 0.14), railM); r.position.set(x, (WY0 + WY1) / 2, WD / 2); g.add(r); });
    const back = new THREE.Mesh(new THREE.PlaneGeometry(WX1 - WX0, WY1 - WY0), new THREE.MeshBasicMaterial({ color: 0x0b1326, transparent: true, opacity: 0.55, depthWrite: false }));
    back.position.set(WC, (WY0 + WY1) / 2, -WD / 2); g.add(back); this.back = back;
    this.plates = new Slabs(g, NR + 30);
    this.solid = new THREE.Mesh(new THREE.BoxGeometry(WX1 - WX0 - 0.3, 1, WD - 0.3), new THREE.MeshBasicMaterial({ color: C.cool, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    g.add(this.solid);
    this.wball = ball(C.warm, 0.5, 0.8); this.wglow = glowSprite(C.warm, 2.6, 0.45); g.add(this.wball, this.wglow);
    // captions
    this.top = put(dynLabel({ size: 0.8, anchor: 'center', color: ACC, weight: 600 }), WC, WY1 + 0.85, 0);
    this.cnt = put(dynLabel({ size: SMALL ? 0.92 : 1.05, anchor: 'center', color: INK, weight: 600, serif: true }), WC, WY0 - 1.05, 0);
    this.sub = put(dynLabel({ size: 0.82, anchor: 'center', color: SOFT }), WC, WY0 - 2.2, 0);
    g.add(this.top, this.cnt, this.sub);
    this.pickables = [back, this.ladHit, this.wball];
    this._a = new THREE.Vector3(); this.nWin = 0;
  },
  enter(S) { S.sweep0 = S.time; S.to('E', 6.5); },
  frame(S, dt) {
    // on entry the energy climbs slowly so the rungs visibly multiply (as in 2D)
    const sw = (S.time - S.sweep0) / 4.5;
    if (!REDUCED && sw < 1 && S.target.E === 6.5) S.E = lerp(0.6, 6.5, smooth(0, 1, sw));
    const E = clamp(S.E, 0, EMAX), lo = E - 0.5, hi = E + 0.5, now = S.time;
    const MY = (e) => WY0 + (WY1 - WY0) * (e - lo);
    // the bracket and rays
    this.bracket.position.set(LX, Y(E), 0);
    setLine(this.rayT, [[LX + LH + 0.25, Y(hi), 0.8], [WX0, WY1, WD / 2]]); setLine(this.rayB, [[LX + LH + 0.25, Y(lo), 0.8], [WX0, WY0, WD / 2]]);
    // the plates in the window
    const P = this.plates; P.begin(); let nWin = 0, nearest = null; const pw = WX1 - WX0 - 0.3, pd = WD - 0.3;
    LEVELS.forEach((e) => { if (e >= lo && e <= hi) { nWin++; P.add(WC, MY(e), 0, pw, 0.09, pd, C.cool, 0.8); if (nearest === null || Math.abs(e - E) < Math.abs(nearest - E)) nearest = e; } });
    const loC = Math.max(lo, ELAST); let n = 0;
    if (hi > ELAST) {
      const k0 = Math.ceil(cumN(loC)), k1 = Math.floor(cumN(hi)); n = k1 - k0 + 1; nWin += Math.max(0, n);
      const step = Math.max(1, Math.ceil(n / 260)), a = (n < 40 ? 0.7 : n < 120 ? 0.34 : n <= 260 ? 0.17 : 0.09) * (SMALL && n >= 120 ? 0.6 : 1), th = n < 40 ? 0.07 : n < 120 ? 0.045 : 0.03;   // dimmer as they crowd: a band, not a white-out
      for (let k = k0; k <= k1; k += step) {
        let e = energyOfN(k + (step > 1 ? hash(k) * step : 0)); const sp = 1 / Math.max(rhoGC(e), 1e-3); e += (hash(k + 7) - 0.5) * 0.5 * sp * step;
        if (e < lo || e > hi) continue;
        const tw = REDUCED ? 1 : 0.75 + 0.25 * Math.sin(now * 2.3 + k * 1.7);
        P.add(WC, MY(e), 0, pw, th, pd, C.cool, a * tw);
        if (nearest === null || Math.abs(e - E) < Math.abs(nearest - E)) nearest = e;
      }
    }
    P.end(); this.nWin = nWin;
    // too many to draw: the slice becomes one glowing block
    const big = nWin > 260;
    if (n > 260) { const y0 = MY(loC), y1 = MY(hi); this.solid.visible = true; this.solid.position.set(WC, (y0 + y1) / 2, 0); this.solid.scale.y = Math.max(0.01, y1 - y0); this.solid.material.opacity = clamp(0.06 + 0.03 * Math.log10(n / 260), 0.06, 0.16); }
    else this.solid.visible = false;
    // the orange ball, in both views
    const yb = nearest !== null && nWin < 200 ? MY(nearest) : MY(E);
    this.wball.position.set(WC, yb + 0.5, WD / 2 + 0.15); this.wglow.position.copy(this.wball.position);
    this.lball.position.set(LX, Y(E) + 0.3, LD / 2 + 0.35); this.lglow.position.copy(this.lball.position);
    // captions
    this.top.set(`${lo.toFixed(1)}–${hi.toFixed(1)} MeV, magnified`);
    const rho = E < ELAST ? nWin : rhoGC(E);
    this.cnt.set(nWin === 0 ? 'no level in this slice' : big ? (SMALL ? `about ${fmtShort(rho)} rungs: too close to draw` : `about ${fmtRho(rho)} rungs in this slice: too close to draw`) : `${nWin} rung${nWin === 1 ? '' : 's'} in this 1-MeV slice`);
    const sn = E > 7.3 && E < 8.6;   // about the energy that frees a neutron (on phones it is said under the window: no room by the ladder)
    this.sub.set(E < ELAST ? 'each one measured: energy, spin and parity' : E < 7 ? 'the rungs are multiplying' : sn && SMALL ? 'about the energy that frees a neutron' : 'a continuum: the engine uses ρ itself');
    this.snL.visible = sn && !SMALL; if (this.snL.visible) { this.snL.set('≈ a neutron can escape'); this.snL.position.set(LX + LH + 0.55, Y(E) + 1.15, 0.8); }
  },
  tip(hit, S) {
    if (!hit) return '';
    if (hit.object === this.wball) return '<b>The nucleus</b><br>The orange ball sits at its excitation energy, on the nearest level.';
    if (hit.object === this.ladHit) { const E = clamp(hit.point.y / KY, 0, EMAX); return E < ELAST ? `<b>${E.toFixed(1)} MeV</b><br>Measured levels: each rung is known one by one.` : `<b>${E.toFixed(1)} MeV</b><br>About ${fmtRho(rhoGC(E))} levels per MeV here.`; }
    const E = clamp(S.E, 0, EMAX); return `<b>The 1-MeV slice around ${E.toFixed(1)} MeV</b><br>${this.nWin} level${this.nWin === 1 ? '' : 's'} in it${E >= ELAST ? `; the level density ρ ≈ ${fmtRho(rhoGC(E))} per MeV` : ''}.`;
  },
};
export default ladder;
