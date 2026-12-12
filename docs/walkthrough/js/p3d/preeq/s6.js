import { THREE, C, SMALL, REDUCED, lerp, smooth, glowSprite, fresnelBall, dashedRing, dynLabel, packNucleons, protonSet, nucleonMesh } from '../engine.js?v=3b095466';
import { INK, ALPHA, WARM, put, tag, _m, _q, _s, _v, _c } from './common.js?v=3b095466';

// ================================================================ step 6: cluster emission
// A nucleus (56 nucleons, as in 2D) seen as if by x-ray: its nucleons are faint glass, so the ones taking part stand out. Pickup: a fast proton rises from inside to
// the edge, grabs a neutron waiting at the surface, and the two leave together as a deuteron. Knockout: an alpha (two
// protons and two neutrons, purple glow) sits at the edge; the incoming neutron comes in and knocks it straight out.
// Each replay takes 4.2 s and repeats, as in 2D.
const PER = 4.2, FAR = 22;
const AP = 0.5, AA = -0.6, AO = -0.2;    // directions (radians, in the picture plane): proton out, alpha's place, alpha out
const cluster = {
  cam: SMALL ? [[6, 4.5, 28], [1.8, -0.6, 0]] : [[7.5, 5, 25.5], [2.6, -0.4, 0]],
  build(g) {
    const pk = packNucleons(56, 13), R = (this.R = pk.R), isP = protonSet(pk, 56, 26);
    // the places of the moving actors, on the cut plane
    this.sn = new THREE.Vector3(R * Math.cos(0.25), R * Math.sin(0.25), 0);                 // the surface neutron
    this.ap = new THREE.Vector3(R * 0.95 * Math.cos(AA), R * 0.95 * Math.sin(AA), 0);       // the alpha's place
    const keep = []; pk.P.forEach((p, i) => { if (p.distanceTo(this.sn) < 1.5 || p.distanceTo(this.ap) < 2.2) return; keep.push(i); });
    this.mesh = nucleonMesh(keep.length); this.mesh.userData.nuc = true; g.add(this.mesh);
    Object.assign(this.mesh.material, { transparent: true, opacity: 0.3, depthWrite: false }); this.mesh.renderOrder = 1;
    keep.forEach((i, k) => { this.mesh.setMatrixAt(k, _m.compose(pk.P[i], _q.identity(), _s.setScalar(1))); this.mesh.setColorAt(k, _c.setHex(isP(i) ? C.proton : C.neutron)); });
    this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true;
    this.base = keep.map((i) => pk.P[i].clone());
    this.shell = fresnelBall(R + 0.9, C.cool, 3.4, 0.12); g.add(this.shell);
    this.halo = glowSprite(C.warm, R * 4.2, 0.1); this.halo.position.z = -1; g.add(this.halo);
    const ring = dashedRing(R * 1.12 + 0.8, 0, C.faint, 0.45, 0.4); ring.rotation.x = Math.PI / 2; ring.material.transparent = true; ring.material.opacity = 0.55; g.add(ring);
    // the actors: one proton, one neutron (pickup); four nucleons of the alpha and the incoming neutron (knockout)
    const mk = (col, r = 0.8) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.3, roughness: 0.35, transparent: true })); g.add(m); return m; };
    this.pr = mk(C.proton); this.nn = mk(C.neutron); this.inc = mk(C.neutron);
    this.al = new THREE.Group(); g.add(this.al);
    const tet = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];
    this.alB = tet.map((v, i) => { const m = mk(i < 2 ? C.proton : C.neutron, 0.74); g.remove(m); m.position.set(v[0] * 0.5, v[1] * 0.5, v[2] * 0.5); this.al.add(m); return m; });
    this.al.add(fresnelBall(1.75, C.alpha, 1.8, 0.75));
    this.gP = glowSprite(C.warm, 3.4, 0); this.gA = glowSprite(C.alpha, 5, 0); this.gI = glowSprite(C.warm, 3, 0); g.add(this.gP, this.gA, this.gI);
    this.lCap = put(dynLabel({ size: 1.05, anchor: 'center', color: INK, serif: true, italic: true }), 0, -R - 2.6, 2);
    this.lT = tag({ size: 0.82, anchor: 'center', weight: 600 });
    g.add(this.lCap, this.lT);
    this.pickables = [this.mesh, this.pr, this.nn, ...this.alB];
  },
  enter(S) { if (S.clT < 0) S.clT = S.time; },
  frame(S, dt) {
    const R = this.R, t0 = S.time, kind = S.clK;
    // the nucleus breathes a little
    if (dt > 0) {
      for (let k = 0; k < this.base.length; k++) { const b = this.base[k]; _v.set(b.x + 0.05 * Math.sin(t0 * 3.1 + k), b.y + 0.05 * Math.sin(t0 * 2.7 + k * 2.3), b.z + 0.05 * Math.sin(t0 * 3.4 + k * 0.9)); this.mesh.setMatrixAt(k, _m.compose(_v, _q.identity(), _s.setScalar(1))); }
      this.mesh.instanceMatrix.needsUpdate = true;
    }
    const age = t0 - S.clT, t = REDUCED ? (kind === 'd' ? 2.5 : 2.1) : age < 0 ? -1 : age % PER;
    const showD = kind === 'd' && t >= 0, showA = kind === 'a' && t >= 0;
    this.pr.visible = this.nn.visible = showD; this.gP.visible = showD;
    this.al.visible = showA; this.gA.visible = showA; this.inc.visible = false; this.gI.visible = false; this.lT.visible = false;
    if (t < 0) { this.lCap.set(''); return; }
    if (showD) {
      // a proton rises from inside toward the rim, grabs a surface neutron, and the pair leaves together
      const rise = smooth(0, 1.4, t), grab = smooth(1.4, 1.9, t), out = smooth(1.9, 3.6, t), fade = 1 - smooth(3.6, 4.2, t);
      const d = lerp(R * 0.2, R * 1.05, rise) + out * FAR, px = Math.cos(AP) * d, py = Math.sin(AP) * d, pz = out * 4;
      this.pr.position.set(px, py, pz);
      const ox = Math.sin(AP) * 1.45, oy = -Math.cos(AP) * 1.45;
      this.nn.position.set(lerp(this.sn.x, px + ox, grab), lerp(this.sn.y, py + oy, grab), lerp(0, pz, grab));
      this.pr.material.opacity = this.nn.material.opacity = fade; this.gP.position.copy(this.pr.position); this.gP.material.opacity = 0.45 * fade;
      this.lCap.set(grab > 0.9 ? 'a deuteron leaves' : rise > 0.95 ? 'grabs a neutron at the edge' : 'a fast proton heads out', INK); this.lCap.material.opacity = fade;
      if (grab > 0.9 && out < 0.75) { this.lT.visible = true; put(this.lT, px - 0.6, py + 1.9, pz).set('deuteron: 1 proton + 1 neutron', WARM); this.lT.material.opacity = fade; }
      else if (rise < 0.95) { this.lT.visible = true; put(this.lT, this.sn.x + 2.6, this.sn.y + 1.6, 0.5).set('neutron at the surface', '#7fb3ff'); this.lT.material.opacity = 1; }
    } else {
      // the incoming neutron hits a preformed alpha at the rim, which flies off; the neutron is absorbed
      const come = smooth(0, 1.3, t), hit = smooth(1.3, 1.5, t), out = smooth(1.5, 3.4, t), fade = 1 - smooth(3.4, 4.2, t);
      const ax = this.ap.x + out * Math.cos(AO) * FAR, ay = this.ap.y + out * Math.sin(AO) * FAR, az = out * 3;
      this.al.position.set(ax, ay, az); this.al.rotation.set(t * 0.7, t * 1.1, 0); this.alB.forEach((m) => (m.material.opacity = fade));
      this.gA.position.set(ax, ay, az); this.gA.material.opacity = 0.4 * fade;
      if (hit < 1) {
        const s = [-R * 1.6, R * 1.5, R * 1.2], e = [this.ap.x * 0.92, this.ap.y * 0.92 + 0.6, 0.9];
        this.inc.visible = this.gI.visible = true; this.inc.position.set(lerp(s[0], e[0], come), lerp(s[1], e[1], come), lerp(s[2], e[2], come));
        this.inc.material.opacity = 1 - hit; this.gI.position.copy(this.inc.position); this.gI.material.opacity = 0.45 * (1 - hit);
      }
      if (out < 0.02) { this.lCap.set('an α (2 protons + 2 neutrons) waits at the edge', ALPHA); this.lCap.material.opacity = 1; }
      else { this.lCap.set('knocked straight out', INK); this.lCap.material.opacity = fade; }
      if (out > 0.02 && out < 0.8) { this.lT.visible = true; put(this.lT, ax + 0.4, ay + 2.4, az).set('α particle', ALPHA); this.lT.material.opacity = fade; }
      else if (come < 0.98) { this.lT.visible = true; put(this.lT, this.inc.position.x, this.inc.position.y + 1.5, this.inc.position.z).set('incoming neutron', '#7fb3ff'); this.lT.material.opacity = 1; }
    }
  },
  tip(hit) {
    if (!hit) return ''; const o = hit.object;
    if (o === this.mesh) return '<b>The nucleus</b><br>Protons (red) and neutrons (blue), drawn faint so the ones taking part stand out.';
    if (o === this.pr || o === this.nn) return '<b>Pickup</b><br>A proton on its way out grabs a neutron at the surface: they leave together as a deuteron.';
    return '<b>An α particle</b><br>Two protons and two neutrons, already formed near the surface. A hit knocks it straight out.';
  },
};
export default cluster;
