// Browser checks for the data chart (decision 0031), with the runtime's own stylesheet:
// - a bar chart built up one bar at a time by revisions (`shown` 1 → 4): each bar to scale, standing where it
//   stays, the card one size throughout; emphasizing one category marks that bar only;
// - the same data as a picture graph, one icon for 1 and one icon for 2 (half icons), with its key;
// - twelve monthly bars on a scale of 20: every month's name under its own bar, none overlapping;
// - a dot plot in quarters built up with `shown`: fraction labels in lowest terms, equal values stacked;
// - a dot plot whose last value follows a lesson number from 21 down to 5: the mean's mark moves, the median's
//   stays, the line and the other dots do not move, and the words follow the board's language;
// - thirty values with a stack of nine, every dot inside the card and none on another;
// - a bar whose lesson number takes it past the top of the axis: it stops at the edge with a mark;
// - a bar chart's mean and median as lines across it, their words apart; long category names wrapped under
//   their own bars, in a picture graph too;
// - a line graph (Phase 2B-1) built up point by point on an axis that does not start at 0, each point joined to the
//   one before; years spaced by their numbers, the names of close years thinned; a bound point past the top of its
//   axis waiting at the edge with a mark and its true number.
// The data here is invented for the check. A screenshot of every chart is saved in dist/data-chart-check/
// (OLL_DATA_CHART_SCREENSHOTS names another folder).
import { chromium } from "playwright-core";
import { build } from "esbuild";
import { existsSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { normalizeAuthoringLesson } from "../dist/packages/core/src/index.js";
import { buildDataChart, dataChartCard } from "../dist/packages/plugin-shared/src/index.js";

const place = { relation: "new_region" };
const lesson = (content, beats = [], variables = []) => ({
  dsl: "octos.lesson", version: "0.1", profile: "authoring",
  lesson: { mode: "explain", language: "en-US", title: "Reading data", goals: ["Read a chart"], ...(variables.length ? { variables } : {}) },
  steps: [{ key: "s", purpose: "Look", beats: [
    { key: "b", say: "Here it is.", actions: [{ do: "write", as: "chart", kind: "data_chart", role: "main_visual", content, place }] },
    ...beats,
  ] }],
  close: { summary: "Done.", focus: ["chart"] },
});
const revise = (key, content) => ({ key, say: "One more.", actions: [{ do: "revise", target: "chart", reason: "the next one", content }] });
const animate = (key, variable, value) => ({ key, say: "Look.", actions: [{ do: "animate", variable, value }] });
const host = (lessonId) => ({ lessonId, boardId: "b", baseRevision: 0, regionIntent: "new_topic" });
const categories = (...items) => items.map(([label, value], index) => ({ as: `c${index + 1}`, label, value }));
const values = (...numbers) => numbers.map((value, index) => ({ as: `v${index + 1}`, value }));

const fruitData = [["apples", 6], ["bananas", 9], ["grapes", 4], ["oranges", 7]];
const fruit = { title: "Fruit we like", chart: "bar", categories: categories(...fruitData), axis: { min: 0, max: 10, step: 1 }, value_label: "Children", category_label: "Fruit" };
const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const rainfall = [12, 15, 30, 55, 90, 140, 160, 150, 80, 40, 20, 10];
const quarterValues = [2, 2.25, 2.25, 2.5, 2.5, 2.5, 2.75, 3, 3, 3.25];
const quarters = { title: "Lengths of ten leaves", chart: "dot", values: values(...quarterValues), axis: { min: 2, max: 3.5, step: 1, parts: 4, label_style: "fraction" }, value_label: "Length", unit: "inches" };
const outlierValues = [2, 3, 3, 4, 4, 5, 21];
const outlier = {
  title: "Pets at home", chart: "dot", values: values(...outlierValues), axis: { min: 0, max: 22, step: 1 }, value_label: "Pets",
  show_mean: true, show_median: true, bindings: [{ target: "v7.value", expression: "last" }],
};
const weekTemps = {
  title: "Noon temperature", chart: "line", axis: { min: 10, max: 24, step: 2 }, value_label: "Temperature", unit: "°C", category_label: "Day",
  points: [["Mon", 14], ["Tue", 17], ["Wed", 16], ["Thu", 21], ["Fri", 19]].map(([label, value], index) => ({ as: `p${index + 1}`, label, value })),
};
const stackValues = [...Array.from({ length: 9 }, () => 5), ...Array.from({ length: 6 }, () => 4), ...Array.from({ length: 5 }, () => 6), 1, 2, 2, 3, 3, 3, 7, 7, 8, 9];
const cases = {
  // 1. Built up bar by bar, then one bar pointed at.
  bar: lesson({ ...fruit, shown: 1 }, [
    ...[2, 3, 4].map((shown) => revise(`show-${shown}`, { ...fruit, shown })),
    { key: "focus", say: "Most children chose bananas.", actions: [{ do: "emphasize", target: "chart#c2", emphasis: "focus" }] },
  ]),
  // 2. The same data in icons.
  "picture-1": lesson({ ...fruit, chart: "picture", icon_value: 1 }),
  "picture-2": lesson({ ...fruit, chart: "picture", icon_value: 2, unit: "children" }),
  // 3. Twelve bars.
  rain: lesson({
    title: "Rain each month", chart: "bar", categories: categories(...months.map((month, index) => [month, rainfall[index]])),
    axis: { min: 0, max: 160, step: 20 }, value_label: "Rainfall", unit: "mm", category_label: "Month", show_values: true,
  }),
  // 4. A line plot in quarters, built up.
  quarters: lesson({ ...quarters, shown: 3 }, [revise("six", { ...quarters, shown: 6 }), revise("all", { ...quarters, shown: 10 })]),
  // 5. The outlier pulled in: the mean follows, the median stays.
  outlier: lesson(outlier, [animate("pull", "last", 13), animate("closer", "last", 9), animate("in", "last", 5)], [{ as: "last", initial: 21, min: 0, max: 22, label: "The last value", control: { kind: "slider", step: 1 } }]),
  // 6. Thirty values, nine of them 5.
  stack: lesson({ title: "Thirty rolls", chart: "dot", values: values(...stackValues), axis: { min: 0, max: 10, step: 1 }, value_label: "Roll" }),
  // A bar taken past the top of its axis by its lesson number.
  over: lesson({ ...fruit, show_values: true, bindings: [{ target: "c1.value", expression: "n" }] }, [animate("grow", "n", 14)],
    [{ as: "n", initial: 6, min: 0, max: 14, label: "apples", control: { kind: "slider", step: 1 } }]),
  // The mean and the median of four bars: 6.5 both, so the two lines are one and the words must not be.
  stats: lesson({ ...fruit, show_mean: true, show_median: true, show_values: true }),
  // Names too long for their slots.
  names: lesson({
    title: "How we come to school", chart: "bar", axis: { min: 0, max: 12, step: 2 }, value_label: "Children", category_label: "Way",
    categories: categories(["On foot", 7], ["By bicycle", 3], ["By school bus", 11], ["By car with a parent", 5], ["By underground train", 2], ["On a scooter", 1], ["By ferry", 0], ["Another way", 4]),
  }),
  // A line graph built up point by point, one point pointed at.
  line: lesson({ ...weekTemps, shown: 1 }, [
    ...[2, 3, 4, 5].map((shown) => revise(`show-${shown}`, { ...weekTemps, shown })),
    { key: "focus", say: "Thursday was the warmest.", actions: [{ do: "emphasize", target: "chart#p4", emphasis: "focus" }] },
  ]),
  // Years spaced by their numbers; 2001 and 2002 too close to name.
  "line-years": lesson({
    title: "Trees in the park", chart: "line", axis: { min: 40, max: 120, step: 10 }, value_label: "Trees", category_label: "Year",
    points: [[2000, 50], [2001, 55], [2002, 62], [2010, 90], [2020, 110]].map(([x, value], index) => ({ as: `p${index + 1}`, label: String(x), value, x })),
  }),
  // A point taken past the top of its axis by its lesson number.
  "line-over": lesson({ ...weekTemps, show_values: true, bindings: [{ target: "p2.value", expression: "t" }] }, [animate("warm", "t", 30)],
    [{ as: "t", initial: 17, min: 10, max: 30, label: "Tuesday", control: { kind: "slider", step: 1 } }]),
  "names-zh": lesson({
    title: "我们喜欢的水果", chart: "picture", icon_value: 5, axis: { min: 0, max: 40, step: 5 }, unit: "人", category_label: "水果",
    categories: categories(["苹果", 20], ["香蕉", 35], ["火龙果和猕猴桃", 12.5], ["西瓜", 40], ["葡萄", 5], ["橙子", 0]),
  }),
};
// A line graph and a scatter plot are plot cards (decision 0031). The line graph's pieces have no legend item, built
// up or whole; the scatter plot's line of best fit keeps its one.
const plotLesson = (chart, buildUp) => {
  const built = buildDataChart({ ...chart, as: "chart", role: "main_visual", place, ...(buildUp ? { shown: 0 } : {}) });
  const rows = buildUp ? chart.rows.map((_, index) => revise(`row-${index + 1}`, dataChartCard({ ...chart, shown: index + 1 }).content)) : [];
  return {
    dsl: "octos.lesson", version: "0.1", profile: "authoring",
    lesson: { mode: "explain", language: "en-US", title: chart.title, goals: ["Read a chart"] },
    steps: [{ key: "s", purpose: "Look", beats: [{ key: "b", say: "Here it is.", actions: built.actions }, ...rows] }],
    close: { summary: "Done.", focus: [built.whole] },
  };
};
const temperatures = { chart: "line", title: "Heating ice", x_label: "Minute", y_label: "Temperature", rows: [-10, -5, 0, 0, 6, 14].map((y, x) => ({ x, y })) };
const plotCases = {
  "line-built": plotLesson(temperatures, true),
  "line-whole": plotLesson(temperatures, false),
  "best-fit": plotLesson({ chart: "scatter", title: "Mass and volume", x_label: "Volume", y_label: "Mass", show: ["best_fit"], rows: [[1, 3], [2, 5], [3, 8], [4, 10]].map(([x, y]) => ({ x, y })) }, false),
};
const plotEvents = Object.fromEntries(Object.entries(plotCases).map(([name, authored]) => [name, normalizeAuthoringLesson(authored, host(name))]));
const events = Object.fromEntries(Object.entries(cases).map(([name, authored]) => [name, normalizeAuthoringLesson(authored, host(name))]));

const bundle = await build({
  stdin: { contents: `
    import "./packages/web-runtime/styles.css";
    import { mountInfiniteBoard } from "./packages/web-runtime/src/board-view.ts";
    import { BrowserLessonSession, LocalPlaybackStore } from "./packages/web-runtime/src/runtime.ts";
    Object.assign(window, { mountInfiniteBoard, BrowserLessonSession, LocalPlaybackStore });
  `, resolveDir: process.cwd(), loader: "ts" },
  bundle: true, format: "esm", platform: "browser", write: false, outdir: "/out",
  loader: { ".woff2": "empty", ".woff": "empty", ".ttf": "empty", ".svg": "text" },
});
const js = bundle.outputFiles.find((file) => file.path.endsWith(".js")).contents;
const css = bundle.outputFiles.find((file) => file.path.endsWith(".css"))?.contents ?? "";
const server = createServer((request, response) => {
  response.setHeader("Content-Type", request.url === "/probe.js" ? "text/javascript" : request.url === "/probe.css" ? "text/css" : "text/html");
  response.end(request.url === "/probe.js" ? js : request.url === "/probe.css" ? css
    : '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/probe.css"><div id="board" style="position:relative;width:1000px;height:760px"></div><script type="module" src="/probe.js"></script>');
});
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
const executablePath = process.env.OLL_CHROME_PATH ?? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((path) => existsSync(path));
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
const shots = process.env.OLL_DATA_CHART_SCREENSHOTS ?? fileURLToPath(new URL("../dist/data-chart-check", import.meta.url));
mkdirSync(shots, { recursive: true });
const saved = [];
const failures = [];
const check = (condition, message) => { if (!condition) failures.push(message); };
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 760 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.BrowserLessonSession);
  // One lesson at a time: `start` mounts it, `step` plays one operation and reads the chart. Boxes are in the
  // chart's own units (its view box is 520 wide), from its top left corner, so the board's camera, which moves
  // and zooms as the lesson plays, does not change them.
  await page.evaluate(() => {
    window.readChart = () => {
      const svg = document.querySelector(".data-chart-preview");
      if (!svg) return null;
      const frame = svg.getBoundingClientRect();
      const scale = 520 / frame.width;
      const rect = (element) => {
        const r = element.getBoundingClientRect();
        return { left: (r.left - frame.left) * scale, right: (r.right - frame.left) * scale, top: (r.top - frame.top) * scale, bottom: (r.bottom - frame.top) * scale, width: r.width * scale, height: r.height * scale };
      };
      const texts = (root, selector) => [...root.querySelectorAll(selector)].map((node) => ({ text: node.textContent, box: rect(node) }));
      const card = svg.closest(".board-node");
      const overflow = (group) => { const mark = group.querySelector(".data-chart-overflow"); return mark ? { side: mark.dataset.side, box: rect(mark) } : null; };
      const stat = (kind) => {
        const group = svg.querySelector(`.data-chart-${kind}`);
        if (!group) return null;
        const mark = group.querySelector(".data-chart-stat-line, .data-chart-stat-mark");
        return { value: Number(group.dataset.value), text: group.querySelector(".data-chart-stat-label").textContent, mark: rect(mark), label: rect(group.querySelector(".data-chart-stat-label")) };
      };
      return {
        variables: Object.fromEntries(Object.entries(window.session.projection.board.variables ?? {}).map(([k, v]) => [k, v.value])),
        svg: rect(svg), card: rect(card), cardTitle: card.querySelector(".node-title")?.textContent ?? null,
        grid: [...svg.querySelectorAll(".data-chart-grid")].map(rect),
        tickLabels: texts(svg, ".data-chart-tick-label"),
        axes: [...svg.querySelectorAll(".data-chart-axis")].map(rect),
        titles: texts(svg, ".data-chart-axis-title"),
        bars: [...svg.querySelectorAll(".data-chart-bar")].map((group) => ({
          id: group.dataset.id, value: Number(group.dataset.value), focused: group.classList.contains("emphasis-focus"),
          box: group.querySelector(".data-chart-bar-rect") ? rect(group.querySelector(".data-chart-bar-rect")) : null,
          fill: group.querySelector(".data-chart-bar-rect") ? getComputedStyle(group.querySelector(".data-chart-bar-rect")).fill : null,
          label: { text: [...group.querySelectorAll(".data-chart-category-label tspan")].map((span) => span.textContent).join("|"), box: rect(group.querySelector(".data-chart-category-label")) },
          number: group.querySelector(".data-chart-value") ? { text: group.querySelector(".data-chart-value").textContent, box: rect(group.querySelector(".data-chart-value")) } : null,
          overflow: overflow(group),
        })),
        columns: [...svg.querySelectorAll(".data-chart-column")].map((group) => ({
          id: group.dataset.id, value: Number(group.dataset.value),
          label: { text: group.querySelector(".data-chart-category-label").textContent, box: rect(group.querySelector(".data-chart-category-label")) },
          icons: [...group.querySelectorAll(".data-chart-icon")].map((icon) => {
            const screen = icon.getBoundingClientRect();
            const drawnAt = (x) => document.elementsFromPoint(x, (screen.top + screen.bottom) / 2).includes(icon);
            return {
              box: rect(icon), part: icon.dataset.part === undefined ? 1 : Number(icon.dataset.part),
              // Where the icon is really painted: a quarter and three quarters of the way across.
              leftDrawn: drawnAt(screen.left + screen.width * 0.25), rightDrawn: drawnAt(screen.left + screen.width * 0.75),
            };
          }),
        })),
        key: svg.querySelector(".data-chart-key") ? { text: svg.querySelector(".data-chart-key").textContent, box: rect(svg.querySelector(".data-chart-key")) } : null,
        ticks: [...svg.querySelectorAll(".data-chart-tick")].map((tick) => ({ box: rect(tick), minor: tick.classList.contains("data-chart-tick-minor") })),
        lineLabels: texts(svg, ".data-chart-tick-labels .number-line-tick-label"),
        fractionBars: svg.querySelectorAll(".data-chart-tick-labels .number-line-fraction-bar").length,
        dots: [...svg.querySelectorAll(".data-chart-dot")].map((group) => ({
          id: group.dataset.id, value: Number(group.dataset.value), level: Number(group.dataset.level), focused: group.classList.contains("emphasis-focus"),
          box: rect(group.querySelector(".data-chart-dot-mark")), overflow: overflow(group),
        })),
        mean: stat("mean"), median: stat("median"),
        points: [...svg.querySelectorAll(".data-chart-point")].map((group) => ({
          id: group.dataset.id, value: Number(group.dataset.value), focused: group.classList.contains("emphasis-focus"),
          box: rect(group.querySelector(".data-chart-point-mark")), overflow: overflow(group),
          number: group.querySelector(".data-chart-value") ? { text: group.querySelector(".data-chart-value").textContent, box: rect(group.querySelector(".data-chart-value")) } : null,
        })),
        // The joining line's corners, in the chart's units (its view box).
        path: svg.querySelector(".data-chart-line-path") ? [...svg.querySelector(".data-chart-line-path").getAttribute("d").matchAll(/[ML](-?[\d.]+),(-?[\d.]+)/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) })) : [],
        pointNames: [...svg.querySelectorAll(".data-chart-line-label")].map((group) => ({ id: group.dataset.id, text: group.textContent, box: rect(group) })),
      };
    };
    window.start = (events, name, locale) => {
      document.querySelector("#board").replaceChildren();
      window.session = new window.BrowserLessonSession(events, new window.LocalPlaybackStore(), name);
      window.mounted = window.mountInfiniteBoard(document.querySelector("#board"));
      window.mounted.view.setLocale(locale);
      window.steps = 0;
    };
    window.step = () => {
      const { session, mounted } = window;
      if (session.projection.status === "completed") return { done: true };
      if ((window.steps += 1) > 400) return { done: true, stuck: `${session.projection.status} at ${session.projection.cursor} of ${session.projection.total_operations}; failure ${JSON.stringify(session.failure ?? session.projection.failure ?? null)}` };
      session.advance();
      mounted.view.render(session.projection.board);
      return { done: false, chart: window.readChart() };
    };
  });
  const shot = async (name) => {
    // Let the board's camera and the card's transitions come to rest.
    await page.waitForTimeout(700);
    const path = `${shots}/${name}.png`;
    // The card with a little of the board around it.
    const card = await page.evaluate(() => { const r = document.querySelector(".data-chart-preview").closest(".board-node").getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; });
    const x = Math.max(0, card.x - 16), y = Math.max(0, card.y - 16);
    await page.screenshot({ path, clip: { x, y, width: Math.min(1000 - x, card.width + 32), height: Math.min(760 - y, card.height + 32) } });
    saved.push(path);
  };
  // Plays a lesson to its end; `picture(state, index)` names a state to photograph as it is reached.
  const play = async (name, { locale = "en-US", picture } = {}) => {
    await page.evaluate(({ events, name, locale }) => window.start(events, name, locale), { events: events[name], name, locale });
    const seen = [];
    const taken = new Set();
    for (;;) {
      const result = await page.evaluate(() => window.step());
      if (result.stuck) check(false, `${name}: the lesson plays through: ${result.stuck}`);
      if (result.done) break;
      if (!result.chart) continue;
      seen.push(result.chart);
      const label = picture?.(result.chart, seen.length - 1);
      if (label && !taken.has(label)) { taken.add(label); await shot(`${name}-${label}`); }
    }
    await shot(name);
    return seen;
  };
  const inside = (inner, outer, slack = 1) => inner && outer && inner.left >= outer.left - slack && inner.right <= outer.right + slack && inner.top >= outer.top - slack && inner.bottom <= outer.bottom + slack;
  const apart = (a, b) => a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5;
  const allApart = (boxes) => boxes.every((a, i) => boxes.slice(i + 1).every((b) => apart(a, b)));
  const middle = (box) => (box.left + box.right) / 2;
  const centre = (box) => ({ x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 });
  const same = (a, b, slack = 0.6) => ["left", "right", "top", "bottom"].every((side) => Math.abs(a[side] - b[side]) <= slack);
  const size = (state) => `${state.card.width.toFixed(1)}x${state.card.height.toFixed(1)} ${state.svg.width.toFixed(1)}x${state.svg.height.toFixed(1)}`;
  const oneSize = (seen) => new Set(seen.map(size));
  // A grid line's or a gridded value's height on the screen.
  const gridY = (state, index) => (state.grid[index].top + state.grid[index].bottom) / 2;

  // 1. The bar chart, built up.
  const bar = await play("bar", { picture: (state) => `step-${state.bars.length}` });
  const counts = [...new Set(bar.map((state) => state.bars.length))];
  check(JSON.stringify(counts) === "[1,2,3,4]", `bar: one more bar at each step: ${JSON.stringify(counts)}`);
  const barEnd = bar.at(-1);
  check(barEnd.grid.length === 11 && JSON.stringify(barEnd.tickLabels.map((label) => label.text)) === JSON.stringify(["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]), `bar: a scale of 1 from 0 to 10: ${JSON.stringify(barEnd.tickLabels.map((label) => label.text))}`);
  fruitData.forEach(([name, value], index) => {
    const each = barEnd.bars[index];
    check(each?.label.text === name && each.value === value, `bar: bar ${index + 1} is ${name}, ${value}: ${JSON.stringify(each && [each.label.text, each.value])}`);
    check(each && Math.abs(each.box.top - gridY(barEnd, value)) < 1 && Math.abs(each.box.bottom - gridY(barEnd, 0)) < 1, `bar: ${name} runs from the 0 line to the ${value} line: ${JSON.stringify(each?.box)} against ${gridY(barEnd, value)} and ${gridY(barEnd, 0)}`);
    check(each && Math.abs(middle(each.label.box) - middle(each.box)) < 1.5 && each.label.box.top >= each.box.bottom, `bar: ${name}'s name is centred under its bar: ${JSON.stringify(each && [each.label.box, each.box])}`);
  });
  check(allApart(barEnd.bars.map((each) => each.box)) && allApart(barEnd.bars.map((each) => each.label.box)), "bar: bars apart, names apart");
  check(barEnd.bars.every((each) => inside(each.box, barEnd.card) && inside(each.label.box, barEnd.card)), "bar: every bar and name inside the card");
  for (const state of bar) {
    check(state.bars.every((each, index) => same(each.box, barEnd.bars[index].box) && same(each.label.box, barEnd.bars[index].label.box)), `bar: with ${state.bars.length} shown, each bar is where it stays`);
    check(state.grid.length === 11 && same(state.grid[10], barEnd.grid[10]) && same(state.grid[0], barEnd.grid[0]), `bar: with ${state.bars.length} shown, the scale is where it stays`);
  }
  check(oneSize(bar).size === 1, `bar: the card keeps one size as it is built up: ${[...oneSize(bar)].join(" | ")}`);
  check(JSON.stringify(barEnd.titles.map((title) => title.text)) === JSON.stringify(["Children", "Fruit"]) && barEnd.cardTitle === "Fruit we like", `bar: the value's and the categories' names, and the card's title: ${JSON.stringify([barEnd.titles.map((title) => title.text), barEnd.cardTitle])}`);
  check(JSON.stringify(barEnd.bars.map((each) => each.id)) === JSON.stringify([1, 2, 3, 4].map((n) => `bar:node:chart:fragment:c${n}`)), `bar: each bar has its canonical id: ${JSON.stringify(barEnd.bars.map((each) => each.id))}`);
  check(JSON.stringify(barEnd.bars.map((each) => each.focused)) === "[false,true,false,false]", `bar: emphasizing chart#c2 marks the second bar only: ${JSON.stringify(barEnd.bars.map((each) => each.focused))}`);
  check(barEnd.bars[1].fill !== barEnd.bars[0].fill && barEnd.bars[0].fill === barEnd.bars[2].fill && barEnd.bars[0].fill === barEnd.bars[3].fill, `bar: one colour for the bars, another for the one pointed at: ${JSON.stringify(barEnd.bars.map((each) => each.fill))}`);
  check(bar.filter((state) => state.bars.length < 4).every((state) => state.bars.every((each) => !each.focused)), "bar: nothing is marked before the lesson points");

  // 2. The same data as a picture graph.
  const one = (await play("picture-1")).at(-1);
  check(JSON.stringify(one.columns.map((column) => column.icons.length)) === "[6,9,4,7]" && one.columns.every((column) => column.icons.every((icon) => icon.part === 1 && icon.leftDrawn && icon.rightDrawn)), `picture-1: 6, 9, 4 and 7 whole icons: ${JSON.stringify(one.columns.map((column) => column.icons.map((icon) => icon.part)))}`);
  check(one.key?.text === "Each ● stands for 1", `picture-1: the key: ${JSON.stringify(one.key?.text)}`);
  const two = (await play("picture-2")).at(-1);
  check(JSON.stringify(two.columns.map((column) => column.icons.map((icon) => icon.part))) === JSON.stringify([[1, 1, 1], [1, 1, 1, 1, 0.5], [1, 1], [1, 1, 1, 0.5]]), `picture-2: 3, 4½, 2 and 3½ icons: ${JSON.stringify(two.columns.map((column) => column.icons.map((icon) => icon.part)))}`);
  const halves = two.columns.flatMap((column) => column.icons.filter((icon) => icon.part < 1));
  check(halves.length === 2 && halves.every((icon) => icon.leftDrawn && !icon.rightDrawn), `picture-2: a half icon is the left half of the circle: ${JSON.stringify(halves)}`);
  check(two.key?.text === "Each ● stands for 2 children", `picture-2: the key names the unit: ${JSON.stringify(two.key?.text)}`);
  for (const [name, state] of [["picture-1", one], ["picture-2", two]]) {
    const baseline = state.axes[0];
    for (const column of state.columns) {
      const boxes = column.icons.map((icon) => icon.box);
      check(allApart(boxes) && boxes.every((box, index) => Math.abs(middle(box) - middle(boxes[0])) < 0.6 && (index === 0 || box.bottom <= boxes[index - 1].top + 0.5)), `${name}: ${column.label.text}'s icons stack upward in one column: ${JSON.stringify(boxes)}`);
      check(boxes.every((box) => inside(box, state.card) && box.bottom <= baseline.top + 1), `${name}: ${column.label.text}'s icons stand on the baseline, inside the card`);
      check(Math.abs(middle(column.label.box) - middle(boxes[0])) < 1.5 && column.label.box.top >= baseline.bottom - 1, `${name}: ${column.label.text} is written under its column`);
    }
    check(JSON.stringify(state.columns.map((column) => column.label.text)) === JSON.stringify(fruitData.map(([label]) => label)), `${name}: the four fruits in order`);
    check(inside(state.key.box, state.card) && state.columns.every((column) => state.key.box.top >= column.label.box.bottom - 1), `${name}: the key is under the names, inside the card: ${JSON.stringify(state.key.box)}`);
    check(state.grid.length === 0 && state.tickLabels.length === 0, `${name}: no value axis, the icons are counted`);
  }

  // 3. Twelve bars.
  const rain = (await play("rain")).at(-1);
  check(rain.bars.length === 12 && JSON.stringify(rain.bars.map((each) => each.label.text)) === JSON.stringify(months), `rain: twelve bars named Jan to Dec: ${JSON.stringify(rain.bars.map((each) => each.label.text))}`);
  check(JSON.stringify(rain.tickLabels.map((label) => label.text)) === JSON.stringify(["0", "20", "40", "60", "80", "100", "120", "140", "160"]) && rain.grid.length === 9, `rain: a scale of 20 from 0 to 160: ${JSON.stringify(rain.tickLabels.map((label) => label.text))}`);
  const rainUnit = (gridY(rain, 0) - gridY(rain, 8)) / 160;
  rain.bars.forEach((each, index) => {
    check(Math.abs(each.box.height - rainfall[index] * rainUnit) < 1 && Math.abs(each.box.bottom - gridY(rain, 0)) < 1, `rain: ${months[index]} is ${rainfall[index]} mm tall: ${each.box.height} against ${rainfall[index] * rainUnit}`);
    check(Math.abs(middle(each.label.box) - middle(each.box)) < 1.5, `rain: ${months[index]} is centred under its bar`);
    check(each.number?.text === String(rainfall[index]) && each.number.box.bottom <= each.box.top + 1 && Math.abs(middle(each.number.box) - middle(each.box)) < 1.5, `rain: ${rainfall[index]} is written above ${months[index]}'s bar: ${JSON.stringify(each.number)}`);
  });
  check(Math.abs(rain.bars[6].box.top - gridY(rain, 8)) < 1, "rain: July's 160 reaches the top line");
  check(Math.abs(rain.bars[1].box.top - (gridY(rain, 0) * 0.25 + gridY(rain, 1) * 0.75)) < 1, "rain: February's 15 ends three quarters of the way from 0 to 20");
  check(allApart(rain.bars.map((each) => each.label.box)) && allApart(rain.bars.map((each) => each.box)) && allApart(rain.bars.map((each) => each.number.box)), `rain: no two names, bars or numbers overlap: ${JSON.stringify(rain.bars.map((each) => [Math.round(each.label.box.left), Math.round(each.label.box.right)]))}`);
  check(rain.bars.every((each) => inside(each.label.box, rain.card) && inside(each.box, rain.card) && inside(each.number.box, rain.card)) && rain.tickLabels.every((label) => inside(label.box, rain.card)), "rain: everything inside the card");
  check(JSON.stringify(rain.titles.map((title) => title.text)) === JSON.stringify(["Rainfall (mm)", "Month"]) && rain.titles.every((title) => inside(title.box, rain.card)), `rain: the axis names: ${JSON.stringify(rain.titles.map((title) => title.text))}`);
  check(rain.titles[1].box.top >= Math.max(...rain.bars.map((each) => each.label.box.bottom)) - 1, "rain: 'Month' is under the months");

  // 4. A dot plot in quarters, built up.
  const quarter = await play("quarters", { picture: (state) => `step-${state.dots.length}` });
  const dotCounts = [...new Set(quarter.map((state) => state.dots.length))];
  check(JSON.stringify(dotCounts) === "[3,6,10]", `quarters: three, six, then ten dots: ${JSON.stringify(dotCounts)}`);
  const quarterEnd = quarter.at(-1);
  check(quarterEnd.ticks.length === 7 && quarterEnd.ticks.filter((tick) => !tick.minor).length === 2, `quarters: seven ticks from 2 to 3 1/2, two of them whole numbers: ${quarterEnd.ticks.length}`);
  check(quarterEnd.fractionBars === 5 && JSON.stringify(quarterEnd.lineLabels.map((label) => label.text)) === JSON.stringify(["2", "2", "1", "4", "2", "1", "2", "2", "3", "4", "3", "3", "1", "4", "3", "1", "2"]), `quarters: labels 2, 2 1/4, 2 1/2, 2 3/4, 3, 3 1/4, 3 1/2: ${JSON.stringify(quarterEnd.lineLabels.map((label) => label.text))}`);
  check(quarterEnd.lineLabels.every((label) => inside(label.box, quarterEnd.card)), "quarters: the labels are inside the card");
  const tickX = (state, value, min, unit) => middle(state.ticks[Math.round((value - min) / unit)].box);
  quarterEnd.dots.forEach((each, index) => {
    check(each.value === quarterValues[index] && Math.abs(middle(each.box) - tickX(quarterEnd, each.value, 2, 0.25)) < 0.75, `quarters: dot ${index + 1} is over ${quarterValues[index]}: ${middle(each.box)} against ${tickX(quarterEnd, each.value, 2, 0.25)}`);
  });
  const columnOf = (state, value) => state.dots.filter((each) => each.value === value).map((each) => each.box);
  for (const [value, count] of [[2, 1], [2.25, 2], [2.5, 3], [2.75, 1], [3, 2], [3.25, 1]]) {
    const column = columnOf(quarterEnd, value);
    check(column.length === count && column.every((box, index) => index === 0 || (box.bottom <= column[index - 1].top + 0.75 && column[index - 1].top - box.bottom < 3)), `quarters: ${count} at ${value}, stacked upward and touching: ${JSON.stringify(column)}`);
  }
  check(allApart(quarterEnd.dots.map((each) => each.box).map((box) => ({ left: box.left + 0.5, right: box.right - 0.5, top: box.top + 0.5, bottom: box.bottom - 0.5 }))), "quarters: no dot on another");
  check(quarterEnd.dots.every((each) => inside(each.box, quarterEnd.card) && each.box.bottom < quarterEnd.axes[0].top), "quarters: every dot above the line, inside the card");
  for (const state of quarter) {
    check(state.dots.every((each, index) => same(each.box, quarterEnd.dots[index].box)) && same(state.axes[0], quarterEnd.axes[0]) && state.ticks.length === 7, `quarters: with ${state.dots.length} shown, the line and the dots are where they stay`);
  }
  check(oneSize(quarter).size === 1, `quarters: the card keeps one size as it is built up: ${[...oneSize(quarter)].join(" | ")}`);
  check(quarterEnd.titles[0]?.text === "Length (inches)", `quarters: the line's name: ${JSON.stringify(quarterEnd.titles)}`);

  // 5. The outlier pulled in from 21 to 5.
  const outlierStates = await play("outlier", { picture: (_state, index) => (index === 0 ? "start" : undefined) });
  const first = outlierStates[0], end = outlierStates.at(-1);
  const stops = [...new Set(outlierStates.map((state) => state.variables.last))];
  check(JSON.stringify(stops) === "[21,13,9,5]", `outlier: the last value goes from 21 by 13 and 9 to 5: ${JSON.stringify(stops)}`);
  check(first.mean?.text === "Mean 6" && first.median?.text === "Median 4", `outlier: at 21 the mean is 6 and the median 4: ${JSON.stringify([first.mean?.text, first.median?.text])}`);
  check(end.mean?.text === "Mean 3.71" && end.median?.text === "Median 4", `outlier: at 5 the mean is 3.71 and the median 4: ${JSON.stringify([end.mean?.text, end.median?.text])}`);
  const xOn = (state, value) => { const zero = middle(state.ticks[0].box), last = middle(state.ticks.at(-1).box); return zero + (last - zero) * value / 22; };
  for (const state of outlierStates) {
    const now = state.variables.last;
    const mean = (21 + now) / 7;
    check(state.dots.length === 7 && Math.abs(state.dots[6].value - now) < 1e-9 && Math.abs(middle(state.dots[6].box) - xOn(state, now)) < 0.75, `outlier: at ${now} the last dot is over ${now}: ${middle(state.dots[6].box)} against ${xOn(state, now)}`);
    check(state.mean && Math.abs(state.mean.value - mean) < 1e-5 && Math.abs(middle(state.mean.mark) - xOn(state, mean)) < 0.75, `outlier: at ${now} the mean's mark is at ${mean.toFixed(2)}: ${JSON.stringify(state.mean)}`);
    check(state.median && state.median.value === 4 && Math.abs(middle(state.median.mark) - xOn(state, 4)) < 0.75 && Math.abs(middle(state.median.mark) - middle(first.median.mark)) < 0.3, `outlier: at ${now} the median's mark stays at 4: ${JSON.stringify(state.median)}`);
    check(same(state.axes[0], first.axes[0]) && state.ticks.length === 23 && state.ticks.every((tick, index) => same(tick.box, first.ticks[index].box)), `outlier: at ${now} the line has not moved or rescaled`);
    check(state.dots.slice(0, 6).every((each, index) => same(each.box, first.dots[index].box)), `outlier: at ${now} the six written dots have not moved`);
    check(state.dots.every((each) => inside(each.box, state.card)) && inside(state.mean.label, state.card) && inside(state.median.label, state.card), `outlier: at ${now} everything is inside the card`);
    check(apart(state.mean.label, state.median.label), `outlier: at ${now} the two marks' words are apart`);
  }
  check(middle(end.mean.mark) < middle(first.mean.mark) - 40, `outlier: the mean's mark moved left: ${middle(first.mean.mark)} → ${middle(end.mean.mark)}`);
  check(oneSize(outlierStates).size === 1, `outlier: the card keeps one size as the value moves: ${[...oneSize(outlierStates)].join(" | ")}`);
  check(Math.abs(middle(end.dots[6].box) - middle(end.dots[5].box)) < 0.6 && end.dots[6].box.bottom <= end.dots[5].box.top + 0.75, `outlier: landing on 5 the dot sits on the 5 already there: ${JSON.stringify([end.dots[5].box, end.dots[6].box])}`);
  check(outlierStates.every((state) => allApart(state.dots.map((each) => each.box).map((box) => ({ left: box.left + 1, right: box.right - 1, top: box.top + 1, bottom: box.bottom - 1 })))), "outlier: no dot is ever on another");
  check(end.mean.mark.top >= end.axes[0].top && end.median.mark.bottom <= end.axes[0].bottom + 1 && end.median.mark.height > 40, `outlier: the mean is a mark under the line, the median a line up through the dots: ${JSON.stringify([end.mean.mark, end.median.mark])}`);
  // The words are the board's: Chinese on a Chinese board.
  await page.evaluate(() => window.mounted.view.setLocale("zh-CN"));
  const chinese = await page.evaluate(() => window.readChart());
  check(chinese.mean.text === "平均数 3.71" && chinese.median.text === "中位数 4", `outlier: the words follow the board's language: ${JSON.stringify([chinese.mean.text, chinese.median.text])}`);
  await page.evaluate(() => window.mounted.view.setLocale("en-US"));

  // 6. Thirty values, nine of them 5.
  const stack = (await play("stack")).at(-1);
  check(stack.dots.length === 30, `stack: thirty dots: ${stack.dots.length}`);
  const fives = stack.dots.filter((each) => each.value === 5).map((each) => each.box);
  check(fives.length === 9 && fives.every((box, index) => Math.abs(middle(box) - middle(fives[0])) < 0.6 && (index === 0 || box.bottom <= fives[index - 1].top + 0.75)), `stack: nine dots in one column over 5: ${JSON.stringify(fives.map((box) => Math.round(box.top)))}`);
  check(JSON.stringify([...new Set(stack.dots.map((each) => each.level))].sort((a, b) => a - b)) === "[0,1,2,3,4,5,6,7,8]", "stack: levels 0 to 8");
  check(stack.dots.every((each) => inside(each.box, stack.card) && inside(each.box, stack.svg) && each.box.bottom < stack.axes[0].top), "stack: every dot above the line, inside the card");
  const dotCentres = stack.dots.map((each) => ({ ...centre(each.box), width: each.box.width }));
  check(dotCentres.every((a, i) => dotCentres.slice(i + 1).every((b) => Math.hypot(a.x - b.x, a.y - b.y) >= a.width - 0.75)), "stack: no dot on another");
  check(stack.dots.every((each) => each.box.width >= 12), `stack: the dots are still easy to see: ${stack.dots[0].box.width}`);

  // A bar taken past the top of the axis.
  const over = await play("over");
  const overEnd = over.at(-1);
  check(overEnd.variables.n === 14 && overEnd.bars[0].overflow?.side === "above" && Math.abs(overEnd.bars[0].box.top - gridY(overEnd, 10)) < 1, `over: at 14 the bar stops at the top line, marked: ${JSON.stringify(overEnd.bars[0])}`);
  check(overEnd.bars[0].number?.text === "14" && overEnd.bars[0].number.box.bottom <= overEnd.bars[0].overflow.box.top + 1 && inside(overEnd.bars[0].number.box, overEnd.card), `over: its true number is written above the mark: ${JSON.stringify(overEnd.bars[0].number)}`);
  check(over[0].bars[0].overflow === null && over.every((state) => state.grid.length === 11 && same(state.grid[10], over[0].grid[10])) && oneSize(over).size === 1, "over: the scale and the card do not change as the bar grows");
  check(over.every((state) => state.bars.slice(1).every((each, index) => same(each.box, over[0].bars[index + 1].box))), "over: the other bars do not move");

  // The mean and the median as lines across a bar chart.
  const stats = (await play("stats")).at(-1);
  check(stats.mean?.text === "Mean 6.5" && stats.median?.text === "Median 6.5", `stats: the mean and the median of 6, 9, 4, 7: ${JSON.stringify([stats.mean?.text, stats.median?.text])}`);
  const halfway = (gridY(stats, 6) + gridY(stats, 7)) / 2;
  check(Math.abs(centre(stats.mean.mark).y - halfway) < 1 && Math.abs(centre(stats.median.mark).y - halfway) < 1 && stats.mean.mark.width > 300, `stats: both lines cross the chart halfway between 6 and 7: ${JSON.stringify([stats.mean.mark, stats.median.mark])}`);
  check(apart(stats.mean.label, stats.median.label) && inside(stats.mean.label, stats.card) && inside(stats.median.label, stats.card), `stats: the words are apart, inside the card: ${JSON.stringify([stats.mean.label, stats.median.label])}`);
  check(stats.bars.every((each) => apart(each.box, stats.mean.label) && apart(each.box, stats.median.label) && each.box.right <= stats.mean.label.left), "stats: the words are to the right of the bars");

  // Long names wrap under their own bars.
  const names = (await play("names")).at(-1);
  const nameBoxes = names.bars.map((each) => each.label.box);
  check(names.bars.length === 8 && allApart(nameBoxes) && nameBoxes.every((box) => inside(box, names.card)), `names: eight long names, none on another, inside the card: ${JSON.stringify(names.bars.map((each) => each.label.text))}`);
  check(names.bars.some((each) => each.label.text.includes("|")) && names.bars.every((each, index) => Math.abs(middle(each.label.box) - (each.box ? middle(each.box) : middle(each.label.box))) < 1.5 && each.label.text.replaceAll("|", " ") === cases.names.steps[0].beats[0].actions[0].content.categories[index].label), `names: wrapped by words, whole, each under its bar: ${JSON.stringify(names.bars.map((each) => each.label.text))}`);
  check(names.titles[1].box.top >= Math.max(...nameBoxes.map((box) => box.bottom)) - 1 && inside(names.titles[1].box, names.card), "names: the categories' name is under the longest name");
  check(names.bars[6].box && names.bars[6].box.height < 0.5, "names: a bar of 0 has no height");
  const namesZh = (await play("names-zh", { locale: "zh-CN" })).at(-1);
  check(namesZh.key?.text === "每个 ● 代表 5 人", `names-zh: the key in Chinese: ${JSON.stringify(namesZh.key?.text)}`);
  check(JSON.stringify(namesZh.columns.map((column) => column.icons.map((icon) => icon.part).reduce((sum, part) => sum + part, 0))) === "[4,7,2.5,8,1,0]", `names-zh: 4, 7, 2½, 8, 1 and no icons: ${JSON.stringify(namesZh.columns.map((column) => column.icons.length))}`);
  check(allApart(namesZh.columns.map((column) => column.label.box)) && namesZh.columns.every((column) => inside(column.label.box, namesZh.card) && column.icons.every((icon) => inside(icon.box, namesZh.card))), "names-zh: names apart, everything inside the card");
  // A line graph, built up point by point.
  const line = await play("line", { picture: (state) => `step-${state.points.length}` });
  const lineEnd = line.at(-1);
  check(JSON.stringify([...new Set(line.map((state) => state.points.length))]) === "[1,2,3,4,5]", `line: one more point at each step: ${JSON.stringify(line.map((state) => state.points.length))}`);
  check(JSON.stringify(lineEnd.tickLabels.map((label) => label.text)) === JSON.stringify(["10", "12", "14", "16", "18", "20", "22", "24"]), `line: the axis runs 10 to 24, not from 0: ${JSON.stringify(lineEnd.tickLabels.map((label) => label.text))}`);
  [14, 17, 16, 21, 19].forEach((value, index) => {
    const point = lineEnd.points[index];
    // Between two grid lines when the value is odd.
    const at = (value - 10) / 2, y = gridY(lineEnd, Math.floor(at)) + (at % 1) * (gridY(lineEnd, Math.ceil(at)) - gridY(lineEnd, Math.floor(at)));
    check(point && Math.abs(centre(point.box).y - y) < 1, `line: point ${index + 1} sits at ${value} on the scale: ${JSON.stringify(point?.box)}`);
  });
  for (const state of line) {
    const corners = state.points.length > 1 ? state.path : [];
    check(corners.length === (state.points.length > 1 ? state.points.length : 0) && corners.every((corner, index) => Math.hypot(corner.x - centre(state.points[index].box).x, corner.y - centre(state.points[index].box).y) < 1),
      `line: with ${state.points.length} shown, the line joins exactly the points drawn, in order: ${JSON.stringify(corners)}`);
    check(state.points.every((each, index) => same(each.box, lineEnd.points[index].box)) && same(state.grid[0], lineEnd.grid[0]), `line: with ${state.points.length} shown, each point and the scale are where they stay`);
    check(state.pointNames.length === 5 && state.ticks.length === 5, `line: every day's name and mark from the start: ${state.pointNames.length}`);
  }
  check(oneSize(line).size === 1, `line: the card keeps one size as it is built up: ${[...oneSize(line)].join(" | ")}`);
  const xs = lineEnd.points.map((each) => centre(each.box).x);
  check(xs.slice(1).every((x, index) => Math.abs(x - xs[index] - (xs[1] - xs[0])) < 1), `line: the days evenly spaced: ${JSON.stringify(xs)}`);
  check(lineEnd.pointNames.every((name, index) => Math.abs(middle(name.box) - xs[index]) < 1.5 && name.box.top >= lineEnd.axes[1].bottom - 1) && allApart(lineEnd.pointNames.map((name) => name.box)), "line: each day's name under its point, apart");
  check(JSON.stringify(lineEnd.points.map((each) => each.focused)) === "[false,false,false,true,false]", `line: emphasizing chart#p4 marks Thursday only: ${JSON.stringify(lineEnd.points.map((each) => each.focused))}`);
  check(JSON.stringify(lineEnd.titles.map((title) => title.text)) === JSON.stringify(["Temperature (°C)", "Day"]), `line: the names of the value and the days: ${JSON.stringify(lineEnd.titles.map((title) => title.text))}`);
  check([...lineEnd.points.map((each) => each.box), ...lineEnd.pointNames.map((name) => name.box)].every((box) => inside(box, lineEnd.card)), "line: everything inside the card");

  // Years spaced by their numbers.
  const years = (await play("line-years")).at(-1);
  const yx = years.points.map((each) => centre(each.box).x);
  const span = yx[4] - yx[0];
  check(Math.abs((yx[1] - yx[0]) / span - 1 / 20) < 0.01 && Math.abs((yx[3] - yx[0]) / span - 10 / 20) < 0.01, `line-years: 2001 and 2010 lie in proportion: ${JSON.stringify(yx)}`);
  check(JSON.stringify(years.pointNames.map((name) => name.text)) === JSON.stringify(["2000", "2010", "2020"]) || JSON.stringify(years.pointNames.map((name) => name.text)) === JSON.stringify(["2000", "2002", "2010", "2020"]),
    `line-years: the close years' names thinned, the first and last kept: ${JSON.stringify(years.pointNames.map((name) => name.text))}`);
  check(allApart(years.pointNames.map((name) => name.box)) && years.pointNames.every((name) => inside(name.box, years.card)), "line-years: the names written are apart, inside the card");
  check(years.ticks.length === 5, `line-years: every year keeps its mark: ${years.ticks.length}`);

  // A point past the top of its axis.
  const lineOver = await play("line-over");
  const lineOverEnd = lineOver.at(-1);
  const tuesday = lineOverEnd.points[1];
  check(lineOverEnd.variables.t === 30 && tuesday.overflow?.side === "above" && Math.abs(centre(tuesday.box).y - gridY(lineOverEnd, 7)) < 1, `line-over: at 30 Tuesday waits on the top line, marked: ${JSON.stringify(tuesday)}`);
  check(tuesday.number?.text === "30" && inside(tuesday.number.box, lineOverEnd.card), `line-over: its true number is written: ${JSON.stringify(tuesday.number)}`);
  check(JSON.stringify(lineOverEnd.points.map((each) => each.number?.text)) === JSON.stringify(["14", "30", "16", "21", "19"]), `line-over: every point's number: ${JSON.stringify(lineOverEnd.points.map((each) => each.number?.text))}`);
  check(oneSize(lineOver).size === 1 && lineOver.every((state) => state.points.every((each, index) => index === 1 || same(each.box, lineOver[0].points[index].box))), "line-over: the card and the other points do not move");

  // A line graph's pieces have no legend item; the line of best fit keeps its one.
  for (const [name, want] of [["line-built", []], ["line-whole", []], ["best-fit", ["line of best fit"]]]) {
    await page.evaluate(({ events, name }) => window.start(events, name, "en-US"), { events: plotEvents[name], name });
    const legends = [];
    for (;;) {
      const result = await page.evaluate(() => window.step());
      if (result.stuck) check(false, `${name}: the lesson plays through: ${result.stuck}`);
      if (result.done) break;
      legends.push(...(await page.evaluate(() => document.querySelector("#board .plot-curve") ? [[...document.querySelectorAll("#board .plot-legend-item")].map((item) => item.textContent)] : [])));
    }
    await page.waitForTimeout(400);
    legends.push(...(await page.evaluate(() => document.querySelector("#board .plot-curve") ? [[...document.querySelectorAll("#board .plot-legend-item")].map((item) => item.textContent)] : [])));
    check(legends.length > 0, `${name}: the plot draws its lines`);
    check(legends.every((items) => items.length === want.length && items.every((item, index) => item.startsWith(want[index]))), `${name}: legend items ${JSON.stringify(want)} at every step: ${JSON.stringify(legends.at(-1))}`);
  }
  check(errors.length === 0, `page errors: ${errors.join("; ")}`);
} finally {
  await browser.close();
  server.close();
}
if (failures.length) {
  console.error(failures.map((failure) => `FAIL ${failure}`).join("\n"));
  process.exit(1);
}
console.log(`data chart browser checks passed: a bar chart built up bar by bar on a fixed scale, one bar pointed at; the same data in icons of 1 and of 2 with half icons and a key; twelve monthly bars with their names apart; a quarter-inch dot plot built up with fraction labels and stacks; an outlier pulled in while the mean moves and the median stays; thirty dots with a stack of nine; a bar stopped at the top of its axis; a line graph built up point by point off 0, years spaced by number with close names thinned, a point stopped at the top of its axis; a plot line graph with no legend for its pieces and a line of best fit with its own. ${saved.length} screenshots in ${shots}`);
