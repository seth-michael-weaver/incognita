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
  // opening one menu closes the others (capture phase, before each button's own handler)
  head.addEventListener("click", (e) => { const b = e.target.closest(".toc-menu"); if (b) head.querySelectorAll(".chap.open").forEach((c) => { if (!c.contains(b)) { c.classList.remove("open"); const m = c.querySelector(".toc-menu"); m && m.setAttribute("aria-expanded", "false"); } }); }, true);
  if (WT.tl) {
    head.querySelectorAll("[data-i18n]").forEach((el) => { const t = WT.L.ui[el.dataset.i18n]; if (t != null) el.innerHTML = t; });
    document.querySelectorAll("[data-i18n-aria]").forEach((el) => { const t = WT.L.ui[el.dataset.i18nAria]; if (t != null) el.setAttribute("aria-label", t); });
    WT.keepLang();
  }
  // topics.html: its own menu sits where "More Nuclear Topics" sits on every other page (after Comparisons), so the
  // button doesn't jump when you arrive. Phones keep it beside the ☰ button.
  { const own = head.querySelector(".chap:not(.chap-x)"), wide = window.matchMedia("(min-width: 861px)");
    if (own && sl && own.querySelector('[data-i18n="nav_topics"]')) {
      const place = () => { if (wide.matches) { const b = sl.querySelector('a[href^="scoreboard.html"]'); sl.insertBefore(own, b ? b.nextSibling : sl.querySelector(".gh")); } else if (own.parentElement !== head) head.insertBefore(own, sl); };
      place(); wide.addEventListener("change", place);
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
  // phones: the page links open from a menu button; any open menu closes on Escape or a click elsewhere
  const burger = head.querySelector(".site-burger");
  const close = () => { head.classList.remove("menu-open"); burger && burger.setAttribute("aria-expanded", "false"); head.querySelectorAll(".chap").forEach((c) => { c.classList.remove("open"); const m = c.querySelector(".toc-menu"); m && m.setAttribute("aria-expanded", "false"); }); };
  if (burger) burger.addEventListener("click", (e) => { e.stopPropagation(); head.querySelectorAll(".chap").forEach((c) => c.classList.remove("open")); const o = head.classList.toggle("menu-open"); burger.setAttribute("aria-expanded", String(o)); });
  document.addEventListener("click", (e) => { if (!head.contains(e.target)) close(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  links.addEventListener("click", (e) => { if (e.target.closest("a")) close(); });
})();
