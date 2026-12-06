// The Fourier drawing's test page (decision 0033): the card in a one-step lesson, played by the web runtime, once with
// the board in English and once in Chinese. The lesson writes the card with empty content, as Coach will. One
// self-contained HTML file, so the owner opens it without a server.
//
// npm run build && node scripts/fourier-drawing-test-page.mjs [out.html]   (default dist/fourier-drawing-test-page.html)
import { build } from "esbuild";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeAuthoringLesson } from "../dist/packages/core/src/index.js";
import { buildFourierDrawing } from "../dist/packages/plugin-math/src/index.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const WORDS = {
  "en-US": { title: "Drawing with circles", goal: "See a drawing made from turning circles", say: "Every circle turns at a steady speed. Add enough of them and the last one can draw any picture.", summary: "Turning circles can draw any closed picture." },
  "zh-CN": { title: "用圆画画", goal: "看转动的圆怎样画出一幅画", say: "每个圆都匀速转。圆够多，最后一个圆上的笔就能画出任何一幅画。", summary: "转动的圆能画出任何一条闭合的线。" },
};

/** The one-step lesson a Coach lesson on the card reduces to: the card, written with nothing in it. */
export function fourierDrawingLesson(language = "en-US") {
  const words = WORDS[language];
  const built = buildFourierDrawing({ as: "fourier", role: "main_visual", place: { relation: "new_region" } });
  return {
    dsl: "octos.lesson", version: "0.1", profile: "authoring",
    lesson: { mode: "explain", language, title: words.title, goals: [words.goal] },
    steps: [{ key: "s", purpose: words.goal, beats: [{ key: "b", say: words.say, actions: built.actions }] }],
    close: { summary: words.summary, focus: ["fourier"] },
  };
}

export async function fourierDrawingTestPage() {
  const lessons = Object.keys(WORDS).map((language) => ({
    id: `fourier-${language}`, language,
    events: normalizeAuthoringLesson(fourierDrawingLesson(language), { lessonId: `fourier-${language}`, boardId: `fourier-${language}`, baseRevision: 0, regionIntent: "new_topic" }),
  }));
  const bundle = await build({
    stdin: { contents: `
      import "./packages/web-runtime/styles.css";
      import { mountInfiniteBoard } from "./packages/web-runtime/src/board-view.ts";
      import { BrowserLessonSession, LocalPlaybackStore } from "./packages/web-runtime/src/runtime.ts";
      const lessons = JSON.parse(document.querySelector("#lessons").textContent);
      const boards = {};
      for (const lesson of lessons) {
        const section = document.createElement("section");
        section.className = "example"; section.id = lesson.id; section.lang = lesson.language;
        section.innerHTML = '<header></header><div class="board"></div>';
        section.querySelector("header").textContent = lesson.language === "zh-CN" ? "Board in Chinese" : "Board in English";
        document.querySelector("main").append(section);
        const mounted = mountInfiniteBoard(section.querySelector(".board"));
        mounted.view.setLocale(lesson.language);
        const session = new BrowserLessonSession(lesson.events, new LocalPlaybackStore(), lesson.id + ":" + Date.now());
        const node = () => Object.values(session.projection.board?.nodes ?? {}).find((item) => item.kind === "fourier_drawing");
        session.subscribe(() => mounted.view.render(session.projection.board));
        for (let guard = 0; guard < 50 && !node(); guard += 1) session.advance();
        mounted.view.render(session.projection.board);
        requestAnimationFrame(() => {
          mounted.view.fit();
          setTimeout(() => {
            const drawn = section.querySelector(".board-node");
            if (drawn) {
              const box = section.querySelector(".board").getBoundingClientRect(), size = drawn.getBoundingClientRect();
              const factor = Math.min(box.width * .96 / size.width, box.height * .96 / size.height);
              if (factor > 1.01 || factor < .99) mounted.view.zoomBy(factor);
            }
            section.dataset.framed = "true";
          }, 900);
        });
        boards[lesson.id] = { mounted, session, node };
      }
      Object.assign(window, { boards });
    `, resolveDir: root, loader: "ts" },
    bundle: true, format: "esm", platform: "browser", write: false, outdir: "/out", minify: true,
    loader: { ".woff2": "empty", ".woff": "empty", ".ttf": "empty", ".svg": "text" },
  });
  const js = bundle.outputFiles.find((file) => file.path.endsWith(".js")).text;
  const css = bundle.outputFiles.find((file) => file.path.endsWith(".css"))?.text ?? "";
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Fourier drawing test page</title>
<style>${css}</style>
<style>
  body { margin: 0; background: #f4f1e8; color: #23302d; font: 15px/1.45 ui-sans-serif, system-ui, sans-serif; }
  h1 { font-size: 22px; margin: 24px 32px 4px; }
  .lede { margin: 0 32px 16px; max-width: 900px; color: #4a5a56; }
  main { display: grid; grid-template-columns: repeat(auto-fill, minmax(720px, 1fr)); gap: 20px; padding: 0 32px 40px; }
  .example { background: #fffdf7; border: 1px solid #ddd6c4; border-radius: 10px; padding: 14px 16px; }
  .example header { font-size: 13px; color: #6b7a76; font-weight: 700; margin-bottom: 8px; }
  .board { position: relative; width: 100%; height: 760px; border: 1px solid #e7e1d1; border-radius: 6px; overflow: hidden; background: #fbf9f2; }
</style></head>
<body>
<h1>Fourier drawing: a sealed card</h1>
<p class="lede">Each board plays a one-step lesson that writes the card with empty content, as a Coach lesson would: the model chooses the card and passes nothing. The card opens on its own example being drawn by turning circles. Draw anything in the box (one stroke or several); when you stop, the card turns your drawing into a Fourier series and redraws it with circles. The slider sets how many circles are used.</p>
<main></main>
<script type="application/json" id="lessons">${JSON.stringify(lessons).replaceAll("<", "\\u003c")}</script>
<script type="module">${js.replaceAll("</script", "<\\/script")}</script>
</body></html>
`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = resolve(process.argv[2] ?? `${root}/dist/fourier-drawing-test-page.html`);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, await fourierDrawingTestPage());
  console.log(`fourier drawing test page: ${out}`);
}
