import { THREE, C, SMALL, REDUCED, smooth, dynLabel, ball, glowSprite } from '../engine.js?v=842dc8ba';
import { Show, MultChart, EnergyChart, Rain, tick, kick, put, INK, T_IN, T_SC, T_CNT, T_TOK, nuc } from './common.js?v=842dc8ba';

// ================================================================ step 1: how many neutrons one fission frees
// At the top, one fission at a time: a neutron flies in, the uranium nucleus (236 nucleons) stretches and tears into two
// fragments, and the fragments boil off their prompt neutrons, numbered 1, 2, 3 ... as they leave. When the last one is
// out the fission joins the left chart: its bar (the number of neutrons it freed) gets +1. The thin light line on each
// bar is the measured share; the buttons add 100 or 1000 fissions, carried into the bars by a stream of orange tokens,
// and the bars settle onto the lines. The right chart (energies, the next step) waits dimmed.
const EV = new THREE.Vector3(0, SMALL ? 4.6 : 8.4, 0);

export function nucleusTip(show, S) {
  const l = S.fo.ev[S.fo.ev.length - 1], a = l ? S.time - l.t0 : -1, N = nuc();
  if (l && a >= T_SC) return '<b>A fission fragment</b><br>one of the two pieces the nucleus tore into; it flies off and boils off neutrons';
  if (l && a >= T_IN) return '<b>Uranium-236, torn apart</b><br>uranium-235 plus the neutron it caught, stretching until it splits';
  return `<b>Uranium-235 + a neutron</b><br>236 nucleons: ${N.prot.filter(Boolean).length} protons (red) and ${236 - N.prot.filter(Boolean).length} neutrons (blue)`;
}

const s1 = {
  cam: SMALL ? [[0, 0.7, 26], [0, -0.9, 0]] : [[-1.5, 2.2, 41], [-0.5, -0.3, 0]],
  build(g) {
    this.show = new Show(g, EV, 'count');
    this.mult = new MultChart(g, SMALL ? { x0: -8.5, x1: 8.5, y0: -5.4, H: 4.6 } : { x0: -17, x1: -3.5, y0: -9.6, H: 8 });
    this.en = SMALL ? null : new EnergyChart(g, { x0: 1.5, x1: 17, y0: -9.6, H: 8, focus: 0.35 });
    this.rain = new Rain(g, EV, this.mult, this.en);
    this.nf = put(dynLabel({ size: 1.1, anchor: 'center', color: INK, weight: 600, serif: true }), SMALL ? 0 : -1, SMALL ? -9.2 : -13.3, 0.5); g.add(this.nf);
    this.pickables = [this.show.mesh, ...this.mult.pickables, ...(this.en ? this.en.pickables : [])];
    this.plusFor = null;
    // the token that carries a shown fission from its caption into its bar
    this.tok = ball(C.warm, 0.32, 0.9); this.tokG = glowSprite(C.warm, 2.2, 0.5); this.tok.visible = this.tokG.visible = false; g.add(this.tok, this.tokG);
    this.tA = new THREE.Vector3(); this.tB = new THREE.Vector3();
  },
  enter(S) { kick(S); },
  frame(S, dt) {
    tick(S, dt, false);
    this.show.update(S, dt); this.mult.update(S, dt); if (this.en) this.en.update(S, dt); this.rain.update(S);
    const F = S.fo, l = F.ev[F.ev.length - 1];
    if (l && l.counted && !l.void && l !== this.plusFor && S.time - l.t0 < T_CNT + 0.4) { this.plusFor = l; this.mult.plusOne(l.nu, S.time); }
    // a shown fission's token: from under the caption, in an arc, onto the bar of its neutron count
    const ta = l ? S.time - l.t0 - (T_CNT - T_TOK) : -1, ton = !REDUCED && l && !l.void && ta >= 0 && ta < T_TOK;
    this.tok.visible = this.tokG.visible = !!ton;
    if (ton) {
      const u = smooth(0, T_TOK, ta), A = this.tA.set(EV.x, EV.y - (SMALL ? 1.5 : 2.0), 1.5), B = this.mult.top(l.nu, this.tB);
      this.tok.position.lerpVectors(A, B, u); this.tok.position.y += 2.2 * Math.sin(Math.PI * u); this.tokG.position.copy(this.tok.position);
    }
    this.nf.set(`${F.n} fissions`);
  },
  tip(hit, S) {
    if (!hit) return ''; const u = hit.object.userData;
    if (hit.object === this.show.mesh) return nucleusTip(this.show, S);
    if (u.nu !== undefined) return this.mult.tip(u.nu, S);
    if (u.bin !== undefined) return this.en.tip(u.bin, S);
    return '';
  },
};
export default s1;
