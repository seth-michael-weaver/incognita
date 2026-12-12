import { THREE, C, HEX, clamp, lerp, smooth, SMALL, REDUCED, glowSprite } from '../engine.js?v=842dc8ba';
import { INK, SOFT, WARM_TXT, BLUE, B_IN, B_OUT, X_GS, X_IN, X_W2, Vof, thill, wkbT, turning, fmtT, put, tag, stat, Terrain, Ribbon, energyAxis, _v } from './common.js?v=842dc8ba';
// the first valley and the inner hump, magnified
const LAND = { bMin: 0, bMax: 0.62, xL: -14, xR: 14, y0: -1, KY: 1.3, zB: -6, zF: 2, nx: 150, floorV: -3, vLo: 0, vHi: 6.5, grid: 30 };

// ================================================================ step 3: barrier penetration
// The landscape again, with the excitation energy as a glowing orange sheet (a "water line") filling the first valley up
// to E; its front edge is the orange dashed line. Where the hill rises above the sheet, between the two turning points,
// the front face is dark: the forbidden part. The orange ball (the excited nucleus) drifts on the sheet to the foot of the
// hill and mostly bounces back; a faint copy, as bright as the chance T allows, goes straight through the forbidden part
// and out the other side. The blue dashed arc is the parabola the textbook shortcut fits to the hilltop.
const NP = 120, R_BALL = 0.5;

const tunnel = {
  cam: [[1, 9.5, 39], [0.2, 1.6, -1]],
  build(g, S) {
    this.g = g; this.T = new Terrain(g, LAND); this.T.update((b) => Vof(b, 1, B_OUT)); const T = this.T;
    energyAxis(g, T, { x: LAND.xL - 1.2, z: LAND.zF, vFrom: 0, vTo: 8, step: 1, labStep: 2 });
    // the energy sheet (scaled to the valley each frame) and its dashed front edge
    this.sheet = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }));
    this.sheet.rotation.x = -Math.PI / 2; g.add(this.sheet);
    this.eLine = new Ribbon(60, 0.13, C.warm, { dash: 0.55, gap: 0.35, order: 4 }); g.add(this.eLine.mesh); this.ePts = new Float32Array(60 * 3);
    // the forbidden part: a dark patch on the front face between the energy line and the hill
    // drawn as a darker, hatched part of the hill (a plain dark patch read as a hole cut out of it)
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NP * 6), 3).setUsage(THREE.DynamicDrawUsage));
    fg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(NP * 4), 2).setUsage(THREE.DynamicDrawUsage));
    const fi = []; for (let i = 0; i < NP - 1; i++) { const a = 2 * i; fi.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } fg.setIndex(fi);
    const hc = document.createElement('canvas'); hc.width = hc.height = 64; const hx = hc.getContext('2d');
    hx.fillStyle = '#121a33'; hx.fillRect(0, 0, 64, 64); hx.strokeStyle = '#3d5288'; hx.lineWidth = 7;
    for (const o of [-64, 0, 64]) { hx.beginPath(); hx.moveTo(o, 64); hx.lineTo(o + 64, 0); hx.stroke(); }
    this.hatch = new THREE.CanvasTexture(hc); this.hatch.wrapS = this.hatch.wrapT = THREE.RepeatWrapping; this.hatch.colorSpace = THREE.SRGBColorSpace;
    this.forb = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ map: this.hatch, side: THREE.DoubleSide, depthWrite: false })); this.forb.renderOrder = 2; this.forb.frustumCulled = false; g.add(this.forb);
    this.forbEdge = new Ribbon(NP, 0.08, 0x9aa6bd, { order: 3 }); g.add(this.forbEdge.mesh); this.fPts = new Float32Array(NP * 3);
    this.lForb = tag({ size: 0.9, color: INK, bg: true }).set('forbidden zone'); g.add(this.lForb);
    this.lArr = tag({ size: 0.8, color: INK, weight: 700 }).set('↑'); g.add(this.lArr);
    // the parabola fitted to the top (Hill-Wheeler), blue dashed
    const k = (2 * (B_IN - Vof(X_IN + 0.06))) / (0.06 * 0.06), par = []; for (let x = X_IN - 0.11; x <= X_IN + 0.1101; x += 0.0025) par.push(T.X(x), T.Y(B_IN - 0.5 * k * (x - X_IN) ** 2), LAND.zF + 0.08);
    this.par = new Ribbon(par.length / 3, 0.1, C.accent, { dash: 0.35, gap: 0.25, order: 4 }); this.par.set(par); g.add(this.par.mesh);
    g.add(put(stat('parabola fit', { size: 0.85, color: BLUE, bg: true, anchor: 'left' }), T.X(X_IN + 0.11) + 0.4, T.Y(B_IN - 0.5 * k * 0.0121) - 0.6, LAND.zF + 0.3));
    g.add(put(stat(`hilltop ${B_IN.toFixed(1)} MeV`, { size: 0.9, color: SOFT, bg: true }), T.X(X_IN), T.Y(B_IN) + 1.2, LAND.zF + 0.3));
    this.lE = tag({ size: 0.9, color: WARM_TXT, bg: true, anchor: 'left', weight: 600 }); g.add(this.lE);
    this.lCap = put(tag({ size: 1.1, weight: 600, serif: true, color: INK }), 0, -6.0, LAND.zF); g.add(this.lCap);
    this.lK = put(tag({ size: 0.85, color: SOFT }), 0, -7.3, LAND.zF); g.add(this.lK);
    // the nucleus, and the copy of it that gets through
    const mat = new THREE.MeshStandardMaterial({ color: C.warm, emissive: C.warm, emissiveIntensity: 0.7, roughness: 0.35, transparent: true });
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(R_BALL, 28, 20), mat); this.ball.userData.ball = true;
    this.ghost = new THREE.Mesh(this.ball.geometry, new THREE.MeshBasicMaterial({ color: C.warm, transparent: true, opacity: 0.8, depthTest: false, depthWrite: false })); this.ghost.renderOrder = 6;
    this.bGlow = glowSprite(C.warm, 1.8, 0.45); this.gGlow = glowSprite(C.warm, 1.8, 0.4); this.gGlow.material.depthTest = false; this.hit = glowSprite(C.warm, 3, 0);
    g.add(this.ball, this.ghost, this.bGlow, this.gGlow, this.hit);
    this.pickables = [this.ball, this.forb, this.par.mesh];
  },
  enter(S) { S.set('mode', 'tunnel'); S.to('shellMix', 1); S.to('Bb', B_OUT); S.to('E', 5); },
  frame(S, dt) {
    const T = this.T, E = clamp(S.E ?? 5, 3, 8), over = E >= B_IN, Tw = wkbT(E), Thw = thill(E, B_IN), [xa, xb] = turning(E), ey = T.Y(E), zf = LAND.zF;
    // the sheet fills the first valley up to the hill (all the way across when the energy is over the top)
    const x0 = T.X(0), x1 = over ? T.X(X_W2 + 0.08) : T.X(xa); this.sheet.scale.set(x1 - x0, LAND.zF - LAND.zB, 1); this.sheet.position.set((x0 + x1) / 2, ey, (LAND.zF + LAND.zB) / 2);
    const xe = over ? T.X(0.62) : T.X(xa); for (let i = 0; i < 60; i++) this.ePts.set([lerp(T.X(0.02), xe, i / 59), ey, zf + 0.1], i * 3); this.eLine.set(this.ePts);
    this.lE.set(`excitation ${E.toFixed(2)} MeV`).position.set(T.X(0.0), ey - 0.75, zf + 0.3);
    // forbidden part
    this.forb.visible = this.forbEdge.mesh.visible = this.lForb.visible = this.lArr.visible = !over;
    if (!over) {
      const P = this.forb.geometry.attributes.position.array, UV = this.forb.geometry.attributes.uv.array, hs = 0.7;
      for (let i = 0; i < NP; i++) { const b = lerp(xa, xb, i / (NP - 1)), x = T.X(b), y = Math.max(ey, T.Y(Vof(b))); P.set([x, y, zf + 0.05, x, ey, zf + 0.05], i * 6); UV.set([x / hs, y / hs, x / hs, ey / hs], i * 4); this.fPts.set([x, y, zf + 0.06], i * 3); }
      this.forb.geometry.attributes.position.needsUpdate = true; this.forb.geometry.attributes.uv.needsUpdate = true; this.forbEdge.set(this.fPts);
      const fx = T.X((xa + xb) / 2); this.lForb.position.set(fx, ey - 1.15, zf + 0.3); this.lArr.position.set(fx, ey - 0.4, zf + 0.3);
    }
    // the ball: drifts on the sheet to the foot of the hill and back; a copy as bright as T allows goes through
    const P = 3.4, u = REDUCED ? 0.5 : (S.time % P) / P, aT = clamp(0.1 + 0.9 * Math.pow(Tw, 0.25), 0.1, 1), lift = R_BALL + 0.05;
    const yOn = (b) => Math.max(ey, T.Y(Vof(b))) + lift, z = zf - 1.0;
    let bx, ba = 1, gx = null, ga = 0, gy = ey + lift, hitA = 0;
    if (over) { bx = u < 0.5 ? lerp(X_GS, X_IN, smooth(0, 0.5, u)) : lerp(X_IN, 0.6, smooth(0.5, 1, u)); ba = 1 - smooth(0.88, 1, u); }
    else {
      if (u < 0.4) bx = lerp(X_GS, xa, smooth(0, 0.4, u)); else { bx = lerp(xa, X_GS, smooth(0.4, 0.95, u)); ba = 1 - aT * 0.6; }
      if (u >= 0.4) { if (u < 0.62) { gx = lerp(xa, xb, (u - 0.4) / 0.22); gy = ey + lift; } else { gx = lerp(xb, 0.58, smooth(0.62, 1, u)); gy = yOn(gx); } ga = aT * (1 - smooth(0.9, 1, u)); }
      hitA = u > 0.36 && u < 0.6 ? 1 - smooth(0.4, 0.6, u) : 0;
    }
    this.ball.position.set(T.X(bx), yOn(bx), z); this.ball.material.opacity = ba; this.bGlow.position.copy(this.ball.position); this.bGlow.material.opacity = 0.4 * ba;
    this.ghost.visible = this.gGlow.visible = gx !== null && ga > 0.01;
    if (gx !== null) { this.ghost.position.set(T.X(gx), gy, z); this.ghost.material.opacity = 0.85 * ga; this.gGlow.position.copy(this.ghost.position); this.gGlow.material.opacity = 0.45 * ga; }
    this.hit.position.set(T.X(xa), ey + lift, z); this.hit.material.opacity = 0.55 * hitA;
    // the caption: T on the real shape and on the parabola
    const msg = over ? 'passes over the top' : SMALL ? `T ≈ ${fmtT(Tw)} real shape · ${fmtT(Thw)} parabola` : `chance to tunnel T ≈ ${fmtT(Tw)} on the real shape, ${fmtT(Thw)} on the parabola`;
    this.lCap.set(msg);
    this.lK.set(over ? 'above the hilltop nothing is in the way' : 'the thicker the dark part, the smaller T');
  },
  tip(hit, S) {
    if (!hit) return ''; const o = hit.object;
    if (o === this.ball) return '<b>The excited nucleus</b><br>It sits at the excitation energy, the orange sheet; it cannot climb the hill classically.';
    if (o === this.forb) return '<b>The forbidden part</b><br>Here the hill is higher than the nucleus’s energy. Quantum mechanics lets it tunnel through, rarely.';
    if (o === this.par.mesh) return '<b>The parabola fit</b><br>Hill–Wheeler treats the hilltop as this parabola; the real hill is wider lower down.';
    return '';
  },
};
export default tunnel;
