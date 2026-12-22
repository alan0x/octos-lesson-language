import assert from "node:assert/strict";
import test from "node:test";
import {
  OLL_NODE_KINDS, SANDBOX_WIDGET_CSP, SANDBOX_WIDGET_LIMITS, applyCanonicalAction, assertExecutionSupported, deriveExecutionRequirements,
  normalizeAuthoringLesson, readSandboxWidgetMessage, reduceCanonicalEvents, sandboxWidgetDocument, sandboxWidgetStateMessage, validateAuthoringLesson,
  validateAuthoringSchema, type AuthoringLesson, type SandboxWidgetContent,
} from "../src/index.js";
import { checkSandboxWidget, type SandboxWidgetRule } from "../src/sandbox-widget-check.js";
import { sandboxWidgetLesson, sandboxWidgetSamples } from "../../web-runtime/test/sandbox-widget-samples.js";

const host = { lessonId: "widget", boardId: "b", baseRevision: 0, regionIntent: "new_topic" as const };
type Loose = Record<string, any>;
const lesson = (change: (content: Loose, lesson: Loose) => void = () => {}): AuthoringLesson => {
  const authored = structuredClone(sandboxWidgetLesson(sandboxWidgetSamples.circuit)) as Loose;
  change(authored.steps[0].beats[0].actions[0].content, authored);
  return authored as AuthoringLesson;
};
const refuses = (change: (content: Loose, lesson: Loose) => void, message: RegExp): void => {
  assert.throws(() => validateAuthoringLesson(lesson(change)), message);
};

/* The content and the lesson. */

test("a lesson writes a widget and sets its states: canonical content, board state, and player 0.33.0", () => {
  assert.ok(OLL_NODE_KINDS.includes("sandbox_widget"));
  const authored = lesson();
  assert.equal(validateAuthoringSchema(authored).valid, true);
  const events = normalizeAuthoringLesson(authored, host);
  const requirements = deriveExecutionRequirements(events);
  assert.equal(requirements.minimumPlayerVersion, "0.33.0");
  assert.ok(requirements.requiredCapabilities.includes("node:sandbox_widget"));
  assert.throws(() => assertExecutionSupported(events, "0.32.0"));
  const board = reduceCanonicalEvents(events) as unknown as Loose;
  const node = Object.values((board.board ?? board).nodes as Loose).find((item: Loose) => item.kind === "sandbox_widget") as Loose;
  assert.equal(node.content.state, "more_volts", "where the last set left it");
  assert.equal(node.content.progress, 1);
  assert.equal(node.content.html, sandboxWidgetSamples.circuit.html);
});

test("the content is held to its limits, in the schema and in the validator", () => {
  const cases: [string, (content: Loose) => void, RegExp][] = [
    ["no title", (c) => { delete c.title; }, /line of text/u],
    ["long title", (c) => { c.title = "x".repeat(81); }, /At most 80/u],
    ["one state", (c) => { c.states = c.states.slice(0, 1); }, /2 to 5 states/u],
    ["six states", (c) => { c.states = Array.from({ length: 6 }, (_, i) => ({ name: `s${i}`, shows: "x" })); c.state = "s0"; }, /2 to 5 states/u],
    ["bad name", (c) => { c.states[0].name = "Open it"; }, /lower case/u],
    ["no shows", (c) => { c.states[0].shows = " "; }, /line of text/u],
    ["extra key of a state", (c) => { c.states[0].answer = "3"; }, /name and what it shows/u],
    ["extra key", (c) => { c.answer = "3"; }, /has no 'answer'/u],
    ["progress past 1", (c) => { c.progress = 1.5; }, /0 to 1/u],
    ["empty page", (c) => { c.html = ""; }, /page/u],
  ];
  for (const [name, change, message] of cases) {
    refuses(change, message);
    // The schema cannot say that a line is not blank; every other case is the schema's too.
    if (name !== "no shows") assert.equal(validateAuthoringSchema(lesson(change)).valid, false, `${name}: schema`);
  }
  refuses((c) => { c.states[1].name = "open"; }, /named twice/u);
  refuses((c) => { c.state = "half"; }, /current state is one of open, closed, more_volts/u);
  refuses((c) => { c.html = `<meta http-equiv="Content-Security-Policy" content="default-src *">${c.html}`; }, /player writes/u);
});

test("the page's size is its bytes, not its characters", () => {
  const { htmlBytes } = SANDBOX_WIDGET_LIMITS;
  assert.equal(htmlBytes, 32_768);
  assert.doesNotThrow(() => validateAuthoringLesson(lesson((c) => { c.html = "a".repeat(htmlBytes); })));
  refuses((c) => { c.html = "a".repeat(htmlBytes + 1); }, /32769 bytes/u);
  refuses((c) => { c.html = "圆".repeat(11_000); }, /33000 bytes/u);
});

test("a set names a state the widget has; the widget is not revised, and its other content is not set", () => {
  const set = (target: string, value: unknown) => (_c: Loose, l: Loose) => { Object.assign(l.steps[0].beats[1].actions[0], { target, value }); };
  refuses(set("widget.state", "half"), /no state 'half'/u);
  refuses(set("widget.state", 2), /no state '2'/u);
  refuses(set("widget.progress", 0.5), /Only a sandbox widget's 'state' is set/u);
  refuses((_c, l) => { l.steps[0].beats[1].actions[0] = { do: "revise", target: "widget", reason: "more", content: { title: "New" } }; }, /not revised/u);
  refuses((_c, l) => { l.steps[0].beats[0].actions.unshift({ do: "set", target: "widget.state", value: "closed" }); }, /not defined|before it is written/u);
  // Listed after the write, but played before it.
  refuses((_c, l) => { l.steps[0].beats[0].actions.push({ do: "set", target: "widget.state", value: "closed", when: "before_speech" }); }, /before it is written/u);
});

test("nothing is practised or graded on a widget; a thinking question may sit by it", () => {
  const numeric = (anchor: string) => ({
    as: "ask", anchor, prompt: "What is the current?", availability: { kind: "after_lesson" },
    allowed_operations: [{ kind: "answer_entry" }], completion: { kind: "numeric_answer", answer: "1" }, hints: ["Look at the reading."],
  });
  refuses((_c, l) => { l.lesson.tasks = [numeric("widget")]; }, /not practised or graded/u);
  assert.doesNotThrow(() => validateAuthoringLesson(lesson((_c, l) => { l.lesson.tasks = [numeric("note")]; })));
  refuses((_c, l) => {
    l.lesson.tasks = [{ as: "ask", prompt: "Close it.", availability: { kind: "after_lesson" },
      allowed_operations: [{ kind: "parameter_change", node: "widget", parameter: "state" }], completion: { kind: "component_target", node: "widget", parameter: "state", value: "closed" } }];
  }, /not practised or graded/u);
  assert.doesNotThrow(() => validateAuthoringLesson(lesson((_c, l) => {
    l.lesson.reflections = [{ as: "think", anchor: "widget", prompt: "Why are both lamps the same?", availability: { kind: "after_lesson" } }];
  })));
});

test("a canonical event is held to the same content and states", () => {
  const text = JSON.stringify(normalizeAuthoringLesson(lesson(), host));
  assert.throws(() => reduceCanonicalEvents(JSON.parse(text.replace('"value":"closed"', '"value":"half"'))), /no state 'half'/u);
  const state: Loose = { applied_actions: [], nodes: {}, groups: {}, connections: {}, focus: [], variables: {} };
  const node = { id: "w", kind: "sandbox_widget", role: "main_visual", content: { ...sandboxWidgetSamples.cell, html: "" } };
  assert.throws(() => applyCanonicalAction(state as never, { action_id: "a", op: "board.create", node } as never), /page/u);
});

/* The document and the messages. */

test("the player's policy, style and prelude come before anything of the page", () => {
  const document = sandboxWidgetDocument("<p>page</p>");
  assert.ok(document.indexOf(SANDBOX_WIDGET_CSP) < document.indexOf("<script>") && document.indexOf("<script>") < document.indexOf("<p>page"));
  for (const part of ["default-src 'none'", "base-uri 'none'", "form-action 'none'"]) assert.ok(SANDBOX_WIDGET_CSP.includes(part));
  assert.match(document, /animation:none!important;transition:none!important/u);
  assert.equal(document.match(/<\/script>/gu)!.length, 1, "nothing in the prelude closes its script early");
});

test("a message from the page is one of two, exactly", () => {
  assert.deepEqual(readSandboxWidgetMessage({ type: "oll:ready", v: 1 }), { type: "oll:ready", v: 1 });
  assert.deepEqual(readSandboxWidgetMessage({ type: "oll:error", v: 1, message: "x".repeat(900) }), { type: "oll:error", v: 1, message: "x".repeat(300) });
  for (const bad of [null, "oll:ready", [], { type: "oll:ready" }, { type: "oll:ready", v: 2 }, { type: "oll:ready", v: 1, answer: 3 },
    { type: "oll:state", v: 1 }, { type: "oll:value", v: 1, value: 3 }, { type: "oll:error", v: 1, message: 3 }, { type: "oll:error", v: 1, message: "x", grade: 1 }]) {
    assert.equal(readSandboxWidgetMessage(bad), undefined, JSON.stringify(bad));
  }
  assert.deepEqual(sandboxWidgetStateMessage(4, { state: "open", progress: 0.5 }), { type: "oll:state", v: 1, seq: 4, state: "open", progress: 0.5 });
});

/* The static check. */

const FRAME = `addEventListener("message", (event) => { draw(event.data.state, event.data.progress); });
parent.postMessage({ type: "oll:ready", v: 1 }, "*");`;
const page = (script: string, markup = "<svg id=\"view\"></svg>") => `${markup}\n<script>\nconst draw = (state, progress) => { document.getElementById("view").setAttribute("data-now", state + progress); };\n${script}\n${FRAME}\n</script>`;
const check = (html: string) => checkSandboxWidget({ html });
const accepts = (script: string, markup?: string): void => assert.deepEqual(check(page(script, markup)), [], script);
const finds = (rule: SandboxWidgetRule, script: string, markup?: string): void => {
  const rules = check(page(script, markup)).map((problem) => problem.rule);
  assert.ok(rules.includes(rule), `${rule} expected of: ${script || markup}; got ${rules.join(", ") || "nothing"}`);
};

test("the three hand-written widgets pass the check", () => {
  for (const [name, content] of Object.entries(sandboxWidgetSamples) as [string, SandboxWidgetContent][]) assert.deepEqual(checkSandboxWidget(content), [], name);
});

test("counted for and for...of loops pass", () => {
  accepts("const xs = []; for (let i = 0; i < 40; i++) xs.push(i);");
  accepts("const N = 12; let sum = 0; for (let i = N; i >= 0; i -= 2) sum += i;");
  accepts("let sum = 0; for (let i = 0; i < 10; i++) for (let j = i + 1; j <= 10; j++) sum += i * j;");
  accepts("let sum = 0; for (let x = -Math.PI; x <= Math.PI; x += 0.05) sum += Math.sin(x);".replaceAll("Math.PI", "3.14"));
  accepts("const count = (n) => { let sum = 0; for (let i = 0; i < Math.min(n, 60); i++) sum += i; return sum; }; count(4);");
  accepts("const xs = [1, 2, 3]; let sum = 0; for (let i = 0; i < xs.length; i++) sum += xs[i]; for (const x of xs) sum += x;");
  accepts("const xs = [1, 2]; for (const x of [...xs]) xs.push(x);");
  accepts("const thing = { a: 1 }; for (const key of Object.keys(thing)) draw(key, thing[key]);");
});

test("loops that may not end are refused", () => {
  for (const script of [
    "while (true) {}", "let i = 0; while (i < 3) i++;", "let i = 0; do { i++; } while (i < 3);", "for (;;) {}",
    "for (const key in { a: 1 }) draw(key, 0);", "for (let i = 0; ; i++) draw(i, 0);", "for (let i = 0; i < 3;) draw(i, 0);",
    "for (let i = 0; i < 3; i--) draw(i, 0);", "for (let i = 0; i < 3; i += 0) draw(i, 0);", "for (let i = 0; i !== 3; i++) draw(i, 0);",
    "for (let i = 0; i < 3; i++) { i = 0; }", "for (let i = 0; i < 3; i++) { const back = () => { i--; }; back(); }",
    "for (var i = 0; i < 3; i++) draw(i, 0);", "for (let i = 0; i < 1e9; i++) draw(i, 0);", "for (let i = 0; i < Infinity; i++) draw(i, 0);",
    "let n = 3; const grow = () => { n++; }; for (let i = 0; i < n; i++) grow();",
    "const xs = [1]; for (const x of xs) xs.push(x);", "const xs = [1]; for (let i = 0; i < xs.length; i++) xs.push(i);",
    "const xs = [1], ys = xs; for (const x of xs) ys.push(x);", "const xs = [1]; const grow = () => { xs.push(1); }; for (const x of xs) grow();",
    "const s = new Set([1]); s.forEach((x) => { s.add(x + 1); });", "const v = document.getElementById(\"view\"); for (const c of v.children) v.append(c);",
  ]) finds("loop", script);
});

test("recursion is refused, straight, through others, and through an object", () => {
  for (const script of [
    "function f(n) { return n ? f(n - 1) : 0; } f(3);", "const f = (n) => (n ? f(n - 1) : 0); f(3);",
    "function a() { b(); } function b() { a(); } a();", "const o = { f() { o.f(); } }; o.f();", "const o = { f() { this.f(); } }; o.f();",
    "const o = {}; o.f = () => { o.f(); }; o.f();", "let f = () => {}; const g = () => { f(); }; f = g; f();",
    "const f = (xs) => xs.map(f); f([[]]);", "const f = () => { [1].forEach(() => { f(); }); }; f();", "(function f() { f(); })();",
  ]) finds("recursion", script);
  // Called through a value the check cannot follow: refused as that.
  for (const script of ["((f) => f(f))((f) => f(f));", "const fs = []; fs[0] = () => fs[0](); fs[0]();", "const make = () => () => {}; make()();",
    "const f = () => {}; f.call(null);", "class A { f() { this.f(); } }", "const o = { get f() { return o.f; } };"]) finds("script", script);
  // A listener that draws again when it is used later is not recursion.
  accepts("const b = document.getElementById(\"view\"); const show = () => { b.onclick = () => { show(); }; b.addEventListener(\"click\", show); }; show();");
});

test("too much work for one call is refused, counted through loops and calls", () => {
  finds("work", "let n = 0; for (let i = 0; i < 1000; i++) for (let j = 0; j < 1000; j++) n += Math.sin(j);");
  finds("work", "const row = () => { for (let j = 0; j < 900; j++) draw(j, 0); }; for (let i = 0; i < 900; i++) row();");
  finds("work", "const xs = new Array(1e9);");
  finds("work", "const xs = Array.from({ length: 1e8 }, () => 0);");
  finds("work", "const s = \"x\".repeat(1e9);");
  accepts("const xs = Array.from({ length: 200 }, (_, i) => i); draw(xs.length, 0);");
});

test("clocks, chance, workers, the network, frames and addresses are refused", () => {
  const cases: [SandboxWidgetRule, string[]][] = [
    ["clock", ["setTimeout(() => {}, 5);", "window.setInterval(() => {}, 5);", "requestAnimationFrame(draw);", "queueMicrotask(draw);", "const now = Date.now();", "new Date();",
      "performance.now();", "Promise.resolve();", "const f = async () => {};", "const f = function* () {};", "document.getElementById(\"view\").animate([], 5);",
      "document.getElementById(\"view\").addEventListener(\"scroll\", draw);", "document.getElementById(\"view\").style.setProperty(\"transition\", \"all 1s\");",
      "document.createElementNS(\"http://www.w3.org/2000/svg\", \"animate\");"]],
    ["random", ["Math.random();", "Math[\"random\"]();", "const { random } = Math;", "crypto.getRandomValues([]);"]],
    ["worker", ["new Worker(\"a.js\");", "new SharedWorker(\"a.js\");"]],
    ["network", ["new RTCPeerConnection();", "new webkitRTCPeerConnection();", "fetch(\"/x\");", "new WebSocket(\"x\");", "new Image();", "import(\"x\");", "document.cookie;",
      "document.createElement(\"img\");"]],
    ["frame", ["document.createElement(\"iframe\");", "window.top.close();", "const w = document.getElementById(\"view\").contentWindow;", "document.getElementById(\"view\").srcdoc = \"\";"]],
    ["url", ["const a = \"https://example.com/x\";", "const a = `//example.com/${1}`;", "const a = \"url(https://example.com/x)\";", "const a = \"javascript:alert(1)\";", "location.reload();", "document.location;"]],
    ["markup", ["document.getElementById(\"view\").innerHTML = \"<b>x</b>\";", "document.write(\"x\");", "document.createElement(\"form\");"]],
    ["script", ["eval(\"1\");", "new Function(\"1\");", "[].constructor.constructor(\"1\")();", "const a = 2n ** 9n;", "/(a+)+$/.test(\"a\");"]],
    ["name", ["alert(1);", "const g = globalThis;", "const w = window;", "document[\"wri\" + \"te\"](1);", "Reflect.get({}, \"a\");", "Object.defineProperty({}, \"a\", {});"]],
    ["message", ["parent.postMessage({ type: \"oll:answer\", v: 1, value: 3 }, \"*\");", "parent.postMessage(\"hello\", \"*\");", "parent.postMessage({ type: \"oll:ready\", v: 1, answer: 3 }, \"*\");"]],
  ];
  for (const [rule, scripts] of cases) for (const script of scripts) finds(rule, script);
  // The same words as names of the page's own are its own.
  accepts("const box = { top: 1, open: true, history: [] }; draw(box.top + box.history.length, box.open ? 1 : 0);");
  accepts("const say = \"Turn right // then left; the phase transition is animated.\"; draw(say, 1);");
});

test("what the oldest browser cannot run is refused", () => {
  for (const script of ["const a = [2, 1].toSorted();", "const a = [1].with(0, 2);", "const a = Object.groupBy([], (x) => x);", "const a = new Set([1]).union(new Set([2]));", "document.getElementById(\"view\").showPopover();"]) {
    const rules = check(page(script)).map((problem) => problem.rule);
    assert.ok(rules.includes("browser_version") || rules.includes("name"), script);
  }
  // A regular expression's v flag, and `using`: they do not parse as ECMAScript 2022.
  finds("script", "const a = /[a--b]/v;");
  finds("script", "using a = b;");
  accepts("const a = [1, 2].at(-1), b = Object.keys({ c: 1 }), c = { d: null }?.d ?? a; draw(c + b.length, 1);");
  for (const css of [".a:has(.b){}", "@container (width > 1px){}", ".a{color:oklch(1 0 0)}", ".a{height:100dvh}", ".a{rotate:3deg}", ".a{& .b{color:red}}", "@media (width>400px){}"]) {
    finds("browser_version", "", `<svg id="view"></svg><style>${css}</style>`);
  }
});

test("the markup is read as a browser reads it", () => {
  const markup = (html: string) => `<svg id="view"></svg>${html}`;
  const cases: [SandboxWidgetRule, string[]][] = [
    ["frame", ["<iframe></iframe>", "<IFRAME srcdoc='x'></IFRAME>", "<object></object>", "<embed>"]],
    ["network", ["<img src=x>", "<link rel=stylesheet href=x>", "<meta http-equiv=refresh content=0>".replace("<meta", "<video"), "<style>@import 'x';</style>", "<style>@font-face{}</style>"]],
    ["markup", ["<meta name=x>", "<form></form>", "<template><img></template>", "<foreignObject></foreignObject>", "<a href='#x'>x</a>", "<textarea></textarea>"]],
    ["script", ["<div onclick='draw()'></div>", "<svg><g onload=x></g></svg>", "<body onload=x>", "<script></script>", "<script src=x></script>"]],
    ["url", ["<svg><use href='https://example.com/x#a'/></svg>", "<svg><rect fill='url(https://example.com/x)'/></svg>", "<div style='background:url(//example.com/x)'></div>"]],
    ["clock", ["<svg><animate/></svg>", "<style>.a{animation:x 1s}</style>", "<style>.a{transition:all 1s}</style>", "<div style='transition:all 1s'></div>", "<style>@keyframes a{}</style>"]],
    ["style", ["<style>.a{\\61nimation:x 1s}</style>"]],
  ];
  for (const [rule, pages] of cases) for (const html of pages) finds(rule, "", markup(html));
  accepts("", markup("<style>/* a transition: 1s */ .a::before{content:'animation: x'} .a{transform:rotate(3deg)}</style><svg><defs><clipPath id='c'></clipPath></defs><g clip-path='url(#c)'/><use href='#c'/></svg>"));
});

test("a page listens, says it is ready, has one script, and can tell its states apart", () => {
  const rules = (html: string, states?: SandboxWidgetContent["states"]) => checkSandboxWidget({ html, ...(states ? { states } : {}) }).map((problem) => problem.rule);
  assert.deepEqual(rules("<p>Hello</p>"), ["script"]);
  assert.deepEqual(rules("<script>const a = 1;</script>"), ["message", "message"]);
  const states = ["open", "closed", "half"].map((name) => ({ name, shows: name }));
  assert.deepEqual(rules(page("const a = \"open\";"), states), ["state"]);
  assert.deepEqual(rules(page("const a = [\"open\", \"half\"];"), states), [], "one state may be the page's otherwise");
});

test("a problem names its line in the page as written", () => {
  const [problem] = check("<svg id=\"view\"></svg>\n<script>\nconst a = 1;\nwhile (a) {}\n</script>");
  assert.deepEqual([problem!.rule, problem!.line], ["loop", 4]);
  const [style] = check("<p>x</p>\n\n<style>\n.a { color: red; }\n</style><iframe></iframe>");
  assert.deepEqual([style!.rule, style!.line], ["frame", 5]);
  const [syntax] = check("<script>\n\nconst = 1;\n</script>");
  assert.deepEqual([syntax!.rule, syntax!.line], ["script", 3]);
});
