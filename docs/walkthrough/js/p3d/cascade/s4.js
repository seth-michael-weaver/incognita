import { THREE, C, lerp, smooth, SMALL, REDUCED, label, glowSprite, Photons } from '../engine.js?v=3b095466';
import { pill, NUC, KEYS, CHANNELS, HIST, HOP, PRE, POST, HOLD, playDur, chanE, model, pct, keyOf, exitOf, INK, SOFT, FAINT, ACC, CARD, buildBoard, hopPt, hopTube, XN, ZZ, TOP, KIDX, CELL, balls, addParticle, put, caption, _v, _w } from './common.js?v=3b095466';

// ================================================================ step 4: exclusive reaction channels
// The board again, flat. One reaction plays at a time: the hot nucleus (orange, ringed) hops from the outlined compound
// square along arcs, cooling with each step, and every particle it emits flies down into the glass tray in front of the
// board, where the particles line up in channel order (n, p, alpha). The full tray names the exclusive channel; the
// photons that finish the reaction (yellow waves off the last square) do not count. The destination square is tinted and
// gets that channel's share at this energy. (n,np) plays twice (neutron first, proton first: same square, same tray),
// then a ghost deuteron reaches the same square in one hop; its own small tray reads d: a different channel, (n,d).
const TZ = ZZ(-2) + CELL / 2 + 5.6, SLOT = 1.5, PR = 0.46;
const canon = (e) => e.split('').sort((a, b) => 'npa'.indexOf(a) - 'npa'.indexOf(b));
const slotX = (i, n) => (i - (n - 1) / 2) * SLOT;
const BASE = new THREE.Color(CARD), DEST = new THREE.Color(CARD).lerp(new THREE.Color(C.accent), 0.45);

function tray(w, d) {
  // a shallow glass dish: a rounded rim and a faint floor
  const g = new THREE.Group(), sh = new THREE.Shape(), r = d / 2;
  sh.moveTo(-w / 2 + r, -r); sh.lineTo(w / 2 - r, -r); sh.absarc(w / 2 - r, 0, r, -Math.PI / 2, Math.PI / 2, false); sh.lineTo(-w / 2 + r, r); sh.absarc(-w / 2 + r, 0, r, Math.PI / 2, Math.PI * 1.5, false);
  const floor = new THREE.Mesh(new THREE.ShapeGeometry(sh, 24), new THREE.MeshBasicMaterial({ color: 0x24314f, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }));
  floor.rotation.x = -Math.PI / 2; g.add(floor);
  const rim = new THREE.Line(new THREE.BufferGeometry().setFromPoints(sh.getPoints(32).map((p) => new THREE.Vector3(p.x, 0.32, p.y))), new THREE.LineBasicMaterial({ color: C.soft, transparent: true, opacity: 0.85 }));
  g.add(rim); const rim2 = rim.clone(); rim2.position.y = -0.3; rim2.material = rim.material.clone(); rim2.material.opacity = 0.35; g.add(rim2);
  return g;
}

export default {
  cam: SMALL ? [[-1, 24, 27], [-1, 1, 5.4]] : [[1.2, 22, 25.4], [0.4, 0.6, 5.6]],
  build(g) {
    this.B = buildBoard(g, { front: false });
    this.tr = tray(SLOT * 3.6, 1.7); this.tr.position.set(0, 0.2, TZ); g.add(this.tr);
    this.trD = tray(SLOT * 1.6, 1.7); this.trD.position.set(SLOT * 3.7, 0.2, TZ); g.add(this.trD);
    this.trDL = put(label('tray: d', { size: 0.8, anchor: 'center', color: SOFT }), SLOT * 3.7, 0.2, TZ + 1.6); g.add(this.trDL);
    g.add(put(label('collected', { size: 0.8, anchor: 'right', color: FAINT }), -SLOT * 1.8 - 0.4, 0.3, TZ));
    this.pool = balls(g, 60, 18); this.ph = new Photons(g, 8);
    this.tok = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 16), new THREE.MeshStandardMaterial({ color: C.warm, emissive: C.warm, emissiveIntensity: 0.8, roughness: 0.4 }));
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.05, 8, 48), new THREE.MeshBasicMaterial({ color: C.ink })); this.ring.rotation.x = Math.PI / 2;
    this.glow = glowSprite(C.warm, 3, 0.6); g.add(this.tok, this.ring, this.glow);
    this.paths = new THREE.Group(); g.add(this.paths);
    this.pMat = { n: new THREE.MeshBasicMaterial({ color: C.neutron, transparent: true, opacity: 0.7 }), p: new THREE.MeshBasicMaterial({ color: C.proton, transparent: true, opacity: 0.7 }), a: new THREE.MeshBasicMaterial({ color: C.alpha, transparent: true, opacity: 0.7 }),
      old: new THREE.MeshBasicMaterial({ color: C.soft, transparent: true, opacity: 0.3 }), ghost: new THREE.MeshBasicMaterial({ color: C.soft, transparent: true, opacity: 0.4 }) };
    this.pctL = pill({ size: 0.95, color: ACC, serif: true, weight: 700 }); g.add(this.pctL);
    this.top = put(caption(SMALL ? 0.9 : 1.0, INK, true), XN(-1.5), 2.4, ZZ(0) - 3.4); g.add(this.top);
    this.cap = put(caption(SMALL ? 0.85 : 0.9, ACC), 0, 0.2, TZ + 2.5); g.add(this.cap);
    this.pkey = ''; this.phKey = '';
  },
  enter(S) { S.set('mode', 'channels'); S.chanT = S.time; },
  /** the arcs already travelled in this play (and, on the second (n,np) play, the first route dashed) */
  setPaths(key, play, hop, pi, plays) {
    if (key === this.pkey) return; this.pkey = key;
    this.paths.children.forEach((o) => o.geometry.dispose()); this.paths.clear();
    if (play.ghost) { for (let i = 0; i < 9; i++) { const u0 = 0.1 + i * 0.09, m = new THREE.Mesh(hopTube([0, 0], [-1, -1], 0.05, u0, u0 + 0.05), this.pMat.ghost); this.paths.add(m); } return; }
    for (let i = 0; i < Math.min(hop, play.p.length - 1); i++) { const ex = exitOf(play.p[i], play.p[i + 1]); this.paths.add(new THREE.Mesh(hopTube(play.p[i], play.p[i + 1], 0.07, 0.08, 0.92), this.pMat[ex.k])); }
    if (pi === 1) { const p0 = plays[0].p; for (let i = 0; i < p0.length - 1; i++) for (let s = 0; s < 6; s++) { const u0 = 0.1 + s * 0.135; this.paths.add(new THREE.Mesh(hopTube(p0[i], p0[i + 1], 0.04, u0, u0 + 0.07), this.pMat.old)); } }
  },
  frame(S, dt) {
    const B = this.B, chan = CHANNELS[S.chan % CHANNELS.length], Ech = chanE(chan), m = model(Ech), plays = HIST[chan];
    const dest = KEYS.find((k) => NUC[k].ch === chan);
    if (this.dest !== dest) { this.dest = dest; KEYS.forEach((k, i) => B.set(i, TOP, k === dest ? DEST : BASE)); B.end(); }
    const total = plays.reduce((a, p) => a + playDur(p), 0);
    let pi = 0, tp;
    if (REDUCED) tp = playDur(plays[0]) - HOLD * 0.5;            // still picture: the first play, finished
    else { const t = (S.time - S.chanT) % total; tp = t; while (pi < plays.length - 1 && tp >= playDur(plays[pi])) { tp -= playDur(plays[pi]); pi++; } }
    const play = plays[pi], P = this.pool; P.begin();
    let txt = '', showPct = false;
    this.trD.visible = this.trDL.visible = !!play.ghost;
    if (play.ghost) {
      // the (n,np) square reached in one hop by a deuteron: ghosted, with its own tray
      this.setPaths(`${chan}|${pi}|g`, play, 0, pi, plays);
      const u = smooth(0.2, 1.4, tp); hopPt([0, 0], [-1, -1], lerp(0.1, 0.9, u), _v);
      addParticle(P, 'd', _v.x, _v.y + 0.3, _v.z, PR * 1.1, 0.55);
      canon('np').forEach((k, i) => addParticle(P, k, slotX(i, 2), 0.55, TZ, PR, 0.35));
      const a = smooth(1.2, 1.8, tp); addParticle(P, 'd', SLOT * 3.7, 0.55, TZ, PR * 1.1, 0.2 + 0.9 * a); this.trDL.material.opacity = a;
      this.tok.visible = this.ring.visible = this.glow.visible = false;
      txt = SMALL ? 'a deuteron, same square: tray d, channel (n,d)' : 'a deuteron lands on the same square, but its tray reads d: channel (n,d)';
    } else {
      this.tok.visible = this.ring.visible = this.glow.visible = true;
      const nh = play.p.length - 1, th = tp - PRE, hop = Math.floor(th / HOP), u = th / HOP - hop;
      const em = play.e.split(''), order = canon(play.e);
      this.setPaths(`${chan}|${pi}|${Math.max(0, Math.min(hop, nh))}`, play, Math.max(0, hop), pi, plays);
      // the token: the hot nucleus, cooling with every step
      let heat;
      if (th < 0) { _v.set(XN(0), TOP, ZZ(0)); heat = 1; }
      else if (hop < nh) { hopPt(play.p[hop], play.p[hop + 1], smooth(0, 1, u), _v); heat = 1 - (hop + u) / (nh + 1); }
      else { const p = play.p[nh]; _v.set(XN(p[1]), TOP, ZZ(p[0])); heat = Math.max(0, 1 / (nh + 1) * (1 - smooth(0, POST, th - nh * HOP))); }
      this.tok.position.set(_v.x, _v.y + 0.5, _v.z); this.ring.position.set(_v.x, _v.y + 0.5, _v.z); this.glow.position.copy(this.tok.position);
      this.glow.scale.setScalar(1.8 + 3 * heat); this.glow.material.opacity = 0.25 + 0.5 * heat; this.tok.material.emissiveIntensity = 0.25 + 0.75 * heat;
      this.tok.material.color.setHex(C.warm).lerp(_tmpC.setHex(0x8e97a8), 1 - Math.min(1, heat * 2.2));
      // emitted particles fly down into the tray, each to its slot in channel order
      const used = order.map(() => false);
      em.forEach((k, i) => {
        const si = order.findIndex((o, j) => o === k && !used[j]); used[si] = true;
        const tE = th - i * HOP; if (tE < 0) return;
        hopPt(play.p[i], play.p[i + 1], 0.35, _w); const q = smooth(0, HOP * 0.9, tE);
        const x = lerp(_w.x, slotX(si, order.length), q), z = lerp(_w.z, TZ, q), y = lerp(_w.y + 0.5, 0.55, q * q) + Math.sin(q * Math.PI) * 2.2;
        addParticle(P, k, x, y, z, PR, 1.25);
      });
      // the last photons off the final square (they do not go in the tray)
      const tg = th - nh * HOP, pk = `${chan}|${pi}|${Math.floor((S.time - S.chanT) / total)}`;
      if (tg > 0 && tg < 1.2 && this.phKey !== pk && !REDUCED) { this.phKey = pk; const p = play.p[nh]; for (let k = 0; k < 2; k++) this.ph.spawn(_w.set(XN(p[1]), TOP + 0.5, ZZ(p[0])), _v.set(k ? 0.5 : -0.5, 1, 0.35), { speed: 8, life: 1.3, len: 1.8, amp: 0.22 }); }
      const done = REDUCED || tg > 0.3;
      if (done) { showPct = true; const p = play.p[nh]; this.pctL.set(pct(m.ends[dest])).position.set(XN(p[1]) + 0.35, TOP + 1.4, ZZ(p[0]) + 0.7); }
      txt = done ? (em.length ? `tray: ${order.map((o) => (o === 'a' ? 'α' : o)).join(' ')}  →  ${chan}` : `tray empty, only photons: ${chan}, capture`) + (pi === 1 ? ' · same square, same tray' : '') : em.length ? 'each emitted particle falls into the tray' : 'no particle gets out: only photons';
    }
    P.end(); this.ph.update(dt);
    this.pctL.visible = showPct;
    this.cap.set(txt);
    this.top.set(`incoming neutron: ${Ech} MeV · channel ${(S.chan % CHANNELS.length) + 1} of ${CHANNELS.length}`);
  },
};
const _tmpC = new THREE.Color();
