// Browser checks for counters and groups as components (decision 0035), with the runtime's own stylesheet, at
// 1366×768 and 1920×1080. Every card here is drawn from a real component call, played by the player:
// - the ten frame (ten frames and five frames, two colours, crossed out, its counts written), the part-whole diagram
//   (parts; the whole and a part; a part larger than the whole; three parts; facts and reveal), equal groups (rings,
//   an array, turned, shown, zero groups) and sharing (dealt by groups and by group size, a remainder, 144 groups of
//   1, shaded groups), in English and in Chinese: drawn as `counters` cards with their words in the board's language;
// - the controls panel built from the signature (OLL's ComponentControlsView with componentControlWords): a slider
//   per whole number, a checkbox per switch, no control for a hidden choice, in English and in Chinese;
// - every slider and switch moved to its ends by the learner: the card keeps its size, everything drawn inside it;
// - ten-frame taps with real pointer clicks and the keyboard, wired as a host wires its card tap handler (the session's
//   studentCardLive and tapStudentCard): an empty cell, a counter and a crossed-out counter, each once; taps fill only
//   the cells drawn (to 10 on a card planned for 7, 5 on five frames planned for 3) while the sliders reach 20; an empty
//   cell adds past a total of 20 and changes nothing with the colour being added at 20; five frames the same; locked
//   while the lesson plays its set of the card;
// - the smallest tap targets (the learner at 20 + 20 on cards planned for 7 and for 3, counts written and not, the
//   cells the same either way): the cell in the card's own units, on this page (the board's starting camera scale, 0.78, which this page never moves),
//   and as the teaching camera would fit the card (at most 1.3).
// - a counters card with a math line and a note below, its controls, practice and an answer card docked as Learn docks
//   them: each placed, and the controls, the practice and every card apart.
// Screenshots are saved in dist/counters-components-check/ (OLL_COUNTERS_COMPONENTS_SCREENSHOTS names another folder).
import { chromium } from "playwright-core";
import { build } from "esbuild";
import { existsSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { normalizeAuthoringLesson } from "../dist/packages/core/src/index.js";

const place = { relation: "new_region" };
const lesson = (content, beats = []) => ({
  dsl: "octos.lesson", version: "0.1", profile: "authoring",
  lesson: { mode: "explain", language: "en-US", title: "Counters", goals: ["Look"] },
  steps: [{ key: "s", purpose: "Look", beats: [
    { key: "b", say: "Here it is.", actions: [{ do: "write", as: "card", kind: "component", role: "main_visual", content, place }] },
    ...beats,
  ] }],
  close: { summary: "Done.", focus: ["card"] },
});
const host = (lessonId) => ({ lessonId, boardId: "b", baseRevision: 0, regionIntent: "new_topic" });

const calls = {
  ten: { component: "math/ten_frame@1", args: { first: 8, second: 5, crossed: 3, show_count: true, label: "Apples" } },
  tenSeven: { component: "math/ten_frame@1", args: { first: 7 } },
  five: { component: "math/ten_frame@1", args: { first: 3, frame_size: "5", show_count: true } },
  twenty: { component: "math/ten_frame@1", args: { first: 20, second: 20, show_count: true } },
  bond: { component: "math/part_whole@1", args: { given: "parts", parts: [{ value: 6 }, { value: 4 }], show_facts: true } },
  missing: { component: "math/part_whole@1", args: { given: "whole_and_part", whole: 47, part: 40, show_facts: true, reveal: true } },
  tooBig: { component: "math/part_whole@1", args: { given: "whole_and_part", whole: 6, part: 10, show_facts: true } },
  three: { component: "math/part_whole@1", args: { given: "parts", parts: [{ value: 300 }, { value: 40 }, { value: 7 }], show_facts: true, reveal: true } },
  rings: { component: "math/equal_groups@1", args: { groups: 3, size: 4, show_total: true } },
  array: { component: "math/equal_groups@1", args: { groups: 4, size: 6, layout: "array", show_total: true } },
  turned: { component: "math/equal_groups@1", args: { groups: 4, size: 6, layout: "array", turned: true, show_total: true } },
  big: { component: "math/equal_groups@1", args: { groups: 10, size: 12, show_total: true, shown: 7 } },
  zero: { component: "math/equal_groups@1", args: { groups: 0, size: 5 } },
  share: { component: "math/share@1", args: { total: 13, by: "groups", count: 4, reveal: true, marked: 1 } },
  dealing: { component: "math/share@1", args: { total: 13, by: "groups", count: 4, dealt: 6 } },
  grouping: { component: "math/share@1", args: { total: 14, by: "group_size", count: 4, dealt: 9, reveal: true } },
  many: { component: "math/share@1", args: { total: 144, by: "group_size", count: 1, reveal: true, marked: 48 } },
};
const cases = {
  ...Object.fromEntries(Object.entries(calls).map(([name, call]) => [name, lesson(call)])),
  // The lesson sets the ten frame's first count while the learner is there: its taps are locked while it plays.
  full: lesson({ component: "math/ten_frame@1", args: { first: 20, second: 5 } }),
  fullFive: lesson({ component: "math/ten_frame@1", args: { first: 20, second: 5, frame_size: "5" } }),
  // A lesson's card with a math line and a note below it (Learn, 2026-12-08: the controls and practice of a counters
  // card covered them), one per component.
  ...Object.fromEntries(["share", "ten", "missing", "rings"].map((name) => [`multi-${name}`, lesson(calls[name], [
    { key: "m", say: "Write it.", actions: [{ do: "write", as: "eq", kind: "math", role: "conclusion", content: { fragments: [{ as: "eq", latex: "12 \\div 3 = 4" }] }, place: { relation: "below", anchor: "card", align: "start", gap: "normal" } }] },
    { key: "n", say: "Note it.", actions: [{ do: "write", as: "rule", kind: "note", role: "conclusion", content: { text: "Each group gets the same number." }, place: { relation: "below", anchor: "eq", align: "start", gap: "normal" } }] },
  ])])),
  lock: lesson(calls.tenSeven, [{ key: "g", say: "Now twelve.", actions: [{ do: "set", target: "card.first", value: 12 }] }]),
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
    : '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/probe.css"><div id="board" style="position:fixed;inset:0"></div><div id="controls" style="position:fixed;right:0;bottom:0;width:420px;background:#fff;border:1px solid #ccc"></div><script type="module" src="/probe.js"></script>');
});
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
const executablePath = process.env.OLL_CHROME_PATH ?? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((path) => existsSync(path));
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
const shots = process.env.OLL_COUNTERS_COMPONENTS_SCREENSHOTS ?? fileURLToPath(new URL("../dist/counters-components-check", import.meta.url));
mkdirSync(shots, { recursive: true });
const saved = [];
const failures = [];
const report = [];
const check = (condition, message) => { if (!condition) failures.push(message); };
try {
  for (const [width, height] of [[1366, 768], [1920, 1080]]) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForFunction(() => window.BrowserLessonSession);
    await page.evaluate(() => {
      window.draw = () => window.mounted.view.render(window.session.projection.board, window.session.currentOperation);
      window.start = (events, locale, options = {}) => {
        document.querySelector("#board").replaceChildren();
        document.querySelector("#controls").replaceChildren();
        window.session = new window.BrowserLessonSession(events, new window.LocalPlaybackStore(), `p:${Math.random()}`, { reducedMotion: options.reducedMotion ?? true });
        window.mounted = window.mountInfiniteBoard(document.querySelector("#board"));
        window.mounted.view.setLocale(locale);
        // As a host wires it (Learn's oll-lesson-runtime, the playback harness): the session decides and changes.
        window.mounted.view.setCardTapHandler({
          live: (nodeId) => window.session.studentCardLive(nodeId),
          tap: (nodeId, tap, input) => { const result = window.session.tapStudentCard(nodeId, tap, input); window.draw(); return result; },
        });
        if (!options.stopAtSet) for (let index = 0; index < 50 && window.session.projection.status !== "completed"; index += 1) window.session.advance();
        window.id = Object.keys(window.session.projection.board?.nodes ?? {}).find((key) => window.session.projection.board.nodes[key].kind === "component");
        window.draw();
      };
      window.controlsFor = (locale) => {
        const controls = document.querySelector("#controls");
        controls.replaceChildren();
        const view = new window.ComponentControlsView(controls, (nodeId, path, value, event) => { window.session.handleStudentParameterInput(nodeId, path, value, event); window.draw(); }, (source, values) => window.componentControlWords(source, values, locale));
        view.render(window.componentControlModels(window.session.projection.board));
        return [...controls.querySelectorAll(".oll-component-control")].filter((control) => !control.hidden).map((control) => ({
          path: control.dataset.key.split("|")[1], type: control.dataset.type, label: control.querySelector(".oll-component-control-label").textContent,
          input: control.querySelector("select") ? "select" : control.querySelector("input").type,
        }));
      };
      window.learner = (path, value) => { window.session.changeStudentParameter(window.id, path, value, "mouse"); window.draw(); };
      window.sliders = () => window.componentControlModels(window.session.projection.board).filter((model) => !model.hidden)
        .map((model) => ({ path: model.path, type: model.type, min: model.min, max: model.max }));
      window.read = () => {
        const card = document.querySelector("#board .board-node");
        const r = card.getBoundingClientRect();
        const svg = card.querySelector("svg.counters");
        const args = window.session.projection.board.nodes[window.id].content.args;
        return {
          kind: card.dataset.kind, own: { width: card.offsetWidth, height: card.offsetHeight }, box: { x: r.left, y: r.top, width: r.width, height: r.height },
          title: card.querySelector(".node-title")?.textContent ?? null,
          texts: svg ? [...svg.querySelectorAll("text")].map((text) => text.textContent).filter(Boolean) : [],
          aria: svg?.getAttribute("aria-label") ?? null,
          cells: svg ? [...svg.querySelectorAll(".counters-cell")].map((cell) => ({ tap: cell.dataset.ollTap ?? null, box: (() => { const b = cell.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, width: b.width, height: b.height }; })() })) : [],
          counters: svg ? svg.querySelectorAll(".counters-counter").length : 0,
          fit: { width: window.mounted.view.cardFitWidth(), height: window.mounted.view.cardFitHeight() },
          // A cell's side in the card's own units (the picture's width is the card's own CSS pixels).
          cellUnits: svg && svg.querySelector(".counters-cell") ? Number((svg.querySelector(".counters-cell").getBoundingClientRect().width * svg.viewBox.baseVal.width / svg.getBoundingClientRect().width).toFixed(1)) : null,
          // Every word, counter, cell, ring and line drawn inside the picture (half a pixel of rounding).
          outside: svg ? (() => {
            const own = svg.getBoundingClientRect();
            return [...svg.querySelectorAll("text, circle, rect, line, path, ellipse")].filter((element) => {
              const b = element.getBoundingClientRect();
              if (b.width === 0 && b.height === 0) return false;
              return b.left < own.left - 0.5 || b.top < own.top - 0.5 || b.right > own.right + 0.5 || b.bottom > own.bottom + 0.5;
            }).map((element) => `${element.tagName}.${element.getAttribute("class") ?? ""} ${element.textContent ?? ""}`.trim());
          })() : [],
          args,
        };
      };
    });
    const shot = async (name) => {
      await page.waitForTimeout(250);
      const path = `${shots}/${width}-${name}.png`;
      const card = await page.evaluate(() => { const r = document.querySelector("#board .board-node").getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; });
      const x = Math.max(0, card.x - 16), y = Math.max(0, card.y - 16);
      await page.screenshot({ path, clip: { x, y, width: Math.min(width - x, card.width + 32), height: Math.min(height - y, card.height + 32) } });
      saved.push(path);
    };
    const open = async (name, locale = "en-US", options = {}) => {
      await page.evaluate(({ events, locale, options }) => window.start(events, locale, options), { events: events[name], locale, options });
      await page.waitForTimeout(400);
      return page.evaluate(() => window.read());
    };

    // 1. Every picture from a real call, in English and Chinese.
    for (const locale of ["en-US", "zh-CN"]) {
      const tag = locale.slice(0, 2);
      for (const name of Object.keys(calls)) {
        if (width === 1920 && tag === "zh" && !["ten", "missing", "rings", "share"].includes(name)) continue;
        const state = await open(name, locale);
        check(state.kind === "counters", `${width} ${tag} ${name}: drawn as counters: ${state.kind}`);
        check(state.outside.length === 0, `${width} ${tag} ${name}: drawn inside the picture: ${state.outside}`);
        check(state.texts.every((text) => tag === "zh" || !/[⺀-鿿]/u.test(text)), `${width} en ${name}: no Chinese words: ${state.texts}`);
        await shot(`${name}-${tag}`);
        const joined = state.texts.join(" | ");
        if (name === "ten") {
          check(state.title === "Apples", `${tag} ten: the label as the card's title: ${state.title}`);
          check(tag === "en" ? /Total 13/u.test(joined) && /Crossed out 3/u.test(joined) && /Left 10/u.test(joined) : /总数 13/u.test(joined) && /划掉 3/u.test(joined) && /剩下 10/u.test(joined), `${tag} ten: the counts written in the board's language: ${joined}`);
          check(state.counters === 13, `${tag} ten: 13 counters drawn: ${state.counters}`);
        }
        // The picture's name for screen readers: five frames are named so (not "Ten frames").
        if (name === "five" || name === "ten") check(state.aria === (name === "five" ? (tag === "en" ? "Five frames" : "五格框") : (tag === "en" ? "Ten frames" : "十格框")), `${width} ${tag} ${name}: named for screen readers: ${state.aria}`);
        if (name === "tooBig") check(tag === "en" ? joined.includes("This part is larger than the whole") : joined.includes("这一部分比整体大"), `${tag} tooBig: the note: ${joined}`);
        if (name === "missing") check(joined.includes("47 − 40 = 7") && !joined.includes("?"), `${tag} missing: revealed facts: ${joined}`);
        if (name === "bond") check(joined.includes("6 + 4 = ?") && joined.includes("? − 6 = 4"), `${tag} bond: the whole is ? until revealed: ${joined}`);
        if (name === "share") check(tag === "en" ? joined.includes("13 ÷ 4 = 3 remainder 1") && joined.includes("Left over") : joined.includes("13 ÷ 4 = 3 余 1") && joined.includes("余下"), `${tag} share: the division and the left over: ${joined}`);
        if (name === "rings") check(joined.includes("3 × 4 = 12") && joined.includes("8"), `${tag} rings: totals and the product: ${joined}`);
        if (name === "turned") check(joined.includes("6 × 4 = 24"), `${tag} turned: the array turned: ${joined}`);
        if (name === "zero") check(joined.includes("0 × 5 = 0"), `${tag} zero: the count written: ${joined}`);
        if (name === "many") check(state.counters === 144 && joined.includes("144 ÷ 1 = 144"), `${tag} many: 144 groups of 1: ${state.counters} ${joined}`);
        if (tag === "en") report.push({ width, card: name, size: state.own });
      }
    }

    // 2. The controls panel from the signature, in English and Chinese: a slider per whole number, a checkbox per switch.
    for (const name of ["ten", "missing", "bond", "array", "share"]) {
      for (const locale of ["en-US", "zh-CN"]) {
        await open(name, locale);
        const controls = await page.evaluate((locale) => window.controlsFor(locale), locale);
        check(controls.length > 0 && controls.every((control) => (control.type === "boolean" ? control.input === "checkbox" : control.input === "range")), `${width} ${locale} ${name}: sliders and checkboxes: ${JSON.stringify(controls)}`);
        check(controls.every((control) => locale === "zh-CN" || !/[⺀-鿿{}]/u.test(control.label)), `${width} en ${name}: control words in English: ${controls.map((control) => control.label)}`);
        if (name === "missing") check(JSON.stringify(controls.map((control) => control.path)) === JSON.stringify(["whole", "part", "reveal", "show_facts"]), `${name}: only the given set's controls: ${controls.map((control) => control.path)}`);
        if (locale === "en-US" || name === "ten") {
          await page.evaluate(() => { const controls = document.querySelector("#controls"); controls.querySelector("details")?.setAttribute("open", ""); });
          await page.waitForTimeout(100);
          const path = `${shots}/${width}-${name}-controls-${locale.slice(0, 2)}.png`;
          await page.locator("#controls").screenshot({ path });
          saved.push(path);
        }
      }
      // Every slider and switch to its ends: the card keeps its size.
      await open(name, "en-US");
      const before = await page.evaluate(() => window.read().own);
      for (const slider of await page.evaluate(() => window.sliders())) {
        for (const value of slider.type === "boolean" ? [true, false] : [slider.min, slider.max]) {
          await page.evaluate(({ path, value }) => window.learner(path, value), { path: slider.path, value });
          const read = await page.evaluate(() => window.read());
          const now = read.own;
          check(now.width === before.width && now.height === before.height, `${width} ${name} ${slider.path} = ${value}: the card keeps its size: ${JSON.stringify(before)} → ${JSON.stringify(now)}`);
          check(read.outside.length === 0, `${width} ${name} ${slider.path} = ${value}: drawn inside the picture: ${read.outside}`);
        }
      }
    }

    // 3. Ten-frame taps, real pointer clicks.
    for (const name of ["tenSeven", "five"]) {
      let state = await open(name);
      const first = state.args.first;
      const click = async (kind) => {
        const cell = state.cells.find((each) => each.tap?.startsWith(`${kind}:`));
        check(cell, `${width} ${name}: a ${kind} cell to tap: ${JSON.stringify(state.cells.map((each) => each.tap))}`);
        if (!cell) return;
        await page.mouse.click(cell.box.x, cell.box.y);
        await page.waitForTimeout(150);
        state = await page.evaluate(() => window.read());
      };
      check(state.cells.length > 0 && state.cells.every((cell) => cell.tap), `${width} ${name}: every cell takes a tap while live`);
      report.push({ width, card: name, cellOnScreen: Math.round(state.cells[0].box.width) });
      await click("empty");
      check(state.args.first === first + 1, `${width} ${name}: an empty cell adds a counter: ${state.args.first}`);
      await click("counter");
      check(state.args.crossed === 1, `${width} ${name}: a counter is crossed out: ${state.args.crossed}`);
      await shot(`${name}-tapped`);
      await click("crossed");
      check(state.args.crossed === 0, `${width} ${name}: a crossed-out counter is back: ${state.args.crossed}`);
      // At 20 nothing moves: on a card planned for 7 the frames are full, so there is no empty cell to tap; on one the
      // lesson planned for 25, with the second colour back to 0, an empty cell stays and a click on it changes nothing.
      await page.evaluate(() => window.learner("first", 20));
      state = await page.evaluate(() => window.read());
      check(state.args.first === 20 && !state.cells.some((cell) => cell.tap.startsWith("empty:")), `${width} ${name}: at 20 the frames are full: ${JSON.stringify(state.cells.map((each) => each.tap))}`);
      state = await open(name === "five" ? "fullFive" : "full");
      await page.evaluate(() => window.learner("second", 0));
      state = await page.evaluate(() => window.read());
      const operations = await page.evaluate(() => window.session.studentOperations.length);
      await click("empty");
      check(state.args.first === 20 && state.args.second === 0, `${width} ${name}: at 20 an empty cell changes nothing: ${JSON.stringify(state.args)}`);
      check(await page.evaluate(() => window.session.studentOperations.length) === operations, `${width} ${name}: nothing logged at 20`);
      await shot(`${name}-at-20`);
    }
    // How far taps reach (decision 0035 §5): they fill only the empty cells drawn (the frames follow §1: the room the
    // lesson planned), so on the card planned for 7 they stop at 10 and on the five frames planned for 3 at 5; the
    // sliders reach the whole range. When every drawn cell is full, or the colour being added is at 20, an empty cell's
    // tap changes nothing; below 20 it adds, also past a total of 20 (20 per colour, the owner's range).
    for (const [name, full] of [["tenSeven", 10], ["five", 5]]) {
      let state = await open(name);
      let taps = 0;
      for (; taps < 45; taps += 1) {
        const cell = state.cells.find((each) => each.tap?.startsWith("empty:"));
        if (!cell) break;
        await page.mouse.click(cell.box.x, cell.box.y);
        await page.waitForTimeout(60);
        state = await page.evaluate(() => window.read());
      }
      check(state.args.first === full && (state.args.second ?? 0) === 0 && state.cells.length === full && !state.cells.some((each) => each.tap?.startsWith("empty:")), `${width} ${name}: taps fill the drawn cells to ${full} and stop: ${JSON.stringify({ taps, args: state.args, cells: state.cells.length })}`);
      if (width === 1366) await shot(`${name}-taps-reach`);
      await page.evaluate(() => window.learner("first", 20));
      state = await page.evaluate(() => window.read());
      check(state.args.first === 20 && state.cells.length === 20, `${width} ${name}: the slider reaches 20: ${state.args.first}`);
    }
    {
      let state = await open("full");
      await page.evaluate(() => { window.learner("first", 12); window.learner("second", 8); });
      state = await page.evaluate(() => window.read());
      let cell = state.cells.find((each) => each.tap?.startsWith("empty:"));
      check(cell, `${width} full: an empty cell at 12 + 8 on the card planned for 20 + 5`);
      if (cell) { await page.mouse.click(cell.box.x, cell.box.y); await page.waitForTimeout(100); }
      state = await page.evaluate(() => window.read());
      check(state.args.first === 12 && state.args.second === 9, `${width} full: an empty cell adds to the second colour past a total of 20: ${JSON.stringify(state.args)}`);
      if (width === 1366) await shot("full-past-20");
      await page.evaluate(() => { window.learner("first", 5); window.learner("second", 20); });
      state = await page.evaluate(() => window.read());
      cell = state.cells.find((each) => each.tap?.startsWith("empty:"));
      check(cell, `${width} full: an empty cell at 5 + 20`);
      const operations = await page.evaluate(() => window.session.studentOperations.length);
      if (cell) { await page.mouse.click(cell.box.x, cell.box.y); await page.waitForTimeout(100); }
      state = await page.evaluate(() => window.read());
      check(state.args.first === 5 && state.args.second === 20, `${width} full: the colour being added at 20, nothing changes: ${JSON.stringify(state.args)}`);
      check(await page.evaluate(() => window.session.studentOperations.length) === operations, `${width} full: nothing logged with the colour at 20`);
    }
    // The keyboard: a focused cell takes Enter and Space as a tap.
    {
      let state = await open("tenSeven");
      await page.focus('#board [data-oll-tap^="empty:"]');
      await page.keyboard.press("Enter");
      await page.waitForTimeout(100);
      state = await page.evaluate(() => window.read());
      check(state.args.first === 8, `${width} keyboard: Enter on an empty cell adds a counter: ${state.args.first}`);
      await page.focus('#board [data-oll-tap^="counter:"]');
      await page.keyboard.press(" ");
      await page.waitForTimeout(100);
      state = await page.evaluate(() => window.read());
      check(state.args.crossed === 1, `${width} keyboard: Space on a counter crosses it out: ${state.args.crossed}`);
    }
    // The smallest tap targets: the learner at 20 + 20 on cards the lesson planned for 7 (ten frames) and for 3 (five
    // frames), with the counts written and not. The frames take the arrangement with the largest cell in the card's own
    // size above the counts' row, kept either way: ticking the counts never moves a cell; the card keeps its size. On screen a cell is its size in the card times the board camera's scale: this page
    // never moves the camera, so it stays at the board's starting scale (0.78) at every width; the teaching camera fits
    // the card on the screen, at most 1.3 (as check:data-chart-components-browser reports it), and that is reported too.
    for (const [name, label, expected] of [["tenSeven", "ten frames planned for 7", 25.3], ["five", "five frames planned for 3", 19.2]]) {
      let cellsBefore;
      for (const counts of [false, true]) {
        const planned = await open(name);
        await page.evaluate((counts) => { window.learner("show_count", counts); window.learner("first", 20); window.learner("second", 20); }, counts);
        const worst = await page.evaluate(() => window.read());
        check(worst.cells.length === 40, `${width} ${name}: 40 cells`);
        check(worst.own.width === planned.own.width && worst.own.height === planned.own.height, `${width} ${name} counts ${counts}: the card keeps its size: ${JSON.stringify(planned.own)} → ${JSON.stringify(worst.own)}`);
        check(worst.outside.length === 0, `${width} ${name} counts ${counts}: drawn inside the picture: ${worst.outside}`);
        check(worst.cellUnits === expected, `${width} ${name} counts ${counts}: a cell ${expected} units: ${worst.cellUnits}`);
        const cells = JSON.stringify(worst.cells.map((cell) => [Math.round(cell.box.x - worst.box.x), Math.round(cell.box.y - worst.box.y), Math.round(cell.box.width)]));
        if (cellsBefore) check(cells === cellsBefore, `${width} ${name}: ticking the counts moves no cell`);
        cellsBefore = cells;
        report.push({
          width, card: `${label}, learner 20 + 20, counts ${counts ? "written" : "not written"}`,
          cellInCard: worst.cellUnits, cellOnScreen: Number(worst.cells[0].box.width.toFixed(1)), cameraScale: Number((worst.box.width / worst.own.width).toFixed(3)),
          fittedScale: Number(Math.min(1.3, worst.fit.width / worst.own.width, worst.fit.height / worst.own.height).toFixed(3)),
          cellFitted: Number((worst.cellUnits * Math.min(1.3, worst.fit.width / worst.own.width, worst.fit.height / worst.own.height)).toFixed(1)),
          cardOwn: worst.own, cardOnScreen: { width: Math.round(worst.box.width), height: Math.round(worst.box.height) },
        });
        await shot(`${name}-learner-40${counts ? "-counts" : ""}`);
      }
    }
    // A counters card with a math line and a note below it, its controls and practice docked as Learn docks them
    // (setRegionLayouts: the controls panel at its measured height, practice 330 × 180, an answer card on the math
    // line): the board places them, and the controls, the practice and every card are apart.
    for (const name of ["share", "ten", "missing", "rings"]) {
      await page.evaluate(({ events }) => window.start(events, "en-US"), { events: events[`multi-${name}`] });
      const placed = await page.evaluate(({ width, height }) => {
        const board = window.session.projection.board;
        const ids = Object.keys(board.nodes);
        const card = ids.find((id) => board.nodes[id].kind === "component");
        const eq = ids.find((id) => board.nodes[id].kind === "math");
        const region = board.nodes[card].region_id ?? "__legacy__";
        window.controlsFor("en-US");
        const controlsHeight = Math.ceil(document.querySelector("#controls").getBoundingClientRect().height);
        window.mounted.view.setRegionLayouts({ [region]: {
          // As Learn sends it: the cards' step, the viewport in progressive mode, the reading width.
          x: 20, y: 20, flow: "teaching", nodeSections: Object.fromEntries(ids.map((id) => [id, "s"])),
          composition: { width, height, mode: "progressive" }, reservedWidth: width - 56,
          attachments: [
            { id: "controls", kind: "control", anchorNodeId: card, ownerNodeId: card, anchorNodeIds: [card], width: 420, height: controlsHeight, focusHeight: controlsHeight, gap: 24 },
            { id: "controls:tasks", kind: "task", anchorNodeId: card, ownerNodeId: card, anchorNodeIds: [card], width: 330, height: 180, gap: 28 },
            { id: "answer", kind: "reflection", anchorNodeId: eq, width: 330, height: 150 },
          ],
        } });
        window.draw();
        const nodes = Object.fromEntries([...document.querySelectorAll("#board .board-node")].map((element, index) => [
          `${element.dataset.kind}#${index}`,
          { x: parseFloat(element.style.left), y: parseFloat(element.style.top), width: parseFloat(element.style.width), height: parseFloat(element.style.height) },
        ]));
        const cardRect = Object.entries(nodes).find(([key]) => key.startsWith("counters#"))?.[1];
        return { nodes, attachments: window.mounted.view.getAttachmentBoundsMap(), cardRect, controlsHeight };
      }, { width, height });
      check(Object.keys(placed.nodes).length === 3, `${width} multi-${name}: three cards: ${Object.keys(placed.nodes)}`);
      check(placed.attachments.controls && placed.attachments["controls:tasks"] && placed.attachments.answer, `${width} multi-${name}: the controls, the practice and the answer card are placed: ${Object.keys(placed.attachments)}`);
      if (placed.attachments.controls && placed.cardRect) {
        check(placed.attachments.controls.x === placed.cardRect.x && placed.attachments.controls.y >= placed.cardRect.y + placed.cardRect.height, `${width} multi-${name}: the controls dock under the card: ${JSON.stringify([placed.cardRect, placed.attachments.controls])}`);
      }
      const rects = Object.entries({ ...placed.nodes, ...placed.attachments });
      for (let i = 0; i < rects.length; i += 1) for (let j = i + 1; j < rects.length; j += 1) {
        const [an, a] = rects[i], [bn, b] = rects[j];
        check(!(a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y), `${width} multi-${name}: ${an} and ${bn} overlap: ${JSON.stringify([a, b])}`);
      }
      report.push({ width, card: `multi-${name}`, controlsHeight: placed.controlsHeight, attachments: Object.keys(placed.attachments).length });
    }

    // Locked while the lesson plays its set of the card.
    await page.evaluate(({ events }) => {
      window.start(events, "en-US", { reducedMotion: false, stopAtSet: true });
      let frame;
      do frame = window.session.advance(); while (frame && !(frame.operation.type === "action.apply" && frame.operation.action?.op === "lesson.parameter.set"));
      window.id = Object.keys(window.session.projection.board.nodes).find((key) => window.session.projection.board.nodes[key].kind === "component");
      window.session.play();
      window.draw();
    }, { events: events.lock });
    const locked = await page.evaluate(() => ({ locked: window.session.lockedComponentCards, live: window.session.studentCardLive(window.id) }));
    const during = await page.evaluate(() => window.read());
    check(locked.locked.length === 1 && locked.live === false, `${width} lock: the card is locked while the set plays: ${JSON.stringify(locked)}`);
    check(during.cells.every((cell) => !cell.tap), `${width} lock: no cell takes a tap while the set plays`);
    const target = during.cells.at(-1);
    await page.mouse.click(target.box.x, target.box.y);
    const operations = await page.evaluate(() => window.session.studentOperations.length);
    check(operations === 0, `${width} lock: the click changed nothing: ${operations}`);
    check(errors.length === 0, `${width}: page errors: ${errors.join("; ")}`);
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
console.log(JSON.stringify({ report, screenshots: saved.length, folder: shots }, null, 1));
if (failures.length) {
  console.error(`${failures.length} failures:\n${failures.join("\n")}`);
  process.exit(1);
}
console.log("counters components browser check passed");
