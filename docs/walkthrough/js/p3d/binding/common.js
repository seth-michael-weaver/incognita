/* Chapter 3 in 3D (binding): shared data and the chart both steps stand on. The data and formulas are the 2D chapter's
 * (js/ch/binding.js): binding energy per nucleon B/A against mass number A from measured masses (AME2020), for each A
 * the most tightly bound measured isobar; values marked # (estimated) left out. */
import { THREE, C, HEX, lerp, SMALL, label, packNucleons, protonSet } from '../engine.js?v=ad7d4343';

// [A, B/A in MeV, Z, element], copied verbatim from js/ch/binding.js
export const BA = [[2,1.1123,1,"H"],[3,2.8273,1,"H"],[4,7.0739,2,"He"],[5,5.5121,2,"He"],[6,5.3323,3,"Li"],[7,5.6064,3,"Li"],[8,7.0624,4,"Be"],[9,6.4627,4,"Be"],[10,6.4976,4,"Be"],[11,6.9277,5,"B"],[12,7.6801,6,"C"],[13,7.4698,6,"C"],[14,7.5203,6,"C"],[15,7.6995,7,"N"],[16,7.9762,8,"O"],[17,7.7507,8,"O"],[18,7.7671,8,"O"],[19,7.779,9,"F"],[20,8.0322,10,"Ne"],[21,7.9717,10,"Ne"],[22,8.0805,10,"Ne"],[23,8.1115,11,"Na"],[24,8.2607,12,"Mg"],[25,8.2235,12,"Mg"],[26,8.3339,12,"Mg"],[27,8.3316,13,"Al"],[28,8.4477,14,"Si"],[29,8.4486,14,"Si"],[30,8.5207,14,"Si"],[31,8.4812,15,"P"],[32,8.4931,16,"S"],[33,8.5138,15,"P"],[34,8.5835,16,"S"],[35,8.5379,16,"S"],[36,8.5754,16,"S"],[37,8.5703,17,"Cl"],[38,8.6143,18,"Ar"],[39,8.5626,18,"Ar"],[40,8.5953,18,"Ar"],[41,8.5761,19,"K"],[42,8.6166,20,"Ca"],[43,8.6007,20,"Ca"],[44,8.6582,20,"Ca"],[45,8.6305,20,"Ca"],[46,8.669,20,"Ca"],[47,8.6651,21,"Sc"],[48,8.723,22,"Ti"],[49,8.7112,22,"Ti"],[50,8.7557,22,"Ti"],[51,8.7421,23,"V"],[52,8.776,24,"Cr"],[53,8.7602,24,"Cr"],[54,8.778,24,"Cr"],[55,8.765,25,"Mn"],[56,8.7904,26,"Fe"],[57,8.7703,26,"Fe"],[58,8.7923,26,"Fe"],[59,8.768,27,"Co"],[60,8.7808,28,"Ni"],[61,8.765,28,"Ni"],[62,8.7946,28,"Ni"],[63,8.7635,28,"Ni"],[64,8.7775,28,"Ni"],[65,8.7571,29,"Cu"],[66,8.7596,30,"Zn"],[67,8.7375,29,"Cu"],[68,8.7557,30,"Zn"],[69,8.7246,31,"Ga"],[70,8.7298,30,"Zn"],[71,8.7176,31,"Ga"],[72,8.7317,32,"Ge"],[73,8.705,32,"Ge"],[74,8.7252,32,"Ge"],[75,8.7009,33,"As"],[76,8.7115,34,"Se"],[77,8.696,33,"As"],[78,8.7178,34,"Se"],[79,8.6956,34,"Se"],[80,8.7108,34,"Se"],[81,8.6959,35,"Br"],[82,8.7107,36,"Kr"],[83,8.6957,36,"Kr"],[84,8.7174,36,"Kr"],[85,8.6986,36,"Kr"],[86,8.712,36,"Kr"],[87,8.711,37,"Rb"],[88,8.7326,38,"Sr"],[89,8.714,39,"Y"],[90,8.71,40,"Zr"],[91,8.6933,40,"Zr"],[92,8.6927,40,"Zr"],[93,8.6716,40,"Zr"],[94,8.6668,40,"Zr"],[95,8.6487,42,"Mo"],[96,8.654,42,"Mo"],[97,8.6351,42,"Mo"],[98,8.6352,42,"Mo"],[99,8.6136,43,"Tc"],[100,8.6194,44,"Ru"],[101,8.6014,44,"Ru"],[102,8.6074,44,"Ru"],[103,8.5844,44,"Ru"],[104,8.5874,44,"Ru"],[105,8.5727,45,"Rh"],[106,8.58,46,"Pd"],[107,8.5609,46,"Pd"],[108,8.567,46,"Pd"],[109,8.5479,47,"Ag"],[110,8.5513,48,"Cd"],[111,8.5371,48,"Cd"],[112,8.5447,48,"Cd"],[113,8.527,48,"Cd"],[114,8.5315,48,"Cd"],[115,8.5165,49,"In"],[116,8.5231,50,"Sn"],[117,8.5096,50,"Sn"],[118,8.5165,50,"Sn"],[119,8.4994,50,"Sn"],[120,8.5045,50,"Sn"],[121,8.4852,50,"Sn"],[122,8.4879,50,"Sn"],[123,8.4723,51,"Sb"],[124,8.4733,52,"Te"],[125,8.4582,51,"Sb"],[126,8.4632,52,"Te"],[127,8.4461,52,"Te"],[128,8.4488,52,"Te"],[129,8.436,53,"I"],[130,8.4377,54,"Xe"],[131,8.4237,54,"Xe"],[132,8.4276,54,"Xe"],[133,8.4126,54,"Xe"],[134,8.4137,54,"Xe"],[135,8.4013,55,"Cs"],[136,8.4028,56,"Ba"],[137,8.3918,56,"Ba"],[138,8.3934,56,"Ba"],[139,8.378,57,"La"],[140,8.3763,58,"Ce"],[141,8.3554,58,"Ce"],[142,8.3471,58,"Ce"],[143,8.3305,60,"Nd"],[144,8.3269,60,"Nd"],[145,8.3092,60,"Nd"],[146,8.3041,60,"Nd"],[147,8.2844,61,"Pm"],[148,8.2796,62,"Sm"],[149,8.2635,62,"Sm"],[150,8.2616,62,"Sm"],[151,8.244,62,"Sm"],[152,8.2441,62,"Sm"],[153,8.2287,63,"Eu"],[154,8.2268,62,"Sm"],[155,8.2167,63,"Eu"],[156,8.2153,64,"Gd"],[157,8.2035,64,"Gd"],[158,8.2018,64,"Gd"],[159,8.1888,65,"Tb"],[160,8.1841,66,"Dy"],[161,8.1745,65,"Tb"],[162,8.1735,66,"Dy"],[163,8.1618,66,"Dy"],[164,8.1587,66,"Dy"],[165,8.147,67,"Ho"],[166,8.1419,68,"Er"],[167,8.1317,68,"Er"],[168,8.1296,68,"Er"],[169,8.117,68,"Er"],[170,8.112,68,"Er"],[171,8.1019,69,"Tm"],[172,8.0974,70,"Yb"],[173,8.0874,70,"Yb"],[174,8.0838,70,"Yb"],[175,8.0709,70,"Yb"],[176,8.0641,70,"Yb"],[177,8.0534,71,"Lu"],[178,8.0494,72,"Hf"],[179,8.0385,72,"Hf"],[180,8.0349,72,"Hf"],[181,8.0234,73,"Ta"],[182,8.0183,74,"W"],[183,8.0083,74,"W"],[184,8.0051,74,"W"],[185,7.9929,74,"W"],[186,7.9886,74,"W"],[187,7.978,75,"Re"],[188,7.9739,76,"Os"],[189,7.963,76,"Os"],[190,7.9621,76,"Os"],[191,7.9506,76,"Os"],[192,7.9485,76,"Os"],[193,7.9381,77,"Ir"],[194,7.9359,78,"Pt"],[195,7.9266,78,"Pt"],[196,7.9265,78,"Pt"],[197,7.916,78,"Pt"],[198,7.9142,78,"Pt"],[199,7.9069,79,"Au"],[200,7.9059,80,"Hg"],[201,7.8976,80,"Hg"],[202,7.8969,80,"Hg"],[203,7.8875,80,"Hg"],[204,7.8855,80,"Hg"],[205,7.8784,81,"Tl"],[206,7.8754,82,"Pb"],[207,7.8699,82,"Pb"],[208,7.8675,82,"Pb"],[209,7.8486,82,"Pb"],[210,7.836,82,"Pb"],[211,7.8198,83,"Bi"],[212,7.8102,84,"Po"],[213,7.794,84,"Po"],[214,7.7851,84,"Po"],[215,7.7682,84,"Po"],[216,7.7588,84,"Po"],[217,7.7446,85,"At"],[218,7.7388,86,"Rn"],[219,7.7238,86,"Rn"],[220,7.7173,86,"Rn"],[221,7.7033,87,"Fr"],[222,7.6967,88,"Ra"],[223,7.6853,88,"Ra"],[224,7.6799,88,"Ra"],[225,7.6676,88,"Ra"],[226,7.662,88,"Ra"],[227,7.6507,89,"Ac"],[228,7.6451,90,"Th"],[229,7.6347,90,"Th"],[230,7.631,90,"Th"],[231,7.6201,90,"Th"],[232,7.615,90,"Th"],[233,7.6049,91,"Pa"],[234,7.6007,92,"U"],[235,7.5909,92,"U"],[236,7.5865,92,"U"],[237,7.5761,92,"U"],[238,7.5701,92,"U"],[239,7.5606,93,"Np"],[240,7.556,94,"Pu"],[241,7.5464,94,"Pu"],[242,7.5413,94,"Pu"],[243,7.531,94,"Pu"],[244,7.5248,94,"Pu"],[245,7.5158,96,"Cm"],[246,7.5115,96,"Cm"],[247,7.5019,96,"Cm"],[248,7.4967,96,"Cm"],[249,7.486,97,"Bk"],[250,7.48,98,"Cf"],[251,7.4705,98,"Cf"],[252,7.4653,98,"Cf"],[253,7.4548,98,"Cf"],[254,7.4492,98,"Cf"],[255,7.4378,99,"Es"],[256,7.4318,100,"Fm"],[257,7.4222,100,"Fm"],[258,7.4097,101,"Md"],[259,7.4,102,"No"],[260,7.3426,106,"Sg"],[261,7.3714,104,"Rf"],[262,7.3412,106,"Sg"],[264,7.2984,108,"Hs"],[265,7.2962,108,"Hs"],[266,7.2983,108,"Hs"],[269,7.2502,110,"Ds"],[270,7.2538,110,"Ds"]];
const B = {}; BA.forEach((d) => (B[d[0]] = d));
export const bOf = (A) => { if (B[A]) return B[A][1]; let lo = A, hi = A; while (lo > 1 && !B[lo]) lo--; while (hi < 300 && !B[hi]) hi++; return B[lo] && B[hi] ? lerp(B[lo][1], B[hi][1], (A - lo) / (hi - lo || 1)) : 0; };
export const nameOf = (A) => (B[A] ? `${B[A][3]}-${A}` : `A = ${A}`);
/** proton count of the nuclide named for A (the most tightly bound isobar); gaps take the neighbours' */
export const zOf = (A) => { if (B[A]) return B[A][2]; let lo = A, hi = A; while (lo > 1 && !B[lo]) lo--; while (hi < 300 && !B[hi]) hi++; const a = B[lo] || B[hi], b = B[hi] || B[lo]; return Math.round(lerp(a[2], b[2], (A - lo) / (hi - lo || 1))); };
/** B/A at a fractional A (for a marker gliding between points) */
export const bF = (a) => { const lo = Math.floor(a), hi = Math.ceil(a); return lo === hi ? bOf(lo) : lerp(bOf(lo), bOf(hi), a - lo); };
/** the most tightly bound measured nucleus (Ni-62) */
export const TOP = BA.reduce((m, d) => (d[1] > m[1] ? d : m));

export const INK = HEX(C.ink), SOFT = HEX(C.soft), FAINT = HEX(C.faint), GREEN = HEX(C.fission), WARM = HEX(C.warm), ACC = HEX(C.accent);
// the chart: mass number A runs left to right, the slab of measured values stands ZF deep in front of and behind z = 0
export const XA = (A) => -12 + 0.088 * A, X0 = XA(0), X1 = XA(270), ZF = 1.1;
export const put = (o, x, y, z = 0) => { o.position.set(x, y, z); return o; };

// one packed set of 260 nucleons (sorted from the centre out): its first A are a nucleus of A
let PK = null;
export function pack() {
  if (PK) return PK;
  PK = packNucleons(260, 41); const P = PK.P, sum = new THREE.Vector3(); PK.cent = [new THREE.Vector3()]; PK.rad = [0];
  for (let A = 1; A <= P.length; A++) { sum.add(P[A - 1]); const c = sum.clone().divideScalar(A); PK.cent[A] = c; let r = 0; for (let i = 0; i < A; i++) r = Math.max(r, P[i].distanceTo(c)); PK.rad[A] = r + 0.78; }
  return PK;
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Color();
/** fill an instanced nucleon mesh with a nucleus of A nucleons (Z of them protons), centred, scaled by k; returns its radius */
export function fillNucleus(mesh, A, Z, k) {
  const P = pack(), isP = protonSet(P, A, Z), c = P.cent[A]; _s.setScalar(k);
  for (let i = 0; i < A; i++) { _v.copy(P.P[i]).sub(c).multiplyScalar(k); mesh.setMatrixAt(i, _m.compose(_v, _q, _s)); mesh.setColorAt(i, _c.set(isP(i) ? C.proton : C.neutron)); }
  mesh.count = A; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; mesh.computeBoundingSphere(); return P.rad[A] * k;
}

/** the binding-energy chart: axes, a back grid, the measured values as a lit green slab with the curve along its front top
 * edge, the light nuclei (A < 12) as dots, and one invisible column per A for hovering and clicking.
 * o: { b0, b1 (MeV per nucleon at the bottom and top), H (height in world units), ticks } */
export function buildChart(g, o) {
  const { b0, b1, H, ticks } = o, Y = (b) => ((b - b0) / (b1 - b0)) * H, ch = { Y, H };
  const big = SMALL ? 1.15 : 1;
  // back grid: a line at every tick and every 50 in A
  { const p = []; ticks.forEach((b) => { if (b > b0) p.push(X0, Y(b), -ZF - 0.4, X1, Y(b), -ZF - 0.4); });
    for (let a = 50; a <= 250; a += 50) p.push(XA(a), 0, -ZF - 0.4, XA(a), H, -ZF - 0.4);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x33405c, transparent: true, opacity: 0.8 }))); }
  // axes on the front plane, with ticks
  { const p = [X0, 0, ZF, X1, 0, ZF, X0, 0, ZF, X0, H, ZF];
    ticks.forEach((b) => p.push(X0 - 0.3, Y(b), ZF, X0, Y(b), ZF));
    for (let a = 0; a <= 250; a += 50) p.push(XA(a), 0, ZF, XA(a), -0.3, ZF);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: C.soft, transparent: true, opacity: 0.75 }))); }
  ticks.forEach((b) => g.add(put(label(String(b), { size: 0.8 * big, anchor: 'right', color: SOFT }), X0 - 0.45, Y(b), ZF)));
  for (let a = 0; a <= 250; a += 50) g.add(put(label(String(a), { size: 0.8 * big, anchor: 'center', color: SOFT }), XA(a), -0.85, ZF));
  g.add(put(label('mass number A →', { size: 0.85 * big, anchor: 'right', color: SOFT }), X1, -2.0, ZF));
  const yt = label('binding energy per nucleon (MeV)', { size: 0.85 * big, anchor: 'center', color: SOFT }); yt.material.rotation = Math.PI / 2; g.add(put(yt, X0 - 2.2, H / 2, ZF));
  // the slab: front and back faces from the axis up to the measured value (brighter towards the top) and a bright top band
  const pts = BA.filter((d) => d[0] >= 12 && d[1] >= b0).map((d) => [XA(d[0]), Y(d[1])]);
  { const pos = [], col = [], cg = new THREE.Color(C.fission);
    const v = (x, y, z, k) => { pos.push(x, y, z); col.push(cg.r * k, cg.g * k, cg.b * k); };
    for (let i = 0; i + 1 < pts.length; i++) {
      const [xa, ya] = pts[i], [xb, yb] = pts[i + 1];
      for (const [z, kt, kb] of [[ZF, 0.075, 0.004], [-ZF, 0.03, 0.002]]) { v(xa, 0, z, kb); v(xb, 0, z, kb); v(xb, yb, z, kt); v(xa, 0, z, kb); v(xb, yb, z, kt); v(xa, ya, z, kt); }
      v(xa, ya, ZF, 0.2); v(xb, yb, ZF, 0.2); v(xb, yb, -ZF, 0.07); v(xa, ya, ZF, 0.2); v(xb, yb, -ZF, 0.07); v(xa, ya, -ZF, 0.07);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.add(new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }))); }
  // the curve: a glowing tube along the slab's front top edge, a faint line along the back
  { const cv = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, ZF)), false, 'centripetal');
    g.add(new THREE.Mesh(new THREE.TubeGeometry(cv, pts.length * 3, 0.07, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(C.fission).multiplyScalar(1.05) })));
    const lp = pts.map(([x, y]) => new THREE.Vector3(x, y, -ZF));
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(lp), new THREE.LineBasicMaterial({ color: C.fission, transparent: true, opacity: 0.35 }))); }
  // the light nuclei (A < 12) as separate dots, as in 2D
  { const lite = BA.filter((d) => d[0] < 12 && d[1] >= b0), m = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 14, 10), new THREE.MeshBasicMaterial({ color: C.fission }), Math.max(1, lite.length));
    lite.forEach((d, i) => m.setMatrixAt(i, _m.makeTranslation(XA(d[0]), Y(d[1]), ZF))); m.count = lite.length; m.computeBoundingSphere(); g.add(m); }
  // the most tightly bound nucleus: a brighter dot with a soft glow
  { const d = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(C.fission).multiplyScalar(1.2) })); g.add(put(d, XA(TOP[0]), Y(TOP[1]), ZF)); ch.peak = d.position.clone(); }
  // hover / click targets: one invisible column per measured A, from the axis to just above the curve
  { const vis = BA.filter((d) => d[1] >= b0), m = new THREE.InstancedMesh(new THREE.BoxGeometry(0.088, 1, 2 * ZF + 0.6), new THREE.MeshBasicMaterial({ visible: false }), vis.length);
    vis.forEach((d, i) => { const h = Y(d[1]) + 0.8; m.setMatrixAt(i, _m.compose(_v.set(XA(d[0]), h / 2, 0), _q, _s.set(d[0] < 12 ? 3 : 1, h, 1))); });
    m.computeBoundingSphere(); m.computeBoundingBox && m.computeBoundingBox(); g.add(m); ch.cols = m; ch.colA = vis.map((d) => d[0]); }
  return ch;
}
