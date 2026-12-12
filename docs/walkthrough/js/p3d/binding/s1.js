import { THREE, C, clamp, SMALL, REDUCED, label, dynLabel, glowSprite, ball, line, dashed, setLine, nucleonMesh } from '../engine.js?v=1c56e83d';
import { bOf, bF, nameOf, zOf, TOP, XA, X0, ZF, INK, SOFT, GREEN, WARM, put, fillNucleus, buildChart } from './common.js?v=1c56e83d';

// ================================================================ step 1: the curve, and where a nucleus sits on it
// The measured binding energy per nucleon as a lit green slab, read straight on: A along the bottom, MeV per nucleon up
// the side. The orange ball is the slider's nucleus on the curve, with dashed guides to both axes; above it floats that
// nucleus itself, A nucleons (protons red, neutrons blue), so "more nucleons" and "how tightly each is held" are seen
// together. Two short notes on the slopes say why the curve rises and then falls; the top (Ni-62) is marked.
// Hover the curve to read any nucleus; click to choose it.
const H = 15, NS = 0.34, BR = 0.36;

const s1 = {
  cam: SMALL ? [[-0.8, 10.0, 32.5], [-0.8, 7.8, 0]] : [[0.6, 11.0, 34.5], [0.6, 7.9, 0]],
  build(g) {
    const ch = this.ch = buildChart(g, { b0: 0, b1: 9.8, H, ticks: [0, 3, 6, 9] }), Y = ch.Y;
    // the top of the curve, labelled just under it (the chosen nucleus floats above the curve, never here)
    const px = XA(TOP[0]), py = Y(TOP[1]);
    g.add(line([[px, py - 0.25, ZF + 0.2], [px, py - 0.85, ZF + 0.2]], C.fission, 0.7));
    g.add(put(label(`${TOP[3]}-${TOP[0]}: most tightly bound`, { size: 0.8, color: GREEN, weight: 600 }), px - 0.25, py - 1.25, ZF + 0.3));
    const pg = glowSprite(C.fission, 2.2, 0.3); g.add(put(pg, px, py, ZF + 0.1));
    g.add(put(label('measured masses (AME2020)', { size: 0.7, anchor: 'right', color: SOFT }), XA(268), Y(0.55), ZF + 0.2));
    // why the curve has a top: two notes on its slopes (left out on phones, where they would crowd the curve)
    this.notes = [];
    if (!SMALL) {
      const mk = (x, y, a, b) => { const l1 = put(label(a, { size: 0.78, anchor: 'center', color: SOFT }), x, y + 0.5, ZF + 0.3), l2 = put(label(b, { size: 0.78, anchor: 'center', color: SOFT }), x, y - 0.5, ZF + 0.3); g.add(l1, l2); return { l: [l1, l2], x0: x - 4.8, x1: x + 4.8, yb: y - 1.05, yt: y + 1.05 }; };
      this.notes.push(mk(XA(62), Y(3.9), 'light nuclei: many nucleons sit at', 'the surface, with fewer neighbours'));
      this.notes.push(mk(XA(205), Y(3.9), 'heavy nuclei: many protons,', 'all pushing each other apart'));
    }
    // the marker: an orange ball on the curve with dashed guides to both axes
    this.ball = ball(C.warm, BR, 0.85); this.glow = glowSprite(C.warm, 2.4, 0.45); g.add(this.ball, this.glow);
    this.vl = dashed([[0, 0, 0], [0, 1, 0]], C.warm, 0.3, 0.22, 0.75); this.vl2 = dashed([[0, 0, 0], [0, 1, 0]], C.warm, 0.3, 0.22, 0.75); g.add(this.vl2); this.hl = dashed([[0, 0, 0], [1, 0, 0]], C.warm, 0.3, 0.22, 0.75); g.add(this.vl, this.hl);
    // the nucleus itself, floating over its point
    this.nuc = new THREE.Group(); this.nm = nucleonMesh(260); this.nm.count = 0; this.nuc.add(this.nm); g.add(this.nuc);
    this.lead = line([[0, 0, 0], [0, 1, 0]], C.warm, 0.55); g.add(this.lead);
    this.name = dynLabel({ size: 1.0, anchor: 'center', weight: 700, color: WARM }); g.add(this.name);
    // the hovered point
    this.hov = glowSprite(0xffffff, 1.3, 0); g.add(this.hov);
    // the reading, under the chart
    this.cap = put(dynLabel({ size: SMALL ? 1.0 : 1.15, anchor: 'center', weight: 600, serif: true, color: INK }), 0, -3.5, ZF); g.add(this.cap);
    this.pickables = [ch.cols]; this.af = null; this.shownA = -1; this.R = 1; this.hovA = null;
  },
  enter(S) { S.set('mode', 0); },
  frame(S, dt) {
    const Y = this.ch.Y, A = clamp(Math.round(S.pick), 2, 260);
    // the marker glides along the curve to the chosen A (a quarter second); with reduced motion it is simply there
    if (this.af === null || dt <= 0) this.af = A; else this.af += (A - this.af) * (1 - Math.exp(-12 * dt));
    if (Math.abs(this.af - A) < 0.02) this.af = A;
    const af = this.af, x = XA(af), y = Y(bF(af)), z = ZF + 0.15;
    this.ball.position.set(x, y, z); this.glow.position.set(x, y, z + 0.1); this.glow.material.opacity = 0.4 + (dt > 0 ? 0.06 * Math.sin(S.time * 3) : 0);
    // the guide down to the A axis leaves a gap where it would run through a slope note, so the note stays readable
    const cut = this.notes.find((n) => x > n.x0 && x < n.x1 && y - BR > n.yt);
    setLine(this.vl, [[x, 0, z - 0.1], [x, cut ? cut.yb : y - BR, z - 0.1]]); this.vl2.visible = !!cut;
    if (cut) setLine(this.vl2, [[x, cut.yt, z - 0.1], [x, y - BR, z - 0.1]]);
    setLine(this.hl, [[X0, y, z - 0.1], [x - BR, y, z - 0.1]]);
    // the nucleus: rebuilt when its nucleon count changes, slowly turning
    const An = Math.round(af);
    if (An !== this.shownA) { this.shownA = An; this.R = fillNucleus(this.nm, An, zOf(An), NS); }
    const R = this.R, ny = y + BR + 0.45 + R;
    this.nuc.position.set(x, ny, ZF); if (dt > 0) this.nuc.rotation.y += dt * 0.35;
    setLine(this.lead, [[x, y + BR, ZF], [x, ny - R, ZF]]); this.lead.visible = ny - R - (y + BR) > 0.15;
    this.name.set(nameOf(A)).position.set(x, ny + R + 0.75, ZF);
    const b = bOf(A);
    this.cap.set(`${nameOf(A)}: ${b.toFixed(3)} MeV per nucleon · ${(A * b).toFixed(0)} MeV in all`);
  },
  tip(hit) {
    const on = hit && hit.object === this.ch.cols && hit.instanceId != null;
    this.hov.material.opacity = on ? 0.55 : 0;
    if (!on) { this.hovA = null; return ''; }
    const A = this.ch.colA[hit.instanceId], b = bOf(A); this.hovA = A;
    this.hov.position.set(XA(A), this.ch.Y(b), ZF + 0.2);
    return `<b>${nameOf(A)}</b><br>${b.toFixed(3)} MeV per nucleon · ${(A * b).toFixed(0)} MeV in all<br>Click to choose it`;
  },
  pick(hit, S) { if (hit && hit.object === this.ch.cols && hit.instanceId != null) S.to('pick', clamp(this.ch.colA[hit.instanceId], 2, 260), true); },
};

export default s1;
