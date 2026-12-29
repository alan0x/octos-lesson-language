// The teaching instruments' preview (decision 0049): deterministic lessons on the hundred grid and the fraction strips,
// played by the web runtime itself (its session, board, controls and practice), to look at and work with by hand. No
// model is called, and nothing here draws a card: the page around the board only starts, stops and moves the lesson.
//
// npm run build && node scripts/teaching-instruments-preview.mjs      (http://127.0.0.1:4187; OLL_PREVIEW_PORT names another)
// ?lesson=area&lang=en-US&screen=tv opens one directly; `screen=tv` lays the board out at the TV's 960×540 CSS pixels.
import { build } from "esbuild";
import { createServer } from "node:http";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { normalizeAuthoringLesson } from "../dist/packages/core/src/index.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const strips = (fractions, more = {}) => ({ component: "math/fraction_strips@1", args: { strips: fractions.map(([numerator, denominator, label]) => ({ numerator, denominator, ...(label ? { label } : {}) })), ...more } });
const grid = (args) => ({ component: "math/hundred_grid@1", args });
/** A beat: what is said, and what is set as it is said ([["shaded", 10]]). */
const beat = (zh, en, ...sets) => ({ say: { zh, en }, sets });
const task = (zh, en, hint, parameter, value) => ({ prompt: { zh, en }, hint: { zh: hint[0], en: hint[1] }, parameter, value });

/** Each lesson: its card, what each beat says and sets, and its practice. Labels are said in both languages. */
export const PREVIEW_LESSONS = {
  area: {
    title: { zh: "1 平方分米里有多少平方厘米", en: "Square centimeters in a square decimeter" }, call: () => grid({ shaded: 0, area: "square_decimeter" }),
    beats: [
      beat("大正方形边长 1 分米，也就是 10 厘米。一列正好放 10 个小方格。", "The big square's side is 1 dm, or 10 cm. One column holds 10 small squares."),
      beat("铺一列，是 10 平方厘米。", "One column is 10 square centimeters.", ["shaded", 10]),
      beat("铺三列，是 3 个 10。", "Three columns are 3 tens.", ["shaded", 30]),
      beat("先猜一猜：再铺到 7 列，一共有多少格？", "Predict first: with 7 columns, how many squares?", ["reveal", false], ["shaded", 70]),
      beat("每列 10 格，7 列就是 70 格。", "10 in a column, 7 columns: 70.", ["reveal", true]),
      beat("铺满 10 列：1 平方分米等于 100 平方厘米。", "All 10 columns: 1 square decimeter is 100 square centimeters.", ["shaded", 100]),
    ],
    tasks: [
      task("请你铺出 4 列。", "Fill 4 columns.", ["每列 10 格。", "10 squares in a column."], "shaded", 40),
      task("把整个正方形铺满。", "Fill the whole square.", ["一共 10 列。", "There are 10 columns."], "shaded", 100),
    ],
  },
  meter: {
    title: { zh: "换一个单位：1 平方米", en: "Another unit: 1 square meter" }, call: () => grid({ shaded: 100, area: "square_decimeter" }),
    beats: [
      beat("1 平方分米是 100 平方厘米。", "1 square decimeter is 100 square centimeters."),
      beat("同样的图，边长换成 1 米，每小格就是 1 平方分米。", "Same picture, side 1 m: each small square is now 1 square decimeter.", ["area", "square_meter"]),
      beat("只铺 35 格，是 3 列多 5 格。", "Only 35 squares: 3 columns and 5 more.", ["shaded", 35]),
    ], tasks: [],
  },
  decimals: {
    title: { zh: "十分位、百分位和百分数", en: "Tenths, hundredths and percent" }, call: () => grid({ shaded: 6, unit: "tenths" }),
    beats: [
      beat("6 列涂色，是十分之六，也就是 0.6。", "6 columns are six tenths, 0.6."),
      beat("每列再分成 10 格，十分之六就是一百分之六十。", "Cut each column into 10: six tenths is sixty hundredths.", ["unit", "hundredths"]),
      beat("涂 35 格，用分数、小数、百分数都能写。", "Shade 35: a fraction, a decimal and a percent all say it.", ["shaded", 35], ["show_percent", true]),
    ],
    tasks: [task("涂出 0.4。", "Shade 0.4.", ["0.4 是 40 个百分之一。", "0.4 is 40 hundredths."], "shaded", 40)],
  },
  past: {
    title: { zh: "超过 1 个整体", en: "Past one whole" }, call: () => grid({ shaded: 80, show_percent: true }),
    beats: [
      beat("先看 80 个百分之一。", "Here are 80 hundredths."),
      beat("涂到 135 个，就超过了 1 个整体。", "135 of them go past one whole.", ["shaded", 135]),
      beat("200 个百分之一是 2 个整体。", "200 hundredths are two wholes.", ["shaded", 200]),
    ], tasks: [],
  },
  compare: {
    title: { zh: "分子都是 1，比大小", en: "Comparing with 1 on top" }, call: (t) => strips([[1, 2, t("上面纸条", "Top")], [1, 4, t("下面纸条", "Bottom")]], { reveal: false }),
    beats: [
      beat("两张一样长的纸条，都涂 1 份。哪一份更长？", "Two strips of one length, one part shaded in each. Which part is longer?"),
      beat("把它们贴在一起比。", "Push them together.", ["aligned", true]),
      beat("二分之一更长。", "One half is longer.", ["reveal", true]),
      beat("下面的纸条平均分成 6 份，1 份就更短了。", "Cut the bottom one into 6 parts, and one part is shorter still.", ["strips.r2.denominator", 6]),
      beat("分开看也一样。", "It is the same with them apart.", ["aligned", false]),
    ],
    tasks: [task("把下面的纸条平均分成 3 份。", "Cut the bottom strip into 3 parts.", ["用加减按钮改变份数。", "Use the minus button beside it."], "strips.r2.denominator", 3)],
  },
  equal: {
    title: { zh: "一样长的分数", en: "Fractions that are equal" }, call: () => strips([[2, 3], [4, 6]]),
    beats: [
      beat("三分之二和六分之四，看起来份数不同。", "Two thirds and four sixths have different parts."),
      beat("贴在一起，正好一样长。", "Together, they end at the same place.", ["aligned", true]),
      beat("都分成 6 份，三分之二就是六分之四。", "Cut both into sixths: two thirds is four sixths.", ["common_unit", true]),
    ], tasks: [],
  },
  wall: {
    title: { zh: "分数墙", en: "A fraction wall" }, call: () => strips([[1, 2], [1, 3], [1, 4], [1, 6]]),
    beats: [
      beat("份数越多，每一份越短。", "The more parts, the shorter each one."),
      beat("贴在一起，四个长度一个比一个短。", "Together, each is shorter than the one above.", ["aligned", true]),
      beat("第四条涂 3 份，和二分之一一样长。", "Shade 3 of the sixths: as long as one half.", ["strips.r4.numerator", 3]),
    ], tasks: [],
  },
  // One card each, for looking at a case alone.
  ...Object.fromEntries([
    ["case-half-sixth", [[1, 2], [1, 6]]], ["case-half-half", [[1, 2], [1, 2]]], ["case-fifth-third", [[1, 5], [1, 3]]], ["case-three", [[3, 4], [5, 8], [2, 3]]], ["case-common", [[3, 4], [5, 6]]],
  ].map(([id, pair]) => [id, {
    title: { zh: pair.map((each) => each.join("/")).join("、"), en: pair.map((each) => each.join("/")).join(", ") }, call: () => strips(pair, id === "case-common" ? { common_unit: true } : { aligned: true }),
    beats: [beat("看一看，再动手改一改。", "Look, then change it by hand.")], tasks: [],
  }])),
};

export function previewLesson(id, language) {
  const { title, call, beats, tasks } = PREVIEW_LESSONS[id], key = language.startsWith("zh") ? "zh" : "en";
  return normalizeAuthoringLesson({
    dsl: "octos.lesson", version: "0.1", profile: "authoring",
    lesson: {
      mode: "explain", language, title: title[key], goals: [title[key]],
      ...(tasks.length ? { tasks: tasks.map((each, index) => ({
        as: `t${index + 1}`, prompt: each.prompt[key], availability: { kind: "after_lesson" }, hints: [each.hint[key]],
        allowed_operations: [{ kind: "parameter_change", node: "card", parameter: each.parameter }],
        completion: { kind: "component_target", node: "card", parameter: each.parameter, value: each.value },
      })) } : {}),
    },
    steps: [{ key: "s", purpose: title[key], beats: beats.map((each, index) => ({
      key: `b${index + 1}`, say: each.say[key],
      actions: [
        ...(index ? [] : [{ do: "write", as: "card", kind: "component", role: "main_visual", content: call((zh, en) => (key === "zh" ? zh : en)), place: { relation: "new_region" } }]),
        ...each.sets.map(([parameter, value]) => ({ do: "set", target: `card.${parameter}`, value })),
      ],
    })) }],
    close: { summary: title[key], focus: ["card"] },
  }, { lessonId: `preview-${id}-${key}`, boardId: "b", baseRevision: 0, regionIntent: "new_topic" });
}

const PAGE = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Teaching instruments</title>
<link rel="stylesheet" href="/preview.css"><style>
  * { box-sizing: border-box; } body { margin: 0; height: 100vh; display: grid; grid-template: "nav stage side" 1fr / 218px minmax(0, 1fr) 330px; background: #ece9df; color: #1e3036; font: 14px/1.5 ui-sans-serif, system-ui, "PingFang SC", sans-serif; }
  nav { grid-area: nav; padding: 14px 10px; overflow: auto; border-right: 1px solid #d5d0c0; } nav h1 { margin: 0 8px 10px; font-size: 14px; } nav button { display: block; width: 100%; text-align: left; border: 0; background: none; padding: 7px 8px; border-radius: 7px; font: inherit; cursor: pointer; } nav button[aria-current] { background: #17454b; color: #fff; }
  #stage { grid-area: stage; position: relative; overflow: hidden; display: grid; place-items: center; } #frame { position: relative; width: 100%; height: 100%; background: #fbf9f2; }
  body.tv #frame { width: 960px; height: 540px; outline: 10px solid #22292c; } #board { position: absolute; inset: 0 0 78px; } #say { position: absolute; left: 14px; right: 14px; bottom: 10px; min-height: 56px; padding: 8px 16px; display: grid; place-items: center; text-align: center; border-radius: 12px; background: #17333a; color: #fff; font-size: 17px; }
  aside { grid-area: side; padding: 14px; overflow: auto; border-left: 1px solid #d5d0c0; display: grid; gap: 14px; align-content: start; } .row { display: flex; flex-wrap: wrap; gap: 6px; } aside button, aside select { font: inherit; padding: 6px 11px; border-radius: 7px; border: 1px solid #b9b7a8; background: #fff; cursor: pointer; } aside button:disabled { opacity: .4; } #play { background: #17454b; color: #fff; border-color: #17454b; min-width: 84px; }
  #controls:empty { display: none; } #controls { background: #fffdf7; border: 1px solid #ddd6c4; border-radius: 10px; padding: 8px; } #tasks { display: grid; gap: 8px; } .task { background: #fffdf7; border: 1px solid #ddd6c4; border-radius: 10px; padding: 10px 12px; } .task.now { border-color: #d98a1e; } .task.done { border-color: #148f80; background: #e7f5f0; } .task small { display: block; color: #5c6d70; } #log { color: #5c6d70; font-size: 12px; overflow-wrap: anywhere; }
</style></head><body><nav><h1>Teaching instruments</h1><div id="lessons"></div></nav>
<main id="stage"><div id="frame"><div id="board"></div><div id="say"></div></div></main>
<aside><div class="row"><button id="back">←</button><button id="play"></button><button id="next">→</button><button id="again"></button></div>
<div class="row"><select id="lang"><option value="zh-CN">中文</option><option value="en-US">English</option></select><select id="screen"><option value="desktop">Desktop</option><option value="tv">TV 960×540</option></select></div>
<div id="controls"></div><div id="tasks"></div><div id="log"></div></aside><script type="module" src="/preview.js"></script></body></html>`;

const CLIENT = `
  import "./packages/web-runtime/styles.css";
  import { mountInfiniteBoard } from "./packages/web-runtime/src/board-view.ts";
  import { BrowserLessonSession, LocalPlaybackStore } from "./packages/web-runtime/src/runtime.ts";
  import { ComponentControlsView, componentControlModels, componentControlWords } from "./packages/web-runtime/src/component-cards.ts";
  const $ = (id) => document.getElementById(id), lessons = await (await fetch("/lessons.json")).json(), query = new URLSearchParams(location.search);
  const state = { lesson: query.get("lesson") ?? "area", language: query.get("lang") ?? "zh-CN", screen: query.get("screen") ?? "desktop" };
  /** The course page's reading scale: what the camera never goes below by itself. */
  const SCALE = .9;
  let session, view, controls, drawing = 0, taps = 0;
  const zh = () => state.language.startsWith("zh"), word = (c, e) => (zh() ? c : e);
  const beats = () => session.outline.flatMap((step) => step.beats), at = () => beats().findIndex((beat) => session.projection.cursor <= beat.end_cursor);
  function draw() {
    const { projection } = session, task = session.studentTasks.find((each) => each.available && each.status !== "succeeded");
    view.render(projection.board, session.currentOperation);
    controls.render(componentControlModels(projection.board, { locked: (id) => session.lockedComponentCards.includes(id) }));
    const all = lessons[state.lesson][state.language], index = at();
    $("say").textContent = projection.current_narration?.text ?? (projection.status === "completed" ? task?.prompt ?? word("讲完了。可以自己动手改一改。", "Done. Now change it by hand.") : all.says[Math.max(0, index)]);
    $("play").textContent = session.isPlaying ? word("暂停", "Pause") : projection.status === "completed" ? word("已讲完", "Finished") : word("播放", "Play");
    $("play").disabled = projection.status === "completed"; $("again").textContent = word("重播", "Replay");
    $("tasks").replaceChildren(...session.studentTasks.map((each) => {
      const box = document.createElement("div"), note = document.createElement("small");
      box.className = "task" + (each.status === "succeeded" ? " done" : each.id === task?.id ? " now" : "");
      box.append(each.prompt, note);
      note.textContent = each.status === "succeeded" ? word("做对了", "Correct") : each.available ? (each.attempts.length ? word("再试试：", "Try again: ") + (each.hints?.[0] ?? all.hints[session.studentTasks.indexOf(each)] ?? "") : word("在图上动手做", "Do it on the picture")) : word("讲完后开始", "After the lesson");
      return box;
    }));
    const last = session.studentOperations.filter((each) => each.kind === "parameter_change").at(-1);
    $("log").textContent = last ? word("学生的改动 ", "Learner's change ") + session.studentOperations.length + ": " + last.target.path + " = " + JSON.stringify(last.after.value) : "";
  }
  // Every change draws once, on the next frame; a tap on the picture draws at once, so the tap that made it is still
  // known. A control's does not: its change begins before its new value is read, and drawing then puts the old one back.
  const later = () => { if (!drawing) drawing = requestAnimationFrame(() => { drawing = 0; draw(); }); };
  const keyOf = () => "preview:" + state.lesson + ":" + state.language;
  let stop = () => {};
  /** The board laid out as a course page lays it out: composed for this box, the camera the runtime's own. */
  function layOut() {
    const box = $("board"), sections = Object.fromEntries(Object.keys(session.projection.board.nodes).map((id) => [id, session.outline[0].id]));
    view.setRegionLayouts({ __legacy__: { x: 20, y: 20, flow: "teaching", nodeSections: sections, composition: {
      width: box.clientWidth, height: box.clientHeight, mode: "progressive", insets: { top: 12, right: 12, bottom: 12, left: 12 }, readingScale: SCALE,
    } } });
  }
  const frame = () => { layOut(); draw(); };
  function open() {
    stop(); document.body.classList.toggle("tv", state.screen === "tv"); document.documentElement.lang = state.language;
    history.replaceState(null, "", "?" + new URLSearchParams({ lesson: state.lesson, lang: state.language, screen: state.screen }));
    $("lang").value = state.language; $("screen").value = state.screen; $("board").replaceChildren(); $("controls").replaceChildren();
    $("lessons").replaceChildren(...Object.entries(lessons).map(([id, each]) => { const button = document.createElement("button"); button.textContent = each[state.language].title; if (id === state.lesson) button.setAttribute("aria-current", "true"); button.onclick = () => { state.lesson = id; open(); }; return button; }));
    const store = new LocalPlaybackStore(); store.remove(keyOf()); store.removeStudentOperations?.(keyOf()); store.removeStudentTaskProgress?.(keyOf());
    session = new BrowserLessonSession(lessons[state.lesson][state.language].events, store, keyOf(), { reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches });
    view = mountInfiniteBoard($("board")).view; view.setLocale(state.language); view.setAutomaticCameraMinimumScale(SCALE);
    view.setCardTapHandler({ live: (id) => session.studentCardLive(id), tap: (id, tap, input) => { taps += 1; const result = session.tapStudentCard(id, tap, input); draw(); return result; } });
    controls = new ComponentControlsView($("controls"), (id, path, value, event) => { return session.handleStudentParameterInput(id, path, value, event); }, (source, values) => componentControlWords(source, values, state.language));
    const off = session.subscribe(later); const mine = session; stop = () => { mine.pause(); off(); };
    while (!Object.keys(session.projection.board?.nodes ?? {}).length) session.advance();
    layOut(); draw(); setTimeout(frame, 60);
  }
  const go = (index, boundary = "end") => { session.pause(); const beat = beats()[Math.max(0, Math.min(beats().length - 1, index))]; session.seekToBeat(beat.id, boundary); draw(); };
  $("play").onclick = () => (session.isPlaying ? session.pause() : session.play());
  $("back").onclick = () => go((session.projection.status === "completed" ? beats().length : at()) - 1);
  $("next").onclick = () => { if (at() + 1 >= beats().length || at() < 0) { session.pause(); while (session.projection.status !== "completed" && session.advance()); draw(); } else go(at() + 1); };
  $("again").onclick = () => { session.reset(); session.play(); };
  $("lang").onchange = (event) => { state.language = event.target.value; open(); }; $("screen").onchange = (event) => { state.screen = event.target.value; open(); };
  addEventListener("resize", frame);
  Object.assign(window, { preview: { get session() { return session; }, get view() { return view; }, state, open, go, draw, get taps() { return taps; } } });
  open();
`;

export async function previewServer() {
  const bundle = await build({
    stdin: { contents: CLIENT, resolveDir: root, loader: "ts" }, bundle: true, format: "esm", platform: "browser", target: "es2022", write: false, outdir: "/out",
    loader: { ".woff2": "dataurl", ".woff": "dataurl", ".ttf": "dataurl", ".svg": "text" },
  });
  const file = (end) => bundle.outputFiles.find((each) => each.path.endsWith(end))?.contents ?? "";
  const lessons = JSON.stringify(Object.fromEntries(Object.entries(PREVIEW_LESSONS).map(([id, each]) => [id, Object.fromEntries([["zh-CN", "zh"], ["en-US", "en"]].map(([language, key]) => [language, {
    title: each.title[key], says: each.beats.map((one) => one.say[key]), hints: each.tasks.map((one) => one.hint[key]), events: previewLesson(id, language),
  }]))])));
  const served = { "/": ["text/html", PAGE], "/preview.js": ["text/javascript", file(".js")], "/preview.css": ["text/css", file(".css")], "/lessons.json": ["application/json", lessons] };
  return createServer((request, response) => {
    const found = served[new URL(request.url ?? "/", "http://localhost").pathname];
    response.writeHead(found ? 200 : 404, { "content-type": `${found?.[0] ?? "text/plain"}; charset=utf-8`, "cache-control": "no-store" });
    response.end(found?.[1] ?? "Not found");
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.OLL_PREVIEW_PORT ?? 4187);
  (await previewServer()).listen(port, "127.0.0.1", () => console.log(`teaching instruments preview: http://127.0.0.1:${port}/`));
}
