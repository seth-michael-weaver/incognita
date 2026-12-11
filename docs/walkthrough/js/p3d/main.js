/* The 3D walk-through (3d.html): the chapters of "Inside a Nuclear Reaction", step by step, with the very same text and
 * controls as the 2D page (taken from js/ch/*.js and the active language's js/i18n pack at load time, never copied),
 * each step drawn as a scene in 3D. A chapter's 3D scenes are in ch-<id>.js:
 *   export default { setup(S), steps: [ { cam: [[x,y,z],[tx,ty,tz]], build(g, S), enter?(S), mount?(S, stepEl),
 *                                         frame(S, dt), pickables?, pick?(hit, S), tip?(hit, S), spin? }, ... ] }
 * S is the chapter's state, as in the 2D kit: S.to / S.set / S.on, and inputs with data-bind / buttons with data-act in
 * the step text drive it exactly as they do in 2D. Steps are built the first time they are shown. */
import { THREE, EL, clamp, ease, REDUCED, SMALL, scene, camera, controls, renderer, stage, panelEl, stars, resize, render, Q, ui } from './engine.js';
import structure from './ch-structure.js';

// labels are drawn into canvases: wait (briefly) for the web fonts
await Promise.race([document.fonts ? document.fonts.ready : Promise.resolve(), new Promise((r) => setTimeout(r, 1500))]);

const CH3D = { structure };
const ORDER = ['structure', 'xsec', 'binding', 'landscape', 'neutrons', 'omp', 'direct', 'preeq', 'compound', 'decay', 'gamma', 'cascade', 'fission', 'fisout', 'products', 'resonance', 'tof', 'measure', 'slowing', 'layers', 'hauser', 'optical', 'densities', 'strength', 'exciton', 'averages'];
const SPACING = 170;

// ---------------------------------------------------------------- chapter state (the 2D kit's, unchanged)
function makeState(id) {
  const S = { id, target: {}, speed: 6, time: 0, step: -1, handlers: {} };
  S.to = (k, v, now) => { S.target[k] = v; if (now || S[k] === undefined) S[k] = v; };
  S.set = (k, v) => { S[k] = v; S.target[k] = v; };
  S.on = (name, fn) => (S.handlers[name] = fn);
  S.ease = (dt) => { const a = 1 - Math.exp(-S.speed * dt); for (const k in S.target) { const v = S.target[k]; if (typeof v === 'number') S[k] += (v - S[k]) * a; else S[k] = v; } };
  return S;
}

// ---------------------------------------------------------------- the chapters' own text
const CHAPTERS = [], STEPS = [];
ORDER.forEach((id, ci) => {
  const mod = window.WT && WT.mods[id]; if (!mod) return;
  const txt = Object.assign({}, mod, (WT.tl && WT.L.ch[id]) || {});
  const tpl = document.createElement('template'); tpl.innerHTML = txt.html || '';
  const stepEls = [...tpl.content.querySelectorAll('.step')], htmls = stepEls.map((s) => s.innerHTML), titles = stepEls.map((s) => (s.querySelector('h3') ? s.querySelector('h3').textContent.trim() : ''));
  const def = CH3D[id], ch = { id, ci, txt, def, titles, n: htmls.length, first: STEPS.length, S: def ? makeState(id) : null };
  CHAPTERS.push(ch);
  if (!def) return;
  try { def.setup && def.setup(ch.S); } catch (e) { console.error(id, e); }
  if (def.steps.length !== htmls.length) console.warn(`3D ${id}: ${def.steps.length} scenes for ${htmls.length} steps`);
  htmls.forEach((html, k) => { if (def.steps[k]) STEPS.push({ ch, k, html, d: def.steps[k], group: null }); });
});

// ---------------------------------------------------------------- navigation: where you are, the contents, back and next
const whereEl = document.getElementById('where'), tocEl = document.getElementById('toc'), Q2D = () => (window.WT && WT.langQ ? WT.langQ() : '');
const stepTitle = (ch, k) => ch.titles[k] || (k === 0 ? ch.txt.title : `${ui('p3d_step', 'Step')} ${k + 1}`);
function closeToc() { tocEl.hidden = true; whereEl.setAttribute('aria-expanded', 'false'); }
function openToc() {
  tocEl.innerHTML = ''; const head = EL('div', { class: 'p3d-toc-head' }, `<b>${ui('p3d_contents', 'Contents')}</b><span>${ui('p3d_toc_sub', 'Every chapter, step by step')}</span>`);
  const x = EL('button', { type: 'button', class: 'p3d-x', 'aria-label': ui('p3d_close', 'Close') }, '×'); x.addEventListener('click', closeToc); head.append(x); tocEl.append(head);
  const list = EL('ol', { class: 'p3d-toc-list' });
  CHAPTERS.forEach((ch) => {
    const li = EL('li', { class: ch.def ? 'ready' : 'later' }); li.append(EL('div', { class: 'p3d-toc-ch' }, `<span class="n">${ch.txt.num || ''}</span><span class="t">${ch.txt.title || ''}</span>`));
    if (ch.def) {
      const ol = EL('ol');
      for (let k = 0; k < ch.n; k++) {
        const b = EL('button', { type: 'button' }, `<span class="k">${k + 1}</span>${stepTitle(ch, k)}`), it = EL('li');
        if (STEPS[cur] && STEPS[cur].ch === ch && STEPS[cur].k === k) b.setAttribute('aria-current', 'step');
        b.addEventListener('click', () => { closeToc(); go(ch.first + k); }); it.append(b); ol.append(it);
      }
      li.append(ol);
    } else li.append(EL('a', { class: 'p3d-toc-2d', href: `./${Q2D()}#${ch.id}`, 'data-keep-lang': '' }, ui('p3d_soon', 'Not in 3D yet: read it in 2D') + ' →'));
    list.append(li);
  });
  tocEl.append(list); tocEl.hidden = false; whereEl.setAttribute('aria-expanded', 'true');
  const here = tocEl.querySelector('[aria-current]'); if (here) here.scrollIntoView({ block: 'center' });
}
whereEl.addEventListener('click', () => (tocEl.hidden ? openToc() : closeToc()));
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !tocEl.hidden) closeToc(); });

let cur = -1, fly = null, idleT = 0;
const v3 = (a, i) => new THREE.Vector3(a[0] + i * SPACING, a[1], a[2]);
// a step's camera, pulled back on narrow (portrait) screens so the whole scene still fits
// scenes are framed for a 440px panel on a 1400x880 window; pull the camera back when less of the screen is free
function camOf(st, i) {
  const t = v3(st.d.cam[1], i), p = v3(st.d.cam[0], i), W = stage.clientWidth, H = Math.max(1, stage.clientHeight), asp = W / H;
  let fit = asp < 1.25 ? Math.min(2.4, 1.25 / asp) : 1;
  if (W > 720) { const free = (W - panelEl.getBoundingClientRect().width - 36) / H; fit = Math.max(fit, clamp(1.14 / free, 1, 1.8)); }
  return [p.sub(t).multiplyScalar(fit).add(t), t];
}
const tipEl = EL('div', { class: 'p3d-tip', role: 'tooltip' }); stage.append(tipEl);

function build(st, i) {
  if (st.group) return; st.group = new THREE.Group(); st.group.position.x = i * SPACING; scene.add(st.group);
  try { st.d.build(st.group, st.ch.S); } catch (e) { console.error(st.ch.id, st.k, (e && e.stack) || e); }
  st.group.visible = false;
}
function bindControls(st, el) {
  const S = st.ch.S;
  el.querySelectorAll('[data-bind]').forEach((inp) => {
    const k = inp.dataset.bind; if (typeof S.target[k] === 'number') inp.value = S.target[k]; else S.set(k, parseFloat(inp.value));
    inp.addEventListener('input', () => { S.to(k, parseFloat(inp.value)); if (inp.dataset.instant !== undefined) S[k] = parseFloat(inp.value); });
  });
  el.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => { const f = S.handlers[b.dataset.act]; f && f(); }));
}
function go(i, instant = false) {
  i = clamp(i, 0, STEPS.length - 1); if (i === cur) return; const st = STEPS[i], ch = st.ch, S = ch.S;
  build(st, i); STEPS.forEach((x, j) => { if (x.group) x.group.visible = j === i || j === cur; });
  // the panel: chapter heading, then this step's text and controls exactly as in 2D
  panelEl.innerHTML = '';
  const pips = EL('div', { class: 'p3d-pips', role: 'group', 'aria-label': ui('p3d_steps', 'Steps') });
  for (let k = 0; k < ch.n; k++) { const b = EL('button', { type: 'button', title: `${k + 1}. ${stepTitle(ch, k)}`, 'aria-label': `${ui('p3d_step', 'Step')} ${k + 1}: ${stepTitle(ch, k)}` }, String(k + 1)); if (k === st.k) b.setAttribute('aria-current', 'step'); b.addEventListener('click', () => go(ch.first + k)); pips.append(b); }
  const head = EL('div', { class: 'p3d-head' }), right = EL('div', { class: 'p3d-right' });
  right.append(pips, EL('a', { class: 'p3d-2d', href: `./${Q2D()}#${ch.id}-${st.k + 1}`, 'data-keep-lang': '', title: ui('p3d_read2d', 'Read this step in 2D') }, '2D'));
  head.append(EL('div', { class: 'num' }, `${ch.txt.num || ''} <span>· ${ui('p3d_step', 'Step')} ${st.k + 1} ${ui('p3d_of', 'of')} ${ch.n}</span>`), right);
  panelEl.append(head, EL('h1', { class: st.k ? 'small' : '' }, ch.txt.title || ''));
  if (st.k === 0 && ch.txt.lead) panelEl.append(EL('p', { class: 'lead' }, ch.txt.lead));
  const stepEl = EL('div', { class: 'step active' }, st.html); panelEl.append(stepEl);
  // the developer notes ("In the code: ...") fold into a one-line toggle; opening one re-fits the panel
  stepEl.querySelectorAll('.aside').forEach((as) => {
    const det = EL('details', { class: 'p3d-code' }), m = /^([^:：]{2,40})[:：]\s*/.exec(as.textContent.trim());
    det.append(EL('summary', {}, m ? m[1] : ui('p3d_code', 'In the code'))); as.replaceWith(det); det.append(as);
    det.addEventListener('toggle', () => { fitPanel(); resize(); });
  });
  const q = Q2D(), flow = EL('div', { class: 'p3d-flow' }), prevSt = STEPS[i - 1], nextSt = STEPS[i + 1];
  if (prevSt) { const b = EL('button', { type: 'button', class: 'p3d-back' }, `← ${ui('p3d_back', 'Back')}`); b.addEventListener('click', () => go(i - 1)); flow.append(b); }
  if (nextSt) {
    const same = nextSt.ch === ch, b = EL('button', { type: 'button', class: 'p3d-next' }, same ? `${ui('p3d_next', 'Next')}: <b>${stepTitle(ch, st.k + 1)}</b> →` : `${ui('p3d_nextch', 'Next chapter')}: <b>${nextSt.ch.txt.title}</b> →`);
    b.addEventListener('click', () => go(i + 1)); flow.append(b);
  } else { const nx = CHAPTERS[CHAPTERS.indexOf(ch) + 1]; if (nx) flow.append(EL('a', { class: 'p3d-next', href: `./${q}#${nx.id}`, 'data-keep-lang': '' }, `${ui('p3d_nextch', 'Next chapter')} (${ui('p3d_in2d', 'in 2D for now')}): <b>${nx.txt.title}</b> →`)); }
  panelEl.append(flow);
  whereEl.innerHTML = `<span class="ic" aria-hidden="true">☰</span> <b>${ch.txt.num || ''}</b> · ${ch.txt.short || ch.txt.title} <span class="st">· ${ui('p3d_step', 'Step')} ${st.k + 1}/${ch.n}</span>`;
  bindControls(st, stepEl);
  S.step = st.k;
  try { st.d.enter && st.d.enter(S); st.d.mount && st.d.mount(S, stepEl); } catch (e) { console.error(ch.id, st.k, e); }
  const fitEl = EL('div', { class: 'p3d-fit' }); fitEl.append(...panelEl.childNodes); panelEl.append(fitEl); fitPanel();
  tipEl.style.display = 'none'; idleT = 0; controls.autoRotate = false;
  const [toPos, toTgt] = camOf(st, i), d = toPos.distanceTo(toTgt);
  controls.maxDistance = d * 2.4; controls.minDistance = d * 0.2;
  if (instant || REDUCED || cur < 0) { camera.position.copy(toPos); controls.target.copy(toTgt); fly = null; }
  else fly = { t: 0, p0: camera.position.clone(), t0: controls.target.clone(), p1: toPos, t1: toTgt, dur: 1.2 + 0.15 * Math.min(4, Math.abs(i - cur)), lift: 10 + 5 * Math.min(4, Math.abs(i - cur)) };
  cur = i; history.replaceState(null, '', `${location.search}#${ch.id}-${st.k + 1}`); panelEl.scrollTop = 0; resize();
}

// the panel never scrolls on a desktop: it first grows wider, then its contents shrink a little (CSS zoom, down to 76%);
// only a very short window falls back to scrolling. Phones keep the scrolling sheet at the bottom.
function fitPanel() {
  const f = panelEl.querySelector('.p3d-fit'); if (!f) return;
  panelEl.style.width = ''; f.style.zoom = ''; f.classList.remove('cols'); panelEl.classList.remove('scroll');
  if (innerWidth <= 720) return;
  const over = () => panelEl.scrollHeight > panelEl.clientHeight + 1, pad = 30;
  let w = panelEl.getBoundingClientRect().width, z = 1;
  const widen = (wMax) => { while (over() && w + 20 <= wMax) { w += 20; panelEl.style.width = w + 'px'; } };
  const shrink = (zMin) => { for (let k = 0; k < 8 && over() && z > zMin; k++) { z = Math.max(zMin, z * Math.min(0.985, (panelEl.clientHeight - pad) / (panelEl.scrollHeight - pad))); f.style.zoom = z.toFixed(3); } };
  widen(Math.min(520, innerWidth * 0.36)); shrink(0.88); widen(Math.min(640, innerWidth * 0.46)); shrink(0.76);
  // last resort for a long step in a short window: two columns in a wider panel
  if (over()) { f.classList.add('cols'); z = 0.94; f.style.zoom = z; widen(Math.min(860, innerWidth * 0.62)); shrink(0.72); }
  if (over()) panelEl.classList.add('scroll');
}
window.addEventListener('resize', () => { fitPanel(); resize(); });
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { fitPanel(); resize(); });
document.getElementById('prev').addEventListener('click', () => go(cur - 1));
document.getElementById('next').addEventListener('click', () => go(cur + 1));
window.addEventListener('keydown', (e) => { if (e.target.closest('input,select,textarea,button,a')) return; if (e.key === 'ArrowRight') go(cur + 1); if (e.key === 'ArrowLeft') go(cur - 1); });

// ---------------------------------------------------------------- pointer: click (not drag) and hover on the current step
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(); let downAt = null;
const toNdc = (e) => { const r = renderer.domElement.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); };
const hitOf = (d) => ray.intersectObjects(d.pickables || [], false)[0] || null;
renderer.domElement.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', (e) => {
  const st = STEPS[cur]; if (!downAt || !st.d.pick || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return; downAt = null;
  toNdc(e); st.d.pick(hitOf(st.d), st.ch.S);
});
renderer.domElement.addEventListener('pointermove', (e) => {
  const st = STEPS[cur]; if (!st || !(st.d.pick || st.d.tip) || e.buttons) { tipEl.style.display = 'none'; return; } toNdc(e);
  const hit = hitOf(st.d); renderer.domElement.style.cursor = hit && st.d.pick ? 'pointer' : '';
  const txt = st.d.tip ? st.d.tip(hit, st.ch.S) : ''; if (!txt) { tipEl.style.display = 'none'; return; }
  const r = stage.getBoundingClientRect(); tipEl.innerHTML = txt; tipEl.style.left = `${e.clientX - r.left}px`; tipEl.style.top = `${e.clientY - r.top}px`; tipEl.style.display = 'block';
});
renderer.domElement.addEventListener('pointerleave', () => { tipEl.style.display = 'none'; const st = STEPS[cur]; st && st.d.tip && st.d.tip(null, st.ch.S); });
renderer.domElement.addEventListener('dblclick', () => { const [p1, t1] = camOf(STEPS[cur], cur); fly = { t: 0, p0: camera.position.clone(), t0: controls.target.clone(), p1, t1, dur: 0.9, lift: 0 }; });
['pointerdown', 'wheel', 'keydown', 'touchstart'].forEach((ev) => window.addEventListener(ev, () => { idleT = 0; controls.autoRotate = false; }, { passive: true }));

// ---------------------------------------------------------------- the loop
resize();
const HASH0 = location.hash, m0 = /^#([a-z]+)-(\d+)$/.exec(HASH0);
{ const ch = m0 && CHAPTERS.find((c) => c.id === m0[1] && c.def); go(ch ? ch.first + clamp(parseInt(m0[2], 10) - 1, 0, ch.n - 1) : 0, true); }
if (/[?&]toc=1/.test(location.search)) openToc();
if (/[?&]probe=1/.test(location.search)) setTimeout(() => { const st = STEPS[cur], o = []; st.group.traverse((m) => { if ((m.isMesh || m.isSprite || m.isInstancedMesh) && m.visible) { const sc = new THREE.Vector3(); m.getWorldScale(sc); if (sc.x > 3) o.push(`${m.type}:${sc.x.toFixed(1)}:${m.geometry && m.geometry.type}`); } }); document.body.dataset.probe = o.join(' | ') + ` fswell=${st.ch.S.fswell}`; }, 3000);
// screenshot aid: ?set=N:24,beta:0.1 sets controls and ?act=rot,drop presses buttons on the first step shown
{ const q = new URLSearchParams(location.search), S = STEPS[cur].ch.S;
  (q.get('set') || '').split(',').filter(Boolean).forEach((kv) => { const [k, v] = kv.split(':'); S.to(k, parseFloat(v), true); });
  (q.get('act') || '').split(',').filter(Boolean).forEach((a) => S.handlers[a] && S.handlers[a]()); }
// screenshot aid: ?warm=<seconds> runs the first step's scene that long before the first picture
{ const w = /[?&]warm=(\d+)/.exec(location.search); if (w) { const st = STEPS[cur], S = st.ch.S; for (let k = 0; k < +w[1] * 20; k++) { S.time += 0.05; S.ease(0.05); st.d.frame(S, 0.05); } } }
let last = performance.now();
document.addEventListener('visibilitychange', () => { last = performance.now(); });
let fAcc = 0, fN = 0, degraded = 0;
function outputs(st) {
  const S = st.ch.S;
  panelEl.querySelectorAll('[data-show]').forEach((o) => { const v = S[o.dataset.show]; if (typeof v !== 'number') return; const d = parseInt(o.dataset.fmt ?? '1', 10), s = window.WT && WT.dec ? WT.dec(v.toFixed(d)) : v.toFixed(d); if (o.textContent !== s) o.textContent = s; });
  // a slider follows its value when the scene changes it (a click on a bar, a reset)
  panelEl.querySelectorAll('[data-bind]').forEach((inp) => { const t = S.target[inp.dataset.bind]; if (typeof t === 'number' && document.activeElement !== inp && Math.abs(parseFloat(inp.value) - t) > 1e-9) inp.value = t; });
}
function loop(now) {
  const raw = Math.max(0, (now - last) / 1000), dt = Math.min(0.05, raw); last = now;
  if (fly) {
    fly.t += dt / fly.dur; const f = ease(clamp(fly.t, 0, 1)); camera.position.lerpVectors(fly.p0, fly.p1, f); camera.position.y += Math.sin(Math.PI * f) * fly.lift;
    controls.target.lerpVectors(fly.t0, fly.t1, f); if (fly.t >= 1) { fly = null; STEPS.forEach((x, j) => { if (x.group) x.group.visible = j === cur; }); }
  }
  stars.position.x = camera.position.x * 0.75;
  const st = STEPS[cur];
  idleT += dt; if (!REDUCED && !fly && idleT > 16 && st.d.spin !== false) { controls.autoRotate = true; controls.autoRotateSpeed = 0.4; }
  controls.update();
  if (st && !document.hidden) { const S = st.ch.S, d = REDUCED ? 0 : dt; S.time += d; S.ease(REDUCED ? 1 : dt); try { st.d.frame(S, d); } catch (e) { console.error(st.ch.id, st.k, (e && e.stack) || e); } outputs(st); }
  render();
  // adaptive quality: if frames stay slow, drop the bloom, then the pixel density
  if (raw < 0.25) { fAcc += raw; fN++; } if (fN >= 120) { if (fAcc / fN > 0.034 && degraded < 2) { degraded++; if (Q.bloom) Q.bloom = false; else { Q.PR = 1; resize(); } } fAcc = 0; fN = 0; }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// ---------------------------------------------------------------- self-test (3d.html#selftest): every step, its controls, 60 frames
if (HASH0 === '#selftest') {
  const errs = [], scrolls = []; const oerr = console.error; console.error = (...a) => { errs.push(a.map((x) => (x && x.message) || String(x)).join(' ')); oerr(...a); };
  STEPS.forEach((st, i) => {
    try {
      go(i, true); const S = st.ch.S; if (panelEl.classList.contains('scroll')) scrolls.push(`${st.ch.id}-${st.k + 1}:${Math.round((100 * panelEl.scrollHeight) / panelEl.clientHeight)}%`);
      panelEl.querySelectorAll('input[type=range]').forEach((r) => { r.value = r.max; r.dispatchEvent(new Event('input')); for (let k = 0; k < 5; k++) st.d.frame(S, 0.05); r.value = r.min; r.dispatchEvent(new Event('input')); });
      panelEl.querySelectorAll('button[data-act]').forEach((b) => { b.click(); for (let k = 0; k < 8; k++) { S.time += 0.05; S.ease(0.05); st.d.frame(S, 0.05); } });
      for (let k = 0; k < 60; k++) { S.time += 0.05; S.ease(0.05); st.d.frame(S, 0.05); }
      if (st.d.pick) st.d.pick(null, S); if (st.d.tip) st.d.tip(null, S);
      render();
    } catch (e) { errs.push(`${st.ch.id}-${st.k + 1}: ${e.message}`); }
  });
  console.error = oerr;
  const msg = 'SELFTEST ' + (errs.length ? 'FAIL ' + errs.join(' | ') : 'OK ' + STEPS.length + ' steps') + ` scroll=[${scrolls.join(',')}] W=${innerWidth} sw=${document.documentElement.scrollWidth} panel=${Math.round(panelEl.getBoundingClientRect().width)}`;
  console.log(msg); document.body.dataset.selftest = msg; go(0, true);
}
