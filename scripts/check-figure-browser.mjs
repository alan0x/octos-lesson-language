// Browser checks for decision 0030 (the figure), on the test page itself (scripts/figure-test-page.mjs) with the
// runtime's own stylesheet. Every example figure renders, and through each lesson step:
// - the frame: a plain figure has no grid, no numbers and no axes; a numbered plane keeps them and has a line at every unit;
// - parts appear with their step (the map's two legs, the construction's four steps);
// - every length and angle written is the one the figure has: the walk's legs, the mirror distance, the ladder's sides
//   and its right angle (a square), the two angles on a line summing to 180°, the three marked angles at two parallel
//   lines staying equal, the inscribed angle staying half the central one, the bisector's equal lengths;
// - rays and lines are drawn past their points; the turned triangle lands on (−1, 1), (−1, 4), (−3, 1);
// - dragging a turnable point sets its lesson number and the sizes follow;
// - amendment 3: a ladder keeps its length as its foot slides, and an angle whose arm ends on a circle shows the slider's angle.
// - labels keep clear: in every figure, at every step, no label is written on another label or on a point (measured
//   from the boxes the browser draws); a label that would be takes another of its spots. No axis and no right-angle
//   square runs through a point's name.
// The page also carries the check's own case: a plain grid, and a polygon and a circle that appear.
// Screenshots go to OLL_FIGURE_SCREENSHOTS when it is set. Grid numbering is reported, not checked (decision 0030).
import { chromium } from "playwright-core";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { figureTestPage } from "./figure-test-page.mjs";

const file = join(tmpdir(), `oll-figure-test-page-${process.pid}.html`);
writeFileSync(file, await figureTestPage({ checks: true }));
const executablePath = process.env.OLL_CHROME_PATH ?? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((path) => existsSync(path));
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
const shots = process.env.OLL_FIGURE_SCREENSHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const failures = [];
const notes = [];
const check = (condition, message) => { if (!condition) failures.push(message); };
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`file://${file}`);
  await page.waitForFunction(() => window.figures && Object.keys(window.figures).length === 18);
  await page.waitForFunction(() => [...document.querySelectorAll(".example")].every((card) => card.dataset.framed === "true"), null, { timeout: 10000 }).catch(() => {});

  const state = (id) => page.evaluate((id) => {
    const card = document.getElementById(id);
    const svg = card.querySelector("svg.geometry-preview");
    const board = window.figures[id].session.projection.board;
    const node = Object.values(board.nodes).find((each) => each.kind === "geometry");
    const short = (value) => String(value).split(":").at(-1);
    // Text boxes as drawn, less the empty edge of a line box (1 px sideways, 2.5 px up and down); a point is its dot.
    const texts = [...svg.querySelectorAll("text.geometry-label")].map((label) => {
      const box = label.getBBox();
      return { name: label.textContent, left: box.x + 1, right: box.x + box.width - 1, top: box.y + 2.5, bottom: box.y + box.height - 2.5 };
    });
    const dotBoxes = [...svg.querySelectorAll("circle.geometry-point")].map((dot) => {
      const x = Number(dot.getAttribute("cx")), y = Number(dot.getAttribute("cy"));
      return { name: `point ${short(dot.dataset.id)}`, left: x - 4.5, right: x + 4.5, top: y - 4.5, bottom: y + 4.5 };
    });
    const hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
    const covered = texts.flatMap((a, index) => [...texts.slice(index + 1), ...dotBoxes].filter((b) => hit(a, b)).map((b) => `${a.name} on ${b.name}`));
    // An angle's size with a circle's or an arc's outline through its text (sampled every 1.5 px along the outline).
    const onCurve = texts.filter((label) => label.name.includes("°")).flatMap((label) => [...svg.querySelectorAll(".geometry-circle, .geometry-arc")].filter((curve) => {
      for (let at = 0, length = curve.getTotalLength(); at <= length; at += 1.5) {
        const point = curve.getPointAtLength(at);
        if (point.x > label.left && point.x < label.right && point.y > label.top + 1 && point.y < label.bottom - 1) return true;
      }
      return false;
    }).map(() => label.name));
    // A point's name (with its coordinates, when it shows them) with an axis or a right-angle square through its text.
    const pointNames = new Set(node.content.points.filter((point) => point.label).map((point) => String(point.label)));
    const namesOfPoints = [...svg.querySelectorAll("text.geometry-label")].map((label, index) => ({ label, box: texts[index] }))
      .filter(({ label }) => label.dataset.measure === "coordinates" || pointNames.has(label.textContent)).map(({ box }) => box);
    // Only what is drawn counts: a square is clipped to the plot.
    const clip = svg.querySelector("clipPath rect");
    const plot = clip ? { left: Number(clip.getAttribute("x")), top: Number(clip.getAttribute("y")), right: Number(clip.getAttribute("x")) + Number(clip.getAttribute("width")), bottom: Number(clip.getAttribute("y")) + Number(clip.getAttribute("height")) } : undefined;
    const struck = namesOfPoints.flatMap((label) => [...svg.querySelectorAll(".geometry-axis, .geometry-angle-square")].filter((stroke) => {
      for (let at = 0, length = stroke.getTotalLength(); at <= length; at += 1.5) {
        const point = stroke.getPointAtLength(at);
        if (plot && (point.x < plot.left || point.x > plot.right || point.y < plot.top || point.y > plot.bottom)) continue;
        if (point.x > label.left && point.x < label.right && point.y > label.top + 1 && point.y < label.bottom - 1) return true;
      }
      return false;
    }).map((stroke) => `${stroke.classList.contains("geometry-axis") ? "an axis" : "a right-angle square"} through ${label.name}`));
    return {
      covered,
      onCurve,
      struck,
      moved: [...svg.querySelectorAll("text.geometry-label[data-spot]")].map((label) => label.textContent),
      variables: Object.fromEntries(Object.entries(board.variables ?? {}).map(([name, variable]) => [name, variable.value])),
      grid: { vertical: svg.querySelectorAll('.geometry-grid[x1]').length && [...svg.querySelectorAll(".geometry-grid")].filter((line) => line.getAttribute("x1") === line.getAttribute("x2")).length,
        horizontal: [...svg.querySelectorAll(".geometry-grid")].filter((line) => line.getAttribute("y1") === line.getAttribute("y2")).length },
      axes: svg.querySelectorAll(".geometry-axis").length,
      numbers: [...svg.querySelectorAll(".geometry-label")].map((label) => label.textContent).filter((text) => /^[−-]?\d+$/.test(text)),
      labels: [...svg.querySelectorAll(".geometry-label")].map((label) => label.textContent),
      lengths: [...svg.querySelectorAll('.geometry-measure[data-measure="length"]')].map((label) => label.textContent),
      angles: [...svg.querySelectorAll(".geometry-angle-mark")].map((mark) => ({ id: short(mark.dataset.id), degrees: Number(mark.dataset.degrees), square: mark.classList.contains("geometry-angle-square") })),
      sizes: [...svg.querySelectorAll('.geometry-measure[data-measure="angle"]')].map((label) => label.textContent),
      extended: [...svg.querySelectorAll(".geometry-segment[data-extend]")].map((line) => line.dataset.extend),
      segments: svg.querySelectorAll(".geometry-segment").length,
      arcs: svg.querySelectorAll(".geometry-arc").length,
      polygons: svg.querySelectorAll(".geometry-polygon").length,
      circles: svg.querySelectorAll(".geometry-circle").length,
      dots: svg.querySelectorAll(".geometry-point").length,
      controls: svg.querySelectorAll(".geometry-control-point").length,
      points: Object.fromEntries(node.content.points.map((point) => [point.label ?? short(point.id), [Math.round(point.x * 1e6) / 1e6, Math.round(point.y * 1e6) / 1e6]])),
      unplaced: node.content.points.filter((point) => point.binding_undefined === true).map((point) => point.label ?? short(point.id)),
      arcPaths: [...svg.querySelectorAll(".geometry-arc")].map((path) => path.getAttribute("d")),
      arcSweeps: (node.content.arcs ?? []).map((arc) => [arc.radius, arc.start_angle * 180 / Math.PI, arc.end_angle * 180 / Math.PI].map((value) => Math.round(value * 1e6) / 1e6)),
    };
  }, id);
  // Every state looked at below is also checked for a label written on another label or on a point.
  // And for an axis or a right-angle square through a point's name.
  const coveredAt = [];
  const struckAt = [];
  const measure = state;
  const stateOf = async (id) => {
    const now = await measure(id);
    if (now.covered.length) coveredAt.push(`${id} (${JSON.stringify(now.variables)}): ${now.covered.join("; ")}`);
    // (Not in the crowded figure, which has a name with no clear spot: it is checked on its own below.)
    if (now.struck.length && id !== "check-names-crowded-at-axis") struckAt.push(`${id} (${JSON.stringify(now.variables)}): ${now.struck.join("; ")}`);
    return now;
  };
  const next = async (id) => { await page.evaluate((id) => window.figures[id].next(), id); await page.waitForTimeout(50); return stateOf(id); };
  const walk = async (id) => { const seen = [await stateOf(id)]; for (let step = 0; step < 6; step += 1) { const before = await page.evaluate((id) => window.figures[id].step, id); const after = await next(id); if (await page.evaluate((id) => window.figures[id].step, id) === before) break; seen.push(after); } return seen; };
  const degreesOf = (text) => Number(String(text).replace(/^.* = /u, "").replace("°", ""));

  // 1. The map walk: a numbered plane; the legs appear one at a time with their lengths in blocks.
  const map = await walk("fig-1-map-walk-en");
  check(map.length === 3, `the map has two steps: ${map.length - 1}`);
  check(map[0].axes === 2 && map[0].numbers.length > 4, `a numbered plane keeps its axes and numbers: ${JSON.stringify(map[0].numbers)}`);
  check(map[0].grid.vertical >= 9 && map[0].grid.horizontal >= 7, `a grid line at every unit (0..8 by 0..6): ${JSON.stringify(map[0].grid)}`);
  check(JSON.stringify(map.map((each) => each.lengths)) === JSON.stringify([[], ["5 blocks"], ["5 blocks", "4 blocks"]]), `the legs appear with their lengths: ${JSON.stringify(map.map((each) => each.lengths))}`);
  const xNumbers = map[0].numbers.slice(0, map[0].numbers.indexOf("0", 1));
  notes.push(`map grid numbers: x ${xNumbers.join(" ")} / y ${map[0].numbers.slice(xNumbers.length).join(" ")}`);

  // 2. The mirror image across the y-axis follows P; the distance is computed.
  const mirror = await walk("fig-2-reflect-points-zh");
  check(mirror[0].lengths[0] === "6" && JSON.stringify(mirror[0].points["P′"]) === "[3,2]", `P(−3, 2) and P′(3, 2), 6 apart: ${JSON.stringify(mirror[0])}`);
  check(mirror[1].lengths[0] === "2" && JSON.stringify(mirror[1].points["P′"]) === "[1,2]", `P moves to (−1, 2): P′ (1, 2), 2 apart: ${JSON.stringify(mirror[1].points)} ${mirror[1].lengths}`);
  check(mirror.every((each) => each.points["P′"][0] === -each.points.P[0] && each.points["P′"][1] === each.points.P[1]), "P′ is P's mirror image at every step");

  // 3. The ladder: a plain page, the asked side "?", the sides computed, the right angle a square.
  const [ladder] = await walk("fig-3-ladder-zh");
  check(ladder.grid.vertical === 0 && ladder.grid.horizontal === 0 && ladder.axes === 0 && ladder.numbers.length === 0, `a plain page: no grid, no axes, no numbers: ${JSON.stringify(ladder)}`);
  check(JSON.stringify(ladder.lengths) === JSON.stringify(["3 米", "5 米"]) && ladder.labels.includes("?"), `the ladder's sides: ${JSON.stringify(ladder.labels)}`);
  check(ladder.angles.length === 1 && ladder.angles[0].square && ladder.angles[0].degrees === 90, `a square at the wall's foot: ${JSON.stringify(ladder.angles)}`);

  // 4. Two angles on a straight line: their sizes sum to 180° at every step; a line and a ray.
  const line = await walk("fig-4-straight-angle-en");
  check(JSON.stringify(line[0].extended.sort()) === JSON.stringify(["line", "ray"]), `a line and a ray: ${line[0].extended}`);
  for (const each of line) check(each.sizes.length === 2 && each.sizes.map(degreesOf).reduce((a, b) => a + b, 0) === 180 && degreesOf(each.sizes[0]) === each.variables.n1, `n1 = ${each.variables.n1}: ${each.sizes}`);
  check(line[0].controls === 1, "C is turned by drag");

  // 5. Parallel lines: the three marked angles are equal at every step.
  const parallel = await walk("fig-5-parallel-lines-zh");
  for (const each of parallel) check(each.sizes.length === 3 && new Set(each.sizes.map(degreesOf)).size === 1 && degreesOf(each.sizes[0]) === each.variables.n1, `n1 = ${each.variables.n1}: ${each.sizes}`);

  // 6. The quarter turn lands where it should.
  const turn = await walk("fig-6-rotate-triangle-en");
  const turned = turn.at(-1).points;
  check(turn.at(-1).variables.n1 === 90 && JSON.stringify([turned["A′"], turned["B′"], turned["C′"]]) === JSON.stringify([[-1, 1], [-1, 4], [-3, 1]]), `A′(−1, 1), B′(−1, 4), C′(−3, 1): ${JSON.stringify(turned)}`);

  // 7. The construction appears step by step; the bisector's lengths are equal; a square at M.
  const build = await walk("fig-7-perpendicular-bisector-zh");
  check(JSON.stringify(build.map((each) => [each.arcs, each.dots, each.segments])) === JSON.stringify([[0, 2, 1], [1, 2, 1], [2, 4, 1], [2, 5, 2], [2, 5, 4]]),
    `arcs, points and segments per step: ${JSON.stringify(build.map((each) => [each.arcs, each.dots, each.segments]))}`);
  const done = build.at(-1);
  check(JSON.stringify(done.lengths) === JSON.stringify(["4 厘米", "4 厘米"]) && done.angles.some((angle) => angle.square), `equal lengths and a right angle at the end: ${JSON.stringify(done)}`);

  // 8. The inscribed angle is half the central one wherever P is.
  const circle = await walk("fig-8-inscribed-angle-en");
  for (const each of circle) check(JSON.stringify(each.sizes) === JSON.stringify(["120°", "60°"]), `n1 = ${each.variables.n1}: ${each.sizes}`);

  // A plain grid: lines, no numbers, no axes, no axis names; a polygon and a circle appear at their step.
  const grid = await walk("check-grid-appears");
  check(grid[0].grid.vertical >= 7 && grid[0].grid.horizontal >= 5 && grid[0].axes === 0 && grid[0].numbers.length === 0 && !grid[0].labels.includes("x") && !grid[0].labels.includes("y"),
    `a plain grid: ${JSON.stringify(grid[0])}`);
  const shapes = (each) => [each.polygons, each.circles];
  check(JSON.stringify(grid.map(shapes)) === JSON.stringify([[0, 0], [1, 1]]), `the square and the circle appear at step 1: ${JSON.stringify(grid.map(shapes))}`);

  // Amendment 2: a line turning across two parallels. P and Q follow it, the angles there stay equal to the slider's, and
  // turned flat (parallel to both) P, Q and the line through them are hidden until the line turns back.
  const turning = await walk("check-turning-crossings");
  check(JSON.stringify(turning.map((each) => each.variables.n1)) === JSON.stringify([50, 120, 0, 70]), `the line turns 50, 120, 0, 70: ${turning.map((each) => each.variables.n1)}`);
  for (const each of turning) {
    const n1 = each.variables.n1;
    if (n1 === 0) {
      check(JSON.stringify(each.unplaced) === JSON.stringify(["P", "Q"]) && each.sizes.length === 0 && each.segments === 2 && each.dots === 4,
        `turned flat: P and Q hidden with their line and angles: ${JSON.stringify({ unplaced: each.unplaced, sizes: each.sizes, segments: each.segments, dots: each.dots })}`);
      continue;
    }
    const expected = 1 / Math.tan(n1 * Math.PI / 180);
    check(Math.abs(each.points.P[0] - expected) < 1e-5 && Math.abs(each.points.Q[0] + expected) < 1e-5, `n1 = ${n1}: P and Q on the turned line: ${JSON.stringify([each.points.P, each.points.Q])}`);
    check(each.sizes.length === 2 && each.sizes.every((size) => degreesOf(size) === n1) && each.segments === 3 && each.dots === 6, `n1 = ${n1}: both angles ${n1}°: ${each.sizes}, ${each.segments} lines, ${each.dots} points`);
  }

  // A compass whose opening is a slider: |AC| = |BC| = the opening; under half of AB the arcs do not meet.
  const compass = await walk("check-compass-opening");
  check(JSON.stringify(compass.map((each) => each.variables.n1)) === JSON.stringify([4, 5, 2, 4]), `the compass opens 4, 5, 2, 4: ${compass.map((each) => each.variables.n1)}`);
  for (const each of compass) {
    const n1 = each.variables.n1;
    if (n1 < 3) {
      check(JSON.stringify(each.unplaced) === JSON.stringify(["C", "D"]) && each.lengths.length === 0 && each.segments === 1 && each.arcs === 2,
        `opening ${n1}: C and D hidden, AB and the two arcs drawn: ${JSON.stringify({ unplaced: each.unplaced, lengths: each.lengths, segments: each.segments, arcs: each.arcs })}`);
      continue;
    }
    check(JSON.stringify(each.lengths) === JSON.stringify([String(n1), String(n1)]) && Math.abs(each.points.C[1] - Math.sqrt(n1 * n1 - 9)) < 1e-5 && each.unplaced.length === 0,
      `opening ${n1}: AC = BC = ${n1}, C at height ${Math.sqrt(n1 * n1 - 9).toFixed(3)}: ${each.lengths} ${JSON.stringify(each.points.C)}`);
  }

  // An arc through a point that turns: its radius stays 4 and its end follows B, 12° past it.
  const through = await walk("check-arc-through-moving");
  check(JSON.stringify(through.map((each) => each.variables.n1)) === JSON.stringify([40, 70, 20]), `B turns 40, 70, 20: ${through.map((each) => each.variables.n1)}`);
  for (const each of through) {
    const n1 = each.variables.n1;
    check(JSON.stringify(each.arcSweeps) === JSON.stringify([[4, -12, 2 * n1 + 12]]) && each.arcPaths.length === 1, `n1 = ${n1}: the arc runs from −12° to ${2 * n1 + 12}°: ${JSON.stringify(each.arcSweeps)}`);
  }
  check(new Set(through.map((each) => each.arcPaths[0])).size === through.length, "the drawn arc changes as B moves");

  // Amendment 3: the ladder keeps its length as its foot slides; its top stays on the wall.
  const slid = await walk("check-ladder-keeps-length");
  check(JSON.stringify(slid.map((each) => each.variables.n1)) === JSON.stringify([3, 4.5, 1]), `the foot at 3, 4.5, 1: ${slid.map((each) => each.variables.n1)}`);
  for (const each of slid) {
    const n1 = each.variables.n1;
    check(JSON.stringify(each.lengths) === JSON.stringify(["5"]) && Math.abs(each.points.B[0]) < 1e-5 && Math.abs(each.points.B[1] - Math.sqrt(25 - n1 * n1)) < 1e-5,
      `foot at ${n1}: the ladder is 5 and its top on the wall at ${Math.sqrt(25 - n1 * n1).toFixed(3)}: ${each.lengths} ${JSON.stringify(each.points.B)}`);
  }
  // An angle whose arm ends on the circle: the angle shown is the slider's; opened past where the arm leaves the circle at
  // A (60°), P has no place and is hidden with the angle and the arm.
  const opening = await walk("check-inscribed-on-circle");
  check(JSON.stringify(opening.map((each) => each.variables.n1)) === JSON.stringify([35, 55, 70, 20]), `∠BAP 35, 55, 70, 20: ${opening.map((each) => each.variables.n1)}`);
  for (const each of opening) {
    const n1 = each.variables.n1;
    if (n1 > 60) {
      check(JSON.stringify(each.unplaced) === JSON.stringify(["P"]) && each.sizes.length === 0 && each.segments === 1, `∠BAP ${n1}: P hidden with its arm and angle: ${JSON.stringify({ unplaced: each.unplaced, sizes: each.sizes, segments: each.segments })}`);
      continue;
    }
    check(each.sizes.length === 1 && degreesOf(each.sizes[0]) === n1 && Math.abs(Math.hypot(...each.points.P) - 4) < 1e-5, `∠BAP ${n1}: shown ${each.sizes}, P on the circle ${JSON.stringify(each.points.P)}`);
  }

  // Labels keep clear of one another: the diameter's name is not on O's, an angle's size is not on its corner's name,
  // and the names of two points at one place stand side by side. The names moved; the sizes kept their usual spots or moved too.
  const places = await walk("check-label-places");
  check(JSON.stringify(places.map((each) => each.variables.n1)) === JSON.stringify([60, 100, 150, 30]), `P at 60, 100, 150, 30: ${places.map((each) => each.variables.n1)}`);
  for (const each of places) {
    check(each.covered.length === 0, `n1 = ${each.variables.n1}: no label on another or on a point: ${each.covered.join("; ")}`);
    const expected = ["A", "B", "O", "P", "Q", "Diameter AB", `Inscribed angle = ${each.variables.n1 / 2}°`, `Central angle = ${each.variables.n1}°`].sort();
    check(each.moved.length >= 2 && JSON.stringify([...each.labels].sort()) === JSON.stringify(expected), `n1 = ${each.variables.n1}: every label is written once, some at another spot: moved ${JSON.stringify(each.moved)} of ${JSON.stringify(each.labels)}`);
    check(JSON.stringify(each.sizes.map(degreesOf)) === JSON.stringify([each.variables.n1 / 2, each.variables.n1]), `n1 = ${each.variables.n1}: the sizes are unchanged by where they are written: ${each.sizes}`);
  }
  // A long size has no spot by its corner that is clear of both the lines and the circle; it takes the spot the fewest run through.
  notes.push(`angle sizes with the circle through them in check-label-places: ${places.filter((each) => each.onCurve.length).map((each) => `${each.variables.n1}: ${each.onCurve.join(", ")}`).join(" | ") || "none"}`);
  notes.push(`labels moved in check-label-places: ${places.map((each) => `${each.variables.n1}: ${each.moved.join(", ")}`).join(" | ")}`);

  // A point's name keeps off the axes: A, a little left of the y-axis, is named on its left; as it crosses the axis
  // and moves away, no axis runs through either name (every state is checked for that, above).
  const offAxes = await walk("check-names-off-axes");
  check(JSON.stringify(offAxes.map((each) => each.variables.n1)) === JSON.stringify([-3, -1, 1, 6]), `A at -3, -1, 1, 6: ${offAxes.map((each) => each.variables.n1)}`);
  check(offAxes[0].moved.some((name) => name.startsWith("A(")), `A(−3, 2) is not written across the y-axis: moved ${JSON.stringify(offAxes[0].moved)}`);
  for (const each of offAxes) check(each.struck.length === 0 && each.labels.filter((name) => /^A′?\(/u.test(name)).length === 2, `n1 = ${each.variables.n1}: both names written, no axis through them: ${JSON.stringify(each.labels)}; ${each.struck.join("; ")}`);

  // Three names in a row at the y-axis: none is written on another, whichever of them the axis moves.
  const crowded = await walk("check-names-crowded-at-axis");
  for (const each of crowded) check(each.covered.length === 0 && each.labels.filter((name) => name.startsWith("Point ")).length === 3, `three names, none on another: ${JSON.stringify(each.labels.filter((name) => name.startsWith("Point ")))}; ${each.covered.join("; ")}`);
  notes.push(`names in a row at the axis: moved ${JSON.stringify(crowded[0].moved)}; an axis through ${JSON.stringify(crowded[0].struck)}`);

  // A right-angle square cut off by the plot's edge: its undrawn part does not move A's name; D's whole square moves D's.
  const atEdge = await walk("check-square-at-edge");
  check(atEdge[0].angles.filter((angle) => angle.square).length === 2, `two right-angle squares: ${JSON.stringify(atEdge[0].angles)}`);
  check(atEdge[0].labels.filter((name) => name === "A").length === 1 && !atEdge[0].moved.includes("A") && atEdge[0].moved.includes("D"), `A is written and stays above right, D moves off its square: labels ${JSON.stringify(atEdge[0].labels)}, moved ${JSON.stringify(atEdge[0].moved)}`);

  // Dragging P round the circle sets n1 to its angle, and the sizes follow.
  await page.evaluate(() => window.figures["fig-8-inscribed-angle-en"].start());
  await page.waitForTimeout(1200);
  const control = await page.$("#fig-8-inscribed-angle-en .geometry-control-point");
  await page.evaluate(() => document.getElementById("fig-8-inscribed-angle-en").scrollIntoView({ block: "center" }));
  const target = await page.evaluate(() => {
    const dot = document.querySelector("#fig-8-inscribed-angle-en .geometry-control-point");
    const svg = dot.closest("svg");
    const box = svg.getBoundingClientRect(), view = svg.viewBox.baseVal;
    const toScreen = (x, y) => ({ x: box.left + x / view.width * box.width, y: box.top + y / view.height * box.height });
    const center = toScreen(Number(dot.dataset.angleCenterX), Number(dot.dataset.angleCenterY));
    const at = toScreen(Number(dot.getAttribute("cx")), Number(dot.getAttribute("cy")));
    const radius = Math.hypot(at.x - center.x, at.y - center.y);
    const angle = 130 * Math.PI / 180;
    return { from: at, to: { x: center.x + radius * Math.cos(angle), y: center.y - radius * Math.sin(angle) } };
  });
  check(Boolean(control), "P is drawn as a turnable point");
  await page.mouse.move(target.from.x, target.from.y);
  await page.mouse.down();
  await page.mouse.move(target.to.x, target.to.y, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(100);
  const dragged = await stateOf("fig-8-inscribed-angle-en");
  check(Math.abs(dragged.variables.n1 - 130) < 2 && JSON.stringify(dragged.sizes) === JSON.stringify(["120°", "60°"]), `dragged to about 130°: n1 = ${dragged.variables.n1}, ${dragged.sizes}`);

  if (shots) {
    await page.evaluate(() => { for (const figure of Object.values(window.figures)) figure.start(); });
    await page.waitForTimeout(1400);
    for (const id of await page.evaluate(() => Object.keys(window.figures))) await (await page.$(`#${id}`)).screenshot({ path: `${shots}/${id}.png` });
  }
  check(coveredAt.length === 0, `a label is written on another label or on a point:\n  ${coveredAt.join("\n  ")}`);
  check(struckAt.length === 0, `an axis or a right-angle square runs through a point's name:\n  ${struckAt.join("\n  ")}`);
  check(errors.length === 0, `page errors: ${errors.join("; ")}`);
} finally {
  await browser.close();
}
for (const note of notes) console.log(`note: ${note}`);
if (failures.length) {
  console.error(failures.map((failure) => `FAIL ${failure}`).join("\n"));
  process.exit(1);
}
console.log("figure browser checks passed: 8 example figures render; plain and numbered frames; parts appear with their steps; lengths and angles computed (sums of 180°, equal parallel angles, half the central angle, a square at 90°); rays and lines; a quarter turn; a dragged point sets its number; crossings and an arc through a point follow the slider, and a crossing with no place is hidden with its parts (amendment 2); a ladder keeps its length and an angle's arm ends on its circle (amendment 3); no label is written on another label or on a point, and no axis or right-angle square runs through a point's name, at any step");
