import test, { type TestContext } from "node:test";
import { runInNewContext } from "node:vm";
import { InfiniteBoardView } from "../src/board-view.js";
import { sandboxWidgetSamples } from "./sandbox-widget-samples.js";
import assert from "node:assert/strict";
import { setWidgetStageInput, syncSandboxWidget, disposeSandboxWidget } from "../src/sandbox-widget-view.js";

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
  const host = Object.assign(new EventTarget(), { setTimeout, clearTimeout, getComputedStyle: () => ({ transform: "none" }) });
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
  const frame = new EventTarget();
  const child = { postMessage(data: { type: string }) {
    sent.push({ type: data.type, covered: !cover.hidden });
    frame.dispatchEvent(Object.assign(new Event("message"), { data }));
  } };
  const elements: HTMLElement[] = [];
  const document = {
    defaultView: host,
    createElement() {
      const element = Object.assign(new EventTarget(), {
        dataset: {}, hidden: false, ownerDocument: document, contentWindow: child,
        append() {}, prepend() {}, remove() {}, replaceChildren() {}, setAttribute() {},
        getAttribute(name: string) { return name === "data-oll-board-input" ? element.dataset.ollBoardInput : null; },
      }) as unknown as HTMLElement;
      elements.push(element);
      return element;
    },
  };
  const card = document.createElement();
  const cards = (view as unknown as { nodeElements: Map<string, HTMLElement> }).nodeElements;
  cards.set("circuit", card);
  syncSandboxWidget(card, { ...sandboxWidgetSamples.circuit, state: "closed" }, { enabled: true });
  const stage = elements.find(e => e.className === "sandbox-widget-stage")!;
  const cover = elements.find(e => e.className === "sandbox-widget-cover")!;
  t.after(() => { disposeSandboxWidget(card); cards.clear(); view.dispose(); });
  while (card.dataset.widgetStatus === "checking") await new Promise(resolve => setImmediate(resolve));
  assert.equal(card.dataset.widgetStatus, "starting");
  const ready = () => host.dispatchEvent(Object.assign(new Event("message"), {
    source: child, origin: "null", data: { type: "oll:ready", v: 1 },
  }));
  const pointer = (type: string, x: number, buttons: number, target = card, button = 0) => {
    const event = Object.assign(new Event(type), {
      pointerId: 1, pointerType: "mouse", button, buttons, clientX: x, clientY: x,
      composedPath: () => [target, viewport],
    });
    (type === "pointerdown" || type === "lostpointercapture" ? viewport : host).dispatchEvent(event);
  };
  return { view, viewport, cover, stage, sent, ready, pointer, captured, frame, host };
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
