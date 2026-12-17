import test from "node:test";
import assert from "node:assert/strict";
import { InfiniteBoardView } from "../src/board-view.js";
import { TeachingCameraAuthority, type CameraState } from "../src/camera.js";
import type { BoardLayout, Rect } from "../src/layout.js";
import type { PlaybackOperation } from "../../player-core/src/index.js";
import type { SemanticBoardState } from "../../core/src/index.js";

// North Star M1b: a host may opt in to a learner hold. While it is on, the learner moving the board (pan, wheel,
// pinch, the host's zoom control) keeps the camera where they put it across teaching operations, Beats and Steps,
// until the host releases it. Moving a number line, drawing, or pressing without moving the board does not hold it.

const rects: Record<string, Rect> = {
  first: { x: 20, y: 20, width: 600, height: 400 },
  second: { x: 2200, y: 20, width: 600, height: 400 },
};

function harness(hold: boolean) {
  const width = 1366, height = 768;
  const viewport = () => ({ x: 0, y: 0, left: 0, top: 0, width, height, right: width, bottom: height }) as DOMRect;
  const classes = new Set<string>();
  const gesture = { active: false, phase: "idle" as "idle" | "panning" | "pinching" };
  const nodes = Object.fromEntries(Object.keys(rects).map((id) => [id, { id, kind: "plot", content: {} }]));
  const board = { board_id: "b", nodes, groups: {}, connections: {}, focus: [], variables: {} } as unknown as SemanticBoardState;
  const layout = { nodes: rects, groups: {}, connections: {}, bounds: { x: 0, y: 0, width: 4000, height: 2000 } } as unknown as BoardLayout;
  const view = Object.assign(Object.create(InfiniteBoardView.prototype), {
    viewport: {
      getBoundingClientRect: viewport, clientWidth: width, clientHeight: height,
      classList: { add: (name: string) => classes.add(name), remove: (...names: string[]) => names.forEach((name) => classes.delete(name)) },
    },
    viewportInsets: { top: 92, right: 28, bottom: 120, left: 28 }, automaticCameraMinimumScale: .9, automaticCameraMaximumScale: 1.1,
    panX: 0, panY: 0, scale: 1, lastAttentionTargets: [], beatTargets: [], stepContextTargets: [],
    layout, board, inputOwner: "runtime",
    gesture: { isActive: () => gesture.active, get phase() { return gesture.phase; }, reset() { gesture.active = false; gesture.phase = "idle"; } },
    lineGesturePointers: new Map(), numberLineWindows: new Map(), nodeElements: new Map(),
    cameraAuthority: new TeachingCameraAuthority(), learnerHoldListeners: new Set(),
    resolveFocusRects: (ids: string[]) => ids.flatMap((id) => (rects[id] ? [rects[id]!] : [])),
    transform() {}, syncNodeFragmentEmphasis() {},
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  }) as Record<string, any>;
  if (hold) view.setLearnerHold(true);
  const changes: boolean[] = [];
  view.subscribeLearnerHold((held: boolean) => changes.push(held));
  const camera = (): CameraState => ({ panX: view.panX, panY: view.panY, scale: view.scale });
  const shows = (id: string, at: CameraState = camera()) => {
    const rect = rects[id]!;
    const left = at.panX + rect.x * at.scale, right = left + rect.width * at.scale;
    return right > 0 && left < width;
  };
  let sequence = 0;
  return {
    view, classes, changes, camera, shows,
    /** A teaching operation that focuses a card, as a new Beat would. */
    teach(id: string, beat = `beat-${++sequence}`) {
      const operation = { operation_id: `op-${++sequence}`, type: "action.apply", step_id: "s", beat_id: beat,
        action: { op: "board.create", node: { id }, focus: { targets: [id] } } } as unknown as PlaybackOperation;
      view.operation = operation;
      view.frameTeachingOperation(board, layout, operation);
      return camera();
    },
    drag(dx: number) { view.applyGestureActions([{ type: "panBy", dx, dy: 0 }]); return camera(); },
    pinch(factor: number) { view.applyGestureActions([{ type: "zoomAt", factor, x: 600, y: 400 }]); return camera(); },
    wheel(deltaY: number) {
      view.onWheel({ deltaY, deltaMode: 0, ctrlKey: false, clientX: 600, clientY: 400, composedPath: () => [], preventDefault() {} } as unknown as WheelEvent);
      return camera();
    },
    gesture,
  };
}

test("without the hold, a learner pan is taken back by the next teaching operation (unchanged)", () => {
  const h = harness(false);
  h.teach("first");
  assert.ok(h.shows("first"));
  h.drag(-1500);
  assert.equal(h.view.isLearnerHeld(), false);
  h.teach("second");
  assert.ok(h.shows("second"), "the teaching camera framed the new card");
  assert.deepEqual(h.changes, []);
});

for (const [name, move] of [
  ["a drag", (h: ReturnType<typeof harness>) => h.drag(-900)],
  ["a pinch", (h: ReturnType<typeof harness>) => h.pinch(.7)],
  ["the wheel", (h: ReturnType<typeof harness>) => h.wheel(120)],
  ["the host's zoom control", (h: ReturnType<typeof harness>) => { h.view.zoomBy(.8); return h.camera(); }],
] as const) {
  test(`with the hold, ${name} keeps the camera through later Beats until the host releases it`, () => {
    const h = harness(true);
    h.teach("first");
    const held = move(h);
    assert.equal(h.view.isLearnerHeld(), true);
    assert.deepEqual(h.changes, [true]);
    assert.deepEqual(h.teach("second"), held, "a new Beat does not take the camera back");
    assert.deepEqual(h.teach("first", "beat-later"), held, "nor does a later Step's Beat");
    h.view.focusTargets(["second"]);
    assert.deepEqual(h.camera(), held, "nor the host's teaching focus");
    h.view.resize();
    assert.deepEqual(h.camera(), held, "nor a resize");
    h.view.releaseHostCamera();
    assert.ok(h.classes.has("manual-navigation"), "the host's release keeps the hold and its look");
    assert.equal(h.view.isLearnerHeld(), true);
    assert.equal(h.view.releaseLearnerHold({ reframe: true, targets: ["second"] }), true);
    assert.deepEqual(h.changes, [true, false]);
    // Where a camera never held would be after the same lesson: the resize, last, re-planned the frame.
    const plain = harness(false);
    plain.teach("first");
    plain.teach("second");
    plain.teach("first", "beat-later");
    plain.view.focusTargets(["second"]);
    plain.view.resize();
    assert.deepEqual(h.camera(), plain.camera(), "releasing with reframe frames the lesson now");
    assert.ok(!h.classes.has("manual-navigation"));
  });
}

test("releasing without targets frames what the current operation is about", () => {
  const h = harness(true);
  h.teach("first");
  h.drag(-900);
  h.teach("second");
  assert.ok(!h.shows("second"));
  h.view.releaseLearnerHold({ reframe: true });
  assert.ok(h.shows("second"));
  h.drag(-1800);
  h.view.releaseLearnerHold();
  assert.equal(h.view.isLearnerHeld(), false);
  h.teach("first");
  assert.ok(h.shows("first"), "after a release without reframe, the next teaching operation frames again");
});

test("released with no target of the host's, the camera frames the latest operation the hold kept from framing", () => {
  // Never held: the camera at the second card, as the lesson framed it.
  const plain = harness(false);
  plain.teach("first");
  const expected = plain.teach("second");
  const h = harness(true);
  h.teach("first");
  h.drag(-1500);
  h.teach("second");
  // A later operation that frames nothing (narration) does not replace it.
  const narration = { operation_id: "narration", type: "narration.begin", step_id: "s", beat_id: "beat-x" };
  h.view.operation = narration;
  h.view.frameTeachingOperation(h.view.board, h.view.layout, narration);
  h.view.releaseLearnerHold({ reframe: true });
  assert.deepEqual(h.camera(), expected);
});

test("released, the camera shows the latest framing the hold kept from it, ahead of the host's targets", () => {
  // A Beat writes a card, then points back at an earlier one (op 58 then 59 of the Q1 lesson): a never-held camera ends
  // on the pointed card, while the host's targets (the Beat's composition) would show the written one.
  const plain = harness(false);
  plain.teach("second", "beat-q");
  const pointed = plain.teach("first", "beat-q");
  const h = harness(true);
  h.teach("first");
  h.drag(-1500);
  h.teach("second", "beat-q");
  h.teach("first", "beat-q");
  h.view.releaseLearnerHold({ reframe: true, targets: ["second"] });
  assert.deepEqual(h.camera(), pointed);
  // The host's own teaching focus, when it came last, is the one shown.
  const plainFocus = harness(false);
  plainFocus.teach("first");
  plainFocus.view.focusTargets(["second"]);
  const focused = plainFocus.camera();
  const f = harness(true);
  f.teach("first");
  f.drag(-1500);
  f.teach("first", "beat-r");
  f.view.focusTargets(["second"]);
  f.view.releaseLearnerHold({ reframe: true, targets: ["first"] });
  assert.deepEqual(f.camera(), focused);
});

test("released with nothing held back, the camera goes back where teaching left it, ahead of the host's targets", () => {
  // The course overview a host framed before the learner took the camera, then a Step that frames nothing yet.
  const h = harness(true);
  const left = h.teach("first");
  h.wheel(-240);
  h.drag(-700);
  h.view.releaseLearnerHold({ reframe: true, targets: ["second"] });
  assert.deepEqual(h.camera(), left);
});

test("a resize while held is re-planned on release, as a camera never held re-plans it", () => {
  const plain = harness(false);
  plain.teach("first");
  plain.teach("second");
  plain.view.viewportInsets = { top: 92, right: 28, bottom: 320, left: 28 };
  plain.view.resize();
  const replanned = plain.camera();
  const h = harness(true);
  h.teach("first");
  h.teach("second");
  h.drag(-900);
  h.view.viewportInsets = { top: 92, right: 28, bottom: 320, left: 28 };
  h.view.resize();
  assert.equal(typeof h.view.heldTeachingFrameTime(), "number");
  h.view.releaseLearnerHold({ reframe: true, targets: ["first"] });
  assert.deepEqual(h.camera(), replanned);
});

test("the host can tell when the hold last kept a framing from the camera", () => {
  const h = harness(true);
  h.teach("first");
  assert.equal(h.view.heldTeachingFrameTime(), undefined, "not held");
  h.drag(-1500);
  assert.equal(h.view.heldTeachingFrameTime(), undefined, "held, nothing kept yet");
  const before = performance.now();
  h.teach("second");
  const at = h.view.heldTeachingFrameTime();
  assert.ok(typeof at === "number" && at >= before);
  h.view.releaseLearnerHold();
  assert.equal(h.view.heldTeachingFrameTime(), undefined, "released");
});

test("moving a number line, drawing, or pressing without moving the board does not hold the camera", () => {
  const h = harness(true);
  h.teach("first");
  // A number line's own zoom or pan (decision 0024) is manual navigation, never a hold.
  h.view.numberLineZoomed("first", { min: 0, max: 5 });
  // A board gesture the number line takes moves the line, not the camera.
  h.view.gestureNumberLine = () => ({ panBy() {}, zoomAt() {} });
  h.drag(-900);
  h.pinch(.5);
  h.view.gestureNumberLine = () => undefined;
  // Ink taking a touch that began as a pan, and a press that never moved the board.
  h.gesture.active = true;
  h.view.abortActiveGesture();
  h.view.beginManualNavigation();
  assert.equal(h.view.isLearnerHeld(), false);
  assert.deepEqual(h.changes, []);
  h.teach("second");
  assert.ok(h.shows("second"), "the next teaching operation frames as before");
});

test("taking the camera drops a teaching focus waiting for the gesture to end", () => {
  const h = harness(true);
  h.teach("first");
  h.gesture.active = true;
  h.teach("second");
  assert.ok(h.view.pendingCameraFocus, "the focus waits while the gesture owns the camera");
  const held = h.drag(-300);
  h.gesture.active = false;
  h.view.replayPendingCameraFocus();
  assert.deepEqual(h.camera(), held);
  assert.equal(h.view.pendingCameraFocus, undefined);
});

test("turning the hold off ends a hold and tells the host", () => {
  const h = harness(true);
  h.drag(-300);
  h.view.setLearnerHold(false);
  assert.equal(h.view.isLearnerHeld(), false);
  assert.deepEqual(h.changes, [true, false]);
  h.drag(-300);
  assert.equal(h.view.isLearnerHeld(), false, "with the hold off, a drag never holds");
});

test("the host's own camera release does not end a learner hold", () => {
  const authority = new TeachingCameraAuthority();
  authority.setLearnerHold(true);
  assert.equal(authority.beginLearnerNavigation(), true);
  authority.releaseHostCamera();
  assert.equal(authority.resumeTeachingCamera(), false);
  assert.equal(authority.layoutReframeAllowed, false);
  authority.holdHostCamera(true);
  authority.releaseLearnerHold();
  assert.equal(authority.resumeTeachingCamera(), true, "releasing the learner hold ends a host hold too");
});
