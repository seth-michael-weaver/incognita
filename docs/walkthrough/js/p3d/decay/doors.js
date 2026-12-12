import { label, dynLabel, Photons, REDUCED } from '../engine.js?v=1c56e83d';
import { THREE, C, HEX, clamp, smooth, SMALL, SEP, shares, rooms, fmt, pct, INK, SOFT, FAINT, WARM, put, K, Inst, balls, Glows, Doors, hotNucleus, ALPHA4, _v } from './common.js?v=1c56e83d';

// ================================================================ steps 1 and 4: the hot nucleus in a room with five doors
// We stand behind the hot nucleus and look out at a curved wall with one door per way out: photon, neutron, proton, alpha
// and fission. Each door's lit gap is that exit's share (as in the 2D chapter: share = T x rho / sum); grey doors are shut.
// Balls (and yellow wave packets for light) stream from the nucleus out through the gaps at the same rates. Over each
// door: its share; under it, T and the number of states left behind. A ruler in front gives the excitation energy, with
// the three particle thresholds marked (alpha 7, neutron 8, proton 9 MeV). Step 1 holds 10 MeV; step 4 starts at 7 and
// the slider moves it.
const DOORS = [
  { k: 'g', name: 'photon γ', col: C.photon },
  { k: 'n', name: 'neutron n', col: C.neutron },
  { k: 'p', name: 'proton p', col: C.proton },
  { k: 'a', name: 'alpha α', col: C.alpha },
  { k: 'f', name: 'fission', col: C.fission },
];
const RD = 15, ANG = [-0.92, -0.46, 0, 0.46, 0.92], DH = 5.4, DW = 3.3, N0 = new THREE.Vector3(0, 1.4, 0);
const E0 = 5, E1 = 24, RS = 0.62, RX0 = -((E1 - E0) * RS) / 2, RY = -1.6, RZ = 3.8;   // the energy ruler in front
const rX = (E) => RX0 + (E - E0) * RS;
const FLY = 1.5;

export function makeDoors(step) {
  return {
    cam: SMALL ? [[0, 15, 22], [0, 0.3, -6]] : [[0, 13.6, 20.4], [0, -0.6, -6.5]],
    build(g) {
      this.g = g; this.fly = []; this.acc = 0; this.Ek = null; this.hover = -1;
      // the floor of the room: a faint disc and the curve of the wall
      const arc = []; for (let i = 0; i <= 64; i++) { const a = -1.2 + (2.4 * i) / 64; arc.push(new THREE.Vector3(RD * Math.sin(a), 0.01, -RD * Math.cos(a))); }
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(arc), new THREE.LineBasicMaterial({ color: 0x33415e })));
      // the nucleus
      this.nuc = hotNucleus(g, 57, 26, 21, 0.7, 0.42); this.nuc.root.position.copy(N0);
      this.eLab = dynLabel({ size: 0.8 * K, anchor: 'center', weight: 700, color: WARM }); g.add(this.eLab);
      // the doors
      this.doors = new Doors(g, 5, { thick: 0.16 }); this.lab = []; this.pickM = [];
      DOORS.forEach((d, i) => {
        const a = ANG[i], x = RD * Math.sin(a), z = -RD * Math.cos(a);
        d.x = x; d.z = z; d.ry = -a;
        const nm = put(label(d.name, { size: 0.95 * K, anchor: 'center', weight: 700, color: HEX(d.col) }), x, -0.75, z + 0.6);
        const sh = put(dynLabel({ size: 1.25 * K, anchor: 'center', weight: 700, color: INK }), x, DH + 1.0, z);
        const t1 = put(dynLabel({ size: 0.78 * K, anchor: 'center', color: SOFT }), x, -1.75, z + 0.6);
        const t2 = put(dynLabel({ size: 0.78 * K, anchor: 'center', color: SOFT }), x, -2.7, z + 0.6);
        g.add(nm, sh, t1, t2); this.lab.push({ nm, sh, t1, t2 });
        const pb = new THREE.Mesh(new THREE.BoxGeometry(DW + 0.6, DH + 0.6, 0.6), new THREE.MeshBasicMaterial({ visible: false })); pb.position.set(x, DH / 2, z); pb.rotation.y = -a; pb.userData.door = i; g.add(pb); this.pickM.push(pb);
      });
      // flying particles: balls (n, p, and the four of an alpha), light as wave packets
      this.balls = balls(g, 300, 0.3); this.glows = new Glows(g, 120); this.ph = new Photons(g, 16);
      // the ruler: excitation energy, with the thresholds
      const rz = RZ, tk = [new THREE.Vector3(rX(E0), RY, rz), new THREE.Vector3(rX(E1), RY, rz)];
      for (let E = E0; E <= E1; E++) { const big = E % 5 === 0; tk.push(new THREE.Vector3(rX(E), RY, rz), new THREE.Vector3(rX(E), RY - (big ? 0.32 : 0.16), rz)); }
      g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(tk), new THREE.LineBasicMaterial({ color: C.soft, transparent: true, opacity: 0.75 })));
      [5, 10, 15, 20].forEach((E) => g.add(put(label(String(E), { size: 0.62 * K, anchor: 'center', color: FAINT }), rX(E), RY - 0.75, rz)));
      g.add(put(label('24', { size: 0.62 * K, anchor: 'center', color: FAINT }), rX(24) + 0.2, RY - 0.75, rz));
      g.add(put(label('excitation energy (MeV)', { size: 0.66 * K, anchor: 'center', color: FAINT }), (rX(E0) + rX(E1)) / 2, RY - 1.45, rz));
      [['a', C.alpha, 'α'], ['n', C.neutron, 'n'], ['p', C.proton, 'p']].forEach(([k, col, s]) => {
        const E = SEP[k]; g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(rX(E), RY, rz), new THREE.Vector3(rX(E), RY + 0.55, rz)]), new THREE.LineBasicMaterial({ color: col })));
        g.add(put(label(s, { size: 0.8 * K, anchor: 'center', weight: 700, color: HEX(col) }), rX(E), RY + 0.95, rz));
      });
      // the energy marker: a thin orange post with a small arrowhead on the ruler (thin, so the α n p letters stay readable behind it)
      this.mark = new THREE.Group(); const mm = new THREE.MeshBasicMaterial({ color: C.warm });
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.25, 0.07), mm); post.position.y = 0.3 + 0.625; const tipM = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.3, 12), mm); tipM.rotation.x = Math.PI; tipM.position.y = 0.15;
      this.mark.add(post, tipM); g.add(this.mark);
      this.lead = put(dynLabel({ size: 1.25 * K, anchor: 'center', weight: 600, color: INK, serif: true }), 0, DH + 2.6, -RD); g.add(this.lead);
      this.pickables = [...this.pickM, this.nuc.mesh];
    },
    enter(S) { if (step === 0) S.to('E', 10); else S.to('E', 7); },
    frame(S, dt) {
      const E = clamp(S.E, 5, 24), t = S.time, still = dt === 0;
      const key = Math.round(E * 100);
      if (key !== this.Ek) { this.Ek = key; this.sh = shares(E); this.labels(E); }
      const { sh } = this.sh;
      this.nuc.update(t, 1 + E / 6, still); this.nuc.root.rotation.y = 0.15 * t;
      this.nuc.glow.material.opacity = 0.18 + E / 60; this.nuc.shell.material.uniforms.k.value = 0.25 + E / 50;
      // doors
      this.doors.begin();
      DOORS.forEach((d, i) => {
        const closed = d.k === 'f' || (d.k !== 'g' && E <= SEP[d.k]);
        this.doors.set(i, { x: d.x, y: 0, z: d.z, h: DH, w: DW, open: closed ? 0 : sh[d.k], color: d.col, ry: d.ry, dim: this.hover === i ? 1.35 : 1 });
      });
      this.doors.end();
      this.mark.position.set(rX(E), RY, RZ); this.eLab.position.set(rX(E), RY + 2.0, RZ);
      // particles stream out at the shares
      if (!still) {
        this.acc += dt * 16;
        while (this.acc > 1) {
          this.acc -= 1; if (this.fly.length > 70) continue;
          const r = Math.random(); let a = 0;
          for (let i = 0; i < 4; i++) { const k = DOORS[i].k; a += sh[k]; if (r < a) { this.launch(i, t, Math.random() - 0.5, Math.random() - 0.5); break; } }
        }
      } else if (!this.frozen) { this.frozen = true; this.fly.length = 0; let a = 0; for (let n = 0; n < 24; n++) { const r = (n + 0.5) / 24; a = 0; for (let i = 0; i < 4; i++) { a += sh[DOORS[i].k]; if (r < a) { this.fly.push({ i, t0: t - (n / 24) * FLY, j: ((n * 7) % 10) / 10 - 0.45, jy: ((n * 3) % 10) / 10 - 0.45 }); break; } } } }
      this.balls.begin(); this.glows.begin();
      for (let n = this.fly.length - 1; n >= 0; n--) {
        const f = this.fly[n], u = (t - f.t0) / FLY;
        if ((u > 1 && !still) || DOORS[f.i].k === 'f') { this.fly.splice(n, 1); continue; }
        if (f.i === 0 && !still) continue;   // light is drawn by the wave packets (a still picture shows a yellow dot)
        this.pos(f, u, _v); const fade = 1 - smooth(0.8, 1, u);
        if (f.i === 0) { this.balls.add(_v.x, _v.y, _v.z, C.photon, 0.6, 1.4); this.glows.add(_v.x, _v.y, _v.z, C.photon, 1.6, 0.6); continue; }
        if (DOORS[f.i].k === 'a') { for (const [x, y, z, c] of ALPHA4) this.balls.add(_v.x + x * 1.6, _v.y + y * 1.6, _v.z + z * 1.6, c, 0.78 * fade, 1); this.glows.add(_v.x, _v.y, _v.z, C.alpha, 1.4, 0.5 * fade); }
        else { const c = DOORS[f.i].k === 'n' ? C.neutron : C.proton; this.balls.add(_v.x, _v.y, _v.z, c, fade, 1); this.glows.add(_v.x, _v.y, _v.z, c, 0.9, 0.35 * fade); }
      }
      this.balls.end(); this.glows.end(); this.ph.update(dt);
    },
    gapPt(f, out) { const i = f.i, d = this.doors; return out.copy(d.mid[i]).addScaledVector(d.ax[i], f.j * Math.max(0, d.gapW[i] - 0.3)).setY(d.mid[i].y + f.jy * DH * 0.3); },
    pos(f, u, out) {
      const gp = this.gapPt(f, new THREE.Vector3());
      if (u < 0.55) return out.lerpVectors(N0, gp, u / 0.55);
      const v = (u - 0.55) / 0.45; return out.copy(gp).sub(N0).normalize().multiplyScalar(v * RD * 0.45).add(gp);
    },
    launch(i, t, j, jy) {
      const f = { i, t0: t, j, jy }; this.fly.push(f);
      if (i === 0) { const gp = this.gapPt(f, new THREE.Vector3()), d = gp.clone().sub(N0); this.ph.spawn(N0, d, { speed: d.length() / (0.55 * FLY), life: FLY, len: 2.4, amp: 0.3 }); }
    },
    labels(E) {
      const { sh, w } = this.sh;
      DOORS.forEach((d, i) => {
        const L = this.lab[i], closed = d.k === 'f' || (d.k !== 'g' && E <= SEP[d.k]);
        if (closed) {
          L.sh.set('', FAINT); L.t1.set(d.k === 'f' ? 'heavy nuclei only' : `shut below ${SEP[d.k]} MeV`, FAINT); L.t2.set(''); L.nm.material.opacity = 0.6; return;
        }
        L.nm.material.opacity = 1; L.sh.set(pct(sh[d.k]), INK);
        const rm = rooms(d.k, E), T = d.k === 'g' ? null : w[d.k] / Math.max(rm, 1e-9) / (d.k === 'a' ? 1 : 2), f = fmt(rm);
        L.t1.set(T === null ? 'weak door' : `T ≈ ${T < 0.01 ? T.toExponential(0) : T.toFixed(2)}`);
        L.t2.set(`× ≈ ${f} state${f === '1' ? '' : 's'}`);
      });
      this.eLab.set(`${E.toFixed(1)} MeV`); this.frozen = false;
      this.lead.set(sh.n > 0.5 ? 'the neutron door takes nearly everything' : sh.g > 0.5 ? 'below the neutron threshold, nearly all decays emit light' : 'the doors share the decays');
    },
    tip(hit, S) {
      this.hover = hit && hit.object.userData.door != null ? hit.object.userData.door : -1;
      if (!hit) return '';
      if (hit.object === this.nuc.mesh) return `<b>The hot compound nucleus</b><br>${clamp(S.E, 5, 24).toFixed(1)} MeV of excitation to get rid of.`;
      const d = DOORS[this.hover]; if (!d) return '';
      const E = clamp(S.E, 5, 24);
      if (d.k === 'f') return '<b>Fission</b><br>Splitting in two: open only for heavy nuclei, so shut here.';
      if (d.k !== 'g' && E <= SEP[d.k]) return `<b>${d.name}</b><br>Shut: it costs ${SEP[d.k]} MeV to pull this particle out, more than the nucleus has.`;
      return `<b>${d.name}: ${pct(this.sh.sh[d.k])}</b><br>its share of the decays: T × states left behind, over the sum for all doors.`;
    },
  };
}
