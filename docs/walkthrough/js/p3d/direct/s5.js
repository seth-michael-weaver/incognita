import { THREE, C, clamp, lerp, TAU, SMALL, REDUCED, label, dynLabel, glowSprite, arrow, dashed, line } from '../engine.js?v=1c56e83d';
import { INK, SOFT, FAINT, WARM_TXT, put, P2, P3, ek, Nucleus } from './common.js?v=1c56e83d';

// ================================================================ step 5: giant resonances
// Top: three nuclei of the 2D chapter's medium mass (A = 100), each moving as a whole: breathing (r = R (1 + 0.13 s)),
// squash and stretch (1 + 0.2 s P2), pear (1 + 0.2 s P3), with s = sin(omega t); the chosen one is big, bright and quick,
// the others small and dim. Arrows show the motion. Click a nucleus or use the buttons to choose.
// Bottom, read straight on: where each sits in excitation energy, the 2D chapter's humps (Gaussian, sigma = 0.42 Gamma)
// with its systematics for A = 100: monopole E = 18.7 - 0.025 A, quadrupole E = 65 A^-1/3 (Gamma = 85 A^-2/3), octupole
// low E = 31 A^-1/3 and high E = 115 A^-1/3. The chosen mode's humps are filled orange; the dashed line is the last known level.
const A_GR = 100;
export const GR = [
  { k: 'mono', name: 'breathing (monopole)', E: 18.7 - 0.025 * A_GR, G: 3.0, h: 0.5 },
  { k: 'quad', name: 'squash and stretch (quadrupole)', E: 65 / Math.cbrt(A_GR), G: 85 / Math.pow(A_GR, 2 / 3), h: 1.0 },
  { k: 'oct', name: 'pear-shaped (octupole), low and high', E: 31 / Math.cbrt(A_GR), G: 5.0, h: 0.3, E2: 115 / Math.cbrt(A_GR), G2: 9.3 - A_GR / 48, h2: 0.45 },
];
const MODES = ['mono', 'quad', 'oct'], SHORT = ['breathing', 'squash and stretch', 'pear'];
const NXS = [-16.5, 0, 16.5], NY = 7, EMAX = 32, AX0 = -20, AX1 = 20, YB = -17, HT = 9;
const VA = new THREE.Vector3(), VB = new THREE.Vector3();
const X = (E) => lerp(AX0, AX1, E / EMAX);
function modeF(m, c, s) { if (m === 'mono') return 1 + 0.13 * s; if (m === 'quad') return 1 + 0.2 * s * P2(c); return 1 + 0.2 * s * P3(c); }

const giant = {
  cam: SMALL ? [[0, -1, 66], [0, -3, 0]] : [[0, 3, 55], [0, -1.5, 0]],
  build(g, S) {
    // ---- the three nuclei (symmetry axis left-right, as in 2D)
    this.nuc = MODES.map((m, i) => {
      const grp = put(new THREE.Group(), NXS[i], NY, 0); g.add(grp);
      const N = new Nucleus(grp, { A: 100, Z: 44, seed: 31 + i, pad: 1.0, k: 0.55, seg: SMALL ? 32 : 48 }); N.shell.userData.gr = m;
      const glow = glowSprite(C.warm, 30, 0); grp.add(glow);
      const arrows = (m === 'mono' ? [0, 1, 2, 3].map((q) => (q * Math.PI) / 2) : m === 'quad' ? [0, Math.PI] : [0]).map((th) => { const a = arrow(C.soft, 0.12); a.th = th; a.mat.depthWrite = false; grp.add(a); return a; });
      const lab = put(dynLabel({ size: 1.2, weight: 600, anchor: 'center', color: SOFT }), NXS[i], NY - 9.2, 0); g.add(lab);
      return { m, i, grp, N, glow, arrows, lab, sc: m === S.gr ? 1 : 0.62 };
    });
    this.lName = put(dynLabel({ size: 1.45, weight: 600, anchor: 'center', serif: true, color: INK }), 0, 17.2, 0); g.add(this.lName);
    // ---- the energy axis, ticks every 5 MeV
    const ax = arrow(C.faint, 0.06); ax.set(new THREE.Vector3(AX0, YB, 0), new THREE.Vector3(AX1 + 1.4, YB, 0)); ax.mat.emissiveIntensity = 0.3; g.add(ax);
    const tk = []; for (let E = 0; E <= 30; E += 5) { tk.push(X(E), YB, 0, X(E), YB - 0.5, 0); g.add(put(label(`${E}`, { size: 0.95, anchor: 'center', color: SOFT }), X(E), YB - 1.35, 0)); }
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(tk, 3)); g.add(new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ color: C.soft })));
    g.add(put(label('excitation energy (MeV)', { size: 1.0, anchor: 'right', color: SOFT }), AX1 + 1.4, YB - 2.8, 0));
    g.add(dashed([[X(4), YB, 0.05], [X(4), YB + HT * 0.8, 0.05]], C.faint, 0.3, 0.25, 0.8));
    g.add(put(label('last known level', { size: 1.0, anchor: 'center', color: FAINT }), X(4), YB + HT * 0.8 + 0.8, 0));
    // ---- the humps: a filled shape and an outline each
    this.humps = [];
    GR.forEach((gr) => [[gr.E, gr.G, gr.h], gr.E2 ? [gr.E2, gr.G2, gr.h2] : null].forEach((hp) => {
      if (!hp) return; const [E, G, h] = hp, sig = 0.42 * G, sh = new THREE.Shape(), pts = [];
      for (let i = 0; i <= 60; i++) { const e = E - 3 * sig + (6 * sig * i) / 60; pts.push(new THREE.Vector2(X(e), YB + HT * h * Math.exp(-((e - E) ** 2) / (2 * sig * sig)))); }
      sh.moveTo(X(E - 3 * sig), YB); pts.forEach((p) => sh.lineTo(p.x, p.y)); sh.lineTo(X(E + 3 * sig), YB);
      const fill = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })); fill.position.z = -0.05; fill.userData.gr = gr.k; g.add(fill);
      const out = line(pts.map((p) => [p.x, p.y, 0.05]), C.faint, 0.8); g.add(out);
      const lab = put(label(`about ${E.toFixed(0)} MeV up`, { size: 0.95, weight: 600, anchor: 'center', color: WARM_TXT }), X(E), YB + HT * h + 0.9, 0.1); g.add(lab);
      this.humps.push({ k: gr.k, fill, out, lab, E, h });
    }));
    this.pickables = [...this.nuc.map((n) => n.N.shell), ...this.humps.map((h) => h.fill)];
    this.cur = null;
  },
  enter(S) { S.set('mode', 'giant'); },
  frame(S, dt) {
    const t = S.time, sel = MODES.includes(S.gr) ? S.gr : 'quad', ke = ek(dt, 5);
    this.nuc.forEach((n) => {
      const on = n.m === sel; n.sc += ((on ? 1 : 0.62) - n.sc) * ke; n.grp.scale.setScalar(n.sc);
      const s = REDUCED ? (on ? 0.9 : 0.6) : Math.sin(t * (on ? 4.2 : 2.6) + n.i);
      n.N.deform((x) => modeF(n.m, x, s), t, 0.04);
      n.N.heat(on ? 0.15 : 0); n.N.shell.material.uniforms.k.value = on ? 0.7 : 0.3;
      n.glow.material.opacity = on ? 0.12 : 0; n.grp.rotation.y = 0.35 * Math.sin(t * 0.2 + n.i);
      const R = n.N.R0;
      n.arrows.forEach((a) => {
        const r1 = R * 1.28, r2 = R * (1.28 + 0.35 * s), show = Math.abs(s) > 0.12;
        a.visible = show; if (!show) return;
        a.set(VA.set(Math.cos(a.th) * r1, Math.sin(a.th) * r1, 0), VB.set(Math.cos(a.th) * r2, Math.sin(a.th) * r2, 0), 0.12);
        a.mat.opacity = on ? 0.9 : 0.45; a.mat.color.setHex(on ? C.warm : C.soft); a.mat.emissive.setHex(on ? C.warm : C.soft);
      });
      n.lab.set(SHORT[n.i], on ? INK : FAINT);
    });
    if (sel !== this.cur) {
      this.cur = sel; const info = GR.find((x) => x.k === sel); this.lName.set(info.name);
      this.humps.forEach((h) => { const on = h.k === sel; h.fill.material.opacity = on ? 0.3 : 0.0; h.out.material.color.setHex(on ? C.warm : C.faint); h.out.material.opacity = on ? 1 : 0.7; h.out.renderOrder = on ? 2 : 1; h.lab.visible = on; });
    }
  },
  pick(hit, S) { if (hit && hit.object.userData.gr) S.set('gr', hit.object.userData.gr); },
  tip(hit) {
    if (!hit) return ''; const k = hit.object.userData.gr; if (!k) return ''; const info = GR.find((x) => x.k === k);
    const es = info.E2 ? `about ${info.E.toFixed(0)} and ${info.E2.toFixed(0)} MeV` : `about ${info.E.toFixed(0)} MeV`;
    return `<b>${info.name}</b><br>${es} up, several MeV wide. Click to show it.`;
  },
};
export default giant;
