// Browser checks for component cards (decision 0032), with the runtime's own stylesheet:
// - a bar chart component revealed bar by bar by the lesson's `set`, its mean and median of the bars drawn with
//   "of N shown", one card size throughout, in English and Chinese; its computed facts' text is what it prints;
// - its controls: one element per card and parameter, kept through every change (the open row section, focus on a
//   row's slider while the lesson switches the values on); a learner's drag of a row value moves the bar and
//   never the axis;
// - a lesson's set of a number played smoothly: the card's controls locked while it plays, the value on its way,
//   and the card where the set ends afterwards;
// - a solution set on a number line: a ray, a ray whose bound the learner takes to the line's end, a whole line, a
//   line with a hole, one filled point, and an empty set with its words in the board's language; one size for all;
//   short lines that cannot zoom show no zoom buttons and no overview strip; a line the lesson widens past the zoom
//   limit grows once as its buttons appear, the card below moves down and nothing overlaps; the learner's own sets
//   never change the frame, so the card never resizes under the learner's hand.
// The data here is invented for the check. Screenshots are saved in dist/component-check/
// (OLL_COMPONENT_SCREENSHOTS names another folder).
import { chromium } from "playwright-core";
import { build } from "esbuild";
import { existsSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { normalizeAuthoringLesson } from "../dist/packages/core/src/index.js";

const place = { relation: "new_region" };
const lesson = (content, beats = []) => ({
  dsl: "octos.lesson", version: "0.1", profile: "authoring",
  lesson: { mode: "explain", language: "en-US", title: "Components", goals: ["Look"] },
  steps: [{ key: "s", purpose: "Look", beats: [
    { key: "b", say: "Here it is.", actions: [{ do: "write", as: "card", kind: "component", role: "main_visual", content, place }] },
    ...beats,
  ] }],
  close: { summary: "Done.", focus: ["card"] },
});
const set = (key, target, value, extra = {}) => ({ key, say: "Look.", actions: [{ do: "set", target: `card.${target}`, value, ...extra }] });
const host = (lessonId) => ({ lessonId, boardId: "b", baseRevision: 0, regionIntent: "new_topic" });

const fruit = {
  component: "shared/bar_chart@1",
  args: {
    title: "Fruit we like", value_label: "Children", category_label: "Fruit", shown: 1, show_mean: true, show_median: true,
    rows: [{ label: "apples", value: 6 }, { label: "bananas", value: 9 }, { label: "grapes", value: 4 }, { label: "oranges", value: 7 }],
  },
};
const solution = (relation, a, b, extra = {}) => ({ component: "math/number_line_solution@1", args: { relation, a, ...(b === undefined ? {} : { b }), ...extra } });
const cases = {
  reveal: lesson(fruit, [set("two", "shown", 2), set("three", "shown", 3), set("all", "shown", 4), set("values", "show_values", true), set("more", "rows.r3.value", 14)]),
  grow: lesson(fruit, [set("all", "shown", 4), set("grow", "rows.r1.value", 9, { duration_intent: "brief" })]),
  ray: lesson(solution("x>=a", 2)),
  whole: lesson(solution("x<a|x>b", 5, 2)),
  hole: lesson(solution("x<a|x>b", 3, 3)),
  point: lesson(solution("a<=x<=b", 3, 3)),
  empty: lesson(solution("a<x<b", 4, 1)),
  interval: lesson(solution("a<x<=b", -1, 3, { title: "Solutions" })),
  // A titled solution on half ticks: a line that can zoom, its buttons beside the title.
  halves: lesson(solution("a<x<=b", -1, 2.5, { title: "Solutions" })),
  // A bound set between the ticks (the line is cut into halves) and one off the line (the line is widened), played.
  move: lesson(solution("a<x<b", 1, 5), [set("half", "a", 2.5), set("far", "b", 12)]),
  // The same, with a card written below it: -1..7 on whole ticks cannot zoom; the half ticks of a = 2.5 can.
  widen: (() => {
    const authored = lesson(solution("a<x<b", 1, 5), [set("half", "a", 2.5)]);
    authored.steps[0].beats[0].actions.push({ do: "write", as: "below", kind: "text", role: "notes", content: { text: "The card under the line." }, place: { relation: "below", anchor: "card" } });
    return authored;
  })(),
};
const events = Object.fromEntries(Object.entries(cases).map(([name, authored]) => [name, normalizeAuthoringLesson(authored, host(name))]));

const bundle = await build({
  stdin: { contents: `
    import "./packages/web-runtime/styles.css";
    import { mountInfiniteBoard } from "./packages/web-runtime/src/board-view.ts";
    import { BrowserLessonSession, LocalPlaybackStore } from "./packages/web-runtime/src/runtime.ts";
    import { ComponentControlsView, componentControlModels } from "./packages/web-runtime/src/component-cards.ts";
    import { componentCardFacts } from "./packages/core/src/components.ts";
    import { setBoardUiLocale, ui } from "./packages/web-runtime/src/ui-localization.ts";
    Object.assign(window, { mountInfiniteBoard, BrowserLessonSession, LocalPlaybackStore, ComponentControlsView, componentControlModels, componentCardFacts, setBoardUiLocale, ui });
  `, resolveDir: process.cwd(), loader: "ts" },
  bundle: true, format: "esm", platform: "browser", write: false, outdir: "/out",
  loader: { ".woff2": "empty", ".woff": "empty", ".ttf": "empty", ".svg": "text" },
});
const js = bundle.outputFiles.find((file) => file.path.endsWith(".js")).contents;
const css = bundle.outputFiles.find((file) => file.path.endsWith(".css"))?.contents ?? "";
const server = createServer((request, response) => {
  response.setHeader("Content-Type", request.url === "/probe.js" ? "text/javascript" : request.url === "/probe.css" ? "text/css" : "text/html");
  response.end(request.url === "/probe.js" ? js : request.url === "/probe.css" ? css
    : '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/probe.css"><div id="board" style="position:relative;width:1000px;height:620px"></div><div id="controls" style="width:1000px"></div><script type="module" src="/probe.js"></script>');
});
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
const executablePath = process.env.OLL_CHROME_PATH ?? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((path) => existsSync(path));
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
const shots = process.env.OLL_COMPONENT_SCREENSHOTS ?? fileURLToPath(new URL("../dist/component-check", import.meta.url));
mkdirSync(shots, { recursive: true });
const saved = [];
const failures = [];
const check = (condition, message) => { if (!condition) failures.push(message); };
const near = (a, b, tolerance = 0.75) => Math.abs(a - b) <= tolerance;
const widenReport = [];
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 900 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(() => window.BrowserLessonSession);
  await page.evaluate(() => {
    window.read = () => {
      const card = document.querySelector("#board .board-node");
      const svg = document.querySelector(".data-chart-preview");
      const stat = (kind) => {
        const group = svg?.querySelector(`.data-chart-${kind}`);
        return group ? { value: Number(group.dataset.value), text: group.querySelector(".data-chart-stat-label").textContent, of: group.querySelector(".data-chart-stat-of")?.textContent ?? null } : null;
      };
      const board = window.session.projection.board;
      const node = Object.values(board.nodes)[0];
      return {
        // The card's own size, not its size on screen: the camera zooms as the lesson plays.
        kind: card?.dataset.kind ?? null, card: card ? { width: card.offsetWidth, height: card.offsetHeight } : null,
        bars: svg ? [...svg.querySelectorAll(".data-chart-bar")].map((group) => ({ value: Number(group.dataset.value), height: group.querySelector(".data-chart-bar-rect")?.getBoundingClientRect().height ?? 0, number: group.querySelector(".data-chart-value")?.textContent ?? null })) : [],
        ticks: svg ? [...svg.querySelectorAll(".data-chart-tick-label")].map((label) => label.textContent) : [],
        mean: stat("mean"), median: stat("median"),
        line: card?.querySelector(".number-line-view") ? {
          intervals: card.querySelectorAll("g.number-line-interval").length,
          points: card.querySelectorAll("g.number-line-point").length,
          closed: card.querySelectorAll(".number-line-end-closed").length,
          open: card.querySelectorAll(".number-line-end-open").length,
          caption: card.querySelector(".number-line-caption")?.textContent ?? null,
          titles: [...card.querySelectorAll("*")].filter((element) => element.children.length === 0 && element.textContent.trim() === "Solutions").length,
          // The drawing's marks the zoom buttons overlap (the overview strip under the line aside): none, ever.
          // A line that cannot zoom has no buttons and no overview strip (owner, 2026-12-06).
          zoom: Boolean(card.querySelector(".number-line-zoom")), strip: Boolean(card.querySelector(".number-line-overview")),
          covered: (() => {
            const zoom = card.querySelector(".number-line-zoom")?.getBoundingClientRect();
            if (!zoom) return [];
            const svg = card.querySelector(".number-line-view svg");
            return [...svg.querySelectorAll("line, path, circle, text, rect")].filter((mark) => !mark.closest(".number-line-overview")).filter((mark) => {
              const r = mark.getBoundingClientRect();
              return r.width + r.height > 0 && r.left < zoom.right && r.right > zoom.left && r.top < zoom.bottom && r.bottom > zoom.top;
            }).map((mark) => `${mark.getAttribute("class")} ${mark.textContent}`.trim());
          })(),
        } : null,
        args: node?.content?.args ?? null, frame: node?.content?.frame ?? null,
        locked: window.session.lockedComponentCards,
      };
    };
    window.start = (events, name, locale, options = { reducedMotion: true }) => {
      document.querySelector("#board").replaceChildren();
      document.querySelector("#controls").replaceChildren();
      window.session = new window.BrowserLessonSession(events, new window.LocalPlaybackStore(), `${name}:${Math.random()}`, options);
      window.mounted = window.mountInfiniteBoard(document.querySelector("#board"));
      window.mounted.view.setLocale(locale);
      const controls = document.querySelector("#controls");
      window.setBoardUiLocale(controls, locale);
      window.controls = new window.ComponentControlsView(controls, (node, path, value, event) => window.session.handleStudentParameterInput(node, path, value, event), (source) => window.ui(controls, source));
      window.draw = () => {
        window.mounted.view.render(window.session.projection.board);
        window.controls.render(window.componentControlModels(window.session.projection.board, { locked: (id) => window.session.lockedComponentCards.includes(id) }));
      };
      window.steps = 0;
    };
    window.step = () => {
      if (window.session.projection.status === "completed") return { done: true };
      if ((window.steps += 1) > 300) return { done: true, stuck: `${window.session.projection.status} at ${window.session.projection.cursor}` };
      const frame = window.session.advance();
      window.draw();
      return { done: false, applied: frame?.operation.type === "action.apply" ? frame.operation.action.op : null, state: window.read() };
    };
  });
  const shot = async (name, selector = "#board .board-node") => {
    await page.waitForTimeout(500);
    const path = `${shots}/${name}.png`;
    const card = await page.evaluate((selector) => { const r = document.querySelector(selector).getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; }, selector);
    const x = Math.max(0, card.x - 16), y = Math.max(0, card.y - 16);
    await page.screenshot({ path, clip: { x, y, width: Math.min(1000 - x, card.width + 32), height: Math.min(900 - y, card.height + 32) } });
    saved.push(path);
  };
  // Plays a lesson to its end, keeping the state after every applied action.
  const play = async (name, locale = "en-US", between) => {
    await page.evaluate(({ events, name, locale }) => window.start(events, name, locale), { events: events[name], name, locale });
    const applied = [];
    for (;;) {
      const result = await page.evaluate(() => window.step());
      if (result.stuck) check(false, `${name}: plays through: ${result.stuck}`);
      if (result.done) break;
      if (result.applied) { applied.push(result.state); await between?.(result.state, applied.length - 1); }
    }
    return applied;
  };

  // 1. The bar chart revealed by sets, with its controls kept through every change.
  let opened = false;
  const reveal = await play("reveal", "en-US", async (state, index) => {
    if (index === 0) {
      // The learner opens the row section and puts focus on a row's slider; both must survive the lesson's sets.
      await page.evaluate(() => {
        document.querySelector("#controls details").open = true;
        const slider = document.querySelector("#controls [data-key$='|rows.r2.value'] input");
        slider.dataset.mark = "kept";
        slider.focus();
      });
      opened = true;
    }
    if (index === 1) await shot("reveal-two");
  });
  check(reveal.length === 6, `reveal: the write and five sets apply: ${reveal.length}`);
  check(JSON.stringify(reveal.slice(0, 4).map((state) => state.bars.length)) === "[1,2,3,4]", `reveal: 1, 2, 3, 4 bars: ${reveal.map((state) => state.bars.length)}`);
  check(reveal.every((state) => state.kind === "data_chart"), "reveal: drawn as a data chart");
  const sizes = reveal.slice(0, 5).map((state) => `${Math.round(state.card.width)}x${Math.round(state.card.height)}`);
  check(new Set(sizes).size === 1, `reveal: one card size while bars appear: ${sizes}`);
  check(reveal[1].mean?.value === 7.5 && reveal[1].mean?.of === "of 2 shown" && reveal[1].median?.of === "of 2 shown", `reveal: the mean of the 2 bars drawn, said so: ${JSON.stringify(reveal[1].mean)}`);
  check(reveal[3].mean?.value === 6.5 && reveal[3].mean?.of === null, `reveal: all bars drawn, no "of": ${JSON.stringify(reveal[3].mean)}`);
  check(reveal[4].bars.every((bar) => bar.number !== null), "reveal: the lesson switches the values on");
  check(reveal[5].bars[2].value === 14 && reveal[5].ticks.some((tick) => Number(tick) >= 14), `reveal: a value beyond the axis widens it: ${reveal[5].ticks}`);
  // The card's computed facts (Phase 2B-1) are what its view prints: the mean and the median after their words.
  const printed = await page.evaluate(() => {
    const card = Object.values(window.session.projection.board.nodes)[0].content;
    const facts = Object.fromEntries(window.componentCardFacts(card).map((fact) => [fact.name, fact.text]));
    const label = (kind) => document.querySelector(`.data-chart-${kind} .data-chart-stat-label`)?.textContent ?? "";
    return { facts, mean: label("mean"), median: label("median") };
  });
  check(printed.mean === `Mean ${printed.facts.mean}` && printed.median === `Median ${printed.facts.median}`, `reveal: the facts' text is what the chart prints: ${JSON.stringify(printed)}`);
  const kept = await page.evaluate(() => ({
    open: document.querySelector("#controls details").open,
    same: document.querySelector("#controls [data-key$='|rows.r2.value'] input")?.dataset.mark === "kept",
    focused: document.activeElement?.dataset?.mark === "kept",
    controls: [...document.querySelectorAll("#controls .oll-component-control")].map((control) => control.dataset.key.split("|")[1]),
    labels: [...document.querySelectorAll("#controls .oll-component-control")].map((control) => control.querySelector(".oll-component-control-label").textContent),
    section: document.querySelector("#controls summary").textContent,
  }));
  check(JSON.stringify(kept.labels) === JSON.stringify(["Bars shown", "Show values", "Mean", "Median", "Show table", "apples", "bananas", "grapes", "oranges"]) && kept.section === "Bar values",
    `reveal: the controls' words in English, a row named by its label: ${kept.labels} / ${kept.section}`);
  await shot("reveal-controls", "#controls");
  check(opened && kept.open && kept.same && kept.focused, `reveal: the row section stays open, the slider is the same element and keeps focus: ${JSON.stringify(kept)}`);
  check(JSON.stringify(kept.controls) === JSON.stringify(["shown", "show_values", "show_mean", "show_median", "show_table", "rows.r1.value", "rows.r2.value", "rows.r3.value", "rows.r4.value"]), `reveal: a control per adjustable parameter: ${kept.controls}`);
  // The learner drags a row's value: the bar moves, the axis does not.
  const dragged = await page.evaluate(() => {
    const before = window.read();
    const id = Object.keys(window.session.projection.board.nodes)[0];
    window.session.handleStudentParameterInput(id, "rows.r1.value", 6, { phase: "start", input: "mouse" });
    window.session.handleStudentParameterInput(id, "rows.r1.value", 11, { phase: "update", input: "mouse" });
    window.session.handleStudentParameterInput(id, "rows.r1.value", 12, { phase: "commit", input: "mouse" });
    window.draw();
    return { before, after: window.read(), log: window.session.studentOperations.filter((operation) => operation.kind === "parameter_change") };
  });
  check(dragged.after.bars[0].value === 12 && JSON.stringify(dragged.after.frame) === JSON.stringify(dragged.before.frame) && JSON.stringify(dragged.after.ticks) === JSON.stringify(dragged.before.ticks),
    `reveal: a learner's drag moves the bar, not the axis: ${JSON.stringify(dragged.after.bars[0])}`);
  check(dragged.log.length === 1 && dragged.log[0].before.value === 6 && dragged.log[0].after.value === 12 && dragged.log[0].target.path === "rows.r1.value", `reveal: one logged change for the gesture: ${JSON.stringify(dragged.log)}`);
  // A practice target names a parameter (decision 0032 amendment 3): the view brings its control into sight, opening the
  // row section for a row's value; a control in the main row needs nothing opened.
  const revealed = await page.evaluate(() => {
    const id = Object.keys(window.session.projection.board.nodes)[0];
    const details = document.querySelector("#controls details");
    details.open = false;
    const main = window.controls.reveal(id, "shown");
    const closedAfterMain = !details.open;
    const row = window.controls.reveal(id, "rows.r3.value");
    return { closedAfterMain, main: main?.dataset.key.split("|")[1], row: row?.dataset.key.split("|")[1], open: details.open, inside: Boolean(row && details.contains(row)), none: window.controls.reveal(id, "rows.r9.value") === undefined };
  });
  check(revealed.closedAfterMain && revealed.main === "shown" && revealed.row === "rows.r3.value" && revealed.open && revealed.inside && revealed.none,
    `reveal: a target's control is brought into sight: ${JSON.stringify(revealed)}`);
  await shot("reveal");
  // The same, in Chinese.
  const zh = await play("reveal", "zh-CN", async (state, index) => { if (index === 1) await shot("reveal-two-zh"); });
  check(zh[1].mean?.of === "前 2 根" && zh[1].mean?.text.startsWith("平均数"), `reveal-zh: the statistics' words in Chinese: ${JSON.stringify(zh[1].mean)}`);
  const zhWords = await page.evaluate(() => ({
    labels: [...document.querySelectorAll("#controls .oll-component-control-label")].slice(0, 4).map((label) => label.textContent),
    section: document.querySelector("#controls summary").textContent,
  }));
  check(JSON.stringify(zhWords.labels) === JSON.stringify(["画出的条数", "显示数值", "平均数", "中位数"]) && zhWords.section === "每根条的数", `reveal-zh: the controls' words in Chinese: ${JSON.stringify(zhWords)}`);

  // A learner's drag in progress when the lesson's set comes: the part before the set is logged as it stood, the
  // slider stays the same element and goes on working, and the rest is logged as the drag ends.
  const slide = (value, type) => page.evaluate(({ value, type }) => {
    const slider = document.querySelector("#controls [data-key$='|rows.r2.value'] input");
    if (type === "pointerdown") slider.dispatchEvent(new PointerEvent("pointerdown", { pointerType: "mouse", bubbles: true }));
    if (value !== undefined) { slider.value = String(value); slider.dispatchEvent(new Event("input", { bubbles: true })); }
    if (type === "pointerup") slider.dispatchEvent(new PointerEvent("pointerup", { pointerType: "mouse", bubbles: true }));
    window.draw();
    slider.dataset.mark ??= "drag";
    return { same: slider.dataset.mark === "drag", value: window.read().args.rows[1].value };
  }, { value, type });
  const across = [];
  await play("reveal", "en-US", async (state, index) => {
    if (index === 0) { await page.evaluate(() => { document.querySelector("#controls details").open = true; }); across.push(await slide(undefined, "pointerdown"), await slide(8)); }
    if (index === 1) { across.push(await slide(7), await slide(undefined, "pointerup")); }
  });
  const acrossLog = await page.evaluate(() => window.session.studentOperations.filter((operation) => operation.kind === "parameter_change").map((operation) => [operation.before.value, operation.after.value, operation.input]));
  check(across.every((each) => each.same) && across[1].value === 8 && across[3].value === 7,
    `drag across a set: the same slider sets 8, then 7 after the lesson's set: ${JSON.stringify(across)}`);
  check(JSON.stringify(acrossLog) === JSON.stringify([[9, 8, "mouse"], [8, 7, "mouse"]]), `drag across a set: logged as it stood at the set, then as it ended: ${JSON.stringify(acrossLog)}`);

  // 2. The lesson's set of a number, played: the value on its way, the controls locked, then the end.
  await page.evaluate(({ events }) => { window.start(events, "grow", "en-US", {}); }, { events: events.grow });
  for (let index = 0; index < 4; index += 1) await page.evaluate(() => { window.session.advance(); window.draw(); });
  const states = await page.evaluate(async () => {
    window.session.setSpeed(2);
    window.session.play();
    const seen = [];
    for (let index = 0; index < 1000 && window.session.projection.status !== "completed"; index += 1) {
      await new Promise((resolve) => setTimeout(resolve, 40));
      window.draw();
      const state = window.read();
      seen.push({ r1: state.bars[0]?.value, locked: state.locked.length > 0, disabled: [...document.querySelectorAll("#controls input")].every((input) => input.disabled) });
    }
    return seen;
  });
  const moving = states.filter((state) => state.r1 > 6 && state.r1 < 9);
  check(moving.length > 0, `grow: the value is seen on its way from 6 to 9: ${JSON.stringify([...new Set(states.map((state) => state.r1))])}`);
  check(moving.every((state) => state.locked && state.disabled), "grow: the card's controls are locked while the lesson changes it");
  check(states.at(-1)?.r1 === 9 && !states.at(-1)?.locked, `grow: the card ends at 9, controls free: ${JSON.stringify(states.at(-1))}`);

  // 3. Solution sets.
  const line = async (name, locale = "en-US") => { const applied = await play(name, locale); await shot(`${name}-${locale}`); return applied.at(-1); };
  const ray = await line("ray");
  const whole = await line("whole");
  const hole = await line("hole");
  const point = await line("point");
  const empty = await line("empty");
  const emptyZh = await line("empty", "zh-CN");
  const interval = await line("interval");
  const halves = await line("halves");
  check(halves.line?.zoom && halves.line.strip && halves.line.covered.length === 0 && halves.line.titles === 1,
    `halves: a titled line that can zoom has its buttons and strip, covering no part of the line, its title written once: ${JSON.stringify(halves.line)}`);
  for (const [name, state] of Object.entries({ ray, whole, hole, point, empty, interval })) check(state.kind === "number_line", `${name}: drawn as a number line`);
  check(empty.line?.caption === "No solution" && emptyZh.line?.caption === "无解", `empty: "No solution" in the board's language: ${empty.line?.caption} / ${emptyZh.line?.caption}`);
  check(ray.line?.caption?.trim() === "" && whole.line?.caption?.trim() === "", "a set that is not empty writes no words");
  const shape = (state) => state.line ? [state.line.intervals, state.line.points, state.line.closed, state.line.open].join(",") : null;
  for (const [name, state, expected] of [
    ["ray", ray, "1,0,1,0"], ["whole", whole, "1,0,0,0"], ["hole", hole, "2,0,0,2"], ["point", point, "0,1,0,0"],
    ["empty", empty, "0,0,0,0"], ["interval", interval, "1,0,1,1"],
  ]) check(shape(state) === expected, `${name}: drawn as intervals, points, filled and open ends ${expected}: ${shape(state)}`);
  check(interval.line?.titles === 1, `interval: the line's title is written once: ${interval.line?.titles}`);
  for (const [name, state] of Object.entries({ ray, whole, hole, point, empty, emptyZh, interval })) {
    check(state.line?.covered.length === 0, `${name}: the zoom buttons cover no part of the line: ${state.line?.covered}`);
    // Each of these lines is at most 9 units on whole ticks, over 48 board units a tick: it cannot zoom.
    check(state.line && !state.line.zoom && !state.line.strip, `${name}: a line that cannot zoom has no zoom buttons and no overview strip: ${JSON.stringify(state.line)}`);
  }
  // One height whatever the set is (the interval's card has a title, a row more).
  const lineSizes = [ray, whole, hole, point, empty].map((state) => Math.round(state.card.height));
  check(new Set(lineSizes).size === 1, `solution sets: one card height: ${lineSizes}`);
  // The learner takes the ray's bound to the end of the line.
  const atEnd = await page.evaluate(({ events }) => {
    window.start(events, "ray-end", "en-US");
    while (window.session.projection.status !== "completed") window.session.advance();
    const id = Object.keys(window.session.projection.board.nodes)[0];
    const max = window.session.projection.board.nodes[id].content.frame.range.max;
    window.session.changeStudentParameter(id, "a", max, "mouse");
    window.draw();
    return { max, state: window.read() };
  }, { events: events.ray });
  check(atEnd.state.line?.covered.length === 0, `ray at the end: the zoom buttons cover no part of the line: ${atEnd.state.line?.covered}`);
  check(atEnd.state.line && !atEnd.state.line.zoom && Math.round(atEnd.state.card.height) === Math.round(ray.card.height),
    `ray at the end: the learner's set leaves the card as it was, no buttons, one height: ${atEnd.state.card?.height} vs ${ray.card.height}`);
  check(atEnd.state.args.a === atEnd.max && atEnd.state.kind === "number_line" && shape(atEnd.state) === "1,0,1,0", `ray: the learner's bound at the line's end draws with its filled end: ${JSON.stringify(atEnd.state.args)} ${shape(atEnd.state)}`);
  await shot("ray-at-end");
  await shot("ray-controls", "#controls");
  const form = await page.evaluate(() => [...document.querySelectorAll("#controls select option")].map((option) => option.textContent));
  check(JSON.stringify(form) === JSON.stringify(["x > a", "x ≥ a", "x < a", "x ≤ a"]), `ray: the form offers the one-bound forms, written as inequalities: ${form}`);

  // A solution's bounds set by the lesson, played: between the ticks, then off the line.
  await page.evaluate(({ events }) => { window.start(events, "move", "en-US", {}); }, { events: events.move });
  const moved = await page.evaluate(async () => {
    window.session.setSpeed(2);
    window.session.play();
    const seen = [];
    for (let index = 0; index < 1000 && window.session.projection.status !== "completed"; index += 1) {
      await new Promise((resolve) => setTimeout(resolve, 40));
      window.draw();
      const state = window.read();
      if (state.args) seen.push({ a: state.args.a, b: state.args.b, intervals: state.line?.intervals, max: state.frame?.range?.max });
    }
    return seen;
  });
  const between = moved.filter((state) => state.a > 1 && state.a < 2.5);
  const farther = moved.filter((state) => state.b > 5 && state.b < 12);
  check(between.length > 0 && farther.length > 0 && moved.every((state) => state.intervals === 1),
    `move: each bound seen on its way, the interval drawn throughout: ${JSON.stringify([...new Set(moved.map((state) => `${state.a}/${state.b}`))].slice(0, 12))}`);
  check(moved.at(-1)?.a === 2.5 && moved.at(-1)?.b === 12 && moved.at(-1)?.max >= 12, `move: ends at 2.5 and 12 on a widened line: ${JSON.stringify(moved.at(-1))}`);
  await shot("move");

  // A lesson's set that widens the frame past the zoom limit: the card grows once, as its buttons and strip appear,
  // and the card written below it moves down, never under it. In board units (the camera aside).
  const boxes = () => page.evaluate(() => {
    const nodes = [...document.querySelectorAll("#board .board-node")];
    const card = nodes.find((node) => node.dataset.kind === "number_line"), below = nodes.find((node) => node.dataset.kind === "text");
    const box = (node) => node && { top: node.offsetTop, bottom: node.offsetTop + node.offsetHeight, left: node.offsetLeft, right: node.offsetLeft + node.offsetWidth };
    return { card: box(card), below: box(below), zoom: Boolean(card?.querySelector(".number-line-zoom")), strip: Boolean(card?.querySelector(".number-line-overview")), a: window.session.projection.board.nodes[card?.dataset.id]?.content?.args?.a, frame: JSON.stringify(window.session.projection.board.nodes[card?.dataset.id]?.content?.frame) };
  });
  await page.evaluate(({ events }) => window.start(events, "widen", "en-US"), { events: events.widen });
  const widened = [];
  for (;;) {
    const result = await page.evaluate(() => window.step());
    if (result.done) break;
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 0)));
    const state = await boxes();
    if (state.card && state.below) widened.push(state);
  }
  // The board measures a card after drawing it; read once more after it settles.
  await page.waitForTimeout(300);
  await page.evaluate(() => window.draw());
  widened.push(await boxes());
  const narrow = widened.find((state) => state.a === 1), wide = widened.at(-1);
  const overlap = (a, b) => a.top < b.bottom && b.top < a.bottom && a.left < b.right && b.left < a.right;
  check(narrow && !narrow.zoom && !narrow.strip && wide.a === 2.5 && wide.zoom && wide.strip, `widen: no zoom on -1..7, buttons and strip once the half ticks come: ${JSON.stringify([narrow, wide])}`);
  const heights = [...new Set(widened.map((state) => state.card.bottom - state.card.top))];
  check(heights.length === 2 && heights[1] > heights[0], `widen: the card grows once: ${heights.join(" → ")}`);
  check(widened.every((state) => !overlap(state.card, state.below)), `widen: the card below never lies under the line card: ${JSON.stringify(widened.map((state) => [state.card, state.below]))}`);
  check(wide.below.top > narrow.below.top, `widen: the card below moves down: ${narrow?.below.top} → ${wide.below.top}`);
  widenReport.push({ before: { card: narrow?.card, below: narrow?.below }, after: { card: wide.card, below: wide.below } });
  const widenedLine = await page.evaluate(() => window.read().line);
  check(widenedLine?.zoom && widenedLine.covered.length === 0, `widen: the buttons that appear cover no part of the line: ${JSON.stringify(widenedLine)}`);
  // The same lesson played (not stepped): at every frame the card below lies clear of the line card.
  await page.evaluate(({ events }) => { window.start(events, "widen-played", "en-US", {}); }, { events: events.widen });
  const played = await page.evaluate(async () => {
    window.session.setSpeed(2);
    window.session.play();
    const seen = [];
    for (let index = 0; index < 1000 && window.session.projection.status !== "completed"; index += 1) {
      await new Promise((resolve) => setTimeout(resolve, 40));
      window.draw();
      const nodes = [...document.querySelectorAll("#board .board-node")];
      const card = nodes.find((node) => node.dataset.kind === "number_line"), below = nodes.find((node) => node.dataset.kind === "text");
      if (card && below) seen.push({ card: [card.offsetTop, card.offsetTop + card.offsetHeight], below: [below.offsetTop, below.offsetTop + below.offsetHeight] });
    }
    return seen;
  });
  check(played.length > 5 && played.every((state) => state.below[0] >= state.card[1]), `widen, played: the card below never lies under the line card: ${JSON.stringify(played.filter((state) => state.below[0] < state.card[1]).slice(0, 3))} of ${played.length}`);
  await shot("widen", "#board");
  // The learner's own sets never change the frame, so the card keeps its size and its buttons at every stop of a.
  const learner = await page.evaluate(() => {
    const id = Object.keys(window.session.projection.board.nodes).find((key) => window.session.projection.board.nodes[key].kind === "component");
    const card = () => window.session.projection.board.nodes[id].content;
    const { min, step } = window.componentControlModels(window.session.projection.board).find((control) => control.nodeId === id && control.path === "a") ?? {};
    const seen = [];
    for (let value = min; value !== undefined && value < card().args.b - 1e-9; value = Number((value + step).toPrecision(12))) {
      try { window.session.changeStudentParameter(id, "a", value, "mouse"); } catch { continue; }
      window.draw();
      const node = document.querySelector(`#board .board-node[data-kind="number_line"]`);
      seen.push({ a: card().args.a, frame: JSON.stringify(card().frame), height: node.offsetHeight, zoom: Boolean(node.querySelector(".number-line-zoom")) });
    }
    return seen;
  });
  check(learner.length > 3 && new Set(learner.map((state) => `${state.frame}|${state.height}|${state.zoom}`)).size === 1 && learner[0].frame === wide.frame,
    `widen: the learner's sets keep the frame, the card's size and its buttons: ${JSON.stringify([...new Set(learner.map((state) => `${state.frame}|${state.height}|${state.zoom}`))])} over ${learner.length} values`);
  check(errors.length === 0, `page errors: ${errors.join("; ")}`);
} finally {
  await browser.close();
  server.close();
}
if (failures.length) {
  console.error(failures.map((failure) => `FAIL ${failure}`).join("\n"));
  process.exit(1);
}
console.log(`widen: line card and card below, board units: ${JSON.stringify(widenReport)}`);
console.log(`component browser checks passed: a bar chart component revealed by sets with its statistics of the bars drawn, one size, in English and Chinese; controls kept through every change (open section, focus); a learner's drag moving a bar and not the axis, logged once; a target's control brought into sight; a lesson's set played with the card's controls locked; solution sets as a ray, a whole line, a hole, a point, an interval and an empty set with its words, one height, no zoom controls on lines that cannot zoom; a line widened past the zoom limit grows once and the card below moves down; the learner's sets keep the frame. ${saved.length} screenshots in ${shots}`);
