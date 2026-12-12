import { THREE, C, HEX, clamp, lerp, smooth, SMALL, REDUCED, label, dynLabel, glowSprite, fresnelBall, ball, dashedRing, dashed, setLine, Pool } from '../engine.js?v=842dc8ba';
import { INK, SOFT, FAINT, WARM_TXT, NEU_TXT, put, P2, Nucleus, segs } from './common.js?v=842dc8ba';

// ================================================================ step 1: aim (impact parameter b)
// The nucleus (iron-56) with its dense core out to about 0.84 R and a glassy skin out to 1.18 R (the dotted ring). One
// neutron every 2.6 s flies in from the left along a line b nuclear radii above the centre (the dashed line, and the
// bracket marked b). The 2D chapter's three outcomes and its path: b < 0.82 swallowed (the nucleus glows with the shared
// energy), 0.82 < b < 1.18 grazes (one push at the surface: a flash there, the nucleus wobbles on its 2+ level, the
// neutron bends towards it and flies on a little slower), b > 1.18 misses (it only bends: elastic). The whole path for
// the current b is drawn faintly so the outcome can be read without waiting.
const R = 6, RC = 0.84 * R, RS = 1.18 * R, XS = -2.6 * R, XE = 2.6 * R, PER = 2.6, NP = 90, DX = -1.45 * R, RN = 0.75;
const kindOf = (b) => (b < 0.82 ? 'in' : b < 1.18 ? 'graze' : 'miss');
const RMIN = RC + RN + 0.15;
/** the neutron's position at phase u of its pass, for aim b (the 2D chapter's path; y is up here) */
function pathAt(b, u, out) {
  const kind = kindOf(b), yb = b * R;
  if (kind === 'in') { const uu = Math.min(u, 0.46) / 0.46; return out.set(lerp(XS, -Math.sqrt(Math.max(0, RC * RC - yb * yb)) * 0.6, uu), yb, 0); }
  const bend = kind === 'graze' ? 0.55 : clamp(0.25 - (b - 1.18) * 0.8, 0, 0.25);
  const ux = kind === 'graze' && u > 0.5 ? 0.5 + (u - 0.5) * 0.8 : u;   // a grazing neutron leaves a little slower
  // the 2D's sideways drop (bend R, half that for a miss) builds up over the same stretch (its u = 0.42 to 0.75), but as a
  // curve into a straight outgoing line rather than a step that levels off: drawn as a whole path, the step looked odd
  const xa = lerp(XS, XE, 0.42), xb = lerp(XS, XE, 0.75), dy = bend * R * (kind === 'graze' ? 1 : 0.5);
  let x = lerp(XS, XE, ux); const tt = Math.max(0, (x - xa) / (xb - xa));
  let y = yb - dy * (tt < 1 ? 0.5 * tt * tt : tt - 0.5);
  const d = Math.hypot(x, y); if (d < RMIN && d > 1e-6) { x = (x / d) * RMIN; y = (y / d) * RMIN; }   // it skims the core, never crosses it
  return out.set(x, y, 0);
}

const graze = {
  cam: SMALL ? [[0, 2, 50], [0, 0.5, 0]] : [[4, 3.5, 42], [-0.5, 0.3, 0]],
  build(g, S) {
    // ---- the nucleus: core + skin
    this.N = new Nucleus(g, { A: 56, Z: 26, seed: 9, pad: RC - 4.44, k: 0.45 });
    this.skin = fresnelBall(RS, C.cool, 1.8, 0.12); g.add(this.skin);
    const ring = dashedRing(RS, 0, C.soft, 0.55, 0.45); ring.rotation.x = Math.PI / 2; ring.material.transparent = true; ring.material.opacity = 0.8; g.add(ring);
    g.add(put(label('skin (surface)', { size: 1.0, color: SOFT }), RS * 0.74 + 0.4, -RS * 0.74 - 0.6, 0));
    this.heatGlow = glowSprite(C.warm, RC * 4.2, 0); g.add(this.heatGlow);
    // ---- the aim: a faint centre line, the line of flight, and the bracket b between them
    g.add(dashed([[XS - 1.5, 0, 0], [-RS - 0.6, 0, 0]], C.faint, 0.5, 0.4, 0.6));
    this.aim = dashed([[XS - 1.5, 6, 0], [-RS, 6, 0]], C.soft, 0.35, 0.5, 0.75); g.add(this.aim);
    this.dim = segs(new Array(18).fill(0), C.soft, 0.9); g.add(this.dim);
    this.lB = dynLabel({ size: 1.1, color: INK, weight: 600, anchor: 'right' }); g.add(this.lB);
    this.lAim = put(dynLabel({ size: 1.1, color: NEU_TXT, weight: 600 }), XS - 1.5, 7, 0); g.add(this.lAim);
    // ---- the whole path for this b, drawn faintly
    this.path = dashed(Array.from({ length: NP }, () => [0, 0, 0]), C.neutron, 0.4, 0.35, 0.55); this.path.frustumCulled = false; g.add(this.path);
    // ---- the neutron, its trail, and the flash where it pushes the surface
    this.n = ball(C.neutron, RN, 0.7); this.n.material.transparent = true; this.nGlow = glowSprite(C.neutron, 3.2, 0.5); g.add(this.n, this.nGlow);
    this.trail = new Pool(g, 10, 0.5); this.flash = glowSprite(C.warm, 7, 0); g.add(this.flash);
    // ---- words
    this.lState = put(dynLabel({ size: 1.2, color: WARM_TXT, weight: 600, anchor: 'center' }), 0, -RS - 1.6, 0);
    this.lCap = put(dynLabel({ size: 1.2, color: INK, anchor: 'center', serif: true, italic: true }), 0.5, -RS - 3.6, 0); g.add(this.lState, this.lCap);
    this.pk = null; this._p = new THREE.Vector3(); this._t = new THREE.Vector3();
    this.pickables = [this.N.shell, this.n];
  },
  enter(S) { S.set('mode', 'graze'); },
  frame(S, dt) {
    const b = clamp(S.b, 0, 1.5), kind = kindOf(b), t = S.time, yb = b * R;
    const u = REDUCED ? 0.8 : (((t % PER) + PER) % PER) / PER;
    // ---- what depends on b only
    const key = b.toFixed(3);
    if (key !== this.pk) {
      this.pk = key; const pts = [], uEnd = kind === 'in' ? 0.46 : 1;
      for (let i = 0; i < NP; i++) { pathAt(b, (i / (NP - 1)) * uEnd, this._p); pts.push([this._p.x, this._p.y, -0.3]); }
      setLine(this.path, pts); setLine(this.aim, [[XS - 1.5, yb, 0], [-RS - 0.3, yb, 0]]);
      const a = this.dim.geometry.attributes.position, w = 0.45; let k = 0; const sv = (x, y) => a.setXYZ(k++, x, y, 0.2);
      sv(DX, 0); sv(DX, yb); sv(DX - w, 0); sv(DX + w, 0); sv(DX - w, yb); sv(DX + w, yb); a.needsUpdate = true; this.dim.visible = b > 0.04;
      this.lB.set('b').position.set(DX - 0.45, yb / 2, 0.2); this.lB.visible = b > 0.22;
      this.lAim.set(`b = ${b.toFixed(2)} R`).position.set(XS - 1.5, yb + (yb > 0.5 ? 1.15 : -1.15), 0);
      this.dim.material.color.setHex(kind === 'in' ? C.warm : kind === 'graze' ? C.cool : C.soft);
    }
    // ---- the nucleus: heats if swallowed, wobbles if grazed
    const hit = smooth(0.42, 0.5, u), past = smooth(0.42, 0.75, u);
    const heat = kind === 'in' ? hit * (1 - smooth(0.85, 1, u)) : 0;
    const wob = kind === 'graze' ? (REDUCED ? 0.09 : hit * Math.sin((u - 0.45) * 30) * Math.exp(-(u - 0.45) * 6) * 0.12) : 0;
    this.N.deform((x, y) => 1 + 1.5 * wob * P2(y), t, 0.05 + 0.12 * heat, Math.abs(wob) < 1e-4 ? 'round' : undefined);
    this.N.heat(heat); this.heatGlow.material.opacity = 0.32 * heat;
    this.N.g.rotation.y = 0.25 * Math.sin(t * 0.3);
    // ---- the neutron
    pathAt(b, u, this._p); const P = this._p;
    let alpha = smooth(0, 0.05, u) * (1 - smooth(0.92, 1, u)); if (kind === 'in') alpha = REDUCED ? 0 : 1 - hit;
    this.n.position.copy(P); this.n.material.opacity = alpha; this.n.visible = alpha > 0.02; this.nGlow.position.copy(P); this.nGlow.material.opacity = 0.45 * alpha;
    this.trail.begin();
    if (!REDUCED && alpha > 0.05) for (let i = 1; i < 9; i++) { const uu = u - i * 0.012; if (uu < 0) break; pathAt(b, uu, this._t); this.trail.add(this._t.x, this._t.y, 0, C.neutron, (1 - i * 0.1) * alpha, 0.9 - i * 0.06); }
    this.trail.end();
    // ---- the push at the surface: a flash under the neutron's closest point
    pathAt(b, 0.5, this._t); const d = this._t.length() || 1; this.flash.position.copy(this._t).multiplyScalar((RC + 0.3) / d);
    this.flash.material.opacity = kind === 'graze' ? (REDUCED ? 0.35 : 0.85 * smooth(0.4, 0.47, u) * (1 - smooth(0.5, 0.75, u))) : 0;
    // ---- words
    if (kind === 'in') { this.lState.set('swallowed', WARM_TXT); this.lState.material.opacity = hit; this.lCap.set('absorbed: its energy is shared by all nucleons', WARM_TXT); this.lCap.material.opacity = hit; }
    else if (kind === 'graze') { this.lState.set('now on its 2⁺ level', WARM_TXT); this.lState.material.opacity = past; this.lCap.set('one push leaves the nucleus on 2⁺; neutron flies on', INK); this.lCap.material.opacity = past; }
    else { this.lState.set('unchanged', SOFT); this.lState.material.opacity = past; this.lCap.set('a miss: deflected, nucleus unchanged (elastic)', SOFT); this.lCap.material.opacity = past; }
  },
  tip(hit, S) {
    if (!hit) return ''; const o = hit.object;
    if (o === this.n) return '<b>The neutron</b><br>' + (kindOf(S.b) === 'in' ? 'aimed at the core: it will be swallowed.' : kindOf(S.b) === 'graze' ? 'aimed at the skin: it grazes the nucleus.' : 'aimed outside the skin: it misses.');
    if (o === this.N.shell) return '<b>The nucleus</b><br>Its dense core reaches out to about 0.8 R; the skin around it thins out to nothing by about 1.2 R (the dotted ring).';
    return '';
  },
};
export default graze;
