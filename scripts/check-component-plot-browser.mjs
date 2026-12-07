// Browser checks for a component card's plot (decision 0032, Phase 2B-1: the scatter plot's two lines), with the
// runtime's own stylesheet. The board is drawn as the player presents a component plot (`componentPlotContent`,
// `scatterPlotLines`), with a frame that stays put, and changed the ways a component card changes:
// - the line of best fit appears (two points), its y values move, the line fitted by eye is switched on and off, the
//   best fit is switched off, every point is moved to one x, and a long equation is written;
// - through all of it the plot is redrawn in place (the same body and drawing), so exploring, the learner's pan and
//   zoom, and the drawing's focus stay;
// - each line keeps its own colour whichever lines are drawn (best fit teal, the line by eye pink), and its own legend
//   row, one line high, drawn or not, with the reason when there is no line of best fit; no boxes to hide a line and
//   never the hidden-curve message; the card keeps one height, in English and in Chinese, the explore readout inside it;
// - a lesson's own plot with two curves is unchanged: boxes to hide each, colours by position, the hidden-curve
//   message, even when its content carries the component fields.
// The data here is invented for the check. Screenshots are saved in dist/component-plot-check/
// (OLL_COMPONENT_PLOT_SCREENSHOTS names another folder).
import { chromium } from "playwright-core";
import { build } from "esbuild";
import { existsSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { normalizeAuthoringLesson } from "../dist/packages/core/src/index.js";

const host = (lessonId) => ({ lessonId, boardId: "b", baseRevision: 0, regionIntent: "new_topic" });
const plotLesson = (content) => ({
  dsl: "octos.lesson", version: "0.1", profile: "authoring",
  lesson: { mode: "explain", language: "en-US", title: "Plot", goals: ["Look"] },
  steps: [{ key: "s", purpose: "Look", beats: [{ key: "b", say: "Here it is.", actions: [{ do: "write", as: "card", kind: "plot", role: "main_visual", content, place: { relation: "new_region" } }] }] }],
  close: { summary: "Done.", focus: ["card"] },
});
const axes = { x: { min: 0, max: 6, label: "hours" }, y: { min: 0, max: 8, label: "score" } };
// A shell: the board a lesson's plot card gives, whose node the check then draws as a component's plot.
const shell = normalizeAuthoringLesson(plotLesson({ title: "Hours and scores", axes, curves: [{ as: "c", expression: "x" }] }), host("shell"));
// A lesson's own plot with two curves, carrying the component fields it can write but that only a component's plot reads.
const plain = normalizeAuthoringLesson(plotLesson({
  title: "Two lines", axes, curves: [{ as: "f", expression: "x+1", label: "f", plotSeries: 5 }, { as: "g", expression: "0.5*x", label: "g", plotSeries: 5 }],
  legend_rows: [{ id: "f", series: 3, drawn: true, text: "written" }],
}), host("plain"));

const bundle = await build({
  stdin: { contents: `
    import "./packages/web-runtime/styles.css";
    import { mountInfiniteBoard } from "./packages/web-runtime/src/board-view.ts";
    import { BrowserLessonSession, LocalPlaybackStore } from "./packages/web-runtime/src/runtime.ts";
    import { COMPONENT_PLOT_WORDS, componentPlotContent, scatterPlotLines } from "./packages/web-runtime/src/component-cards.ts";
    import { fitLine } from "./packages/plugin-shared/src/data-chart-plot.ts";
    import { setBoardUiLocale, ui } from "./packages/web-runtime/src/ui-localization.ts";
    Object.assign(window, { mountInfiniteBoard, BrowserLessonSession, LocalPlaybackStore, COMPONENT_PLOT_WORDS, componentPlotContent, scatterPlotLines, fitLine, setBoardUiLocale, ui });
  `, resolveDir: process.cwd(), loader: "ts" },
  bundle: true, format: "esm", platform: "browser", write: false, outdir: "/out",
  loader: { ".woff2": "empty", ".woff": "empty", ".ttf": "empty", ".svg": "text" },
});
const js = bundle.outputFiles.find((file) => file.path.endsWith(".js")).contents;
const css = bundle.outputFiles.find((file) => file.path.endsWith(".css"))?.contents ?? "";
const server = createServer((request, response) => {
  response.setHeader("Content-Type", request.url === "/probe.js" ? "text/javascript" : request.url === "/probe.css" ? "text/css" : "text/html");
  response.end(request.url === "/probe.js" ? js : request.url === "/probe.css" ? css
    : '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/probe.css"><div id="board" style="position:relative;width:1000px;height:720px"></div><script type="module" src="/probe.js"></script>');
});
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
const executablePath = process.env.OLL_CHROME_PATH ?? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((path) => existsSync(path));
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
const shots = process.env.OLL_COMPONENT_PLOT_SCREENSHOTS ?? fileURLToPath(new URL("../dist/component-plot-check", import.meta.url));
mkdirSync(shots, { recursive: true });
const saved = [];
const failures = [];
const check = (condition, message) => { if (!condition) failures.push(message); };
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 720 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.BrowserLessonSession);
  await page.evaluate(() => {
    window.start = (events, locale) => {
      document.querySelector("#board").replaceChildren();
      const session = new window.BrowserLessonSession(events, new window.LocalPlaybackStore(), `p:${Math.random()}`, { reducedMotion: true });
      for (let index = 0; index < 50 && session.projection.status !== "completed"; index += 1) session.advance();
      window.session = session;
      window.mounted = window.mountInfiniteBoard(document.querySelector("#board"));
      window.mounted.view.setLocale(locale);
      window.base = structuredClone(session.projection.board);
      window.mounted.view.render(window.base);
      // The board's words in its language, as the player passes them to the presenter.
      const words = document.createElement("div");
      window.setBoardUiLocale(words, locale);
      window.words = { noSolution: "", ...Object.fromEntries(Object.entries(window.COMPONENT_PLOT_WORDS).map(([key, source]) => [key, window.ui(words, source)])) };
    };
    // Draws the card as a scatter plot component's picture: the points shown, its line of best fit (on or off) and its
    // line by eye (a slope and a height, or off).
    window.drawScatter = ({ points, fit = true, own = "off" }) => {
      const board = structuredClone(window.base);
      const id = Object.keys(board.nodes).find((key) => board.nodes[key].kind === "plot");
      const line = fit ? window.fitLine(points) : "off";
      const content = window.componentPlotContent(
        { title: "Hours and scores", axes: { x: { min: 0, max: 6, label: "hours" }, y: { min: 0, max: 8, label: "score" } }, points: points.map((point, index) => ({ id: `p${index + 1}`, x: point.x, y: point.y, label: "" })) },
        window.scatterPlotLines(line, own, window.words),
      );
      board.nodes[id] = { ...board.nodes[id], component: "shared/scatter_plot@1", content };
      window.mounted.view.render(board);
    };
    window.read = () => {
      const card = document.querySelector("#board .board-node[data-kind=plot]");
      const body = card.querySelector(".plot-explorer-body");
      const svg = body?.querySelector("svg");
      const box = (element) => { const r = element.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, height: r.height }; };
      const readout = card.querySelector(".plot-probe-readout");
      return {
        bodyKept: body?.dataset.mark === "kept", svgKept: svg?.dataset.mark === "kept",
        exploring: card.querySelector(".plot-toolbar [data-action=explore]")?.getAttribute("aria-pressed") === "true",
        zoomKept: card.querySelector(".plot-toolbar [data-action=restore]")?.hidden === false,
        focused: document.activeElement === svg,
        card: box(card),
        curves: [...card.querySelectorAll(".plot-curve")].map((curve) => ({ series: [...curve.classList].find((name) => name.startsWith("plot-series-")), stroke: getComputedStyle(curve).stroke })),
        rows: [...card.querySelectorAll(".plot-legend-item")].map((row) => ({
          line: row.dataset.line ?? null, cls: row.className, text: row.textContent, box: box(row),
          swatch: getComputedStyle(row, "::before").borderTopColor, checkbox: Boolean(row.querySelector("input")),
          oneLine: row.querySelector(".plot-legend-text") ? row.querySelector(".plot-legend-text").getBoundingClientRect().height < 24 : null,
        })),
        legend: card.querySelector(".plot-legend") ? box(card.querySelector(".plot-legend")) : null,
        readout: readout ? { shown: !readout.hidden && getComputedStyle(readout).visibility !== "hidden", text: readout.textContent, box: box(readout) } : null,
        toolbar: [...card.querySelectorAll(".plot-toolbar button")].map((button) => button.dataset.action),
      };
    };
  });
  const shot = async (name) => {
    await page.waitForTimeout(300);
    const path = `${shots}/${name}.png`;
    const card = await page.evaluate(() => { const r = document.querySelector("#board .board-node[data-kind=plot]").getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; });
    const x = Math.max(0, card.x - 16), y = Math.max(0, card.y - 16);
    await page.screenshot({ path, clip: { x, y, width: Math.min(1000 - x, card.width + 32), height: Math.min(720 - y, card.height + 32) } });
    saved.push(path);
  };
  const inside = (inner, outer, slack = 1) => inner.left >= outer.left - slack && inner.right <= outer.right + slack && inner.top >= outer.top - slack && inner.bottom <= outer.bottom + slack;
  const data = [{ x: 1, y: 2 }, { x: 2, y: 3 }, { x: 3, y: 5 }, { x: 4, y: 4 }, { x: 5, y: 6 }];
  const teal = "rgb(35, 135, 124)", pink = "rgb(185, 88, 115)";

  for (const locale of ["en-US", "zh-CN"]) {
    const tag = locale.slice(0, 2);
    await page.evaluate(({ events, locale }) => window.start(events, locale), { events: shell, locale });
    const words = await page.evaluate(() => window.words);
    const states = {};
    const draw = async (name, input) => {
      await page.evaluate((input) => window.drawScatter(input), input);
      await page.waitForTimeout(50);
      // Let the card's size settle: a change would show here.
      await page.waitForTimeout(400);
      states[name] = await page.evaluate(() => window.read());
      return states[name];
    };
    // One point: no line of best fit yet, and why. Then the learner explores, pans and zooms, and the drawing has focus.
    const first = await draw("one-point", { points: data.slice(0, 1) });
    check(first.rows.length === 2 && first.rows[0].line === "best-fit" && first.rows[0].text === words.noFitFewPoints && first.rows[1].line === "own-line" && first.rows[1].text.trim() === "",
      `${tag} one point: the best fit's row gives the reason, the line by eye's row is kept empty: ${JSON.stringify(first.rows.map((row) => [row.line, row.text]))}`);
    check(first.curves.length === 0, `${tag} one point: no line drawn: ${JSON.stringify(first.curves)}`);
    await page.waitForTimeout(700);
    const settled = await page.evaluate(() => window.read());
    await page.evaluate(() => document.querySelector("#board .plot-toolbar [data-action=explore]").click());
    await page.waitForTimeout(50);
    await page.focus("#board .plot-explorer-body svg");
    // A pan or a zoom draws a new frame; the marks go on the drawing the learner leaves.
    for (const key of ["ArrowRight", "ArrowUp", "+"]) await page.keyboard.press(key);
    await page.waitForTimeout(50);
    await page.evaluate(() => {
      const body = document.querySelector("#board .plot-explorer-body");
      body.dataset.mark = "kept";
      body.querySelector("svg").dataset.mark = "kept";
    });
    await page.waitForTimeout(400);
    const explored = await page.evaluate(() => window.read());
    check(Math.abs(explored.card.height - settled.card.height) < 0.5, `${tag}: exploring, the readout showing, keeps the card's height: ${explored.card.height} against ${settled.card.height}`);
    check(!settled.readout.shown, `${tag}: at rest the readout's line is kept but empty: ${JSON.stringify(settled.readout)}`);
    check(explored.exploring && explored.zoomKept && explored.focused, `${tag}: exploring, panned and zoomed, the drawing focused: ${JSON.stringify([explored.exploring, explored.zoomKept, explored.focused])}`);
    check(explored.readout?.shown && inside(explored.readout.box, explored.card), `${tag}: the explore readout shows, inside the card: ${JSON.stringify(explored.readout)}`);
    await shot(`${tag}-one-point`);

    // The changes a component card goes through.
    await draw("two-points", { points: data.slice(0, 2) });
    await draw("five-points", { points: data });
    await shot(`${tag}-best-fit`);
    await draw("y-moved", { points: data.map((point, index) => index === 2 ? { ...point, y: 7 } : point) });
    await draw("both", { points: data, own: { slope: 1, height: 0.5 } });
    await shot(`${tag}-both`);
    await draw("own-only", { points: data, fit: false, own: { slope: 1, height: 0.5 } });
    await shot(`${tag}-own-only`);
    await draw("same-x", { points: data.map((point) => ({ ...point, x: 2 })), own: { slope: 1, height: 0.5 } });
    await shot(`${tag}-same-x`);
    await draw("long", { points: data, own: { slope: -123.45, height: -678.9 } });
    await shot(`${tag}-long`);
    await draw("none", { points: data, fit: false });

    for (const [name, state] of Object.entries(states)) {
      if (name === "one-point") continue;
      check(state.bodyKept && state.svgKept, `${tag} ${name}: redrawn in place (the same body and drawing): ${JSON.stringify([state.bodyKept, state.svgKept])}`);
      check(state.exploring && state.zoomKept && state.focused, `${tag} ${name}: exploring, the pan and zoom, and focus stay: ${JSON.stringify([state.exploring, state.zoomKept, state.focused])}`);
    }
    for (const [name, state] of Object.entries(states)) {
      // The first drawing is read as the board first lays the card out; `settled` is the same state at rest.
      if (name !== "one-point") check(Math.abs(state.card.height - settled.card.height) < 0.5, `${tag} ${name}: the card keeps one height: ${state.card.height} against ${settled.card.height}`);
      check(state.rows.length === 2 && state.rows.every((row) => !row.checkbox && row.oneLine) && state.rows.map((row) => row.line).join() === "best-fit,own-line",
        `${tag} ${name}: two legend rows in their places, each one line, no boxes: ${JSON.stringify(state.rows.map((row) => [row.line, row.checkbox, row.oneLine, row.text]))}`);
      check(state.rows[0].cls.includes("plot-series-0") && state.rows[1].cls.includes("plot-series-1"), `${tag} ${name}: each row keeps its line's colour: ${JSON.stringify(state.rows.map((row) => row.cls))}`);
      check(inside(state.legend, state.card), `${tag} ${name}: the legend inside the card: ${JSON.stringify([state.legend, state.card])}`);
      check(state.readout && !/hidden|隐藏/u.test(state.readout.text), `${tag} ${name}: never the hidden-curve message: ${JSON.stringify(state.readout?.text)}`);
      check(JSON.stringify(state.toolbar) === JSON.stringify(["explore", "restore", "expand"]), `${tag} ${name}: the toolbar is unchanged: ${JSON.stringify(state.toolbar)}`);
    }
    const lines = (state) => state.curves.map((curve) => [curve.series, curve.stroke]);
    check(JSON.stringify(lines(states["two-points"])) === JSON.stringify([["plot-series-0", teal]]) && states["two-points"].rows[0].text.startsWith(words.bestFit) && states["two-points"].rows[0].text.includes("y = x + 1"),
      `${tag} two points: the line of best fit appears, teal, with its equation: ${JSON.stringify([lines(states["two-points"]), states["two-points"].rows[0].text])}`);
    check(states["five-points"].rows[0].text.includes("y = 0.9x + 1.3") && states["y-moved"].rows[0].text.includes("y = 0.9x + 1.7"),
      `${tag}: the equation follows the points: ${JSON.stringify([states["five-points"].rows[0].text, states["y-moved"].rows[0].text])}`);
    check(JSON.stringify(lines(states.both)) === JSON.stringify([["plot-series-0", teal], ["plot-series-1", pink]]) && states.both.rows[1].text === `${words.ownLine}（y = x + 0.5）`,
      `${tag} both lines: best fit teal, the line by eye pink: ${JSON.stringify([lines(states.both), states.both.rows.map((row) => row.text)])}`);
    check(JSON.stringify(lines(states["own-only"])) === JSON.stringify([["plot-series-1", pink]]) && states["own-only"].rows[0].text.trim() === "" && states["own-only"].rows[0].swatch === "rgba(0, 0, 0, 0)",
      `${tag} the line by eye alone keeps its pink; the best fit's row stays, empty: ${JSON.stringify([lines(states["own-only"]), states["own-only"].rows[0]])}`);
    check(states["same-x"].rows[0].text === words.noFitSameX && JSON.stringify(lines(states["same-x"])) === JSON.stringify([["plot-series-1", pink]]),
      `${tag} one x for every point: the reason in the best fit's row: ${JSON.stringify(states["same-x"].rows[0].text)}`);
    check(states.long.rows[1].text.includes("y = −123.45x − 678.9") && states.long.rows[1].box.right <= states.long.card.right + 1,
      `${tag} a long equation stays on its row, inside the card: ${JSON.stringify(states.long.rows[1])}`);
    check(states.none.curves.length === 0 && states.none.rows.every((row) => row.text.trim() === ""), `${tag} no line: both rows kept, empty: ${JSON.stringify(states.none.rows.map((row) => row.text))}`);
    if (tag === "zh") check(states.both.rows[0].text.startsWith("最佳拟合线") && states["same-x"].rows[0].text === "没有最佳拟合线：所有点的 x 都相同", `zh: the words in Chinese: ${JSON.stringify(states.both.rows.map((row) => row.text))}`);
  }

  // A lesson's own plot: unchanged.
  await page.evaluate(({ events }) => window.start(events, "en-US"), { events: plain });
  const lesson = await page.evaluate(() => window.read());
  check(lesson.rows.length === 2 && lesson.rows.every((row) => row.checkbox) && lesson.rows[0].cls.includes("plot-series-0") && lesson.rows[1].cls.includes("plot-series-1") && !lesson.rows.some((row) => row.line),
    `a lesson's plot: a box per curve, colours by position, its written legend_rows ignored: ${JSON.stringify(lesson.rows.map((row) => [row.cls, row.checkbox, row.text]))}`);
  check(JSON.stringify(lesson.curves.map((curve) => curve.series)) === JSON.stringify(["plot-series-0", "plot-series-1"]), `a lesson's plot: its curves coloured by position, not by a written plotSeries: ${JSON.stringify(lesson.curves)}`);
  await page.evaluate(() => { const box = document.querySelector("#board .plot-legend-item input"); box.click(); });
  await page.waitForTimeout(100);
  const hidden = await page.evaluate(() => window.read());
  check(hidden.curves.length === 1 && hidden.readout?.shown && /hidden/u.test(hidden.readout.text), `a lesson's plot: unticking a curve hides it, with the message: ${JSON.stringify(hidden.readout)}`);
  check(errors.length === 0, `page errors: ${errors.join("; ")}`);
} finally {
  await browser.close();
  server.close();
}
if (failures.length) {
  console.error(failures.map((failure) => `FAIL ${failure}`).join("\n"));
  process.exit(1);
}
console.log(`component plot browser checks passed: a scatter plot's line of best fit appearing, following the points, switched off, and missing (one point, one x) with its reason; the line by eye on and off and with a long equation; redrawn in place with exploring, pan and zoom and focus kept; each line its own colour and legend row, one line high, no boxes, never the hidden-curve message; one card height in English and Chinese; a lesson's own plot unchanged. ${saved.length} screenshots in ${shots}`);
