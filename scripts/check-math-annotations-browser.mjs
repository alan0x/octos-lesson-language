// Browser checks for Living Math lite (decision 0046): marks, links and a continued line's new parts, drawn by the
// board over its own typeset formulas, with the runtime's own stylesheet and KaTeX fonts:
// - algebra (logs), physics (Newton's second law) and trigonometry (a Pythagorean identity) lessons played to the end:
//   each mark is drawn once around its run (inside its card's formula), each link joins its two cards, a continued
//   line's new parts are highlighted and nothing else is;
// - a run the formula does not have, and a continued line that keeps nothing of the line before (D6-b), draw nothing
//   and raise no error;
// - the visible formulas carry no measurement id (only the hidden twin had trust), and no twin is left on the page;
// - the stage clock: paused part way, a mark is part drawn and stays so; a seek into its slot lands it part drawn;
//   with reduced motion it is whole at once.
// Screenshots at 1920 × 1080 and 1366 × 768 go to OLL_SHOTS_DIR when it is set. Each run serves its own page.
import { chromium } from "playwright-core";
import { build } from "esbuild";
import { existsSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { normalizeAuthoringLesson } from "../dist/packages/core/src/index.js";

const math = (as, latex, extra = {}) => ({
  do: "write", as, kind: "math", role: "derivation", content: { latex }, when: "after_speech",
  place: extra.anchor ? { relation: "below", anchor: extra.anchor } : { relation: "new_region", region_role: "work" },
  ...Object.fromEntries(Object.entries(extra).filter(([key]) => key !== "anchor")),
});
const lessonOf = (title, beats, focus) => ({
  dsl: "octos.lesson", version: "0.1", profile: "authoring",
  lesson: { mode: "explain", language: "en-US", title, goals: ["Look"] },
  steps: [{ key: "s", purpose: "Look", beats: [...beats, { key: "end", say: "Done.", actions: [{ do: "emphasize", target: focus, emphasis: "focus" }] }] }],
  close: { summary: "Done.", focus: [focus] },
});
const host = (lessonId) => ({ lessonId, boardId: "board", baseRevision: 0, regionIntent: "new_topic" });

const lessons = {
  algebra: lessonOf("Change of base", [
    { key: "b1", say: "Write m times n.", actions: [math("a", "mn = \\log_2 3 \\cdot \\log_3 4")] },
    { key: "b2", say: "Change the base.", actions: [math("b", "mn = \\frac{\\lg 3}{\\lg 2} \\cdot \\frac{\\lg 4}{\\lg 3}", { anchor: "a", continues: "a" })] },
    { key: "b3", say: "The lg 3 cancels.", actions: [
      { do: "mark", when: "after_speech", target: { node: "b", text: "\\lg 3", nth: 1 }, style: "loop", label: "cancels" },
      { do: "mark", when: "after_speech", target: { node: "b", text: "\\lg 3", nth: 2 }, style: "loop" },
      { do: "link", when: "after_speech", from: { node: "a", text: "\\log_2 3" }, to: { node: "b", text: "\\frac{\\lg 3}{\\lg 2}" }, label: "same" },
      { do: "mark", when: "after_speech", target: { node: "b", text: "\\lg 7" }, style: "box" }] },
    { key: "b4", say: "So mn is two.", actions: [math("c", "mn = \\frac{\\lg 4}{\\lg 2} = 2", { anchor: "b", continues: "b" }),
      { do: "mark", when: "after_speech", target: { node: "c", text: "2", nth: 2 }, style: "box", label: "answer" }] },
  ], "c"),
  physics: lessonOf("Newton's second law", [
    { key: "b1", say: "Force is mass times acceleration.", actions: [math("a", "F = ma")] },
    { key: "b2", say: "Solve for a.", actions: [math("b", "a = \\frac{F}{m}", { anchor: "a", continues: "a" }),
      { do: "link", when: "after_speech", from: { node: "a", text: "m" }, to: { node: "b", text: "m" } }] },
    { key: "b3", say: "Put in the numbers.", actions: [math("c", "a = \\frac{12\\,\\text{N}}{3\\,\\text{kg}} = 4\\,\\text{m/s}^2", { anchor: "b", continues: "b" }),
      { do: "mark", when: "after_speech", target: { node: "c", text: "4\\,\\text{m/s}^2" }, style: "underline", label: "result" }] },
    // A line that keeps nothing of the one before: no highlight (D6-b).
    { key: "b4", say: "Check it another way.", actions: [math("d", "12 \\div 3", { anchor: "c", continues: "c" })] },
  ], "c"),
  trig: lessonOf("A Pythagorean identity", [
    { key: "b1", say: "Start from the identity.", actions: [math("a", "\\sin^2\\theta + \\cos^2\\theta = 1")] },
    { key: "b2", say: "Divide by cos squared.", actions: [math("b", "\\tan^2\\theta + 1 = \\sec^2\\theta", { anchor: "a", continues: "a" }),
      { do: "mark", when: "after_speech", target: { node: "b", text: "\\tan^2\\theta" }, style: "loop", label: "new" },
      { do: "link", when: "after_speech", from: { node: "a", text: "\\cos^2\\theta" }, to: { node: "b", text: "1" } }] },
  ], "b"),
};
const events = Object.fromEntries(Object.entries(lessons).map(([name, lesson]) => [name, normalizeAuthoringLesson(lesson, host(name))]));
// What each lesson draws when played to the end.
const expected = {
  algebra: { marks: 3, links: 1, highlighted: ["b", "c"], plain: ["a"] },
  physics: { marks: 1, links: 1, highlighted: ["b", "c"], plain: ["a", "d"] },
  trig: { marks: 1, links: 1, highlighted: ["b"], plain: ["a"] },
};

const bundle = await build({
  stdin: { contents: `
    import "./packages/web-runtime/styles.css";
    import "katex/dist/katex.min.css";
    import { mountInfiniteBoard } from "./packages/web-runtime/src/board-view.ts";
    import { BrowserLessonSession, LocalPlaybackStore, MATH_ANNOTATION_TIMING } from "./packages/web-runtime/src/runtime.ts";
    Object.assign(window, { mountInfiniteBoard, BrowserLessonSession, LocalPlaybackStore, MATH_ANNOTATION_TIMING });
  `, resolveDir: process.cwd(), loader: "ts" },
  bundle: true, format: "esm", platform: "browser", write: false, outdir: "/out",
  loader: { ".woff2": "dataurl", ".woff": "empty", ".ttf": "empty", ".svg": "text" },
});
const js = bundle.outputFiles.find((file) => file.path.endsWith(".js")).contents;
const css = bundle.outputFiles.find((file) => file.path.endsWith(".css"))?.contents ?? "";
const server = createServer((request, response) => {
  response.setHeader("Content-Type", request.url === "/probe.js" ? "text/javascript" : request.url === "/probe.css" ? "text/css" : "text/html");
  response.end(request.url === "/probe.js" ? js : request.url === "/probe.css" ? css
    : '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/probe.css"><style>html,body{margin:0}</style><div id="board" style="position:relative;width:100vw;height:100vh"></div><script type="module" src="/probe.js"></script>');
});
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
const executablePath = process.env.OLL_CHROME_PATH ?? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((path) => existsSync(path));
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
const failures = [];
const report = [];
const check = (condition, message) => { if (!condition) failures.push(message); };
const shots = process.env.OLL_SHOTS_DIR;
if (shots) mkdirSync(shots, { recursive: true });

/** Plays a lesson to the end (every operation at once) and reads what the board drew. */
const playToEnd = (page, name) => page.evaluate(async ({ events, name }) => {
  document.querySelector("#board").replaceChildren();
  localStorage.clear();
  const session = new window.BrowserLessonSession(events, new window.LocalPlaybackStore(), `${name}-end`, { reducedMotion: false });
  const mounted = window.mountInfiniteBoard(document.querySelector("#board"));
  window.__mounted = mounted;
  const trace = (text) => { if (window.__trace) console.log(text); };
  let guard = 0;
  while (session.projection.status !== "completed" && !session.failureState && guard++ < 2000) session.advance();
  trace(`advanced ${guard} ${session.projection.status}`);
  mounted.view.render(session.projection.board);
  trace("rendered");
  await document.fonts.ready;
  trace("fonts");
  await new Promise((done) => setTimeout(done, 600));
  mounted.view.render(session.projection.board);
  await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  const box = (element) => { const r = element.getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; };
  const nodes = {};
  for (const element of document.querySelectorAll(".board-node[data-id]")) {
    const alias = element.dataset.id.split(":").pop();
    nodes[alias] = { box: box(element), formula: [...element.querySelectorAll(".katex")].map(box) };
  }
  const layer = document.querySelector("svg.math-annotation-layer");
  return {
    status: session.projection.status,
    failure: session.failureState ? String(session.failureState.message ?? session.failureState) : undefined,
    nodes,
    marks: [...(layer?.querySelectorAll("path.math-mark") ?? [])].map((path) => ({ id: path.dataset.id, box: box(path), offset: path.getAttribute("stroke-dashoffset") })),
    links: [...(layer?.querySelectorAll("path.math-link") ?? [])].map((path) => ({ id: path.dataset.id, d: path.getAttribute("d"), box: box(path) })),
    highlights: [...(layer?.querySelectorAll("rect.math-highlight") ?? [])].map((rect) => ({ node: rect.dataset.id.split(":").pop(), box: box(rect) })),
    labels: [...(layer?.querySelectorAll(".math-annotation-label text") ?? [])].map((text) => text.textContent),
    measurementIds: document.querySelectorAll('#board [id^="lm"]').length,
    twins: document.querySelectorAll(".math-twin, [data-math-twin]").length,
  };
}, { events: events[name], name });

const inside = (inner, outer, slack = 2) => inner.x >= outer.x - slack && inner.y >= outer.y - slack
  && inner.x + inner.width <= outer.x + outer.width + slack && inner.y + inner.height <= outer.y + outer.height + slack;
const overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

try {
  for (const viewport of [{ width: 1920, height: 1080 }, { width: 1366, height: 768 }]) {
    const page = await browser.newPage({ viewport });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    if (process.env.OLL_CHECK_TRACE) page.on("console", (message) => console.error(`[page] ${message.text()}`));
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForFunction(() => window.BrowserLessonSession);
    if (process.env.OLL_CHECK_TRACE) await page.evaluate(() => { window.__trace = true; });
    for (const name of Object.keys(lessons)) {
      const at = `${name} at ${viewport.width}`;
      if (process.env.OLL_CHECK_TRACE) console.error(`playing ${at}`);
      const drawn = await playToEnd(page, name);
      const want = expected[name];
      report.push(`${at}: ${drawn.marks.length} marks, ${drawn.links.length} links, highlights on ${[...new Set(drawn.highlights.map((each) => each.node))].join(", ") || "none"}, labels ${drawn.labels.join(", ") || "none"}`);
      check(drawn.status === "completed" && !drawn.failure, `${at}: played to the end: ${drawn.status} ${drawn.failure ?? ""}`);
      check(drawn.marks.length === want.marks, `${at}: ${want.marks} marks drawn (a run the formula lacks draws nothing): ${drawn.marks.length}`);
      check(drawn.links.length === want.links, `${at}: ${want.links} link drawn: ${drawn.links.length}`);
      for (const mark of drawn.marks) {
        const card = Object.values(drawn.nodes).find((node) => node.formula.some((formula) => overlaps(mark.box, formula)));
        check(card !== undefined, `${at}: mark ${mark.id} lies over a formula: ${JSON.stringify(mark.box)}`);
        check(mark.offset === "0", `${at}: a finished mark is whole: ${mark.offset}`);
      }
      for (const alias of want.highlighted) check(drawn.highlights.some((each) => each.node === alias), `${at}: ${alias}'s new parts are highlighted`);
      for (const alias of want.plain) check(!drawn.highlights.some((each) => each.node === alias), `${at}: ${alias} has no highlight`);
      for (const each of drawn.highlights) check(drawn.nodes[each.node] && inside(each.box, drawn.nodes[each.node].box, 4), `${at}: a highlight stays within its card ${each.node}`);
      check(drawn.measurementIds === 0, `${at}: the visible formulas carry no measurement id: ${drawn.measurementIds}`);
      check(drawn.twins === 0, `${at}: no measurement twin is left on the page: ${drawn.twins}`);
      if (shots) await page.screenshot({ path: join(shots, `${viewport.width}-${name}-end.png`) });
    }

    // The stage clock: the first mark of the algebra lesson, paused part way, then sought into, then reduced motion.
    const clock = await page.evaluate(async ({ events }) => {
      document.querySelector("#board").replaceChildren();
      localStorage.clear();
      const mounted = window.mountInfiniteBoard(document.querySelector("#board"));
      const run = async (reducedMotion, key) => {
        const session = new window.BrowserLessonSession(events, new window.LocalPlaybackStore(), key, { reducedMotion });
        session.subscribe(() => mounted.view.render(session.projection.board, session.currentOperation));
        const isMark = () => session.currentOperation?.action?.op === "math.mark";
        for (let i = 0; i < 400; i += 1) {
          const next = session.operations[session.cursor];
          if (next?.type === "action.apply" && next.action?.op === "math.mark") break;
          session.advance();
        }
        mounted.view.render(session.projection.board, session.currentOperation);
        await document.fonts.ready;
        await new Promise((done) => setTimeout(done, 400));
        session.play();
        await new Promise((done) => setTimeout(done, window.MATH_ANNOTATION_TIMING.markMs / 2));
        session.pause();
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        const offset = () => Number(document.querySelector("svg.math-annotation-layer path.math-mark")?.getAttribute("stroke-dashoffset") ?? NaN);
        const paused = offset();
        await new Promise((done) => setTimeout(done, 700));
        return { session, isMark: isMark(), paused, later: offset() };
      };
      const moving = await run(false, "clock");
      const { beatId, phase, phaseMs } = moving.session.stagePosition;
      // Sought back to the mark's start plus a quarter of it.
      const start = phaseMs - (1 - moving.paused) * window.MATH_ANNOTATION_TIMING.markMs;
      moving.session.seekStage(beatId, phase, start + window.MATH_ANNOTATION_TIMING.markMs / 4);
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      const sought = Number(document.querySelector("svg.math-annotation-layer path.math-mark")?.getAttribute("stroke-dashoffset") ?? NaN);
      const still = await run(true, "clock-reduced");
      return { isMark: moving.isMark, paused: moving.paused, later: moving.later, sought, reduced: still.paused };
    }, { events: events.algebra });
    report.push(`clock at ${viewport.width}: paused part way dashoffset ${clock.paused.toFixed(2)} (700 ms later ${clock.later.toFixed(2)}), sought a quarter in ${clock.sought.toFixed(2)}, reduced motion ${clock.reduced}`);
    check(clock.isMark && clock.paused > 0.2 && clock.paused < 0.8, `paused half way the mark is part drawn: ${clock.paused}`);
    check(clock.later === clock.paused, `paused, it stays: ${clock.paused} -> ${clock.later}`);
    check(Math.abs(clock.sought - 0.75) < 0.1, `a seek a quarter into the mark lands it a quarter drawn: ${clock.sought}`);
    check(clock.reduced === 0, `with reduced motion the mark is whole at once: ${clock.reduced}`);
    if (shots) await page.screenshot({ path: join(shots, `${viewport.width}-algebra-reduced.png`) });
    check(errors.length === 0, `no page errors at ${viewport.width}: ${errors.join(" | ")}`);
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
console.log(report.join("\n"));
if (failures.length) {
  console.error(`\n${failures.length} failed:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log("\nmath annotations browser checks pass");
