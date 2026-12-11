// Browser checks for the measuring scale (decision 0041 §4), with the runtime's own stylesheet, at 1366×768 and
// 1920×1080. Every card here is drawn from a real component call, played by the player:
// - the jug, the dial, the thermometer (below 0) and the straight scale, each with and without its second unit, a
//   change (before dashed, after solid) and a hidden answer, in English and in Chinese: drawn as `counters` cards,
//   everything inside the picture, no Chinese on an English board;
// - the controls panel built from the signature: 读数 / Reading, on a change card 之前 / Before and 之后 / After,
//   写出答案 / Show answer, each value with its unit in the board's words, ? for a hidden reading;
// - every slider moved to its ends and reveal switched by the learner: the card keeps its size, everything inside it.
// Screenshots are saved in dist/scale-check/ (OLL_SCALE_SCREENSHOTS names another folder).
import { chromium } from "playwright-core";
import { build } from "esbuild";
import { existsSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { normalizeAuthoringLesson } from "../dist/packages/core/src/index.js";

const lesson = (args) => ({
  dsl: "octos.lesson", version: "0.1", profile: "authoring",
  lesson: { mode: "explain", language: "en-US", title: "Measuring", goals: ["Read"] },
  steps: [{ key: "s", purpose: "Look", beats: [
    { key: "b", say: "Here it is.", actions: [{ do: "write", as: "card", kind: "component", role: "main_visual", content: { component: "math/scale_reading@1", args }, place: { relation: "new_region" } }] },
  ] }],
  close: { summary: "Done.", focus: ["card"] },
});
const calls = {
  jug: { question: "reading", scale: "jug_ml", reading: "730 ml" },
  jugSecond: { question: "reading", scale: "jug_ml", reading: "730 ml", second_scale: true },
  jugCups: { question: "reading", scale: "jug_cup", reading: "2 1/2", second_scale: true },
  dial: { question: "reading", scale: "dial_kg", reading: "1.5", second_scale: true },
  dialHidden: { question: "reading", scale: "dial_g", reading: "650", reveal: false },
  cold: { question: "reading", scale: "thermometer_c", reading: "−5", second_scale: true },
  fever: { question: "reading", scale: "thermometer_f", reading: "98.6", title: "Body temperature" },
  straight: { question: "reading", scale: "straight_n", reading: "3.5", second_scale: true },
  straightLb: { question: "reading", scale: "straight_lb", reading: "3 1/4", second_scale: true },
  change: { question: "change", scale: "jug_ml", reading: "300", second: "100" },
  changeUp: { question: "change", scale: "thermometer_c", reading: "−5", second: "12" },
  changeDial: { question: "change", scale: "dial_kg", reading: "1.5", second: "2.4", second_scale: true },
  thinned: { question: "reading", scale: "jug_ml", reading: "250", from: "0", to: "500", interval: "1" },
  changeHidden: { question: "change", scale: "jug_ml", reading: "300", second: "100", reveal: false },
  changeNone: { question: "change", scale: "dial_g", reading: "300", second: "300" },
  // The widest numbers the card can be asked for: each number in its place, none over another.
  wideStraight: { question: "reading", scale: "straight_g", reading: "100000" },
  wideStraightLb: { question: "reading", scale: "straight_lb", reading: "75000", second_scale: true },
  wideDial: { question: "reading", scale: "dial_g", reading: "100000", second_scale: true },
  wideCold: { question: "reading", scale: "thermometer_c", reading: "−1000", second_scale: true },
  eleven: { question: "reading", scale: "jug_ml", reading: "250", from: "0", to: "1000", second_scale: true },
};
const events = Object.fromEntries(Object.entries(calls).map(([name, args]) => [name, normalizeAuthoringLesson(lesson(args), { lessonId: name, boardId: "b", baseRevision: 0, regionIntent: "new_topic" })]));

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
const shots = process.env.OLL_SCALE_SCREENSHOTS ?? fileURLToPath(new URL("../dist/scale-check", import.meta.url));
mkdirSync(shots, { recursive: true });
const saved = [];
const failures = [];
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
          path: control.dataset.key.split("|")[1], label: control.querySelector(".oll-component-control-label").textContent,
          value: control.querySelector("output")?.textContent ?? null,
        }));
      };
      window.learner = (path, value) => { window.session.changeStudentParameter(window.id, path, value, "mouse"); window.draw(); };
      window.sliders = () => window.componentControlModels(window.session.projection.board).filter((model) => !model.hidden)
        .map((model) => ({ path: model.path, type: model.type, min: model.min, max: model.max }));
      window.read = () => {
        const card = document.querySelector("#board .board-node");
        const svg = card.querySelector("svg.counters");
        const own = svg.getBoundingClientRect();
        return {
          kind: card.dataset.kind, own: { width: card.offsetWidth, height: card.offsetHeight },
          title: card.querySelector(".node-title")?.textContent ?? null,
          texts: [...svg.querySelectorAll("text")].map((text) => text.textContent).filter(Boolean),
          aria: svg.getAttribute("aria-label"),
          dashed: svg.querySelectorAll(".scale-before").length,
          outside: [...svg.querySelectorAll("text, circle, rect, line, path, ellipse, polygon")].filter((element) => {
            const b = element.getBoundingClientRect();
            if (b.width === 0 && b.height === 0) return false;
            return b.left < own.left - 0.5 || b.top < own.top - 0.5 || b.right > own.right + 0.5 || b.bottom > own.bottom + 0.5;
          }).map((element) => `${element.tagName}.${element.getAttribute("class") ?? ""} ${element.textContent ?? ""}`.trim()),
          // Words drawn over each other (text boxes overlapping by more than a pixel each way).
          overlaps: (() => {
            const boxes = [...svg.querySelectorAll("text")].filter((text) => text.textContent).map((text) => ({ text: text.textContent, b: text.getBoundingClientRect() }));
            const out = [];
            for (let i = 0; i < boxes.length; i += 1) for (let j = i + 1; j < boxes.length; j += 1) {
              const a = boxes[i].b, c = boxes[j].b;
              if (Math.min(a.right, c.right) - Math.max(a.left, c.left) > 1 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 1) out.push(`${boxes[i].text} / ${boxes[j].text}`);
            }
            return out;
          })(),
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
    const open = async (name, locale) => {
      await page.evaluate(({ events, locale }) => window.start(events, locale), { events: events[name], locale });
      await page.waitForTimeout(300);
      return page.evaluate(() => window.read());
    };

    for (const locale of ["en-US", "zh-CN"]) {
      const tag = locale.slice(0, 2);
      for (const name of Object.keys(calls)) {
        if (width === 1920 && !["jugSecond", "cold", "changeDial", "straight"].includes(name)) continue;
        const state = await open(name, locale);
        const joined = state.texts.join(" | ");
        check(state.kind === "counters", `${width} ${tag} ${name}: drawn as counters: ${state.kind}`);
        check(state.outside.length === 0, `${width} ${tag} ${name}: drawn inside the picture: ${state.outside}`);
        check(state.overlaps.length === 0, `${width} ${tag} ${name}: no words over each other: ${state.overlaps}`);
        check(tag === "zh" || !/[⺀-鿿]/u.test(joined), `${width} en ${name}: no Chinese words: ${joined}`);
        await shot(`${name}-${tag}`);
        if (name === "jug") check(tag === "en" ? joined.includes("reading 730 ml") : joined.includes("读数 730毫升"), `${tag} jug: the readout: ${joined}`);
        if (name === "dialHidden") check(joined.includes("?") && !joined.includes("650 g") && !joined.includes("650克"), `${tag} dialHidden: ? while hidden: ${joined}`);
        if (name === "change") {
          check(tag === "en" ? joined.includes("300 ml → 100 ml: down 200 ml") : joined.includes("300毫升 → 100毫升：少了 200毫升"), `${tag} change: the line: ${joined}`);
          check(state.dashed > 0, `${tag} change: the level before is drawn dashed`);
        }
        if (name === "changeHidden") check(tag === "en" ? joined.includes("300 ml → 100 ml: ?") && !joined.includes("down") : joined.includes("300毫升 → 100毫升：?") && !joined.includes("少了"), `${tag} changeHidden: the change is ? while hidden: ${joined}`);
        if (name === "changeNone") check(tag === "en" ? joined.includes("300 g → 300 g: 0 g") : joined.includes("300克 → 300克：0克"), `${tag} changeNone: the change written 0: ${joined}`);
        if (name === "cold") check(joined.includes("−5") || joined.includes("-5"), `${tag} cold: below 0: ${joined}`);
        if (name === "fever") check(state.title === "Body temperature", `${tag} fever: the title: ${state.title}`);
        if (tag === "en" && name === "jug") check(state.aria === "Measuring jug", `jug: named for screen readers: ${state.aria}`);
        if (tag === "zh" && name === "straight") check(state.aria === "直的刻度", `straight: named for screen readers: ${state.aria}`);

        // The controls, in the board's language.
        const controls = await page.evaluate((locale) => window.controlsFor(locale), locale);
        const labels = Object.fromEntries(controls.map((control) => [control.path, control.label]));
        if (name.startsWith("change")) check(tag === "en" ? labels.reading === "Before" && labels.second === "After" : labels.reading === "之前" && labels.second === "之后", `${tag} ${name}: Before and After: ${JSON.stringify(labels)}`);
        else check(labels.reading === (tag === "en" ? "Reading" : "读数"), `${tag} ${name}: Reading: ${JSON.stringify(labels)}`);
        check(labels.reveal === (tag === "en" ? "Show answer" : "写出答案"), `${tag} ${name}: Show answer: ${JSON.stringify(labels)}`);
        const value = controls.find((control) => control.path === "reading")?.value ?? "";
        if (name === "dialHidden") check(value === "?", `${tag} dialHidden: the slider reads ?: ${value}`);
        if (name === "jug") check(value === (tag === "en" ? "730 ml" : "730毫升"), `${tag} jug: the slider's value with its unit: ${value}`);
        if (name === "cold") check(value === (tag === "en" ? "−5 °C" : "−5°C"), `${tag} cold: the slider's value: ${value}`);

        // Every slider to its ends and reveal both ways: one size, everything inside.
        if (width === 1366) {
          for (const slider of await page.evaluate(() => window.sliders())) {
            const values = slider.type === "boolean" ? [false, true] : [slider.min, slider.max, (slider.min + slider.max) / 2];
            for (const each of values) {
              await page.evaluate(({ path, each }) => window.learner(path, each), { path: slider.path, each });
              const moved = await page.evaluate(() => window.read());
              check(moved.own.width === state.own.width && moved.own.height === state.own.height, `${tag} ${name} ${slider.path}=${each}: the card keeps its size: ${JSON.stringify(moved.own)} vs ${JSON.stringify(state.own)}`);
              check(moved.outside.length === 0, `${tag} ${name} ${slider.path}=${each}: inside: ${moved.outside}`);
              check(moved.overlaps.length === 0, `${tag} ${name} ${slider.path}=${each}: no words over each other: ${moved.overlaps}`);
            }
          }
        }
      }
    }
    check(errors.length === 0, `${width}: page errors: ${errors}`);
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
console.log(`${saved.length} screenshots in ${shots}`);
if (failures.length) { console.log(failures.join("\n")); process.exit(1); }
console.log("scale browser check passed");
