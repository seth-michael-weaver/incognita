/* Steps 1 and 4 share one picture: a ladder of resonances as a range of glowing peaks standing on a glass floor that is
 * the energy axis, 0 to 300 eV. Each peak's height is the capture cross section at its top on a log scale (the ruler on
 * the left, in barns); its width is the resonance width, drawn 110 times wider than it is (as in 2D).
 * Step 1 ('walk'): a neutron (blue ball) hops along in front of the peaks; a thin blue beam rising from it shows the
 *   cross section right where it is, and the readout gives that value and the chance to be caught. When it is caught, an
 *   orange flash and photons (yellow wave packets) fly out. Click a peak, or the floor, to send the neutron there.
 * Step 4 ('params'): the ladder regrown live from the sliders; s-wave peaks (solid) stand in the front lane, p-wave
 *   peaks (outlined) in the lane behind, so the two families can be told apart and the p-waves' growth to the right shows. */
import { THREE, C, HEX, clamp, lerp, smooth, TAU, SMALL, REDUCED, label, dynLabel, glowSprite, ball, line, dashed, setLine, Photons } from '../engine.js?v=ad7d4343';
import { INK, SOFT, FAINT, NEU, EMAX, S1, WX, log10, forestOf, sigVis, fmtB, walk, PeakSet, floorStrip, put } from './common.js?v=ad7d4343';

const X0 = -14, X1 = 14, L = X1 - X0, HMAX = 10, ZF = 1.9, ZN = 1.05, HOP = 0.34;
const X = (e) => X0 + (L * e) / EMAX, PPE = L / EMAX;
const hOf = (pk) => HMAX * clamp(log10(Math.max(pk, 1e-6)) / 5, 0, 1);
const _v = new THREE.Vector3(), _d = new THREE.Vector3();

export function forestScene(kind) {
  const params = kind === 'params';
  return {
    cam: SMALL ? [[1.5, 7.5, 33], [-0.6, 3.2, 0]] : [[2.4, 9.2, 38], [0.4, 3.3, 0]],
    build(g) {
      this.fx = []; this.fw = []; this.F = null;
      // ---- the floor (energy axis) with a faint line every 50 eV, and the ticks
      this.floor = floorStrip(g, X0 - 0.5, X1 + 0.5, 0, -1.8, ZF);
      const gl = []; for (let e = 0; e <= EMAX; e += 50) gl.push(new THREE.Vector3(X(e), 0.005, -1.8), new THREE.Vector3(X(e), 0.005, ZF));
      g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(gl), new THREE.LineBasicMaterial({ color: 0x2b3a5c, transparent: true, opacity: 0.8 })));
      for (const e of [0, 100, 200, 300]) g.add(put(label(`${e} eV`, { size: 0.8, anchor: 'center', color: FAINT }), X(e), -0.85, ZF));
      // ---- the log ruler on the left, in barns
      const RX = X0 - 0.9, tk = [new THREE.Vector3(RX, 0, 0), new THREE.Vector3(RX, HMAX, 0)];
      ['1 b', '10 b', '100 b', '1k b', '10k b', '100k b'].forEach((t, i) => { const y = (HMAX * i) / 5; tk.push(new THREE.Vector3(RX - 0.22, y, 0), new THREE.Vector3(RX + 0.22, y, 0)); g.add(put(label(t, { size: 0.78, anchor: 'right', color: SOFT }), RX - 0.35, y, 0)); });
      g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(tk), new THREE.LineBasicMaterial({ color: C.soft, transparent: true, opacity: 0.7 })));
      g.add(put(label(SMALL ? 'height: capture (log scale)' : 'peak height: capture cross section, log scale', { size: 0.9, color: SOFT, weight: 600 }), RX - 1.2, HMAX + 2.3, 0));
      g.add(put(label(SMALL ? `width: Γ, drawn ${WX}× wider` : `peak width: the resonance width Γ, drawn ${WX}× wider than it is`, { size: 0.82, color: FAINT }), RX - 1.2, HMAX + 1.3, 0));
      // ---- the peaks
      this.pk = new PeakSet(g, 460, { n: 16, dz: 0.32, tipR: 0.075 });
      this.pickables = [this.pk.mesh, this.floor];
      if (params) {
        this.par = put(dynLabel({ size: 1.0, anchor: 'center', color: INK, weight: 600 }), 0, -2.5, ZF); g.add(this.par);
        this.leg = new PeakSet(g, 2, { n: 16, dz: 0.2, tipR: 0.07, tipMin: 0.1 });
        const lx = SMALL ? [-9, 1.5] : [-7.5, 1.5];
        this.leg.begin(); this.leg.add(lx[0], -4.6, ZF, 1.1, 0.5, C.cool); this.leg.add(lx[1], -4.6, ZF, 1.1, 0.5, C.cool, { hollow: true }); this.leg.end();
        g.add(put(label('s-wave (+ parity), front row', { size: 0.85, color: SOFT }), lx[0] + 0.7, -4.05, ZF), put(label('p-wave (− parity), back row', { size: 0.85, color: SOFT }), lx[1] + 0.7, -4.05, ZF));
        return;
      }
      // ---- the neutron, the beam that shows sigma where it is, the capture flash and photons
      this.ball = ball(C.neutron, 0.4, 0.7); this.bglow = glowSprite(C.neutron, 2.1, 0.4);
      const pg = new THREE.CylinderGeometry(0.085, 0.085, 1, 10); pg.translate(0, 0.5, 0);
      this.probe = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ color: C.neutron, transparent: true, opacity: 0.75, depthWrite: false }));
      this.ptip = glowSprite(C.neutron, 1.2, 0.85); this.flash = glowSprite(C.warm, 3, 0);
      this.drop = dashed([[0, -0.2, ZF], [0, -1.8, ZF]], C.neutron, 0.18, 0.14, 0.6); this.drop.frustumCulled = false;
      this.ph = new Photons(g, 16);
      g.add(this.ball, this.bglow, this.probe, this.ptip, this.flash, this.drop);
      this.read = put(dynLabel({ size: 0.95, anchor: 'center', color: INK, weight: 600 }), 0, -2.45, ZF);
      this.cnt = put(dynLabel({ size: 0.85, anchor: 'center', color: SOFT }), -0.6, -3.65, ZF);
      this.cap = put(dynLabel({ size: 0.95, anchor: 'center', color: SOFT, serif: true, italic: true }), -0.6, -5.0, ZF);
      g.add(this.read, this.cnt, this.cap);
      this.pickables.push(this.ball);
    },
    enter(S) {
      S.set('mode', params ? 'params' : 'forest'); S.to('ptMix', 1);
      if (!params) { walk.auto = true; walk.last = NaN; }
    },
    draw(F) {
      this.F = F; const pk = this.pk; pk.begin(); this.fx.length = this.fw.length = 0;
      F.trees.forEach((t, i) => {
        const x = X(t.r.er), h = hOf(t.peak), w = clamp(t.G * PPE * WX, 0.09, 0.8); this.fx[i] = x; this.fw[i] = w;
        pk.add(x, 0, params ? (t.r.l ? -0.75 : 0.55) : 0, h, w, C.cool, { hollow: t.r.l === 1, meta: i });
      });
      pk.end();
    },
    frame(S, dt) {
      const F = forestOf(S); if (F !== this.F) this.draw(F);
      if (params) { this.par.set(`D₀ ${S.D0.toFixed(0)} eV · S₀ ${S.S0.toFixed(2)}×10⁻⁴ · S₁ ${(S1 * 1e4).toFixed(1)}×10⁻⁴ (fixed) · ⟨Γγ⟩ ${S.Gg.toFixed(0)} meV`); return; }
      // ---- the walking neutron (as in 2D: it hops along at 7 eV a second until the slider is moved)
      if (walk.auto && S.target.En !== walk.last && !Number.isNaN(walk.last)) walk.auto = false;
      if (walk.auto) { let e = S.En + 7 * dt; if (e > EMAX - 1) e = 1; S.set('En', e); walk.last = e; }
      const E = clamp(S.En, 0.5, EMAX - 0.5), wx = X(E), sv = sigVis(F, E, wx, this.fx, this.fw), P = sv / (sv + 300);
      walk.hop += dt;
      if (walk.hop >= HOP) {
        walk.hop -= HOP;
        if (S.time - walk.catchT > 0.9) {
          walk.nH++;
          if (walk.r() < P) {
            walk.catchT = S.time; walk.nC++; this.cx = wx;
            const a0 = walk.nC * 0.7; _v.set(wx, 0.45, ZN);
            for (let k = 0; k < 5; k++) { const a = a0 + (k * TAU) / 5; this.ph.spawn(_v, _d.set(Math.cos(a), Math.abs(Math.sin(a)) * 0.9 + 0.15, 0.45 + 0.3 * Math.sin(a * 2)), { speed: 8, life: 1.1, len: 1.5, amp: 0.22 }); }
          }
        }
      }
      this.ph.update(dt);
      const age = S.time - walk.catchT, caught = age < 0.9 && age >= 0;
      this.flash.material.opacity = caught ? 0.75 * (1 - age / 0.9) : 0; if (caught) { this.flash.position.set(this.cx, 0.6, ZN); this.flash.scale.setScalar(2 + 4 * age); }
      const u = walk.hop / HOP, by = 0.42 + Math.sin(Math.PI * u) * 0.6;
      this.ball.visible = this.bglow.visible = !caught; this.ball.position.set(wx, by, ZN); this.bglow.position.copy(this.ball.position);
      const ph = Math.max(0.05, hOf(sv)); this.probe.position.set(wx, 0, ZN - 0.25); this.probe.scale.y = ph; this.ptip.position.set(wx, ph, ZN - 0.25);
      setLine(this.drop, [[wx, -0.2, ZF], [wx, -1.85, ZF]]);
      this.read.position.x = clamp(wx, X0 + (SMALL ? 9 : 7.5), X1 - (SMALL ? 9 : 7.5));
      this.read.set(`σ ≈ ${fmtB(sv)} · caught on ${P < 0.01 ? '<1' : (100 * P).toFixed(0)} % of landings`);
      this.cnt.set(`caught ${walk.nC} times in ${walk.nH} landings`);
      this.cap.set(SMALL ? 'each peak: one level of the compound nucleus' : `each peak: one level of the compound nucleus · about ${S.D0.toFixed(0)} eV apart`);
    },
    tip(hit, S) {
      if (!hit) return '';
      if (hit.object === this.ball) return '<b>The neutron</b><br>Its energy is where it stands on the floor. The blue beam rising from it is the capture cross section right there.';
      const i = this.pk.metaOf(hit);
      if (i != null && this.F && this.F.trees[i]) {
        const t = this.F.trees[i];
        return `<b>A resonance at ${t.r.er.toFixed(1)} eV</b><br>${t.r.l ? 'p-wave (outlined)' : 's-wave (solid)'} · peak capture ≈ ${fmtB(t.peak)}<br>width Γ ≈ ${(t.G * 1000).toFixed(0)} meV (drawn ${WX}× wider)` + (params ? '' : '<br><i>click to park the neutron on it</i>');
      }
      if (hit.object === this.floor) { const e = clamp(((hit.point.x - this.floor.parent.position.x - X0) / L) * EMAX, 0.5, EMAX - 0.5); return params ? `<b>${e.toFixed(0)} eV</b>` : `<b>${e.toFixed(0)} eV</b><br><i>click to send the neutron here</i>`; }
      return '';
    },
    pick(hit, S) {
      if (params || !hit) return;
      const i = this.pk.metaOf(hit);
      if (i != null && this.F && this.F.trees[i]) { S.to('En', clamp(this.F.trees[i].r.er, 0.5, EMAX - 0.5)); return; }
      if (hit.object === this.floor) S.to('En', clamp(((hit.point.x - this.floor.parent.position.x - X0) / L) * EMAX, 0.5, EMAX - 0.5));
    },
  };
}
