/* The 3D walk-through (3d.html): the chapters of "Inside a Nuclear Reaction", step by step, with the very same text and
 * controls as the 2D page (taken from js/ch/*.js and the active language's js/i18n pack at load time, never copied),
 * each step drawn as a scene in 3D. A chapter's 3D scenes are in ch-<id>.js:
 *   export default { setup(S), steps: [ { cam: [[x,y,z],[tx,ty,tz]], build(g, S), enter?(S), mount?(S, stepEl),
 *                                         frame(S, dt), pickables?, pick?(hit, S), tip?(hit, S), spin? }, ... ] }
 * S is the chapter's state, as in the 2D kit: S.to / S.set / S.on, and inputs with data-bind / buttons with data-act in
 * the step text drive it exactly as they do in 2D. Steps are built the first time they are shown. */
import { THREE, EL, clamp, smooth, REDUCED, SMALL, scene, camera, controls, renderer, stage, panelEl, stars, tickBackdrop, resize, render, Q, ui } from './engine.js?v=1c56e83d';
import structure from './ch-structure.js?v=1c56e83d';
import neutrons from './ch-neutrons.js?v=1c56e83d';
import landscape from './ch-landscape.js?v=1c56e83d';
import binding from './ch-binding.js?v=1c56e83d';
import xsec from './ch-xsec.js?v=1c56e83d';
import averages from './ch-averages.js?v=1c56e83d';
import exciton from './ch-exciton.js?v=1c56e83d';
import strength from './ch-strength.js?v=1c56e83d';
import densities from './ch-densities.js?v=1c56e83d';
import optical from './ch-optical.js?v=1c56e83d';
import hauser from './ch-hauser.js?v=1c56e83d';
import layers from './ch-layers.js?v=1c56e83d';
import slowing from './ch-slowing.js?v=1c56e83d';
import measure from './ch-measure.js?v=1c56e83d';
import tof from './ch-tof.js?v=1c56e83d';
import resonance from './ch-resonance.js?v=1c56e83d';
import products from './ch-products.js?v=1c56e83d';
import fisout from './ch-fisout.js?v=1c56e83d';
import fission from './ch-fission.js?v=1c56e83d';
import cascade from './ch-cascade.js?v=1c56e83d';
import gamma from './ch-gamma.js?v=1c56e83d';
import decay from './ch-decay.js?v=1c56e83d';
import compound from './ch-compound.js?v=1c56e83d';
import preeq from './ch-preeq.js?v=1c56e83d';
import direct from './ch-direct.js?v=1c56e83d';
import omp from './ch-omp.js?v=1c56e83d';

// labels are drawn into canvases: wait (briefly) for the web fonts
await Promise.race([document.fonts ? document.fonts.ready : Promise.resolve(), new Promise((r) => setTimeout(r, 1500))]);

const CH3D = { structure, xsec, binding, landscape, neutrons, omp, direct, preeq, compound, decay, gamma, cascade, fission, fisout, products, resonance, tof, measure, slowing, layers, hauser, optical, densities, strength, exciton, averages };
// chapters still being built: shown only with ?dev=1 (visitors see them as 'not in 3D yet' until they pass review)
const DEV = /[?&]dev=1(&|$)/.test(location.search), WIP = new Set([]);
const ORDER = ['structure', 'xsec', 'binding', 'landscape', 'neutrons', 'omp', 'direct', 'preeq', 'compound', 'decay', 'gamma', 'cascade', 'fission', 'fisout', 'products', 'resonance', 'tof', 'measure', 'slowing', 'layers', 'hauser', 'optical', 'densities', 'strength', 'exciton', 'averages'];
const SPACING = 170;
// screenshot / test runs (?warm, ?set, ?act, ?probe, #selftest) get no onboarding card, cue or loader fade
const SHOT = /[?&](warm|set|act|probe)=/.test(location.search) || location.hash === '#selftest';
const smoother = (u) => u * u * u * (u * (u * 6 - 15) + 10);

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
  const def = CH3D[id] && (DEV || !WIP.has(id)) ? CH3D[id] : undefined, ch = { id, ci, txt, def, titles, n: htmls.length, first: STEPS.length, S: def ? makeState(id) : null };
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

// ---------------------------------------------------------------- first visit: a short "how to explore" card (dismissed for good once closed)
const OB_KEY = 'p3d_onboarded_1', ICON = {
  read: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5.5C5.5 4.5 8.5 4.5 12 6c3.5-1.5 6.5-1.5 9-.5v13c-2.5-1-5.5-1-9 .5-3.5-1.5-6.5-1.5-9-.5z"/><path d="M12 6v13.5"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 8h18M3 16h18"/><circle cx="9" cy="8" r="2.4" fill="currentColor"/><circle cx="15" cy="16" r="2.4" fill="currentColor"/></svg>',
  drag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="12" rx="9" ry="4"/><path d="M12 3v18"/><path d="M18.5 6.5l2.5.5-.5 2.5"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h15M13 6l6 6-6 6"/></svg>' };
let obEl = null;
function closeOb() {
  if (!obEl) return; const el = obEl; obEl = null; el.classList.remove('show'); try { localStorage.setItem(OB_KEY, '1'); } catch (e) { /* private mode */ }
  setTimeout(() => el.remove(), REDUCED ? 0 : 450);
}
function openOb() {
  if (obEl) return; const phone = innerWidth <= 720;
  obEl = EL('div', { class: 'p3d-ob', role: 'dialog', 'aria-labelledby': 'p3d-ob-t' });
  const rows = [
    ['read', phone ? ui('p3d_ob1p', '<b>Read</b> the text below, one step at a time. Tap the handle on top to fold it away.') : ui('p3d_ob1', '<b>Read</b> the text on the left, one step at a time.')],
    ['play', ui('p3d_ob2', '<b>Play</b> with its sliders and buttons: the 3D picture answers at once.')],
    ['drag', phone ? ui('p3d_ob3p', '<b>Drag</b> to look around, pinch to zoom, double-tap to reset.') : ui('p3d_ob3', '<b>Drag</b> to look around, scroll to zoom, double-click to reset.')],
    ['next', phone ? ui('p3d_ob4p', '<b>Next</b> takes you on to the next step.') : ui('p3d_ob4', '<b>Next</b> (or the <kbd>→</kbd> key) takes you on; <kbd>?</kbd> shows this again.')]];
  obEl.innerHTML = `<div class="p3d-ob-h"><b id="p3d-ob-t">${ui('p3d_ob_t', 'How to explore')}</b></div><ol>${rows.map(([k, t]) => `<li>${ICON[k]}<span>${t}</span></li>`).join('')}</ol>`;
  const x = EL('button', { type: 'button', class: 'p3d-x', 'aria-label': ui('p3d_close', 'Close') }, '×'); x.addEventListener('click', closeOb); obEl.firstChild.append(x);
  const go_ = EL('button', { type: 'button', class: 'p3d-ob-go' }, ui('p3d_ob_go', 'Start exploring')); go_.addEventListener('click', closeOb); obEl.append(go_);
  stage.append(obEl);
  if (SHOT || REDUCED) { obEl.style.transition = 'none'; obEl.classList.add('show'); } else requestAnimationFrame(() => requestAnimationFrame(() => obEl && obEl.classList.add('show')));
}
document.getElementById('help').addEventListener('click', () => (obEl ? closeOb() : openOb()));

// ---------------------------------------------------------------- a gentle cue: when a step opens, its sliders and buttons glow twice
let cueTimer = 0;
function cueControls(delay) {
  clearTimeout(cueTimer); if (REDUCED || (SHOT && !/[?&]cue=1/.test(location.search))) return;
  cueTimer = setTimeout(() => {
    const els = new Set(panelEl.querySelectorAll('.step .ctl, .step .btn, .step button[data-act]'));
    [...els].forEach((el, j) => { el.style.setProperty('--cue-d', `${(j * 0.12).toFixed(2)}s`); el.classList.remove('p3d-cue'); void el.offsetWidth; el.classList.add('p3d-cue');
      el.addEventListener('animationend', () => el.classList.remove('p3d-cue'), { once: true }); });
  }, delay * 1000);
}
// using a control ends the cue at once (the visitor has found them)
panelEl.addEventListener('input', () => { clearTimeout(cueTimer); panelEl.querySelectorAll('.p3d-cue').forEach((el) => el.classList.remove('p3d-cue')); });

let cur = -1, fly = null, idleT = 0, swayT = 0, swayPrev = 0;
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
  const flowFocus = !!(document.activeElement && panelEl.contains(document.activeElement) && document.activeElement.closest('.p3d-flow'));
  if (!tocEl.hidden) closeToc();
  build(st, i); STEPS.forEach((x, j) => { if (x.group) x.group.visible = j === i || j === cur; });
  // the panel: chapter heading, then this step's text and controls exactly as in 2D
  panelEl.innerHTML = '';
  const pips = EL('div', { class: 'p3d-pips', role: 'group', 'aria-label': ui('p3d_steps', 'Steps') });
  for (let k = 0; k < ch.n; k++) { const b = EL('button', { type: 'button', title: `${k + 1}. ${stepTitle(ch, k)}`, 'aria-label': `${ui('p3d_step', 'Step')} ${k + 1}: ${stepTitle(ch, k)}` }, String(k + 1)); if (k === st.k) b.setAttribute('aria-current', 'step'); else if (k < st.k) b.classList.add('done'); b.addEventListener('click', () => go(ch.first + k)); pips.append(b); }
  const head = EL('div', { class: 'p3d-head' }), right = EL('div', { class: 'p3d-right' });
  right.append(pips, EL('a', { class: 'p3d-2d', href: `./${Q2D()}#${ch.id}-${st.k + 1}`, 'data-keep-lang': '', title: ui('p3d_read2d', 'Read this step in 2D') }, '2D'));
  head.append(EL('div', { class: 'num' }, `${ch.txt.num || ''} <span>${ch.txt.num ? '· ' : ''}${ui('p3d_step', 'Step')} ${st.k + 1} ${ui('p3d_of', 'of')} ${ch.n}</span>`), right);
  if (innerWidth <= 720) {
    // phones: a handle on the text sheet folds it down to its heading, to give the scene the whole screen
    const mini = panelEl.classList.contains('mini'), grab = EL('button', { type: 'button', class: 'p3d-grab', 'aria-expanded': String(!mini), 'aria-label': mini ? ui('p3d_show_text', 'Show the text') : ui('p3d_hide_text', 'Fold the text away') });
    grab.addEventListener('click', () => { const m = panelEl.classList.toggle('mini'); grab.setAttribute('aria-expanded', String(!m)); grab.setAttribute('aria-label', m ? ui('p3d_show_text', 'Show the text') : ui('p3d_hide_text', 'Fold the text away')); panelEl.scrollTop = 0; if (REDUCED) resize(); });
    panelEl.append(grab);
  }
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
  if (prevSt) { const b = EL('button', { type: 'button', class: 'p3d-back', title: `${ui('p3d_back', 'Back')} (←)` }, `← ${ui('p3d_back', 'Back')}`); b.addEventListener('click', () => go(i - 1)); flow.append(b); }
  const nextHtml = (kick, title) => `<span><small>${kick}</small><b>${title}</b></span><span class="ar" aria-hidden="true">→</span>`;
  if (nextSt) {
    const same = nextSt.ch === ch, b = EL('button', { type: 'button', class: 'p3d-next', title: `${ui('p3d_next', 'Next')} (→)` },
      same ? nextHtml(`${ui('p3d_next', 'Next')} · ${ui('p3d_step', 'Step')} ${st.k + 2} ${ui('p3d_of', 'of')} ${ch.n}`, stepTitle(ch, st.k + 1)) : nextHtml(ui('p3d_nextch', 'Next chapter'), nextSt.ch.txt.title));
    b.addEventListener('click', () => go(i + 1)); flow.append(b);
  } else { const nx = CHAPTERS[CHAPTERS.indexOf(ch) + 1]; if (nx) flow.append(EL('a', { class: 'p3d-next', href: `./${q}#${nx.id}`, 'data-keep-lang': '' }, nextHtml(`${ui('p3d_nextch', 'Next chapter')} (${ui('p3d_in2d', 'in 2D for now')})`, nx.txt.title))); }
  panelEl.append(flow);
  whereEl.innerHTML = `<span class="ic" aria-hidden="true">☰</span> ${ch.txt.num ? `<b>${ch.txt.num}</b> · ` : ''}${ch.txt.short || ch.txt.title} <span class="st">· ${ui('p3d_step', 'Step')} ${st.k + 1}/${ch.n}</span>`;
  bindControls(st, stepEl);
  S.step = st.k;
  try { st.d.enter && st.d.enter(S); st.d.mount && st.d.mount(S, stepEl); } catch (e) { console.error(ch.id, st.k, e); }
  const fitEl = EL('div', { class: 'p3d-fit' }); fitEl.append(...panelEl.childNodes); panelEl.append(fitEl); fitPanel();
  if (!instant && !REDUCED && cur >= 0) fitEl.classList.add('enter');
  if (flowFocus) { const nb = panelEl.querySelector('.p3d-next') || panelEl.querySelector('.p3d-back'); nb && nb.focus({ preventScroll: true }); }
  hideTip(); idleT = 0; controls.autoRotate = false; userMoved = false;
  const [toPos, toTgt] = camOf(st, i), d = toPos.distanceTo(toTgt);
  controls.maxDistance = d * 2.4; controls.minDistance = d * 0.2;
  if (instant || REDUCED || cur < 0) { camera.position.copy(toPos); controls.target.copy(toTgt); fly = null; controls.enabled = true; }
  else flyTo(toPos, toTgt, Math.abs(i - cur));
  cueControls(fly ? fly.dur * 0.8 : 0.7);
  cur = i; history.replaceState(null, '', `${location.search}#${ch.id}-${st.k + 1}`); panelEl.scrollTop = 0; resize();
}

// a cinematic move between steps: the camera eases out (smootherstep), drifts back and up as it travels so the old scene
// recedes and the next one swings into view, and looks ahead to the destination a little before it arrives
function flyTo(p1, t1, hops = 1, dur) {
  const p0 = camera.position.clone(), t0 = controls.target.clone(), d0 = p0.distanceTo(t0), d1 = p1.distanceTo(t1), h = Math.min(4, Math.max(1, hops));
  const dir = new THREE.Vector3().subVectors(p0, t0).normalize().add(new THREE.Vector3().subVectors(p1, t1).normalize()).normalize();
  const travel = p0.distanceTo(p1);
  fly = { t: 0, p0, t0, p1, t1, dir, dur: dur || 1.55 + 0.22 * (h - 1), out: travel < 1 ? 0 : (0.22 + 0.06 * h) * (d0 + d1) / 2, lift: travel < 1 ? 0 : 5 + 3 * h };
  controls.enabled = false;
}
const _fp = new THREE.Vector3();
function stepFly(dt) {
  fly.t += dt / fly.dur; const u = clamp(fly.t, 0, 1), fp = smoother(u), ft = smoother(clamp(u * 1.18, 0, 1)), bump = Math.sin(Math.PI * fp);
  controls.target.lerpVectors(fly.t0, fly.t1, ft);
  _fp.lerpVectors(fly.p0, fly.p1, fp).addScaledVector(fly.dir, bump * fly.out); _fp.y += bump * fly.lift; camera.position.copy(_fp);
  if (fly.t >= 1) { fly = null; controls.enabled = true; STEPS.forEach((x, j) => { if (x.group) x.group.visible = j === cur; }); }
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
// a window resized (a phone turned, a panel re-fitted once the fonts arrive) re-frames the step, unless the visitor has
// moved the view themselves: a flight retargets, a resting camera jumps to the new framing
let userMoved = false;
controls.addEventListener('start', () => { userMoved = true; });
function refit() {
  fitPanel(); resize(); if (cur < 0 || userMoved) return; const [p, t] = camOf(STEPS[cur], cur), d = p.distanceTo(t);
  controls.maxDistance = d * 2.4; controls.minDistance = d * 0.2;
  if (fly) { fly.p1.copy(p); fly.t1.copy(t); } else { camera.position.copy(p); controls.target.copy(t); }
}
window.addEventListener('resize', refit);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(refit);
document.getElementById('prev').addEventListener('click', () => go(cur - 1));
document.getElementById('next').addEventListener('click', () => go(cur + 1));
// keys: ← → (or Page Up/Down) step, 1-9 jump within the chapter, C contents, R reset the view, ? help, Esc closes.
// Ignored while typing or on a slider (which uses the arrows), and with Ctrl/Alt/Cmd (Alt+← is the browser's Back).
function resetView() { const [p1, t1] = camOf(STEPS[cur], cur); flyTo(p1, t1, 0, 0.9); fly.lift = 0; fly.out = 0; }
window.addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'Escape') { if (!tocEl.hidden) { closeToc(); whereEl.focus(); } else if (obEl) closeOb(); return; }
  const t = e.target; if (t && t.closest && t.closest('input,select,textarea,[contenteditable="true"]')) return;
  const ch = STEPS[cur] && STEPS[cur].ch; let hit = true;
  if (e.key === 'ArrowRight' || e.key === 'PageDown') go(cur + 1);
  else if (e.key === 'ArrowLeft' || e.key === 'PageUp') go(cur - 1);
  else if (/^[1-9]$/.test(e.key) && ch && +e.key <= ch.n) go(ch.first + (+e.key - 1));
  else if (e.key === '?') (obEl ? closeOb() : openOb());
  else if (e.key === 'c' || e.key === 'C') (tocEl.hidden ? openToc() : closeToc());
  else if (e.key === 'r' || e.key === 'R') resetView();
  else hit = false;
  if (hit) { e.preventDefault(); if (obEl && e.key !== '?') closeOb(); }
});
// the address bar's #structure-3 works when edited by hand (or by the browser's Back after a link)
window.addEventListener('hashchange', () => { const m = /^#([a-z]+)-(\d+)$/.exec(location.hash), ch = m && CHAPTERS.find((c) => c.id === m[1] && c.def); if (ch) go(ch.first + clamp(parseInt(m[2], 10) - 1, 0, ch.n - 1)); });
// phones: the text sheet's fold animates its height; re-centre the scene when it settles
panelEl.addEventListener('transitionend', (e) => { if (e.target === panelEl && e.propertyName === 'max-height') resize(); });

// ---------------------------------------------------------------- pointer: click (not drag) and hover on the current step
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(); let downAt = null;
const toNdc = (e) => { const r = renderer.domElement.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); };
const hitOf = (d) => ray.intersectObjects(d.pickables || [], false)[0] || null;
// the tooltip sits beside the pointer, flipped to its left (or kept below the top) when it would leave the stage
let tipTimer = 0;
function showTip(e, txt) {
  const r = stage.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; tipEl.innerHTML = txt; tipEl.style.display = 'block';
  const w = tipEl.offsetWidth, h = tipEl.offsetHeight, left = x + 14 + w > r.width - 8;
  tipEl.style.left = `${Math.round(left ? Math.max(8, x - 14 - w) : x + 14)}px`; tipEl.style.top = `${Math.round(clamp(y - h / 2, 8, r.height - h - 8))}px`;
}
function hideTip() { clearTimeout(tipTimer); tipEl.style.display = 'none'; }
renderer.domElement.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', (e) => {
  const st = STEPS[cur]; if (!st || !downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) { downAt = null; return; } downAt = null;
  toNdc(e); const hit = hitOf(st.d); if (st.d.pick) st.d.pick(hit, st.ch.S);
  // touch screens have no hover: a tap shows what was tapped for a few seconds (and lights it, as hovering does)
  if (e.pointerType !== 'mouse' && st.d.tip) {
    const txt = st.d.tip(hit, st.ch.S); hideTip(); if (!txt) return; showTip(e, txt);
    tipTimer = setTimeout(() => { hideTip(); const s2 = STEPS[cur]; if (s2 === st) st.d.tip(null, st.ch.S); }, 3000);
  }
});
renderer.domElement.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  const st = STEPS[cur]; if (!st || !(st.d.pick || st.d.tip) || e.buttons) { hideTip(); return; } toNdc(e);
  const hit = hitOf(st.d); renderer.domElement.style.cursor = hit && st.d.pick ? 'pointer' : '';
  const txt = st.d.tip ? st.d.tip(hit, st.ch.S) : ''; if (!txt) { hideTip(); return; }
  showTip(e, txt);
});
renderer.domElement.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'mouse') return; hideTip(); const st = STEPS[cur]; st && st.d.tip && st.d.tip(null, st.ch.S); });
renderer.domElement.addEventListener('dblclick', resetView);
['pointerdown', 'wheel', 'keydown', 'touchstart', 'input'].forEach((ev) => window.addEventListener(ev, () => { idleT = 0; controls.autoRotate = false; }, { passive: true }));
// the corner hint dims once the visitor has dragged the scene (they have found it)
{ const hint = stage.querySelector('.p3d-hint'); if (hint) controls.addEventListener('start', () => hint.classList.add('used'), { once: true }); }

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
if (!SHOT) { let seen = false; try { seen = !!localStorage.getItem(OB_KEY); } catch (e) { /* private mode */ } if (!seen || /[?&]onboard=1/.test(location.search)) setTimeout(openOb, REDUCED ? 0 : 900); }
else if (/[?&]onboard=1/.test(location.search)) openOb();
const loadEl = document.getElementById('loading');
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
  if (fly) stepFly(dt);
  stars.position.x = camera.position.x * 0.75; tickBackdrop(now / 1000);
  const st = STEPS[cur];
  // left alone for a while, the view sways gently a few degrees either side of where it is (charts stay readable)
  idleT += dt;
  if (!REDUCED && !fly && idleT > 12 && st.d.spin !== false && controls.state === -1) {
    swayT += dt; const s = 0.12 * smooth(0, 5, swayT) * Math.sin(swayT * 0.32), da = s - swayPrev; swayPrev = s;
    _fp.subVectors(camera.position, controls.target).applyAxisAngle(THREE.Object3D.DEFAULT_UP, da); camera.position.copy(controls.target).add(_fp);
  } else { swayT = 0; swayPrev = 0; }
  controls.update();
  if (st && !document.hidden) { const S = st.ch.S, d = REDUCED ? 0 : dt; S.time += d; S.ease(REDUCED ? 1 : dt); try { st.d.frame(S, d); } catch (e) { console.error(st.ch.id, st.k, (e && e.stack) || e); } outputs(st); }
  render();
  if (loadEl && loadEl.isConnected && !loadEl.classList.contains('done')) { if (SHOT) loadEl.remove(); else { loadEl.classList.add('done'); setTimeout(() => loadEl.remove(), 700); } }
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
