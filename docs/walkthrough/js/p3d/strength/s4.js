import { THREE, C, clamp, lerp, SMALL, REDUCED, label, dynLabel, glowSprite, Pool } from '../engine.js?v=ad7d4343';
import { SN, GGMEAS, TAU, gammaWidth, log10 } from './phys.js?v=ad7d4343';
import { chart, hitE, put, INK, SOFT, FAINT, YEL, PUR, GRN } from './common.js?v=ad7d4343';

// ================================================================ step 4: the average radiative width
// Top: where the width comes from, photon by photon. The contribution to <Gamma_gamma> per MeV of photon energy, as two
// solid glowing blocks stacked on a chart: E1 (yellow) at the bottom, M1 (purple) on top. The height axis is in meV per
// MeV; the blocks keep their size and the numbers on the axis follow the scale slider (as on the 2D page, where the curve is
// drawn to fit). Bottom: the width itself on a log rail from 0.1 to 5 eV; the green box is the measured 0.92 eV, the
// yellow bead the computed width, which slides as the slider scales the strength. Small sparks drift from the blocks into the
// bead: every photon energy adds its share to the sum.
const CW = 22, CH = 9, CY = 3.6, GY = -5.4, GX0 = -11, GX1 = 11;
const GX = (v) => lerp(GX0, GX1, (log10(v) - log10(0.1)) / (log10(5) - log10(0.1)));
const NSP = SMALL ? 36 : 70;
const nice = (m) => { const p = Math.pow(10, Math.floor(log10(m))), r = m / p; return (r <= 1.5 ? 1 : r <= 3 ? 2 : r <= 7 ? 5 : 10) * p; };
const s4 = {
  cam: SMALL ? [[2, 3, 42], [0, 0.6, 0]] : [[-4, 5, 35], [0.2, 0.4, 0]],
  build(g) {
    const ch = this.ch = chart(g, { y: CY, w: CW, h: CH, e1: SN, lin: [0, 1], ticks: [0, 1, 2, 3, 4, 5, 6, 7].map((e) => [e, `${e}`]), xTitle: 'photon energy Eγ (MeV)',
      title: SMALL ? 'share of ⟨Γγ⟩ per MeV of photon energy' : 'contribution to ⟨Γγ⟩ per MeV of photon energy', ls: 0.8 });
    const G = ch.grp;
    G.add(put(label('E1', { size: 0.95, anchor: 'left', color: YEL, weight: 700 }), ch.x1 - 4.6, ch.y1 + 1.22, 0.02));
    G.add(put(label('M1 (on top)', { size: 0.95, anchor: 'left', color: PUR, weight: 700 }), ch.x1 - 3.3, ch.y1 + 1.22, 0.02));
    this.blk = new THREE.Group(); G.add(this.blk);
    this.matE = new THREE.MeshStandardMaterial({ color: 0x8a6a10, emissive: C.photon, emissiveIntensity: 0.42, roughness: 0.6, transparent: true, opacity: 0.92 });
    this.matM = new THREE.MeshStandardMaterial({ color: 0x5a2a80, emissive: C.alpha, emissiveIntensity: 0.6, roughness: 0.6, transparent: true, opacity: 0.92 });
    // the height axis: tick labels that follow the scale, and its unit
    this.yt = [0, 1, 2, 3, 4].map(() => { const l = dynLabel({ size: 0.8, anchor: 'right', color: SOFT }); G.add(l); return l; });
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(5 * 6), 3)); this.ytl = new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ color: 0x24304a, transparent: true, depthWrite: false })); G.add(this.ytl);
    const un = put(label('meV per MeV', { size: 0.8, anchor: 'center', color: SOFT }), ch.x0 - 2.5, 0, 0.02); un.material.rotation = Math.PI / 2; G.add(un);
    // ---- the rail
    const rail = new THREE.Mesh(new THREE.BoxGeometry(GX1 - GX0, 0.12, 0.12), new THREE.MeshBasicMaterial({ color: C.soft })); rail.position.set(0, GY, 0); g.add(rail);
    const tk = []; [0.1, 0.2, 0.5, 1, 2, 5].forEach((v) => { tk.push(GX(v), GY - 0.45, 0, GX(v), GY + 0.45, 0); g.add(put(label(`${v} eV`, { size: 0.82, anchor: 'center', color: SOFT }), GX(v), GY - 1.25, 0)); });
    const tkg = new THREE.BufferGeometry(); tkg.setAttribute('position', new THREE.Float32BufferAttribute(tk, 3)); g.add(new THREE.LineSegments(tkg, new THREE.LineBasicMaterial({ color: C.soft })));
    g.add(put(label('⟨Γγ⟩, log scale', { size: 0.86, anchor: 'right', color: INK, weight: 600 }), GX1 + 0.3, GY + 1.25, 0));
    const b0 = GX(GGMEAS * 0.9), b1 = GX(GGMEAS * 1.1);
    this.band = new THREE.Mesh(new THREE.BoxGeometry(b1 - b0, 1.0, 1.0), new THREE.MeshBasicMaterial({ color: C.fission, transparent: true, opacity: 0.25, depthWrite: false }));
    this.band.position.set((b0 + b1) / 2, GY, 0); this.band.userData.meas = true; g.add(this.band);
    this.bandE = new THREE.LineSegments(new THREE.EdgesGeometry(this.band.geometry), new THREE.LineBasicMaterial({ color: C.fission, transparent: true, opacity: 0.7 })); this.bandE.position.copy(this.band.position); g.add(this.bandE);
    g.add(put(label(`measured ${GGMEAS} eV`, { size: 0.86, anchor: 'center', color: GRN, weight: 700 }), (b0 + b1) / 2, GY + 1.3, 0.2));
    this.bead = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(C.photon).multiplyScalar(1.2) })); this.bead.renderOrder = 6; this.bead.userData.calc = true; g.add(this.bead);
    this.beadG = glowSprite(C.photon, 2.6, 0.55); this.beadG.renderOrder = 6; g.add(this.beadG);
    this.cap = put(dynLabel({ size: 1.05, anchor: 'center', color: INK, weight: 600, serif: true }), 0, GY - 2.6, 0); g.add(this.cap);
    this.cap2 = put(dynLabel({ size: 0.8, anchor: 'center', color: SOFT }), 0, GY - 3.6, 0); g.add(this.cap2);
    // sparks from the blocks to the bead
    this.sp = new Pool(g, NSP, 0.13); this.spk = []; this.acc = 0;
    this.pickables = [ch.pick, this.band, this.bead];
    this.upK = -1; this.scK = -1; this._a = new THREE.Vector3(); this._b = new THREE.Vector3();
  },
  enter(S) { S.set('mode', 'gg'); },
  // the blocks: E1 from the axis up to its curve, M1 from there up to the total; normalised to fit, as in 2D
  blocks(up) {
    this.blk.children.forEach((m) => m.geometry.dispose()); this.blk.clear();
    const r = this.r1 = gammaWidth({ scale: 1, beta: 0, up }), ch = this.ch; let mx = 0; r.curve.forEach(([, a, b]) => (mx = Math.max(mx, a + b))); this.mx = mx;
    const Y = (v) => ch.y0 + (ch.y1 - ch.y0) * v / (mx * 1.1), pts = r.curve.filter((_, i) => i % 3 === 0 || i === r.curve.length - 1);
    const mk = (lo, hi, mat) => {
      const sh = new THREE.Shape(); sh.moveTo(ch.X(0), ch.y0);
      pts.forEach(([e, a, b]) => sh.lineTo(ch.X(e), Y(hi(a, b)))); sh.lineTo(ch.X(SN), Y(lo(...pts[pts.length - 1].slice(1))));
      for (let i = pts.length - 1; i >= 0; i--) sh.lineTo(ch.X(pts[i][0]), Y(lo(pts[i][1], pts[i][2])));
      sh.lineTo(ch.X(0), ch.y0);
      const geo = new THREE.ExtrudeGeometry(sh, { depth: 1.2, bevelEnabled: false, steps: 1 }); geo.translate(0, 0, -0.6);
      const m = new THREE.Mesh(geo, mat); m.renderOrder = 3; this.blk.add(m);
    };
    mk(() => 0, (a) => a, this.matE); mk((a) => a, (a, b) => a + b, this.matM);
    // where the sparks start: photon energies drawn in proportion to the contribution
    let c = 0; this.cum = r.curve.map(([e, a, b]) => [e, (c += a + b), a, b]); this.Yb = Y;
  },
  frame(S, dt) {
    const up = S.up > 0.5 ? 1 : 0, sc = S.scale, ch = this.ch;
    if (up !== this.upK) { this.upK = up; this.blocks(up); this.scK = -1; }
    const r = this.r1, gg = r.gg * sc, e1 = r.e1 * sc, m1 = r.m1 * sc;
    if (Math.abs(sc - this.scK) > 1e-5) {
      this.scK = sc;
      // tick labels in meV per MeV at this scale
      const top = (this.mx * 1.1 * r.D0MeV / TAU) * 1e9 * sc, st = nice(top / 3.2), pos = this.ytl.geometry.attributes.position.array;
      this.yt.forEach((l, i) => { const v = i * st, y = ch.y0 + (ch.y1 - ch.y0) * v / top; l.visible = y <= ch.y1 + 0.01; if (!l.visible) { pos.fill(0, i * 6, i * 6 + 6); return; } l.set(v >= 10 || v === 0 ? v.toFixed(0) : v.toFixed(1)); l.position.set(ch.x0 - 0.3, y, 0.02); pos.set([ch.x0 - 0.22, y, 0, ch.x1, y, -0.02], i * 6); });
      this.ytl.geometry.attributes.position.needsUpdate = true;
      const x = GX(clamp(gg, 0.1, 5)); this.bead.position.set(x, GY, 0.3); this.beadG.position.set(x, GY, 0.32);
      const inB = gg >= GGMEAS * 0.9 && gg <= GGMEAS * 1.1; this.band.material.opacity = inB ? 0.45 : 0.22;
      this.cap.set(`computed ⟨Γγ⟩ = ${(gg * 1000).toFixed(0)} meV (E1 ${(100 * e1 / gg).toFixed(0)} %, M1 ${(100 * m1 / gg).toFixed(0)} %)`);
      this.cap2.set(inB ? `× ${sc.toFixed(2)} on the strength: inside the measured band` : `× ${sc.toFixed(2)} on the strength: ${gg < GGMEAS ? (GGMEAS / gg).toFixed(1) + ' times below' : (gg / GGMEAS).toFixed(1) + ' times above'} the measured ${GGMEAS} eV`, inB ? '#7ff0b8' : SOFT);
    }
    this.beadG.material.opacity = 0.5 + (REDUCED ? 0 : 0.08 * Math.sin(S.time * 3));
    // sparks: born under the curves (E1 yellow, M1 purple), drifting down into the bead
    if (dt > 0 && !REDUCED) {
      this.acc += dt * (SMALL ? 14 : 24);
      while (this.acc >= 1 && this.spk.length < NSP) {
        this.acc--; const tot = this.cum[this.cum.length - 1][1], u = Math.random() * tot; let q = this.cum[0];
        for (const c of this.cum) { if (c[1] >= u) { q = c; break; } }
        const isM = Math.random() * (q[2] + q[3]) < q[3], h = isM ? lerp(q[2], q[2] + q[3], Math.random()) : q[2] * Math.random();
        this.spk.push({ x: ch.X(q[0]), y: this.Yb(h) + CY, t: 0, m: isM, life: 1.5 + Math.random() * 0.5 });
      }
      if (this.acc > 1) this.acc = 1;
    }
    this.sp.begin(); const bx = this.bead.position.x;
    for (let i = this.spk.length - 1; i >= 0; i--) {
      const p = this.spk[i]; p.t += dt / p.life; if (p.t >= 1) { this.spk.splice(i, 1); continue; }
      const u = p.t * p.t * (3 - 2 * p.t), mx = (p.x + bx) / 2, my = CY + ch.y0 - 1.0;
      const x = (1 - u) * (1 - u) * p.x + 2 * (1 - u) * u * mx + u * u * bx, y = (1 - u) * (1 - u) * p.y + 2 * (1 - u) * u * my + u * u * GY;
      this.sp.add(x, y, 0.9 * (1 - u), p.m ? C.alpha : C.photon, 1 - 0.5 * u, 1.6 * (1 - smoothEnd(p.t)));
    }
    this.sp.end();
  },
  tip(hit, S) {
    if (!hit) return '';
    const sc = S.scale, r = this.r1;
    if (hit.object === this.band) return `<b>Measured ⟨Γγ⟩ = ${GGMEAS} eV</b><br>From the shapes of resonances (RIPL value for iron-57).`;
    if (hit.object === this.bead) return `<b>Computed ⟨Γγ⟩ = ${(r.gg * sc * 1000).toFixed(0)} meV</b><br>The sum of the blocks above, with the strength scaled by ${sc.toFixed(2)}.`;
    const e = hitE(this.ch, hit); if (e == null) return '';
    const i = clamp(Math.floor(e / SN * 300), 0, 299), [, a, b] = r.curve[i], k = r.D0MeV / TAU * 1e9 * sc;
    return `<b>Eγ = ${e.toFixed(1)} MeV</b><br>E1: ${(a * k).toFixed(1)} meV per MeV<br>M1: ${(b * k).toFixed(1)} meV per MeV`;
  },
};
const smoothEnd = (t) => clamp((t - 0.75) / 0.25, 0, 1);
export default s4;
