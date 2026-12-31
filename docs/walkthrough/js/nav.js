/* Site header shared by every page (index, data, comparisons): translated header text, links that keep the language,
 * the language picker, and the phone menu. Load after i18n.js and the page's language files, before kit.js. */
(function () {
  "use strict";
  const head = document.querySelector(".site"); if (!head) return;
  // "Instructors" link (every page): the teaching guide, placed before GitHub
  const sl = head.querySelector(".site-links");
  // "More topics" link (every page): lessons beside the engine story (reactors, radiation, fusion), placed after Comparisons
  if (sl && !head.querySelector('[data-i18n="nav_topics"]')) { // topics.html has it as its chapter menu instead
    const a = document.createElement("a"); a.href = "topics.html"; a.dataset.keepLang = ""; a.dataset.i18n = "nav_topics"; a.textContent = WT.ui("nav_topics", "More Nuclear Topics");
    const b = sl.querySelector('a[href^="scoreboard.html"]');
    sl.insertBefore(a, b ? b.nextSibling : sl.querySelector(".gh"));
  }
  if (sl && !sl.querySelector('a[href^="instructors.html"]')) {
    const a = document.createElement("a"); a.href = "instructors.html"; a.dataset.keepLang = ""; a.dataset.i18n = "nav_teach"; a.textContent = WT.ui("nav_teach", "Instructors");
    if (/\/instructors(\.html)?$/.test(location.pathname)) { a.className = "here"; a.setAttribute("aria-current", "page"); }
    sl.insertBefore(a, sl.querySelector(".gh"));
  }
  // "About" link (every page): the author, placed after Instructors, before GitHub
  if (sl && !sl.querySelector('a[href^="about.html"]')) {
    const a = document.createElement("a"); a.href = "about.html"; a.dataset.keepLang = ""; a.dataset.i18n = "nav_about"; a.textContent = WT.ui("nav_about", "About");
    if (/\/about(\.html)?$/.test(location.pathname)) { a.className = "here"; a.setAttribute("aria-current", "page"); }
    sl.insertBefore(a, sl.querySelector(".gh"));
  }
  // "3D lessons" button (every page): the 3D walk-through, after a short confirmation. Wide screens: at the end of the
  // menu row, before the language picker; phones: beside the ☰ button, so it stays in sight.
  const is3d = /\/3d(\.html)?$/.test(location.pathname);
  if (!head.querySelector(".nav-3d")) {
    if (!document.getElementById("nav3d-css")) { const st = document.createElement("style"); st.id = "nav3d-css"; st.textContent = `
.site a.nav-3d, .site .site-links a.nav-3d { display: inline-flex; align-items: center; gap: 7px; font: 600 13.5px/1 var(--sans); color: #93c5fd; background: rgba(96, 165, 250, 0.16); box-shadow: inset 0 0 0 1.5px rgba(147, 197, 253, 0.55); border-radius: 999px; padding: 8px 13px; text-decoration: none; white-space: nowrap; margin-left: 6px; }
.site a.nav-3d:hover, .site a.nav-3d:focus-visible, .site .site-links a.nav-3d:hover { color: #0b0f18; background: #93c5fd; box-shadow: none; }
.site a.nav-3d.here, .site .site-links a.nav-3d.here { color: #0b0f18; background: #93c5fd; box-shadow: none; }
:root[data-theme="light"] .site a.nav-3d, :root[data-theme="light"] .site .site-links a.nav-3d { color: var(--accent); background: color-mix(in srgb, var(--accent) 12%, transparent); box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--accent) 55%, transparent); }
:root[data-theme="light"] .site a.nav-3d:hover, :root[data-theme="light"] .site .site-links a.nav-3d:hover, :root[data-theme="light"] .site a.nav-3d.here, :root[data-theme="light"] .site .site-links a.nav-3d.here { color: var(--paper); background: var(--accent); }
.site a.nav-3d svg { flex: none; }
.site > a.nav-3d { margin-left: auto; margin-right: 8px; padding: 6px 11px; font-size: 13.5px; flex: none; }
.site > a.nav-3d .n3l { display: none; } .site > a.nav-3d::after { content: "3D"; }
@media (min-width: 861px) and (max-width: 1140px) { .site .site-links a.nav-3d { padding-inline: 11px; } }
@media (max-width: 1240px) and (min-width: 861px) { .site .site-links a.nav-3d .n3l { display: none; } .site .site-links a.nav-3d::after { content: "3D"; } }
[dir="rtl"] .site .site-links a.nav-3d { margin-left: 0; margin-right: 6px; }
dialog.ask3d { max-width: min(440px, calc(100vw - 32px)); border: 1px solid var(--line); border-radius: 16px; padding: 22px 24px 20px; background: var(--card); color: var(--ink); box-shadow: 0 24px 60px -12px rgba(0,0,0,.45); }
dialog.ask3d::backdrop { background: rgba(8, 12, 22, .55); backdrop-filter: blur(3px); }
dialog.ask3d h2 { font: 600 22px/1.25 var(--display, serif); margin: 0 0 10px; }
dialog.ask3d p { font: 400 15.5px/1.55 var(--sans); color: var(--soft); margin: 0 0 18px; }
dialog.ask3d .ask3d-btns { display: flex; gap: 10px; justify-content: flex-end; flex-wrap: wrap; }
dialog.ask3d .ask3d-btns > * { font: 600 14.5px/1 var(--sans); border-radius: 10px; padding: 11px 16px; cursor: pointer; text-decoration: none; }
dialog.ask3d .ask3d-stay { background: transparent; color: var(--ink); border: 1px solid var(--line); }
dialog.ask3d .ask3d-go { background: var(--accent); color: var(--paper); border: 0; }`; document.head.appendChild(st); }
    const a = document.createElement("a"); a.href = "3d.html"; a.className = "nav-3d"; a.dataset.keepLang = "";
    a.setAttribute("aria-label", WT.ui("nav_3d", "3D lessons")); a.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 2.8 20.5 7.5v9L12 21.2 3.5 16.5v-9Z M3.5 7.5 12 12.2l8.5-4.7 M12 12.2v9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg><span class="n3l" data-i18n="nav_3d">${WT.ui("nav_3d", "3D lessons")}</span>`;
    if (is3d) { a.classList.add("here"); a.setAttribute("aria-current", "page"); }
    const wide3 = window.matchMedia("(min-width: 861px)"), burger3 = head.querySelector(".site-burger");
    const place3 = () => { if (wide3.matches || !burger3) { if (a.parentElement !== sl) sl.insertBefore(a, sl.querySelector(".gh")); } else if (a.parentElement !== head) head.insertBefore(a, burger3); };
    place3(); wide3.addEventListener("change", place3);
    a.addEventListener("click", (e) => {
      if (is3d || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
      e.preventDefault(); e.stopPropagation(); ask3d(a.href);
    });
  }
  // "Reactor Studio" button (every page): refined brushed-gold hairline pill matching nav-3d geometry on the right side of the top menu.
  const isStudio = /\/studio(\.html)?$/.test(location.pathname);
  if (sl && !head.querySelector(".nav-studio")) {
    if (!document.getElementById("navstudio-css")) { const st = document.createElement("style"); st.id = "navstudio-css"; st.textContent = `
.site .site-links a.nav-studio { display: inline-flex; align-items: center; gap: 7px; height: 34px; padding: 0 14px; font: 600 13.5px/1 var(--sans); letter-spacing: -0.01em; color: #0b0f18; background: #e8b84b; box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.28); border: 0; border-radius: 999px; text-decoration: none; white-space: nowrap; margin-left: 6px; transition: background .15s ease, transform .15s ease; }
.site .site-links a.nav-studio:hover, .site .site-links a.nav-studio:focus-visible, .site .site-links a.nav-studio.here { color: #0b0f18; background: #f2c962; transform: translateY(-0.5px); }
:root[data-theme="light"] .site .site-links a.nav-studio { color: #ffffff; background: #b45309; box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.18); }
:root[data-theme="light"] .site .site-links a.nav-studio:hover, :root[data-theme="light"] .site .site-links a.nav-studio:focus-visible, :root[data-theme="light"] .site .site-links a.nav-studio.here { color: #ffffff; background: #92400e; }
.site .site-links a.nav-studio svg { flex: none; }
@media (max-width: 1240px) and (min-width: 861px) { .site .site-links a.nav-studio { padding: 0 11px; } }`; document.head.appendChild(st); }
    const s = document.createElement("a"); s.href = "studio.html"; s.className = "nav-studio";
    s.setAttribute("aria-label", "Reactor Studio");
    s.innerHTML = `<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.9"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.9"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.9"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" fill="currentColor"/></svg><span>Reactor Studio</span>`;
    if (isStudio) { s.classList.add("here"); s.setAttribute("aria-current", "page"); }
    sl.appendChild(s);
  }
  function ask3d(href) {
    let d = document.getElementById("ask3d");
    if (!d) {
      d = document.createElement("dialog"); d.id = "ask3d"; d.className = "ask3d"; d.setAttribute("aria-labelledby", "ask3d-h");
      d.innerHTML = `<h2 id="ask3d-h">${WT.ui("ask3d_h", "Enter the 3D lessons?")}</h2><p>${WT.ui("ask3d_p", "The 3D lessons tell the same story with scenes you can turn and play with. Every chapter is in 3D. Works best on a computer with a recent browser.")}</p>` +
        `<div class="ask3d-btns"><button type="button" class="ask3d-stay">${WT.ui("ask3d_stay", "Stay here")}</button><a class="ask3d-go" href="3d.html">${WT.ui("ask3d_go", "Enter 3D")} →</a></div>`;
      document.body.appendChild(d);
      d.querySelector(".ask3d-stay").addEventListener("click", () => d.close());
      d.addEventListener("click", (e) => { if (e.target === d) d.close(); });   // a click on the dimmed backdrop closes it
    }
    d.querySelector(".ask3d-go").href = href;
    if (typeof d.showModal === "function") { d.showModal(); d.querySelector(".ask3d-go").focus(); } else location.href = href;
  }
  // cross-page menus: "The Physics" and "More topics" open a chapter list on every page, like the
  // current page's own menu (filled by kit.js). Wide screens: a button and a list; phones keep the plain link in the ☰ menu.
  const MENUS = { "./": [["structure",0,"Structure"],["xsec",0,"Cross section"],["binding",0,"Binding"],["landscape",0,"Landscape"],["neutrons",0,"Why neutrons"],["omp",0,"Optical model"],["direct",0,"Direct reactions"],["preeq",1,"Pre-equilibrium"],["compound",1,"Compound nucleus"],["decay",1,"Decay"],["gamma",2,"Photons"],["cascade",1,"Cascade"],["fission",1,"Fission"],["fisout",1,"Fission neutrons"],["products",1,"Fission products"],["resonance",2,"Resonances"],["tof",1,"Measuring peaks"],["measure",1,"Observables"],["slowing",1,"Slowing down"],["layers",2,"Layers"],["#expert","xp_kicker","Part two · Expert","xp_h","Into the weeds"],["hauser",3,"Hauser–Feshbach"],["optical",3,"Optical model, solved"],["densities",3,"Level densities"],["strength",3,"Photon strength"],["exciton",3,"Exciton model"],["averages",3,"Resonances to averages"],["#reactor","pl_part_k","Part three · Reactor data","pl_h1","From measurement to reactor"],["pipeline",1,"Pipeline"],["workflow",2,"Standard workflow"],["light",2,"Light nuclei"],["resonances",2,"Resolved, unresolved"],["emulator",2,"Emulators"]],
    "topics.html": [["#part-radiation","tp_p1_k","Part one","tp_p1_h","Radiation"],["halflife",0,"Half-life"],["rays",0,"Radiation"],["dose",0,"Dose"],["everyday",0,"Everyday"],["chains",1,"Decay chains"],["waste",1,"Spent fuel"],["spentfuel",2,"Nuclide by nuclide"],["#part-reactor","tp_p2_k","Part two","tp_p2_h","Inside a reactor"],["fuelcycle",0,"Fuel cycle"],["reactor",0,"Reactor"],["economy",1,"Neutron economy"],["spectrum",1,"Fast vs thermal"],["breeding",1,"Breeding"],["burnup",1,"Burnup"],["afterheat",0,"Afterheat"],["#part-types","tp_p3_k","Part three","tp_p5_h","Kinds of reactor"],["rwater",0,"Water reactors"],["rgas",1,"Gas reactors"],["rfast",2,"Fast reactors"],["rother",2,"Salt and others"],["rcompare",1,"Compared"],["sandbox",2,"Build a reactor"],["#part-control","tp_p4_k","Part four","tp_p3_h","Stability and control"],["critical",1,"Criticality"],["kcalc",2,"Computing k"],["doppler",1,"Doppler"],["feedback",2,"Feedback"],["xenon",2,"Xenon"],["diffusion",2,"Critical size"],["kinetics",3,"Kinetics"],["transport",3,"Monte Carlo"],["accidents",2,"Accidents"],["#part-fusion","tp_p5_k","Part five","fu_h","Joining light nuclei"],["fusion",0,"Fusion"],["gamow",1,"Gamow peak"],["tokamak",2,"Confinement"],["blanket",3,"Blanket"],["#part-stars","tp_p6_k","Part six","tp_p6_h","In the stars"],["stars",1,"Stars"],["#part-weapons","tp_p7_k","Part seven","tp_p7_h","Nuclear weapons: history and control"],["nwhist",0,"Discovery to Trinity"],["nwcities",0,"Hiroshima, Nagasaki"],["nwrace",1,"Arms race, treaties"],["nwverify",1,"Verification"],["nwdata",0,"Reactors vs weapons"]] };
  const LVN = ["Intro", "Intermediate", "Advanced", "Expert"];
  if (sl) sl.querySelectorAll('a[href="./"], a[href="topics.html"]').forEach((a) => {
    const page = a.getAttribute("href"), items = MENUS[page]; if (!items) return;
    let n = 0;
    const lis = items.map((it) => {
      if (it[0][0] === "#") return `<li class="toc-part"><span>${WT.ui(it[1], it[2])}</span>${WT.ui(it[3], it[4])}</li>`;
      const [id, lv, en] = it, t = (WT.L && WT.L.ch && WT.L.ch[id] && WT.L.ch[id].short) || WT.ui("in_s_" + id, en); n++;
      return `<li><a href="${page}#${id}" data-keep-lang><i class="l${lv}"></i><span class="n">${n}</span><span class="t">${t}</span><span class="lvl l${lv}">${WT.ui("lvl" + lv, LVN[lv])}</span></a></li>`;
    }).join("");
    const w = document.createElement("div"); w.className = "chap chap-x";
    a.replaceWith(w); w.appendChild(a);
    // the label is the link itself (it must be clickable); the list opens on hover or focus (CSS)
    a.classList.add("toc-menu"); a.innerHTML = `<span data-i18n="${a.dataset.i18n}">${a.innerHTML}</span><span class="caret" aria-hidden="true">▾</span>`; delete a.dataset.i18n;
    w.insertAdjacentHTML("beforeend", `<ol>${lis}</ol>`);
  });
  // "Data" dropdown menu (every page): groups 8k Explorer (data.html), Monte Carlo Explorer (mc.html), and Comparisons (scoreboard.html) under Data
  if (sl) {
    const dataLink = sl.querySelector('a[href^="data.html"]');
    const boardLink = sl.querySelector('a[href^="scoreboard.html"]');
    if (dataLink) {
      const onData = /\/data(\.html)?$/.test(location.pathname);
      const onMc = /\/mc(\.html)?$/.test(location.pathname);
      const onBoard = /\/scoreboard(\.html)?$/.test(location.pathname);
      const onStudio = /\/studio(\.html)?$/.test(location.pathname);
      const w = document.createElement("div"); w.className = "chap chap-x chap-data";
      dataLink.replaceWith(w); w.appendChild(dataLink);
      if (boardLink) boardLink.remove();
      dataLink.classList.add("toc-menu");
      if (onData || onMc || onBoard || onStudio) { dataLink.classList.add("here"); dataLink.setAttribute("aria-current", "page"); }
      delete dataLink.dataset.i18n;
      dataLink.innerHTML = `<span>Data</span><span class="caret" aria-hidden="true">▾</span>`;
      w.insertAdjacentHTML("beforeend", `<ol>` +
        `<li><a href="data.html" data-keep-lang${onData ? ' class="here" aria-current="page"' : ''}><span class="t" data-i18n="nav_data">${WT.ui("nav_data", "8k Explorer")}</span></a></li>` +
        `<li><a href="mc.html" data-keep-lang${onMc ? ' class="here" aria-current="page"' : ''}><span class="t">Monte Carlo Explorer</span></a></li>` +
        `<li><a href="studio.html"${onStudio ? ' class="here" aria-current="page"' : ''}><span class="t">Reactor Studio</span></a></li>` +
        `<li><a href="scoreboard.html" data-keep-lang${onBoard ? ' class="here" aria-current="page"' : ''}><span class="t" data-i18n="nav_board">${WT.ui("nav_board", "Comparisons")}</span></a></li>` +
        `</ol>`);
    }
  }
  // opening one menu closes the others (capture phase, before each button's own handler)
  head.addEventListener("click", (e) => { const b = e.target.closest(".toc-menu"); if (b) head.querySelectorAll(".chap.open").forEach((c) => { if (!c.contains(b)) { c.classList.remove("open"); const m = c.querySelector(".toc-menu"); m && m.setAttribute("aria-expanded", "false"); } }); }, true);
  if (WT.tl) {
    head.querySelectorAll("[data-i18n]").forEach((el) => { const t = WT.L.ui[el.dataset.i18n]; if (t != null) el.innerHTML = t; });
    document.querySelectorAll("[data-i18n-aria]").forEach((el) => { const t = WT.L.ui[el.dataset.i18nAria]; if (t != null) el.setAttribute("aria-label", t); });
    WT.keepLang();
  }
  // index.html & topics.html: place the page's own chapter menu inside .site-links at the exact same slot
  // it occupies on every other page, so the top bar never shifts horizontally between pages.
  { const own = head.querySelector(".chap:not(.chap-x)"), wide = window.matchMedia("(min-width: 861px)");
    if (own && sl) {
      const btn = own.querySelector(".toc-menu");
      if (btn && !btn.querySelector(".caret")) {
        const sp = btn.querySelector("[data-i18n]");
        if (sp) btn.innerHTML = `${sp.outerHTML}<span class="caret" aria-hidden="true">▾</span>`;
      }
      if (own.querySelector('[data-i18n="nav_physics"]')) {
        const place = () => { if (wide.matches) { sl.insertBefore(own, sl.firstChild); } else if (own.parentElement !== head) head.insertBefore(own, sl); };
        place(); wide.addEventListener("change", place);
      } else if (own.querySelector('[data-i18n="nav_topics"]')) {
        const place = () => { if (wide.matches) { const b = sl.querySelector(".chap-data") || sl.querySelector('a[href^="data.html"]'); sl.insertBefore(own, b ? b.nextSibling : sl.querySelector(".gh")); } else if (own.parentElement !== head) head.insertBefore(own, sl); };
        place(); wide.addEventListener("change", place);
      }
    } }
  // icons beside the top menu entries (not GitHub, which has its logo): drawn in the text colour, 16 px.
  // The label moves into its own span (keeping data-i18n), so a later translation pass does not wipe the icon.
  { const P = 'fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"';
    const ICO = {
      "./": `<ellipse cx="12" cy="12" rx="9.5" ry="3.8" ${P}/><ellipse cx="12" cy="12" rx="9.5" ry="3.8" transform="rotate(60 12 12)" ${P}/><ellipse cx="12" cy="12" rx="9.5" ry="3.8" transform="rotate(120 12 12)" ${P}/><circle cx="12" cy="12" r="1.8" fill="currentColor"/>`,
      "data.html": `<rect x="3" y="15" width="5" height="5" rx="1" ${P}/><rect x="9.5" y="15" width="5" height="5" rx="1" ${P}/><rect x="9.5" y="8.5" width="5" height="5" rx="1" ${P}/><rect x="16" y="8.5" width="5" height="5" rx="1" ${P}/><rect x="16" y="2" width="5" height="5" rx="1" ${P}/>`,
      "scoreboard.html": `<path d="M3 21h18" ${P}/><rect x="5" y="11" width="3.5" height="7" rx="1" ${P}/><rect x="10.25" y="5" width="3.5" height="13" rx="1" ${P}/><rect x="15.5" y="8.5" width="3.5" height="9.5" rx="1" ${P}/>`,
      "topics.html": `<path d="M12 6.5C10 5 7 4.5 3 4.8v13.4c4-.3 7 .2 9 1.8 2-1.6 5-2.1 9-1.8V4.8c-4-.3-7 .2-9 1.7Z" ${P}/><path d="M12 6.5V20" ${P}/>`,
      "instructors.html": `<path d="M2 9l10-5 10 5-10 5Z" ${P}/><path d="M6 11v5c1.7 1.6 3.8 2.4 6 2.4s4.3-.8 6-2.4v-5" ${P}/><path d="M22 9v6" ${P}/>`,
      "about.html": `<circle cx="12" cy="8" r="4" ${P}/><path d="M4 21c.8-4.2 4-6.5 8-6.5s7.2 2.3 8 6.5" ${P}/>`,
    };
    head.querySelectorAll(".site-links > a:not(.gh), .chap > .toc-menu").forEach((a) => {
      if (a.querySelector(".nav-ico")) return;
      const key = (a.getAttribute("href") || "").split(/[?#]/)[0] || "./";
      const topics = a.dataset.i18n === "nav_topics" || a.querySelector('[data-i18n="nav_topics"]');
      const physics = a.dataset.i18n === "nav_physics" || a.querySelector('[data-i18n="nav_physics"]');
      const svg = topics ? ICO["topics.html"] : physics ? ICO["./"] : ICO[key];
      if (!svg) return;
      if (a.dataset.i18n) { const sp = document.createElement("span"); sp.dataset.i18n = a.dataset.i18n; sp.innerHTML = a.innerHTML; a.textContent = ""; a.appendChild(sp); delete a.dataset.i18n; }
      a.insertAdjacentHTML("afterbegin", `<svg class="nav-ico" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">${svg}</svg>`);
    }); }
  // language picker
  const links = head.querySelector(".site-links");
  links.appendChild(WT.langSwitch());
  // global Light (default) / Dark mode toggle across every page
  { const TKEY = "incognita_theme_v1";
    const getTheme = () => { try { return localStorage.getItem(TKEY) === "dark" ? "dark" : "light"; } catch { return "light"; } };
    const applyTheme = (t, persist) => {
      const th = t === "dark" ? "dark" : "light";
      document.documentElement.setAttribute("data-theme", th);
      if (persist) { try { localStorage.setItem(TKEY, th); } catch {} }
      const tb = head.querySelector(".nav-theme");
      if (tb) {
        tb.innerHTML = th === "dark" ? "&#9728;" : "&#9790;";
        tb.title = th === "dark" ? "Switch to Light mode" : "Switch to Dark mode";
        tb.setAttribute("aria-label", tb.title);
      }
      window.dispatchEvent(new CustomEvent("incognita-theme-change", { detail: { theme: th } }));
    };
    if (!document.getElementById("navtheme-css")) {
      const st = document.createElement("style"); st.id = "navtheme-css";
      st.textContent = `
.site .site-links button.nav-theme { display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.18); background: rgba(255,255,255,0.06); color: #e2e8f0; font-size: 14px; line-height: 1; cursor: pointer; margin-left: 6px; padding: 0; transition: background .15s ease, color .15s ease, border-color .15s ease; }
.site .site-links button.nav-theme:hover { background: rgba(255,255,255,0.15); color: #ffffff; }
:root[data-theme="light"] .site .site-links button.nav-theme { border-color: var(--line, #cbd5e1); background: rgba(15,23,42,0.05); color: #334155; }
:root[data-theme="light"] .site .site-links button.nav-theme:hover { background: rgba(15,23,42,0.11); color: #0f172a; }`;
      document.head.appendChild(st);
    }
    const tb = document.createElement("button"); tb.type = "button"; tb.className = "nav-theme";
    tb.addEventListener("click", (e) => { e.stopPropagation(); applyTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark", true); });
    links.appendChild(tb);
    applyTheme(getTheme(), false);
  }
  // phones: the page links open from a menu button; any open menu closes on Escape or a click elsewhere
  const burger = head.querySelector(".site-burger");
  const close = () => { head.classList.remove("menu-open"); burger && burger.setAttribute("aria-expanded", "false"); head.querySelectorAll(".chap").forEach((c) => { c.classList.remove("open"); const m = c.querySelector(".toc-menu"); m && m.setAttribute("aria-expanded", "false"); }); };
  if (burger) burger.addEventListener("click", (e) => { e.stopPropagation(); head.querySelectorAll(".chap").forEach((c) => c.classList.remove("open")); const o = head.classList.toggle("menu-open"); burger.setAttribute("aria-expanded", String(o)); });
  document.addEventListener("click", (e) => { if (!head.contains(e.target)) close(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  links.addEventListener("click", (e) => { if (e.target.closest("a")) close(); });
})();
