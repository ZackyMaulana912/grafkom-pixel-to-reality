/* Module 2 -- the library-side render: my floor plan with Three.js.
 *
 * Draws the SAME plan JSON that raster.mjs draws headless, at the SAME pixel
 * size, with the SAME legend and world -> screen mapping (plan_common.mjs),
 * so `node compare.mjs out/plan_scratch.ppm plan_three.ppm` measures only
 * what the library does differently. That default 2D view is unchanged by the
 * two extra modes below, and only it can be exported.
 *
 * Extra modes (asked for after the demo, 18 Dec 2026):
 *   - "Warna bervariasi": VARIED5 instead of viridis, a warmer floor, and the
 *     plan's `areas` (cabinet body, statue base) filled so the objects stand out.
 *   - "Mode 3D (putar)": walls, partition, cabinet and statue raised to the
 *     heights in the plan's `heights_m`, seen through a perspective camera that
 *     can be dragged around (OrbitControls), with left / front / right / top
 *     presets and an auto-rotate switch.
 *
 * The pipeline stages you still own even with a library: vertex winding,
 * canvas SIZE and pixelRatio, where the pixel centre is, and the colour space.
 *
 *   /web/                         -> ../myplan.json
 *   /web/?plan=../pusaka_plan.json -> the module's fallback plan (no heights: 2D only)
 */
import * as THREE from "three";
import { legendOf, makeWorldToScreen, VIRIDIS5, VARIED5, FLOOR_RGB, FLOOR_VARIED_RGB } from "../plan_common.mjs";

const W = 800, H = 600;
const canvas = document.getElementById("c");
const $ = (id) => document.getElementById(id);

// --- match raster.mjs exactly: no retina scaling, explicit size ---
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
const BG_2D = 0x121216, BG_3D = 0x8a96a3;
renderer.setClearColor(BG_2D, 1);

// an orthographic camera in PIXEL space, y-down to match the framebuffer
const camera = new THREE.OrthographicCamera(0, W, 0, H, -10, 10);
const scene = new THREE.Scene();

const hex = ([r, g, b]) => (r << 16) | (g << 8) | b;
const shade = ([r, g, b], k) => [r, g, b].map((c) => Math.round(c * k));
let plan, world2screen, group;

const varied = () => $("varied").checked;
const legendNow = () => legendOf(plan, varied() ? VARIED5 : VIRIDIS5);
const colourOf = () => Object.fromEntries(legendNow().map((e) => [e.category, e.rgb]));
// a line lying on a filled area of its own colour is drawn darker, or it would vanish
const areaCats = () => new Set(varied() ? (plan.areas ?? []).map((a) => a.category) : []);

function screenShape(points) {
  // vertices stay on integer pixel CORNERS: a pixel is filled when its
  // centre is inside, exactly the sample-centre rule of triangle()
  const shape = new THREE.Shape();
  points.map(world2screen).forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
  return new THREE.ShapeGeometry(shape);
}

// ---------------------------------------------------------------- 2D view
function build(fillSilhouette) {
  if (group) scene.remove(group);
  group = new THREE.Group();
  const colour = colourOf(), dark = areaCats();

  if (fillSilhouette && plan.silhouette) {
    const geo = screenShape(plan.silhouette.points);
    // ShapeGeometry fixes the outline's direction itself (isClockWise, then
    // reverse), so its triangles face a normal y-up camera. This camera is
    // y-down, which mirrors the screen: they arrive back-facing and the
    // default FrontSide culls every one. A flat plan has no back: both sides.
    const mat = new THREE.MeshBasicMaterial({ color: hex(varied() ? FLOOR_VARIED_RGB : FLOOR_RGB), side: THREE.DoubleSide });
    group.add(new THREE.Mesh(geo, mat));
  }

  if (varied())
    for (const a of plan.areas ?? []) {
      const mesh = new THREE.Mesh(screenShape(a.points),
        new THREE.MeshBasicMaterial({ color: hex(colour[a.category] ?? [255, 255, 255]), side: THREE.DoubleSide }));
      mesh.position.z = 0.5;                      // above the floor, below the lines
      group.add(mesh);
    }

  for (const pl of plan.polylines) {
    // a Bresenham pixel (x, y) is the sample at (x + 0.5, y + 0.5); a GL line
    // through integer coordinates would run on the border between two rows
    const pts = pl.points.map(world2screen).map(([x, y]) => new THREE.Vector3(x + 0.5, y + 0.5, 1));
    if (pl.closed) pts.push(pts[0].clone());
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const rgb = colour[pl.category];
    const mat = new THREE.LineBasicMaterial({ color: rgb ? hex(dark.has(pl.category) ? shade(rgb, 0.55) : rgb) : 0xffffff });
    group.add(new THREE.Line(geo, mat));
  }
  scene.add(group);
  renderer.render(scene, camera);
}

// ---------------------------------------------------------------- 3D view
// plan metres (x right, y away from the entrance) -> world (x, height, -y)
const V3 = (x, y, h = 0) => new THREE.Vector3(x, h, -y);
let OrbitControls = null, cam3, controls, scene3, group3;

function centreOfPlan() {
  const xs = plan.silhouette.points.map((p) => p[0]), ys = plan.silhouette.points.map((p) => p[1]);
  return { cx: (Math.min(...xs) + Math.max(...xs)) / 2, cy: (Math.min(...ys) + Math.max(...ys)) / 2,
           size: Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) };
}

// an XY polygon laid on the floor, or raised to height h (ExtrudeGeometry goes +z; turning
// -90 deg about x sends +z to +height and plan y to -z, the same as V3)
function floorPolygon(points, h) {
  const shape = new THREE.Shape();
  points.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
  const geo = h > 0 ? new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false }) : new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function build3D() {
  if (group3) scene3.remove(group3);
  group3 = new THREE.Group();
  const colour = colourOf(), heights = plan.heights_m;
  const seeThrough = $("seethru").checked;
  const withArea = new Set((plan.areas ?? []).map((a) => a.category));
  const lambert = (rgb, extra = {}) => new THREE.MeshLambertMaterial({ color: hex(rgb), side: THREE.DoubleSide, ...extra });

  group3.add(new THREE.Mesh(floorPolygon(plan.silhouette.points, 0), lambert(varied() ? FLOOR_VARIED_RGB : FLOOR_RGB)));

  // solid bodies: the cabinet and the statue's bounding block. With "Dinding tembus pandang"
  // the cabinet (against the right wall) is see-through too, or the right view shows only its back.
  for (const a of plan.areas ?? []) {
    const h = heights[a.category] ?? 0;
    const opacity = seeThrough && a.category === "cabinet" ? 0.55 : 1;
    const mat = lambert(colour[a.category] ?? [255, 255, 255], { polygonOffset: true, polygonOffsetFactor: 1,
      polygonOffsetUnits: 1, transparent: opacity < 1, opacity, depthWrite: opacity === 1 });
    group3.add(new THREE.Mesh(floorPolygon(a.points, h), mat));
  }

  for (const pl of plan.polylines) {
    const rgb = colour[pl.category] ?? [255, 255, 255], h = heights[pl.category] ?? 0;
    const pts = pl.closed ? [...pl.points, pl.points[0]] : pl.points;
    const edges = [];
    for (let i = 0; i + 1 < pts.length; i++) {
      const [[x0, y0], [x1, y1]] = [pts[i], pts[i + 1]];
      if (h <= 0) { edges.push(V3(x0, y0, 0.005), V3(x1, y1, 0.005)); continue; }  // drawn on the floor
      // a body already stands here: draw its seams (cabinet doors, statue block) as lines
      edges.push(V3(x0, y0, 0), V3(x0, y0, h), V3(x1, y1, 0), V3(x1, y1, h), V3(x0, y0, h), V3(x1, y1, h));
      if (withArea.has(pl.category)) continue;
      // otherwise a panel 4 cm thick (thickness not measured, only so it catches light)
      const len = Math.hypot(x1 - x0, y1 - y0);
      const wallLike = pl.category === "wall" || pl.category === "partition";
      const opacity = !seeThrough || !wallLike ? 1 : pl.category === "wall" ? 0.3 : 0.25;
      const mat = lambert(rgb, { transparent: opacity < 1, opacity, depthWrite: opacity === 1 });
      const box = new THREE.Mesh(new THREE.BoxGeometry(len, h, 0.04), mat);
      box.position.set((x0 + x1) / 2, h / 2, -(y0 + y1) / 2);
      box.rotation.y = Math.atan2(y1 - y0, x1 - x0);
      group3.add(box);
    }
    const lineRgb = h > 0 ? shade(rgb, 0.55) : rgb;
    group3.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(edges),
      new THREE.LineBasicMaterial({ color: hex(lineRgb) })));
  }
  scene3.add(group3);
}

function preset(name) {
  const { cx, cy, size } = centreOfPlan(), d = size * 1.6;
  const at = { kiri: [cx - d, d * 0.55, -cy], depan: [cx, d * 0.55, -cy + d],
               kanan: [cx + d, d * 0.55, -cy], atas: [cx, d * 1.9, -cy + 0.001],
               awal: [cx - d * 0.7, d * 0.75, -cy + d * 0.8] }[name];
  cam3.position.set(...at);
  controls.target.set(cx, 0.9, -cy);
  controls.update();
}

async function enter3D() {
  if (!OrbitControls) {
    try {
      ({ OrbitControls } = await import("three/addons/controls/OrbitControls.js"));
    } catch (err) {
      $("mode3d").checked = false;
      $("note3d").textContent = `Mode 3D gagal dimuat (OrbitControls dari CDN): ${err}. Periksa koneksi internet.`;
      return;
    }
    cam3 = new THREE.PerspectiveCamera(45, W / H, 0.05, 100);
    scene3 = new THREE.Scene();
    scene3.add(new THREE.AmbientLight(0xffffff, 1.8));
    const sun = new THREE.DirectionalLight(0xffffff, 2.0);
    sun.position.set(-3, 6, 4);
    const fill = new THREE.DirectionalLight(0xffffff, 0.8);   // lights the faces the sun misses
    fill.position.set(4, 3, -2);
    scene3.add(sun, fill);
    controls = new OrbitControls(cam3, canvas);
    controls.enableDamping = true;
    controls.minDistance = 1.5;
    controls.maxDistance = 25;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;   // never below the floor
    preset("awal");
  }
  controls.enabled = true;
  controls.autoRotate = $("spin").checked;
  build3D();
  $("controls3d").hidden = false;
  $("export").disabled = true;
  renderer.setClearColor(BG_3D, 1);            // dark slate walls would vanish on the 2D background
  renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene3, cam3); });
}

function leave3D() {
  renderer.setAnimationLoop(null);
  if (controls) controls.enabled = false;
  $("controls3d").hidden = true;
  $("export").disabled = false;
  renderer.setClearColor(BG_2D, 1);
  build($("fill").checked);
}

// ---------------------------------------------------------------- page
function buildLegend() {
  const rows = $("rows");
  rows.innerHTML = "";
  for (const e of legendNow()) {
    const row = document.createElement("div");
    row.className = "row";
    row.innerHTML =
      `<span class="swatch" style="background:#${hex(e.rgb).toString(16).padStart(6, "0")}"></span>` +
      `<span class="marker">${e.marker}</span><span>${e.label}</span>`;
    rows.appendChild(row);
  }
}

function redraw() {
  buildLegend();
  if ($("mode3d").checked) build3D();
  else build($("fill").checked);
}

// PPM export so `node compare.mjs` can diff it against the from-scratch raster (2D view only)
function exportPPM() {
  if ($("mode3d").checked) return;
  renderer.render(scene, camera);
  const gl = renderer.getContext();
  const px = new Uint8Array(W * H * 4);
  gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
  // gl.readPixels is bottom-up; flip to top-down and drop alpha
  const body = new Uint8Array(W * H * 3);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const src = ((H - 1 - y) * W + x) * 4, dst = (y * W + x) * 3;
      body[dst] = px[src]; body[dst + 1] = px[src + 1]; body[dst + 2] = px[src + 2];
    }
  const header = new TextEncoder().encode(`P6\n${W} ${H}\n255\n`);
  const blob = new Blob([header, body], { type: "application/octet-stream" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "plan_three.ppm";
  a.click();
}

function applyFilters() {
  const wrap = $("wrap");
  wrap.classList.toggle("cvd-deuteranopia", $("cvd").checked);
  wrap.classList.toggle("cvd-protanopia", $("cvd2").checked);
  wrap.classList.toggle("cvd-grayscale", $("gray").checked);
}

const PLAN_URL = new URLSearchParams(location.search).get("plan") ?? "../myplan.json";
fetch(PLAN_URL)
  .then((r) => {
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  })
  .then((p) => {
    plan = p;
    world2screen = makeWorldToScreen(plan, H);
    $("plan-name").textContent = plan.name;
    buildLegend();
    build($("fill").checked);
    $("fill").addEventListener("change", (e) => { if (!$("mode3d").checked) build(e.target.checked); });
    $("varied").addEventListener("change", redraw);
    for (const id of ["cvd", "cvd2", "gray"]) $(id).addEventListener("change", applyFilters);
    $("export").addEventListener("click", exportPPM);
    if (!plan.heights_m || !plan.silhouette) {
      // not silent: say why the 3D switch is off
      $("mode3d").disabled = true;
      $("note3d").textContent = "Denah ini tidak punya tinggi (heights_m), jadi hanya bisa dilihat 2D.";
    }
    $("mode3d").addEventListener("change", (e) => (e.target.checked ? enter3D() : leave3D()));
    for (const name of ["kiri", "depan", "kanan", "atas"]) $(`v-${name}`).addEventListener("click", () => preset(name));
    $("spin").addEventListener("change", (e) => { if (controls) controls.autoRotate = e.target.checked; });
    $("seethru").addEventListener("change", () => build3D());
  })
  .catch((err) => {
    $("view").insertAdjacentHTML(
      "beforeend",
      `<p style="color:#f66">Gagal memuat ${PLAN_URL}: ${err}. Jalankan <code>npm run serve</code> dari <code>Module2/Source</code>, lalu buka <code>/web/</code>.</p>`
    );
  });
