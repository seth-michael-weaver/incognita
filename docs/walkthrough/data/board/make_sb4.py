#!/usr/bin/env python3
"""Build the picture-first scoreboard charts (v4) from scoreboard_v4.json into ../../scoreboard.html.

Every number on the charts comes from scoreboard_v4.json. The charts are static HTML/CSS (no script needed); words carry
data-i18n keys (js/i18n/<lang>-scoreboard.js), numbers carry data-num so js/scoreboard.js-free pages still get the
decimal comma through the small inline script in scoreboard.html. Run: python3 make_sb4.py (rewrites the marked blocks).
"""
import json, re, html
from pathlib import Path

HERE = Path(__file__).resolve().parent
PAGE = HERE.parent.parent / "scoreboard.html"
D = json.load(open(HERE / "scoreboard_v4.json", encoding="utf-8"))


def num(v, d=3):
    return f'<span class="n" data-num>{v:.{d}f}</span>'


def t(key, en, tag="span", cls=""):
    c = f' class="{cls}"' if cls else ""
    return f'<{tag}{c} data-i18n="{key}">{html.escape(en)}</{tag}>'


REGION = {"usa": ("sb4_usa", "USA"), "eu": ("sb4_eu", "Europe"), "jp": ("sb4_jp", "Japan")}
FAM = {
    "lst": ("sb4_f_lst", "Low-enriched uranium solutions"),
    "pst": ("sb4_f_pst", "Plutonium solutions"),
    "pmf": ("sb4_f_pmf", "Plutonium metal, fast"),
    "lct": ("sb4_f_lct", "Low-enriched uranium fuel lattices"),
    "mct": ("sb4_f_mct", "Mixed-oxide fuel lattices"),
    "hmf": ("sb4_f_hmf", "Highly enriched uranium metal, fast"),
    "hst": ("sb4_f_hst", "Highly enriched uranium solutions"),
    "imf": ("sb4_f_imf", "Uranium, intermediate spectrum"),
    "u233": ("sb4_f_u233", "Uranium-233 systems"),
    "ieu": ("sb4_f_ieu", "Intermediate-enriched uranium metal, fast"),
    "hi": ("sb4_f_hi", "Highly enriched uranium, intermediate spectrum"),
    "mmf": ("sb4_f_mmf", "Mixed plutonium–uranium metal, fast"),
}
STATUS = {"ahead": ("sb4_ahead", "ahead", "✓"), "even": ("sb4_even", "even", "="), "behind": ("sb4_behind", "behind", "↓")}
NOTES = {
    "sb4_mct_note": "One benchmark; all three land within its uncertainty.",
    "sb4_hst_note": "Most of this gap is one benchmark series that every library misses by about 600–1500 pcm, likely a problem in the benchmark model.",
}


def hero():
    C = D["criticality"]
    libs = C["libs"]
    vmax = 3.0
    viii = next(l for l in libs if l["key"] == "viii")["chi2"]
    cand = next(l for l in libs if l["key"] == "cand")["chi2"]
    gain = round((1 - cand / viii) * 100)
    rows = []
    for l in libs:
        if l.get("role") == "candidate":
            name = f'<b>{l["name"]}</b> {t("sb4_lib_cand", "in development", cls="sub")}'
            cls = "is-cand"
        elif l.get("role") == "release":
            name = f'<b>{l["name"]}</b> {t("sb4_lib_rel", "current release", cls="sub")}'
            cls = "is-rel"
        else:
            k, en = REGION[l["region"]]
            name = f'<b>{l["name"]}</b> {t(k, en, cls="sub")}'
            cls = "is-rival"
        w = l["chi2"] / vmax * 100
        rows.append(
            f'<div class="sb4-hrow {cls}"><div class="sb4-hname">{name}</div>'
            f'<div class="sb4-htrack"><i class="sb4-hbar" style="width:{w:.2f}%"></i>'
            f'<span class="sb4-hval" style="left:{w:.2f}%">{num(l["chi2"])}</span></div></div>')
    perfect = D["floor"]["perfect"] / vmax * 100
    return (
        f'<div class="sb4-hero-card">'
        f'<div class="sb4-badge"><span class="sb4-badge-n"><span class="n" data-num>{gain}</span>&#8239;%</span>'
        f'{t("sb4_badge", "lower score (closer to experiment) than ENDF/B-VIII.1, the US reference library", cls="sb4-badge-t")}</div>'
        f'<div class="sb4-hchart" dir="ltr" role="img" aria-label="Criticality score per library: '
        + "; ".join(f'{l["name"]} {l["chi2"]:.3f}' for l in libs) +
        f'" style="--p:{perfect:.2f}%">'
        + "".join(rows) +
        f'<div class="sb4-haxis"><span style="left:0">0</span><span class="sb4-hp" style="left:{1/vmax*100:.2f}%">{t("sb4_perfect", "perfect ≈ 1")}</span>'
        f'<span style="left:{2/vmax*100:.2f}%"><span class="n" data-num>2.0</span></span></div></div>'
        f'<div class="sb4-chips">{t("sb4_chip1", "In development: not released", cls="chip")}'
        f'{t("sb4_chip2", "Built while watching these benchmarks: not a blind test", cls="chip")}'
        f'{t("sb4_chip3", "A library is released only after a blind test on benchmarks kept out of development", cls="chip chip-go")}</div>'
        f'</div>')


def fams():
    F = D["families"]
    out = []
    for f in F:
        k, en = FAM[f["key"]]
        sk, sen, ico = STATUS[f["status"]]
        vmax = max(f["ours"], f["viii"], f["jeff"]) * 1.18
        bars = ""
        for who, key, label in (("ours", "ours", "INCOGNITA"), ("viii", "viii", "ENDF/B-VIII.1"), ("jeff", "jeff", "JEFF-4.0")):
            v = f[key]
            bars += (f'<div class="sb4-fb sb4-fb-{who}" dir="ltr"><span class="sb4-fl">{label}</span>'
                     f'<span class="sb4-ft"><i style="width:{v / vmax * 100:.2f}%"></i></span>'
                     f'<span class="sb4-fv">{num(v, 2)}</span></div>')
        note = ""
        if f.get("note"):
            note = t(f["note"], NOTES[f["note"]], tag="p", cls="sb4-fnote")
        out.append(
            f'<figure class="sb4-fam sb4-st-{f["status"]}" aria-label="{en}: INCOGNITA {f["ours"]:.2f}, ENDF/B-VIII.1 {f["viii"]:.2f}, JEFF-4.0 {f["jeff"]:.2f}">'
            f'<figcaption><span class="sb4-ftitle" data-i18n="{k}">{html.escape(en)}</span>'
            f'<span class="sb4-pill"><span aria-hidden="true">{ico}</span> {t(sk, sen)}</span></figcaption>'
            f'<div class="sb4-fn">n = <span class="n">{f["n"]}</span></div>{bars}{note}</figure>')
    cnt = {s: sum(1 for f in F if f["status"] == s) for s in STATUS}
    dots = "".join(f'<i class="sb4-td sb4-st-{f["status"]}" title="{FAM[f["key"]][1]}"></i>' for f in F)
    tally = (f'<div class="sb4-tally"><div class="sb4-tdots" aria-hidden="true">{dots}</div>'
             f'<div class="sb4-tnums"><span class="sb4-st-ahead"><b class="n">{cnt["ahead"]}</b> {t("sb4_ahead", "ahead")}</span>'
             f'<span class="sb4-st-even"><b class="n">{cnt["even"]}</b> {t("sb4_even", "even")}</span>'
             f'<span class="sb4-st-behind"><b class="n">{cnt["behind"]}</b> {t("sb4_behind", "behind")}</span></div></div>')
    return tally + f'<div class="sb4-fams">{"".join(out)}</div>'


def floor():
    """Vertical ladder: chi2 axis from 0.8 (bottom) to 2.2 (top); labels de-overlapped."""
    lo, hi, H, PAD = 0.8, 2.2, 420, 30
    y = lambda v: PAD + (hi - v) / (hi - lo) * H
    C = {l["key"]: l for l in D["criticality"]["libs"]}
    marks = [
        ("rel", C["rel"]["chi2"], "INCOGNITA", ("sb4_lib_rel", "current release"), "rel"),
        ("jendl", C["jendl"]["chi2"], "JENDL-5", None, "rival"),
        ("jeff", C["jeff"]["chi2"], "JEFF-4.0", None, "rival"),
        ("viii", C["viii"]["chi2"], "ENDF/B-VIII.1", None, "rival"),
        ("cand", C["cand"]["chi2"], "INCOGNITA", ("sb4_lib_cand_s", "in development, today"), "cand"),
    ]
    # de-overlap label positions (min 30 px apart), keep order top->bottom
    ys = [y(v) for _, v, *_ in marks]
    ly = ys[:]
    for i in range(1, len(ly)):
        ly[i] = max(ly[i], ly[i - 1] + 30)
    over = ly[-1] - (y(1.12))
    if over > 0:
        for i in range(len(ly) - 1, -1, -1):
            ly[i] -= over
            if i and ly[i - 1] <= ly[i] - 30:
                break
    rows = []
    for (key, v, name, sub, cls), yy, lyy in zip(marks, ys, ly):
        s = f' {t(sub[0], sub[1], cls="sub")}' if sub else ""
        val = num(v, 3 if key != "pred" else 2)
        rows.append(f'<div class="sb4-lm sb4-lm-{cls}" style="top:{yy:.1f}px"></div>'
                    f'<div class="sb4-ll sb4-lm-{cls}" style="top:{lyy:.1f}px"><b>{name}</b>{s} <span class="v">{val}</span></div>'
                    f'<svg class="sb4-lk" style="top:{min(yy, lyy):.1f}px;height:{abs(lyy - yy) + 1:.1f}px" aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 24 {abs(lyy - yy) + 1:.1f}">'
                    f'<path d="M0 {0 if yy <= lyy else abs(lyy - yy):.1f} L24 {abs(lyy - yy) if yy <= lyy else 0:.1f}" /></svg>')
    band = f'<div class="sb4-lband" style="top:{y(D["floor"]["hi"]):.1f}px;height:{y(D["floor"]["lo"]) - y(D["floor"]["hi"]):.1f}px"><span>{t("sb4_floor_band", "a perfect library scores about 1")}</span></div>'
    ticks = "".join(f'<div class="sb4-ltick" style="top:{y(v):.1f}px"><span class="n" data-num>{v:.1f}</span></div>' for v in (1.0, 1.2, 1.4, 1.6, 1.8, 2.0, 2.2))
    aria = "; ".join(f"{m[2]} {m[1]:.2f}" for m in marks)
    return (f'<div class="sb4-ladder" dir="ltr" style="height:{H + 2 * PAD}px" role="img" aria-label="Score scale, lower is better: {aria}; perfect library about 1">'
            f'<div class="sb4-laxis"></div>{ticks}{band}{"".join(rows)}</div>')


def waffle():
    E = D["engine"]
    sq = (["win"] * E["win"]) + (["tie"] * E["tie"]) + (["loss"] * E["loss"]) + (["na"] * E["na"])
    cells = "".join(f'<i class="sb4-w-{s}"></i>' for s in sq)
    total = len(sq)
    leg = (f'<div class="sb4-wleg"><span class="sb4-w-win"><b class="n">{E["win"]}</b> {t("sb3_lg_eng_closer", "engine closer")}</span>'
           f'<span class="sb4-w-tie"><b class="n">{E["tie"]}</b> {t("sb3_lg_eng_tie", "too close to call")}</span>'
           f'<span class="sb4-w-loss"><b class="n">{E["loss"]}</b> {t("sb3_lg_eng_further", "other code closer")}</span>'
           f'<span class="sb4-w-na"><b class="n">{E["na"]}</b> {t("sb4_na", "not comparable")}</span></div>')
    return (f'<div class="sb4-waffle" dir="ltr" role="img" aria-label="{total} comparisons: {E["win"]} engine closer, {E["tie"]} too close to call, '
            f'{E["loss"]} other code closer, {E["na"]} not comparable">{cells}</div>{leg}')


def split():
    """Two small panels: the same score on the first 71 benchmarks and on the 91 added later."""
    lab = {"a": ("sb4_split_a", "71 benchmarks used to tune it"), "b": ("sb4_split_b", "91 benchmarks added later")}
    out = []
    for f in D["split"]:
        k, en = lab[f["key"]]
        vmax = max(f["ours"], f["viii"], f["jeff"]) * 1.18
        bars = ""
        for who, key, label in (("ours", "ours", "INCOGNITA"), ("viii", "viii", "ENDF/B-VIII.1"), ("jeff", "jeff", "JEFF-4.0")):
            v = f[key]
            bars += (f'<div class="sb4-fb sb4-fb-{who}" dir="ltr"><span class="sb4-fl">{label}</span>'
                     f'<span class="sb4-ft"><i style="width:{v / vmax * 100:.2f}%"></i></span>'
                     f'<span class="sb4-fv">{num(v, 2)}</span></div>')
        sk, sen, ico = STATUS["ahead"]
        out.append(
            f'<figure class="sb4-fam sb4-st-ahead" aria-label="{en}: INCOGNITA {f["ours"]:.2f}, ENDF/B-VIII.1 {f["viii"]:.2f}, JEFF-4.0 {f["jeff"]:.2f}">'
            f'<figcaption><span class="sb4-ftitle" data-i18n="{k}">{html.escape(en)}</span>'
            f'<span class="sb4-pill"><span aria-hidden="true">{ico}</span> {t(sk, sen)}</span></figcaption>{bars}</figure>')
    return (f'<h3 class="sb4-splith">{t("sb4_split_h", "Ahead on both parts of the board")}</h3>'
            f'<div class="sb4-fams sb4-split">{"".join(out)}</div>')


def gains():
    """Table: the five benchmarks with the largest chi2 improvement over ENDF/B-VIII.1; marks in units of sigma_E (scale +-4)."""
    G = D["gains"]["cases"]
    S = 4.0
    pos = lambda z: 50 + max(-S, min(S, z)) / (2 * S) * 100
    fmt = lambda v: ("+" if v > 0 else "−" if v < 0 else "") + str(abs(int(v)))
    rows = []
    for g in G:
        k, en = FAM[g["fam"]]
        zo, zv = g["ours"] / g["sE"], g["viii"] / g["sE"]
        rows.append(
            f'<tr><td><div class="sb-cell">{g["id"]}</div><div class="sb-gl" data-i18n="{k}">{html.escape(en)}</div></td>'
            f'<td class="r num">±{g["sE"]}</td><td class="r num">{fmt(g["ours"])}</td><td class="r num">{fmt(g["viii"])}</td>'
            f'<td class="sb-citd"><span class="sb-ci sb-kci" aria-hidden="true"><i class="z"></i>'
            f'<i class="bar" style="left:{pos(-1):.2f}%;width:{pos(1) - pos(-1):.2f}%"></i>'
            f'<i class="pt ref" style="left:{pos(zv):.2f}%"></i><i class="pt" style="left:{pos(zo):.2f}%"></i></span></td></tr>')
    head = (f'<thead><tr><th scope="col">{t("sb4_gain_th1", "Benchmark")}</th>'
            f'<th scope="col" class="r">{t("sb_k_th2", "Benchmark ±1σ")}</th>'
            f'<th scope="col" class="r">{t("sb_k_th4", "INCOGNITA C − E")}</th>'
            f'<th scope="col" class="r">{t("sb_k_th5", "VIII.1 C − E")}</th>'
            f'<th scope="col">−4σ · 0 · +4σ</th></tr></thead>')
    return (f'<div class="sb-scroll" tabindex="0" role="region" aria-labelledby="sb4-gain-h">'
            f'<table class="sb-table sb4-gains">{head}<tbody>{"".join(rows)}</tbody></table></div>')


BLOCKS = {"hero": hero, "split": split, "fams": fams, "gains": gains, "waffle": waffle}
s = PAGE.read_text(encoding="utf-8")
for k, fn in BLOCKS.items():
    pat = re.compile(rf"(<!--sb4:{k}-->).*?(<!--/sb4:{k}-->)", re.S)
    if not pat.search(s):
        raise SystemExit(f"marker sb4:{k} missing in {PAGE}")
    s = pat.sub(lambda m: m.group(1) + "\n" + fn() + "\n" + m.group(2), s)
PAGE.write_text(s, encoding="utf-8")
print("wrote", PAGE)
