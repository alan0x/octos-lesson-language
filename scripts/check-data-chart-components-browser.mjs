// Browser checks for the data-chart family as components (decision 0034), with the runtime's own stylesheet. Every
// card here is drawn from a real component call, played by the player:
// - the line graph, the picture graph (a key the lesson gives; a key of 4 with part icons; a key of 1 with a count of
//   500: 200 icons, the over-mark and the count written; twelve columns near the bound), the dot plot (quarters in
//   fractions; thirty 0 to 100 scores; 0, 1 and 200 on coarser ticks, 0 and 1 side by side) and the scatter plot, in
//   English and in Chinese: drawn as their kinds, with their words in the board's language;
// - the dot plot's thirty value controls, each named by its place ("11th value", 「第 11 个数」);
// - a learner's thirty dots on one tick: the card keeps its size and every dot shows;
// - each chart's table at 1024×768 and 1366×768 (decision 0034 修订 2): one path, whoever switches it. Opened by the
//   lesson's set or the learner's switch, it is inside the bottom of the card, under the chart at the card's width,
//   and covers nothing (no dot, tick, word, legend or button of the card); the card is taller by it, the same card
//   either way, and its own size again when the lesson or the learner closes it. Every other control moved from its
//   lowest to its highest value, table open, never resizes the card. CB-01's dot plot (twelve values, 41 and 52 among
//   them) and CB-08's picture graph ("Pencils", unit "pencils", one icon for 1: the key "Each ● stands for 1", the
//   title and the table's heading "Pencils") are checked as the lessons called them. No floating table exists. The
//   chart's size on screen is reported as the camera would fit it.
// The data here is invented for the check. Screenshots are saved in dist/data-chart-components-check/
// (OLL_DATA_CHART_COMPONENTS_SCREENSHOTS names another folder).
import { chromium } from "playwright-core";
import { build } from "esbuild";
import { existsSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { normalizeAuthoringLesson } from "../dist/packages/core/src/index.js";

const place = { relation: "new_region" };
const lesson = (content, beats = []) => ({
  dsl: "octos.lesson", version: "0.1", profile: "authoring",
  lesson: { mode: "explain", language: "en-US", title: "Data charts", goals: ["Look"] },
  steps: [{ key: "s", purpose: "Look", beats: [
    { key: "b", say: "Here it is.", actions: [{ do: "write", as: "card", kind: "component", role: "main_visual", content, place }] },
    ...beats,
  ] }],
  close: { summary: "Done.", focus: ["card"] },
});
const set = (key, target, value) => ({ key, say: "Look.", actions: [{ do: "set", target: `card.${target}`, value }] });
const host = (lessonId) => ({ lessonId, boardId: "b", baseRevision: 0, regionIntent: "new_topic" });

const calls = {
  line: { component: "shared/line_graph@1", args: {
    title: "Temperature this week", value_label: "Temperature", unit: "°C", category_label: "Day", show_values: true,
    points: ["Mon", "Tue", "Wed", "Thu", "Fri"].map((label, index) => ({ label, value: [14, 17, 16, 21, 19][index] })),
  } },
  picture: { component: "shared/picture_graph@1", args: {
    title: "Books read", value_label: "Books read", unit: "books", category_label: "Class", icon_value: 2,
    rows: [["A", 8], ["B", 13], ["C", 6], ["D", 10]].map(([label, value]) => ({ label, value })),
  } },
  picture500: { component: "shared/picture_graph@1", args: {
    title: "Votes", value_label: "Votes", unit: "votes", icon_value: 1, rows: [{ label: "Yes", value: 500 }, { label: "No", value: 120 }],
  } },
  picture12: { component: "shared/picture_graph@1", args: {
    title: "Twelve columns near the bound", value_label: "Count", icon_value: 1,
    rows: Array.from({ length: 12 }, (_, index) => ({ label: `C${index + 1}`, value: 260 - index * 20 })),
  } },
  picture4: { component: "shared/picture_graph@1", args: {
    title: "Books read", value_label: "Books read", unit: "books", icon_value: 4,
    rows: [["A", 10], ["B", 3], ["C", 16]].map(([label, value]) => ({ label, value })),
  } },
  dot: { component: "shared/dot_plot@1", args: {
    title: "Pencil lengths", value_label: "Length", unit: "in", show_mean: true, show_median: true,
    values: [2.25, 2.5, 2.5, 3, 1.75, 2.25, 2.5, 2.75].map((value) => ({ value })),
  } },
  dotWide: { component: "shared/dot_plot@1", args: {
    title: "Three values far apart", value_label: "Value", show_mean: true, show_median: true, values: [0, 1, 200].map((value) => ({ value })),
  } },
  dot100: { component: "shared/dot_plot@1", args: {
    title: "Test scores", value_label: "Score", show_mean: true, show_median: true,
    values: [...Array.from({ length: 28 }, (_, index) => (index * 37) % 101), 0, 100].map((value) => ({ value })),
  } },
  scatter: { component: "shared/scatter_plot@1", args: {
    title: "Hours and scores", x_label: "Hours studied", y_label: "Score", show_best_fit: true, show_own_line: true, own_slope: 4,
    pairs: [[1, 52], [2, 58], [3, 61], [4, 70], [5, 74], [6, 79]].map(([x, y]) => ({ x, y })),
  } },
  // CB-01 (Phase 2B-1 confirming run) and CB-08, as the lessons called them.
  cb01: { component: "shared/dot_plot@1", args: {
    title: "Breath-Holding Times", value_label: "Time", unit: "seconds", show_mean: false, show_median: false,
    values: [18, 22, 25, 25, 27, 30, 30, 30, 33, 35, 41, 52].map((value) => ({ value })),
  } },
  cb08: { component: "shared/picture_graph@1", args: {
    title: "Pencils in the Box", value_label: "Pencils", category_label: "Color", unit: "pencils",
    rows: [{ label: "Red", value: 5 }, { label: "Other", value: 10 }],
  } },
  // Twelve bars: the largest table, opened by the learner, must come into view (the card grows past the screen).
  bar12: { component: "shared/bar_chart@1", args: {
    title: "Twelve months", value_label: "Rain", unit: "mm",
    rows: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((label, index) => ({ label, value: [3, 5, 8, 6, 9, 12, 14, 13, 9, 7, 4, 2][index] })),
  } },
  bar: { component: "shared/bar_chart@1", args: {
    title: "Fruit we like", value_label: "Votes", category_label: "Fruit",
    rows: [["apples", 7], ["bananas", 9], ["oranges", 4], ["pears", 6]].map(([label, value]) => ({ label, value })),
  } },
};
const TABLE_CHARTS = ["line", "picture", "dot", "dot100", "scatter", "bar", "bar12", "cb01", "cb08"];
const withArgs = (call, extra) => ({ ...call, args: { ...call.args, ...extra } });
const cases = {
  ...Object.fromEntries(Object.entries(calls).map(([name, call]) => [name, lesson(call)])),
  // Each chart's table: kept by the lesson (a set after the call), or never shown by it.
  ...Object.fromEntries(TABLE_CHARTS.map((name) => [`${name}-kept`, lesson(calls[name], [set("t", "show_table", true)])])),
  // The lesson shows the table, then hides it.
  ...Object.fromEntries(TABLE_CHARTS.map((name) => [`${name}-hid`, lesson(calls[name], [set("t", "show_table", true), set("u", "show_table", false)])])),
  "dot100-hidden": lesson(withArgs(calls.dot100, { shown: 12 }), [set("t", "show_table", true)]),
};
const events = Object.fromEntries(Object.entries(cases).map(([name, authored]) => [name, normalizeAuthoringLesson(authored, host(name))]));

const bundle = await build({
  stdin: { contents: `
    import "./packages/web-runtime/styles.css";
    import { mountInfiniteBoard } from "./packages/web-runtime/src/board-view.ts";
    import { BrowserLessonSession, LocalPlaybackStore } from "./packages/web-runtime/src/runtime.ts";
    import { ComponentControlsView, componentControlModels, componentControlWords } from "./packages/web-runtime/src/component-cards.ts";
    Object.assign(window, { mountInfiniteBoard, BrowserLessonSession, LocalPlaybackStore, ComponentControlsView, componentControlModels, componentControlWords });
  `, resolveDir: process.cwd(), loader: "ts" },
  bundle: true, format: "esm", platform: "browser", write: false, outdir: "/out",
  loader: { ".woff2": "empty", ".woff": "empty", ".ttf": "empty", ".svg": "text" },
});
const js = bundle.outputFiles.find((file) => file.path.endsWith(".js")).contents;
const css = bundle.outputFiles.find((file) => file.path.endsWith(".css"))?.contents ?? "";
const server = createServer((request, response) => {
  response.setHeader("Content-Type", request.url === "/probe.js" ? "text/javascript" : request.url === "/probe.css" ? "text/css" : "text/html");
  response.end(request.url === "/probe.js" ? js : request.url === "/probe.css" ? css
    : '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/probe.css"><div id="board" style="position:fixed;inset:0"></div><div id="controls" style="position:fixed;left:0;top:0;width:520px;background:#fff"></div><script type="module" src="/probe.js"></script>');
});
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
const executablePath = process.env.OLL_CHROME_PATH ?? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((path) => existsSync(path));
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
const shots = process.env.OLL_DATA_CHART_COMPONENTS_SCREENSHOTS ?? fileURLToPath(new URL("../dist/data-chart-components-check", import.meta.url));
mkdirSync(shots, { recursive: true });
const saved = [];
const failures = [];
const report = [];
const check = (condition, message) => { if (!condition) failures.push(message); };
try {
  for (const [width, height] of [[1366, 768], [1024, 768]]) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2 });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForFunction(() => window.BrowserLessonSession);
    await page.evaluate(() => {
      window.start = (events, locale) => {
        document.querySelector("#board").replaceChildren();
        document.querySelector("#controls").replaceChildren();
        window.session = new window.BrowserLessonSession(events, new window.LocalPlaybackStore(), `p:${Math.random()}`, { reducedMotion: true });
        for (let index = 0; index < 50 && window.session.projection.status !== "completed"; index += 1) window.session.advance();
        window.mounted = window.mountInfiniteBoard(document.querySelector("#board"));
        window.mounted.view.setLocale(locale);
        window.id = Object.keys(window.session.projection.board.nodes).find((key) => window.session.projection.board.nodes[key].kind === "component");
        window.mounted.view.render(window.session.projection.board);
      };
      // As a host plays it: each operation rendered, so the teaching camera frames the card as the lesson writes it.
      window.startFramed = (events, locale) => {
        document.querySelector("#board").replaceChildren();
        window.session = new window.BrowserLessonSession(events, new window.LocalPlaybackStore(), `p:${Math.random()}`, { reducedMotion: true });
        window.mounted = window.mountInfiniteBoard(document.querySelector("#board"));
        window.mounted.view.setLocale(locale);
        for (let index = 0; index < 50 && window.session.projection.status !== "completed"; index += 1) {
          window.session.advance();
          window.mounted.view.render(window.session.projection.board, window.session.currentOperation);
        }
        window.id = Object.keys(window.session.projection.board.nodes).find((key) => window.session.projection.board.nodes[key].kind === "component");
      };
      window.learner = (path, value) => {
        window.session.changeStudentParameter(window.id, path, value, "mouse");
        window.mounted.view.render(window.session.projection.board);
      };
      // As a host wires them: OLL's own words for its controls, in the host's language (owner, 2026-12-07).
      window.controlsFor = (locale) => {
        const controls = document.querySelector("#controls");
        controls.replaceChildren();
        const view = new window.ComponentControlsView(controls, () => undefined, (source, values) => window.componentControlWords(source, values, locale));
        view.render(window.componentControlModels(window.session.projection.board));
        window.section = controls.querySelector(".oll-component-controls-rows > summary")?.textContent ?? null;
        return [...controls.querySelectorAll(".oll-component-control")].map((control) => ({
          path: control.dataset.key.split("|")[1], label: control.querySelector(".oll-component-control-label").textContent,
          aria: control.querySelector("input, select").getAttribute("aria-label"),
        }));
      };
      // What of the card the table covers: every drawn part of the card (not the table) whose box meets the table's.
      window.covered = () => {
        const card = document.querySelector("#board .board-node");
        const table = card.querySelector(":scope > .component-table");
        if (!table) return [];
        const t = table.getBoundingClientRect();
        return [...card.querySelectorAll("*")].filter((element) => !table.contains(element) && !element.contains(table)).flatMap((element) => {
          const r = element.getBoundingClientRect();
          if (r.width <= 0 || r.height <= 0 || getComputedStyle(element).visibility === "hidden") return [];
          const across = Math.min(r.right, t.right) - Math.max(r.left, t.left), down = Math.min(r.bottom, t.bottom) - Math.max(r.top, t.top);
          return across > 0.5 && down > 0.5 ? [`${element.tagName.toLowerCase()}.${[...element.classList].join(".")} ${element.textContent?.slice(0, 20) ?? ""}`] : [];
        });
      };
      // Every adjustable control but show_table, with its lowest and highest value (the learner's reach).
      window.sliders = () => window.componentControlModels(window.session.projection.board)
        .filter((model) => model.path !== "show_table" && !model.hidden && (model.type === "number" || model.type === "integer"))
        .map((model) => ({ path: model.path, min: model.min, max: model.max }));
      window.read = () => {
        const card = document.querySelector("#board .board-node");
        const box = (element) => { if (!element) return null; const r = element.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height }; };
        const drawing = card.querySelector("svg.data-chart-preview") ?? card.querySelector(".plot-explorer-body");
        const table = card.querySelector(":scope > .component-table");
        const svg = card.querySelector("svg.data-chart-preview");
        const node = window.session.projection.board.nodes[window.id];
        return {
          kind: card.dataset.kind, placement: card.dataset.tablePlacement ?? null,
          card: box(card), own: { width: card.offsetWidth, height: card.offsetHeight }, drawing: box(drawing), drawingWidth: drawing ? (drawing.clientWidth || drawing.offsetWidth || 0) : 0,
          table: table ? { box: box(table), float: table.classList.contains("component-table-float"), heads: [...table.querySelectorAll("th")].map((cell) => cell.textContent), cells: [...table.querySelectorAll("td")].map((cell) => cell.textContent), lines: table.querySelectorAll("tbody tr").length } : null,
          texts: svg ? [...svg.querySelectorAll("text")].map((text) => text.textContent).filter(Boolean) : [...card.querySelectorAll(".plot-legend-item, .plot-axis-label, .board-node-title, h3")].map((element) => element.textContent),
          legend: [...card.querySelectorAll(".plot-legend-item")].map((row) => row.textContent),
          dots: svg ? [...svg.querySelectorAll(".data-chart-dot-mark")].map((dot) => ({ cx: Number(dot.getAttribute("cx")), cy: Number(dot.getAttribute("cy")) })) : [],
          icons: svg ? svg.querySelectorAll(".data-chart-icon").length : 0,
          frame: node.content.frame,
          floats: document.querySelectorAll(".component-table-float").length,
          fit: { width: window.mounted.view.cardFitWidth(), height: window.mounted.view.cardFitHeight() },
        };
      };
    });
    const shot = async (name) => {
      await page.waitForTimeout(400);
      const path = `${shots}/${width}-${name}.png`;
      const card = await page.evaluate(() => { const r = document.querySelector("#board .board-node").getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; });
      const x = Math.max(0, card.x - 16), y = Math.max(0, card.y - 16);
      await page.screenshot({ path, clip: { x, y, width: Math.min(width - x, card.width + 32), height: Math.min(height - y, card.height + 32) } });
      saved.push(path);
    };
    const open = async (name, locale = "en-US") => {
      await page.evaluate(({ events, locale }) => window.start(events, locale), { events: events[name], locale });
      await page.waitForTimeout(500);
      return page.evaluate(() => window.read());
    };
    // The chart's scale as the camera fits the card on this screen (largest zoom 1.3), and its width on screen.
    const onScreen = (state) => {
      const scale = Math.min(1.3, state.fit.width / state.own.width, state.fit.height / state.own.height);
      return { scale: Number(scale.toFixed(3)), chart: Math.round(state.drawingWidth * scale) };
    };

    // 1. Every chart from a real call, in English and Chinese (on the larger screen).
    if (width === 1366) {
      for (const locale of ["en-US", "zh-CN"]) {
        const tag = locale.slice(0, 2);
        for (const name of ["line", "picture", "picture4", "picture500", "picture12", "dot", "dot100", "dotWide", "scatter"]) {
          const state = await open(name, locale);
          check(state.kind === (name === "scatter" ? "plot" : "data_chart"), `${tag} ${name}: drawn as its kind: ${state.kind}`);
          await shot(`${name}-${tag}`);
          if (name === "picture") {
            const key = state.texts.find((text) => /stands for|代表/u.test(text)) ?? state.texts.join(" | ");
            check(tag === "en" ? /2 books/u.test(key) : /2/u.test(key) && /代表/u.test(key), `${tag} picture: the key in the board's language, one icon for 2: ${key}`);
          }
          if (name === "scatter") {
            check(state.legend.length === 2, `${tag} scatter: two legend rows: ${state.legend}`);
            if (tag === "en") check(state.legend.every((row) => !row.includes("（")) && state.legend[0].startsWith("line of best fit (y = ") && state.legend[1] === "line fitted by eye (y = 4x + 51)", `en scatter: the legend in English brackets: ${state.legend}`);
            else check(state.legend[0].startsWith("最佳拟合线（y = ") && state.legend[1] === "目测拟合线（y = 4x + 51）", `zh scatter: the legend in Chinese: ${state.legend}`);
          }
          if (name === "dot") check(tag === "en" ? state.texts.some((text) => text.startsWith("Mean")) : state.texts.some((text) => text.startsWith("平均数")), `${tag} dot: the mean's word in the board's language: ${state.texts.slice(0, 20)}`);
          if (name === "picture500") {
            const count = await page.evaluate(() => [...document.querySelectorAll("svg.data-chart-preview .data-chart-column")].map((column) => ({ icons: column.querySelectorAll(".data-chart-icon").length, over: Boolean(column.querySelector(".data-chart-overflow")), count: column.querySelector(".data-chart-value")?.textContent ?? null })));
            check(JSON.stringify(count) === JSON.stringify([{ icons: 200, over: true, count: "500" }, { icons: 120, over: false, count: null }]), `${tag} picture500: 200 icons, the over-mark and the count: ${JSON.stringify(count)}`);
          }
          if (name === "picture4") {
            const parts = await page.evaluate(() => [...document.querySelectorAll("svg.data-chart-preview .data-chart-icon-part")].map((icon) => icon.dataset.part));
            check(JSON.stringify(parts) === JSON.stringify(["0.5", "0.75"]), `${tag} picture4: part icons of a key of 4: ${parts}`);
          }
          if (name === "dotWide") {
            const dots = await page.evaluate(() => [...document.querySelectorAll("svg.data-chart-preview .data-chart-dot-mark")].map((dot) => ({ cx: Number(dot.getAttribute("cx")), cy: Number(dot.getAttribute("cy")), r: Number(dot.getAttribute("r")) })));
            check(dots.length === 3 && dots[1].cx > dots[0].cx && dots[0].cy === dots[1].cy && dots.every((dot) => dot.r >= 2.5), `${tag} dotWide: 0 and 1 side by side at their values, never stacked: ${JSON.stringify(dots)}`);
          }
          if ((name === "dot100" || name === "dotWide") && tag === "en") report.push({ chart: name, dotRadius: Number(await page.evaluate(() => document.querySelector("svg.data-chart-preview .data-chart-dot-mark")?.getAttribute("r"))), frame: state.frame });
          if (name.startsWith("picture") && tag === "en") report.push({ chart: name, icons: state.icons, iconRadius: Number(await page.evaluate(() => document.querySelector("svg.data-chart-preview .data-chart-icon")?.getAttribute("r"))) });
        }
      }
      // 2. Thirty values, each control named by its place, in English and Chinese.
      await open("dot100", "en-US");
      const english = await page.evaluate(() => window.controlsFor("en-US"));
      const values = english.filter((control) => control.path.startsWith("values."));
      check(values.length === 30, `dot plot: a control per value: ${values.length}`);
      const named = [10, 11, 12, 20, 21, 22].map((index) => values[index]?.label);
      check(JSON.stringify(named) === JSON.stringify(["11th value", "12th value", "13th value", "21st value", "22nd value", "23rd value"]), `dot plot: values named by their place: ${named}`);
      check(JSON.stringify(english.filter((control) => !control.path.startsWith("values.")).map((control) => control.label)) === JSON.stringify(["Values shown", "Mean", "Median", "Show table"]), `dot plot: its controls' words: ${english.map((control) => control.label)}`);
      check(english.every((control) => control.aria === control.label && !/[{}\u2e80-\u9fff]/u.test(control.aria)), `dot plot: aria-labels in English, filled: ${english.map((control) => control.aria)}`);
      check(await page.evaluate(() => window.section) === "Values", `dot plot: its values' section in English: ${await page.evaluate(() => window.section)}`);
      // The values' section open, the whole list in one picture.
      await page.evaluate(() => { const controls = document.querySelector("#controls"); controls.style.position = "absolute"; controls.querySelector("details").open = true; });
      await page.waitForTimeout(200);
      await page.locator("#controls").screenshot({ path: `${shots}/${width}-dot100-controls-en.png` });
      // The list scrolls: the 11th to 13th and the 21st to 23rd values in sight.
      for (const row of [11, 21]) {
        await page.evaluate((row) => document.querySelector(`#controls [data-key$='|values.r${row}.value']`).scrollIntoView({ block: "start" }), row);
        await page.waitForTimeout(150);
        await page.locator("#controls").screenshot({ path: `${shots}/${width}-dot100-controls-en-${row}.png` });
        saved.push(`${shots}/${width}-dot100-controls-en-${row}.png`);
      }
      saved.push(`${shots}/${width}-dot100-controls-en.png`);
      await open("dot100", "zh-CN");
      const chinese = (await page.evaluate(() => window.controlsFor("zh-CN"))).filter((control) => control.path.startsWith("values."));
      check(JSON.stringify([10, 20, 22].map((index) => chinese[index]?.label)) === JSON.stringify(["第 11 个数", "第 21 个数", "第 23 个数"]), `dot plot zh: values named by their place: ${chinese.map((control) => control.label).slice(9, 13)}`);
      check(chinese.every((control) => control.aria === control.label), `dot plot zh: aria-labels as the labels: ${chinese.map((control) => control.aria).slice(9, 13)}`);

      // 3. A learner's thirty dots on one tick: one card size, thirty dots shown.
      const before = await open("dot100", "en-US");
      await page.evaluate(() => { for (let index = 1; index <= 30; index += 1) window.learner(`values.r${index}.value`, 50); });
      await page.waitForTimeout(400);
      const piled = await page.evaluate(() => window.read());
      const places = new Set(piled.dots.map((dot) => `${dot.cx.toFixed(1)},${dot.cy.toFixed(1)}`));
      check(piled.own.width === before.own.width && piled.own.height === before.own.height && JSON.stringify(piled.frame) === JSON.stringify(before.frame), `dot plot: a learner's pile keeps the card and its frame: ${JSON.stringify([before.own, piled.own])}`);
      check(piled.dots.length === 30 && places.size === 30, `dot plot: thirty dots on one tick, each in its own place: ${piled.dots.length} / ${places.size}`);
      await shot("dot100-piled-en");
    }

    // 4. The tables (decision 0034 修订 2): one path, opened by the lesson or the learner, inside the bottom of the card.
    const tableInside = (state, label) => {
      if (!state.table) return check(false, `${label}: a table`);
      const inside = state.table.box.left >= state.card.left - 1 && state.table.box.right <= state.card.right + 1 && state.table.box.bottom <= state.card.bottom + 1;
      check(inside && state.table.box.top >= state.drawing.bottom - 1, `${label}: the table inside the bottom of the card, under the drawing: ${JSON.stringify([state.table.box, state.drawing, state.card])}`);
      check(Math.abs(state.table.box.width - state.drawing.width) < 40, `${label}: the table at the card's width: ${state.table.box.width} against ${state.drawing.width}`);
      check(state.floats === 0, `${label}: no floating table`);
    };
    for (const name of TABLE_CHARTS) {
      const plain = await open(name);
      const kept = await open(`${name}-kept`);
      tableInside(kept, `${width} ${name} (lesson)`);
      const keptCovers = await page.evaluate(() => window.covered());
      check(keptCovers.length === 0, `${width} ${name} (lesson): the table covers nothing: ${keptCovers.slice(0, 6).join(" | ")}`);
      check(kept.own.width === plain.own.width && kept.own.height > plain.own.height, `${width} ${name} (lesson): the card grows down by the table: ${JSON.stringify([plain.own, kept.own])}`);
      check(Math.abs(kept.drawingWidth - plain.drawingWidth) < 1, `${width} ${name}: the chart keeps its width: ${kept.drawingWidth} against ${plain.drawingWidth}`);
      await shot(`${name}-table-lesson`);
      // The lesson hides it again: the card is its own size.
      const hid = await open(`${name}-hid`);
      check(!hid.table && hid.own.width === plain.own.width && hid.own.height === plain.own.height, `${width} ${name}: the lesson hides the table, the card is its own size: ${JSON.stringify([plain.own, hid.own])}`);
      // The learner opens it on a card whose lesson never showed it: the same card as the lesson's.
      await open(name);
      await page.evaluate(() => window.learner("show_table", true));
      await page.waitForTimeout(300);
      const opened = await page.evaluate(() => window.read());
      tableInside(opened, `${width} ${name} (learner)`);
      const covers = await page.evaluate(() => window.covered());
      check(covers.length === 0, `${width} ${name} (learner): the table covers nothing: ${covers.slice(0, 6).join(" | ")}`);
      check(opened.own.width === kept.own.width && opened.own.height === kept.own.height, `${width} ${name}: the learner's table is the lesson's: ${JSON.stringify([kept.own, opened.own])}`);
      // The card the learner grew is whole on screen: the camera brings it into view when it is not.
      await page.waitForTimeout(500);
      const shown = await page.evaluate(() => window.read());
      check(shown.card.top >= -1 && shown.card.bottom <= height + 1 && shown.card.left >= -1 && shown.card.right <= width + 1, `${width} ${name} (learner): the grown card is whole on screen: ${JSON.stringify(shown.card)}`);
      await shot(`${name}-table-learner`);
      // Every other control from its lowest to its highest value, the table open: the card keeps its size.
      const sliders = await page.evaluate(() => window.sliders());
      for (const { path, min, max } of sliders) {
        for (const value of [min, max]) {
          await page.evaluate(({ path, value }) => window.learner(path, value), { path, value });
          const moved = await page.evaluate(() => ({ own: { width: document.querySelector("#board .board-node").offsetWidth, height: document.querySelector("#board .board-node").offsetHeight } }));
          check(moved.own.width === opened.own.width && moved.own.height === opened.own.height, `${width} ${name}: ${path} = ${value} with the table open keeps the card's size: ${JSON.stringify([opened.own, moved.own])}`);
        }
      }
      // The learner closes it: the card is its own size again.
      await page.evaluate(() => window.learner("show_table", false));
      await page.waitForTimeout(200);
      const closed = await page.evaluate(() => window.read());
      check(!closed.table && closed.own.width === plain.own.width && closed.own.height === plain.own.height, `${width} ${name}: the learner closes the table, the card is its own size: ${JSON.stringify([plain.own, closed.own])}`);
      report.push({ screen: `${width}x${height}`, chart: name, without: onScreen(plain), with: onScreen(kept), card: [plain.own, kept.own], sliders: sliders.length });
    }
    // The teaching camera framed the card; the learner's table then grows it past the screen: the camera brings the
    // whole card, its table included, into view (it zooms out only as needed, never in).
    for (const name of ["bar12", "scatter", "dot100", "cb01"]) {
      await page.evaluate(({ events }) => window.startFramed(events, "en-US"), { events: events[name] });
      await page.waitForTimeout(900);
      await page.evaluate(() => window.session.changeStudentParameter(window.id, "show_table", true, "mouse"));
      await page.evaluate(() => window.mounted.view.render(window.session.projection.board, window.session.currentOperation));
      await page.waitForTimeout(900);
      const framed = await page.evaluate(() => window.read());
      check(framed.table && framed.card.top >= -1 && framed.card.bottom <= height + 1 && framed.table.box.bottom <= height + 1, `${width} ${name} (framed, learner): the grown card and its table whole on screen: ${JSON.stringify([framed.card, framed.table?.box])}`);
      if (name === "bar12") await shot("bar12-table-learner-framed");
    }
    // CB-01: the learner's table covers none of the dots or ticks, 41 and 52 among them.
    await open("cb01");
    await page.evaluate(() => window.learner("show_table", true));
    await page.waitForTimeout(300);
    const cb01 = await page.evaluate(() => {
      const card = document.querySelector("#board .board-node");
      const table = card.querySelector(":scope > .component-table").getBoundingClientRect();
      const svg = card.querySelector("svg.data-chart-preview");
      const marks = [...svg.querySelectorAll(".data-chart-dot-mark, .data-chart-tick, text")].map((mark) => mark.getBoundingClientRect());
      const labels = [...svg.querySelectorAll("text")].map((text) => text.textContent);
      return { labels, lowest: Math.max(...marks.map((mark) => mark.bottom)), tableTop: table.top, values: [...card.querySelectorAll(".component-table td")].map((cell) => cell.textContent) };
    });
    check(cb01.labels.includes("40") && cb01.labels.includes("50") && cb01.lowest <= cb01.tableTop + 0.5, `${width} CB-01: every dot, tick and label above the table: ${JSON.stringify([cb01.lowest, cb01.tableTop])}`);
    check(cb01.values.slice(0, 12).join(",") === "18,22,25,25,27,30,30,30,33,35,41,52", `${width} CB-01: the table's values: ${cb01.values}`);
    // CB-08: the key and the value's words.
    const cb08 = await open("cb08-kept");
    const key = cb08.texts.find((text) => /stands for/u.test(text)) ?? "";
    check(key === "Each ● stands for 1", `${width} CB-08: the key: ${key}`);
    check(cb08.texts.includes("Pencils") && !cb08.texts.some((text) => /pencils\)/iu.test(text)), `${width} CB-08: "Pencils" written once: ${cb08.texts}`);
    check(JSON.stringify(cb08.table?.heads) === JSON.stringify(["Color", "Pencils"]), `${width} CB-08: the table's headings: ${cb08.table?.heads}`);
    // The dot plot's grid: the values in order, those not drawn blank; ten a line.
    const hidden = await open("dot100-hidden");
    if (hidden.table) {
      const filled = hidden.table.cells.filter((cell) => cell !== "").length;
      check(filled === 12 && hidden.table.cells.length >= 30 && hidden.table.cells.slice(0, 12).every((cell) => cell !== ""), `${width} dot plot: the first 12 values written, the rest blank: ${hidden.table.cells}`);
      check(hidden.table.lines === 3, `${width} dot plot: ten values a line: ${hidden.table.lines}`);
    } else check(false, `${width} dot plot: the lesson's table`);
    await shot("dot100-hidden-table");
    check(errors.length === 0, `${width}: page errors: ${errors.join("; ")}`);
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
console.log(JSON.stringify(report, null, 1));
if (failures.length) {
  console.error(failures.map((failure) => `FAIL ${failure}`).join("\n"));
  process.exit(1);
}
console.log(`data chart component browser checks passed: the line graph, picture graph (a key of 2; a key of 4 with part icons; 500 in icons of 1: 200 icons, the over-mark and the count; twelve columns near the bound), dot plot (quarters; thirty 0 to 100 scores; 0, 1 and 200) and scatter plot drawn from real calls in English and Chinese; thirty value controls named by place; a learner's thirty dots on one tick in one card size; each chart's table, opened by the lesson or the learner, inside the bottom of the card covering nothing, the card its own size again when closed and never resized by a slider, at 1366×768 and 1024×768; CB-01's and CB-08's calls. ${saved.length} screenshots in ${shots}`);
