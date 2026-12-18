# Module 2 -- Rendering Pipeline & 2D Primitives (reference repo)

Course: *Grafika Komputer / Computer Graphics* (`25MP7716G030`), S1 Informatika
semester 5. Companion to `../../Module2_EN.tex`.

**Rule:** the from-scratch rasteriser (`raster.mjs`) is **plain JavaScript,
run with Node** -- no framework, no `<canvas>`. The framebuffer is a
`Uint8ClampedArray`; the same functions drive a browser `<canvas>` via
`ctx.putImageData`. The **library** side (`web/`) is Three.js, and is the
GitHub Pages deliverable.

**Convention** (stated once in `raster.mjs`, never mixed): `y` is DOWN; a
pixel `(x,y)` is a point sample at `(x+0.5, y+0.5)`; triangle vertices are
passed so the total `edge(A,B,C) > 0`; "inside" = all three edge functions
`>= 0`, and the top-left rule decides the exactly-on-edge case.

## Quick start

```bash
cd Module2/Source            # in this repo the module's code/Module2 lives here
nvm use                      # Node version from .nvmrc (22.23.4)
npm ci                       # exact three from package-lock.json (the only package)
npm test                     # -> ALL CHECKS PASSED (27 ok, 0 fail)
npm run square               # the Fully Worked Example
npm run bug                  # diagnose-and-fix: shared-edge cracks/doubles
npm run plan                 # MY floor plan (myplan.json), from scratch -> out/plan_scratch.ppm
npm run bench                # forward vs backward on myplan.json
npm run serve                # http://127.0.0.1:4173/web/  (the Three.js viewer)
npm run png                  # out/*.ppm -> ../docs/img/*.png for Module2/README.md
```

The from-scratch side needs no package at all. The local server is `serve.mjs`
(Node built-ins only, since 1 Nov 2026; it replaced the `serve` package after
`npm audit` flagged its minimatch). It serves `Source/`, listens on 127.0.0.1
only, fails instead of switching port if 4173 is taken, and refuses paths that
leave `Source/`. `three` is loaded from a CDN in `web/index.html`, pinned to
0.160.0; the copy in `package.json` is only for reference.

## Unit table

| File | Job | Reproduces |
|---|---|---|
| `raster.mjs` | Framebuffer, `lineDDA`, `lineBresenham` (8 octants), `edge`, `triangle` (+ top-left rule), `barycentric`, `coverage`, PPM r/w | E1-E5, watertightness |
| `metrics.mjs` | `psnr`, global `ssim`, `pixelStats` | Step 4, Case Study diff |
| `plan.mjs` | load `pusaka_plan.json`; the single `worldToScreen` (y-flip); `renderPlan` | Case Study |
| `pusaka_plan.json` | committed Prambanan-style floor plan (metres, y-up) | Case Study input (fallback) |
| `draw_plan.mjs` | render the plan headless -> `out/plan_scratch.ppm` | Case Study step 2 |
| `draw_square.mjs` | Fully Worked Example: 6x6 square, outline / fill / coverage | Steps 1-4 |
| `triangle_gap_bug.mjs` | diagnose-and-fix: shared-edge cracks/doubles, coverage image, proof | Lab 2 |
| `bench.mjs` | forward (rasterise) vs backward (per-pixel) at zoom 1x / 10x | Lab 3 decision |
| `compare.mjs` | diff two rasters (PPM; PNG if `pngjs` installed): identical %, PSNR, SSIM, max\|diff\|, diff image | Step 4, Case Study |
| `tests.mjs` | every from-scratch check; `npm test` entry point | MASTER 11.2 |
| `web/index.html`, `web/viewer.mjs`, `web/cvd.css` | Three.js plan viewer + accessible legend + SVG deuteranopia/protanopia toggles + PPM export | Lab 3 deliverable |

## What `node tests.mjs` asserts

- **E2 / E3** -- `lineDDA` and `lineBresenham` on `(2,1)->(9,5)` both give
  `[(2,1),(3,2),(4,2),(5,3),(6,3),(7,4),(8,4),(9,5)]`; all 8 octants give the
  right length.
- **E4** -- `edge(A,B,C)=28` for `A(1,1) B(6,2) C(3,7)`; edge values at
  `(3,3)` are `(8,12,8)` (inside); `(5,5)` and `(1,4)` are outside.
- **E5** -- `barycentric` sums to 1; interpolating `10/20/40` at
  `(0.5,0.25,0.25)` gives `20`.
- **top-left rule** -- the 6x6 square split on `y=x`: `once=36, twice=0,
  gaps=0` with the rule; `twice=6` without it; `gaps=6` with `">0"`.
- **E1** -- the sample-centre rule lights exactly `(1,1),(2,1),(1,2),(2,2)`
  for a 2x2 rectangle at `(1,1)`.
- **plan** -- `worldToScreen` flips `y` exactly once and is invertible.
- **reference raster** -- `draw_square` fill is byte-identical to
  `ref/square_fill_ref.ppm` (regenerated on first run; commit it).

Added in this repo (27 checks in total, none of the 10 above loosened):

- **viewer modes (18 Dec)** -- the "Warna bervariasi" palette (`VARIED5`) keeps all 5 categories >= 20 apart
  under the page's CVD filters and Machado 2009 (my first palette failed: orange and teal 10.4 apart in
  grayscale); `myplan.json` has a height for every extruded category (statue 0.63 m) and every filled area
  is on the canvas and in the legend.

- **lines** -- the 8 reflections of `(0,0)->(9,4)` keep start, end, 8-connectivity and stay within 0.5 px;
  the 24-spoke asterisk reaches R +/- 1 px.
- **E1b, E4** -- the inclusive corner test lights a 3x3 block where the centre rule lights 2x2; the
  barycentric of P1 `(3,3)` is `(3/7, 2/7, 2/7)`.
- **triangle()** -- equals the independent integer reference on 1934 triangles and `ref/tri_ref.ppm` /
  `ref/tri_t8_ref.ppm`; `fillRule: "gpu"` matches the pixels WebGL drew; a reversed triangle fills the
  same pixels.
- **my plan** -- every point inside 800 x 600, all 5 legend categories used, the footprint fills exactly
  260 x 520 px once each.
- **legend** -- all 5 categories stay >= 20 apart under the page's CVD filters (red/green fails), and
  Machado et al. 2009 gives the same verdict.
- **export_png, serve.mjs** -- the PNG encoder round-trips; the server stays inside `Source/`, refuses
  traversal and listens on 127.0.0.1 only.

## Notes on fixes applied while verifying

- `triangle()`: the coverage helper passes a plain `{w,h}` object as the
  "framebuffer"; guarded the draw call with `typeof fb.set === "function"` so
  `coverage()` can run the same rasteriser without a real framebuffer.

## Added in this repo

| File | Job |
|---|---|
| `raster.mjs` (rewritten) | DDA from k (no drift); Bresenham with the E3 decision variable, octant-free; `triangle()` on 1/256-px fixed point so the top-left bias is exact (the starter's -1 bias dropped pixels whose edge value is 0.5), auto-flip winding, `fillRule: "module" \| "gpu"`; `triangleNaive()`; `fillRect()` with centre / corner / corner-inclusive sampling |
| `plan_common.mjs` | legend (viridis, labels, markers) and `makeWorldToScreen()`, shared by Node and the browser viewer |
| `myplan.json` | my own floor plan: the room where my statue stands (sources in `../docs/denah/`) |
| `walkthrough.mjs` | one wall segment through the seven pipeline stages, with real numbers |
| `draw_asterisk.mjs` | 24-spoke octant check |
| `sample_centre.mjs` | Example E1: centre vs corner vs corner-inclusive, plus a quarter-pixel shift |
| `make_tri_ref.mjs` | independent per-pixel integer reference -> `ref/tri_ref.ppm`, `ref/tri_t8_ref.ppm`; `--check` sweeps 1934 triangles |
| `serve.mjs` | local static server for `web/`, Node built-ins only: 127.0.0.1, no port switching, no path outside `Source/` |
| `gpu_rule_check.mjs` + `web/gpu_rule.html` | which edge owns on-edge pixels on a real GPU; `ref/gpu_*.ppm` captured from WebGL |
| `winding_demo.mjs` | pitfall fix measured: reversed triangles before/after |
| `diff_pixels.mjs` | lists and classifies every pixel two renders disagree on |
| `cvd_check.mjs` | legend distances under the page's own CVD matrices (read from `web/index.html`) |
| `export_png.mjs` | PPM -> PNG with `node:zlib` only (crop and enlarge options) |
| `prelim_check.mjs`, `figures/make_figures.mjs` | every number and SVG diagram of the Studi Pendahuluan |

Changed starter files: `triangle_gap_bug.mjs` (`--diagnose`: pixel evidence
only), `bench.mjs` (`--plan`, warm-up, interleaved rounds, median), `plan.mjs`
(legend from the plan), `web/viewer.mjs` (my plan, DoubleSide fill, +0.5 line
offset), `web/index.html` (Indonesian, grayscale toggle), `tests.mjs` (checks
added, none of the 10 starter checks loosened), `package.json` (exact versions;
since 1 Nov the `serve` package is replaced by `serve.mjs`).

## Verified (this repo)

| Item | Status | Date | Toolchain |
|---|---|---|---|
| `npm ci` from `package-lock.json` | three 0.160.0, serve 14.2.6 (compression overridden to 1.8.2), `npm audit`: 0 vulnerabilities | 2026-10-28 | macOS 27.0.1 (Apple M5), Node v22.23.4, npm 10.9.9 |
| `npm test` | **ALL CHECKS PASSED (22 ok, 0 fail)**; with the starter `triangle()` swapped in, 4 of the new checks fail | 2026-10-28 | same |
| `npm run serve` | 127.0.0.1:4173 only (checked with `lsof`); `/web/`, `/web/viewer.mjs`, `/myplan.json` all 200 | 2026-10-28 | same |
| Viewer vs from-scratch (`myplan.json`, fill on) | 479929/480000 identical, PSNR 52.7 dB, SSIM 1.000; every mismatch is a line end/joint (25) or diagonal antialiasing (46) | 2026-10-28 | Chrome 156.0.8078.48 headless, ANGLE Metal, Apple M5 |
| Legend under CVD filters | min distance 36.9 (deuteranopia), 46.4 (protanopia), 69.3 (CSS grayscale); browser pixels match the Node model within 1 code | 2026-10-28 | same |
| Legend vs Machado et al. 2009 (31 Oct) | the page's matrices are colorjack.com's "ColorMatrix" values, not Vienot/Brettel; with Machado 2009 (Table 1, severity 1.0, linear light) the legend stays 82.2 / 92.1 apart and the red/green control collapses (4.7 / 10.1), same as Module 1; `npm test` 23 ok | 2026-10-31 | Node 22.23.4, same Mac |
| Fresh clone from GitHub (commit `3f30c76`) | `nvm use` (Node 22.23.4), `npm ci`, `npm test` **23 ok, 0 fail**, `npm run plan` exit 0, `git status` clean. `npm audit` now reports 3 moderate issues: GHSA-g3hv-75wg-m249 (minimatch < 11.0.1, published 2026-10-30 23:09 UTC) through `serve-handler` in the dev dependency `serve`, which only runs the local server on `127.0.0.1`; npm's fix would downgrade `serve` to 6.5.8 (breaking), so it is recorded, not applied | 2026-10-31 | same Mac |
| `serve` package replaced by `serve.mjs` | `npm audit`: **0 vulnerabilities** (lock file now holds `three` only); `npm test` **25 ok** with 2 new server checks (they fail if the server listens on 0.0.0.0); `npm run serve` listens on 127.0.0.1:4173 only (`lsof`), `/web/`, `/web/viewer.mjs`, `/myplan.json` 200, `/web` 301 to `/web/`, traversal and malformed escapes 403, a second server on the same port exits 1; the viewer loads the plan in Chrome headless | 2026-11-01 | Node 22.23.4, npm 10.9.9, same Mac |
| clean local clone (`cf0ad24` + the 1 Nov changes, not yet pushed) | `nvm use`, `npm ci` (1 package, 0 vulnerabilities), `npm test` **25 ok, 0 fail**, `npm run plan` exit 0, `git status` clean. GitHub and Pages still to be retested after the push | 2026-11-01 | Node 22.23.4, same Mac |
| fresh clone from GitHub (commit `377dfa1`) | `npm ci` (1 package, 0 vulnerabilities), `npm test` **25 ok, 0 fail**, `npm run plan` exit 0, `git status` clean; viewer page on Pages 200 | 2026-11-02 | Node 22.23.4, same Mac |
| Clean copy reproduction | see `../docs/laporan/laporan-modul2.md`, section 8 | 2026-10-28 | same |
| audit, clean local clone of `58658ae` | `npm test` **25 ok, 0 fail**; `square`, `bug` and `plan` print the numbers in `../README.md`; `bench` 0.038 / 25.3 ms at 1x and 0.163 / 25.2 ms at 10x (README: 0.04 / 25.3 and 0.17 / 25.2); `npm run png` rebuilds every README PNG byte-identical; the viewer page on GitHub Pages answers 200 | 2026-11-04 | Node 22.23.4, same Mac |
| fresh clone from GitHub after the audit (commit `d60cd71`) | `npm ci` (0 vulnerabilities), `npm test` **25 ok, 0 fail**; `square`, `bug`, `plan`, `bench` and `png` run, `git status` clean; GitHub Pages serves `web/index.html`, `viewer.mjs`, `cvd.css`, `plan_common.mjs` and `myplan.json` identical to the clone | 2026-11-08 | Node 22.23.4, same Mac |
| viewer modes "Warna bervariasi" and "Mode 3D (putar)" (18 Dec) | `npm test` **27 ok, 0 fail**; `npm run plan` byte-identical to before; the default 2D Export PPM byte-identical before/after the change and after leaving 3D (headless Chromium via Playwright 1.64.1, local `serve.mjs`); 3D camera presets, drag, auto-rotate and see-through walls render with no console error; Export disabled in 3D; `?plan=../pusaka_plan.json` (no heights) keeps 3D off and says why on the page | 2026-12-18 | same Mac, Node 22.23.4 (`nvm use`); `npm test` also 27 ok under Node 20.20.2 and 26.0.0 |
| GitHub Pages (`https://zackymaulana912.github.io/grafkom-pixel-to-reality/Module2/Source/web/`) | every file 200 with the right type (`.mjs` as `text/javascript`, `cvd.css`, `myplan.json`, three.js from jsDelivr); 0 console errors (only the browser's own `/favicon.ico` 404); 5 legend rows; each of the 4 toggles changes the picture and switching it back restores it exactly; Export PPM byte-identical to the local export (479929/480000 vs from-scratch) | 2026-10-28 | Chrome 156.0.8078.48 headless, ANGLE Metal, Apple M5 |
| Fresh clone from GitHub (commit `cceae00`) | `npm ci` 0 vulnerabilities, `npm test` 22 ok; every regenerated image and reference identical to the 33 committed ones; viewer export from the clone identical to the working copy (479929/480000 vs from-scratch) | 2026-10-28 | same |

Opened by hand: Safari 27.0.1 on the same Mac, GitHub Pages URL, 2026-10-28 -- plan and legend render, all 4 toggles work (visual check only, no export or console check in Safari).

Not yet verified: other GPUs, Windows or Linux.

## Verified (starter, kept for reference)

| Item | Status | Date | Toolchain |
|---|---|---|---|
| `Module2_EN.tex` compiles | **yes** -- Tectonic 0.17.0, no overfull hbox > ~10 pt | 2026-09-04 | Windows 11 |
| `node tests.mjs` | **ALL CHECKS PASSED (10 ok)** | 2026-09-04 | Node v22.19.0 |
| `draw_square` / `triangle_gap_bug` / `draw_plan` / `bench` / `compare` | **run green** -- transcripts in `Module2_EN.tex` are the actual output | 2026-09-04 | Node v22.19.0 |
| `web/` Three.js viewer | **authored, not browser-verified on this host** (no display); loads `three@0.160.0` from jsdelivr, draws the plan + legend, exports PPM for `compare.mjs` | 2026-09-04 | -- |

The starter asked for one more step before the Definition of Done: open `web/`
in a browser, check the legend and the CVD toggles, export a PPM and compare it.
That is done (rows "Viewer vs from-scratch", "Legend under CVD filters" and
"GitHub Pages" above). `npx serve .` from that note is no longer used; the local
server is `npm run serve` (`serve.mjs`).
