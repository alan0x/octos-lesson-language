// Browser checks for Living Math lite (decision 0046): marks, links and a continued line's new parts, drawn by the
// board over its own typeset formulas, with the runtime's own stylesheet and KaTeX fonts:
// - algebra (logs), physics (Newton's second law) and trigonometry (a Pythagorean identity) lessons played to the end:
//   each mark is drawn once around its run (inside its card's formula), each link joins its two cards, a continued
//   line's new parts are highlighted and nothing else is;
// - a run the formula does not have, and a continued line that keeps nothing of the line before (D6-b), draw nothing
//   and raise no error;
// - every label, on a formula or on an arrow between two cards, leaves room between its text and its border;
// - no mark's stroke, as wide as it is drawn, runs over ink: its target's or, in tight places (beside a script, in a
//   fraction, between display lines), its neighbours';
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
const MARK_MS = 600; // MATH_ANNOTATION_TIMING.markMs (checked on the page)
const host = (lessonId) => ({ lessonId, boardId: "board", baseRevision: 0, regionIntent: "new_topic" });

const lessons = {
  algebra: lessonOf("Change of base", [
    { key: "b1", say: "Write m times n.", actions: [math("a", "mn = \\log_2 3 \\cdot \\log_3 4")] },
    { key: "b2", say: "Change the base.", actions: [math("b", "mn = \\frac{\\lg 3}{\\lg 2} \\cdot \\frac{\\lg 4}{\\lg 3}", { anchor: "a", continues: "a" })] },
    { key: "b3", say: "The lg 3 cancels.", actions: [
      { do: "mark", when: "after_speech", target: { node: "b", text: "\\lg 3", nth: 1 }, style: "loop", label: "cancels" },
      { do: "mark", when: "after_speech", target: { node: "b", text: "\\lg 3", nth: 2 }, style: "loop", label: "too" },
      { do: "link", when: "after_speech", from: { node: "a", text: "\\log_2 3" }, to: { node: "b", text: "\\frac{\\lg 3}{\\lg 2}" }, label: "same" },
      { do: "mark", when: "after_speech", target: { node: "b", text: "\\lg 7" }, style: "box" }] },
    { key: "b4", say: "So mn is two.", actions: [math("c", "mn = \\frac{\\lg 4}{\\lg 2} = 2", { anchor: "b", continues: "b" }),
      { do: "mark", when: "after_speech", target: { node: "c", text: "2", nth: 2 }, style: "box", label: "answer" }] },
  ], "c"),
  physics: lessonOf("Newton's second law", [
    { key: "b1", say: "Force is mass times acceleration.", actions: [math("a", "F = ma")] },
    { key: "b2", say: "Solve for a.", actions: [math("b", "a = \\frac{F}{m}", { anchor: "a", continues: "a" }),
      { do: "link", when: "after_speech", from: { node: "a", text: "m" }, to: { node: "b", text: "m" }, label: "同一个质量" }] },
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
lessons.tight = lessonOf("Tight places", [
  { key: "b1", say: "Look closely.", actions: [math("a", "x^2 + 3x = \\frac{12x}{4} + \\frac{1}{2}"),
    { do: "mark", when: "after_speech", target: { node: "a", text: "x", nth: 1 }, style: "loop" },
    { do: "mark", when: "after_speech", target: { node: "a", text: "3" }, style: "loop" },
    { do: "mark", when: "after_speech", target: { node: "a", text: "12x" }, style: "underline" },
    { do: "mark", when: "after_speech", target: { node: "a", text: "4" }, style: "box" },
    { do: "mark", when: "after_speech", target: { node: "a", text: "\\frac{1}{2}" }, style: "loop", label: "½ 第 I 项" }] },
  { key: "b2", say: "And three lines.", actions: [math("b", "2x + 6 = 12 \\Rightarrow 2x = 6 \\Rightarrow x = 3", { anchor: "a" }),
    { do: "mark", when: "after_speech", target: { node: "b", text: "6", nth: 1 }, style: "loop" },
    { do: "mark", when: "after_speech", target: { node: "b", text: "2x = 6" }, style: "loop" },
    { do: "connect", when: "after_speech", as: "step", from: "a", to: "b", relation: "derives", label: "两边同时减去 6" }] },
], "b");
const events = Object.fromEntries(Object.entries(lessons).map(([name, lesson]) => [name, normalizeAuthoringLesson(lesson, host(name))]));
// A glyph each mark must hold (loop, box) or sit under (underline): [card, the glyph's text in the visible formula,
// which one (1 the first, -1 the last)], by the mark's label or, without one, its place among the card's marks.
const glyphs = {
  algebra: { cancels: ["b", "3", 1], too: ["b", "3", -1], answer: ["c", "2", -1] },
  physics: { result: ["c", "4", -1] },
  trig: { new: ["b", "tan", 1] },
};
// What each lesson draws when played to the end. `narrow`: marks beside a letter or a script nearer than their stroke is
// wide; those run down the middle of the gap.
const expected = {
  algebra: { marks: 3, links: 1, labels: 4, highlighted: ["b", "c"], plain: ["a"] },
  physics: { marks: 1, links: 1, labels: 2, highlighted: ["b", "c"], plain: ["a", "d"] },
  trig: { marks: 1, links: 1, labels: 1, highlighted: ["b"], plain: ["a"] },
  tight: { marks: 7, links: 0, labels: 1, highlighted: [], plain: ["a", "b"], connections: 1, narrow: [0, 1] },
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
const playToEnd = (page, name) => page.evaluate(async ({ events, name, glyphs }) => {
  document.querySelector("#board").replaceChildren();
  localStorage.clear();
  window.__glyphs = glyphs;
  const session = new window.BrowserLessonSession(events, new window.LocalPlaybackStore(), `${name}-end`, { reducedMotion: false });
  const mounted = window.mountInfiniteBoard(document.querySelector("#board"));
  window.__mounted = mounted;
  let guard = 0;
  while (session.projection.status !== "completed" && !session.failureState && guard++ < 2000) session.advance();
  mounted.view.render(session.projection.board);
  await document.fonts.ready;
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
  // Each mark with where its glyph is on the page (a leaf span of the card's visible formula with that text).
  const glyphOf = ([alias, text, which]) => {
    const card = [...document.querySelectorAll(".board-node[data-id]")].find((element) => element.dataset.id.split(":").pop() === alias);
    const leaves = [...(card?.querySelectorAll(".katex-html span") ?? [])].filter((span) => !span.children.length && span.textContent.trim() === text);
    const leaf = which > 0 ? leaves[which - 1] : leaves.at(which);
    if (!leaf) return null;
    const range = document.createRange(); range.selectNodeContents(leaf);
    const r = range.getBoundingClientRect();
    return { x: r.left, y: r.top, width: r.width, height: r.height };
  };
  const placed = Object.values(session.projection.board.nodes).flatMap((node) => (node.marks ?? []).map((mark, index) => ({ node: node.id.split(":").pop(), index, mark })));
  const markGlyphs = placed.map(({ node, index, mark }) => {
    const want = window.__glyphs[mark.label ?? `${node}#${index + 1}`];
    const path = layer?.querySelector(`path.math-mark[data-id="${mark.id}"]`);
    return { label: mark.label ?? `${node}#${index + 1}`, style: mark.style, glyph: want ? glyphOf(want) : undefined, mark: path ? box(path) : null };
  });
  return {
    markGlyphs,
    status: session.projection.status,
    failure: session.failureState ? String(session.failureState.message ?? session.failureState) : undefined,
    nodes,
    marks: [...(layer?.querySelectorAll("path.math-mark") ?? [])].map((path) => ({ id: path.dataset.id, box: box(path), offset: path.getAttribute("stroke-dashoffset") })),
    links: [...(layer?.querySelectorAll("path.math-link") ?? [])].map((path) => ({ id: path.dataset.id, d: path.getAttribute("d"), box: box(path) })),
    highlights: [...(layer?.querySelectorAll("rect.math-highlight") ?? [])].map((rect) => ({ node: rect.dataset.id.split(":").pop(), box: box(rect) })),
    labels: [...(layer?.querySelectorAll(".math-annotation-label text") ?? [])].map((text) => text.textContent),
    // The room each label leaves between its text and its border, in the board's own units.
    labelRoom: [...document.querySelectorAll(".math-annotation-label, .connection-label-badge")].map((group) => {
      const border = group.querySelector("rect").getBBox(), text = group.querySelector("text");
      return { text: text.textContent, x: (border.width - text.getComputedTextLength()) / 2, y: (border.height - text.getBBox().height) / 2 };
    }),
    connections: document.querySelectorAll(".connection-label-badge").length,
    // How near each mark's stroke comes to ink, in board units (0 or less: it runs over it). A glyph's ink is measured
    // from its font, not its line box, which is far taller.
    strokeRoom: (() => {
      const context = document.createElement("canvas").getContext("2d"), ink = [];
      for (const formula of document.querySelectorAll("#board .board-node .katex-html")) {
        const walker = document.createTreeWalker(formula, NodeFilter.SHOW_TEXT);
        for (let text = walker.nextNode(); text; text = walker.nextNode()) {
          const characters = text.textContent.replace(/[\s\u200b]/gu, "");
          if (!characters) continue;
          const range = document.createRange(); range.selectNodeContents(text);
          const r = range.getBoundingClientRect(), style = getComputedStyle(text.parentElement);
          context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
          const m = context.measureText(characters), scale = r.height / (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent), baseline = r.top + m.fontBoundingBoxAscent * scale;
          ink.push({ text: characters, left: r.left - m.actualBoundingBoxLeft * scale, right: r.left + m.actualBoundingBoxRight * scale, top: baseline - m.actualBoundingBoxAscent * scale, bottom: baseline + m.actualBoundingBoxDescent * scale });
        }
        for (const bar of formula.querySelectorAll(".frac-line")) { const r = bar.getBoundingClientRect(); ink.push({ text: "bar", left: r.left, right: r.right, top: r.bottom - 1, bottom: r.bottom }); }
      }
      return [...(layer?.querySelectorAll("path.math-mark") ?? [])].map((path) => {
        const length = path.getTotalLength(), matrix = path.getScreenCTM(), half = Number.parseFloat(getComputedStyle(path).strokeWidth) / 2;
        let nearest = { room: Infinity, text: "" };
        for (let at = 0; at <= length; at += 0.5) {
          const p = path.getPointAtLength(at).matrixTransform(matrix);
          for (const g of ink) {
            const room = Math.hypot(Math.max(g.left - p.x, p.x - g.right, 0), Math.max(g.top - p.y, p.y - g.bottom, 0)) / matrix.a - half;
            if (room < nearest.room) nearest = { room, text: g.text };
          }
        }
        return { id: path.dataset.id, style: path.getAttribute("class").split("math-mark-")[1], half, ...nearest };
      });
    })(),
    // Labels and link strokes over the formulas' glyphs (every text node of every visible formula); a link's two ends
    // (its first and last 15%, where it meets its targets) left out.
    covered: (() => {
      const glyphRects = [];
      for (const formula of document.querySelectorAll("#board .board-node .katex-html")) {
        const walker = document.createTreeWalker(formula, NodeFilter.SHOW_TEXT);
        for (let text = walker.nextNode(); text; text = walker.nextNode()) {
          if (!text.textContent.trim()) continue;
          const range = document.createRange(); range.selectNodeContents(text);
          for (const r of range.getClientRects()) if (r.width > 0.5 && r.height > 0.5) glyphRects.push({ r, text: text.textContent.trim() });
        }
      }
      const area = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
      const labels = [...(layer?.querySelectorAll(".math-annotation-label") ?? [])].flatMap((group) => {
        const r = group.getBoundingClientRect();
        return glyphRects.filter((g) => area(r, g.r) > 2).map((g) => `label ${group.textContent} on ${g.text}`);
      });
      const strokes = [...(layer?.querySelectorAll("path.math-link") ?? [])].flatMap((path) => {
        const length = path.getTotalLength(), matrix = path.getScreenCTM(), hits = new Set();
        for (let t = 0.15; t <= 0.85; t += 0.01) {
          const p = path.getPointAtLength(length * t).matrixTransform(matrix);
          for (const g of glyphRects) if (p.x >= g.r.left && p.x <= g.r.right && p.y >= g.r.top && p.y <= g.r.bottom) hits.add(g.text);
        }
        return [...hits].map((text) => `link ${path.dataset.id} through ${text}`);
      });
      return [...labels, ...strokes];
    })(),
    measurementIds: document.querySelectorAll('#board [id^="lm"]').length,
    twins: document.querySelectorAll(".math-twin, [data-math-twin]").length,
  };
}, { events: events[name], name, glyphs: glyphs[name] ?? {} });

const inside = (inner, outer, slack = 2) => inner.x >= outer.x - slack && inner.y >= outer.y - slack
  && inner.x + inner.width <= outer.x + outer.width + slack && inner.y + inner.height <= outer.y + outer.height + slack;
const overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

try {
  for (const viewport of [{ width: 1920, height: 1080 }, { width: 1366, height: 768 }]) {
    const page = await browser.newPage({ viewport });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForFunction(() => window.BrowserLessonSession);
    for (const name of Object.keys(lessons)) {
      const at = `${name} at ${viewport.width}`;
      const drawn = await playToEnd(page, name);
      const want = expected[name];
      report.push(`${at}: ${drawn.marks.length} marks, ${drawn.links.length} links, highlights on ${[...new Set(drawn.highlights.map((each) => each.node))].join(", ") || "none"}, labels ${drawn.labels.join(", ") || "none"}`);
      check(drawn.status === "completed" && !drawn.failure, `${at}: played to the end: ${drawn.status} ${drawn.failure ?? ""}`);
      check(drawn.marks.length === want.marks, `${at}: ${want.marks} marks drawn (a run the formula lacks draws nothing): ${drawn.marks.length}`);
      check(drawn.links.length === want.links, `${at}: ${want.links} link drawn: ${drawn.links.length}`);
      for (const each of drawn.markGlyphs.filter((entry) => entry.glyph !== undefined)) {
        const { glyph, mark } = each;
        const held = glyph && mark && (each.style === "underline"
          ? mark.x <= glyph.x + 3 && mark.x + mark.width >= glyph.x + glyph.width - 3 && mark.y >= glyph.y + glyph.height - 6 && mark.y <= glyph.y + glyph.height + 12
          : inside(glyph, mark, 3));
        report.push(`${at}: mark ${each.label} ${each.style} ${JSON.stringify(mark && Object.fromEntries(Object.entries(mark).map(([k, v]) => [k, Math.round(v)])))} over glyph ${JSON.stringify(glyph && Object.fromEntries(Object.entries(glyph).map(([k, v]) => [k, Math.round(v)])))}`);
        check(held, `${at}: mark ${each.label} ${each.style === "underline" ? "sits under" : "holds"} its glyph`);
      }
      for (const mark of drawn.marks) {
        const card = Object.values(drawn.nodes).find((node) => node.formula.some((formula) => overlaps(mark.box, formula)));
        check(card !== undefined, `${at}: mark ${mark.id} lies over a formula: ${JSON.stringify(mark.box)}`);
        check(mark.offset === "0", `${at}: a finished mark is whole: ${mark.offset}`);
      }
      for (const alias of want.highlighted) check(drawn.highlights.some((each) => each.node === alias), `${at}: ${alias}'s new parts are highlighted`);
      for (const alias of want.plain) check(!drawn.highlights.some((each) => each.node === alias), `${at}: ${alias} has no highlight`);
      for (const each of drawn.highlights) check(drawn.nodes[each.node] && inside(each.box, drawn.nodes[each.node].box, 4), `${at}: a highlight stays within its card ${each.node}`);
      check(drawn.covered.length === 0, `${at}: labels and links leave the formulas' glyphs clear: ${drawn.covered.join("; ")}`);
      check(drawn.labels.length === want.labels, `${at}: ${want.labels} labels drawn (each found a clear place): ${drawn.labels.join(", ")}`);
      check(drawn.connections === (want.connections ?? 0), `${at}: ${want.connections ?? 0} arrow labels drawn: ${drawn.connections}`);
      for (const [index, mark] of drawn.strokeRoom.entries()) {
        report.push(`${at}: mark ${mark.id} (${mark.style}) stays ${mark.room.toFixed(1)} px off ${mark.text}`);
        check(mark.room > (want.narrow?.includes(index) ? -mark.half : 0), `${at}: mark ${mark.id} (${mark.style}) runs over ${mark.text}: ${mark.room.toFixed(1)} px`);
      }
      for (const room of drawn.labelRoom) {
        report.push(`${at}: label ${room.text} leaves ${room.x.toFixed(1)} px beside its text, ${room.y.toFixed(1)} px above and below`);
        check(room.x >= 8 && room.x <= 20 && room.y >= 5, `${at}: label ${room.text} keeps clear of its border: ${JSON.stringify(room)}`);
      }
      check(drawn.measurementIds === 0, `${at}: the visible formulas carry no measurement id: ${drawn.measurementIds}`);
      check(drawn.twins === 0, `${at}: no measurement twin is left on the page: ${drawn.twins}`);
      if (shots) await page.screenshot({ path: join(shots, `${viewport.width}-${name}-end.png`) });
    }

    // On the stage, with the spotlight on the algebra lesson's last card: a mark on a dimmed card is dimmed with it, and
    // a link to a dimmed card takes the strongest state of its two cards. Then the card a link starts on hidden: the
    // link is not drawn.
    const stage = await page.evaluate(async ({ events, hidden }) => {
      const mounted = window.__mounted;
      const session = new window.BrowserLessonSession(events, new window.LocalPlaybackStore(), "stage-dim", { reducedMotion: true });
      while (session.projection.status !== "completed" && !session.failureState) session.advance();
      const board = session.projection.board;
      const id = (alias) => Object.keys(board.nodes).find((key) => key.endsWith(`:node:${alias}`));
      mounted.view.setPresentation("stage");
      mounted.view.render(board);
      mounted.view.setSpotlight([id("c")]);
      await new Promise((done) => setTimeout(done, 500));
      const wrapperOf = (selector) => document.querySelector(`svg.math-annotation-layer ${selector}`)?.closest("[data-nodes]");
      const read = (selector) => { const wrapper = wrapperOf(selector); return wrapper ? { classes: wrapper.getAttribute("class") ?? "", opacity: Number(getComputedStyle(wrapper).opacity) } : null; };
      const result = { loopOnB: read("path.math-mark-loop"), boxOnC: read("path.math-mark-box"), link: read("path.math-link") };
      const writes = new MutationObserver(() => {});
      writes.observe(document.querySelector("#board"), { subtree: true, attributes: true, childList: true });
      mounted.view.setPresentation("stage");
      mounted.view.setSpotlight([id("c")]);
      mounted.view.render(structuredClone(board));
      result.repeatedWrites = writes.takeRecords().length;
      // A progress tick redraws marks but leaves unchanged stage classes intact.
      const tick = structuredClone(board);
      tick.nodes[id("b")].marks[0].progress = .5;
      mounted.view.render(tick);
      result.cardClassWrites = writes.takeRecords().filter(change =>
        change.attributeName === "class" && change.target.matches(".board-node")).length;
      writes.disconnect();
      mounted.view.setPresentation("board");
      mounted.view.setSpotlight([]);
      // The first card hidden: the link from it is not drawn (and nothing fails).
      const hiddenBoard = structuredClone(board);
      hiddenBoard.nodes[id("a")].hidden = true;
      mounted.view.render(hiddenBoard);
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      result.linksWithHidden = document.querySelectorAll("svg.math-annotation-layer path.math-link").length;
      result.marksWithHidden = document.querySelectorAll("svg.math-annotation-layer path.math-mark").length;
      return result;
    }, { events: events.algebra });
    report.push(`stage at ${viewport.width}: ${JSON.stringify(stage)}`);
    check(stage.repeatedWrites === 0 && stage.cardClassWrites === 0, `unchanged projection and stage classes stay intact: ${JSON.stringify(stage)}`);
    check(stage.loopOnB && /spot-(dimmed|receded)/.test(stage.loopOnB.classes) && stage.loopOnB.opacity < 1, `a mark on a dimmed card is dimmed: ${JSON.stringify(stage.loopOnB)}`);
    check(stage.boxOnC && !/spot-(dimmed|receded)/.test(stage.boxOnC.classes) && stage.boxOnC.opacity === 1, `a mark on the lit card stays lit: ${JSON.stringify(stage.boxOnC)}`);
    check(stage.link && /spot-(dimmed|receded)/.test(stage.link.classes), `a link between two dimmed cards is dimmed: ${JSON.stringify(stage.link)}`);
    check(stage.linksWithHidden === 0 && stage.marksWithHidden === 3, `a link from a hidden card is not drawn; marks on shown cards are: ${stage.linksWithHidden} links, ${stage.marksWithHidden} marks`);

    const projectionMs = await page.evaluate(async ({ events }) => {
      const check = (ok, message) => { if (!ok) throw new Error(message); };
      const viewport = document.querySelector("#board");
      window.__mounted.view.setPresentation("stage");
      window.__mounted.destroy();
      const { view, elements, destroy } = window.mountInfiniteBoard(viewport);
      view.setPresentation("card");
      check(!viewport.classList.contains("presentation-stage"), "stage class survives remount");
      const session = new window.BrowserLessonSession(events, new window.LocalPlaybackStore(), "metrics", { reducedMotion: true });
      while (session.projection.status !== "completed" && !session.failureState) session.advance();
      const board = session.projection.board;
      const [first, second] = Object.values(board.nodes);
      const created = { type: "action.apply", operation_id: "create", action: { op: "board.create", node: first } };
      const single = { ...board, nodes: { [first.id]: { ...first, kind: "text", content: { text: "One" } } }, focus: [] };
      view.render(single, created);
      const card = elements.nodes.querySelector(".board-node");
      check(card.classList.contains("active"), "newly created card is active");
      view.showPointerAt({ x: 70, y: 80 });
      view.render(single, created);
      check(elements.pointer.hidden && !card.classList.contains("active"), "repeat clears transient pointer and creation");

      viewport.style.transform = "scale(0)";
      view.render({ ...single, focus: [first.id] }, created);
      check(!view.staticProjectionKey, "zero-scale layout cannot commit even when all sizes are cached");
      view.render(board);
      check(!view.staticProjectionKey, "zero-scale layout must be retried");
      viewport.style.transform = "";
      view.render(board);
      check(elements.world.querySelectorAll("path.math-mark").length === 3, "visible retry draws all marks");
      const math = view.nodeElements.get(second.id);
      const width = () => view.layoutMeasuredSizes[second.id].width;
      const original = width();
      const marks = () => elements.world.querySelectorAll("path.math-mark");
      const frame = () => new Promise(requestAnimationFrame);
      const changed = structuredClone(board);
      changed.nodes[second.id].marks[0].progress = .25;
      viewport.style.transform = "scale(0)";
      view.render(changed);
      check(marks().length === 0 && !view.staticProjectionKey, "obsolete annotations cleared while unmeasurable");
      viewport.style.transform = "";
      await frame();
      await frame();
      check(marks().length === 3 && Number(marks()[0].getAttribute("stroke-dashoffset")) === .75,
        "reveal retries the latest annotation progress without another render");
      const formula = math.querySelector(".katex");
      const line = math.querySelector(".math-render");
      view.render(board);
      check(view.staticProjectionKey && marks().length === 3, "visible projection cached");
      line.style.transform = "scale(0)";
      view.render(board);
      check(marks().length === 1, "only marks on measurable targets remain");
      line.style.transform = "";
      await frame();
      await frame();
      check(marks().length === 3, "individual formula reveal restores its marks");

      const oldMark = marks()[0].getBBox();
      const bases = formula.querySelectorAll(".katex-html > .base, .katex-html > .katex-base");
      for (const base of bases) base.style.fontSize = "150%";
      view.render(board);
      check(width() > original + 30 && marks()[0].getBBox().width > oldMark.width + 5,
        "base font changes invalidate both widths and annotation twins");
      for (const base of bases) base.style.fontSize = "";
      view.render(board);
      formula.style.fontSize = "150%";
      view.render(board);
      check(width() > original + 30 && marks()[0].getBBox().width > oldMark.width + 5,
        "a descendant font change resizes both formula and marks");
      formula.style.fontSize = "";
      view.render(board);
      line.style.paddingLeft = "24px";
      view.render(board);
      check(Math.abs(width() - original - 24) <= 1, "line padding changes intrinsic width");
      line.style.paddingLeft = "";
      math.style.paddingLeft = "38px";
      view.render(board);
      check(Math.abs(width() - original - 20) <= 1, "new padding is included without changing formula content");
      math.style.paddingLeft = "";
      const note = structuredClone(board);
      delete note.nodes[second.id].continues;
      note.nodes[second.id].placement = { relation: "annotates", anchor: first.id,
        annotation: { x: 0, y: 0, width: .5, height: .5 } };
      view.render(note);
      check(Math.abs(original - width() - 26) <= 1, "annotation uses its own padding and border");
      const height = view.layoutMeasuredSizes[second.id].height;
      math.style.paddingTop = "42px";
      view.render(note);
      check(view.layoutMeasuredSizes[second.id].height >= height + 39, "vertical metrics invalidate layout");
      const fragments = structuredClone(board);
      fragments.nodes[second.id].content = { fragments: [{ id: "one", latex: "a+b+c" }, { id: "two", latex: "x+y+z" }] };
      view.render(fragments);
      const row = math.querySelector(".math-fragments");
      const beforeGap = width();
      row.style.columnGap = (parseFloat(getComputedStyle(row).columnGap) + 30) + "px";
      view.render(fragments);
      check(Math.abs(width() - beforeGap - 30) <= 1, "fragment spacing invalidates intrinsic width");
      const many = { ...single, nodes: Object.fromEntries(Array.from({ length: 96 }, (_, i) => {
        const id = "formula-" + i;
        return [id, { ...first, id, content: { latex: "x+" + i }, links: [], marks: [] }];
      })) };
      view.render(many);
      check(elements.nodes.querySelectorAll(".board-node").length === 96, "all benchmark cards rendered");
      const writes = new MutationObserver(() => {});
      writes.observe(elements.nodes, { subtree: true, attributes: true, childList: true });
      const samples = [];
      for (let i = 0; i < 31; i++) {
        const projection = structuredClone(many);
        const start = performance.now();
        view.render(projection);
        samples.push(performance.now() - start);
      }
      check(writes.takeRecords().length === 0, "96-card projection reuses every card");
      writes.disconnect();
      destroy();
      return samples.sort((a, b) => a - b)[15];
    }, { events: events.algebra });
    report.push("96-card projection median " + projectionMs.toFixed(2) + " ms");

    // The stage clock: the first mark of the algebra lesson, paused part way, then sought into, then reduced motion.
    // Played into the algebra lesson's first mark and paused half way (a shot), sought within the phase to where it
    // stands and a quarter of the mark back (a shot), then the same with reduced motion (a shot).
    const offset = () => page.evaluate(() => Number(document.querySelector("svg.math-annotation-layer path.math-mark")?.getAttribute("stroke-dashoffset") ?? NaN));
    const frames = () => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    const toMark = (reducedMotion, key) => page.evaluate(async ({ events, reducedMotion, key }) => {
      document.querySelector("#board").replaceChildren();
      localStorage.clear();
      const mounted = window.mountInfiniteBoard(document.querySelector("#board"));
      const session = new window.BrowserLessonSession(events, new window.LocalPlaybackStore(), key, { reducedMotion });
      window.__clock = session;
      session.subscribe(() => mounted.view.render(session.projection.board, session.currentOperation));
      for (let i = 0; i < 400; i += 1) {
        const next = session.operations[session.cursor];
        if (next?.type === "action.apply" && next.action?.op === "math.mark") break;
        session.advance();
      }
      // Played from the start of the mark's phase, as the stage lays it out (a hand step skips the phase's first wait).
      const { beatId, phase } = session.stagePosition;
      session.seekStage(beatId, phase, 0);
      await document.fonts.ready;
      await new Promise((done) => setTimeout(done, 400));
      session.play();
      while (session.currentOperation?.action?.op !== "math.mark") await new Promise((done) => setTimeout(done, 4));
      await new Promise((done) => setTimeout(done, window.MATH_ANNOTATION_TIMING.markMs / 2));
      session.pause();
      return session.currentOperation?.action?.op === "math.mark";
    }, { events: events.algebra, reducedMotion, key });
    const seekBy = (deltaMs) => page.evaluate((deltaMs) => {
      const { beatId, phase, phaseMs } = window.__clock.stagePosition;
      window.__clock.seekStage(beatId, phase, phaseMs + deltaMs);
    }, deltaMs);
    check(await page.evaluate(() => window.MATH_ANNOTATION_TIMING.markMs) === MARK_MS, "the mark's slot is 600 ms");
    const isMark = await toMark(false, "clock");
    await frames();
    const paused = await offset();
    if (shots) await page.screenshot({ path: join(shots, `${viewport.width}-algebra-paused-mid-mark.png`) });
    await page.waitForTimeout(700);
    const later = await offset();
    await seekBy(0);
    await frames();
    const soughtSame = await offset();
    await seekBy(-MARK_MS / 4);
    await frames();
    const soughtBack = await offset();
    if (shots) await page.screenshot({ path: join(shots, `${viewport.width}-algebra-sought-back.png`) });
    await toMark(true, "clock-reduced");
    await frames();
    const reduced = await offset();
    // The host does not say: the page's own setting (prefers-reduced-motion) is followed.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await toMark(undefined, "clock-page-reduced");
    await frames();
    const pageReduced = await offset();
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const clock = { isMark, paused, later, soughtSame, soughtBack, reduced, pageReduced };
    report.push(`clock at ${viewport.width}: paused half way dashoffset ${paused.toFixed(3)} (700 ms later ${later.toFixed(3)}); sought to where it stands ${soughtSame.toFixed(3)}, a quarter back ${soughtBack.toFixed(3)}; reduced motion ${reduced}, the page's reduced motion ${pageReduced}`);
    check(clock.isMark && clock.paused > 0.2 && clock.paused < 0.8, `paused half way the mark is part drawn: ${clock.paused}`);
    check(clock.later === clock.paused, `paused, it stays: ${clock.paused} -> ${clock.later}`);
    check(Math.abs(clock.soughtSame - clock.paused) < 0.03, `a seek to where the stage stands leaves the mark as it was: ${clock.paused} -> ${clock.soughtSame}`);
    check(Math.abs(clock.soughtBack - (clock.paused + 0.25)) < 0.03, `a seek a quarter of the mark back undraws a quarter: ${clock.paused} -> ${clock.soughtBack}`);
    check(clock.reduced === 0, `with reduced motion the mark is whole at once: ${clock.reduced}`);
    check(clock.pageReduced === 0, `with the page asking for reduced motion (the host silent) the mark is whole at once: ${clock.pageReduced}`);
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
