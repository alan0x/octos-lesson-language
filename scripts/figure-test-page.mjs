// The figure's test page (decision 0030, phase 1 step 1.3): the 8 example questions, each its prompt verbatim and
// the figure a lesson on it draws, built by the math plugin's `figure` builder and played by the web runtime with live
// sliders, turnable points and the lesson's steps. One self-contained HTML file (scripts, styles and lessons inline),
// so the owner opens it without a server. scripts/check-figure-browser.mjs checks this same page.
//
// npm run build && node scripts/figure-test-page.mjs [out.html]   (default dist/figure-test-page.html)
import { build } from "esbuild";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeAuthoringLesson } from "../dist/packages/core/src/index.js";
import { FIGURE_CHECK_CASES, FIGURE_EXAMPLES, exampleLesson } from "../dist/packages/plugin-math/test/figure-examples.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** `checks`: also the browser check's own cases, after the examples. */
export async function figureTestPage({ checks = false } = {}) {
  const examples = [...FIGURE_EXAMPLES, ...(checks ? FIGURE_CHECK_CASES : [])].map((example) => ({
    id: example.id, language: example.language, kind: example.kind, prompt: example.prompt, moves: example.moves, steps: example.steps.length,
    events: normalizeAuthoringLesson(exampleLesson(example), { lessonId: example.id, boardId: example.id, baseRevision: 0, regionIntent: "new_topic" }),
  }));
  const bundle = await build({
    stdin: { contents: `
      import "./packages/web-runtime/styles.css";
      import { mountInfiniteBoard } from "./packages/web-runtime/src/board-view.ts";
      import { mountVariableControls } from "./packages/web-runtime/src/variable-controls.ts";
      import { BrowserLessonSession, LocalPlaybackStore } from "./packages/web-runtime/src/runtime.ts";
      const examples = JSON.parse(document.querySelector("#examples").textContent);
      const figures = {};
      for (const example of examples) {
        const card = document.createElement("section");
        card.className = "example"; card.id = example.id; card.lang = example.language;
        card.innerHTML = '<header><span class="id"></span><span class="kind"></span></header><p class="prompt"></p><div class="board"></div>'
          + '<div class="controls"></div><p class="moves"></p><div class="buttons"><button class="next">Next step</button><button class="over">Start over</button><span class="at"></span></div>';
        card.querySelector(".id").textContent = example.id;
        card.querySelector(".kind").textContent = example.kind;
        card.querySelector(".prompt").textContent = example.prompt;
        card.querySelector(".moves").textContent = "What moves: " + example.moves;
        document.querySelector("main").append(card);
        const figure = { example, session: undefined, step: 0 };
        const mounted = mountInfiniteBoard(card.querySelector(".board"));
        const input = (alias, value, event) => {
          const session = figure.session;
          if (event.phase === "start") return session.beginStudentVariableOperation(alias, { control: event.control, input: event.input });
          if (!event.operation_id) return;
          if (event.phase === "update") session.updateStudentVariableOperation(event.operation_id, value);
          else session.commitStudentVariableOperation(event.operation_id, value);
        };
        mounted.view.setVariableInputHandler(input);
        const controls = mountVariableControls(card.querySelector(".controls"), input);
        // Frame the whole card and let it fill the box: the board's own camera follows the lesson, which this page does
        // not play in full, and its overview leaves a single card small.
        // The camera eases into place (about 0.8 s), so the card is measured once it has settled.
        const frame = () => {
          mounted.view.fit();
          clearTimeout(figure.framing);
          figure.framing = setTimeout(() => {
            const node = card.querySelector(".board-node");
            if (!node) return;
            const box = card.querySelector(".board").getBoundingClientRect(), drawn = node.getBoundingClientRect();
            const factor = Math.min(box.width * .94 / drawn.width, box.height * .94 / drawn.height);
            if (factor > 1.01) mounted.view.zoomBy(factor);
            card.dataset.framed = "true";
          }, 900);
        };
        const draw = () => {
          const session = figure.session;
          mounted.view.render(session.projection.board);
          controls.render(session.projection.board, session.activeVariableAnimation, { live: (alias) => session.studentVariableLive(alias) });
          card.querySelector(".at").textContent = example.steps ? "step " + figure.step + " of " + example.steps : "";
          card.querySelector(".next").disabled = figure.step >= example.steps;
        };
        figure.start = () => {
          figure.unsubscribe?.();
          figure.session = new BrowserLessonSession(example.events, new LocalPlaybackStore(), example.id + ":" + Date.now());
          figure.unsubscribe = figure.session.subscribe(draw);
          figure.step = 0;
          while (!Object.values(figure.session.projection.board?.nodes ?? {}).some((node) => node.kind === "geometry")) figure.session.advance();
          draw();
          requestAnimationFrame(frame);
        };
        figure.next = () => {
          if (figure.step >= example.steps) return;
          const target = figure.step + 1;
          const values = () => JSON.stringify(Object.values(figure.session.projection.board.variables ?? {}).map((variable) => variable.value));
          const start = values();
          for (let guard = 0; guard < 200 && figure.session.projection.status !== "completed"; guard += 1) {
            figure.session.advance();
            if (values() !== start && !figure.session.activeVariableAnimation) break;
          }
          figure.step = target;
          draw();
          frame();
        };
        card.querySelector(".next").addEventListener("click", () => figure.next());
        card.querySelector(".over").addEventListener("click", () => figure.start());
        figure.start();
        figures[example.id] = figure;
      }
      Object.assign(window, { figures });
    `, resolveDir: root, loader: "ts" },
    bundle: true, format: "esm", platform: "browser", write: false, outdir: "/out", minify: true,
    loader: { ".woff2": "empty", ".woff": "empty", ".ttf": "empty", ".svg": "text" },
  });
  const js = bundle.outputFiles.find((file) => file.path.endsWith(".js")).text;
  const css = bundle.outputFiles.find((file) => file.path.endsWith(".css"))?.text ?? "";
  const page = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Figure test page</title>
<style>${css}</style>
<style>
  body { margin: 0; background: #f4f1e8; color: #23302d; font: 15px/1.45 ui-sans-serif, system-ui, sans-serif; }
  h1 { font-size: 22px; margin: 24px 32px 4px; }
  .lede { margin: 0 32px 16px; max-width: 900px; color: #4a5a56; }
  main { display: grid; grid-template-columns: repeat(auto-fill, minmax(620px, 1fr)); gap: 20px; padding: 0 32px 40px; }
  .example { background: #fffdf7; border: 1px solid #ddd6c4; border-radius: 10px; padding: 14px 16px; }
  .example header { display: flex; gap: 10px; align-items: baseline; font-size: 13px; color: #6b7a76; }
  .example .id { font-weight: 700; color: #23302d; }
  .prompt { margin: 6px 0 10px; font-weight: 600; }
  .board { position: relative; width: 100%; height: 440px; border: 1px solid #e7e1d1; border-radius: 6px; overflow: hidden; background: #fbf9f2; }
  .controls { margin-top: 8px; }
  .moves { margin: 6px 0; color: #4a5a56; font-size: 14px; }
  .buttons { display: flex; gap: 8px; align-items: center; }
  .buttons button { font: inherit; padding: 4px 12px; border-radius: 6px; border: 1px solid #b9b19c; background: #fff; cursor: pointer; }
  .buttons button:disabled { opacity: .45; cursor: default; }
  .at { color: #6b7a76; font-size: 13px; }
</style></head>
<body>
<h1>Figure instrument: the 8 example questions</h1>
<p class="lede">Each card is one example question, its prompt word for word, and the figure a lesson on it would draw. The figure is built by the math plugin's figure builder (decision 0030) and played by the lesson player. Sliders and turnable points are live. "Next step" plays the lesson's next change. Every length and angle written on a figure is computed by the player.</p>
<p class="lede"><b>Known points (decision 0030).</b> The grid numbers' spacing is set by the player from the card's size: in the first figure x is numbered every 2 and y every 1, with a line at every unit both ways. Two angles side by side are each rounded to one decimal place, so while dragging (not by slider steps) their sum can show 0.1 off 180°. An angle's size sits on its bisector and can sit close to a point's name.</p>
<main></main>
<script type="application/json" id="examples">${JSON.stringify(examples).replaceAll("<", "\\u003c")}</script>
<script type="module">${js.replaceAll("</script", "<\\/script")}</script>
</body></html>
`;
  return page;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = resolve(process.argv[2] ?? `${root}/dist/figure-test-page.html`);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, await figureTestPage());
  console.log(`figure test page: ${out}`);
}
