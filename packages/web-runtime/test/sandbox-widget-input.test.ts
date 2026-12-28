import test, { type TestContext } from "node:test";
import { runInNewContext } from "node:vm";
import type { SandboxWidgetStateMessage } from "../../core/src/sandbox-widget.js";
import { InfiniteBoardView } from "../src/board-view.js";
import { setBoardUiLocale } from "../src/ui-localization.js";
import { sandboxWidgetSamples } from "./sandbox-widget-samples.js";
import assert from "node:assert/strict";
import { setWidgetStageInput, syncSandboxWidget, disposeSandboxWidget, setSandboxWidgetNavigating } from "../src/sandbox-widget-view.js";

test("a ready stage releases both input exclusions and keyboard focus for ink, then resumes immediately", () => {
  let blurred = 0, changes = 0;
  const frame = { tabIndex: -1, blur: () => blurred++ } as unknown as HTMLIFrameElement;
  const stage = Object.assign(new EventTarget(), { dataset: {}, ownerDocument: { activeElement: frame } }) as unknown as HTMLElement;
  stage.addEventListener("oll-ink-exclusions-changed", () => changes++);
  const cover = { hidden: false } as HTMLElement;
  for (const direct of [true, false, true]) {
    setWidgetStageInput(stage, cover, frame, direct);
    setWidgetStageInput(stage, cover, frame, direct);
    assert.equal(cover.hidden, direct);
    assert.equal(frame.tabIndex, direct ? 0 : -1);
    assert.deepEqual(stage.dataset, direct ? { ollBoardInput: "ignore", ollInkInput: "ignore" } : {});
  }
  assert.equal(blurred, 1);
  assert.equal(changes, 3);
});

// Drive the real board listeners and widget handshake without a browser layout engine.
async function fixture(t: TestContext) {
  let now = 0, nextFrame = 0;
  const pending = new Map<number, FrameRequestCallback>();
  const tick = (ms: number) => {
    now += ms;
    for (const [id, callback] of [...pending]) if (pending.delete(id)) callback(now);
  };
  const host = Object.assign(new EventTarget(), {
    setTimeout, clearTimeout, getComputedStyle: () => ({ transform: "none" }),
    performance: { now: () => now }, navigator: { userActivation: { isActive: false } },
    requestAnimationFrame(callback: FrameRequestCallback) { pending.set(++nextFrame, callback); return nextFrame; },
    cancelAnimationFrame(id: number) { pending.delete(id); },
  });
  const captured = new Set<number>();
  const viewport = Object.assign(new EventTarget(), {
    ownerDocument: { defaultView: host }, style: { cursor: "" }, closest: () => null,
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
    classList: { add() {}, remove() {}, contains: () => false },
    setPointerCapture: (id: number) => captured.add(id),
    hasPointerCapture: (id: number) => captured.has(id),
    releasePointerCapture: (id: number) => captured.delete(id),
  }) as unknown as HTMLElement;
  t.mock.method(InfiniteBoardView.prototype as unknown as { trackViewport(): () => void }, "trackViewport", () => () => {});
  const world = Object.assign(new EventTarget(), { style: { transition: "" } }) as unknown as HTMLElement;
  const view = new InfiniteBoardView(viewport, world, world, world, {} as SVGSVGElement, {} as SVGSVGElement, world);
  view.setSandboxWidgetsEnabled(true);
  const sent: { type: string; covered: boolean }[] = [];
  const samples: SandboxWidgetStateMessage[] = [];
  const frame = new EventTarget();
  const child = { postMessage(data: SandboxWidgetStateMessage) {
    samples.push(data);
    sent.push({ type: data.type, covered: !cover.hidden });
    frame.dispatchEvent(Object.assign(new Event("message"), { data }));
  } };
  const elements: HTMLElement[] = [];
  const document = Object.assign(new EventTarget(), {
    defaultView: host, hidden: false, activeElement: null as HTMLElement | null,
    createElement(): HTMLElement {
      const element = Object.assign(new EventTarget(), {
        dataset: {}, hidden: false, isConnected: true, ownerDocument: document, contentWindow: child,
        append() {}, prepend() {}, remove() {}, replaceChildren() {}, setAttribute() {}, blur() { document.activeElement = null; },
        getAttribute(name: string) { return name === "data-oll-board-input" ? element.dataset.ollBoardInput : null; },
      }) as unknown as HTMLElement;
      elements.push(element);
      return element;
    },
  });
  const card = document.createElement();
  setBoardUiLocale(card, "zh-CN");
  const cards = (view as unknown as { nodeElements: Map<string, HTMLElement> }).nodeElements;
  cards.set("circuit", card);
  const content = { ...sandboxWidgetSamples.circuit, state: "closed" };
  const render = (boardId = "lesson") => syncSandboxWidget(card, content, { enabled: true, boardId });
  render();
  const button = elements.find(e => e.className === "sandbox-widget-replay") as HTMLButtonElement;
  assert.ok(button.hidden);
  const stage = elements.find(e => e.className === "sandbox-widget-stage")!;
  const cover = elements.find(e => e.className === "sandbox-widget-cover")!;
  t.after(() => { disposeSandboxWidget(card); cards.clear(); view.dispose(); });
  while (card.dataset.widgetStatus === "checking") await new Promise(resolve => setImmediate(resolve));
  assert.equal(card.dataset.widgetStatus, "starting");
  assert.ok(button.hidden);
  const post = (data: unknown, origin = "null", source: object = child) =>
    host.dispatchEvent(Object.assign(new Event("message"), { source, origin, data }));
  const ready = () => post({ type: "oll:ready", v: 1 });
  const interact = () => {
    document.activeElement = elements.find(e => e.className === "sandbox-widget-frame")!;
    host.navigator.userActivation.isActive = true;
  };
  const pointer = (type: string, x: number, buttons: number, target = card, button = 0) => {
    const event = Object.assign(new Event(type), {
      pointerId: 1, pointerType: "mouse", button, buttons, clientX: x, clientY: x,
      composedPath: () => [target, viewport],
    });
    (type === "pointerdown" || type === "lostpointercapture" ? viewport : host).dispatchEvent(event);
  };
  return { view, viewport, cover, stage, sent, ready, pointer, captured, frame, host,
    samples, content, render, tick, pending, post, interact, card, button, document };
}

test("a loading stage stays covered through readiness and cancels a missed release before hover pans", async t => {
  const { view, viewport, cover, ready, pointer } = await fixture(t);
  viewport.setPointerCapture = () => { throw new Error("capture unavailable"); };
  pointer("pointerdown", 10, 1, cover);
  pointer("pointermove", 40, 1);
  ready();
  assert.equal(cover.hidden, false);
  const camera = view.getCameraState();
  pointer("pointermove", 150, 0);
  assert.equal(view.isGestureActive(), false);
  assert.equal(cover.hidden, true);
  assert.deepEqual(view.getCameraState(), camera);
});

for (const end of ["pointerup", "pointercancel", "lostpointercapture"]) {
  test("rapid card drag over the frame ends on " + end + " without moving on hover", async t => {
    const { view, viewport, cover, ready, pointer, captured } = await fixture(t);
    ready();
    const start = view.getCameraState();
    pointer("pointerdown", 10, 1);
    assert.ok(captured.has(1));
    assert.equal(cover.hidden, false);
    pointer("pointermove", 50, 1);
    pointer(end, 70, 0, cover);
    assert.equal(view.isGestureActive(), false);
    assert.equal(captured.size, 0);
    assert.equal(viewport.style.cursor, "");
    assert.equal(cover.hidden, true);
    pointer("pointermove", 190, 0);
    assert.equal(view.getCameraState().panX - start.panX, 40);
  });
}

test("synthetic events without a pointer ID do not match an absent mouse or variable drag", async t => {
  const { view, viewport, host, ready, cover } = await fixture(t);
  ready();
  viewport.dispatchEvent(new Event("pointerdown"));
  host.dispatchEvent(new Event("pointerup"));
  assert.equal(view.isGestureActive(), false);
  assert.equal(cover.hidden, true);
  assert.equal(viewport.style.cursor, "");
});

test("auxiliary pans track the initiating mouse button", async t => {
  const { pointer, view, ready } = await fixture(t);
  ready();
  for (const [button, mask] of [[1, 4], [2, 2]] as const) {
    pointer("pointerdown", 0, mask, undefined, button);
    pointer("pointermove", 25, mask);
    assert.ok(view.isGestureActive());
    pointer("pointermove", 55, 0);
    assert.ok(!view.isGestureActive());
  }
});

test("the initial state precedes direct input and a slider drag changes the circuit reading", async t => {
  const { view, ready, pointer, stage, sent, cover, frame } = await fixture(t);
  // Exercise the checked-in circuit's input handler. Chromium supplies native range dragging in the browser check.
  const element = () => Object.assign(new EventTarget(), { append() {}, setAttribute() {}, textContent: "", value: 6 });
  const controls = { view: element(), switch: element(), volts: element(), read: element() };
  runInNewContext(sandboxWidgetSamples.circuit.html.split("<script>")[1]!.split("</script>")[0]!, {
    parent: { postMessage() {} }, addEventListener: frame.addEventListener.bind(frame),
    document: { createElementNS: element, getElementById: (id: keyof typeof controls) => controls[id] },
  });
  ready();
  assert.deepEqual(sent, [{ type: "oll:state", covered: true }]);
  assert.ok(cover.hidden);
  const camera = view.getCameraState();
  pointer("pointerdown", 0, 1, stage);
  assert.ok(!view.isGestureActive());
  assert.equal(controls.read.textContent, "Current 0.50 A");
  pointer("pointermove", 60, 1);
  controls.volts.value = 9;
  controls.volts.dispatchEvent(new Event("input"));
  pointer("pointerup", 60, 0);
  assert.equal(controls.read.textContent, "Current 0.75 A");
  assert.deepEqual(view.getCameraState(), camera);
});

const play = { type: "oll:play", v: 1 };

test("disposal releases the replay binding even if the button stays connected", async t => {
  const { ready, card, button } = await fixture(t);
  ready();
  setBoardUiLocale(card, "en-US");
  assert.equal(button.textContent, "Replay");
  disposeSandboxWidget(card);
  // The fixture keeps the element connected so locale pruning cannot mask a leak.
  setBoardUiLocale(card, "zh-CN");
  assert.equal(button.textContent, "Replay");
});

test("a direct board with omitted progress starts settled and can replay", async t => {
  const { ready, button, content, render, samples, tick } = await fixture(t);
  Reflect.deleteProperty(content, "progress");
  render();
  ready();
  assert.equal(button.disabled, false);
  button.dispatchEvent(new Event("click"));
  tick(0);
  tick(1600);
  tick(1600);
  assert.deepEqual(samples.map(s => s.progress), [1, 0, .5, 1]);
});

test("switching boards cancels replay even when the card, page and lesson sample match", async t => {
  const { ready, button, card, render, samples, tick, pending } = await fixture(t);
  ready();
  button.dispatchEvent(new Event("click"));
  tick(0);
  render("lesson");
  tick(800);
  assert.equal(samples.at(-1)!.progress, .25);
  render("other");
  assert.equal(pending.size, 0);
  tick(800);
  assert.equal(samples.length, 3);
  while (card.dataset.widgetStatus === "checking") await new Promise(resolve => setImmediate(resolve));
  ready();
  assert.deepEqual(samples.map(sample => sample.progress), [1, 0, .25, 1]);
});

test("a board pan covers the frame without interrupting replay, even across redraws", async t => {
  const { ready, pointer, cover, button, card, content, samples, tick, view, pending } = await fixture(t);
  ready();
  button.dispatchEvent(new Event("click"));
  tick(0);
  pointer("pointerdown", 10, 1);
  pointer("pointermove", 40, 1);
  syncSandboxWidget(card, content, { enabled: true, boardId: "lesson", navigating: true, gestureActive: true });
  assert.equal(cover.hidden, false);
  tick(800);
  pointer("pointerup", 40, 0);
  assert.ok(cover.hidden && !button.hidden);
  tick(800);
  assert.deepEqual(samples.map(s => s.progress), [1, 0, .25, .5]);
  pointer("pointerdown", 40, 1);
  view.setInputOwner("ink");
  tick(16);
  assert.equal(samples.at(-1)!.progress, 1);
  assert.equal(pending.size, 0);
  assert.ok(button.hidden);
});

test("header replay is a board and ink exclusion, plays once and stops at the lesson sample", async t => {
  const { ready, button, pointer, view, samples, tick, pending, render, content } = await fixture(t);
  const click = () => button.dispatchEvent(new Event("click"));
  click();
  assert.equal(pending.size, 0);
  ready();
  assert.equal(button.hidden, false);
  assert.equal(button.textContent, "演示");
  assert.equal(button.dataset.ollBoardInput, "ignore");
  assert.equal(button.dataset.ollInkInput, "ignore");
  pointer("pointerdown", 0, 1, button);
  assert.equal(view.isGestureActive(), false);
  click();
  assert.equal(button.textContent, "停止");
  tick(16);
  tick(800);
  render();
  tick(800);
  tick(1600);
  tick(5000);
  assert.deepEqual(samples, [1, 0, .25, .5, 1].map((progress, i) =>
    ({ type: "oll:state", v: 1, seq: i + 1, state: "closed", progress })));
  assert.equal(content.progress, 1);
  assert.equal(pending.size, 0);
  assert.equal(button.textContent, "演示");
  click();
  tick(16);
  tick(1600);
  click();
  assert.equal(button.textContent, "演示");
  assert.equal(samples.at(-1)!.progress, .5, "stop cannot send twice in the same frame");
  assert.equal(pending.size, 1);
  tick(16);
  assert.equal(pending.size, 0);
  assert.deepEqual(samples.slice(-3).map(s => s.progress), [0, .5, 1]);
});

test("a pending replay stop coalesces with lesson updates and is cancelled by disposal", async t => {
  const { ready, button, card, content, render, samples, pending, tick } = await fixture(t);
  ready();
  const click = () => button.dispatchEvent(new Event("click"));
  click();
  tick(16);
  click();
  content.state = "open";
  render();
  assert.equal(pending.size, 1);
  tick(16);
  assert.deepEqual(samples.map(s => [s.state, s.progress]), [["closed", 1], ["closed", 0], ["open", 1]]);
  click();
  tick(16);
  click();
  assert.equal(pending.size, 1);
  disposeSandboxWidget(card);
  assert.equal(pending.size, 0);
  tick(16);
  assert.equal(samples.at(-1)!.progress, 0);
});

test("only a ready, focused frame with recent activation can request a bounded sweep", async t => {
  const { ready, interact, post, tick, samples, pending, host, document } = await fixture(t);
  interact();
  post(play);
  assert.equal(pending.size, 0);
  ready();
  post(play, "https://example.org");
  post(play, "null", {});
  post({ ...play, duration: 1 });
  document.activeElement = null;
  post(play);
  interact();
  host.navigator.userActivation.isActive = false;
  post(play);
  assert.equal(pending.size, 0);
  assert.equal(samples.length, 1);
  for (const [duration, ms] of [[undefined, 3200], ["brief", 1800], ["normal", 3200], ["extended", 5400]] as const) {
    interact();
    post(duration ? { ...play, duration } : play);
    tick(16);
    tick(ms / 2);
    tick(ms / 2 + 10);
    assert.deepEqual(samples.slice(-3).map(s => s.progress), [0, .5, 1]);
    assert.equal(pending.size, 0);
  }
});

test("rapid requests cannot stack frames or perpetuate a clock after activation expires", async t => {
  const { ready, interact, post, tick, samples, pending, host } = await fixture(t);
  ready();
  interact();
  post(play);
  tick(0);
  tick(250);
  for (let i = 0; i < 100; i++) post({ ...play, duration: "extended" });
  assert.equal(pending.size, 1);
  tick(50);
  assert.equal(samples.at(-1)!.progress, 300 / 3200);
  post({ ...play, duration: "brief" });
  assert.equal(pending.size, 1);
  tick(16);
  assert.equal(samples.at(-1)!.progress, 0);
  host.navigator.userActivation.isActive = false;
  for (let i = 0; i < 6; i++) { tick(300); post(play); }
  assert.deepEqual(samples.slice(-7).map(s => s.progress), [0, 1/6, 2/6, .5, 4/6, 5/6, 1]);
  assert.equal(pending.size, 0);
});

test("a new lesson state or progress takes over the next frame and blocks replay mid-lesson", async t => {
  const { ready, button, interact, post, content, render, tick, samples, pending } = await fixture(t);
  ready();
  interact();
  post(play);
  tick(0);
  tick(400);
  content.state = "open";
  render();
  assert.equal(button.textContent, "演示");
  tick(16);
  assert.equal(samples.at(-1)!.state, "open");
  assert.equal(samples.at(-1)!.progress, 1);
  assert.equal(pending.size, 0);
  post(play);
  tick(0);
  tick(400);
  content.progress = .25;
  render();
  content.progress = .4;
  render();
  assert.ok(button.disabled);
  post(play);
  button.dispatchEvent(new Event("click"));
  tick(16);
  assert.equal(samples.at(-1)!.progress, .4);
  assert.equal(pending.size, 0);
  content.progress = 1;
  render();
  assert.equal(button.disabled, false);
  tick(16);
  assert.equal(samples.at(-1)!.progress, 1);
});

test("leaving navigation, hiding the document and disposal each end replay", async t => {
  const { ready, button, card, document, interact, post, tick, samples, pending } = await fixture(t);
  ready();
  const start = () => { interact(); post(play); tick(16); tick(800); assert.equal(samples.at(-1)!.progress, .25); };
  start();
  setSandboxWidgetNavigating(card, false);
  assert.ok(button.hidden);
  tick(16);
  assert.equal(samples.at(-1)!.progress, 1);
  interact();
  post(play);
  assert.equal(pending.size, 0);
  setSandboxWidgetNavigating(card, true);
  assert.equal(button.hidden, false);
  start();
  document.hidden = true;
  document.dispatchEvent(new Event("visibilitychange"));
  post(play);
  button.dispatchEvent(new Event("click"));
  assert.equal(pending.size, 1);
  document.hidden = false;
  document.dispatchEvent(new Event("visibilitychange"));
  tick(16);
  assert.equal(samples.at(-1)!.progress, 1);
  assert.equal(pending.size, 0);
  start();
  const count = samples.length;
  disposeSandboxWidget(card);
  post(play);
  assert.equal(pending.size, 0);
  tick(5000);
  assert.equal(samples.length, count);
});
