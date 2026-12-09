// Browser checks for tape diagrams, bar models and ratio tables as components (decision 0036), with the runtime's own
// stylesheet, at 1366×768 and 1920×1080. Every card here is drawn from a real component call, played by the player:
// - part_whole as a bar (parts; the whole and a part; a part larger than the whole; 9,990 and 10; a part of 0),
//   comparison bars (both amounts, labels and a sentence; the difference more and fewer, decimals and a unit; equal
//   amounts), bars of equal units (one to three bars, each given, shaded, percents, a unit that is not a whole number,
//   20 units) and the ratio table (2 and 3 quantities, 8 columns, factors, a column of 0, out of order; a double number
//   line with close ticks), in English and in Chinese: drawn as `counters` cards with their words in the board's
//   language, everything inside the picture and no two written texts on top of each other;
// - the controls panel built from the signature: a slider per number, a checkbox per switch, no control for a hidden
//   choice, in English and in Chinese;
// - every slider and switch moved to its ends by the learner: the card keeps its size, everything drawn inside it,
//   no two texts on top of each other.
// Screenshots are saved in dist/tape-components-check/ (OLL_TAPE_COMPONENTS_SCREENSHOTS names another folder).
import { chromium } from "playwright-core";
import { build } from "esbuild";
import { existsSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { normalizeAuthoringLesson } from "../dist/packages/core/src/index.js";

const place = { relation: "new_region" };
const lesson = (content) => ({
  dsl: "octos.lesson", version: "0.1", profile: "authoring",
  lesson: { mode: "explain", language: "en-US", title: "Bars", goals: ["Look"] },
  steps: [{ key: "s", purpose: "Look", beats: [
    { key: "b", say: "Here it is.", actions: [{ do: "write", as: "card", kind: "component", role: "main_visual", content, place }] },
  ] }],
  close: { summary: "Done.", focus: ["card"] },
});
const host = (lessonId) => ({ lessonId, boardId: "b", baseRevision: 0, regionIntent: "new_topic" });
const part = (args) => ({ component: "math/part_whole@1", args: { ...args, layout: "bar" } });

const calls = {
  partBar: part({ given: "parts", parts: [{ value: 6 }, { value: 4 }], show_facts: true }),
  partMissing: part({ given: "whole_and_part", whole: 47, part: 40, show_facts: true, reveal: true }),
  partTooBig: part({ given: "whole_and_part", whole: 6, part: 10, show_facts: true }),
  partWide: part({ given: "parts", parts: [{ value: 9990 }, { value: 10 }], reveal: true }),
  partThree: part({ given: "parts", parts: [{ value: 0 }, { value: 40 }, { value: 7 }], show_facts: true, reveal: true }),
  compare: { component: "math/compare_bars@1", args: { given: "amounts", first: 12, second: 7, first_label: "Tom", second_label: "Ann", show_sentence: true } },
  compareMore: { component: "math/compare_bars@1", args: { given: "difference", first: 32, difference: 13, direction: "more", unit: "cm", show_sentence: true, reveal: true, first_label: "Red ribbon", second_label: "Blue ribbon" } },
  compareFewer: { component: "math/compare_bars@1", args: { given: "difference", first: 4.5, difference: 1.25, direction: "fewer", unit: "kg", show_sentence: true } },
  compareEqual: { component: "math/compare_bars@1", args: { given: "amounts", first: 9, second: 9, show_sentence: true, reveal: true } },
  unitsTotal: { component: "math/unit_bars@1", args: { bars: [{ units: 3, label: "Boys" }, { units: 5, label: "Girls" }], given: "total", value: 48, reveal: true } },
  unitsBar: { component: "math/unit_bars@1", args: { bars: [{ units: 5 }], given: "bar", known_bar: 1, value: 40, shaded: 3, unit: "kg" } },
  unitsDifference: { component: "math/unit_bars@1", args: { bars: [{ units: 2, label: "Ali" }, { units: 5, label: "Bo" }, { units: 1, label: "Cy" }], given: "difference", value: 18, reveal: true } },
  unitsUnit: { component: "math/unit_bars@1", args: { bars: [{ units: 20 }, { units: 7 }], given: "unit", value: 125, reveal: true } },
  unitsPercent: { component: "math/unit_bars@1", args: { bars: [{ units: 4 }], given: "bar", known_bar: 1, value: 80, shaded: 3, unit_labels: "percents", reveal: true } },
  unitsThirds: { component: "math/unit_bars@1", args: { bars: [{ units: 3 }], given: "total", value: 10, shaded: 1, reveal: true } },
  table: { component: "math/ratio_table@1", args: { quantities: [{ base: 3, label: "Cups of flour" }, { base: 5, label: "Cookies" }], rows: [{ value: 6, of: 1 }, { value: 9, of: 1 }, { value: 1.5, of: 1 }], show_factors: true } },
  tableThree: { component: "math/ratio_table@1", args: { quantities: [{ base: 1 }, { base: 2 }, { base: 3 }], rows: [{ value: 2, of: 1 }, { value: 4, of: 1 }, { value: 0, of: 1 }, { value: 8, of: 1 }, { value: 16, of: 1 }, { value: 32, of: 1 }, { value: 64, of: 1 }, { value: 128, of: 1 }], show_factors: true, shown: 6 } },
  tableHidden: { component: "math/ratio_table@1", args: { quantities: [{ base: 4 }, { base: 3.5 }], rows: [{ value: 8, of: 1 }, { value: 2, of: 1 }], reveal: false } },
  line: { component: "math/ratio_table@1", args: { quantities: [{ base: 1, label: "km" }, { base: 1000, label: "m" }], rows: [{ value: 2, of: 1 }, { value: 3.5, of: 1 }, { value: 5, of: 1 }], layout: "double_number_line", show_factors: true } },
  // Amendment 1 of 0036: columns given in the second quantity (the confirming run's TB-05), on a table and a line.
  tableSecond: { component: "math/ratio_table@1", args: { quantities: [{ base: 6, label: "Fuel (L)" }, { base: 100, label: "Distance (km)" }], rows: [{ value: 250, of: 2 }, { value: 400, of: 2 }], show_factors: true } },
  lineSecond: { component: "math/ratio_table@1", args: { quantities: [{ base: 1, label: "in" }, { base: 2.54, label: "cm" }], rows: [{ value: 2, of: 1 }, { value: 12.7, of: 2 }], layout: "double_number_line", show_factors: true } },
  // The review's cases: a name too long for its column (smaller, then two lines), and a value with its unit after the
  // longest bar ("≈ 266.67 cm"), each inside the card.
  longNames: { component: "math/compare_bars@1", args: { given: "amounts", first: 12, second: 7, first_label: "Length of the red ribbon", second_label: "Blue ribbon length (May)" } },
  unitsAfter: { component: "math/unit_bars@1", args: { bars: [{ units: 1, label: "Ann" }, { units: 2, label: "Bo" }], given: "total", value: 400, unit: "cm", reveal: true } },
  lineClose: { component: "math/ratio_table@1", args: { quantities: [{ base: 1, label: "Hours" }, { base: 60, label: "Miles" }], rows: [{ value: 1.25, of: 1 }, { value: 1.5, of: 1 }, { value: 10, of: 1 }, { value: 0.5, of: 1 }], layout: "double_number_line" } },
};
const events = Object.fromEntries(Object.entries(calls).map(([name, call]) => [name, normalizeAuthoringLesson(lesson(call), host(name))]));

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
const shots = process.env.OLL_TAPE_COMPONENTS_SCREENSHOTS ?? fileURLToPath(new URL("../dist/tape-components-check", import.meta.url));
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
      window.start = (events, locale) => {
        document.querySelector("#board").replaceChildren();
        document.querySelector("#controls").replaceChildren();
        window.session = new window.BrowserLessonSession(events, new window.LocalPlaybackStore(), `p:${Math.random()}`, { reducedMotion: true });
        window.mounted = window.mountInfiniteBoard(document.querySelector("#board"));
        window.mounted.view.setLocale(locale);
        for (let index = 0; index < 50 && window.session.projection.status !== "completed"; index += 1) window.session.advance();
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
        const svg = card.querySelector("svg.counters");
        const own = svg?.getBoundingClientRect();
        const texts = svg ? [...svg.querySelectorAll("text")].filter((text) => text.textContent) : [];
        const boxes = texts.map((text) => { const b = text.getBoundingClientRect(); return { text: text.textContent, left: b.left, top: b.top, right: b.right, bottom: b.bottom }; });
        const overlaps = [];
        for (let i = 0; i < boxes.length; i += 1) for (let j = i + 1; j < boxes.length; j += 1) {
          const a = boxes[i], b = boxes[j];
          const x = Math.min(a.right, b.right) - Math.max(a.left, b.left), y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (x > 1 && y > 1) overlaps.push(`${a.text} / ${b.text}`);
        }
        return {
          kind: card.dataset.kind, tag: card.dataset.tag ?? null, own: { width: card.offsetWidth, height: card.offsetHeight },
          texts: boxes.map((box) => box.text), aria: svg?.getAttribute("aria-label") ?? null, overlaps,
          outside: svg ? [...svg.querySelectorAll("text, circle, rect, line, path")].filter((element) => {
            const b = element.getBoundingClientRect();
            if (b.width === 0 && b.height === 0) return false;
            return b.left < own.left - 0.5 || b.top < own.top - 0.5 || b.right > own.right + 0.5 || b.bottom > own.bottom + 0.5;
          }).map((element) => `${element.tagName}.${element.getAttribute("class") ?? ""} ${element.textContent ?? ""}`.trim()) : [],
          args: window.session.projection.board.nodes[window.id].content.args,
        };
      };
    });
    const shot = async (name) => {
      await page.waitForTimeout(200);
      const path = `${shots}/${width}-${name}.png`;
      const card = await page.evaluate(() => { const r = document.querySelector("#board .board-node").getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; });
      const x = Math.max(0, card.x - 16), y = Math.max(0, card.y - 16);
      await page.screenshot({ path, clip: { x, y, width: Math.min(width - x, card.width + 32), height: Math.min(height - y, card.height + 32) } });
      saved.push(path);
    };
    const open = async (name, locale = "en-US") => {
      await page.evaluate(({ events, locale }) => window.start(events, locale), { events: events[name], locale });
      await page.waitForTimeout(300);
      return page.evaluate(() => window.read());
    };

    // 1. Every picture from a real call, in English and Chinese.
    for (const locale of ["en-US", "zh-CN"]) {
      const tag = locale.slice(0, 2);
      for (const name of Object.keys(calls)) {
        if (width === 1920 && tag === "zh" && !["partBar", "compare", "unitsTotal", "table", "line"].includes(name)) continue;
        const state = await open(name, locale);
        check(state.kind === "counters", `${width} ${tag} ${name}: drawn as counters: ${state.kind}`);
        check(state.outside.length === 0, `${width} ${tag} ${name}: drawn inside the picture: ${state.outside}`);
        check(state.overlaps.length === 0, `${width} ${tag} ${name}: no two texts on top of each other: ${state.overlaps}`);
        check(state.texts.every((text) => tag === "zh" || !/[⺀-鿿]/u.test(text)), `${width} en ${name}: no Chinese words: ${state.texts}`);
        await shot(`${name}-${tag}`);
        const joined = state.texts.join(" | ");
        if (name === "partBar") check(joined.includes("6 + 4 = ?") && joined.includes("?"), `${tag} partBar: the whole is ? until revealed: ${joined}`);
        if (name === "partMissing") check(joined.includes("47 − 40 = 7"), `${tag} partMissing: revealed facts: ${joined}`);
        if (name === "partTooBig") check(tag === "en" ? joined.includes("This part is larger than the whole") : joined.includes("这一部分比整体大"), `${tag} partTooBig: the note: ${joined}`);
        if (name === "partWide") check(joined.includes("9990") && joined.includes("10") && joined.includes("10000"), `${tag} partWide: every number written: ${joined}`);
        if (name === "compare") check(joined.includes("12 − 7 = ?") && joined.includes("12 > 7") && joined.includes("Tom"), `${tag} compare: the sentence and labels: ${joined}`);
        if (name === "compareMore") check(joined.includes("32 cm + 13 cm = 45 cm") && joined.includes("32 cm < 45 cm"), `${tag} compareMore: ${joined}`);
        if (name === "compareFewer") check(joined.includes("4.5 kg − 1.25 kg = ?") && joined.includes("1.25 kg"), `${tag} compareFewer: decimals and the unit: ${joined}`);
        if (name === "compareEqual") check(joined.includes("9 − 9 = 0") && joined.includes("9 = 9"), `${tag} compareEqual: ${joined}`);
        if (name === "unitsTotal") check((tag === "en" ? joined.includes("Total 48") && joined.includes("One unit 6") : joined.includes("总数 48") && joined.includes("一份 6")) && joined.includes("18") && joined.includes("30"), `${tag} unitsTotal: the total, one unit and each bar: ${joined}`);
        if (name === "unitsBar") check(joined.includes("3/5 × 40 kg = ?") && joined.includes("40 kg"), `${tag} unitsBar: the shaded fraction: ${joined}`);
        if (name === "unitsDifference") check(joined.includes("18") && joined.includes("12") && joined.includes("30") && joined.includes("6"), `${tag} unitsDifference: one unit 6, bars 12, 30 and 6: ${joined}`);
        if (name === "unitsAfter") check(joined.includes("≈ 266.67") && joined.includes("≈ 133.33"), `${tag} unitsAfter: ${joined}`);
        if (name === "unitsPercent") check(joined.includes("25%") && joined.includes("75% × 80 = 60"), `${tag} unitsPercent: ${joined}`);
        if (name === "unitsThirds") check(joined.includes("≈ 3.33") && joined.includes("10"), `${tag} unitsThirds: ≈ for a unit two decimals cannot write: ${joined}`);
        if (name === "table") check(["3", "5", "6", "10", "9", "15", "1.5", "2.5", "×2", "÷6"].every((text) => state.texts.includes(text)), `${tag} table: every cell and factor: ${joined}`);
        if (name === "tableHidden") check(state.texts.filter((text) => text === "?").length === 2 && state.texts.includes("8"), `${tag} tableHidden: ? until revealed: ${joined}`);
        if (name === "line") check(["0", "2", "2000", "3.5", "3500", "×1.75"].every((text) => state.texts.includes(text)), `${tag} line: both lines' numbers and a factor: ${joined}`);
        if (name === "tableSecond") check(["6", "100", "15", "250", "24", "400", "×2.5", "×1.6"].every((text) => state.texts.includes(text)), `${tag} tableSecond: columns given in km, fuel worked out: ${joined}`);
        if (name === "lineSecond") check(["1", "2.54", "2", "5.08", "5", "12.7", "×2", "×2.5"].every((text) => state.texts.includes(text)), `${tag} lineSecond: a column given in cm, inches worked out: ${joined}`);
        // The corner tag names the picture (amendment 1): a double number line is not called a ratio table.
        const corner = { compare: "bars", unitsTotal: "bars", partBar: "bars", table: "ratio table", tableSecond: "ratio table", line: "double number line", lineSecond: "double number line" }[name];
        if (corner) check(state.tag === corner, `${width} ${tag} ${name}: corner tag ${state.tag}`);
        if (name === "compare" || name === "line" || name === "unitsTotal") {
          const expected = { compare: ["Comparison bars", "比较线段图"], line: ["Double number line", "双数轴"], unitsTotal: ["Bars of equal units", "等份线段图"] }[name];
          check(state.aria === (tag === "en" ? expected[0] : expected[1]), `${width} ${tag} ${name}: named for screen readers: ${state.aria}`);
        }
        if (tag === "en") report.push({ width, card: name, size: state.own });
      }
    }

    // 2. The controls panel from the signature, in English and Chinese, and every control to its ends.
    for (const name of ["partMissing", "compare", "compareFewer", "unitsDifference", "unitsPercent", "table", "line"]) {
      for (const locale of ["en-US", "zh-CN"]) {
        await open(name, locale);
        const controls = await page.evaluate((locale) => window.controlsFor(locale), locale);
        check(controls.length > 0 && controls.every((control) => (control.type === "boolean" ? control.input === "checkbox" : control.input === "range")), `${width} ${locale} ${name}: sliders and checkboxes: ${JSON.stringify(controls)}`);
        check(controls.every((control) => locale === "zh-CN" || !/[⺀-鿿{}]/u.test(control.label)), `${width} en ${name}: control words in English: ${controls.map((control) => control.label)}`);
        check(!controls.some((control) => ["layout", "given", "direction", "unit_labels"].includes(control.path)), `${width} ${name}: no control for a hidden choice: ${controls.map((control) => control.path)}`);
        if (locale === "en-US" || name === "unitsDifference") {
          await page.evaluate(() => { document.querySelector("#controls").querySelectorAll("details").forEach((details) => details.setAttribute("open", "")); });
          await page.waitForTimeout(100);
          const path = `${shots}/${width}-${name}-controls-${locale.slice(0, 2)}.png`;
          await page.locator("#controls").screenshot({ path });
          saved.push(path);
          report.push({ width, card: name, locale, controls: controls.map((control) => control.label).join(", ") });
        }
      }
      await open(name, "en-US");
      const before = await page.evaluate(() => window.read().own);
      for (const slider of await page.evaluate(() => window.sliders())) {
        for (const value of slider.type === "boolean" ? [true, false] : [slider.min, slider.max]) {
          await page.evaluate(({ path, value }) => window.learner(path, value), { path: slider.path, value });
          const read = await page.evaluate(() => window.read());
          check(read.own.width === before.width && read.own.height === before.height, `${width} ${name} ${slider.path} = ${value}: the card keeps its size: ${JSON.stringify(before)} → ${JSON.stringify(read.own)}`);
          check(read.outside.length === 0, `${width} ${name} ${slider.path} = ${value}: drawn inside the picture: ${read.outside}`);
          check(read.overlaps.length === 0, `${width} ${name} ${slider.path} = ${value}: no two texts on top of each other: ${read.overlaps}`);
        }
      }
      await shot(`${name}-learner-ends`);
    }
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
console.log("tape components browser check passed");
