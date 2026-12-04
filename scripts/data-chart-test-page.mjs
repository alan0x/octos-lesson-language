// The data chart's test page (decision 0031; instrument plan, phase 2): the 8 example questions, each its prompt
// verbatim and the chart a lesson on it draws, built by the shared plugin's data chart builder and played by the web
// runtime with live sliders and the lesson's steps. One self-contained HTML file, so the owner opens it without a
// server. The first question is drawn a second time as a picture graph, which no example question asks for.
//
// npm run build && node scripts/data-chart-test-page.mjs [out.html]   (default dist/data-chart-test-page.html)
import { build } from "esbuild";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeAuthoringLesson } from "../dist/packages/core/src/index.js";
import { DATA_CHART_EXAMPLES, exampleLesson, exampleStepCount } from "../dist/packages/plugin-shared/test/data-chart-examples.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export async function dataChartTestPage() {
  const examples = DATA_CHART_EXAMPLES.map((example) => ({
    id: example.id, language: example.language, subject: example.subject, kind: example.kind, prompt: example.prompt, moves: example.moves, steps: exampleStepCount(example),
    events: normalizeAuthoringLesson(exampleLesson(example), { lessonId: example.id, boardId: example.id, baseRevision: 0, regionIntent: "new_topic" }),
  }));
  const bundle = await build({
    stdin: { contents: `
      import "./packages/web-runtime/styles.css";
      import { mountInfiniteBoard } from "./packages/web-runtime/src/board-view.ts";
      import { mountVariableControls } from "./packages/web-runtime/src/variable-controls.ts";
      import { BrowserLessonSession, LocalPlaybackStore } from "./packages/web-runtime/src/runtime.ts";
      const examples = JSON.parse(document.querySelector("#examples").textContent);
      const charts = {};
      for (const example of examples) {
        const card = document.createElement("section");
        card.className = "example"; card.id = example.id; card.lang = example.language;
        card.innerHTML = '<header><span class="id"></span><span class="kind"></span><span class="subject"></span></header><p class="prompt"></p><div class="board"></div>'
          + '<div class="controls"></div><p class="moves"></p><div class="buttons"><button class="next">Next step</button><button class="over">Start over</button><span class="at"></span></div>';
        card.querySelector(".id").textContent = example.id;
        card.querySelector(".kind").textContent = example.kind;
        card.querySelector(".subject").textContent = example.subject;
        card.querySelector(".prompt").textContent = example.prompt;
        card.querySelector(".moves").textContent = "What moves: " + example.moves;
        document.querySelector("main").append(card);
        const chart = { example, session: undefined, step: 0 };
        const mounted = mountInfiniteBoard(card.querySelector(".board"));
        const input = (alias, value, event) => {
          const session = chart.session;
          if (event.phase === "start") return session.beginStudentVariableOperation(alias, { control: event.control, input: event.input });
          if (!event.operation_id) return;
          if (event.phase === "update") session.updateStudentVariableOperation(event.operation_id, value);
          else session.commitStudentVariableOperation(event.operation_id, value);
        };
        mounted.view.setVariableInputHandler(input);
        const controls = mountVariableControls(card.querySelector(".controls"), input);
        const node = () => Object.values(chart.session.projection.board?.nodes ?? {}).find((item) => item.kind === "plot" || item.kind === "data_chart");
        // Frame the whole card and let it fill the box, once the camera has settled (as the figure's test page does).
        const frame = () => {
          mounted.view.fit();
          clearTimeout(chart.framing);
          chart.framing = setTimeout(() => {
            const drawn = card.querySelector(".board-node");
            if (!drawn) return;
            const box = card.querySelector(".board").getBoundingClientRect(), size = drawn.getBoundingClientRect();
            const factor = Math.min(box.width * .94 / size.width, box.height * .94 / size.height);
            if (factor > 1.01) mounted.view.zoomBy(factor);
            card.dataset.framed = "true";
          }, 900);
        };
        const draw = () => {
          const session = chart.session;
          mounted.view.render(session.projection.board);
          controls.render(session.projection.board, session.activeVariableAnimation, { live: (alias) => session.studentVariableLive(alias) });
          card.querySelector(".at").textContent = example.steps ? "step " + chart.step + " of " + example.steps : "";
          card.querySelector(".next").disabled = chart.step >= example.steps;
        };
        // What a step changes: the chart's content (one more row) or a lesson number's value.
        const state = () => JSON.stringify([node()?.content, Object.values(chart.session.projection.board.variables ?? {}).map((variable) => variable.value)]);
        chart.start = () => {
          chart.unsubscribe?.();
          chart.session = new BrowserLessonSession(example.events, new LocalPlaybackStore(), example.id + ":" + Date.now());
          chart.unsubscribe = chart.session.subscribe(draw);
          chart.step = 0;
          while (!node()) chart.session.advance();
          draw();
          requestAnimationFrame(frame);
        };
        chart.next = () => {
          if (chart.step >= example.steps) return;
          const start = state();
          for (let guard = 0; guard < 200 && chart.session.projection.status !== "completed"; guard += 1) {
            chart.session.advance();
            if (state() !== start && !chart.session.activeVariableAnimation) break;
          }
          chart.step += 1;
          draw();
        };
        card.querySelector(".next").addEventListener("click", () => chart.next());
        card.querySelector(".over").addEventListener("click", () => chart.start());
        chart.start();
        charts[example.id] = chart;
      }
      Object.assign(window, { charts });
    `, resolveDir: root, loader: "ts" },
    bundle: true, format: "esm", platform: "browser", write: false, outdir: "/out", minify: true,
    loader: { ".woff2": "empty", ".woff": "empty", ".ttf": "empty", ".svg": "text" },
  });
  const js = bundle.outputFiles.find((file) => file.path.endsWith(".js")).text;
  const css = bundle.outputFiles.find((file) => file.path.endsWith(".css"))?.text ?? "";
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Data chart test page</title>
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
<h1>Data charts: the 8 example questions</h1>
<p class="lede">Each card is one example question, word for word, and the chart a lesson on it would draw. "Next step" plays the lesson's next step: one more bar, mark or point, or a slider moved for you. The sliders are live. The program chose every scale and computed every number shown (the mean, the median, the line of best fit, the slope triangle); the lesson gave only the data and the chart type.</p>
<p class="lede">The bar chart, the picture graph and the dot plot are the new drawing. The scatter plots and the line graphs are drawn by the existing plot, unchanged. The second card draws the first question's votes again as a picture graph, because no example question asks for one.</p>
<main></main>
<script type="application/json" id="examples">${JSON.stringify(examples).replaceAll("<", "\\u003c")}</script>
<script type="module">${js.replaceAll("</script", "<\\/script")}</script>
</body></html>
`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = resolve(process.argv[2] ?? `${root}/dist/data-chart-test-page.html`);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, await dataChartTestPage());
  console.log(`data chart test page: ${out}`);
}
