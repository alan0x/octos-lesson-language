// Browser checks for component cards (decision 0032), with the runtime's own stylesheet:
// - a bar chart component revealed bar by bar by the lesson's `set`, its mean and median of the bars drawn with
//   "of N shown", one card size throughout, in English and Chinese;
// - its controls: one element per card and parameter, kept through every change (the open row section, focus on a
//   row's slider while the lesson switches the values on); a learner's drag of a row value moves the bar and
//   never the axis;
// - a lesson's set of a number played smoothly: the card's controls locked while it plays, the value on its way,
//   and the card where the set ends afterwards;
// - a solution set on a number line: a ray, a ray whose bound the learner takes to the line's end, a whole line, a
//   line with a hole, one filled point, and an empty set with its words in the board's language; one size for all.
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
const solution = (relation, a, b) => ({ component: "math/number_line_solution@1", args: { relation, a, ...(b === undefined ? {} : { b }) } });
const cases = {
  reveal: lesson(fruit, [set("two", "shown", 2), set("three", "shown", 3), set("all", "shown", 4), set("values", "show_values", true), set("more", "rows.r3.value", 14)]),
  grow: lesson(fruit, [set("all", "shown", 4), set("grow", "rows.r1.value", 9, { duration_intent: "brief" })]),
  ray: lesson(solution("x>=a", 2)),
  whole: lesson(solution("x<a|x>b", 5, 2)),
  hole: lesson(solution("x<a|x>b", 3, 3)),
  point: lesson(solution("a<=x<=b", 3, 3)),
  empty: lesson(solution("a<x<b", 4, 1)),
  interval: lesson(solution("a<x<=b", -1, 3)),
};
const events = Object.fromEntries(Object.entries(cases).map(([name, authored]) => [name, normalizeAuthoringLesson(authored, host(name))]));

const bundle = await build({
  stdin: { contents: `
    import "./packages/web-runtime/styles.css";
    import { mountInfiniteBoard } from "./packages/web-runtime/src/board-view.ts";
    import { BrowserLessonSession, LocalPlaybackStore } from "./packages/web-runtime/src/runtime.ts";
    import { ComponentControlsView, componentControlModels } from "./packages/web-runtime/src/component-cards.ts";
    import { ui } from "./packages/web-runtime/src/ui-localization.ts";
    Object.assign(window, { mountInfiniteBoard, BrowserLessonSession, LocalPlaybackStore, ComponentControlsView, componentControlModels, ui });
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
        line: document.querySelector(".number-line-preview, .number-line") ? {
          intervals: document.querySelectorAll("#board [class*='number-line-interval']").length,
          points: document.querySelectorAll("#board [class*='number-line-point']").length,
          caption: document.querySelector("#board .number-line-caption")?.textContent ?? null,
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
  const shot = async (name) => {
    await page.waitForTimeout(500);
    const path = `${shots}/${name}.png`;
    const card = await page.evaluate(() => { const r = document.querySelector("#board .board-node").getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; });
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
  const kept = await page.evaluate(() => ({
    open: document.querySelector("#controls details").open,
    same: document.querySelector("#controls [data-key$='|rows.r2.value'] input")?.dataset.mark === "kept",
    focused: document.activeElement?.dataset?.mark === "kept",
    controls: [...document.querySelectorAll("#controls .oll-component-control")].map((control) => control.dataset.key.split("|")[1]),
  }));
  check(opened && kept.open && kept.same && kept.focused, `reveal: the row section stays open, the slider is the same element and keeps focus: ${JSON.stringify(kept)}`);
  check(JSON.stringify(kept.controls) === JSON.stringify(["shown", "show_values", "show_mean", "show_median", "rows.r1.value", "rows.r2.value", "rows.r3.value", "rows.r4.value"]), `reveal: a control per adjustable parameter: ${kept.controls}`);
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
  await shot("reveal");
  // The same, in Chinese.
  const zh = await play("reveal", "zh-CN");
  check(zh[1].mean?.of === "前 2 根" && zh[1].mean?.text.startsWith("平均数"), `reveal-zh: the statistics' words in Chinese: ${JSON.stringify(zh[1].mean)}`);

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
  for (const [name, state] of Object.entries({ ray, whole, hole, point, empty, interval })) check(state.kind === "number_line", `${name}: drawn as a number line`);
  check(empty.line?.caption === "No solution" && emptyZh.line?.caption === "无解", `empty: "No solution" in the board's language: ${empty.line?.caption} / ${emptyZh.line?.caption}`);
  check(ray.line?.caption?.trim() === "" && whole.line?.caption?.trim() === "", "a set that is not empty writes no words");
  const lineSizes = [ray, whole, hole, point, empty, interval].map((state) => Math.round(state.card.height));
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
  check(atEnd.state.args.a === atEnd.max && atEnd.state.kind === "number_line", `ray: the learner's bound at the line's end draws: ${JSON.stringify(atEnd.state.args)}`);
  await shot("ray-at-end");
  check(errors.length === 0, `page errors: ${errors.join("; ")}`);
} finally {
  await browser.close();
  server.close();
}
if (failures.length) {
  console.error(failures.map((failure) => `FAIL ${failure}`).join("\n"));
  process.exit(1);
}
console.log(`component browser checks passed: a bar chart component revealed by sets with its statistics of the bars drawn, one size, in English and Chinese; controls kept through every change (open section, focus); a learner's drag moving a bar and not the axis, logged once; a lesson's set played with the card's controls locked; solution sets as a ray, a whole line, a hole, a point, an interval and an empty set with its words, one height. ${saved.length} screenshots in ${shots}`);
