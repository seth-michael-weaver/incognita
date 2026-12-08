# Comparison page data

The numbers behind the [comparison page](../../scoreboard.html) (page version 4, updated 8 December 2026), so that anyone can
check them. The page has five parts. Only part 4 (the INCOGNITA engine against other reaction codes) can be recomputed
from the files in this folder, down to the 95 % intervals; for the others this folder gives the numbers and says where
they come from (see [What is not here](#what-is-not-here)).

| Page part | What it shows | Where the numbers come from |
|---|---|---|
| 1. Criticality: 162 benchmark reactors | χ² per case for four libraries | `scoreboard_v4.json`, drawn by `make_sb4.py` |
| 2. By kind of reactor | the same score in eleven groups | `scoreboard_v4.json` |
| 3. Cross sections | TERRA against four evaluated libraries, split of measured points | `../../js/terra2-data.js` (as of 24 November 2026) |
| 4. Reaction engine | engine against four other codes, 46 / 20 / 0 / 14 | `cells.csv` (engine rows), `../../js/scoreboard-data.js`; recomputable with `recompute.py` |
| 6. Two fast spheres | the released library (LFX186) on Godiva and Jezebel, against ENDF/B-VIII.1; Flattop-Pu and Flattop-25 are held out for blind testing and not shown | the table in `../../scoreboard.html` |

- **Criticality board (parts 1–2).** 162 critical assemblies from the ICSBEP handbook (the project's development set: 71 benchmarks
  used to tune it, plus 91 more on which it was later checked and improved), scored by χ² per case: for each
  benchmark (calculated k − measured k)² divided by the benchmark's stated uncertainty squared plus the Monte Carlo uncertainty
  squared, averaged over the 162. A library that matched every experiment within its uncertainty would score about 1. Scored
  on 8 December 2026 in one pre-registered look (card K16MEGA: 4 fresh random seeds per benchmark, 1,620 OpenMC runs), and
  checked independently from the raw runs. Development library (not released) 1.505; ENDF/B-VIII.1 1.627; JEFF-4.0 1.763;
  JENDL-5 2.562 (totals 243.80, 263.53, 285.55, 415.05). Split: on the first 71 the development library scores 78.15 against
  VIII.1's 85.28, on the other 91 it scores 165.65 against 178.25. This is an in-sample development comparison: the candidate was
  built while watching these benchmarks. A library is released only after it passes a blind test on benchmarks kept out of
  development. The released library (LFX186) has not been run on this board, so the page no longer shows it.
  One benchmark, HEU-MET-FAST-004 case 1, has no uncertainty in the source table (`uncertainties.csv` of the benchmark
  models); every library is scored with 300 pcm for it, the median of its family. With a zero uncertainty it would dominate the
  board: the development library lands +123 pcm from it, ENDF/B-VIII.1 +34 pcm. Per family, see
  [Criticality by family](#criticality-by-family).
- **Both parts of the board (under the headline).** The same χ² per case on the 71 benchmarks the development library was
  tuned on (1.10; ENDF/B-VIII.1 1.20; JEFF-4.0 1.38) and on the 91 added to the board later (1.82; 1.96; 2.06). The 91 were
  also looked at during development, so neither part is a blind test.
- **Biggest gains over ENDF/B-VIII.1 (after the groups).** The five benchmarks with the largest drop in χ² from ENDF/B-VIII.1
  to the development library, chosen by that rule alone (HEU-MET-FAST-004 c1 at 300 pcm, as on the board). C − E in pcm,
  development library / ENDF/B-VIII.1, benchmark ±1σ: HEU-MET-INTER-006 c4 +120 / +259 (±80); PU-SOL-THERM-018 c1
  +561 / +1030 (±340); PU-SOL-THERM-018 c5 +256 / +714 (±300); HEU-MET-FAST-069 c2 −59 / −123 (±40); HEU-MET-FAST-069 c1
  −52 / −102 (±40). The marks on the page are C − E divided by the benchmark's uncertainty. The two PU-SOL-THERM-018 cases
  moved most with the plutonium-241 change, which was chosen while these benchmarks were being watched. The largest losses
  by the same measure are HEU-MET-FAST-032 c1 (+445 / +165 pcm, ±160) and HEU-MET-FAST-003 c12 (+670 / −67, ±300).
- Two fast spheres (page part 6): released library LFX186, C − E = −25 pcm (Godiva) and +8 pcm (Jezebel), mean of three
  production runs on 26 November 2026 (about ±22 pcm statistical); ENDF/B-VIII.1 +7 and −47 pcm (unchanged from the earlier page).
  Flattop-Pu and Flattop-25 were removed from the page: they belong to the held-out test sets.
- **Engine board (part 4).** Scored with the current production engine `engine-20261121-1` (promoted 21 November 2026)
  on 1 December 2026, with the same measurement rows, defect ledger (as of 23 October 2026), rivals and rules as before;
  only the engine's own values changed. Its TALYS rival is the TALYS-2.24 program at default input (stored runs, scored
  23 October 2026); the project's port of TALYS-2, the TALYS rival before that date, is still listed as `TALYS-port` but
  not counted. Counted: 46 WIN / 20 TIE / 0 LOSS, 14 N/A. On the previous engine (`engine-20261022-3`, 23 October 2026)
  the board was 47 / 19 / 0 / 14; the one verdict that moved is surrogate fission (`SURR fission_SELECT`, 6 nuclei)
  against TALYS-2.24, from WIN to TIE.
- **Cross sections (part 3).** As of 24 November 2026: 2,674 comparisons (each one nuclide, one reaction and one energy
  band), 2,819,664 measured points. Share of points where TERRA is closer / about equal (within 5 %) / further, as the
  page rounds them: ENDF/B-VIII.1 42 / 27 / 31 %, JEFF-4.0 50 / 18 / 33 %, JENDL-5 47 / 17 / 36 %, TENDL-2025 58 / 11 / 31 %. Average χ² per point on the same comparisons (TERRA against the library, lower is better):
  ENDF/B-VIII.1 53.0 against 60.6, JEFF-4.0 52.8 against 68.9, JENDL-5 52.3 against 61.1, TENDL-2025 48.1 against 72.2.
- **Older TERRA cell board (in `cells.csv`, not on the page).** Product R072w, 11 October 2026, on an older engine.
  Counted: 217 WIN / 108 TIE / 1 LOSS, 28 N/A. It was on the page until 20 November 2026 and is kept here as it was
  scored.

These are **development comparisons**. The engine's global rules were chosen while watching these same comparisons,
TERRA is scored in-sample except where a row says otherwise, and the criticality candidate was built while watching
its benchmarks. None of these boards is an independent test.

The measurements were curated by this project: of the 6,425 measurement rows in `d_rows.csv.gz`, 985 are not scored
(776 excluded by the project's curation register, 143 for documented defects, 66 MACS labels that are estimates), and
each capture row is a trust-weighted consensus of the EXFOR datasets in its energy bin (502 dataset entries
down-weighted, 221 excluded; see `measurements.csv.gz`).

**Check of 2026-11-06.** The REACTION-code check applied that day to the open benchmark's rows
(`incognita/bench/reaction_check.py`: no partial-state products, no sums with another target or process, no SF9 DERIV)
also flags 29 of the 5,332 scored rows here (Br-81, Au-197, Pt-192, Pb-208 (n,2n); Ba-138, Fe-58, Ni-58 (n,α); As-75,
Ni-58, Ni-61, Ba-138 (n,p); all at 13-15 MeV). Excluding them moved no verdict and no count on the board of that time (47 WIN / 19 TIE /
0 LOSS / 14 N/A, engine-20261022-3); the largest change of a gap is 0.0009 dex. The files here are left as scored; none of the capture
datasets excluded by the curation review of the same day is used by the board.

## Files

| File | Size | What it is |
|---|---|---|
| `cells.csv` | 67 kB | Every comparison: 140 engine cells (80 data-view cells + 60 MACS-band cells, five rivals; 80 of them counted on the board, 14 of those as N/A; the 20 empty-band cells are listed but not counted) and 354 TERRA cells (326 counted, 28 N/A). One row per (view, rival). |
| `d_pernuc.csv` | 197 kB | Data views: for each view, rival and nucleus, the weighted sums each score is built from. Enough to recompute every gap and interval. |
| `d_rows.csv.gz` | 447 kB | Data views: every measurement row (6,425), with our residual, each rival's residual, the weight, and whether the row is scored. `d_pernuc.csv` is built from these. |
| `k_pernuc.csv` | 22 kB | MACS bands: for each of 185 nuclides, our error and each rival's (dex), its Z band, and whether it is scored. |
| `measurements.csv.gz` | 119 kB | The EXFOR measurements each scored row rests on, by EXFOR entry and subentry, with energy, value, uncertainty and the curation decision. |
| `recompute.py` | 18 kB | Recomputes every engine cell from these files and checks the result against `cells.csv`; also counts the WINs that survive a correction for multiple comparisons. |
| `familywise.csv` | 12 kB | Written by `python3 recompute.py --familywise`: for each of the 66 counted, scored engine cells, its interval after a Bonferroni correction over 19 views and over 66 cells (bootstrap percentiles and a normal approximation), and whether a WIN rests on 10 or fewer nuclei (`small_n`) or has an interval ending within 0.005 dex of zero (`near_zero`). |
| `scoreboard_v4.json` | 2 kB | The numbers for page parts 1–2 (criticality scores by library and by family) and the engine counts drawn as squares in part 4. |
| `make_sb4.py` | 10 kB | Draws the charts of parts 1–2 and the squares of part 4 from `scoreboard_v4.json` into `../../scoreboard.html` (`python3 make_sb4.py`; it rewrites only the marked blocks). |
| `sb4_i18n.py` | 50 kB | The page's version-4 words in the 13 other languages of the site. |
| `apply_sb4_i18n.py` | 1 kB | Writes those words into `../../js/i18n/<language>-scoreboard.js` (`python3 apply_sb4_i18n.py`). |

The `.gz` files are gzip-compressed CSV; Python, R and spreadsheet tools read them directly, or run `gunzip`.

## Criticality by family

χ² per case on the 162 development benchmarks, 8 December 2026 (lower is better; `scoreboard_v4.json`). ENDF/B-VIII.1
and JEFF-4.0 are shown because they are the closest rivals; the page gives JENDL-5 only as a total. A group is **even** when
the development library and ENDF/B-VIII.1 differ by less than 0.1 per benchmark, or when both score below 1 (both already
within the experiments' uncertainty); otherwise it is ahead or behind ENDF/B-VIII.1. Two groups combine two ICSBEP
families: uranium-233 (5 fast metal + 1 intermediate solution) and highly enriched uranium, intermediate spectrum (3 metal +
7 compound).

| Group | Benchmarks | Development library (M16B) | ENDF/B-VIII.1 | JEFF-4.0 | On the page |
|---|---|---|---|---|---|
| Low-enriched uranium solutions | 2 | 0.20 | 2.60 | 2.04 | ahead |
| Highly enriched uranium, intermediate spectrum | 10 | 0.78 | 2.62 | 1.42 | ahead |
| Plutonium solutions | 19 | 0.87 | 1.68 | 1.31 | ahead |
| Uranium-233 systems | 6 | 0.42 | 0.67 | 1.64 | even (both below 1) |
| Plutonium metal, fast | 22 | 2.02 | 2.06 | 2.17 | even |
| Low-enriched uranium fuel lattices | 2 | 0.54 | 0.51 | 0.23 | even |
| Highly enriched uranium metal, fast | 49 | 1.24 | 1.20 | 1.81 | even |
| Mixed-oxide fuel lattices | 1 | 0.59 | 0.45 | 0.25 | even (one benchmark; all three within its uncertainty) |
| Intermediate-enriched uranium metal, fast | 7 | 1.68 | 1.47 | 2.25 | behind |
| Highly enriched uranium solutions | 20 | 1.54 | 1.23 | 1.67 | behind (4.1 of the 6.1 gap is the HEU-SOL-THERM-004 series, which every library misses by about 600–1500 pcm) |
| Mixed plutonium–uranium metal, fast | 24 | 2.80 | 2.31 | 1.94 | behind |

## Check it yourself

```bash
python3 recompute.py              # gaps and 95 % intervals from d_pernuc.csv and k_pernuc.csv
python3 recompute.py --rows       # first rebuild d_pernuc.csv from the per-row residuals in d_rows.csv.gz
python3 recompute.py --table      # print every engine cell
python3 recompute.py --familywise # also write familywise.csv and list the flagged WINs
```

It needs Python 3 and nothing else; with numpy installed the intervals come out the same as the board's. Our run
(Python 3.12, numpy 1.26, 1 December 2026) prints:

```
--rows: d_pernuc.csv rebuilt from d_rows.csv.gz: 1808 nucleus entries, same nuclei and order, max relative difference 1.0e-11
engine cells recomputed: 140 (20 of them empty MACS bands, not counted); counted on the board: WIN 46, TIE 20, LOSS 0, N/A 14
max |difference| vs cells.csv over gap, scores, CI ends: 4.6e-10 dex (tolerance 1e-08)
WIN after family-wise correction (Bonferroni over 19 views): 31 of 46  (bootstrap percentiles 0.1316-99.8684; normal approximation: 24 of 46)
WIN after family-wise correction (Bonferroni over 66 counted cells): 28 of 46  (bootstrap percentiles 0.0379-99.9621; normal approximation: 21 of 46)
WINs resting on 10 or fewer nuclei: 4; WINs whose 95 % interval ends within 0.005 dex of zero: 8
REPRODUCED
```

Every verdict, N/A reason, nucleus count, score, gap and interval end in `cells.csv` is reproduced within 1e-8 dex.
The remaining differences come from the files being written to 10–12 significant digits. The counted totals,
46 WIN / 20 TIE / 0 LOSS / 14 N/A, are the board's.

Without numpy the gaps are still exact, but the bootstrap uses Python's own random generator, so the interval ends
move slightly. In our run (same files, numpy hidden) the counted totals are unchanged and one listed, uncounted
verdict differs: `macs_Zge20` against `TALYS-port`, whose interval ends at −0.0014, which shows how close to zero
that interval is.

## The statistic

**Residual.** For a measurement row, a code's residual is `r = log10(code / measured)`, in dex. 0.01 dex is about 2.3 %.

**Weight.** Each row has weight `w = 1 / (0.1² + u²)`, where `u` is the row's measurement uncertainty in dex.

**Score of a code on a data view.** For each nucleus *i*, add up `S_i = Σ w r²` and `W_i = Σ w` over its scored
rows. The view's `agg` column then says how nuclei are combined:

- `rows`: `score = sqrt(Σ_i S_i / Σ_i W_i)`. Every row counts by its weight, so nuclei with many points weigh more.
- `nucw` (fission, MACS): `score = sqrt(mean_i (S_i / W_i))`. Every nucleus counts equally.

A row counts for a comparison only when both codes have a finite residual there, so both codes are always scored on
the same rows and nuclei.

**Score on a MACS band** (block K). For each nuclide, `err = log10(MACS_code(30 keV) / MACS_compiled)`. The score
is `sqrt(mean err²)` over the band's scored nuclides: the 104 whose compiled value is a measurement, not an estimate (97 against TALYS-2.24, which has no stored value for the other 7; Zr-95 is also left out, for a documented defect). The bands Z < 20 and Z ≥ 84 contain no such nuclide, so they are not comparisons: they are listed with `na_reason` = `empty band` and not counted (until 23 October 2026 they were counted as N/A).

**Gap.** `gap = score_ours − score_rival`. Negative means we are closer to the data.

**95 % interval.** This is a paired nucleus bootstrap. Resample the nuclei with replacement (2,000 times), recompute
both scores on each resample, and take the 2.5th and 97.5th percentiles of the gap. "Paired" means both codes are
scored on the same resample. The random seeds are 20261001 (data views) and 20261004 (MACS bands), using
numpy's `default_rng`, with nuclei in the order they appear in `d_pernuc.csv` (`order` column) and `k_pernuc.csv`.

**Verdict.**

- **WIN** if the interval's upper end is below 0.
- **LOSS** if its lower end is above 0.
- **TIE** otherwise.
- **N/A** (not counted), whatever the verdict above would be, when
  - the rival has no values for the view (`na_reason` = `rival gives no value`);
  - 5 or fewer nuclei can be scored (`too few nuclei`); or
  - the rival's score exceeds 1 dex, a factor of 10, which means its run failed rather than its physics
    (`rival run failed`).

  These cells keep their gap, interval and scores in `cells.csv`. The rule was tightened on 23 October 2026 (before:
  N/A only below 3 nuclei or without rival values); it moved five counted fission cells to N/A: `fission_SELECT`
  against CoH3 (WIN, 5 nuclei), TALYS-2.24 (TIE, 5) and YAHFC (TIE, 4); `SURR fission_SELECT` against CoH3 (WIN, 5)
  and YAHFC (WIN, 5 nuclei, YAHFC error 6.6 dex: rival run failed). The uncounted `fission_SELECT` against
  `TALYS-port` (TIE, 5) moved too.

The TERRA board keeps the rule it was scored with: N/A with 3 or fewer nuclei for the plain accuracy cells, fewer
than 5 for the series-aware and uncertainty-coverage cells (`na_reason` = `too few nuclei`).

A tie is not a win. Some comparisons reuse the same measurements (for example `n2n_step1` is a second scoring of the `thrA1_n2n` rows), so the 66 counted comparisons are not independent. The verdicts above, and the board's 46 WIN, are not corrected for multiple comparisons.

**Family-wise count.** `recompute.py` also reports how many WINs survive a Bonferroni correction at a 5 % family-wise
error rate. For m comparisons the interval runs from the 0.05/2m to the 1 − 0.05/2m percentile of the same 2,000
bootstrap gaps (same seeds); a WIN survives when that upper end is below 0. Two choices of m: the 19 distinct views
among the 66 counted cells (a view is one kind of measurement, scored against up to four rivals; 18 of them hold a
WIN, `np_FRESH_curated` only ties), and the 66 cells themselves. With 2,000 draws these tail percentiles rest on the
2nd to 4th most extreme draw, so they are coarse; a normal approximation, `z = −gap / ((ci_hi − ci_lo) / 3.92)`
against the Bonferroni critical value, is reported beside them. Result: over 19 views, 31 of the 46 WINs survive by
the bootstrap percentiles and 24 by the normal approximation (23 by both); over 66 cells, 28 and 21 (20 by both). The
board shows the range, 24–31. Percentile intervals from few nuclei tend to be too narrow (three of the WINs only the
bootstrap keeps rest on 8–10 nuclei), so the lower figure is the safer one. Per cell, see `familywise.csv`.

**WINs to read with care.** Eight WINs have an interval whose upper end is within 0.005 dex of zero: `capture_all` and
`macs_Zge20` against TALYS-2.24; `n2n_SELECT` and `n2n_SELECT_RL3` against the TENDL-style recipe (`R_T`);
`n2n_SELECT_RL3`, `n2n_step1` and `thrA1_n2n` against YAHFC; and `n2n_step1` against `R_T`. Four WINs rest on 10 or
fewer nuclei (the board marks them): `na_SELECT` against CoH3 (8), TALYS-2.24 (10) and `R_T` (10); `capture_FAR`
against CoH3 (9). Under the normal approximation none of these twelve cells survives either correction.

## The rivals (engine board)

All are class A: model calculations compared on equal terms. The engine is not scored against evaluated libraries,
which are fitted to the same measurements.

- **TALYS-2.24**: the TALYS program, version 2.24, at default input, from runs we made and stored earlier (no new
  runs were made for the board). The program is MIT-licensed. Its results were stored only on its 64-point energy
  grid (steps of about 17 %), and are read between those points by log-log interpolation. That matters only for
  (n,2n), which rises steeply above its threshold: there the four cells against TALYS-2.24 compare our own curves put
  through the same 64-point grid (`r_ours_talysgrid`), so both codes carry the same grid error. On the census grid
  instead (`r_ours` against the interpolated program) those four cells would be WINs (gaps −0.046 to −0.053), and
  most of that would be the program's grid, not physics; they are not counted that way. Capture, MACS and fission
  rows sit on grid points (no grid effect); for (n,p) and (n,α) the grid effect is 0.008–0.013 dex rms and moves
  no verdict, so those cells use `r_ours`. Coverage: every data view has all its nuclei except `macs_Zge20`
  (68 of 70); the MACS bands have 97 of 104 nuclides.
- **TALYS-port** (listed, not counted): TALYS-2 default input computed with this project's port of TALYS-2, the
  rival called "stock" on the board until 23 October 2026. On the same rows the port matches the program to
  ≤ 0.002 dex rms for capture, MACS and fission, and to 0.013–0.023 dex rms for (n,p) and (n,α) (part of which is
  the program's grid); its cells give the same verdicts as the program's, except the four (n,2n) cells, which the
  port, computed on the census grid, wins.
- **R_T** ("recipe R"): this project's reproduction, in its own engine, of the recipe TENDL uses for nuclei without
  fitted inputs. It is not the TENDL library.
- **CoH3** (3.6.1) and **YAHFC** (3.67): independent Hauser–Feshbach codes that we ran at their default input. Their
  authors did not tune them. By default YAHFC emits no alpha particles, so it has no (n,α) comparisons.

## Columns

### `cells.csv`

| Column | Meaning |
|---|---|
| `section` | `engine` (page part 4) or `terra` (the older TERRA cell board, not on the page since 20 November 2026) |
| `block` | Engine: `D` = data view, `K` = MACS band. TERRA: the family of the cell (accuracy, series-aware, uncertainty coverage, …) |
| `view` | The data view or band. For engine views, `SURR <view>` is the same view scored on rows from surrogate-reaction measurements |
| `rival` | The rival code or library |
| `n_nuclei`, `n_rows` | Nuclei and measurement rows scored in the cell |
| `score_ours`, `score_rival` | The two scores (dex; engine cells only) |
| `gap`, `ci_lo`, `ci_hi` | The gap and its 95 % interval |
| `verdict` | WIN / TIE / LOSS / N/A (after the N/A rule; see [The statistic](#the-statistic)) |
| `counted_on_board` | Engine: the K126 bands are a second label set; restricted to measured values it holds the same nuclides as K185, so they are listed but not counted; `TALYS-port` cells and empty MACS bands are listed but not counted; counted N/A cells are counted as N/A. TERRA: N/A cells are not counted |
| `scoring` | in-sample, or leave-one-series-out (TERRA refitted without the series being judged; libraries stay in-sample). On the TERRA board 32 counted cells are leave-one-series-out: 28 uncertainty-coverage cells and the 4 `THX I_g` (capture resonance integral) cells. The 8 `THX sigma_th` cells keep "[LEO-series]" in their names but have been scored in-sample (TERRA's shipped estimator on all series, as the libraries are) since 8 October 2026 |
| `ours_residual` | Engine: which of our columns the cell uses: `r_ours`, `r_ours_talysgrid` (the four (n,2n) cells against TALYS-2.24) or `err_ours` (MACS bands) |
| `na_reason` | Why a cell is N/A: `rival gives no value`, `too few nuclei`, `rival run failed` or `empty band` (a MACS band with no scored nuclide; not counted); empty when the cell is scored |

TERRA cells hold the gap and interval exactly as the TERRA board recorded them. What the gap measures depends on the
family:

| Family | Statistic | Unit |
|---|---|---|
| accuracy | RMS of log10 residuals | dex |
| `SA` (series-aware) | Nucleus-mean χ² with extra per-series scatter | — |
| `COV-IS` | Interval score of the uncertainty bands | — |
| `COV-CE` | Coverage error of the bands against their nominal 68 % / 95 % | — |

In every family, lower is better for TERRA, and the verdict rule is the same.

### `d_rows.csv.gz`

| Column | Meaning |
|---|---|
| `view` | The data view |
| `nucleus` | The target nucleus |
| `row` | The row's id in the view |
| `e_ev` | Incident neutron energy (eV). For `macs_Zge20`, the Maxwellian temperature kT (eV) |
| `agg` | How the view combines nuclei (see above) |
| `capture_bin` | Energy bin of a capture row (links to `measurements.csv.gz`) |
| `exfor_subentries` | The EXFOR subentry or subentries the row comes from (point views) |
| `label_log10` | The measured value the row is scored against: log10 of the cross section, in barns (`unit` = `b`, capture views) or millibarns (`mb`, others). Empty for `macs_Zge20` (see below) |
| `u_dex` | The row's uncertainty, in dex |
| `weight` | The row's weight, `1 / (0.1² + u_dex²)` |
| `status` | `scored` (counts in the view); `scored_surrogate` (counts in the `SURR` view); `excluded_curation` (excluded by the project's EXFOR curation register, `data/curation/` in the repository); `excluded_data_defect` (removed for a documented defect in the measurement); `excluded_estimated_label` (MACS label that is an estimate, not a measurement) |
| `r_ours`, `r_TALYS-2.24`, `r_TALYS-port`, `r_R_T`, `r_CoH3`, `r_YAHFC` | The residuals, in dex. Empty where a code has no value |
| `r_ours_talysgrid` | Our residual with our curve sampled on the TALYS program's 64-point grid and interpolated the same way as the program's; used only for the (n,2n) cells against TALYS-2.24 |

### `d_pernuc.csv`

| Column | Meaning |
|---|---|
| `view`, `rival`, `nucleus` | Which comparison and nucleus |
| `order` | The nucleus's position in the bootstrap |
| `agg` | How the view combines nuclei |
| `rows` | Rows counted for this nucleus |
| `W` | `Σ w` over those rows |
| `S_ours`, `S_rival` | `Σ w r²` for ours (from the cell's `ours_residual` column) and for the rival |
| `rms_ours`, `rms_rival` | The per-nucleus errors, `sqrt(S/W)`, in dex |

### `k_pernuc.csv`

| Column | Meaning |
|---|---|
| `nucleus`, `Z`, `A` | The nuclide |
| `z_band` | Its Z band |
| `in_K126` | Whether it is in the 126-nuclide label set |
| `in_scope` | Whether it is scored. It is not when its compiled value is an estimate or has a documented defect |
| `err_ours`, `err_TALYS-2.24`, `err_TALYS-port`, `err_R_T`, `err_CoH3`, `err_YAHFC` | `log10(code MACS / compiled MACS)` at kT = 30 keV, in dex |

### `measurements.csv.gz`

One line per EXFOR source of each scored row.

**Point views** ((n,2n), (n,p), (n,α), fission). Each row is one EXFOR point:

- `exfor_subentry`: where the point comes from.
- `value`: the measured cross section, in `unit`.
- `unc_dex`: its uncertainty, in dex.
- `decision`: `kept`.

**Capture views.** Each row is a consensus over every EXFOR dataset with data in that energy bin. The bin has one
line per dataset:

- `e_lo_ev`, `e_hi_ev`: the dataset's energy range in the bin.
- `n_points`: how many of its points fall in the bin.
- `value`: their mean cross section, in barns.
- `trust`: the curation weight, from 0 to 1.
- `decision`: one of the following.
  - `kept`.
  - `down-weighted`: the curation register lowered its trust.
  - `excluded`: removed for a documented defect. The consensus was recomputed without it.

The consensus weights each dataset by its trust and its uncertainty, with extra scatter added where datasets
disagree. The per-dataset uncertainties are not in this package, so `recompute.py --labels` can only compare each
label with a trust-weighted mean of its datasets. It reports how far apart the two are: they agree within 1e-6 dex
for 924 of 1,495 capture rows, and differ by up to 0.2 dex elsewhere.

EXFOR entries can be looked up at <https://www-nds.iaea.org/exfor/> by entry (5 characters) and subentry
(8 characters).

## What is not here

- **TERRA per-nucleus data.** Recomputing TERRA's cells would need per-point values derived from the evaluated
  libraries (ENDF/B-VIII.1, JEFF-4.0, JENDL-5, TENDL-2025). This repository does not redistribute evaluated-library
  values, so only the cells are given.
- **The compiled MACS values** that the `macs_Zge20` view and the K bands are scored against. They are not
  redistributed, as elsewhere in this repository. Their residuals and errors are given, and each nuclide's
  compiled source can be looked up by name. The `macs_Zge20` rows have no EXFOR identifier for the same reason.
- **The engine's sensitivity variants.** The census also scores two variants of how documented data defects are
  applied. Only the headline view, the one on the board, is published here.
- **The criticality runs.** The k values behind parts 1–2 (OpenMC runs of the 162 benchmark models with each library) stay in the project's development repository: the benchmark models come from the ICSBEP
  handbook, which is distributed by the OECD Nuclear Energy Agency under its own terms, and the runs depend on the
  evaluated libraries' processed files, which this repository does not redistribute. Only the scores are given, in
  `scoreboard_v4.json`. The 197 sealed benchmarks of the blind test are not named here, so that the test stays blind.
- **No independent validation measurements** are in this package. Every row is from the development set the board is
  scored on, and the criticality scores are from the development set too.

## Licence

Data files (`*.csv`, `*.csv.gz`, `scoreboard_v4.json`, this README) are licensed under CC BY 4.0; `recompute.py`,
`make_sb4.py`, `sb4_i18n.py` and `apply_sb4_i18n.py` are under Apache-2.0. See
`LICENSE-DATA` and `LICENSE` at the repository root. The measurement values and identifiers in
`measurements.csv.gz` and `d_rows.csv.gz` come from the EXFOR library (IAEA Nuclear Data Section and the NRDC
network), which the IAEA distributes under CC BY 4.0. Cite N. Otuka et al., Nucl. Data Sheets 120 (2014) 272,
alongside Incognita (`CITATION.cff`).
