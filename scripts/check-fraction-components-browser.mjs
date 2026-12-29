// Browser checks for the fraction models as components (decision 0037), with the runtime's own stylesheet, at
// 1366×768 and 1920×1080. Every card here is drawn from a real component call, played by the player:
// - parts of wholes (a bar, a circle, a rectangle; a mixed number with a recut and a name; ? until revealed; 0 shaded)
//   and six wholes cut into 24 pieces in every shape (the owner's check, 2026-12-09: each line must read cleanly);
// - strips (a fraction wall; equal fractions with the common unit; four strips recut to 24; names, ? until revealed);
// - the hundred grid (hundredths with every form; a second square past one whole; tenths; none shaded);
//   in English and in Chinese: drawn as `counters` cards with their words in the board's language, everything inside
//   the picture and no two written texts on top of each other, and the narrowest piece drawn at least 8 px wide;
// - the controls panel built from the signature: a slider per number, a checkbox per switch, a strip's two sliders
//   named apart, in English and in Chinese;
// - every slider and switch moved to its ends by the learner: the card keeps its size and its wholes or squares (§5),
//   everything drawn inside it, no two texts on top of each other.
// Screenshots are saved in dist/fraction-components-check/ (OLL_FRACTION_COMPONENTS_SCREENSHOTS names another folder).
import { chromium } from "playwright-core";
import { build } from "esbuild";
import { existsSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { normalizeAuthoringLesson } from "../dist/packages/core/src/index.js";
import { planCounters } from "../dist/packages/plugin-math/src/index.js";

const place = { relation: "new_region" };
const lesson = (content) => ({
  dsl: "octos.lesson", version: "0.1", profile: "authoring",
  lesson: { mode: "explain", language: "en-US", title: "Fractions", goals: ["Look"] },
  steps: [{ key: "s", purpose: "Look", beats: [
    { key: "b", say: "Here it is.", actions: [{ do: "write", as: "card", kind: "component", role: "main_visual", content, place }] },
  ] }],
  close: { summary: "Done.", focus: ["card"] },
});
// A lesson that draws the card, then sets parameters in one moment (amendment 1: a hundred grid's unit switched by the lesson).
const lessonWith = (content, sets) => {
  const base = lesson(content);
  base.steps[0].beats.push({ key: "c", say: "Now in hundredths.", actions: sets.map(([target, value]) => ({ do: "set", target: `card.${target}`, value })) });
  return base;
};
const host = (lessonId) => ({ lessonId, boardId: "b", baseRevision: 0, regionIntent: "new_topic" });
const parts = (args) => ({ component: "math/fraction_parts@1", args });
const strips = (fractions, more = {}) => ({ component: "math/fraction_strips@1", args: { strips: fractions.map(([numerator, denominator, label]) => ({ numerator, denominator, ...(label ? { label } : {}) })), ...more } });
const grid = (args) => ({ component: "math/hundred_grid@1", args });

const calls = {
  partsBar: parts({ numerator: 3, denominator: 4 }),
  partsMixed: parts({ numerator: 7, denominator: 4, split: 2, as_mixed: true, label: "Pizza" }),
  partsCircle: parts({ numerator: 5, denominator: 8, shape: "circle" }),
  partsRect: parts({ numerator: 7, denominator: 12, shape: "rectangle" }),
  partsHidden: parts({ numerator: 2, denominator: 3, shape: "circle", reveal: false }),
  partsZero: parts({ numerator: 0, denominator: 5 }),
  // Six wholes at 24 pieces a whole, in every shape (the owner's readability check).
  sixBar: parts({ numerator: 71, denominator: 12, split: 2 }),
  sixCircle: parts({ numerator: 47, denominator: 8, split: 3, shape: "circle" }),
  sixRect: parts({ numerator: 35, denominator: 6, split: 4, shape: "rectangle", as_mixed: true }),
  wall: strips([[1, 2], [1, 3], [1, 4], [1, 6]]),
  equal: strips([[2, 3], [4, 6]], { common_unit: true }),
  common24: strips([[3, 4], [5, 6], [7, 8], [1, 3]], { common_unit: true }),
  named: strips([[3, 8, "Ana's ribbon"], [1, 2, "小明的彩带"]], { reveal: false }),
  grid35: grid({ shaded: 35, show_percent: true }),
  grid135: grid({ shaded: 135, show_percent: true }),
  tenths: grid({ shaded: 7, unit: "tenths", show_percent: true }),
  gridZero: grid({ shaded: 0 }),
  // Amendment 1: strip labels that are only a fraction are not drawn; the lesson switches a grid from tenths to hundredths.
  fractionNames: strips([[3, 4, "3/4"], [5, 6, " 5 / 6 "]], { common_unit: true }),
  gridSwitch: grid({ shaded: 6, unit: "tenths" }),
  // Decision 0049: the two teaching instruments. An area card empty, by columns, with a column begun, full, in the larger
  // units and with its answer held back; decimals held back; strips compared either way, equal, together and three.
  areaEmpty: grid({ shaded: 0, area: "square_decimeter" }),
  area70: grid({ shaded: 70, area: "square_decimeter" }),
  area35: grid({ shaded: 35, area: "square_decimeter" }),
  areaFull: grid({ shaded: 100, area: "square_decimeter" }),
  areaMeter: grid({ shaded: 100, area: "square_meter" }),
  areaTwo: grid({ shaded: 135, area: "square_decimeter" }),
  areaTwoFull: grid({ shaded: 200, area: "square_meter" }),
  areaHidden: grid({ shaded: 70, area: "square_decimeter", reveal: false }),
  gridHidden: grid({ shaded: 35, show_percent: true, reveal: false }),
  halfQuarter: strips([[1, 2, "上面纸条"], [1, 4, "下面纸条"]], { aligned: true }),
  halfSixth: strips([[1, 2], [1, 6]]),
  halfHalf: strips([[1, 2], [1, 2]], { aligned: true }),
  fifthThird: strips([[1, 5], [1, 3]], { aligned: true }),
  three: strips([[3, 4], [5, 8], [2, 3]], { aligned: true }),
  fourTogether: strips([[1, 2], [2, 4], [3, 6], [5, 12]], { aligned: true, common_unit: true }),
  togetherHidden: strips([[1, 2], [1, 4]], { aligned: true, reveal: false }),
};
const sets = { gridSwitch: [["unit", "hundredths"], ["shaded", 60]] };
const events = Object.fromEntries(Object.entries(calls).map(([name, call]) => [name, normalizeAuthoringLesson(sets[name] ? lessonWith(call, sets[name]) : lesson(call), host(name))]));

/** The narrowest piece the plan draws (a part, a recut piece, a wedge's arc at the rim, a grid cell), in the picture's units. */
function narrowest(derived) {
  const plan = planCounters(derived);
  if (derived.picture === "fraction_parts") {
    return Math.min(...plan.wholes.map((whole) => {
      if (whole.wedges.length) return (Math.PI * whole.box.width) / (derived.denominator * derived.split);
      return Math.min(...whole.parts.map((part) => (part.width >= part.height ? Math.min(part.width / derived.split, part.height) : Math.min(part.height / derived.split, part.width))));
    }));
  }
  if (derived.picture === "fraction_strips") return Math.min(...plan.strips.map((strip, index) => strip.box.width / (derived.common_unit ? derived.common : derived.strips[index].denominator)));
  return Math.min(...plan.grids.flatMap((square) => square.pieces.map((piece) => Math.min(piece.width, piece.height))));
}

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
const shots = process.env.OLL_FRACTION_COMPONENTS_SCREENSHOTS ?? fileURLToPath(new URL("../dist/fraction-components-check", import.meta.url));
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
          ends: svg?.querySelectorAll(".strip-end").length ?? 0,
          derived: window.session.projection.board.nodes[window.id].content.derived,
          // The picture's scale on screen: its drawn width over its own.
          scale: svg ? own.width / svg.viewBox.baseVal.width : 1,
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
        if (width === 1920 && tag === "zh" && !["partsMixed", "sixRect", "common24", "named", "grid135"].includes(name)) continue;
        const state = await open(name, locale);
        check(state.kind === "counters", `${width} ${tag} ${name}: drawn as counters: ${state.kind}`);
        check(state.outside.length === 0, `${width} ${tag} ${name}: drawn inside the picture: ${state.outside}`);
        check(state.overlaps.length === 0, `${width} ${tag} ${name}: no two texts on top of each other: ${state.overlaps}`);
        check(state.texts.every((text) => tag === "zh" || !/[⺀-鿿]/u.test(text) || ["小明的彩带", "上面纸条", "下面纸条"].includes(text)), `${width} en ${name}: no Chinese words: ${state.texts}`);
        // Every line reads apart: the narrowest piece on screen.
        const piece = narrowest(state.derived) * state.scale;
        check(piece >= 8, `${width} ${tag} ${name}: the narrowest piece is ${piece.toFixed(1)} px on screen`);
        await shot(`${name}-${tag}`);
        const joined = state.texts.join(" ");
        if (name === "partsBar") check(joined === "3 4", `${tag} partsBar: 3/4 written: ${joined}`);
        if (name === "partsMixed") check(joined.includes("Pizza 1 3 4 = 1 6 8"), `${tag} partsMixed: 1 3/4 = 1 6/8 under its name: ${joined}`);
        if (name === "partsHidden") check(joined === "?", `${tag} partsHidden: ? until revealed: ${joined}`);
        if (name === "partsZero") check(joined === "0 5", `${tag} partsZero: ${joined}`);
        if (name === "sixBar") check(joined === "71 12 = 142 24", `${tag} sixBar: ${joined}`);
        if (name === "sixRect") check(joined === "5 5 6 = 5 20 24", `${tag} sixRect: ${joined}`);
        if (name === "equal") check(joined.includes("2 3 = 4 6") && joined.endsWith("2 3 = 4 6"), `${tag} equal: each strip and the comparison: ${joined}`);
        if (name === "wall") check(joined.endsWith("1 6 < 1 4 < 1 3 < 1 2"), `${tag} wall: least to greatest: ${joined}`);
        if (name === "common24") check(joined.includes("3 4 = 18 24") && joined.includes("1 3 = 8 24") && joined.endsWith("1 3 < 3 4 < 5 6 < 7 8"), `${tag} common24: ${joined}`);
        if (name === "named") check(joined.includes("Ana's ribbon") && joined.includes("小明的彩带") && joined.endsWith("3 8 ? 1 2"), `${tag} named: names and ? between: ${joined}`);
        if (name === "grid35") check(joined === "35 100 = 7 20 = 0.35 = 35%", `${tag} grid35: ${joined}`);
        if (name === "grid135") check(joined === "135 100 = 27 20 = 1.35 = 135%", `${tag} grid135: ${joined}`);
        if (name === "tenths") check(joined === "7 10 = 0.7 = 70%", `${tag} tenths: ${joined}`);
        if (name === "fractionNames") check(joined === "3 4 = 9 12 5 6 = 10 12 3 4 < 5 6", `${tag} fractionNames: no name repeats its fraction: ${joined}`);
        if (name === "gridSwitch") check(joined === "60 100 = 3 5 = 0.6", `${tag} gridSwitch: switched to hundredths, 60 shaded once: ${joined}`);
        const said = {
          areaEmpty: ["10 × 0 = 0", "1 dm = 10 cm"], area70: ["10 × 7 = 70", "Each small square: 1 cm²"], area35: ["10 × 3 + 5 = 35", "Whole square: 1 dm²"], areaFull: ["10 × 10 = 100", "1 dm² = 100 cm²", "Side × 10", "Area × 100"],
          areaMeter: ["1 m² = 100 dm²", "1 m = 10 dm"], areaTwo: ["10 × 13 + 5 = 135"], areaTwoFull: ["2 m² = 200 dm²"], areaHidden: ["10 × 7 = ?"],
        }[name];
        // Signs and values are read without the names over them.
        if (said && tag === "en") {
          const line = state.texts.filter((text) => !["In a column", "Columns", "More", "Squares"].includes(text)).join(" ");
          for (const each of said) check(line.includes(each), `${width} ${name}: ${each}: ${line}`);
        }
        if (name === "areaHidden") check(!joined.includes("70") && !joined.includes("100"), `${tag} areaHidden: the answer is nowhere: ${joined}`);
        if (name === "gridHidden") check(joined === "?", `${tag} gridHidden: ${joined}`);
        const verdict = { halfQuarter: "1 2 > 1 4", halfSixth: "1 2 > 1 6", fifthThird: "1 5 < 1 3", three: "5 8 < 2 3 < 3 4", togetherHidden: "1 2 ? 1 4" }[name];
        if (verdict) check(joined.endsWith(verdict), `${tag} ${name}: ${joined}`);
        if (name === "halfHalf") check(joined.includes("1 2 = 1 2") && state.texts.includes(tag === "en" ? "Equal" : "一样长"), `${tag} halfHalf: ${joined}`);
        const ends = { halfQuarter: 2, halfSixth: 0, halfHalf: 1, fifthThird: 2, three: 3, fourTogether: 2, togetherHidden: 0 }[name];
        if (ends !== undefined) check(state.ends === ends, `${width} ${tag} ${name}: ${ends} lines where the shaded parts end: ${state.ends}`);
        const corner = { partsBar: "fractions", sixCircle: "fractions", wall: "fraction strips", grid35: "hundred grid" }[name];
        if (corner) check(state.tag === corner, `${width} ${tag} ${name}: corner tag ${state.tag}`);
        const aria = { partsBar: ["Fractions", "分数"], wall: ["Fraction strips", "分数条"], grid35: ["Hundred grid", "百格图"] }[name];
        if (aria) check(state.aria === (tag === "en" ? aria[0] : aria[1]), `${width} ${tag} ${name}: named for screen readers: ${state.aria}`);
        if (tag === "en") report.push({ width, card: name, size: state.own, narrowest: Number(piece.toFixed(1)) });
      }
    }

    // 2. The controls panel from the signature, in English and Chinese, and every control to its ends.
    for (const name of ["partsMixed", "sixCircle", "partsRect", "equal", "named", "grid35", "grid135", "tenths", "fractionNames", "gridSwitch", "area35", "three"]) {
      for (const locale of ["en-US", "zh-CN"]) {
        await open(name, locale);
        const controls = await page.evaluate((locale) => window.controlsFor(locale), locale);
        check(controls.length > 0 && controls.every((control) => (control.type === "boolean" ? control.input === "checkbox" : control.type === "choice" ? control.input === "select" : control.input === "range")), `${width} ${locale} ${name}: sliders and checkboxes: ${JSON.stringify(controls)}`);
        check(controls.every((control) => locale === "zh-CN" || !/[{}]/u.test(control.label)), `${width} en ${name}: control words filled: ${controls.map((control) => control.label)}`);
        check(!controls.some((control) => ["shape", "unit", "label"].includes(control.path)), `${width} ${name}: no control for a hidden parameter: ${controls.map((control) => control.path)}`);
        const labels = controls.map((control) => control.label);
        check(new Set(labels).size === labels.length, `${width} ${locale} ${name}: every control named apart: ${labels}`);
        if (name === "named" && locale === "en-US") check(labels.includes("Ana's ribbon: numerator") && labels.includes("小明的彩带: denominator"), `${width} named: strip sliders by name: ${labels}`);
        if (name === "equal" && locale === "en-US") check(labels.includes("Strip 1 numerator") && labels.includes("Strip 2 denominator"), `${width} equal: strip sliders by place: ${labels}`);
        if (name === "fractionNames") check(locale === "en-US" ? labels.includes("Strip 1 numerator") && labels.includes("Strip 2 denominator") : labels.includes("第 1 条的分子") && labels.includes("第 2 条的分母"), `${width} ${locale} fractionNames: sliders by place, not by a fraction: ${labels}`);
        if (name === "gridSwitch") check(locale === "en-US" ? labels.includes("Squares shaded") : labels.includes("涂色格数"), `${width} ${locale} gridSwitch: the slider counts squares after the switch: ${labels}`);
        if (locale === "en-US" && name !== "partsMixed" && name !== "sixCircle" && name !== "partsRect") {
          // Decision 0049: these controls wait in one closed section; the amount on a card without area units does not.
          const open = await page.evaluate(() => [...document.querySelectorAll("#controls .oll-component-control")].filter((control) => !control.closest("details")).map((control) => control.dataset.key.split("|")[1]));
          check(JSON.stringify(open) === JSON.stringify(name.startsWith("grid") || name === "tenths" ? ["shaded"] : []), `${width} ${name}: controls in sight: ${open}`);
        }
        if (locale === "en-US" || name === "named") {
          await page.evaluate(() => { document.querySelector("#controls").querySelectorAll("details").forEach((details) => details.setAttribute("open", "")); });
          await page.waitForTimeout(100);
          const path = `${shots}/${width}-${name}-controls-${locale.slice(0, 2)}.png`;
          await page.locator("#controls").screenshot({ path });
          saved.push(path);
          report.push({ width, card: name, locale, controls: labels.join(", ") });
        }
      }
      await open(name, "en-US");
      const before = await page.evaluate(() => window.read());
      const count = (derived) => derived.wholes ?? derived.grids ?? derived.strips?.length;
      for (const slider of await page.evaluate(() => window.sliders())) {
        // Each control to its ends as they are now, both ways, so a later control is tried from a moved card.
        if (slider.type === "choice") continue;
        for (const end of slider.type === "boolean" ? [true, false] : ["max", "min", "max"]) {
          const now = typeof end === "boolean" ? end : (await page.evaluate((path) => window.sliders().find((model) => model.path === path), slider.path))[end];
          await page.evaluate(({ path, value }) => window.learner(path, value), { path: slider.path, value: now });
          const read = await page.evaluate(() => window.read());
          check(read.own.width === before.own.width && read.own.height === before.own.height, `${width} ${name} ${slider.path} = ${now}: the card keeps its size: ${JSON.stringify(before.own)} → ${JSON.stringify(read.own)}`);
          check(count(read.derived) === count(before.derived), `${width} ${name} ${slider.path} = ${now}: the wholes or squares drawn stay (§5)`);
          check(read.outside.length === 0, `${width} ${name} ${slider.path} = ${now}: drawn inside the picture: ${read.outside}`);
          check(read.overlaps.length === 0, `${width} ${name} ${slider.path} = ${now}: no two texts on top of each other: ${read.overlaps}`);
          check(narrowest(read.derived) * read.scale >= 8, `${width} ${name} ${slider.path} = ${now}: the narrowest piece ${(narrowest(read.derived) * read.scale).toFixed(1)} px`);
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
console.log("fraction components browser check passed");
