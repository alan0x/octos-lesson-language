import test from "node:test";
import assert from "node:assert/strict";
import { InfiniteBoardView } from "../src/board-view.js";
import type { CameraState } from "../src/camera.js";

function createTransitionHarness(manualNavigation = false) {
  let visible: CameraState = { panX: 0, panY: 0, scale: 1 };
  let now = 0;
  const reads = { camera: 0, viewport: 0 };
  const animations: { transitionProperty: string; playState: string }[] = [];
  const frames: FrameRequestCallback[] = [];
  const view = Object.assign(Object.create(InfiniteBoardView.prototype), {
    world: { style: { transform: "" }, getAnimations: () => animations },
    viewport: {
      classList: { contains: () => manualNavigation },
      ownerDocument: { timeline: { get currentTime() { return now; } } },
      getBoundingClientRect() {
        reads.viewport++;
        return { left: 0, top: 0, right: 960, bottom: 540, width: 960, height: 540 };
      },
    },
    gesture: { isActive: () => false }, settledListeners: new Set(),
    panX: 80, panY: 60, scale: .78,
    cameraListeners: new Set<(camera: CameraState) => void>(),
    cameraFrame: undefined,
    hostWindow: {
      getComputedStyle() {
        reads.camera++;
        const { scale, panX, panY } = visible;
        return { transitionDuration: "0.68s", transform: "matrix(" + [scale, 0, 0, scale, panX, panY].join(",") + ")" };
      },
      requestAnimationFrame(callback: FrameRequestCallback) {
        frames.push(callback);
        return frames.length;
      },
    },
  }) as InfiniteBoardView;
  return {
    view, frames, reads, animations,
    startInitialTransition() {
      (view as unknown as { transform(): void }).transform();
    },
    frameAt(timestamp: number, camera: CameraState) {
      visible = camera;
      now = timestamp;
      frames.shift()?.(now);
    },
    finishTransition() {
      this.frameAt(800, { panX: 80, panY: 60, scale: .78 });
    },
  };
}

test("first camera subscription follows an initial transform started before listeners", () => {
  const harness = createTransitionHarness();
  harness.startInitialTransition();
  assert.equal(harness.frames.length, 0);
  const received: CameraState[] = [];
  harness.view.subscribeCamera(camera => received.push(camera));
  assert.deepEqual(received, [{ panX: 0, panY: 0, scale: 1 }]);
  harness.finishTransition();
  assert.deepEqual(received.at(-1), { panX: 80, panY: 60, scale: .78 });
});

test("subscribing to an already settled camera schedules no extra frames", () => {
  const harness = createTransitionHarness();
  harness.finishTransition();
  const received: CameraState[] = [];
  harness.view.subscribeCamera(camera => received.push(camera));
  assert.deepEqual(received, [{ panX: 80, panY: 60, scale: .78 }]);
  assert.equal(harness.frames.length, 0);
});

test("camera subscribers share the transition frame and unsubscribe normally", () => {
  const harness = createTransitionHarness();
  harness.startInitialTransition();
  const first: CameraState[] = [];
  const second: CameraState[] = [];
  const unsubscribe = harness.view.subscribeCamera(camera => first.push(camera));
  harness.view.subscribeCamera(camera => second.push(camera));
  assert.equal(harness.frames.length, 1);
  unsubscribe();
  harness.finishTransition();
  assert.equal(first.length, 1);
  assert.deepEqual(second.at(-1), { panX: 80, panY: 60, scale: .78 });
});


test("initial camera keeps notifying when the visible transition outlasts the notification window", () => {
  const harness = createTransitionHarness();
  harness.startInitialTransition();
  const received: CameraState[] = [];
  harness.view.subscribeCamera(camera => received.push(camera));
  // This is the stale intermediate camera observed on an otherwise empty TV
  // whiteboard. Once CSS reaches the target, ink must receive that final frame.
  harness.frameAt(800, { panX: 68.1904, panY: 51.1428, scale: .812476 });
  assert.equal(harness.frames.length, 1);
  harness.frameAt(816, { panX: 80, panY: 60, scale: .78 });
  assert.deepEqual(received.at(-1), harness.view.getCameraState());
  assert.equal(harness.frames.length, 0);
});

test("settled camera rounding stops notifications instead of continuously repainting ink", () => {
  const harness = createTransitionHarness();
  harness.view.subscribeCamera(() => {});
  harness.frameAt(800, { panX: 79.999, panY: 60.001, scale: .780001 });
  assert.equal(harness.frames.length, 0);
});

test("a new camera target requested during the last notification receives a final frame", () => {
  const harness = createTransitionHarness(true);
  const received: CameraState[] = [];
  harness.view.subscribeCamera(camera => received.push(camera));
  harness.view.subscribeCamera(() => {
    Object.assign(harness.view, { panX: 160 });
  });
  harness.frameAt(800, { panX: 80, panY: 60, scale: .78 });
  assert.equal(harness.frames.length, 1);
  harness.frameAt(816, { panX: 160, panY: 60, scale: .78 });
  assert.deepEqual(received.at(-1), { panX: 160, panY: 60, scale: .78 });
  assert.equal(harness.frames.length, 0);
});


test("CSS transition end delivers the exact final frame after convergence tolerance", () => {
  const harness = createTransitionHarness();
  const received: CameraState[] = [];
  harness.view.subscribeCamera(camera => received.push(camera));
  harness.frameAt(800, { panX: 79.9901, panY: 59.9926, scale: .780027 });
  assert.equal(harness.frames.length, 0);
  harness.frameAt(900, { panX: 80, panY: 60, scale: .78 });
  const internals = harness.view as unknown as {
    world: EventTarget;
    onCameraTransitionEnd(event: TransitionEvent): void;
  };
  internals.onCameraTransitionEnd({ target: internals.world, propertyName: "transform" } as unknown as TransitionEvent);
  assert.deepEqual(received.at(-1), { panX: 80, panY: 60, scale: .78 });
  assert.equal(harness.frames.length, 0);
  const count = received.length;
  internals.onCameraTransitionEnd({ target: {}, propertyName: "transform" } as unknown as TransitionEvent);
  internals.onCameraTransitionEnd({ target: internals.world, propertyName: "opacity" } as unknown as TransitionEvent);
  assert.equal(received.length, count);
});


test("large whiteboard translations stop notifying at CSS matrix precision", () => {
  const harness = createTransitionHarness();
  Object.assign(harness.view, { panX: -20000.043, panY: 35000.076 });
  harness.view.subscribeCamera(() => {});
  harness.frameAt(800, { panX: -20000, panY: 35000.1, scale: .78 });
  assert.equal(harness.frames.length, 0);
});

test("four camera consumers share one immutable transform and viewport read per frame", () => {
  const h = createTransitionHarness();
  let calls = 0;
  for (let i = 0; i < 4; i++) {
    h.view.subscribeCamera((camera, snapshot) => {
      calls++;
      assert.equal(h.view.getCameraSnapshot(), snapshot);
      assert.equal(h.view.getCameraState(), camera);
      assert.ok(Object.isFrozen(snapshot) && Object.isFrozen(snapshot.viewport) && Object.isFrozen(camera));
      assert.deepEqual(h.view.viewportToBoard({ x: camera.panX, y: camera.panY }), { x: 0, y: 0 });
    });
  }
  calls = h.reads.viewport = h.reads.camera = 0;
  for (let i = 1; i <= 40; i++) h.frameAt(16 * i, { panX: 2 * i, panY: 1.5 * i, scale: 1 });
  assert.equal(calls, 160);
  assert.deepEqual(h.reads, { camera: 40, viewport: 40 });
});

test("settlement waits for CSS even at matrix precision, then fires once for the latest target", () => {
  const h = createTransitionHarness();
  const arrivals: number[] = [];
  const stop = h.view.subscribeCameraSettled(({ camera, settled }) => {
    assert.equal(settled, true);
    arrivals.push(camera.panX);
  });
  h.animations.push({ transitionProperty: "transform", playState: "running" });
  h.frameAt(650, { panX: 79.999, panY: 60, scale: .78 });
  assert.equal(h.frames.length, 1);
  Object.assign(h.view, { panX: 160 });
  h.startInitialTransition();
  h.frameAt(680, { panX: 80, panY: 60, scale: .78 });
  assert.deepEqual(arrivals, []);
  h.animations.pop();
  h.frameAt(1000, { panX: 160, panY: 60, scale: .78 });
  assert.deepEqual(arrivals, [160]);
  assert.equal(h.frames.length, 0);
  stop();
  h.startInitialTransition();
  assert.equal(h.frames.length, 0);
});

test("a paused glide is not an arrival and an immediate move settles on its first frame", () => {
  const h = createTransitionHarness(true);
  const arrivals: number[] = [];
  h.view.subscribeCameraSettled(({ camera }) => arrivals.push(camera.panX));
  Object.assign(h.view, { interruptedGlide: { panX: 160, panY: 90, scale: 1 } });
  h.finishTransition();
  assert.deepEqual(arrivals, []);
  assert.equal(h.frames.length, 0, "a held camera needs no polling");
  Object.assign(h.view, { interruptedGlide: undefined, panX: 160 });
  h.startInitialTransition();
  h.frameAt(816, { panX: 160, panY: 60, scale: .78 });
  assert.deepEqual(arrivals, [160]);
  assert.equal(h.frames.length, 0);
});

test("a settlement listener added during delivery only receives the next move", () => {
  const h = createTransitionHarness();
  const arrivals: number[] = [];
  const stop = h.view.subscribeCameraSettled(() => {
    stop();
    Object.assign(h.view, { panX: 160 });
    h.startInitialTransition();
    h.view.subscribeCameraSettled(({ camera }) => arrivals.push(camera.panX));
  });
  h.finishTransition();
  assert.deepEqual(arrivals, []);
  h.frameAt(816, { panX: 160, panY: 60, scale: .78 });
  assert.deepEqual(arrivals, [160]);
});

test("an unobserved move does not replay to a late settlement listener", () => {
  const h = createTransitionHarness();
  h.startInitialTransition();
  h.finishTransition();
  const arrivals: number[] = [];
  h.view.subscribeCameraSettled(({ camera }) => arrivals.push(camera.panX));
  assert.equal(h.frames.length, 0);
  h.finishTransition();
  assert.deepEqual(arrivals, []);
  h.startInitialTransition();
  h.finishTransition();
  assert.deepEqual(arrivals, [80]);
});

test("without getAnimations, transform events guard rounded frames until end, cancel or timeout", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const h = createTransitionHarness();
  const board = h.view as unknown as {
    world: EventTarget;
    onCameraTransitionStart(event: TransitionEvent): void;
    onCameraTransitionEnd(event: TransitionEvent): void;
  };
  Object.assign(board.world, { getAnimations: undefined });
  const event = (type: string) => ({ target: board.world, propertyName: "transform", type } as TransitionEvent);
  const arrivals: number[] = [];
  h.view.subscribeCameraSettled(({ camera }) => arrivals.push(camera.panX));
  for (const [index, end] of ["transitionend", "transitioncancel", "timeout"].entries()) {
    h.startInitialTransition();
    board.onCameraTransitionStart(event("transitionstart"));
    h.frameAt(650, { panX: 79.999, panY: 60, scale: .78 });
    assert.equal(arrivals.length, index);
    if (end === "timeout") t.mock.timers.tick(2000);
    else board.onCameraTransitionEnd(event(end));
    h.finishTransition();
    assert.equal(arrivals.length, index + 1);
    assert.equal(h.frames.length, 0);
  }
});

test("a throwing initial replay does not poison future camera publications", () => {
  const h = createTransitionHarness();
  let attempts = 0;
  assert.throws(() => h.view.subscribeCamera(() => {
    attempts++;
    throw new Error("projection failed");
  }), /projection failed/);
  const received: CameraState[] = [];
  h.view.subscribeCamera(camera => received.push(camera));
  h.finishTransition();
  assert.equal(attempts, 1);
  assert.deepEqual(received.at(-1), { panX: 80, panY: 60, scale: .78 });
});
