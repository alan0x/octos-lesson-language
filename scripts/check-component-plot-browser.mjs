// Browser checks for a component card's plot (decision 0032, Phase 2B-1: the scatter plot's two lines), with the
// runtime's own stylesheet. The card is a real `shared/scatter_plot@1` call played by the player, changed the ways a
// component card changes:
// - the lesson's sets: the line of best fit appears (two points), a y value moves, the line fitted by eye is switched
//   on (a slope and its height at the middle of the x values), the best fit is switched off, both are off; the
//   learner's own sets of its slope, its height and a point, and the learner opening the table (under the plot, inside
//   the card, which grows by it, decision 0034 修订 2) and closing it; separate
//   calls with every point at one x and with a long equation;
// - through all of it the plot is redrawn in place (the same body and drawing), so exploring, the learner's pan and
//   zoom, and the drawing's focus stay; the learner's sets never change the card's frame;
// - each line keeps its own colour whichever lines are drawn (best fit teal, the line by eye pink), and its own legend
//   row, one line high, drawn or not, with the reason when there is no line of best fit; no boxes to hide a line and
//   never the hidden-curve message; the card keeps one height, in English and in Chinese, the explore readout inside it;
// - a lesson's own plot with two curves is unchanged: boxes to hide each, colours by position, the hidden-curve
//   message, even when its content carries the component fields.
// - a lesson that shows the table while the learner explores: the card grows by it, the table under the plot.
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
const data = [{ x: 1, y: 2 }, { x: 2, y: 3 }, { x: 3, y: 5 }, { x: 4, y: 4 }, { x: 5, y: 6 }];
const scatterLesson = (args, beats = []) => ({
  dsl: "octos.lesson", version: "0.1", profile: "authoring",
  lesson: { mode: "explain", language: "en-US", title: "Scatter", goals: ["Look"] },
  steps: [{ key: "s", purpose: "Look", beats: [
    { key: "b", say: "Here it is.", actions: [{ do: "write", as: "card", kind: "component", role: "main_visual", content: { component: "shared/scatter_plot@1", args: { title: "Hours and scores", x_label: "hours", y_label: "score", ...args } }, place: { relation: "new_region" } }] },
    ...beats.map((sets, index) => ({ key: `b${index}`, say: "Look.", actions: Object.entries(sets).map(([target, value]) => ({ do: "set", target: `card.${target}`, value })) })),
  ] }],
  close: { summary: "Done.", focus: ["card"] },
});
// The lesson's sets, one beat each, named for the checks: the pivot is the middle of x (3), so a height of 3.5 is y = x + 0.5.
const beats = [
  ["two-points", { shown: 2 }], ["five-points", { shown: 5 }], ["y-moved", { "pairs.r3.y": 7 }], ["y-back", { "pairs.r3.y": 5 }],
  ["both", { show_own_line: true, own_slope: 1, own_height: 3.5 }], ["own-only", { show_best_fit: false }], ["none", { show_own_line: false }],
];
const scatter = normalizeAuthoringLesson(scatterLesson({ pairs: data, shown: 1, show_best_fit: true }, beats.map(([, sets]) => sets)), host("scatter"));
const sameX = normalizeAuthoringLesson(scatterLesson({ pairs: data.map((point) => ({ ...point, x: 2 })), show_best_fit: true, show_own_line: true, own_slope: 1, own_height: 2.5 }), host("same-x"));
// A long equation: slope −123.45 and a height at x = 3 that makes −678.9 at x = 0.
const long = normalizeAuthoringLesson(scatterLesson({ pairs: data, show_best_fit: true, show_own_line: true, own_slope: -123.45, own_height: -1049.25 }), host("long"));
const tabled = normalizeAuthoringLesson(scatterLesson({ pairs: data, show_best_fit: true }, [{ show_table: true }]), host("tabled"));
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
    import { COMPONENT_PLOT_WORDS } from "./packages/web-runtime/src/component-cards.ts";
    import { setBoardUiLocale, ui } from "./packages/web-runtime/src/ui-localization.ts";
    Object.assign(window, { mountInfiniteBoard, BrowserLessonSession, LocalPlaybackStore, COMPONENT_PLOT_WORDS, setBoardUiLocale, ui });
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
const report = [];
const check = (condition, message) => { if (!condition) failures.push(message); };
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 720 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.BrowserLessonSession);
  await page.evaluate(() => {
    // Plays the lesson up to its first applied write (`steps` false) or to its end; `next` plays to its next applied action.
    window.start = (events, locale, upToCall = false) => {
      document.querySelector("#board").replaceChildren();
      const session = new window.BrowserLessonSession(events, new window.LocalPlaybackStore(), `p:${Math.random()}`, { reducedMotion: true });
      window.session = session;
      if (upToCall) window.next(); else for (let index = 0; index < 50 && session.projection.status !== "completed"; index += 1) session.advance();
      window.mounted = window.mountInfiniteBoard(document.querySelector("#board"));
      window.mounted.view.setLocale(locale);
      window.mounted.view.render(session.projection.board);
      // The board's words in its language, as the player passes them to the presenter.
      const words = document.createElement("div");
      window.setBoardUiLocale(words, locale);
      window.words = { noSolution: "", ...Object.fromEntries(Object.entries(window.COMPONENT_PLOT_WORDS).map(([key, source]) => [key, window.ui(words, source)])) };
    };
    window.next = () => {
      for (let index = 0; index < 50 && window.session.projection.status !== "completed"; index += 1) {
        const frame = window.session.advance();
        if (frame?.operation.type === "action.apply") break;
      }
      window.mounted?.view.render(window.session.projection.board);
    };
    window.cardId = () => Object.keys(window.session.projection.board.nodes).find((key) => window.session.projection.board.nodes[key].kind === "component");
    window.frame = () => JSON.stringify(window.session.projection.board.nodes[window.cardId()].content.frame);
    window.learner = (path, value) => {
      window.session.changeStudentParameter(window.cardId(), path, value, "mouse");
      window.mounted.view.render(window.session.projection.board);
    };
    window.read = () => {
      const card = document.querySelector("#board .board-node[data-kind=plot]");
      const body = card.querySelector(".plot-explorer-body");
      const svg = body?.querySelector("svg");
      const box = (element) => { const r = element.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, height: r.height }; };
      const readout = card.querySelector(".plot-probe-readout");
      const table = card.querySelector(":scope > .component-table");
      return {
        table: table ? { float: table.classList.contains("component-table-float"), box: box(table), rows: table.querySelectorAll("tbody tr").length } : null,
        // The lowest of the plot's own parts (its drawing, legend, readout and buttons): the table starts below it.
        plotBottom: Math.max(...[...card.querySelectorAll(".plot-explorer-body, .plot-legend-item, .plot-probe-readout, .plot-toolbar button")].map((element) => element.getBoundingClientRect().bottom)),
        buttons: [...card.querySelectorAll(".plot-toolbar button")].filter((button) => !button.hidden).map((button) => box(button)),
        placement: card.dataset.tablePlacement ?? null, own: { width: card.offsetWidth, height: card.offsetHeight },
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
  const teal = "rgb(35, 135, 124)", pink = "rgb(185, 88, 115)";

  for (const locale of ["en-US", "zh-CN"]) {
    const tag = locale.slice(0, 2);
    await page.evaluate(({ events, locale }) => window.start(events, locale, true), { events: scatter, locale });
    const words = await page.evaluate(() => window.words);
    const states = {};
    const settle = async (name) => {
      // Let the card's size settle: a change would show here.
      await page.waitForTimeout(450);
      states[name] = await page.evaluate(() => window.read());
      return states[name];
    };
    // One point: no line of best fit yet, and why. Then the learner explores, pans and zooms, and the drawing has focus.
    const first = await settle("one-point");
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

    // The lesson's sets, one beat at a time.
    const frame = await page.evaluate(() => window.frame());
    for (const [name, sets] of beats) {
      // Each set is an action of its own: the state is read after the beat's last.
      for (let index = 0; index < Object.keys(sets).length; index += 1) await page.evaluate(() => window.next());
      await settle(name);
      if (name === "five-points") await shot(`${tag}-best-fit`);
      if (name === "both") await shot(`${tag}-both`);
      if (name === "own-only") await shot(`${tag}-own-only`);
    }
    check(await page.evaluate(() => window.frame()) === frame, `${tag}: the lesson's sets within the axes keep the frame`);
    // The learner's own sets: the line by eye's slope and height, a point's y, and the table it opens and closes.
    await page.evaluate(() => { window.learner("show_own_line", true); window.learner("own_slope", -0.5); window.learner("own_height", 6); window.learner("pairs.r2.y", 6.5); });
    const learned = await settle("learner");
    check(await page.evaluate(() => window.frame()) === frame, `${tag}: the learner's sets never change the frame`);
    check(learned.rows[1].text.includes("y = −0.5x + 7.5"), `${tag}: the learner's line by eye, turned about the middle of x: ${learned.rows[1].text}`);
    await page.evaluate(() => window.learner("show_table", true));
    const opened = await settle("learner-table");
    check(opened.table && !opened.table.float && opened.own.width === learned.own.width && opened.own.height > learned.own.height,
      `${tag}: the learner's table opens inside the card, which grows down by it: ${JSON.stringify([opened.table, opened.own, learned.own])}`);
    check(opened.table && opened.table.box.top >= opened.plotBottom - 0.5 && opened.table.box.bottom <= opened.card.bottom + 1,
      `${tag}: the table under the plot, its legend, readout and buttons, inside the card: ${JSON.stringify([opened.table?.box, opened.plotBottom, opened.card])}`);
    await shot(`${tag}-table-learner`);
    await page.evaluate(() => window.learner("show_table", false));
    const closed = await settle("learner-table-closed");
    check(!closed.table && closed.own.width === learned.own.width && closed.own.height === learned.own.height, `${tag}: the learner closes the table, the card is its own size: ${JSON.stringify([closed.own, learned.own])}`);

    // Every point at one x; a long equation: calls of their own, at rest.
    await page.evaluate(({ events, locale }) => window.start(events, locale), { events: sameX, locale });
    states["same-x"] = await page.evaluate(() => window.read());
    await shot(`${tag}-same-x`);
    await page.evaluate(({ events, locale }) => window.start(events, locale), { events: long, locale });
    await page.waitForTimeout(300);
    states.long = await page.evaluate(() => window.read());
    await shot(`${tag}-long`);

    const kept = Object.fromEntries(Object.entries(states).filter(([name]) => !["one-point", "same-x", "long"].includes(name)));
    for (const [name, state] of Object.entries(kept)) {
      check(state.bodyKept && state.svgKept, `${tag} ${name}: redrawn in place (the same body and drawing): ${JSON.stringify([state.bodyKept, state.svgKept])}`);
      check(state.exploring && state.zoomKept && state.focused, `${tag} ${name}: exploring, the pan and zoom, and focus stay: ${JSON.stringify([state.exploring, state.zoomKept, state.focused])}`);
    }
    for (const [name, state] of Object.entries(states)) {
      // The first drawing is read as the board first lays the card out; `settled` is the same state at rest.
      if (name in kept && name !== "learner-table") check(Math.abs(state.card.height - settled.card.height) < 0.5, `${tag} ${name}: the card keeps one height: ${state.card.height} against ${settled.card.height}`);
      check(state.rows.length === 2 && state.rows.every((row) => !row.checkbox && row.oneLine) && state.rows.map((row) => row.line).join() === "best-fit,own-line",
        `${tag} ${name}: two legend rows in their places, each one line, no boxes: ${JSON.stringify(state.rows.map((row) => [row.line, row.checkbox, row.oneLine, row.text]))}`);
      check(state.rows[0].cls.includes("plot-series-0") && state.rows[1].cls.includes("plot-series-1"), `${tag} ${name}: each row keeps its line's colour: ${JSON.stringify(state.rows.map((row) => row.cls))}`);
      check(inside(state.legend, state.card), `${tag} ${name}: the legend inside the card: ${JSON.stringify([state.legend, state.card])}`);
      check(state.readout && !/hidden|隐藏/u.test(state.readout.text), `${tag} ${name}: never the hidden-curve message: ${JSON.stringify(state.readout?.text)}`);
      check(JSON.stringify(state.toolbar) === JSON.stringify(["explore", "restore", "expand"]), `${tag} ${name}: the toolbar is unchanged: ${JSON.stringify(state.toolbar)}`);
    }
    const bracket = (name, equation) => tag === "en" ? `${name} (${equation})` : `${name}（${equation}）`;
    const lines = (state) => state.curves.map((curve) => [curve.series, curve.stroke]);
    check(JSON.stringify(lines(states["two-points"])) === JSON.stringify([["plot-series-0", teal]]) && states["two-points"].rows[0].text === bracket(words.bestFit, "y = x + 1"),
      `${tag} two points: the line of best fit appears, teal, with its equation: ${JSON.stringify([lines(states["two-points"]), states["two-points"].rows[0].text])}`);
    // Written by the rule of decision 0034 修订 1: a 0 to 7 axis labelled in 2s keeps tenths.
    check(/y = 0\.9x \+ 1\.3[)）]$/u.test(states["five-points"].rows[0].text) && /y = 0\.9x \+ 1\.7[)）]$/u.test(states["y-moved"].rows[0].text),
      `${tag}: the equation follows the points: ${JSON.stringify([states["five-points"].rows[0].text, states["y-moved"].rows[0].text])}`);
    check(JSON.stringify(lines(states.both)) === JSON.stringify([["plot-series-0", teal], ["plot-series-1", pink]]) && states.both.rows[1].text === bracket(words.ownLine, "y = x + 0.5") && states.both.rows[0].text === bracket(words.bestFit, "y = 0.9x + 1.3"),
      `${tag} both lines: best fit teal, the line by eye pink, in the language's brackets: ${JSON.stringify([lines(states.both), states.both.rows.map((row) => row.text)])}`);
    check(JSON.stringify(lines(states["own-only"])) === JSON.stringify([["plot-series-1", pink]]) && states["own-only"].rows[0].text.trim() === "" && states["own-only"].rows[0].swatch === "rgba(0, 0, 0, 0)",
      `${tag} the line by eye alone keeps its pink; the best fit's row stays, empty: ${JSON.stringify([lines(states["own-only"]), states["own-only"].rows[0]])}`);
    check(states["same-x"].rows[0].text === words.noFitSameX && JSON.stringify(lines(states["same-x"])) === JSON.stringify([["plot-series-1", pink]]),
      `${tag} one x for every point: the reason in the best fit's row: ${JSON.stringify(states["same-x"].rows[0].text)}`);
    check(states.long.rows[1].text.includes("y = −123.45x − 678.9") && states.long.rows[1].box.right <= states.long.card.right + 1,
      `${tag} a long equation stays on its row, inside the card: ${JSON.stringify(states.long.rows[1])}`);
    check(states.none.curves.length === 0 && states.none.rows.every((row) => row.text.trim() === ""), `${tag} no line: both rows kept, empty: ${JSON.stringify(states.none.rows.map((row) => row.text))}`);
    if (tag === "en") check(Object.values(states).every((state) => state.rows.every((row) => !row.text.includes("（"))), "en: no full-width bracket in an English legend");
    if (tag === "zh") check(states.both.rows[0].text.startsWith("最佳拟合线") && states["same-x"].rows[0].text === "没有最佳拟合线：所有点的 x 都相同", `zh: the words in Chinese: ${JSON.stringify(states.both.rows.map((row) => row.text))}`);
  }

  // A lesson that shows the table while the learner explores: the card grows by it, the table under the plot.
  await page.evaluate(({ events }) => window.start(events, "en-US", true), { events: tabled });
  await page.waitForTimeout(500);
  const plainCard = await page.evaluate(() => window.read());
  await page.evaluate(() => document.querySelector("#board .plot-toolbar [data-action=explore]").click());
  await page.evaluate(() => window.next());
  await page.waitForTimeout(500);
  const roomy = await page.evaluate(() => window.read());
  check(roomy.table && !roomy.table.float && roomy.own.width === plainCard.own.width && roomy.own.height > plainCard.own.height && roomy.table.box.top >= roomy.plotBottom - 0.5,
    `the lesson's table: under the plot, the card taller by it: ${JSON.stringify([plainCard.own, roomy.own, roomy.table, roomy.plotBottom])}`);
  report.push({ check: "a lesson's table while exploring", exploringAfter: roomy.exploring, card: [plainCard.own, roomy.own] });
  await shot("en-table-kept");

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
console.log(JSON.stringify(report));
if (failures.length) {
  console.error(failures.map((failure) => `FAIL ${failure}`).join("\n"));
  process.exit(1);
}
console.log(`component plot browser checks passed: a real scatter plot call; its line of best fit appearing, following the points, switched off, and missing (one point, one x) with its reason; the line by eye on and off and with a long equation; redrawn in place with exploring, pan and zoom and focus kept; each line its own colour and legend row, one line high, no boxes, never the hidden-curve message; one card height in English and Chinese, the legend in each language's brackets; the learner's sets keep the frame; the learner's and the lesson's table under the plot inside the card, which grows by it and is its own size again when closed; a lesson's own plot unchanged. ${saved.length} screenshots in ${shots}`);
