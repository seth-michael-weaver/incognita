import { THREE, C, HEX, clamp, lerp, smooth, SMALL, label, dynLabel, glowSprite, Pool } from '../engine.js?v=842dc8ba';
import { INK, SOFT, FAINT, WARM, CH, put, nucleusCluster, bar } from './common.js?v=842dc8ba';

// ================================================================ step 2: excitation functions, as doors
// The hot compound nucleus floats at the back; in front of it a gentle arc of seven doors, one per exit channel, each
// facing the nucleus. A padlocked door is below its threshold (its opening energy is written on it). Past the threshold
// the door flashes open; how far it swings is the channel's share. Particles (blue neutrons, a red proton, a purple
// alpha, a yellow photon for capture) leave through the open doors at rates set by the shares and drop into the glass
// bucket in front of their door; each bucket fills to its channel's share of all reactions. Under the buckets, the
// threshold strip: where each door opens, and the energy marker.
const NC = CH.length, DX = SMALL ? 3.1 : 3.25, DW = 1.7, DH = 2.7, DY = 4.3, BZ = 9.2, BY = -2.2, BH = 2.8, BR = 1.0, SY = -5.0, SX = SMALL ? 10 : 10.5;
const doorX = (i) => (i - (NC - 1) / 2) * DX, doorZ = (i) => 3.2 - 0.04 * doorX(i) ** 2;
const N0 = new THREE.Vector3(0, 8.6, -5.5), RNUC = 1.5;
const SX0 = -SX, SX1 = SX, XS = (e) => SX0 + (SX1 - SX0) * Math.sqrt(clamp(e, 0, 20) / 20);   // the strip: square-root scale, as in 2D
const colOf = (ch) => C[ch.col];
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _e = new THREE.Euler(), _p = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0), _q2 = new THREE.Quaternion(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _k = new THREE.Vector3();

const doors = {
  cam: SMALL ? [[0, 11, 39], [0, 0.9, 2]] : [[0, 10.5, 35], [0, 1.1, 2]],
  build(g) {
    this.g = g;
    // the nucleus: hot, with an orange halo
    this.nuc = nucleusCluster([[N0.x, N0.y, N0.z]], { A: 58, Z: 18, radius: RNUC, seed: 29 }); this.nuc.userData.nuc = true; g.add(this.nuc);
    g.add(put(glowSprite(C.warm, 7, 0.35), N0.x, N0.y, N0.z));
    // doors: frames (posts + lintel) in one draw call, leaves in another, padlocks in two more, glowing doorways in one
    const frameG = new THREE.BoxGeometry(1, 1, 1);
    this.frames = new THREE.InstancedMesh(frameG, new THREE.MeshStandardMaterial({ color: 0x8b97ad, roughness: 0.45, metalness: 0.4, emissive: C.cool, emissiveIntensity: 0.08 }), NC * 4);
    this.leaves = new THREE.InstancedMesh(new THREE.BoxGeometry(DW - 0.08, DH - 0.08, 0.08).translate((DW - 0.08) / 2, 0, 0), new THREE.MeshStandardMaterial({ color: 0x2c3850, roughness: 0.5, metalness: 0.3, emissive: C.cool, emissiveIntensity: 0.05 }), NC);
    this.lockB = new THREE.InstancedMesh(new THREE.BoxGeometry(0.46, 0.38, 0.14), new THREE.MeshStandardMaterial({ color: 0x9aa3b5, roughness: 0.35, metalness: 0.6 }), NC);
    this.lockS = new THREE.InstancedMesh(new THREE.TorusGeometry(0.15, 0.045, 8, 20, Math.PI), new THREE.MeshStandardMaterial({ color: 0x9aa3b5, roughness: 0.35, metalness: 0.6 }), NC);
    this.light = new THREE.InstancedMesh(new THREE.PlaneGeometry(DW - 0.1, DH - 0.1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), NC);
    [this.frames, this.leaves, this.lockB, this.lockS, this.light].forEach((m) => { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; g.add(m); });
    this.light.setColorAt(0, _c.set(0)); this.leaves.setColorAt(0, _c.set(0xffffff));
    this.D = CH.map((ch, i) => {
      const x = doorX(i), z = doorZ(i), ry = 0.35 * Math.atan2(x - N0.x, z - N0.z), q = new THREE.Quaternion().setFromAxisAngle(UP, ry), pos = new THREE.Vector3(x, DY, z);
      const local = (lx, ly, lz) => new THREE.Vector3(lx, ly, lz).applyQuaternion(q).add(pos);
      const parts = [[-DW / 2, 0, 0, 0.14, DH + 0.14, 0.16], [DW / 2, 0, 0, 0.14, DH + 0.14, 0.16], [0, DH / 2 + 0.07, 0, DW + 0.14, 0.14, 0.16], [0, -DH / 2 - 0.05, 0.1, DW + 0.5, 0.06, 0.5]];
      parts.forEach(([lx, ly, lz, sx, sy, sz], k) => this.frames.setMatrixAt(i * 4 + k, _m.compose(local(lx, ly, lz), q, _s.set(sx, sy, sz))));
      // labels: the name above the door; the opening energy on a locked door
      const nm = put(label(ch.name, { size: SMALL ? 0.82 : 0.86, anchor: 'center', color: INK, weight: 600 }), x, DY + DH / 2 + 0.75, z);
      const th = put(label(`${ch.th} MeV`, { size: 0.66, anchor: 'center', color: SOFT, weight: 600 }), 0, 0, 0); th.position.copy(local(0, -0.55, 0.2));
      g.add(nm, th);
      // the bucket's % label, above its rim
      const pc = put(dynLabel({ size: 0.8, anchor: 'center', color: INK, weight: 600 }), x, BY + BH + 0.75, BZ + 0.2); g.add(pc);
      return { x, z, q, pos, local, nm, th, pc, open: false, flash: -9, gap: 0, fill: 0, ang: 0 };
    });
    this.frames.instanceMatrix.needsUpdate = true;
    // buckets: glass (one draw call), rims (one), liquid (one, coloured per channel)
    this.glass = new THREE.InstancedMesh(new THREE.CylinderGeometry(BR, BR * 0.88, BH, 32, 1, true).translate(0, BH / 2, 0), new THREE.MeshStandardMaterial({ color: 0x9fb4d8, transparent: true, opacity: 0.16, roughness: 0.1, metalness: 0.2, side: THREE.DoubleSide, depthWrite: false }), NC);
    this.rims = new THREE.InstancedMesh(new THREE.TorusGeometry(BR, 0.05, 8, 40).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: C.soft, transparent: true, opacity: 0.7 }), NC);
    this.liq = new THREE.InstancedMesh(new THREE.CylinderGeometry(BR * 0.86, BR * 0.84, 1, 32).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, emissive: 0xffffff, emissiveIntensity: 0.12, transparent: true, opacity: 0.85 }), NC);
    this.liq.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    CH.forEach((ch, i) => {
      const x = doorX(i); this.glass.setMatrixAt(i, _m.compose(_v.set(x, BY, BZ), _q, _s.set(1, 1, 1))); this.rims.setMatrixAt(i, _m.compose(_v.set(x, BY + BH, BZ), _q, _s.set(1, 1, 1)));
      this.liq.setColorAt(i, _c.set(colOf(ch)));
      g.add(put(label(ch.name.split(' ')[0], { size: 0.72, anchor: 'center', color: FAINT }), x, BY - 0.6, BZ + 0.4));
    });
    [this.glass, this.rims, this.liq].forEach((m) => { m.frustumCulled = false; g.add(m); }); this.glass.userData.bucket = true; this.liq.userData.bucket = true;
    // the threshold strip: a rail, the covered part in blue, a tick per threshold, the energy marker
    g.add(bar([SX0, SY, BZ], [SX1, SY, BZ], 0x3a4560, 0.12));
    this.cov = bar([0, 0, 0], [1, 0, 0], C.neutron, 0.16); this.cov.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2); g.add(this.cov);
    CH.filter((ch) => ch.th > 0).sort((a, b) => a.th - b.th).forEach((ch) => {
      const x = XS(ch.th); g.add(bar([x, SY - 0.3, BZ], [x, SY + 0.3, BZ], C.soft, 0.06));
      const l = put(dynLabel({ size: 0.78, anchor: 'center', color: FAINT, weight: 600 }), x, SY - 0.85, BZ); l.set(ch.name.split(' ')[0]); g.add(l); ch._tick = l;
    });
    g.add(put(label('0', { size: 0.72, anchor: 'right', color: FAINT }), SX0 - 0.3, SY, BZ), put(label('20 MeV', { size: 0.72, anchor: 'left', color: FAINT }), SX1 + 0.3, SY, BZ));
    this.mark = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.6, 16).rotateX(Math.PI), new THREE.MeshStandardMaterial({ color: 0xc9d2e3, emissive: C.ink, emissiveIntensity: 0.08 })); g.add(this.mark);
    this.markL = dynLabel({ size: 0.8, anchor: 'left', color: INK, weight: 700 }); this.markR = dynLabel({ size: 0.8, anchor: 'right', color: INK, weight: 700 }); g.add(this.markL, this.markR);   // beside the cone, never under it
    g.add(put(label('where each door opens: neutron energy (MeV)', { size: 0.74, anchor: 'center', color: FAINT }), 0, SY - 1.85, BZ));
    // particles
    this.balls = new Pool(g, 220, 0.24); this.parts = []; this.spawn = 0;
    this.pickables = [this.leaves, this.frames, this.liq, this.glass, this.nuc];
    this.init = false;
  },
  enter(S) { this.D.forEach((d, i) => (d.open = S.E > CH[i].th)); this.init = false; },
  frame(S, dt) {
    const E = clamp(S.E, 0.1, 20), t = S.time, snap = dt === 0 || !this.init; this.init = true;
    const shares = CH.map((ch) => (E > ch.th ? ch.f(E) : 0)); let sum = 0, mx = 0; for (const s of shares) { sum += s; mx = Math.max(mx, s); }
    // doors
    CH.forEach((ch, i) => {
      const d = this.D[i], open = E > ch.th; if (open && !d.open && !snap) d.flash = t; d.open = open;
      const tgt = open ? 0.18 + 0.82 * Math.sqrt(shares[i] / (mx || 1)) : 0, k = snap ? 1 : 1 - Math.exp(-6 * dt); d.gap += (tgt - d.gap) * k;
      const ang = d.gap * 1.75; _q.copy(d.q).multiply(_q2.setFromAxisAngle(UP, -ang));
      this.leaves.setMatrixAt(i, _m.compose(d.local(-DW / 2 + 0.04, 0, 0.0), _q, _s.set(1, 1, 1)));
      this.leaves.setColorAt(i, _c.set(open ? 0xb8c4dc : 0x8b93a6));
      const fl = Math.max(0, 1 - (t - d.flash) / 0.8), lb = open ? 0.25 + 0.45 * d.gap + 0.9 * fl : 0;
      this.light.setMatrixAt(i, _m.compose(d.local(0, 0, -0.06), d.q, _s.set(1, 1, 1))); this.light.setColorAt(i, _c.set(colOf(ch)).multiplyScalar(lb));
      const ls = open ? 0 : 1;
      this.lockB.setMatrixAt(i, _m.compose(d.local(0.35, -0.05, 0.12), d.q, _s.setScalar(ls))); this.lockS.setMatrixAt(i, _m.compose(d.local(0.35, 0.14, 0.12), d.q, _s.setScalar(ls)));
      d.th.visible = !open; d.nm.material.color.set(open ? 0xffffff : 0x8a93a6);
      if (ch._tick) ch._tick.set(ch.name.split(' ')[0], open ? SOFT : FAINT);
      // the bucket
      const p = sum > 0 ? shares[i] / sum : 0; d.fill += (p - d.fill) * (snap ? 1 : 1 - Math.exp(-4 * dt));
      this.liq.setMatrixAt(i, _m.compose(_v.set(d.x, BY + 0.02, BZ), _q.identity(), _s.setScalar(d.fill > 0.003 ? 1 : 0).setY(d.fill > 0.003 ? d.fill * BH * 0.97 : 0)));
      d.pc.set(d.fill > 0.003 ? `${(100 * d.fill).toFixed(d.fill < 0.1 ? 1 : 0)} %` : '—', d.fill > 0.003 ? INK : FAINT);
    });
    [this.leaves, this.light, this.lockB, this.lockS, this.liq].forEach((m) => { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });
    // particles: out through a door, then down into its bucket (the same rate and choice as the 2D page)
    this.spawn += dt; const rate = 0.09;
    while (this.spawn > rate) { this.spawn -= rate; if (sum <= 0) break; let u = S.r() * sum, k = 0; while (k < NC - 1 && u > shares[k]) { u -= shares[k]; k++; } if (this.parts.length < 60) this.parts.push({ k, t0: t, j: (S.r() - 0.5) * 0.5, jy: (S.r() - 0.5) * 0.8 }); }
    this.balls.begin();
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i], age = t - p.t0, ch = CH[p.k], d = this.D[p.k];
      if (age >= 1.5 || age < 0) { this.parts.splice(i, 1); continue; }
      if (age < 0.5) { const f = age / 0.5; _p.set(d.x - N0.x, DY + p.jy - N0.y, d.z - N0.z).normalize(); _v.copy(N0).addScaledVector(_p, RNUC); _p.set(d.x + p.j, DY + p.jy, d.z); _v.lerp(_p, f); }
      else { const f = (age - 0.5) / 1.0; _a.set(d.x + p.j * (1 - f), DY + p.jy, d.z); _k.set(d.x, DY + 1.4, d.z + 3.2); _b.set(d.x, BY + BH * 0.6, BZ); _v.set(0, 0, 0).addScaledVector(_a, (1 - f) * (1 - f)).addScaledVector(_k, 2 * f * (1 - f)).addScaledVector(_b, f * f); }
      const fade = age > 1.3 ? (1.5 - age) / 0.2 : 1;
      if (ch.k === 'a') { for (let q = 0; q < 4; q++) this.balls.add(_v.x + ((q % 2) - 0.5) * 0.26, _v.y + ((q >> 1) - 0.5) * 0.26, _v.z + (q === 1 || q === 2 ? 0.12 : -0.12), q < 2 ? C.proton : C.neutron, 0.62 * fade, 1.2); }
      else if (ch.k === 'p') this.balls.add(_v.x, _v.y, _v.z, C.proton, fade, 1.3);
      else if (ch.k === 'g') this.balls.add(_v.x, _v.y, _v.z, C.photon, 0.85 * fade, 1.6);
      else for (let q = 0; q < ch.n; q++) this.balls.add(_v.x + (q - (ch.n - 1) / 2) * 0.5, _v.y, _v.z, C.neutron, fade, 1.3);
    }
    this.balls.end();
    // the strip
    const ex = XS(E); this.cov.scale.set(1, Math.max(0.001, ex - SX0), 1); this.cov.position.set((SX0 + ex) / 2, SY, BZ);
    this.mark.position.set(ex, SY + 0.65, BZ); const rt = ex > SX1 - 5, ml = rt ? this.markR : this.markL; this.markL.visible = !rt; this.markR.visible = rt;
    ml.set(`${E.toFixed(1)} MeV`).position.set(ex + (rt ? -0.45 : 0.45), SY + 0.75, BZ);
  },
  tip(hit, S) {
    if (!hit) return ''; const o = hit.object, E = clamp(S.E, 0.1, 20);
    if (o === this.nuc) return '<b>The compound nucleus</b><br>Hot after swallowing the neutron; it leaves through one of the open doors.';
    const i = hit.instanceId == null ? -1 : o === this.frames ? Math.floor(hit.instanceId / 4) : hit.instanceId; if (i < 0 || i >= NC) return '';
    const ch = CH[i], d = this.D[i];
    if (o === this.liq || o === this.glass) return `<b>${ch.name}</b><br>${(100 * d.fill).toFixed(1)} % of the reactions at ${E.toFixed(1)} MeV end here.`;
    return E > ch.th ? `<b>${ch.name}: open</b><br>${ch.th > 0 ? `opened at ${ch.th} MeV; ` : 'open at any energy; '}${(100 * d.fill).toFixed(1)} % of reactions leave this way now.` : `<b>${ch.name}: locked</b><br>The reaction costs more energy than the neutron brings: it opens at ${ch.th} MeV.`;
  },
};
export default doors;
