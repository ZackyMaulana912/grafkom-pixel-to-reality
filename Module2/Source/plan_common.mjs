/* Module 2 -- the parts of a floor plan both renderers must agree on: the
 * legend colours and the one world -> screen mapping. Shared by plan.mjs
 * (Node) and web/viewer.mjs (browser). No imports, so it loads in both. */

// viridis 5-step ramp (luminance varies -> CVD- and grayscale-safe, Module 1)
export const VIRIDIS5 = [
  [68, 1, 84],
  [59, 82, 139],
  [33, 145, 140],
  [94, 201, 98],
  [253, 231, 37],
];

// the viewer's "Warna bervariasi" mode: one clearly different hue per legend
// step, and the lightness still steps (dark slate -> bright yellow), so the five
// stay apart under the page's CVD filters and in grayscale (checked in tests.mjs).
// Order follows the legend: in myplan.json statue, cabinet, wall, partition, entrance.
export const VARIED5 = [
  [245, 124, 0],    // orange: the statue stands out on the floor
  [109, 76, 65],    // wood brown
  [38, 50, 56],     // dark slate
  [0, 150, 136],    // teal
  [255, 235, 59],   // yellow
];

// floor fill in the default view and in the varied mode
export const FLOOR_RGB = [230, 236, 245];
export const FLOOR_VARIED_RGB = [214, 205, 190];

// pusaka_plan.json has no legend block; these are its five categories in ramp order
export const DEFAULT_LEGEND = [
  { category: "wall", label: "wall", marker: "■" },
  { category: "cella", label: "cella", marker: "◆" },
  { category: "stair", label: "stair", marker: "▲" },
  { category: "shrine", label: "shrine", marker: "●" },
  { category: "axis", label: "axis", marker: "‖" },
];

/** The plan's legend (its own block if present), one viridis step per entry
 * (or one VARIED5 colour per entry when palette = VARIED5). */
export function legendOf(plan, palette = VIRIDIS5) {
  const legend = plan.legend ?? DEFAULT_LEGEND;
  if (legend.length > palette.length) throw new Error(`legend has ${legend.length} categories, ramp has ${palette.length}`);
  return legend.map((e, i) => ({ ...e, rgb: palette[i] }));
}

/** category -> rgb for a plan; unknown categories stay white. */
export function categoryColours(plan) {
  return Object.fromEntries(legendOf(plan).map((e) => [e.category, e.rgb]));
}

/** metres (y-up) -> screen pixels (y-down), given the plan's scale + origin
 * and the framebuffer height. Deterministic; the ONLY place the flip lives. */
export function makeWorldToScreen(plan, H) {
  const s = plan.scale_px_per_m;
  const [ox, oy] = plan.origin_m;
  return ([xm, ym]) => [
    Math.round((xm + ox) * s),
    Math.round(H - 1 - (ym + oy) * s),
  ];
}
