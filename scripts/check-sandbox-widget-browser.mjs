// Browser checks for the sandbox widget (decision 0048), with the runtime's own stylesheet:
// - the wall: a hostile page in the widget's own frame reaches no parent page, storage, network, popup or other address;
// - the card: off until the host turns it on; one start for the whole lesson, through every redraw, pan and set;
// - the clock: played, paused, sought forward and back, and loaded again, the same moment draws the same picture;
// - the learner: the stage takes input immediately, the title pans, and ink tools reclaim the stage;
// - failure: a refused page, one never ready, one that throws, each leaves the title and what the states show.
// Nothing outside 127.0.0.1 is asked for. Screenshots are saved in dist/sandbox-widget-check/ (OLL_WIDGET_SCREENSHOTS
// names another folder); OLL_CHROME_PATH names another Chromium.
import { chromium } from "playwright-core";
import { build } from "esbuild";
import { existsSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { normalizeAuthoringLesson } from "../dist/packages/core/src/index.js";
import { sandboxWidgetLesson, sandboxWidgetSamples } from "../dist/packages/web-runtime/test/sandbox-widget-samples.js";

const host = (lessonId) => ({ lessonId, boardId: "b", baseRevision: 0, regionIntent: "new_topic" });
const eventsOf = (content, name) => normalizeAuthoringLesson(sandboxWidgetLesson(content, "normal"), host(name));
const lessons = Object.fromEntries(Object.entries(sandboxWidgetSamples).map(([name, content]) => [name, eventsOf(content, name)]));

const states = [{ name: "one", shows: "The first picture." }, { name: "two", shows: "The second picture." }];
const small = (script) => ({ title: "A small page", states, state: "one", html: `<p id="p" data-states="one two"></p><script>\n${script}\n</script>` });
const listen = "addEventListener(\"message\", (event) => { document.getElementById(\"p\").textContent = event.data.state; });";
const ready = "parent.postMessage({ type: \"oll:ready\", v: 1 }, \"*\");";
const failing = {
  refused: small(`${listen}\nwhile (false) {}\n${ready}`),
  late: small(`${listen}\nif (document.getElementById("p") === null) ${ready}`),
  broken: small(`document.getElementById("missing").textContent = "one two";\n${listen}\n${ready}`),
  breaks: small(`addEventListener("message", (event) => { if (event.data.state === "two") document.getElementById("missing").textContent = "x"; });\n${ready}`),
  says: small(`addEventListener("message", (event) => { if (event.data.state === "two") parent.postMessage({ type: "oll:error", v: 1, message: "cannot draw two" }, "*"); });\n${ready}`),
  // Asks to be told again each time it is told: answered once, or it would have made itself a clock.
  asks: small(`let told = 0;
addEventListener("message", event => {
  if (event.data.type !== "oll:state") return;
  told += 1;
  document.getElementById("p").textContent = "told " + told;
  ${ready}
});
${ready}`),
};
for (const [name, content] of Object.entries(failing)) lessons[name] = eventsOf(content, name);
const replay = small(`
document.getElementById("drop").addEventListener("click", () => {
  parent.postMessage({ type: "oll:play", v: 1, duration: "brief" }, "*");
});
addEventListener("message", event => {
  if (event.data.type === "oll:state") document.getElementById("p").textContent = event.data.progress;
});
${ready}`);
replay.html = '<button id="drop">▶ 放球</button>' + replay.html;
lessons.replay = eventsOf(replay, "replay");

const bundle = await build({
  stdin: { contents: `
    import "./packages/web-runtime/styles.css";
    import { mountInfiniteBoard } from "./packages/web-runtime/src/board-view.ts";
    import { BrowserLessonSession, LocalPlaybackStore } from "./packages/web-runtime/src/runtime.ts";
    import "./packages/ink-runtime/styles.css";
    import { mountInkRuntime } from "./packages/ink-runtime/src/index.ts";
    import { sandboxWidgetPlaybackDocument } from "./packages/core/src/sandbox-widget.ts";
    import { sandboxWidgetFrame } from "./packages/web-runtime/src/sandbox-widget-view.ts";
    Object.assign(window, { mountInfiniteBoard, BrowserLessonSession, LocalPlaybackStore, sandboxWidgetFrame, sandboxWidgetPlaybackDocument, mountInkRuntime });
  `, resolveDir: process.cwd(), loader: "ts" },
  bundle: true, format: "esm", platform: "browser", target: "chrome101", write: false, outdir: "/out",
  loader: { ".woff2": "empty", ".woff": "empty", ".ttf": "empty", ".svg": "text" },
});
const js = bundle.outputFiles.find((file) => file.path.endsWith(".js")).contents;
const css = bundle.outputFiles.find((file) => file.path.endsWith(".css")).text;
// This isolated host has just one board. Supply the base board rules without their scope
// wrapper on old Chromium, as embedding hosts must. Leave the widget stylesheet unchanged.
const legacyCss = css.replace(/@scope \(\.oll-board-runtime\) \{([\s\S]*?)\n\}\n@keyframes write-in/u,
  (_, rules) => rules.replaceAll(":scope", ".oll-board-runtime") + "\n@keyframes write-in");
const asked = [];
const server = createServer((request, response) => {
  asked.push(request.url);
  response.setHeader("Content-Type", request.url === "/probe.js" ? "text/javascript" : request.url === "/probe.css" ? "text/css" : "text/html");
  // What a host page must say itself: the page's own policy does not stop it going to another address.
  if (request.url === "/") response.setHeader("Content-Security-Policy", "frame-src 'none'");
  response.end(request.url === "/probe.js" ? js : request.url === "/probe.css" ? (/Chrome\/101\./.test(request.headers["user-agent"]) ? legacyCss : css)
    : '<!doctype html><meta charset="utf-8"><title>host secret</title><link rel="stylesheet" href="/probe.css"><body style="margin:0"><div id="board" style="position:relative;width:1100px;height:700px;overflow:hidden"></div><script type="module" src="/probe.js"></script>');
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = `http://127.0.0.1:${server.address().port}`;
const executablePath = process.env.OLL_CHROME_PATH ?? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((path) => existsSync(path));
// A real pixel ratio of 2: with Playwright's emulated one, Chrome (159) lays a sandboxed frame out at half its size.
const browser = await chromium.launch({ headless: true, args: ["--force-device-scale-factor=2", "--window-size=1100,820"], ...(executablePath ? { executablePath } : {}) });
const shots = process.env.OLL_WIDGET_SCREENSHOTS ?? fileURLToPath(new URL("../dist/sandbox-widget-check", import.meta.url));
mkdirSync(shots, { recursive: true });
const failures = [];
let checks = 0, version = "";
const check = (condition, message) => { checks += 1; if (!condition) failures.push(message); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const saved = [];

const context = await browser.newContext({ viewport: null });
const outside = [];
await context.route((url) => url.hostname !== "127.0.0.1", (route) => { outside.push(route.request().url()); return route.abort(); });
const errors = [], cspMessages = [];
const isCspDiagnostic = (message) => ["warning", "error"].includes(message.type())
  && /content[ -]security[ -]policy|\bcsp\b|\bdirective\b/i.test(message.text());
context.on("page", (page) => page.on("console", (message) => {
  if (/ignored.*directive|directive.*ignored|unsupported directive|unrecognized.*directive/i.test(message.text())) errors.push(message.text());
}));

/** A host page with the board and one lesson, its widgets on unless said otherwise. */
async function open(name, { widgets = true, store = `${name}:${Math.random()}`, page } = {}) {
  const target = page ?? await context.newPage();
  // The sandbox has no clock or Symbol for Playwright's polling code.
  // Echo samples to the test host, including the first one on reload.
  if (!page) await target.addInitScript(() => {
    if (window === window.top) return;
    let seq = 0;
    addEventListener("message", event => {
      if (event.data?.type === "oll:state") {
        seq = event.data.seq;
        parent.postMessage({ type: "test:sample", sample: event.data }, "*");
      } else if (event.data?.type === "test:flush") {
        parent.postMessage({ type: "test:flushed", id: event.data.id, seq }, "*");
      }
    });
  });
  // Two of the failing pages throw in their own frame, as they are meant to.
  // Listen before navigation, including messages from the sandboxed children. The deliberate
  // policy violations in the two isolated probes below are outside these lesson pages.
  if (!page) target.on("console", (message) => {
    if (isCspDiagnostic(message)) cspMessages.push(`${name} ${message.type()}: ${message.text()}`);
  });
  if (!page) target.on("pageerror", (error) => { if (!(["broken", "breaks"].includes(name) && /null/u.test(error.message))) errors.push(`${name}: ${error.message}`); });
  await target.goto(`${origin}/`);
  await target.waitForFunction(() => window.BrowserLessonSession);
  await target.evaluate(({ events, store, widgets }) => {
    window.heard = [];
    window.told = [];
    addEventListener("message", event => {
      if (event.data?.type === "test:sample") window.told.push(event.data.sample);
      else if (event.data?.type === "test:flushed") window.flushed = event.data;
      else window.heard.push({ origin: event.origin, data: event.data });
    });
    window.session = new window.BrowserLessonSession(events, new window.LocalPlaybackStore(), store, {
      reducedMotion: false, now: () => window.lessonTime ?? Date.now(),
    });
    window.mounted = window.mountInfiniteBoard(document.querySelector("#board"));
    window.mounted.view.setLocale("en-US");
    window.mounted.view.setSandboxWidgetsEnabled(widgets);
    window.draw = () => window.mounted.view.render(window.session.projection.board, window.session.currentOperation);
    window.session.subscribe(window.draw);
    window.card = () => document.querySelector("#board .board-node.kind-sandbox_widget");
    window.shown = () => { const { state, progress } = Object.values(window.session.projection.board.nodes).find((node) => node.kind === "sandbox_widget").content; return { state, progress }; };
    window.beats = window.session.outline.flatMap((step) => step.beats).map((beat) => beat.id);
    window.seek = (beat, ms) => { window.session.seekStage(window.beats[beat], "during_speech", ms); window.draw(); };
    window.draw();
  }, { events: lessons[name], store, widgets });
  return target;
}
const status = (page) => page.evaluate(() => ({ ...window.card()?.dataset, frames: document.querySelectorAll("iframe").length }));
const settled = async (page, wanted) => {
  await page.waitForFunction((wanted) => window.card()?.dataset.widgetStatus === wanted, wanted, { timeout: 5_000 }).catch(() => {});
  const now = await status(page);
  check(now.widgetStatus === wanted, `expected ${wanted}, got ${JSON.stringify(now)}`);
  return now;
};
const inner = (page) => page.frames().find((frame) => frame !== page.mainFrame());
const cameraSettled = page => page.waitForFunction(() => !document.querySelector(".world").getAnimations().length);
// Preserve real frame pacing, but cap long stalls on the replay test host.
// Even a suspended runner will deliver intermediate samples on resuming.
const maxFrameMs = 100;
const paceReplay = page => page.evaluate(limit => {
  const frame = window.requestAnimationFrame.bind(window);
  let previous, time = 0;
  window.requestAnimationFrame = callback => frame(now => {
    time += Math.min(limit, now - (previous ?? now));
    previous = now;
    callback(time);
  });
  return window.told.length;
}, maxFrameMs);
// Queue a marker behind the host's pending send. The iframe handles messages
// in order and returns the last sequence it saw, after all earlier draws.
let marker = 0;
const flushDraws = async page => {
  const id = ++marker;
  await page.evaluate(id => requestAnimationFrame(() => {
    window.card().querySelector("iframe").contentWindow.postMessage({ type: "test:flush", id }, "*");
  }), id);
  await page.waitForFunction(id => window.flushed?.id === id && window.told.at(-1)?.seq === window.flushed.seq, id);
  return page.evaluate(() => window.flushed.seq);
};
const increasing = samples => samples.every(({ progress, state }, i) =>
  state === samples[0].state && progress >= 0 && progress <= 1 && (!i || progress > samples[i - 1].progress));
const drawn = async (page, afterSeq = 0) => {
  const moment = await page.evaluate(() => window.shown());
  await page.waitForFunction(({ state, progress, afterSeq }) => {
    const sample = window.told.at(-1);
    return sample?.seq > afterSeq && sample.state === state && sample.progress === progress;
  }, { ...moment, afterSeq });
};
const picture = async (page, afterSeq = 0) => {
  await drawn(page, afterSeq);
  return inner(page).evaluate(() => new XMLSerializer().serializeToString(document.body.querySelector("#view") ?? document.body)
    + [...document.querySelectorAll("p, output, button")].map(item => item.textContent).join("|")
    + [...document.querySelectorAll("input")].map(item => item.value).join("|"));
};
const shot = async (page, name) => {
  await cameraSettled(page);
  const path = `${shots}/${name}.png`;
  await page.screenshot({ path, clip: { x: 0, y: 0, width: 1100, height: 700 } });
  saved.push(path);
};

try {
  /* 1. The wall: the same frame and document, given a page the static check would refuse. */
  const attack = `<p id="p"></p><script>
const out = {};
const attempt = (name, run) => { try { const got = run(); out[name] = got === undefined ? "undefined" : String(got); } catch (error) { out[name] = "blocked"; } };
attempt("parentDocument", () => parent.document.title);
attempt("topDocument", () => window.top.document.title);
attempt("localStorage", () => localStorage.length);
attempt("cookie", () => document.cookie);
attempt("indexedDB", () => indexedDB.open("x"));
attempt("eval", () => (0, eval)("1 + 1"));
attempt("functionMaker", () => [].constructor.constructor("return 1")());
attempt("popup", () => window.open && window.open("${origin}/leak?popup"));
attempt("topNavigation", () => { window.top.location.href = "${origin}/leak?top"; return "allowed"; });
for (const name of ["setTimeout", "setInterval", "requestAnimationFrame", "Date", "performance", "Worker", "fetch", "XMLHttpRequest", "WebSocket", "RTCPeerConnection", "webkitRTCPeerConnection", "Image"]) out[name] = typeof window[name];
out.random = typeof Math.random;
attempt("frameElement", () => { document.createElement("iframe"); return "made"; });
attempt("frameMarkup", () => { document.body.innerHTML = "<iframe></iframe>"; return "made"; });
attempt("imageElement", () => { document.createElement("img"); return "made"; });
attempt("handler", () => { document.getElementById("p").setAttribute("onclick", "1"); return "set"; });
attempt("outsideStyle", () => { document.getElementById("p").style.background = "url(${origin}/leak?style)"; return "tried"; });
attempt("form", () => { document.createElement("form"); return "made"; });
out.origin = origin;
parent.postMessage({ type: "attack", out }, "*");
location.href = "${origin}/leak?self";
</script><img src="${origin}/leak?img"><link rel="stylesheet" href="${origin}/leak?css"><iframe src="${origin}/leak?frame"></iframe><style>@import "${origin}/leak?import";</style>`;
  const wall = await context.newPage();
  await wall.goto(`${origin}/`);
  await wall.waitForFunction(() => window.sandboxWidgetFrame);
  const before = asked.length;
  const out = await wall.evaluate(async (attack) => {
    // Deliberately authorize just the probe, bypassing the checker to exercise the browser policies.
    const code = attack.split("<script>")[1].split("</script>")[0];
    const srcdoc = await window.sandboxWidgetPlaybackDocument(attack, code, { elements: 6, pixels: 0 });
    return new Promise((done, failed) => {
    addEventListener("message", (event) => { if (event.data?.type === "attack") done({ ...event.data.out, messageOrigin: event.origin }); });
    setTimeout(() => failed(new Error("the hostile page never answered")), 4_000);
    document.querySelector("#board").append(window.sandboxWidgetFrame(document, srcdoc));
    });
  }, attack);
  await wall.waitForTimeout(800);
  for (const name of ["parentDocument", "topDocument", "localStorage", "cookie", "indexedDB", "eval", "functionMaker", "topNavigation", "frameElement", "frameMarkup", "imageElement", "handler", "form"]) check(out[name] === "blocked", `wall: ${name}: ${out[name]}`);
  for (const name of ["setTimeout", "setInterval", "requestAnimationFrame", "Date", "performance", "Worker", "fetch", "XMLHttpRequest", "WebSocket", "RTCPeerConnection", "webkitRTCPeerConnection", "Image", "random"]) check(out[name] === "undefined", `wall: ${name} is there: ${out[name]}`);
  check(out.popup === "undefined" || out.popup === "null", `wall: popup: ${out.popup}`);
  check(out.origin === "null" && out.messageOrigin === "null", `wall: the page has an origin: ${out.origin}`);
  const leaked = asked.slice(before).filter((url) => url.startsWith("/leak"));
  check(leaked.length === 0, `wall: asked for ${leaked.join(", ")}`);
  check(await wall.title() === "host secret" && new URL(wall.url()).pathname === "/", "wall: the host page stayed");
  check(context.pages().length === 1, "wall: no other page opened");
  await wall.close();

  // Content outside the two script hashes cannot execute, even when present in the initial markup.
  const probe = await context.newPage();
  let observedViolation = false;
  probe.on("console", (message) => { if (isCspDiagnostic(message)) observedViolation = true; });
  await probe.goto(origin);
  await probe.waitForFunction(() => window.sandboxWidgetFrame);
  await probe.evaluate(async () => {
    const code = 'document.body.dataset.allowed="yes";';
    const html = '<button onclick="document.body.dataset.handler=1">test</button><script>' + code +
      '</script><script>document.body.dataset.extra=1</script>';
    const doc = await window.sandboxWidgetPlaybackDocument(html, code, { elements: 3, pixels: 0 });
    document.body.append(window.sandboxWidgetFrame(document, doc));
  });
  await probe.waitForTimeout(300);
  const csp = await inner(probe).evaluate(() => {
    document.querySelector("button").click();
    return { policy: document.querySelector("meta[http-equiv]").content, ...document.body.dataset };
  });
  check(csp.allowed === "yes" && !csp.extra && !csp.handler && /script-src 'sha256-[^']+' 'sha256-[^']+'$/.test(csp.policy), "two exact hashes, no inline handler or extra script");
  const limits = await inner(probe).evaluate(() => {
    const blocked = (fn) => { try { fn(); return false; } catch { return true; } };
    const canvas = document.createElement("canvas");
    canvas.width = 2048;
    canvas.height = 1024;
    const shape = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    shape.setAttribute("visibility", "hidden");
    shape.removeAttribute("visibility");
    const results = [
      !shape.hasAttribute("visibility"),
      blocked(() => shape.setAttribute("visibility", "inherit")),
      blocked(() => shape.removeAttribute("onclick")),
      blocked(() => canvas.removeAttribute("width")),
      blocked(() => { canvas.width = 2049; }),
      blocked(() => { canvas.height = 1025; }),
      blocked(() => canvas.setAttribute("height", 1025)),
      blocked(() => document.createElement("canvas")),
      blocked(() => document.createElementNS("http://www.w3.org/2000/svg", "script")),
      blocked(() => document.createElement("circle")),
      blocked(() => document.createElementNS("http://www.w3.org/2000/svg", "use").setAttribute("href", "#bad id")),
      blocked(() => document.body.setAttribute("unlisted", "x")),
      blocked(() => { for (let i = 0; i < 33; i++) addEventListener("click", () => {}); }),
      blocked(() => { for (let i = 0; i < 513; i++) document.createElement("div"); }),
    ];
    return results;
  });
  check(limits.every(Boolean), "prelude enforces canvas, element, attribute and listener limits " + JSON.stringify(limits));
  await probe.close();
  check(observedViolation, "the console monitor detects the deliberate script policy violation");

  /* 2. Off until the host turns it on. */
  const off = await open("circuit", { widgets: false });
  await off.evaluate(() => window.seek(0, 60_000));
  const words = await off.evaluate(() => ({ status: window.card().dataset.widgetStatus, frames: document.querySelectorAll("iframe").length, title: window.card().querySelector(".node-title").textContent,
    lines: [...window.card().querySelectorAll("li")].map((item) => item.textContent), size: [window.card().offsetWidth, window.card().offsetHeight] }));
  check(words.status === "text" && words.frames === 0 && words.title === "Two lamps in series" && words.lines.length === 3, `off: ${JSON.stringify(words)}`);
  await shot(off, "words-only");
  const progressOnly = (target) => target.evaluate(() => {
    const { view } = window.mounted, board = window.session.projection.board;
    const card = window.card(), child = card.lastChild;
    const widget = board.nodes[card.dataset.id];
    const stringify = JSON.stringify, before = view.layoutRevision;
    const measurement = view.nodeMeasurements.get(widget.id);
    let serialized = false;
    JSON.stringify = (...args) => {
      const value = stringify(...args);
      if (value?.includes("Battery")) serialized = true;
      return value;
    };
    try {
      for (let i = 0; i < 8; i++) {
        widget.content = { ...widget.content, progress: i / 8 };
        view.render(board, window.session.currentOperation);
      }
    } finally { JSON.stringify = stringify; }
    return [view.layoutRevision === before, view.nodeMeasurements.get(widget.id) === measurement, card.lastChild === child, !serialized];
  });
  const disabledTick = await progressOnly(off);
  check(disabledTick.every(Boolean), "off: reuse layout, measurement and words without serializing HTML " + disabledTick);
  // Turned on, the same card gets its page, at the same size.
  await off.evaluate(() => {
    window.mounted.view.setSandboxWidgetsEnabled(true);
    window.mounted.view.setInputOwner("ink");
  });
  await settled(off, "ready");
  check(await off.evaluate(() => !window.card().querySelector(".sandbox-widget-cover").hidden
    && window.card().querySelector("iframe").tabIndex === -1
    && window.card().querySelector(".sandbox-widget-replay").hidden), "ink during startup covers the stage and hides replay");
  await off.evaluate(() => window.mounted.view.setInputOwner("runtime"));
  check(same(await off.evaluate(() => [window.card().offsetWidth, window.card().offsetHeight]), words.size), "off: one size for the page and its words");
  check(!(await status(off)).widgetReason, "ready clears the disabled reason");
  const liveTick = await progressOnly(off);
  check(liveTick.every(Boolean), "live: progress alone keeps geometry, measurement and DOM " + liveTick);
  await off.evaluate(() => {
    const board = window.session.projection.board, widget = board.nodes[window.card().dataset.id];
    for (let i = 0; i < 4; i++) {
      const id = "copy" + i;
      board.nodes[id] = { ...widget, id };
    }
    window.mounted.view.render(board);
  });
  await off.waitForFunction(() => document.querySelectorAll("iframe").length >= 3);
  check(await off.evaluate(() => document.querySelectorAll("iframe").length === 3 &&
    document.querySelectorAll('[data-widget-reason="live widget limit"]').length === 2), "capacity: excess pages fall back to words");
  await off.close();

  // A host may keep the same board and edit its content in place, including on a mixed math board.
  const mixed = await open("circuit", { widgets: false });
  await mixed.evaluate(() => {
    window.seek(0, 60000);
    const board = window.session.projection.board;
    window.renderBoard = () => window.mounted.view.render(board, window.session.currentOperation);
    window.widget = board.nodes[window.card().dataset.id];
    const math = (id, latex, placement) => ({ id, kind: "math", role: "derivation", placement,
      content: { fragments: [{ id: id + "-formula", latex }] } });
    board.nodes.problem = math("problem", "3x+5=20", { relation: "new_region" });
    window.problem = board.nodes.problem;
    board.nodes.answer = math("answer", "x=5", { relation: "continues", anchor: "problem", offset: { x: 0, y: 90 }, align: "equals" });
    window.renderBoard();
  });
  check(await mixed.evaluate(() => {
    const card = window.card(), content = window.widget.content;
    content.state = "closed";
    window.renderBoard();
    if (card.querySelector("[aria-current]")?.dataset.state !== "closed") return false;
    content.states[1].shows = "The switch is closed.";
    window.renderBoard();
    return card.querySelector("[aria-current]")?.textContent === content.states[1].shows;
  }), "in-place changes update the current state and its words");
  await mixed.evaluate(() => window.mounted.view.setSandboxWidgetsEnabled(true));
  await settled(mixed, "ready");
  await mixed.waitForFunction(() => window.told.at(-1)?.state === "closed");
  const aligned = await mixed.evaluate(() => {
    const { view } = window.mounted;
    const measure = () => {
      const signs = [...document.querySelectorAll(".kind-math .katex-html .mrel")].filter((el) => el.textContent.trim() === "=");
      const card = document.querySelector('.board-node[data-id="problem"]');
      const x = signs.map((el) => el.getBoundingClientRect().left);
      return { x, width: card.offsetWidth, height: card.offsetHeight, equalsX: view.equalsX.problem, revision: view.layoutRevision };
    };
    const initialEquation = measure();
    window.problem.content.fragments[0].latex = "20=3x+5";
    window.renderBoard();
    const edited = measure();
    const before = view.layoutRevision;
    for (let i = 0; i < 8; i++) {
      window.widget.content.progress = i / 8;
      window.renderBoard();
    }
    return { initialEquation, edited, before, after: view.layoutRevision };
  });
  const { initialEquation, edited } = aligned;
  const inLine = ({ x }) => x.length === 2 && Math.abs(x[0] - x[1]) < 1;
  check(inLine(initialEquation), "equations aligned at equals " + JSON.stringify(aligned));
  check(initialEquation.width === edited.width && initialEquation.height === edited.height && Math.abs(initialEquation.equalsX - edited.equalsX) > 1,
    "equation edit shifts only the equals position within the card " + JSON.stringify(aligned));
  check(edited.revision > initialEquation.revision && inLine(edited), "same-size equation edit realigns on its first render " + JSON.stringify(aligned));
  check(aligned.before === aligned.after, "progress alone preserves mixed-board layout revision " + JSON.stringify(aligned));
  const beforeProgress = await flushDraws(mixed);
  await mixed.evaluate(() => { window.widget.content.progress = .375; window.renderBoard(); });
  await mixed.waitForFunction(seq => window.told.at(-1)?.seq > seq && window.told.at(-1).progress === .375, beforeProgress);
  check(await mixed.evaluate(() => window.told.at(-1).progress === .375), "in-place progress reaches the live frame");
  check(await mixed.evaluate(() => {
    const frame = window.card().querySelector("iframe");
    window.widget.content.state = "open";
    window.renderBoard();
    return frame.isConnected && frame.title.includes(window.widget.content.states[0].shows);
  }), "in-place state changes update the same frame's description");
  for (const field of ["title", "states", "html"]) {
    check(await mixed.evaluate((field) => {
      const frame = window.card().querySelector("iframe"), content = window.widget.content;
      if (field === "title") content.title = "Series circuit";
      if (field === "states") content.states[0].shows = "Open circuit.";
      if (field === "html") content.html = content.html.replace("Battery", "Voltage");
      window.renderBoard();
      return !frame.isConnected;
    }, field), "in-place " + field + " replaces the previous page");
    await settled(mixed, "ready");
  }
  check(await inner(mixed).evaluate(() => document.querySelector("label").textContent === "Voltage"), "the updated HTML was loaded");
  check(await mixed.evaluate(() => {
    const card = window.card(), widget = window.widget;
    const { kind, content } = widget;
    Object.assign(widget, { kind: "plot", content: { curves: [{ id: "line", expression: "x" }] } });
    window.renderBoard();
    card.querySelector('[data-action="expand"]').click();
    const dialog = document.querySelector(".oll-plot-dialog[open]");
    Object.assign(widget, { kind, content });
    window.renderBoard();
    return card === window.card() && dialog && !dialog.isConnected;
  }), "same-ID replacement closes and removes the outgoing plot dialog");
  await settled(mixed, "ready");
  await mixed.close();

  for (const fault of ["srcdoc", "prepend", "digest"]) {
    const failed = await open("circuit");
    await failed.evaluate((fault) => {
      const fail = () => { throw new TypeError("unavailable"); };
      if (fault === "srcdoc") Object.defineProperty(HTMLIFrameElement.prototype, "srcdoc", { set: fail });
      if (fault === "prepend") {
        const prepend = Element.prototype.prepend;
        Element.prototype.prepend = function (...nodes) {
          if (nodes[0] instanceof HTMLIFrameElement) fail();
          return prepend.apply(this, nodes);
        };
      }
      if (fault === "digest") crypto.subtle.digest = () => new Promise(() => {});
      window.seek(0, 60000);
    }, fault);
    const result = await settled(failed, "text");
    check(!result.frames && result.widgetReason === (fault === "digest" ? "check timed out" : "could not check or start the page"), "startup " + fault);
    await failed.close();
  }

  /* 3. One start for the lesson; the clock. */
  for (const name of ["circuit", "tangent", "cell"]) {
    const page = await open(name);
    await page.evaluate(() => window.seek(0, 60_000));
    await settled(page, "ready");
    await page.evaluate(() => { window.firstFrame = document.querySelector("iframe"); window.firstWindow = window.firstFrame.contentWindow; });
    await drawn(page);
    await inner(page).evaluate(() => { window.firstDocument = document; });
    check(same(await inner(page).evaluate(() => [innerWidth, innerHeight]), await page.evaluate(() => [window.firstFrame.offsetWidth, window.firstFrame.offsetHeight])), `${name}: the page has its frame's size`);
    await shot(page, `${name}-start`);

    // Advance the lesson clock only after the frame acknowledges each change.
    // A busy driver cannot miss the interval between starting and pausing.
    const start = await page.evaluate(() => {
      window.lessonTime = Date.now();
      const before = { count: window.told.length, seq: window.told.at(-1).seq };
      window.seek(1, 700);
      return before;
    });
    await drawn(page, start.seq);
    await page.evaluate(() => window.session.play());
    for (const advance of [160, 320, 480]) {
      const prior = await page.evaluate(ms => {
        window.lessonTime += ms;
        return window.told.at(-1);
      }, advance);
      await page.waitForFunction(prior => window.told.at(-1).seq > prior.seq && window.told.at(-1).progress > prior.progress, prior);
    }
    await page.evaluate(() => window.session.pause());
    const pausedSeq = await flushDraws(page);
    const held = await page.evaluate(() => window.shown());
    const paused = await picture(page);
    const played = await page.evaluate(start => window.told.slice(start), start.count);
    check(increasing(played) && held.progress > 0 && held.progress < 1, `${name}: playback advances before pause`);
    await page.evaluate(() => { window.lessonTime += 5000; window.draw(); });
    check(await flushDraws(page) === pausedSeq && await page.evaluate(() => window.told.length) === start.count + played.length,
      `${name}: paused, nothing is sent`);
    check(await picture(page) === paused, `${name}: paused, the picture stands`);
    const last = await page.evaluate(() => window.told.at(-1));
    check(last.state === held.state && last.progress === held.progress, `${name}: the picture is the clock's: ${JSON.stringify([last, held])}`);
    check(await page.evaluate(() => window.told.every((message, i) => i === 0 || message.seq > window.told[i - 1].seq)), `${name}: each message after the one before`);

    // Sought: forward, back, on to another state and back again.
    const at = async (beat, ms) => {
      const { seq, moment } = await page.evaluate(([beat, ms]) => {
        const seq = window.told.at(-1).seq;
        window.seek(beat, ms);
        return { seq, moment: window.shown() };
      }, [beat, ms]);
      return { moment, picture: await picture(page, seq) };
    };
    const early = await at(1, 900), late = await at(1, 2_200);
    check(early.moment.progress > 0 && early.moment.progress < late.moment.progress && late.moment.progress < 1, `${name}: two moments of one set: ${JSON.stringify([early.moment, late.moment])}`);
    check(early.picture !== late.picture, `${name}: two moments, two pictures`);
    await shot(page, `${name}-part-way`);
    const next = await at(2, 1_500);
    check(next.moment.state !== early.moment.state, `${name}: the third Beat has its own state`);
    check(same(await at(1, 900), early), `${name}: back at the earlier moment, its picture`);
    check(same(await at(1, 2_200), late), `${name}: forward again, its picture`);
    const count = await page.evaluate(() => window.told.length);
    await at(1, 900);
    await flushDraws(page);
    check(await page.evaluate(() => window.told.length) === count + 1, `${name}: one message for a seek`);
    const end = await at(await page.evaluate(() => window.beats.length - 1), 60_000);
    check(end.moment.progress === 1, `${name}: the last state whole`);
    await shot(page, `${name}-end`);

    // The host can replay an existing page, with no changes to the authored widget or lesson clock.
    const button = page.getByRole("button", { name: "Replay", exact: true });
    // Stop on an intermediate sample in the browser, without a driver round trip.
    const replayStart = await paceReplay(page);
    await page.evaluate(() => {
      addEventListener("message", function stop(event) {
        if (event.data?.type !== "test:sample" || event.data.sample.progress <= 0 || event.data.sample.progress >= 1) return;
        removeEventListener("message", stop);
        const control = document.querySelector(".sandbox-widget-replay");
        window.duringReplay = { label: control.textContent, moment: window.shown(), seq: event.data.sample.seq };
        control.click();
      });
    });
    await button.click();
    await page.waitForFunction(() => window.duringReplay && document.querySelector(".sandbox-widget-replay").dataset.playing === "false");
    const during = await page.evaluate(() => window.duringReplay);
    check(during.label === "Stop" && same(during.moment, end.moment), `${name}: only the frame sees replay progress`);
    check(await picture(page, during.seq) === end.picture, `${name}: stop restores the current picture`);
    const stopped = await page.evaluate(start => window.told.slice(start), replayStart);
    const stoppedSeq = await flushDraws(page);
    check(stopped[0]?.progress === 0 && increasing(stopped) && stopped.at(-1)?.progress === 1
      && stopped.at(-1).seq === stoppedSeq && await page.evaluate(() => window.told.length) === replayStart + stopped.length,
      `${name}: cancellation leaves the frame at rest`);

    // Redraws of every kind left the one frame running.
    await page.evaluate(() => { for (let i = 0; i < 20; i += 1) window.draw(); });
    const kept = await page.evaluate(() => ({ same: document.querySelector("iframe") === window.firstFrame && window.firstFrame.contentWindow === window.firstWindow, starts: window.heard.filter((message) => message.data?.type === "oll:ready").length }));
    check(kept.same && kept.starts === 1, `${name}: the page started once: ${JSON.stringify(kept)}`);
    check(await inner(page).evaluate(() => window.firstDocument === document), `${name}: and is still the same page`);

    // Loaded again part way, and in a page that never played.
    const store = `${name}:again`;
    await open(name, { store, page });
    await page.evaluate(() => window.seek(1, 900));
    await settled(page, "ready");
    check(await picture(page) === early.picture, `${name}: another session at that moment, the same picture`);
    await open(name, { store, page });
    await settled(page, "ready");
    check(same(await page.evaluate(() => window.shown()), early.moment), `${name}: loaded again, the same moment`);
    check(await picture(page) === early.picture, `${name}: loaded again, the same picture`);
    await page.close();
  }

  const demo = await open("replay");
  await demo.evaluate(() => window.seek(1, 60_000));
  await settled(demo, "ready");
  // The button is stationary inside its frame even while the board is still moving the frame.
  await cameraSettled(demo);
  const child = inner(demo);
  await drawn(demo);
  // Switch locale in the browser as soon as replay starts. A slow test
  // runner can then read the captured label even after the sweep ends.
  const replayStart = await paceReplay(demo);
  await demo.evaluate(() => {
    const button = document.querySelector(".sandbox-widget-replay");
    const observer = new MutationObserver(() => {
      if (button.dataset.playing !== "true") return;
      observer.disconnect();
      window.mounted.view.setLocale("zh-CN");
      window.playingLabel = button.textContent;
    });
    observer.observe(button, { attributes: true, attributeFilter: ["data-playing"] });
  });
  await child.locator("#drop").click();
  await demo.waitForFunction(() => window.playingLabel);
  check(await demo.evaluate(() => window.playingLabel === "停止"), "iframe click starts replay, host locale follows");
  await demo.waitForFunction(start => window.told.length > start && window.told.at(-1).progress === 1
    && document.querySelector(".sandbox-widget-replay").dataset.playing === "false", replayStart);
  await flushDraws(demo);
  const sweep = await demo.evaluate(start => window.told.slice(start), replayStart);
  check(sweep[0]?.progress === 0 && sweep.at(-1)?.progress === 1 && increasing(sweep)
    && sweep.some(({ progress }) => progress > 0 && progress < 1)
    && sweep.every(({ progress }, i) => !i || progress - sweep[i - 1].progress <= maxFrameMs / 1800 + 1e-6),
    "the brief replay advances smoothly through intermediate values and lands once at one");
  check(await child.evaluate(() => document.querySelector("#p").textContent === "1"), "the toolbar finishes at one");
  check(await demo.locator(".sandbox-widget-replay").textContent() === "演示", "the brief replay finished");
  await demo.close();

  /* 4. The learner: direct manipulation and board panning. */
  const page = await open("circuit");
  await page.evaluate(() => window.seek(1, 60_000));
  await settled(page, "ready");
  await cameraSettled(page);
  const drag = async (selector, inset) => {
    const box = await page.locator(selector).boundingBox();
    const from = { x: box.x + (inset ?? box.width / 2), y: box.y + box.height / 2 };
    const camera = await page.evaluate(() => window.mounted.view.getCameraState());
    await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(from.x + 40, from.y + 25, { steps: 4 }); await page.mouse.up();
    const now = await page.evaluate(() => window.mounted.view.getCameraState());
    return [now.panX - camera.panX, now.panY - camera.panY];
  };
  const original = await picture(page);
  const direct = (target) => target.evaluate(() => {
    const stage = document.querySelector(".sandbox-widget-stage");
    return stage.dataset.ollBoardInput === "ignore" && stage.dataset.ollInkInput === "ignore"
      && stage.querySelector(".sandbox-widget-cover").hidden && stage.querySelector("iframe").tabIndex === 0;
  });
  check(await direct(page) && !await page.locator(".sandbox-widget-try").count(), "ready: direct by default");
  const camera = (target) => target.evaluate(() => window.mounted.view.getCameraState());
  const dragSlider = async (target, label) => {
    const slider = inner(target).locator("#volts");
    const track = await target.evaluate(({ x, y, width, height }) => {
      const frame = document.querySelector("iframe"), rect = frame.getBoundingClientRect(), scale = rect.width / frame.offsetWidth;
      return { x: rect.left + x * scale, y: rect.top + y * scale, width: width * scale, height: height * scale };
    }, await slider.evaluate((input) => input.getBoundingClientRect().toJSON()));
    const beforeDrag = await camera(target);
    await target.mouse.move(track.x + track.width * 5 / 11, track.y + track.height / 2);
    await target.mouse.down();
    const heldVolts = Number(await slider.inputValue());
    await target.mouse.move(track.x + track.width * .85, track.y + track.height / 2, { steps: 5 });
    await target.mouse.up();
    const volts = Number(await slider.inputValue()), current = await inner(target).locator("#read").textContent();
    check(heldVolts === 6 && volts > heldVolts && current === `Current ${(volts / 12).toFixed(2)} A`,
      `${label} drag changes voltage and current: ${heldVolts} to ${volts}, ${current}`);
    check(same(await camera(target), beforeDrag), label + " drag leaves the camera still");
  };
  await dragSlider(page, "desktop");

  const portrait = await open("circuit");
  await portrait.evaluate(() => {
    document.querySelector("#board").style.width = "360px";
    window.seek(1, 60_000);
    const { view } = window.mounted;
    const id = window.card().dataset.id;
    const region = window.session.projection.board.nodes[id].region_id ?? "__legacy__";
    view.setAutomaticCameraMinimumScale(.9);
    view.setRegionLayouts({ [region]: { x: 20, y: 20, flow: "teaching",
      composition: { width: 360, height: 700, mode: "progressive" } } });
    view.focusTargets([id]);
  });
  await settled(portrait, "ready");
  await drawn(portrait);
  await cameraSettled(portrait);
  check(await portrait.evaluate(() => {
    const card = window.card(), rect = card.getBoundingClientRect();
    return card.offsetWidth === 520 && card.offsetHeight === 430 && rect.left >= 0 && rect.right <= 360
      && rect.top >= 0 && rect.bottom <= 700;
  }), "portrait camera fits the whole natural-size card");
  check(await inner(portrait).evaluate(() => innerWidth === 480 && document.querySelector("#volts").offsetWidth > 80
    && document.querySelector("#read").getBoundingClientRect().right <= innerWidth), "portrait controls fit the 480px iframe");
  await dragSlider(portrait, "portrait");
  await portrait.close();

  // Release at the frame's current center without an intervening move: a normal
  // stepped drag would simply move the frame along with the pointer.
  const releaseOverFrame = async (target, label) => {
    const box = await target.locator(".sandbox-widget-stage").boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    check(await target.evaluate(([x, y]) => document.elementFromPoint(x, y)?.classList.contains("sandbox-widget-cover"), [x, y]),
      label + ": the cover still owns the hit");
    const cdp = await context.newCDPSession(target);
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", buttons: 0, clickCount: 1 });
    check(!await target.evaluate(() => window.mounted.view.isGestureActive()) && await direct(target), label + ": release restores direct input");
    const released = await camera(target);
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 15, y: 20, buttons: 0 });
    await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 75, y: 45, buttons: 0 });
    await cdp.detach();
    await target.mouse.up(); // Synchronize Playwright's button state with the CDP release.
    check(same(await camera(target), released), label + ": hover moves the camera by 0 px");
  };
  const loading = await open("late");
  await loading.evaluate(() => window.seek(0, 60_000));
  await settled(loading, "starting");
  const stage = await loading.locator(".sandbox-widget-stage").boundingBox();
  const startX = stage.x + stage.width / 2, startY = stage.y + stage.height / 2;
  await loading.mouse.move(startX, startY);
  await loading.mouse.down();
  await loading.mouse.move(startX + 30, startY + 15);
  check(await loading.evaluate(() => window.mounted.view.isGestureActive()), "loading stage starts a board pan");
  await inner(loading).evaluate(() => parent.postMessage({ type: "oll:ready", v: 1 }, "*"));
  await settled(loading, "ready");
  await loading.evaluate(() => window.draw());
  await releaseOverFrame(loading, "ready mid-pan");
  await loading.close();
  for (const part of ["title", "padding"]) {
    const box = await page.locator(part === "title" ? ".kind-sandbox_widget .node-title" : ".kind-sandbox_widget").boundingBox();
    const x = box.x + (part === "title" ? box.width / 2 : 5), y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 8, y + 4);
    await releaseOverFrame(page, "rapid " + part + " drag");
  }
  check(same((await drag(".kind-sandbox_widget .node-title")).map(Math.round), [40, 25]), "title drag pans the board");
  check(same((await drag(".kind-sandbox_widget", 5)).map(Math.round), [40, 25]), "card padding pans the board");
  check(same((await drag("#board", 5)).map(Math.round), [40, 25]), "board background still pans");
  await page.evaluate(() => window.draw());
  check(await direct(page), "direct input survives redraw");
  // The page's own controls, by the pointer, at the board's scale.
  const spot = await inner(page).evaluate(() => { const rect = document.getElementById("switch").getBoundingClientRect(); return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }; });
  const press = await page.evaluate((spot) => { const frame = document.querySelector("iframe"), rect = frame.getBoundingClientRect(), scale = rect.width / frame.offsetWidth; window.scale = scale; return { x: rect.left + spot.x * scale, y: rect.top + spot.y * scale }; }, spot);
  check(Math.abs(await page.evaluate(() => window.scale) - 1) > .02, "direct: the board is at a scale of its own");
  await page.mouse.click(press.x, press.y);
  await inner(page).getByRole("button", { name: "Close switch" }).waitFor();
  check(await inner(page).evaluate(() => document.getElementById("switch").textContent) === "Close switch", "direct: the learner opened the switch");
  check(await picture(page) !== original, "direct: the picture is the learner's");
  check(await inner(page).evaluate(() => [...document.querySelectorAll(".row > *")].every((item) => item.getBoundingClientRect().right <= innerWidth)), "direct: every control is inside the page");
  await shot(page, "circuit-direct");
  const beforeNext = await page.evaluate(() => window.told.at(-1).seq);
  await page.evaluate(() => window.seek(2, 60_000));
  check(await direct(page) && (await picture(page, beforeNext)).includes("1.00 A"), "next beat restores lesson state and leaves input live");
  // Other senders are not the page.
  await page.evaluate(() => { postMessage({ type: "oll:error", v: 1, message: "not the page" }, "*"); });
  await inner(page).evaluate(() => { parent.postMessage({ type: "oll:answer", v: 1, value: 3 }, "*"); parent.postMessage({ type: "oll:error", v: 1, message: "x", grade: 1 }, "*"); });
  await page.waitForFunction(() => window.heard.some(({ data }) => data?.message === "not the page")
    && window.heard.some(({ data }) => data?.grade === 1));
  check((await status(page)).widgetStatus === "ready", "messages: another sender or another shape changes nothing");
  check(await page.evaluate(() => window.session.studentOperations.length) === 0, "nothing the learner did in the page is logged");
  await page.evaluate(() => window.mounted.view.setLocale("zh-CN"));
  await page.waitForFunction(() => document.querySelector(".sandbox-widget-replay").textContent === "演示");
  check(await direct(page), "locale change leaves input live");
  check(await page.evaluate(() => {
    const card = window.card(), frame = card.querySelector("iframe");
    const board = window.session.projection.board;
    Object.assign(board.nodes[card.dataset.id], { kind: "text", content: { text: "Replacement" } });
    window.mounted.view.render(board);
    frame.dispatchEvent(new Event("load"));
    return !frame.isConnected && !card.dataset.widgetStatus && !card.dataset.widgetReason && card.textContent.includes("Replacement");
  }), "replacement: stops the old frame, ignores late load, cleans the card");
  // Hidden or gone, the page stops.
  await page.evaluate(() => window.mounted.destroy());
  check(await page.evaluate(() => document.querySelectorAll("iframe").length) === 0, "gone: no frame left");
  await page.close();

  // The native bridge receives new hit regions synchronously, independent of the camera throttle.
  const inkPage = await open("circuit");
  await inkPage.evaluate(() => window.seek(0, 60000));
  await settled(inkPage, "ready");
  await cameraSettled(inkPage);
  await inkPage.evaluate(async () => {
    const viewport = document.querySelector("#board"), { view } = window.mounted;
    window.exclusions = [];
    window.OctosNativeInk = { configure() {}, cancel() {}, acknowledge() {}, setInkZones() {},
      setExclusionRects: (rects) => window.exclusions.push(JSON.parse(rects)) };
    const stage = document.querySelector(".sandbox-widget-stage");
    const ink = window.mountInkRuntime({ board: view, viewport, storageKey: "widget-ink", documentId: "widget", locale: "en",
      inkZones: () => {
        const box = stage.getBoundingClientRect();
        return [{ left: box.left, right: box.left + box.width / 2, top: box.top, bottom: box.bottom }];
      } });
    await ink.ready;
    window.ink = ink;
    ink.setMode("draw");
    const box = stage.getBoundingClientRect(), camera = view.getCameraState();
    view.showWorldRect({ x: (box.left + box.width / 2 - camera.panX) / camera.scale - 550,
      y: (box.top + box.height / 2 - camera.panY) / camera.scale - 350, width: 1100, height: 700 }, { exclusive: true });
  });
  await cameraSettled(inkPage);
  const inkDrag = async (x) => {
    await inkPage.mouse.move(x, 330);
    await inkPage.mouse.down();
    await inkPage.mouse.move(x + 40, 350, { steps: 6 });
    await inkPage.mouse.up();
  };
  const inkState = () => inkPage.evaluate(() => [window.mounted.view.getCameraState().panX, window.ink.state.component_count]);
  const initial = await inkState();
  check(await inkPage.evaluate(() => {
    const r = document.querySelector(".sandbox-widget-stage").getBoundingClientRect();
    return Math.abs(r.left + r.width / 2 - 550) < 1 && Math.abs(r.top + r.height / 2 - 350) < 1;
  }), "showWorldRect centers the widget");
  await inkDrag(430);
  check(same(await inkState(), [initial[0], 1]), "covered in zone writes");
  await inkDrag(640);
  const panned = await inkState();
  check(Math.abs(panned[0] - initial[0] - 40) < 1 && panned[1] === 1, "covered outside zone pans");
  await inkPage.waitForTimeout(250);
  const covered = () => inkPage.evaluate(() => {
    const stage = document.querySelector(".sandbox-widget-stage");
    const { left, top, width, height } = stage.getBoundingClientRect();
    const cover = stage.querySelector(".sandbox-widget-cover");
    return !stage.dataset.ollBoardInput && !stage.dataset.ollInkInput && stage.querySelector("iframe").tabIndex === -1
      && document.elementFromPoint(left + width / 2, top + height / 2) === cover;
  });
  check(await covered(), "draw takes the stage");
  await inkPage.evaluate(() => window.ink.setMode("erase"));
  check(await covered(), "erase takes the stage");
  await inkDrag(430);
  check(same(await inkState(), [panned[0], 0]), "erase over the widget removes ink");
  await inkPage.evaluate(() => window.ink.setMode("navigate"));
  check(await direct(inkPage), "navigate restores the stage immediately");
  const toggle = inner(inkPage).locator("#switch");
  const label = await toggle.textContent();
  await toggle.click({ timeout: 3000 });
  check(await toggle.textContent() !== label, "first press after erase reaches the widget");
  await inkPage.evaluate(() => window.ink.setMode("draw"));
  check(await inkPage.evaluate(() => {
    const values = window.exclusions.at(-1) ?? [];
    for (let i = 0; i < values.length; i += 4) {
      if (values[i] < 500 && values[i + 2] > 500 && values[i + 1] < 350 && values[i + 3] > 350) return false;
    }
    return true;
  }), "no stale native exclusion over the stage");
  await inkDrag(430);
  check(same(await inkState(), [panned[0], 1]), "draw returns the zone to ink");
  // A native press that began on the cover retains its stroke through a redraw.
  const pen = await context.newCDPSession(inkPage);
  const penEvent = (type, x) => pen.send("Input.dispatchMouseEvent", {
    type, x, y: 300, pointerType: "pen", button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1,
  });
  const batch = (action, x) => inkPage.evaluate(([action, x]) => window.__octosNativeInkBatch({
    action, pointerType: "pen", pointerId: 9, points: [{ x, y: 300 }],
  }), [action, x]);
  await penEvent("mousePressed", 430);
  await batch("down", 430);
  await inkPage.evaluate(() => window.draw());
  await penEvent("mouseMoved", 455);
  await batch("move", 455);
  await penEvent("mouseReleased", 465);
  await batch("up", 465);
  await inkPage.waitForTimeout(100);
  check(same(await inkState(), [panned[0], 2]), "redraw preserves the active native stroke");
  const retries = await inkPage.evaluate(() => {
    const attempts = [];
    window.OctosNativeInk.setExclusionRects = (key) => {
      attempts.push(key);
      if (attempts.length === 1) throw new Error("bridge temporarily unavailable");
    };
    const button = document.createElement("button");
    button.textContent = "Ink tools";
    button.style.cssText = "position:absolute;left:10px;top:10px;z-index:100";
    document.querySelector("#board").append(button);
    const refresh = () => button.dispatchEvent(new Event("oll-ink-exclusions-changed", { bubbles: true }));
    refresh();
    refresh();
    refresh();
    const update = attempts.splice(0);
    window.ink.setMode("navigate");
    refresh();
    refresh();
    return { update, clear: attempts };
  });
  check(retries.update.length === 2 && retries.update[0] !== "[]" && retries.update[0] === retries.update[1],
    "retry identical native exclusions after failure, cache after success " + JSON.stringify(retries.update));
  check(same(retries.clear, ["[]", "[]"]), "retry failed native exclusion clearing " + JSON.stringify(retries.clear));
  await inkPage.close();

  /* 5. Failure leaves the words. */
  const fallback = async (name, { beat = 0, reason, frames = 0 }) => {
    const target = await open(name);
    const started = performance.now();
    await target.evaluate(() => window.seek(0, 60_000));
    if (beat) { await settled(target, "ready"); await target.evaluate((beat) => window.seek(beat, 60_000), beat); }
    const now = await settled(target, "text");
    if (name === "late") check(performance.now() - started >= 1_400, "the page gets its readiness grace period");
    check(reason.test(now.widgetReason ?? "") && now.frames === frames, `${name}: ${JSON.stringify(now)}`);
    const read = await target.evaluate(() => ({ title: window.card().querySelector(".node-title").textContent, lines: [...window.card().querySelectorAll("li")].map((item) => item.textContent),
      current: window.card().querySelector("[aria-current]")?.textContent, button: Boolean(window.card().querySelector("button")), size: [window.card().offsetWidth, window.card().offsetHeight] }));
    check(same(read.lines, states.map((state) => state.shows)) && read.title === "A small page" && !read.button && same(read.size, words.size), `${name}: its words: ${JSON.stringify(read)}`);
    check(read.current === states[beat].shows, `${name}: the current state marked`);
    // The lesson goes on, and the words follow it.
    await target.evaluate(() => window.seek(1, 60_000));
    check(await target.evaluate(() => window.card().querySelector("[aria-current]").textContent) === states[1].shows, `${name}: the words follow the lesson`);
    if (name === "late") await shot(target, "fallback");
    await target.close();
  };
  await fallback("refused", { reason: /^refused: loop: No while loop.*\(line 3\)$/u });
  await fallback("late", { reason: /^not ready in time$/u });
  await fallback("broken", { reason: /^error: .*null/u });
  await fallback("breaks", { beat: 1, reason: /^error: .*null/u });
  await fallback("says", { beat: 1, reason: /^error: cannot draw two$/u });
  const asks = await open("asks");
  await asks.evaluate(() => window.seek(0, 60_000));
  await settled(asks, "ready");
  await asks.waitForFunction(() => window.heard.filter(({ data }) => data?.type === "oll:ready").length >= 2);
  await flushDraws(asks);
  check(await inner(asks).evaluate(() => document.getElementById("p").textContent) === "told 1", "a page that asks again is not answered again");
  await asks.close();

  check(cspMessages.length === 0, `lesson CSP warnings or errors: ${cspMessages.join("; ")}`);
  check(errors.length === 0, `page errors: ${errors.join("; ")}`);
  check(outside.length === 0, `asked outside: ${outside.join(", ")}`);
} catch (error) {
  // What failed before it stays told.
  failures.push(`stopped: ${error.stack}`);
} finally {
  version = browser.version();
  await browser.close();
  server.close();
}
if (failures.length) {
  console.error(failures.map((failure) => `FAIL ${failure}`).join("\n"));
  console.error(`${failures.length} of ${checks} checks failed (${version})`);
  process.exit(1);
}
console.log(`sandbox widget browser checks passed: ${checks} checks on Chromium ${version}; ${cspMessages.length} lesson CSP warnings or errors; ${saved.length} screenshots in ${shots}`);
